// ============================================================================
// ADMIN - EducaPleno
// ============================================================================
// Descrição: Todas as rotas relacionadas ao administrador.
//
// CORREÇÕES APLICADAS:
//   - Ordem correta: /usuarios/estatisticas ANTES de /usuarios/:id
//   - Removida duplicata /faces/:usuarioId
//   - Todos os path.join ajustados para '..' (arquivo em routes/)
//   - 🔥 PUT /usuarios/:id sincroniza turma.alunos (array + string)
//   - 🔥 POST /turmas/:id/alunos sincroniza aluno.turma (string)
//   - 🔥 DELETE /turmas/:id/alunos/:alunoId limpa aluno.turma (string)
//   - 🔥 GET /turmas retorna totalAlunos calculado pelo array
//   - 🆕 Fuso horário BRT em /dashboard e /historico-conexoes
//   - 🔥 MULTER no topo (antes de qualquer rota que use `upload`)
//   - 🔥 UPLOAD_DIR = backend/uploads (com try/catch)
// ============================================================================

const express = require('express');
const router = express.Router();
const jwt = require('jsonwebtoken');
const mongoose = require('mongoose');
const path = require('path');
const fs = require('fs');
const multer = require('multer');   // 🔥 precisa vir ANTES das rotas
const { promisify } = require('util');

const readdir = promisify(fs.readdir);
const stat = promisify(fs.stat);
const unlink = promisify(fs.unlink);

// Logger
let logger;
try {
  logger = require('../utils/logger');
} catch (err) {
  logger = console;
}

// ============================================================================
// 🆕 HELPERS DE FUSO HORÁRIO BRASÍLIA (UTC-3)
// ============================================================================
function getDataHojeBR() {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Sao_Paulo',
    year: 'numeric', month: '2-digit', day: '2-digit'
  }).format(new Date());
}

function inicioDoDiaBrasil(dataStr) {
  if (!dataStr) return null;
  const base = dataStr.includes('T') ? dataStr.split('T')[0] : dataStr;
  return new Date(base + 'T00:00:00.000-03:00');
}

function fimDoDiaBrasil(dataStr) {
  if (!dataStr) return null;
  const base = dataStr.includes('T') ? dataStr.split('T')[0] : dataStr;
  return new Date(base + 'T23:59:59.999-03:00');
}

// ============================================================================
// HELPER: escapar texto digitado para uso seguro em regex
// ============================================================================
function escapeRegex(str) {
  return String(str).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

// ============================================================================
// HELPER — valor (peso) da questão. Mesmo padrão do professor.js:
// MC = 1, discursiva = pontuacaoMaxima (ou 10) quando "valor" não existe.
// ============================================================================
function valorDaQuestao(q) {
  const v = Number(q && q.valor);
  if (v > 0) return v;
  if (q && q.tipo === 'discursiva') {
    const pm = Number(q.pontuacaoMaxima);
    return pm > 0 ? pm : 10;
  }
  return 1;
}

// ============================================================================
// 🆕 HELPER — garante as discursivas no resultadoDetalhado
// Reconstrói as entradas discursivas a partir das questões da prova +
// respostas do aluno + correcoesDiscursivas (mesma lógica da rota GET de
// discursivas). As entradas de múltipla escolha ficam como estão.
// ============================================================================
function normalizarRespostaMC(respostaAluno) {
  if (respostaAluno == null || respostaAluno === '') return null;
  if (typeof respostaAluno === 'number') return respostaAluno;
  const s = String(respostaAluno).trim().toUpperCase();
  if (/^[A-Z]$/.test(s)) return s.charCodeAt(0) - 65;
  const n = parseInt(s, 10);
  return isNaN(n) ? null : n;
}

// 🆕 Estrutura real da prova (sempre a fonte da verdade para totais)
function resumoDaProva(prova) {
  const questoes = prova && Array.isArray(prova.questoes) ? prova.questoes : [];
  const r = { totalQuestoes: questoes.length, totalMC: 0, totalDiscursivas: 0, pontosMC: 0, pontosDiscursivas: 0 };
  questoes.forEach(q => {
    if (!q) return;
    if (q.tipo === 'discursiva') { r.totalDiscursivas++; r.pontosDiscursivas += valorDaQuestao(q); }
    else { r.totalMC++; r.pontosMC += valorDaQuestao(q); }
  });
  return r;
}

// 🆕 Lê o detalhe da prova impressa (lançamento manual) em qualquer formato
// comum: array ou objeto; índice por questaoIndex/indice/numero/questaoId.
function normalizarDetalheManual(manual, questoes) {
  const mapa = new Map();
  if (!manual) return mapa;
  const lista = Array.isArray(manual)
    ? manual
    : (typeof manual === 'object' ? Object.entries(manual).map(([k, v]) => (v && typeof v === 'object' ? { _chave: k, ...v } : { _chave: k, resposta: v })) : []);
  const num = (v) => (v === null || v === undefined || v === '' || isNaN(Number(v)) ? null : Number(v));

  lista.forEach((m, i) => {
    if (m === null || m === undefined) return;
    if (typeof m !== 'object') m = { resposta: m };
    let idx = num(m.questaoIndex) ?? num(m.indice) ?? num(m.index) ?? num(m.idx);
    if (idx === null) {
      const n = num(m.questaoNumero) ?? num(m.numero) ?? num(m.questao) ?? num(m.numeroQuestao);
      if (n !== null) idx = n - 1;
    }
    if (idx === null && m.questaoId) {
      const p = questoes.findIndex(q => q && q._id && String(q._id) === String(m.questaoId));
      if (p >= 0) idx = p;
    }
    if (idx === null && m._chave !== undefined && num(m._chave) !== null) idx = num(m._chave);
    if (idx === null) idx = i;
    mapa.set(idx, m);
  });
  return mapa;
}

function resumirCorrecao(detalhes, estrutura) {
  const mc = detalhes.filter(d => d && d.tipo !== 'discursiva');
  const disc = detalhes.filter(d => d && d.tipo === 'discursiva');
  return {
    mcTotal: estrutura.totalMC,
    mcComDetalhe: mc.length,
    mcAcertos: mc.length ? mc.filter(d => d.correto === true).length : null,
    discTotal: estrutura.totalDiscursivas,
    discCorrigidas: disc.filter(d => d.corrigida === true).length,
    discPontos: Number(disc.reduce((s, d) => s + (d.corrigida ? (Number(d.pontuacaoObtida) || 0) : 0), 0).toFixed(2)),
    discPontosMax: estrutura.pontosDiscursivas
  };
}

function montarDetalhadoComDiscursivas(doc, prova, detalheManual) {
  const detalhes = Array.isArray(doc && doc.resultadoDetalhado)
    ? doc.resultadoDetalhado.map(d => ({ ...d }))
    : [];
  const questoes = prova && Array.isArray(prova.questoes) ? prova.questoes : [];
  if (!questoes.length) return detalhes;

  const respostasArr = Array.isArray(doc.respostas)
    ? doc.respostas
    : (doc.respostas && typeof doc.respostas === 'object' ? Object.values(doc.respostas) : []);
  const correcoes = Array.isArray(doc.correcoesDiscursivas) ? doc.correcoesDiscursivas : [];
  const manualMap = normalizarDetalheManual(detalheManual, questoes);

  const acharPos = (q, idx) => {
    let p = q && q._id
      ? detalhes.findIndex(d => d && d.questaoId && String(d.questaoId) === String(q._id))
      : -1;
    if (p < 0) p = detalhes.findIndex(d => d && Number(d.questaoNumero) === idx + 1);
    return p;
  };

  // 🆕 Múltipla escolha: completa entradas ausentes a partir das respostas
  questoes.forEach((q, idx) => {
    if (!q || q.tipo === 'discursiva') return;
    const pos = acharPos(q, idx);

    // 🆕 Prova impressa: o lançamento manual tem prioridade
    const m = manualMap.get(idx);
    if (m) {
      const marcada = m.respostaAluno ?? m.resposta ?? m.marcada ?? m.alternativa ?? m.marcacao ?? null;
      const idxMarcada = normalizarRespostaMC(marcada);
      let correto = m.correto ?? m.acertou ?? m.acerto ?? m.certa;
      if (typeof correto !== 'boolean') {
        correto = idxMarcada !== null && idxMarcada === Number(q.respostaCorreta);
      }
      const entradaManual = {
        ...(pos >= 0 ? detalhes[pos] : {}),
        questaoId: q._id,
        questaoNumero: idx + 1,
        tipo: 'multipla_escolha',
        pergunta: q.pergunta || '',
        opcoes: q.opcoes || [],
        respostaAluno: marcada !== null && marcada !== '' ? marcada : null,
        respostaCorreta: q.respostaCorreta,
        correto,
        explicacao: q.explicacao || '',
        origemManual: true
      };
      if (pos >= 0) detalhes[pos] = entradaManual; else detalhes.push(entradaManual);
      return;
    }

    if (pos >= 0) {
      if (!detalhes[pos].tipo) detalhes[pos].tipo = 'multipla_escolha';
      if (detalhes[pos].questaoNumero == null) detalhes[pos].questaoNumero = idx + 1;
      return;
    }
    if (!respostasArr.length) return; // sem respostas (ex.: nota manual) — não inventa
    const respostaAluno = respostasArr[idx];
    const idxAluno = normalizarRespostaMC(respostaAluno);
    detalhes.push({
      questaoId: q._id,
      questaoNumero: idx + 1,
      tipo: 'multipla_escolha',
      pergunta: q.pergunta || '',
      opcoes: q.opcoes || [],
      respostaAluno: respostaAluno != null && respostaAluno !== '' ? respostaAluno : null,
      respostaCorreta: q.respostaCorreta,
      correto: idxAluno !== null && idxAluno === Number(q.respostaCorreta),
      explicacao: q.explicacao || ''
    });
  });

  questoes.forEach((q, idx) => {
    if (!q || q.tipo !== 'discursiva') return;

    let pos = q._id
      ? detalhes.findIndex(d => d && d.questaoId && String(d.questaoId) === String(q._id))
      : -1;
    if (pos < 0) pos = detalhes.findIndex(d => d && Number(d.questaoNumero) === idx + 1);
    const existente = pos >= 0 ? detalhes[pos] : {};

    const bruta = respostasArr[idx];
    const textoBruto = typeof bruta === 'string'
      ? bruta
      : (bruta && typeof bruta === 'object' ? String(bruta.texto || bruta.resposta || '') : '');
    const textoSalvo = existente.respostaTexto != null
      ? String(existente.respostaTexto)
      : (typeof existente.respostaAluno === 'string' ? existente.respostaAluno : '');
    const respostaTexto = textoSalvo.trim() ? textoSalvo : textoBruto;

    let correcao = correcoes.find(c => Number(c.questaoIndex) === idx);

    // 🆕 Prova impressa: nota da discursiva lançada manualmente
    const mDisc = manualMap.get(idx);
    if (!correcao && mDisc) {
      const notaM = mDisc.pontuacaoObtida ?? mDisc.nota ?? mDisc.pontos ?? mDisc.pontuacao;
      if (notaM !== null && notaM !== undefined && notaM !== '' && !isNaN(Number(notaM))) {
        correcao = { nota: Number(notaM), observacao: mDisc.observacao || mDisc.observacaoProfessor || '' };
      }
    }
    const corrigidaPelaCorrecao = !!(correcao && typeof correcao.nota === 'number');

    const entrada = {
      ...existente,
      questaoId: existente.questaoId || q._id,
      questaoIndex: idx,
      questaoNumero: idx + 1,
      tipo: 'discursiva',
      pergunta: existente.pergunta || q.pergunta || '',
      respostaTexto,
      respostaEsperada: existente.respostaEsperada || q.respostaEsperada || '',
      palavrasChave: (Array.isArray(existente.palavrasChave) && existente.palavrasChave.length)
        ? existente.palavrasChave
        : (q.palavrasChave || []),
      pontuacaoMaxima: valorDaQuestao(q),
      pontuacaoObtida: corrigidaPelaCorrecao ? correcao.nota : (existente.pontuacaoObtida ?? null),
      corrigida: corrigidaPelaCorrecao || existente.corrigida === true,
      observacaoProfessor: (correcao && correcao.observacao) || existente.observacaoProfessor || '',
      ...(mDisc ? { origemManual: true } : {})
    };
    delete entrada.opcoes;
    delete entrada.correto;
    delete entrada.respostaCorreta;

    if (pos >= 0) detalhes[pos] = entrada;
    else detalhes.push(entrada);
  });

  return detalhes.sort((a, b) => (Number(a.questaoNumero) || 0) - (Number(b.questaoNumero) || 0));
}

// ============================================================================
// IMPORTAÇÃO DE MODELOS
// ============================================================================

const User = require('../models/User');

let Prova = null;
try { Prova = require('../models/Prova'); } catch (err) {
  console.warn('[admin] Model Prova não disponível:', err.message);
}

let Turma = null;
try { Turma = require('../models/Turma'); } catch (err) {
  console.warn('[admin] Model Turma não disponível:', err.message);
}

let Eixo = null;
try { Eixo = require('../models/Eixo'); } catch (err) {
  console.warn('[admin] Model Eixo não disponível:', err.message);
}

let Curso = null;
try { Curso = require('../models/Cursos'); } catch (err) {
  console.warn('[admin] Model Curso não disponível:', err.message);
}

let Resultado = null;
try {
  Resultado = mongoose.model('Resultado');
} catch (err) {
  console.warn('[admin] Model Resultado não disponível:', err.message);
}

let ProvaRealizada = null;
try {
  ProvaRealizada = mongoose.model('ProvaRealizada');
} catch (err) {
  console.warn('[admin] Model ProvaRealizada não disponível:', err.message);
}

let Config = null;
try {
  Config = mongoose.model('Config');
} catch (err) {
  console.warn('[admin] Model Config não disponível:', err.message);
}

let Notificacao = null;
try {
  Notificacao = mongoose.model('Notificacao');
} catch (err) {
  console.warn('[admin] Model Notificacao não disponível:', err.message);
}

let FaceID = null;
try {
  FaceID = mongoose.model('FaceID');
} catch (err) {
  console.warn('[admin] Model FaceID não disponível:', err.message);
}

let Localizacao = null;
try {
  Localizacao = mongoose.model('Localizacao');
} catch (err) {
  console.warn('[admin] Model Localizacao não disponível:', err.message);
}

// ============================================================================
// SERVIÇOS
// ============================================================================

let matriculasManager = null;
try {
  matriculasManager = require('../matriculas');
} catch (err) {
  console.warn('[admin] matriculasManager não disponível:', err.message);
}

let OneSignalAdminService = null;
try {
  OneSignalAdminService = require('../services/onesignal-admin-service');
} catch (err) {
  console.warn('[admin] OneSignalAdminService não disponível:', err.message);
}

const EmailService = require('../services/email-service');

let oneSignalAdmin = null;
try {
  if (OneSignalAdminService) {
    oneSignalAdmin = new OneSignalAdminService();
  }
} catch (err) {
  console.warn('[admin] Erro ao instanciar OneSignalAdminService:', err.message);
}

// ============================================================================
// CONSTANTES
// ============================================================================

const OMR_DEBUG_FOLDER = path.join(__dirname, '..', 'debug_omr');

try {
  if (!fs.existsSync(OMR_DEBUG_FOLDER)) {
    fs.mkdirSync(OMR_DEBUG_FOLDER, { recursive: true });
    logger.info('📁 Pasta debug_omr criada em:', OMR_DEBUG_FOLDER);
  }
} catch (err) {
  logger.error('❌ Erro ao criar pasta debug_omr:', err.message);
}

// ============================================================================
// 🔥 CONFIGURAÇÃO MULTER — DEVE VIR ANTES DE QUALQUER router.put QUE USE `upload`
// ============================================================================
const UPLOAD_DIR = path.join(__dirname, '..', 'uploads');

try {
  if (!fs.existsSync(UPLOAD_DIR)) {
    fs.mkdirSync(UPLOAD_DIR, { recursive: true });
    logger.info(`📁 [Admin] Diretório de upload criado: ${UPLOAD_DIR}`);
  } else {
    logger.info(`✅ [Admin] Diretório de upload existe: ${UPLOAD_DIR}`);
  }
} catch (err) {
  logger.error(`❌ [Admin] Falha ao criar/verificar ${UPLOAD_DIR}:`, err.message);
}

const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, UPLOAD_DIR),
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase() || '.jpg';
    const nomeSeguro = `user_${req.params.id || 'new'}_${Date.now()}${ext}`;
    cb(null, nomeSeguro);
  }
});

const upload = multer({
  storage,
  limits: { fileSize: 5 * 1024 * 1024 }, // 5MB
  fileFilter: (req, file, cb) => {
    const permitidos = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp'];
    if (!permitidos.includes(file.mimetype)) {
      return cb(new Error('Formato de imagem inválido. Use JPG, PNG ou WEBP.'));
    }
    cb(null, true);
  }
});

logger.info('✅ [Admin] Multer configurado para upload de foto de perfil');

// ============================================================================
// MIDDLEWARES LOCAIS
// ============================================================================

