// services/monitor-service.js
// Vigia o servidor a cada minuto e avisa os super_admin (sistema + push)
const os = require('os');
const fs = require('fs');
const axios = require('axios');
const mongoose = require('mongoose');
const Notificacao = require('../models/Notificacao');

const Alerta = mongoose.model('AlertaSistema', new mongoose.Schema({
    chave: String, titulo: String, descricao: String, nivel: String, solucao: String,
    status: { type: String, default: 'ativo' }, // ativo | ignorado | resolvido
    criadoEm: { type: Date, default: Date.now }, resolvidoEm: Date
}, { semTenant: true }).index({ chave: 1, criadoEm: -1 }).index({ resolvidoEm: 1 }, { expireAfterSeconds: 90 * 86400 }));

const Amostra = mongoose.model('AmostraSistema', new mongoose.Schema({
    data: { type: Date, default: Date.now, expires: 7 * 86400 },
    cpu: Number, memoria: Number, disco: Number, erros: Number, requisicoes: Number, latencia: Number
}, { semTenant: true }));

// ---------- coleta: erros e requisições ----------
let erros = 0, ultimoErro = '', requisicoes = 0, tempoTotal = 0;
const erroOriginal = console.error.bind(console);
console.error = (...args) => { // o logger.error também passa por aqui
    erros++;
    ultimoErro = args.map(a => a?.message || String(a)).join(' ').replace(/\x1b\[\d+m/g, '').slice(0, 200);
    erroOriginal(...args);
};
function medirRequisicoes(req, res, next) {
    const inicio = Date.now();
    res.once('finish', () => { // conexões longas (SSE) ficam fora
        if (String(res.getHeader('content-type')).includes('event-stream')) return;
        requisicoes++;
        tempoTotal += Date.now() - inicio;
    });
    next();
}

// ---------- medições ----------
let cpuAnterior = os.cpus();
function usoCpu() {
    const agora = os.cpus();
    let ocioso = 0, total = 0;
    agora.forEach((c, i) => {
        for (const k in c.times) total += c.times[k] - cpuAnterior[i].times[k];
        ocioso += c.times.idle - cpuAnterior[i].times.idle;
    });
    cpuAnterior = agora;
    return total ? Math.round((1 - ocioso / total) * 100) : 0;
}
function usoMemoria() {
    let livre = os.freemem();
    try { // no Linux, o cache conta como memória disponível
        livre = Number(fs.readFileSync('/proc/meminfo', 'utf8').match(/MemAvailable:\s+(\d+)/)[1]) * 1024;
    } catch (e) { /* outros sistemas */ }
    return Math.round((1 - livre / os.totalmem()) * 100);
}
async function usoDisco() {
    try {
        const d = await fs.promises.statfs('/');
        return Math.round((1 - d.bavail / (d.blocks - d.bfree + d.bavail) ) * 100);
    } catch (e) { return null; }
}

// ---------- avisos ----------
let destinatarios = []; // guardados em memória para avisar mesmo se o banco cair
async function atualizarDestinatarios() {
    destinatarios = await mongoose.model('User')
        .find({ role: 'super_admin', ativo: { $ne: false } }).select('onesignalPlayerId').lean();
}
async function avisar(titulo, mensagem) {
    const resultado = { destinatarios: destinatarios.length, interno: 0, push: 0, erroPush: null };
    try {
        const criadas = await Notificacao.insertMany(destinatarios.map(u => ({
            usuarioId: u._id, tipo: 'sistema', titulo, mensagem, prioridade: 5
        })));
        resultado.interno = criadas.length;
    } catch (e) { erroOriginal('Monitor: falha no aviso interno:', e.message); }

    const ids = destinatarios.map(u => u.onesignalPlayerId).filter(Boolean);
    const { ONESIGNAL_APP_ID: app_id, ONESIGNAL_REST_API_KEY: chave } = process.env;
    if (!ids.length || !app_id || !chave) {
        resultado.erroPush = !ids.length ? 'Nenhum super_admin com push vinculado' : 'OneSignal não configurado';
        return resultado;
    }
    try {
        await axios.post('https://onesignal.com/api/v1/notifications', {
            app_id, include_player_ids: ids, priority: 10,
            headings: { en: titulo, pt: titulo }, contents: { en: mensagem, pt: mensagem },
            data: { tipo: 'alerta_sistema', timestamp: Date.now() }
        }, { headers: { Authorization: `Basic ${chave}` }, timeout: 10000 });
        resultado.push = ids.length;
    } catch (e) {
        resultado.erroPush = e.message;
        erroOriginal('Monitor: falha no push:', e.message);
    }
    return resultado;
}

// ---------- regras ----------
const falhas = {}, normais = {};
async function avaliar(chave, ruim, vezes, dados) {
    falhas[chave] = ruim ? (falhas[chave] || 0) + 1 : 0;
    normais[chave] = ruim ? 0 : (normais[chave] || 0) + 1;
    const aberto = await Alerta.findOne({ chave, status: { $ne: 'resolvido' } });

    if (falhas[chave] >= vezes && !aberto) {
        // resolvido à mão há pouco: espera 30 min antes de reabrir
        if (await Alerta.exists({ chave, resolvidoEm: { $gt: new Date(Date.now() - 30 * 60000) } })) return;
        await Alerta.create({ chave, ...dados });
        await avisar(`⚠️ ${dados.titulo}`, dados.descricao);
    } else if (aberto && normais[chave] >= 3) {
        await Alerta.updateOne({ _id: aberto._id }, { status: 'resolvido', resolvidoEm: new Date() });
        if (aberto.status === 'ativo') await avisar(`✅ Normalizado: ${aberto.titulo}`, 'O problema deixou de ser detectado.');
    }
}

let bancoFora = 0, janelaErros = [];
async function verificar() {
    const medidas = {
        cpu: usoCpu(), memoria: usoMemoria(), disco: await usoDisco(),
        erros, requisicoes, latencia: requisicoes ? Math.round(tempoTotal / requisicoes) : 0
    };
    erros = 0; requisicoes = 0; tempoTotal = 0;

    try {
        await Promise.race([
            mongoose.connection.db.admin().ping(),
            new Promise((_, falha) => setTimeout(() => falha(new Error('sem resposta')), 5000))
        ]);
    } catch (e) {
        if (++bancoFora === 2) await avisar('⚠️ Banco de dados fora do ar', `O MongoDB não responde: ${e.message}`);
        return;
    }
    if (bancoFora >= 2) await avisar('✅ Banco de dados voltou', 'A conexão com o MongoDB foi restabelecida.');
    bancoFora = 0;

    await atualizarDestinatarios();
    await Amostra.create(medidas);

    janelaErros = [...janelaErros, medidas.erros].slice(-5);
    const errosRecentes = janelaErros.reduce((a, b) => a + b, 0);
    await avaliar('cpu', medidas.cpu >= 90, 5, { titulo: 'CPU muito alta', nivel: 'alta',
        descricao: `CPU em ${medidas.cpu}% há pelo menos 5 minutos.`, solucao: 'Verifique processos pesados no servidor.' });
    await avaliar('memoria', medidas.memoria >= 90, 5, { titulo: 'Memória quase esgotada', nivel: 'critica',
        descricao: `Memória em ${medidas.memoria}%.`, solucao: 'Reinicie a aplicação e investigue o consumo.' });
    await avaliar('disco', medidas.disco >= 90, 1, { titulo: 'Disco quase cheio', nivel: 'critica',
        descricao: `Disco em ${medidas.disco}%.`, solucao: 'Apague logs e arquivos antigos.' });
    await avaliar('erros', errosRecentes >= 20, 1, { titulo: 'Muitos erros no sistema', nivel: 'alta',
        descricao: `${errosRecentes} erros em 5 minutos. Último: ${ultimoErro}`, solucao: 'Consulte o console do servidor.' });
    // violações em prova não geram aviso: são só contadas nas estatísticas
}

let rodando = false;
function iniciar() {
    setInterval(async () => {
        if (rodando || !mongoose.connection.db) return;
        rodando = true;
        try { await verificar(); }
        catch (e) { erroOriginal('Monitor:', e.message); }
        finally { rodando = false; }
    }, 60000).unref();
}

module.exports = { iniciar, medirRequisicoes, Alerta, Amostra, testar: async () => {
    await atualizarDestinatarios();
    return avisar('🔔 Teste do monitoramento', 'Se você recebeu isto, os alertas estão funcionando.');
} };