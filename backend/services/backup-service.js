// ============================================================================
// SERVIÇO DE BACKUP - EducaPleno
// Arquivo: services/backup-service.js
// ============================================================================
// O que este serviço faz:
//   • Backup COMPLETO do banco (todas as coleções, descobertas dinamicamente),
//     em streaming (não carrega o banco inteiro na memória), tipos BSON
//     preservados (ObjectId, Date, etc.), índices incluídos.
//   • Arquivo .ndjson.gz (opcionalmente criptografado AES-256-GCM) + sidecar
//     .meta.json com SHA-256 e contagem por coleção.
//   • Restauração SEGURA: valida o arquivo antes, tira um snapshot automático
//     do estado atual, carrega em coleções temporárias e só então troca
//     (nada é apagado se algo falhar no meio).
//   • Restauração de UM registro específico a partir de um backup.
//   • Lixeira (30 dias): copia o que for excluído antes de excluir.
//   • Backup automático diário com "catch-up" (roda mesmo se o servidor
//     estava dormindo/desligado no horário), retenção e envio opcional para
//     armazenamento externo S3-compatível (AWS S3, Cloudflare R2, Backblaze B2).
//
// Variáveis de ambiente (todas opcionais):
//   BACKUP_DIR                  pasta dos backups (padrão: <backend>/backups)
//   BACKUP_AUTO                 'false' desliga o agendador (padrão: ligado)
//   BACKUP_HORARIO              'HH:MM' (padrão 03:00, fuso do processo)
//   BACKUP_MANTER_DIAS          dias de retenção dos automáticos (padrão 30)
//   BACKUP_MAX                  máximo de arquivos (padrão 50)
//   BACKUP_EXCLUIR              coleções a ignorar, separadas por vírgula
//   BACKUP_ENCRYPTION_KEY       senha (mín. 16 chars) p/ criptografar backups
//   BACKUP_CRON_TOKEN           token p/ disparar o agendador por URL externa
//   BACKUP_S3_BUCKET / BACKUP_S3_ACCESS_KEY_ID / BACKUP_S3_SECRET_ACCESS_KEY
//   BACKUP_S3_ENDPOINT / BACKUP_S3_REGION / BACKUP_S3_PREFIX
//   LIXEIRA_DIAS (30) / LIXEIRA_MAX (500000) / LIXEIRA_IGNORAR (nomes, vírgula)
// ============================================================================

'use strict';

const fs = require('fs');
const fsp = fs.promises;
const path = require('path');
const crypto = require('crypto');
const zlib = require('zlib');
const util = require('util');
const stream = require('stream');
const { StringDecoder } = require('string_decoder');
const { AsyncLocalStorage } = require('async_hooks');
const mongoose = require('mongoose');

const pipeline = util.promisify(stream.pipeline);
const { Readable, Transform, PassThrough } = stream;

let logger;
try {
  logger = require('../utils/logger');
} catch (_) {
  logger = console;
}

// ----------------------------------------------------------------------------
// CONFIGURAÇÃO
// ----------------------------------------------------------------------------
const envInt = (nome, padrao) => {
  const v = parseInt(process.env[nome], 10);
  return Number.isFinite(v) && v > 0 ? v : padrao;
};

const BACKUP_DIR = process.env.BACKUP_DIR
  ? path.resolve(process.env.BACKUP_DIR)
  : path.join(__dirname, '..', 'backups');

const horarioValido = /^([01]\d|2[0-3]):[0-5]\d$/.test(process.env.BACKUP_HORARIO || '');

const CFG = {
  auto: process.env.BACKUP_AUTO !== 'false',
  horario: horarioValido ? process.env.BACKUP_HORARIO : '03:00',
  manterDias: envInt('BACKUP_MANTER_DIAS', 30),
  manterPreDias: 14,
  maxBackups: envInt('BACKUP_MAX', 50),
  excluirColecoes: (process.env.BACKUP_EXCLUIR || '').split(',').map(s => s.trim()).filter(Boolean),
  lixeiraDias: envInt('LIXEIRA_DIAS', 30),
  lixeiraMax: envInt('LIXEIRA_MAX', 500000),
  lixeiraIgnorar: (process.env.LIXEIRA_IGNORAR || '').split(',').map(s => s.trim()).filter(Boolean)
};

// Preferências da tela Configurações > Backups (gravadas no banco) valem sobre o .env
const CFG_ENV = { ...CFG };
CFG.frequencia = 'daily';
CFG.destino = 'auto';

async function carregarPreferencias() {
  if (mongoose.connection.readyState !== 1) return;
  try {
    const docs = await mongoose.connection.db.collection('configs').find({ chave: /^backups(\.|$)/ }).toArray();
    const p = {};
    for (const d of docs) {
      if (d.chave === 'backups') Object.assign(p, d.valor);
      else p[d.chave.slice('backups.'.length)] = d.valor;
    }
    const inteiro = (v, padrao) => (parseInt(v, 10) > 0 ? parseInt(v, 10) : padrao);
    CFG.auto = CFG_ENV.auto && p.automatico !== false && p.automatico !== 'false';
    CFG.frequencia = ['hourly', 'daily', 'weekly', 'monthly'].includes(p.frequencia) ? p.frequencia : 'daily';
    CFG.horario = /^([01]\d|2[0-3]):[0-5]\d$/.test(p.horario || '') ? p.horario : CFG_ENV.horario;
    CFG.manterDias = inteiro(p.manterPor, CFG_ENV.manterDias);
    CFG.maxBackups = inteiro(p.maxBackups, CFG_ENV.maxBackups);
    CFG.destino = p.destino === 'local' ? 'local' : 'auto';
  } catch (e) {
    logger.warn(`⚠️ [Backup] Não foi possível ler as configurações de backup: ${e.message}`);
  }
}

const enviarParaNuvem = () => offsiteConfigurado() && CFG.destino !== 'local';

const TMP_PREFIX = '__restore_tmp_';
const COLECAO_LIXEIRA = 'lixeira';
const COLECAO_LOTES = 'lixeira_lotes';
const FORMATO_VERSAO = 2;
const MAGIC = Buffer.from('EPBK1');
const CRIPTO_HEADER = MAGIC.length + 16 + 12; // magic + salt + iv
const CRIPTO_TAG = 16;
const NOME_REGEX = /^backup_[A-Za-z0-9_-]+\.(?:ndjson\.gz(?:\.enc)?|json\.gz(?:\.enc)?|json)$/;
const COLECAO_REGEX = /^[A-Za-z0-9_.-]{1,120}$/;
const TIPOS_VALIDOS = ['manual', 'automatico', 'pre-restauracao', 'pre-exclusao'];

// ----------------------------------------------------------------------------
// UTILITÁRIOS
// ----------------------------------------------------------------------------
function erro(mensagem, status = 400) {
  const e = new Error(mensagem);
  e.status = status;
  return e;
}

let _EJSON = null;
function EJSON() {
  if (!_EJSON) {
    try {
      const b = mongoose.mongo && mongoose.mongo.BSON;
      if (b && b.EJSON) _EJSON = b.EJSON;
    } catch (_) { /* tenta o pacote bson */ }
    if (!_EJSON) _EJSON = require('bson').EJSON;
  }
  return _EJSON;
}
const EJSON_OPTS = { relaxed: true };
const serializar = (v) => EJSON().serialize(v, EJSON_OPTS);
const desserializar = (v) => EJSON().deserialize(v, EJSON_OPTS);

function obterDb() {
  if (mongoose.connection.readyState !== 1 || !mongoose.connection.db) {
    throw erro('Banco de dados offline. Não é possível executar a operação agora.', 503);
  }
  return mongoose.connection.db;
}

function obterDbSilencioso() {
  return mongoose.connection.readyState === 1 ? mongoose.connection.db : null;
}

function validarNome(nome) {
  return typeof nome === 'string' && nome.length <= 200 && NOME_REGEX.test(nome) && path.basename(nome) === nome;
}

function caminho(nome) {
  if (!validarNome(nome)) throw erro('Nome de arquivo inválido', 400);
  const p = path.join(BACKUP_DIR, nome);
  if (path.dirname(p) !== BACKUP_DIR) throw erro('Nome de arquivo inválido', 400);
  return p;
}

function validarColecao(nome) {
  if (typeof nome !== 'string' || !COLECAO_REGEX.test(nome) || nome.startsWith('system.') || nome.startsWith(TMP_PREFIX)) {
    throw erro('Nome de coleção inválido', 400);
  }
  return nome;
}

const formatarMB = (bytes) => (bytes / 1024 / 1024).toFixed(2) + ' MB';

async function existe(p) {
  try { await fsp.access(p); return true; } catch (_) { return false; }
}

async function lerMeta(nome) {
  try {
    return JSON.parse(await fsp.readFile(caminho(nome) + '.meta.json', 'utf8'));
  } catch (_) {
    return null;
  }
}

function sha256Arquivo(p) {
  return new Promise((resolve, reject) => {
    const h = crypto.createHash('sha256');
    fs.createReadStream(p)
      .on('data', (c) => h.update(c))
      .on('end', () => resolve(h.digest('hex')))
      .on('error', reject);
  });
}

// ----------------------------------------------------------------------------
// CONTROLE DE TAREFAS (apenas 1 backup/restauração por vez)
// ----------------------------------------------------------------------------
const jobs = new Map();
let jobAtivo = null;

function executarJob(tipo, usuario, fn) {
  if (jobAtivo) {
    throw erro('Já existe uma operação de backup/restauração em andamento. Aguarde terminar.', 409);
  }
  const job = {
    id: crypto.randomUUID(),
    tipo,
    estado: 'executando',
    fase: 'iniciando',
    progresso: 0,
    mensagem: '',
    usuario: usuario ? String(usuario) : null,
    iniciadoEm: new Date().toISOString(),
    finalizadoEm: null,
    resultado: null,
    erro: null
  };
  jobs.set(job.id, job);
  jobAtivo = job;

  // mantém só os 30 jobs mais recentes
  if (jobs.size > 30) {
    const antigos = [...jobs.keys()].slice(0, jobs.size - 30);
    antigos.forEach((k) => jobs.delete(k));
  }

  const atualizar = (parcial) => Object.assign(job, parcial);

  const promessa = Promise.resolve()
    .then(() => fn(atualizar))
    .then((resultado) => {
      job.estado = 'concluido';
      job.progresso = 100;
      job.fase = 'concluido';
      job.resultado = resultado;
      return resultado;
    })
    .catch((e) => {
      job.estado = 'erro';
      job.erro = e.message;
      logger.error(`❌ [Backup] Tarefa ${tipo} falhou: ${e.message}`);
      throw e;
    })
    .finally(() => {
      job.finalizadoEm = new Date().toISOString();
      jobAtivo = null;
    });
  promessa.catch(() => {}); // evita "unhandled rejection"; o erro fica no job

  Object.defineProperty(job, 'promessa', { value: promessa, enumerable: false });
  return job;
}

