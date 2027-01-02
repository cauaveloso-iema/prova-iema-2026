// Central: contas, comunicados, uso e manutenção (montado em /api/instituicoes, só super_admin)
const router = require('express').Router();
const mongoose = require('mongoose');
const Inst = require('../models/Instituicao');
const User = require('../models/User');
const Notificacao = require('../models/Notificacao');

const rota = fn => (req, res) => fn(req, res).catch(e => res.status(400).json({ error: e.message }));
const oid = v => new mongoose.Types.ObjectId(String(v));
const texto = (v, n) => String(v || '').trim().slice(0, n);
// lista vazia = todas as instituições
const escolas = async ids => (await Inst.find(ids?.length ? { _id: { $in: ids } } : {}).select('nome').lean());

router.get('/contas', rota(async (req, res) => {
    const f = {}, q = texto(req.query.q, 60).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    if (req.query.escola) f.instituicao = oid(req.query.escola);
    if (q) f.$or = [{ nome: { $regex: q, $options: 'i' } }, { email: { $regex: q, $options: 'i' } }];
    if (req.query.bloqueadas) f.lockUntil = { $gt: new Date() };
    res.json(await User.collection.find(f, { projection: { nome: 1, email: 1, role: 1, instituicao: 1, ativo: 1, lockUntil: 1, forcePasswordChange: 1, twoFactorEnabled: 1 } })
        .sort({ nome: 1 }).limit(100).toArray());
}));

router.post('/contas/:id/:acao', rota(async (req, res) => {
    const mudancas = {
        desbloquear: { $set: { loginAttempts: 0 }, $unset: { lockUntil: 1 } },
        senha: { $set: { forcePasswordChange: true }, $inc: { tokenVersion: 1 } },
        '2fa': { $set: { twoFactorEnabled: false }, $unset: { twoFactorSecret: 1, twoFactorTempSecret: 1, twoFactorSecretSms: 1, twoFactorBackupCodes: 1, twoFactorBackupCodesShown: 1 }, $inc: { tokenVersion: 1 } }
    }[req.params.acao];
    if (!mudancas) throw new Error('Ação inválida.');
    const r = await User.collection.updateOne({ _id: oid(req.params.id), role: { $ne: 'super_admin' } }, mudancas);
    if (!r.matchedCount) throw new Error('Conta não encontrada ou protegida.');
    res.json({ ok: true });
}));

router.post('/comunicados', rota(async (req, res) => {
    const titulo = texto(req.body.titulo, 120), mensagem = texto(req.body.mensagem, 1000);
    if (!titulo || !mensagem) throw new Error('Informe o título e a mensagem.');
    const ids = (await escolas(req.body.escolas)).map(i => i._id);
    const f = { instituicao: { $in: ids }, ativo: { $ne: false }, role: req.body.perfil || { $ne: 'super_admin' } };
    const alvos = await User.collection.find(f, { projection: { instituicao: 1 } }).toArray();
    if (req.body.simular) return res.json({ total: alvos.length });
    const agora = new Date();
    for (let i = 0; i < alvos.length; i += 1000) await Notificacao.collection.insertMany(alvos.slice(i, i + 1000).map(u => ({
        usuarioId: u._id, instituicao: u.instituicao, tipo: 'sistema', titulo, mensagem, dados: {}, link: null,
        icone: '📢', cor: '#0d6efd', lida: false, lidaEm: null, prioridade: 4, createdAt: agora, updatedAt: agora
    })));
    res.json({ total: alvos.length });
}));

