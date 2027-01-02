// ============================================================================
// SERVIÇO DE ANO LETIVO (compartilhado por todos os módulos de atendimento)
// Arquivo: services/ano-letivo-service.js
//
// A configuração fica na coleção Config, chave "sistema.anoLetivo":
//   { habilitado, anoVigente, anos: [2027, 2027], anoBaseTurmas, serieMaxima }
//
// - habilitado = false  -> TUDO funciona como antes (sem filtro, sem seletor).
// - habilitado = true   -> cada módulo filtra por ano letivo; o ano padrão é o anoVigente.
// - vigenteAutomatico   -> true (padrão): o vigente é o ano do calendário e vira sozinho em 1º de janeiro.
//                          false: vale o anoVigente escolhido pelo admin.
// - anoBaseTurmas       -> ano a que User.turma (cadastro dos alunos) corresponde hoje.
//                          Se o cadastro ainda está com as turmas de 2027, em 2027 o sistema
//                          mostra 101 como 201, 201 como 301. Depois que a escola realocar os
//                          alunos no cadastro, o admin muda para 2027 e a conversão para.
// ============================================================================
const mongoose = require('mongoose');

const CHAVE = 'sistema.anoLetivo';
const TTL_MS = 30 * 1000;
const caches = new Map(); // um por escola

function anoAtualBR() {
  return parseInt(
    new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo', year: 'numeric' }).format(new Date()),
    10
  );
}

function getConfigModel() {
  return mongoose.model('Config'); // registrado pelo server.js
}

// Normaliza qualquer valor salvo para o formato esperado
function normalizar(bruto) {
  const b = bruto && typeof bruto === 'object' ? bruto : {};
  let anos = Array.isArray(b.anos)
    ? b.anos.map(a => parseInt(a, 10)).filter(a => a >= 2000 && a <= 2100)
    : [];
  const automatico = b.vigenteAutomatico !== false; // configurações antigas entram no automático
  let vigente = automatico ? anoAtualBR() : parseInt(b.anoVigente, 10);
  // Inclui no seletor os anos que passaram desde o último salvo (sem buracos)
  if (automatico && anos.length) {
    for (let a = Math.max(...anos) + 1; a < vigente; a++) anos.push(a);
  }
  if (!vigente) vigente = anos.length ? anos[anos.length - 1] : anoAtualBR();
  anos = [...new Set([...anos, vigente])].sort((a, b) => a - b);

  let base = parseInt(b.anoBaseTurmas, 10);
  if (!base) base = anos[0]; // o ano-base NÃO avança sozinho: depende do cadastro das turmas

  return {
    habilitado: b.habilitado === true,
    anoVigente: vigente,
    vigenteAutomatico: automatico,
    anos,
    anoBaseTurmas: base,
    serieMaxima: parseInt(b.serieMaxima, 10) || 3
  };
}

async function obterConfig(forcar = false) {
  const escola = require('./tenant').atual() || 'todas';
  const cache = caches.get(escola);
  if (!forcar && cache && cache.expira > Date.now()) return cache.valor;
  let valor;
  try {
    const doc = await getConfigModel().findOne({ chave: CHAVE }).lean();
    valor = normalizar(doc ? doc.valor : null);
  } catch (e) {
    valor = normalizar(null); // desabilitado
  }
  caches.set(escola, { valor, expira: Date.now() + TTL_MS });
  return valor;
}

function invalidarCache() {
  caches.clear();
}

// Valida e salva (usado pela tela do admin)
async function salvarConfig(entrada, userId) {
  const cfg = normalizar(entrada);
  if (cfg.habilitado) {
    if (cfg.anos.length === 0) throw new Error('Informe ao menos um ano letivo.');
    if (!cfg.anos.includes(cfg.anoVigente)) throw new Error('O ano vigente precisa estar na lista de anos.');
    if (!cfg.anos.includes(cfg.anoBaseTurmas)) throw new Error('O ano-base das turmas precisa estar na lista de anos.');
    if (cfg.serieMaxima < 1 || cfg.serieMaxima > 9) throw new Error('Maior série inválida.');
  }
  await getConfigModel().findOneAndUpdate(
    { chave: CHAVE },
    {
      $set: {
        valor: cfg, tipo: 'object', categoria: 'sistema',
        descricao: 'Ano letivo (seletor e filtro dos módulos de atendimento)',
        publico: false, atualizadoPor: userId, atualizadoEm: new Date()
      }
    },
    { upsert: true, new: true, setDefaultsOnInsert: true }
  );
  invalidarCache();
  return cfg;
}

