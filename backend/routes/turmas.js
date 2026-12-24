// ============================================================================
// TURMAS - EducaPleno
// ============================================================================
// Descrição: Rotas gerais de turmas (usadas por alunos, professores).
//
// ⚠️ IMPORTANTE: As rotas ADMIN de turmas (CRUD, alunos) já estão em
//    routes/admin.js. Aqui só ficam as rotas de uso geral/professor/aluno.
//
// Rotas incluídas:
//   - GET    /api/turmas              - Listar turmas do usuário logado
//   - POST   /api/turmas              - Criar turma (professor/admin)
//   - POST   /api/turmas/entrar       - Aluno entra por código
//   - GET    /api/turmas/:id          - Buscar turma específica
//   - DELETE /api/turmas/:id          - Excluir turma (professor/admin)
//   - GET    /api/turmas/:id/alunos   - Listar alunos da turma
//   - GET    /api/turmas/:id/provas   - Listar provas da turma
//   - POST   /api/turmas/:id/prova-v2 - Criar prova com IA (Groq)
//   - POST   /api/turmas/:id/prova-manual - Criar prova manual (sem IA, rascunho)
//
// Rotas públicas (expostas em /api via publicoRouter):
//   - GET    /api/cursos              - Listar cursos + turmas (para cadastro)
//   - GET    /api/cursos/:id          - Buscar curso específico
//   - GET    /api/eixos               - Listar eixos (para cadastro)
//   - GET    /api/eixos/:id           - Buscar eixo específico
//
// 🔥 IMPORTANTE (v2):
//   O GET /api/cursos agora busca turmas em 3 níveis:
//   1. Array embutido curso.turmas (onde o ADMIN cadastra)
//   2. Coleção Turma por cursoId (turmas criadas por professores)
//   3. Coleção Turma por nome do curso (fallback final)
//
// Autor: Equipe de Desenvolvimento
// ============================================================================

const express = require('express');
const router = express.Router();
const path = require('path');
const fs = require('fs');
const jwt = require('jsonwebtoken');
const mongoose = require('mongoose');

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

let Prova = null;
try {
  Prova = require('../models/Prova');
} catch (err) {
  console.warn('[turmas] Model Prova não disponível:', err.message);
}

let Turma = null;
try {
  Turma = require('../models/Turma');
} catch (err) {
  console.warn('[turmas] Model Turma não disponível:', err.message);
}

let Eixo = null;
try {
  Eixo = require('../models/Eixo');
} catch (err) {
  console.warn('[turmas] Model Eixo não disponível:', err.message);
}

let Curso = null;
try {
  Curso = require('../models/Cursos');
} catch (err) {
  console.warn('[turmas] Model Curso não disponível:', err.message);
}

let Resultado = null;
try {
  Resultado = mongoose.model('Resultado');
} catch (err) {
  console.warn('[turmas] Model Resultado não disponível:', err.message);
}

let ProvaRealizada = null;
try {
  ProvaRealizada = mongoose.model('ProvaRealizada');
} catch (err) {
  console.warn('[turmas] Model ProvaRealizada não disponível:', err.message);
}

let Config = null;
try {
  Config = mongoose.model('Config');
} catch (err) {
  console.warn('[turmas] Model Config não disponível:', err.message);
}

let Notificacao = null;
try {
  Notificacao = mongoose.model('Notificacao');
} catch (err) {
  console.warn('[turmas] Model Notificacao não disponível:', err.message);
}

// ============================================================================
// MULTER PARA UPLOAD DA CRIAÇÃO DE PROVAS
// ============================================================================

const multer = require('multer');

const uploadStorage = multer.diskStorage({
  destination: function (req, file, cb) {
    const uploadDir = path.join(__dirname, '..', 'uploads');
    if (!fs.existsSync(uploadDir)) {
      fs.mkdirSync(uploadDir, { recursive: true });
    }
    cb(null, uploadDir);
  },
  filename: function (req, file, cb) {
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
    const ext = path.extname(file.originalname);
    cb(null, file.fieldname + '-' + uniqueSuffix + ext);
  }
});

const upload = multer({
  storage: uploadStorage,
  limits: { fileSize: 10 * 1024 * 1024 },
  fileFilter: function (req, file, cb) {
    const allowedTypes = /jpeg|jpg|png|gif|pdf|doc|docx|txt/;
    const extname = allowedTypes.test(path.extname(file.originalname).toLowerCase());
    const mimetype = allowedTypes.test(file.mimetype) || file.mimetype === 'text/plain';
    if (mimetype && extname) return cb(null, true);
    cb(new Error('Tipo de arquivo não permitido'));
  }
});

const uploadMultiple = upload.fields([
  { name: 'arquivos', maxCount: 10 },
  { name: 'imagens', maxCount: 10 }
]);

// ============================================================================
// GROQ (IA) - Instância local
// ============================================================================

let groq = null;
try {
  const Groq = require('groq-sdk');
  if (process.env.GROQ_API_KEY) {
    groq = new Groq({ apiKey: process.env.GROQ_API_KEY });
  }
} catch (err) {
  console.warn('[turmas] Groq SDK não disponível:', err.message);
}

// ============================================================================
// MIDDLEWARES LOCAIS
// ============================================================================

