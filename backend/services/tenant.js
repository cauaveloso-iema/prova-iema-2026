// Separação por instituição: todo documento ganha "instituicao" e toda consulta é filtrada.
const { AsyncLocalStorage } = require('async_hooks');
const mongoose = require('mongoose');
const jwt = require('jsonwebtoken');
const als = new AsyncLocalStorage();
const LIVRES = ['admin', 'super_admin', 'aluno'];
const cache = new Map(); // 30s

function plugin(schema) {
  // quem já tem um campo "instituicao" próprio (ex.: ParticipanteEvento, texto livre) fica de fora
  const campo = schema.options.campoTenant || 'instituicao'; // outro nome quando "instituicao" já é texto livre
  if (schema.options.semTenant || schema.path(campo)) return;
  // índices únicos passam a valer por instituição (e-mail/CPF do usuário continuam globais)
  if (!schema.path('role') || !schema.path('password')) {
    for (const [campos, op] of schema._indexes) if (op.unique) campos[campo] = 1;
    schema.eachPath((p, t) => {
      if (p === '_id' || !t.options.unique) return;
      const op = { unique: true };
      if (t.options.sparse) op.partialFilterExpression = { [p]: { $exists: true } };
      delete t.options.unique; delete t.options.sparse; delete t._index;
      schema.index({ [p]: 1, [campo]: 1 }, op);
    });
  }
  schema.add({ [campo]: { type: mongoose.Schema.Types.ObjectId, ref: 'Instituicao', index: true } });
  schema.pre(/^(find|count|distinct|update|delete|replace)/, function () {
    const s = als.getStore();
    // o próprio usuário logado sempre é encontrado, mesmo gerenciando outra instituição
    const proprio = s?.eu && this.model?.modelName === 'User' && String(this.getFilter()._id) === s.eu;
    if (s?.filtro && this.where && !proprio) this.where({ [campo]: s.filtro });
  });
  // upsert fora de requisição (cron, inicialização) nasce na instituição padrão
  schema.pre(/^(updateOne|updateMany|findOneAndUpdate)$/, async function () {
    if (als.getStore() || !this.getOptions().upsert || this.getFilter()[campo]) return;
    const id = await idPadrao();
    if (id) this.setUpdate(Array.isArray(this.getUpdate()) ? this.getUpdate()
      : { ...this.getUpdate(), $setOnInsert: { ...this.getUpdate()?.$setOnInsert, [campo]: id } });
  });
  schema.pre('aggregate', function () {
    const id = als.getStore()?.filtro;
    if (id) this.pipeline().unshift({ $match: { [campo]: new mongoose.Types.ObjectId(id) } });
  });
  const marcar = d => { const s = als.getStore(); if (!d[campo] && s) d[campo] = s.filtro || s.padrao; };
  // fora de requisição (cron, agendadores) grava na instituição padrão, senão o registro some das telas
  schema.pre('validate', async function () {
    marcar(this);
    if (!this[campo] && !als.getStore()) this[campo] = await idPadrao();
  });
  // não deixa criar usuário com perfil desabilitado na instituição
  if (schema.path('password')) schema.pre('validate', async function () {
    if (!this.isNew && !this.isModified('role')) return;
    const inst = this.instituicao && await buscar(String(this.instituicao));
    if (inst && !LIVRES.includes(this.role) && !inst.perfis.includes(this.role))
      this.invalidate('role', 'Perfil não habilitado nesta instituição');
  });
  schema.pre('insertMany', function (next, docs) { [].concat(docs).forEach(marcar); next(); });
}

async function idPadrao() {
  return (await buscar(process.env.INSTITUICAO_PADRAO || 'iema-centro'))?._id;
}

async function buscar(chave) {
  const c = cache.get(chave);
  if (c && c.ate > Date.now()) return c.v;
  const v = await mongoose.model('Instituicao')
    .findOne(mongoose.isValidObjectId(chave) ? { _id: chave } : { slug: chave }).lean();
  cache.set(chave, { v, ate: Date.now() + 30000 });
  return v;
}

// domínio de e-mail da instituição (vazio = qualquer e-mail válido)
async function emailValido(email, instId) {
  const s = als.getStore();
  const ref = instId || s?.filtro || s?.padrao;
  const inst = ref ? await buscar(String(ref)) : null;
  const v = String(email || '').toLowerCase().trim();
  const { dominioEmail } = require('../regras')(inst || { slug: 'iema-centro' });
  return dominioEmail ? v.endsWith('@' + dominioEmail) : /^\S+@\S+\.\S+$/.test(v);
}

async function instAtual() {
  const s = als.getStore(), ref = s?.filtro || s?.padrao;
  return ref ? buscar(String(ref)) : null;
}
async function msgEmail() {
  const i = await instAtual();
  const d = i ? require('../regras')(i).dominioEmail : 'iemasaoluiscentro.net';
  return d ? `Somente emails institucionais (@${d}) são permitidos` : 'Email inválido';
}
// IEMA Centro sempre tem cursos; as demais, conforme o cadastro
async function temCursos() {
  const i = await instAtual();
  return !i || i.slug === 'iema-centro' || (i.modulos || []).includes('cursos');
}

async function middleware(req, res, next) {
  try {
    let user = null, eu = null;
    try {
      const d = jwt.verify((req.headers.authorization || '').split(' ')[1], process.env.JWT_SECRET);
      eu = String(d.id);
      user = await mongoose.model('User').findById(d.id).select('role instituicao').lean();
    } catch (_) { /* anônimo */ }
    const padrao = await buscar(process.env.INSTITUICAO_PADRAO || 'iema-centro');
    let ref = req.headers['x-instituicao'] || req.query.instituicao;
    if (!ref) try { ref = new URL(req.headers.referer).searchParams.get('instituicao'); } catch (_) {}

    // escolha feita na tela de cadastro (o login procura em todas, pelo e-mail)
    if (!user && !ref && !req.path.startsWith('/api/auth/login')) ref = (req.headers.cookie || '').match(/(?:^|; )inst_pub=([a-z0-9-]+)/)?.[1];

    let inst;
    if (user?.role === 'super_admin') {
      ref = ref || req.cookies?.inst;
      inst = ref ? await buscar(ref) : null; // sem escolha = vê tudo
    } else if (user) {
      inst = user.instituicao ? await buscar(String(user.instituicao)) : padrao;
    } else {
      inst = ref ? await buscar(ref) : padrao;
    }
    if (user && user.role !== 'super_admin' && inst) {
      if (!inst.ativo) return res.status(403).json({ success: false, error: 'Instituição desativada.' });
      if (!LIVRES.includes(user.role) && !inst.perfis.includes(user.role))
        return res.status(403).json({ success: false, error: 'Perfil não habilitado nesta instituição.' });
    }
    // login/cadastro sem instituição informada procura em todas
    const semFiltro = !user && !ref && req.path.startsWith('/api/auth');
    const id = v => v && String(v._id);
    als.run({ filtro: semFiltro ? null : id(inst), padrao: id(inst) || id(padrao), eu }, next);
  } catch (e) { next(e); }
}
const atual = () => als.getStore()?.filtro;
// tarefas automáticas: roda uma vez para cada escola ativa, sem misturar dados
async function porEscola(fn) {
  for (const i of await mongoose.model('Instituicao').find({ ativo: true }).select('_id').lean()) {
    const id = String(i._id);
    await als.run({ filtro: id, padrao: id }, async () => await fn())
      .catch(e => console.error('Tarefa automática, escola', id, e.message));
  }
}
module.exports = { porEscola, msgEmail, temCursos, atual, emailValido, plugin, middleware, limparCache: () => cache.clear() };
