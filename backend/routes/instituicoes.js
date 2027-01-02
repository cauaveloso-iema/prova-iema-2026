const router = require('express').Router();
const mongoose = require('mongoose');
const auth = require('../middleware/auth');
const Inst = require('../models/Instituicao');
const User = require('../models/User');
const regras = require('../regras');
const PERFIS = require('../constants/perfis');
const { limparCache, atual } = require('../services/tenant');

// contagem direta na coleção, sem o filtro da instituição selecionada
const campo = m => m?.schema.options.campoTenant || 'instituicao';
const conta = (m, id) => mongoose.models[m] ? mongoose.models[m].collection.countDocuments({ [campo(mongoose.models[m])]: id }) : 0;
const POR_DADOS = { cursos: 'Curso', eixos: 'Eixo' }; // turmas, provas e resultados são de todas
const POR_PERFIL = { 'assistente-social': 'assistente-social', biblioteca: 'biblioteca', 'coordenacao-patio': 'coordenacao_patio', 'cozinha-monitoramento': 'cozinha',
  'enfermaria-monitoramento': 'enfermaria', 'gestao-adm': 'gestao-adm', 'gestao-geral': 'gestao_geral', protagonismo: 'protagonismo', psicologia: 'psicologia',
  recepcao: 'recepcao', secretaria: 'secretaria', 'setor-pedagogico': 'setor_pedagogico', supervisao: 'supervisao' };
// menu do admin que não se aplica a esta instituição
async function ocultas(i) {
  if (i.slug === 'iema-centro') return []; // nada muda no IEMA Centro
  const out = Object.keys(POR_PERFIL).filter(s => !i.perfis.includes(POR_PERFIL[s]));
  for (const [s, m] of Object.entries(POR_DADOS))
    if (!(i.modulos || []).includes(s === 'resultados' ? 'provas' : s) && !await conta(m, i._id)) out.push(s);
  return out;
}

// lista pública para a tela de cadastro
router.get('/publicas', async (req, res) => {
  try { res.json(await Inst.find({ ativo: true }).select('nome slug -_id').sort('nome').lean()); }
  catch (e) { res.status(500).json({ error: 'Falha ao listar instituições.' }); }
});

// cadastro: descobre a escola pelo domínio do e-mail ("link" = ?instituicao= do convite)
router.get('/por-email', async (req, res) => {
  try {
    const dominio = String(req.query.email || '').toLowerCase().trim().split('@')[1];
    if (!dominio) return res.json([]);
    const ativas = (await Inst.find({ ativo: true }).select('nome slug email dominioEmail regras').sort('nome').lean())
      .map(i => ({ nome: i.nome, slug: i.slug, dominio: regras(i).dominioEmail }));
    const doDominio = ativas.filter(i => i.dominio === dominio);
    const abertas = ativas.filter(i => !i.dominio); // sem domínio próprio: aceitam qualquer e-mail
    const convite = [...doDominio, ...abertas].find(i => i.slug === req.query.link);
    const lista = convite ? [convite] : doDominio.length ? doDominio : abertas;
    res.json(lista.map(({ nome, slug }) => ({ nome, slug })));
  } catch (e) { res.status(500).json({ error: 'Falha ao identificar a instituição.' }); }
});

