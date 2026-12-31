const express = require('express');
const router = express.Router();
const User = require('../models/User');
const AtendimentoBiblioteca = require('../models/AtendimentoBiblioteca');
const ConfiguracaoBiblioteca = require('../models/ConfiguracaoBiblioteca');

// ============================================
// RATE LIMITING SIMPLES (por IP)
// ============================================
const tentativasPorIP = new Map();

function rateLimit(maxTentativas = 10, janelaMinutos = 5) {
  return (req, res, next) => {
    const ip = req.ip || req.headers['x-forwarded-for'] || 'unknown';
    const agora = Date.now();
    const janela = janelaMinutos * 60 * 1000;

    if (!tentativasPorIP.has(ip)) tentativasPorIP.set(ip, []);
    const tentativas = tentativasPorIP.get(ip).filter(t => agora - t < janela);
    tentativas.push(agora);
    tentativasPorIP.set(ip, tentativas);

    if (tentativas.length > maxTentativas) {
      return res.status(429).json({
        success: false,
        error: 'Muitas tentativas. Aguarde alguns minutos.'
      });
    }
    next();
  };
}

setInterval(() => {
  const agora = Date.now();
  const janela = 10 * 60 * 1000;
  for (const [ip, tentativas] of tentativasPorIP.entries()) {
    const validas = tentativas.filter(t => agora - t < janela);
    if (validas.length === 0) tentativasPorIP.delete(ip);
    else tentativasPorIP.set(ip, validas);
  }
}, 5 * 60 * 1000);

// ============================================
// TOTEM AUTORIZADO
// O código é definido no painel (Configurações > Totem Biblioteca).
// Enquanto não houver um salvo, vale o TOTEM_TOKEN do .env.
// ============================================
const crypto = require('crypto');
const mongoose = require('mongoose');
const jwt = require('jsonwebtoken');
const limiteTotem = rateLimit(30, 5);
const resumo = v => crypto.createHash('sha256').update(String(v || '')).digest();

const TotemConfig = mongoose.models.TotemConfig || mongoose.model('TotemConfig', new mongoose.Schema({
  _id: String,
  codigo: String, // criptografado
  atualizadoEm: Date
}));

// Guarda o código criptografado, mas permite revelar depois
const chave = () => resumo('totem:' + process.env.JWT_SECRET);
function cifrar(texto) {
  const iv = crypto.randomBytes(12);
  const c = crypto.createCipheriv('aes-256-gcm', chave(), iv);
  const dados = Buffer.concat([c.update(texto, 'utf8'), c.final()]);
  return Buffer.concat([iv, c.getAuthTag(), dados]).toString('base64');
}
function decifrar(valor) {
  const b = Buffer.from(valor, 'base64');
  const d = crypto.createDecipheriv('aes-256-gcm', chave(), b.subarray(0, 12));
  d.setAuthTag(b.subarray(12, 28));
  return Buffer.concat([d.update(b.subarray(28)), d.final()]).toString('utf8');
}

async function codigoAtual() {
  const doc = await TotemConfig.findById('totem').lean();
  if (doc) {
    try {
      return { codigo: decifrar(doc.codigo), origem: 'painel', atualizadoEm: doc.atualizadoEm };
    } catch (e) {
      console.error('Código do totem ilegível (o JWT_SECRET mudou?). Gere um novo no painel.');
      return { codigo: '', origem: 'ilegivel' };
    }
  }
  const env = process.env.TOTEM_TOKEN || '';
  return { codigo: env, origem: env ? 'env' : 'nenhum' };
}

// ----- Rotas do painel: somente Super Administrador -----
async function soSuperAdmin(req, res, next) {
  res.set('Cache-Control', 'no-store');
  try {
    const token = (req.get('authorization') || '').replace(/^Bearer /, '');
    const dados = jwt.verify(token, process.env.JWT_SECRET);
    const id = dados.id || dados.userId || dados._id;
    const usuario = id ? await User.findById(id).select('role ativo') : null;
    if (usuario && usuario.role === 'super_admin' && usuario.ativo !== false) return next();
    res.status(403).json({ success: false, error: 'Apenas o Super Administrador' });
  } catch (e) {
    // 403 e não 401, para o painel não confundir com o código do totem
    res.status(403).json({ success: false, error: 'Sessão inválida. Entre novamente.' });
  }
}