const authenticateTokenLocal = (req, res, next) => {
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
// FUNÇÃO AUXILIAR: processar anexos para IA
// ============================================================================
async function extrairTextoArquivo(file) {
  const ext = path.extname(file.originalname).toLowerCase();
  try {
    if (ext === '.txt') return await fs.promises.readFile(file.path, 'utf8');
    if (ext === '.docx') {
      const mammoth = require('mammoth');
      return (await mammoth.extractRawText({ path: file.path })).value;
    }
    if (ext === '.pdf') {
      const { PDFParse } = require('pdf-parse');
      const parser = new PDFParse({ data: await fs.promises.readFile(file.path) });
      try {
        return (await parser.getText({ pageJoiner: '' })).text;
      } finally {
        await parser.destroy();
      }
    }
  } catch (e) {
    logger.warn(`⚠️ Não foi possível ler o anexo ${file.originalname}: ${e.message}`);
  }
  return '';
}

async function processarAnexosParaIA(anexos, textos = {}) {
  try {
    if (!anexos || anexos.length === 0) {
      return "Nenhum anexo fornecido.";
    }

    let contextoFormatado = `## 📎 ANEXOS:\n\n`;

    for (let i = 0; i < anexos.length; i++) {
      const anexo = anexos[i];
      contextoFormatado += `### ANEXO ${i + 1}: ${anexo.titulo || 'Sem título'}\n`;
      contextoFormatado += `- **Tipo:** ${anexo.tipo}\n`;

      const texto = (textos[anexo.nomeArquivo] || (anexo.tipo === 'texto' && anexo.conteudo) || '').trim();
      if (texto) {
        const conteudoLimitado = texto.length > 5000
          ? texto.substring(0, 5000) + "... [truncado]"
          : texto;
        contextoFormatado += `- **Conteúdo:**\n${conteudoLimitado}\n\n`;
      } else {
        contextoFormatado += `- **Arquivo:** ${anexo.nomeArquivo}\n\n`;
      }
    }

    return contextoFormatado;
  } catch (error) {
    logger.error('❌ Erro ao processar anexos:', error);
    return "Erro ao processar anexos.";
  }
}

// ============================================================================
// HEALTH CHECK
// ============================================================================
router.get('/health', (req, res) => {
  res.json({
    success: true,
    status: 'online',
    service: 'Turmas',
    models: {
      Turma: !!Turma,
      Prova: !!Prova,
      Eixo: !!Eixo,
      Curso: !!Curso,
      Resultado: !!Resultado,
      ProvaRealizada: !!ProvaRealizada,
      Config: !!Config,
      Notificacao: !!Notificacao,
      Groq: !!groq
    }
  });
});

// ============================================================================
// ⚠️ ROTAS ESPECÍFICAS (SEM :id) — DEVEM VIR ANTES DE /:id
// ============================================================================

// ============================================================================
// POST /api/turmas/entrar - Aluno entra na turma por código
// ============================================================================
router.post('/entrar', authenticateTokenLocal, async (req, res) => {
  try {
    const { codigo } = req.body;

    if (!codigo) {
      return res.status(400).json({
        success: false,
        error: 'Código da turma é obrigatório'
      });
    }

    const turma = await Turma.findOne({ codigo: codigo.toUpperCase() });

    if (!turma) {
      return res.status(404).json({
        success: false,
        error: 'Turma não encontrada'
      });
    }

    if (turma.alunos.includes(req.userId)) {
      return res.status(400).json({
        success: false,
        error: 'Você já está nesta turma'
      });
    }

    turma.alunos.push(req.userId);
    await turma.save();

    res.json({
      success: true,
      message: 'Entrou na turma com sucesso',
      turma: {
        id: turma._id,
        nome: turma.nome,
        disciplina: turma.disciplina,
        codigo: turma.codigo
      }
    });

  } catch (error) {
    logger.error('Erro ao entrar na turma:', error);
    res.status(500).json({
      success: false,
      error: 'Erro ao entrar na turma'
    });
  }
});

// ============================================================================
// GET /api/turmas - Listar turmas do usuário logado
// ============================================================================
router.get('/', authenticateTokenLocal, async (req, res) => {
  try {
    let query = {};
    let eixoDoAluno = null;

    if (req.userRole === 'professor') {
      query.professorId = req.userId;
    } else if (req.userRole === 'aluno') {
      const aluno = await User.findById(req.userId).select('curso');

      if (aluno && aluno.curso) {
        const curso = await Curso.findOne({ nome: aluno.curso }).populate('eixoId');
        if (curso && curso.eixoId) {
          eixoDoAluno = curso.eixoId.nome;
          logger.info(`🎯 Eixo do aluno: ${eixoDoAluno}`);
        }
      }

      query.alunos = req.userId;
    }

    const turmas = await Turma.find(query)
      .populate('professorId', 'nome email')
      .populate('alunos', 'nome email')
      .sort({ createdAt: -1 });

    // Contagem REAL de provas: consulta a coleção Prova em vez de contar os IDs guardados em
    // Turma.provas (essa lista fica com IDs "órfãos" quando um rascunho é apagado/limpo e fazia
    // a tela mostrar "1 prova" sem existir nenhuma). Para o aluno, rascunhos e provas não
    // publicadas não contam, pois ele não as enxerga.
    const filtroContagemProvas = req.userRole === 'aluno'
      ? { status: { $ne: 'rascunho' }, publicada: { $ne: false } }
      : {};

    const turmasComInfo = await Promise.all(turmas.map(async (t) => {
      let eixoInfo = null;
      // Se o modelo Prova não carregou, volta ao comportamento antigo em vez de derrubar a lista
      const totalProvasReais = Prova
        ? await Prova.countDocuments({ turmaId: t._id, ...filtroContagemProvas })
        : (t.provas ? t.provas.length : 0);

      if (t.eixo) {
        const eixo = await Eixo.findOne({ nome: t.eixo });
        if (eixo) {
          eixoInfo = {
            id: eixo._id,
            nome: eixo.nome,
            label: eixo.label,
            cor: eixo.cor,
            icone: eixo.icone
          };
        }
      }

      return {
        id: t._id,
        nome: t.nome,
        disciplina: t.disciplina,
        descricao: t.descricao,
        codigo: t.codigo,
        eixo: t.eixo,
        eixoInfo: eixoInfo,
        professor: t.professorId ? {
          id: t.professorId._id,
          nome: t.professorId.nome,
          email: t.professorId.email
        } : null,
        totalAlunos: t.alunos ? t.alunos.length : 0,
        totalProvas: totalProvasReais,
        dataCriacao: t.createdAt || t.dataCriacao,
        ativa: t.ativa !== false,
        isDoEixoDoAluno: eixoDoAluno ? t.eixo === eixoDoAluno : false
      };
    }));

    res.json({
      success: true,
      turmas: turmasComInfo
    });

  } catch (error) {
    logger.error('❌ Erro ao listar turmas:', error);
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

// ============================================================================
// POST /api/turmas - Criar turma (professor/admin)
// ============================================================================
router.post('/', authenticateTokenLocal, async (req, res) => {
  try {
    const isAdmin = req.userRole === 'admin' || req.userRole === 'super_admin';
    if (!isAdmin && req.userRole !== 'professor') {fv
      return res.status(403).json({
        success: false,
        error: 'Apenas professores e administradores podem criar turmas'
      });
    }

    const { nome, disciplina, eixo, descricao } = req.body;

    const eixoExistente = await Eixo.findOne({ nome: eixo });
    if (!eixoExistente) {
      return res.status(400).json({
        success: false,
        error: 'Eixo não encontrado no sistema'
      });
    }

    // 🔥 1. Busca alunos que JÁ estão na turma "nome" (pelo campo string)
    const alunosComTurma = await User.find({
      role: 'aluno',
      turma: nome
    }).select('_id');

    const idsAlunos = alunosComTurma.map(a => a._id);
    logger.info(`👥 POST /turmas: ${idsAlunos.length} aluno(s) com turma="${nome}" encontrados`);

    // 🔥 2. Cria a turma COM o array alunos preenchido
    const turma = new Turma({
      nome,
      disciplina,
      eixo: eixo,
      eixoId: eixoExistente._id,
      descricao,
      professorId: req.userId,
      alunos: idsAlunos  // ✅ Preenche o array
    });

    await turma.save();

    // 🔥 3. Busca também alunos do CURSO correspondente (nome da turma = código tipo "204")
    //    Se o admin cria curso.turmas[] com código "204", o aluno.turma pode ser "204"
    //    ou pode ser "204" via aluno.curso. Vamos varrer os alunos sem turma definida
    //    e do mesmo eixo para incluí-los.
    if (idsAlunos.length === 0) {
      logger.info(`🔍 POST /turmas: nenhum aluno com turma="${nome}". Tentando buscar por curso do eixo "${eixo}"`);

      // Busca cursos desse eixo para pegar nomes
      const cursosDoEixo = await Curso.find({ eixo: eixo }).select('nome').lean();
      const nomesCursos = cursosDoEixo.map(c => c.nome);

      if (nomesCursos.length > 0) {
        const alunosDoEixo = await User.find({
          role: 'aluno',
          curso: { $in: nomesCursos }
        }).select('_id');

        if (alunosDoEixo.length > 0) {
          const novosIds = alunosDoEixo.map(a => a._id);
          turma.alunos = novosIds;
          await turma.save();
          logger.info(`🔗 POST /turmas: ${novosIds.length} aluno(s) do eixo "${eixo}" adicionados ao array`);
        }
      }
    }

    res.status(201).json({
      success: true,
      turma: {
        id: turma._id,
        nome: turma.nome,
        disciplina: turma.disciplina,
        eixo: turma.eixo,
        codigo: turma.codigo,
        professorId: turma.professorId,
        totalAlunos: turma.alunos.length  // ✅ Agora retorna o total correto
      }
    });

  } catch (error) {
    logger.error('Erro ao criar turma:', error);
    res.status(500).json({
      success: false,
      error: 'Erro ao criar turma'
    });
  }
});

// ============================================================================
// GET /api/turmas/:id - Buscar turma específica
// ============================================================================
router.get('/:id', authenticateTokenLocal, async (req, res) => {
  try {
    const turmaId = req.params.id;
    const userId = req.userId;
    const userRole = req.userRole;

    logger.info(`🔍 Buscando turma: ${turmaId} para usuário: ${userId} (${userRole})`);

    const isPermitted = userRole === 'professor' ||
      userRole === 'admin' ||
      userRole === 'super_admin' ||
      userRole === 'setor_pedagogico';

    if (!isPermitted) {
      return res.status(403).json({
        success: false,
        error: 'Você não tem permissão para ver esta turma'
      });
    }

    const turma = await Turma.findById(turmaId)
      .populate('professorId', 'nome email')
      .populate('alunos', 'nome email matricula')
      .lean();

    if (!turma) {
      return res.status(404).json({
        success: false,
        error: 'Turma não encontrada'
      });
    }

    if (userRole !== 'setor_pedagogico' && turma.professorId._id.toString() !== userId && userRole !== 'admin' && userRole !== 'super_admin') {
      return res.status(403).json({
        success: false,
        error: 'Você não tem permissão para ver esta turma'
      });
    }

    const provas = await Prova.find({ turmaId: turmaId })
      .select('titulo status quantidadeQuestoes dataLimite')
      .sort({ createdAt: -1 })
      .lean();

    res.json({
      success: true,
      turma: {
        id: turma._id,
        nome: turma.nome,
        disciplina: turma.disciplina,
        eixo: turma.eixo,
        codigo: turma.codigo,
        descricao: turma.descricao,
        dataCriacao: turma.dataCriacao,
        ativa: turma.ativa,
        professor: turma.professorId ? {
          nome: turma.professorId.nome,
          email: turma.professorId.email
        } : null,
        totalAlunos: turma.alunos ? turma.alunos.length : 0,
        totalProvas: provas.length,
        alunos: turma.alunos ? turma.alunos.map(a => ({
          id: a._id,
          nome: a.nome,
          email: a.email,
          matricula: a.matricula
        })) : [],
        provas: provas.map(p => ({
          id: p._id,
          titulo: p.titulo,
          status: p.status,
          quantidadeQuestoes: p.quantidadeQuestoes,
          dataLimite: p.dataLimite
        }))
      }
    });

  } catch (error) {
    logger.error('❌ Erro ao buscar turma:', error);
    res.status(500).json({
      success: false,
      error: 'Erro interno ao buscar turma: ' + error.message
    });
  }
});

// ============================================================================
// DELETE /api/turmas/:id - Excluir turma (professor/admin)
// ============================================================================
router.delete('/:id', authenticateTokenLocal, async (req, res) => {
  try {
    const turmaId = req.params.id;
    const usuarioId = req.userId;
    const usuarioRole = req.userRole;
    const { confirmacao } = req.body;

    logger.info(`🗑️ Tentativa de exclusão da turma ${turmaId} por ${usuarioRole} ${usuarioId}`);
    logger.info(`   Confirmação recebida: "${confirmacao || '(nenhuma)'}"`);

    // ========================================================================
    // 1️⃣ VALIDAR CONFIRMAÇÃO OBRIGATÓRIA
    // ========================================================================
    if (!confirmacao || confirmacao.trim().toUpperCase() !== 'EXCLUIR TURMA') {
      logger.warn(`⚠️ Confirmação inválida: "${confirmacao}"`);
      return res.status(400).json({
        success: false,
        error: 'Para confirmar a exclusão, digite exatamente: EXCLUIR TURMA',
        codigo: 'CONFIRMACAO_INVALIDA',
        esperado: 'EXCLUIR TURMA'
      });
    }

    // ========================================================================
    // 2️⃣ BUSCAR TURMA
    // ========================================================================
    const turma = await Turma.findById(turmaId);
    if (!turma) {
      logger.warn(`⚠️ Turma ${turmaId} não encontrada`);
      return res.status(404).json({
        success: false,
        error: 'Turma não encontrada'
      });
    }

    logger.info(`📊 Turma encontrada: "${turma.nome}" (${turma.codigo || 'sem código'})`);

    // ========================================================================
    // 3️⃣ VERIFICAR PERMISSÕES
    // ========================================================================
    const isAdmin = usuarioRole === 'admin' || usuarioRole === 'super_admin';

    // Extrai o ID do professor de forma robusta (string, ObjectId ou objeto populado)
    let professorIdDaTurma = null;
    if (turma.professorId) {
      professorIdDaTurma = (turma.professorId._id || turma.professorId).toString();
    }

    const isProfessorDaTurma = professorIdDaTurma && professorIdDaTurma === usuarioId.toString();

    logger.info(`🔍 Permissões: Admin=${isAdmin}, ProfessorDaTurma=${isProfessorDaTurma}`);

    if (!isAdmin && !isProfessorDaTurma) {
      logger.warn(`⛔ ${usuarioId} (${usuarioRole}) tentou excluir turma de ${professorIdDaTurma}`);
      return res.status(403).json({
        success: false,
        error: 'Você não tem permissão para excluir esta turma'
      });
    }

    // ========================================================================
    // 4️⃣ ESTATÍSTICAS PRÉ-EXCLUSÃO
    // ========================================================================
    const totalAlunos = (turma.alunos || []).length;
    const totalProvas = (turma.provas || []).length;

    // ========================================================================
    // 5️⃣ BUSCAR E REMOVER PROVAS ASSOCIADAS
    // ========================================================================
    const provasAssociadas = await Prova.find({ turmaId: turmaId });
    logger.info(`📝 ${provasAssociadas.length} prova(s) encontrada(s) na coleção Prova`);

    let resultadosRemovidos = 0;
    let provasRealizadasRemovidas = 0;

    for (const prova of provasAssociadas) {
      const resRes = await Resultado.deleteMany({ provaId: prova._id });
      resultadosRemovidos += resRes.deletedCount || 0;

      const resPR = await ProvaRealizada.deleteMany({ provaId: prova._id });
      provasRealizadasRemovidas += resPR.deletedCount || 0;

      await Prova.findByIdAndDelete(prova._id);

      logger.info(`   ✅ Prova "${prova.titulo}" removida (${resRes.deletedCount || 0} resultados, ${resPR.deletedCount || 0} provas realizadas)`);
    }

    // ========================================================================
    // 6️⃣ DESVINCULAR ALUNOS
    // ========================================================================
    // ⚠️ IMPORTANTE: o schema do User tem campo `turma` (string),
    //    NÃO tem campo `turmas` (array). O código antigo usava
    //    `$pull: { turmas: turmaId }` — que não fazia NADA.
    // ========================================================================
    let alunosDesvinculados = 0;

    if (totalAlunos > 0) {
      logger.info(`📌 Mantendo vínculo: ${totalAlunos} aluno(s) permanecem com turma="${turma.nome}"`);
      logger.info(`   ➜ Use POST /api/admin/turmas/:id/alunos para vinculá-los a outra turma`);
    }

    // ========================================================================
    // 7️⃣ EXCLUIR A TURMA
    // ========================================================================
    await Turma.findByIdAndDelete(turmaId);

    logger.info(`✅ Turma "${turma.nome}" (${turma.codigo}) EXCLUÍDA com sucesso`);

    // ========================================================================
    // 8️⃣ RESPOSTA COM ESTATÍSTICAS
    // ========================================================================
    res.json({
      success: true,
      message: `Turma "${turma.nome}" excluída com sucesso!`,
      detalhes: {
        turmaId: turma._id,
        turmaNome: turma.nome,
        turmaCodigo: turma.codigo,
        alunosDesvinculados,
        provasRemovidas: provasAssociadas.length,
        resultadosRemovidos,
        provasRealizadasRemovidas
      }
    });

  } catch (error) {
    logger.error('❌ Erro ao excluir turma:', error);
    logger.error('   Stack:', error.stack);

    // Tratamento específico por tipo de erro
    if (error.name === 'CastError') {
      return res.status(400).json({
        success: false,
        error: 'ID da turma inválido'
      });
    }

    res.status(500).json({
      success: false,
      error: 'Erro interno ao excluir turma: ' + error.message
    });
  }
});

// ============================================================================
// GET /api/turmas/:id/alunos - Listar alunos da turma
// ============================================================================
router.get('/:id/alunos', authenticateTokenLocal, async (req, res) => {
  try {
    const turmaId = req.params.id;
    const userId = req.userId;
    const userRole = req.userRole;

    logger.info(`👥 GET /turmas/${turmaId}/alunos - role: ${userRole}, userId: ${userId}`);

    const isAdmin = userRole === 'admin' || userRole === 'super_admin';
    const isPedagogico = userRole === 'setor_pedagogico';
    const isProfessor = userRole === 'professor';

    if (!isAdmin && !isPedagogico && !isProfessor) {
      return res.status(403).json({
        success: false,
        error: 'Você não tem permissão para ver os alunos desta turma'
      });
    }

    const turma = await Turma.findById(turmaId)
      .populate('alunos', 'nome email matricula')
      .lean();

    if (!turma) {
      return res.status(404).json({
        success: false,
        error: 'Turma não encontrada'
      });
    }

    // 🔥 Extrai ID do professor de forma robusta (string, ObjectId, ou objeto populado)
    let professorIdDaTurma = null;
    if (turma.professorId) {
      professorIdDaTurma = (turma.professorId._id || turma.professorId).toString();
    }

    const isDonoDaTurma = professorIdDaTurma && professorIdDaTurma === userId.toString();

    logger.info(`🔍 Verificação: dono=${isDonoDaTurma}, admin=${isAdmin}, pedagogico=${isPedagogico}`);

    if (!isAdmin && !isPedagogico && !isDonoDaTurma) {
      return res.status(403).json({
        success: false,
        error: 'Você não tem permissão para ver os alunos desta turma'
      });
    }

    // 🔥 CORREÇÃO: se o array `turma.alunos` está vazio, buscar por `aluno.turma` (string)
    //    Isso resolve o caso das 35 alunos que estão no campo string mas não no array
    let alunos = turma.alunos || [];

    if (alunos.length === 0) {
      logger.info(`⚠️ Array turma.alunos vazio. Buscando por aluno.turma = "${turma.nome}"`);

      const alunosPorString = await User.find({
        role: 'aluno',
        turma: turma.nome
      }).select('nome email matricula');

      alunos = alunosPorString.map(a => ({
        _id: a._id,
        nome: a.nome,
        email: a.email,
        matricula: a.matricula
      }));

      logger.info(`🔗 Encontrados ${alunos.length} aluno(s) via campo string`);

      // 🔥 Auto-correção: sincroniza o array para não precisar buscar de novo
      if (alunos.length > 0) {
        turma.alunos = alunos.map(a => a._id);
        await Turma.findByIdAndUpdate(turmaId, { alunos: turma.alunos });
        logger.info(`✅ Array turma.alunos sincronizado com ${alunos.length} aluno(s)`);
      }
    }

    res.json({
      success: true,
      alunos: alunos.map(a => ({
        id: a._id,
        nome: a.nome,
        email: a.email,
        matricula: a.matricula
      })),
      total: alunos.length
    });

  } catch (error) {
    logger.error('❌ Erro ao buscar alunos:', error);
    res.status(500).json({
      success: false,
      error: 'Erro interno ao buscar alunos'
    });
  }
});

// ============================================================================
// GET /api/turmas/:id/provas - Listar provas de uma turma
// ============================================================================
router.get('/:id/provas', authenticateTokenLocal, async (req, res) => {
  try {
    const turmaId = req.params.id;
    const userId = req.userId;

    const turma = await Turma.findById(turmaId);

    if (!turma) {
      return res.status(404).json({
        success: false,
        error: 'Turma não encontrada'
      });
    }

    if (turma.professorId.toString() !== userId && req.userRole !== 'admin' && req.userRole !== 'super_admin') {
      return res.status(403).json({
        success: false,
        error: 'Você não tem permissão para ver as provas desta turma'
      });
    }

    const provas = await Prova.find({ turmaId: turmaId })
      .select('titulo status quantidadeQuestoes dataLimite createdAt')
      .sort({ createdAt: -1 })
      .lean();

    res.json({
      success: true,
      provas: provas.map(p => ({
        id: p._id,
        titulo: p.titulo,
        status: p.status,
        quantidadeQuestoes: p.quantidadeQuestoes,
        dataLimite: p.dataLimite,
        dataCriacao: p.createdAt
      }))
    });

  } catch (error) {
    logger.error('❌ Erro ao buscar provas:', error);
    res.status(500).json({
      success: false,
      error: 'Erro interno ao buscar provas'
    });
  }
});

// ============================================================================
// POST /api/turmas/:id/prova-v2 - Criar prova com IA (Groq) - COM DISCURSIVAS
// + DUPLICAÇÃO POR TURMA (Caminho 1: gera 1x, clona para turmasIds)
// ============================================================================
router.post('/:id/prova-v2', authenticateTokenLocal, uploadMultiple, async (req, res) => {
  try {
    const turma = await Turma.findById(req.params.id).populate('professorId', '_id nome email');

    if (!turma) {
      return res.status(404).json({
        success: false,
        error: 'Turma não encontrada'
      });
    }

    // ===== VERIFICAÇÃO DE PERMISSÃO =====
    const isAdmin = req.userRole === 'admin' || req.userRole === 'super_admin';

    let isProfessorDaTurma = false;

    if (turma.professorId && turma.professorId._id) {
      isProfessorDaTurma = turma.professorId._id.toString() === req.userId;
    } else if (turma.professorId && typeof turma.professorId === 'object' && turma.professorId.toString) {
      isProfessorDaTurma = turma.professorId.toString() === req.userId;
    } else if (turma.professorId) {
      isProfessorDaTurma = turma.professorId.toString() === req.userId;
    }

    logger.info('🔍 Verificação de permissão (prova-v2):', {
      isAdmin, isProfessorDaTurma, userId: req.userId, professorNaTurma: turma.professorId
    });

    if (!isAdmin && !isProfessorDaTurma) {
      return res.status(403).json({
        success: false,
        error: 'Apenas o professor desta turma pode criar provas'
      });
    }

    const {
      titulo,
      conteudo,
      tipoProva = 'simples',
      quantidadeQuestoes = 10,
      dificuldade = 'media',
      periodo = '1',
      adaptada,
      alternativas,
      publicoAlvo,
      dataLimite,
      horarioInicio,
      horarioTermino,
      anexosData = '[]',
      recursosAcessibilidade,
      professorId,
      composicao = 'mc',
      permiteDiscursivas,
      mixQuestoes
    } = req.body;

    // ============================================================
    // 🆕 CAMINHO 1: normaliza lista de turmas destino
    // ============================================================
    // Prioridade: body.turmasIds (array) > body.turmasIds (JSON string) > [req.params.id]
    let turmasIds = req.body.turmasIds;

    if (typeof turmasIds === 'string') {
      try {
        const parsed = JSON.parse(turmasIds);
        if (Array.isArray(parsed)) turmasIds = parsed;
      } catch (_) {
        turmasIds = null;
      }
    }

    if (!Array.isArray(turmasIds) || turmasIds.length === 0) {
      turmasIds = [req.params.id];
    }

    // Deduplica e remove inválidos
    turmasIds = [...new Set(turmasIds.map(String).filter(Boolean))];

    // Garante que a turma da URL está incluída
    if (!turmasIds.includes(String(req.params.id))) {
      turmasIds.unshift(String(req.params.id));
    }

    logger.info(`🏫 Turmas destino para duplicação: ${turmasIds.join(', ')}`);

    // Carrega todas as turmas destino de uma vez
    const turmasDestino = await Turma.find({ _id: { $in: turmasIds } })
      .populate('professorId', '_id nome email')
      .lean();

    if (turmasDestino.length === 0) {
      return res.status(404).json({
        success: false,
        error: 'Nenhuma turma válida encontrada para gerar a prova'
      });
    }

    // Verifica permissão em TODAS as turmas destino (professor precisa ser dono de todas)
    if (!isAdmin) {
      for (const t of turmasDestino) {
        const profId = t.professorId?._id ? t.professorId._id.toString() : String(t.professorId || '');
        if (profId !== req.userId) {
          return res.status(403).json({
            success: false,
            error: `Você não tem permissão para criar prova na turma "${t.nome}"`
          });
        }
      }
    }

    // Se algumas turmasIds não existiam, loga
    const idsEncontrados = new Set(turmasDestino.map(t => String(t._id)));
    const idsInvalidos = turmasIds.filter(id => !idsEncontrados.has(id));
    if (idsInvalidos.length > 0) {
      logger.warn(`⚠️ Turmas não encontradas (ignoradas): ${idsInvalidos.join(', ')}`);
    }

    // Reordena turmasDestino para preservar a ordem de turmasIds
    const turmasOrdenadas = turmasIds
      .map(id => turmasDestino.find(t => String(t._id) === id))
      .filter(Boolean);

    // ============ NORMALIZA COMPOSIÇÃO ============
    const composicaoNormalizada = ['mc', 'mista', 'discursiva'].includes(composicao)
      ? composicao
      : 'mc';

    const temDiscursivas = composicaoNormalizada === 'discursiva' || composicaoNormalizada === 'mista';

    let qtdDiscursivas = 0;
    let qtdMC = quantidadeQuestoes;

    if (composicaoNormalizada === 'discursiva') {
      qtdDiscursivas = quantidadeQuestoes;
      qtdMC = 0;
    } else if (composicaoNormalizada === 'mista') {
      let mix = mixQuestoes;
      if (typeof mix === 'string') {
        try { mix = JSON.parse(mix); } catch (_) { mix = null; }
      }
      qtdDiscursivas = parseInt(mix?.discursiva ?? req.body.qtdDiscursivas ?? 0) || 0;
      qtdDiscursivas = Math.max(0, Math.min(quantidadeQuestoes, qtdDiscursivas));
      qtdMC = quantidadeQuestoes - qtdDiscursivas;
    }

    logger.info(`📋 Composição: ${composicaoNormalizada} | MC: ${qtdMC} | Discursivas: ${qtdDiscursivas}`);

    // Processar anexos
    let anexos = [];
    try {
      anexos = JSON.parse(anexosData);
    } catch (error) {
      logger.warn('⚠️ Erro ao parsear anexos:', error);
    }

    if (req.files) {
      if (req.files.arquivos) {
        req.files.arquivos.forEach(file => {
          const ext = path.extname(file.originalname).toLowerCase();
          let tipo = 'outro';

          if (['.pdf'].includes(ext)) {
            tipo = 'pdf';
          } else if (['.txt', '.doc', '.docx'].includes(ext)) {
            tipo = 'texto';
          } else if (['.jpg', '.jpeg', '.png', '.gif'].includes(ext)) {
            tipo = 'imagem';
          }

          anexos.push({
            tipo, titulo: file.originalname, nomeArquivo: file.filename,
            tamanho: file.size, url: `/uploads/${file.filename}`, mimetype: file.mimetype
          });
        });
      }

      if (req.files.imagens) {
        req.files.imagens.forEach(file => {
          anexos.push({
            tipo: 'imagem', titulo: file.originalname, nomeArquivo: file.filename,
            tamanho: file.size, url: `/uploads/${file.filename}`, mimetype: file.mimetype
          });
        });
      }
    }

    // Validar horários
    if (!horarioInicio || !horarioTermino) {
      return res.status(400).json({ success: false, error: 'Horário de início e término são obrigatórios' });
    }

    const timeRegex = /^([01]?[0-9]|2[0-3]):[0-5][0-9]$/;
    if (!timeRegex.test(horarioInicio) || !timeRegex.test(horarioTermino)) {
      return res.status(400).json({ success: false, error: 'Formato de horário inválido. Use HH:mm (ex: 08:30)' });
    }

    const calcularDuracaoMinutos = (inicio, termino) => {
      const [h1, m1] = inicio.split(':').map(Number);
      const [h2, m2] = termino.split(':').map(Number);
      return (h2 * 60 + m2) - (h1 * 60 + m1);
    };

    const duracaoMinutos = calcularDuracaoMinutos(horarioInicio, horarioTermino);

    if (duracaoMinutos <= 0) {
      return res.status(400).json({ success: false, error: 'Horário de término deve ser depois do horário de início' });
    }

    const [configTempoMax, configTempoMin, configQuestoesMin, configQuestoesMax] = await Promise.all([
      Config.findOne({ chave: 'provas.tempoMaximo' }),
      Config.findOne({ chave: 'provas.tempoMinimo' }),
      Config.findOne({ chave: 'provas.questoesMinimas' }),
      Config.findOne({ chave: 'provas.questoesMaximas' })
    ]);

    const tempoMaximo = configTempoMax?.valor || 240;
    const tempoMinimo = configTempoMin?.valor || 10;
    const questoesMinimas = configQuestoesMin?.valor || 5;
    const questoesMaximas = configQuestoesMax?.valor || 50;

    if (duracaoMinutos < tempoMinimo) {
      return res.status(400).json({ success: false, error: `A prova deve ter no mínimo ${tempoMinimo} minutos de duração` });
    }
    if (duracaoMinutos > tempoMaximo) {
      return res.status(400).json({ success: false, error: `A prova não pode ter mais que ${tempoMaximo} minutos` });
    }
    if (quantidadeQuestoes < questoesMinimas) {
      return res.status(400).json({ success: false, error: `A prova deve ter no mínimo ${questoesMinimas} questões` });
    }
    if (quantidadeQuestoes > questoesMaximas) {
      return res.status(400).json({ success: false, error: `A prova não pode ter mais que ${questoesMaximas} questões` });
    }

    logger.info(`🤖 Professor ${req.userId} solicitando prova tipo ${tipoProva} (${composicaoNormalizada}) sobre: "${conteudo}" para ${turmasOrdenadas.length} turma(s)`);

    // Alunos destino (para o primeiro passo, só da turma principal — notificação)
    let alunosDestino = [];

    if (tipoProva === 'adaptada' || adaptada === true) {
      alunosDestino = await User.find({
        role: 'aluno',
        _id: { $in: turma.alunos || [] },
        precisaAcessibilidade: true
      }).select('_id nome email matricula precisaAcessibilidade condicaoAcessibilidade onesignalPlayerId');

      if (alunosDestino.length === 0) {
        return res.status(400).json({
          success: false,
          error: '❌ Não há alunos com necessidades de acessibilidade nesta turma.',
          detalhes: 'Crie uma turma com alunos que selecionaram "Sim" no campo de acessibilidade do cadastro.'
        });
      }
    } else {
      alunosDestino = await User.find({
        role: 'aluno',
        _id: { $in: turma.alunos || [] }
      }).select('_id nome email matricula onesignalPlayerId');
    }

    let questoesValidadas = [];
    let areaDetectada = 'geral';

    const exemplosPorArea = {
      matematica: {
        titulo: "PROBLEMAS DE CONTAGEM E RACIOCÍNIO LÓGICO",
        exemplo1: {
          pergunta: "Uma lanchonete tem uma promoção de combo com preço reduzido em que o cliente pode escolher 4 tipos diferentes de sanduíches, 3 tipos de bebida e 2 tipos de sobremesa. Quantos combos diferentes os clientes podem montar?",
          opcoes: ["A) 30 combos", "B) 22 combos", "C) 34 combos", "D) 24 combos", "E) 25 combos"],
          respostaCorreta: 3,
          explicacao: "Pelo Princípio Fundamental da Contagem: 4 × 3 × 2 = 24 combos diferentes.",
          conceitos: ["Princípio Fundamental da Contagem", "Multiplicação"]
        },
        exemplo2: {
          pergunta: "Em uma sala há 10 homens e 8 mulheres. Quantos grupos de 4 pessoas podem ser formados se cada grupo deve ter pelo menos 2 mulheres?",
          opcoes: ["A) 1820 grupos", "B) 2100 grupos", "C) 2310 grupos", "D) 2520 grupos", "E) 2730 grupos"],
          respostaCorreta: 2,
          explicacao: "Casos: 2 mulheres/2 homens: C(8,2)×C(10,2)=28×45=1260; 3 mulheres/1 homem: C(8,3)×C(10,1)=56×10=560; 4 mulheres: C(8,4)=70. Total: 1890.",
          conceitos: ["Combinações", "Casos possíveis"]
        }
      },
      portugues: {
        titulo: "INTERPRETAÇÃO DE TEXTO E GRAMÁTICA APLICADA",
        exemplo1: {
          pergunta: "Leia o trecho: 'O vento sussurrava segredos milenares aos ouvidos das montanhas, que guardavam em seu silêncio a memória dos tempos.' A figura de linguagem predominante no texto é:",
          opcoes: ["A) Metáfora", "B) Personificação", "C) Hipérbole", "D) Ironia", "E) Eufemismo"],
          respostaCorreta: 1,
          explicacao: "Personificação, pois atribui ações humanas (sussurrar, guardar memória) ao vento e às montanhas.",
          conceitos: ["Figuras de linguagem", "Personificação"]
        }
      },
      historia: {
        titulo: "ANÁLISE HISTÓRICA E INTERPRETAÇÃO DE FONTES",
        exemplo1: {
          pergunta: "A Revolução Industrial trouxe mudanças significativas na organização do trabalho. Qual das alternativas melhor descreve uma consequência social desse processo?",
          opcoes: [
            "A) Aumento do trabalho artesanal e fortalecimento das guildas.",
            "B) Surgimento do proletariado urbano e das fábricas.",
            "C) Redução da migração do campo para a cidade.",
            "D) Diminuição da jornada de trabalho e aumento dos salários.",
            "E) Fortalecimento dos laços comunitários tradicionais."
          ],
          respostaCorreta: 1,
          explicacao: "A Revolução Industrial levou à formação do proletariado urbano e ao sistema fabril.",
          conceitos: ["Revolução Industrial", "Transformações sociais"]
        }
      },
      biologia: {
        titulo: "PROBLEMAS DE GENÉTICA E ECOLOGIA",
        exemplo1: {
          pergunta: "Em uma população, a frequência do alelo dominante A é 0,6 e do alelo recessivo a é 0,4. Considerando o equilíbrio de Hardy-Weinberg, qual a frequência esperada de indivíduos heterozigotos?",
          opcoes: ["A) 0,16", "B) 0,24", "C) 0,36", "D) 0,48", "E) 0,64"],
          respostaCorreta: 3,
          explicacao: "Pela fórmula de Hardy-Weinberg: p² + 2pq + q² = 1. Heterozigotos = 2pq = 2 × 0,6 × 0,4 = 0,48.",
          conceitos: ["Genética de populações", "Equilíbrio de Hardy-Weinberg"]
        }
      },
      geral: {
        titulo: "PROBLEMAS DE RACIOCÍNIO LÓGICO E INTERPRETAÇÃO",
        exemplo1: {
          pergunta: "Três amigos - Ana, Bruno e Carla - têm idades diferentes. Sabe-se que: 1) Ana é mais velha que Bruno; 2) Carla é mais nova que Ana; 3) Bruno não é o mais novo. Qual a ordem correta das idades, do mais velho para o mais novo?",
          opcoes: ["A) Ana, Bruno, Carla", "B) Ana, Carla, Bruno", "C) Bruno, Ana, Carla", "D) Carla, Ana, Bruno", "E) Bruno, Carla, Ana"],
          respostaCorreta: 0,
          explicacao: "Das informações: 1) Ana > Bruno; 2) Carla < Ana; 3) Bruno não é o mais novo → Bruno > Carla. Portanto: Ana > Bruno > Carla.",
          conceitos: ["Raciocínio lógico", "Ordenação"]
        }
      },
      adaptada: {
        titulo: "QUESTÕES ADAPTADAS - ACESSIBILIDADE",
        exemplo1: {
          pergunta: "João tem 24 balas e quer dividir igualmente entre seus 3 amigos. Quantas balas cada amigo receberá?",
          opcoes: ["A) 6 balas", "B) 8 balas", "C) 10 balas"],
          respostaCorreta: 1,
          explicacao: "24 balas ÷ 3 amigos = 8 balas para cada amigo.",
          conceitos: ["Divisão", "Problemas matemáticos simples"]
        }
      }
    };

    try {
      if (!groq) throw new Error('Groq não configurado');

      const modelosAtuais = [
        "llama-3.3-70b-versatile",
        "llama-3.1-8b-instant",
        "openai/gpt-oss-120b",
        "openai/gpt-oss-20b",
        "qwen/qwen3-32b",
        "moonshotai/kimi-k2-instruct",
        "gemma2-9b-it",
        "allam-2-7b"
      ];

      // Texto dos arquivos enviados: usado só pela IA, não é gravado no banco
      const textosAnexos = {};
      for (const file of req.files?.arquivos || []) {
        textosAnexos[file.filename] = await extrairTextoArquivo(file);
      }
      const contextoAnexos = await processarAnexosParaIA(anexos, textosAnexos);

      const detectarArea = (conteudo) => {
        if (!conteudo || typeof conteudo !== 'string') return 'geral';
        const conteudoLower = conteudo.toLowerCase();
        const areas = {
          matematica: ['matemática','matematica','cálculo','calculo','álgebra','algebra','geometria','estatística','estatistica','número','numero','equação','equacao','função','funcao','trigonometria','logaritmo','derivada','integral','probabilidade','contagem','combinatória','combinatoria'],
          portugues: ['português','portugues','gramática','gramatica','literatura','redação','redacao','interpretação','interpretacao','texto','leitura','ortografia','sintaxe','semântica','semantica','figuras de linguagem','gêneros textuais','generos textuais','coesão','coesao','coerência','coerencia'],
          historia: ['história','historia','histórico','historico','guerra','revolução','revolucao','império','imperio','idade média','idade media','renascimento','independência','independencia','revolução industrial','revolucao industrial','república','republica','ditadura','democracia'],
          geografia: ['geografia','cartografia','clima','vegetação','vegetacao','relevo','hidrografia','população','populacao','urbanização','urbanizacao','globalização','globalizacao','meio ambiente','sustentabilidade','recursos naturais','energia','transportes'],
          biologia: ['biologia','célula','celula','genética','genetica','evolução','evolucao','ecologia','anatomia','fisiologia','botânica','botanica','zoologia','microbiologia','bioquímica','bioquimica','DNA','RNA','fotossíntese','fotossintese'],
          quimica: ['química','quimica','átomo','molécula','molecula','tabela periódica','reação','reacao','ácido','acido','base','pH','orgânica','organica','inorgânica','inorganica','estequiometria','termoquímica','eletroquímica'],
          fisica: ['física','fisica','mecânica','mecanica','termodinâmica','termodinamica','óptica','optica','eletricidade','magnetismo','ondas','relatividade','quântica','quantica','cinemática','dinâmica'],
          filosofia: ['filosofia','ética','etica','moral','epistemologia','metafísica','metafisica','lógica','logica','razão','razao','existencialismo','estoicismo','racionalismo','empirismo','kant','platão','aristóteles','sócrates'],
          sociologia: ['sociologia','sociedade','cultura','ideologia','poder','estado','classes sociais','trabalho','consumo','identidade','gênero','genero','etnia','raça','movimentos sociais','capitalismo','socialismo','democracia'],
          ingles: ['inglês','ingles','english','vocabulary','grammar','reading','writing','phrasal verb','idiom','comprehension'],
          artes: ['artes','arte','música','musica','teatro','dança','danca','cinema','pintura','escultura','arquitetura','fotografia','barroco','modernismo']
        };
        let areaEncontrada = 'geral';
        let maxMatches = 0;
        for (const [area, palavras] of Object.entries(areas)) {
          const matches = palavras.filter(p => conteudoLower.includes(p)).length;
          if (matches > maxMatches) { maxMatches = matches; areaEncontrada = area; }
        }
        return areaEncontrada;
      };

      areaDetectada = detectarArea(conteudo);

      let completion;
      let modeloUsado = '';

      for (const modelo of modelosAtuais) {
        try {
          logger.info(`🔄 Tentando modelo: ${modelo}`);

          let systemPrompt = '';
          let userPrompt = '';

          if (tipoProva === 'adaptada' || adaptada === true) {
            systemPrompt = `Você é um especialista em criar questões ACESSÍVEIS e ADAPTADAS para alunos com necessidades especiais.

REGRAS OBRIGATÓRIAS PARA PROVA ADAPTADA:
1. CADA questão deve ter EXATAMENTE 3 alternativas (A, B, C)
2. Linguagem SIMPLES, CLARA e OBJETIVA
3. Frases CURTAS (máximo 2 linhas por enunciado)
4. Evitar palavras difíceis, termos técnicos complexos
5. Alternativas curtas e de fácil compreensão
6. Explicações DETALHADAS e PASSO A PASSO
7. Questões DISCURSIVAS (quando solicitadas) NÃO têm alternativas: pergunta curta, simples e direta, com resposta esperada em poucas frases

FORMATO JSON EXIGIDO:
{
  "questoes": [
    {
      "tipo": "multipla_escolha",
      "pergunta": "Texto curto e claro da pergunta",
      "opcoes": ["A) ...", "B) ...", "C) ..."],
      "respostaCorreta": 2,
      "explicacao": "Explicação PASSO A PASSO",
      "dificuldade": "facil|media|dificil",
      "area": "área do conhecimento"
    },
    {
      "tipo": "discursiva",
      "pergunta": "Pergunta aberta, curta e clara",
      "respostaEsperada": "Resposta modelo em linguagem simples",
      "palavrasChave": ["conceito1", "conceito2"],
      "pontuacaoMaxima": 10,
      "linhasResposta": 5,
      "explicacao": "O que a resposta deve conter",
      "dificuldade": "facil|media|dificil",
      "area": "área do conhecimento"
    }
  ]
}
(Use o tipo "discursiva" SOMENTE se a instrução de quantidade pedir.)`;

            let instrucaoQuantidadeAdaptada = `GERE EXATAMENTE ${quantidadeQuestoes} questões de múltipla escolha (tipo: "multipla_escolha") com 3 alternativas.`;
            if (composicaoNormalizada === 'discursiva') {
              instrucaoQuantidadeAdaptada = `GERE EXATAMENTE ${qtdDiscursivas} QUESTÕES DISCURSIVAS (tipo: "discursiva"). NENHUMA de múltipla escolha.`;
            } else if (composicaoNormalizada === 'mista') {
              instrucaoQuantidadeAdaptada = `GERE EXATAMENTE ${qtdMC} questões de múltipla escolha (tipo: "multipla_escolha", 3 alternativas) e ${qtdDiscursivas} questões discursivas (tipo: "discursiva", sem alternativas). Total: ${quantidadeQuestoes}. Primeiro as de múltipla escolha, depois as discursivas.`;
            }

            const exemplos = exemplosPorArea.adaptada;
            userPrompt = `CRIE UMA PROVA ADAPTADA SOBRE: "${conteudo}"

INSTRUÇÃO DE QUANTIDADE: ${instrucaoQuantidadeAdaptada}

ÁREA: ${areaDetectada.toUpperCase()}

## EXEMPLOS DE QUESTÕES ADAPTADAS (3 ALTERNATIVAS):

EXEMPLO 1:
${exemplos.exemplo1.pergunta}
OPÇÕES: ${exemplos.exemplo1.opcoes.join(' | ')}
RESPOSTA CORRETA: ${String.fromCharCode(65 + exemplos.exemplo1.respostaCorreta)}
EXPLICAÇÃO: ${exemplos.exemplo1.explicacao}

## DIRETRIZES OBRIGATÓRIAS:
1. EXATAMENTE 3 alternativas por questão
2. Linguagem SIMPLES e ACESSÍVEL
3. Frases CURTAS (máximo 2 linhas)
4. Nível de dificuldade: ${dificuldade}
5. Contexto: ${contextoAnexos}

Agora crie a prova ADAPTADA sobre "${conteudo}" seguindo a INSTRUÇÃO DE QUANTIDADE (total: ${quantidadeQuestoes}):`;

          } else {
            const temAvisoMista = composicaoNormalizada === 'mista';
            const soDiscursiva = composicaoNormalizada === 'discursiva';

            systemPrompt = `Você é um especialista em criar questões de múltipla escolha E questões DISCURSIVAS de alta qualidade para todas as áreas do conhecimento.

═══════════════════════════════════════════════════════════
TIPOS DE QUESTÃO SUPORTADOS
═══════════════════════════════════════════════════════════

1. MÚLTIPLA ESCOLHA (tipo: "multipla_escolha"):
   - 5 alternativas (A, B, C, D, E) — formato ENEM quando tipoProva=enem
   - Alternativas PLAUSÍVEIS que testam compreensão profunda
   - Resposta correta NÃO ÓBVIA
   - Campo "respostaCorreta" = índice 0-4

2. DISCURSIVA (tipo: "discursiva"):
   - Pergunta ABERTA que exige raciocínio, argumentação, síntese ou aplicação
   - NÃO tem alternativas
   - Campo "respostaEsperada" = texto-modelo da resposta completa
   - Campo "palavrasChave" = array com termos/conceitos-chave que o aluno deve citar
   - Campo "pontuacaoMaxima" = valor em pontos (padrão 10)
   - Campo "linhasResposta" = quantas linhas o aluno terá (padrão 8)

═══════════════════════════════════════════════════════════
FORMATO JSON EXIGIDO (RESPEITE EXATAMENTE)
═══════════════════════════════════════════════════════════

{
  "questoes": [
    {
      "tipo": "multipla_escolha",
      "pergunta": "Texto completo da pergunta",
      "opcoes": ["A) ...", "B) ...", "C) ...", "D) ...", "E) ..."],
      "respostaCorreta": 2,
      "explicacao": "Explicação detalhada",
      "dificuldade": "facil|media|dificil"
    },
    {
      "tipo": "discursiva",
      "pergunta": "Pergunta discursiva clara e completa",
      "respostaEsperada": "Texto-modelo completo da resposta esperada",
      "palavrasChave": ["conceito1", "conceito2", "conceito3"],
      "pontuacaoMaxima": 10,
      "linhasResposta": 8,
      "explicacao": "O que deve conter na resposta para ser considerada completa",
      "dificuldade": "facil|media|dificil"
    }
  ]
}

═══════════════════════════════════════════════════════════
INSTRUÇÕES DE GERAÇÃO
═══════════════════════════════════════════════════════════
- Questões DEVEM ser desafiadoras mas justas
- Cada questão deve ter coerência interna
- A resposta esperada da discursiva deve SER uma resposta completa e exemplar
- As palavras-chave devem ser termos que OBRIGATORIAMENTE apareçam numa boa resposta
${temAvisoMista ? `- Esta é uma prova MISTA: gere ${qtdMC} questões de múltipla escolha e ${qtdDiscursivas} questões discursivas` : ''}
${soDiscursiva ? `- Esta prova é SOMENTE DISCURSIVA: gere ${qtdDiscursivas} questões discursivas` : ''}
`;

            let instrucaoQuantidade = '';
            if (composicaoNormalizada === 'discursiva') {
              instrucaoQuantidade = `GERE EXATAMENTE ${qtdDiscursivas} QUESTÕES DISCURSIVAS (tipo: "discursiva"). NENHUMA de múltipla escolha.`;
            } else if (composicaoNormalizada === 'mista') {
              instrucaoQuantidade = `GERE EXATAMENTE ${qtdMC} questões de múltipla escolha (tipo: "multipla_escolha") e ${qtdDiscursivas} questões discursivas (tipo: "discursiva"). A ordem deve ser: primeiro as de múltipla escolha, depois as discursivas.`;
            } else {
              instrucaoQuantidade = `GERE EXATAMENTE ${quantidadeQuestoes} questões de múltipla escolha (tipo: "multipla_escolha").`;
            }

            userPrompt = `CRIE UMA PROVA SOBRE: "${conteudo}"

ÁREA DETECTADA: ${areaDetectada.toUpperCase()}
DIFICULDADE: ${dificuldade}
${contextoAnexos}

═══════════════════════════════════════════════════════════
INSTRUÇÃO DE QUANTIDADE
═══════════════════════════════════════════════════════════
${instrucaoQuantidade}

═══════════════════════════════════════════════════════════
DIRETRIZES DE QUALIDADE
═══════════════════════════════════════════════════════════
1. Múltipla escolha: 5 alternativas VEROSSÍMEIS, resposta não óbvia
2. Discursivas: pergunta ABERTA que exija reflexão real, com respostaEsperada COMPLETA
3. Discursivas: inclua 3-6 palavrasChave relevantes
4. Tudo em português, com acentuação correta
5. Retorne APENAS o JSON, sem comentários antes ou depois

Agora crie a prova sobre "${conteudo}":`;
          }

          completion = await groq.chat.completions.create({
            model: modelo,
            messages: [
              { role: "system", content: systemPrompt },
              { role: "user", content: userPrompt }
            ],
            temperature: tipoProva === 'adaptada' ? 0.5 : (composicaoNormalizada !== 'mc' ? 0.6 : 0.7),
            max_tokens: 8000,
            top_p: 0.9,
            response_format: { type: "json_object" }
          });

          modeloUsado = modelo;
          logger.info(`✅ Modelo ${modelo} funcionou!`);
          break;

        } catch (modeloError) {
          logger.info(`❌ Modelo ${modelo} falhou: ${modeloError.message.substring(0, 100)}`);
          continue;
        }
      }

      if (!completion) throw new Error('Todos os modelos falharam');

      const resposta = completion.choices[0].message.content;

      let jsonString = resposta;
      const codeMatch = resposta.match(/```(?:json)?\s*([\s\S]*?)\s*```/);
      if (codeMatch && codeMatch[1]) {
        jsonString = codeMatch[1].trim();
      } else {
        const jsonMatch = resposta.match(/\{[\s\S]*\}/);
        if (jsonMatch && jsonMatch[0]) jsonString = jsonMatch[0].trim();
      }

      let dados;
      try {
        jsonString = jsonString.replace(/[\u0000-\u001F\u007F-\u009F]/g, '');
        dados = JSON.parse(jsonString);
      } catch (parseError) {
        logger.error('❌ Erro no parse, tentando corrigir...');
        try {
          const cleanedJson = jsonString.replace(/[^\x20-\x7E\r\n]/g, '').replace(/\s+/g, ' ').trim();
          const startIndex = cleanedJson.indexOf('{');
          const endIndex = cleanedJson.lastIndexOf('}');
          if (startIndex !== -1 && endIndex !== -1 && endIndex > startIndex) {
            const finalJson = cleanedJson.substring(startIndex, endIndex + 1);
            dados = JSON.parse(finalJson);
          } else {
            throw new Error('JSON incompleto ou mal formado');
          }
        } catch (secondError) {
          logger.error('❌ Falha na correção do JSON:', secondError.message);
          throw new Error('IA não retornou JSON válido após tentativas de correção');
        }
      }

      if (!dados || typeof dados !== 'object') throw new Error('Dados inválidos da IA');

      let questoesArray = dados.questoes || dados.questions || dados;
      if (!Array.isArray(questoesArray)) questoesArray = [questoesArray];
      if (questoesArray.length === 0) throw new Error('Nenhuma questão encontrada na resposta da IA');

      const questoesProcessadas = [];

      for (let i = 0; i < questoesArray.length; i++) {
        const questao = questoesArray[i];
        if (!questao || typeof questao !== 'object') continue;

        let tipoQuestao = questao.tipo || '';
        if (!tipoQuestao) {
          if (Array.isArray(questao.opcoes) && questao.opcoes.length > 0) {
            tipoQuestao = 'multipla_escolha';
          } else if (questao.respostaEsperada || questao.respostaModelo || questao.gabarito) {
            tipoQuestao = 'discursiva';
          } else {
            tipoQuestao = 'multipla_escolha';
          }
        }

        if (tipoQuestao === 'discursiva') {
          const pergunta = questao.pergunta || questao.question || questao.enunciado ||
            `Questão discursiva ${i + 1} sobre ${conteudo}`;

          const respostaEsperada = questao.respostaEsperada || questao.respostaModelo ||
            questao.gabarito || questao.resposta || '';

          let palavrasChave = questao.palavrasChave || questao.palavras_chave ||
            questao.keywords || questao.conceitos || [];
          if (typeof palavrasChave === 'string') {
            palavrasChave = palavrasChave.split(',').map(s => s.trim()).filter(Boolean);
          }
          if (!Array.isArray(palavrasChave)) palavrasChave = [];

          const pontuacaoMaxima = Number(questao.pontuacaoMaxima ?? questao.pontuacao ?? 10) || 10;
          const linhasResposta = Number(questao.linhasResposta ?? questao.linhas ?? 8) || 8;

          questoesProcessadas.push({
            tipo: 'discursiva',
            pergunta: pergunta.trim(),
            respostaEsperada: String(respostaEsperada).trim(),
            palavrasChave,
            pontuacaoMaxima: Math.max(1, Math.min(100, pontuacaoMaxima)),
            linhasResposta: Math.max(3, Math.min(30, linhasResposta)),
            explicacao: (questao.explicacao || questao.explanation || '').trim(),
            dificuldade: dificuldade,
            area: questao.area || areaDetectada
          });
          continue;
        }

        const pergunta = questao.pergunta || questao.question || questao.text ||
          `Questão ${i + 1} sobre ${conteudo}`;

        let opcoes = questao.opcoes || questao.options || questao.alternatives || [];
        if (typeof opcoes === 'string') {
          opcoes = opcoes.split('\n').filter(o => o.trim().length > 0);
        }

        const numAlternativas = (tipoProva === 'adaptada' || adaptada === true) ? 3 : 5;

        while (opcoes.length < numAlternativas) {
          const letra = String.fromCharCode(65 + opcoes.length);
          opcoes.push(`${letra}) Opção ${letra}`);
        }
        opcoes = opcoes.slice(0, numAlternativas);

        opcoes = opcoes.map((opcao, idx) => {
          const letra = String.fromCharCode(65 + idx);
          if (!opcao.trim().startsWith(`${letra})`)) return `${letra}) ${opcao.trim()}`;
          return opcao.trim();
        });

        let respostaCorreta = questao.respostaCorreta !== undefined ? questao.respostaCorreta : 0;
        if (typeof respostaCorreta === 'string') {
          if (/^\d+$/.test(respostaCorreta)) {
            respostaCorreta = parseInt(respostaCorreta);
          } else if (/^[A-E]$/i.test(respostaCorreta)) {
            respostaCorreta = respostaCorreta.toUpperCase().charCodeAt(0) - 65;
          } else {
            respostaCorreta = 0;
          }
        }
        respostaCorreta = Math.max(0, Math.min(numAlternativas - 1, parseInt(respostaCorreta) || 0));

        const explicacao = questao.explicacao || questao.explanation ||
          `Resposta correta: ${opcoes[respostaCorreta]}.`;

        if (tipoProva === 'adaptada' || adaptada === true) {
          questoesProcessadas.push({
            tipo: 'multipla_escolha',
            pergunta: pergunta.trim(),
            opcoes: opcoes.map(o => o.toString().trim()),
            respostaCorreta,
            explicacao: explicacao.trim(),
            dificuldade,
            area: questao.area || areaDetectada,
            adaptada: true,
            alternativas: 3,
            recursosAcessibilidade: recursosAcessibilidade || ['fonte_ampliada', 'alto_contraste', 'leitor_tela']
          });
        } else if (tipoProva === 'enem') {
          const contexto = questao.contexto || questao.textoBase || questao.base || '';
          questoesProcessadas.push({
            tipo: 'multipla_escolha',
            contexto: contexto.trim(),
            pergunta: pergunta.trim(),
            opcoes: opcoes.map(o => o.toString().trim()),
            respostaCorreta,
            explicacao: explicacao.trim(),
            competencia: questao.competencia || questao.competence || '',
            habilidade: questao.habilidade || questao.skill || '',
            dificuldade,
            area: areaDetectada
          });
        } else {
          questoesProcessadas.push({
            tipo: 'multipla_escolha',
            pergunta: pergunta.trim(),
            opcoes: opcoes.map(o => o.toString().trim()),
            respostaCorreta,
            explicacao: explicacao.trim(),
            dificuldade,
            area: questao.area || areaDetectada,
            conceitos: questao.conceitosEnvolvidos || [conteudo],
            tipoRaciocinio: questao.tipoRaciocinio || 'analitico'
          });
        }
      }

      if (composicaoNormalizada === 'discursiva') {
        questoesValidadas = questoesProcessadas.filter(q => q.tipo === 'discursiva').slice(0, quantidadeQuestoes);
      } else if (composicaoNormalizada === 'mista') {
        const disc = questoesProcessadas.filter(q => q.tipo === 'discursiva').slice(0, qtdDiscursivas);
        const mc = questoesProcessadas.filter(q => q.tipo === 'multipla_escolha').slice(0, qtdMC);
        questoesValidadas = [...mc, ...disc];
      } else {
        questoesValidadas = questoesProcessadas.slice(0, quantidadeQuestoes);
      }

      // Completa questões faltantes caso a IA tenha gerado menos do que o pedido
      if (composicaoNormalizada === 'mista') {
        const faltamDisc = qtdDiscursivas - questoesValidadas.filter(q => q.tipo === 'discursiva').length;
        for (let i = 0; i < faltamDisc; i++) {
          questoesValidadas.push({
            tipo: 'discursiva',
            pergunta: `Questão discursiva ${i + 1}: Explique o conceito de "${conteudo}" e apresente um exemplo prático.`,
            respostaEsperada: `Resposta sobre ${conteudo}: definição, explicação e exemplo.`,
            palavrasChave: [conteudo, 'exemplo'],
            pontuacaoMaxima: 10,
            linhasResposta: 8,
            explicacao: `A resposta deve conter a definição de ${conteudo} e um exemplo.`,
            dificuldade,
            area: areaDetectada,
            ...((tipoProva === 'adaptada' || adaptada === true) ? { adaptada: true } : {})
          });
        }
        if (faltamDisc > 0) logger.warn(`⚠️ IA gerou ${qtdDiscursivas - faltamDisc}/${qtdDiscursivas} discursivas; completado com fallback`);
      }

      if (questoesValidadas.length === 0) {
        throw new Error('Nenhuma questão válida processada');
      }

      logger.info(`✅ ${questoesValidadas.length} questões processadas da IA (Groq)`);

    } catch (iaError) {
      logger.error('❌ Erro na IA, usando fallback:', iaError.message);

      const areaFallback = areaDetectada && areaDetectada in exemplosPorArea ? areaDetectada : 'geral';

      if (composicaoNormalizada === 'discursiva') {
        for (let i = 0; i < quantidadeQuestoes; i++) {
          questoesValidadas.push({
            tipo: 'discursiva',
            pergunta: `Questão ${i + 1}: Explique com suas palavras o conceito de "${conteudo}" e dê um exemplo prático.`,
            respostaEsperada: `Resposta esperada sobre ${conteudo}: definição clara, explicação do conceito e exemplo concreto contextualizado.`,
            palavrasChave: [conteudo, 'exemplo', 'definição'],
            pontuacaoMaxima: 10,
            linhasResposta: 8,
            explicacao: `A resposta deve conter a definição de ${conteudo}, explicar seu funcionamento e apresentar um exemplo.`,
            dificuldade,
            area: areaFallback
          });
        }
      } else if (composicaoNormalizada === 'mista') {
        for (let i = 0; i < qtdMC; i++) {
          if (tipoProva === 'adaptada' || adaptada === true) {
            const exemploBase = exemplosPorArea.adaptada.exemplo1;
            questoesValidadas.push({
              tipo: 'multipla_escolha',
              pergunta: `Questão ${i + 1}: ${exemploBase.pergunta}`,
              opcoes: exemploBase.opcoes,
              respostaCorreta: exemploBase.respostaCorreta,
              explicacao: exemploBase.explicacao,
              dificuldade,
              area: areaFallback,
              adaptada: true,
              alternativas: 3
            });
          } else {
            const exemplos = exemplosPorArea[areaFallback] || exemplosPorArea.geral;
            const exemploBase = exemplos.exemplo1 || exemplosPorArea.geral.exemplo1;
            questoesValidadas.push({
              tipo: 'multipla_escolha',
              pergunta: `Questão ${i + 1} sobre ${conteudo}: ${exemploBase.pergunta}`,
              opcoes: exemploBase.opcoes,
              respostaCorreta: exemploBase.respostaCorreta,
              explicacao: exemploBase.explicacao,
              dificuldade,
              area: areaFallback
            });
          }
        }
        for (let i = 0; i < qtdDiscursivas; i++) {
          questoesValidadas.push({
            tipo: 'discursiva',
            pergunta: `Questão discursiva ${i + 1}: Explique o conceito de "${conteudo}" e apresente um exemplo prático.`,
            respostaEsperada: `Resposta sobre ${conteudo}: definição, explicação e exemplo.`,
            palavrasChave: [conteudo, 'exemplo'],
            pontuacaoMaxima: 10,
            linhasResposta: 8,
            explicacao: `A resposta deve conter a definição de ${conteudo} e um exemplo.`,
            dificuldade,
            area: areaFallback
          });
        }
      } else {
        for (let i = 0; i < quantidadeQuestoes; i++) {
          if (tipoProva === 'adaptada' || adaptada === true) {
            const exemploBase = exemplosPorArea.adaptada.exemplo1;
            questoesValidadas.push({
              tipo: 'multipla_escolha',
              pergunta: `Questão ${i + 1}: ${exemploBase.pergunta.replace('João', 'Maria').replace('24', '36').replace('3', '4')}`,
              opcoes: exemploBase.opcoes,
              respostaCorreta: exemploBase.respostaCorreta,
              explicacao: exemploBase.explicacao,
              dificuldade,
              area: areaFallback,
              adaptada: true,
              alternativas: 3
            });
          } else if (tipoProva === 'enem') {
            questoesValidadas.push({
              tipo: 'multipla_escolha',
              contexto: `Contexto sobre ${conteudo}: análise e interpretação.`,
              pergunta: `Com base no contexto, analise a situação sobre ${conteudo}:`,
              opcoes: [
                "A) Análise superficial",
                "B) Interpretação incorreta",
                "C) Análise correta e completa",
                "D) Conclusão precipitada",
                "E) Interpretação parcial"
              ],
              respostaCorreta: 2,
              explicacao: `A alternativa C apresenta a análise mais completa e fundamentada sobre ${conteudo}.`,
              competencia: "Competência de área específica",
              habilidade: "Habilidade de análise",
              dificuldade,
              area: areaFallback
            });
          } else {
            const exemplos = exemplosPorArea[areaFallback] || exemplosPorArea.geral;
            const exemploBase = exemplos.exemplo1 || exemplosPorArea.geral.exemplo1;
            questoesValidadas.push({
              tipo: 'multipla_escolha',
              pergunta: `Questão ${i + 1} sobre ${conteudo} (área: ${areaFallback}): ${exemploBase.pergunta}`,
              opcoes: exemploBase.opcoes,
              respostaCorreta: exemploBase.respostaCorreta,
              explicacao: exemploBase.explicacao + ` Aplicado ao tema: ${conteudo}.`,
              dificuldade,
              area: areaFallback
            });
          }
        }
      }
    }

    // Professor da prova
    let professorDaProva;

    if (isAdmin && professorId) {
      professorDaProva = professorId;
      const professorExiste = await User.findById(professorId);
      if (!professorExiste) {
        return res.status(400).json({ success: false, error: 'Professor selecionado não encontrado no sistema' });
      }
    } else if (isAdmin && !professorId) {
      return res.status(400).json({ success: false, error: 'Selecione um professor responsável pela prova' });
    } else {
      professorDaProva = req.userId;
    }

    const totalDiscursivasNaProva = questoesValidadas.filter(q => q.tipo === 'discursiva').length;
    const temDiscursivasNaProva = totalDiscursivasNaProva > 0;

    // ============================================================
    // 🆕 DUPLICAÇÃO: cria uma Prova por turma com as MESMAS questões
    // ============================================================
    const provasCriadas = [];
    const falhasPorTurma = [];

    for (const t of turmasOrdenadas) {
      try {
        // Alunos desta turma específica (para totalAlunosAlvo e alunosAtribuidos)
        const alunosDaTurma = await User.find({
          role: 'aluno',
          _id: { $in: t.alunos || [] }
        }).select('_id nome email matricula onesignalPlayerId precisaAcessibilidade');

        const alunosFiltrados = (tipoProva === 'adaptada' || adaptada === true)
          ? alunosDaTurma.filter(a => a.precisaAcessibilidade === true)
          : alunosDaTurma;

        const prova = new Prova({
          userId: professorDaProva,
          turmaId: t._id,
          eixo: t.eixo,
          disciplina: t.disciplina,
          titulo: titulo || `Prova: ${conteudo.substring(0, 50)}`,
          conteudo: conteudo,
          tipoProva: tipoProva,
          periodo: periodo,
          adaptada: tipoProva === 'adaptada' || adaptada === true,
          alternativas: tipoProva === 'adaptada' || adaptada === true ? 3 : 5,
          anexos: anexos,
          questoes: questoesValidadas,        // 🔥 MESMAS QUESTÕES
          quantidadeQuestoes: questoesValidadas.length,
          dificuldade: dificuldade,
          dataLimite: dataLimite ? new Date(dataLimite) : null,
          horarioInicio: horarioInicio,
          horarioTermino: horarioTermino,
          duracaoMinutos: duracaoMinutos,
          status: 'rascunho',
          alunosAtribuidos: alunosFiltrados.map(a => a._id),
          totalAlunosAlvo: alunosFiltrados.length,
          alunosComAcessibilidade: tipoProva === 'adaptada' ? alunosFiltrados.length : 0,
          recursosAcessibilidade: recursosAcessibilidade || ['fonte_ampliada', 'alto_contraste', 'leitor_tela', 'tempo_adicional'],
          fonteGeracao: `Groq AI - Área: ${areaDetectada} - Composição: ${composicaoNormalizada}${turmasOrdenadas.length > 1 ? ' - Compartilhada' : ''}`,
          publicada: false,
          criadoPor: req.userId,
          temDiscursivas: temDiscursivasNaProva,
          permiteDiscursivas: temDiscursivas,
          mixQuestoes: composicaoNormalizada === 'mista'
            ? { discursiva: totalDiscursivasNaProva, multiplaEscolha: questoesValidadas.length - totalDiscursivasNaProva }
            : null
        });

        await prova.save();

        // Associa à turma
        await Turma.updateOne({ _id: t._id }, { $push: { provas: prova._id } });

        provasCriadas.push({
          prova,
          turma: t,
          alunosNotificados: alunosFiltrados
        });

        logger.info(`✅ Prova ${prova._id} criada para turma "${t.nome}" (${alunosFiltrados.length} alunos)`);

      } catch (err) {
        logger.error(`❌ Falha ao criar prova para turma ${t._id} (${t.nome}):`, err.message);
        falhasPorTurma.push({
          turmaId: t._id,
          turmaNome: t.nome,
          erro: err.message
        });
      }
    }

    if (provasCriadas.length === 0) {
      return res.status(500).json({
        success: false,
        error: 'Nenhuma prova pôde ser criada nas turmas selecionadas',
        falhas: falhasPorTurma
      });
    }

    // ============================================================
    // NOTIFICAÇÕES (por turma, cada aluno daquela turma)
    // ============================================================
    const configDoc = await Config.findOne({ chave: 'notificacoes' });
    const pushAtivado = configDoc?.valor?.push === true;
    const OneSignalService = require('../services/onesignal-service');
    const oneSignal = pushAtivado ? new OneSignalService() : null;

    const criador = await User.findById(req.userId).select('nome');

    let totalNotificados = 0;

    for (const { prova, turma: t, alunosNotificados } of provasCriadas) {
      for (const aluno of alunosNotificados) {
        try {
          const notificacao = new Notificacao({
            usuarioId: aluno._id,
            tipo: 'sistema',
            titulo: '📝 Nova Prova Criada',
            mensagem: `Uma nova prova "${prova.titulo}" foi criada na turma ${t.nome}.`,
            icone: '📚',
            cor: '#3b82f6',
            link: `/aluno.html`,
            prioridade: 3,
            dados: {
              provaId: prova._id,
              provaTitulo: prova.titulo,
              turmaId: t._id,
              turmaNome: t.nome,
              criadoPor: criador?.nome || 'Professor',
              dataCriacao: new Date().toISOString(),
              tipo: 'nova_prova_criada',
              status: 'rascunho'
            }
          });
          await notificacao.save();

          if (pushAtivado && oneSignal && aluno.onesignalPlayerId) {
            await oneSignal.enviarPush(
              aluno._id,
              '📝 Nova Prova',
              `Prova "${prova.titulo}" criada em ${t.nome}`,
              { tipo: 'nova_prova_criada', provaId: prova._id, provaTitulo: prova.titulo }
            );
          }

          totalNotificados++;
        } catch (notifError) {
          logger.error(`⚠️ Erro ao notificar aluno ${aluno._id}:`, notifError.message);
        }
      }
    }

    // ============================================================
    // RESPOSTA — mantém compatibilidade com o formato antigo
    // ============================================================
    const provaPrincipal = provasCriadas[0].prova;

    let mensagemSucesso = '';
    if (tipoProva === 'adaptada' || adaptada === true) {
      mensagemSucesso = `✅ Prova ADAPTADA criada para ${provasCriadas.length} turma(s)! ${totalNotificados} aluno(s) com acessibilidade.`;
    } else {
      mensagemSucesso = `✅ Prova criada para ${provasCriadas.length} turma(s)! Tipo: ${tipoProva}, Composição: ${composicaoNormalizada}, ${totalNotificados} aluno(s).`;
    }
    if (temDiscursivasNaProva) {
      mensagemSucesso += ` ✍️ ${totalDiscursivasNaProva} questão(ões) discursiva(s) incluída(s).`;
    }
    if (provasCriadas.length > 1) {
      mensagemSucesso += ` 🔗 Mesmas questões compartilhadas entre ${provasCriadas.length} turmas.`;
    }
    if (falhasPorTurma.length > 0) {
      mensagemSucesso += ` ⚠️ ${falhasPorTurma.length} turma(s) falharam.`;
    }

    res.json({
      success: true,

      // 🔥 Campos de compatibilidade (o frontend antigo continua funcionando)
      provaId: provaPrincipal._id,
      codigo: provaPrincipal.codigo,
      mensagem: mensagemSucesso,
      prova: {
        id: provaPrincipal._id,
        titulo: provaPrincipal.titulo,
        codigo: provaPrincipal.codigo,
        tipoProva: provaPrincipal.tipoProva,
        composicao: composicaoNormalizada,
        temDiscursivas: temDiscursivasNaProva,
        totalDiscursivas: totalDiscursivasNaProva,
        adaptada: provaPrincipal.adaptada,
        alternativas: provaPrincipal.alternativas,
        areaDetectada: areaDetectada,
        quantidadeQuestoes: provaPrincipal.quantidadeQuestoes,
        dataLimite: provaPrincipal.dataLimite,
        dificuldade: provaPrincipal.dificuldade,
        fonteGeracao: provaPrincipal.fonteGeracao,
        totalAlunosAlvo: provaPrincipal.totalAlunosAlvo,
        alunosComAcessibilidade: provaPrincipal.alunosComAcessibilidade,
        professorId: professorDaProva
      },
      questoes: provaPrincipal.questoes,

      // 🆕 Lista completa de provas criadas (uma por turma)
      provas: provasCriadas.map(({ prova, turma: t }) => ({
        id: prova._id,
        turmaId: t._id,
        turmaNome: t.nome,
        titulo: prova.titulo,
        codigo: prova.codigo,
        quantidadeQuestoes: prova.quantidadeQuestoes,
        temDiscursivas: prova.temDiscursivas,
        totalDiscursivas: totalDiscursivasNaProva
      })),

      notificacoes: {
        enviadas: totalNotificados,
        alunosNotificados: totalNotificados
      },

      // 🆕 Falhas (turmas que não puderam receber a prova)
      falhas: falhasPorTurma
    });

  } catch (error) {
    logger.error('❌ Erro geral ao criar prova:', error);
    res.status(500).json({
      success: false,
      error: 'Erro ao criar prova: ' + error.message
    });
  }
});

// ============================================================================
// HELPERS DA PROVA MANUAL (sem IA)
// ============================================================================

// O QuestaoSchema atual não tem o campo "contexto" (texto-base do ENEM).
// Se você adicionar `contexto: { type: String, default: '' }` ao schema, ele
// passa a ser salvo separado; enquanto isso, o texto-base é incorporado ao
// enunciado para não ser descartado em silêncio pelo Mongoose.
const SCHEMA_TEM_CONTEXTO = (() => {
  try {
    return !!(Prova && Prova.schema.path('questoes').schema.path('contexto'));
  } catch (_) {
    return false;
  }
})();

const RECURSOS_ACESSIBILIDADE_VALIDOS = [
  'fonte_ampliada', 'alto_contraste', 'leitor_tela', 'tempo_adicional', 'libras', 'ledor'
];

/**
 * Mesmo critério de GET /api/professor/turmas (professor.js): a turma é do
 * professor se ele for o professorId OU o criador (criadoPor), ou se constar
 * nos campos legados professor.id / professor._id. Assim, toda turma que
 * aparece na lista do professor também aceita criação de prova.
 */
function professorTemAcessoATurma(turma, userId) {
  const uid = String(userId);
  const candidatos = [
    turma.professorId && (turma.professorId._id || turma.professorId),
    turma.criadoPor && (turma.criadoPor._id || turma.criadoPor),
    turma.professor && turma.professor.id,
    turma.professor && turma.professor._id
  ];
  return candidatos.some(c => c && String(c) === uid);
}

/**
 * Valida e normaliza UMA questão vinda de um editor manual
 * (professor: nova-prova-manual.js | admin: EditorAdmin, que envia HTML).
 * Lança Error com mensagem amigável ("Questão 3: ...") se algo estiver errado.
 */
const _textoPuro = (v) => String(v || '').replace(/<[^>]*>/g, '').replace(/&nbsp;/g, ' ').trim();

function normalizarQuestaoManual(q, idx, { tipoProva, numAlternativas, dificuldade }) {
  const n = `Questão ${idx + 1}:`;

  if (!q || typeof q !== 'object') throw new Error(`${n} formato inválido`);

  const pergunta = String(q.pergunta || '').trim();
  if (!_textoPuro(pergunta)) throw new Error(`${n} escreva o enunciado`);

  const explicacao = String(q.explicacao || '').trim();
  const dificuldadeQuestao = ['facil', 'media', 'dificil'].includes(q.dificuldade) ? q.dificuldade : dificuldade;

  // metadados do editor do admin (imagens coladas, fórmulas, tags) — preservados como no PUT /questoes
  const extras = {
    tags: Array.isArray(q.tags) ? q.tags : [],
    imagens: Array.isArray(q.imagens) ? q.imagens : [],
    temLatex: !!q.temLatex
  };

  // ---------------- DISCURSIVA ----------------
  if (q.tipo === 'discursiva') {
    if (tipoProva === 'enem') throw new Error(`${n} o formato ENEM não aceita discursiva`);

    const respostaEsperada = String(q.respostaEsperada || '').trim();
    if (!_textoPuro(respostaEsperada)) throw new Error(`${n} escreva a resposta esperada`);

    let palavrasChave = q.palavrasChave;
    if (typeof palavrasChave === 'string') palavrasChave = palavrasChave.split(',');
    if (!Array.isArray(palavrasChave)) palavrasChave = [];
    palavrasChave = palavrasChave.map(p => String(p).trim()).filter(Boolean);

    // valor (peso) e pontuacaoMaxima andam juntos, como no professor.js / provas.js
    const pontuacao = Math.max(0.1, Math.min(100, Number(q.valor ?? q.pontuacaoMaxima) || 10));
    const linhasResposta = Math.max(1, Math.min(30, parseInt(q.linhasResposta, 10) || 8));

    return {
      tipo: 'discursiva',
      pergunta,
      respostaEsperada,
      palavrasChave,
      valor: pontuacao,
      pontuacaoMaxima: pontuacao,
      linhasResposta,
      explicacao,
      dificuldade: dificuldadeQuestao,
      ...extras
    };
  }

  // ---------------- MÚLTIPLA ESCOLHA / ENEM ----------------
  const brutas = Array.isArray(q.opcoes) ? q.opcoes : [];

  if (numAlternativas === 3) {
    if (brutas.length !== 3) throw new Error(`${n} a prova adaptada precisa de exatamente 3 alternativas`);
  } else if (brutas.length < 2 || brutas.length > 5) {
    throw new Error(`${n} use entre 2 e 5 alternativas`);
  }

  const opcoes = brutas.map((o, i) => {
    const letra = String.fromCharCode(65 + i);
    const bruto = String(o || '').trim();
    if (!_textoPuro(bruto)) throw new Error(`${n} preencha todas as alternativas`);
    // Alternativa em HTML (editor do admin) fica como veio, igual ao PUT /questoes.
    // Texto simples segue o padrão do sistema ("A) texto").
    if (/<[a-z][\s\S]*>/i.test(bruto)) return bruto;
    return `${letra}) ${bruto.replace(new RegExp(`^${letra}\\)\\s*`, 'i'), '')}`;
  });

  if (q.respostaCorreta === null || q.respostaCorreta === undefined || q.respostaCorreta === '') {
    throw new Error(`${n} marque a alternativa correta`);
  }
  const respostaCorreta = Number(q.respostaCorreta);
  if (!Number.isInteger(respostaCorreta) || respostaCorreta < 0 || respostaCorreta >= opcoes.length) {
    throw new Error(`${n} marque a alternativa correta`);
  }

  const valor = Math.max(0.1, Number(q.valor) || 1);

  const questao = {
    tipo: 'multipla_escolha',
    pergunta,
    opcoes,
    respostaCorreta,
    valor,
    explicacao,
    dificuldade: dificuldadeQuestao,
    ...extras
  };

  // Texto-base do ENEM: o editor do professor exige (valida no front); o editor do admin
  // não tem esse campo e o texto vai direto no enunciado, então aqui é opcional.
  const contexto = String(q.contexto || '').trim();
  if (tipoProva === 'enem' && _textoPuro(contexto)) {
    if (SCHEMA_TEM_CONTEXTO) questao.contexto = contexto;
    else questao.pergunta = `${contexto}\n\n${pergunta}`;
  }

  return questao;
}

// ============================================================================
// POST /api/turmas/:id/prova-manual - Criar prova MANUAL (sem IA)
// ============================================================================
// Recebe as questões já prontas do editor "Montar manualmente" e cria uma
// Prova em RASCUNHO para cada turma de turmasIds (mesmas questões em todas).
// A publicação (e a notificação dos alunos) é feita depois, pelo
// POST /api/professor/provas/:id/publicar — por isso aqui NÃO notificamos.
//
// ⚠️ Erros de turma/permissão NÃO usam 404: o front interpreta qualquer 404
//    como "rota inexistente no servidor".
// ============================================================================
router.post('/:id/prova-manual', authenticateTokenLocal, async (req, res) => {
  try {
    if (!Prova || !Turma) {
      return res.status(500).json({ success: false, error: 'Models de Prova/Turma indisponíveis no servidor' });
    }

    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ success: false, error: 'Identificador de turma inválido' });
    }

    const isAdmin = req.userRole === 'admin' || req.userRole === 'super_admin';

    const {
      titulo,
      conteudo,
      tipoProva: tipoProvaBody = 'simples',
      dificuldade: dificuldadeBody = 'media',
      periodo,
      adaptada,
      dataLimite,
      horarioInicio,
      horarioTermino,
      recursosAcessibilidade,
      professorId,
      questoes
    } = req.body;

    // ---------- campos básicos ----------
    const tituloLimpo = String(titulo || '').trim();
    if (!tituloLimpo) {
      return res.status(400).json({ success: false, error: 'Digite o título da prova' });
    }
    const conteudoLimpo = String(conteudo || '').trim() || tituloLimpo;

    const tipoProva = ['simples', 'enem', 'adaptada'].includes(tipoProvaBody) ? tipoProvaBody : 'simples';
    const ehAdaptada = tipoProva === 'adaptada' || adaptada === true;
    const numAlternativas = ehAdaptada ? 3 : 5;
    const dificuldade = ['facil', 'media', 'dificil'].includes(dificuldadeBody) ? dificuldadeBody : 'media';

    if (!['1', '2', '3', '4'].includes(String(periodo))) {
      return res.status(400).json({ success: false, error: 'Selecione o período letivo' });
    }

    // ---------- horários ----------
    if (!horarioInicio || !horarioTermino) {
      return res.status(400).json({ success: false, error: 'Horário de início e término são obrigatórios' });
    }
    const timeRegex = /^([01]?[0-9]|2[0-3]):[0-5][0-9]$/;
    if (!timeRegex.test(horarioInicio) || !timeRegex.test(horarioTermino)) {
      return res.status(400).json({ success: false, error: 'Formato de horário inválido. Use HH:mm (ex: 08:30)' });
    }
    const [h1, m1] = horarioInicio.split(':').map(Number);
    const [h2, m2] = horarioTermino.split(':').map(Number);
    const duracaoMinutos = (h2 * 60 + m2) - (h1 * 60 + m1);
    if (duracaoMinutos <= 0) {
      return res.status(400).json({ success: false, error: 'Horário de término deve ser depois do horário de início' });
    }

    let dataLimiteDate = null;
    if (dataLimite) {
      dataLimiteDate = new Date(dataLimite);
      if (isNaN(dataLimiteDate.getTime())) {
        return res.status(400).json({ success: false, error: 'Data limite inválida' });
      }
    }

    // ---------- limites configurados pelo admin ----------
    const [configTempoMax, configTempoMin, configQuestoesMin, configQuestoesMax] = await Promise.all([
      Config ? Config.findOne({ chave: 'provas.tempoMaximo' }) : null,
      Config ? Config.findOne({ chave: 'provas.tempoMinimo' }) : null,
      Config ? Config.findOne({ chave: 'provas.questoesMinimas' }) : null,
      Config ? Config.findOne({ chave: 'provas.questoesMaximas' }) : null
    ]);

    const tempoMaximo = configTempoMax?.valor || 240;
    const tempoMinimo = configTempoMin?.valor || 10;
    // No modo manual o mínimo só vale se o admin configurou (o editor aceita 1+ questão)
    const questoesMinimas = configQuestoesMin?.valor || 1;
    const questoesMaximas = Math.min(configQuestoesMax?.valor || 50, 50); // schema: max 50

    if (duracaoMinutos < tempoMinimo) {
      return res.status(400).json({ success: false, error: `A prova deve ter no mínimo ${tempoMinimo} minutos de duração` });
    }
    if (duracaoMinutos > tempoMaximo) {
      return res.status(400).json({ success: false, error: `A prova não pode ter mais que ${tempoMaximo} minutos` });
    }

    // ---------- questões ----------
    if (!Array.isArray(questoes) || questoes.length === 0) {
      return res.status(400).json({ success: false, error: 'Adicione pelo menos uma questão' });
    }
    if (questoes.length < questoesMinimas) {
      return res.status(400).json({ success: false, error: `A prova deve ter no mínimo ${questoesMinimas} questões` });
    }
    if (questoes.length > questoesMaximas) {
      return res.status(400).json({ success: false, error: `A prova não pode ter mais que ${questoesMaximas} questões` });
    }

    let questoesValidadas;
    try {
      questoesValidadas = questoes.map((q, i) =>
        normalizarQuestaoManual(q, i, { tipoProva, numAlternativas, dificuldade })
      );
    } catch (validacaoError) {
      return res.status(400).json({ success: false, error: validacaoError.message });
    }

    const totalDiscursivas = questoesValidadas.filter(q => q.tipo === 'discursiva').length;
    const temDiscursivas = totalDiscursivas > 0;

    // ---------- turmas destino ----------
    let turmasIds = req.body.turmasIds;
    if (typeof turmasIds === 'string') {
      try { turmasIds = JSON.parse(turmasIds); } catch (_) { turmasIds = null; }
    }
    if (!Array.isArray(turmasIds) || turmasIds.length === 0) turmasIds = [req.params.id];

    turmasIds = [...new Set(turmasIds.map(String).filter(id => mongoose.Types.ObjectId.isValid(id)))];
    if (!turmasIds.includes(String(req.params.id))) turmasIds.unshift(String(req.params.id));

    const turmasDestino = await Turma.find({ _id: { $in: turmasIds } }).lean();

    if (turmasDestino.length === 0) {
      return res.status(400).json({ success: false, error: 'Nenhuma turma válida encontrada para criar a prova' });
    }

    if (!isAdmin) {
      for (const t of turmasDestino) {
        if (!professorTemAcessoATurma(t, req.userId)) {
          return res.status(403).json({
            success: false,
            error: `Você não tem permissão para criar prova na turma "${t.nome}"`
          });
        }
      }
    }

    const turmasOrdenadas = turmasIds
      .map(id => turmasDestino.find(t => String(t._id) === id))
      .filter(Boolean);

    const falhasPorTurma = turmasIds
      .filter(id => !turmasDestino.some(t => String(t._id) === id))
      .map(id => ({ turmaId: id, turmaNome: id, erro: 'Turma não encontrada' }));

    // ---------- professor responsável ----------
    let professorDaProva;
    if (isAdmin) {
      if (!professorId) {
        return res.status(400).json({ success: false, error: 'Selecione um professor responsável pela prova' });
      }
      const professorExiste = await User.findById(professorId).select('_id');
      if (!professorExiste) {
        return res.status(400).json({ success: false, error: 'Professor selecionado não encontrado no sistema' });
      }
      professorDaProva = professorId;
    } else {
      professorDaProva = req.userId;
    }

    // ---------- alunos por turma ----------
    const alunosPorTurma = new Map();
    let totalAlvoGeral = 0;
    for (const t of turmasOrdenadas) {
      const filtro = { role: 'aluno', _id: { $in: t.alunos || [] } };
      if (ehAdaptada) filtro.precisaAcessibilidade = true;
      const alunos = await User.find(filtro).select('_id');
      alunosPorTurma.set(String(t._id), alunos);
      totalAlvoGeral += alunos.length;
    }

    if (ehAdaptada && totalAlvoGeral === 0) {
      return res.status(400).json({
        success: false,
        error: '❌ Não há alunos com necessidades de acessibilidade nas turmas selecionadas.',
        detalhes: 'Crie uma turma com alunos que selecionaram "Sim" no campo de acessibilidade do cadastro.'
      });
    }

    const recursos = ehAdaptada
      ? (Array.isArray(recursosAcessibilidade) && recursosAcessibilidade.length
          ? recursosAcessibilidade.filter(r => RECURSOS_ACESSIBILIDADE_VALIDOS.includes(r))
          : ['fonte_ampliada', 'alto_contraste', 'leitor_tela', 'tempo_adicional'])
      : [];

    logger.info(`✍️ Prova manual: professor ${req.userId}, tipo ${tipoProva}, ${questoesValidadas.length} questão(ões) (${totalDiscursivas} discursiva(s)), ${turmasOrdenadas.length} turma(s)`);

    // ---------- cria uma Prova por turma (mesmas questões) ----------
    const provasCriadas = [];

    for (const t of turmasOrdenadas) {
      try {
        const alunos = alunosPorTurma.get(String(t._id)) || [];

        const prova = new Prova({
          userId: professorDaProva,
          turmaId: t._id,
          eixo: t.eixo,
          disciplina: t.disciplina,
          titulo: tituloLimpo,
          conteudo: conteudoLimpo,
          tipoProva,
          periodo: String(periodo),
          adaptada: ehAdaptada,
          alternativas: numAlternativas,
          questoes: questoesValidadas.map(q => ({ ...q })),
          quantidadeQuestoes: questoesValidadas.length,
          dificuldade,
          dataLimite: dataLimiteDate,
          horarioInicio,
          horarioTermino,
          duracaoMinutos,
          status: 'rascunho',
          publicada: false,
          alunosAtribuidos: alunos.map(a => a._id),
          totalAlunosAlvo: alunos.length,
          alunosComAcessibilidade: ehAdaptada ? alunos.length : 0,
          recursosAcessibilidade: recursos,
          fonteGeracao: 'manual',
          temDiscursivas,
          permiteDiscursivas: temDiscursivas,
          mixQuestoes: temDiscursivas
            ? { discursiva: totalDiscursivas, multiplaEscolha: questoesValidadas.length - totalDiscursivas }
            : null
        });

        await prova.save();
        await Turma.updateOne({ _id: t._id }, { $push: { provas: prova._id } });

        provasCriadas.push({ prova, turma: t });
        logger.info(`✅ Prova manual ${prova._id} criada para turma "${t.nome}" (${alunos.length} alunos)`);
      } catch (err) {
        logger.error(`❌ Falha ao criar prova manual para turma ${t._id} (${t.nome}):`, err.message);
        falhasPorTurma.push({ turmaId: t._id, turmaNome: t.nome, erro: err.message });
      }
    }

    if (provasCriadas.length === 0) {
      return res.status(500).json({
        success: false,
        error: 'Nenhuma prova pôde ser criada nas turmas selecionadas',
        falhas: falhasPorTurma
      });
    }

    // ---------- resposta (mesmo formato do prova-v2) ----------
    const provaPrincipal = provasCriadas[0].prova;

    let mensagem = `✅ Prova criada manualmente para ${provasCriadas.length} turma(s) como rascunho.`;
    if (temDiscursivas) mensagem += ` ✍️ ${totalDiscursivas} questão(ões) discursiva(s) incluída(s).`;
    if (falhasPorTurma.length > 0) mensagem += ` ⚠️ ${falhasPorTurma.length} turma(s) falharam.`;

    res.json({
      success: true,
      provaId: provaPrincipal._id,
      codigo: provaPrincipal.codigo,
      mensagem,
      prova: {
        id: provaPrincipal._id,
        titulo: provaPrincipal.titulo,
        codigo: provaPrincipal.codigo,
        tipoProva: provaPrincipal.tipoProva,
        temDiscursivas,
        totalDiscursivas,
        adaptada: provaPrincipal.adaptada,
        alternativas: provaPrincipal.alternativas,
        quantidadeQuestoes: provaPrincipal.quantidadeQuestoes,
        dataLimite: provaPrincipal.dataLimite,
        dificuldade: provaPrincipal.dificuldade,
        fonteGeracao: provaPrincipal.fonteGeracao,
        totalAlunosAlvo: provaPrincipal.totalAlunosAlvo,
        alunosComAcessibilidade: provaPrincipal.alunosComAcessibilidade,
        professorId: professorDaProva
      },
      questoes: provaPrincipal.questoes,
      provas: provasCriadas.map(({ prova, turma: t }) => ({
        id: prova._id,
        turmaId: t._id,
        turmaNome: t.nome,
        titulo: prova.titulo,
        codigo: prova.codigo,
        quantidadeQuestoes: prova.quantidadeQuestoes,
        temDiscursivas: prova.temDiscursivas,
        totalDiscursivas
      })),
      falhas: falhasPorTurma
    });

  } catch (error) {
    logger.error('❌ Erro geral ao criar prova manual:', error);
    res.status(500).json({
      success: false,
      error: 'Erro ao criar prova manual: ' + error.message
    });
  }
});