// instituição em uso + (só super_admin) lista para trocar
router.get('/atual', auth, async (req, res) => {
  try {
    const id = atual();
    const inst = id ? await Inst.findById(id).select('nome slug perfis modulos jornada etapas turnos logo cor dominioEmail').lean() : null;
    res.json({ regras: inst ? regras(inst) : null, atual: inst, // áreas do servidor inteiro: fora do menu do admin
      ocultas: [...(inst ? await ocultas(inst) : []), ...(req.userRole === 'super_admin' ? [] : ['monitoramento', 'omr-debug', 'onesignal'])],
      lista: req.userRole === 'super_admin' ? await Inst.find().select('nome').sort('nome').lean() : null,
      perfis: PERFIS });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

router.use(auth, (req, res, next) => req.userRole === 'super_admin' ? next() : res.status(403).json({ error: 'Apenas super_admin.' }));
const rota = fn => (req, res) => fn(req, res).catch(e => res.status(400).json({ error: e.code === 11000 ? 'Registro duplicado.' : e.message }));
const dados = b => Object.fromEntries(['nome', 'tipo', 'cidade', 'dominioEmail', 'perfis', 'modulos', 'ativo', 'uf', 'endereco', 'telefone', 'email', 'diretor', 'inep', 'cnpj', 'jornada', 'etapas', 'turnos', 'cor', 'logo', 'regras'].filter(k => k in b).map(k => [k, b[k]]));

router.use(require('./central-gestao'));
router.get('/', rota(async (req, res) => {
  // coleção direta: a visão geral precisa contar todas, mesmo com uma instituição selecionada
  const contagem = await User.collection.aggregate([{ $group: { _id: { i: '$instituicao', r: '$role' }, n: { $sum: 1 } } }]).toArray();
  const lista = await Inst.find().sort('nome').lean();
  res.json({ perfis: PERFIS, instituicoes: lista.map(i => ({ ...i,
    usuarios: Object.fromEntries(contagem.filter(c => String(c._id.i) === String(i._id)).map(c => [c._id.r, c.n])) })) });
}));
// números por instituição (coleções diretas: ignora a instituição selecionada)
router.get('/painel', rota(async (req, res) => {
  const agora = new Date(), semana = new Date(agora - 7 * 864e5);
  const se = c => ({ $sum: { $cond: [c, 1, 0] } });
  const equipe = { $ne: ['$role', 'aluno'] };
  const grupos = await User.collection.aggregate([{ $group: {
    _id: { i: '$instituicao', r: '$role' }, total: { $sum: 1 },
    inativos: se({ $eq: ['$ativo', false] }),
    acessos7d: se({ $gte: ['$lastLogin', semana] }),
    bloqueados: se({ $gt: ['$lockUntil', agora] }),
    senhaPendente: se({ $eq: ['$forcePasswordChange', true] }),
    equipeSem2fa: se({ $and: [equipe, { $ne: ['$twoFactorEnabled', true] }] })
  } }]).toArray();
  const contar = async nome => mongoose.models[nome]
    ? mongoose.models[nome].collection.aggregate([{ $group: { _id: '$instituicao', n: { $sum: 1 } } }]).toArray() : [];
  const [turmas, provas, resultados] = await Promise.all(['Turma', 'Prova', 'Resultado'].map(contar));
  const dados = { turmas, provas, resultados };
  const campos = ['total', 'inativos', 'acessos7d', 'bloqueados', 'senhaPendente', 'equipeSem2fa'];
  const lista = await Inst.find().sort('nome').lean();
  res.json(lista.map(i => {
    const meus = grupos.filter(g => String(g._id.i) === String(i._id));
    const out = { ...i, perfisUsuarios: Object.fromEntries(meus.map(g => [g._id.r, g.total])) };
    campos.forEach(c => out[c] = meus.reduce((t, g) => t + g[c], 0));
    for (const [k, v] of Object.entries(dados)) out[k] = v.find(x => String(x._id) === String(i._id))?.n || 0;
    return out;
  }));
}));
// tudo o que a instituição tem: só volta o que existe
router.get('/:id/detalhe', rota(async (req, res) => {
  const inst = await Inst.findById(req.params.id).lean();
  if (!inst) throw new Error('Instituição não encontrada.');
  // todas as contagens e listas ao mesmo tempo
  const registros = Object.fromEntries((await Promise.all(Object.keys(mongoose.models).filter(m => !['Instituicao', 'User'].includes(m))
    .map(async m => [m, await conta(m, inst._id)]))).filter(([, n]) => n));
  const listar = (m, campos, extra = {}) => mongoose.models[m] ? mongoose.models[m].collection
    .find({ instituicao: inst._id, ...extra }, { projection: campos }).limit(500).toArray() : [];
  const [config, eixos, cursos, turmas, equipe] = await Promise.all([configuracoes({ instituicao: inst._id }),
    listar('Eixo', { nome: 1 }), listar('Curso', { nome: 1, codigo: 1 }), listar('Turma', { nome: 1, codigo: 1, ano: 1 }),
    listar('User', { nome: 1, email: 1, role: 1, ativo: 1, lockUntil: 1, forcePasswordChange: 1, twoFactorEnabled: 1, _id: 0 }, { role: { $ne: 'aluno' } })]);
  res.json({ inst, registros, configuracoes: config, eixos, cursos, turmas, equipe });
}));
// cria os usuários informados no cadastro; um erro não impede os demais
async function criarEquipe(instituicao, equipe = []) {
  const avisos = [];
  for (const { nome, email, telefone, senha, role } of equipe) try {
    if (!['admin', ...PERFIS].includes(role)) throw new Error('Perfil inválido.');
    await User.create({ nome, email, telefone, password: senha, role, instituicao, forcePasswordChange: true });
  } catch (e) { avisos.push(`${email}: ${e.code === 11000 ? 'já cadastrado' : e.message}`); }
  return avisos;
}
// configurações gravadas no banco; valores secretos nunca saem do servidor
const SECRETO = /secret|token|api_?key|private|senha|password|smtp|uri|webhook|credential|hash|cript|auth|p256dh|endpoint/i;
const limpar = (v, chave = '') => {
  if (SECRETO.test(chave)) return '(oculto)';
  if (Array.isArray(v)) return v.map(x => limpar(x));
  if (v && typeof v === 'object' && v.constructor === Object)
    return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, limpar(x, k)]));
  return v;
};
const texto = v => (typeof v === 'object' ? JSON.stringify(v) : String(v ?? '')).slice(0, 200);
async function configuracoes(filtro = {}) {
  if (!mongoose.models.Config) return [];
  const l = await mongoose.models.Config.collection.find(filtro).limit(1000).toArray();
  return l.map(c => ({ chave: c.chave, instituicao: c.instituicao, valor: texto(limpar(c.valor, c.chave)) }));
}
// configurações que cada módulo guarda na própria coleção
const DE_MODULO = ['ConfiguracaoBiblioteca', 'ConfiguracaoVisita', 'ConfiguracaoProtagonismo', 'ConfiguracaoInscricao',
  'PushSettings', 'CameraConfig', 'EventoConfigAvaliacao', 'PermissaoModulo', 'TotemConfig'];
