// ============================================================================
// ARMÁRIOS (Coordenação de Pátio) - EducaPleno
// ============================================================================
//   - GET    /api/armarios/alunos
//   - GET    /api/armarios
//   - POST   /api/armarios/sessao
//   - POST   /api/armarios
//   - PUT    /api/armarios/:id
//   - POST   /api/armarios/:id/chave   (chave perdida: entrega de nova)
//   - DELETE /api/armarios/:id
// ============================================================================

const express = require('express');
const jwt = require('jsonwebtoken');
const router = express.Router();

// Logger
let logger;
try {
  logger = require('../utils/logger');
} catch (err) {
  logger = console;
}

// ============================================================================
// IMPORTAÇÃO DE MODELOS (um erro aqui não derruba o servidor)
// ============================================================================
function carregarModelo(nome) {
  try {
    return require(`../models/${nome}`);
  } catch (err) {
    console.error(`❌ [armarios] Model ${nome} não carregou:`, err.message);
    return null;
  }
}

const User = carregarModelo('User');
const Armario = carregarModelo('Armario');
const PermissaoModulo = carregarModelo('PermissaoModulo');
const SessaoAssinatura = carregarModelo('SessaoAssinatura');

// ============================================
// MIDDLEWARES
// ============================================
const authenticateToken = (req, res, next) => {
  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.split(' ')[1];

  if (!token) {
    return res.status(401).json({ success: false, error: 'Acesso negado. Token não fornecido.' });
  }

  jwt.verify(token, process.env.JWT_SECRET, (err, decoded) => {
    if (err) {
      return res.status(403).json({ success: false, error: 'Token inválido ou expirado.' });
    }
    req.userId = decoded.id;
    req.userRole = decoded.role;
    req.userNome = decoded.nome;
    next();
  });
};

const verificarPermissaoArmarios = async (req, res, next) => {
  try {
    if (!User || !Armario || !PermissaoModulo || !SessaoAssinatura) {
      return res.status(503).json({ success: false, error: 'Módulo Armários indisponível. Veja o log do servidor.' });
    }

    if (['admin', 'super_admin'].includes(req.userRole)) return next();

    if (req.userRole === 'coordenacao_patio') {
      const usuario = await User.findById(req.userId).select('email');
      const permitido = await PermissaoModulo.emailTemPermissao('armarios_coordenacao_patio', usuario && usuario.email);
      if (permitido) return next();
    }

    return res.status(403).json({ success: false, error: 'Sem permissão para o módulo Armários' });
  } catch (error) {
    logger.error('❌ Erro ao verificar permissão de armários:', error);
    res.status(500).json({ success: false, error: error.message });
  }
};

const protegido = [authenticateToken, verificarPermissaoArmarios];

// ============================================
// HELPERS
// ============================================
function responderErro(res, error) {
  logger.error('❌ Erro em armários:', error);
  if (error.code === 11000) {
    return res.status(409).json({ success: false, error: 'Este armário ou este estudante já possui vínculo' });
  }
  res.status(500).json({ success: false, error: error.message });
}

async function montarDados(body) {
  const aluno = await User.findOne({ _id: body.alunoId, role: 'aluno' }).select('nome matricula turma');
  const numero = String(body.numero || '').trim();

  if (!aluno || !numero) throw new Error('Informe o estudante e o número do armário');

  return {
    numero,
    alunoId: aluno._id,
    alunoNome: aluno.nome,
    matricula: aluno.matricula,
    turma: aluno.turma,
    observacoes: body.observacoes || '',
    assinatura: body.assinatura || ''
  };
}

// ============================================
// ROTAS
// ============================================
router.get('/alunos', protegido, async (req, res) => {
  try {
    const alunos = await User.find({ role: 'aluno', ativo: true })
      .select('nome matricula turma')
      .sort('nome')
      .lean();
    res.json({ success: true, alunos });
  } catch (error) {
    responderErro(res, error);
  }
});

// Foto e curso só do aluno selecionado (a lista geral fica leve)
router.get('/alunos/:id', protegido, async (req, res) => {
  try {
    const aluno = await User.findOne({ _id: req.params.id, role: 'aluno' }).select('nome matricula turma curso fotoPerfil').lean();
    if (!aluno) return res.status(404).json({ success: false, error: 'Aluno não encontrado' });
    res.json({ success: true, aluno });
  } catch (error) {
    responderErro(res, error);
  }
});

router.get('/', protegido, async (req, res) => {
  try {
    const registros = await Armario.find().sort('-createdAt').lean();
    res.json({ success: true, registros });
  } catch (error) {
    responderErro(res, error);
  }
});

router.post('/sessao', protegido, async (req, res) => {
  try {
    const { sessaoId, dadosAtendimento } = req.body;
    await SessaoAssinatura.create({
      sessaoId,
      tipo: 'atendimento_aluno',
      status: 'aguardando',
      dadosAtendimento,
      criadoPor: req.userId,
      criadoPorNome: req.userNome || 'Coordenação de Pátio',
      criadoEm: new Date(),
      expiraEm: new Date(Date.now() + 30 * 60 * 1000)
    });
    res.json({ success: true });
  } catch (error) {
    responderErro(res, error);
  }
});

router.post('/', protegido, async (req, res) => {
  try {
    const dados = await montarDados(req.body);
    await Armario.create({ ...dados, registradoPor: req.userNome });
    res.json({ success: true });
  } catch (error) {
    responderErro(res, error);
  }
});

router.put('/:id', protegido, async (req, res) => {
  try {
    const atual = await Armario.findById(req.params.id);
    if (!atual) return res.status(404).json({ success: false, error: 'Registro não encontrado' });

    const novo = await montarDados(req.body);
    // Só mantém a assinatura antiga se estudante e armário não mudaram
    if (!novo.assinatura && String(atual.alunoId) === String(novo.alunoId) && atual.numero === novo.numero) {
      novo.assinatura = atual.assinatura;
    }

    atual.set(novo);
    await atual.save();
    res.json({ success: true });
  } catch (error) {
    responderErro(res, error);
  }
});

// Chave perdida: registra a entrega de uma nova.
// A condição na busca ignora um segundo envio feito em menos de 1 minuto.
router.post('/:id/chave', protegido, async (req, res) => {
  try {
    const numeroChave = String(req.body?.numeroChave || '').trim().slice(0, 30);
    if (!numeroChave) return res.status(400).json({ success: false, error: 'Informe a chave nova' });

    const registro = await Armario.findOneAndUpdate(
      { _id: req.params.id, 'trocasChave.data': { $not: { $gt: new Date(Date.now() - 60 * 1000) } } },
      { $push: { trocasChave: { numeroChave, data: new Date(), registradoPor: req.userNome } } },
      { new: true }
    );
    if (!registro) {
      return res.status(409).json({ success: false, error: 'Chave nova já registrada há instantes, ou o registro não existe mais' });
    }
    res.json({ success: true });
  } catch (error) {
    responderErro(res, error);
  }
});

router.delete('/:id', protegido, async (req, res) => {
  try {
    await Armario.findByIdAndDelete(req.params.id);
    res.json({ success: true });
  } catch (error) {
    responderErro(res, error);
  }
});

module.exports = router;