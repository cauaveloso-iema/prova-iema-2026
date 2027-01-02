// Backup de UMA escola: só os documentos dela. "Recuperar" apenas devolve o que foi apagado,
// nunca sobrescreve nem exclui nada.
const fs = require('fs'), fsp = fs.promises, path = require('path'), zlib = require('zlib'), crypto = require('crypto');
const { pipeline } = require('stream/promises');
const { Readable } = require('stream');
const mongoose = require('mongoose');
const { filtroColecao } = require('./escopo');

const PASTA = path.join(process.env.BACKUP_DIR ? path.resolve(process.env.BACKUP_DIR) : path.join(__dirname, '..', 'backups'), 'escolas');
const NOME = /^escola_[0-9TZ-]+_(manual|automatico)\.ndjson\.gz(\.enc)?$/;
const MANTER = { manual: 10, automatico: 7 };
const EJSON = () => mongoose.mongo.BSON.EJSON;
const chave = () => process.env.BACKUP_ENCRYPTION_KEY
  ? crypto.scryptSync(process.env.BACKUP_ENCRYPTION_KEY, 'backup-escola', 32) : null;
const falha = (mensagem, status = 400) => Object.assign(new Error(mensagem), { status });

function pasta(escola) {
  if (!/^[a-f0-9]{24}$/.test(String(escola))) throw falha('Selecione uma escola.');
  return path.join(PASTA, String(escola));
}
function arquivo(escola, nome) {
  if (!NOME.test(nome)) throw falha('Arquivo inválido.');
  const p = path.join(pasta(escola), nome);
  if (!fs.existsSync(p)) throw falha('Backup não encontrado.', 404);
  return p;
}

const emAndamento = new Set(); // uma operação por escola de cada vez
async function exclusivo(escola, fn) {
  if (emAndamento.has(escola)) throw falha('Já há um backup desta escola em andamento.', 409);
  emAndamento.add(escola);
  try { return await fn(); } finally { emAndamento.delete(escola); }
}

async function listar(escola) {
  const nomes = (await fsp.readdir(pasta(escola)).catch(() => [])).filter(n => NOME.test(n)).sort().reverse();
  return Promise.all(nomes.map(async nome => {
    const st = await fsp.stat(path.join(pasta(escola), nome));
    return { nome, data: st.mtime, tamanho: st.size, tipo: nome.match(NOME)[1] };
  }));
}

const criar = (escola, tipo = 'manual') => exclusivo(escola, async () => {
  await fsp.mkdir(pasta(escola), { recursive: true });
  const db = mongoose.connection.db, key = chave();
  const nome = `escola_${new Date().toISOString().replace(/[:.]/g, '-')}_${tipo}.ndjson.gz${key ? '.enc' : ''}`;
  const destino = path.join(pasta(escola), nome), tmp = destino + '.tmp';
  let total = 0;
  async function* linhas() {
    for (const { name } of await db.listCollections().toArray()) {
      const filtro = filtroColecao(name, 'admin', escola);
      if (!filtro) continue;
      for await (const doc of db.collection(name).find(filtro)) {
        total++;
        yield JSON.stringify({ c: name, d: EJSON().serialize(doc, { relaxed: false }) }) + '\n';
      }
    }
    yield JSON.stringify({ fim: true, escola: String(escola), total }) + '\n';
  }
  try {
    const etapas = [Readable.from(linhas()), zlib.createGzip()];
    if (key) {
      const iv = crypto.randomBytes(12), cifra = crypto.createCipheriv('aes-256-gcm', key, iv);
      etapas.push(async function* (fonte) {
        yield iv;
        for await (const parte of fonte) yield cifra.update(parte);
        yield cifra.final();
        yield cifra.getAuthTag();
      });
    }
    await pipeline(...etapas, fs.createWriteStream(tmp, { mode: 0o600 }));
    await fsp.rename(tmp, destino);
  } catch (e) {
    await fsp.unlink(tmp).catch(() => {});
    throw e;
  }
  const antigos = (await listar(escola)).filter(b => b.tipo === tipo).slice(MANTER[tipo]);
  await Promise.all(antigos.map(b => fsp.unlink(path.join(pasta(escola), b.nome))));
  return { nome, total };
});