async function configuracoesModulos() {
  const out = [];
  for (const m of DE_MODULO) for (const d of await mongoose.models[m]?.collection.find().limit(100).toArray() || []) {
    const { _id, __v, instituicao, createdAt, updatedAt, ...resto } = d;
    const plano = JSON.parse(JSON.stringify(resto)); // datas e IDs viram texto
    out.push({ modulo: m, instituicao, campos: Object.entries(plano).map(([k, v]) => [k, texto(limpar(v, k))]) });
  }
  return out;
}
// só informa se está configurado; nunca o valor
const INTEGRACOES = {
  'Envio de e-mail': ['RESEND_API_KEY', 'EMAIL_USER', 'BREVO_USER'], 'Notificações OneSignal': ['ONESIGNAL_APP_ID'],
  'Notificações no navegador (VAPID)': ['VAPID_PUBLIC_KEY'], 'IA Groq': ['GROQ_API_KEY'], 'IA OpenRouter': ['OPENROUTER_API_KEY'],
  'Google Docs': ['GOOGLE_CLIENT_ID'], 'SMS e WhatsApp (Twilio)': ['TWILIO_ACCOUNT_SID'], 'Criptografia de dados': ['ENCRYPTION_KEY'],
  'Criptografia de atendimentos': ['ATENDIMENTO_ENCRYPTION_KEY'], 'Criptografia de backups': ['BACKUP_ENCRYPTION_KEY'],
  'Cópia de backup na nuvem': ['BACKUP_S3_BUCKET'], 'Encarregado de dados (DPO)': ['DPO_EMAIL']
};
router.get('/sistema', rota(async (req, res) => {
  const db = mongoose.connection.db, colecoes = new Map();
  const modelos = Object.values(mongoose.models).filter(m => m.modelName !== 'Instituicao');
  // todo módulo aparece, mesmo sem nenhum registro
  for (const m of modelos) colecoes.set(m.collection.name,
    { nome: m.collection.name, modelo: m.modelName, separada: /ObjectI[dD]/.test(m.schema.paths[campo(m)]?.instance), campo: campo(m),
      total: 0, porInstituicao: {}, semEscola: 0, tamanho: 0, indices: 0 });
  await Promise.all((await db.listCollections({ type: 'collection' }).toArray()).map(async ({ name }) => {
    if (name.startsWith('system.') || name === Inst.collection.name) return;
    const c = colecoes.get(name) || { nome: name, separada: false, porInstituicao: {} };
    const col = db.collection(name);
    const g = await col.aggregate([{ $group: { _id: { $cond: [{ $eq: [{ $type: '$' + (c.campo || 'instituicao') }, 'objectId'] }, '$' + (c.campo || 'instituicao'), null] }, n: { $sum: 1 } } }]).toArray();
    const [st] = await col.aggregate([{ $collStats: { storageStats: {} } }]).toArray().catch(() => []);
    c.total = g.reduce((t, x) => t + x.n, 0);
    c.porInstituicao = Object.fromEntries(g.filter(x => x._id).map(x => [String(x._id), x.n]));
    c.semEscola = g.find(x => !x._id)?.n || 0;
    c.tamanho = st?.storageStats?.size || 0;
    c.indices = st?.storageStats?.nindexes || 0;
    colecoes.set(name, c);
  }));
  let backups = null;
  try { backups = (await require('../services/backup-service').listarBackups()).map(b => ({ nome: b.nome, data: b.data, tipo: b.tipo, tamanho: b.tamanho, documentos: b.totalDocumentos, nuvem: b.offsite })); }
  catch (_) { /* a tela avisa que não foi possível listar */ }
  const st = await db.stats().catch(() => ({}));
  const lista = [...colecoes.values()].sort((a, b) => b.total - a.total);
  res.json({ banco: { nome: db.databaseName, colecoes: lista.length, documentos: st.objects, dados: st.dataSize, disco: st.storageSize, indices: st.indexSize },
    servidor: { ambiente: process.env.NODE_ENV || 'development', node: process.version, ativoHaHoras: Math.round(process.uptime() / 360) / 10 },
    integracoes: Object.entries(INTEGRACOES).map(([nome, v]) => [nome, v.some(k => process.env[k])]),
    colecoes: lista, backups, configuracoes: await configuracoes(), modulos: await configuracoesModulos() });
}));
router.post('/', rota(async (req, res) => {
  const i = await Inst.create({ ...dados(req.body), slug: req.body.slug });
  res.status(201).json({ _id: i._id, avisos: await criarEquipe(i._id, req.body.equipe) });
}));
router.put('/:id', rota(async (req, res) => {
  if (req.body.ativo === false && await Inst.exists({ _id: req.params.id, slug: 'iema-centro' }))
    throw new Error('O IEMA Centro é a instituição principal e não pode ser desativado.');
  const i = await Inst.findByIdAndUpdate(req.params.id, dados(req.body), { new: true, runValidators: true });
  if (!i) throw new Error('Instituição não encontrada.');
  limparCache();
  res.json({ _id: i._id, avisos: await criarEquipe(i._id, req.body.equipe) });
}));
router.post('/:id/admin', rota(async (req, res) => {
  if (!await Inst.exists({ _id: req.params.id })) throw new Error('Instituição não encontrada.');
  const { nome, email, telefone, senha } = req.body;
  await User.create({ nome, email, telefone, password: senha, role: 'admin', instituicao: req.params.id, forcePasswordChange: true });
  res.status(201).json({ success: true });
}));
module.exports = router;