router.get('/uso', rota(async (req, res) => {
    const dias = Math.min(180, Number(req.query.dias) || 30);
    const desde = new Date(Date.now() - dias * 864e5);
    const porDia = campo => ({ $dateToString: { format: '%Y-%m-%d', date: campo, timezone: 'America/Fortaleza' } });
    const filtro = req.query.escola ? [{ $match: { i: oid(req.query.escola) } }] : [];
    // a escola vem do usuário: no login o registro ainda não sabe qual é
    const acessos = await mongoose.model('Auditoria').collection.aggregate([
        { $match: { acao: 'entrou', em: { $gte: desde } } },
        { $lookup: { from: User.collection.name, localField: 'userId', foreignField: '_id', as: 'u' } },
        { $set: { i: { $first: '$u.instituicao' } } }, ...filtro,
        { $group: { _id: { i: '$i', d: porDia('$em') }, n: { $sum: 1 } } }]).toArray();
    const provas = await mongoose.model('Prova').collection.aggregate([
        { $match: { createdAt: { $gte: desde } } }, { $set: { i: '$instituicao' } }, ...filtro,
        { $group: { _id: { i: '$i', d: porDia('$createdAt') }, n: { $sum: 1 } } }]).toArray();
    res.json({ dias, acessos, provas, escolas: await escolas() });
}));

router.get('/manutencao', rota(async (req, res) => {
    const docs = await mongoose.model('Config').collection.find({ chave: /^sistema\.(modoManutencao|manutencaoMensagem|manutencaoPrevisao|manutencaoInicio|manutencaoAtivadaEm)$/ }).toArray();
    res.json({ agora: Date.now(), escolas: (await escolas()).map(i => {
        const v = k => docs.find(d => String(d.instituicao) === String(i._id) && d.chave === 'sistema.' + k)?.valor;
        return { _id: i._id, nome: i.nome, ativo: String(v('modoManutencao')) === 'true', mensagem: v('manutencaoMensagem') || '', previsao: v('manutencaoPrevisao') || '', inicio: v('manutencaoInicio') || '', desde: v('manutencaoAtivadaEm') || '' };
    }) });
}));

router.put('/manutencao', rota(async (req, res) => {
    const alvo = await escolas(req.body.escolas), Config = mongoose.model('Config').collection;
    const valores = { modoManutencao: req.body.ativo === true, manutencaoInicio: '', manutencaoFim: '', manutencaoAtivadaEm: '' };
    if (req.body.ativo) Object.assign(valores, { manutencaoInicio: texto(req.body.inicio, 40), manutencaoAtivadaEm: req.body.inicio ? '' : new Date().toISOString(), manutencaoMensagem: texto(req.body.mensagem, 300), manutencaoPrevisao: texto(req.body.previsao, 40) });
    for (const i of alvo) for (const [k, valor] of Object.entries(valores))
        await Config.updateOne({ chave: 'sistema.' + k, instituicao: i._id },
            { $set: { valor, updatedAt: new Date() }, $setOnInsert: { tipo: typeof valor, categoria: 'sistema' } }, { upsert: true });
    res.json({ total: alvo.length });
}));

// altera uma configuração já existente nas escolas marcadas, mantendo o tipo do valor
router.put('/config', rota(async (req, res) => {
    const chave = texto(req.body.chave, 120), Config = mongoose.model('Config').collection;
    if (/secret|token|api_?key|private|senha|password|smtp|uri|webhook|credential|hash|cript|auth|endpoint/i.test(chave)) throw new Error('Esta configuração é protegida.');
    const modelo = await Config.findOne({ chave });
    if (!modelo || (modelo.valor && typeof modelo.valor === 'object')) throw new Error('Esta configuração não pode ser editada aqui.');
    let valor = texto(req.body.valor, 200);
    if (typeof modelo.valor === 'boolean') valor = valor === 'true';
    if (typeof modelo.valor === 'number') { valor = Number(valor); if (!Number.isFinite(valor)) throw new Error('Informe um número.'); }
    if (!req.body.escolas?.length) throw new Error('Marque ao menos uma escola.');
    for (const i of await escolas(req.body.escolas))
        await Config.updateOne({ chave, instituicao: i._id }, { $set: { valor, updatedAt: new Date() }, $setOnInsert: { tipo: modelo.tipo, categoria: modelo.categoria } }, { upsert: true });
    res.json({ ok: true });
}));

module.exports = router;