function statusJob(id) {
  const j = jobs.get(id);
  if (!j) throw erro('Tarefa não encontrada', 404);
  return { ...j };
}

// ----------------------------------------------------------------------------
// CRIPTOGRAFIA (opcional) - AES-256-GCM em streaming
// Formato: MAGIC(5) | salt(16) | iv(12) | ciphertext... | authTag(16)
// ----------------------------------------------------------------------------
function chaveCripto() {
  const k = process.env.BACKUP_ENCRYPTION_KEY;
  return k && k.length >= 16 ? k : null;
}

function criarCifrador(senha) {
  const salt = crypto.randomBytes(16);
  const iv = crypto.randomBytes(12);
  const key = crypto.scryptSync(senha, salt, 32);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  let cabecalhoEnviado = false;
  return new Transform({
    transform(chunk, _enc, cb) {
      if (!cabecalhoEnviado) {
        this.push(Buffer.concat([MAGIC, salt, iv]));
        cabecalhoEnviado = true;
      }
      cb(null, cipher.update(chunk));
    },
    flush(cb) {
      if (!cabecalhoEnviado) this.push(Buffer.concat([MAGIC, salt, iv]));
      this.push(cipher.final());
      this.push(cipher.getAuthTag());
      cb();
    }
  });
}

async function abrirStreamTexto(nome) {
  const p = await garantirLocal(nome);
  let st;
  try {
    st = await fsp.stat(p);
  } catch (_) {
    throw erro('Arquivo de backup não encontrado', 404);
  }

  const saida = new PassThrough();
  const gunzip = zlib.createGunzip();
  let etapas;

  if (nome.endsWith('.enc')) {
    const senha = chaveCripto();
    if (!senha) throw erro('Este backup é criptografado e BACKUP_ENCRYPTION_KEY não está configurada.', 422);
    if (st.size < CRIPTO_HEADER + CRIPTO_TAG + 1) throw erro('Arquivo criptografado corrompido (muito pequeno)', 422);

    const fd = await fsp.open(p, 'r');
    let cabecalho; let tag;
    try {
      cabecalho = Buffer.alloc(CRIPTO_HEADER);
      await fd.read(cabecalho, 0, CRIPTO_HEADER, 0);
      tag = Buffer.alloc(CRIPTO_TAG);
      await fd.read(tag, 0, CRIPTO_TAG, st.size - CRIPTO_TAG);
    } finally {
      await fd.close();
    }
    if (!cabecalho.subarray(0, MAGIC.length).equals(MAGIC)) throw erro('Arquivo criptografado inválido', 422);
    const salt = cabecalho.subarray(MAGIC.length, MAGIC.length + 16);
    const iv = cabecalho.subarray(MAGIC.length + 16);
    const key = crypto.scryptSync(senha, salt, 32);
    const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
    decipher.setAuthTag(tag);
    etapas = [
      fs.createReadStream(p, { start: CRIPTO_HEADER, end: st.size - CRIPTO_TAG - 1 }),
      decipher,
      gunzip,
      saida
    ];
  } else {
    etapas = [fs.createReadStream(p), gunzip, saida];
  }

  stream.pipeline(...etapas, (err) => {
    if (err) saida.destroy(err);
  });
  return saida;
}

// divide o fluxo em linhas respeitando UTF-8 (acentos) nas fronteiras dos blocos
async function* linhas(fluxo) {
  const decoder = new StringDecoder('utf8');
  let partes = []; // pedaços da linha ainda incompleta
  for await (const chunk of fluxo) {
    const texto = typeof chunk === 'string' ? chunk : decoder.write(chunk);
    let inicio = 0;
    let i;
    // procura a quebra só no bloco novo (não relê o que já foi acumulado)
    while ((i = texto.indexOf('\n', inicio)) >= 0) {
      partes.push(texto.slice(inicio, i));
      const linha = partes.join('');
      partes = [];
      inicio = i + 1;
      if (linha) yield linha;
    }
    if (inicio < texto.length) partes.push(texto.slice(inicio));
  }
  partes.push(decoder.end());
  const ultima = partes.join('');
  if (ultima) yield ultima;
}

// ----------------------------------------------------------------------------
// CRIAR BACKUP
// ----------------------------------------------------------------------------
function colecoesDoBackup(listaCompleta) {
  return listaCompleta.filter((c) =>
    c.type !== 'view' &&
    !c.name.startsWith('system.') &&
    !c.name.startsWith(TMP_PREFIX) &&
    !CFG.excluirColecoes.includes(c.name)
  );
}

async function* gerarLinhas(db, ctx) {
  const lista = colecoesDoBackup(await db.listCollections({}).toArray());
  ctx.totalColecoes = lista.length;

  yield JSON.stringify({
    t: 'meta',
    versao: FORMATO_VERSAO,
    criadoEm: ctx.criadoEm,
    tipo: ctx.tipo,
    banco: db.databaseName,
    colecoes: lista.length
  }) + '\n';

  let totalDocs = 0;
  for (let i = 0; i < lista.length; i++) {
    const info = lista[i];
    const nome = info.name;
    const col = db.collection(nome);

    let indices = [];
    try { indices = await col.indexes(); } catch (_) { /* coleção sem índices legíveis */ }

    ctx.atualizar({
      fase: 'coletando',
      mensagem: `Coleção ${nome}`,
      progresso: Math.round(5 + (85 * i) / Math.max(lista.length, 1))
    });

    yield JSON.stringify({
      t: 'c',
      n: nome,
      opcoes: info.options ? serializar(info.options) : {},
      indices: serializar({ l: indices }).l
    }) + '\n';

    let n = 0;
    const cursor = col.find({}, { batchSize: 1000 });
    for await (const doc of cursor) {
      n++;
      yield JSON.stringify({ t: 'd', d: serializar(doc) }) + '\n';
    }
    totalDocs += n;
    ctx.colecoes[nome] = { documentos: n, indices: indices.length };
    yield JSON.stringify({ t: 'e', n: nome, count: n }) + '\n';
  }

  ctx.totalDocumentos = totalDocs;
  yield JSON.stringify({ t: 'fim', colecoes: lista.length, total: totalDocs }) + '\n';
}

async function criarBackup({ tipo = 'manual', usuario = null, atualizar = () => {} } = {}) {
  if (!TIPOS_VALIDOS.includes(tipo)) throw erro('Tipo de backup inválido', 400);
  const db = obterDb();
  await carregarPreferencias();
  await fsp.mkdir(BACKUP_DIR, { recursive: true });

  const inicio = Date.now();
  const criadoEm = new Date().toISOString();
  const ts = criadoEm.replace(/[:.]/g, '-');
  const senha = chaveCripto();
  const nome = `backup_${ts}_${tipo}.ndjson.gz${senha ? '.enc' : ''}`;
  const destino = caminho(nome);
  const tmp = destino + '.tmp';

  const ctx = { tipo, criadoEm, atualizar, colecoes: {}, totalColecoes: 0, totalDocumentos: 0 };
  const hash = crypto.createHash('sha256');
  let bytes = 0;
  const medir = new Transform({
    transform(chunk, _enc, cb) {
      hash.update(chunk);
      bytes += chunk.length;
      cb(null, chunk);
    }
  });

  atualizar({ fase: 'iniciando', progresso: 2, mensagem: 'Preparando backup' });

  try {
    const etapas = [
      Readable.from(gerarLinhas(db, ctx), { objectMode: false }),
      zlib.createGzip({ level: 6 })
    ];
    if (senha) etapas.push(criarCifrador(senha));
    etapas.push(medir, fs.createWriteStream(tmp, { mode: 0o600 }));
    await pipeline(...etapas);
    await fsp.rename(tmp, destino);
  } catch (e) {
    await fsp.unlink(tmp).catch(() => {});
    throw erro(`Falha ao gerar o backup: ${e.message}`, e.status || 500);
  }

  const meta = {
    versao: FORMATO_VERSAO,
    nome,
    tipo,
    criadoEm,
    criadoPor: usuario ? String(usuario) : null,
    banco: db.databaseName,
    host: mongoose.connection.host || null,
    criptografado: !!senha,
    bytes,
    sha256: hash.digest('hex'),
    colecoes: ctx.colecoes,
    totalColecoes: ctx.totalColecoes,
    totalDocumentos: ctx.totalDocumentos,
    duracaoMs: Date.now() - inicio,
    offsite: null
  };
  await fsp.writeFile(destino + '.meta.json', JSON.stringify(meta, null, 2), { mode: 0o600 });

  logger.info(`✅ [Backup] ${nome} criado: ${ctx.totalColecoes} coleções, ${ctx.totalDocumentos} documentos, ${formatarMB(bytes)}`);

  // Cópia externa (não derruba o backup se falhar)
  if (enviarParaNuvem()) {
    atualizar({ fase: 'enviando cópia externa', progresso: 93, mensagem: 'Enviando para armazenamento externo' });
    try {
      await enviarOffsite(nome);
      meta.offsite = { enviadoEm: new Date().toISOString(), destino: offsiteDestino(nome) };
    } catch (e) {
      meta.offsite = { erro: e.message, tentadoEm: new Date().toISOString() };
      logger.error(`❌ [Backup] Falha ao enviar cópia externa de ${nome}: ${e.message}`);
    }
    await fsp.writeFile(destino + '.meta.json', JSON.stringify(meta, null, 2), { mode: 0o600 }).catch(() => {});
  }

  atualizar({ fase: 'limpeza', progresso: 97, mensagem: 'Aplicando retenção' });
  await aplicarRetencao().catch((e) => logger.warn(`⚠️ [Backup] Retenção falhou: ${e.message}`));

  return {
    arquivo: nome,
    tamanho: formatarMB(bytes),
    criptografado: !!senha,
    estatisticas: { colecoes: ctx.totalColecoes, documentos: ctx.totalDocumentos, porColecao: ctx.colecoes },
    offsite: meta.offsite
  };
}

