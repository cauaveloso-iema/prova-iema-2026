// Versão do app Android: publicação (manual ou automática) e aviso aos usuários
const axios = require('axios');
const mongoose = require('mongoose');
const logger = require('../utils/logger');
const Notificacao = require('../models/Notificacao');
const OneSignalAdminService = require('./onesignal-admin-service');
const { lerVersaoApk } = require('./apk-versao');

const PACOTE = 'com.iema.provas';
const INTERVALO_MS = 10 * 60 * 1000;

const AppVersao = mongoose.models.AppVersao || mongoose.model('AppVersao', new mongoose.Schema({
    _id: String,
    versao: String,
    link: String,
    novidades: String,
    obrigatoria: Boolean,
    automatico: Boolean,
    ultimaVerificacao: Date,
    erro: String,
    ultimoAviso: mongoose.Schema.Types.Mixed,
    historico: [mongoose.Schema.Types.Mixed]
}, { timestamps: true, semTenant: true }));

// O que cada aparelho informou: versão em uso e toque em "Atualizar"
const AppInstalacao = mongoose.models.AppInstalacao || mongoose.model('AppInstalacao', new mongoose.Schema({
    _id: String,
    playerId: String,
    usuarioId: mongoose.Schema.Types.ObjectId,
    versao: String,
    vistoEm: Date,
    cliqueVersao: String,
    cliqueEm: Date
}));

async function registrar({ playerId, usuarioId, versao, clicou }) {
    const chave = playerId || (usuarioId && `u:${usuarioId}`);
    if (!chave) return;
    const publicada = clicou ? (await obter())?.versao : null;
    await AppInstalacao.updateOne({ _id: chave }, {
        $set: {
            versao, vistoEm: new Date(),
            ...(playerId && { playerId }),
            ...(usuarioId && { usuarioId }),
            ...(publicada && { cliqueVersao: publicada, cliqueEm: new Date() })
        }
    }, { upsert: true });
}

let oneSignal = null;
async function listarAndroid() {
    oneSignal ||= new OneSignalAdminService();
    const lista = await oneSignal.listarTodos();
    if (!lista.success) throw new Error(JSON.stringify(lista.error));
    return lista.players.filter(p => p.device_type === 1 && !p.invalid_identifier);
}

// Situação de cada aparelho Android em relação à versão publicada
async function listarAparelhos() {
    const [app, players] = await Promise.all([obter(), listarAndroid()]);
    const ids = players.map(p => p.id);
    const User = mongoose.model('User');
    const vinculados = await User.find({ onesignalPlayerId: { $in: ids } }).select('nome email role onesignalPlayerId').lean();
    const registros = await AppInstalacao.find({
        $or: [{ playerId: { $in: ids } }, { usuarioId: { $in: vinculados.map(u => u._id) } }]
    }).sort({ vistoEm: -1 }).lean();

    return players.map(p => {
        const u = vinculados.find(x => x.onesignalPlayerId === p.id);
        const r = registros.find(x => x.playerId === p.id)
            || (u && registros.find(x => !x.playerId && String(x.usuarioId) === String(u._id)));
        let situacao = 'sem_registro';
        if (r?.versao && app?.versao) {
            if (!maiorQue(app.versao, r.versao)) situacao = 'atualizado';
            else situacao = r.cliqueVersao === app.versao ? 'clicou' : 'desatualizado';
        }
        return {
            playerId: p.id, situacao,
            nome: u?.nome || null, email: u?.email || null, perfil: u?.role || null,
            modelo: p.device_model || '', android: p.device_os || '',
            ultimaAtividade: p.last_active ? new Date(p.last_active * 1000) : null,
            versao: r?.versao || null, vistoEm: r?.vistoEm || null,
            cliqueEm: r && r.cliqueVersao === app?.versao ? r.cliqueEm : null
        };
    });
}

async function lembrarPendentes() {
    const app = await obter();
    if (!app?.versao) throw new Error('Nenhuma versão publicada');
    const pendentes = (await listarAparelhos()).filter(a => a.situacao !== 'atualizado').map(a => a.playerId);
    if (!pendentes.length) throw new Error('Todos os aparelhos já estão atualizados');
    return avisarUsuarios(app.versao, 'lembrete', pendentes);
}

const obter = () => AppVersao.findById('android').lean();

function maiorQue(a, b) {
    const x = String(a).split('.').map(Number), y = String(b || '0').split('.').map(Number);
    for (let i = 0; i < Math.max(x.length, y.length); i++) {
        if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0);
    }
    return false;
}