// percorre o arquivo chamando fn(registro) e confere se ele está inteiro
async function ler(escola, nome, fn) {
  const p = arquivo(escola, nome), etapas = [];
  if (nome.endsWith('.enc')) {
    const key = chave();
    if (!key) throw falha('Backup criptografado e BACKUP_ENCRYPTION_KEY não configurada.', 422);
    const { size } = await fsp.stat(p), fd = await fsp.open(p, 'r');
    const iv = Buffer.alloc(12), tag = Buffer.alloc(16);
    await fd.read(iv, 0, 12, 0); await fd.read(tag, 0, 16, size - 16); await fd.close();
    const cifra = crypto.createDecipheriv('aes-256-gcm', key, iv);
    cifra.setAuthTag(tag);
    etapas.push(fs.createReadStream(p, { start: 12, end: size - 17 }), cifra);
  } else etapas.push(fs.createReadStream(p));
  let fim = null, total = 0;
  await pipeline(...etapas, zlib.createGunzip(), async fonte => {
    let resto = '';
    fonte.setEncoding('utf8');
    for await (const parte of fonte) {
      const linhas = (resto + parte).split('\n');
      resto = linhas.pop();
      for (const l of linhas) {
        const r = JSON.parse(l);
        if (r.fim) fim = r; else { total++; await fn(r); }
      }
    }
  });
  if (!fim || fim.total !== total || fim.escola !== String(escola)) throw falha('Backup incompleto ou de outra escola.', 422);
}

const recuperar = (escola, nome) => exclusivo(escola, async () => {
  await ler(escola, nome, () => {}); // confere o arquivo inteiro antes de gravar qualquer coisa
  const db = mongoose.connection.db;
  let recuperados = 0, jaExistiam = 0, colecao = null, lote = [];
  const gravar = async () => {
    if (!lote.length) return;
    try {
      recuperados += (await db.collection(colecao).insertMany(lote, { ordered: false })).insertedCount;
    } catch (e) {
      const erros = [].concat(e.writeErrors || []);
      if (!erros.length || erros.some(x => x.code !== 11000)) throw e;
      recuperados += e.result.insertedCount;
      jaExistiam += erros.length;
    }
    lote = [];
  };
  await ler(escola, nome, async ({ c, d }) => {
    const filtro = filtroColecao(c, 'admin', escola);
    if (!filtro) return;
    const doc = EJSON().deserialize(d, { relaxed: false });
    // só entra o que é desta escola, e nunca um super_admin
    const campo = Object.keys(filtro).find(k => k !== 'role');
    if (String(doc[campo]) !== String(escola) || (c === 'users' && doc.role === 'super_admin')) return;
    if (c !== colecao) { await gravar(); colecao = c; }
    lote.push(doc);
    if (lote.length >= 500) await gravar();
  });
  await gravar();
  return { recuperados, jaExistiam };
});

const excluir = async (escola, nome) => fsp.unlink(arquivo(escola, nome));

// um backup automático por dia para cada escola ativa
function iniciarAgendador() {
  if (process.env.BACKUP_AUTO === 'false') return;
  const rodar = async () => {
    for (const { _id } of await mongoose.model('Instituicao').find({ ativo: true }).select('_id').lean()) {
      const ultimo = (await listar(String(_id))).find(b => b.tipo === 'automatico');
      if (ultimo && Date.now() - ultimo.data < 864e5) continue;
      await criar(String(_id), 'automatico').catch(e => console.error('Backup da escola', String(_id), e.message));
    }
  };
  const seguro = () => rodar().catch(e => console.error('Backup por escola:', e.message));
  setTimeout(seguro, 5 * 60000).unref();
  setInterval(seguro, 3600000).unref();
}

module.exports = { listar, criar, recuperar, excluir, arquivo, iniciarAgendador };