// ----------------------------------------------------------------------------
// LISTAR / EXCLUIR / RETENÇÃO
// ----------------------------------------------------------------------------
function descreverFormato(nome) {
  return nome.endsWith('.ndjson.gz') || nome.endsWith('.ndjson.gz.enc') ? 'v2' : 'legado';
}

async function listarBackups() {
  await fsp.mkdir(BACKUP_DIR, { recursive: true });
  const locais = new Set((await fsp.readdir(BACKUP_DIR)).filter(validarNome));
  const remotos = await listarRemotos();
  const itens = [];
  for (const nome of new Set([...locais, ...remotos.keys()])) {
    try {
      const local = locais.has(nome);
      const remoto = remotos.get(nome);
      const st = local ? await fsp.stat(caminho(nome)) : null;
      if (!local && remoto.temMeta) await baixarMeta(nome);
      const meta = await lerMeta(nome);
      const formato = descreverFormato(nome);
      const tamanho = st ? st.size : remoto.tamanho;
      const naNuvem = !!remoto || (!ultimoErroRemoto && !offsiteConfigurado() && !!(meta && meta.offsite && meta.offsite.enviadoEm));
      itens.push({
        nome,
        tamanho: formatarMB(tamanho),
        tamanhoBytes: tamanho,
        data: (meta && meta.criadoEm) || (st ? st.mtime : remoto.modificado).toISOString(),
        tipo: (meta && meta.tipo) || (nome.match(/_(automatico|manual|pre-restauracao|pre-exclusao)\./) || [])[1] || 'manual',
        formato,
        criptografado: nome.endsWith('.enc'),
        totalColecoes: meta ? meta.totalColecoes : null,
        totalDocumentos: meta ? meta.totalDocumentos : null,
        comChecksum: !!(meta && meta.sha256),
        local,
        offsite: naNuvem,
        offsiteErro: !naNuvem && meta && meta.offsite && meta.offsite.erro ? meta.offsite.erro : null,
        restauravel: formato === 'v2'
      });
    } catch (_) { /* arquivo sumiu durante a listagem */ }
  }
  itens.sort((a, b) => new Date(b.data) - new Date(a.data));
  return itens;
}

async function excluirBackup(nome) {
  const p = caminho(nome);
  const local = await existe(p);
  let remoto = false;
  if (offsiteConfigurado()) {
    remoto = (await listarRemotos(true)).has(nome);
    if (ultimoErroRemoto) throw erro(`Não foi possível acessar a nuvem: ${ultimoErroRemoto}`, 502);
  }
  if (!local && !remoto) throw erro('Arquivo de backup não encontrado', 404);
  if (remoto) await excluirRemoto(nome);
  if (local) await fsp.unlink(p);
  await fsp.unlink(p + '.meta.json').catch(() => {});
}

// Rodízio dos automáticos: o mais recente de cada dia, semana e mês
const RODIZIO = { dias: 7, semanas: 5, meses: 4 };

function automaticosDoRodizio(lista) { // lista: mais novos primeiro
  const inicioDaSemana = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate() - d.getDay()).getTime();
  const regras = [
    [RODIZIO.dias, (d) => d.toDateString()],
    [RODIZIO.semanas, inicioDaSemana],
    [RODIZIO.meses, (d) => `${d.getFullYear()}-${d.getMonth()}`]
  ];
  const manter = new Set();
  for (const [quantos, periodo] of regras) {
    const vistos = new Set();
    for (const b of lista) {
      if (b.tipo !== 'automatico') continue;
      const chave = periodo(new Date(b.data));
      if (vistos.has(chave)) continue;
      if (vistos.size >= quantos) break;
      vistos.add(chave);
      manter.add(b.nome);
    }
  }
  return manter;
}

async function aplicarRetencao() {
  await carregarPreferencias();
  const lista = await listarBackups(); // mais novos primeiro
  const agora = Date.now();
  const dia = 24 * 60 * 60 * 1000;
  const protegidos = new Set(lista.slice(0, 3).map((b) => b.nome)); // nunca apaga os 3 mais recentes
  const removiveis = (b) =>
    !protegidos.has(b.nome) && (b.tipo === 'automatico' || b.tipo === 'pre-restauracao' || b.tipo === 'pre-exclusao');

  const rodizio = automaticosDoRodizio(lista);
  const paraRemover = new Set();
  for (const b of lista) {
    if (!removiveis(b)) continue;
    const idade = agora - new Date(b.data).getTime();
    if (b.tipo === 'automatico') {
      if (!rodizio.has(b.nome)) paraRemover.add(b.nome);
    } else if (idade > CFG.manterPreDias * dia) {
      paraRemover.add(b.nome);
    }
  }

  let restantes = lista.filter((b) => !paraRemover.has(b.nome));
  if (restantes.length > CFG.maxBackups) {
    const candidatos = restantes.filter(removiveis).reverse(); // mais antigos primeiro
    for (const b of candidatos) {
      if (restantes.length <= CFG.maxBackups) break;
      paraRemover.add(b.nome);
      restantes = restantes.filter((x) => x.nome !== b.nome);
    }
  }

  for (const nome of paraRemover) {
    await excluirBackup(nome).catch(() => {});
    logger.info(`🧹 [Backup] Retenção removeu ${nome}`);
  }

  // limpa temporários abandonados (> 1 dia)
  for (const f of await fsp.readdir(BACKUP_DIR)) {
    if (!f.endsWith('.tmp')) continue;
    try {
      const st = await fsp.stat(path.join(BACKUP_DIR, f));
      if (agora - st.mtimeMs > dia) await fsp.unlink(path.join(BACKUP_DIR, f));
    } catch (_) { /* ignora */ }
  }
  return [...paraRemover];
}

// ----------------------------------------------------------------------------
// VALIDAR BACKUP (checksum + estrutura + contagens). Não toca no banco.
// ----------------------------------------------------------------------------
async function validarBackup(nome) {
  const p = await garantirLocal(nome);

  if (descreverFormato(nome) === 'legado') {
    return {
      ok: true,
      legado: true,
      restauravel: false,
      aviso: 'Backup no formato antigo (somente 5 coleções, gerado com populate). Pode ser baixado, mas não é restaurado por este sistema.'
    };
  }

  try {
    const meta = await lerMeta(nome);
    let checksum = null;
    if (meta && meta.sha256) {
      checksum = (await sha256Arquivo(p)) === meta.sha256;
      if (!checksum) return { ok: false, erro: 'O checksum (SHA-256) não confere: o arquivo foi alterado ou está corrompido.' };
    }

    const fluxo = await abrirStreamTexto(nome);
    const colecoes = {};
    let atual = null;
    let contador = 0;
    let total = 0;
    let fim = false;
    let cabecalho = false;

    let lidas = 0;
    let maiorLinha = 0;
    let ultimaPausa = Date.now();
    const memoria = () => Math.round(process.memoryUsage().rss / 1024 / 1024);
    logger.info(`🔎 [Backup] Validando ${nome} (memória: ${memoria()} MB)`);
    for await (const linha of linhas(fluxo)) {
      // pausa curta para o servidor continuar respondendo durante a leitura
      if (Date.now() - ultimaPausa > 50) {
        await new Promise((ok) => setTimeout(ok, 10));
        ultimaPausa = Date.now();
      }
      if (linha.length > maiorLinha) maiorLinha = linha.length;
      if (++lidas % 2000 === 0) {
        logger.info(`🔎 [Backup] ${lidas} linhas, coleção "${atual}", maior linha ${Math.round(maiorLinha / 1024)} KB, memória ${memoria()} MB`);
      }
      const r = JSON.parse(linha);
      switch (r.t) {
        case 'meta':
          cabecalho = true;
          break;
        case 'c':
          if (atual) throw new Error(`Coleção "${atual}" sem marcador de fim`);
          atual = r.n;
          contador = 0;
          colecoes[atual] = { documentos: 0, indices: Array.isArray(r.indices) ? r.indices.length : 0 };
          break;
        case 'd':
          if (!atual) throw new Error('Documento fora de uma coleção');
          // com o SHA-256 conferido, o JSON.parse basta e poupa memória/CPU
          if (checksum !== true) desserializar(r.d);
          contador++;
          break;
        case 'e':
          if (r.n !== atual || r.count !== contador) {
            throw new Error(`Contagem divergente na coleção "${atual}" (esperado ${r.count}, lido ${contador})`);
          }
          colecoes[atual].documentos = contador;
          total += contador;
          atual = null;
          break;
        case 'fim':
          fim = true;
          if (r.total !== total) throw new Error('Total de documentos divergente');
          break;
        default:
          break;
      }
    }
    if (!cabecalho || !fim || atual) throw new Error('Arquivo incompleto (truncado)');
    logger.info(`✅ [Backup] Validação concluída: ${total} documentos, maior linha ${Math.round(maiorLinha / 1024)} KB, memória ${memoria()} MB`);

    return { ok: true, legado: false, restauravel: true, checksum, colecoes, totalDocumentos: total, totalColecoes: Object.keys(colecoes).length, meta };
  } catch (e) {
    if (e.status) throw e;
    return { ok: false, erro: e.message };
  }
}

// ----------------------------------------------------------------------------
// RESTAURAR BACKUP (completo ou por coleção)
// ----------------------------------------------------------------------------
async function inserirLote(db, nomeColecao, lote) {
  if (!lote.length) return;
  await db.collection(nomeColecao).insertMany(lote, { ordered: true, bypassDocumentValidation: true });
}

async function substituirColecao(db, tmp, nome) {
  try {
    // $out troca a coleção inteira de forma atômica e preserva os índices existentes
    await db.collection(tmp).aggregate([{ $out: nome }]).toArray();
  } catch (e) {
    logger.warn(`⚠️ [Backup] $out indisponível para "${nome}" (${e.message}). Usando cópia manual.`);
    const alvo = db.collection(nome);
    await alvo.deleteMany({});
    let lote = [];
    for await (const d of db.collection(tmp).find({}).batchSize(500)) {
      lote.push(d);
      if (lote.length >= 500) { await inserirLote(db, nome, lote); lote = []; }
    }
    await inserirLote(db, nome, lote);
  }
  await db.collection(tmp).drop().catch(() => {});
}

async function recriarIndices(db, nome, indices) {
  const col = db.collection(nome);
  for (const ix of indices || []) {
    if (!ix || ix.name === '_id_' || !ix.key) continue;
    const { key, v, ns, ...opcoes } = ix;
    try {
      await col.createIndex(key, opcoes);
    } catch (e) {
      logger.warn(`⚠️ [Backup] Índice ${ix.name} de "${nome}" não recriado: ${e.message}`);
    }
  }
}