const authenticateTokenLocal = (req, res, next) => {
  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.split(' ')[1];

  if (!token) {
    return res.status(401).json({ success: false, error: 'Acesso negado. Token não fornecido.' });
  }

  jwt.verify(token, process.env.JWT_SECRET, async (err, decoded) => {
    if (err) {
      return res.status(403).json({ success: false, error: 'Token inválido ou expirado.' });
    }

    if (decoded.temp === true && decoded.purpose === '2fa') {
      req.userId = decoded.id;
      req.userRole = decoded.role;
      req.userNome = decoded.nome;
      req.tokenTemp = true;
      return next();
    }

    try {
      const user = await User.findById(decoded.id).select('tokenVersion');
      if (!user) {
        return res.status(401).json({ success: false, error: 'Usuário não encontrado.' });
      }
      if ((user.tokenVersion || 0) !== (decoded.tokenVersion || 0)) {
        return res.status(401).json({
          success: false,
          error: '🔐 Sua sessão foi encerrada pelo administrador. Faça login novamente.',
          motivo: 'reset_global',
          precisaLogin: true
        });
      }

      User.findByIdAndUpdate(decoded.id, {
        lastActive: new Date()
      }).catch(() => {});

    } catch (dbError) {
      logger.error('Erro ao verificar tokenVersion:', dbError);
    }

    req.userId = decoded.id;
    req.userRole = decoded.role;
    req.userNome = decoded.nome;
    req.userTwoFactorEnabled = decoded.twoFactorEnabled || false;
    req.tokenVersion = decoded.tokenVersion;
    req.tokenTemp = false;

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

// recursos do servidor inteiro (aparelhos OneSignal, imagens OMR, conta de e-mail)
const soSuper = (req, res, next) => req.userRole === 'super_admin' ? next()
  : res.status(403).json({ success: false, error: 'Esta área vale para todas as escolas: apenas o Super Administrador.' });

const verificarPermissaoSuperAdmin = async (req, res, next) => {
  try {
    if (req.userRole === 'super_admin') return next();

    if (req.userRole === 'admin') {
      const targetUserId = req.params.id || req.body.userId;

      if (targetUserId) {
        const targetUser = await User.findById(targetUserId).select('role');
        if (targetUser && targetUser.role === 'super_admin') {
          return res.status(403).json({
            success: false,
            error: 'Administradores não podem modificar dados de Super Admins'
          });
        }
      }
    }
    next();
  } catch (error) {
    logger.error('❌ Erro na verificação de permissão:', error);
    next();
  }
};

// ============================================================================
// FUNÇÕES AUXILIARES LOCAIS
// ============================================================================

function generateBackupCode() {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
  let code = '';
  for (let i = 0; i < 8; i++) {
    code += chars.charAt(require('crypto').randomInt(chars.length));
  }
  return code;
}

function formatarBytes(bytes) {
  if (!bytes || bytes === 0) return '0 B';
  const sizes = ['B', 'KB', 'MB', 'GB'];
  const i = parseInt(Math.floor(Math.log(bytes) / Math.log(1024)));
  return (bytes / Math.pow(1024, i)).toFixed(2) + ' ' + sizes[i];
}

function determinarTipoImagem(nomeArquivo) {
  const nome = nomeArquivo.toLowerCase();
  if (nome.includes('original') || nome === '0_original.jpg') return 'original';
  if (nome.includes('binary') || nome === '1_binary.jpg') return 'processada';
  if (nome.includes('resultado') || nome === '2_resultado.jpg') return 'resultado';
  if (nome.includes('processed')) return 'processada';
  return 'outro';
}

function extrairInfoDoNome(nomeArquivo) {
  const info = { prova: null, aluno: null, respostas: null, nota: null };
  const respostaMatch = nomeArquivo.match(/respostas?_([A-E]+)/i);
  if (respostaMatch) info.respostas = respostaMatch[1].split('');
  const notaMatch = nomeArquivo.match(/nota_([\d.]+)/i);
  if (notaMatch) info.nota = parseFloat(notaMatch[1]);
  return info;
}

async function sincronizarTurmaDoAluno(alunoId, turmaAntiga, turmaNova) {
  const turmaAntigaLimpa = (turmaAntiga || '').toString().trim();
  const turmaNovaLimpa = (turmaNova || '').toString().trim();

  try {
    if (turmaAntigaLimpa && turmaAntigaLimpa !== turmaNovaLimpa) {
      const result = await Turma.updateOne(
        { nome: turmaAntigaLimpa },
        { $pull: { alunos: alunoId } }
      );
      logger.info(`🔓 [SyncTurma] Aluno ${alunoId} removido do array de "${turmaAntigaLimpa}" (modificados: ${result.modifiedCount})`);
    }

    if (turmaNovaLimpa && turmaNovaLimpa !== turmaAntigaLimpa) {
      const result = await Turma.updateOne(
        { nome: turmaNovaLimpa },
        { $addToSet: { alunos: alunoId } }
      );
      logger.info(`🔗 [SyncTurma] Aluno ${alunoId} adicionado ao array de "${turmaNovaLimpa}" (modificados: ${result.modifiedCount})`);

      if (result.matchedCount === 0) {
        logger.warn(`⚠️ [SyncTurma] Turma "${turmaNovaLimpa}" NÃO EXISTE no banco!`);
      }
    }

    await User.findByIdAndUpdate(alunoId, { turma: turmaNovaLimpa || '' });
    logger.info(`📝 [SyncTurma] Campo aluno.turma atualizado para "${turmaNovaLimpa}"`);

  } catch (error) {
    logger.error('❌ [SyncTurma] Erro na sincronização:', error);
    throw error;
  }
}

// ============================================================================
// HEALTH CHECK
// ============================================================================
router.get('/health', (req, res) => {
  res.json({
    success: true,
    status: 'online',
    service: 'Admin',
    versao: '2.0-fuso-br',
    _debug: {
      hojeBR: getDataHojeBR(),
      timezone: Intl.DateTimeFormat().resolvedOptions().timeZone
    },
    models: {
      User: !!User,
      Prova: !!Prova,
      Turma: !!Turma,
      Eixo: !!Eixo,
      Curso: !!Curso,
      Resultado: !!Resultado,
      ProvaRealizada: !!ProvaRealizada,
      Config: !!Config,
      Notificacao: !!Notificacao,
      FaceID: !!FaceID,
      Localizacao: !!Localizacao
    }
  });
});

// ============================================================================
// 🆕 DASHBOARD (CORRIGIDO — FUSO BRT)
// ============================================================================
router.get('/dashboard', authenticateTokenLocal, isSuperAdmin, async (req, res) => {
  try {
    const userCounts = await User.aggregate([{ $group: { _id: '$role', count: { $sum: 1 } } }]);

    const stats = {
      totalUsuarios: 0,
      usuariosOnline: 0,
      usuariosComApp: 0,
      usuariosOnlineApp: 0,
      totalAlunos: 0,
      totalProfessores: 0,
      totalAdmins: 0,
      totalSuperAdmins: 0,
      totalSetorPedagogico: 0,
      totalCoordenacaoPatio: 0,
      totalCozinha: 0,
      totalGestaoGeral: 0,
      totalEnfermaria: 0,
      totalSupervisao: 0,
      totalPsicologia: 0,
      totalAssistenteSocial: 0,
      totalProtagonismo: 0,
      totalBiblioteca: 0,
      totalSecretaria: 0,
      totalRecepcao: 0,
      totalTurmas: 0,
      turmasAtivas: 0,
      totalProvas: 0,
      totalQuestoes: 0,
      totalResultados: 0,
      alunosComAcessibilidade: 0,
      totalConexoesHoje: 0,
      mediaConexoesDiarias: 0,
      provasPorStatus: {},
      usuariosPorMes: [],
      atividadesRecentes: []
    };

    userCounts.forEach(item => {
      const role = item._id;
      const count = item.count;
      stats.totalUsuarios += count;

      switch (role) {
        case 'aluno': stats.totalAlunos = count; break;
        case 'professor': stats.totalProfessores = count; break;
        case 'admin': stats.totalAdmins += count; break;
        case 'super_admin':
          stats.totalSuperAdmins = count;
          stats.totalAdmins += count;
          break;
        case 'setor_pedagogico': stats.totalSetorPedagogico = count; break;
        case 'coordenacao_patio': stats.totalCoordenacaoPatio = count; break;
        case 'cozinha': stats.totalCozinha = count; break;
        case 'gestao_geral': stats.totalGestaoGeral = count; break;
        case 'enfermaria': stats.totalEnfermaria = count; break;
        case 'supervisao': stats.totalSupervisao = count; break;
        case 'biblioteca': stats.totalBiblioteca = count; break;
        case 'psicologia': stats.totalPsicologia = count; break;
        case 'assistente-social': stats.totalAssistenteSocial = count; break;
        case 'protagonismo': stats.totalProtagonismo = count; break;
        case 'secretaria': stats.totalSecretaria = count; break;
        case 'gestao-adm': stats.totalGestaoAdm = count; break;
        case 'recepcao': stats.totalRecepcao = count; break;
        default:
          logger.info(`   ⚠️ Role não mapeado: ${role} (${count} usuários)`);
      }
    });

    await User.findByIdAndUpdate(req.userId, {
      lastActive: new Date()
    });

    const trintaMinutosAtras = new Date(Date.now() - 30 * 60 * 1000);
    const quinzeMinAtras = new Date(Date.now() - 15 * 60 * 1000);
    [stats.usuariosOnline, stats.usuariosComApp, stats.usuariosOnlineApp] = await Promise.all([
      User.countDocuments({
        ativo: true,
        $or: [
          { lastActive: { $gte: trintaMinutosAtras } },
          { lastLogin: { $gte: trintaMinutosAtras } },
          { _id: req.userId }
        ]
      }),
      User.countDocuments({
        ativo: true,
        onesignalPlayerId: { $exists: true, $nin: [null, ''] }
      }),
      User.countDocuments({
        ativo: true,
        onesignalPlayerId: { $exists: true, $nin: [null, ''] },
        ultimaValidacaoPush: { $gte: quinzeMinAtras }
      })
    ]);

    const [
      totalTurmas, turmasAtivas, totalProvas, totalQuestoes,
      totalResultados, alunosComAcessibilidade, usuariosPorMes, provasPorStatus
    ] = await Promise.all([
      Turma.countDocuments(),
      Turma.countDocuments({ ativa: true }),
      Prova.countDocuments(),
      Prova.aggregate([
        { $project: { count: { $size: "$questoes" } } },
        { $group: { _id: null, total: { $sum: "$count" } } }
      ]),
      Resultado.countDocuments(),
      User.countDocuments({ precisaAcessibilidade: true, role: 'aluno' }),
      User.aggregate([
        { $group: { _id: { $month: "$createdAt" }, count: { $sum: 1 } } },
        { $sort: { _id: 1 } }
      ]),
      Prova.aggregate([{ $group: { _id: "$status", count: { $sum: 1 } } }])
    ]);

    stats.totalTurmas = totalTurmas;
    stats.turmasAtivas = turmasAtivas;
    stats.totalProvas = totalProvas;
    stats.totalQuestoes = totalQuestoes[0]?.total || 0;
    stats.totalResultados = totalResultados;
    stats.alunosComAcessibilidade = alunosComAcessibilidade;
    stats.usuariosPorMes = usuariosPorMes.map(item => ({ mes: item._id, total: item.count }));
    stats.provasPorStatus = provasPorStatus.reduce((acc, item) => ({
      ...acc, [item._id]: item.count
    }), {});

    const [resultadosRecentes, provasRealizadasRecentes] = await Promise.all([
      Resultado.find().sort({ createdAt: -1 }).limit(5)
        .populate('userId', 'nome').populate('provaId', 'titulo').lean(),
      ProvaRealizada.find().sort({ dataRealizacao: -1 }).limit(5)
        .populate('alunoId', 'nome').populate('provaId', 'titulo').lean()
    ]);

    const recentes = [...resultadosRecentes, ...provasRealizadasRecentes]
      .sort((a, b) => {
        const dataA = new Date(a.createdAt || a.dataRealizacao);
        const dataB = new Date(b.createdAt || b.dataRealizacao);
        return dataB - dataA;
      })
      .slice(0, 10);

    stats.atividadesRecentes = recentes.map(r => ({
      id: r._id,
      tipo: r.userId ? 'resultado' : 'prova_realizada',
      usuario: r.userId?.nome || r.alunoId?.nome || 'Desconhecido',
      acao: r.userId ? 'finalizou a prova' : 'realizou a prova',
      prova: r.provaId?.titulo || 'Prova',
      data: r.createdAt || r.dataRealizacao
    }));

    // 🆕 Cálculo de conexões HOJE em BRT
    const hojeStr = getDataHojeBR();
    const hojeInicio = inicioDoDiaBrasil(hojeStr);
    const hojeFim = fimDoDiaBrasil(hojeStr);

    // 🚀 Contagens feitas direto no banco (usa índice em lastLogin) em vez de carregar todos os usuários
    const DIA_MS = 24 * 60 * 60 * 1000;
    const [conexoesHojeCount, conexoes7diasCount] = await Promise.all([
      User.countDocuments({ lastLogin: { $gte: hojeInicio, $lte: hojeFim } }),
      User.countDocuments({ lastLogin: { $gte: new Date(hojeInicio.getTime() - 6 * DIA_MS), $lte: hojeFim } })
    ]);
    stats.totalConexoesHoje = conexoesHojeCount;
    stats.mediaConexoesDiarias = Math.round(conexoes7diasCount / 7);

    res.json({
      success: true,
      _debug: {
        hojeBR: hojeStr,
        hojeInicio: hojeInicio.toISOString(),
        hojeFim: hojeFim.toISOString(),
        timezone: Intl.DateTimeFormat().resolvedOptions().timeZone
      },
      data: stats
    });

  } catch (error) {
    logger.error('❌ Erro no dashboard admin:', error);
    res.status(500).json({ success: false, error: 'Erro ao carregar dados do dashboard: ' + error.message });
  }
});

// ============================================================================
// 🚀 HISTÓRICO DE CONEXÕES — OTIMIZADO
// ----------------------------------------------------------------------------
// ANTES: carregava TODOS os usuários, montava 3 eventos por usuário em JS,
//        ordenava, filtrava e paginava tudo em memória a cada clique.
// AGORA: o MongoDB monta, filtra, ordena e pagina (aggregation + $facet).
//        Só a página pedida (25/50/100 linhas) trafega até o navegador.
//        + cache de 15s, índice em lastLogin e busca segura (regex escapada).
// ============================================================================
const HIST_JANELA_ONLINE_MS = 30 * 60 * 1000;
const HIST_CACHE_TTL_MS = 15 * 1000;
const _histCache = new Map();
let _histIndicesOk = false;

function histCacheGet(key) {
  const hit = _histCache.get(key);
  if (hit && Date.now() - hit.t < HIST_CACHE_TTL_MS) return hit.v;
  _histCache.delete(key);
  return null;
}

function histCacheSet(key, v) {
  if (_histCache.size > 100) _histCache.delete(_histCache.keys().next().value);
  _histCache.set(key, { t: Date.now(), v });
}

// Índices que aceleram a consulta (criados uma única vez, sem travar a requisição)
function garantirIndicesHistorico() {
  if (_histIndicesOk) return;
  _histIndicesOk = true;
  try {
    User.collection.createIndex({ lastLogin: -1 }).catch(() => {});
    User.collection.createIndex({ role: 1, lastLogin: -1 }).catch(() => {});
    User.collection.createIndex({ turma: 1, role: 1 }).catch(() => {});
  } catch (e) { /* silencioso: índice é só otimização */ }
}

// Lista leve de turmas para o filtro (substitui o download de 5000 alunos)
router.get('/historico-conexoes/filtros', authenticateTokenLocal, isSuperAdmin, async (req, res) => {
  try {
    const cached = histCacheGet('__turmas__');
    if (cached) return res.json(cached);

    const turmas = await User.distinct('turma', { role: 'aluno', turma: { $nin: [null, ''] } });
    const payload = {
      success: true,
      turmas: turmas
        .filter(t => t && String(t).trim() !== '')
        .sort((a, b) => String(a).localeCompare(String(b), 'pt-BR', { numeric: true }))
    };
    histCacheSet('__turmas__', payload);
    res.json(payload);
  } catch (error) {
    logger.error('❌ Erro ao buscar filtros do histórico:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

router.get('/historico-conexoes', authenticateTokenLocal, isSuperAdmin, async (req, res) => {
  const t0 = Date.now();
  try {
    garantirIndicesHistorico();

    const {
      usuario, role, turma, dataInicio, dataFim,
      periodo, tipo, dispositivo
    } = req.query;

    const exportando = req.query.export === '1';
    const pageNum = Math.max(parseInt(req.query.page, 10) || 1, 1);
    const limitNum = Math.min(
      Math.max(parseInt(req.query.limit, 10) || 50, 1),
      exportando ? 5000 : 200
    );
    const skip = (pageNum - 1) * limitNum;

    // ---------- cache (a chave ignora o relógio; 15s de defasagem é aceitável)
    const cacheKey = JSON.stringify([usuario, role, turma, dataInicio, dataFim, periodo, tipo, dispositivo, pageNum, limitNum]);
    const emCache = histCacheGet(cacheKey);
    if (emCache) {
      res.set('Cache-Control', 'no-store');
      return res.json({ ...emCache, _cache: true });
    }

    // ---------- filtros de USUÁRIO (resolvidos direto no banco)
    const userMatch = { lastLogin: { $exists: true, $ne: null } };
    if (role && role !== 'todos') userMatch.role = role;
    if (turma && turma !== 'todas') userMatch.turma = turma;
    if (usuario && usuario.trim() !== '') {
      const rx = new RegExp(escapeRegex(usuario.trim().slice(0, 80)), 'i');
      userMatch.$or = [{ nome: rx }, { email: rx }, { matricula: rx }];
    }

    // ---------- filtros de EVENTO (tipo, dispositivo, datas em BRT)
    const hojeStr = getDataHojeBR();
    const hojeInicio = inicioDoDiaBrasil(hojeStr);
    const hojeFim = fimDoDiaBrasil(hojeStr);
    const DIA = 24 * 60 * 60 * 1000;

    let gte = null;
    let lte = null;
    const subirGte = (d) => { if (d && (!gte || d > gte)) gte = d; };
    const baixarLte = (d) => { if (d && (!lte || d < lte)) lte = d; };

    if (dataInicio) subirGte(inicioDoDiaBrasil(dataInicio));
    if (dataFim) baixarLte(fimDoDiaBrasil(dataFim));

    if (periodo && periodo !== 'todos') {
      if (periodo === 'hoje') { subirGte(hojeInicio); baixarLte(hojeFim); }
      else if (periodo === 'semana') subirGte(new Date(hojeInicio.getTime() - 7 * DIA));
      else if (periodo === 'mes') subirGte(new Date(hojeInicio.getTime() - 30 * DIA));
      else if (periodo === 'ano') subirGte(new Date(hojeInicio.getTime() - 365 * DIA));
    }

    // o histórico mostra no máximo o período que o registro é guardado
    const { DIAS_RETENCAO } = require('../models/ConexaoLog');
    subirGte(new Date(Date.now() - DIAS_RETENCAO * DIA));

    const filtroEvento = {};
    if (tipo && tipo !== 'todos') filtroEvento.tipo = tipo;
    if (dispositivo && dispositivo !== 'todos') filtroEvento.dispositivo = dispositivo;
    if (gte || lte) {
      filtroEvento.dataHora = {};
      if (gte) filtroEvento.dataHora.$gte = gte;
      if (lte) filtroEvento.dataHora.$lte = lte;
    }

    // ---------- pipeline
    const agora = new Date();
    const msDesde = (campo) => ({ $subtract: [agora, campo] });
    const minutosEntre = (fim, ini) => ({
      $max: [0, { $floor: { $divide: [{ $subtract: [fim, ini] }, 60000] } }]
    });

    // Desde quando existe o registro de cada login/logout
    const ConexaoLog = require('../models/ConexaoLog');
    const primeiro = await ConexaoLog.findOne().sort({ data: 1 }).select('data').lean();
    const inicioRegistro = primeiro?.data || agora;

    // Dado antigo (último login/logout do usuário): só vale se não estiver no registro
    const soNoUsuario = (tipoLog, campo) => ({
      $and: [
        { $lt: [campo, inicioRegistro] },
        { $eq: [{ $size: { $filter: {
          input: '$_logs', as: 'l',
          cond: { $and: [{ $eq: ['$$l.tipo', tipoLog] }, { $gte: ['$$l.data', campo] }] }
        } } }, 0] }
      ]
    });

    const pipeline = [
      { $match: userMatch },
      {
        $project: {
          nome: 1, email: 1, role: 1, turma: 1, matricula: 1, curso: 1,
          lastLogin: 1, lastActive: 1, ultimoLogout: 1,
          temApp: {
            $gt: [{ $strLenCP: { $ifNull: [{ $toString: '$onesignalPlayerId' }, ''] } }, 0]
          }
        }
      },
      { $lookup: { from: ConexaoLog.collection.name, localField: '_id', foreignField: 'userId', as: '_logs' } },
      {
        $addFields: {
          _logoutExplicito: { $gt: [{ $ifNull: ['$ultimoLogout', new Date(0)] }, '$lastLogin'] },
          _temActive: { $gt: ['$lastActive', null] },
          _ativ: { $ifNull: ['$lastActive', '$lastLogin'] }
        }
      },
      {
        $addFields: {
          _teveAtiv: { $gt: ['$_ativ', '$lastLogin'] },
          _foraJanela: { $gt: [msDesde('$_ativ'), HIST_JANELA_ONLINE_MS] }
        }
      },
      {
        $addFields: {
          _fimSessao: {
            $cond: [
              '$_logoutExplicito', '$ultimoLogout',
              { $cond: ['$_teveAtiv', '$_ativ', '$lastLogin'] }
            ]
          },
          _online: { $and: [{ $not: ['$_logoutExplicito'] }, { $not: ['$_foraJanela'] }] }
        }
      },
      {
        $addFields: {
          eventos: {
            $concatArrays: [
              // LOGINS e LOGOUTS registrados
              {
                $map: {
                  input: '$_logs', as: 'l',
                  in: {
                    tipo: '$$l.tipo',
                    dataHora: '$$l.data',
                    duracao: '$$l.duracao',
                    status: { $cond: [{ $eq: ['$$l.tipo', 'login'] }, 'sucesso', 'encerrada'] },
                    online: { $and: ['$_online', { $eq: ['$$l.tipo', 'login'] }, { $gte: ['$$l.data', '$lastLogin'] }] },
                    logoutExplicito: { $eq: ['$$l.tipo', 'logout'] }
                  }
                }
              },
              // LOGIN anterior ao registro
              {
                $cond: [
                  soNoUsuario('login', '$lastLogin'),
                  [{
                  tipo: 'login',
                  dataHora: '$lastLogin',
                  duracao: {
                    $let: {
                      vars: { m: minutosEntre('$_fimSessao', '$lastLogin') },
                      in: { $cond: [{ $gt: ['$$m', 0] }, '$$m', null] }
                    }
                  },
                  status: 'sucesso',
                  online: '$_online',
                  logoutExplicito: false
                }],
                  []
                ]
              },
              // LOGOUT (explícito, ou sessão que ficou inativa)
              {
                $cond: [
                  { $or: [
                    { $and: ['$_logoutExplicito', soNoUsuario('logout', '$ultimoLogout')] },
                    { $and: [{ $not: ['$_logoutExplicito'] }, '$_teveAtiv', '$_foraJanela'] }
                  ] },
                  [{
                    tipo: 'logout',
                    dataHora: '$_fimSessao',
                    duracao: minutosEntre('$_fimSessao', '$lastLogin'),
                    status: 'encerrada',
                    online: false,
                    logoutExplicito: '$_logoutExplicito'
                  }],
                  []
                ]
              },
              // SESSÃO ATIVA (online agora)
              {
                $cond: [
                  { $and: ['$_temActive', '$_online'] },
                  [{
                    tipo: 'sessao_ativa',
                    dataHora: '$lastActive',
                    duracao: { $floor: { $divide: [msDesde('$lastLogin'), 60000] } },
                    status: 'ativo',
                    online: true,
                    logoutExplicito: false
                  }],
                  []
                ]
              }
            ]
          }
        }
      },
      { $unwind: '$eventos' },
      {
        $project: {
          _id: 0,
          usuarioId: '$_id',
          usuarioNome: { $ifNull: ['$nome', 'Sem nome'] },
          usuarioEmail: { $ifNull: ['$email', ''] },
          usuarioRole: { $ifNull: ['$role', 'desconhecido'] },
          usuarioTurma: { $ifNull: ['$turma', null] },
          usuarioMatricula: { $ifNull: ['$matricula', null] },
          usuarioCurso: { $ifNull: ['$curso', null] },
          dispositivo: { $cond: ['$temApp', 'app', 'web'] },
          tipo: '$eventos.tipo',
          dataHora: '$eventos.dataHora',
          duracao: '$eventos.duracao',
          status: '$eventos.status',
          online: '$eventos.online',
          logoutExplicito: '$eventos.logoutExplicito'
        }
      },
      // os totais também ignoram o que passou do prazo de retenção
      { $match: { dataHora: { $gte: new Date(agora.getTime() - DIAS_RETENCAO * DIA) } } },
      {
        $facet: {
          lista: [
            { $match: filtroEvento },
            { $sort: { dataHora: -1, usuarioId: 1 } },
            { $skip: skip },
            { $limit: limitNum }
          ],
          total: [{ $match: filtroEvento }, { $count: 'n' }],
          stats: [{
            $group: {
              _id: null,
              totalConexoes: { $sum: 1 },
              conexoesHoje: {
                $sum: {
                  $cond: [{ $and: [{ $gte: ['$dataHora', hojeInicio] }, { $lte: ['$dataHora', hojeFim] }] }, 1, 0]
                }
              },
              totalLogins: { $sum: { $cond: [{ $eq: ['$tipo', 'login'] }, 1, 0] } },
              totalLogouts: { $sum: { $cond: [{ $eq: ['$tipo', 'logout'] }, 1, 0] } },
              sessoesAtivas: { $sum: { $cond: [{ $eq: ['$tipo', 'sessao_ativa'] }, 1, 0] } },
              web: { $sum: { $cond: [{ $eq: ['$dispositivo', 'web'] }, 1, 0] } },
              app: { $sum: { $cond: [{ $eq: ['$dispositivo', 'app'] }, 1, 0] } }
            }
          }],
          porRole: [{ $group: { _id: '$usuarioRole', n: { $sum: 1 } } }]
        }
      }
    ];

    const [resultado] = await User.aggregate(pipeline).allowDiskUse(true);

    const lista = resultado.lista || [];
    const total = resultado.total?.[0]?.n || 0;
    const s = resultado.stats?.[0] || {};

    // Fotos só dos usuários que aparecem na página (evita arrastar base64/paths no pipeline inteiro)
    const idsPagina = [...new Set(lista.map(c => String(c.usuarioId)))];
    const fotos = {};
    if (idsPagina.length) {
      const us = await User.find({ _id: { $in: idsPagina } }).select('fotoPerfil').lean();
      us.forEach(u => { fotos[String(u._id)] = u.fotoPerfil || null; });
    }

    const conexoes = lista.map(c => {
      const ms = new Date(c.dataHora).getTime();
      return {
        id: `${c.tipo}-${c.usuarioId}-${ms}`,
        usuarioId: c.usuarioId,
        usuarioNome: c.usuarioNome,
        usuarioEmail: c.usuarioEmail,
        usuarioRole: c.usuarioRole,
        usuarioTurma: c.usuarioTurma,
        usuarioMatricula: c.usuarioMatricula,
        usuarioCurso: c.usuarioCurso,
        usuarioFoto: fotos[String(c.usuarioId)] || null,
        tipo: c.tipo,
        dispositivo: c.dispositivo,
        ip: 'Não registrado',
        userAgent: 'Não registrado',
        dataHora: new Date(c.dataHora).toISOString(),
        duracao: c.duracao,
        status: c.status,
        online: c.online,
        ...(c.tipo === 'logout' ? { logoutExplicito: !!c.logoutExplicito } : {})
      };
    });

    const payload = {
      success: true,
      conexoes,
      total,
      page: pageNum,
      limit: limitNum,
      pages: Math.max(1, Math.ceil(total / limitNum)),
      estatisticas: {
        totalConexoes: s.totalConexoes || 0,
        conexoesHoje: s.conexoesHoje || 0,
        totalLogins: s.totalLogins || 0,
        totalLogouts: s.totalLogouts || 0,
        sessoesAtivas: s.sessoesAtivas || 0,
        porDispositivo: { web: s.web || 0, app: s.app || 0 },
        porRole: (resultado.porRole || []).reduce((acc, r) => { acc[r._id] = r.n; return acc; }, {})
      },
      _debug: { hojeBR: hojeStr, tempoMs: Date.now() - t0 }
    };

    histCacheSet(cacheKey, payload);
    res.set('Cache-Control', 'no-store');
    res.json(payload);

  } catch (error) {
    logger.error('❌ Erro ao buscar histórico de conexões:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

// ============================================================================
// USUÁRIOS ONLINE (já estava OK)
// ============================================================================
router.post('/usuarios-online/fotos', authenticateTokenLocal, isSuperAdmin, async (req, res) => {
  try {
    const ids = (Array.isArray(req.body?.ids) ? req.body.ids : [])
      .filter(id => mongoose.Types.ObjectId.isValid(id))
      .slice(0, 2000);

    const usuarios = await User.find({ _id: { $in: ids } }).select('fotoPerfil').lean();
    const fotos = {};
    usuarios.forEach(u => { if (u.fotoPerfil) fotos[u._id] = u.fotoPerfil; });

    res.json({ success: true, fotos });
  } catch (error) {
    logger.error('❌ Erro ao buscar fotos dos usuários online:', error);
    res.status(500).json({ success: false, error: 'Erro ao buscar fotos: ' + error.message });
  }
});

router.get('/usuarios-online', authenticateTokenLocal, isSuperAdmin, async (req, res) => {
  try {
    const trintaMinutosAtras = new Date(Date.now() - 30 * 60 * 1000);

    await User.findByIdAndUpdate(req.userId, {
      lastActive: new Date()
    });

    const usuariosOnline = await User.find({
      ativo: true,
      $or: [
        { lastActive: { $gte: trintaMinutosAtras } },
        { lastLogin: { $gte: trintaMinutosAtras } },
        { _id: req.userId }
      ]
    })
      // fotos=0: a tela pede as fotos à parte, uma vez só
      .select('nome email role matricula turma curso eixo departamento lastActive lastLogin onesignalPlayerId'
        + (req.query.fotos === '0' ? '' : ' fotoPerfil'))
      .sort({ lastActive: -1, lastLogin: -1 })
      .lean();

    const usuariosFormatados = usuariosOnline.map(u => ({
      id: u._id,
      _id: u._id,
      nome: u.nome || 'Sem nome',
      email: u.email || '',
      role: u.role || 'desconhecido',
      matricula: u.matricula || null,
      turma: u.turma || null,
      curso: u.curso || null,
      eixo: u.eixo || null,
      departamento: u.departamento || null,
      fotoPerfil: u.fotoPerfil || null,
      temPush: !!(u.onesignalPlayerId),
      ultimaAtividade: u.lastActive || u.lastLogin,
      tempoOnline: u.lastActive
        ? Math.floor((Date.now() - new Date(u.lastActive).getTime()) / 60000)
        : (u.lastLogin ? Math.floor((Date.now() - new Date(u.lastLogin).getTime()) / 60000) : 0)
    }));

    const porPerfil = usuariosFormatados.reduce((acc, u) => {
      acc[u.role] = (acc[u.role] || 0) + 1;
      return acc;
    }, {});

    res.json({
      success: true,
      total: usuariosFormatados.length,
      usuarios: usuariosFormatados,
      porPerfil,
      timestamp: new Date().toISOString()
    });

  } catch (error) {
    logger.error('❌ Erro ao listar usuários online:', error);
    res.status(500).json({ success: false, error: 'Erro ao listar usuários online: ' + error.message });
  }
});

// ============================================================================
// USUÁRIOS COM APP
// ============================================================================

router.get('/usuarios-app', authenticateTokenLocal, isSuperAdmin, async (req, res) => {
  try {
    const usuarios = await User.find({
      onesignalPlayerId: { $exists: true, $nin: [null, ''] }
    })
      .select('nome email role matricula turma curso eixo departamento fotoPerfil ultimaValidacaoPush onesignalPlayerId ativo lastActive lastLogin')
      .sort({ ultimaValidacaoPush: -1 })
      .lean();

    const usuariosFormatados = usuarios.map(u => {
      const ultimaAtividade = u.ultimaValidacaoPush || u.lastActive || u.lastLogin;
      let estaOnline = false;
      let tempoOnline = 0;

      if (ultimaAtividade) {
        const diffMs = Date.now() - new Date(ultimaAtividade).getTime();
        tempoOnline = Math.floor(diffMs / 60000);
        estaOnline = diffMs < (15 * 60 * 1000);
      }

      return {
        id: u._id,
        nome: u.nome || 'Sem nome',
        email: u.email || '',
        role: u.role || 'desconhecido',
        matricula: u.matricula || null,
        turma: u.turma || null,
        curso: u.curso || null,
        eixo: u.eixo || null,
        departamento: u.departamento || null,
        fotoPerfil: u.fotoPerfil || null,
        ultimoAcesso: ultimaAtividade,
        estaOnline,
        tempoOnline,
        temApp: true
      };
    });

    const onlineAgora = usuariosFormatados.filter(u => u.estaOnline).length;

    res.json({
      success: true,
      total: usuariosFormatados.length,
      onlineAgora,
      usuarios: usuariosFormatados,
      timestamp: new Date().toISOString()
    });

  } catch (error) {
    logger.error('❌ Erro ao listar usuários do app:', error);
    res.status(500).json({ success: false, error: 'Erro ao listar usuários do app: ' + error.message });
  }
});

// ============================================================================
// USUÁRIOS — ROTAS ESPECÍFICAS PRIMEIRO
// ============================================================================

router.get('/usuarios/estatisticas', authenticateTokenLocal, isSuperAdmin, async (req, res) => {
  try {
    const [total, ativos, inativos, com2FA, comAcessibilidade] = await Promise.all([
      User.countDocuments(),
      User.countDocuments({ ativo: true }),
      User.countDocuments({ ativo: false }),
      User.countDocuments({ twoFactorEnabled: true }),
      User.countDocuments({ precisaAcessibilidade: true })
    ]);

    res.json({
      success: true,
      estatisticas: {
        total, ativos, inativos, com2FA, comAcessibilidade,
        porRole: {
          alunos: await User.countDocuments({ role: 'aluno' }),
          professores: await User.countDocuments({ role: 'professor' }),
          admins: await User.countDocuments({ role: { $in: ['admin', 'super_admin'] } })
        }
      }
    });

  } catch (error) {
    logger.error('❌ Erro ao buscar estatísticas:', error);
    res.status(500).json({ success: false, error: 'Erro ao buscar estatísticas: ' + error.message });
  }
});

router.get('/professores-lista', authenticateTokenLocal, isSuperAdmin, async (req, res) => {
  try {
    logger.info(`📋 Admin ${req.userId} buscando lista de professores`);

    const professores = await User.find({ role: 'professor', ativo: true })
      .select('nome email matricula')
      .sort({ nome: 1 })
      .lean();

    res.json({
      success: true,
      professores: professores.map(p => ({
        id: p._id,
        nome: p.nome,
        email: p.email,
        matricula: p.matricula
      }))
    });

  } catch (error) {
    logger.error('❌ Erro ao buscar professores:', error);
    res.status(500).json({ success: false, error: 'Erro ao buscar professores: ' + error.message });
  }
});

router.get('/alunos-lista', authenticateTokenLocal, isSuperAdmin, async (req, res) => {
  try {
    const { turmaId, curso } = req.query;

    let query = { role: 'aluno', ativo: true };
    if (turmaId) query.turma = turmaId;
    if (curso) query.curso = curso;

    const alunos = await User.find(query)
      .select('nome email matricula turma curso')
      .sort({ nome: 1 })
      .lean();

    res.json({
      success: true,
      alunos: alunos.map(a => ({
        id: a._id,
        nome: a.nome,
        email: a.email,
        matricula: a.matricula,
        turma: a.turma,
        curso: a.curso
      }))
    });

  } catch (error) {
    logger.error('❌ Erro ao buscar alunos:', error);
    res.status(500).json({ success: false, error: 'Erro ao buscar alunos: ' + error.message });
  }
});

// ============================================================================
// QR CODES — rotas leves (sem carregar imagens e fotos de todos os usuários)
// ============================================================================
const idsValidos = (ids, max) =>
  (Array.isArray(ids) ? ids : []).filter(id => mongoose.isValidObjectId(id)).slice(0, max);

// quem tem e quem não tem QR Code, sem as imagens
router.get('/qrcodes/resumo', authenticateTokenLocal, isSuperAdmin, async (req, res) => {
  try {
    const campos = {
      nome: 1, email: 1, role: 1, matricula: 1, turma: 1, curso: 1, periodo: 1, ativo: 1,
      precisaAcessibilidade: 1, telefone: 1, dataNascimento: 1, qrCodeUsuarioGeradoEm: 1,
      temQRCode: { $gt: [{ $strLenCP: { $ifNull: ['$qrCodeUsuario', ''] } }, 0] }
    };
    const usuarios = await User.aggregate([{ $project: campos }]);
    usuarios.sort((a, b) => String(a.nome || '').localeCompare(String(b.nome || ''), 'pt-BR'));
    res.json({ success: true, usuarios });
  } catch (error) {
    logger.error('❌ Erro no resumo de QR Codes:', error);
    res.status(500).json({ success: false, error: 'Erro ao listar QR Codes: ' + error.message });
  }
});

// imagens sob demanda (até 100 por chamada)
router.post('/qrcodes/imagens', authenticateTokenLocal, isSuperAdmin, async (req, res) => {
  try {
    const ids = idsValidos(req.body && req.body.ids, 100);
    const docs = await User.collection
      .find({ _id: { $in: ids.map(id => new mongoose.Types.ObjectId(id)) } }, { projection: { qrCodeUsuario: 1 } })
      .toArray();
    res.json({ success: true, imagens: Object.fromEntries(docs.map(d => [String(d._id), d.qrCodeUsuario || ''])) });
  } catch (error) {
    logger.error('❌ Erro ao buscar imagens de QR Code:', error);
    res.status(500).json({ success: false, error: 'Erro ao buscar QR Codes: ' + error.message });
  }
});

// gera e GRAVA os pendentes (até 50 por chamada)
router.post('/qrcodes/gerar-pendentes', authenticateTokenLocal, isSuperAdmin, async (req, res) => {
  try {
    const QRCode = require('qrcode');
    const baseUrl = String((req.body && req.body.baseUrl) || '').replace(/\/+$/, '');
    if (!/^https?:\/\/[^\s\/?#]+$/.test(baseUrl)) {
      return res.status(400).json({ success: false, error: 'Endereço do sistema inválido' });
    }
    const paginas = {
      aluno: id => `corrigir-prova.html?aluno=${id}`,
      professor: id => `identificar-professor.html?id=${id}&tipo=professor`,
      admin: id => `identificar-admin.html?id=${id}&tipo=admin`,
      super_admin: id => `identificar-admin.html?id=${id}&tipo=admin`,
      setor_pedagogico: id => `identificar-setor.html?id=${id}&tipo=setor`
    };
    const semQR = { $in: [null, ''] };
    const usuarios = await User.find({ _id: { $in: idsValidos(req.body.ids, 50) }, qrCodeUsuario: semQR })
      .select('role').lean();

    let gerados = 0;
    const falhas = [];
    for (const u of usuarios) {
      try {
        const pagina = paginas[u.role] || (id => `identificar-usuario.html?id=${id}&tipo=usuario`);
        const imagem = await QRCode.toDataURL(`${baseUrl}/${pagina(u._id)}`, { width: 300, margin: 2 });
        const r = await User.collection.updateOne(
          { _id: u._id },
          { $set: { qrCodeUsuario: imagem, qrCodeUsuarioGeradoEm: new Date() } }
        );
        if (!r.matchedCount) throw new Error('usuário não encontrado');
        gerados++;
      } catch (e) {
        falhas.push({ id: String(u._id), erro: e.message });
        logger.error(`❌ QR Code de ${u._id}: ${e.message}`);
      }
    }
    res.json({ success: true, gerados, falhas });
  } catch (error) {
    logger.error('❌ Erro ao gerar QR Codes:', error);
    res.status(500).json({ success: false, error: 'Erro ao gerar QR Codes: ' + error.message });
  }
});

router.delete('/qrcodes/:id', authenticateTokenLocal, isSuperAdmin, async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ success: false, error: 'ID inválido' });
    const r = await User.collection.updateOne(
      { _id: new mongoose.Types.ObjectId(req.params.id) },
      { $unset: { qrCodeUsuario: '', qrCodeUsuarioGeradoEm: '', qrCodeUsuarioTipo: '' } }
    );
    if (!r.matchedCount) return res.status(404).json({ success: false, error: 'Usuário não encontrado' });
    res.json({ success: true });
  } catch (error) {
    res.status(500).json({ success: false, error: 'Erro ao excluir QR Code: ' + error.message });
  }
});

// ============================================================================
// USUÁRIOS — LISTAR / CRIAR
// ============================================================================

// ============================================================================
// FILTRO DE TURMAS — rota leve: só os nomes (sem QR Code, fotos ou dados dos alunos)
// ============================================================================
router.get('/usuarios/filtro-turmas', authenticateTokenLocal, isSuperAdmin, async (req, res) => {
  try {
    const [turmas, cadastradas] = await Promise.all([
      User.distinct('turma', { role: 'aluno', ativo: { $ne: false } }),
      Turma ? Turma.distinct('nome') : []
    ]);
    res.json({ success: true, turmas: turmas.filter(Boolean), cadastradas: cadastradas.filter(Boolean) });
  } catch (error) {
    logger.error('❌ Erro ao listar turmas do filtro:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

// ============================================================================
// APROVAÇÃO DE CADASTRO DE PROFESSOR
// ============================================================================
router.put('/usuarios/:id/cadastro', authenticateTokenLocal, isSuperAdmin, async (req, res) => {
  try {
    const aprovar = req.body?.aprovar === true;
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ success: false, error: 'ID inválido' });
    }
    const user = await User.findOneAndUpdate(
      { _id: req.params.id, statusCadastro: 'aguardando_aprovacao' },
      { statusCadastro: aprovar ? 'aprovado' : 'recusado', ativo: aprovar },
      { new: true }
    );
    if (!user) return res.status(404).json({ success: false, error: 'Cadastro pendente não encontrado' });
    logger.info(`👤 Admin ${req.userId} ${aprovar ? 'aprovou' : 'recusou'} o cadastro de ${user.email}`);
    res.json({ success: true, message: aprovar ? 'Professor aprovado' : 'Cadastro recusado' });
  } catch (error) {
    logger.error('❌ Erro ao aprovar cadastro:', error);
    res.status(500).json({ success: false, error: 'Erro ao atualizar cadastro' });
  }
});

router.get('/usuarios', authenticateTokenLocal, isSuperAdmin, async (req, res) => {
  try {
    const { role, search, status, turma, page = 1, limit = 10 } = req.query;

    let query = {};
    if (role && role !== 'todos') query.role = role;
    if (status === 'pendente') query.statusCadastro = 'aguardando_aprovacao';
    else if (status && status !== 'todos') query.ativo = status === 'ativo';
    if (turma && turma !== 'todas' && turma !== '') query.turma = turma;

    if (search && search.trim() !== '') {
      query.$or = [
        { nome: { $regex: search, $options: 'i' } },
        { email: { $regex: search, $options: 'i' } },
        { matricula: { $regex: search, $options: 'i' } },
        { cpf: { $regex: search, $options: 'i' } }
      ];
      logger.info(`   🔍 Buscando por: "${search}"`);
    }

    const skip = (parseInt(page) - 1) * parseInt(limit);

    // leve=1: só o necessário para listas (sem foto e QR Code)
    const campos = req.query.leve === '1' ? 'nome email matricula role turma ativo statusCadastro precisaAcessibilidade' : null;

    const [usuarios, total] = await Promise.all([
      User.find(query)
        // 🔥 ADICIONADO: fotoPerfil e fotoPerfilTipo
        .select(campos || (req.query.semImagens === '1' // foto e QR chegam depois
          ? 'statusCadastro nome email cpf telefone matricula role eixo curso turma ano departamento titulacao ativo forcePasswordChange precisaAcessibilidade condicaoAcessibilidade dataSolicitacaoAcessibilidade twoFactorEnabled telefoneVerificado createdAt updatedAt qrCodeUsuarioGeradoEm qrCodeUsuarioTipo fotoPerfilTipo'
          : 'statusCadastro nome email cpf telefone matricula role eixo curso turma ano departamento titulacao ativo forcePasswordChange precisaAcessibilidade condicaoAcessibilidade dataSolicitacaoAcessibilidade twoFactorEnabled telefoneVerificado createdAt updatedAt qrCodeUsuario qrCodeUsuarioGeradoEm qrCodeUsuarioTipo fotoPerfil fotoPerfilTipo'))
        .sort({ nome: 1 })
        .skip(skip)
        .limit(parseInt(limit))
        .lean(),
      User.countDocuments(query)
    ]);

    const usuariosFormatados = usuarios.map(user => ({
      _id: user._id,
      id: user._id,
      nome: user.nome || '',
      email: user.email || '',
      cpf: user.cpf || '',
      telefone: user.telefone || '',
      matricula: user.matricula || '',
      role: user.role || 'aluno',
      statusCadastro: user.statusCadastro || 'aprovado',
      eixo: user.eixo || null,
      curso: user.curso || null,
      turma: user.turma || null,
      ano: user.ano || null,
      departamento: user.departamento || null,
      titulacao: user.titulacao || null,
      ativo: user.ativo !== false,
      forcePasswordChange: user.forcePasswordChange || false,
      precisaAcessibilidade: user.precisaAcessibilidade || false,
      condicaoAcessibilidade: user.condicaoAcessibilidade || null,
      dataSolicitacaoAcessibilidade: user.dataSolicitacaoAcessibilidade || null,
      twoFactorEnabled: user.twoFactorEnabled || false,
      telefoneVerificado: user.telefoneVerificado || false,
      createdAt: user.createdAt,
      updatedAt: user.updatedAt,
      qrCodeUsuario: user.qrCodeUsuario || null,
      qrCodeUsuarioGeradoEm: user.qrCodeUsuarioGeradoEm || null,
      qrCodeUsuarioTipo: user.qrCodeUsuarioTipo || null,
      // 🔥 ADICIONADO
      fotoPerfil: user.fotoPerfil || null,
      fotoPerfilTipo: user.fotoPerfilTipo || null
    }));

    res.json({
      success: true,
      usuarios: usuariosFormatados,
      pagination: {
        page: parseInt(page),
        limit: parseInt(limit),
        total,
        pages: Math.ceil(total / parseInt(limit))
      }
    });

  } catch (error) {
    logger.error('❌ Erro ao listar usuários:', error);
    res.status(500).json({ success: false, error: 'Erro interno ao listar usuários: ' + error.message });
  }
});

router.post('/usuarios', authenticateTokenLocal, isSuperAdmin, verificarPermissaoSuperAdmin, async (req, res) => {
  try {
    const userData = req.body;
    logger.info('📝 Admin criando usuário:', userData.email);

    if (req.userRole === 'admin' && userData.role === 'super_admin') {
      return res.status(403).json({ success: false, error: 'Administradores não podem criar Super Admins' });
    }

    if (userData.email && !(await require('../services/tenant').emailValido(userData.email))) {
      return res.status(400).json({ success: false, error: await require('../services/tenant').msgEmail() });
    }

    const existingUser = await User.findOne({
      $or: [
        { email: userData.email },
        { cpf: userData.cpf?.replace(/\D/g, '') }
      ]
    });

    if (existingUser) {
      return res.status(400).json({ success: false, error: 'Email ou CPF já cadastrado' });
    }

    if (userData.role === 'professor' && !userData.matricula) {
      return res.status(400).json({ success: false, error: 'Matrícula é obrigatória para professores' });
    }

    if (userData.role === 'aluno') {
      if (!userData.curso && await require('../services/tenant').temCursos()) return res.status(400).json({ success: false, error: 'Curso é obrigatório para alunos' });
      if (!userData.turma) return res.status(400).json({ success: false, error: 'Turma é obrigatória para alunos' });
    }

    const [configSenhaTamanho, configSenhaMaiuscula, configSenhaNumero, configSenhaEspecial] = await Promise.all([
      Config.findOne({ chave: 'seguranca.senha.tamanhoMinimo' }),
      Config.findOne({ chave: 'seguranca.senha.exigirMaiuscula' }),
      Config.findOne({ chave: 'seguranca.senha.exigirNumero' }),
      Config.findOne({ chave: 'seguranca.senha.exigirEspecial' })
    ]);

    const tamanhoMinimo = configSenhaTamanho?.valor || 6;
    const exigirMaiuscula = configSenhaMaiuscula?.valor || false;
    const exigirNumero = configSenhaNumero?.valor || false;
    const exigirEspecial = configSenhaEspecial?.valor || false;

    if (userData.password.length < tamanhoMinimo) {
      return res.status(400).json({ success: false, error: `A senha deve ter no mínimo ${tamanhoMinimo} caracteres` });
    }
    if (exigirMaiuscula && !/[A-Z]/.test(userData.password)) {
      return res.status(400).json({ success: false, error: 'A senha deve conter pelo menos uma letra maiúscula' });
    }
    if (exigirNumero && !/[0-9]/.test(userData.password)) {
      return res.status(400).json({ success: false, error: 'A senha deve conter pelo menos um número' });
    }
    if (exigirEspecial && !/[!@#$%^&*()_+\-=\[\]{};':"\\|,.<>\/?]/.test(userData.password)) {
      return res.status(400).json({ success: false, error: 'A senha deve conter pelo menos um caractere especial (!@#$%...)' });
    }

    const user = new User({
      ...userData,
      cpf: userData.cpf?.replace(/\D/g, ''),
      telefone: userData.telefone?.replace(/\D/g, ''),
      ativo: true,
      forcePasswordChange: true,
      passwordChangedAt: null,
      loginAttempts: 0,
      lockUntil: null,
      twoFactorEnabled: false,
      twoFactorBackupCodes: [],
      twoFactorBackupCodesShown: false,
      twoFactorSecret: null,
      twoFactorTempSecret: null,
      telefoneVerificado: false,
      lastOtpRequest: null,
      otpRequestCount: 0
    });

    await user.save();

    // 🔥 SINCRONIZAR TURMA SE FOR ALUNO COM TURMA
    if (userData.role === 'aluno' && userData.turma && Turma) {
      try {
        const result = await Turma.updateOne(
          { nome: userData.turma },
          { $addToSet: { alunos: user._id } }
        );
        logger.info(`🔗 Aluno ${user._id} vinculado ao array da turma "${userData.turma}" (modificados: ${result.modifiedCount})`);
      } catch (syncError) {
        logger.warn('⚠️ Erro ao sincronizar turma do aluno:', syncError.message);
      }
    }

    logger.info(`✅ Usuário criado pelo admin: ${user.email}`);
    logger.info(`   🔐 forcePasswordChange: ${user.forcePasswordChange}`);

    res.status(201).json({
      success: true,
      message: 'Usuário criado com sucesso! Ele deverá trocar a senha no primeiro login.',
      user: {
        id: user._id,
        nome: user.nome,
        email: user.email,
        role: user.role,
        ativo: user.ativo,
        forcePasswordChange: user.forcePasswordChange
      }
    });

  } catch (error) {
    logger.error('❌ Erro ao criar usuário:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

// ============================================================================
// GET /usuarios/:id — Buscar usuário específico (com foto e acessibilidade)
// ============================================================================
router.get('/usuarios/:id', authenticateTokenLocal, isSuperAdmin, async (req, res) => {
  try {
    const { id } = req.params;
    logger.info(`🔍 Admin ${req.userId} buscando usuário ${id}`);

    const user = await User.findById(id)
      .select('nome email cpf telefone matricula role eixo curso turma ano departamento titulacao ativo forcePasswordChange precisaAcessibilidade condicaoAcessibilidade outraCondicao dataSolicitacaoAcessibilidade acessibilidadeAprovadaPor twoFactorEnabled twoFactorBackupCodesShown telefoneVerificado lastLogin loginAttempts lockUntil onesignalPlayerId createdAt updatedAt fotoPerfil fotoPerfilTipo bio endereco numero complemento bairro cidade estado cep dataNascimento genero instagram linkedin website interesses ultimaAtualizacaoPerfil qrCodeUsuario qrCodeUsuarioGeradoEm qrCodeUsuarioTipo')
      .lean();

    if (!user) {
      return res.status(404).json({ success: false, error: 'Usuário não encontrado' });
    }

    // 🔥 SINCRONIZAÇÃO COM O AEE: Se for 'outra', mostra o texto real
    let condicaoParaAdmin = user.condicaoAcessibilidade || null;

    if (condicaoParaAdmin && condicaoParaAdmin.toLowerCase() === 'outra') {
      condicaoParaAdmin = user.outraCondicao || 'Outra Condição';
    } else if (condicaoParaAdmin && user.outraCondicao) {
      condicaoParaAdmin += ` - ${user.outraCondicao}`;
    }

    logger.info('📦 Dados do usuário retornados:', {
      nome: user.nome,
      email: user.email,
      condicaoExibida: condicaoParaAdmin,
      temQRCode: !!user.qrCodeUsuario,
      temFoto: !!user.fotoPerfil
    });

    res.json({
      success: true,
      user: {
        _id: user._id,
        id: user._id,
        nome: user.nome || '',
        email: user.email || '',
        cpf: user.cpf || '',
        telefone: user.telefone || '',
        matricula: user.matricula || '',
        role: user.role || 'aluno',
        eixo: user.eixo || null,
        curso: user.curso || null,
        turma: user.turma || null,
        ano: user.ano || null,
        departamento: user.departamento || null,
        titulacao: user.titulacao || null,
        ativo: user.ativo !== false,
        forcePasswordChange: user.forcePasswordChange || false,
        precisaAcessibilidade: user.precisaAcessibilidade || false,
        condicaoAcessibilidade: condicaoParaAdmin, // 🔥 Vai o texto limpo
        dataSolicitacaoAcessibilidade: user.dataSolicitacaoAcessibilidade || null,
        twoFactorEnabled: user.twoFactorEnabled || false,
        twoFactorBackupCodesShown: user.twoFactorBackupCodesShown || false,
        telefoneVerificado: user.telefoneVerificado || false,
        lastLogin: user.lastLogin,
        onesignalPlayerId: user.onesignalPlayerId || null,
        createdAt: user.createdAt,
        updatedAt: user.updatedAt,
        fotoPerfil: user.fotoPerfil || null,
        fotoPerfilTipo: user.fotoPerfilTipo || null,
        bio: user.bio || '',
        endereco: user.endereco || '',
        numero: user.numero || '',
        complemento: user.complemento || '',
        bairro: user.bairro || '',
        cidade: user.cidade || '',
        estado: user.estado || '',
        cep: user.cep || '',
        dataNascimento: user.dataNascimento || null,
        genero: user.genero || '',
        instagram: user.instagram || '',
        linkedin: user.linkedin || '',
        website: user.website || '',
        interesses: user.interesses || [],
        ultimaAtualizacaoPerfil: user.ultimaAtualizacaoPerfil || null,
        qrCodeUsuario: user.qrCodeUsuario || null,
        qrCodeUsuarioGeradoEm: user.qrCodeUsuarioGeradoEm || null,
        qrCodeUsuarioTipo: user.qrCodeUsuarioTipo || null
      }
    });

  } catch (error) {
    logger.error('❌ Erro ao buscar usuário:', error);
    res.status(500).json({ success: false, error: 'Erro ao buscar usuário: ' + error.message });
  }
});

// ============================================================
// 🔥 PUT /usuarios/:id — COM UPLOAD DE FOTO + SINCRONIZAÇÃO turma.alunos
// Aceita multipart/form-data (com foto) E application/json (sem foto)
// ============================================================
router.put(
  '/usuarios/:id',
  authenticateTokenLocal,
  isSuperAdmin,
  verificarPermissaoSuperAdmin,
  upload.single('foto'),   // 🔥 aceita foto opcional
  async (req, res) => {
    try {
      const { id } = req.params;
      const updates = { ...req.body };
      const arquivo = req.file;

      logger.info(`✏️ Admin ${req.userId} editando usuário ${id}`);
      if (arquivo) logger.info(`📸 Nova foto recebida: ${arquivo.filename}`);

      // ============ PROTEÇÕES ============
      if (req.userRole === 'admin' && updates.role === 'super_admin') {
        return res.status(403).json({ success: false, error: 'Administradores não podem criar Super Admins' });
      }

      delete updates.password;

      // ============ CONVERSÃO DE TIPOS (FormData vem tudo string) ============
      if (updates.ativo !== undefined) {
        updates.ativo = updates.ativo === 'true' || updates.ativo === true;
      }
      if (updates.precisaAcessibilidade !== undefined) {
        updates.precisaAcessibilidade =
          updates.precisaAcessibilidade === 'true' || updates.precisaAcessibilidade === true;
      }

      // Arrays vindos como `campo[]` (FormData) ou como array JSON
      if (req.body['refeicoesParticipa[]'] !== undefined) {
        const raw = req.body['refeicoesParticipa[]'];
        updates.refeicoesParticipa = Array.isArray(raw) ? raw : [raw];
      } else if (typeof updates.refeicoesParticipa === 'string') {
        try {
          updates.refeicoesParticipa = JSON.parse(updates.refeicoesParticipa);
        } catch {
          updates.refeicoesParticipa = [updates.refeicoesParticipa];
        }
      }

      // ============ FOTO ============
      if (arquivo) {
        updates.fotoPerfil = `/uploads/${arquivo.filename}`;
        updates.fotoPerfilTipo = arquivo.mimetype;
        logger.info(`📸 Nova foto: ${updates.fotoPerfil}`);
      } else if (updates.removerFoto === 'true' || updates.removerFoto === true) {
        // Buscar foto antiga para apagar do disco
        const userAntigo = await User.findById(id).select('fotoPerfil').lean();
        if (userAntigo?.fotoPerfil) {
          const caminhoAntigo = path.join(__dirname, '..', userAntigo.fotoPerfil);
          if (fs.existsSync(caminhoAntigo)) {
            try { fs.unlinkSync(caminhoAntigo); } catch (e) {
              logger.warn('Erro ao deletar foto antiga:', e.message);
            }
          }
        }
        updates.fotoPerfil = null;
        updates.fotoPerfilTipo = null;
        logger.info(`🗑️ Foto removida do usuário ${id}`);
      }
      delete updates.removerFoto;

      // ============ VALIDAÇÕES ============
      if (updates.email && !(await require('../services/tenant').emailValido(updates.email))) {
        return res.status(400).json({
          success: false,
          error: await require('../services/tenant').msgEmail()
        });
      }

      const existingUser = await User.findById(id);
      if (!existingUser) {
        return res.status(404).json({ success: false, error: 'Usuário não encontrado' });
      }

      if (req.userRole === 'admin' && existingUser.role === 'super_admin') {
        return res.status(403).json({
          success: false,
          error: 'Administradores não podem modificar dados de Super Admins'
        });
      }

      if (updates.email && updates.email !== existingUser.email) {
        const emailExists = await User.findOne({ email: updates.email });
        if (emailExists) {
          return res.status(400).json({ success: false, error: 'Email já está em uso por outro usuário' });
        }
      }

      if (updates.cpf) {
        const cpfNumeros = updates.cpf.replace(/\D/g, '');
        if (cpfNumeros !== existingUser.cpf) {
          const cpfExists = await User.findOne({ cpf: cpfNumeros });
          if (cpfExists) {
            return res.status(400).json({ success: false, error: 'CPF já está em uso por outro usuário' });
          }
        }
        updates.cpf = cpfNumeros;
      }

      if (updates.telefone) {
        updates.telefone = updates.telefone.replace(/\D/g, '');
      }

      // ============ ACESSIBILIDADE (enum + texto livre) ============
      if (updates.condicaoAcessibilidade) {
        const textoDigitado = updates.condicaoAcessibilidade.trim();
        const categoriasValidas = [
          'visual', 'baixa_visao', 'cegueira', 'auditiva', 'deficiencia_auditiva',
          'motora', 'deficiencia_fisica', 'intelectual', 'dislexia', 'discalculia',
          'tdah', 'tea', 'altas_habilidades', 'deficiencia_multipla', 'surdocegueira',
          'outra', 'nao_especificada'
        ];

        if (!categoriasValidas.includes(textoDigitado.toLowerCase())) {
          updates.outraCondicao = textoDigitado;
          updates.condicaoAcessibilidade = 'outra';
        }
      }

      // ============ GUARDAR VALORES ANTES DE ATUALIZAR ============
      const turmaAntiga = (existingUser.turma || '').toString().trim();
      const turmaNova = updates.turma !== undefined
        ? (updates.turma || '').toString().trim()
        : turmaAntiga;
      const mudouTurma = updates.turma !== undefined && turmaAntiga !== turmaNova;
      const eraAluno = existingUser.role === 'aluno';
      const continuaAluno = (updates.role || existingUser.role) === 'aluno';

      // ============ ATUALIZAR ============
      const user = await User.findByIdAndUpdate(id, updates, { new: true })
        .select('-password -twoFactorSecret -twoFactorBackupCodes -twoFactorTempSecret');

      // ============ SINCRONIZAR turma.alunos ============
      if (mudouTurma && eraAluno && continuaAluno && Turma) {
        try {
          await sincronizarTurmaDoAluno(existingUser._id, turmaAntiga, turmaNova);
        } catch (syncError) {
          logger.error('❌ Erro ao sincronizar turma.alunos:', syncError);
        }
      }

      logger.info(`✅ Usuário ${id} atualizado com sucesso`);

      res.json({
        success: true,
        message: 'Usuário atualizado com sucesso!',
        user: {
          id: user._id,
          nome: user.nome,
          email: user.email,
          role: user.role,
          ativo: user.ativo,
          turma: user.turma,
          fotoPerfil: user.fotoPerfil || null,
          fotoPerfilTipo: user.fotoPerfilTipo || null
        }
      });

    } catch (error) {
      logger.error('❌ Erro ao atualizar usuário:', error);

      // Se o erro veio do multer (fileFilter), retorna 400 amigável
      if (error.message && error.message.includes('Formato de imagem')) {
        return res.status(400).json({ success: false, error: error.message });
      }
      if (error.code === 'LIMIT_FILE_SIZE') {
        return res.status(400).json({ success: false, error: 'Imagem muito grande. Máximo 5MB.' });
      }

      res.status(500).json({ success: false, error: 'Erro ao atualizar usuário: ' + error.message });
    }
  }
);

router.post('/usuarios/:id/reset-password', authenticateTokenLocal, isSuperAdmin, verificarPermissaoSuperAdmin, async (req, res) => {
  try {
    const { id } = req.params;
    const { novaSenha } = req.body;

    logger.info(`🔑 Admin ${req.userId} resetando senha do usuário ${id}`);

    const targetUser = await User.findById(id);
    if (!targetUser) {
      return res.status(404).json({ success: false, error: 'Usuário não encontrado' });
    }

    if (req.userRole === 'admin' && targetUser.role === 'super_admin') {
      return res.status(403).json({ success: false, error: 'Administradores não podem resetar senha de Super Admins' });
    }

    if (!novaSenha || novaSenha.length < 6) {
      return res.status(400).json({ success: false, error: 'A nova senha deve ter no mínimo 6 caracteres' });
    }

    let ConfigModel;
    try {
      ConfigModel = mongoose.model('Config');
    } catch (e) {
      const ConfigSchema = new mongoose.Schema({
        chave: { type: String, required: true, unique: true, trim: true },
        valor: { type: mongoose.Schema.Types.Mixed, required: true },
        tipo: { type: String, enum: ['string', 'number', 'boolean', 'object', 'array'], default: 'string' },
        descricao: { type: String, default: '' },
        categoria: { type: String, enum: ['geral', 'sistema', 'seguranca', 'provas', 'email', 'backups', 'logs', 'aparencia'], default: 'geral' },
        publico: { type: Boolean, default: false },
        editavel: { type: Boolean, default: true },
        atualizadoPor: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
        atualizadoEm: { type: Date, default: Date.now }
      }, { timestamps: true });

      ConfigModel = mongoose.model('Config', ConfigSchema);
      logger.info('✅ Modelo Config criado dinamicamente na rota de reset');
    }

    const [configSenhaTamanho, configSenhaMaiuscula, configSenhaNumero, configSenhaEspecial] = await Promise.all([
      ConfigModel.findOne({ chave: 'seguranca.senha.tamanhoMinimo' }),
      ConfigModel.findOne({ chave: 'seguranca.senha.exigirMaiuscula' }),
      ConfigModel.findOne({ chave: 'seguranca.senha.exigirNumero' }),
      ConfigModel.findOne({ chave: 'seguranca.senha.exigirEspecial' })
    ]);

    const tamanhoMinimo = configSenhaTamanho?.valor || 6;
    const exigirMaiuscula = configSenhaMaiuscula?.valor || false;
    const exigirNumero = configSenhaNumero?.valor || false;
    const exigirEspecial = configSenhaEspecial?.valor || false;

    if (novaSenha.length < tamanhoMinimo) {
      return res.status(400).json({ success: false, error: `A nova senha deve ter no mínimo ${tamanhoMinimo} caracteres` });
    }
    if (exigirMaiuscula && !/[A-Z]/.test(novaSenha)) {
      return res.status(400).json({ success: false, error: 'A nova senha deve conter pelo menos uma letra maiúscula' });
    }
    if (exigirNumero && !/[0-9]/.test(novaSenha)) {
      return res.status(400).json({ success: false, error: 'A nova senha deve conter pelo menos um número' });
    }
    if (exigirEspecial && !/[!@#$%^&*()_+\-=\[\]{};':"\\|,.<>\/?]/.test(novaSenha)) {
      return res.status(400).json({ success: false, error: 'A nova senha deve conter pelo menos um caractere especial (!@#$%...)' });
    }

    const user = await User.findById(id);
    if (!user) {
      return res.status(404).json({ success: false, error: 'Usuário não encontrado' });
    }

    user.password = novaSenha;
    user.forcePasswordChange = true;
    user.passwordChangedAt = null;
    await user.save();

    logger.info(`✅ Senha resetada para usuário ${user.email}`);
    logger.info(`   🔐 forcePasswordChange: ${user.forcePasswordChange}`);

    const configDoc = await ConfigModel.findOne({ chave: 'notificacoes' });
    const pushAtivado = configDoc?.valor?.push === true;

    try {
      const notificacao = new Notificacao({
        usuarioId: user._id,
        tipo: 'sistema',
        titulo: '🔐 Senha resetada',
        mensagem: 'Sua senha foi resetada pelo administrador. Você precisará trocá-la no próximo login.',
        icone: '🔑',
        cor: '#f59e0b',
        link: '/trocar-senha.html',
        prioridade: 4
      });
      await notificacao.save();

      if (pushAtivado) {
        const OneSignalService = require('../services/onesignal-service');
        const oneSignal = new OneSignalService();

        await oneSignal.enviarPush(
          user._id,
          '🔐 Senha Resetada',
          'Sua senha foi resetada pelo administrador. Você precisará trocá-la no próximo login.',
          { tipo: 'reset_senha', forcarTroca: true }
        );
      }

    } catch (notifError) {
      logger.warn('⚠️ Erro ao criar notificação:', notifError.message);
    }

    res.json({
      success: true,
      message: 'Senha resetada com sucesso! O usuário deverá trocar a senha no próximo login.',
      novaSenha
    });

  } catch (error) {
    logger.error('❌ Erro ao resetar senha:', error);
    res.status(500).json({ success: false, error: 'Erro ao resetar senha: ' + error.message });
  }
});

router.put('/usuarios/:id/toggle-status', authenticateTokenLocal, isSuperAdmin, verificarPermissaoSuperAdmin, async (req, res) => {
  try {
    const { id } = req.params;
    const { ativo } = req.body;

    logger.info(`🔄 Admin ${req.userId} alterando status do usuário ${id} para ${ativo ? 'ATIVO' : 'INATIVO'}`);

    const user = await User.findById(id);
    if (user && ['aguardando_email', 'aguardando_aprovacao'].includes(user.statusCadastro)) {
      return res.status(400).json({ success: false, error: 'Cadastro pendente: use os botões Aprovar ou Recusar.' });
    }
    if (!user) {
      return res.status(404).json({ success: false, error: 'Usuário não encontrado' });
    }

    if (req.userRole === 'admin' && user.role === 'super_admin') {
      return res.status(403).json({ success: false, error: 'Administradores não podem alterar status de Super Admins' });
    }

    if (req.userId === id && !ativo) {
      return res.status(400).json({ success: false, error: 'Você não pode desativar seu próprio usuário' });
    }

    user.ativo = ativo;
    if (!ativo) user.tokenVersion = (user.tokenVersion || 0) + 1;
    await user.save();

    logger.info(`✅ Usuário ${user.email} agora está ${ativo ? 'ATIVO' : 'INATIVO'}`);

    res.json({
      success: true,
      message: `Usuário ${ativo ? 'ativado' : 'desativado'} com sucesso!`,
      user: { id: user._id, nome: user.nome, ativo: user.ativo }
    });

  } catch (error) {
    logger.error('❌ Erro ao alterar status:', error);
    res.status(500).json({ success: false, error: 'Erro ao alterar status: ' + error.message });
  }
});

router.delete('/usuarios/:id', authenticateTokenLocal, isSuperAdmin, verificarPermissaoSuperAdmin, async (req, res) => {
  try {
    const { id } = req.params;
    logger.info(`🗑️ Admin ${req.userId} tentando excluir usuário ${id}`);

    const user = await User.findById(id);
    if (!user) {
      return res.status(404).json({ success: false, error: 'Usuário não encontrado' });
    }

    if (req.userRole === 'admin' && user.role === 'super_admin') {
      return res.status(403).json({ success: false, error: 'Administradores não podem excluir Super Admins' });
    }

    if (req.userId === id) {
      return res.status(400).json({ success: false, error: 'Você não pode excluir seu próprio usuário' });
    }

    const [resultados, provasRealizadas, provasCriadas, turmasComoProfessor] = await Promise.all([
      Resultado.countDocuments({ userId: id }),
      ProvaRealizada.countDocuments({ alunoId: id }),
      Prova.countDocuments({ userId: id }),
      Turma.countDocuments({ professorId: id })
    ]);

    if (resultados > 0 || provasRealizadas > 0 || provasCriadas > 0 || turmasComoProfessor > 0) {
      return res.status(400).json({
        success: false,
        error: 'Este usuário possui dados associados. Não é possível excluir.',
        detalhes: { resultados, provasRealizadas, provasCriadas, turmasComoProfessor },
        sugestao: 'Recomendamos desativar o usuário em vez de excluí-lo.'
      });
    }

    // 🔥 REMOVER O ALUNO DO ARRAY turma.alunos (se for aluno)
    if (user.role === 'aluno' && user.turma && Turma) {
      try {
        const result = await Turma.updateOne(
          { nome: user.turma },
          { $pull: { alunos: user._id } }
        );
        logger.info(`🔓 Aluno ${user._id} removido do array da turma "${user.turma}" (modificados: ${result.modifiedCount})`);
      } catch (syncError) {
        logger.warn('⚠️ Erro ao remover aluno do array da turma:', syncError.message);
      }
    }

    await User.findByIdAndDelete(id);
    logger.info(`✅ Usuário ${user.email} excluído permanentemente`);

    res.json({ success: true, message: 'Usuário excluído com sucesso' });

  } catch (error) {
    logger.error('❌ Erro ao deletar usuário:', error);
    res.status(500).json({ success: false, error: 'Erro ao deletar usuário: ' + error.message });
  }
});

// ============================================================================
// TURMAS — ROTAS ESPECÍFICAS PRIMEIRO
// ============================================================================

router.get('/turmas/:id/alunos', authenticateTokenLocal, isSuperAdmin, async (req, res) => {
  try {
    const turmaId = req.params.id;
    logger.info(`📋 Admin ${req.userId} listando alunos da turma ${turmaId}`);

    const turma = await Turma.findById(turmaId)
      .populate('alunos', 'nome email matricula precisaAcessibilidade condicaoAcessibilidade')
      .lean();

    if (!turma) return res.status(404).json({ success: false, error: 'Turma não encontrada' });

    const alunos = turma.alunos || [];

    res.json({
      success: true,
      alunos: alunos.map(a => ({
        id: a._id,
        nome: a.nome,
        email: a.email,
        matricula: a.matricula,
        precisaAcessibilidade: a.precisaAcessibilidade,
        condicaoAcessibilidade: a.condicaoAcessibilidade
      })),
      total: alunos.length,
      turma: {
        id: turma._id,
        nome: turma.nome,
        disciplina: turma.disciplina
      }
    });

  } catch (error) {
    logger.error('❌ Erro ao listar alunos da turma:', error);
    res.status(500).json({ success: false, error: 'Erro interno: ' + error.message });
  }
});

// ============================================================
// 🔥 POST /turmas/:id/alunos — COM SINCRONIZAÇÃO REVERSA
// ============================================================
// ============================================================
// 🔥 POST /turmas/:id/alunos — ADICIONAR ALUNO À TURMA
// Sincroniza: turma.alunos[] (array) ↔ aluno.turma (string)
// ============================================================
router.post('/turmas/:id/alunos', authenticateTokenLocal, isSuperAdmin, async (req, res) => {
  try {
    const turmaId = req.params.id;
    const { alunoId } = req.body;

    // 🔒 VALIDAÇÃO DE ENTRADA
    if (!alunoId) {
      return res.status(400).json({
        success: false,
        error: 'ID do aluno é obrigatório'
      });
    }

    logger.info(`📝 Admin ${req.userId} adicionando aluno ${alunoId} à turma ${turmaId}`);

    // 🔍 BUSCAR TURMA E ALUNO (em paralelo para performance)
    const [turma, aluno] = await Promise.all([
      Turma.findById(turmaId),
      User.findById(alunoId)
    ]);

    if (!turma) {
      logger.warn(`⚠️ Turma ${turmaId} não encontrada`);
      return res.status(404).json({
        success: false,
        error: 'Turma não encontrada'
      });
    }

    if (!aluno) {
      logger.warn(`⚠️ Aluno ${alunoId} não encontrado`);
      return res.status(404).json({
        success: false,
        error: 'Aluno não encontrado'
      });
    }

    // 🔒 VALIDAR QUE É ALUNO
    if (aluno.role !== 'aluno') {
      return res.status(400).json({
        success: false,
        error: 'O usuário selecionado não é um aluno'
      });
    }

    // 🔒 VALIDAR DUPLICIDADE
    // Normaliza: turma.alunos pode ter ObjectIds ou strings
    const jaEstaNaTurma = (turma.alunos || []).some(id =>
      id.toString() === alunoId.toString()
    );

    if (jaEstaNaTurma) {
      logger.info(`ℹ️ Aluno ${aluno.nome} já está na turma ${turma.nome}`);
      return res.status(400).json({
        success: false,
        error: 'Aluno já está matriculado nesta turma'
      });
    }

    // 🔥 GUARDAR TURMA ANTIGA (para sincronização reversa)
    const turmaAntiga = (aluno.turma || '').toString().trim();
    const turmaNova = (turma.nome || '').toString().trim();

    logger.info(`🔄 Sincronizando: "${turmaAntiga || '(vazio)'}" → "${turmaNova}"`);

    // 🔥 1. ADICIONAR AO ARRAY DA TURMA (com $addToSet para evitar duplicatas em race condition)
    await Turma.updateOne(
      { _id: turmaId },
      { $addToSet: { alunos: alunoId } }
    );

    // Recarrega para pegar o estado atual
    await turma.reload();

    logger.info(`   ✅ Array atualizado: turma agora tem ${turma.alunos.length} aluno(s)`);

    // 🔥 2. ATUALIZAR O CAMPO STRING DO ALUNO (sincronização reversa)
    await sincronizarTurmaDoAluno(aluno._id, turmaAntiga, turmaNova);

    logger.info(`✅ Aluno "${aluno.nome}" adicionado à turma "${turma.nome}" (array + string sincronizados)`);

    // 🔔 NOTIFICAÇÃO (não bloqueia a resposta se falhar)
    try {
      const configDoc = await Config.findOne({ chave: 'notificacoes' });
      const pushAtivado = configDoc?.valor?.push === true;

      const notificacao = new Notificacao({
        usuarioId: alunoId,
        tipo: 'sistema',
        titulo: '📚 Nova Turma',
        mensagem: `Você foi matriculado na turma ${turma.nome} - ${turma.disciplina || 'sem disciplina'}`,
        icone: '🏫',
        cor: '#10b981',
        link: '/aluno.html',
        prioridade: 3,
        dados: {
          turmaId: turma._id,
          turmaNome: turma.nome,
          tipo: 'nova_turma'
        }
      });
      await notificacao.save();
      logger.info(`   🔔 Notificação criada para ${aluno.nome}`);

      if (pushAtivado && aluno.onesignalPlayerId) {
        const OneSignalService = require('../services/onesignal-service');
        const oneSignal = new OneSignalService();

        await oneSignal.enviarPush(
          alunoId,
          '📚 Nova Turma',
          `Você foi matriculado em ${turma.nome}`,
          {
            tipo: 'nova_turma',
            turmaId: turma._id.toString(),
            turmaNome: turma.nome
          }
        );
        logger.info(`   📱 Push enviado para ${aluno.nome}`);
      }
    } catch (notifError) {
      // ⚠️ Falha na notificação NÃO quebra a operação principal
      logger.warn(`⚠️ Erro ao criar notificação (operação continua):`, notifError.message);
    }

    // ✅ RESPOSTA DE SUCESSO
    res.json({
      success: true,
      message: `Aluno "${aluno.nome}" adicionado à turma "${turma.nome}" com sucesso!`,
      turma: {
        id: turma._id,
        nome: turma.nome,
        codigo: turma.codigo,
        disciplina: turma.disciplina,
        totalAlunos: turma.alunos.length
      },
      aluno: {
        id: aluno._id,
        nome: aluno.nome,
        email: aluno.email,
        matricula: aluno.matricula,
        turmaAnterior: turmaAntiga || null
      },
      sincronizacao: {
        arrayAtualizado: true,
        stringAtualizada: true,
        turmaAntiga: turmaAntiga || '(vazio)',
        turmaNova: turmaNova
      }
    });

  } catch (error) {
    logger.error(`❌ Erro ao adicionar aluno à turma:`, error);
    logger.error(`   Stack:`, error.stack);

    // Tratamento específico por tipo de erro
    if (error.name === 'CastError') {
      return res.status(400).json({
        success: false,
        error: 'ID inválido fornecido'
      });
    }

    res.status(500).json({
      success: false,
      error: 'Erro interno ao adicionar aluno: ' + error.message
    });
  }
});

// ============================================================
// 🔥 DELETE /turmas/:id/alunos/:alunoId — LIMPA CAMPO STRING
// ============================================================
router.delete('/turmas/:id/alunos/:alunoId', authenticateTokenLocal, isSuperAdmin, async (req, res) => {
  try {
    const turmaId = req.params.id;
    const alunoId = req.params.alunoId;

    logger.info(`🗑️ Admin ${req.userId} removendo aluno ${alunoId} da turma ${turmaId}`);

    const turma = await Turma.findById(turmaId);
    if (!turma) return res.status(404).json({ success: false, error: 'Turma não encontrada' });

    const aluno = await User.findById(alunoId);
    if (!aluno) return res.status(404).json({ success: false, error: 'Aluno não encontrado' });

    if (!turma.alunos.includes(alunoId)) {
      return res.status(400).json({ success: false, error: 'Aluno não está matriculado nesta turma' });
    }

    // 🔥 1. REMOVER DO ARRAY DA TURMA
    // $pull (em vez de save) para a Lixeira guardar quem foi removido
    await Turma.updateOne({ _id: turma._id }, { $pull: { alunos: aluno._id } });
    turma.alunos = turma.alunos.filter(id => id.toString() !== alunoId.toString());

    // 🔥 2. LIMPAR O CAMPO STRING DO ALUNO (sincronização)
    await sincronizarTurmaDoAluno(aluno._id, turma.nome, '');

    logger.info(`✅ Aluno ${aluno.nome} removido da turma ${turma.nome} (array + string sincronizados)`);

    const configDoc = await Config.findOne({ chave: 'notificacoes' });
    const pushAtivado = configDoc?.valor?.push === true;

    try {
      const notificacao = new Notificacao({
        usuarioId: alunoId,
        tipo: 'sistema',
        titulo: '📚 Removido da Turma',
        mensagem: `Você foi removido da turma ${turma.nome} - ${turma.disciplina}`,
        icone: '🏫',
        cor: '#ef4444',
        link: '/aluno.html',
        prioridade: 3
      });
      await notificacao.save();

      if (pushAtivado) {
        const OneSignalService = require('../services/onesignal-service');
        const oneSignal = new OneSignalService();

        await oneSignal.enviarPush(
          alunoId,
          '📚 Removido da Turma',
          `Você foi removido da turma ${turma.nome}`,
          { tipo: 'removido_turma', turmaId: turma._id, turmaNome: turma.nome }
        );
      }
    } catch (notifError) {
      logger.warn('⚠️ Erro ao criar notificação:', notifError.message);
    }

    res.json({
      success: true,
      message: 'Aluno removido da turma com sucesso!',
      turma: { id: turma._id, nome: turma.nome, totalAlunos: turma.alunos.length },
      aluno: { id: aluno._id, nome: aluno.nome, email: aluno.email }
    });

  } catch (error) {
    logger.error('❌ Erro ao remover aluno da turma:', error);
    res.status(500).json({ success: false, error: 'Erro interno: ' + error.message });
  }
});

// ============================================================================
// TURMAS — :id
// ============================================================================

router.get('/turmas/:id', authenticateTokenLocal, isSuperAdmin, async (req, res) => {
  try {
    const turmaId = req.params.id;
    logger.info(`🔍 Admin ${req.userId} buscando turma ${turmaId}`);

    const turma = await Turma.findById(turmaId)
      .populate('professorId', 'nome email')
      .populate('alunos', 'nome email matricula precisaAcessibilidade condicaoAcessibilidade')
      .populate('provas', 'titulo status')
      .lean();

    if (!turma) return res.status(404).json({ success: false, error: 'Turma não encontrada' });

    res.json({
      success: true,
      turma: {
        id: turma._id,
        nome: turma.nome,
        disciplina: turma.disciplina,
        eixo: turma.eixo,
        codigo: turma.codigo,
        descricao: turma.descricao,
        dataCriacao: turma.createdAt,
        ativa: turma.ativa,
        professor: turma.professorId ? {
          id: turma.professorId._id,
          nome: turma.professorId.nome,
          email: turma.professorId.email
        } : null,
        totalAlunos: turma.alunos?.length || 0,
        alunos: turma.alunos?.map(a => ({
          id: a._id,
          nome: a.nome,
          email: a.email,
          matricula: a.matricula,
          precisaAcessibilidade: a.precisaAcessibilidade || false,
          condicaoAcessibilidade: a.condicaoAcessibilidade
        })) || [],
        totalProvas: turma.provas?.length || 0,
        provas: turma.provas?.map(p => ({ id: p._id, titulo: p.titulo, status: p.status })) || []
      }
    });

  } catch (error) {
    logger.error('❌ Erro ao buscar turma:', error);
    res.status(500).json({ success: false, error: 'Erro interno: ' + error.message });
  }
});

// ============================================================
// 🔥 GET /turmas — COM totalAlunos CALCULADO PELO ARRAY
// ============================================================
router.get('/turmas', authenticateTokenLocal, isSuperAdmin, async (req, res) => {
  try {
    const turmas = await Turma.find()
      .populate('professorId', 'nome email')
      .populate('alunos', 'nome email matricula precisaAcessibilidade')
      .populate('provas', 'titulo status')
      .sort({ createdAt: -1 })
      .lean();

    // Contagem pelo campo "turma" do aluno, para turmas com o array vazio
    const porTurma = await User.aggregate([
      { $match: { role: 'aluno', turma: { $nin: [null, ''] } } },
      { $group: {
        _id: '$turma',
        total: { $sum: 1 },
        acessibilidade: { $sum: { $cond: [{ $eq: ['$precisaAcessibilidade', true] }, 1, 0] } }
      } }
    ]);
    const contagem = new Map(porTurma.map(t => [String(t._id).trim(), t]));

    const turmasComEstatisticas = turmas.map(turma => ({
      id: turma._id,
      nome: turma.nome,
      disciplina: turma.disciplina,
      eixo: turma.eixo,
      codigo: turma.codigo,
      descricao: turma.descricao,
      dataCriacao: turma.createdAt || turma.dataCriacao || turma.criadoEm,
      createdAt: turma.createdAt,
      ativa: turma.ativa,
      professor: turma.professorId ? {
        id: turma.professorId._id,
        nome: turma.professorId.nome,
        email: turma.professorId.email
      } : null,
      // 🔥 CONTAGEM DIRETA DO ARRAY
      totalAlunos: turma.alunos?.length || contagem.get(String(turma.nome || '').trim())?.total || 0,
      totalProvas: Array.isArray(turma.provas) ? turma.provas.length : 0,
      alunosComAcessibilidade: turma.alunos?.filter(a => a && a.precisaAcessibilidade).length
        || contagem.get(String(turma.nome || '').trim())?.acessibilidade || 0,
      alunos: turma.alunos?.map(a => ({
        id: a._id,
        nome: a.nome,
        email: a.email,
        matricula: a.matricula,
        precisaAcessibilidade: a.precisaAcessibilidade
      })) || []
    }));

    res.json({ success: true, turmas: turmasComEstatisticas });

  } catch (error) {
    logger.error('❌ Erro ao listar turmas:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

router.post('/turmas', authenticateTokenLocal, isSuperAdmin, async (req, res) => {
  try {
    const { nome, disciplina, eixo, professorId, descricao, ativa } = req.body;

    logger.info(`📝 Admin ${req.userId} criando turma "${nome}"`);

    // 🔥 1. BUSCA ALUNOS QUE JÁ TÊM User.turma = nome
    const alunosComTurma = await User.find({
      role: 'aluno',
      turma: nome
    }).select('_id');

    const idsAlunos = alunosComTurma.map(a => a._id);
    logger.info(`   👥 ${idsAlunos.length} aluno(s) encontrados com User.turma="${nome}"`);

    // 🔥 2. CRIA A TURMA COM O ARRAY PREENCHIDO
    const turma = new Turma({
      nome,
      disciplina,
      eixo,
      professorId: professorId || null,
      descricao,
      ativa: ativa !== false,
      alunos: idsAlunos  // ✅ PREENCHIDO NA CRIAÇÃO
    });

    await turma.save();

    logger.info(`✅ Turma "${turma.nome}" (${turma.codigo}) criada com ${idsAlunos.length} aluno(s) no array`);

    res.status(201).json({
      success: true,
      turma: {
        id: turma._id,
        nome: turma.nome,
        codigo: turma.codigo,
        disciplina: turma.disciplina,
        professorId: turma.professorId,
        totalAlunos: turma.alunos.length  // ✅ Retorna o total real
      }
    });

  } catch (error) {
    logger.error('❌ Erro ao criar turma (admin):', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

router.put('/turmas/:id', authenticateTokenLocal, isSuperAdmin, async (req, res) => {
  try {
    const { id } = req.params;
    const updates = req.body;

    const turmaAntiga = await Turma.findById(id).select('ativa nome alunos');

    const turma = await Turma.findByIdAndUpdate(id, updates, { new: true })
      .populate('professorId', 'nome email');

    if (!turma) {
      return res.status(404).json({ success: false, error: 'Turma não encontrada' });
    }

    if (turmaAntiga && turmaAntiga.ativa !== turma.ativa && turma.alunos?.length > 0) {
      try {
        const configDoc = await Config.findOne({ chave: 'notificacoes' });
        const pushAtivado = configDoc?.valor?.push === true;
        const OneSignalService = require('../services/onesignal-service');
        const oneSignal = pushAtivado ? new OneSignalService() : null;

        const statusTexto = turma.ativa ? 'ativada' : 'desativada';
        const cor = turma.ativa ? '#10b981' : '#ef4444';
        const icone = turma.ativa ? '✅' : '⏸️';

        const alunos = await User.find({ _id: { $in: turma.alunos } })
          .select('_id onesignalPlayerId nome');

        logger.info(`📢 Turma ${turma.nome} ${statusTexto} - Notificando ${alunos.length} alunos`);

        for (const aluno of alunos) {
          try {
            const notificacao = new Notificacao({
              usuarioId: aluno._id,
              tipo: 'sistema',
              titulo: `${icone} Turma ${statusTexto}`,
              mensagem: `A turma "${turma.nome}" foi ${statusTexto}. ${!turma.ativa ? 'Você não poderá acessar as provas desta turma.' : ''}`,
              icone,
              cor,
              link: '/aluno.html',
              prioridade: 3,
              dados: {
                turmaId: turma._id,
                turmaNome: turma.nome,
                status: turma.ativa ? 'ativa' : 'inativa',
                tipo: 'status_turma'
              }
            });

            await notificacao.save();

            if (pushAtivado && oneSignal && aluno.onesignalPlayerId) {
              await oneSignal.enviarPush(
                aluno._id,
                `🏫 Turma ${statusTexto}`,
                `A turma "${turma.nome}" foi ${statusTexto}.`,
                { tipo: 'status_turma', turmaId: turma._id, status: turma.ativa ? 'ativa' : 'inativa' }
              );
            }
          } catch (alunoError) {
            logger.error(`⚠️ Erro ao notificar aluno ${aluno._id}:`, alunoError.message);
          }
        }

        logger.info(`✅ ${alunos.length} alunos notificados sobre mudança de status da turma`);

      } catch (notifError) {
        logger.error('⚠️ Erro ao notificar alunos:', notifError.message);
      }
    }

    res.json({
      success: true,
      turma: {
        id: turma._id,
        nome: turma.nome,
        disciplina: turma.disciplina,
        eixo: turma.eixo,
        codigo: turma.codigo,
        professor: turma.professorId ? {
          id: turma.professorId._id,
          nome: turma.professorId.nome
        } : null,
        ativa: turma.ativa
      }
    });

  } catch (error) {
    logger.error('❌ Erro ao atualizar turma (admin):', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

router.delete('/turmas/:id', authenticateTokenLocal, isSuperAdmin, async (req, res) => {
  try {
    const turmaId = req.params.id;
    const { confirmacao } = req.body; // 🔥 NOVO: receber confirmação

    logger.info(`🗑️ Admin ${req.userId} excluindo turma ${turmaId}`);
    logger.info(`   Confirmação recebida: "${confirmacao || '(nenhuma)'}"`);

    // 🔥 VALIDAR CONFIRMAÇÃO (deve ser "EXCLUIR TURMA" exatamente)
    if (!confirmacao || confirmacao.trim().toUpperCase() !== 'EXCLUIR TURMA') {
      logger.warn(`⚠️ Confirmação inválida: "${confirmacao}"`);
      return res.status(400).json({
        success: false,
        error: 'Para confirmar, digite exatamente: EXCLUIR TURMA',
        codigo: 'CONFIRMACAO_INVALIDA',
        esperado: 'EXCLUIR TURMA'
      });
    }

    const turma = await Turma.findById(turmaId);
    if (!turma) {
      return res.status(404).json({
        success: false,
        error: 'Turma não encontrada'
      });
    }

    // 🔥 LOG: registrar o que será excluído
    const totalAlunos = (turma.alunos || []).length;
    const totalProvas = (turma.provas || []).length;

    // Busca provas associadas
    const provasAssociadas = await Prova.find({ turmaId });
    logger.warn(`   📝 ${provasAssociadas.length} prova(s) encontrada(s) na coleção Prova`);

    // Remove provas + resultados + provas realizadas
    for (const prova of provasAssociadas) {
      await Resultado.deleteMany({ provaId: prova._id });
      await ProvaRealizada.deleteMany({ provaId: prova._id });
      await Prova.findByIdAndDelete(prova._id);
    }

    // ✅ MANTER O VÍNCULO
    if (totalAlunos > 0) {
      logger.info(`📌 Mantendo vínculo: ${totalAlunos} aluno(s) permanecem com turma="${turma.nome}"`);
    }

    // Exclui a turma
    await Turma.findByIdAndDelete(turmaId);

    logger.info(`✅ Turma "${turma.nome}" (${turma.codigo}) EXCLUÍDA com sucesso`);

    res.json({
      success: true,
      message: `Turma "${turma.nome}" excluída com sucesso!`,
      detalhes: {
        turmaId: turma._id,
        turmaNome: turma.nome,
        turmaCodigo: turma.codigo,
        alunosDesvinculados: totalAlunos,
        provasRemovidas: provasAssociadas.length
      }
    });

  } catch (error) {
    logger.error('❌ Erro ao excluir turma:', error);
    res.status(500).json({
      success: false,
      error: 'Erro interno ao excluir turma: ' + error.message
    });
  }
});

// ============================================================================
// PROVAS
// ============================================================================

// ============================================================================
// PROVAS — LISTAGEM COM FILTROS COMPLETOS (TUDO NO BANCO)
// Professor e Turma chegam como ID (vindos dos selects do frontend)
// ============================================================================
router.get('/provas', authenticateTokenLocal, isSuperAdmin, async (req, res) => {
  try {
    const {
      status, dificuldade, periodo, tipo,
      search, professor, turma,
      questoesMin, questoesMax,
      dataInicio, dataFim
    } = req.query;

    const pageNum = Math.max(parseInt(req.query.page) || 1, 1);
    const limitNum = Math.min(Math.max(parseInt(req.query.limit) || 20, 1), 100);
    const agora = new Date();

    // Filtros "base" (todos, EXCETO status — usado também para os cards de estatística)
    const base = [];

    // DIFICULDADE
    if (dificuldade && dificuldade !== 'todas') {
      base.push({ dificuldade });
    }

    // PERÍODO (aceita string ou número salvo no banco)
    if (periodo && periodo !== 'todos') {
      const n = parseInt(periodo);
      base.push({ periodo: { $in: isNaN(n) ? [String(periodo)] : [String(periodo), n] } });
    }

    // TIPO DE PROVA
    if (tipo && tipo !== 'todos') {
      if (tipo === 'enem') {
        base.push({ tipoProva: 'enem' });
      } else if (tipo === 'adaptada') {
        base.push({ tipoProva: { $ne: 'enem' }, adaptada: true });
      } else if (tipo === 'simples') {
        base.push({ tipoProva: { $ne: 'enem' }, adaptada: { $ne: true } });
      }
    }

    // QUANTIDADE DE QUESTÕES (mín / máx)
    const qMin = parseInt(questoesMin);
    const qMax = parseInt(questoesMax);
    if (!isNaN(qMin) || !isNaN(qMax)) {
      const size = { $size: { $ifNull: ['$questoes', []] } };
      const exprs = [];
      if (!isNaN(qMin)) exprs.push({ $gte: [size, qMin] });
      if (!isNaN(qMax)) exprs.push({ $lte: [size, qMax] });
      base.push({ $expr: exprs.length === 1 ? exprs[0] : { $and: exprs } });
    }

    // DATA DE CRIAÇÃO (fuso Brasília)
    if (dataInicio || dataFim) {
      const rangeData = {};
      if (dataInicio) rangeData.$gte = inicioDoDiaBrasil(dataInicio);
      if (dataFim) rangeData.$lte = fimDoDiaBrasil(dataFim);
      base.push({ createdAt: rangeData });
    }

    // PROFESSOR (por ID, vindo do select)
    if (professor && mongoose.Types.ObjectId.isValid(professor)) {
      base.push({ userId: new mongoose.Types.ObjectId(professor) });
    }

    // TURMA (por ID, vindo do select)
    if (turma && mongoose.Types.ObjectId.isValid(turma)) {
      base.push({ turmaId: new mongoose.Types.ObjectId(turma) });
    }

    // BUSCA GERAL (título, conteúdo, nome do professor, nome da turma)
    if (search && search.trim()) {
      const rx = new RegExp(escapeRegex(search.trim()), 'i');
      const [idsProf, idsTurma] = await Promise.all([
        User.distinct('_id', { nome: rx }),
        Turma.distinct('_id', { nome: rx })
      ]);
      base.push({
        $or: [
          { titulo: rx },
          { conteudo: rx },
          { userId: { $in: idsProf } },
          { turmaId: { $in: idsTurma } }
        ]
      });
    }

    // STATUS (mesma regra usada no frontend)
    const condicaoStatus = {
      ativa: [
        { publicada: true },
        { cancelada: { $ne: true } },
        { $or: [{ dataLimite: null }, { dataLimite: { $exists: false } }, { dataLimite: { $gte: agora } }] }
      ],
      rascunho: [{ cancelada: { $ne: true } }, { publicada: { $ne: true } }],
      concluida: [{ publicada: true }, { cancelada: { $ne: true } }, { dataLimite: { $lt: agora } }],
      cancelada: [{ cancelada: true }]
    };

    const montar = (conds) => (conds.length ? { $and: conds } : {});

    const queryLista = montar([
      ...base,
      ...((status && status !== 'todos' && condicaoStatus[status]) ? condicaoStatus[status] : [])
    ]);

    const skip = (pageNum - 1) * limitNum;

    const [provas, total, sTotal, sAtivas, sRascunho, sConcluidas, sCanceladas] = await Promise.all([
      Prova.find(queryLista)
        .populate('userId', 'nome email')
        .populate('turmaId', 'nome disciplina')
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limitNum)
        .lean(),
      Prova.countDocuments(queryLista),
      Prova.countDocuments(montar(base)),
      Prova.countDocuments(montar([...base, ...condicaoStatus.ativa])),
      Prova.countDocuments(montar([...base, ...condicaoStatus.rascunho])),
      Prova.countDocuments(montar([...base, ...condicaoStatus.concluida])),
      Prova.countDocuments(montar([...base, ...condicaoStatus.cancelada]))
    ]);

    const provasComInfo = await Promise.all(provas.map(async (prova) => {
      const [resultados, provasRealizadas] = await Promise.all([
        Resultado.countDocuments({ provaId: prova._id }),
        ProvaRealizada.countDocuments({ provaId: prova._id })
      ]);

      return {
        id: prova._id,
        titulo: prova.titulo,
        conteudo: prova.conteudo,
        tipoProva: prova.tipoProva,
        adaptada: prova.adaptada,
        periodo: prova.periodo,
        quantidadeQuestoes: prova.questoes?.length || 0,
        dificuldade: prova.dificuldade,
        createdAt: prova.createdAt,
        dataCriacao: prova.createdAt,
        dataLimite: prova.dataLimite,
        publicada: prova.publicada,
        cancelada: prova.cancelada,
        status: prova.status,
        codigo: prova.codigo,
        professor: prova.userId ? { id: prova.userId._id, nome: prova.userId.nome } : null,
        turma: prova.turmaId ? { id: prova.turmaId._id, nome: prova.turmaId.nome } : null,
        totalParticipantes: resultados + provasRealizadas,
        alunosRealizaram: resultados + provasRealizadas,
        mediaNotas: 0
      };
    }));

    res.json({
      success: true,
      provas: provasComInfo,
      stats: {
        total: sTotal,
        ativas: sAtivas,
        rascunhos: sRascunho,
        concluidas: sConcluidas,
        canceladas: sCanceladas
      },
      pagination: {
        total,
        page: pageNum,
        limit: limitNum,
        pages: Math.ceil(total / limitNum)
      }
    });

  } catch (error) {
    logger.error('❌ Erro ao listar provas (admin):', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

// ============================================================================
// PUT /api/provas/:id - Editar prova (admin/super_admin ou professor dono)
// Suporta questões de múltipla escolha E discursivas
// ============================================================================
router.put('/provas/:id', authenticateTokenLocal, async (req, res) => {
  try {
    const provaId = req.params.id;
    const updates = req.body;

    logger.info(`✏️ Usuário ${req.userId} (${req.userRole}) editando prova ${provaId}`);

    const prova = await Prova.findById(provaId);
    if (!prova) return res.status(404).json({ success: false, error: 'Prova não encontrada' });

    // ===== PERMISSÃO =====
    const isAdmin = req.userRole === 'admin' || req.userRole === 'super_admin';
    const isProfessorDono = prova.userId && prova.userId.toString() === req.userId;

    if (!isAdmin && !isProfessorDono) {
      return res.status(403).json({
        success: false,
        error: 'Apenas o professor responsável ou administradores podem editar esta prova'
      });
    }

    // ===== CAMPOS BÁSICOS =====
    if (updates.titulo !== undefined) prova.titulo = updates.titulo;
    if (updates.conteudo !== undefined) prova.conteudo = updates.conteudo;

    // ===== DATA LIMITE =====
    if (updates.dataLimite) {
      if (typeof updates.dataLimite === 'string' && updates.dataLimite.includes('T')) {
        prova.dataLimite = new Date(updates.dataLimite);
      } else if (updates.horarioTermino) {
        prova.dataLimite = new Date(`${updates.dataLimite}T${updates.horarioTermino}:00`);
      } else {
        prova.dataLimite = new Date(`${updates.dataLimite}T23:59:59`);
      }
    } else if (updates.dataLimite === null) {
      prova.dataLimite = null;
    }

    // ===== HORÁRIOS / DURAÇÃO =====
    if (updates.horarioInicio) prova.horarioInicio = updates.horarioInicio;
    if (updates.horarioTermino) prova.horarioTermino = updates.horarioTermino;
    if (updates.duracaoMinutos) prova.duracaoMinutos = Number(updates.duracaoMinutos);

    // ===== QUESTÕES (MC + DISCURSIVAS) =====
    if (updates.questoes && Array.isArray(updates.questoes)) {
      // Mapa por _id (para preservar questões existentes)
      const antigasPorId = new Map();
      (prova.questoes || []).forEach(q => {
        if (q._id) antigasPorId.set(String(q._id), q);
      });

      const questoesNormalizadas = [];

      for (let i = 0; i < updates.questoes.length; i++) {
        const q = updates.questoes[i];
        if (!q || typeof q !== 'object') {
          logger.warn(`⚠️ Questão ${i + 1} inválida, ignorada`);
          continue;
        }

        const tipo = (q.tipo === 'discursiva') ? 'discursiva' : 'multipla_escolha';

        const normalizada = {
          tipo,
          pergunta: String(q.pergunta || '').trim(),
          explicacao: q.explicacao || '',
          dificuldade: q.dificuldade || 'media',
          valor: valorDaQuestao(q),
          tags: Array.isArray(q.tags) ? q.tags : [],
          imagens: Array.isArray(q.imagens) ? q.imagens : [],
          temLatex: !!q.temLatex
        };

        // Preserva _id se a questão já existia
        const original = (q._id && antigasPorId.get(String(q._id))) || null;
        if (original && original._id) {
          normalizada._id = original._id;
        }

        if (tipo === 'discursiva') {
          normalizada.respostaEsperada = q.respostaEsperada || '';
          normalizada.palavrasChave = Array.isArray(q.palavrasChave)
            ? q.palavrasChave
            : (typeof q.palavrasChave === 'string'
                ? q.palavrasChave.split(',').map(s => s.trim()).filter(Boolean)
                : []);
          normalizada.pontuacaoMaxima = normalizada.valor;
          normalizada.linhasResposta = Number(q.linhasResposta) > 0
            ? Number(q.linhasResposta) : 8;
          // Garante que discursiva NÃO tenha opcoes/respostaCorreta
          normalizada.opcoes = undefined;
          normalizada.respostaCorreta = undefined;
        } else {
          normalizada.opcoes = Array.isArray(q.opcoes) ? q.opcoes : [];
          normalizada.respostaCorreta = Number.isInteger(q.respostaCorreta)
            ? q.respostaCorreta : 0;

          if (normalizada.opcoes.length < 2) {
            logger.warn(`⚠️ Questão MC ${i + 1} tem menos de 2 opções, ignorada`);
            continue;
          }
          if (normalizada.respostaCorreta < 0 ||
              normalizada.respostaCorreta >= normalizada.opcoes.length) {
            normalizada.respostaCorreta = 0;
          }
        }

        questoesNormalizadas.push(normalizada);
      }

      prova.questoes = questoesNormalizadas;
      prova.quantidadeQuestoes = questoesNormalizadas.length;

      // 🆕 Recalcula flag de discursiva
      prova.temDiscursivas = questoesNormalizadas.some(q => q.tipo === 'discursiva');

      logger.info(`📝 Prova ${provaId}: ${questoesNormalizadas.length} questões salvas (${questoesNormalizadas.filter(q => q.tipo === 'discursiva').length} discursiva(s))`);
    }

    // ===== OUTROS CAMPOS OPCIONAIS =====
    if (updates.tipoProva && ['simples', 'enem', 'adaptada'].includes(updates.tipoProva)) {
      prova.tipoProva = updates.tipoProva;
      if (updates.tipoProva === 'adaptada') {
        prova.adaptada = true;
        prova.alternativas = 3;
      }
    }
    if (updates.periodo && ['1', '2', '3', '4'].includes(updates.periodo)) {
      prova.periodo = updates.periodo;
    }
    if (updates.dificuldade && ['facil', 'media', 'dificil'].includes(updates.dificuldade)) {
      prova.dificuldade = updates.dificuldade;
    }

    await prova.save();

    res.json({
      success: true,
      message: 'Prova atualizada com sucesso!',
      prova: {
        id: prova._id,
        titulo: prova.titulo,
        dataLimite: prova.dataLimite,
        horarioInicio: prova.horarioInicio,
        horarioTermino: prova.horarioTermino,
        quantidadeQuestoes: prova.questoes.length,
        temDiscursivas: prova.temDiscursivas,
        totalDiscursivas: prova.questoes.filter(q => q.tipo === 'discursiva').length
      }
    });

  } catch (error) {
    logger.error('❌ Erro ao editar prova:', error);
    res.status(500).json({
      success: false,
      error: 'Erro interno ao editar prova: ' + error.message
    });
  }
});

router.get('/provas', authenticateTokenLocal, isSuperAdmin, async (req, res) => {
  try {
    const { status, dificuldade, periodo, search, page = 1, limit = 20 } = req.query;

    let query = {};
    if (status && status !== 'todos') {
      if (status === 'ativa') query = { ...query, publicada: true, status: 'ativa', cancelada: false };
      else if (status === 'rascunho') query = { ...query, publicada: false };
      else if (status === 'cancelada') query = { ...query, cancelada: true };
      else if (status === 'concluida') query = { ...query, publicada: true, dataLimite: { $lt: new Date() } };
    }

    if (dificuldade && dificuldade !== 'todas') query.dificuldade = dificuldade;
    if (periodo && periodo !== 'todos') query.periodo = periodo;

    if (search) {
      query.$or = [
        { titulo: { $regex: search, $options: 'i' } },
        { conteudo: { $regex: search, $options: 'i' } }
      ];
    }

    const skip = (parseInt(page) - 1) * parseInt(limit);

    const [provas, total] = await Promise.all([
      Prova.find(query)
        .populate('userId', 'nome email')
        .populate('turmaId', 'nome disciplina')
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(parseInt(limit))
        .lean(),
      Prova.countDocuments(query)
    ]);

    const provasComInfo = await Promise.all(provas.map(async (prova) => {
      const [resultados, provasRealizadas] = await Promise.all([
        Resultado.countDocuments({ provaId: prova._id }),
        ProvaRealizada.countDocuments({ provaId: prova._id })
      ]);

      return {
        id: prova._id,
        titulo: prova.titulo,
        conteudo: prova.conteudo,
        tipoProva: prova.tipoProva,
        adaptada: prova.adaptada,
        periodo: prova.periodo,
        quantidadeQuestoes: prova.questoes?.length || 0,
        dificuldade: prova.dificuldade,
        dataCriacao: prova.createdAt,
        dataLimite: prova.dataLimite,
        publicada: prova.publicada,
        cancelada: prova.cancelada,
        status: prova.status,
        codigo: prova.codigo,
        professor: prova.userId ? { id: prova.userId._id, nome: prova.userId.nome } : null,
        turma: prova.turmaId ? { id: prova.turmaId._id, nome: prova.turmaId.nome } : null,
        totalParticipantes: resultados + provasRealizadas,
        alunosRealizaram: resultados + provasRealizadas,
        mediaNotas: 0
      };
    }));

    res.json({
      success: true,
      provas: provasComInfo,
      pagination: {
        total,
        page: parseInt(page),
        limit: parseInt(limit),
        pages: Math.ceil(total / parseInt(limit))
      }
    });

  } catch (error) {
    logger.error('❌ Erro ao listar provas (admin):', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

// ============================================================================
// RESULTADOS
// ============================================================================

// ============================================================================
// 🆕 DISCURSIVAS: Buscar discursivas de um aluno específico em uma prova
// GET /api/admin/resultados/:provaId/aluno/:alunoId/discursivas
// ============================================================================
router.get(
  '/resultados/:provaId/aluno/:alunoId/discursivas',
  authenticateTokenLocal,
  isSuperAdmin,
  async (req, res) => {
    try {
      const { provaId, alunoId } = req.params;
      logger.info(`📝 Admin ${req.userId} buscando discursivas - prova=${provaId} aluno=${alunoId}`);

      if (!mongoose.Types.ObjectId.isValid(provaId) || !mongoose.Types.ObjectId.isValid(alunoId)) {
        return res.status(400).json({ success: false, error: 'IDs inválidos' });
      }

      const prova = await Prova.findById(provaId).lean();
      if (!prova) {
        return res.status(404).json({ success: false, error: 'Prova não encontrada' });
      }

      // Tenta ProvaRealizada primeiro (fonte da correção no fluxo do professor)
      let resultado = await ProvaRealizada.findOne({ provaId, alunoId })
        .populate('alunoId', 'nome email matricula turma')
        .lean();

      let origem = 'ProvaRealizada';

      if (!resultado) {
        resultado = await Resultado.findOne({ provaId, userId: alunoId })
          .populate('userId', 'nome email matricula turma')
          .lean();
        origem = 'Resultado';
      }

      if (!resultado) {
        return res.status(404).json({
          success: false,
          error: 'Resultado não encontrado para este aluno nesta prova'
        });
      }

      const alunoObj = resultado.alunoId || resultado.userId || {};

      const respostasArr = Array.isArray(resultado.respostas)
        ? resultado.respostas
        : Object.values(resultado.respostas || {});

      const correcoes = resultado.correcoesDiscursivas || [];

      const discursivas = (prova.questoes || [])
        .map((q, idx) => ({ q, idx }))
        .filter(({ q }) => q && q.tipo === 'discursiva')
        .map(({ q, idx }) => {
          const respostaBruta = respostasArr[idx];
          const correcao = correcoes.find(c => Number(c.questaoIndex) === idx);

          const respostaTexto = typeof respostaBruta === 'string' ? respostaBruta : '';
          const temResposta = respostaTexto.trim().length > 0;
          const corrigida = correcao && typeof correcao.nota === 'number';

          return {
            questaoIndex: idx,
            questaoNumero: idx + 1,
            pergunta: q.pergunta || '',
            respostaEsperada: q.respostaEsperada || '',
            palavrasChave: q.palavrasChave || [],
            pontuacaoMaxima: valorDaQuestao(q),
            respostaTexto,
            temResposta,
            corrigida: !!corrigida,
            pontuacaoObtida: corrigida ? correcao.nota : null,
            observacaoProfessor: correcao?.observacao || ''
          };
        });

      const resultadoId = resultado._id;

      return res.json({
        success: true,
        origem,
        resultadoId,
        provaId: prova._id,
        provaTitulo: prova.titulo || 'Prova',
        alunoId: alunoObj._id || alunoId,
        alunoNome: alunoObj.nome || resultado.alunoNome || 'Aluno',
        alunoEmail: alunoObj.email || '',
        alunoMatricula: alunoObj.matricula || '',
        alunoTurma: alunoObj.turma || resultado.alunoTurma || '',
        discursivas,
        totalDiscursivas: discursivas.length,
        pendentes: discursivas.filter(d => d.temResposta && !d.corrigida).length,
        todasCorrigidas: discursivas.every(d => !d.temResposta || d.corrigida)
      });

    } catch (error) {
      logger.error('❌ Erro ao buscar discursivas:', error);
      res.status(500).json({
        success: false,
        error: 'Erro interno ao buscar discursivas',
        detalhes: process.env.NODE_ENV !== 'production' ? error.message : undefined
      });
    }
  }
);

router.get('/resultados/:id/cancelamento', authenticateTokenLocal, isSuperAdmin, async (req, res) => {
  try {
    const { id } = req.params;
    logger.info(`🔍 Admin ${req.userId} buscando detalhes de cancelamento para ID: ${id}`);

    let registro = await Resultado.findById(id)
      .populate('userId', 'nome email')
      .populate('provaId', 'titulo conteudo dataLimite userId')
      .lean();

    let tipo = 'resultado';

    if (!registro) {
      registro = await ProvaRealizada.findById(id)
        .populate('alunoId', 'nome email matricula')
        .populate('provaId', 'titulo conteudo dataLimite userId')
        .lean();
      tipo = 'prova_realizada';
    }

    if (!registro) {
      return res.status(404).json({ success: false, error: 'Registro não encontrado' });
    }

    const isCancelada = registro.cancelada === true ||
      registro.status === 'cancelada' ||
      (registro.nota === 0 && registro.status === 'pendente');

    if (!isCancelada) {
      return res.status(400).json({ success: false, error: 'Este registro não é um cancelamento' });
    }

    const motivo = registro.motivoCancelamento || '';
    const motivoLower = motivo.toLowerCase();

    let tipoCancelamento = 'prazo';
    let icone = 'clock';
    let cor = '#f59e0b';
    let titulo = 'CANCELADA - PRAZO EXPIRADO';

    const palavrasViolacao = [
      'violação', 'violacao', 'violou', 'viola', 'multiplas', 'múltiplas',
      'regras', 'monitoramento', 'trapaça', 'trapaca', 'fraude',
      'atalho', 'shortcut', 'f5', 'refresh', 'recarregar'
    ];

    const isViolacao = palavrasViolacao.some(palavra => motivoLower.includes(palavra)) ||
      registro.flagViolacao === true ||
      (registro.estatisticasCancelamento && registro.estatisticasCancelamento.avisos > 0);

    if (isViolacao) {
      tipoCancelamento = 'violacao';
      icone = 'user-slash';
      cor = '#dc2626';
      titulo = 'CANCELADA - VIOLAÇÃO DAS REGRAS';
    }

    let professor = null;
    if (registro.provaId && registro.provaId.userId) {
      professor = await User.findById(registro.provaId.userId).select('nome email').lean();
    }

    const aluno = tipo === 'resultado' ? registro.userId : registro.alunoId;

    res.json({
      success: true,
      tipoCancelamento,
      titulo,
      icone,
      cor,
      prova: {
        id: registro.provaId?._id,
        titulo: registro.provaId?.titulo || 'Prova não identificada',
        conteudo: registro.provaId?.conteudo || '',
        dataLimite: registro.provaId?.dataLimite
      },
      aluno: {
        id: aluno?._id,
        nome: aluno?.nome || 'Aluno não identificado',
        email: aluno?.email || '',
        matricula: aluno?.matricula || ''
      },
      cancelamento: {
        data: registro.dataRealizacao || registro.createdAt,
        motivo: registro.motivoCancelamento || 'Motivo não especificado',
        nota: registro.nota || 0,
        tempoGasto: registro.tempoGasto || 0,
        flagViolacao: registro.flagViolacao || false
      },
      estatisticas: registro.estatisticasCancelamento || {
        avisos: 0,
        tentativasAtalho: 0,
        capturasTela: 0,
        tempoFora: 0,
        timestamp: registro.createdAt
      },
      professor: professor ? { nome: professor.nome, email: professor.email } : null,
      tipo,
      timestamp: new Date().toISOString()
    });

  } catch (error) {
    logger.error('❌ Erro ao buscar detalhes de cancelamento:', error);
    res.status(500).json({ success: false, error: 'Erro interno: ' + error.message });
  }
});

router.post('/resultados/salvar', authenticateTokenLocal, isSuperAdmin, async (req, res) => {
  try {
    const { provaId, alunoId, nota, acertos, total, porcentagem, respostas, notaLiberada } = req.body;

    logger.info(`📝 Admin ${req.userId} salvando resultado para prova ${provaId}, aluno ${alunoId}`);

    let resultado = await Resultado.findOne({ provaId, userId: alunoId });

    if (resultado) {
      resultado.nota = nota;
      resultado.acertos = acertos;
      resultado.total = total;
      resultado.porcentagem = porcentagem;
      resultado.respostas = respostas;
      resultado.notaLiberada = notaLiberada !== false;
      resultado.updatedAt = new Date();
      await resultado.save();
      logger.info(`✅ Resultado ${resultado._id} atualizado`);
    } else {
      const aluno = await User.findById(alunoId).select('nome');

      resultado = new Resultado({
        userId: alunoId,
        provaId,
        alunoNome: aluno ? aluno.nome : 'Aluno',
        respostas: respostas || [],
        nota,
        acertos,
        total,
        porcentagem,
        notaLiberada: notaLiberada !== false,
        dataCriacao: new Date()
      });

      await resultado.save();
      logger.info(`✅ Novo resultado ${resultado._id} criado`);
    }

    let provaRealizada = await ProvaRealizada.findOne({ provaId, alunoId });

    if (provaRealizada) {
      provaRealizada.nota = nota;
      provaRealizada.notaLiberada = notaLiberada !== false;
      provaRealizada.status = 'corrigida';
      await provaRealizada.save();
    }

    const prova = await Prova.findById(provaId);
    if (prova) {
      const todosResultados = await Resultado.find({ provaId, notaLiberada: true });
      const somaNotas = todosResultados.reduce((acc, r) => acc + (r.nota || 0), 0);
      prova.mediaNotas = todosResultados.length > 0 ? somaNotas / todosResultados.length : 0;
      await prova.save();
    }

    res.json({
      success: true,
      message: 'Resultado salvo com sucesso!',
      resultado: {
        id: resultado._id,
        nota: resultado.nota,
        acertos: resultado.acertos
      }
    });

  } catch (error) {
    logger.error('❌ Erro ao salvar resultado:', error);
    res.status(500).json({ success: false, error: 'Erro ao salvar resultado: ' + error.message });
  }
});

router.put('/resultados/:id', authenticateTokenLocal, isSuperAdmin, async (req, res) => {
  try {
    const { id } = req.params;
    const { nota, acertos, total, tempoGasto, observacoes, notaLiberada } = req.body;

    logger.info(`📝 Admin ${req.userId} atualizando resultado ${id}`);

    const acertosCalculados = Math.round((nota / 10) * total);

    let acertosFinais = acertosCalculados;

    // 🔥 Respeita os acertos informados (se válidos): a nota pode incluir discursivas/pesos,
    // então não dá para derivar os acertos só da nota.
    const acertosInformados = Number(acertos);
    if (Number.isInteger(acertosInformados) && acertosInformados >= 0 && acertosInformados <= Number(total)) {
      acertosFinais = acertosInformados;
    } else {
      logger.warn(`⚠️ Acertos inválidos (${acertos}). Usando valor calculado: ${acertosCalculados}.`);
    }

    const admin = await User.findById(req.userId).select('nome email');

    let resultado = await Resultado.findById(id);
    let tipoAcao = 'editada';

    if (resultado) {
      if (!resultado.notaLiberada && notaLiberada) tipoAcao = 'liberada';

      resultado.nota = nota;
      resultado.acertos = acertosFinais;
      resultado.total = total;
      resultado.tempoGasto = tempoGasto;
      resultado.observacoes = observacoes;
      resultado.notaLiberada = notaLiberada !== false;
      resultado.porcentagem = total > 0 ? ((acertosFinais / total) * 100).toFixed(1) : '0.0';

      await resultado.save();

      const aluno = await User.findById(resultado.userId).select('nome email');
      const prova = await Prova.findById(resultado.provaId).select('titulo userId');

      if (prova && prova.userId) {
        const professor = await User.findById(prova.userId).select('nome email');

        const NotificationService = require('../services/notification-service');
        const notificationService = new NotificationService();

        if (aluno) {
          await notificationService.notificarAlunoResultado(aluno, prova, resultado, admin, tipoAcao);
        }

        if (professor && professor._id.toString() !== admin._id.toString()) {
          await notificationService.notificarProfessorResultado(professor, aluno, prova, resultado, admin, tipoAcao);
        }
      }

      return res.json({
        success: true,
        message: tipoAcao === 'liberada'
          ? '✅ Resultado liberado e notificações enviadas!'
          : '✅ Resultado atualizado e notificações enviadas!',
        resultado: {
          id: resultado._id,
          nota: resultado.nota,
          acertos: resultado.acertos,
          total: resultado.total,
          porcentagem: resultado.porcentagem
        }
      });
    }

    const provaRealizada = await ProvaRealizada.findById(id);

    if (provaRealizada) {
      const acertosCalculados = Math.round((nota / 10) * total);
      const acertosInf = Number(acertos);
      const acertosPR = (Number.isInteger(acertosInf) && acertosInf >= 0 && acertosInf <= Number(total))
        ? acertosInf
        : acertosCalculados;

      // 🔥 Registro de prova impressa: a nota editada é a MANUAL (a exibida), não a automática
      if (provaRealizada.notaManual !== null && provaRealizada.notaManual !== undefined) {
        provaRealizada.notaManual = nota;
      } else {
        provaRealizada.nota = nota;
      }
      provaRealizada.acertos = acertosPR;
      provaRealizada.total = total;
      provaRealizada.tempoGasto = tempoGasto;
      provaRealizada.observacoes = observacoes;
      provaRealizada.notaLiberada = notaLiberada !== false;
      provaRealizada.status = 'corrigida';

      await provaRealizada.save();

      return res.json({
        success: true,
        message: 'Resultado atualizado com sucesso!',
        resultado: {
          id: provaRealizada._id,
          nota: provaRealizada.nota,
          acertos: provaRealizada.acertos,
          total: provaRealizada.total
        }
      });
    }

    return res.status(404).json({ success: false, error: 'Resultado não encontrado' });

  } catch (error) {
    logger.error('❌ Erro ao atualizar resultado:', error);
    res.status(500).json({ success: false, error: 'Erro interno ao atualizar resultado: ' + error.message });
  }
});

// ============================================================================
// 🆕 DISCURSIVAS: Salvar correções em lote
// PUT /api/admin/resultados/:resultadoId/discursivas
// body: { correcoes: [{ questaoIndex, nota, observacao }] }
// ============================================================================
router.put(
  '/resultados/:resultadoId/discursivas',
  authenticateTokenLocal,
  isSuperAdmin,
  async (req, res) => {
    try {
      const { resultadoId } = req.params;
      const { correcoes } = req.body;

      if (!Array.isArray(correcoes) || correcoes.length === 0) {
        return res.status(400).json({ success: false, error: 'Nenhuma correção enviada' });
      }
      if (!mongoose.Types.ObjectId.isValid(resultadoId)) {
        return res.status(400).json({ success: false, error: 'resultadoId inválido' });
      }

      // ============================================================
      // 1) Localiza o documento (tenta ProvaRealizada, depois Resultado)
      // ============================================================
      let doc = await ProvaRealizada.findById(resultadoId);
      let origem = 'ProvaRealizada';
      let campoAluno = 'alunoId';

      if (!doc) {
        doc = await Resultado.findById(resultadoId);
        origem = 'Resultado';
        campoAluno = 'userId';
      }
      if (!doc) {
        return res.status(404).json({ success: false, error: 'Resultado não encontrado' });
      }

      const prova = await Prova.findById(doc.provaId);
      if (!prova) {
        return res.status(404).json({ success: false, error: 'Prova não encontrada' });
      }

      const alunoRef = doc[campoAluno];
      logger.info(`📝 [PUT discursivas] origem=${origem} docId=${doc._id} aluno=${alunoRef} prova=${doc.provaId} correcoes=${correcoes.length}`);

      // ============================================================
      // 2) Aplica as correções enviadas
      // ============================================================
      if (!Array.isArray(doc.correcoesDiscursivas)) doc.correcoesDiscursivas = [];

      let aplicadas = 0;
      let ignoradas = 0;

      for (const c of correcoes) {
        const idx = Number(c.questaoIndex);
        const q = prova.questoes[idx];

        if (!q || q.tipo !== 'discursiva') {
          ignoradas++;
          logger.warn(`⚠️ Questão ${idx} ignorada (não é discursiva ou não existe)`);
          continue;
        }

        const max = valorDaQuestao(q);
        const notaAjustada = Math.min(Math.max(Number(c.nota) || 0, 0), max);

        // Remove correção antiga do mesmo índice e adiciona a nova
        doc.correcoesDiscursivas = doc.correcoesDiscursivas.filter(
          x => Number(x.questaoIndex) !== idx
        );
        doc.correcoesDiscursivas.push({
          questaoIndex: idx,
          nota: notaAjustada,
          observacao: c.observacao || '',
          professorId: req.userId,
          corrigidaEm: new Date()
        });
        aplicadas++;
      }

      logger.info(`📝 Correções aplicadas: ${aplicadas} | ignoradas: ${ignoradas}`);

      // ============================================================
      // 🔥 3) Recalcula a nota final (MC + discursivas)
      // ============================================================

      // Helper: normaliza resposta (letra "A" | índice 0 | string "0" | null)
      // Retorna índice numérico (0-25) ou null se inválido
      const normalizarResposta = (valor) => {
        if (valor === null || valor === undefined || valor === '') return null;

        if (typeof valor === 'number') {
          return Number.isInteger(valor) && valor >= 0 ? valor : null;
        }

        const str = String(valor).trim();
        if (str === '') return null;

        // Letra única A-Z → índice (A=0, B=1, ...)
        if (/^[A-Za-z]$/.test(str)) {
          return str.toUpperCase().charCodeAt(0) - 65;
        }

        // Número em string
        if (/^\d+$/.test(str)) {
          return parseInt(str, 10);
        }

        return null;
      };

      const questoes = prova.questoes || [];
      const totalQ = questoes.length;
      const respostasArr = Array.isArray(doc.respostas)
        ? doc.respostas
        : Object.values(doc.respostas || {});

      const pesoTotal = questoes.reduce((soma, q) => soma + valorDaQuestao(q), 0) || 1;

      let somaPontos = 0;
      let acertosMC = 0;
      let totalMC = 0;
      const debugMC = [];

      questoes.forEach((q, idx) => {
        const isDisc = q.tipo === 'discursiva';

        if (isDisc) {
          // Discursiva: soma proporcional à nota atribuída
          const corr = doc.correcoesDiscursivas.find(
            c => Number(c.questaoIndex) === idx
          );
          if (corr) {
            const max = valorDaQuestao(q);
            const nota = Math.min(Math.max(Number(corr.nota) || 0, 0), max);
            somaPontos += nota; // max == valor da questão
            debugMC.push({
              idx,
              tipo: 'discursiva',
              nota,
              max,
              soma: nota
            });
          }
          return;
        }

        // Múltipla escolha
        totalMC++;
        const respostaAluno = normalizarResposta(respostasArr[idx]);
        const respostaCorreta = normalizarResposta(q.respostaCorreta);

        const acertou =
          respostaAluno !== null &&
          respostaCorreta !== null &&
          respostaAluno === respostaCorreta;

        if (acertou) {
          somaPontos += valorDaQuestao(q);
          acertosMC++;
        }

        debugMC.push({
          idx,
          tipo: 'multipla_escolha',
          respostaAlunoBruta: respostasArr[idx],
          respostaCorretaBruta: q.respostaCorreta,
          respostaAlunoNorm: respostaAluno,
          respostaCorretaNorm: respostaCorreta,
          acertou,
          soma: acertou ? valorDaQuestao(q) : 0
        });
      });

      logger.info(`📊 [Recálculo] MC: ${acertosMC}/${totalMC} acertos | Peso total: ${pesoTotal} | Soma: ${somaPontos.toFixed(4)}`);
      logger.info(`📊 [Recálculo] Detalhes por questão:`, JSON.stringify(debugMC, null, 2));

      doc.nota = Math.min(10, Math.max(0, Number(((somaPontos / pesoTotal) * 10).toFixed(2))));
      doc.acertos = acertosMC;
      doc.total = totalQ;

      // ============================================================
      // 4) Atualiza flags de discursivas
      // ============================================================
      const questoesDisc = questoes
        .map((q, i) => ({ q, i }))
        .filter(x => x.q.tipo === 'discursiva');

      const totalDisc = questoesDisc.length;
      const corrigidas = questoesDisc.filter(x =>
        doc.correcoesDiscursivas.some(c => Number(c.questaoIndex) === x.i)
      ).length;

      doc.temDiscursivas = totalDisc > 0;
      doc.discursivasTotal = totalDisc;
      doc.discursivasCorrigidas = corrigidas;
      doc.completa = corrigidas >= totalDisc;

      doc.status = doc.completa ? 'corrigida' : 'aguardando_correcao';

      // ============================================================
      // 5) Atualiza resultadoDetalhado NO PRÓPRIO documento
      // ============================================================
      const montarResultadoDetalhadoAtualizado = (detArr, correcoesArr) => {
        if (!Array.isArray(detArr) || detArr.length === 0) return detArr;
        return detArr.map((d, idx) => {
          if (d.tipo !== 'discursiva') return d;
          const corr = (correcoesArr || []).find(c => Number(c.questaoIndex) === idx);
          const obj = d.toObject ? d.toObject() : { ...d };
          if (corr) {
            return {
              ...obj,
              pontuacaoObtida: corr.nota,
              corrigida: true,
              corrigidaPor: corr.professorId,
              corrigidaEm: corr.corrigidaEm,
              observacaoProfessor: corr.observacao || ''
            };
          }
          return obj;
        });
      };

      if (Array.isArray(doc.resultadoDetalhado) && doc.resultadoDetalhado.length > 0) {
        doc.resultadoDetalhado = montarResultadoDetalhadoAtualizado(
          doc.resultadoDetalhado,
          doc.correcoesDiscursivas
        );
      }

      // ============================================================
      // 6) Libera automaticamente quando todas as discursivas foram corrigidas
      // ============================================================
      if (doc.completa && !doc.notaLiberada) {
        doc.notaLiberada = true;
        logger.info('📢 Nota liberada automaticamente após correção completa');
      }

      await doc.save();

      logger.info(
        `✅ Doc principal salvo (${origem}): ` +
        `nota=${doc.nota} acertos=${doc.acertos}/${doc.total} status=${doc.status} ` +
        `disc=${corrigidas}/${totalDisc} liberada=${doc.notaLiberada} ` +
        `correcoesArray=${doc.correcoesDiscursivas.length}`
      );

      // ============================================================
      // 7) SINCRONIZA a outra coleção (bidirecional)
      // ============================================================
      try {
        const montarCorrecoesParaEspelho = (correcoesArr) =>
          (correcoesArr || []).map(c => ({
            questaoIndex: c.questaoIndex,
            nota: c.nota,
            observacao: c.observacao || '',
            professorId: c.professorId,
            corrigidaEm: c.corrigidaEm
          }));

        if (origem === 'Resultado') {
          // Salvou em Resultado → espelha em ProvaRealizada
          const pr = await ProvaRealizada.findOne({
            provaId: doc.provaId,
            alunoId: doc.userId
          });

          if (pr) {
            pr.nota = doc.nota;
            pr.acertos = doc.acertos;
            pr.total = doc.total;
            pr.tempoGasto = doc.tempoGasto || pr.tempoGasto;
            pr.temDiscursivas = doc.temDiscursivas;
            pr.discursivasTotal = doc.discursivasTotal;
            pr.discursivasCorrigidas = doc.discursivasCorrigidas;
            pr.completa = doc.completa;
            pr.status = doc.status === 'corrigida' ? 'corrigida' : 'aguardando_correcao';
            pr.notaLiberada = doc.notaLiberada;

            pr.correcoesDiscursivas = montarCorrecoesParaEspelho(doc.correcoesDiscursivas);
            pr.resultadoDetalhado = montarResultadoDetalhadoAtualizado(
              pr.resultadoDetalhado,
              doc.correcoesDiscursivas
            );

            await pr.save();
            logger.info(
              `🔁 ProvaRealizada sincronizada: nota=${pr.nota} acertos=${pr.acertos}/${pr.total} ` +
              `correcoes=${pr.correcoesDiscursivas.length} ` +
              `detCorrigidas=${(pr.resultadoDetalhado || []).filter(d => d.corrigida).length}`
            );
          } else {
            logger.warn(
              `⚠️ ProvaRealizada não encontrada para sincronizar ` +
              `(prova=${doc.provaId}, aluno=${doc.userId})`
            );
          }
        } else if (origem === 'ProvaRealizada') {
          // Salvou em ProvaRealizada → espelha em Resultado
          const r = await Resultado.findOne({
            provaId: doc.provaId,
            userId: doc.alunoId
          });

          if (r) {
            r.nota = doc.nota;
            r.acertos = doc.acertos;
            r.total = doc.total;
            r.tempoGasto = doc.tempoGasto || r.tempoGasto;
            r.temDiscursivas = doc.temDiscursivas;
            r.discursivasTotal = doc.discursivasTotal;
            r.discursivasCorrigidas = doc.discursivasCorrigidas;
            r.completa = doc.completa;
            r.status = doc.status === 'corrigida' ? 'corrigida' : 'aguardando_correcao';
            r.notaLiberada = doc.notaLiberada;

            r.correcoesDiscursivas = montarCorrecoesParaEspelho(doc.correcoesDiscursivas);
            r.resultadoDetalhado = montarResultadoDetalhadoAtualizado(
              r.resultadoDetalhado,
              doc.correcoesDiscursivas
            );

            await r.save();
            logger.info(
              `🔁 Resultado sincronizado: nota=${r.nota} acertos=${r.acertos}/${r.total} ` +
              `correcoes=${r.correcoesDiscursivas.length} ` +
              `detCorrigidas=${(r.resultadoDetalhado || []).filter(d => d.corrigida).length}`
            );
          } else {
            logger.warn(
              `⚠️ Resultado não encontrado para sincronizar ` +
              `(prova=${doc.provaId}, aluno=${doc.alunoId})`
            );
          }
        }
      } catch (syncErr) {
        logger.error('⚠️ Erro ao sincronizar a outra coleção:', syncErr.message);
        logger.error('   Stack:', syncErr.stack);
      }

      // ============================================================
      // 8) Resposta
      // ============================================================
      const statusAprovacao = doc.nota >= 7 ? 'aprovado' : 'reprovado';

      return res.json({
        success: true,
        message: 'Correções salvas com sucesso!',
        origem,
        resultadoId: doc._id,
        notaFinal: doc.nota,
        status: doc.status,
        statusAprovacao,
        completa: doc.completa,
        notaLiberada: doc.notaLiberada,
        discursivasCorrigidas: corrigidas,
        totalDiscursivas: totalDisc,
        acertos: doc.acertos,
        total: doc.total,
        correcoesAplicadas: aplicadas,
        correcoesIgnoradas: ignoradas,
        // 🔥 Debug: retorna o detalhamento para o front conferir
        _debug: {
          pesoTotal,
          somaPontos: Number(somaPontos.toFixed(4)),
          detalhesMC: debugMC
        }
      });

    } catch (error) {
      logger.error('❌ Erro ao salvar correções:', error);
      logger.error('   Stack:', error.stack);
      res.status(500).json({
        success: false,
        error: 'Erro interno ao salvar correções',
        detalhes: process.env.NODE_ENV !== 'production' ? error.message : undefined
      });
    }
  }
);

router.delete('/resultados/:id', authenticateTokenLocal, isSuperAdmin, async (req, res) => {
  try {
    const { id } = req.params;
    logger.info(`🗑️ Admin ${req.userId} excluindo resultado/registro ${id}`);

    let excluidos = {
      resultado: false,
      provaRealizada: false,
      resultadoId: null,
      provaRealizadaId: null
    };

    const resultado = await Resultado.findById(id);
    if (resultado) {
      const provaId = resultado.provaId;
      const userId = resultado.userId;

      await Resultado.findByIdAndDelete(id);
      excluidos.resultado = true;
      excluidos.resultadoId = id;

      if (userId && provaId) {
        const provaRealizada = await ProvaRealizada.findOne({ provaId, alunoId: userId });

        if (provaRealizada) {
          await ProvaRealizada.findByIdAndDelete(provaRealizada._id);
          excluidos.provaRealizada = true;
          excluidos.provaRealizadaId = provaRealizada._id;
        }
      }
    } else {
      const provaRealizada = await ProvaRealizada.findById(id);
      if (provaRealizada) {
        await ProvaRealizada.findByIdAndDelete(id);
        excluidos.provaRealizada = true;
        excluidos.provaRealizadaId = id;

        if (provaRealizada.alunoId && provaRealizada.provaId) {
          const resultado = await Resultado.findOne({
            provaId: provaRealizada.provaId,
            userId: provaRealizada.alunoId
          });

          if (resultado) {
            await Resultado.findByIdAndDelete(resultado._id);
            excluidos.resultado = true;
            excluidos.resultadoId = resultado._id;
          }
        }
      }
    }

    if (!excluidos.resultado && !excluidos.provaRealizada) {
      return res.status(404).json({ success: false, error: 'Registro não encontrado em nenhuma coleção' });
    }

    if (excluidos.resultadoId || excluidos.provaRealizadaId) {
      let provaId = null;

      if (excluidos.resultado) {
        const resultadoCompleto = await Resultado.findById(id);
        if (resultadoCompleto) provaId = resultadoCompleto.provaId;
      } else if (excluidos.provaRealizada) {
        const provaRealizadaCompleta = await ProvaRealizada.findById(id);
        if (provaRealizadaCompleta) provaId = provaRealizadaCompleta.provaId;
      }

      if (provaId) {
        const prova = await Prova.findById(provaId);
        if (prova) {
          const todosResultados = await Resultado.find({ provaId });
          const todasRealizadas = await ProvaRealizada.find({ provaId });

          const totalParticipantes = todosResultados.length + todasRealizadas.length;

          let somaNotas = 0;
          todosResultados.forEach(r => somaNotas += (r.nota || 0));
          todasRealizadas.forEach(r => somaNotas += (r.nota || 0));

          prova.mediaNotas = totalParticipantes > 0 ? somaNotas / totalParticipantes : 0;
          prova.totalParticipantes = totalParticipantes;

          await prova.save();
        }
      }
    }

    let mensagem = '';
    if (excluidos.resultado && excluidos.provaRealizada) mensagem = 'Resultado e ProvaRealizada excluídos permanentemente!';
    else if (excluidos.resultado) mensagem = 'Resultado excluído permanentemente!';
    else if (excluidos.provaRealizada) mensagem = 'ProvaRealizada excluída permanentemente!';

    res.json({ success: true, message: mensagem, detalhes: excluidos });

  } catch (error) {
    logger.error('❌ Erro ao excluir resultado:', error);
    res.status(500).json({ success: false, error: 'Erro interno ao excluir resultado: ' + error.message });
  }
});

router.get('/todos-resultados', authenticateTokenLocal, isSuperAdmin, async (req, res) => {
  try {
    logger.info('📊 Admin buscando todos os resultados (incluindo notas manuais)');

    const [resultados, provasRealizadas] = await Promise.all([
      Resultado.find()
        .populate('userId', 'nome email matricula turma')
        .populate('provaId', 'titulo')
        .sort({ createdAt: -1 })
        .lean(),
      ProvaRealizada.find()
        .populate('alunoId', 'nome email matricula turma')
        .populate('provaId', 'titulo')
        .sort({ dataRealizacao: -1 })
        .lean()
    ]);

    // 🆕 Questões das provas envolvidas (para montar as discursivas no detalhe)
    const provasQuestoesMap = new Map();
    try {
      const idsProvas = new Set();
      [...resultados, ...provasRealizadas].forEach(x => {
        const pid = x.provaId && (x.provaId._id || x.provaId);
        if (pid && mongoose.Types.ObjectId.isValid(String(pid))) idsProvas.add(String(pid));
      });
      if (Prova && idsProvas.size) {
        const provasQ = await Prova.find({ _id: { $in: [...idsProvas] } })
          .select('questoes userId turmaId')
          .populate('userId', 'nome')
          .populate('turmaId', 'nome disciplina')
          .lean();
        provasQ.forEach(p => provasQuestoesMap.set(String(p._id), p));
      }
    } catch (e) {
      logger.warn('⚠️ Não foi possível carregar questões das provas para discursivas:', e.message);
    }
    const provaDoDoc = (x) => provasQuestoesMap.get(String(x.provaId && (x.provaId._id || x.provaId)));

    const resultadosMap = new Map();
    const docsResultado = new Map(); // key → doc original (para remontar com nota manual)

    // 🆕 Anexa estrutura da prova + resumo da correção
    const completarEntrada = (entrada, prova) => {
      const estrutura = resumoDaProva(prova);
      entrada.estruturaProva = estrutura;
      entrada.professorId = prova?.userId?._id || '';
      entrada.professorNome = prova?.userId?.nome || '';
      entrada.disciplina = prova?.turmaId?.disciplina || '';
      entrada.resumoCorrecao = resumirCorrecao(entrada.resultadoDetalhado || [], estrutura);
      if (estrutura.totalQuestoes > 0 && !entrada.total) entrada.total = estrutura.totalQuestoes;
      return entrada;
    };

    resultados.forEach(r => {
      const dataStr = r.createdAt ? new Date(r.createdAt).toISOString().split('T')[0] : '';
      const key = `${r.userId?._id || r.userId}-${r.provaId?._id || r.provaId}-${dataStr}`;

      const isCancelada = r.cancelada === true ||
        r.status === 'cancelada' ||
        (r.motivoCancelamento && r.motivoCancelamento.length > 0);

      docsResultado.set(key, r);
      resultadosMap.set(key, {
        id: r._id,
        alunoId: r.userId?._id,
        alunoNome: r.alunoNome || r.userId?.nome || 'Aluno',
        alunoEmail: r.userId?.email || '',
        alunoMatricula: r.userId?.matricula || '',
        alunoTurma: r.userId?.turma || '',
        provaId: r.provaId?._id,
        provaTitulo: r.provaId?.titulo || 'Prova',
        dataRealizacao: r.createdAt,
        notaAutomatica: r.nota !== undefined ? parseFloat(r.nota) : null,
        notaAutomaticaLiberada: r.notaLiberada || false,
        notaManual: null,
        notaManualLiberada: false,
        notaManualObservacao: null,
        notaManualData: null,
        notaManualAtribuidaPor: null,
        resultadoDetalhadoManual: [],
        nota: r.nota !== undefined ? parseFloat(r.nota) : null,
        acertos: r.acertos || 0,
        total: r.total || 0,
        tempoGasto: r.tempoGasto || 0,
        status: r.status || (r.nota ? (r.nota >= 7 ? 'aprovado' : 'reprovado') : 'pendente'),
        notaLiberada: r.notaLiberada || false,
        cancelada: isCancelada,
        motivoCancelamento: r.motivoCancelamento,
        flagViolacao: r.flagViolacao || false,
        tipoNota: 'automatica',
        origem: 'resultado',
        resultadoDetalhado: montarDetalhadoComDiscursivas(r, provaDoDoc(r)),
        observacoes: r.observacoes || ''
      });
      completarEntrada(resultadosMap.get(key), provaDoDoc(r));
    });

    provasRealizadas.forEach(pr => {
      const dataStr = pr.dataRealizacao ? new Date(pr.dataRealizacao).toISOString().split('T')[0] : '';
      const key = `${pr.alunoId?._id || pr.alunoId}-${pr.provaId?._id || pr.provaId}-${dataStr}`;

      const isCancelada = pr.cancelada === true ||
        pr.status === 'cancelada' ||
        (pr.motivoCancelamento && pr.motivoCancelamento.length > 0);

      const temNotaManual = pr.notaManual !== null && pr.notaManual !== undefined;
      const temNotaAutomatica = pr.nota !== null && pr.nota !== undefined;

      let notaFinal = null;
      let notaLiberada = false;
      let tipoNota = 'automatica';
      let notaAutomatica = null;
      let notaManual = null;

      if (temNotaManual) {
        notaFinal = pr.notaManual;
        notaLiberada = true;
        tipoNota = 'manual';
        notaManual = pr.notaManual;
        notaAutomatica = pr.nota;
      } else if (temNotaAutomatica) {
        notaFinal = pr.nota;
        notaLiberada = pr.notaLiberada || false;
        tipoNota = 'automatica';
        notaAutomatica = pr.nota;
      }

      let status = 'pendente';
      if (isCancelada) status = 'cancelada';
      else if (notaFinal !== null) status = notaFinal >= 7 ? 'aprovado' : 'reprovado';

      if (!resultadosMap.has(key)) {
        resultadosMap.set(key, {
          id: pr._id,
          alunoId: pr.alunoId?._id,
          alunoNome: pr.alunoId?.nome || 'Aluno',
          alunoEmail: pr.alunoId?.email || '',
          alunoMatricula: pr.alunoId?.matricula || '',
          alunoTurma: pr.alunoId?.turma || '',
          provaId: pr.provaId?._id,
          provaTitulo: pr.provaId?.titulo || 'Prova',
          dataRealizacao: pr.dataRealizacao,
          notaAutomatica,
          notaAutomaticaLiberada: pr.notaLiberada || false,
          notaManual,
          notaManualLiberada: temNotaManual ? true : false,
          notaManualObservacao: pr.notaManualObservacao,
          notaManualData: pr.notaManualData,
          notaManualAtribuidaPor: pr.notaManualAtribuidaPor,
          resultadoDetalhadoManual: pr.resultadoDetalhadoManual || [],
          nota: notaFinal,
          acertos: pr.acertos || 0,
          total: pr.total || 0,
          tempoGasto: pr.tempoGasto || 0,
          status,
          notaLiberada,
          cancelada: isCancelada,
          motivoCancelamento: pr.motivoCancelamento,
          flagViolacao: pr.flagViolacao || false,
          tipoNota,
          origem: 'provaRealizada',
          resultadoDetalhado: montarDetalhadoComDiscursivas(
            pr, provaDoDoc(pr), temNotaManual ? pr.resultadoDetalhadoManual : null
          ),
          observacoes: pr.observacoes || ''
        });
        completarEntrada(resultadosMap.get(key), provaDoDoc(pr));
      } else {
        const existing = resultadosMap.get(key);
        if (temNotaManual && existing.tipoNota !== 'manual') {
          existing.notaManual = notaManual;
          existing.notaManualLiberada = true;
          existing.tipoNota = 'manual';
          existing.nota = notaFinal;
          existing.notaLiberada = true;
          existing.status = notaFinal >= 7 ? 'aprovado' : 'reprovado';
          existing.notaManualObservacao = pr.notaManualObservacao;
          existing.notaManualData = pr.notaManualData;
          existing.notaManualAtribuidaPor = pr.notaManualAtribuidaPor;
          existing.resultadoDetalhadoManual = pr.resultadoDetalhadoManual || [];
          // 🆕 Remonta o detalhe considerando o lançamento manual
          const base = docsResultado.get(key) || pr;
          existing.resultadoDetalhado = montarDetalhadoComDiscursivas(
            { ...base, correcoesDiscursivas: (pr.correcoesDiscursivas && pr.correcoesDiscursivas.length) ? pr.correcoesDiscursivas : base.correcoesDiscursivas },
            provaDoDoc(pr),
            pr.resultadoDetalhadoManual
          );
          completarEntrada(existing, provaDoDoc(pr));
          resultadosMap.set(key, existing);
        }
      }
    });

    const todosResultados = Array.from(resultadosMap.values());
    await require('../models/ProvaProgresso').anexar(todosResultados);

    const aprovados = todosResultados.filter(r => r.status === 'aprovado' && !r.cancelada).length;
    const reprovados = todosResultados.filter(r => r.status === 'reprovado' && !r.cancelada).length;
    const pendentes = todosResultados.filter(r => r.status === 'pendente' && !r.cancelada).length;
    const cancelados = todosResultados.filter(r => r.cancelada).length;
    const notasManuais = todosResultados.filter(r => r.tipoNota === 'manual').length;
    const notasAutomaticas = todosResultados.filter(r => r.tipoNota === 'automatica' && r.nota !== null).length;

    const notasValidas = todosResultados
      .filter(r => r.nota !== null && r.nota !== undefined && !r.cancelada)
      .map(r => r.nota);

    const mediaGeral = notasValidas.length > 0
      ? (notasValidas.reduce((a, b) => a + b, 0) / notasValidas.length).toFixed(2)
      : '0.00';

    const taxaAprovacao = notasValidas.length > 0
      ? ((aprovados / notasValidas.length) * 100).toFixed(1)
      : '0.0';

    res.json({
      success: true,
      resultados: todosResultados,
      total: todosResultados.length,
      estatisticas: {
        total: todosResultados.length,
        comNota: todosResultados.filter(r => r.nota !== null && r.nota !== undefined && !r.cancelada).length,
        semNota: todosResultados.filter(r => r.nota === null || r.nota === undefined).length,
        aprovados,
        reprovados,
        cancelados,
        pendentes,
        notasManuais,
        notasAutomaticas,
        mediaGeral,
        taxaAprovacao
      }
    });

  } catch (error) {
    logger.error('❌ Erro ao listar todos os resultados:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

// ============================================================================
// BACKUPS
// ============================================================================
// As rotas de backup/restauração/lixeira ficam em routes/backup-routes.js e a
// lógica em services/backup-service.js (backup completo em streaming, validação
// por checksum, restauração segura com snapshot automático, lixeira, agendador).
//
// Permissões (aplicadas dentro do próprio módulo):
//   admin + super_admin: listar, status, criar, validar
//   somente super_admin: restaurar, baixar, excluir, recuperar registro, lixeira
//   tokens temporários de 2FA nunca são aceitos.
//
// Rota de gatilho externo (sem JWT, protegida por BACKUP_CRON_TOKEN) para
// hospedagens que "dormem": POST /api/admin/backups/cron
const backupRoutes = require('./backup-routes');
router.post('/backups/cron', backupRoutes.rotaCron);
router.use('/backups', authenticateTokenLocal, backupRoutes.rotasAutenticadas);

// ============================================================================
// MONITORAMENTO
// ============================================================================

router.get('/monitoramento/violacoes', authenticateTokenLocal, isSuperAdmin, async (req, res) => {
  try {
    const { dias = 7 } = req.query;
    const dataLimite = new Date();
    dataLimite.setDate(dataLimite.getDate() - parseInt(dias));

    const provasCanceladas = await ProvaRealizada.find({
      status: 'cancelada',
      dataRealizacao: { $gte: dataLimite }
    })
      .populate('alunoId', 'nome email matricula')
      .populate('provaId', 'titulo turmaId')
      .sort({ dataRealizacao: -1 });

    const estatisticas = {
      total: provasCanceladas.length,
      porMotivo: provasCanceladas.reduce((acc, p) => {
        const motivo = p.flagViolacao ? 'violacao' : 'prazo';
        acc[motivo] = (acc[motivo] || 0) + 1;
        return acc;
      }, {}),
      porDia: provasCanceladas.reduce((acc, p) => {
        const dia = p.dataRealizacao.toISOString().split('T')[0];
        acc[dia] = (acc[dia] || 0) + 1;
        return acc;
      }, {})
    };

    res.json({ success: true, provasCanceladas, estatisticas });

  } catch (error) {
    logger.error('❌ Erro no monitoramento:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

// ============================================================================
// MATRÍCULAS AUTORIZADAS
// ============================================================================

router.get('/matriculas-autorizadas', authenticateTokenLocal, isSuperAdmin, async (req, res) => {
  try {
    const { busca } = req.query;

    let matriculas;
    if (busca) {
      matriculas = await matriculasManager.buscar(busca);
    } else {
      matriculas = await matriculasManager.listarAsync();
    }

    res.json({
      success: true,
      matriculas,
      total: matriculas.length,
      totalGeral: await matriculasManager.contar()
    });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

router.post('/matriculas-autorizadas', authenticateTokenLocal, isSuperAdmin, async (req, res) => {
  try {
    const { matricula, nome } = req.body;

    if (!matricula) {
      return res.status(400).json({ success: false, error: 'Matrícula é obrigatória' });
    }

    const matriculaStr = matricula.toString().replace(/\D/g, '');

    if (matriculaStr.length !== 6) {
      return res.status(400).json({ success: false, error: 'Matrícula inválida. Deve conter exatamente 6 dígitos.' });
    }

    if (!nome || nome.trim().length < 3) {
      return res.status(400).json({ success: false, error: 'Nome é obrigatório e deve ter pelo menos 3 caracteres' });
    }

    const resultado = await matriculasManager.adicionar(matriculaStr, nome.toUpperCase().trim(), req.userId);

    if (!resultado.success) {
      return res.status(400).json({ success: false, error: resultado.error });
    }

    logger.info(`✅ Admin ${req.userId} adicionou matrícula ${matriculaStr}`);

    res.json({
      success: true,
      message: 'Matrícula autorizada com sucesso!',
      matricula: resultado.matricula
    });

  } catch (error) {
    logger.error('❌ Erro:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

router.put('/matriculas-autorizadas/:matricula', authenticateTokenLocal, isSuperAdmin, async (req, res) => {
  try {
    const { matricula } = req.params;
    const { novaMatricula, nome } = req.body;

    if (!novaMatricula) {
      return res.status(400).json({ success: false, error: 'Nova matrícula é obrigatória' });
    }

    const novaMatriculaStr = novaMatricula.toString().replace(/\D/g, '');

    if (novaMatriculaStr.length !== 6) {
      return res.status(400).json({ success: false, error: 'Matrícula inválida. Deve conter exatamente 6 dígitos.' });
    }

    if (!nome || nome.trim().length < 3) {
      return res.status(400).json({ success: false, error: 'Nome é obrigatório' });
    }

    const resultado = await matriculasManager.editar(matricula, novaMatriculaStr, nome.toUpperCase().trim(), req.userId);

    if (!resultado.success) {
      return res.status(404).json({ success: false, error: resultado.error });
    }

    logger.info(`✅ Admin ${req.userId} editou matrícula ${matricula} → ${novaMatriculaStr}`);

    res.json({ success: true, message: 'Matrícula atualizada com sucesso!' });

  } catch (error) {
    logger.error('❌ Erro:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

router.delete('/matriculas-autorizadas/:matricula', authenticateTokenLocal, isSuperAdmin, async (req, res) => {
  try {
    const { matricula } = req.params;

    const resultado = await matriculasManager.excluir(matricula, req.userId);

    if (!resultado.success) {
      return res.status(404).json({ success: false, error: resultado.error });
    }

    logger.info(`✅ Admin ${req.userId} excluiu matrícula ${matricula}`);

    res.json({ success: true, message: 'Matrícula excluída com sucesso!' });

  } catch (error) {
    logger.error('❌ Erro:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

// ============================================================================
// PROFESSORES (GESTÃO)
// ============================================================================

router.get('/professores-cadastrados', authenticateTokenLocal, isSuperAdmin, async (req, res) => {
  try {
    const usuarios = await User.find({
      matricula: { $exists: true, $ne: null, $ne: '' }
    }).select('nome email matricula ativo createdAt role');

    const usuariosMap = {};
    usuarios.forEach(user => {
      if (user.matricula) {
        usuariosMap[user.matricula] = {
          id: user._id,
          nome: user.nome,
          email: user.email,
          ativo: user.ativo,
          role: user.role,
          createdAt: user.createdAt
        };
      }
    });

    const stats = {
      total: usuarios.length,
      professores: usuarios.filter(u => u.role === 'professor').length,
      admins: usuarios.filter(u => u.role === 'admin').length,
      superAdmins: usuarios.filter(u => u.role === 'super_admin').length,
      ativos: usuarios.filter(u => u.ativo === true).length,
      inativos: usuarios.filter(u => u.ativo === false).length
    };

    res.json({
      success: true,
      professores: usuarios,
      mapa: usuariosMap,
      total: usuarios.length,
      estatisticas: stats
    });

  } catch (error) {
    logger.error('❌ Erro ao buscar usuários com matrícula:', error);
    res.status(500).json({ success: false, error: 'Erro ao buscar usuários: ' + error.message });
  }
});

router.get('/professores', authenticateTokenLocal, isSuperAdmin, async (req, res) => {
  try {
    const { status, busca } = req.query;

    let query = { role: 'professor' };
    if (status === 'ativos') query.ativo = true;
    else if (status === 'inativos') query.ativo = false;

    if (busca) {
      query.$or = [
        { nome: { $regex: busca, $options: 'i' } },
        { email: { $regex: busca, $options: 'i' } },
        { matricula: { $regex: busca, $options: 'i' } }
      ];
    }

    const professores = await User.find(query)
      .select('nome email matricula eixo ativo createdAt ultimoAcesso')
      .sort({ nome: 1 });

    logger.info(`📋 Admin ${req.userId} listou ${professores.length} professores`);

    res.json({ success: true, professores, total: professores.length });

  } catch (error) {
    logger.error('❌ Erro ao listar professores:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

router.put('/professores/:id/toggle-status', authenticateTokenLocal, isSuperAdmin, async (req, res) => {
  try {
    const { id } = req.params;
    const { ativo } = req.body;

    logger.info(`🔄 Admin ${req.userId} alterando status do professor ${id} para ${ativo ? 'ATIVO' : 'INATIVO'}`);

    const professor = await User.findById(id);

    if (!professor) {
      return res.status(404).json({ success: false, error: 'Professor não encontrado' });
    }

    if (professor.role !== 'professor') {
      return res.status(400).json({ success: false, error: 'Este usuário não é um professor' });
    }

    if (['aguardando_email', 'aguardando_aprovacao'].includes(professor.statusCadastro)) {
      return res.status(400).json({ success: false, error: 'Cadastro pendente: aprove ou recuse em Usuários.' });
    }
    professor.ativo = ativo;
    await professor.save();

    res.json({
      success: true,
      message: `Professor ${ativo ? 'ativado' : 'inativado'} com sucesso!`,
      professor: { id: professor._id, nome: professor.nome, ativo: professor.ativo }
    });

  } catch (error) {
    logger.error('❌ Erro ao alterar status:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

router.delete('/professores/:id', authenticateTokenLocal, isSuperAdmin, async (req, res) => {
  try {
    const { id } = req.params;
    logger.info(`🗑️ Admin ${req.userId} tentando excluir professor ${id}`);

    const professor = await User.findById(id);

    if (!professor) {
      return res.status(404).json({ success: false, error: 'Professor não encontrado' });
    }

    if (professor.role !== 'professor') {
      return res.status(400).json({ success: false, error: 'Este usuário não é um professor' });
    }

    const [provas, turmas] = await Promise.all([
      Prova.countDocuments({ userId: id }),
      Turma.countDocuments({ professorId: id })
    ]);

    if (provas > 0 || turmas > 0) {
      return res.status(400).json({
        success: false,
        error: 'Este professor possui provas ou turmas associadas',
        detalhes: { provas, turmas },
        sugestao: 'Inative o professor em vez de excluí-lo'
      });
    }

    await User.findByIdAndDelete(id);
    logger.info(`✅ Professor ${professor.nome} excluído permanentemente`);

    res.json({ success: true, message: 'Professor excluído permanentemente!' });

  } catch (error) {
    logger.error('❌ Erro ao excluir professor:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

router.put('/professores/:id/reativar', authenticateTokenLocal, isSuperAdmin, async (req, res) => {
  try {
    const { id } = req.params;
    logger.info(`🔄 Admin ${req.userId} reativando professor ${id}`);

    const professor = await User.findById(id);

    if (!professor) {
      return res.status(404).json({ success: false, error: 'Professor não encontrado' });
    }

    professor.ativo = true;
    await professor.save();

    res.json({
      success: true,
      message: 'Professor reativado com sucesso!',
      professor: { id: professor._id, nome: professor.nome, ativo: true }
    });

  } catch (error) {
    logger.error('❌ Erro ao reativar professor:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

// ============================================================================
// CONFIGURAÇÕES
// ============================================================================

router.get('/configuracoes', authenticateTokenLocal, isSuperAdmin, async (req, res) => {
  try {
    logger.info('📋 Admin buscando configurações do sistema');

    const configPadrao = {
      aparencia: {
        corPrimaria: '#667eea', corSecundaria: '#764ba2', modoEscuro: false, tema: 'padrao',
        animacoes: true, arredondamento: true, logoUrl: '', faviconUrl: ''
      },
      sistema: {
        nome: 'EducaPleno', versao: '1.0.0', ambiente: process.env.NODE_ENV || 'development',
        urlBase: process.env.BASE_URL || `http://localhost:${process.env.PORT || 3000}`,
        modoManutencao: false, modoDebug: process.env.NODE_ENV !== 'production',
        timeoutSessao: 60, manutencaoMensagem: 'Sistema em manutenção. Volte mais tarde.'
      },
      seguranca: {
        jwtExpiracao: process.env.JWT_EXPIRES_IN || '24h', tentativasLogin: 5,
        bloqueioTempo: 15, doisFatores: false, exigirFaceIdProvas: false,
        permitirMultiplosLogins: true,
        senha: {
          forcarTrocaInicial: true, tamanhoMinimo: 6, expiracaoDias: 90,
          exigirMaiuscula: false, exigirNumero: false, exigirEspecial: false
        }
      },
      provas: {
        tempoMaximo: 240, tempoMinimo: 10, tempoAdicionalAcessibilidade: true,
        tempoAdicionalPercent: 50, questoesMinimas: 5, questoesMaximas: 50,
        correcaoAutomatica: true, liberacaoAutomatica: false, permitirRevisao: true,
        mostrarGabarito: false, permitirCancelamento: true,
        notificarProfessorCancelamento: true, habilitarEnvioProva: true
      },
      notificacoes: {
        email: true, sistema: true, push: false, whatsapp: false,
        lembreteProva: 24, lembreteCorrecao: true, notificarResultado: true,
        notificarCancelamento: true
      },
      email: {
        servico: process.env.EMAIL_SERVICE || 'brevo', host: process.env.EMAIL_HOST || 'smtp-relay.brevo.com',
        porta: parseInt(process.env.EMAIL_PORT) || 587, seguranca: process.env.EMAIL_SECURITY || 'tls',
        usuario: process.env.EMAIL_USER || '', senha: process.env.EMAIL_PASS ? '********' : '',
        remetente: process.env.EMAIL_FROM || 'naoresponder@iemasaoluiscentro.net',
        nomeRemetente: process.env.EMAIL_FROM_NAME || 'EducaPleno',
        notificacoes: true, lembretes: true, resultados: true
      },
      logs: {
        nivel: process.env.LOG_LEVEL || 'info', retencaoDias: 30, console: true,
        arquivo: true, auditoria: true, nivelAuditoria: 'medio'
      },
      backups: {
        automatico: true, frequencia: 'daily', horario: '03:00', manterPor: 30,
        local: 'local', maxBackups: 50, incluirArquivos: true, compactar: true,
        ultimoBackup: null, espacoUtilizado: '0 MB'
      },
      desempenho: {
        cacheTempo: 300, paginacaoPadrao: 20, maxResultados: 1000,
        compressaoRespostas: true, timeoutRequisicao: 30, limiteArquivo: 10
      },
      api: {
        rateLimit: 100, versao: 'v1', documentacao: true,
        chaveObrigatoria: false, cors: true, dominiosPermitidos: ['localhost']
      }
    };

    let configuracoes = [];
    try {
      configuracoes = await Config.find().lean();
    } catch (dbError) {
      return res.json({ success: true, configuracoes: configPadrao, origem: 'padrao' });
    }

    if (!configuracoes || configuracoes.length === 0) {
      return res.json({ success: true, configuracoes: configPadrao, origem: 'padrao' });
    }

    const configObj = JSON.parse(JSON.stringify(configPadrao));
    const camposEncontrados = new Set();

    configuracoes.forEach(c => {
      if (!c || !c.chave) return;

      try {
        const parts = c.chave.split('.');
        let target = configObj;

        for (let i = 0; i < parts.length - 1; i++) {
          if (!target[parts[i]]) target[parts[i]] = {};
          target = target[parts[i]];
        }

        const lastKey = parts[parts.length - 1];
        target[lastKey] = c.valor;
        camposEncontrados.add(c.chave);
      } catch (pathError) {
        logger.warn(`⚠️ Erro ao processar chave ${c.chave}:`, pathError.message);
      }
    });

    const faceIdDoc = await Config.findOne({ chave: 'seguranca.exigirFaceIdProvas' }).lean();
    if (faceIdDoc) {
      if (!configObj.seguranca) configObj.seguranca = {};
      configObj.seguranca.exigirFaceIdProvas = faceIdDoc.valor;
    }

    res.json({ success: true, configuracoes: configObj, total: configuracoes.length });

  } catch (error) {
    logger.error('❌ Erro ao buscar configurações:', error);
    res.json({ success: true, configuracoes: {}, origem: 'fallback' });
  }
});

router.put('/configuracoes', authenticateTokenLocal, isSuperAdmin, async (req, res) => {
  try {
    const { configuracoes } = req.body;

    logger.info('💾 Admin salvando configurações');

    if (!configuracoes || typeof configuracoes !== 'object') {
      return res.status(400).json({ success: false, error: 'Dados de configuração inválidos' });
    }

    function flattenObject(obj, prefix = '') {
      return Object.keys(obj).reduce((acc, key) => {
        const pre = prefix.length ? prefix + '.' : '';
        if (obj[key] && typeof obj[key] === 'object' && !Array.isArray(obj[key])) {
          Object.assign(acc, flattenObject(obj[key], pre + key));
        } else {
          acc[pre + key] = obj[key];
        }
        return acc;
      }, {});
    }

    const flatConfig = flattenObject(configuracoes);

    const resultados = [];
    for (const [chave, valor] of Object.entries(flatConfig)) {
      try {
        let tipo = typeof valor;
        if (Array.isArray(valor)) tipo = 'array';
        if (valor === null) tipo = 'null';

        let categoria = 'geral';
        if (chave.startsWith('sistema')) categoria = 'sistema';
        else if (chave.startsWith('seguranca')) categoria = 'seguranca';
        else if (chave.startsWith('provas')) categoria = 'provas';
        else if (chave.startsWith('notificacoes')) categoria = 'notificacoes';
        else if (chave.startsWith('email')) categoria = 'email';
        else if (chave.startsWith('logs')) categoria = 'logs';
        else if (chave.startsWith('backups')) categoria = 'backups';
        else if (chave.startsWith('aparencia')) categoria = 'aparencia';
        else if (chave.startsWith('desempenho')) categoria = 'desempenho';
        else if (chave.startsWith('api')) categoria = 'api';

        const result = await Config.findOneAndUpdate(
          { chave },
          { chave, valor, tipo, categoria, atualizadoPor: req.userId, atualizadoEm: new Date() },
          { upsert: true, new: true }
        );
        resultados.push(result);
      } catch (itemError) {
        logger.error(`❌ Erro ao salvar ${chave}:`, itemError.message);
      }
    }

    res.json({ success: true, message: 'Configurações salvas com sucesso!', total: resultados.length });

  } catch (error) {
    logger.error('❌ Erro ao salvar configurações:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

router.get('/configuracoes/:chave', authenticateTokenLocal, isSuperAdmin, async (req, res) => {
  try {
    const { chave } = req.params;
    const config = await Config.findOne({ chave }).lean();

    if (!config) {
      return res.status(404).json({ success: false, error: 'Configuração não encontrada' });
    }

    res.json({ success: true, configuracao: config });

  } catch (error) {
    logger.error('❌ Erro ao buscar configuração:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

router.put('/configuracoes/:chave', authenticateTokenLocal, isSuperAdmin, async (req, res) => {
  try {
    const { chave } = req.params;
    const { valor, descricao, categoria, publico } = req.body;

    const config = await Config.findOneAndUpdate(
      { chave },
      { chave, valor, descricao, categoria, publico, atualizadoPor: req.userId, atualizadoEm: new Date() },
      { upsert: true, new: true }
    );

    res.json({ success: true, message: 'Configuração atualizada com sucesso!', configuracao: config });

  } catch (error) {
    logger.error('❌ Erro ao atualizar configuração:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

router.delete('/configuracoes/:chave', authenticateTokenLocal, isSuperAdmin, async (req, res) => {
  try {
    const { chave } = req.params;
    await Config.deleteOne({ chave });

    res.json({ success: true, message: 'Configuração resetada para o padrão' });

  } catch (error) {
    logger.error('❌ Erro ao resetar configuração:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

router.post('/configuracoes/reset', authenticateTokenLocal, isSuperAdmin, async (req, res) => {
  try {
    await Config.deleteMany({});
    res.json({ success: true, message: 'Todas as configurações foram resetadas!' });

  } catch (error) {
    logger.error('❌ Erro ao resetar configurações:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

// ============================================================================
// EMAIL
// ============================================================================

router.post('/testar-email', authenticateTokenLocal, soSuper, async (req, res) => {
  try {
    const { destinatario } = req.body;

    if (!destinatario) {
      return res.status(400).json({ success: false, error: 'Destinatário não informado' });
    }

    const emailService = new EmailService();
    await emailService.init();

    const resultado = await emailService.sendEmail({
      to: destinatario,
      subject: '🔧 Teste de Configuração - EducaPleno',
      html: `
        <h2>Teste de Configuração</h2>
        <p>Se você recebeu este email, as configurações de email estão corretas!</p>
        <p>Data: ${new Date().toLocaleString('pt-BR')}</p>
      `
    });

    if (resultado.success) {
      res.json({ success: true, message: 'Email de teste enviado com sucesso!', destinatario });
    } else {
      throw new Error(resultado.error || 'Erro ao enviar email');
    }

  } catch (error) {
    logger.error('❌ Erro ao testar email:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

router.post('/testar-email-enviar', authenticateTokenLocal, soSuper, async (req, res) => {
  try {
    const { destinatario, assunto, mensagem } = req.body;

    if (!destinatario) {
      return res.status(400).json({ success: false, error: 'Destinatário não informado' });
    }

    const emailService = new EmailService();
    await emailService.init();

    const html = mensagem || `
      <!DOCTYPE html>
      <html>
      <head>
          <meta charset="UTF-8">
          <style>
              body { font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px; }
              .header { background: linear-gradient(135deg, #667eea, #764ba2); color: white; padding: 30px; text-align: center; border-radius: 10px 10px 0 0; }
              .content { background: #f9f9f9; padding: 30px; border-radius: 0 0 10px 10px; }
          </style>
      </head>
      <body>
          <div class="header">
              <h1>📧 Teste de Email</h1>
          </div>
          <div class="content">
              <h2>Olá!</h2>
              <p>Este é um email de teste do EducaPleno.</p>
              <p><strong>Data:</strong> ${new Date().toLocaleString('pt-BR')}</p>
              <p>✅ Se você recebeu este email, as configurações estão funcionando!</p>
          </div>
      </body>
      </html>
    `;

    const resultado = await emailService.sendEmail({
      to: destinatario,
      subject: assunto || '📧 Teste do EducaPleno',
      html
    });

    if (resultado.success) {
      res.json({
        success: true,
        message: 'Email de teste enviado com sucesso!',
        destinatario,
        messageId: resultado.messageId
      });
    } else {
      throw new Error(resultado.error || 'Erro ao enviar email');
    }

  } catch (error) {
    logger.error('❌ Erro ao enviar email de teste:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

router.post('/enviar-email-boas-vindas', authenticateTokenLocal, soSuper, async (req, res) => {
  try {
    const { destinatario, nome } = req.body;

    if (!destinatario) {
      return res.status(400).json({ success: false, error: 'Destinatário não informado' });
    }

    const nomeDestino = nome || destinatario.split('@')[0] || 'Usuário';

    const emailService = new EmailService();
    await emailService.init();

    const resultado = await emailService.sendWelcomeEmail(destinatario, nomeDestino);

    if (resultado.success) {
      res.json({
        success: true,
        message: 'Email de boas-vindas enviado com sucesso!',
        destinatario,
        messageId: resultado.messageId
      });
    } else {
      throw new Error(resultado.error || 'Erro ao enviar email');
    }

  } catch (error) {
    logger.error('❌ Erro ao enviar email de boas-vindas:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

// ============================================================================
// SOLICITAÇÕES DE BACKUP
// ============================================================================

router.get('/solicitacoes-backup', authenticateTokenLocal, isSuperAdmin, async (req, res) => {
  try {
    const solicitacoes = await Notificacao.find({
      usuarioId: req.userId,
      tipo: 'solicitacao_backup',
      lida: false
    }).sort({ createdAt: -1 }).lean();

    const solicitacoesCompletas = await Promise.all(solicitacoes.map(async (sol) => {
      let usuario = null;
      if (sol.dados && sol.dados.solicitanteId) {
        usuario = await User.findById(sol.dados.solicitanteId)
          .select('nome email telefone twoFactorBackupCodes');
      }

      return {
        ...sol,
        usuario: usuario ? {
          id: usuario._id,
          nome: usuario.nome,
          email: usuario.email,
          telefone: usuario.telefoneFormatado || usuario.telefone,
          codigosAtuais: usuario.twoFactorBackupCodes ? usuario.twoFactorBackupCodes.length : 0
        } : null
      };
    }));

    res.json({
      success: true,
      solicitacoes: solicitacoesCompletas,
      total: solicitacoesCompletas.length
    });

  } catch (error) {
    logger.error('❌ Erro ao buscar solicitações:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

// ============================================================================
// 2FA BACKUP CODES
// ============================================================================

router.post('/2fa/gerar-backup-codes/:userId', authenticateTokenLocal, async (req, res) => {
  try {
    if (req.userRole !== 'admin' && req.userRole !== 'super_admin') {
      return res.status(403).json({
        success: false,
        error: 'Apenas administradores podem gerar códigos de backup'
      });
    }

    if (req.userRole !== 'super_admin' && await User.exists({ _id: req.params.userId, role: 'super_admin' })) {
      return res.status(403).json({ success: false, error: 'Somente um super admin pode fazer isso.' });
    }

    const { userId } = req.params;
    logger.info(`🔑 Admin ${req.userId} gerando 10 códigos de backup para usuário ${userId}`);

    const user = await User.findById(userId).select(
      '+twoFactorEnabled +twoFactorBackupCodes +twoFactorBackupCodesShown'
    );

    if (!user) {
      return res.status(404).json({ success: false, error: 'Usuário não encontrado' });
    }

    if (!user.twoFactorEnabled) {
      return res.status(400).json({ success: false, error: '2FA não está ativado para este usuário' });
    }

    const backupCodes = [];
    for (let i = 0; i < 10; i++) {
      backupCodes.push(generateBackupCode());
    }

    // no banco fica só o hash; o código legível aparece apenas nesta resposta
    user.twoFactorBackupCodes = backupCodes.map(c => 'sha256:' + require('crypto').createHash('sha256').update(c).digest('hex'));
    user.twoFactorBackupCodesShown = false;
    await user.save();

    res.json({
      success: true,
      message: '10 códigos de backup gerados com sucesso!',
      backupCodes,
      total: backupCodes.length,
      usuario: { id: user._id, nome: user.nome, email: user.email }
    });

  } catch (error) {
    logger.error('❌ Erro:', error);
    res.status(500).json({ success: false, error: 'Erro interno: ' + error.message });
  }
});

router.get('/2fa/usuarios', authenticateTokenLocal, async (req, res) => {
  try {
    if (req.userRole !== 'admin' && req.userRole !== 'super_admin') {
      return res.status(403).json({ success: false, error: 'Apenas administradores podem acessar esta rota' });
    }

    const usuarios = await User.find({ twoFactorEnabled: true })
      .select('nome email telefone twoFactorBackupCodesShown twoFactorBackupCodes');

    const usuariosFormatados = usuarios.map(u => ({
      id: u._id,
      nome: u.nome,
      email: u.email,
      telefone: u.telefoneFormatado || u.telefone,
      temCodigosBackup: u.twoFactorBackupCodes ? u.twoFactorBackupCodes.length : 0,
      codigosRestantes: u.twoFactorBackupCodes ? u.twoFactorBackupCodes.length : 0,
      codigosJaMostrados: u.twoFactorBackupCodesShown || false
    }));

    res.json({ success: true, usuarios: usuariosFormatados, total: usuariosFormatados.length });

  } catch (error) {
    logger.error('❌ Erro:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

router.get('/2fa/ver-codigos/:userId', authenticateTokenLocal, async (req, res) => {
  try {
    if (req.userRole !== 'admin' && req.userRole !== 'super_admin') {
      return res.status(403).json({ success: false, error: 'Apenas administradores podem ver códigos de backup' });
    }

    if (req.userRole !== 'super_admin' && await User.exists({ _id: req.params.userId, role: 'super_admin' })) {
      return res.status(403).json({ success: false, error: 'Somente um super admin pode fazer isso.' });
    }

    const { userId } = req.params;

    const user = await User.findById(userId).select('+twoFactorBackupCodes +twoFactorEnabled');

    if (!user) {
      return res.status(404).json({ success: false, error: 'Usuário não encontrado' });
    }

    res.json({
      success: true,
      usuario: { id: user._id, nome: user.nome, email: user.email },
      backupCodes: [], // os códigos não podem ser relidos; gere novos se precisar
      total: user.twoFactorBackupCodes ? user.twoFactorBackupCodes.length : 0
    });

  } catch (error) {
    logger.error('❌ Erro:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

// ============================================================================
// RESET ACCESS
// ============================================================================

router.post('/reset-access', authenticateTokenLocal, async (req, res) => {
  try {
    if (req.userRole !== 'super_admin') {
      return res.status(403).json({ success: false, error: 'Apenas Super Admins podem resetar acessos' });
    }

    logger.info(`🔄 Super Admin ${req.userId} iniciando reset de acessos...`);

    const admin = await User.findById(req.userId).select('nome email');

    const usuarios = await User.find({ role: { $ne: 'super_admin' } });

    const configDoc = await Config.findOne({ chave: 'notificacoes' });
    const pushAtivado = configDoc?.valor?.push === true;
    const OneSignalService = require('../services/onesignal-service');
    const oneSignal = pushAtivado ? new OneSignalService() : null;

    let contador = 0;
    const estatisticas = { alunos: 0, professores: 0, admins: 0 };

    for (const user of usuarios) {
      user.tokenVersion = (user.tokenVersion || 0) + 1;
      user.ultimoResetAcesso = new Date();

      await user.save();
      contador++;

      try {
        const notificacao = new Notificacao({
          usuarioId: user._id,
          tipo: 'sistema',
          titulo: '🔐 Sessão Encerrada',
          mensagem: `O administrador ${admin.nome} resetou os acessos do sistema. Faça login novamente para continuar.`,
          icone: '🔐',
          cor: '#dc2626',
          link: '/login.html',
          prioridade: 5,
          dados: {
            tipo: 'reset_acesso',
            motivo: 'reset_global',
            adminId: admin._id,
            adminNome: admin.nome,
            data: new Date().toISOString()
          }
        });

        await notificacao.save();

        if (pushAtivado && oneSignal && user.onesignalPlayerId) {
          await oneSignal.enviarPush(
            user._id,
            '🔐 Sessão Encerrada',
            `O administrador ${admin.nome} resetou os acessos do sistema. Faça login novamente.`,
            { tipo: 'reset_acesso', adminNome: admin.nome }
          );
        }

      } catch (notifError) {
        logger.warn(`⚠️ Erro ao notificar ${user.email}:`, notifError.message);
      }

      if (user.role === 'aluno') estatisticas.alunos++;
      else if (user.role === 'professor') estatisticas.professores++;
      else if (user.role === 'admin') estatisticas.admins++;
    }

    res.json({
      success: true,
      message: `Acessos resetados para ${contador} usuários!`,
      totalAfetados: contador,
      estatisticas,
      timestamp: new Date().toISOString()
    });

  } catch (error) {
    logger.error('❌ Erro ao resetar acessos:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

// ============================================================================
// EIXOS
// ============================================================================

router.get('/eixos', authenticateTokenLocal, isSuperAdmin, async (req, res) => {
  try {
    const eixos = await Eixo.find().sort({ label: 1 }).lean();
    res.json({ success: true, eixos });
  } catch (error) {
    logger.error('❌ Erro ao listar eixos:', error);
    res.status(500).json({ success: false, error: 'Erro ao listar eixos: ' + error.message });
  }
});

router.post('/eixos', authenticateTokenLocal, isSuperAdmin, async (req, res) => {
  try {
    const { nome, label, cor, icone, descricao } = req.body;

    if (!nome || !label) {
      return res.status(400).json({ success: false, error: 'Nome e label são obrigatórios' });
    }

    const existe = await Eixo.findOne({ nome });
    if (existe) {
      return res.status(400).json({ success: false, error: 'Já existe um eixo com este nome' });
    }

    const eixo = new Eixo({
      nome, label,
      cor: cor || '#667eea',
      icone: icone || 'fa-graduation-cap',
      descricao,
      ativo: true
    });

    await eixo.save();

    res.status(201).json({
      success: true,
      message: 'Eixo criado com sucesso!',
      eixo: {
        _id: eixo._id,
        nome: eixo.nome,
        label: eixo.label,
        cor: eixo.cor,
        icone: eixo.icone,
        descricao: eixo.descricao
      }
    });

  } catch (error) {
    logger.error('❌ Erro ao criar eixo:', error);
    res.status(500).json({ success: false, error: 'Erro ao criar eixo: ' + error.message });
  }
});

router.put('/eixos/:id', authenticateTokenLocal, isSuperAdmin, async (req, res) => {
  try {
    const { id } = req.params;
    const { nome, label, cor, icone, descricao } = req.body;

    const eixo = await Eixo.findById(id);
    if (!eixo) return res.status(404).json({ success: false, error: 'Eixo não encontrado' });

    if (nome && nome !== eixo.nome) {
      const existe = await Eixo.findOne({ nome, _id: { $ne: id } });
      if (existe) return res.status(400).json({ success: false, error: 'Já existe outro eixo com este nome' });
    }

    if (nome) eixo.nome = nome;
    if (label) eixo.label = label;
    if (cor) eixo.cor = cor;
    if (icone) eixo.icone = icone;
    if (descricao !== undefined) eixo.descricao = descricao;

    await eixo.save();

    res.json({
      success: true,
      message: 'Eixo atualizado com sucesso!',
      eixo: {
        _id: eixo._id,
        nome: eixo.nome,
        label: eixo.label,
        cor: eixo.cor,
        icone: eixo.icone,
        descricao: eixo.descricao
      }
    });

  } catch (error) {
    logger.error('❌ Erro ao atualizar eixo:', error);
    res.status(500).json({ success: false, error: 'Erro ao atualizar eixo: ' + error.message });
  }
});

router.delete('/eixos/:id', authenticateTokenLocal, isSuperAdmin, async (req, res) => {
  try {
    const { id } = req.params;

    const cursosComEixo = await Curso.countDocuments({ eixoId: id });
    if (cursosComEixo > 0) {
      return res.status(400).json({
        success: false,
        error: `Este eixo possui ${cursosComEixo} curso(s) vinculado(s). Remova os cursos primeiro ou reassocie-os a outro eixo.`
      });
    }

    const eixo = await Eixo.findByIdAndDelete(id);
    if (!eixo) return res.status(404).json({ success: false, error: 'Eixo não encontrado' });

    res.json({ success: true, message: 'Eixo excluído com sucesso!' });

  } catch (error) {
    logger.error('❌ Erro ao excluir eixo:', error);
    res.status(500).json({ success: false, error: 'Erro ao excluir eixo: ' + error.message });
  }
});

// ============================================================================
// CURSOS
// ============================================================================

router.get('/cursos', authenticateTokenLocal, isSuperAdmin, async (req, res) => {
  try {
    const cursos = await Curso.find()
      .populate('eixoId', 'nome label cor icone')
      .sort({ nome: 1 })
      .lean();

    const cursosComInfo = cursos.map(curso => ({
      _id: curso._id,
      nome: curso.nome,
      eixoId: curso.eixoId,
      turmas: curso.turmas || [],
      ativo: curso.ativo,
      createdAt: curso.createdAt,
      totalTurmas: curso.turmas?.length || 0
    }));

    res.json({ success: true, cursos: cursosComInfo });

  } catch (error) {
    logger.error('❌ Erro ao listar cursos:', error);
    res.status(500).json({ success: false, error: 'Erro ao listar cursos: ' + error.message });
  }
});

// ============================================================================
// CURSOS — BUSCAR POR ID
// ============================================================================
router.get('/cursos/:id', authenticateTokenLocal, isSuperAdmin, async (req, res) => {
  try {
    const { id } = req.params;

    const curso = await Curso.findById(id)
      .populate('eixoId', 'nome label cor icone')
      .lean();

    if (!curso) {
      return res.status(404).json({ success: false, error: 'Curso não encontrado' });
    }

    res.json({
      success: true,
      curso: {
        _id: curso._id,
        nome: curso.nome,
        eixoId: curso.eixoId,
        turmas: curso.turmas || [],
        ativo: curso.ativo,
        createdAt: curso.createdAt,
        totalTurmas: curso.turmas?.length || 0
      }
    });

  } catch (error) {
    logger.error('❌ Erro ao buscar curso:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

router.post('/cursos', authenticateTokenLocal, isSuperAdmin, async (req, res) => {
  try {
    const { nome, eixoId } = req.body;

    if (!nome || !eixoId) {
      return res.status(400).json({ success: false, error: 'Nome do curso e Eixo são obrigatórios' });
    }

    const eixo = await Eixo.findById(eixoId);
    if (!eixo) return res.status(404).json({ success: false, error: 'Eixo não encontrado' });

    const existe = await Curso.findOne({ nome: nome.toUpperCase() });
    if (existe) return res.status(400).json({ success: false, error: 'Já existe um curso com este nome' });

    const curso = new Curso({
      nome: nome.toUpperCase(),
      eixoId,
      turmas: [],
      ativo: true
    });

    await curso.save();

    const cursoCompleto = await Curso.findById(curso._id).populate('eixoId');

    res.status(201).json({
      success: true,
      message: 'Curso criado com sucesso!',
      curso: {
        _id: cursoCompleto._id,
        nome: cursoCompleto.nome,
        eixoId: cursoCompleto.eixoId,
        turmas: cursoCompleto.turmas,
        ativo: cursoCompleto.ativo
      }
    });

  } catch (error) {
    logger.error('❌ Erro ao criar curso:', error);
    res.status(500).json({ success: false, error: 'Erro ao criar curso: ' + error.message });
  }
});

router.put('/cursos/:id', authenticateTokenLocal, isSuperAdmin, async (req, res) => {
  try {
    const { id } = req.params;
    const { nome, eixoId, ativo } = req.body;

    const curso = await Curso.findById(id);
    if (!curso) return res.status(404).json({ success: false, error: 'Curso não encontrado' });

    if (eixoId && eixoId !== curso.eixoId.toString()) {
      const eixo = await Eixo.findById(eixoId);
      if (!eixo) return res.status(404).json({ success: false, error: 'Eixo não encontrado' });
    }

    if (nome && nome.toUpperCase() !== curso.nome) {
      const existe = await Curso.findOne({ nome: nome.toUpperCase(), _id: { $ne: id } });
      if (existe) return res.status(400).json({ success: false, error: 'Já existe outro curso com este nome' });
    }

    if (nome) curso.nome = nome.toUpperCase();
    if (eixoId) curso.eixoId = eixoId;
    if (ativo !== undefined) curso.ativo = ativo;

    await curso.save();

    const cursoCompleto = await Curso.findById(curso._id).populate('eixoId');

    res.json({
      success: true,
      message: 'Curso atualizado com sucesso!',
      curso: {
        _id: cursoCompleto._id,
        nome: cursoCompleto.nome,
        eixoId: cursoCompleto.eixoId,
        turmas: cursoCompleto.turmas,
        ativo: cursoCompleto.ativo
      }
    });

  } catch (error) {
    logger.error('❌ Erro ao atualizar curso:', error);
    res.status(500).json({ success: false, error: 'Erro ao atualizar curso: ' + error.message });
  }
});

router.delete('/cursos/:id', authenticateTokenLocal, isSuperAdmin, async (req, res) => {
  try {
    const { id } = req.params;

    const curso = await Curso.findById(id);
    if (!curso) return res.status(404).json({ success: false, error: 'Curso não encontrado' });

    if (curso.turmas && curso.turmas.length > 0) {
      return res.status(400).json({
        success: false,
        error: `Este curso possui ${curso.turmas.length} turma(s). Exclua as turmas primeiro.`
      });
    }

    const alunosNoCurso = await User.countDocuments({ curso: curso.nome, role: 'aluno' });
    if (alunosNoCurso > 0) {
      return res.status(400).json({
        success: false,
        error: `Este curso possui ${alunosNoCurso} aluno(s) matriculado(s). Remova os alunos do curso primeiro.`
      });
    }

    await Curso.findByIdAndDelete(id);

    res.json({ success: true, message: 'Curso excluído com sucesso!' });

  } catch (error) {
    logger.error('❌ Erro ao excluir curso:', error);
    res.status(500).json({ success: false, error: 'Erro ao excluir curso: ' + error.message });
  }
});

// ============================================================================
// CURSOS — TURMAS
// ============================================================================

// Turmas antigas podem não ter `ano` (campo obrigatório no schema). Antes de salvar o
// curso, preenche o ano a partir do 1º dígito do código (101 -> 1, 201 -> 2, 301 -> 3).
// Assim uma turma legada sem `ano` não bloqueia a edição das demais.
function completarAnoTurmasLegadas(curso) {
  (curso.turmas || []).forEach(t => {
    if (!t.ano) {
      const m = String(t.codigo || '').match(/^[1-3]/);
      if (m) t.ano = m[0];
    }
  });
}

router.post('/cursos/:cursoId/turmas', authenticateTokenLocal, isSuperAdmin, async (req, res) => {
  try {
    const { cursoId } = req.params;
    const { codigo, ano, vagas } = req.body;

    const curso = await Curso.findById(cursoId);
    if (!curso) return res.status(404).json({ success: false, error: 'Curso não encontrado' });

    if (!codigo || !ano) {
      return res.status(400).json({ success: false, error: 'Código e ano são obrigatórios' });
    }

    const turmaExistente = curso.turmas.find(t => t.codigo === codigo.toUpperCase());
    if (turmaExistente) {
      return res.status(400).json({ success: false, error: 'Já existe uma turma com este código neste curso' });
    }

    const novaTurma = {
      codigo: codigo.toUpperCase(),
      ano: String(ano),
      vagas: vagas || 40,
      ativa: true
    };

    completarAnoTurmasLegadas(curso);
    curso.turmas.push(novaTurma);
    await curso.save({ validateModifiedOnly: true });

    res.status(201).json({ success: true, message: 'Turma adicionada com sucesso!', turma: novaTurma });

  } catch (error) {
    logger.error('❌ Erro ao adicionar turma:', error);
    res.status(500).json({ success: false, error: 'Erro ao adicionar turma: ' + error.message });
  }
});

router.put('/cursos/:cursoId/turmas/:turmaId', authenticateTokenLocal, isSuperAdmin, async (req, res) => {
  try {
    const { cursoId, turmaId } = req.params;
    const { codigo, ano, vagas, ativa } = req.body;

    const curso = await Curso.findById(cursoId);
    if (!curso) return res.status(404).json({ success: false, error: 'Curso não encontrado' });

    const turma = curso.turmas.id(turmaId);
    if (!turma) return res.status(404).json({ success: false, error: 'Turma não encontrada' });

    if (codigo) turma.codigo = codigo.toUpperCase();
    if (ano) turma.ano = String(ano);
    if (vagas) turma.vagas = vagas;
    if (ativa !== undefined) turma.ativa = ativa;

    completarAnoTurmasLegadas(curso);
    await curso.save({ validateModifiedOnly: true });

    res.json({ success: true, message: 'Turma atualizada com sucesso!', turma });

  } catch (error) {
    logger.error('❌ Erro ao editar turma:', error);
    res.status(500).json({ success: false, error: 'Erro ao editar turma: ' + error.message });
  }
});

router.delete('/cursos/:cursoId/turmas/:turmaId', authenticateTokenLocal, isSuperAdmin, async (req, res) => {
  try {
    const { cursoId, turmaId } = req.params;

    const curso = await Curso.findById(cursoId);
    if (!curso) return res.status(404).json({ success: false, error: 'Curso não encontrado' });

    const turma = curso.turmas.id(turmaId);
    if (!turma) return res.status(404).json({ success: false, error: 'Turma não encontrada' });

    await Curso.updateOne({ _id: cursoId }, { $pull: { turmas: { _id: turmaId } } });

    res.json({ success: true, message: 'Turma removida com sucesso!' });

  } catch (error) {
    logger.error('❌ Erro ao remover turma:', error);
    res.status(500).json({ success: false, error: 'Erro ao remover turma: ' + error.message });
  }
});

// ============================================================================
// FACES
// ============================================================================

/**
 * Nunca envia os vetores biométricos (descriptors) ao navegador: o painel só precisa
 * saber SE existem. Reduz peso da resposta e exposição de dado sensível.
 */
function faceParaAdmin(f) {
  if (!f) return f;
  const { faceDescriptor, faceDescriptors, ...resto } = f;
  return {
    ...resto,
    temDescriptor: Array.isArray(faceDescriptor) && faceDescriptor.length > 0,
    totalTemplates: Array.isArray(faceDescriptors) ? faceDescriptors.length : 0
  };
}

router.get('/faces/todos', authenticateTokenLocal, isSuperAdmin, async (req, res) => {
  try {
    const page = Math.max(1, parseInt(req.query.page, 10) || 1);
    const limit = Math.min(200, Math.max(1, parseInt(req.query.limit, 10) || 50));
    const skip = (page - 1) * limit;

    // resumo=1: lista sem as fotos e já com os dados do aluno (bem mais leve)
    const resumo = req.query.resumo === '1';
    const [faces, total] = await Promise.all([
      FaceID.find().select(resumo ? '-imagemBase64' : '').sort({ dataCadastro: -1 }).skip(skip).limit(limit).lean(),
      FaceID.countDocuments()
    ]);

    let lista = faces.map(faceParaAdmin);
    if (resumo) {
      const ids = faces.map(f => String(f.usuarioId)).filter(id => /^[a-f0-9]{24}$/i.test(id));
      const usuarios = await User.find({ _id: { $in: ids } }).select('nome email matricula turma curso role').lean();
      const mapa = new Map(usuarios.map(u => [String(u._id), u]));
      lista = lista.map(f => ({ ...f, usuario: mapa.get(String(f.usuarioId)) || null }));
    }

    res.json({
      success: true,
      faces: lista,
      total,
      pagination: { page, limit, pages: Math.ceil(total / limit) }
    });

  } catch (error) {
    logger.error('❌ Erro ao listar faces:', error);
    res.status(500).json({ success: false, error: 'Erro ao listar faces' });
  }
});

router.get('/faces/usuario/:usuarioId', authenticateTokenLocal, isSuperAdmin, async (req, res) => {
  try {
    const { usuarioId } = req.params;
    if (!mongoose.isValidObjectId(usuarioId)) {
      return res.status(400).json({ success: false, error: 'ID inválido' });
    }
    const face = await FaceID.findOne({ usuarioId }).lean();

    res.json({ success: true, temFace: !!face, face: face ? faceParaAdmin(face) : null });

  } catch (error) {
    logger.error('❌ Erro ao buscar face por usuário:', error);
    res.status(500).json({ success: false, error: 'Erro ao buscar face' });
  }
});

// Libera um aluno bloqueado por tentativas seguidas (apaga o bloqueio e zera as falhas)
router.post('/faces/usuario/:usuarioId/desbloquear', authenticateTokenLocal, isSuperAdmin, async (req, res) => {
  try {
    const { usuarioId } = req.params;
    if (!mongoose.isValidObjectId(usuarioId)) {
      return res.status(400).json({ success: false, error: 'ID inválido' });
    }
    const face = await FaceID.findOneAndUpdate(
      { usuarioId },
      { $set: { falhasConsecutivas: 0, bloqueadoAte: null } },
      { new: true }
    );
    if (!face) return res.status(404).json({ success: false, error: 'Face não encontrada' });

    logger.info(`🔓 Face ID desbloqueado: usuário ${usuarioId} (por ${req.userId})`);
    res.json({ success: true, message: 'Aluno desbloqueado' });

  } catch (error) {
    logger.error('❌ Erro ao desbloquear face:', error);
    res.status(500).json({ success: false, error: 'Erro ao desbloquear' });
  }
});

router.get('/faces/:id', authenticateTokenLocal, isSuperAdmin, async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({ success: false, error: 'ID inválido' });
    }
    const face = await FaceID.findById(id).lean();
    if (!face) return res.status(404).json({ success: false, error: 'Face não encontrada' });

    res.json({ success: true, face: faceParaAdmin(face) });

  } catch (error) {
    logger.error('❌ Erro ao buscar face:', error);
    res.status(500).json({ success: false, error: 'Erro ao buscar face' });
  }
});

// Só o status pode ser alterado à mão. O contador de validações é um registro de
// auditoria: só o servidor o incrementa (ao aprovar uma validação de verdade).
router.put('/faces/:id', authenticateTokenLocal, isSuperAdmin, async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({ success: false, error: 'ID inválido' });
    }
    const { ativo } = req.body;

    const face = await FaceID.findById(id);
    if (!face) return res.status(404).json({ success: false, error: 'Face não encontrada' });

    if (typeof ativo === 'boolean') face.ativo = ativo;
    await face.save();

    res.json({ success: true, message: 'Face atualizada com sucesso' });

  } catch (error) {
    logger.error('❌ Erro ao atualizar face:', error);
    res.status(500).json({ success: false, error: 'Erro ao atualizar face' });
  }
});

// Desativada: validações só são registradas pelo servidor, quando o aluno é reconhecido.
router.post('/faces/:id/registrar-validacao', authenticateTokenLocal, isSuperAdmin, (req, res) => {
  res.status(410).json({
    success: false,
    error: 'Validações são registradas automaticamente quando o aluno é reconhecido.'
  });
});

router.get('/faces/:id/historico', authenticateTokenLocal, isSuperAdmin, async (req, res) => {
  try {
    const { id } = req.params;
    const face = await FaceID.findById(id).lean();
    if (!face) return res.status(404).json({ success: false, error: 'Face não encontrada' });

    const historico = [];
    if (face.dataCadastro) historico.push({ tipo: 'cadastro', data: face.dataCadastro, descricao: 'Face ID cadastrada' });
    if (face.ultimaValidacao) historico.push({ tipo: 'validacao', data: face.ultimaValidacao, descricao: 'Validação facial realizada' });
    if (face.ultimaFalha) historico.push({ tipo: 'falha', data: face.ultimaFalha, descricao: `Última tentativa recusada (${face.totalFalhas || 0} no total)` });
    if (face.bloqueadoAte && new Date(face.bloqueadoAte) > new Date()) historico.push({ tipo: 'bloqueio', data: face.bloqueadoAte, descricao: 'Bloqueado temporariamente até este horário' });

    historico.sort((a, b) => new Date(b.data) - new Date(a.data));

    res.json({ success: true, historico });

  } catch (error) {
    logger.error('❌ Erro ao buscar histórico:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

router.put('/faces/:id/toggle-status', authenticateTokenLocal, isSuperAdmin, async (req, res) => {
  try {
    const { id } = req.params;
    const { ativo } = req.body;

    const face = await FaceID.findById(id);
    if (!face) return res.status(404).json({ success: false, error: 'Face não encontrada' });

    face.ativo = ativo;
    await face.save();

    res.json({ success: true, message: `Face ${ativo ? 'ativada' : 'inativada'} com sucesso` });

  } catch (error) {
    logger.error('❌ Erro ao alterar status:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

router.delete('/faces/:id', authenticateTokenLocal, isSuperAdmin, async (req, res) => {
  try {
    const { id } = req.params;

    const face = await FaceID.findByIdAndDelete(id);
    if (!face) return res.status(404).json({ success: false, error: 'Face não encontrada' });

    res.json({ success: true, message: 'Face excluída com sucesso' });

  } catch (error) {
    logger.error('❌ Erro ao excluir face:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

// ============================================================================
// LOCALIZAÇÕES
// ============================================================================

router.get('/localizacoes/ativas', authenticateTokenLocal, isSuperAdmin, async (req, res) => {
  try {
    const { minutos = 15 } = req.query;
    const dataLimite = new Date(Date.now() - minutos * 60 * 1000);

    if (!Localizacao) {
      return res.status(500).json({ success: false, error: 'Modelo de localização não configurado' });
    }

    const localizacoesAtivas = await Localizacao.find({ timestamp: { $gte: dataLimite } })
      .populate('alunoId', 'nome email matricula turma')
      .sort({ timestamp: -1 })
      .limit(50)
      .lean();

    const alunosComLocalizacao = await Localizacao.distinct('alunoId');
    const ultimasLocalizacoes = [];

    for (const alunoId of alunosComLocalizacao) {
      const jaEstaAtivo = localizacoesAtivas.some(l =>
        l.alunoId && l.alunoId._id && l.alunoId._id.toString() === alunoId.toString()
      );

      if (!jaEstaAtivo) {
        const ultima = await Localizacao.findOne({ alunoId })
          .populate('alunoId', 'nome email matricula turma')
          .sort({ timestamp: -1 })
          .limit(1)
          .lean();

        if (ultima) ultimasLocalizacoes.push(ultima);
      }
    }

    const formatarLocalizacao = (l) => ({
      alunoId: l.alunoId?._id,
      alunoNome: l.alunoId?.nome || 'Aluno',
      alunoEmail: l.alunoId?.email,
      alunoMatricula: l.alunoId?.matricula,
      alunoTurma: l.alunoId?.turma,
      latitude: l.latitude,
      longitude: l.longitude,
      accuracy: l.accuracy,
      timestamp: l.timestamp
    });

    res.json({
      success: true,
      localizacoes: localizacoesAtivas.map(formatarLocalizacao),
      ultimasLocalizacoes: ultimasLocalizacoes.map(formatarLocalizacao),
      total: localizacoesAtivas.length + ultimasLocalizacoes.length
    });

  } catch (error) {
    logger.error('❌ Erro ao buscar localizações:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

router.get('/localizacoes/historico/:alunoId', authenticateTokenLocal, isSuperAdmin, async (req, res) => {
  try {
    const { alunoId } = req.params;
    const { limite = 20 } = req.query;

    const localizacoes = await Localizacao.find({ alunoId })
      .populate('alunoId', 'nome email matricula turma')
      .sort({ timestamp: -1 })
      .limit(parseInt(limite))
      .lean();

    const resultado = localizacoes.map(l => ({
      alunoId: l.alunoId?._id,
      alunoNome: l.alunoId?.nome,
      alunoMatricula: l.alunoId?.matricula,
      latitude: l.latitude,
      longitude: l.longitude,
      accuracy: l.accuracy,
      timestamp: l.timestamp,
      provaId: l.provaId
    }));

    res.json({ success: true, localizacoes: resultado, total: resultado.length });

  } catch (error) {
    logger.error('❌ Erro ao buscar histórico:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

// ============================================================================
// ONESIGNAL
// ============================================================================

router.get('/onesignal/dispositivos', authenticateTokenLocal, soSuper, async (req, res) => {
  try {
    const { limit = 300, offset = 0 } = req.query;

    const oneSignalRes = await oneSignalAdmin.listarDispositivos(parseInt(limit), parseInt(offset));

    if (!oneSignalRes.success) {
      return res.status(500).json({ success: false, error: oneSignalRes.error });
    }

    const usuarios = await User.find({
      onesignalPlayerId: { $exists: true, $ne: null, $ne: '' }
    }).select('nome email role matricula turma ativo onesignalPlayerId ultimaValidacaoPush');

    const usuariosMap = {};
    usuarios.forEach(u => {
      if (u.onesignalPlayerId) usuariosMap[u.onesignalPlayerId] = u;
    });

    const dispositivos = oneSignalRes.players.map(p => {
      const usuario = usuariosMap[p.id] || null;
      return {
        playerId: p.id,
        identifier: p.identifier || null,
        deviceType: p.device_type,
        deviceModel: p.device_model,
        deviceOs: p.device_os,
        createdAt: p.created_at,
        lastActive: p.last_active,
        language: p.language,
        timezone: p.timezone,
        tags: p.tags || {},
        testType: p.test_type,
        sessionCount: p.session_count,
        sdk: p.sdk,
        notificationTypes: p.notification_types,
        usuario: usuario ? {
          id: usuario._id,
          nome: usuario.nome,
          email: usuario.email,
          role: usuario.role,
          matricula: usuario.matricula,
          turma: usuario.turma,
          ativo: usuario.ativo,
          ultimaValidacao: usuario.ultimaValidacaoPush
        } : null,
        status: usuario ? 'vinculado' : 'nao_vinculado'
      };
    });

    const total = oneSignalRes.total;
    const vinculados = dispositivos.filter(d => d.status === 'vinculado').length;
    const naoVinculados = total - vinculados;

    res.json({
      success: true,
      dispositivos,
      paginacao: {
        total,
        offset: oneSignalRes.offset,
        limit: oneSignalRes.limit,
        temMais: (oneSignalRes.offset + oneSignalRes.limit) < total
      },
      estatisticas: { total, vinculados, naoVinculados }
    });

  } catch (error) {
    logger.error('❌ Erro ao listar dispositivos:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

router.get('/onesignal/dispositivo/:playerId', authenticateTokenLocal, soSuper, async (req, res) => {
  try {
    const { playerId } = req.params;

    const oneSignalRes = await oneSignalAdmin.buscarDispositivo(playerId);

    if (!oneSignalRes.success) {
      return res.status(404).json({ success: false, error: oneSignalRes.error });
    }

    const usuario = await User.findOne({ onesignalPlayerId: playerId })
      .select('nome email role matricula turma ativo onesignalPlayerId ultimaValidacaoPush');

    res.json({
      success: true,
      dispositivo: oneSignalRes.dispositivo,
      usuario: usuario || null
    });

  } catch (error) {
    logger.error('❌ Erro ao buscar dispositivo:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

router.post('/onesignal/vincular', authenticateTokenLocal, soSuper, async (req, res) => {
  try {
    const { playerId, usuarioId } = req.body;

    const usuario = await User.findById(usuarioId);
    if (!usuario) return res.status(404).json({ success: false, error: 'Usuário não encontrado' });

    if (usuario.onesignalPlayerId && usuario.onesignalPlayerId !== playerId) {
      await oneSignalAdmin.atualizarTags(usuario.onesignalPlayerId, {
        usuario_id: null, nome: null, email: null, role: null,
        desvinculado_em: new Date().toISOString()
      });
    }

    usuario.onesignalPlayerId = playerId;
    usuario.ultimaValidacaoPush = new Date();
    await usuario.save();

    await oneSignalAdmin.atualizarTags(playerId, {
      usuario_id: usuario._id.toString(),
      nome: usuario.nome,
      email: usuario.email,
      role: usuario.role,
      matricula: usuario.matricula || '',
      vinculado_em: new Date().toISOString(),
      vinculado_por: req.userNome || 'Admin'
    });

    const admin = await User.findById(req.userId).select('nome');

    res.json({
      success: true,
      message: 'Dispositivo vinculado com sucesso',
      usuario: {
        id: usuario._id,
        nome: usuario.nome,
        email: usuario.email,
        role: usuario.role
      },
      admin: admin?.nome || 'Administrador'
    });

  } catch (error) {
    logger.error('❌ Erro ao vincular dispositivo:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

router.post('/onesignal/desvincular/:playerId', authenticateTokenLocal, soSuper, async (req, res) => {
  try {
    const { playerId } = req.params;

    const usuario = await User.findOne({ onesignalPlayerId: playerId });

    if (usuario) {
      usuario.onesignalPlayerId = null;
      await usuario.save();
    }

    await oneSignalAdmin.atualizarTags(playerId, {
      usuario_id: null, nome: null, email: null, role: null, matricula: null,
      desvinculado_em: new Date().toISOString(),
      desvinculado_por: req.userNome || 'Admin'
    });

    res.json({ success: true, message: 'Dispositivo desvinculado com sucesso' });

  } catch (error) {
    logger.error('❌ Erro ao desvincular dispositivo:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

router.delete('/onesignal/dispositivo/:playerId', authenticateTokenLocal, soSuper, async (req, res) => {
  try {
    const { playerId } = req.params;

    await User.findOneAndUpdate({ onesignalPlayerId: playerId }, { onesignalPlayerId: null });

    const resultado = await oneSignalAdmin.deletarDispositivo(playerId);
    if (!resultado.success) return res.status(500).json({ success: false, error: resultado.error });

    res.json({ success: true, message: 'Dispositivo removido permanentemente do OneSignal' });

  } catch (error) {
    logger.error('❌ Erro ao deletar dispositivo:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

router.post('/onesignal/testar/:playerId', authenticateTokenLocal, soSuper, async (req, res) => {
  try {
    const { playerId } = req.params;
    const { titulo, mensagem } = req.body;

    const admin = await User.findById(req.userId).select('nome');
    const adminNome = admin?.nome || 'Administrador';

    const resultado = await oneSignalAdmin.enviarNotificacaoTeste(
      playerId,
      titulo || '🔔 Teste do Administrador',
      mensagem || 'Esta é uma notificação de teste enviada pelo administrador.',
      adminNome
    );

    if (!resultado.success) {
      return res.status(500).json({ success: false, error: resultado.error });
    }

    await User.findOneAndUpdate(
      { onesignalPlayerId: playerId },
      { ultimaValidacaoPush: new Date() }
    );

    res.json({
      success: true,
      message: 'Notificação de teste enviada com sucesso',
      notificationId: resultado.notificationId
    });

  } catch (error) {
    logger.error('❌ Erro ao enviar teste:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

router.get('/onesignal/estatisticas', authenticateTokenLocal, soSuper, async (req, res) => {
  try {
    const statsAPI = await oneSignalAdmin.obterEstatisticas();

    const [totalUsuarios, usuariosComPush] = await Promise.all([
      User.countDocuments(),
      User.countDocuments({ onesignalPlayerId: { $exists: true, $ne: null, $ne: '' } })
    ]);

    res.json({
      success: true,
      oneSignal: statsAPI.success ? statsAPI.estatisticas : null,
      banco: {
        totalUsuarios,
        usuariosComPush,
        taxaAdesao: totalUsuarios > 0 ? ((usuariosComPush / totalUsuarios) * 100).toFixed(1) : 0
      }
    });

  } catch (error) {
    logger.error('❌ Erro ao buscar estatísticas:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

router.post('/onesignal/enviar-massa', authenticateTokenLocal, soSuper, async (req, res) => {
  try {
    const { playerIds, titulo, mensagem, dados = {} } = req.body;

    if (!playerIds || !Array.isArray(playerIds) || playerIds.length === 0) {
      return res.status(400).json({ success: false, error: 'Lista de playerIds é obrigatória' });
    }

    const axios = require('axios');

    const LOTE = 2000;
    let enviados = 0;
    let erros = 0;

    for (let i = 0; i < playerIds.length; i += LOTE) {
      const lote = playerIds.slice(i, i + LOTE);

      try {
        const payload = {
          app_id: process.env.ONESIGNAL_APP_ID,
          include_player_ids: lote,
          headings: { en: titulo, pt: titulo },
          contents: { en: mensagem, pt: mensagem },
          data: { ...dados, timestamp: Date.now() },
          android_intent: 'com.iema.provas.Screen1',
          android_sound: 'notification',
          android_led_color: 'FF0D6EFD',
          android_accent_color: 'FF0D6EFD',
          small_icon: 'ic_notification',
          priority: 10,
          ttl: 86400
        };

        const response = await axios.post(
          'https://onesignal.com/api/v1/notifications',
          payload,
          {
            headers: {
              'Authorization': `Basic ${process.env.ONESIGNAL_REST_API_KEY}`,
              'Content-Type': 'application/json'
            }
          }
        );

        if (response.data && response.data.id) {
          enviados += lote.length;
        } else {
          erros += lote.length;
        }

        if (i + LOTE < playerIds.length) {
          await new Promise(resolve => setTimeout(resolve, 500));
        }

      } catch (error) {
        logger.error(`❌ Erro no lote ${i}-${i + LOTE}:`, error.message);
        erros += lote.length;
      }
    }

    res.json({ success: true, enviados, erros, total: playerIds.length });

  } catch (error) {
    logger.error('❌ Erro:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

router.post('/onesignal/solicitar-vinculo-massa', authenticateTokenLocal, soSuper, async (req, res) => {
  try {
    logger.info('='.repeat(60));
    logger.info(`📨 Admin ${req.userId} solicitando vínculo em massa...`);
    logger.info('='.repeat(60));

    const dispositivosResp = await oneSignalAdmin.listarDispositivos(300, 0);

    if (!dispositivosResp.success) {
      throw new Error('Erro ao buscar dispositivos do OneSignal');
    }

    const todosDispositivos = dispositivosResp.players || dispositivosResp.dispositivos || [];

    const usuariosVinculados = await User.find({
      onesignalPlayerId: { $exists: true, $ne: null, $ne: '' }
    }).select('onesignalPlayerId');

    const playerIdsVinculados = new Set(usuariosVinculados.map(u => u.onesignalPlayerId));

    const dispositivosOrfaos = todosDispositivos.filter(d => {
      const pid = d.id || d.playerId;
      return pid && !playerIdsVinculados.has(pid) && (!req.body?.playerIds || req.body.playerIds.includes(pid));
    });

    if (dispositivosOrfaos.length === 0) {
      return res.json({
        success: true,
        message: 'Todos os dispositivos já estão vinculados',
        enviados: 0,
        erros: 0,
        total: 0
      });
    }

    const BASE_URL = process.env.NODE_ENV === 'development'
      ? 'http://localhost:3000'
      : 'https://www.educapleno.com';

    let enviados = 0;
    let erros = 0;

    for (const dispositivo of dispositivosOrfaos) {
      const playerId = dispositivo.id || dispositivo.playerId;

      if (!playerId) { erros++; continue; }

      try {
        const linkVinculo = `${BASE_URL}/vincular-dispositivo.html?playerId=${playerId}`;

        const resultado = await oneSignalAdmin.enviarNotificacaoTeste(
          playerId,
          '🔐 Vincular Dispositivo',
          'Toque para vincular este celular à sua conta',
          'EducaPleno',
          {
            url: linkVinculo,
            data: {
              tipo: 'vinculo_dispositivo',
              playerId: playerId,
              acao: 'abrir_link',
              link: linkVinculo,
              timestamp: Date.now()
            }
          }
        );

        if (resultado && resultado.success) enviados++;
        else erros++;

        await new Promise(resolve => setTimeout(resolve, 150));

      } catch (error) {
        erros++;
      }
    }

    res.json({
      success: true,
      message: `Push enviado para ${enviados} dispositivo(s).`,
      enviados,
      erros,
      total: dispositivosOrfaos.length
    });

  } catch (error) {
    logger.error('❌ Erro:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

// ============================================================================
// OMR
// ============================================================================

router.get('/omr/imagens', authenticateTokenLocal, soSuper, async (req, res) => {
  try {
    if (!fs.existsSync(OMR_DEBUG_FOLDER)) {
      return res.json({
        success: true,
        imagens: [],
        total: 0,
        estatisticas: { total: 0, originais: 0, processadas: 0, resultados: 0 }
      });
    }

    const files = await readdir(OMR_DEBUG_FOLDER);

    const imageExtensions = ['.jpg', '.jpeg', '.png', '.gif', '.bmp', '.webp'];
    const imageFiles = files.filter(file => imageExtensions.includes(path.extname(file).toLowerCase()));

    const imagens = await Promise.all(imageFiles.map(async (file) => {
      const filePath = path.join(OMR_DEBUG_FOLDER, file);
      const fileStat = await stat(filePath);

      const tipo = determinarTipoImagem(file);
      const info = extrairInfoDoNome(file);

      // leve=1: a lista vai sem as imagens; cada uma é pedida quando for exibida
      const dataUrl = req.query.leve === '1'
        ? ''
        : `data:image/${path.extname(file).substring(1)};base64,${(await fs.promises.readFile(filePath)).toString('base64')}`;

      return {
        id: file,
        nome: file,
        url: dataUrl,
        thumbnail: dataUrl,
        tipo,
        data: fileStat.mtime,
        tamanho: formatarBytes(fileStat.size),
        respostas: info.respostas,
        nota: info.nota,
        prova: info.prova,
        aluno: info.aluno
      };
    }));

    imagens.sort((a, b) => new Date(b.data) - new Date(a.data));

    const estatisticas = {
      total: imagens.length,
      originais: imagens.filter(i => i.tipo === 'original').length,
      processadas: imagens.filter(i => i.tipo === 'processada').length,
      resultados: imagens.filter(i => i.tipo === 'resultado').length
    };

    res.json({ success: true, imagens, total: imagens.length, estatisticas });

  } catch (error) {
    logger.error('❌ Erro ao listar imagens OMR:', error);
    res.status(500).json({ success: false, error: 'Erro ao listar imagens: ' + error.message });
  }
});

router.get('/omr/imagens/:nomeArquivo', authenticateTokenLocal, soSuper, async (req, res) => {
  try {
    const { nomeArquivo } = req.params;

    if (nomeArquivo.includes('..') || nomeArquivo.includes('/') || nomeArquivo.includes('\\')) {
      return res.status(400).json({ success: false, error: 'Nome de arquivo inválido' });
    }

    const extensao = path.extname(nomeArquivo).toLowerCase();
    if (!['.jpg', '.jpeg', '.png', '.gif', '.bmp', '.webp'].includes(extensao)) {
      return res.status(400).json({ success: false, error: 'Tipo de arquivo inválido' });
    }

    const conteudo = await fs.promises.readFile(path.join(OMR_DEBUG_FOLDER, nomeArquivo));
    res.json({ success: true, url: `data:image/${extensao.substring(1)};base64,${conteudo.toString('base64')}` });

  } catch (error) {
    if (error.code === 'ENOENT') {
      return res.status(404).json({ success: false, error: 'Arquivo não encontrado' });
    }
    logger.error('❌ Erro ao ler imagem OMR:', error);
    res.status(500).json({ success: false, error: 'Erro ao ler imagem: ' + error.message });
  }
});

router.delete('/omr/imagens/:nomeArquivo', authenticateTokenLocal, soSuper, async (req, res) => {
  try {
    const { nomeArquivo } = req.params;

    if (nomeArquivo.includes('..') || nomeArquivo.includes('/') || nomeArquivo.includes('\\')) {
      return res.status(400).json({ success: false, error: 'Nome de arquivo inválido' });
    }

    const filePath = path.join(OMR_DEBUG_FOLDER, nomeArquivo);
    if (!fs.existsSync(filePath)) {
      return res.status(404).json({ success: false, error: 'Arquivo não encontrado' });
    }

    fs.unlinkSync(filePath);

    res.json({ success: true, message: 'Imagem excluída com sucesso!' });

  } catch (error) {
    logger.error('❌ Erro ao excluir imagem:', error);
    res.status(500).json({ success: false, error: 'Erro ao excluir imagem: ' + error.message });
  }
});

router.delete('/omr/limpar', authenticateTokenLocal, soSuper, async (req, res) => {
  try {
    const files = await readdir(OMR_DEBUG_FOLDER);
    let deletados = 0;

    for (const file of files) {
      const filePath = path.join(OMR_DEBUG_FOLDER, file);
      const statFile = await stat(filePath);

      if (statFile.isFile()) {
        fs.unlinkSync(filePath);
        deletados++;
      }
    }

    res.json({
      success: true,
      message: `${deletados} imagens excluídas com sucesso!`,
      total: deletados
    });

  } catch (error) {
    logger.error('❌ Erro ao limpar imagens:', error);
    res.status(500).json({ success: false, error: 'Erro ao limpar imagens: ' + error.message });
  }
});

// ============================================================================
// EXPORTAR ROUTER
// ============================================================================
module.exports = router;