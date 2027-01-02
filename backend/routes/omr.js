// ============================================================================
// OMR - Optical Mark Recognition (Reconhecimento Óptico de Marcas)
// ============================================================================
// Descrição: Rotas para correção automática de provas impressas via OMR
//
// ⚠️ IMPORTANTE:
//   Este router é montado em /api no server.js:
//     app.use('/api', omrRoutes);
//
//   Rotas públicas:
//     GET  /api/omr/health
//     GET  /api/omr/status
//     GET  /api/omr/test
//   Rota autenticada (Bearer token):
//     POST /api/omr/detect
//   Rotas admin:
//     GET    /api/admin/omr/imagens
//     DELETE /api/admin/omr/imagens/:nomeArquivo
//     DELETE /api/admin/omr/limpar
//
// Variáveis de ambiente (todas opcionais):
//   OMR_PORT             porta do Python (padrão 5001)
//   OMR_PYTHON           executável do Python (padrão: python3 ou python)
//   OMR_REQUIRE_AUTH     "false" para deixar /omr/detect público (padrão: exige login)
//   OMR_DEBUG            "1" para o Python gravar imagens de depuração em debug_omr/
//   OMR_MAX_CONCURRENT   leituras simultâneas no Python (padrão 3)
//   OMR_RATE_PER_MIN     leituras por minuto por usuário (padrão 60)
// ============================================================================

const express = require('express');
const router = express.Router();
const path = require('path');
const fs = require('fs');
const { spawn, spawnSync } = require('child_process');
const jwt = require('jsonwebtoken');

const fsp = fs.promises;

// Logger
let logger;
try {
  logger = require('../utils/logger');
} catch (err) {
  logger = console;
}

// ============================================================================
// IMPORTAÇÃO DE MODELOS
// ============================================================================

const User = require('../models/User');

// ============================================================================
// CONFIGURAÇÃO
// ============================================================================

const OMR_PORT = parseInt(process.env.OMR_PORT, 10) || 5001;
const OMR_BASE_URL = `http://127.0.0.1:${OMR_PORT}`;
const OMR_REQUIRE_AUTH = String(process.env.OMR_REQUIRE_AUTH || 'true').toLowerCase() !== 'false';
const OMR_DEBUG = process.env.OMR_DEBUG === '1';
const OMR_MAX_CONCURRENT = Math.max(1, parseInt(process.env.OMR_MAX_CONCURRENT, 10) || 3);
const OMR_MAX_FILA = 12;
const OMR_RATE_PER_MIN = Math.max(5, parseInt(process.env.OMR_RATE_PER_MIN, 10) || 60);
const OMR_DETECT_TIMEOUT_MS = 25000;
const OMR_BODY_LIMIT = '15mb';
const OMR_MAX_IMAGE_CHARS = 14 * 1024 * 1024;

// Caminho do script Python (relativo à pasta backend/)
const OMR_SCRIPT_PATH = path.join(__dirname, '..', 'omr_server.py');

// Pasta onde o OMR salva as imagens de debug (só se OMR_DEBUG=1)
const OMR_DEBUG_FOLDER = path.join(__dirname, '..', 'debug_omr');
const DEBUG_MAX_ARQUIVOS = 300;
const DEBUG_MAX_IDADE_MS = 3 * 24 * 60 * 60 * 1000;

if (!fs.existsSync(OMR_DEBUG_FOLDER)) {
  fs.mkdirSync(OMR_DEBUG_FOLDER, { recursive: true });
  logger.info('📁 Pasta debug_omr criada em:', OMR_DEBUG_FOLDER);
}

// ============================================================================
// ESTADO DO SERVIDOR OMR PYTHON
// ============================================================================

let pythonProcess = null;
let omrServerReady = false;
let encerrando = false;
let tentativasReinicio = 0;
let timerReinicio = null;
let timerSaude = null;

// ============================================================================
// FUNÇÕES AUXILIARES
// ============================================================================

/** fetch nativo (Node 18+) ou node-fetch como alternativa */
async function obterFetch() {
  if (global.fetch) return global.fetch;
  return require('node-fetch');
}

