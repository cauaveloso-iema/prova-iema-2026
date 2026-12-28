// ============================================================================
// PROFESSOR - EducaPleno (com suporte a questões discursivas)
// ============================================================================
// Rotas:
//   - POST   /api/professor/provas/:provaId/publicar
//   - PUT    /api/professor/provas/:id
//   - GET    /api/professor/turmas
//   - GET    /api/professor/eixos
//   - GET    /api/professor/provas
//   - GET    /api/professor/provas/pendentes-correcao
//   - POST   /api/professor/provas/:provaId/corrigir
//   - POST   /api/professor/provas/:provaId/corrigir-discursivas   🆕
//   - POST   /api/professor/provas/:provaId/liberar-notas
//   - POST   /api/professor/provas/:provaId/nota-manual
//   - GET    /api/professor/resultados
//   - GET    /api/professor/resultados/notas-alunos
//   - GET    /api/professor/provas/:provaId/cancelamento-detailed
//   - DELETE /api/professor/provas/:provaId
//   - GET    /api/professor/notificacoes/cancelamentos
// ============================================================================

const express = require('express');
const router = express.Router();
const jwt = require('jsonwebtoken');
const mongoose = require('mongoose');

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

let Prova = null;
try {
  Prova = require('../models/Prova');
  console.log('✅ [professor] Model Prova carregado');
} catch (err) {
  console.warn('⚠️ [professor] Prova não disponível:', err.message);
}

let Turma = null;
try {
  Turma = require('../models/Turma');
  console.log('✅ [professor] Model Turma carregado');
} catch (err) {
  console.warn('⚠️ [professor] Turma não disponível:', err.message);
}

let Eixo = null;
try {
  Eixo = require('../models/Eixo');
  console.log('✅ [professor] Model Eixo carregado');
} catch (err) {
  console.warn('⚠️ [professor] Eixo não disponível:', err.message);
}

let Resultado = null;
try {
  Resultado = mongoose.model('Resultado');
  console.log('✅ [professor] Model Resultado carregado via mongoose.model');
} catch (err) {
  console.warn('⚠️ [professor] Resultado não disponível:', err.message);
}

let ProvaRealizada = null;
try {
  ProvaRealizada = mongoose.model('ProvaRealizada');
  console.log('✅ [professor] Model ProvaRealizada carregado via mongoose.model');
} catch (err) {
  console.warn('⚠️ [professor] ProvaRealizada não disponível:', err.message);
}

let Config = null;
try {
  Config = mongoose.model('Config');
  console.log('✅ [professor] Model Config carregado via mongoose.model');
} catch (err) {
  console.warn('⚠️ [professor] Config não disponível:', err.message);
}

let Notificacao = null;
try {
  Notificacao = mongoose.model('Notificacao');
  console.log('✅ [professor] Model Notificacao carregado via mongoose.model');
} catch (err) {
  console.warn('⚠️ [professor] Notificacao não disponível:', err.message);
}

// ============================================
// CONSTANTES
// ============================================

const CAMPOS_ALUNO_POPULATE = [
  'nome',
  'email',
  'matricula',
  'cpf',
  'telefone',
  'curso',
  'turma',
  'eixo',
  'ativo',
  'precisaAcessibilidade',
  'condicaoAcessibilidade',
  'perfilAlimentar',
  'refeicoesQueParticipa',
  'onesignalPlayerId',
  'createdAt',
  'updatedAt'
].join(' ');

const PALAVRAS_VIOLACAO = [
  'violação', 'violacao', 'violou', 'viola', 'multiplas', 'múltiplas',
  'regras', 'monitoramento', 'trapaça', 'trapaca', 'fraude'
];