async function restaurarBackup({ nome, colecoes: selecionadas = null, usuario = null, atualizar = () => {} }) {
  const db = obterDb();

  atualizar({ fase: 'validando', progresso: 3, mensagem: 'Validando o arquivo de backup' });
  const v = await validarBackup(nome);
  if (!v.ok) throw erro(`Backup inválido: ${v.erro}`, 422);
  if (v.legado) throw erro(v.aviso, 422);

  const todas = Object.keys(v.colecoes);
  const alvo = Array.isArray(selecionadas) && selecionadas.length ? selecionadas : todas;
  for (const c of alvo) {
    if (!v.colecoes[c]) throw erro(`A coleção "${c}" não existe neste backup`, 400);
  }

  atualizar({ fase: 'snapshot', progresso: 10, mensagem: 'Criando backup de segurança do estado atual' });
  const snapshot = await criarBackup({ tipo: 'pre-restauracao', usuario, atualizar: () => {} });

  const staged = [];
  const stagedTmp = new Set();
  const avisos = [];

  try {
    atualizar({ fase: 'carregando', progresso: 20, mensagem: 'Carregando dados em área temporária' });

    const fluxo = await abrirStreamTexto(nome);
    let atual = null; let tmpNome = null; let indices = [];
    let lote = []; let contagem = 0; let selecionada = false;
    let processados = 0;
    const totalAlvo = alvo.reduce((s, c) => s + v.colecoes[c].documentos, 0) || 1;

    for await (const linha of linhas(fluxo)) {
      const r = JSON.parse(linha);
      if (r.t === 'c') {
        selecionada = alvo.includes(r.n);
        if (selecionada) {
          atual = r.n;
          tmpNome = TMP_PREFIX + r.n;
          await db.collection(tmpNome).drop().catch(() => {});
          indices = r.indices ? desserializar({ l: r.indices }).l : [];
          lote = []; contagem = 0;
          stagedTmp.add(tmpNome);
        }
      } else if (r.t === 'd' && selecionada) {
        lote.push(desserializar(r.d));
        if (lote.length >= 500) {
          await inserirLote(db, tmpNome, lote);
          contagem += lote.length; processados += lote.length; lote = [];
          atualizar({ progresso: Math.min(65, 20 + Math.round((45 * processados) / totalAlvo)), mensagem: `Carregando ${atual}` });
        }
      } else if (r.t === 'e' && selecionada) {
        await inserirLote(db, tmpNome, lote);
        contagem += lote.length; processados += lote.length; lote = [];
        if (contagem > 0) {
          const n = await db.collection(tmpNome).countDocuments({});
          if (n !== contagem) throw new Error(`Conferência falhou em "${atual}" (${n} de ${contagem})`);
        }
        staged.push({ nome: atual, tmp: tmpNome, indices, contagem });
        selecionada = false; atual = null;
      }
    }

    if (staged.length !== alvo.length) throw new Error('Nem todas as coleções foram carregadas do arquivo');
  } catch (e) {
    for (const t of stagedTmp) await db.collection(t).drop().catch(() => {});
    throw erro(`Restauração cancelada antes de alterar o banco: ${e.message}. Nenhum dado atual foi modificado.`, e.status || 500);
  }

  atualizar({ fase: 'aplicando', progresso: 70, mensagem: 'Aplicando restauração' });
  const aplicadas = [];
  let totalRestaurado = 0;
  try {
    for (let i = 0; i < staged.length; i++) {
      const s = staged[i];
      atualizar({ mensagem: `Aplicando ${s.nome}`, progresso: 70 + Math.round((25 * i) / staged.length) });
      if (s.contagem === 0) {
        await db.createCollection(s.nome).catch(() => {});
        await db.collection(s.nome).deleteMany({});
        await db.collection(s.tmp).drop().catch(() => {});
      } else {
        await substituirColecao(db, s.tmp, s.nome);
      }
      await recriarIndices(db, s.nome, s.indices);
      aplicadas.push(s.nome);
      totalRestaurado += s.contagem;
    }
  } catch (e) {
    const pendentes = staged.filter((s) => !aplicadas.includes(s.nome));
    // mantém o tmp da coleção que falhou; limpa os demais não aplicados
    for (const s of pendentes.slice(1)) await db.collection(s.tmp).drop().catch(() => {});
    throw erro(
      `Falha ao aplicar a restauração em "${pendentes[0] ? pendentes[0].nome : '?'}": ${e.message}. ` +
      `Já aplicadas: ${aplicadas.join(', ') || 'nenhuma'}. O backup de segurança "${snapshot.arquivo}" contém o estado anterior.`,
      500
    );
  }

  // conferência final
  for (const s of staged) {
    try {
      const n = await db.collection(s.nome).countDocuments({});
      if (n !== s.contagem) avisos.push(`"${s.nome}": esperado ${s.contagem}, encontrado ${n} (podem ter ocorrido gravações durante a restauração)`);
    } catch (_) { /* ignora */ }
  }

  logger.info(`✅ [Backup] Restauração de ${nome} concluída por ${usuario || '?'}: ${aplicadas.length} coleções, ${totalRestaurado} documentos. Snapshot: ${snapshot.arquivo}`);
  return { backup: nome, snapshot: snapshot.arquivo, colecoes: aplicadas, totalDocumentos: totalRestaurado, avisos };
}

// ----------------------------------------------------------------------------
// RECUPERAR REGISTROS ESPECÍFICOS A PARTIR DE UM BACKUP
// ----------------------------------------------------------------------------
const CAMPOS_SENSIVEIS = /pass|senha|secret|token|twofactor|hash|descriptor|embedding|biometr|credential|apikey|^cpf$|^rg$/i;

function resumir(doc, max = 8) {
  const out = {};
  const prioridade = ['nome', 'name', 'titulo', 'email', 'matricula', 'role', 'turma', 'descricao', 'chave', 'codigo'];
  const chaves = [
    ...prioridade.filter((k) => k in doc),
    ...Object.keys(doc).filter((k) => !prioridade.includes(k) && k !== '_id')
  ];
  let n = 0;
  for (const k of chaves) {
    if (n >= max) break;
    if (CAMPOS_SENSIVEIS.test(k)) continue;
    let v = doc[k];
    if (v === null || v === undefined) continue;
    if (v instanceof Date) v = v.toISOString();
    else if (Buffer.isBuffer(v) || (v && v._bsontype === 'Binary')) v = '[binário]';
    else if (v && v._bsontype) v = String(v);
    else if (Array.isArray(v)) v = `[${v.length} itens]`;
    else if (typeof v === 'object') v = '[objeto]';
    else v = String(v);
    if (v.length > 120) v = v.slice(0, 117) + '...';
    out[k] = v;
    n++;
  }
  return out;
}

async function listarColecoesDoBackup(nome) {
  const meta = await lerMeta(nome);
  if (meta && meta.colecoes) {
    return Object.entries(meta.colecoes).map(([n, i]) => ({ nome: n, documentos: i.documentos }));
  }
  const v = await validarBackup(nome);
  if (!v.ok || v.legado) throw erro(v.erro || v.aviso, 422);
  return Object.entries(v.colecoes).map(([n, i]) => ({ nome: n, documentos: i.documentos }));
}

async function buscarRegistrosNoBackup({ nome, colecao, busca = '', limite = 30 }) {
  validarColecao(colecao);
  if (descreverFormato(nome) === 'legado') throw erro('Backup no formato antigo não suporta busca de registros', 422);
  const db = obterDb();
  const termo = String(busca || '').trim().toLowerCase().slice(0, 100);
  const max = Math.min(Math.max(parseInt(limite, 10) || 30, 1), 100);

  const fluxo = await abrirStreamTexto(nome);
  const resultados = [];
  let dentro = false;
  let encontrouColecao = false;

  for await (const linha of linhas(fluxo)) {
    if (linha.startsWith('{"t":"c"')) {
      const r = JSON.parse(linha);
      dentro = r.n === colecao;
      if (dentro) encontrouColecao = true;
      else if (encontrouColecao) break; // já passou da coleção pedida
      continue;
    }
    if (!dentro || !linha.startsWith('{"t":"d"')) continue;
    if (termo && !linha.toLowerCase().includes(termo)) continue;

    const doc = desserializar(JSON.parse(linha).d);
    let existeAgora = false;
    try { existeAgora = (await db.collection(colecao).countDocuments({ _id: doc._id }, { limit: 1 })) > 0; } catch (_) { /* ignora */ }
    resultados.push({ id: String(doc._id), resumo: resumir(doc), existeAtualmente: existeAgora });
    if (resultados.length >= max) break;
  }
  if (!encontrouColecao) throw erro('Coleção não encontrada neste backup', 404);
  return resultados;
}

async function restaurarRegistro({ nome, colecao, id, usuario = null }) {
  validarColecao(colecao);
  if (!id) throw erro('ID do registro é obrigatório', 400);
  if (descreverFormato(nome) === 'legado') throw erro('Backup no formato antigo não suporta restauração de registro', 422);
  const db = obterDb();

  const fluxo = await abrirStreamTexto(nome);
  let dentro = false; let encontrado = null;
  for await (const linha of linhas(fluxo)) {
    if (linha.startsWith('{"t":"c"')) {
      dentro = JSON.parse(linha).n === colecao;
      if (!dentro && encontrado) break;
      continue;
    }
    if (!dentro || !linha.startsWith('{"t":"d"')) continue;
    const doc = desserializar(JSON.parse(linha).d);
    if (String(doc._id) === String(id)) { encontrado = doc; break; }
  }
  if (!encontrado) throw erro('Registro não encontrado neste backup', 404);

  const col = db.collection(colecao);
  const anterior = await col.findOne({ _id: encontrado._id });
  if (anterior) {
    await moverParaLixeira({
      colecao, documentos: [anterior], motivo: 'substituido-por-restauracao-de-registro',
      usuario, origem: 'backup', obrigatorio: true
    });
  }
  await col.replaceOne({ _id: encontrado._id }, encontrado, { upsert: true });
  logger.info(`♻️ [Backup] Registro ${id} de "${colecao}" restaurado de ${nome} por ${usuario || '?'}`);
  return { colecao, id: String(id), substituiuExistente: !!anterior };
}