/** fetch com tempo limite */
async function fetchComTimeout(url, opcoes = {}, timeoutMs = 5000) {
  const fetchModule = await obterFetch();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetchModule(url, { ...opcoes, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

function esperar(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/** Descobre o executável do Python (OMR_PYTHON > python3 > python) */
function descobrirPython() {
  if (process.env.OMR_PYTHON) return process.env.OMR_PYTHON;
  if (process.platform === 'win32') return 'python';
  for (const candidato of ['python3', 'python']) {
    try {
      const r = spawnSync(candidato, ['--version'], { stdio: 'ignore' });
      if (r.status === 0) return candidato;
    } catch (e) { /* tenta o próximo */ }
  }
  return 'python3';
}

function formatarBytes(bytes) {
  if (!bytes || bytes === 0) return '0 B';
  const sizes = ['B', 'KB', 'MB', 'GB'];
  const i = Math.min(sizes.length - 1, Math.floor(Math.log(bytes) / Math.log(1024)));
  return (bytes / Math.pow(1024, i)).toFixed(2) + ' ' + sizes[i];
}

/** Determina o tipo da imagem de debug pelo nome do arquivo */
function determinarTipoImagem(nomeArquivo) {
  const nome = nomeArquivo.toLowerCase();
  if (nome.includes('original')) return 'original';
  if (nome.includes('resultado')) return 'resultado';
  if (nome.includes('canon') || nome.includes('binary') || nome.includes('processed')) return 'processada';
  return 'outro';
}

/** Extrai informações do nome do arquivo (respostas, nota, etc) */
function extrairInfoDoNome(nomeArquivo) {
  const info = { prova: null, aluno: null, respostas: null, nota: null };

  const respostaMatch = nomeArquivo.match(/respostas?_([A-J]+)/i);
  if (respostaMatch) info.respostas = respostaMatch[1].split('');

  const notaMatch = nomeArquivo.match(/nota_([\d.]+)/i);
  if (notaMatch) info.nota = parseFloat(notaMatch[1]);

  return info;
}

// ============================================================================
// MIDDLEWARES LOCAIS
// ============================================================================

const authenticateToken = (req, res, next) => {
  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.split(' ')[1];

  if (!token) {
    return res.status(401).json({
      success: false,
      error: 'Acesso negado. Token não fornecido.'
    });
  }

  jwt.verify(token, process.env.JWT_SECRET, async (err, decoded) => {
    if (err) {
      return res.status(403).json({
        success: false,
        error: 'Token inválido ou expirado.'
      });
    }

    if (decoded.temp === true && decoded.purpose === '2fa') {
      req.userId = decoded.id;
      req.userRole = decoded.role;
      req.userNome = decoded.nome;
      req.tokenTemporario = true; // login ainda incompleto (2FA pendente)
      return next();
    }

    try {
      const user = await User.findById(decoded.id).select('tokenVersion');
      if (!user) {
        return res.status(401).json({
          success: false,
          error: 'Usuário não encontrado.'
        });
      }

      if ((user.tokenVersion || 0) !== (decoded.tokenVersion || 0)) {
        return res.status(401).json({
          success: false,
          error: '🔐 Sua sessão foi encerrada pelo administrador. Faça login novamente.',
          motivo: 'reset_global',
          precisaLogin: true
        });
      }
    } catch (dbError) {
      logger.error('Erro ao verificar tokenVersion:', dbError);
    }

    req.userId = decoded.id;
    req.userRole = decoded.role;
    req.userNome = decoded.nome;
    next();
  });
};

const isSuperAdmin = (req, res, next) => {
  if (req.userRole !== 'admin' && req.userRole !== 'super_admin') {
    return res.status(403).json({
      success: false,
      error: 'Acesso negado. Apenas administradores podem acessar esta rota.'
    });
  }
  next();
};

const soSuper = (req, res, next) => req.userRole === 'super_admin' ? next()
  : res.status(403).json({ success: false, error: 'Esta área vale para todas as escolas: apenas o Super Administrador.' });

/** /omr/detect: exige login completo (a menos que OMR_REQUIRE_AUTH=false) */
const protegerDetect = (req, res, next) => {
  if (!OMR_REQUIRE_AUTH) return next();
  authenticateToken(req, res, () => {
    if (req.tokenTemporario) {
      return res.status(403).json({
        success: false,
        error: 'Conclua o login (verificação em duas etapas) para usar a correção.'
      });
    }
    next();
  });
};

// ----- limite de leituras por usuário (janela de 60 s, em memória) -----
const janelasRate = new Map();

function limiteDeUso(req, res, next) {
  const chave = String(req.userId || req.ip || 'anon');
  const agora = Date.now();
  const lista = (janelasRate.get(chave) || []).filter((t) => agora - t < 60000);
  if (lista.length >= OMR_RATE_PER_MIN) {
    const espera = Math.ceil((60000 - (agora - lista[0])) / 1000);
    return res.status(429).json({
      success: false,
      error: `Muitas leituras seguidas. Aguarde ${espera}s e tente de novo.`
    });
  }
  lista.push(agora);
  janelasRate.set(chave, lista);
  next();
}

setInterval(() => {
  const agora = Date.now();
  for (const [chave, lista] of janelasRate) {
    if (!lista.some((t) => agora - t < 60000)) janelasRate.delete(chave);
  }
}, 5 * 60 * 1000).unref();

// ----- limite de leituras simultâneas no Python (com fila curta) -----
const slots = { ativos: 0, fila: [] };

function pegarSlot() {
  if (slots.ativos < OMR_MAX_CONCURRENT) {
    slots.ativos++;
    return Promise.resolve();
  }
  if (slots.fila.length >= OMR_MAX_FILA) {
    return Promise.reject(Object.assign(new Error('fila cheia'), { codigo: 'FILA_CHEIA' }));
  }
  return new Promise((resolve) => slots.fila.push(resolve));
}

function soltarSlot() {
  const proximo = slots.fila.shift();
  if (proximo) proximo(); // repassa a vaga sem abrir brecha
  else slots.ativos--;
}

// ============================================================================
// SERVIÇO PYTHON OMR - PROCESSO, SAÚDE E REINÍCIO
// ============================================================================

/** Pergunta ao próprio Python se está de pé (mais confiável que ler o log) */
async function verificarSaudeOMR() {
  try {
    const r = await fetchComTimeout(`${OMR_BASE_URL}/health`, {}, 2000);
    const ok = r.ok;
    if (ok && !omrServerReady) {
      logger.info('✅ Servidor OMR Python pronto!');
      tentativasReinicio = 0;
    }
    omrServerReady = ok;
  } catch (e) {
    omrServerReady = false;
  }
  return omrServerReady;
}

function iniciarMonitoramento() {
  if (timerSaude) clearInterval(timerSaude);
  let rapido = true;
  const tick = async () => {
    const ok = await verificarSaudeOMR();
    // depois que sobe, verifica com menos frequência
    if (ok && rapido) {
      rapido = false;
      clearInterval(timerSaude);
      timerSaude = setInterval(tick, 10000);
      timerSaude.unref();
    }
    if (!ok && !rapido) {
      rapido = true;
      clearInterval(timerSaude);
      timerSaude = setInterval(tick, 1000);
      timerSaude.unref();
    }
  };
  timerSaude = setInterval(tick, 1000);
  timerSaude.unref();
}

function agendarReinicio() {
  if (encerrando || timerReinicio) return;
  tentativasReinicio++;
  const espera = Math.min(30000, 2000 * Math.pow(2, Math.min(tentativasReinicio - 1, 4)));
  logger.info(`🔁 Reiniciando servidor OMR em ${Math.round(espera / 1000)}s (tentativa ${tentativasReinicio})...`);
  timerReinicio = setTimeout(() => {
    timerReinicio = null;
    iniciarServidorOMR();
  }, espera);
  timerReinicio.unref();
}

function tratarLinhaPython(linha, ehErro) {
  const msg = linha.trim();
  if (!msg) return;
  if (msg.includes('"POST /detect') || msg.includes('"GET /health')) return; // log de acesso do Flask
  if (ehErro && /traceback|error|exception/i.test(msg)) logger.error('   [OMR ERROR]', msg);
  else logger.info('   [OMR]', msg);
}

function iniciarServidorOMR() {
  if (pythonProcess) return;
  encerrando = false;

  logger.info('='.repeat(60));
  logger.info('🐍 Iniciando servidor OMR Python...');
  logger.info('📁 Caminho:', OMR_SCRIPT_PATH);

  if (!fs.existsSync(OMR_SCRIPT_PATH)) {
    logger.error('❌ Arquivo omr_server.py não encontrado em:', OMR_SCRIPT_PATH);
    logger.info('💡 Coloque omr_server.py e omr_reader.py juntos em backend/');
    return;
  }
  const leitor = path.join(path.dirname(OMR_SCRIPT_PATH), 'omr_reader.py');
  if (!fs.existsSync(leitor)) {
    logger.error('❌ Arquivo omr_reader.py não encontrado em:', leitor);
    logger.info('💡 O omr_server.py precisa do omr_reader.py na MESMA pasta.');
    return;
  }

  const python = descobrirPython();
  logger.info(`🐍 Python: ${python} | porta ${OMR_PORT} | debug ${OMR_DEBUG ? 'ligado' : 'desligado'}`);

  try {
    pythonProcess = spawn(python, ['-u', OMR_SCRIPT_PATH, '--port', String(OMR_PORT)], {
      cwd: path.dirname(OMR_SCRIPT_PATH),
      env: {
        ...process.env,
        PYTHONUNBUFFERED: '1',
        PYTHONIOENCODING: 'utf-8',
        OMR_DEBUG: OMR_DEBUG ? '1' : '0',
        OMR_DEBUG_DIR: OMR_DEBUG_FOLDER
      },
      stdio: ['ignore', 'pipe', 'pipe']
    });
  } catch (error) {
    logger.error('❌ Falha ao iniciar servidor OMR:', error.message);
    pythonProcess = null;
    agendarReinicio();
    return;
  }

  const ler = (stream, ehErro) => {
    let resto = '';
    stream.setEncoding('utf8');
    stream.on('data', (chunk) => {
      resto += chunk;
      const linhas = resto.split(/\r?\n/);
      resto = linhas.pop();
      linhas.forEach((l) => tratarLinhaPython(l, ehErro));
    });
  };
  ler(pythonProcess.stdout, false);
  ler(pythonProcess.stderr, true);

  pythonProcess.on('error', (err) => {
    logger.error(`❌ Não consegui executar "${python}": ${err.message}`);
    logger.info('💡 Instale o Python 3 ou defina OMR_PYTHON com o caminho do executável.');
    omrServerReady = false;
    pythonProcess = null;
    agendarReinicio();
  });

  pythonProcess.on('exit', (code, signal) => {
    logger.info(`⚠️ Servidor OMR encerrado (código: ${code}, sinal: ${signal || '-'})`);
    omrServerReady = false;
    pythonProcess = null;
    if (!encerrando) agendarReinicio();
  });

  iniciarMonitoramento();
  logger.info('✅ Servidor OMR Python iniciado (aguardando ficar pronto...)');
}

function pararServidorOMR() {
  encerrando = true;
  if (timerReinicio) { clearTimeout(timerReinicio); timerReinicio = null; }
  if (timerSaude) { clearInterval(timerSaude); timerSaude = null; }
  if (pythonProcess) {
    try { pythonProcess.kill(); } catch (e) { /* já encerrado */ }
    pythonProcess = null;
  }
  omrServerReady = false;
}

process.once('exit', pararServidorOMR);

/** Espera o Python ficar pronto (útil na primeira leitura logo após subir) */
async function aguardarProntoOMR(maxMs = 8000) {
  if (omrServerReady) return true;
  if (!pythonProcess) return false;
  const limite = Date.now() + maxMs;
  while (Date.now() < limite) {
    if (await verificarSaudeOMR()) return true;
    await esperar(400);
  }
  return false;
}

// ============================================================================
// VALIDAÇÃO DO PEDIDO DE LEITURA
// ============================================================================

/** Repassa ao Python só o que ele entende, já validado */
function prepararPedido(body, ehAdmin) {
  if (!body || typeof body !== 'object') return { erro: 'Corpo da requisição inválido.' };

  const image = typeof body.image === 'string' ? body.image : '';
  if (image.length < 1000) return { erro: 'Imagem não fornecida ou vazia.' };
  if (image.length > OMR_MAX_IMAGE_CHARS) return { erro: 'Imagem muito grande.' };
  if (image.startsWith('data:') && !/^data:image\/(jpeg|jpg|png|webp);base64,/i.test(image)) {
    return { erro: 'Formato de imagem não suportado (use JPEG ou PNG).' };
  }

  const inteiro = (v, min, max) => {
    const n = parseInt(v, 10);
    return Number.isFinite(n) && n >= min && n <= max ? n : undefined;
  };

  const pedido = { image };
  const questions = inteiro(body.questions, 1, 200);
  if (questions) pedido.questions = questions;
  const choices = inteiro(body.choices, 2, 10);
  if (choices) pedido.choices = choices;

  if (Array.isArray(body.choices_per_question) && questions && body.choices_per_question.length === questions) {
    pedido.choices_per_question = body.choices_per_question.map((v) => inteiro(v, 0, 10) || 0);
  }
  if (Array.isArray(body.gabarito) && body.gabarito.length <= 200) {
    pedido.gabarito = body.gabarito.map((v) => {
      const l = typeof v === 'string' ? v.trim().toUpperCase() : '';
      return /^[A-J]$/.test(l) ? l : null;
    });
  }
  const limiar = Number(body.threshold);
  if (Number.isFinite(limiar) && limiar >= 0.05 && limiar <= 0.95) pedido.threshold = limiar;
  if (ehAdmin && body.debug_image === true) pedido.debug_image = true;

  return { pedido };
}

// ============================================================================
// ROTAS PÚBLICAS (prefixo /omr)
// ============================================================================

// ---------- GET /api/omr/health - Health check do OMR ----------
router.get('/omr/health', async (req, res) => {
  if (!omrServerReady) await verificarSaudeOMR();
  res.json({
    success: true,
    status: omrServerReady ? 'online' : 'offline',
    service: 'OMR - Reconhecimento Óptico de Marcas',
    omr: {
      running: omrServerReady,
      port: OMR_PORT,
      pid: pythonProcess ? pythonProcess.pid : null,
      scriptPath: OMR_SCRIPT_PATH,
      debugFolder: OMR_DEBUG_FOLDER,
      debug: OMR_DEBUG,
      leiturasSimultaneas: { ativas: slots.ativos, naFila: slots.fila.length, maximo: OMR_MAX_CONCURRENT }
    },
    timestamp: new Date().toISOString()
  });
});

// ---------- GET /api/omr/status - Status do servidor OMR Python ----------
router.get('/omr/status', (req, res) => {
  res.json({
    success: true,
    running: omrServerReady,
    port: OMR_PORT,
    pid: pythonProcess ? pythonProcess.pid : null
  });
});

// ---------- POST /api/omr/detect - Proxy para o servidor OMR Python ----------
router.post(
  '/omr/detect',
  express.json({ limit: OMR_BODY_LIMIT }),
  protegerDetect,
  limiteDeUso,
  async (req, res) => {
    const inicio = Date.now();
    let slotOcupado = false;

    try {
      const ehAdmin = req.userRole === 'admin' || req.userRole === 'super_admin';
      const { pedido, erro } = prepararPedido(req.body, ehAdmin);
      if (erro) return res.status(400).json({ success: false, error: erro });

      if (!(await aguardarProntoOMR())) {
        return res.status(503).json({
          success: false,
          error: 'O leitor de cartões está iniciando. Tente novamente em alguns segundos.'
        });
      }

      try {
        await pegarSlot();
        slotOcupado = true;
      } catch (e) {
        return res.status(429).json({
          success: false,
          error: 'Muitas leituras ao mesmo tempo. Tente novamente em instantes.'
        });
      }

      const response = await fetchComTimeout(
        `${OMR_BASE_URL}/detect`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(pedido)
        },
        OMR_DETECT_TIMEOUT_MS
      );

      let data;
      try {
        data = await response.json();
      } catch (e) {
        throw new Error('Resposta inválida do leitor de cartões.');
      }

      data.server_time_ms = Date.now() - inicio;

      if (data.success) {
        const resumo = Array.isArray(data.answers) ? data.answers.map((a) => a || '-').join('') : '';
        logger.info(`✅ OMR ok | usuário ${req.userId || '-'} | ${pedido.questions || '?'} obj | ${data.server_time_ms}ms | ${resumo}`);
      } else {
        logger.info(`⚠️ OMR não leu | usuário ${req.userId || '-'} | ${data.error}`);
      }

      // Falha de leitura (foto ruim) volta como 200 + success:false, para o app tentar de novo.
      return res.status(response.ok ? 200 : response.status).json(data);
    } catch (error) {
      const abortou = error && error.name === 'AbortError';
      const recusou = error && (error.code === 'ECONNREFUSED' || (error.cause && error.cause.code === 'ECONNREFUSED'));
      if (recusou) {
        omrServerReady = false;
        verificarSaudeOMR();
      }
      logger.error('❌ Erro no proxy OMR:', error.message);
      return res.status(abortou ? 504 : (recusou ? 503 : 500)).json({
        success: false,
        error: abortou
          ? 'A leitura demorou demais. Tente novamente.'
          : (recusou ? 'O leitor de cartões está indisponível. Tente novamente em alguns segundos.' : 'Erro ao ler o cartão: ' + error.message)
      });
    } finally {
      if (slotOcupado) soltarSlot();
    }
  }
);

// Erros do parser do JSON (imagem grande demais, JSON quebrado) em formato JSON
router.use('/omr/detect', (err, req, res, next) => {
  if (err && (err.type === 'entity.too.large' || err.status === 413)) {
    return res.status(413).json({ success: false, error: 'Imagem muito grande.' });
  }
  if (err && err.type === 'entity.parse.failed') {
    return res.status(400).json({ success: false, error: 'JSON inválido.' });
  }
  next(err);
});

// ---------- GET /api/omr/test - Testar comunicação com o servidor Python ----------
router.get('/omr/test', async (req, res) => {
  try {
    const response = await fetchComTimeout(`${OMR_BASE_URL}/health`, {}, 3000);
    const data = await response.json();
    res.json({ success: true, omr: data, ready: omrServerReady });
  } catch (error) {
    res.json({ success: false, error: error.message, ready: omrServerReady });
  }
});

// ============================================================================
// ROTAS ADMIN - DEBUG OMR (imagens geradas pelo OMR com OMR_DEBUG=1)
// ============================================================================

/** Apaga imagens de debug antigas e mantém só as mais recentes */
async function limparDebugAntigos() {
  try {
    const nomes = (await fsp.readdir(OMR_DEBUG_FOLDER)).filter((f) => /\.(jpe?g|png)$/i.test(f));
    const itens = [];
    for (const nome of nomes) {
      const st = await fsp.stat(path.join(OMR_DEBUG_FOLDER, nome)).catch(() => null);
      if (st && st.isFile()) itens.push({ nome, t: st.mtimeMs });
    }
    itens.sort((a, b) => b.t - a.t);
    const agora = Date.now();
    let apagados = 0;
    for (let i = 0; i < itens.length; i++) {
      if (i >= DEBUG_MAX_ARQUIVOS || agora - itens[i].t > DEBUG_MAX_IDADE_MS) {
        await fsp.unlink(path.join(OMR_DEBUG_FOLDER, itens[i].nome)).catch(() => {});
        apagados++;
      }
    }
    if (apagados) logger.info(`🧹 ${apagados} imagem(ns) antiga(s) de debug OMR removida(s)`);
  } catch (e) { /* pasta inexistente: nada a fazer */ }
}

limparDebugAntigos();
setInterval(limparDebugAntigos, 60 * 60 * 1000).unref();

// ---------- GET /api/admin/omr/imagens - Listar imagens OMR (mais recentes) ----------
router.get('/admin/omr/imagens', authenticateToken, soSuper, async (req, res) => {
  try {
    const limite = Math.min(300, Math.max(1, parseInt(req.query.limite, 10) || 60));
    logger.info(`📋 Admin ${req.userId} listando imagens OMR (até ${limite})`);

    const nomes = (await fsp.readdir(OMR_DEBUG_FOLDER).catch(() => []))
      .filter((f) => ['.jpg', '.jpeg', '.png', '.gif', '.bmp', '.webp'].includes(path.extname(f).toLowerCase()));

    // metadados de todos (barato); conteúdo só dos mais recentes
    const meta = [];
    for (const nome of nomes) {
      const st = await fsp.stat(path.join(OMR_DEBUG_FOLDER, nome)).catch(() => null);
      if (st && st.isFile()) meta.push({ nome, st });
    }
    meta.sort((a, b) => b.st.mtimeMs - a.st.mtimeMs);

    const tipos = meta.map((m) => determinarTipoImagem(m.nome));
    const estatisticas = {
      total: meta.length,
      originais: tipos.filter((t) => t === 'original').length,
      processadas: tipos.filter((t) => t === 'processada').length,
      resultados: tipos.filter((t) => t === 'resultado').length
    };

    const imagens = await Promise.all(
      meta.slice(0, limite).map(async ({ nome, st }) => {
        const buffer = await fsp.readFile(path.join(OMR_DEBUG_FOLDER, nome));
        const ext = path.extname(nome).substring(1).toLowerCase().replace('jpg', 'jpeg');
        const dataUrl = `data:image/${ext};base64,${buffer.toString('base64')}`;
        const info = extrairInfoDoNome(nome);
        return {
          id: nome,
          nome,
          url: dataUrl,
          thumbnail: dataUrl,
          tipo: determinarTipoImagem(nome),
          data: st.mtime,
          tamanho: formatarBytes(st.size),
          respostas: info.respostas,
          nota: info.nota,
          prova: info.prova,
          aluno: info.aluno
        };
      })
    );

    res.json({
      success: true,
      imagens,
      total: meta.length,
      exibindo: imagens.length,
      debugLigado: OMR_DEBUG,
      estatisticas
    });
  } catch (error) {
    logger.error('❌ Erro ao listar imagens OMR:', error);
    res.status(500).json({ success: false, error: 'Erro ao listar imagens: ' + error.message });
  }
});

// ---------- DELETE /api/admin/omr/imagens/:nomeArquivo - Excluir imagem específica ----------
router.delete('/admin/omr/imagens/:nomeArquivo', authenticateToken, soSuper, async (req, res) => {
  try {
    const { nomeArquivo } = req.params;
    logger.info(`🗑️ Admin ${req.userId} excluindo imagem OMR: ${nomeArquivo}`);

    // segurança: nada de caminhos (path traversal)
    if (!nomeArquivo || path.basename(nomeArquivo) !== nomeArquivo || nomeArquivo.includes('..')) {
      return res.status(400).json({ success: false, error: 'Nome de arquivo inválido' });
    }

    const filePath = path.join(OMR_DEBUG_FOLDER, nomeArquivo);
    try {
      await fsp.unlink(filePath);
    } catch (e) {
      if (e.code === 'ENOENT') return res.status(404).json({ success: false, error: 'Arquivo não encontrado' });
      throw e;
    }

    res.json({ success: true, message: 'Imagem excluída com sucesso!' });
  } catch (error) {
    logger.error('❌ Erro ao excluir imagem:', error);
    res.status(500).json({ success: false, error: 'Erro ao excluir imagem: ' + error.message });
  }
});

// ---------- DELETE /api/admin/omr/limpar - Limpar TODAS as imagens ----------
router.delete('/admin/omr/limpar', authenticateToken, soSuper, async (req, res) => {
  try {
    logger.info(`🗑️ Admin ${req.userId} limpando TODAS as imagens OMR`);

    const files = await fsp.readdir(OMR_DEBUG_FOLDER).catch(() => []);
    let deletados = 0;
    for (const file of files) {
      const filePath = path.join(OMR_DEBUG_FOLDER, file);
      const st = await fsp.stat(filePath).catch(() => null);
      if (st && st.isFile()) {
        await fsp.unlink(filePath).catch(() => {});
        deletados++;
      }
    }

    res.json({ success: true, message: `${deletados} imagens excluídas com sucesso!`, total: deletados });
  } catch (error) {
    logger.error('❌ Erro ao limpar imagens:', error);
    res.status(500).json({ success: false, error: 'Erro ao limpar imagens: ' + error.message });
  }
});

// ============================================================================
// EXPORTAR
// ============================================================================

module.exports = router;
module.exports.iniciarServidorOMR = iniciarServidorOMR;
module.exports.pararServidorOMR = pararServidorOMR;
module.exports.obterStatusOMR = () => ({
  running: omrServerReady,
  pid: pythonProcess ? pythonProcess.pid : null
});