// ============================================
// HELPERS
// ============================================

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
    } catch (dbError) {
      logger.error('❌ Erro ao verificar tokenVersion:', dbError);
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

const verificarProfessor = (req, res, next) => {
  const isAdmin = req.userRole === 'admin' || req.userRole === 'super_admin';

  if (!isAdmin && req.userRole !== 'professor') {
    return res.status(403).json({
      success: false,
      error: 'Apenas professores e administradores podem acessar esta rota'
    });
  }

  req.isAdmin = isAdmin;
  next();
};

function determinarTipoCancelamento(motivo, flagViolacao, estatisticas) {
  const motivoLower = (motivo || '').toLowerCase();

  const isViolacao = PALAVRAS_VIOLACAO.some(palavra => motivoLower.includes(palavra)) ||
    flagViolacao ||
    (estatisticas && estatisticas.avisos > 0);

  if (isViolacao) {
    return {
      tipo: 'violacao',
      icone: 'user-slash',
      corPrincipal: '#dc2626',
      corFundo: '#fee2e2',
      tituloStatus: 'CANCELADA - VIOLAÇÃO'
    };
  }

  if (motivoLower.includes('prazo') || motivoLower.includes('expirado') || motivoLower.includes('data limite')) {
    return {
      tipo: 'prazo',
      icone: 'clock',
      corPrincipal: '#f59e0b',
      corFundo: '#fef3c7',
      tituloStatus: 'CANCELADA - PRAZO'
    };
  }

  return {
    tipo: 'outro',
    icone: 'ban',
    corPrincipal: '#ef4444',
    corFundo: '#fef2f2',
    tituloStatus: 'CANCELADA'
  };
}

function normalizarQuestoes(questoesArray) {
    const erros = [];
    const normalizadas = questoesArray.map((q, i) => {
        const tipo = q.tipo === 'discursiva' ? 'discursiva' : 'multipla_escolha';

        const item = {
            tipo,
            pergunta: (q.pergunta || '').trim(),
            explicacao: q.explicacao || '',
            dificuldade: q.dificuldade || 'media',
            // 🔥 CORREÇÃO: Preserva o campo "valor"
            valor: q.valor != null ? Number(q.valor) : (tipo === 'discursiva' ? 10 : 1),
            // 🔥 CORREÇÃO: Preserva imagens e tags
            imagens: Array.isArray(q.imagens) ? q.imagens : [],
            tags: Array.isArray(q.tags) ? q.tags : [],
            temLatex: !!q.temLatex
        };

        // 🔥 CORREÇÃO: Preserva o _id se existir (para manter referência nas correções)
        if (q._id && !String(q._id).startsWith('temp-')) item._id = q._id;

        if (!item.pergunta) erros.push(`Q${i + 1}: pergunta vazia`);

        if (tipo === 'multipla_escolha') {
            const opcoes = Array.isArray(q.opcoes) ? q.opcoes : [];
            if (opcoes.length < 2) erros.push(`Q${i + 1}: precisa de ao menos 2 opções`);
            if (opcoes.some((o) => !o || !String(o).trim())) erros.push(`Q${i + 1}: opção vazia`);

            const rc = q.respostaCorreta;
            if (rc === undefined || rc === null || rc < 0 || rc >= opcoes.length) {
                erros.push(`Q${i + 1}: respostaCorreta inválida`);
            }

            item.opcoes = opcoes.map((o) => String(o).trim());
            item.respostaCorreta = rc;
        } else {
            item.respostaEsperada = q.respostaEsperada || '';
            item.palavrasChave = Array.isArray(q.palavrasChave) ? q.palavrasChave.filter(Boolean) : [];
            item.pontuacaoMaxima = q.pontuacaoMaxima != null ? Number(q.pontuacaoMaxima) : item.valor;
            item.linhasResposta = q.linhasResposta != null ? Number(q.linhasResposta) : 8;

            if (item.pontuacaoMaxima <= 0 || item.pontuacaoMaxima > 100) {
                erros.push(`Q${i + 1}: pontuacaoMaxima deve ser entre 1 e 100`);
            }
            if (item.linhasResposta < 3 || item.linhasResposta > 30) {
                erros.push(`Q${i + 1}: linhasResposta deve ser entre 3 e 30`);
            }
        }
        return item;
    });

    return { normalizadas, erros };
}

// ============================================================================
// HEALTH CHECK
// ============================================================================
router.get('/health', (req, res) => {
  res.json({
    success: true,
    status: 'online',
    service: 'Professor',
    versao: '2.0-discursivas',
    models: {
      Prova: !!Prova,
      Turma: !!Turma,
      Eixo: !!Eixo,
      Resultado: !!Resultado,
      ProvaRealizada: !!ProvaRealizada,
      Config: !!Config,
      Notificacao: !!Notificacao
    }
  });
});

// ============================================================================
// GET /api/professor/turmas
// ============================================================================
router.get('/turmas', authenticateTokenLocal, verificarProfessor, async (req, res) => {
  try {
    const professorId = req.userId;
    const isAdmin = req.isAdmin;

    logger.info(`📚 Professor ${professorId} buscando suas turmas`);

    if (!Turma) {
      return res.status(500).json({ success: false, error: 'Model Turma não disponível' });
    }

    let query = {};
    if (!isAdmin) {
      query = {
        $or: [
          { professorId: professorId },
          { 'professor.id': professorId },
          { 'professor._id': professorId },
          { criadoPor: professorId }
        ]
      };
    }

    // 1. Busca as turmas
    const turmas = await Turma.find(query)
      .populate('alunos', CAMPOS_ALUNO_POPULATE)
      .sort({ nome: 1 })
      .lean();

    // Se não houver turmas, retorna vazio direto
    if (turmas.length === 0) {
      return res.json({ success: true, turmas: [], total: 0 });
    }

    // 2. 🔥 A CORREÇÃO: Busca as provas reais que existem na coleção Prova
    const idsDasTurmas = turmas.map(t => t._id);
    
    // Verifica se o model Prova existe no escopo para não quebrar
    const provasReais = await Prova.find({ 
        turmaId: { $in: idsDasTurmas } 
    }).select('turmaId').lean();

    // Agrupa a contagem por turma
    const contagemProvas = provasReais.reduce((acc, prova) => {
      const tId = String(prova.turmaId);
      acc[tId] = (acc[tId] || 0) + 1;
      return acc;
    }, {});

    const turmasFormatadas = turmas.map(turma => {
      const alunos = turma.alunos || [];
      const alunosComAcessibilidade = alunos.filter(
        aluno => aluno && aluno.precisaAcessibilidade === true
      ).length;

      // Pega a contagem REAL do banco de dados (0 se não achar nada)
      const qtdProvasReal = contagemProvas[String(turma._id)] || 0;

      return {
        id: turma._id,
        nome: turma.nome || 'Turma sem nome',
        disciplina: turma.disciplina || '',
        eixo: turma.eixo || 'sem-eixo',
        codigo: turma.codigo || '',
        descricao: turma.descricao || '',
        ativa: turma.ativa !== false,
        totalAlunos: alunos.length,
        
        // 🔥 GARANTE QUE O FRONTEND SÓ RECEBA A VERDADE
        totalProvas: qtdProvasReal, 
        
        alunosComAcessibilidade: alunosComAcessibilidade,
        dataCriacao: turma.createdAt,
        professorId: turma.professorId || turma.criadoPor || null,
        alunos: alunos
      };
    });

    logger.info(`✅ ${turmasFormatadas.length} turmas encontradas. Provas reais contadas: ${provasReais.length}`);

    res.json({
      success: true,
      turmas: turmasFormatadas,
      total: turmasFormatadas.length
    });

  } catch (error) {
    logger.error('❌ Erro ao buscar turmas do professor:', error);
    res.status(500).json({
      success: false,
      error: 'Erro interno ao buscar turmas: ' + error.message
    });
  }
});

// ============================================================================
// GET /api/professor/eixos
// ============================================================================
router.get('/eixos', authenticateTokenLocal, verificarProfessor, async (req, res) => {
  try {
    logger.info(`📚 Professor ${req.userId} buscando eixos do banco`);

    if (!Eixo) {
      logger.error('❌ Model Eixo não disponível no servidor');
      return res.status(500).json({
        success: false,
        error: 'Model Eixo não disponível no servidor. Verifique se o model está registrado.',
        eixos: [],
        total: 0
      });
    }

    const eixos = await Eixo.find().sort({ nome: 1 }).lean();

    logger.info(`✅ ${eixos.length} eixos encontrados no banco`);

    if (eixos.length === 0) {
      logger.warn('⚠️ Nenhum eixo cadastrado no banco de dados');
      return res.json({
        success: true,
        eixos: [],
        total: 0,
        aviso: 'Nenhum eixo cadastrado. Cadastre eixos na área administrativa.'
      });
    }

    const eixosFormatados = eixos.map(e => ({
      _id: e._id,
      nome: e.nome,
      label: e.label || e.nome,
      cor: e.cor || '#667eea',
      icone: e.icone || 'fa-graduation-cap',
      descricao: e.descricao || ''
    }));

    res.json({
      success: true,
      eixos: eixosFormatados,
      total: eixosFormatados.length
    });

  } catch (error) {
    logger.error('❌ Erro ao buscar eixos do banco:', error);
    res.status(500).json({
      success: false,
      error: 'Erro interno ao buscar eixos: ' + error.message,
      eixos: [],
      total: 0
    });
  }
});

// ============================================================================
// POST /api/professor/provas/:provaId/publicar
// ============================================================================
router.post('/provas/:provaId/publicar', authenticateTokenLocal, verificarProfessor, async (req, res) => {
  try {
    const provaId = req.params.provaId;
    const usuarioId = req.userId;
    const usuarioRole = req.userRole;

    logger.info(`📤 Usuário ${usuarioId} (${usuarioRole}) solicitando publicação da prova ${provaId}`);

    const isAdmin = req.isAdmin;

    const prova = await Prova.findById(provaId);
    if (!prova) {
      return res.status(404).json({ success: false, error: 'Prova não encontrada' });
    }

    if (!isAdmin && prova.userId.toString() !== usuarioId) {
      return res.status(403).json({ success: false, error: 'Você não é o professor desta prova' });
    }

    if (prova.publicada) {
      return res.status(400).json({ success: false, error: 'Esta prova já está publicada' });
    }

    if (!prova.questoes || prova.questoes.length === 0) {
      return res.status(400).json({
        success: false,
        error: 'A prova não tem questões. Adicione questões antes de publicar.'
      });
    }

    // 🔥 CORREÇÃO: Marca a prova como publicada e ativa SEMPRE
    prova.publicada = true;
    prova.status = 'ativa'; 
    prova.dataPublicacao = new Date();

    // Verifica se o envio automático (notificações) está habilitado
    let habilitarEnvio = true;
    if (Config) {
      try {
        const config = await Config.findOne({ chave: 'provas.habilitarEnvioProva' });
        if (config && typeof config.valor !== 'undefined') {
          habilitarEnvio = config.valor;
        }
      } catch (configErr) {
        logger.warn('⚠️ Erro ao buscar configuração de envio:', configErr.message);
      }
    }

    prova.enviadaParaAlunos = habilitarEnvio;
    await prova.save();

    logger.info(`✅ Prova ${provaId} publicada com status 'ativa' (Envio automático: ${habilitarEnvio ? 'SIM' : 'NÃO'})`);

    // Se o envio estiver habilitado, dispara as notificações
    if (habilitarEnvio) {
      let turma = null;
      let alunos = [];

      if (prova.turmaId) {
        turma = await Turma.findById(prova.turmaId).populate('alunos', 'nome email onesignalPlayerId');
        alunos = turma?.alunos || [];
      }

      if (alunos.length > 0 && Notificacao) {
        let pushAtivado = false;
        if (Config) {
          try {
            const configDoc = await Config.findOne({ chave: 'notificacoes' });
            pushAtivado = configDoc?.valor?.push === true;
          } catch (err) {
            logger.warn('⚠️ Erro ao buscar config de notificações:', err.message);
          }
        }

        let oneSignal = null;
        if (pushAtivado) {
          try {
            const OneSignalService = require('../services/onesignal-service');
            oneSignal = new OneSignalService();
          } catch (err) {
            logger.warn('⚠️ OneSignalService não disponível:', err.message);
          }
        }

        for (const aluno of alunos) {
          try {
            const notificacao = new Notificacao({
              usuarioId: aluno._id,
              tipo: 'sistema',
              titulo: '📝 Nova Prova Publicada',
              mensagem: `A prova "${prova.titulo}" foi publicada na turma ${turma?.nome || 'sua turma'}.`,
              icone: '📚',
              cor: '#10b981',
              link: `/aluno.html`,
              prioridade: 3,
              dados: { provaId: prova._id, provaTitulo: prova.titulo, turmaId: turma?._id, tipo: 'nova_prova' }
            });

            await notificacao.save();

            if (pushAtivado && oneSignal && aluno.onesignalPlayerId) {
              await oneSignal.enviarPush(
                aluno._id,
                '📝 Nova Prova',
                `Prova "${prova.titulo}" publicada em ${turma?.nome || 'sua turma'}`,
                { tipo: 'nova_prova', provaId: prova._id, provaTitulo: prova.titulo }
              );
            }
          } catch (notifError) {
            logger.error(`⚠️ Erro ao notificar aluno ${aluno._id}:`, notifError.message);
          }
        }
      }
    }

    return res.json({
      success: true,
      message: habilitarEnvio 
        ? 'Prova publicada e enviada para os alunos!' 
        : 'Prova publicada com sucesso! (Notificações automáticas desativadas)',
      enviada: habilitarEnvio,
      prova: {
        id: prova._id,
        titulo: prova.titulo,
        publicada: prova.publicada,
        status: prova.status,
        temDiscursivas: prova.temDiscursivas
      }
    });

  } catch (error) {
    logger.error('❌ Erro ao publicar prova:', error);
    res.status(500).json({
      success: false,
      error: 'Erro ao publicar prova: ' + error.message
    });
  }
});

// ============================================================================
// PUT /api/professor/provas/:id
// ============================================================================
router.put('/provas/:id', authenticateTokenLocal, verificarProfessor, async (req, res) => {
  try {
    const provaId = req.params.id;
    const usuarioId = req.userId;
    const usuarioRole = req.userRole;
    const updates = req.body;

    logger.info(`✏️ Usuário ${usuarioId} (${usuarioRole}) editando prova ${provaId}`);

    const prova = await Prova.findById(provaId);
    if (!prova) {
      return res.status(404).json({ success: false, error: 'Prova não encontrada' });
    }

    if (usuarioRole === 'professor' && prova.userId.toString() !== usuarioId) {
      return res.status(403).json({ success: false, error: 'Você só pode editar suas próprias provas' });
    }

    const tinhaMudancas = (
      updates.titulo !== prova.titulo ||
      updates.conteudo !== prova.conteudo ||
      updates.dataLimite !== prova.dataLimite ||
      updates.horarioInicio !== prova.horarioInicio ||
      updates.horarioTermino !== prova.horarioTermino
    );

    if (updates.titulo) prova.titulo = updates.titulo;
    if (updates.conteudo) prova.conteudo = updates.conteudo;

    if (updates.dataLimite) {
      if (updates.dataLimite.includes('T')) {
        prova.dataLimite = new Date(updates.dataLimite);
      } else if (updates.horarioTermino) {
        const dataStr = `${updates.dataLimite}T${updates.horarioTermino}:00`;
        prova.dataLimite = new Date(dataStr);
      } else {
        prova.dataLimite = new Date(`${updates.dataLimite}T23:59:59`);
      }
    }

    if (updates.horarioInicio) prova.horarioInicio = updates.horarioInicio;
    if (updates.horarioTermino) prova.horarioTermino = updates.horarioTermino;

    if (updates.duracaoMinutos) {
      prova.duracaoMinutos = updates.duracaoMinutos;
    } else if (updates.horarioInicio && updates.horarioTermino) {
      const [h1, m1] = updates.horarioInicio.split(':').map(Number);
      const [h2, m2] = updates.horarioTermino.split(':').map(Number);
      prova.duracaoMinutos = (h2 * 60 + m2) - (h1 * 60 + m1);
    }

    // 🆕 QUESTÕES COM SUPORTE A DISCURSIVAS
    if (updates.questoes && Array.isArray(updates.questoes)) {
      const { normalizadas, erros } = normalizarQuestoes(updates.questoes);

      if (erros.length) {
        return res.status(400).json({
          success: false,
          error: 'Uma ou mais questões inválidas',
          detalhes: erros
        });
      }

      prova.questoes = normalizadas;
      prova.quantidadeQuestoes = normalizadas.length;
      prova.temDiscursivas = normalizadas.some((q) => q.tipo === 'discursiva');
    }

    await prova.save();

    logger.info(`✅ Prova ${provaId} atualizada com sucesso`);

    // Notificação (só se publicada e mudou algo relevante)
    if (tinhaMudancas && prova.publicada && Notificacao) {
      try {
        const turma = await Turma.findById(prova.turmaId).populate('alunos', 'nome onesignalPlayerId');
        const alunos = turma?.alunos || [];

        if (alunos.length > 0) {
          let pushAtivado = false;
          if (Config) {
            try {
              const configDoc = await Config.findOne({ chave: 'notificacoes' });
              pushAtivado = configDoc?.valor?.push === true;
            } catch (err) {
              logger.warn('⚠️ Erro ao buscar config de notificações:', err.message);
            }
          }

          let oneSignal = null;
          if (pushAtivado) {
            try {
              const OneSignalService = require('../services/onesignal-service');
              oneSignal = new OneSignalService();
            } catch (err) {
              logger.warn('⚠️ OneSignalService não disponível:', err.message);
            }
          }

          for (const aluno of alunos) {
            try {
              const notificacao = new Notificacao({
                usuarioId: aluno._id,
                tipo: 'sistema',
                titulo: '✏️ Prova Atualizada',
                mensagem: `A prova "${prova.titulo}" foi atualizada. Verifique os detalhes.`,
                icone: '✏️',
                cor: '#ffc107',
                link: `/aluno.html?prova=${provaId}`,
                prioridade: 3,
                dados: {
                  provaId: prova._id,
                  provaTitulo: prova.titulo,
                  tipo: 'prova_atualizada'
                }
              });

              await notificacao.save();

              if (pushAtivado && oneSignal && aluno.onesignalPlayerId) {
                await oneSignal.enviarPush(
                  aluno._id,
                  '✏️ Prova Atualizada',
                  `A prova "${prova.titulo}" foi atualizada`,
                  { tipo: 'prova_atualizada', provaId: prova._id }
                );
              }
            } catch (notifError) {
              logger.error('⚠️ Erro ao notificar aluno:', notifError.message);
            }
          }

          logger.info(`✅ ${alunos.length} alunos notificados sobre atualização da prova`);
        }
      } catch (notifError) {
        logger.error('⚠️ Erro ao notificar alunos:', notifError.message);
      }
    }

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
        temDiscursivas: prova.temDiscursivas || false,
        permiteDiscursivas: prova.permiteDiscursivas || false,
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

// ============================================================================
// GET /api/professor/provas/pendentes-correcao
// IMPORTANTE: Esta rota DEVE vir ANTES de GET /provas
// ============================================================================
router.get('/provas/pendentes-correcao', authenticateTokenLocal, verificarProfessor, async (req, res) => {
  try {
    const professorId = req.userId;
    const isAdmin = req.isAdmin;

    logger.info(`📋 Professor ${professorId} solicitando provas pendentes de correção`);

    const query = isAdmin ? { publicada: true } : { userId: professorId, publicada: true };

    const provas = await Prova.find(query)
      .populate('turmaId', 'nome disciplina')
      .populate('userId', 'nome')
      .sort({ createdAt: -1 });

    if (provas.length === 0) {
      return res.json({
        success: true,
        mensagem: 'Você ainda não criou nenhuma prova publicada',
        provasPendentes: [],
        total: 0
      });
    }

    const provasPendentesCorrecao = [];

    for (const prova of provas) {
      const temDiscursivas = prova.temDiscursivas || false;
      const totalDiscursivas = (prova.questoes || []).filter(q => q.tipo === 'discursiva').length;

      const provasRealizadas = await ProvaRealizada.find({
        provaId: prova._id,
        $or: [
          { nota: null },
          { notaLiberada: false }
        ]
      })
        .populate('alunoId', 'nome email matricula')
        .sort({ dataRealizacao: 1 });

      const resultadosPendentes = await Resultado.find({
        provaId: prova._id,
        $or: [
          { nota: null },
          { notaLiberada: false },
          { status: 'aguardando_correcao' }
        ]
      })
        .populate('userId', 'nome email matricula');

      const todasRealizacoes = [];

      provasRealizadas.forEach(pr => {
        if (!pr.alunoId) return;
        todasRealizacoes.push({
          id: pr._id,
          alunoId: pr.alunoId._id,
          alunoNome: pr.alunoId.nome,
          alunoEmail: pr.alunoId.email,
          alunoMatricula: pr.alunoId.matricula,
          dataRealizacao: pr.dataRealizacao,
          tempoGasto: pr.tempoGasto,
          status: pr.status,
          notaLiberada: pr.notaLiberada,
          aguardandoCorrecao: temDiscursivas && (pr.status === 'aguardando_correcao' || !pr.notaLiberada),
          discursivasTotal: pr.discursivasTotal || 0,
          discursivasCorrigidas: pr.discursivasCorrigidas || 0,
          tipo: 'prova_realizada'
        });
      });

      resultadosPendentes.forEach(r => {
        if (!r.userId) return;
        const jaExiste = todasRealizacoes.some(tr => tr.alunoId.toString() === r.userId._id.toString());
        if (!jaExiste) {
          todasRealizacoes.push({
            id: r._id,
            alunoId: r.userId._id,
            alunoNome: r.userId.nome,
            alunoEmail: r.userId.email,
            alunoMatricula: r.userId.matricula,
            dataRealizacao: r.createdAt,
            tempoGasto: r.tempoGasto,
            status: r.status || 'pendente',
            notaLiberada: r.notaLiberada || false,
            aguardandoCorrecao: temDiscursivas && (r.status === 'aguardando_correcao' || !r.notaLiberada),
            discursivasTotal: r.discursivasTotal || 0,
            discursivasCorrigidas: r.discursivasCorrigidas || 0,
            tipo: 'resultado'
          });
        }
      });

      if (todasRealizacoes.length > 0) {
        provasPendentesCorrecao.push({
          provaId: prova._id,
          provaTitulo: prova.titulo,
          provaConteudo: prova.conteudo,
          temDiscursivas,
          totalDiscursivas,
          turma: prova.turmaId ? {
            id: prova.turmaId._id,
            nome: prova.turmaId.nome,
            disciplina: prova.turmaId.disciplina
          } : null,
          quantidadeQuestoes: prova.questoes?.length || 0,
          totalPendentes: todasRealizacoes.length,
          realizacoes: todasRealizacoes
        });
      }
    }

    res.json({
      success: true,
      provasPendentes: provasPendentesCorrecao,
      total: provasPendentesCorrecao.length,
      mensagem: `Encontradas ${provasPendentesCorrecao.length} provas com correções pendentes`
    });

  } catch (error) {
    logger.error('❌ Erro ao buscar provas pendentes de correção:', error);
    logger.error('   Stack:', error.stack);
    res.status(500).json({
      success: false,
      error: 'Erro interno do servidor: ' + error.message
    });
  }
});

// ============================================================================
// GET /api/professor/provas
// ============================================================================
router.get('/provas', authenticateTokenLocal, verificarProfessor, async (req, res) => {
  try {
    const professorId = req.userId;

    logger.info(`📋 Buscando provas do professor ${professorId}`);

    const mostrarRascunhos = req.query.rascunhos === 'true';

    let query = { userId: professorId };
    if (!mostrarRascunhos) query.publicada = true;

    const provas = await Prova.find(query)
      .populate('turmaId', 'nome disciplina')
      .sort({ createdAt: -1 });

    const provasComEstatisticas = await Promise.all(
      provas.map(async (prova) => {
        const totalDiscursivas = (prova.questoes || []).filter(q => q.tipo === 'discursiva').length;
        const turmaAlunos = prova.turmaId
          ? await Turma.findById(prova.turmaId).then(t => (t ? t.alunos.length : 0))
          : 0;

        if (prova.publicada) {
          const resultados = await Resultado.find({ provaId: prova._id });
          const provasRealizadas = await ProvaRealizada.find({ provaId: prova._id });

          const totalAlunosRealizaram = [...new Set([
            ...resultados.map(r => r.userId.toString()),
            ...provasRealizadas.map(pr => pr.alunoId.toString())
          ])].length;

          let totalNotas = 0;
          let contador = 0;

          resultados.forEach(r => {
            if (r.nota !== undefined && !isNaN(r.nota)) {
              totalNotas += r.nota;
              contador++;
            }
          });

          provasRealizadas.forEach(pr => {
            if (pr.nota !== undefined && !isNaN(pr.nota)) {
              totalNotas += pr.nota;
              contador++;
            }
          });

          const mediaNotas = contador > 0 ? (totalNotas / contador) : 0;

          return {
            id: prova._id,
            titulo: prova.titulo,
            conteudo: prova.conteudo,
            periodo: prova.periodo || '1',
            turma: prova.turmaId ? {
              id: prova.turmaId._id,
              nome: prova.turmaId.nome,
              disciplina: prova.turmaId.disciplina
            } : null,
            quantidadeQuestoes: prova.questoes.length,
            dificuldade: prova.dificuldade,
            dataCriacao: prova.createdAt,
            dataLimite: prova.dataLimite,
            dataPublicacao: prova.dataPublicacao,
            duracao: prova.duracaoMinutos,
            status: prova.status,
            codigo: prova.codigo,
            fonteGeracao: prova.fonteGeracao,
            publicada: prova.publicada,
            enviadaParaAlunos: prova.enviadaParaAlunos,
            statusPublicacao: prova.publicada ? 'Publicada' : 'Rascunho',
            alunosRealizaram: totalAlunosRealizaram,
            totalAlunos: turmaAlunos,
            mediaNotas: parseFloat(mediaNotas.toFixed(1)),
            temDiscursivas: prova.temDiscursivas || false,
            totalDiscursivas
          };
        } else {
          return {
            id: prova._id,
            titulo: prova.titulo,
            conteudo: prova.conteudo,
            turma: prova.turmaId ? {
              id: prova.turmaId._id,
              nome: prova.turmaId.nome,
              disciplina: prova.turmaId.disciplina
            } : null,
            quantidadeQuestoes: prova.questoes.length,
            dificuldade: prova.dificuldade,
            dataCriacao: prova.createdAt,
            dataLimite: prova.dataLimite,
            duracao: prova.duracaoMinutos,
            status: prova.status,
            codigo: prova.codigo,
            fonteGeracao: prova.fonteGeracao,
            publicada: prova.publicada,
            statusPublicacao: 'Rascunho',
            alunosRealizaram: 0,
            totalAlunos: turmaAlunos,
            mediaNotas: 0,
            temDiscursivas: prova.temDiscursivas || false,
            totalDiscursivas
          };
        }
      })
    );

    const provasFiltradas = mostrarRascunhos
      ? provasComEstatisticas
      : provasComEstatisticas.filter(p => p.publicada);

    res.json({
      success: true,
      provas: provasFiltradas,
      total: provasFiltradas.length,
      totalRascunhos: provasComEstatisticas.filter(p => !p.publicada).length,
      mensagem: `Encontradas ${provasFiltradas.length} provas ${mostrarRascunhos ? '(incluindo rascunhos)' : '(apenas publicadas)'}`
    });

  } catch (error) {
    logger.error('Erro ao buscar provas do professor:', error);
    res.status(500).json({
      success: false,
      error: 'Erro interno do servidor: ' + error.message
    });
  }
});

// ============================================================================
// POST /api/professor/provas/:provaId/corrigir
// (correção "cega" 0–10 — bloqueada se a prova tem discursivas)
// ============================================================================
router.post('/provas/:provaId/corrigir', authenticateTokenLocal, verificarProfessor, async (req, res) => {
  try {
    const provaId = req.params.provaId;
    const professorId = req.userId;
    const { alunoId, nota, liberarNota = true, motivo = null } = req.body;

    logger.info(`📝 Professor ${professorId} corrigindo prova ${provaId} do aluno ${alunoId}`);
    logger.info(`   Nota: ${nota} | Liberar: ${liberarNota} | Motivo: ${motivo || 'nenhum'}`);

    const isAdmin = req.isAdmin;

    const prova = await Prova.findById(provaId);
    if (!prova) {
      return res.status(404).json({ success: false, error: 'Prova não encontrada' });
    }

    if (prova.userId.toString() !== professorId && !isAdmin) {
      return res.status(403).json({ success: false, error: 'Você não é o professor desta prova' });
    }

    // 🆕 Bloqueia correção "cega" quando há discursivas
    const temDiscursivas = (prova.questoes || []).some(q => q.tipo === 'discursiva');
    if (temDiscursivas) {
      return res.status(400).json({
        success: false,
        error: 'Esta prova contém questões discursivas. Use o endpoint /corrigir-discursivas para corrigir questão por questão.',
        codigo: 'PROVA_TEM_DISCURSIVAS',
        endpointCorreto: `/api/professor/provas/${provaId}/corrigir-discursivas`
      });
    }

    if (nota === undefined || nota === null) {
      return res.status(400).json({ success: false, error: 'Nota é obrigatória' });
    }

    const notaNumber = parseFloat(nota);
    if (isNaN(notaNumber) || notaNumber < 0 || notaNumber > 10) {
      return res.status(400).json({
        success: false,
        error: 'Nota inválida. Deve ser um número entre 0 e 10'
      });
    }

    let provaRealizada = await ProvaRealizada.findOne({ provaId, alunoId });
    let resultado = await Resultado.findOne({ provaId, userId: alunoId });

    if (!provaRealizada && !resultado) {
      return res.status(404).json({ success: false, error: 'Prova do aluno não encontrada' });
    }

    const estavaLiberada = (provaRealizada?.notaLiberada === true) || (resultado?.notaLiberada === true);
    const notaAnterior = provaRealizada?.nota ?? resultado?.nota;

    const notaMudou = (notaAnterior !== null && notaAnterior !== undefined) &&
      Math.abs(parseFloat(notaAnterior) - notaNumber) > 0.001;

    if (provaRealizada) {
      provaRealizada.nota = notaNumber;
      provaRealizada.status = 'corrigida';
      provaRealizada.notaLiberada = liberarNota;
      if (motivo) provaRealizada.notaManualObservacao = motivo;
      await provaRealizada.save();
    }

    if (resultado) {
      resultado.nota = notaNumber;
      resultado.notaLiberada = liberarNota;
      resultado.porcentagem = ((notaNumber / 10) * 100).toFixed(1);
      if (motivo) resultado.observacoes = motivo;
      await resultado.save();
    }

    if (liberarNota) {
      prova.totalParticipantes = (prova.totalParticipantes || 0) + 1;
      if (prova.mediaNotas) {
        const somaTotal = prova.mediaNotas * (prova.totalParticipantes - 1);
        prova.mediaNotas = (somaTotal + notaNumber) / prova.totalParticipantes;
      } else {
        prova.mediaNotas = notaNumber;
      }
      prova.mediaNotas = parseFloat(prova.mediaNotas.toFixed(2));
      await prova.save();
    }

    // Notificações (mesmo comportamento original)
    if (Notificacao) {
      try {
        const aluno = await User.findById(alunoId).select('nome onesignalPlayerId');
        const professor = await User.findById(professorId).select('nome');

        let pushAtivado = false;
        if (Config) {
          try {
            const configDoc = await Config.findOne({ chave: 'notificacoes' });
            pushAtivado = configDoc?.valor?.push === true;
          } catch (err) {
            logger.warn('⚠️ Erro ao buscar config de notificações:', err.message);
          }
        }

        let oneSignal = null;
        if (pushAtivado) {
          try {
            const OneSignalService = require('../services/onesignal-service');
            oneSignal = new OneSignalService();
          } catch (err) {
            logger.warn('⚠️ OneSignalService não disponível:', err.message);
          }
        }

        if (estavaLiberada && !liberarNota) {
          const titulo = notaMudou ? '🔒 Nota Alterada' : '🔒 Nota Ocultada';
          const mensagem = notaMudou
            ? `Sua nota em "${prova.titulo}" foi alterada e está temporariamente oculta. Aguarde nova liberação do professor.`
            : `Sua nota em "${prova.titulo}" foi temporariamente ocultada pelo professor. Aguarde nova liberação.`;

          await new Notificacao({
            usuarioId: alunoId,
            tipo: 'sistema',
            titulo,
            mensagem,
            icone: '🔒',
            cor: '#f59e0b',
            link: `/aluno.html`,
            prioridade: 3,
            dados: {
              provaId: prova._id,
              provaTitulo: prova.titulo,
              nota: notaNumber,
              notaAnterior,
              motivo: motivo || null,
              professor: professor?.nome || 'Professor',
              tipo: 'nota_revogada'
            }
          }).save();

          if (pushAtivado && oneSignal && aluno?.onesignalPlayerId) {
            await oneSignal.enviarPush(alunoId, titulo, mensagem, {
              tipo: 'nota_revogada', provaId: prova._id, nota: notaNumber
            });
          }
        } else if (!estavaLiberada && liberarNota) {
          await new Notificacao({
            usuarioId: alunoId,
            tipo: 'prova_corrigida',
            titulo: '✅ Prova Corrigida',
            mensagem: `Sua nota na prova "${prova.titulo}" foi liberada: ${notaNumber.toFixed(1)}`,
            icone: '✅',
            cor: '#10b981',
            link: `/aluno.html?prova=${provaId}`,
            prioridade: 4,
            dados: {
              provaId: prova._id,
              provaTitulo: prova.titulo,
              nota: notaNumber,
              professor: professor?.nome || 'Professor',
              tipo: 'nota_liberada'
            }
          }).save();

          if (pushAtivado && oneSignal && aluno?.onesignalPlayerId) {
            await oneSignal.enviarPush(
              alunoId, '✅ Prova Corrigida',
              `Sua nota em "${prova.titulo}" foi liberada: ${notaNumber.toFixed(1)}`,
              { tipo: 'prova_corrigida', provaId: prova._id, nota: notaNumber }
            );
          }
        } else if (estavaLiberada && liberarNota && notaMudou) {
          await new Notificacao({
            usuarioId: alunoId,
            tipo: 'sistema',
            titulo: '✏️ Nota Atualizada',
            mensagem: `Sua nota em "${prova.titulo}" foi atualizada: ${notaAnterior.toFixed(1)} → ${notaNumber.toFixed(1)}`,
            icone: '✏️',
            cor: '#3b82f6',
            link: `/aluno.html?prova=${provaId}`,
            prioridade: 4,
            dados: {
              provaId: prova._id,
              provaTitulo: prova.titulo,
              nota: notaNumber,
              notaAnterior,
              motivo: motivo || null,
              professor: professor?.nome || 'Professor',
              tipo: 'nota_alterada'
            }
          }).save();

          if (pushAtivado && oneSignal && aluno?.onesignalPlayerId) {
            await oneSignal.enviarPush(
              alunoId, '✏️ Nota Atualizada',
              `Sua nota em "${prova.titulo}" foi atualizada: ${notaNumber.toFixed(1)}`,
              { tipo: 'nota_alterada', provaId: prova._id, nota: notaNumber, notaAnterior }
            );
          }
        }
      } catch (notifError) {
        logger.warn('⚠️ Erro ao notificar aluno:', notifError.message);
      }
    }

    let mensagemResposta = '';
    if (!liberarNota && estavaLiberada) {
      mensagemResposta = notaMudou
        ? 'Nota alterada e ocultada do aluno com sucesso!'
        : 'Nota ocultada do aluno com sucesso!';
    } else if (liberarNota) {
      mensagemResposta = 'Nota corrigida e liberada para o aluno com sucesso!';
    } else {
      mensagemResposta = 'Nota corrigida com sucesso!';
    }

    res.json({
      success: true,
      message: mensagemResposta,
      nota: notaNumber.toFixed(2),
      notaLiberada: liberarNota,
      aluno: {
        id: alunoId,
        nome: provaRealizada?.alunoId?.nome || resultado?.alunoNome || 'Aluno'
      },
      prova: { id: prova._id, titulo: prova.titulo }
    });

  } catch (error) {
    logger.error('❌ Erro ao corrigir prova:', error);
    res.status(500).json({
      success: false,
      error: 'Erro interno ao corrigir prova: ' + error.message
    });
  }
});

// ============================================================================
// POST /api/professor/provas/:provaId/corrigir-discursivas
// ============================================================================
router.post('/provas/:provaId/corrigir-discursivas', authenticateTokenLocal, verificarProfessor, async (req, res) => {
    try {
        const provaId = req.params.provaId;
        const professorId = req.userId;
        const isAdmin = req.isAdmin;

        const { alunoId, correcoes, liberarNota } = req.body;

        if (!alunoId || !Array.isArray(correcoes)) {
            return res.status(400).json({
                success: false,
                error: 'alunoId e correcoes (array) são obrigatórios'
            });
        }

        const prova = await Prova.findById(provaId);
        if (!prova) return res.status(404).json({ success: false, error: 'Prova não encontrada' });

        if (prova.userId.toString() !== professorId && !isAdmin) {
            return res.status(403).json({ success: false, error: 'Você não é o professor desta prova' });
        }

        const resultado = await Resultado.findOne({ provaId, userId: alunoId });
        if (!resultado) {
            return res.status(404).json({
                success: false,
                error: 'Resultado não encontrado para este aluno'
            });
        }

        // Mapeia as correções recebidas do frontend (por ID e por Número para segurança)
        const mapCorrPorId = new Map();
        const mapCorrPorNumero = new Map();
        correcoes.forEach((c) => {
            if (c && c.questaoId) mapCorrPorId.set(String(c.questaoId), c);
            if (c && c.questaoNumero) mapCorrPorNumero.set(Number(c.questaoNumero), c);
        });

        let discursivasTotal = 0;
        let discursivasCorrigidas = 0;

        // Atualiza as notas individuais das discursivas corrigidas
        resultado.resultadoDetalhado = (resultado.resultadoDetalhado || []).map((det) => {
            if (det.tipo !== 'discursiva') return det;

            discursivasTotal += 1;
            
            // 🔥 FALLBACK: Busca a correção por ID ou por Número
            const corr = mapCorrPorId.get(String(det.questaoId)) || mapCorrPorNumero.get(Number(det.questaoNumero));

            if (corr) {
                // 🔥 FALLBACK: Acha a questão original por ID ou por Número
                const questaoOriginal = prova.questoes.find(q => 
                    String(q._id) === String(det.questaoId)
                ) || prova.questoes[Number(det.questaoNumero) - 1];

                // O teto (max) é o peso da questão (valor). Se não existir, usa pontuacaoMaxima.
                const max = Number(questaoOriginal?.valor) || Number(questaoOriginal?.pontuacaoMaxima) || det.pontuacaoMaxima || 10;
                
                let pts = Number(corr.pontuacaoObtida);
                if (isNaN(pts)) pts = 0;
                
                // Sanitiza para não passar do teto
                pts = Math.max(0, Math.min(max, pts));

                det.pontuacaoObtida = pts;
                det.pontuacaoMaxima = max; 
                det.corrigida = true;
                det.corrigidaPor = professorId;
                det.corrigidaEm = new Date();
                det.observacaoProfessor = corr.observacaoProfessor || '';
            }

            if (det.corrigida) discursivasCorrigidas += 1;
            return det;
        });

        // ====================================================================
        // 🔥 CÁLCULO PROPORCIONAL CORRIGIDO (Escala 0 a 10 garantida)
        // ====================================================================
        
        // 1. Soma o peso real de todas as questões da prova
        const pesoTotalProva = prova.questoes.reduce((soma, q) => {
            return soma + (Number(q.valor) || (q.tipo === 'discursiva' ? (q.pontuacaoMaxima || 10) : 1));
        }, 0);

        let pontosObtidosProva = 0;

        // 2. Percorre todas as questões para somar os pontos obtidos
        (resultado.resultadoDetalhado || []).forEach((det) => {
            // Busca a questão original (por ID ou Número)
            const questaoOriginal = prova.questoes.find(q => 
                String(q._id) === String(det.questaoId)
            ) || prova.questoes[Number(det.questaoNumero) - 1];

            const valorQuestao = Number(questaoOriginal?.valor) || (det.tipo === 'discursiva' ? (questaoOriginal?.pontuacaoMaxima || 10) : 1);

            if (det.tipo === 'discursiva') {
                if (det.corrigida) {
                    const pontosObtidos = Number(det.pontuacaoObtida) || 0;
                    const pontosMax = Number(det.pontuacaoMaxima) || valorQuestao || 10;
                    
                    // Proporção de acerto da discursiva (de 0 a 1)
                    const proporcaoAcerto = pontosMax > 0 ? (pontosObtidos / pontosMax) : 0;
                    
                    // Adiciona à conta os pontos ponderados pelo peso da questão
                    pontosObtidosProva += proporcaoAcerto * valorQuestao;
                }
            } else {
                if (det.correto) {
                    pontosObtidosProva += valorQuestao;
                }
            }
        });

        // 3. Calcula a nota final normalizada para 10
        const notaTotal = pesoTotalProva > 0 
            ? (pontosObtidosProva / pesoTotalProva) * 10 
            : 0;

        // Salva os resultados no banco
        resultado.nota = Number(Math.min(10, notaTotal).toFixed(2));
        resultado.notaAutomatica = Number(notaTotal.toFixed(2)); 
        resultado.notaDiscursivas = Number(notaTotal.toFixed(2));
        resultado.discursivasTotal = discursivasTotal;
        resultado.discursivasCorrigidas = discursivasCorrigidas;
        resultado.tipoNota = 'mista';

        // Define o status
        const todasCorrigidas = discursivasTotal === 0 || discursivasCorrigidas === discursivasTotal;
        resultado.status = todasCorrigidas ? 'corrigida' : 'aguardando_correcao';

        if (liberarNota === true) resultado.notaLiberada = true;

        await resultado.save();

        // Atualiza contador global na prova
        try {
            const agg = await Resultado.aggregate([
                { $match: { provaId: new mongoose.Types.ObjectId(provaId) } },
                { $group: { _id: null, total: { $sum: '$discursivasCorrigidas' } } }
            ]);
            prova.totalDiscursivasCorrigidas = agg?.[0]?.total || 0;
            await prova.save();
        } catch (_) { /* não bloqueia se der erro no agregador */ }

        // Envia notificação se a nota foi liberada
        if (liberarNota === true && Notificacao) {
            try {
                await new Notificacao({
                    usuarioId: alunoId,
                    tipo: 'prova_corrigida',
                    titulo: '✅ Prova Corrigida',
                    mensagem: `Sua nota na prova "${prova.titulo}" foi liberada: ${resultado.nota.toFixed(2)}`,
                    icone: '✅',
                    cor: '#10b981',
                    link: `/aluno.html?prova=${provaId}`,
                    prioridade: 4,
                    dados: {
                        provaId: prova._id,
                        provaTitulo: prova.titulo,
                        nota: resultado.nota,
                        tipo: 'nota_liberada'
                    }
                }).save();
            } catch (notifErr) {
                logger.warn('⚠️ Erro ao notificar aluno:', notifErr.message);
            }
        }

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
        logger.error('❌ Erro ao corrigir discursivas (professor):', error);
        res.status(500).json({ success: false, error: 'Erro interno: ' + error.message });
    }
});

// ============================================================================
// POST /api/professor/provas/:provaId/liberar-notas
// ============================================================================
router.post('/provas/:provaId/liberar-notas', authenticateTokenLocal, verificarProfessor, async (req, res) => {
  try {
    const provaId = req.params.provaId;
    const professorId = req.userId;
    const isAdmin = req.isAdmin;

    logger.info(`📝 Professor ${professorId} liberando todas as notas da prova ${provaId}`);

    const prova = await Prova.findById(provaId);
    if (!prova) return res.status(404).json({ success: false, error: 'Prova não encontrada' });

    if (prova.userId.toString() !== professorId && !isAdmin) {
      return res.status(403).json({ success: false, error: 'Você não é o professor desta prova' });
    }

    const provasRealizadas = await ProvaRealizada.find({
      provaId,
      nota: { $ne: null },
      notaLiberada: false
    }).populate('alunoId', 'nome onesignalPlayerId');

    const resultados = await Resultado.find({
      provaId,
      nota: { $ne: null },
      notaLiberada: false
    }).populate('userId', 'nome onesignalPlayerId');

    let contadorProvas = 0;
    for (const pr of provasRealizadas) {
      pr.notaLiberada = true;
      pr.status = 'corrigida';
      await pr.save();
      contadorProvas++;
    }

    let contadorResultados = 0;
    for (const r of resultados) {
      r.notaLiberada = true;
      await r.save();
      contadorResultados++;
    }

    const totalLiberados = contadorProvas + contadorResultados;

    logger.info(`✅ ${totalLiberados} notas liberadas para a prova ${provaId}`);

    if (totalLiberados > 0 && Notificacao) {
      let pushAtivado = false;
      if (Config) {
        try {
          const configDoc = await Config.findOne({ chave: 'notificacoes' });
          pushAtivado = configDoc?.valor?.push === true;
        } catch (err) {
          logger.warn('⚠️ Erro ao buscar config de notificações:', err.message);
        }
      }

      let oneSignal = null;
      if (pushAtivado) {
        try {
          const OneSignalService = require('../services/onesignal-service');
          oneSignal = new OneSignalService();
        } catch (err) {
          logger.warn('⚠️ OneSignalService não disponível:', err.message);
        }
      }

      const todosAlunos = [...provasRealizadas, ...resultados];

      for (const item of todosAlunos) {
        try {
          const alunoId = item.alunoId?._id || item.userId?._id;
          const nota = item.nota;
          if (!alunoId) continue;

          await new Notificacao({
            usuarioId: alunoId,
            tipo: 'resultado_liberado',
            titulo: '📊 Resultado Liberado!',
            mensagem: `Sua nota na prova "${prova.titulo}" foi liberada: ${nota.toFixed(2)}`,
            icone: '🎯',
            cor: '#28a745',
            link: `/aluno.html?prova=${provaId}`,
            prioridade: 4,
            dados: {
              provaId: prova._id,
              provaTitulo: prova.titulo,
              nota
            }
          }).save();

          if (pushAtivado && oneSignal) {
            const playerId = item.alunoId?.onesignalPlayerId || item.userId?.onesignalPlayerId;
            if (playerId) {
              await oneSignal.enviarPush(
                alunoId, '📊 Resultado Liberado!',
                `Sua nota em "${prova.titulo}" foi liberada: ${nota.toFixed(2)}`,
                { tipo: 'resultado_liberado', provaId: prova._id, nota }
              );
            }
          }
        } catch (notifError) {
          logger.error('⚠️ Erro ao notificar aluno:', notifError.message);
        }
      }
    }

    res.json({
      success: true,
      message: `Notas liberadas para ${totalLiberados} alunos!`,
      totalLiberados,
      provasLiberadas: contadorProvas,
      resultadosLiberados: contadorResultados,
      prova: {
        id: prova._id,
        titulo: prova.titulo,
        totalParticipantes: prova.totalParticipantes || 0
      }
    });

  } catch (error) {
    logger.error('❌ Erro ao liberar notas:', error);
    res.status(500).json({
      success: false,
      error: 'Erro interno ao liberar notas: ' + error.message
    });
  }
});

// ============================================================================
// POST /api/professor/provas/:provaId/nota-manual
// ============================================================================
router.post('/provas/:provaId/nota-manual', authenticateTokenLocal, verificarProfessor, async (req, res) => {
  try {
    const { provaId } = req.params;
    const { alunoId, nota, observacao, respostas: respostasEnviadas } = req.body;
    const professorId = req.userId;
    const isAdmin = req.isAdmin;

    logger.info(`📝 Professor ${professorId} atribuindo NOTA MANUAL para prova ${provaId}, aluno ${alunoId}, nota: ${nota}`);

    const notaNumber = parseFloat(nota);
    if (isNaN(notaNumber) || notaNumber < 0 || notaNumber > 10) {
      return res.status(400).json({ success: false, error: 'Nota inválida. Deve ser entre 0 e 10' });
    }

    const prova = await Prova.findById(provaId);
    if (!prova) return res.status(404).json({ success: false, error: 'Prova não encontrada' });

    if (prova.userId.toString() !== professorId && !isAdmin) {
      return res.status(403).json({ success: false, error: 'Você não é o professor desta prova' });
    }

    const aluno = await User.findById(alunoId);
    if (!aluno) return res.status(404).json({ success: false, error: 'Aluno não encontrado' });

    let turma = null;
    let alunoNaTurma = false;

    if (prova.turmaId) {
      turma = await Turma.findById(prova.turmaId);
      if (turma) {
        if (turma.alunos) {
          alunoNaTurma = turma.alunos.some(a => a.toString() === alunoId);
        }
        if (!alunoNaTurma) {
          logger.info(`➕ Adicionando aluno ${aluno.nome} (${alunoId}) à turma ${turma.nome}...`);
          turma.alunos = turma.alunos || [];
          turma.alunos.push(alunoId);
          await turma.save();
          alunoNaTurma = true;
        }
      }
    }

    const totalQuestoes = prova.questoes.length;
    const resultadoDetalhadoManual = [];

    // 🔥 Respostas marcadas no cartão (vindas de corrigir-prova), indexadas pelo nº da questão
    const respostasPorNumero = new Map();
    if (Array.isArray(respostasEnviadas)) {
      respostasEnviadas.forEach((r, pos) => {
        if (!r || typeof r !== 'object') return;
        const n = parseInt(r.questaoNumero, 10);
        if (!isNaN(n)) respostasPorNumero.set(n, r);
      });
    }
    const temRespostasEnviadas = respostasPorNumero.size > 0;
    const letraParaIndice = (v) => {
      if (v === null || v === undefined || v === '') return null;
      if (typeof v === 'number') return v;
      const t = String(v).trim().toUpperCase();
      if (/^[A-J]$/.test(t)) return t.charCodeAt(0) - 65;
      const n = parseInt(t, 10);
      return isNaN(n) ? null : n;
    };
    let acertosMC = 0;
    let totalMC = 0;

    for (let i = 0; i < totalQuestoes; i++) {
      const q = prova.questoes[i];
      if (!q) continue;

      if (q.tipo === 'discursiva') {
        resultadoDetalhadoManual.push({
          questaoId: q._id,
          questaoNumero: i + 1,
          tipo: 'discursiva',
          pergunta: q.pergunta,
          respostaTexto: '',
          respostaEsperada: q.respostaEsperada || '',
          palavrasChave: q.palavrasChave || [],
          pontuacaoMaxima: q.pontuacaoMaxima || 10,
          pontuacaoObtida: null,
          corrigida: true,
          corrigidaPor: professorId,
          corrigidaEm: new Date(),
          observacaoProfessor: observacao || 'Correção manual (prova impressa)'
        });
      } else {
        totalMC++;
        const enviada = respostasPorNumero.get(i + 1);
        const idxMarcada = enviada ? letraParaIndice(enviada.resposta) : null;
        const correto = idxMarcada !== null && idxMarcada === letraParaIndice(q.respostaCorreta);
        if (correto) acertosMC++;
        resultadoDetalhadoManual.push({
          questaoId: q._id,
          questaoNumero: i + 1,
          tipo: 'multipla_escolha',
          pergunta: q.pergunta,
          opcoes: q.opcoes,
          // guarda a letra marcada (A, B, C...) ou null se em branco/anulada
          respostaAluno: idxMarcada !== null ? String.fromCharCode(65 + idxMarcada) : null,
          respostaCorreta: q.respostaCorreta,
          correto,
          explicacao: `Nota ${notaNumber} atribuída manualmente. Observação: ${observacao || 'Nenhuma'}`
        });
      }
    }

    // Só grava acertos quando as respostas realmente vieram (evita zerar registros antigos)
    const acertosParaSalvar = temRespostasEnviadas ? acertosMC : null;

    const totalDiscursivas = (prova.questoes || []).filter(q => q.tipo === 'discursiva').length;

    let provaRealizada = await ProvaRealizada.findOne({ provaId, alunoId });
    const dataAgora = new Date();

    if (provaRealizada) {
      provaRealizada.notaManual = notaNumber;
      provaRealizada.notaManualLiberada = true;
      provaRealizada.notaManualObservacao = observacao || `Nota manual atribuída em ${dataAgora.toLocaleDateString('pt-BR')}`;
      provaRealizada.notaManualData = dataAgora;
      provaRealizada.notaManualAtribuidaPor = professorId;
      provaRealizada.resultadoDetalhadoManual = resultadoDetalhadoManual;
      if (acertosParaSalvar !== null) {
        provaRealizada.acertos = acertosParaSalvar;
        provaRealizada.total = totalMC;
      }
      provaRealizada.status = 'corrigida';
      provaRealizada.tipoNota = provaRealizada.nota !== null && provaRealizada.nota !== undefined ? 'ambas' : 'manual';
      provaRealizada.temDiscursivas = totalDiscursivas > 0;
      provaRealizada.discursivasTotal = totalDiscursivas;
      provaRealizada.discursivasCorrigidas = totalDiscursivas;
      await provaRealizada.save();
    } else {
      provaRealizada = await new ProvaRealizada({
        provaId,
        alunoId,
        respostas: [],
        nota: null,
        notaManual: notaNumber,
        notaManualLiberada: true,
        notaManualObservacao: observacao || `Nota manual atribuída em ${dataAgora.toLocaleDateString('pt-BR')}`,
        notaManualData: dataAgora,
        notaManualAtribuidaPor: professorId,
        resultadoDetalhadoManual: resultadoDetalhadoManual,
        acertos: acertosParaSalvar !== null ? acertosParaSalvar : 0,
        total: totalMC,
        tempoGasto: 0,
        dataRealizacao: dataAgora,
        status: 'corrigida',
        notaLiberada: false,
        resultadoDetalhado: [],
        tipoNota: 'manual',
        origem: 'manual_impressa',
        temDiscursivas: totalDiscursivas > 0,
        discursivasTotal: totalDiscursivas,
        discursivasCorrigidas: totalDiscursivas
      }).save();
    }

    // Recalcula médias
    const todasProvasRealizadas = await ProvaRealizada.find({ provaId });

    let somaNotasAutomaticas = 0, somaNotasManuais = 0;
    let totalNotasAutomaticas = 0, totalNotasManuais = 0;

    todasProvasRealizadas.forEach(pr => {
      if (pr.nota !== null && pr.nota !== undefined && !isNaN(pr.nota)) {
        somaNotasAutomaticas += pr.nota;
        totalNotasAutomaticas++;
      }
      if (pr.notaManual !== null && pr.notaManual !== undefined && !isNaN(pr.notaManual)) {
        somaNotasManuais += pr.notaManual;
        totalNotasManuais++;
      }
    });

    prova.mediaNotasAutomaticas = totalNotasAutomaticas > 0 ? somaNotasAutomaticas / totalNotasAutomaticas : 0;
    prova.mediaNotasManuais = totalNotasManuais > 0 ? somaNotasManuais / totalNotasManuais : 0;

    const totalNotas = somaNotasAutomaticas + somaNotasManuais;
    const countNotas = totalNotasAutomaticas + totalNotasManuais;
    prova.mediaGeral = countNotas > 0 ? totalNotas / countNotas : 0;
    await prova.save();

    if (Notificacao) {
      try {
        await new Notificacao({
          usuarioId: alunoId,
          tipo: 'sistema',
          titulo: '📝 Nota da Prova Impressa Liberada!',
          mensagem: `Sua nota da prova impressa "${prova.titulo}" foi registrada: ${notaNumber.toFixed(1)}`,
          icone: '📝',
          cor: '#f59e0b',
          link: `/aluno.html?prova=${provaId}`,
          prioridade: 4,
          dados: {
            provaId: prova._id,
            provaTitulo: prova.titulo,
            nota: notaNumber,
            tipo: 'manual'
          }
        }).save();
      } catch (notifError) {
        logger.error('⚠️ Erro ao notificar aluno:', notifError.message);
      }
    }

    res.json({
      success: true,
      message: `Nota manual ${notaNumber.toFixed(1)} registrada para ${aluno.nome}!`,
      notaManual: notaNumber,
      provaRealizada: {
        id: provaRealizada._id,
        notaAutomatica: provaRealizada.nota,
        notaManual: provaRealizada.notaManual,
        tipoNota: provaRealizada.tipoNota
      },
      alunoAdicionado: !alunoNaTurma,
      turma: turma ? { id: turma._id, nome: turma.nome, totalAlunos: turma.alunos.length } : null
    });

  } catch (error) {
    logger.error('❌ Erro ao atribuir nota manual:', error);
    res.status(500).json({
      success: false,
      error: 'Erro interno ao atribuir nota manual: ' + error.message
    });
  }
});

// ============================================================================
// GET /api/professor/resultados
// ============================================================================
router.get('/resultados', authenticateTokenLocal, verificarProfessor, async (req, res) => {
  try {
    const professorId = req.userId;

    logger.info(`📊 Professor ${professorId} buscando resultados (ProvaRealizada + Resultado)`);

    const provas = await Prova.find({ userId: professorId })
      .populate('turmaId', 'nome disciplina')
      .lean();

    if (!provas || provas.length === 0) {
      return res.json({
        success: true,
        mensagem: 'Você ainda não criou nenhuma prova',
        resultados: [],
        estatisticas: { totalProvas: 0, totalAlunos: 0, mediaGeral: '0.0', taxaConclusao: 0 }
      });
    }

    const resultadosCompletos = [];
    let totalAlunos = 0;
    let somaNotas = 0;
    let contadorNotas = 0;
    const alunosProcessados = new Set();

    for (const prova of provas) {
      const provasRealizadas = await ProvaRealizada.find({ provaId: prova._id })
        .populate('alunoId', 'nome email matricula')
        .lean();

      const resultados = await Resultado.find({ provaId: prova._id })
        .populate('userId', 'nome email matricula')
        .lean();

      for (const pr of provasRealizadas) {
        if (!pr.alunoId) continue;
        const alunoId = pr.alunoId._id.toString();

        const notaFinal = pr.notaManual !== null ? pr.notaManual : pr.nota;
        const notaLiberada = pr.notaManualLiberada || pr.notaLiberada;
        const tipoNota = pr.tipoNota || (pr.notaManual !== null ? 'manual' : 'automatica');

        if (!alunosProcessados.has(`${prova._id}-${alunoId}`)) {
          alunosProcessados.add(`${prova._id}-${alunoId}`);

          const totalQuestoes = prova.questoes?.length || 0;
          const acertos = notaFinal !== null ? Math.round((notaFinal / 10) * totalQuestoes) : 0;
          const porcentagem = notaFinal !== null ? ((acertos / totalQuestoes) * 100).toFixed(1) : '0.0';

          resultadosCompletos.push({
            provaId: prova._id,
            provaTitulo: prova.titulo || 'Sem título',
            provaConteudo: prova.conteudo || '',
            provaDataLimite: prova.dataLimite,
            periodo: prova.periodo || '1',
            turmaId: prova.turmaId?._id,
            turmaNome: prova.turmaId?.nome || 'Turma não especificada',
            turmaDisciplina: prova.turmaId?.disciplina || '',
            alunoId,
            alunoNome: pr.alunoId.nome || 'Aluno não identificado',
            alunoEmail: pr.alunoId.email || '',
            alunoMatricula: pr.alunoId.matricula || '',
            nota: notaFinal,
            notaAutomatica: pr.nota,
            notaManual: pr.notaManual,
            notaDiscursivas: pr.notaDiscursivas || 0,
            tipoNota,
            acertos,
            total: totalQuestoes,
            porcentagem,
            tempoGasto: pr.tempoGasto || 0,
            dataEntrega: pr.dataRealizacao,
            notaLiberada,
            status: pr.status || (notaFinal !== null ? 'corrigida' : 'pendente'),
            cancelada: pr.cancelada || false,
            temDiscursivas: pr.temDiscursivas || false,
            discursivasTotal: pr.discursivasTotal || 0,
            discursivasCorrigidas: pr.discursivasCorrigidas || 0,
            origem: 'prova_realizada',
            id: pr._id
          });

          if (notaFinal !== null && !isNaN(notaFinal)) {
            totalAlunos++;
            somaNotas += notaFinal;
            contadorNotas++;
          }
        }
      }

      for (const r of resultados) {
        if (!r.userId) continue;
        const alunoId = r.userId._id.toString();

        const notaFinal = r.nota;
        const notaLiberada = r.notaLiberada;

        if (!alunosProcessados.has(`${prova._id}-${alunoId}`)) {
          alunosProcessados.add(`${prova._id}-${alunoId}`);

          const totalQuestoes = prova.questoes?.length || r.total || 0;
          const acertos = r.acertos || (notaFinal !== null ? Math.round((notaFinal / 10) * totalQuestoes) : 0);
          const porcentagem = notaFinal !== null ? ((acertos / totalQuestoes) * 100).toFixed(1) : '0.0';

          resultadosCompletos.push({
            provaId: prova._id,
            provaTitulo: prova.titulo || 'Sem título',
            provaConteudo: prova.conteudo || '',
            provaDataLimite: prova.dataLimite,
            periodo: prova.periodo || '1',
            turmaId: prova.turmaId?._id,
            turmaNome: prova.turmaId?.nome || 'Turma não especificada',
            turmaDisciplina: prova.turmaId?.disciplina || '',
            alunoId,
            alunoNome: r.userId.nome || 'Aluno não identificado',
            alunoEmail: r.userId.email || '',
            alunoMatricula: r.userId.matricula || '',
            nota: notaFinal,
            notaAutomatica: r.notaAutomatica != null ? r.notaAutomatica : r.nota,
            notaDiscursivas: r.notaDiscursivas || 0,
            notaManual: r.notaManual ?? null,
            tipoNota: 'automatica',
            acertos,
            total: totalQuestoes,
            porcentagem,
            tempoGasto: r.tempoGasto || 0,
            dataEntrega: r.dataRealizacao || r.createdAt,
            notaLiberada,
            status: r.status || (notaFinal !== null ? 'corrigida' : 'pendente'),
            cancelada: r.cancelada || false,
            temDiscursivas: r.temDiscursivas || false,
            discursivasTotal: r.discursivasTotal || 0,
            discursivasCorrigidas: r.discursivasCorrigidas || 0,
            origem: 'resultado',
            id: r._id
          });

          if (notaFinal !== null && !isNaN(notaFinal)) {
            totalAlunos++;
            somaNotas += notaFinal;
            contadorNotas++;
          }
        }
      }
    }

    await require('../models/ProvaProgresso').anexar(resultadosCompletos);

    const totalAlunosUnicos = alunosProcessados.size;
    const mediaGeral = contadorNotas > 0 ? (somaNotas / contadorNotas).toFixed(1) : '0.0';
    const taxaConclusao = totalAlunosUnicos > 0 ? Math.round((totalAlunos / totalAlunosUnicos) * 100) : 0;

    const estatisticas = {
      totalProvas: provas.length,
      totalAlunos: totalAlunosUnicos,
      mediaGeral,
      taxaConclusao,
      totalNotasManuais: resultadosCompletos.filter(r => r.tipoNota === 'manual').length,
      totalNotasAutomaticas: resultadosCompletos.filter(r => r.tipoNota === 'automatica').length,
      totalComDiscursivas: resultadosCompletos.filter(r => r.temDiscursivas).length,
      totalAguardandoCorrecao: resultadosCompletos.filter(r => r.status === 'aguardando_correcao').length,
      provas: provas.map(prova => ({
        id: prova._id,
        titulo: prova.titulo || 'Sem título',
        totalQuestoes: prova.questoes?.length || 0,
        temDiscursivas: prova.temDiscursivas || false,
        dificuldade: prova.dificuldade || 'media',
        dataLimite: prova.dataLimite
      }))
    };

    return res.json({
      success: true,
      resultados: resultadosCompletos,
      estatisticas,
      mensagem: `Encontrados ${resultadosCompletos.length} resultados`
    });

  } catch (error) {
    logger.error('❌ Erro crítico ao buscar resultados:', error);
    return res.status(500).json({
      success: false,
      error: 'Erro interno ao buscar resultados: ' + error.message,
      detalhes: process.env.NODE_ENV === 'development'
        ? { stack: error.stack, name: error.name }
        : undefined
    });
  }
});

// ============================================================================
// GET /api/professor/resultados/notas-alunos
// ============================================================================
router.get('/resultados/notas-alunos', authenticateTokenLocal, verificarProfessor, async (req, res) => {
  try {
    const professorId = req.userId;
    const { turmaId, disciplina, periodo, status } = req.query;

    let query = {};
    if (turmaId && turmaId !== '') query.turmaId = turmaId;

    const turmasQuery = { professorId };
    if (turmaId) turmasQuery._id = turmaId;

    const turmas = await Turma.find(turmasQuery).select('_id');
    const turmasIds = turmas.map(t => t._id);

    if (turmasIds.length === 0) {
      return res.json({ success: true, resultados: [] });
    }

    query.turmaId = { $in: turmasIds };

    if (periodo && periodo !== '') {
      const dias = parseInt(periodo);
      const dataLimite = new Date();
      dataLimite.setDate(dataLimite.getDate() - dias);
      query.dataRealizacao = { $gte: dataLimite };
    }

    const resultados = await Resultado.find(query)
      .populate('alunoId', 'nome email matricula')
      .populate('provaId', 'titulo disciplina')
      .populate('turmaId', 'nome disciplina')
      .sort({ dataRealizacao: -1 });

    const resultadosFormatados = resultados.map(r => ({
      alunoId: r.alunoId?._id,
      alunoNome: r.alunoId?.nome,
      alunoEmail: r.alunoId?.email,
      alunoMatricula: r.alunoId?.matricula,
      provaId: r.provaId?._id,
      provaTitulo: r.provaId?.titulo,
      turmaId: r.turmaId?._id,
      turmaNome: r.turmaId?.nome,
      turmaDisciplina: r.turmaId?.disciplina,
      disciplina: r.provaId?.disciplina || r.turmaId?.disciplina,
      dataRealizacao: r.dataRealizacao,
      nota: r.nota,
      acertos: r.acertos,
      total: r.total,
      status: r.status,
      notaLiberada: r.notaLiberada,
      cancelada: r.cancelada,
      temDiscursivas: r.temDiscursivas || false,
      discursivasTotal: r.discursivasTotal || 0,
      discursivasCorrigidas: r.discursivasCorrigidas || 0
    }));

    res.json({
      success: true,
      resultados: resultadosFormatados,
      total: resultadosFormatados.length
    });

  } catch (error) {
    logger.error('Erro ao buscar notas:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

// ============================================================================
// GET /api/professor/provas/:provaId/cancelamento-detailed
// ============================================================================
router.get('/provas/:provaId/cancelamento-detailed', authenticateTokenLocal, verificarProfessor, async (req, res) => {
  try {
    const provaId = req.params.provaId;
    const alunoId = req.query.alunoId;

    const prova = await Prova.findById(provaId);
    if (!prova) return res.status(404).json({ success: false, error: 'Prova não encontrada' });

    if (prova.userId.toString() !== req.userId) {
      return res.status(403).json({
        success: false,
        error: 'Você não tem permissão para acessar os detalhes desta prova'
      });
    }

    if (!alunoId) {
      return res.status(400).json({ success: false, error: 'ID do aluno não especificado' });
    }

    const provaRealizada = await ProvaRealizada.findOne({
      provaId, alunoId,
      $or: [{ status: 'cancelada' }, { cancelada: true }]
    })
      .populate('provaId', 'titulo conteudo dataLimite userId')
      .populate('alunoId', 'nome email matricula');

    const resultado = await Resultado.findOne({
      provaId, userId: alunoId,
      $or: [{ status: 'cancelada' }, { cancelada: true }]
    })
      .populate('provaId', 'titulo conteudo dataLimite userId');

    if (!provaRealizada && !resultado) {
      return res.status(404).json({
        success: false,
        error: 'Prova cancelada não encontrada para este aluno'
      });
    }

    const dadosCancelamento = provaRealizada || resultado;
    const aluno = provaRealizada?.alunoId || await User.findById(alunoId);

    const motivo = dadosCancelamento.motivoCancelamento || '';
    const tipoInfo = determinarTipoCancelamento(
      motivo,
      dadosCancelamento.flagViolacao,
      dadosCancelamento.estatisticasCancelamento
    );

    let estatisticas = dadosCancelamento.estatisticasCancelamento || {};
    if (!estatisticas.timestamp && dadosCancelamento.createdAt) {
      estatisticas.timestamp = dadosCancelamento.createdAt;
    }

    const professor = await User.findById(req.userId).select('nome email');

    res.json({
      success: true,
      tipo: 'cancelada',
      tipoCancelamento: tipoInfo.tipo,
      tituloStatus: tipoInfo.tituloStatus,
      icone: tipoInfo.icone,
      corPrincipal: tipoInfo.corPrincipal,
      corFundo: tipoInfo.corFundo,
      prova: {
        id: prova?._id,
        titulo: prova?.titulo || 'Prova não encontrada',
        conteudo: prova?.conteudo || 'Conteúdo não especificado',
        dataLimite: prova?.dataLimite,
        professorNome: professor?.nome
      },
      aluno: {
        id: alunoId,
        nome: aluno?.nome || 'Aluno',
        email: aluno?.email || 'Não informado',
        matricula: aluno?.matricula || 'Não informada'
      },
      cancelamento: {
        motivo,
        data: dadosCancelamento.dataRealizacao || dadosCancelamento.createdAt,
        nota: dadosCancelamento.nota || 0,
        tempoGasto: dadosCancelamento.tempoGasto || 0,
        respostas: dadosCancelamento.respostas || [],
        historico: dadosCancelamento.historicoEventos || []
      },
      estatisticas,
      professor: professor ? { nome: professor.nome, email: professor.email } : null,
      logTimestamp: estatisticas.timestamp || new Date().toISOString(),
      mensagem: tipoInfo.tipo === 'violacao'
        ? 'Esta prova foi cancelada por violação das regras estabelecidas para realização da avaliação.'
        : 'Esta prova foi cancelada automaticamente por expiração do prazo de entrega.',
      recomendacao: tipoInfo.tipo === 'violacao'
        ? `O aluno ${aluno?.nome || 'não identificado'} violou as regras da prova. Recomende ao aluno que respeite as normas nas próximas avaliações.`
        : `O aluno ${aluno?.nome || 'não identificado'} não realizou a prova dentro do prazo. Considere ajustar os prazos ou entrar em contato com o aluno.`,
      informacoesTecnicas: {
        dataRealizacao: dadosCancelamento.dataRealizacao,
        duracaoProva: prova?.duracao,
        totalQuestoes: prova?.quantidadeQuestoes,
        porcentagemRealizada: dadosCancelamento.respostas
          ? Math.round((dadosCancelamento.respostas.filter(r => r !== null && r !== undefined).length / prova?.quantidadeQuestoes) * 100)
          : 0
      }
    });

  } catch (error) {
    logger.error('❌ Erro ao buscar detalhes de cancelamento (professor):', error);
    res.status(500).json({
      success: false,
      error: 'Erro interno ao buscar detalhes do cancelamento: ' + error.message
    });
  }
});

// ============================================================================
// DELETE /api/professor/provas/:provaId
// ============================================================================
router.delete('/provas/:provaId', authenticateTokenLocal, verificarProfessor, async (req, res) => {
  try {
    const provaId = req.params.provaId;
    const usuarioId = req.userId;
    const usuarioRole = req.userRole;
    const isAdmin = req.isAdmin;

    logger.info(`🗑️ Tentativa de exclusão da prova ${provaId} pelo usuário ${usuarioId} (${usuarioRole})`);

    const prova = await Prova.findById(provaId);
    if (!prova) return res.status(404).json({ success: false, error: 'Prova não encontrada' });

    const isProfessorDaProva = prova.userId && prova.userId.toString() === usuarioId;
    if (!isAdmin && !isProfessorDaProva) {
      return res.status(403).json({
        success: false,
        error: 'Apenas professores (da prova) ou administradores podem excluir provas'
      });
    }

    const totalResultados = await Resultado.countDocuments({ provaId });
    const totalProvasRealizadas = await ProvaRealizada.countDocuments({ provaId });

    if (totalResultados > 0) await Resultado.deleteMany({ provaId });
    if (totalProvasRealizadas > 0) await ProvaRealizada.deleteMany({ provaId });

    if (prova.turmaId) {
      await Turma.updateOne({ _id: prova.turmaId }, { $pull: { provas: provaId } });
    }

    await Prova.deleteOne({ _id: provaId });

    res.json({
      success: true,
      message: `Prova "${prova.titulo}" excluída com sucesso!`,
      estatisticas: {
        provaExcluida: prova.titulo,
        resultadosExcluidos: totalResultados,
        provasRealizadasExcluidas: totalProvasRealizadas
      }
    });

  } catch (error) {
    logger.error('❌ Erro ao excluir prova:', error);
    res.status(500).json({
      success: false,
      error: 'Erro interno ao excluir prova: ' + error.message
    });
  }
});

// ============================================================================
// GET /api/professor/notificacoes/cancelamentos
// ============================================================================
router.get('/notificacoes/cancelamentos', authenticateTokenLocal, verificarProfessor, async (req, res) => {
  try {
    const professorId = req.userId;

    const provas = await Prova.find({ userId: professorId });
    const provaIds = provas.map(p => p._id);

    const vinteQuatroHorasAtras = new Date(Date.now() - 24 * 60 * 60 * 1000);

    const provasCanceladas = await ProvaRealizada.find({
      provaId: { $in: provaIds },
      status: 'cancelada',
      dataRealizacao: { $gte: vinteQuatroHorasAtras }
    })
      .populate('alunoId', 'nome email')
      .populate('provaId', 'titulo')
      .sort({ dataRealizacao: -1 })
      .limit(10);

    const cancelamentosFormatados = provasCanceladas.map(pc => ({
      id: pc._id,
      alunoId: pc.alunoId?._id,
      alunoNome: pc.alunoId?.nome || 'Aluno',
      alunoEmail: pc.alunoId?.email || '',
      provaId: pc.provaId?._id,
      provaTitulo: pc.provaId?.titulo || 'Prova',
      motivo: pc.motivoCancelamento || 'Violação das regras',
      estatisticas: pc.estatisticasCancelamento || {},
      nota: pc.nota,
      dataCancelamento: pc.dataRealizacao,
      visualizada: pc.visualizada || false
    }));

    res.json({
      success: true,
      cancelamentos: cancelamentosFormatados,
      total: cancelamentosFormatados.length,
      mensagem: cancelamentosFormatados.length > 0
        ? `${cancelamentosFormatados.length} prova(s) cancelada(s) nas últimas 24 horas`
        : 'Nenhuma prova cancelada recentemente'
    });

  } catch (error) {
    logger.error('❌ Erro ao buscar notificações de cancelamento:', error);
    res.status(500).json({ success: false, error: 'Erro interno: ' + error.message });
  }
});

// ============================================================================
// EXPORTAR ROUTER
// ============================================================================
module.exports = router;