// ============================================================================
// ROUTER AUXILIAR: rotas públicas (cursos + eixos)
// ============================================================================
// ⚠️ IMPORTANTE: Este router é SEPARADO do router principal.
// Ele é montado em /api (server.js) para expor APENAS as rotas públicas
// sem expor as rotas autenticadas (que têm /:id e causariam conflito).
//
// Montado como: app.use('/api', turmasRouter.publicoRouter)
// Resultado: GET /api/cursos e GET /api/eixos
// ============================================================================

const publicoRouter = express.Router();

// ============================================================================
// GET /cursos - Listar cursos com suas turmas (para cadastro)
// ============================================================================
// 🔥 v2 - Busca turmas em 3 níveis de fallback:
//   1. Array embutido curso.turmas (onde o ADMIN cadastra)
//   2. Coleção Turma por cursoId (turmas criadas por professores)
//   3. Coleção Turma por nome do curso (último recurso)
// ============================================================================
publicoRouter.get('/cursos', async (req, res) => {
  try {
    if (!Curso) {
      return res.status(503).json({
        success: false,
        error: 'Modelo Curso não disponível no servidor'
      });
    }

    logger.info('📚 [publico] Listando cursos...');

    const cursos = await Curso.find({ ativo: { $ne: false } })
      .sort({ nome: 1 })
      .lean();

    const cursosComTurmas = await Promise.all(cursos.map(async (curso) => {
      let turmasFormatadas = [];

      // ============================================================
      // 1️⃣ PRIMEIRO: turmas do ARRAY EMBUTIDO do Curso
      //    (é onde o admin cadastra via /admin/cursos/:id/turmas)
      // ============================================================
      if (Array.isArray(curso.turmas) && curso.turmas.length > 0) {
        turmasFormatadas = curso.turmas
          .filter(t => t.ativa !== false)
          .map(t => ({
            _id: t._id ? t._id.toString() : `${curso._id}_${t.codigo}`,
            codigo: t.codigo,
            nome: `Turma ${t.codigo}`,
            ano: t.ano,
            vagas: t.vagas || 40,
            ativa: t.ativa !== false,
            eixo: curso.eixo,
            disciplina: null,
            origem: 'array_embutido'
          }));

        logger.info(`📚 Curso "${curso.nome}": ${turmasFormatadas.length} turma(s) do array embutido`);
      }

      // ============================================================
      // 2️⃣ FALLBACK: se não tiver turma no array, buscar da coleção Turma
      //    (turmas criadas por professores via /api/turmas)
      // ============================================================
      if (turmasFormatadas.length === 0 && Turma) {
        try {
          const turmasReais = await Turma.find({
            cursoId: curso._id,
            ativa: { $ne: false }
          })
            .select('codigo nome ano vagas ativa eixo disciplina')
            .sort({ codigo: 1 })
            .lean();

          if (turmasReais.length > 0) {
            turmasFormatadas = turmasReais.map(t => ({
              _id: t._id,
              codigo: t.codigo,
              nome: t.nome || `Turma ${t.codigo}`,
              ano: t.ano,
              vagas: t.vagas,
              ativa: t.ativa !== false,
              eixo: t.eixo,
              disciplina: t.disciplina,
              origem: 'colecao_turma'
            }));

            logger.info(`📚 Curso "${curso.nome}": ${turmasFormatadas.length} turma(s) da coleção Turma`);
          } else {
            // ============================================================
            // 3️⃣ ÚLTIMO RECURSO: buscar turmas pelo NOME do curso
            // ============================================================
            const turmasPorNome = await Turma.find({
              $or: [
                { curso: curso.nome },
                { cursoNome: curso.nome }
              ],
              ativa: { $ne: false }
            })
              .select('codigo nome ano vagas ativa eixo disciplina')
              .sort({ codigo: 1 })
              .lean();

            if (turmasPorNome.length > 0) {
              turmasFormatadas = turmasPorNome.map(t => ({
                _id: t._id,
                codigo: t.codigo,
                nome: t.nome || `Turma ${t.codigo}`,
                ano: t.ano,
                vagas: t.vagas,
                ativa: t.ativa !== false,
                eixo: t.eixo,
                disciplina: t.disciplina,
                origem: 'colecao_turma_por_nome'
              }));

              logger.info(`📚 Curso "${curso.nome}": ${turmasFormatadas.length} turma(s) da coleção Turma (por nome)`);
            } else {
              logger.info(`⚠️ Curso "${curso.nome}": NENHUMA turma encontrada`);
            }
          }
        } catch (err) {
          logger.warn(`⚠️ Erro ao buscar turmas reais do curso ${curso.nome}:`, err.message);
        }
      }

      return {
        _id: curso._id,
        nome: curso.nome,
        eixo: curso.eixo,
        eixoId: curso.eixoId,
        descricao: curso.descricao,
        ativo: curso.ativo !== false,
        turmas: turmasFormatadas
      };
    }));

    const totalTurmas = cursosComTurmas.reduce((acc, c) => acc + c.turmas.length, 0);
    logger.info(`✅ [publico] ${cursosComTurmas.length} curso(s) e ${totalTurmas} turma(s) retornados`);

    res.json({
      success: true,
      total: cursosComTurmas.length,
      totalTurmas,
      cursos: cursosComTurmas
    });

  } catch (error) {
    logger.error('❌ [publico] Erro ao listar cursos:', error);
    res.status(500).json({
      success: false,
      error: 'Erro ao listar cursos: ' + error.message
    });
  }
});

