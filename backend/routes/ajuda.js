// Chamados do botão "Preciso de Ajuda"
const express = require('express');
const crypto = require('crypto');
const rateLimit = require('express-rate-limit');
const multer = require('multer');
const mongoose = require('mongoose');
const Chamado = require('../models/Chamado');
const User = require('../models/User');
const Notificacao = require('../models/Notificacao');

const { criptografar, descriptografar } = require('../utils/criptografia');
const auth = require('../middleware/auth');

const router = express.Router();
const cifrar = v => v ? criptografar(v) : '';
// Índice cego (HMAC): permite procurar sem guardar o dado aberto
const hash = v => crypto.createHmac('sha256', process.env.ATENDIMENTO_ENCRYPTION_KEY)
    .update(String(v).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()).digest('hex');
// ---- Pesquisa sobre dados criptografados: guarda HMAC do começo de cada palavra ----
const POR_PAGINA = 20;
const semAcento = v => String(v ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
const palavras = v => semAcento(v).split(/[^a-z0-9]+/).filter(p => p.length >= 3).map(p => p.slice(0, 20));
function indiceBusca(nome, telefone, email) {
    const termos = new Set();
    for (const p of [...palavras(nome), ...palavras(String(email || '').split('@')[0])]) {
        for (let i = 3; i <= p.length; i++) termos.add(p.slice(0, i));
    }
    const tel = String(telefone || '').replace(/\D/g, '');
    for (const t of [tel, tel.slice(2), tel.slice(-8), tel.slice(-4)]) if (t.length >= 4) termos.add(t);
    if (email) termos.add(semAcento(email));
    return [...termos].map(hash);
}
// Chamados antigos ganham o índice na primeira pesquisa
let indexando;
const indexarAntigos = () => indexando ||= (async () => {
    const antigos = Chamado.find({ busca: { $exists: false } }).select('nome telefone email').lean().cursor();
    for await (const c of antigos) {
        await Chamado.updateOne({ _id: c._id },
            { $set: { busca: indiceBusca(descriptografar(c.nome), descriptografar(c.telefone), descriptografar(c.email)) } },
            { timestamps: false }); // não muda a data de atualização
    }
})().catch(e => { indexando = null; throw e; });

function filtroBusca(q) {
    const texto = semAcento(q);
    const termos = /^[\d\s()+.-]+$/.test(texto) ? [texto.replace(/\D/g, '')].filter(t => t.length >= 4)
        : texto.includes('@') ? [texto] : palavras(texto);
    const protocolo = { protocolo: new RegExp(texto.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i') };
    return { $or: [protocolo, ...(termos.length ? [{ busca: { $all: termos.map(hash) } }] : [])] };
}
// Mesma regra do painel para saber de qual sistema veio o chamado
function filtroSistema(nome) {
    const ev = /^Sistema de Eventos/, ins = /^Sistema de Inscrições/;
    const telasIns = /Socioeconômica|Gestão de Inscrições|Biometria/, telasEv = /Eventos|Avaliador|Coordenador|Minhas Inscrições/;
    const inscricoes = { $or: [{ pagina: ins }, { $and: [{ pagina: { $not: ev } }, { pagina: telasIns }] }] };
    const eventos = { $or: [{ pagina: ev }, { $and: [{ pagina: { $not: ins } }, { pagina: { $not: telasIns } }, { pagina: telasEv }] }] };
    return { 'Inscrições': inscricoes, Eventos: eventos, Portal: { $nor: [inscricoes, eventos] } }[nome];
}

// ---- Anexos (opcionais e temporários) ----
const { Anexo } = Chamado;
const DIAS = Number(process.env.CHAMADO_ANEXO_DIAS) || 30;
const DIAS_RESOLVIDO = Number(process.env.CHAMADO_ANEXO_DIAS_RESOLVIDO) || 7;
const MAX_MB = 5, MAX_POR_MENSAGEM = 3, MAX_POR_CHAMADO = 10;
const daqui = dias => new Date(Date.now() + dias * 86400000);
const comeca = (b, hex) => b.subarray(0, hex.length / 2).toString('hex') === hex;
// O tipo é decidido pelo conteúdo do arquivo, não pelo que o navegador informa
const tipoDe = ({ buffer: b, originalname }) => {
    if (comeca(b, 'ffd8ff')) return 'image/jpeg';
    if (comeca(b, '89504e47')) return 'image/png';
    if (comeca(b, '52494646') && b.subarray(8, 12).toString() === 'WEBP') return 'image/webp';
    if (comeca(b, '25504446')) return 'application/pdf';
    if (comeca(b, '504b0304') && /\.docx$/i.test(originalname)) return 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
    if (comeca(b, 'd0cf11e0') && /\.doc$/i.test(originalname)) return 'application/msword';
    return null;
};
const chave = () => crypto.createHash('sha256').update('anexo:' + process.env.ATENDIMENTO_ENCRYPTION_KEY).digest();
const cifrarArquivo = dados => {
    const iv = crypto.randomBytes(12);
    const c = crypto.createCipheriv('aes-256-gcm', chave(), iv);
    const corpo = Buffer.concat([c.update(dados), c.final()]);
    return Buffer.concat([iv, c.getAuthTag(), corpo]);
};
const decifrarArquivo = b => {
    const d = crypto.createDecipheriv('aes-256-gcm', chave(), b.subarray(0, 12));
    d.setAuthTag(b.subarray(12, 28));
    return Buffer.concat([d.update(b.subarray(28)), d.final()]);
};
const receber = multer({ storage: multer.memoryStorage(), limits: { fileSize: MAX_MB * 1048576, files: MAX_POR_MENSAGEM, fields: 20 } })
    .array('arquivos', MAX_POR_MENSAGEM);
const anexos = (req, res, next) => receber(req, res, e => {
    if (!e) {
        if ((req.files || []).every(tipoDe)) return next();
        return res.status(400).json({ error: 'Envie apenas imagem (JPG, PNG, WEBP), PDF ou Word.' });
    }
    res.status(400).json({ error: e.code === 'LIMIT_FILE_SIZE' ? `Cada arquivo pode ter até ${MAX_MB} MB.` : `Envie até ${MAX_POR_MENSAGEM} arquivos por mensagem.` });
});
const passouDoLimite = (c, req) =>
    c.mensagens.reduce((n, m) => n + (m.anexos?.length || 0), 0) + (req.files?.length || 0) > MAX_POR_CHAMADO;
const ERRO_LIMITE = { error: `Este chamado aceita até ${MAX_POR_CHAMADO} arquivos.` };
async function guardar(chamadoId, files = []) {
    const expiraEm = daqui(DIAS);
    const itens = files.map(f => ({
        id: new mongoose.Types.ObjectId(),
        nome: cifrar(Buffer.from(f.originalname, 'latin1').toString('utf8').slice(-100)),
        tipo: tipoDe(f), tamanho: f.size, expiraEm
    }));
    if (itens.length) await Anexo.insertMany(itens.map((a, i) => ({ _id: a.id, chamadoId, dados: cifrarArquivo(files[i].buffer), expiraEm })));
    return itens;
}
const listar = m => (m.anexos || []).map(a => ({ id: String(a.id), nome: descriptografar(a.nome), tamanho: a.tamanho, expiraEm: a.expiraEm }));
async function baixar(c, anexoId, res) {
    const meta = c.mensagens.flatMap(m => [...(m.anexos || [])]).find(a => String(a.id) === anexoId);
    const a = meta && await Anexo.findOne({ _id: meta.id, chamadoId: c._id, expiraEm: { $gt: new Date() } });
    if (!a) return res.status(404).json({ error: 'Arquivo não encontrado ou já expirado.' });
    res.set({
        'Content-Type': meta.tipo, 'X-Content-Type-Options': 'nosniff', 'Cache-Control': 'no-store',
        'Content-Disposition': `attachment; filename*=UTF-8''${encodeURIComponent(descriptografar(meta.nome))}`
    });
    res.send(decifrarArquivo(a.dados));
}

const abrirDados = c => {
    const d = c.toObject ? c.toObject() : c;
    for (const k of ['nome', 'telefone', 'email', 'turma', 'curso']) d[k] = descriptografar(d[k]);
    d.mensagens = d.mensagens.map(m => ({ ...m, nome: descriptografar(m.nome), texto: descriptografar(m.texto), anexos: listar(m) }));
    delete d.nomeHash;
    delete d.telefoneHash;
    return d;
};
const opcional = (req, res, next) => req.headers.authorization ? auth(req, res, next) : next();
// A escola pode sair toda pelo mesmo IP, por isso os limites não são muito baixos
const limitar = (limit, minutos) => rateLimit({ windowMs: minutos * 60000, limit, message: { error: 'Muitas tentativas. Aguarde um pouco.' } });
const limiteEnvio = limitar(20, 60);
const limiteConsulta = limitar(900, 15);
const limpar = (v, max) => String(v ?? '').trim().slice(0, max);
const rota = fn => (req, res) => fn(req, res).catch(e => {
    console.error('❌ Chamados:', e.message);
    res.status(500).json({ error: 'Não foi possível concluir. Tente novamente.' });
});
const gerarProtocolo = () => 'EP-' + Array.from({ length: 7 }, () => '23456789ABCDEFGHJKLMNPQRSTUVWXYZ'[crypto.randomInt(32)]).join('');
const publico = c => ({
    protocolo: c.protocolo, status: c.status, categoria: c.categoria, tema: c.tema, criadoEm: c.createdAt, atualizadoEm: c.updatedAt,
    mensagens: c.mensagens.map(m => ({ autor: m.autor, texto: descriptografar(m.texto), data: m.data, anexos: listar(m) }))
});

async function avisarEquipe(chamado, titulo) {
    try {
        const equipe = await User.find({ role: { $in: ['admin', 'super_admin'] }, ativo: { $ne: false } }).select('_id');
        await Notificacao.insertMany(equipe.map(u => ({
            usuarioId: u._id, tipo: 'sistema', titulo, icone: '🎧',
            mensagem: `${chamado.protocolo}. Veja em Sistema > Chamados.`,
            dados: { chamadoId: chamado._id }
        })));
    } catch (e) { console.error('❌ Aviso de chamado:', e.message); }
}

// Só quem abriu pelo perfil tem usuarioId; chamados das páginas públicas não geram aviso
async function avisarSolicitante(chamado) {
    if (!chamado.usuarioId) return;
    try {
        await Notificacao.create({
            usuarioId: chamado.usuarioId, tipo: 'sistema', titulo: 'Seu chamado foi respondido',
            mensagem: `O chamado ${chamado.protocolo} recebeu uma resposta do suporte.`,
            icone: 'fa-headset', cor: '#2563eb', link: `#chamado=${chamado.protocolo}`,
            dados: { chamadoId: chamado._id }
        });
    } catch (e) { console.error('❌ Aviso ao solicitante:', e.message); }
}

// Recuperação: nome completo e telefone precisam ser os do mesmo cadastro
const juntarEspacos = v => limpar(v, 120).replace(/\s+/g, ' ');

router.post('/recuperar', limitar(15, 15), rota(async (req, res) => {
    const nome = juntarEspacos(req.body?.nome);
    const telefone = limpar(req.body?.telefone, 20).replace(/\D/g, '');
    if (nome.length < 3 || telefone.length < 10) {
        return res.status(400).json({ error: 'Informe o nome completo e o telefone com DDD.' });
    }
    // A comparação do nome ignora maiúsculas e acentos
    const achados = await Chamado.find({ nomeHash: hash(nome), telefoneHash: hash(telefone), usuarioId: null })
        .sort({ createdAt: -1 }).limit(10);
    if (!achados.length) return res.status(404).json({ error: 'Os dados não conferem com nenhum chamado.' });
    res.json(achados.map(c => ({ protocolo: c.protocolo, status: c.status, criadoEm: c.createdAt })));
}));

// Equipe (antes de /:protocolo)
const equipe = [auth, require('../middleware/admin')];

router.get('/admin', equipe, rota(async (req, res) => {
    const q = k => limpar(req.query[k], 120);
    const condicoes = [];
    if (q('status')) condicoes.push({ status: q('status') });
    if (q('perfil')) condicoes.push({ perfil: q('perfil') });
    const sistema = filtroSistema(q('sistema'));
    if (sistema) condicoes.push(sistema);
    if (q('busca')) {
        await indexarAntigos();
        condicoes.push(filtroBusca(q('busca')));
    }
    const filtro = condicoes.length ? { $and: condicoes } : {};
    const [total, totais, perfis] = await Promise.all([
        Chamado.countDocuments(filtro),
        Chamado.aggregate([{ $group: { _id: '$status', n: { $sum: 1 } } }]),
        Chamado.distinct('perfil')
    ]);
    const paginas = Math.max(1, Math.ceil(total / POR_PAGINA));
    const pagina = Math.min(paginas, Math.max(1, parseInt(req.query.pagina, 10) || 1));
    // Só o resumo: as mensagens vêm quando o chamado é aberto
    const chamados = await Chamado.find(filtro).select('-mensagens -nomeHash -telefoneHash')
        .sort({ updatedAt: -1, _id: -1 }).skip((pagina - 1) * POR_PAGINA).limit(POR_PAGINA).lean();
    chamados.forEach(c => { for (const k of ['nome', 'telefone', 'email']) c[k] = descriptografar(c[k]); });
    res.json({ chamados, total, pagina, paginas, perfis, totais: Object.fromEntries(totais.map(t => [t._id, t.n])) });
}));

router.get('/admin/:id', equipe, rota(async (req, res) => {
    const c = await Chamado.findById(req.params.id);
    if (!c) return res.status(404).json({ error: 'Chamado não encontrado.' });
    res.json(abrirDados(c));
}));

router.get('/admin/:id/anexos/:anexoId', equipe, rota(async (req, res) => {
    const c = await Chamado.findById(req.params.id);
    if (!c) return res.status(404).json({ error: 'Chamado não encontrado.' });
    await baixar(c, req.params.anexoId, res);
}));

router.patch('/admin/:id', equipe, anexos, rota(async (req, res) => {
    const c = await Chamado.findById(req.params.id);
    if (!c) return res.status(404).json({ error: 'Chamado não encontrado.' });
    const texto = limpar(req.body.resposta, 1000);
    if (texto || req.files?.length) {
        if (passouDoLimite(c, req)) return res.status(400).json(ERRO_LIMITE);
        c.mensagens.push({ autor: 'equipe', nome: cifrar(req.userNome), texto: cifrar(texto || 'Arquivo enviado.'), anexos: await guardar(c._id, req.files) });
        if (c.status === 'aberto') c.status = 'em_andamento';
    }
    if (req.body.status) c.status = req.body.status;
    if (req.body.prioridade) c.prioridade = req.body.prioridade;
    // Resolvido: os arquivos passam a durar menos
    if (c.status === 'resolvido') {
        const limite = daqui(DIAS_RESOLVIDO);
        await Anexo.updateMany({ chamadoId: c._id }, { $min: { expiraEm: limite } });
        c.mensagens.forEach(m => m.anexos?.forEach(a => { if (a.expiraEm > limite) a.expiraEm = limite; }));
    }
    c.naoLidoEquipe = false;
    await c.save();
    if (texto || req.files?.length) await avisarSolicitante(c);
    res.json(abrirDados(c));
}));

// Exclusão definitiva: só o super admin, e só depois de resolvido
router.delete('/admin/:id', equipe, rota(async (req, res) => {
    const u = await User.findById(req.userId).select('role').lean();
    if (u?.role !== 'super_admin') return res.status(403).json({ error: 'Somente o super admin pode excluir chamados.' });
    const c = await Chamado.findById(req.params.id).select('status protocolo');
    if (!c) return res.status(404).json({ error: 'Chamado não encontrado.' });
    if (c.status !== 'resolvido') return res.status(400).json({ error: 'Marque o chamado como resolvido antes de excluir.' });
    await Anexo.deleteMany({ chamadoId: c._id });
    await Notificacao.deleteMany({ 'dados.chamadoId': c._id });
    await c.deleteOne();
    console.log(`🗑️ Chamado ${c.protocolo} excluído por ${req.userId}`);
    res.json({ ok: true });
}));

router.get('/meus', auth, rota(async (req, res) => {
    const meus = await Chamado.find({ usuarioId: req.userId }).sort({ updatedAt: -1 }).limit(200);
    res.json(meus.map(publico));
}));

async function dadosDaConta(id) {
    const u = await User.findById(id);
    const nomeDe = async (modelo, ref) => ref ? (await require(modelo).findById(ref).select('nome').lean())?.nome : '';
    return {
        usuarioId: u._id, perfil: u.role, nome: u.nome,
        telefone: descriptografar(u.telefone) || '', email: descriptografar(u.email) || '',
        turma: await nomeDe('../models/Turma', u.turmaId) || u.turma || '',
        curso: await nomeDe('../models/Cursos', u.cursoId) || ''
    };
}

router.post('/', limiteEnvio, opcional, anexos, rota(async (req, res) => {
    const b = req.body || {};
    if (b.site) return res.status(400).json({ error: 'Envio recusado.' }); // armadilha contra robôs
    const texto = limpar(b.problema, 1000);
    if (texto.length < 10) return res.status(400).json({ error: 'Descreva o problema (mínimo de 10 letras).' });
    const categoria = limpar(b.categoria, 40) || 'Outro';
    let tema = '';
    if (b.categoria === 'Outro') {
        tema = limpar(b.tema, 60);
        if (tema.length < 3) return res.status(400).json({ error: 'Informe o tema do chamado (mínimo de 3 letras).' });
    }
    let d;
    if (req.userId) d = await dadosDaConta(req.userId); // dados vêm da conta, não do navegador
    else {
        d = {
            nome: limpar(b.nome, 100).replace(/\s+/g, ' '), telefone: limpar(b.telefone, 20).replace(/\D/g, ''),
            email: limpar(b.email, 120).toLowerCase(), turma: limpar(b.turma, 40), curso: limpar(b.curso, 60)
        };
        if (d.nome.length < 3 || d.telefone.length < 10 || !/^\S+@\S+\.\S+$/.test(d.email)) {
            return res.status(400).json({ error: 'Informe nome, telefone com DDD e e-mail válidos.' });
        }
        if (await Chamado.exists({ telefoneHash: hash(d.telefone), usuarioId: null, status: { $ne: 'resolvido' } })) {
            return res.status(409).json({ error: 'Já existe um chamado em aberto para este telefone. Use "Perdi o protocolo".' });
        }
    }
    const telefone = String(d.telefone).replace(/\D/g, '');
    const _id = new mongoose.Types.ObjectId();
    const enviados = await guardar(_id, req.files);
    const c = await Chamado.create({
        _id, ...d, nomeHash: hash(d.nome), telefoneHash: hash(telefone), busca: indiceBusca(d.nome, telefone, d.email),
        nome: cifrar(d.nome), telefone: cifrar(telefone), email: cifrar(d.email), turma: cifrar(d.turma), curso: cifrar(d.curso),
        protocolo: gerarProtocolo(), pagina: limpar(b.pagina, 100), categoria, tema,
        mensagens: [{ autor: 'usuario', nome: cifrar(d.nome), texto: cifrar(texto), anexos: enviados }]
    });
    await avisarEquipe(c, 'Novo chamado');
    res.status(201).json(publico(c));
}));

const buscar = req => Chamado.findOne({ protocolo: limpar(req.params.protocolo, 12).toUpperCase() });

const alheio = (c, req) => c.usuarioId && String(c.usuarioId) !== String(req.userId);

router.get('/:protocolo', limiteConsulta, opcional, rota(async (req, res) => {
    const c = await buscar(req);
    if (!c || alheio(c, req)) return res.status(404).json({ error: 'Protocolo não encontrado.' });
    res.json(publico(c));
}));

router.get('/:protocolo/anexos/:anexoId', limiteConsulta, opcional, rota(async (req, res) => {
    const c = await buscar(req);
    if (!c || alheio(c, req)) return res.status(404).json({ error: 'Protocolo não encontrado.' });
    await baixar(c, req.params.anexoId, res);
}));

router.post('/:protocolo/mensagens', limiteEnvio, opcional, anexos, rota(async (req, res) => {
    const c = await buscar(req);
    const texto = limpar(req.body?.texto, 1000);
    if (!c || alheio(c, req) || !texto) return res.status(400).json({ error: 'Escreva a mensagem.' });
    if (c.mensagens.length >= 100) return res.status(400).json({ error: 'Limite de mensagens atingido.' });
    if (passouDoLimite(c, req)) return res.status(400).json(ERRO_LIMITE);
    c.mensagens.push({ autor: 'usuario', nome: c.nome, texto: cifrar(texto), anexos: await guardar(c._id, req.files) });
    c.status = 'aberto';
    c.naoLidoEquipe = true;
    await c.save();
    await avisarEquipe(c, 'Nova mensagem em chamado');
    res.json(publico(c));
}));

module.exports = router;