// Notificação interna e push para quem tem o app Android
async function avisarUsuarios(versao, origem, somente) {
    const resultado = { versao, origem, em: new Date(), aparelhos: 0, internas: 0, push: 0, erros: [] };
    const titulo = '📲 Atualização disponível';
    const mensagem = `A versão ${versao} do app EducaPleno já está disponível. Abra o app para atualizar.`;
    try {
        const ids = somente || (await listarAndroid()).map(p => p.id);
        resultado.aparelhos = ids.length;

        try {
            const usuarios = await mongoose.model('User').find({ onesignalPlayerId: { $in: ids } }).select('_id').lean();
            const criadas = await Notificacao.insertMany(usuarios.map(u => ({
                usuarioId: u._id, tipo: 'sistema', titulo, mensagem, icone: '📲', cor: '#10297a',
                link: '/login.html', prioridade: 2, dados: { tipo: 'atualizacao_app', versao }
            })), { ordered: false });
            resultado.internas = criadas.length;
        } catch (e) {
            resultado.erros.push(`Notificação interna: ${e.message}`);
        }

        const config = await mongoose.model('Config').findOne({ chave: 'notificacoes' }).lean();
        if (config?.valor?.push === false) {
            resultado.erros.push('Push desativado nas configurações do sistema');
        } else {
            for (let i = 0; i < ids.length; i += 2000) {
                const grupo = ids.slice(i, i + 2000);
                await axios.post('https://onesignal.com/api/v1/notifications', {
                    app_id: process.env.ONESIGNAL_APP_ID,
                    include_player_ids: grupo,
                    headings: { en: titulo, pt: titulo },
                    contents: { en: mensagem, pt: mensagem },
                    data: { tipo: 'atualizacao_app', versao },
                    android_intent: 'com.iema.provas.Screen1',
                    priority: 10
                }, { headers: { Authorization: `Basic ${process.env.ONESIGNAL_REST_API_KEY}` }, timeout: 30000 });
                resultado.push += grupo.length;
            }
        }
    } catch (e) {
        resultado.erros.push(e.response?.data?.errors?.toString() || e.message);
    }
    logger.info(`📲 Aviso da versão ${versao}: ${resultado.internas} internas, ${resultado.push} push`);
    if (resultado.erros.length) logger.warn(`⚠️ Aviso de atualização: ${resultado.erros.join(' | ')}`);
    await AppVersao.updateOne({ _id: 'android' }, {
        $set: { ultimoAviso: resultado },
        $push: { historico: { $each: [resultado], $slice: -20 } }
    });
    return resultado;
}

let emAndamento = null;

async function executarVerificacao(forcar) {
    const atual = await obter();
    if (!atual?.link || (!forcar && !atual.automatico)) return { mensagem: 'Detecção automática desligada' };
    if (!forcar && Date.now() - new Date(atual.ultimaVerificacao || 0) < INTERVALO_MS) return { mensagem: 'Verificado há pouco' };

    const registrar = erro => AppVersao.updateOne({ _id: 'android' }, { $set: { ultimaVerificacao: new Date(), erro } });
    try {
        await registrar(atual.erro || '');
        const apk = await lerVersaoApk(atual.link);
        if (apk.pacote !== PACOTE) throw new Error(`O APK é de outro app (${apk.pacote})`);
        if (!/^\d+(\.\d+)*$/.test(apk.versao)) throw new Error(`Version Name inválido no APK: ${apk.versao}`);
        await registrar('');
        // Sem nada publicado, a referência é a 2.0, que já está instalada nos aparelhos
        if (!maiorQue(apk.versao, atual.versao || '2.0')) return { mensagem: `O APK do link é a versão ${apk.versao}. Nada novo.` };

        // Só quem conseguir trocar a versão avisa (evita aviso repetido)
        const troca = await AppVersao.updateOne(
            { _id: 'android', versao: atual.versao ?? null },
            { $set: { versao: apk.versao, obrigatoria: false, novidades: '' } }
        );
        if (!troca.modifiedCount) return { mensagem: 'Versão já publicada' };
        logger.info(`📲 Nova versão detectada no Drive: ${apk.versao}`);
        const aviso = await avisarUsuarios(apk.versao, 'automatico');
        return { mensagem: `Versão ${apk.versao} publicada e usuários avisados`, aviso };
    } catch (e) {
        logger.warn(`⚠️ Verificação do APK: ${e.message}`);
        await registrar(e.message);
        return { mensagem: e.message, falhou: true };
    }
}

function verificar(forcar = false) {
    if (!emAndamento) emAndamento = executarVerificacao(forcar).finally(() => { emAndamento = null; });
    return emAndamento;
}

async function publicar({ versao, link, novidades, obrigatoria, automatico, avisar }) {
    const anterior = await obter();
    await AppVersao.updateOne({ _id: 'android' }, {
        $set: {
            link, automatico, obrigatoria, novidades,
            ...(versao && { versao }),
            ultimaVerificacao: null, erro: ''
        }
    }, { upsert: true });
    const aviso = avisar && versao ? await avisarUsuarios(versao, 'manual') : null;
    return { anterior: anterior?.versao, aviso };
}

module.exports = { obter, publicar, verificar, registrar, listarAparelhos, lembrarPendentes };