// ---------- GET /eixos ----------
publicoRouter.get('/eixos', async (req, res) => {
  try {
    if (!Eixo) {
      return res.status(503).json({
        success: false,
        error: 'Modelo Eixo não disponível no servidor'
      });
    }

    logger.info('📚 [publico] Listando eixos...');

    const eixos = await Eixo.find({ ativo: { $ne: false } })
      .sort({ label: 1 })
      .lean();

    logger.info(`✅ [publico] ${eixos.length} eixos retornados`);

    res.json({
      success: true,
      total: eixos.length,
      eixos: eixos.map(e => ({
        _id: e._id,
        nome: e.nome,
        label: e.label,
        icone: e.icone || 'fa-graduation-cap',
        cor: e.cor || '#667eea',
        descricao: e.descricao,
        ativo: e.ativo !== false
      }))
    });

  } catch (error) {
    logger.error('❌ [publico] Erro ao listar eixos:', error);
    res.status(500).json({
      success: false,
      error: 'Erro ao listar eixos: ' + error.message
    });
  }
});

// ---------- GET /cursos/:id ----------
publicoRouter.get('/cursos/:id', async (req, res) => {
  try {
    if (!Curso) {
      return res.status(503).json({
        success: false,
        error: 'Modelo Curso não disponível'
      });
    }

    const curso = await Curso.findById(req.params.id).lean();

    if (!curso) {
      return res.status(404).json({
        success: false,
        error: 'Curso não encontrado'
      });
    }

    let turmasFormatadas = [];

    // Primeiro tenta do array embutido
    if (Array.isArray(curso.turmas) && curso.turmas.length > 0) {
      turmasFormatadas = curso.turmas
        .filter(t => t.ativa !== false)
        .map(t => ({
          _id: t._id ? t._id.toString() : `${curso._id}_${t.codigo}`,
          codigo: t.codigo,
          nome: `Turma ${t.codigo}`,
          ano: t.ano,
          vagas: t.vagas || 40,
          ativa: t.ativa !== false,
          origem: 'array_embutido'
        }));
    }

    // Fallback: coleção Turma
    if (turmasFormatadas.length === 0 && Turma) {
      const turmasReais = await Turma.find({
        cursoId: curso._id,
        ativa: { $ne: false }
      }).select('codigo nome ano vagas ativa').sort({ codigo: 1 }).lean();

      turmasFormatadas = turmasReais.map(t => ({
        _id: t._id,
        codigo: t.codigo,
        nome: t.nome || `Turma ${t.codigo}`,
        ano: t.ano,
        vagas: t.vagas,
        ativa: t.ativa !== false,
        origem: 'colecao_turma'
      }));
    }

    res.json({
      success: true,
      curso: {
        _id: curso._id,
        nome: curso.nome,
        eixo: curso.eixo,
        eixoId: curso.eixoId,
        descricao: curso.descricao,
        ativo: curso.ativo !== false,
        turmas: turmasFormatadas
      }
    });

  } catch (error) {
    logger.error('❌ [publico] Erro ao buscar curso:', error);
    res.status(500).json({
      success: false,
      error: 'Erro ao buscar curso: ' + error.message
    });
  }
});