// ----------------------------------------------------------------------------
// QUEM FEZ A AÇÃO (contexto da requisição, via AsyncLocalStorage)
// ----------------------------------------------------------------------------
// O plugin da lixeira roda dentro do Mongoose, que não enxerga o "req". Por isso o
// usuário logado é guardado num contexto assíncrono:
//   • middlewareUsuario  → registrado no server.js antes das rotas (todas as rotas)
//   • comUsuario(u, fn)  → uso explícito dentro de uma rota (mais robusto ainda)
const contextoReq = new AsyncLocalStorage();

function normalizarUsuario(u) {
  if (!u) return null;
  if (typeof u === 'string' || typeof u === 'number') return { id: String(u), nome: null, role: null };
  const id = u.id || u._id;
  return { id: id ? String(id) : null, nome: u.nome || null, role: u.role || null };
}

function usuarioAtual() {
  const s = contextoReq.getStore();
  return s && s.usuario ? s.usuario : null;
}

function rotaAtual() {
  const s = contextoReq.getStore();
  return s && s.rota ? s.rota : null;
}

// junta o que foi passado explicitamente com o que veio do token (nome/perfil)
function resolverUsuario(explicito) {
  const e = normalizarUsuario(explicito);
  const a = usuarioAtual();
  if (!e) return a || { id: null, nome: 'Sistema', role: null };
  if (a && (!e.id || a.id === e.id)) {
    return { id: e.id || a.id, nome: e.nome || a.nome, role: e.role || a.role };
  }
  return e;
}

function comUsuario(usuario, fn) {
  const atual = contextoReq.getStore() || {};
  return contextoReq.run({ ...atual, usuario: normalizarUsuario(usuario) }, () => {
    const r = fn();
    // Query do Mongoose ainda não executado: executa AQUI, dentro do contexto
    // (senão o hook da lixeira rodaria depois e perderia "quem apagou")
    return r && typeof r.exec === 'function' && typeof r.then === 'function' ? r.exec() : r;
  });
}

function middlewareUsuario(req, res, next) {
  if (req.method === 'GET' || req.method === 'HEAD' || req.method === 'OPTIONS') return next();
  let usuario = null;
  try {
    const h = req.headers && req.headers.authorization;
    const token = h && h.startsWith('Bearer ') ? h.slice(7) : null;
    if (token && process.env.JWT_SECRET) {
      const d = require('jsonwebtoken').verify(token, process.env.JWT_SECRET);
      usuario = normalizarUsuario({ id: d.id, nome: d.nome, role: d.role });
    }
  } catch (_) { /* token inválido: segue sem usuário */ }
  const rota = `${req.method} ${String(req.originalUrl || req.url || '').split('?')[0]}`;
  contextoReq.run({ usuario, rota }, next);
}

// ----------------------------------------------------------------------------
// LIXEIRA
// ----------------------------------------------------------------------------
// Modelo:
//   lixeira_lotes  → 1 registro por AÇÃO de exclusão (quem, quando, de onde, quantos)
//   lixeira        → 1 registro por documento excluído (cópia completa), ligado ao lote
// Restaurar um lote devolve todos os documentos com o MESMO _id e conteúdo, então
// listas, dashboards e relatórios voltam a mostrá-los como estavam.
let indicesLixeiraOk = false;
async function garantirIndicesLixeira(db) {
  if (indicesLixeiraOk) return;
  try {
    const itens = db.collection(COLECAO_LIXEIRA);
    await itens.createIndex({ expiraEm: 1 }, { expireAfterSeconds: 0 });
    await itens.createIndex({ loteId: 1 });
    const lotes = db.collection(COLECAO_LOTES);
    await lotes.createIndex({ expiraEm: 1 }, { expireAfterSeconds: 0 });
    await lotes.createIndex({ colecao: 1, removidoEm: -1 });
    indicesLixeiraOk = true;
  } catch (e) {
    logger.warn(`⚠️ [Lixeira] Índices não criados: ${e.message}`);
  }
}

// grava (em streaming, sem carregar tudo na memória) uma exclusão inteira como 1 lote
async function gravarNaLixeira({ colecao, fonte, motivo, usuario, origem }) {
  const db = obterDb();
  await garantirIndicesLixeira(db);

  const quem = resolverUsuario(usuario);
  const agora = new Date();
  const expira = new Date(agora.getTime() + CFG.lixeiraDias * 24 * 60 * 60 * 1000);
  const loteId = crypto.randomUUID();
  const itens = db.collection(COLECAO_LIXEIRA);

  let quantidade = 0;
  let amostra = null;
  let buffer = [];
  const descarregar = async () => {
    if (!buffer.length) return;
    await itens.insertMany(
      buffer.map((d) => ({ loteId, colecao, documentoId: d._id, documento: d, removidoEm: agora, expiraEm: expira })),
      { ordered: true }
    );
    quantidade += buffer.length;
    buffer = [];
  };

  for await (const d of fonte) {
    if (!amostra) amostra = resumir(d);
    buffer.push(d);
    if (buffer.length >= 500) await descarregar();
  }
  await descarregar();

  if (quantidade === 0) return { loteId: null, quantidade: 0 };

  await db.collection(COLECAO_LOTES).insertOne({
    _id: loteId,
    colecao,
    motivo,
    origem: origem || null,
    rota: rotaAtual(),
    removidoPor: quem.id,
    removidoPorNome: quem.nome,
    removidoPorRole: quem.role,
    removidoEm: agora,
    expiraEm: expira,
    quantidade,
    amostra: amostra || {}
  });
  return { loteId, quantidade };
}

// documentos que já estão em memória
async function moverParaLixeira({ colecao, documentos, motivo = 'exclusao', usuario = null, origem = null, obrigatorio = false }) {
  try {
    if (!Array.isArray(documentos) || documentos.length === 0) return 0;
    const r = await gravarNaLixeira({ colecao, fonte: documentos, motivo, usuario, origem });
    return r.quantidade;
  } catch (e) {
    logger.error(`❌ [Lixeira] Não foi possível guardar cópia de "${colecao}": ${e.message}`);
    if (obrigatorio) throw erro(`Não foi possível guardar a cópia de segurança antes de excluir: ${e.message}`, 500);
    return 0;
  }
}

// copia direto do banco o que o filtro selecionar (qualquer volume, em streaming)
async function copiarParaLixeira({ colecao, filtro = {}, modo = 'varios', buscaOpcoes = {}, motivo = 'exclusao', usuario = null, origem = null, obrigatorio = false }) {
  try {
    const db = obterDb();
    const nativa = db.collection(colecao);
    let fonte;
    if (modo === 'um') {
      fonte = (async function* () {
        const d = await nativa.findOne(filtro, buscaOpcoes);
        if (d) yield d;
      })();
    } else {
      fonte = nativa.find(filtro).batchSize(500);
    }
    return await gravarNaLixeira({ colecao, fonte, motivo, usuario, origem });
  } catch (e) {
    logger.error(`❌ [Lixeira] Não foi possível guardar cópia de "${colecao}": ${e.message}`);
    if (obrigatorio) throw erro(`Não foi possível guardar a cópia de segurança antes de excluir: ${e.message}`, 500);
    return { loteId: null, quantidade: 0, erro: e.message };
  }
}

// Usado pelas rotas ANTES de excluir. Se falhar, a exclusão NÃO deve acontecer.
async function protegerAntesDeExcluir({ colecao, filtro = {}, usuario = null, motivo = 'exclusao-admin', origem = 'admin-banco-dados' }) {
  const db = obterDb();
  if (colecao.startsWith(COLECAO_LIXEIRA) || colecao.startsWith(TMP_PREFIX)) return { metodo: 'nenhum', quantidade: 0 };
  const total = await db.collection(colecao).countDocuments(filtro);
  if (total === 0) return { metodo: 'nenhum', quantidade: 0 };

  if (total <= CFG.lixeiraMax) {
    const r = await copiarParaLixeira({ colecao, filtro, motivo, usuario, origem, obrigatorio: true });
    return { metodo: 'lixeira', quantidade: r.quantidade, loteId: r.loteId };
  }

  // volume absurdo para a lixeira: snapshot completo antes de excluir
  const job = executarJob('criar', usuario && usuario.id ? usuario.id : usuario, (atualizar) =>
    criarBackup({ tipo: 'pre-exclusao', usuario: usuario && usuario.id ? usuario.id : usuario, atualizar })
  );
  const r = await job.promessa;
  return { metodo: 'snapshot', quantidade: total, arquivo: r.arquivo };
}