router.get('/admin/totem', soSuperAdmin, async (req, res) => {
  try {
    res.json({ success: true, ...(await codigoAtual()) });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Sem "codigo" no corpo: gera um novo. Com "codigo": salva o informado.
router.put('/admin/totem', soSuperAdmin, async (req, res) => {
  try {
    const codigo = String(req.body.codigo || '').trim() || crypto.randomBytes(16).toString('hex');
    if (!/^[\x21-\x7E]{16,128}$/.test(codigo)) {
      return res.status(400).json({ success: false, error: 'Use de 16 a 128 caracteres, sem espaços nem acentos' });
    }
    const atualizadoEm = new Date();
    await TotemConfig.findByIdAndUpdate('totem', { codigo: cifrar(codigo), atualizadoEm }, { upsert: true });
    res.json({ success: true, codigo, origem: 'painel', atualizadoEm });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// ----- Daqui para baixo, exige o código do totem -----
router.use(async (req, res, next) => {
  if (req.path === '/health') return next();
  try {
    const { codigo } = await codigoAtual();
    if (!codigo || codigo.length < 16) {
      return res.status(503).json({ success: false, error: 'Código do totem não configurado' });
    }
    if (crypto.timingSafeEqual(resumo(req.get('x-totem-token')), resumo(codigo))) return next();
    // limita só quem erra o código
    limiteTotem(req, res, () => res.status(401).json({ success: false, totem: true, error: 'Aparelho não autorizado' }));
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// ============================================
// HEALTH CHECK
// ============================================
router.get('/health', (req, res) => {
  res.json({ success: true, status: 'online', service: 'Biblioteca - Público' });
});

// ============================================
// STATUS GERAL (visitas do dia)
// ============================================
router.get('/status', async (req, res) => {
  try {
    const hoje = new Date();
    hoje.setHours(0, 0, 0, 0);

    const visitasHoje = await AtendimentoBiblioteca.countDocuments({
      'entrada.dataHora': { $gte: hoje }
    });
    const emVisita = await AtendimentoBiblioteca.countDocuments({ status: 'em_visita' });

    res.json({
      success: true,
      status: {
        bibliotecaAberta: true,
        visitasHoje,
        emVisita
      }
    });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// ============================================
// 🚦 STATUS DE ABERTURA (PÚBLICO)
// ============================================
router.get('/status-aberto', async (req, res) => {
  try {
    const config = await ConfiguracaoBiblioteca.getConfig();

    res.json({
      success: true,
      visitasAbertas: config.visitasAbertas,
      mensagemFechado: config.mensagemFechado,
      horarioAbertura: config.horarioAbertura,
      horarioFechamento: config.horarioFechamento
    });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// ============================================
// CURSOS E TURMAS
// ============================================
router.get('/cursos-turmas', async (req, res) => {
  try {
    const [cursos, turmas] = await Promise.all([
      User.distinct('curso', {
        role: 'aluno', ativo: true,
        curso: { $nin: [null, '', 'Não informado'] }
      }),
      User.distinct('turma', {
        role: 'aluno', ativo: true,
        turma: { $nin: [null, '', 'Não informada'] }
      })
    ]);

    const vinculos = {};
    for (const curso of cursos) {
      const turmasDoCurso = await User.distinct('turma', {
        role: 'aluno', ativo: true, curso,
        turma: { $nin: [null, '', 'Não informada'] }
      });
      vinculos[curso] = turmasDoCurso.sort();
    }

    res.json({
      success: true,
      cursos: cursos.sort(),
      turmas: turmas.sort(),
      vinculosCursoTurma: vinculos
    });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// ============================================
// ALUNOS POR TURMA
// ============================================
router.get('/alunos-por-turma', async (req, res) => {
  try {
    const { turma } = req.query;
    if (!turma) return res.status(400).json({ success: false, error: 'Turma é obrigatória' });

    const alunos = await User.find({ role: 'aluno', ativo: true, turma })
      .select('nome matricula turma curso fotoPerfil')
      .sort({ nome: 1 });

    res.json({
      success: true,
      total: alunos.length,
      alunos: alunos.map(a => ({
        id: a._id,
        nome: a.nome,
        matricula: a.matricula,
        turma: a.turma,
        curso: a.curso,
        fotoPerfil: a.fotoPerfil
      }))
    });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// ============================================
// BUSCAR ALUNO
// ============================================
router.get('/aluno/:id', async (req, res) => {
  try {
    const aluno = await User.findById(req.params.id)
      .select('nome matricula turma curso fotoPerfil role ativo');

    if (!aluno || aluno.role !== 'aluno' || !aluno.ativo) {
      return res.status(404).json({ success: false, error: 'Aluno não encontrado' });
    }

    const visitaAtiva = await AtendimentoBiblioteca.getVisitaAtiva(aluno._id);

    res.json({
      success: true,
      aluno: {
        id: aluno._id,
        nome: aluno.nome,
        matricula: aluno.matricula,
        turma: aluno.turma,
        curso: aluno.curso,
        fotoPerfil: aluno.fotoPerfil
      },
      emVisita: !!visitaAtiva,
      visitaAtiva: visitaAtiva ? {
        id: visitaAtiva._id,
        dataHoraEntrada: visitaAtiva.entrada.dataHora,
        motivoVisita: visitaAtiva.motivoVisita,
        motivoVisitaLabel: AtendimentoBiblioteca.getMotivoLabel(visitaAtiva.motivoVisita)
      } : null
    });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// ============================================
// REGISTRAR ENTRADA (PÚBLICO)
// ============================================
router.post('/entrada', rateLimit(10, 5), async (req, res) => {
  try {
    // 🔒 VALIDA SE AS VISITAS ESTÃO ABERTAS
    const config = await ConfiguracaoBiblioteca.getConfig();
    if (!config.visitasAbertas) {
      return res.status(403).json({
        success: false,
        error: config.mensagemFechado || 'A biblioteca está fechada para novas visitas no momento.',
        fechado: true
      });
    }

    const {
      alunoId,
      motivoVisita,
      motivoOutros,
      atividades,
      atividadesOutros,
      observacoes,
      visitanteExterno,
      visitanteNome,
      visitanteDocumento,
      visitanteInstituicao
    } = req.body;

    if (!motivoVisita) {
      return res.status(400).json({ success: false, error: 'Motivo da visita é obrigatório' });
    }
    if (motivoVisita === 'outros' && !motivoOutros) {
      return res.status(400).json({ success: false, error: 'Especifique o motivo "Outros"' });
    }

    let alunoData = null;
    if (alunoId && !visitanteExterno) {
      alunoData = await User.findById(alunoId);
      if (!alunoData || alunoData.role !== 'aluno') {
        return res.status(404).json({ success: false, error: 'Aluno não encontrado' });
      }
      const visitaAtiva = await AtendimentoBiblioteca.getVisitaAtiva(alunoId);
      if (visitaAtiva) {
        return res.status(400).json({
          success: false,
          error: 'Você já está registrado na biblioteca. Registre a saída primeiro.'
        });
      }
    } else if (visitanteExterno && !visitanteNome) {
      return res.status(400).json({ success: false, error: 'Nome do visitante é obrigatório' });
    } else if (!alunoId && !visitanteExterno) {
      return res.status(400).json({ success: false, error: 'Aluno ou visitante é obrigatório' });
    }

    const atendimento = new AtendimentoBiblioteca({
      alunoId: alunoData ? alunoData._id : null,
      alunoNome: alunoData ? alunoData.nome : visitanteNome,
      alunoMatricula: alunoData ? (alunoData.matricula || '') : (visitanteDocumento || ''),
      alunoTurma: alunoData ? (alunoData.turma || '') : '',
      alunoCurso: alunoData ? (alunoData.curso || '') : '',
      alunoFoto: alunoData ? (alunoData.fotoPerfil || '') : '',
      visitanteExterno: !!visitanteExterno,
      visitanteDocumento: visitanteDocumento || '',
      visitanteInstituicao: visitanteInstituicao || '',
      motivoVisita,
      motivoOutros: motivoOutros || '',
      atividades: Array.isArray(atividades) ? atividades : [],
      atividadesOutros: atividadesOutros || '',
      entrada: {
        dataHora: new Date(),
        registradoPorNome: 'Auto-registro (Público)',
        observacoes: observacoes || ''
      },
      status: 'em_visita'
    });

    await atendimento.save();

    res.json({
      success: true,
      message: 'Entrada registrada com sucesso!',
      atendimento: {
        id: atendimento._id,
        alunoNome: atendimento.alunoNome,
        motivoVisita: AtendimentoBiblioteca.getMotivoLabel(atendimento.motivoVisita),
        dataHoraEntrada: atendimento.entrada.dataHora
      }
    });
  } catch (error) {
    console.error('Erro ao registrar entrada (público):', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

// ============================================
// REGISTRAR SAÍDA (PÚBLICO)
// ============================================
router.post('/saida', rateLimit(10, 5), async (req, res) => {
  try {
    const { alunoId, atendimentoId, observacoes } = req.body;

    let atendimento = null;
    if (atendimentoId) atendimento = await AtendimentoBiblioteca.findById(atendimentoId);
    else if (alunoId) atendimento = await AtendimentoBiblioteca.getVisitaAtiva(alunoId);

    if (!atendimento) {
      return res.status(404).json({ success: false, error: 'Nenhuma visita ativa encontrada' });
    }
    if (atendimento.status !== 'em_visita') {
      return res.status(400).json({ success: false, error: 'Esta visita já foi finalizada' });
    }

    await atendimento.finalizarVisita({
      registradoPorNome: 'Auto-registro (Público)',
      observacoes: observacoes || ''
    });

    res.json({
      success: true,
      message: 'Saída registrada com sucesso!',
      atendimento: {
        id: atendimento._id,
        alunoNome: atendimento.alunoNome,
        duracaoMinutos: atendimento.duracaoMinutos,
        dataHoraSaida: atendimento.saida.dataHora
      }
    });
  } catch (error) {
    console.error('Erro ao registrar saída (público):', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

module.exports = router;