// Middleware: define req.anoLetivo (null quando desabilitado) e req.anoLetivoConfig
async function middleware(req, res, next) {
  try {
    const cfg = await obterConfig();
    req.anoLetivoConfig = cfg;
    if (!cfg.habilitado) {
      req.anoLetivo = null;
    } else {
      const bruto = parseInt(req.headers['x-ano-letivo'] || req.query.anoLetivo, 10);
      req.anoLetivo = cfg.anos.includes(bruto) ? bruto : cfg.anoVigente;
    }
  } catch (e) {
    req.anoLetivo = null;
    req.anoLetivoConfig = null;
  }
  next();
}

// Filtro por ano. Pega registros novos (campoAno) e antigos sem o campo (pela data).
function filtroAnoLetivo(ano, { campoAno = 'anoLetivo', campoData = 'createdAt' } = {}) {
  const a = parseInt(ano, 10);
  if (!a) return {};
  const inicio = new Date(`${a}-01-01T00:00:00.000-03:00`);
  const fim = new Date(`${a + 1}-01-01T00:00:00.000-03:00`);
  return {
    $or: [
      { [campoAno]: a },
      { [campoAno]: { $exists: false }, [campoData]: { $gte: inicio, $lt: fim } },
      { [campoAno]: null, [campoData]: { $gte: inicio, $lt: fim } }
    ]
  };
}

// Junta um filtro qualquer com o filtro do ano (sem ano = devolve o filtro original)
function comAno(filtro, ano, opts) {
  const f = filtroAnoLetivo(ano, opts);
  if (Object.keys(f).length === 0) return filtro || {};
  if (!filtro || Object.keys(filtro).length === 0) return f;
  return { $and: [filtro, f] };
}

// ---------- Conversão de turmas entre anos (101 em 2027 => 201 em 2027) ----------
const REGEX_TURMA = /^(\d)(\d{2}.*)$/;

// Turma do cadastro -> turma no ano escolhido (funciona para frente E para trás).
//   anoBaseTurmas = 2027:  201 (cadastro) -> 2027: 201 | 2027: 101 | 2028: 301
// null = nesse ano o aluno não tinha turma (ainda não existia / já tinha concluído).
function turmaParaAno(turma, ano, cfg) {
  if (!turma || turma === 'Não informada') return turma || null;
  if (!ano || !cfg) return turma;
  const shift = ano - cfg.anoBaseTurmas;
  if (shift === 0) return turma;
  const m = REGEX_TURMA.exec(String(turma).trim());
  if (!m) return turma; // formato diferente (ex.: "1A"): não converte
  const serie = parseInt(m[1], 10) + shift;
  if (serie < 1 || serie > cfg.serieMaxima) return null;
  return `${serie}${m[2]}`;
}

// Turma escolhida no ano -> turma correspondente no cadastro (inverso do anterior).
//   anoBaseTurmas = 2027:  2027: 101 => cadastro 201 | 2028: 301 => cadastro 201
// null = não existe turma de origem no cadastro atual.
function turmaOrigemParaAno(turma, ano, cfg) {
  if (!ano || !cfg) return turma;
  const shift = ano - cfg.anoBaseTurmas;
  if (shift === 0) return turma;
  const m = REGEX_TURMA.exec(String(turma).trim());
  if (!m) return turma;
  const serie = parseInt(m[1], 10) - shift;
  if (serie < 1 || serie > cfg.serieMaxima) return null;
  return `${serie}${m[2]}`;
}

module.exports = {
  CHAVE, anoAtualBR, normalizar, obterConfig, invalidarCache, salvarConfig,
  middleware, filtroAnoLetivo, comAno, turmaParaAno, turmaOrigemParaAno
};