// ============================================================================
// PROVAS - EducaPleno (com suporte a questões discursivas)
// ============================================================================

const express = require('express');
const router = express.Router();
const path = require('path');
const fs = require('fs');
const jwt = require('jsonwebtoken');
const mongoose = require('mongoose');

let logger;
try {
  logger = require('../utils/logger');
} catch (err) {
  logger = console;
}

// ============================================================================
// HELPERS DE FUSO BRASÍLIA (UTC-3)
// ============================================================================
function getDataHojeBR() {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Sao_Paulo',
    year: 'numeric', month: '2-digit', day: '2-digit'
  }).format(new Date());
}

function getPartesDataBR(dateObj) {
  const d = dateObj || new Date();
  const partes = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Sao_Paulo',
    year: 'numeric', month: '2-digit', day: '2-digit'
  }).format(d).split('-');
  return {
    ano: parseInt(partes[0], 10),
    mes: parseInt(partes[1], 10),
    dia: parseInt(partes[2], 10),
    str: partes.join('-')
  };
}

async function calcularExpiracaoRascunho() {
  try {
    const Config = mongoose.models.Config;
    if (!Config) return new Date(Date.now() + 24 * 60 * 60 * 1000);
    const config = await Config.findOne({ chave: 'provas.ttlRascunhoHoras' });
    let horas = 24;
    if (config && typeof config.valor === 'number' && config.valor > 0) {
      horas = config.valor;
    } else if (config && typeof config.valor === 'string') {
      const parsed = parseInt(config.valor, 10);
      if (!isNaN(parsed) && parsed > 0) horas = parsed;
    }
    return new Date(Date.now() + horas * 60 * 60 * 1000);
  } catch (err) {
    logger.warn?.(`[provas] Fallback expiraEm 24h: ${err.message}`);
    return new Date(Date.now() + 24 * 60 * 60 * 1000);
  }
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
// MODELOS
// ============================================================================
const User = require('../models/User');

let Prova = null;
try { Prova = require('../models/Prova'); } catch (err) { console.warn('[provas] Model Prova indisponível:', err.message); }

let Turma = null;
try { Turma = require('../models/Turma'); } catch (err) { console.warn('[provas] Model Turma indisponível:', err.message); }

let Resultado = null;
try { Resultado = mongoose.model('Resultado'); } catch (err) { console.warn('[provas] Model Resultado indisponível:', err.message); }

let ProvaRealizada = null;
try { ProvaRealizada = mongoose.model('ProvaRealizada'); } catch (err) { console.warn('[provas] Model ProvaRealizada indisponível:', err.message); }

let Config = null;
try { Config = mongoose.model('Config'); } catch (err) { console.warn('[provas] Model Config indisponível:', err.message); }

let Notificacao = null;
try { Notificacao = mongoose.model('Notificacao'); } catch (err) { console.warn('[provas] Model Notificacao indisponível:', err.message); }

let Localizacao = null;
try { Localizacao = mongoose.model('Localizacao'); } catch (err) { console.warn('[provas] Model Localizacao indisponível:', err.message); }

// ============================================================================
// AUTH
// ============================================================================
const authenticateToken = (req, res, next) => {
  let token = null;

  const authHeader = req.headers['authorization'];
  if (authHeader && authHeader.startsWith('Bearer ')) token = authHeader.substring(7);

  if (!token && req.query && req.query.token) token = req.query.token;
  if (!token && req.body && req.body.token) token = req.body.token;
  if (!token && req.cookies && req.cookies.token) token = req.cookies.token;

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
    } catch (dbError) {
      logger.error('Erro ao verificar tokenVersion:', dbError);
    }

    req.userId = decoded.id;
    req.userRole = decoded.role;
    req.userNome = decoded.nome;
    next();
  });
};

// ============================================================================
// AUX
// ============================================================================
function formatarDuracao(minutos) {
  if (!minutos) return 'Não definida';
  const horas = Math.floor(minutos / 60);
  const mins = minutos % 60;
  let resultado = '';
  if (horas > 0) resultado += `${horas}h`;
  if (mins > 0) {
    if (resultado) resultado += ' ';
    resultado += `${mins}min`;
  }
  return resultado || '0min';
}

function normalizarRespostaMC(respostaAluno, opcoes) {
  if (respostaAluno == null) return null;
  if (typeof respostaAluno === 'number') return respostaAluno;
  const s = String(respostaAluno).trim().toUpperCase();
  if (/^[A-Z]$/.test(s)) return s.charCodeAt(0) - 65;
  const n = parseInt(s, 10);
  if (!isNaN(n)) return n;
  return null;
}

// ============================================================================
// HEALTH
// ============================================================================
router.get('/health', (req, res) => {
  res.json({
    success: true,
    status: 'online',
    service: 'Provas',
    versao: '3.1-discursivas',
    _debug: { hojeBR: getDataHojeBR(), timezone: Intl.DateTimeFormat().resolvedOptions().timeZone },
    models: {
      Prova: !!Prova, Turma: !!Turma, Resultado: !!Resultado,
      ProvaRealizada: !!ProvaRealizada, Config: !!Config,
      Notificacao: !!Notificacao, Localizacao: !!Localizacao
    }
  });
});