// ---------- GET /eixos/:id ----------
publicoRouter.get('/eixos/:id', async (req, res) => {
  try {
    if (!Eixo) {
      return res.status(503).json({
        success: false,
        error: 'Modelo Eixo não disponível'
      });
    }

    const eixo = await Eixo.findById(req.params.id).lean();

    if (!eixo) {
      return res.status(404).json({
        success: false,
        error: 'Eixo não encontrado'
      });
    }

    res.json({
      success: true,
      eixo
    });

  } catch (error) {
    logger.error('❌ [publico] Erro ao buscar eixo:', error);
    res.status(500).json({
      success: false,
      error: 'Erro ao buscar eixo: ' + error.message
    });
  }
});

// ============================================================================
// GET /turmas-publicas — lista TODAS as turmas ativas
// Fonte 1: coleção Turma (com populate condicional de cursoId/eixoId)
// Fonte 2: turmas embutidas em cursos[].turmas (fonte oficial do banco)
// ============================================================================
publicoRouter.get('/turmas-publicas', async (req, res) => {
    try {
        const todasTurmas = [];

        // ---------- 1) Coleção Turma ----------
        if (Turma) {
            // Detecta quais refs existem no schema (defensivo)
            const schemaPaths = Object.keys(Turma.schema.paths);
            const populateList = [];

            if (schemaPaths.includes('cursoId')) {
                populateList.push({ path: 'cursoId', select: 'nome codigo' });
            }
            if (schemaPaths.includes('eixoId')) {
                populateList.push({ path: 'eixoId', select: 'nome label codigo' });
            }

            let query = Turma.find({ ativa: { $ne: false } })
                .select('_id codigo nome ano cursoId eixoId eixo disciplina')
                .sort({ codigo: 1 })
                .setOptions({ skipAutopopulate: true }) // 🔥 evita professorId/alunos desnecessários
                .lean();

            // Aplica populate um a um (só os que existem no schema)
            for (const p of populateList) {
                query = query.populate(p.path, p.select);
            }

            const turmasColecao = await query;

            turmasColecao.forEach(t => {
                todasTurmas.push({
                    _id: String(t._id),
                    codigo: t.codigo || null,
                    nome: t.nome || `Turma ${t.codigo || ''}`.trim(),
                    ano: t.ano || null,
                    cursoId: (t.cursoId && t.cursoId._id) ? String(t.cursoId._id) : (t.cursoId ? String(t.cursoId) : null),
                    cursoNome: (t.cursoId && t.cursoId.nome) ? t.cursoId.nome : null,
                    eixoId: (t.eixoId && t.eixoId._id) ? String(t.eixoId._id) : (t.eixoId ? String(t.eixoId) : null),
                    eixoNome: (t.eixoId && (t.eixoId.nome || t.eixoId.label))
                        ? (t.eixoId.nome || t.eixoId.label)
                        : (t.eixo || null),
                    disciplina: t.disciplina || null,
                    origem: 'colecao_turma'
                });
            });
        }

        // ---------- 2) Turmas embutidas em cursos[].turmas ----------
        if (Curso) {
            const cursos = await Curso.find({ ativo: { $ne: false } })
                .select('_id nome eixo turmas')
                .lean();

            for (const curso of cursos) {
                for (const t of (curso.turmas || [])) {
                    if (t.ativa === false) continue;

                    // Evita duplicar se já veio da coleção Turma
                    if (todasTurmas.some(x => String(x._id) === String(t._id))) continue;

                    todasTurmas.push({
                        _id: t._id ? String(t._id) : `${curso._id}_${t.codigo}`,
                        codigo: t.codigo || null,
                        nome: t.nome || `Turma ${t.codigo || ''}`.trim(),
                        ano: t.ano || null,
                        cursoId: String(curso._id),
                        cursoNome: curso.nome,
                        eixoId: null, // turma embutida não tem eixoId
                        eixoNome: curso.eixo || null,
                        disciplina: null,
                        origem: 'curso_embutido'
                    });
                }
            }
        }

        logger.info(`✅ [publico] /turmas-publicas: ${todasTurmas.length} turma(s) retornada(s)`);

        res.json({
            success: true,
            total: todasTurmas.length,
            turmas: todasTurmas
        });

    } catch (error) {
        logger.error('❌ [publico] Erro ao listar turmas públicas:', error.message);
        res.status(500).json({
            success: false,
            error: error.message
        });
    }
});

// ============================================================================
// EXPORTAR ROUTER (principal + publico)
// ============================================================================
module.exports = router;
module.exports.publicoRouter = publicoRouter;