function escaparRegex(s) {
  return String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

// compatibilidade: itens gravados pela versão anterior (sem lote) viram lotes de 1 item
let lixeiraMigrada = false;
async function migrarLixeiraAntiga(db) {
  if (lixeiraMigrada) return;
  lixeiraMigrada = true;
  try {
    const itens = db.collection(COLECAO_LIXEIRA);
    const antigos = await itens.find({ loteId: { $exists: false } }).limit(5000).toArray();
    for (const i of antigos) {
      const loteId = crypto.randomUUID();
      await db.collection(COLECAO_LOTES).insertOne({
        _id: loteId, colecao: i.colecao, motivo: i.motivo || 'exclusao', origem: i.origem || null, rota: null,
        removidoPor: i.removidoPor || null, removidoPorNome: null, removidoPorRole: null,
        removidoEm: i.removidoEm, expiraEm: i.expiraEm, quantidade: 1, amostra: resumir(i.documento || {})
      });
      await itens.updateOne({ _id: i._id }, { $set: { loteId } });
    }
    if (antigos.length) logger.info(`♻️ [Lixeira] ${antigos.length} item(ns) da versão anterior migrados.`);
  } catch (e) {
    logger.warn(`⚠️ [Lixeira] Migração da lixeira antiga falhou: ${e.message}`);
  }
}

async function listarLixeira({ colecao = null, busca = null, limite = 50, pagina = 1 } = {}) {
  const db = obterDb();
  await migrarLixeiraAntiga(db);
  const filtro = {};
  if (colecao) filtro.colecao = String(colecao).slice(0, 120);
  if (busca) filtro.removidoPorNome = { $regex: escaparRegex(String(busca).slice(0, 60)), $options: 'i' };
  const lim = Math.min(Math.max(parseInt(limite, 10) || 50, 1), 200);
  const skip = (Math.max(parseInt(pagina, 10) || 1, 1) - 1) * lim;
  const col = db.collection(COLECAO_LOTES);
  const [lotes, total] = await Promise.all([
    col.find(filtro).sort({ removidoEm: -1 }).skip(skip).limit(lim).toArray(),
    col.countDocuments(filtro)
  ]);
  return {
    total,
    itens: lotes.map((l) => ({
      loteId: String(l._id),
      colecao: l.colecao,
      quantidade: l.quantidade,
      motivo: l.motivo,
      origem: l.origem,
      rota: l.rota,
      removidoPor: { id: l.removidoPor || null, nome: l.removidoPorNome || null, role: l.removidoPorRole || null },
      removidoEm: l.removidoEm,
      expiraEm: l.expiraEm,
      amostra: l.amostra || {}
    }))
  };
}

async function listarItensDoLote(loteId, { limite = 50, pagina = 1 } = {}) {
  const db = obterDb();
  const lote = await db.collection(COLECAO_LOTES).findOne({ _id: String(loteId) });
  if (!lote) throw erro('Exclusão não encontrada na lixeira (pode ter expirado)', 404);
  const lim = Math.min(Math.max(parseInt(limite, 10) || 50, 1), 200);
  const skip = (Math.max(parseInt(pagina, 10) || 1, 1) - 1) * lim;
  const itens = await db.collection(COLECAO_LIXEIRA).find({ loteId: lote._id }).sort({ _id: 1 }).skip(skip).limit(lim).toArray();
  return {
    total: lote.quantidade,
    colecao: lote.colecao,
    itens: itens.map((i) => ({ id: String(i._id), documentoId: String(i.documentoId), resumo: resumir(i.documento || {}) }))
  };
}

function objectId(id) {
  if (!mongoose.Types.ObjectId.isValid(id)) throw erro('ID inválido', 400);
  return new mongoose.Types.ObjectId(id);
}

// recalcula o lote depois de restaurar/excluir itens (remove o lote se esvaziou)
async function atualizarLote(db, loteId) {
  if (!loteId) return;
  const restante = await db.collection(COLECAO_LIXEIRA).countDocuments({ loteId });
  if (restante === 0) await db.collection(COLECAO_LOTES).deleteOne({ _id: loteId });
  else await db.collection(COLECAO_LOTES).updateOne({ _id: loteId }, { $set: { quantidade: restante } });
}

// Restaura TODOS os documentos de uma exclusão (inclusive coleção inteira) com o mesmo _id.
// Documentos que já existem de novo NÃO são alterados (ficam na lixeira e são contados).
async function restaurarLote(loteId, usuario = null) {
  const db = obterDb();
  const lote = await db.collection(COLECAO_LOTES).findOne({ _id: String(loteId) });
  if (!lote) throw erro('Exclusão não encontrada na lixeira (pode ter expirado)', 404);

  const alvo = db.collection(lote.colecao);
  const itens = db.collection(COLECAO_LIXEIRA);
  let restaurados = 0;
  let jaExistiam = 0;
  let pacote = [];

  if (lote.tipo === 'lista') {
    for (const item of await itens.find({ loteId: lote._id }).toArray()) {
      if (await recolocarNasListas(db, item)) {
        await itens.deleteOne({ _id: item._id });
        restaurados++;
      }
    }
    await atualizarLote(db, lote._id);
    if (!restaurados) throw erro('O registro que continha a lista não existe mais. Restaure-o primeiro e tente de novo.', 409);
    logger.info(`♻️ [Lixeira] Itens de lista de "${lote.colecao}" recolocados (${restaurados} registro(s))`);
    return { colecao: lote.colecao, restaurados, jaExistiam: 0, total: restaurados };
  }

  const processar = async () => {
    if (!pacote.length) return;
    const ids = pacote.map((i) => i.documentoId);
    const existentes = new Set((await alvo.find({ _id: { $in: ids } }, { projection: { _id: 1 } }).toArray()).map((d) => String(d._id)));
    const novos = pacote.filter((i) => !existentes.has(String(i.documentoId)));
    if (novos.length) {
      await alvo.insertMany(novos.map((i) => i.documento), { ordered: false, bypassDocumentValidation: true });
      await itens.deleteMany({ _id: { $in: novos.map((i) => i._id) } });
    }
    restaurados += novos.length;
    jaExistiam += pacote.length - novos.length;
    pacote = [];
  };

  for await (const it of itens.find({ loteId: lote._id }).batchSize(500)) {
    pacote.push(it);
    if (pacote.length >= 500) await processar();
  }
  await processar();
  await atualizarLote(db, lote._id);

  const uso = resolverUsuario(usuario);
  logger.info(`♻️ [Lixeira] Lote ${lote._id} de "${lote.colecao}" restaurado por ${uso.nome || uso.id || '?'}: ${restaurados} restaurado(s), ${jaExistiam} já existia(m)`);
  return { colecao: lote.colecao, restaurados, jaExistiam, total: restaurados + jaExistiam };
}

async function restaurarDaLixeira(id, usuario = null, { sobrescrever = false } = {}) {
  const db = obterDb();
  const itens = db.collection(COLECAO_LIXEIRA);
  const item = await itens.findOne({ _id: objectId(id) });
  if (!item) throw erro('Item não encontrado na lixeira (pode ter expirado)', 404);
  const alvo = db.collection(item.colecao);

  if (item.tipo === 'lista') {
    if (!(await recolocarNasListas(db, item))) {
      throw erro('O registro que continha a lista não existe mais. Restaure-o primeiro e tente de novo.', 409);
    }
    await itens.deleteOne({ _id: item._id });
    await atualizarLote(db, item.loteId);
    return { colecao: item.colecao, id: String(item.documentoId) };
  }

  try {
    await alvo.insertOne(item.documento);
  } catch (e) {
    if (!(e && e.code === 11000)) throw e;
    if (!sobrescrever) throw erro('Já existe um registro com o mesmo ID. Nada foi alterado.', 409);
    const atual = await alvo.findOne({ _id: item.documentoId });
    if (atual) {
      await moverParaLixeira({ colecao: item.colecao, documentos: [atual], motivo: 'substituido-por-restauracao', usuario, origem: 'lixeira', obrigatorio: true });
    }
    await alvo.replaceOne({ _id: item.documentoId }, item.documento);
  }
  await itens.deleteOne({ _id: item._id });
  await atualizarLote(db, item.loteId);
  const uso = resolverUsuario(usuario);
  logger.info(`♻️ [Lixeira] ${item.colecao}/${item.documentoId} restaurado por ${uso.nome || uso.id || '?'}`);
  return { colecao: item.colecao, id: String(item.documentoId) };
}

async function excluirDaLixeira(id) {
  const db = obterDb();
  const item = await db.collection(COLECAO_LIXEIRA).findOne({ _id: objectId(id) });
  if (!item) throw erro('Item não encontrado na lixeira', 404);
  await db.collection(COLECAO_LIXEIRA).deleteOne({ _id: item._id });
  await atualizarLote(db, item.loteId);
}

async function excluirLoteDaLixeira(loteId) {
  const db = obterDb();
  const lote = await db.collection(COLECAO_LOTES).findOne({ _id: String(loteId) });
  if (!lote) throw erro('Exclusão não encontrada na lixeira', 404);
  await db.collection(COLECAO_LIXEIRA).deleteMany({ loteId: lote._id });
  await db.collection(COLECAO_LOTES).deleteOne({ _id: lote._id });
}

// ----------------------------------------------------------------------------
// ITENS REMOVIDOS DE DENTRO DE LISTAS ($pull / $pullAll)
// ----------------------------------------------------------------------------
// O documento continua existindo, então guardamos SÓ o que saiu de cada lista.
// Restaurar = recolocar esses itens, sem desfazer outras alterações do documento.
const MAX_DOCS_LISTA = 2000;

const lerCampo = (obj, caminhoCampo) => caminhoCampo.split('.').reduce((o, k) => (o == null ? o : o[k]), obj);
const assinatura = (v) => JSON.stringify(EJSON().serialize({ v }, { relaxed: false }));
// subdocumentos são comparados pelo _id (podem ter sido editados depois)
const identidade = (v) => (v && typeof v === 'object' && !v._bsontype && v._id ? assinatura(v._id) : assinatura(v));

function camposRemovidos(update) {
  if (!update || Array.isArray(update)) return [];
  return [...new Set([...Object.keys(update.$pull || {}), ...Object.keys(update.$pullAll || {})])]
    .filter((c) => !c.includes('$'));
}

function diferencaListas(antes, depois, campos) {
  const listas = [];
  for (const campo of campos) {
    const a = lerCampo(antes, campo);
    if (!Array.isArray(a)) continue;
    const d = lerCampo(depois, campo);
    const restantes = new Set((Array.isArray(d) ? d : []).map(identidade));
    const itens = a.filter((v) => !restantes.has(identidade(v)));
    if (itens.length) listas.push({ campo, itens });
  }
  return listas;
}

async function gravarListasNaLixeira({ colecao, alteracoes }) {
  const db = obterDb();
  await garantirIndicesLixeira(db);
  const quem = resolverUsuario(null);
  const agora = new Date();
  const expira = new Date(agora.getTime() + CFG.lixeiraDias * 24 * 60 * 60 * 1000);
  const loteId = crypto.randomUUID();

  const registros = alteracoes.map(({ documentoId, listas }) => ({
    loteId, colecao, documentoId, tipo: 'lista', listas,
    // usado apenas para exibir o resumo na tela
    documento: {
      _id: documentoId,
      descricao: `Removido da lista ${listas.map((l) => l.campo).join(', ')}`,
      itens: listas.reduce((t, l) => t + l.itens.length, 0)
    },
    removidoEm: agora, expiraEm: expira
  }));
  await db.collection(COLECAO_LIXEIRA).insertMany(registros, { ordered: true });
  await db.collection(COLECAO_LOTES).insertOne({
    _id: loteId, colecao, tipo: 'lista', motivo: 'remocao-de-lista', origem: 'mongoose',
    rota: rotaAtual(), removidoPor: quem.id, removidoPorNome: quem.nome, removidoPorRole: quem.role,
    removidoEm: agora, expiraEm: expira, quantidade: registros.length,
    amostra: resumir(registros[0].documento)
  });
}

// devolve false se o documento não existe mais (o item permanece na lixeira)
async function recolocarNasListas(db, item) {
  const col = db.collection(item.colecao);
  const atual = await col.findOne({ _id: item.documentoId });
  if (!atual) return false;
  const push = {};
  for (const { campo, itens } of item.listas || []) {
    const lista = lerCampo(atual, campo);
    const presentes = new Set((Array.isArray(lista) ? lista : []).map(identidade));
    const faltando = itens.filter((v) => !presentes.has(identidade(v)));
    if (faltando.length) push[campo] = { $each: faltando };
  }
  if (Object.keys(push).length) await col.updateOne({ _id: item.documentoId }, { $push: push });
  return true;
}

// Plugin global do Mongoose: toda exclusão feita via Model.* guarda cópia na lixeira,
// com QUEM apagou. Registre ANTES de compilar os models:
//     mongoose.plugin(backupService.pluginLixeira());
function pluginLixeira() {
  const ignorarPadrao = [/^lixeira/i, /^sessions?$/i, /rascunho/i, /logs?$/i, /cache/i, /^tmp|temp/i, /notifica/i, /^__restore_tmp_/];
  const deveIgnorar = (nome) =>
    !nome || CFG.lixeiraIgnorar.includes(nome) || ignorarPadrao.some((re) => re.test(nome));

  return function lixeiraPlugin(schema) {
    const capturar = (modo) => async function lixeiraPre() {
      try {
        const db = obterDbSilencioso();
        if (!db) return;

        let nomeColecao; let filtro; const buscaOpcoes = {};
        if (typeof this.getFilter === 'function') { // query middleware
          nomeColecao = this.model.collection.name;
          if (deveIgnorar(nomeColecao)) return;
          filtro = this.cast(this.model, { ...this.getFilter() });
          const o = this.getOptions ? this.getOptions() : {};
          if (o && o.sort) buscaOpcoes.sort = o.sort;
        } else { // document middleware
          nomeColecao = this.constructor.collection.name;
          if (deveIgnorar(nomeColecao)) return;
          filtro = { _id: this._id };
        }

        if (modo === 'varios') {
          const total = await db.collection(nomeColecao).countDocuments(filtro);
          if (total > CFG.lixeiraMax) {
            logger.warn(`⚠️ [Lixeira] Exclusão em massa em "${nomeColecao}" acima de ${CFG.lixeiraMax} registros: sem cópia na lixeira.`);
            return;
          }
        }
        await copiarParaLixeira({
          colecao: nomeColecao, filtro, modo, buscaOpcoes,
          motivo: modo === 'varios' ? 'exclusao-em-massa' : 'exclusao', origem: 'mongoose'
        });
      } catch (e) {
        logger.warn(`⚠️ [Lixeira] Captura falhou (a exclusão segue normalmente): ${e.message}`);
      }
    };

    const registrar = (evento, opcoes, modo) => {
      try {
        schema.pre(evento, opcoes, capturar(modo));
      } catch (_) { /* versão do mongoose sem este hook */ }
    };

    registrar('findOneAndDelete', { query: true, document: false }, 'um');
    registrar('findOneAndRemove', { query: true, document: false }, 'um');
    registrar('deleteOne', { query: true, document: false }, 'um');
    registrar('deleteMany', { query: true, document: false }, 'varios');
    registrar('deleteOne', { query: false, document: true }, 'um');
    registrar('remove', { query: false, document: true }, 'um');

    // $pull / $pullAll: guarda o estado antes e compara depois da atualização
    async function antesDaLista() {
      this._lixeiraListas = null;
      try {
        const db = obterDbSilencioso();
        if (!db) return;
        const campos = camposRemovidos(this.getUpdate());
        if (!campos.length) return;
        const nome = this.model.collection.name;
        if (deveIgnorar(nome)) return;

        const filtro = this.cast(this.model, { ...this.getFilter() });
        const projecao = Object.fromEntries(campos.map((c) => [c, 1]));
        const limite = this.op === 'updateMany' ? MAX_DOCS_LISTA + 1 : 1;
        const sort = (this.getOptions && this.getOptions().sort) || undefined;
        const docs = await db.collection(nome).find(filtro, { projection: projecao, sort }).limit(limite).toArray();
        if (docs.length > MAX_DOCS_LISTA) {
          logger.warn(`⚠️ [Lixeira] Remoção de listas em "${nome}" acima de ${MAX_DOCS_LISTA} documentos: sem cópia.`);
          return;
        }
        this._lixeiraListas = { nome, campos, docs };
      } catch (e) {
        logger.warn(`⚠️ [Lixeira] Captura de lista falhou (a alteração segue normalmente): ${e.message}`);
      }
    }

    async function depoisDaLista() {
      const antes = this._lixeiraListas;
      this._lixeiraListas = null;
      if (!antes || !antes.docs.length) return;
      try {
        const col = obterDb().collection(antes.nome);
        const depois = await col.find(
          { _id: { $in: antes.docs.map((d) => d._id) } },
          { projection: Object.fromEntries(antes.campos.map((c) => [c, 1])) }
        ).toArray();
        const porId = new Map(depois.map((d) => [String(d._id), d]));
        const alteracoes = antes.docs
          .filter((d) => porId.has(String(d._id)))
          .map((d) => ({ documentoId: d._id, listas: diferencaListas(d, porId.get(String(d._id)), antes.campos) }))
          .filter((a) => a.listas.length);
        if (alteracoes.length) await gravarListasNaLixeira({ colecao: antes.nome, alteracoes });
      } catch (e) {
        logger.warn(`⚠️ [Lixeira] Não foi possível guardar os itens removidos de "${antes.nome}": ${e.message}`);
      }
    }

    for (const evento of ['updateOne', 'updateMany', 'findOneAndUpdate']) {
      schema.pre(evento, { query: true, document: false }, antesDaLista);
      schema.post(evento, { query: true, document: false }, depoisDaLista);
    }
  };
}

// ----------------------------------------------------------------------------
// CÓPIA EXTERNA (S3 compatível: AWS S3, Cloudflare R2, Backblaze B2, MinIO...)
// ----------------------------------------------------------------------------
function offsiteConfigurado() {
  return !!(process.env.BACKUP_S3_BUCKET && process.env.BACKUP_S3_ACCESS_KEY_ID && process.env.BACKUP_S3_SECRET_ACCESS_KEY);
}

function offsiteDestino(nome) {
  const prefixo = process.env.BACKUP_S3_PREFIX || 'backups/';
  return `${process.env.BACKUP_S3_BUCKET}/${prefixo}${nome}`;
}

function clienteS3() {
  let S3;
  try {
    S3 = require('@aws-sdk/client-s3');
  } catch (_) {
    throw erro('Pacote "@aws-sdk/client-s3" não instalado. Rode: npm install @aws-sdk/client-s3', 500);
  }
  const endpoint = process.env.BACKUP_S3_ENDPOINT || undefined;
  const client = new S3.S3Client({
    region: process.env.BACKUP_S3_REGION || 'auto',
    endpoint,
    forcePathStyle: !!endpoint,
    credentials: {
      accessKeyId: process.env.BACKUP_S3_ACCESS_KEY_ID,
      secretAccessKey: process.env.BACKUP_S3_SECRET_ACCESS_KEY
    }
  });
  return { S3, client };
}

const chaveRemota = (arquivo) => (process.env.BACKUP_S3_PREFIX || 'backups/') + arquivo;

let cacheRemoto = null; // { em, mapa }
let ultimoErroRemoto = null;

// nome -> { tamanho, modificado, temMeta }. Se a nuvem falhar, a tela segue com os locais.
async function listarRemotos(forcar = false) {
  if (!offsiteConfigurado()) return new Map();
  if (!forcar && cacheRemoto && Date.now() - cacheRemoto.em < 30 * 1000) return cacheRemoto.mapa;
  try {
    const { S3, client } = clienteS3();
    const prefixo = chaveRemota('');
    const objetos = new Map();
    let ContinuationToken;
    do {
      const r = await client.send(new S3.ListObjectsV2Command({
        Bucket: process.env.BACKUP_S3_BUCKET, Prefix: prefixo, ContinuationToken
      }));
      for (const o of r.Contents || []) objetos.set(o.Key.slice(prefixo.length), o);
      ContinuationToken = r.IsTruncated ? r.NextContinuationToken : undefined;
    } while (ContinuationToken);

    const mapa = new Map();
    for (const [nome, o] of objetos) {
      if (!validarNome(nome)) continue;
      mapa.set(nome, { tamanho: o.Size, modificado: new Date(o.LastModified), temMeta: objetos.has(nome + '.meta.json') });
    }
    cacheRemoto = { em: Date.now(), mapa };
    ultimoErroRemoto = null;
    return mapa;
  } catch (e) {
    ultimoErroRemoto = e.message;
    logger.error(`❌ [Backup] Falha ao listar a nuvem: ${e.message}`);
    return new Map();
  }
}

// grava em arquivo temporário e só renomeia quando o download termina
async function baixarObjeto(arquivo, destino) {
  const { S3, client } = clienteS3();
  const tmp = `${destino}.${crypto.randomUUID()}.tmp`;
  try {
    const r = await client.send(new S3.GetObjectCommand({
      Bucket: process.env.BACKUP_S3_BUCKET, Key: chaveRemota(arquivo)
    }));
    await pipeline(r.Body, fs.createWriteStream(tmp, { mode: 0o600 }));
    await fsp.rename(tmp, destino);
  } catch (e) {
    await fsp.unlink(tmp).catch(() => {});
    throw e;
  }
}

async function baixarMeta(nome) {
  const p = caminho(nome) + '.meta.json';
  if (await existe(p)) return;
  await baixarObjeto(nome + '.meta.json', p).catch((e) => logger.warn(`⚠️ [Backup] Sem metadados de ${nome}: ${e.message}`));
}

// devolve o caminho local, baixando da nuvem se o arquivo não estiver no disco
async function garantirLocal(nome) {
  const p = caminho(nome);
  if (await existe(p)) return p;
  if (!offsiteConfigurado()) throw erro('Arquivo de backup não encontrado', 404);
  await fsp.mkdir(BACKUP_DIR, { recursive: true });
  try {
    await baixarObjeto(nome, p);
  } catch (e) {
    if (e.name === 'NoSuchKey') throw erro('Arquivo de backup não encontrado', 404);
    throw erro(`Falha ao baixar o backup da nuvem: ${e.message}`, 502);
  }
  await baixarMeta(nome);
  return p;
}

async function excluirRemoto(nome) {
  const { S3, client } = clienteS3();
  for (const arquivo of [nome, nome + '.meta.json']) {
    await client.send(new S3.DeleteObjectCommand({
      Bucket: process.env.BACKUP_S3_BUCKET, Key: chaveRemota(arquivo)
    }));
  }
  cacheRemoto = null;
}

async function enviarOffsite(nome) {
  if (!offsiteConfigurado()) throw erro('Armazenamento externo não configurado (BACKUP_S3_*)', 400);
  const { S3, client } = clienteS3();
  const p = caminho(nome);
  if (!(await existe(p))) throw erro('Arquivo de backup não encontrado', 404);

  const prefixo = process.env.BACKUP_S3_PREFIX || 'backups/';
  const enviar = async (arquivo, chave) => {
    const st = await fsp.stat(arquivo);
    await client.send(new S3.PutObjectCommand({
      Bucket: process.env.BACKUP_S3_BUCKET,
      Key: chave,
      Body: fs.createReadStream(arquivo),
      ContentLength: st.size
    }));
  };
  await enviar(p, prefixo + nome);
  if (await existe(p + '.meta.json')) await enviar(p + '.meta.json', prefixo + nome + '.meta.json');
  cacheRemoto = null;
  logger.info(`☁️ [Backup] Cópia externa enviada: ${offsiteDestino(nome)}`);
}

async function enviarOffsiteManual(nome) {
  await enviarOffsite(nome);
  const p = caminho(nome);
  const meta = (await lerMeta(nome)) || { nome };
  meta.offsite = { enviadoEm: new Date().toISOString(), destino: offsiteDestino(nome) };
  await fsp.writeFile(p + '.meta.json', JSON.stringify(meta, null, 2), { mode: 0o600 });
  return meta.offsite;
}

// ----------------------------------------------------------------------------
// AGENDADOR (somente no horário programado)
// ----------------------------------------------------------------------------
let agendadorIniciado = false;
let ultimaFalhaAuto = 0;

const DIAS_FREQUENCIA = { daily: 1, weekly: 7, monthly: 30 };
const DIA_MS = 24 * 60 * 60 * 1000;

function horarioDoDia(data) {
  const [h, m] = CFG.horario.split(':').map(Number);
  return new Date(data.getFullYear(), data.getMonth(), data.getDate(), h, m, 0, 0);
}

// deve haver um backup automático feito a partir deste momento; se não houver, roda agora
function momentoDevido(agora = new Date()) {
  if (CFG.frequencia === 'hourly') {
    return new Date(agora.getFullYear(), agora.getMonth(), agora.getDate(), agora.getHours(), 0, 0, 0);
  }
  const hoje = horarioDoDia(agora);
  const ultimoHorario = agora >= hoje ? hoje.getTime() : hoje.getTime() - DIA_MS;
  return new Date(ultimoHorario - (DIAS_FREQUENCIA[CFG.frequencia] - 1) * DIA_MS);
}

function proximoAgendamento(agora = new Date(), ultimo = null) {
  if (CFG.frequencia === 'hourly') return new Date(momentoDevido(agora).getTime() + 60 * 60 * 1000);
  const hoje = horarioDoDia(agora);
  let proximo = agora < hoje ? hoje : new Date(hoje.getTime() + DIA_MS);
  if (ultimo) {
    const minimo = horarioDoDia(new Date(new Date(ultimo).getTime() + DIAS_FREQUENCIA[CFG.frequencia] * DIA_MS));
    if (minimo > proximo) proximo = minimo;
  }
  return proximo;
}

// só dispara perto do horário programado: subir o servidor (deploy/reinício) não gera backup
function dentroDaJanela(agora = new Date()) {
  if (CFG.frequencia === 'hourly') return agora.getMinutes() < 15;
  const hoje = horarioDoDia(agora).getTime();
  const ultimoHorario = agora.getTime() >= hoje ? hoje : hoje - DIA_MS;
  return agora.getTime() - ultimoHorario < 30 * 60 * 1000;
}

async function ultimoBackupAutomatico() {
  const lista = await listarBackups();
  const a = lista.find((b) => b.tipo === 'automatico');
  return a ? new Date(a.data) : null;
}

async function verificarAgendamento() {
  await carregarPreferencias();
  if (!CFG.auto) return { executou: false, motivo: 'agendador desligado' };
  if (mongoose.connection.readyState !== 1) return { executou: false, motivo: 'banco offline' };
  if (jobAtivo) return { executou: false, motivo: 'operação em andamento' };
  if (Date.now() - ultimaFalhaAuto < 60 * 60 * 1000) return { executou: false, motivo: 'aguardando após falha recente' };

  if (!dentroDaJanela()) return { executou: false, motivo: 'fora do horário programado' };

  const devido = momentoDevido();
  const ultimo = await ultimoBackupAutomatico();
  if (ultimo && ultimo >= devido) return { executou: false, motivo: 'backup do período já existe' };

  logger.info('⏰ [Backup] Iniciando backup automático...');
  const job = executarJob('criar', 'agendador', (atualizar) => criarBackup({ tipo: 'automatico', usuario: 'agendador', atualizar }));
  job.promessa.catch(() => { ultimaFalhaAuto = Date.now(); });
  return { executou: true, jobId: job.id };
}

function iniciarAgendador() {
  if (agendadorIniciado) return;
  agendadorIniciado = true;
  if (!CFG.auto) {
    logger.warn('⚠️ [Backup] Backup automático DESLIGADO (BACKUP_AUTO=false).');
    return;
  }
  const tick = () => verificarAgendamento().catch((e) => logger.error(`❌ [Backup] Agendador: ${e.message}`));
  const t1 = setTimeout(tick, 60 * 1000);          // caso suba dentro do horário programado
  const t2 = setInterval(tick, 10 * 60 * 1000);    // checa a cada 10 min
  if (t1.unref) t1.unref();
  if (t2.unref) t2.unref();
  logger.info(`✅ [Backup] Agendador iniciado (diário às ${CFG.horario}, rodízio ${RODIZIO.dias} diários/${RODIZIO.semanas} semanais/${RODIZIO.meses} mensais, ${offsiteConfigurado() ? 'com' : 'SEM'} cópia externa)`);
}

async function obterStatus() {
  await carregarPreferencias();
  const lista = await listarBackups().catch(() => []);
  const agora = Date.now();
  const ultimo = lista[0] || null;
  const ultimoAuto = lista.find((b) => b.tipo === 'automatico') || null;
  const alertas = [];

  if (mongoose.connection.readyState !== 1) alertas.push({ nivel: 'erro', texto: 'O banco de dados está offline no momento.' });
  if (!CFG.auto) alertas.push({ nivel: 'erro', texto: 'O backup automático está DESLIGADO (nas Configurações ou no .env).' });
  if (!ultimo) alertas.push({ nivel: 'erro', texto: 'Nenhum backup existe ainda. Crie o primeiro agora.' });
  else if (agora - new Date(ultimo.data).getTime() > 36 * 60 * 60 * 1000) {
    alertas.push({ nivel: 'aviso', texto: 'O último backup tem mais de 36 horas.' });
  }
  if (offsiteConfigurado() && CFG.destino === 'local') {
    alertas.push({ nivel: 'aviso', texto: 'O envio para a nuvem está desativado nas Configurações.' });
  } else if (!offsiteConfigurado()) {
    alertas.push({ nivel: 'aviso', texto: 'Sem cópia externa configurada: se o servidor for recriado ou o disco perdido, os backups locais se perdem junto. Configure BACKUP_S3_* ou baixe cópias periodicamente.' });
  }
  if (ultimoErroRemoto) {
    alertas.push({ nivel: 'erro', texto: `Não foi possível listar os backups da nuvem: ${ultimoErroRemoto}` });
  }
  if (process.env.RENDER && !process.env.BACKUP_DIR && !enviarParaNuvem()) {
    alertas.push({ nivel: 'aviso', texto: 'Hospedagem Render detectada sem disco persistente: a pasta de backups é apagada a cada deploy/reinício. Use cópia externa ou um Persistent Disk (BACKUP_DIR).' });
  }
  if (!chaveCripto()) {
    alertas.push({ nivel: 'info', texto: 'Backups sem criptografia. Eles contêm hashes de senha e dados pessoais; defina BACKUP_ENCRYPTION_KEY para protegê-los.' });
  }
  const comErroOffsite = lista.find((b) => b.offsiteErro);
  if (comErroOffsite && offsiteConfigurado()) {
    alertas.push({ nivel: 'aviso', texto: `Falha no envio da cópia externa de ${comErroOffsite.nome}: ${comErroOffsite.offsiteErro}` });
  }

  return {
    bancoConectado: mongoose.connection.readyState === 1,
    automatico: CFG.auto,
    horario: CFG.horario,
    manterDias: CFG.manterDias,
    maxBackups: CFG.maxBackups,
    ultimoBackup: ultimo ? { nome: ultimo.nome, data: ultimo.data, tipo: ultimo.tipo } : null,
    ultimoAutomatico: ultimoAuto ? ultimoAuto.data : null,
    proximoAutomatico: CFG.auto ? proximoAgendamento(new Date(), ultimoAuto && ultimoAuto.data).toISOString() : null,
    copiaExterna: enviarParaNuvem(),
    frequencia: CFG.frequencia,
    criptografia: !!chaveCripto(),
    lixeiraDias: CFG.lixeiraDias,
    jobAtivo: jobAtivo ? { id: jobAtivo.id, tipo: jobAtivo.tipo, fase: jobAtivo.fase } : null,
    alertas
  };
}

module.exports = {
  // arquivos
  listarBackups, garantirLocal, criarBackup, excluirBackup, validarBackup, aplicarRetencao, caminho, validarNome,
  // restauração
  restaurarBackup, restaurarRegistro, buscarRegistrosNoBackup, listarColecoesDoBackup,
  // lixeira
  moverParaLixeira, copiarParaLixeira, protegerAntesDeExcluir, listarLixeira, listarItensDoLote,
  restaurarLote, restaurarDaLixeira, excluirDaLixeira, excluirLoteDaLixeira, pluginLixeira,
  // quem fez a ação
  comUsuario, middlewareUsuario,
  // tarefas
  executarJob, statusJob,
  // externo + agendador
  offsiteConfigurado, enviarOffsiteManual, iniciarAgendador, verificarAgendamento, obterStatus,
  // para testes
  _internals: { abrirStreamTexto, linhas, momentoDevido, dentroDaJanela, proximoAgendamento, CFG, BACKUP_DIR, TMP_PREFIX, resetarMigracao: () => { lixeiraMigrada = false; } }
};