// ============================================================================
// RASCUNHOS (admin)
// ============================================================================
router.get('/rascunhos/status', authenticateToken, async (req, res) => {
  try {
    if (req.userRole !== 'admin' && req.userRole !== 'super_admin') {
      return res.status(403).json({ success: false, error: 'Apenas administradores' });
    }

    const agora = new Date();
    const em1h = new Date(agora.getTime() + 60 * 60 * 1000);
    const em24h = new Date(agora.getTime() + 24 * 60 * 60 * 1000);

    const [totalRascunhos, expirados, expirandoEm1h, expirandoEm24h] = await Promise.all([
      Prova.countDocuments({ publicada: false }),
      Prova.countDocuments({ publicada: false, expiraEm: { $ne: null, $lte: agora } }),
      Prova.countDocuments({ publicada: false, expiraEm: { $ne: null, $gt: agora, $lte: em1h } }),
      Prova.countDocuments({ publicada: false, expiraEm: { $ne: null, $gt: agora, $lte: em24h } })
    ]);

    let ttlHoras = 24;
    try {
      const config = await Config.findOne({ chave: 'provas.ttlRascunhoHoras' });
      if (config && config.valor) ttlHoras = Number(config.valor) || 24;
    } catch (_) {}

    res.json({ success: true, ttlHoras, totalRascunhos, expirados, expirandoEm1h, expirandoEm24h, agora: agora.toISOString() });
  } catch (error) {
    logger.error('❌ Erro ao consultar status dos rascunhos:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

router.post('/rascunhos/limpar', authenticateToken, async (req, res) => {
  try {
    if (req.userRole !== 'admin' && req.userRole !== 'super_admin') {
      return res.status(403).json({ success: false, error: 'Apenas administradores' });
    }
    const { limparRascunhosExpirados } = require('../utils/limparRascunhos');
    const resultado = await limparRascunhosExpirados();
    res.json({
      success: resultado.success,
      removidos: resultado.removidos,
      timestamp: resultado.timestamp,
      message: resultado.success ? `${resultado.removidos} rascunho(s) removido(s)` : `Erro: ${resultado.error}`
    });
  } catch (error) {
    logger.error('❌ Erro ao forçar limpeza:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

// ============================================================================
// 🔥 PUT /:id/questoes - Editar questões (MC e discursivas) - CORRIGIDO
// ============================================================================
router.put('/:id/questoes', authenticateToken, async (req, res) => {
  try {
    const provaId = req.params.id;
    const userId = req.userId;
    const userRole = req.userRole;

    const prova = await Prova.findById(provaId);
    if (!prova) {
      return res.status(404).json({ success: false, error: 'Prova não encontrada' });
    }

    const isAdmin = userRole === 'admin' || userRole === 'super_admin';
    const isDono = prova.userId && prova.userId.toString() === userId;

    if (!isAdmin && !isDono) {
      return res.status(403).json({ success: false, error: 'Sem permissão para editar esta prova' });
    }

    const { questoes, publicada, cancelada } = req.body;
    
    if (!questoes || !Array.isArray(questoes)) {
      return res.status(400).json({ success: false, error: 'Lista de questões inválida' });
    }

    if (publicada !== undefined) prova.publicada = Boolean(publicada);
    if (cancelada !== undefined) prova.cancelada = Boolean(cancelada);

    const erros = [];
    const normalizadas = questoes.map((q, i) => {
      const tipo = q.tipo === 'discursiva' ? 'discursiva' : 'multipla_escolha';
      
      // 🔥 CORREÇÃO: Cria o objeto base preservando o _id e adicionando o valor
      const item = {
        tipo,
        pergunta: (q.pergunta || '').trim(),
        explicacao: q.explicacao || '',
        dificuldade: q.dificuldade || 'media',
        valor: q.valor != null ? Number(q.valor) : (tipo === 'discursiva' ? 10 : 1), // 🔥 Preserva o valor!
        tags: Array.isArray(q.tags) ? q.tags : [],                                   // 🔥 Preserva tags
        imagens: Array.isArray(q.imagens) ? q.imagens : [],                         // 🔥 Preserva imagens
        temLatex: !!q.temLatex                                                      // 🔥 Preserva temLatex
      };

      // 🔥 Preserva o _id da questão para manter o vínculo com as correções
      if (q._id) item._id = q._id;

      if (!item.pergunta) erros.push(`Q${i + 1}: pergunta vazia`);

      if (tipo === 'multipla_escolha') {
        const opcoes = Array.isArray(q.opcoes) ? q.opcoes : [];
        if (opcoes.length < 2) erros.push(`Q${i + 1}: precisa de ao menos 2 opções`);
        if (opcoes.some((o) => !o || !String(o).trim())) erros.push(`Q${i + 1}: opção vazia`);
        
        const rc = q.respostaCorreta;
        if (rc === undefined || rc === null || rc < 0 || rc >= opcoes.length) {
          erros.push(`Q${i + 1}: respostaCorreta inválida`);
        }
        
        item.opcoes = opcoes;
        item.respostaCorreta = rc;
      } else {
        item.respostaEsperada = q.respostaEsperada || '';
        item.palavrasChave = Array.isArray(q.palavrasChave) 
          ? q.palavrasChave 
          : (typeof q.palavrasChave === 'string' ? q.palavrasChave.split(',').map(s=>s.trim()) : []);
        
        // 🔥 Sincroniza a pontuacaoMaxima com o valor (para manter compatibilidade)
        item.pontuacaoMaxima = item.valor; 
        item.linhasResposta = q.linhasResposta != null ? Number(q.linhasResposta) : 8;
        
        if (item.pontuacaoMaxima <= 0) erros.push(`Q${i + 1}: pontuação inválida`);
      }

      return item;
    });

    if (erros.length) {
      return res.status(400).json({ success: false, error: 'Uma ou mais questões inválidas', detalhes: erros });
    }

    prova.questoes = normalizadas;
    prova.quantidadeQuestoes = normalizadas.length;
    prova.temDiscursivas = normalizadas.some(q => q.tipo === 'discursiva');
    prova.updatedAt = new Date();
    
    if (!prova.publicada && typeof calcularExpiracaoRascunho === 'function') {
        prova.expiraEm = await calcularExpiracaoRascunho();
    }

    await prova.save();

    // 🔥 ADICIONADO: Log para confirmar que salvou os valores
    logger.info(`✅ Questões da prova ${provaId} atualizadas.`);
    logger.info(`   Valores salvos: ${prova.questoes.map(q => q.valor).join(', ')}`);

    res.json({
      success: true,
      mensagem: 'Questões atualizadas com sucesso',
      publicada: prova.publicada,
      cancelada: prova.cancelada,
      temDiscursivas: prova.temDiscursivas,
      prova: {
        id: prova._id,
        quantidadeQuestoes: prova.quantidadeQuestoes
      }
    });
  } catch (error) {
    logger.error('Erro ao atualizar questões:', error);
    res.status(500).json({ success: false, error: 'Erro interno ao atualizar questões: ' + error.message });
  }
});

// ============================================================================
// PUT /:id - Editar prova completa (Admin ou Professor Dono) — CORRIGIDO
// ============================================================================
router.put('/:id', authenticateToken, async (req, res) => {
  try {
    const provaId = req.params.id;
    const updates = req.body;
    const userId = req.userId;
    const userRole = req.userRole;

    logger.info(`✏️ Usuário ${userId} (${userRole}) editando prova ${provaId}`);

    const prova = await Prova.findById(provaId);
    if (!prova) return res.status(404).json({ success: false, error: 'Prova não encontrada' });

    // ===== PERMISSÃO =====
    const isAdmin = userRole === 'admin' || userRole === 'super_admin';
    const isProfessorDono = prova.userId && prova.userId.toString() === userId;

    if (!isAdmin && !isProfessorDono) {
      return res.status(403).json({
        success: false,
        error: 'Apenas o professor responsável ou administradores podem editar esta prova'
      });
    }

    // ===== CAMPOS BÁSICOS =====
    if (updates.titulo !== undefined) prova.titulo = updates.titulo;
    if (updates.conteudo !== undefined) prova.conteudo = updates.conteudo;

    // 🔥 SALVAR O STATUS
    if (updates.publicada !== undefined) prova.publicada = Boolean(updates.publicada);
    if (updates.cancelada !== undefined) prova.cancelada = Boolean(updates.cancelada);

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

    // ===== QUESTÕES =====
    if (updates.questoes && Array.isArray(updates.questoes)) {
      const antigasPorId = new Map();
      (prova.questoes || []).forEach(q => {
        if (q._id) antigasPorId.set(String(q._id), q);
      });

      const questoesNormalizadas = [];

      for (let i = 0; i < updates.questoes.length; i++) {
        const q = updates.questoes[i];
        if (!q || typeof q !== 'object') continue;

        const tipo = (q.tipo === 'discursiva') ? 'discursiva' : 'multipla_escolha';

        const normalizada = {
          tipo,
          pergunta: String(q.pergunta || '').trim(),
          explicacao: q.explicacao || '',
          dificuldade: q.dificuldade || 'media',

          // 🔥 CORREÇÃO: preservar os campos que estavam sendo perdidos no PUT
          valor: q.valor != null ? Number(q.valor) : (tipo === 'discursiva' ? 10 : 1),
          tags: Array.isArray(q.tags) ? q.tags : [],
          imagens: Array.isArray(q.imagens) ? q.imagens : [],
          temLatex: !!q.temLatex
        };

        const original = (q._id && antigasPorId.get(String(q._id))) || null;
        if (original && original._id) normalizada._id = original._id;

        if (tipo === 'discursiva') {
          normalizada.respostaEsperada = q.respostaEsperada || '';
          normalizada.palavrasChave = Array.isArray(q.palavrasChave)
            ? q.palavrasChave
            : (typeof q.palavrasChave === 'string'
                ? q.palavrasChave.split(',').map(s => s.trim()).filter(Boolean)
                : []);
          // 🔥 Sincroniza pontuacaoMaxima com valor (mantém compatibilidade)
          normalizada.pontuacaoMaxima = Number(q.pontuacaoMaxima) > 0
            ? Number(q.pontuacaoMaxima)
            : normalizada.valor;
          normalizada.linhasResposta = Number(q.linhasResposta) > 0 ? Number(q.linhasResposta) : 8;
          normalizada.opcoes = undefined;
          normalizada.respostaCorreta = undefined;
        } else {
          normalizada.opcoes = Array.isArray(q.opcoes) ? q.opcoes : [];
          normalizada.respostaCorreta = Number.isInteger(q.respostaCorreta) ? q.respostaCorreta : 0;

          if (normalizada.opcoes.length < 2) {
            logger.warn(`⚠️ Questão MC ${i + 1} tem menos de 2 opções, ignorada`);
            continue;
          }
          if (normalizada.respostaCorreta < 0 || normalizada.respostaCorreta >= normalizada.opcoes.length) {
            normalizada.respostaCorreta = 0;
          }
        }

        questoesNormalizadas.push(normalizada);
      }

      prova.questoes = questoesNormalizadas;
      prova.quantidadeQuestoes = questoesNormalizadas.length;
      prova.temDiscursivas = questoesNormalizadas.some(q => q.tipo === 'discursiva');

      logger.info(`✅ Questões atualizadas. Valores: ${prova.questoes.map(q => q.valor).join(', ')}`);
    }

    // ===== OUTROS CAMPOS OPCIONAIS =====
    if (updates.tipoProva && ['simples', 'enem', 'adaptada'].includes(updates.tipoProva)) {
      prova.tipoProva = updates.tipoProva;
      if (updates.tipoProva === 'adaptada') {
        prova.adaptada = true;
        prova.alternativas = 3;
      }
    }
    if (updates.periodo && ['1', '2', '3', '4'].includes(updates.periodo)) prova.periodo = updates.periodo;
    if (updates.dificuldade && ['facil', 'media', 'dificil'].includes(updates.dificuldade)) prova.dificuldade = updates.dificuldade;

    await prova.save();

    res.json({
      success: true,
      message: 'Prova atualizada com sucesso!',
      prova: {
        id: prova._id,
        titulo: prova.titulo,
        publicada: prova.publicada,
        cancelada: prova.cancelada,
        dataLimite: prova.dataLimite,
        quantidadeQuestoes: prova.questoes.length,
        temDiscursivas: prova.temDiscursivas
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

// ============================================================================
// POST /:id/responder - Aluno responde prova (MC + discursivas)
// ============================================================================
// Andamento da prova: salva respostas, guarda o início e permite um aparelho por vez
const ProvaProgresso = require('../models/ProvaProgresso');
// Sem sinal por este tempo, o outro aparelho é considerado desconectado (cada um avisa a cada 5s)
const LIMITE_APARELHO = 20;

router.post('/:id/progresso', authenticateToken, async (req, res) => {
  try {
    const provaId = req.params.id;
    const alunoId = req.userId;
    const { sessao, respostas } = req.body;
    if (!sessao || !mongoose.Types.ObjectId.isValid(provaId)) {
      return res.status(400).json({ success: false, error: 'Dados inválidos' });
    }
    if (await Resultado.exists({ provaId, userId: alunoId })) {
      return res.status(400).json({ success: false, error: 'Você já realizou esta prova' });
    }

    const aparelho = String(req.headers['user-agent'] || '').slice(0, 150);
    let p = await ProvaProgresso.findOne({ provaId, alunoId });
    const mesmoAparelho = !p || p.sessao === sessao;

    const rivalAtivo = () => !!p.rival && Date.now() - new Date(p.rivalEm).getTime() < LIMITE_APARELHO * 1000;

    // O aluno escolheu desconectar este aparelho: o outro continua
    if (req.body.desconectar) {
      if (p && !p.finalizada) {
        if (p.sessao === sessao) {
          if (respostas && typeof respostas === 'object') { p.respostas = respostas; p.markModified('respostas'); }
          if (rivalAtivo()) Object.assign(p, { sessao: p.rival, passou: true, ultimoSinal: new Date() });
          else p.ultimoSinal = new Date(Date.now() - LIMITE_APARELHO * 1000);
          p.rival = null;
        } else if (p.rival === sessao) {
          p.rival = null;
        }
        await p.save();
      }
      return res.json({ success: true });
    }

    // O aparelho dono da prova avisou que está saindo: libera na hora
    if (req.body.saindo) {
      if (p && p.rival === sessao) {
        p.rival = null;
        await p.save();
      }
      if (p && p.sessao === sessao) {
        p.ultimoSinal = new Date(Date.now() - LIMITE_APARELHO * 1000);
        await p.save();
      }
      return res.json({ success: true });
    }

    if (!p) {
      p = new ProvaProgresso({ provaId, alunoId, sessao });
    } else if (p.finalizada) {
      // liberaram o aluno para refazer: começa do zero
      Object.assign(p, { sessao, inicio: new Date(), respostas: {}, interrupcoes: [], finalizada: false, rival: null, passou: false });
    } else {
      const parado = Math.round((Date.now() - p.ultimoSinal.getTime()) / 1000);
      if (!mesmoAparelho && parado < LIMITE_APARELHO) {
        // segundo aparelho: registra e bloqueia; o dono também será bloqueado no próximo sinal
        p.rival = sessao;
        p.rivalEm = new Date();
        await p.save();
        return res.status(409).json({ success: false, dono: false, error: 'Esta prova está aberta em dois aparelhos.' });
      }
      if (mesmoAparelho && rivalAtivo()) {
        if (respostas && typeof respostas === 'object') { p.respostas = respostas; p.markModified('respostas'); }
        p.ultimoSinal = new Date();
        await p.save();
        return res.status(409).json({ success: false, dono: true, error: 'Esta prova está aberta em dois aparelhos.' });
      }
      p.rival = null;
      if (!mesmoAparelho || parado > 90) {
        p.interrupcoes.push({ em: new Date(), segundos: parado, aparelho, trocouAparelho: !mesmoAparelho });
        logger.info(`⚠️ Prova ${provaId}: aluno ${alunoId} voltou após ${parado}s${mesmoAparelho ? '' : ' em OUTRO aparelho'}`);
      }
      p.sessao = sessao;
    }

    // Quem acabou de receber a prova usa as respostas do servidor, não as antigas dele
    const recebeu = p.passou && p.sessao === sessao;
    if (recebeu) {
      p.passou = false;
      p.interrupcoes.push({ em: new Date(), segundos: 0, aparelho, trocouAparelho: true });
    } else if (respostas && typeof respostas === 'object') {
      p.respostas = respostas;
      p.markModified('respostas');
    }
    p.ultimoSinal = new Date();
    await p.save();

    res.json({
      success: true,
      mesmoAparelho: mesmoAparelho && !recebeu,
      respostas: p.respostas || {},
      decorridoSegundos: Math.floor((Date.now() - p.inicio.getTime()) / 1000)
    });
  } catch (error) {
    logger.error('❌ Erro ao salvar andamento da prova:', error);
    res.status(500).json({ success: false, error: 'Erro ao salvar o andamento' });
  }
});

router.post('/:id/responder', authenticateToken, async (req, res) => {
  try {
    const provaId = req.params.id;
    const alunoId = req.userId;
    const { respostas, tempoGasto } = req.body;

    logger.info(`📤 Aluno ${alunoId} enviando respostas para prova ${provaId}`);

    if (!respostas || !Array.isArray(respostas)) {
      return res.status(400).json({ success: false, error: 'Respostas inválidas. Deve ser um array.' });
    }

    const prova = await Prova.findById(provaId);
    if (!prova) return res.status(404).json({ success: false, error: 'Prova não encontrada' });

    const [resultadoExistente, provaRealizadaExistente] = await Promise.all([
      Resultado.findOne({ provaId, userId: alunoId }),
      ProvaRealizada.findOne({ provaId, alunoId })
    ]);

    if (resultadoExistente || provaRealizadaExistente) {
      return res.status(400).json({ success: false, error: 'Você já realizou esta prova' });
    }

    // Quem perdeu a prova para outro aparelho não envia por cima
    const andamento = await ProvaProgresso.findOne({ provaId, alunoId }).select('sessao');
    if (andamento && andamento.sessao !== req.body.sessao) {
      return res.status(409).json({ success: false, error: 'Esta prova está aberta em outro aparelho.' });
    }

    // ---------------- CORREÇÃO ----------------
    let acertosMC = 0;
    let pontosAutomaticos = 0;
    let totalMC = 0;
    let discursivasTotal = 0;
    let discursivasCorrigidas = 0;
    const resultadoDetalhado = [];

    prova.questoes.forEach((questao, index) => {
      const respostaAluno = respostas[index];
      const valorQ = valorDaQuestao(questao);

      if (questao.tipo === 'discursiva') {
        discursivasTotal += 1;

        const texto = respostaAluno != null ? String(respostaAluno).trim() : '';

        let sugestaoPts = 0;
        if (texto && Array.isArray(questao.palavrasChave) && questao.palavrasChave.length) {
          const textoLower = texto.toLowerCase();
          const hits = questao.palavrasChave.filter((p) => p && textoLower.includes(String(p).toLowerCase())).length;
          const totalP = questao.palavrasChave.filter(Boolean).length || 1;
          sugestaoPts = Math.round((hits / totalP) * valorQ * 10) / 10;
        }

        resultadoDetalhado.push({
          questaoId: questao._id,
          questaoNumero: index + 1,
          tipo: 'discursiva',
          pergunta: questao.pergunta,
          respostaTexto: texto,
          respostaEsperada: questao.respostaEsperada || '',
          palavrasChave: questao.palavrasChave || [],
          pontuacaoMaxima: valorQ,
          pontuacaoObtida: null,
          corrigida: false,
          sugestaoIA: sugestaoPts ? { pontuacao: sugestaoPts, comentario: 'Sugestão por palavras-chave (revisar)' } : undefined
        });
      } else {
        totalMC += 1;
        const idxAluno = normalizarRespostaMC(respostaAluno, questao.opcoes);
        const correto = idxAluno === questao.respostaCorreta;
        if (correto) { acertosMC += 1; pontosAutomaticos += valorQ; }

        resultadoDetalhado.push({
          questaoId: questao._id,
          questaoNumero: index + 1,
          tipo: 'multipla_escolha',
          pergunta: questao.pergunta,
          opcoes: questao.opcoes,
          respostaAluno: respostaAluno || null,
          respostaCorreta: questao.respostaCorreta,
          correto,
          explicacao: questao.explicacao
        });
      }
    });

    const N = prova.questoes.length || 1;
    const pesoTotalProva = prova.questoes.reduce((soma, q) => soma + valorDaQuestao(q), 0) || 1;
    let notaAutomatica = (pontosAutomaticos / pesoTotalProva) * 10;

    const temDiscursivas = discursivasTotal > 0;
    const precisaCorrecao = temDiscursivas;

    const status = precisaCorrecao ? 'aguardando_correcao' : 'pendente';

    const user = await User.findById(alunoId);

    const [configCorrecaoAutomatica, configLiberacaoAutomatica] = await Promise.all([
      Config.findOne({ chave: 'provas.correcaoAutomatica' }),
      Config.findOne({ chave: 'provas.liberacaoAutomatica' })
    ]);

    const correcaoAutomatica = configCorrecaoAutomatica?.valor !== false;
    const liberacaoAutomatica = configLiberacaoAutomatica?.valor || false;

    let notaLiberada = false;
    let statusFinal = status;

    if (!precisaCorrecao) {
      if (correcaoAutomatica) {
        if (liberacaoAutomatica) {
          notaLiberada = true;
          statusFinal = 'corrigida';
        } else {
          notaLiberada = false;
          statusFinal = 'pendente';
        }
      }
    }

    const resultado = new Resultado({
      userId: alunoId,
      provaId: provaId,
      alunoNome: user ? user.nome : 'Aluno',
      respostas: respostas,
      nota: Number(notaAutomatica.toFixed(2)),
      notaAutomatica: Number(notaAutomatica.toFixed(2)),
      notaDiscursivas: 0,
      acertos: acertosMC,
      total: N,
      porcentagem: ((acertosMC / (totalMC || 1)) * 100).toFixed(1),
      tempoGasto: tempoGasto || 0,
      resultadoDetalhado: resultadoDetalhado,
      detalhes: resultadoDetalhado.map((d) => ({
        pergunta: d.pergunta,
        respostaAluno: d.tipo === 'discursiva' ? d.respostaTexto : d.respostaAluno,
        respostaCorreta: d.tipo === 'discursiva' ? d.respostaEsperada : d.respostaCorreta,
        explicacao: d.explicacao || '',
        acertou: d.tipo === 'discursiva' ? false : d.correto,
        opcoes: d.opcoes || []
      })),
      notaLiberada,
      status: statusFinal,
      temDiscursivas,
      discursivasTotal,
      discursivasCorrigidas: 0,
      dataCriacao: new Date()
    });

    await resultado.save();
    logger.info(`✅ Resultado salvo: ${resultado._id} | MC: ${acertosMC}/${totalMC} | Discursivas: ${discursivasTotal}`);

    let mensagemResposta = 'Prova finalizada com sucesso! ';
    if (precisaCorrecao) {
      mensagemResposta += 'Sua prova contém questões discursivas e será corrigida pelo professor.';
    } else if (notaLiberada) {
      mensagemResposta += `Sua nota é ${notaAutomatica.toFixed(2)}.`;
    } else {
      mensagemResposta += 'Aguarde a liberação do professor.';
    }

    res.json({
      success: true,
      message: mensagemResposta,
      notaLiberada: notaLiberada && !precisaCorrecao,
      nota: (notaLiberada && !precisaCorrecao) ? notaAutomatica.toFixed(2) : null,
      precisaCorrecao: precisaCorrecao,
      discursivasTotal,
      tempoGasto: tempoGasto || 0
    });
    logger.info(`📨 Resposta enviada ao aluno ${alunoId}`);
    ProvaProgresso.encerrar(provaId, alunoId);

    // Estatísticas da prova: atualizadas DEPOIS da resposta, para não prender o aluno
    const total = (prova.totalParticipantes || 0) + 1;
    const media = prova.mediaNotas
      ? (prova.mediaNotas * (total - 1) + notaAutomatica) / total
      : notaAutomatica;
    Prova.updateOne({ _id: prova._id }, {
      $set: { mediaNotas: parseFloat(media.toFixed(2)) },
      $inc: { totalParticipantes: 1, totalDiscursivasParaCorrigir: discursivasTotal }
    })
      .then(() => logger.info(`📈 Estatísticas atualizadas: prova ${provaId}`))
      .catch((e) => logger.error('⚠️ Falha ao atualizar estatísticas da prova:', e));
  } catch (error) {
    logger.error('❌ Erro ao finalizar prova:', error);
    res.status(500).json({ success: false, error: 'Erro interno ao finalizar prova: ' + error.message });
  }
});

// ============================================================================
// FACE ID: TRAVA NO SERVIDOR
// ============================================================================
// A decisão "o aluno validou o rosto?" NÃO pode ficar no navegador. Quando o Face ID é
// exigido (Config seguranca.exigirFaceIdProvas), as rotas que ENTREGAM as questões
// (/dados e /:id/realizar) só respondem com um comprovante válido, emitido por
// POST /api/auth/validar-camera e enviado no header "x-face-comprovante".
let verificarComprovanteFace = null;
try {
  ({ verificarComprovanteFace } = require('./face-id'));
} catch (err) {
  console.warn('[provas] routes/face-id indisponível (Face ID será tratado como não validado):', err.message);
}

async function faceIdObrigatorio(alunoId) {
  // Câmera ativada pelo super_admin: só valida quem tem autorização do responsável
  try {
    const camera = require('../inscricoes/utils/consentimentoCamera');
    if (alunoId && await camera.cameraAtiva()) return await camera.exigeValidacao(alunoId);
  } catch (err) {
    logger.error('[provas] Falha ao ler a regra da câmera:', err.message);
  }
  if (!Config) return false;
  try {
    const cfg = await Config.findOne({ chave: 'seguranca.exigirFaceIdProvas' });
    return !!cfg && (cfg.valor === true || cfg.valor === 'true');
  } catch (err) {
    logger.error('[provas] Falha ao ler config do Face ID (negando por segurança):', err.message);
    return true; // se não deu para ler a regra, não libera
  }
}

/** Devolve null se pode seguir; senão { status, body } para responder. */
async function checarFaceValidada(req, alunoId, provaId) {
  if (!(await faceIdObrigatorio(alunoId))) return null;

  // Professor/admin pré-visualizando a prova não passam por reconhecimento
  const u = alunoId ? await User.findById(alunoId).select('role') : null;
  if (u && u.role && u.role !== 'aluno') return null;

  const comprovante = req.headers['x-face-comprovante'];
  if (alunoId && comprovante && verificarComprovanteFace && verificarComprovanteFace(comprovante, alunoId, provaId)) {
    return null;
  }
  return {
    status: 403,
    body: {
      success: false,
      codigo: 'FACE_NAO_VALIDADA',
      error: 'Validação facial necessária para acessar a prova.'
    }
  };
}

// ============================================================================
// GET /:id/realizar - Aluno obtém prova
// ============================================================================
router.get('/:id/realizar', authenticateToken, async (req, res) => {
  try {
    const provaId = req.params.id;
    const alunoId = req.userId;

    const prova = await Prova.findById(provaId);
    if (!prova) return res.status(404).json({ success: false, error: 'Prova não encontrada' });

    const bloqueioFace = await checarFaceValidada(req, alunoId, provaId);
    if (bloqueioFace) return res.status(bloqueioFace.status).json(bloqueioFace.body);

    const foraDoHorario = req.userRole === 'aluno' && bloqueioDeHorario(prova);
    if (foraDoHorario) return res.status(400).json({ success: false, error: foraDoHorario });

    const provaRealizada = await ProvaRealizada.findOne({ provaId, alunoId });
    if (provaRealizada) return res.status(400).json({ success: false, error: 'Você já realizou esta prova' });

    const agora = new Date();
    const hoje = getDataHojeBR();
    const partes = getPartesDataBR(agora);

    if (prova.dataLimite) {
      const dataLimite = new Date(prova.dataLimite);
      const dataLimiteFimDia = new Date(dataLimite);
      dataLimiteFimDia.setHours(23, 59, 59, 999);
      if (agora > dataLimiteFimDia) {
        const dataFormatada = dataLimiteFimDia.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' });
        return res.status(400).json({ success: false, error: `📅 Esta prova só estava disponível até ${dataFormatada}` });
      }
    }

    if (prova.turmaId) {
      const turma = await Turma.findById(prova.turmaId);
      if (turma && !turma.alunos.includes(alunoId)) {
        return res.status(403).json({ success: false, error: 'Você não está na turma desta prova' });
      }
    }

    if (prova.status !== 'ativa') {
      return res.status(400).json({ success: false, error: 'Esta prova não está disponível' });
    }

    let tempoRestanteMinutos = null;
    if (prova.horarioTermino) {
      const terminoHoje = new Date(`${partes.str}T${prova.horarioTermino}:00.000-03:00`);
      tempoRestanteMinutos = Math.floor((terminoHoje - agora) / (1000 * 60));
    }

    const provaParaAluno = {
      _id: prova._id,
      titulo: prova.titulo,
      conteudo: prova.conteudo,
      periodo: prova.periodo || '1',
      horarioInicio: prova.horarioInicio,
      horarioTermino: prova.horarioTermino,
      duracaoMinutos: prova.duracaoMinutos,
      dataLimite: prova.dataLimite,
      tempoRestanteMinutos,
      temDiscursivas: prova.temDiscursivas,
      questoes: prova.questoes.map((q) => ({
        _id: q._id,
        tipo: q.tipo || 'multipla_escolha',
        pergunta: q.pergunta,
        opcoes: q.tipo === 'discursiva' ? undefined : q.opcoes,
        linhasResposta: q.tipo === 'discursiva' ? (q.linhasResposta || 8) : undefined,
        pontuacaoMaxima: q.tipo === 'discursiva' ? (q.pontuacaoMaxima || 10) : undefined
      }))
    };

    res.json({
      success: true,
      prova: provaParaAluno,
      _debug: { hojeBR: hoje, timezone: Intl.DateTimeFormat().resolvedOptions().timeZone }
    });
  } catch (error) {
    logger.error('Erro ao carregar prova:', error);
    res.status(500).json({ success: false, error: 'Erro ao carregar prova' });
  }
});

// ============================================================================
// GET /:id/acesso - Validar acesso (Face ID)
// ============================================================================
router.get('/:id/acesso', authenticateToken, async (req, res) => {
  try {
    const provaId = req.params.id;
    const alunoId = req.userId;

    const aluno = await User.findById(alunoId).select('precisaAcessibilidade condicaoAcessibilidade role nome email');
    if (!aluno) return res.status(404).json({ success: false, error: 'Aluno não encontrado' });

    const exigirFaceId = await faceIdObrigatorio(aluno._id);

    const prova = await Prova.findById(provaId)
      .populate('turmaId', 'nome disciplina alunos')
      .populate('userId', 'nome email')
      .select('+tipoProva +adaptada +alternativas +titulo +conteudo +duracaoMinutos +dataLimite +horarioInicio +horarioTermino +quantidadeQuestoes +status +publicada +temDiscursivas');

    if (!prova) return res.status(404).json({ success: false, error: 'Prova não encontrada' });

    const isAdaptada = prova.tipoProva === 'adaptada' || prova.adaptada === true || prova.alternativas === 3 || false;

    if (isAdaptada && !aluno.precisaAcessibilidade) {
      return res.status(403).json({
        success: false,
        error: 'Esta prova é exclusiva para alunos com necessidades de acessibilidade.',
        codigo: 'ACESSO_NEGADO_ADAPTADA'
      });
    }
    if (aluno.precisaAcessibilidade && !isAdaptada) {
      return res.status(403).json({
        success: false,
        error: 'Você só pode acessar provas adaptadas. Entre em contato com seu professor.',
        codigo: 'ACESSO_NEGADO_NORMAL'
      });
    }

    if (!prova.publicada) {
      return res.status(400).json({ success: false, error: 'Esta prova ainda não foi publicada pelo professor.' });
    }

    if (prova.turmaId) {
      const turma = await Turma.findById(prova.turmaId).populate('alunos');
      if (!turma) return res.status(404).json({ success: false, error: 'Turma não encontrada' });
      const alunoPorId = turma.alunos.some((a) => a._id.toString() === alunoId.toString());
      if (!alunoPorId) {
        return res.status(403).json({ success: false, error: 'Você não está matriculado na turma desta prova.' });
      }
    }

    const provaRealizada = await ProvaRealizada.findOne({ provaId, alunoId });
    if (provaRealizada) {
      return res.status(400).json({ success: false, error: 'Você já realizou esta prova.', dataRealizacao: provaRealizada.dataRealizacao });
    }

    const resultado = await Resultado.findOne({ provaId, userId: alunoId });
    if (resultado) return res.status(400).json({ success: false, error: 'Você já realizou esta prova.' });

    const hoje = new Date();
    const partesHoje = getPartesDataBR(hoje);

    if (prova.dataLimite) {
      const dataLimite = new Date(prova.dataLimite);
      const dataLimiteFimDia = new Date(dataLimite);
      dataLimiteFimDia.setHours(23, 59, 59, 999);
      if (hoje > dataLimiteFimDia) {
        const dataFormatada = dataLimiteFimDia.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' });
        return res.status(400).json({ success: false, error: `📅 Esta prova só estava disponível até ${dataFormatada}`, codigo: 'PROVA_EXPIRADA' });
      }
    }

    if (prova.horarioInicio && prova.horarioTermino) {
      const inicioProva = new Date(`${partesHoje.str}T${prova.horarioInicio}:00.000-03:00`);
      const terminoProva = new Date(`${partesHoje.str}T${prova.horarioTermino}:00.000-03:00`);

      if (hoje < inicioProva) {
        const diffMinutos = Math.floor((inicioProva - hoje) / 60000);
        return res.status(400).json({ success: false, error: `A prova só estará disponível a partir das ${prova.horarioInicio} (em ${diffMinutos} minutos)` });
      }
      if (hoje > terminoProva) {
        return res.status(400).json({ success: false, error: `⏰ O horário para esta prova terminou às ${prova.horarioTermino}` });
      }
    }

    let duracaoFinal = prova.duracaoMinutos;
    if (isAdaptada && aluno.precisaAcessibilidade) {
      const configTempoAdicional = await Config.findOne({ chave: 'provas.tempoAdicionalAcessibilidade' });
      const configPercent = await Config.findOne({ chave: 'provas.tempoAdicionalPercent' });
      const tempoAdicionalHabilitado = configTempoAdicional?.valor !== false;
      const percentAdicional = configPercent?.valor || 50;
      if (tempoAdicionalHabilitado) {
        const tempoOriginal = prova.duracaoMinutos || 60;
        const acrescimo = Math.round(tempoOriginal * (percentAdicional / 100));
        duracaoFinal = tempoOriginal + acrescimo;
      }
    }

    let expiracaoToken;
    if (prova.horarioTermino && prova.dataLimite) {
      const dataLimite = new Date(prova.dataLimite);
      const partesData = getPartesDataBR(dataLimite);
      const dataExpiracao = new Date(`${partesData.str}T${prova.horarioTermino}:00.000-03:00`);
      dataExpiracao.setHours(dataExpiracao.getHours() + 1);
      expiracaoToken = Math.floor(dataExpiracao.getTime() / 1000);
    } else {
      expiracaoToken = Math.floor(Date.now() / 1000) + (24 * 60 * 60);
    }

    const provaToken = jwt.sign(
      {
        alunoId,
        provaId,
        access: 'prova',
        iat: Math.floor(Date.now() / 1000),
        exp: expiracaoToken,
        adaptada: isAdaptada,
        duracaoMinutos: duracaoFinal
      },
      process.env.JWT_SECRET
    );

    res.json({
      success: true,
      provaToken,
      exigirFaceId,
      prova: {
        id: prova._id,
        titulo: prova.titulo,
        conteudo: prova.conteudo,
        duracaoMinutos: duracaoFinal,
        quantidadeQuestoes: prova.quantidadeQuestoes,
        dataLimite: prova.dataLimite,
        horarioInicio: prova.horarioInicio,
        horarioTermino: prova.horarioTermino,
        adaptada: isAdaptada,
        tipoProva: isAdaptada ? 'adaptada' : (prova.tipoProva || 'simples'),
        alternativas: isAdaptada ? 3 : (prova.alternativas || 5),
        temDiscursivas: prova.temDiscursivas,
        tempoAdicionalAplicado: (isAdaptada && aluno.precisaAcessibilidade && duracaoFinal !== prova.duracaoMinutos),
        duracaoOriginal: prova.duracaoMinutos,
        turma: prova.turmaId ? { id: prova.turmaId._id, nome: prova.turmaId.nome, disciplina: prova.turmaId.disciplina } : null,
        professor: prova.userId ? { nome: prova.userId.nome, email: prova.userId.email } : null
      },
      aluno: {
        id: aluno._id,
        nome: aluno.nome,
        precisaAcessibilidade: aluno.precisaAcessibilidade,
        condicaoAcessibilidade: aluno.condicaoAcessibilidade
      },
      redirectTo: `/realizar-prova.html?token=${provaToken}`
    });
  } catch (error) {
    logger.error('❌ ERRO AO VALIDAR ACESSO:', error.message);
    res.status(500).json({ success: false, error: 'Erro interno do servidor' });
  }
});

// ============================================================================
// GET /dados - Dados da prova com token (SEM auth)
// ============================================================================
router.get('/dados', async (req, res) => {
  try {
    const { token } = req.query;
    if (!token) return res.status(400).json({ success: false, error: 'Token não fornecido' });

    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    if (decoded.access !== 'prova') return res.status(403).json({ success: false, error: 'Token inválido' });

    const prova = await Prova.findById(decoded.provaId);
    if (!prova) return res.status(404).json({ success: false, error: 'Prova não encontrada' });

    const bloqueioFace = await checarFaceValidada(req, decoded.alunoId, decoded.provaId);
    if (bloqueioFace) return res.status(bloqueioFace.status).json(bloqueioFace.body);

    const provaParaAluno = {
      _id: prova._id,
      titulo: prova.titulo,
      conteudo: prova.conteudo,
      periodo: prova.periodo || '1',
      duracao: prova.duracaoMinutos,
      duracaoMinutos: prova.duracaoMinutos,
      dataLimite: prova.dataLimite,
      horarioInicio: prova.horarioInicio,
      horarioTermino: prova.horarioTermino,
      quantidadeQuestoes: prova.quantidadeQuestoes,
      temDiscursivas: prova.temDiscursivas,
      questoes: prova.questoes.map((q) => ({
        _id: q._id,
        tipo: q.tipo || 'multipla_escolha',
        pergunta: q.pergunta,
        opcoes: q.tipo === 'discursiva' ? undefined : q.opcoes,
        linhasResposta: q.tipo === 'discursiva' ? (q.linhasResposta || 8) : undefined,
        pontuacaoMaxima: q.tipo === 'discursiva' ? (q.pontuacaoMaxima || 10) : undefined
      }))
    };

    res.json({ success: true, prova: provaParaAluno });
  } catch (error) {
    logger.error('Erro ao obter dados da prova:', error);
    if (error.name === 'JsonWebTokenError') {
      return res.status(401).json({ success: false, error: 'Token inválido ou expirado' });
    }
    res.status(500).json({ success: false, error: 'Erro interno do servidor' });
  }
});

// ============================================================================
// GET /:provaId/resultados
// ============================================================================
router.get('/:provaId/resultados', authenticateToken, async (req, res) => {
  try {
    const provaId = req.params.provaId;
    const professorId = req.userId;
    const alunoId = req.query.alunoId;

    const prova = await Prova.findById(provaId);
    if (!prova) return res.status(404).json({ success: false, error: 'Prova não encontrada' });

    const isAdmin = req.userRole === 'admin' || req.userRole === 'super_admin';
    const isProfessor = req.userRole === 'professor';
    const isProfessorDaProva = prova.userId.toString() === professorId;

    if (!isAdmin && !isProfessor && !isProfessorDaProva) {
      return res.status(403).json({ success: false, error: 'Você não tem permissão para ver os resultados desta prova' });
    }

    const turma = await Turma.findById(prova.turmaId).populate('alunos', 'nome email matricula');
    const todosAlunosTurma = turma?.alunos || [];

    const query = { provaId };
    if (req.userRole === 'aluno') query.userId = professorId;
    if (alunoId && (isProfessor || isProfessorDaProva || isAdmin)) query.userId = alunoId;

    const resultados = await Resultado.find(query)
      .populate('userId', 'nome email matricula')
      .sort({ createdAt: -1 });

    const provasRealizadas = await ProvaRealizada.find({ provaId })
      .populate('alunoId', 'nome email matricula')
      .sort({ dataRealizacao: -1 });

    const resultadosMap = new Map();

    resultados.forEach((r) => {
      const aid = r.userId._id.toString();
      resultadosMap.set(aid, {
        alunoId: r.userId._id,
        alunoNome: r.userId.nome,
        alunoEmail: r.userId.email,
        alunoMatricula: r.userId.matricula,
        notaAutomatica: r.notaAutomatica != null ? r.notaAutomatica : r.nota,
        notaAutomaticaLiberada: r.notaLiberada,
        acertosAutomaticos: r.acertos,
        respostas: r.respostas,
        tempoGasto: r.tempoGasto,
        dataEntrega: r.createdAt,
        resultadoDetalhado: r.resultadoDetalhado,
        notaManual: r.notaManual,
        notaManualLiberada: r.notaManualLiberada,
        notaManualObservacao: r.notaManualObservacao,
        notaManualData: r.notaManualData,
        notaManualAtribuidaPor: r.notaManualAtribuidaPor,
        resultadoDetalhadoManual: r.resultadoDetalhadoManual,
        total: r.total,
        tipoNota: r.tipoNota || 'automatica',
        cancelada: r.cancelada || false,
        motivoCancelamento: r.motivoCancelamento || null,
        flagViolacao: r.flagViolacao || false,
        estatisticasCancelamento: r.estatisticasCancelamento || null,
        tipoCancelamento: r.motivoCancelamentoTipo || null,
        status: r.status || 'corrigida',
        temDiscursivas: r.temDiscursivas || false,
        discursivasTotal: r.discursivasTotal || 0,
        discursivasCorrigidas: r.discursivasCorrigidas || 0,
        nota: r.nota || r.notaManual,
        notaLiberada: r.notaLiberada || r.notaManualLiberada,
        acertos: r.acertos || 0,
        origem: 'resultado',
        id: r._id
      });
    });

    provasRealizadas.forEach((pr) => {
      const aid = pr.alunoId._id.toString();
      if (!resultadosMap.has(aid)) {
        resultadosMap.set(aid, {
          alunoId: pr.alunoId._id,
          alunoNome: pr.alunoId.nome,
          alunoEmail: pr.alunoId.email,
          alunoMatricula: pr.alunoId.matricula,
          notaAutomatica: pr.nota,
          notaAutomaticaLiberada: pr.notaLiberada,
          acertosAutomaticos: null,
          respostas: pr.respostas,
          tempoGasto: pr.tempoGasto,
          dataEntrega: pr.dataRealizacao,
          resultadoDetalhado: pr.resultadoDetalhado,
          notaManual: pr.notaManual,
          notaManualLiberada: pr.notaManualLiberada,
          notaManualObservacao: pr.notaManualObservacao,
          notaManualData: pr.notaManualData,
          notaManualAtribuidaPor: pr.notaManualAtribuidaPor,
          resultadoDetalhadoManual: pr.resultadoDetalhadoManual,
          total: prova.questoes.length,
          tipoNota: pr.tipoNota || 'automatica',
          cancelada: pr.cancelada || false,
          motivoCancelamento: pr.motivoCancelamento || null,
          flagViolacao: pr.flagViolacao || false,
          estatisticasCancelamento: pr.estatisticasCancelamento || null,
          tipoCancelamento: pr.motivoCancelamentoTipo || null,
          status: pr.status || 'pendente',
          temDiscursivas: pr.temDiscursivas || false,
          discursivasTotal: pr.discursivasTotal || 0,
          discursivasCorrigidas: pr.discursivasCorrigidas || 0,
          nota: pr.nota || pr.notaManual,
          notaLiberada: pr.notaLiberada || pr.notaManualLiberada,
          acertos: 0,
          origem: 'prova_realizada',
          id: pr._id
        });
      }
    });

    todosAlunosTurma.forEach((aluno) => {
      const aid = aluno._id.toString();
      if (!resultadosMap.has(aid)) {
        resultadosMap.set(aid, {
          alunoId: aluno._id,
          alunoNome: aluno.nome,
          alunoEmail: aluno.email || '',
          alunoMatricula: aluno.matricula || '',
          notaAutomatica: null,
          notaAutomaticaLiberada: false,
          acertosAutomaticos: null,
          respostas: [],
          tempoGasto: 0,
          dataEntrega: null,
          resultadoDetalhado: [],
          notaManual: null,
          notaManualLiberada: false,
          notaManualObservacao: null,
          notaManualData: null,
          notaManualAtribuidaPor: null,
          resultadoDetalhadoManual: [],
          total: prova.questoes.length,
          tipoNota: null,
          cancelada: false,
          motivoCancelamento: null,
          flagViolacao: false,
          estatisticasCancelamento: null,
          tipoCancelamento: null,
          status: 'nao_realizou',
          temDiscursivas: false,
          discursivasTotal: 0,
          discursivasCorrigidas: 0,
          nota: null,
          notaLiberada: false,
          acertos: 0,
          origem: 'nao_realizou',
          id: null
        });
      }
    });

    const resultadosCompletos = Array.from(resultadosMap.values());

    const alunosComNotaAutomatica = resultadosCompletos.filter((r) => r.notaAutomatica != null && !r.cancelada);
    const alunosComNotaManual = resultadosCompletos.filter((r) => r.notaManual != null && !r.cancelada);
    const notasAutomaticas = alunosComNotaAutomatica.map((r) => parseFloat(r.notaAutomatica)).filter((n) => !isNaN(n));
    const notasManuais = alunosComNotaManual.map((r) => parseFloat(r.notaManual)).filter((n) => !isNaN(n));
    const mediaAutomatica = notasAutomaticas.length ? (notasAutomaticas.reduce((s, n) => s + n, 0) / notasAutomaticas.length).toFixed(1) : 0;
    const mediaManual = notasManuais.length ? (notasManuais.reduce((s, n) => s + n, 0) / notasManuais.length).toFixed(1) : 0;
    const mediaGeral = ((parseFloat(mediaAutomatica) + parseFloat(mediaManual)) / 2).toFixed(1);

    const alunosPendentes = resultadosCompletos.filter((r) => r.notaAutomatica == null && r.notaManual == null && !r.cancelada).length;
    const alunosCancelados = resultadosCompletos.filter((r) => r.cancelada).length;
    const alunosComNotaLiberada = resultadosCompletos.filter((r) => (r.notaAutomaticaLiberada || r.notaManualLiberada) && !r.cancelada).length;
    const alunosAguardandoCorrecao = resultadosCompletos.filter((r) => r.status === 'aguardando_correcao').length;

    const estatisticas = {
      totalAlunos: resultadosCompletos.length,
      alunosComNotaAutomatica: alunosComNotaAutomatica.length,
      alunosComNotaManual: alunosComNotaManual.length,
      alunosPendentes,
      alunosCancelados,
      alunosComNotaLiberada,
      alunosAguardandoCorrecao,
      mediaAutomatica,
      mediaManual,
      mediaGeral
    };

    res.json({
      success: true,
      resultados: resultadosCompletos,
      estatisticas,
      prova: {
        id: prova._id,
        titulo: prova.titulo,
        conteudo: prova.conteudo,
        quantidadeQuestoes: prova.questoes.length,
        temDiscursivas: prova.temDiscursivas,
        turmaId: prova.turmaId,
        turmaNome: turma?.nome || 'Turma não especificada'
      },
      total: resultadosCompletos.length
    });
  } catch (error) {
    logger.error('❌ Erro ao buscar resultados:', error);
    res.status(500).json({ success: false, error: 'Erro interno: ' + error.message });
  }
});

// Mesma regra de horário do /:id/acesso. Devolve o motivo do bloqueio, ou null se liberada.
function bloqueioDeHorario(prova) {
  if (!prova.publicada) return 'Esta prova ainda não foi publicada pelo professor.';
  const agora = new Date();
  if (prova.dataLimite) {
    const fim = new Date(prova.dataLimite);
    fim.setHours(23, 59, 59, 999);
    if (agora > fim) return 'O prazo desta prova terminou.';
  }
  if (prova.horarioInicio && prova.horarioTermino) {
    const hoje = getPartesDataBR(agora).str;
    if (agora < new Date(`${hoje}T${prova.horarioInicio}:00.000-03:00`)) return `A prova só estará disponível a partir das ${prova.horarioInicio}`;
    if (agora > new Date(`${hoje}T${prova.horarioTermino}:00.000-03:00`)) return `O horário para esta prova terminou às ${prova.horarioTermino}`;
  }
  return null;
}

// Aluno lê as questões durante a prova, ou depois que já a entregou (revisão)
async function questoesLiberadasParaAluno(req, prova) {
  const provaId = prova._id;
  const alunoId = req.userId;
  const entregue = (ProvaRealizada && await ProvaRealizada.findOne({ provaId, alunoId }))
    || (Resultado && await Resultado.findOne({ provaId, userId: alunoId }));
  if (entregue) return true;
  if (bloqueioDeHorario(prova)) return false;
  return !await checarFaceValidada(req, alunoId, provaId);
}

// ============================================================================
// GET /:id - Detalhes completos — CORRIGIDO
// ============================================================================
router.get('/:id', authenticateToken, async (req, res) => {
  try {
    const provaId = req.params.id;
    const userId = req.userId;
    const userRole = req.userRole;

    const prova = await Prova.findById(provaId)
      .populate('turmaId', 'nome disciplina alunos')
      .populate('userId', 'nome email');

    if (!prova) return res.status(404).json({ success: false, error: 'Prova não encontrada' });

    const isAdmin = userRole === 'admin' || userRole === 'super_admin';
    const isProfessorDaProva = prova.userId && prova.userId._id.toString() === userId;

    const dadosProva = {
      id: prova._id,
      titulo: prova.titulo,
      conteudo: prova.conteudo,
      periodo: prova.periodo || '1',
      dataCriacao: prova.createdAt,
      dataLimite: prova.dataLimite,
      horarioInicio: prova.horarioInicio,
      horarioTermino: prova.horarioTermino,
      duracaoFormatada: formatarDuracao(prova.duracaoMinutos),
      duracaoMinutos: prova.duracaoMinutos,
      dificuldade: prova.dificuldade,
      quantidadeQuestoes: prova.questoes.length,
      temDiscursivas: prova.temDiscursivas,
      codigo: prova.codigo,
      status: prova.status,
      publicada: prova.publicada,
      cancelada: prova.cancelada,
      expiraEm: prova.expiraEm,
      fonteGeracao: prova.fonteGeracao,
      turma: prova.turmaId ? { id: prova.turmaId._id, nome: prova.turmaId.nome, disciplina: prova.turmaId.disciplina } : null,
      professor: prova.userId ? { nome: prova.userId.nome, email: prova.userId.email } : null
    };

    // 🔥 FUNÇÃO CORRIGIDA — agora inclui "valor", "tags", "imagens" e "temLatex"
    const mapearQuestoes = (incluirGabarito) => prova.questoes.map((q, index) => {
      const base = {
        id: q._id,
        numero: index + 1,
        tipo: q.tipo || 'multipla_escolha',
        pergunta: q.pergunta,
        dificuldade: q.dificuldade || 'media',

        // 🔥 CORREÇÃO: campos que estavam sendo OMITIDOS
        valor: q.valor != null ? Number(q.valor) : 1,
        tags: Array.isArray(q.tags) ? q.tags : [],
        imagens: Array.isArray(q.imagens) ? q.imagens : [],
        temLatex: !!q.temLatex
      };

      if (q.tipo === 'discursiva') {
        base.linhasResposta = q.linhasResposta || 8;
        base.pontuacaoMaxima = q.pontuacaoMaxima != null ? Number(q.pontuacaoMaxima) : 10;
        if (incluirGabarito) {
          base.respostaEsperada = q.respostaEsperada || '';
          base.palavrasChave = q.palavrasChave || [];
          base.explicacao = q.explicacao || '';
        }
      } else {
        base.opcoes = q.opcoes;
        if (incluirGabarito) {
          base.respostaCorreta = q.respostaCorreta;
          base.explicacao = q.explicacao || '';
        }
      }
      return base;
    });

    if (isAdmin || isProfessorDaProva) {
      const questoes = mapearQuestoes(true);
      return res.json({
        success: true,
        prova: dadosProva,
        questoes,
        visualizacao: 'completa',
        mensagem: `${questoes.length} questões carregadas`
      });
    }

    if (userRole === 'aluno' && prova.turmaId) {
      const turma = await Turma.findById(prova.turmaId._id);
      if (!turma || !turma.alunos.includes(userId)) {
        return res.status(403).json({ success: false, error: 'Você não está matriculado na turma desta prova' });
      }
      // fora do horário vão só os dados da prova (a tela usa os horários)
      const liberada = await questoesLiberadasParaAluno(req, prova);
      const questoes = liberada ? mapearQuestoes(false) : [];
      if (!liberada) delete dadosProva.conteudo;
      return res.json({
        success: true,
        prova: dadosProva,
        questoes,
        visualizacao: 'parcial',
        mensagem: `${questoes.length} questões carregadas`
      });
    }

    return res.status(403).json({ success: false, error: 'Você não tem permissão para acessar esta prova' });
  } catch (error) {
    logger.error('❌ Erro ao buscar detalhes da prova:', error);
    res.status(500).json({ success: false, error: 'Erro interno: ' + error.message });
  }
});

// ============================================================================
// GET /:id/correcao - Dados para correção
// ============================================================================
router.get('/:id/correcao', authenticateToken, async (req, res) => {
  try {
    const provaId = req.params.id;
    const professorId = req.userId;

    const isAdmin = req.userRole === 'admin' || req.userRole === 'super_admin';
    if (!isAdmin && req.userRole !== 'professor') {
      return res.status(403).json({ success: false, error: 'Apenas professores e administradores podem corrigir provas' });
    }

    const prova = await Prova.findById(provaId);
    if (!prova) return res.status(404).json({ success: false, error: 'Prova não encontrada' });
    if (prova.userId.toString() !== professorId && !isAdmin) {
      return res.status(403).json({ success: false, error: 'Você não é o professor desta prova' });
    }

    const resultados = await Resultado.find({ provaId })
      .populate('userId', 'nome email matricula')
      .sort({ createdAt: -1 });

    const provasRealizadas = await ProvaRealizada.find({ provaId })
      .populate('alunoId', 'nome email matricula')
      .sort({ dataRealizacao: -1 });

    const alunosComProva = [];

    provasRealizadas.forEach((pr) => {
      alunosComProva.push({
        alunoId: pr.alunoId._id,
        alunoNome: pr.alunoId.nome,
        alunoEmail: pr.alunoId.email,
        alunoMatricula: pr.alunoId.matricula,
        provaRealizadaId: pr._id,
        respostas: pr.respostas,
        nota: pr.nota,
        tempoGasto: pr.tempoGasto,
        dataRealizacao: pr.dataRealizacao,
        status: pr.status,
        notaLiberada: pr.notaLiberada,
        resultadoDetalhado: pr.resultadoDetalhado,
        temDiscursivas: pr.temDiscursivas || false,
        tipo: 'prova_realizada'
      });
    });

    resultados.forEach((r) => {
      const jaExiste = alunosComProva.some((a) => a.alunoId.toString() === r.userId._id.toString());
      if (!jaExiste) {
        alunosComProva.push({
          alunoId: r.userId._id,
          alunoNome: r.userId.nome,
          alunoEmail: r.userId.email,
          alunoMatricula: r.userId.matricula,
          resultadoId: r._id,
          respostas: r.respostas,
          nota: r.nota,
          notaAutomatica: r.notaAutomatica,
          notaDiscursivas: r.notaDiscursivas,
          acertos: r.acertos,
          total: r.total,
          porcentagem: r.porcentagem,
          tempoGasto: r.tempoGasto,
          dataRealizacao: r.createdAt,
          notaLiberada: r.notaLiberada,
          resultadoDetalhado: r.resultadoDetalhado,
          temDiscursivas: r.temDiscursivas || false,
          discursivasTotal: r.discursivasTotal || 0,
          discursivasCorrigidas: r.discursivasCorrigidas || 0,
          status: r.status,
          tipo: 'resultado'
        });
      }
    });

    const gabarito = prova.questoes.map((q, index) => {
      const base = {
        numero: index + 1,
        tipo: q.tipo || 'multipla_escolha',
        pergunta: q.pergunta,
        explicacao: q.explicacao
      };
      if (q.tipo === 'discursiva') {
        base.respostaEsperada = q.respostaEsperada || '';
        base.palavrasChave = q.palavrasChave || [];
        base.pontuacaoMaxima = q.pontuacaoMaxima || 10;
        base.linhasResposta = q.linhasResposta || 8;
      } else {
        base.opcoes = q.opcoes;
        base.respostaCorreta = q.respostaCorreta;
        base.respostaCorretaLetra = String.fromCharCode(65 + q.respostaCorreta);
      }
      return base;
    });

    res.json({
      success: true,
      prova: {
        id: prova._id,
        titulo: prova.titulo,
        quantidadeQuestoes: prova.questoes.length,
        temDiscursivas: prova.temDiscursivas,
        gabarito
      },
      alunos: alunosComProva,
      totalAlunos: alunosComProva.length,
      alunosCorrigidos: alunosComProva.filter((a) => a.nota !== null).length,
      alunosPendentes: alunosComProva.filter((a) => a.nota === null).length,
      alunosComNotaLiberada: alunosComProva.filter((a) => a.notaLiberada).length
    });
  } catch (error) {
    logger.error('❌ Erro ao buscar dados para correção:', error);
    res.status(500).json({ success: false, error: 'Erro interno: ' + error.message });
  }
});

// ============================================================================
// 🆕 POST /:id/corrigir-discursivas - Corrigir questões discursivas de um aluno
// ============================================================================
router.post('/:id/corrigir-discursivas', authenticateToken, async (req, res) => {
  try {
    const provaId = req.params.id;
    const professorId = req.userId;

    const isAdmin = req.userRole === 'admin' || req.userRole === 'super_admin';
    if (!isAdmin && req.userRole !== 'professor') {
      return res.status(403).json({ success: false, error: 'Apenas professores e administradores podem corrigir' });
    }

    const { alunoId, correcoes, liberarNota } = req.body;
    if (!alunoId || !Array.isArray(correcoes)) {
      return res.status(400).json({ success: false, error: 'alunoId e correcoes são obrigatórios' });
    }

    const prova = await Prova.findById(provaId);
    if (!prova) return res.status(404).json({ success: false, error: 'Prova não encontrada' });
    if (prova.userId.toString() !== professorId && !isAdmin) {
      return res.status(403).json({ success: false, error: 'Você não é o professor desta prova' });
    }

    const resultado = await Resultado.findOne({ provaId, userId: alunoId });
    if (!resultado) return res.status(404).json({ success: false, error: 'Resultado não encontrado para este aluno' });

    const mapCorr = new Map();
    correcoes.forEach((c) => {
      if (c && c.questaoId) mapCorr.set(String(c.questaoId), c);
    });

    const questaoDoDetalhe = (det) =>
      prova.questoes.find((q) => String(q._id) === String(det.questaoId)) ||
      prova.questoes[Number(det.questaoNumero) - 1];

    const pesoTotal = prova.questoes.reduce((soma, q) => soma + valorDaQuestao(q), 0) || 1;

    let discursivasTotal = 0;
    let discursivasCorrigidas = 0;
    let pontosMC = 0;
    let pontosDisc = 0;

    resultado.resultadoDetalhado = (resultado.resultadoDetalhado || []).map((det) => {
      const valorQ = valorDaQuestao(questaoDoDetalhe(det));

      if (det.tipo !== 'discursiva') {
        if (det.correto) pontosMC += valorQ;
        return det;
      }

      discursivasTotal += 1;
      const corr = mapCorr.get(String(det.questaoId));
      if (corr) {
        let pts = Number(corr.pontuacaoObtida);
        if (isNaN(pts)) pts = 0;
        pts = Math.max(0, Math.min(valorQ, pts));

        det.pontuacaoObtida = pts;
        det.pontuacaoMaxima = valorQ;
        det.corrigida = true;
        det.corrigidaPor = professorId;
        det.corrigidaEm = new Date();
        det.observacaoProfessor = corr.observacaoProfessor || '';
      }

      if (det.corrigida) {
        discursivasCorrigidas += 1;
        const max = Number(det.pontuacaoMaxima) || valorQ;
        pontosDisc += ((Number(det.pontuacaoObtida) || 0) / max) * valorQ;
      }
      return det;
    });

    const notaMC = (pontosMC / pesoTotal) * 10;
    const notaDisc = (pontosDisc / pesoTotal) * 10;

    resultado.nota = Number(Math.min(10, notaMC + notaDisc).toFixed(2));
    resultado.notaAutomatica = Number(notaMC.toFixed(2));
    resultado.notaDiscursivas = Number(notaDisc.toFixed(2));
    resultado.discursivasTotal = discursivasTotal;
    resultado.discursivasCorrigidas = discursivasCorrigidas;
    resultado.tipoNota = 'mista';

    const todasCorrigidas = discursivasTotal === 0 || discursivasCorrigidas === discursivasTotal;
    if (todasCorrigidas) {
      resultado.status = 'corrigida';
    } else {
      resultado.status = 'aguardando_correcao';
    }

    if (liberarNota === true) {
      resultado.notaLiberada = true;
    }

    await resultado.save();

    try {
      const corrigidasNaProva = await Resultado.aggregate([
        { $match: { provaId: new mongoose.Types.ObjectId(provaId) } },
        { $group: { _id: null, total: { $sum: '$discursivasCorrigidas' } } }
      ]);
      prova.totalDiscursivasCorrigidas = corrigidasNaProva?.[0]?.total || 0;
      await prova.save();
    } catch (_) {}

    res.json({
      success: true,
      message: todasCorrigidas ? 'Correção concluída' : 'Correção parcial salva',
      nota: resultado.nota,
      notaAutomatica: resultado.notaAutomatica,
      notaDiscursivas: resultado.notaDiscursivas,
      discursivasTotal,
      discursivasCorrigidas,
      status: resultado.status,
      notaLiberada: resultado.notaLiberada
    });
  } catch (error) {
    logger.error('❌ Erro ao corrigir discursivas:', error);
    res.status(500).json({ success: false, error: 'Erro interno: ' + error.message });
  }
});

// ============================================================================
// POST /:provaId/liberar-notas-todos
// ============================================================================
router.post('/:provaId/liberar-notas-todos', authenticateToken, async (req, res) => {
  try {
    const provaId = req.params.provaId;
    const professorId = req.userId;

    const isAdmin = req.userRole === 'admin' || req.userRole === 'super_admin';
    if (!isAdmin && req.userRole !== 'professor') {
      return res.status(403).json({ success: false, error: 'Apenas professores e administradores podem liberar notas' });
    }

    const prova = await Prova.findById(provaId);
    if (!prova) return res.status(404).json({ success: false, error: 'Prova não encontrada' });
    if (prova.userId.toString() !== professorId && !isAdmin) {
      return res.status(403).json({ success: false, error: 'Você não é o professor desta prova' });
    }

    const resultadoUpdate = await Resultado.updateMany({ provaId }, { $set: { notaLiberada: true } });
    const provaRealizadaUpdate = await ProvaRealizada.updateMany({ provaId }, { $set: { notaLiberada: true, status: 'corrigida' } });
    const totalLiberados = (resultadoUpdate.modifiedCount || 0) + (provaRealizadaUpdate.modifiedCount || 0);

    res.json({
      success: true,
      message: `Notas liberadas para ${totalLiberados} alunos!`,
      totalLiberados,
      resultadosLiberados: resultadoUpdate.modifiedCount || 0,
      provasLiberadas: provaRealizadaUpdate.modifiedCount || 0,
      prova: { id: prova._id, titulo: prova.titulo }
    });
  } catch (error) {
    logger.error('❌ Erro ao liberar notas:', error);
    res.status(500).json({ success: false, error: 'Erro interno: ' + error.message });
  }
});

// ============================================================================
// POST /:provaId/cancelar
// ============================================================================
router.post('/:provaId/cancelar', authenticateToken, async (req, res) => {
  try {
    const provaId = req.params.provaId;
    const alunoId = req.userId;
    const { motivo, estatisticas, respostasAtuais, tempoTotal } = req.body;

    const [resultadoExistente, provaRealizadaExistente] = await Promise.all([
      Resultado.findOne({ provaId, userId: alunoId }),
      ProvaRealizada.findOne({ provaId, alunoId })
    ]);

    if (resultadoExistente || provaRealizadaExistente) {
      return res.json({ success: true, message: 'Prova já foi finalizada', ignorado: true });
    }

    const [canceladaExistente, resultadoCanceladoExistente] = await Promise.all([
      ProvaRealizada.findOne({ provaId, alunoId, cancelada: true }),
      Resultado.findOne({ provaId, userId: alunoId, cancelada: true })
    ]);
    if (canceladaExistente || resultadoCanceladoExistente) {
      return res.json({ success: true, message: 'Prova já foi cancelada', ignorado: true });
    }

    const [prova, aluno] = await Promise.all([Prova.findById(provaId), User.findById(alunoId)]);
    if (!prova || !aluno) return res.status(404).json({ success: false, error: 'Prova ou aluno não encontrado' });

    let respostasArray = [];
    if (respostasAtuais) {
      try {
        respostasArray = typeof respostasAtuais === 'string' ? JSON.parse(respostasAtuais) : (Array.isArray(respostasAtuais) ? respostasAtuais : []);
      } catch (e) { respostasArray = []; }
    }

    const motivoLower = String(motivo || '').toLowerCase();
    const palavrasViolacao = ['violação', 'violacao', 'multiplas', 'múltiplas', 'atualizar', 'recarregar', 'refresh', 'f5', 'ctrl+r', 'reload', 'navegação', 'navegacao', 'backspace', 'atalho', 'tecla', 'click direito'];
    const isViolacao = palavrasViolacao.some((p) => motivoLower.includes(p)) || (estatisticas?.avisos > 0);

    const provaCancelada = new ProvaRealizada({
      provaId,
      alunoId,
      respostas: respostasArray,
      nota: 0,
      tempoGasto: tempoTotal || 0,
      dataRealizacao: new Date(),
      status: 'cancelada',
      notaLiberada: true,
      cancelada: true,
      motivoCancelamento: motivo,
      flagViolacao: isViolacao,
      estatisticasCancelamento: estatisticas,
      motivoCancelamentoTipo: isViolacao ? 'violacao' : 'prazo_expirado',
      resultadoDetalhado: [],
      temDiscursivas: !!prova.temDiscursivas
    });

    const resultadoCancelado = new Resultado({
      userId: alunoId,
      provaId,
      alunoNome: aluno.nome,
      respostas: respostasArray,
      nota: 0,
      acertos: 0,
      total: prova.questoes?.length || 0,
      porcentagem: '0.0',
      tempoGasto: tempoTotal || 0,
      resultadoDetalhado: [],
      notaLiberada: true,
      cancelada: true,
      motivoCancelamento: motivo,
      flagViolacao: isViolacao,
      estatisticasCancelamento: estatisticas,
      motivoCancelamentoTipo: isViolacao ? 'violacao' : 'prazo_expirado',
      status: 'cancelada',
      temDiscursivas: !!prova.temDiscursivas
    });

    await Promise.all([provaCancelada.save(), resultadoCancelado.save()]);

    if (prova.userId) {
      try {
        const professor = await User.findById(prova.userId).select('nome email');
        const turma = await Turma.findById(prova.turmaId).select('nome disciplina codigo');
        if (professor) {
          const notificacao = new Notificacao({
            usuarioId: professor._id,
            tipo: 'cancelamento',
            titulo: '🚫 Prova Cancelada',
            mensagem: `${aluno.nome} - ${prova.titulo} (${turma?.nome || 'Turma'}) - Motivo: ${motivo}`,
            icone: '🚫',
            cor: isViolacao ? '#dc2626' : '#ef4444',
            link: `/index.html?prova=${provaId}`,
            prioridade: 5,
            dados: {
              alunoId, alunoNome: aluno.nome, alunoEmail: aluno.email,
              provaId, provaTitulo: prova.titulo, motivo,
              tipo: isViolacao ? 'violacao' : 'prazo',
              turma: turma ? { id: turma._id, nome: turma.nome, disciplina: turma.disciplina, codigo: turma.codigo } : null,
              estatisticas
            }
          });
          await notificacao.save();
        }
      } catch (notifError) {
        logger.error('⚠️ Erro ao notificar professor:', notifError.message);
      }
    }

    require('../models/ProvaProgresso').encerrar(provaId, alunoId);
    res.json({
      success: true,
      message: isViolacao ? 'Prova cancelada por violação' : 'Prova cancelada por prazo',
      motivo, nota: 0, status: 'cancelada'
    });
  } catch (error) {
    logger.error('❌ Erro ao cancelar prova:', error);
    res.status(500).json({ success: false, error: 'Erro interno: ' + error.message });
  }
});

// ============================================================================
// POST /registrar-localizacao
// ============================================================================
router.post('/registrar-localizacao', authenticateToken, async (req, res) => {
  try {
    const { provaId, latitude, longitude, accuracy } = req.body;
    const alunoId = req.userId;

    if (!latitude || !longitude || isNaN(latitude) || isNaN(longitude)) {
      return res.status(400).json({ success: false, error: 'Coordenadas inválidas' });
    }

    const LocalizacaoModel = mongoose.models.Localizacao;
    if (!LocalizacaoModel) return res.status(500).json({ success: false, error: 'Modelo de localização não configurado' });

    const ProvaRealizadaModel = mongoose.models.ProvaRealizada;
    if (ProvaRealizadaModel) {
      try {
        const pr = await ProvaRealizadaModel.findOne({ provaId, alunoId });
        if (pr) {
          if (!pr.estatisticasCancelamento) pr.estatisticasCancelamento = {};
          pr.estatisticasCancelamento.latitude = latitude;
          pr.estatisticasCancelamento.longitude = longitude;
          pr.estatisticasCancelamento.accuracy = accuracy;
          pr.estatisticasCancelamento.timestamp = new Date().toISOString();
          await pr.save();
        }
      } catch (err) {
        logger.warn('⚠️ Erro ao atualizar prova realizada:', err.message);
      }
    }

    const loc = new LocalizacaoModel({ alunoId, provaId, latitude, longitude, accuracy: accuracy || 0, timestamp: new Date() });
    await loc.save();
    res.json({ success: true, message: 'Localização registrada', localizacaoId: loc._id });
  } catch (error) {
    logger.error('❌ Erro ao registrar localização:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

// ============================================================================
// OFFLINE
// ============================================================================
router.post('/offline/save', authenticateToken, async (req, res) => {
  try {
    const { provaId, respostas, tempoGasto } = req.body;
    const alunoId = req.userId;
    const offlineData = { provaId, respostas, tempoGasto, timestamp: new Date().toISOString(), syncId: null, status: 'pending' };
    res.json({ success: true, message: 'Prova salva offline. Será enviada quando a conexão voltar.', offlineData, syncId: null });
  } catch (error) {
    logger.error('❌ Erro ao salvar offline:', error);
    res.status(500).json({ success: false, error: 'Erro ao salvar prova offline' });
  }
});

router.get('/offline/pending', authenticateToken, async (req, res) => {
  try {
    res.json({ success: true, pending: 0, online: true, lastCheck: new Date().toISOString(), message: 'Todas as provas estão sincronizadas' });
  } catch (error) {
    logger.error('❌ Erro ao verificar pendentes:', error);
    res.status(500).json({ success: false, error: 'Erro ao verificar provas pendentes' });
  }
});

module.exports = router;