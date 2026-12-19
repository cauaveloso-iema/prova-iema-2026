///routes/gestaoGeral.js

const express = require('express');
const router = express.Router();
const jwt = require('jsonwebtoken');
const mongoose = require('mongoose');
const User = require('../models/User');
const anoSvc = require('../services/ano-letivo-service'); // 🆕 ano letivo (configurado pelo admin)
const RodizioRefeicao = require('../models/RodizioRefeicao');
const Atraso = require('../models/Atraso');
const SessaoAssinatura = require('../models/SessaoAssinatura');

// ============================================
// 🆕 HELPERS DE FUSO HORÁRIO BRASÍLIA (UTC-3)
// ============================================
function getDataHojeBR() {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Sao_Paulo',
    year: 'numeric', month: '2-digit', day: '2-digit'
  }).format(new Date());
}

function getDataNDiasBR(n, refStr) {
  const agora = refStr ? new Date(refStr + 'T12:00:00.000-03:00') : new Date();
  const deslocada = new Date(agora.getTime() - n * 24 * 60 * 60 * 1000);
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Sao_Paulo',
    year: 'numeric', month: '2-digit', day: '2-digit'
  }).format(deslocada);
}

function getInicioSemanaBR(refStr) {
  const hojeBR = refStr || getDataHojeBR();
  const hojeUTC = new Date(hojeBR + 'T03:00:00.000Z');
  const diaSemana = hojeUTC.getUTCDay();
  const inicio = new Date(hojeUTC.getTime() - diaSemana * 24 * 60 * 60 * 1000);
  return inicio.toISOString().split('T')[0];
}

function getInicioMesBR(refStr) {
  return (refStr || getDataHojeBR()).substring(0, 7) + '-01';
}

function inicioDoDiaBrasil(dataStr) {
  return new Date(dataStr + 'T00:00:00.000-03:00');
}

function fimDoDiaBrasil(dataStr) {
  return new Date(dataStr + 'T23:59:59.999-03:00');
}

// ============================================
// 🆕 ANO LETIVO (habilitado pelo admin em Configurações > Ano Letivo)
// req.anoLetivo = null  -> recurso desabilitado: tudo funciona como antes
// ============================================
const CAMPO_DATA_ANO = 'dataHora';
const turmaParaAno = (turma, req) => anoSvc.turmaParaAno(turma, req.anoLetivo, req.anoLetivoConfig);
const turmaOrigemParaAno = (turma, req) => anoSvc.turmaOrigemParaAno(turma, req.anoLetivo, req.anoLetivoConfig);
function exibirTurma(turma, req) {
  const r = turmaParaAno(turma, req);
  return r === null ? `Sem turma em ${req.anoLetivo}` : r;
}
const filtroAnoReq = (req) => anoSvc.filtroAnoLetivo(req.anoLetivo, { campoData: CAMPO_DATA_ANO });
const comAno = (filtro, req) => anoSvc.comAno(filtro, req.anoLetivo, { campoData: CAMPO_DATA_ANO });

// Turmas do ano: as que já tiveram atendimento + as do cadastro (convertidas)
async function listarTurmasDoAno(req) {
  const ano = req.anoLetivo;
  const doAno = await Atraso.distinct('alunoTurma', filtroAnoReq(req));
  // Turmas criadas no sistema (cadastro) convertidas para o ano escolhido, em QUALQUER ano:
  // 2026 mostra as turmas antigas (101, 201...), 2027 as atuais (201, 301...). Quem ainda não existia vira null e sai.
  const turmasUsuarios = await User.distinct('turma', {
    role: 'aluno', ativo: true, turma: { $nin: [null, '', 'Não informada'] }
  });
  const doCadastro = turmasUsuarios.map(t => turmaParaAno(t, req)).filter(Boolean);
  // Ano das turmas do cadastro (ou recurso desligado): só as turmas que existem hoje
  if (!ano || ano === req.anoLetivoConfig.anoBaseTurmas) {
    return [...new Set(doCadastro.filter(t => t !== 'Não informada'))].sort();
  }
  return [...new Set([
    ...doAno.filter(t => t && t !== 'Não informada'),
    ...doCadastro
  ])].sort();
}

// Data de referência do dashboard: ano passado => 31/12 daquele ano; ano futuro => 01/01
function dataReferenciaDashboard(req) {
  const ano = req.anoLetivo;
  const hoje = getDataHojeBR();
  const anoAtual = parseInt(hoje.substring(0, 4), 10);
  if (!ano || ano === anoAtual) return hoje;
  return ano < anoAtual ? `${ano}-12-31` : `${ano}-01-01`;
}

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

const verificarGestaoGeral = (req, res, next) => {
  const allowedRoles = ['gestao_geral', 'super_admin', 'admin'];
  if (!allowedRoles.includes(req.userRole)) {
    return res.status(403).json({
      success: false,
      error: 'Acesso permitido apenas para Gestão Geral'
    });
  }
  next();
};

// ============================================
// HEALTH CHECK
// ============================================
// 🆕 Ano letivo diferente do vigente = SOMENTE CONSULTA (não registra atrasos novos)
function anoSomenteConsulta(req, res) {
  const vigente = Number(req.anoLetivoConfig && req.anoLetivoConfig.anoVigente);
  const selecionado = Number(req.anoLetivo);
  if (req.anoLetivo && vigente && selecionado !== vigente) {
    res.status(403).json({
      success: false,
      error: `O ano letivo ${selecionado} é somente para consulta. Selecione o ano vigente (${vigente}) para registrar atrasos.`
    });
    return true;
  }
  return false;
}

// 🆕 Define req.anoLetivo a partir de ?anoLetivo= (só se o admin habilitou o recurso)
router.use(anoSvc.middleware);

router.get('/health', (req, res) => {
  res.json({
    success: true,
    status: 'online',
    service: 'Gestão Geral',
    versao: '2.4-fuso-br',
    _debug: {
      hojeBR: getDataHojeBR(),
      timezone: Intl.DateTimeFormat().resolvedOptions().timeZone
    },
    timestamp: new Date().toISOString()
  });
});

// ============================================
// 🆕 SESSÕES DE ASSINATURA (QR CODE)
// ============================================

/**
 * Cria uma nova sessão de assinatura
 * POST /api/gestao-geral/sessoes-assinatura
 */
router.post('/sessoes-assinatura', authenticateToken, verificarGestaoGeral, async (req, res) => {
  try {
    const { sessaoId, tipo, dadosAtendimento } = req.body;

    if (!sessaoId || !tipo || !dadosAtendimento) {
      return res.status(400).json({
        success: false,
        error: 'sessaoId, tipo e dadosAtendimento são obrigatórios'
      });
    }

    if (!req.userId || !mongoose.Types.ObjectId.isValid(req.userId)) {
      console.error('❌ [SESSÃO] userId inválido:', req.userId);
      return res.status(400).json({
        success: false,
        error: 'ID do usuário inválido no token'
      });
    }

    const existente = await SessaoAssinatura.findOne({ sessaoId });
    if (existente) {
      return res.status(409).json({
        success: false,
        error: 'Sessão já existe'
      });
    }

    const dadosNormalizados = { ...dadosAtendimento };
    if (dadosNormalizados.dataHora && typeof dadosNormalizados.dataHora === 'string') {
      const d = new Date(dadosNormalizados.dataHora);
      dadosNormalizados.dataHora = isNaN(d.getTime()) ? new Date() : d;
    }
    if (dadosNormalizados.data && typeof dadosNormalizados.data === 'string') {
      const d = new Date(dadosNormalizados.data);
      dadosNormalizados.data = isNaN(d.getTime()) ? new Date() : d;
    }
    if (dadosNormalizados.periodoFaltaInicio && typeof dadosNormalizados.periodoFaltaInicio === 'string') {
      const d = new Date(dadosNormalizados.periodoFaltaInicio);
      dadosNormalizados.periodoFaltaInicio = isNaN(d.getTime()) ? null : d;
    }
    if (dadosNormalizados.periodoFaltaFim && typeof dadosNormalizados.periodoFaltaFim === 'string') {
      const d = new Date(dadosNormalizados.periodoFaltaFim);
      dadosNormalizados.periodoFaltaFim = isNaN(d.getTime()) ? null : d;
    }
    if (dadosNormalizados.alunoId && typeof dadosNormalizados.alunoId === 'string' 
        && mongoose.Types.ObjectId.isValid(dadosNormalizados.alunoId)) {
      dadosNormalizados.alunoId = new mongoose.Types.ObjectId(dadosNormalizados.alunoId);
    }

    const sessao = new SessaoAssinatura({
      sessaoId,
      tipo,
      status: 'aguardando',
      dadosAtendimento: dadosNormalizados,
      criadoPor: req.userId,
      criadoPorNome: req.userNome || 'Gestão Geral',
      criadoEm: new Date(),
      expiraEm: new Date(Date.now() + 30 * 60 * 1000)
    });

    await sessao.save();

    console.log(`✅ [GESTÃO] Sessão de assinatura criada: ${sessaoId} (tipo: ${tipo})`);

    res.json({
      success: true,
      message: 'Sessão criada com sucesso',
      sessao: {
        sessaoId: sessao.sessaoId,
        tipo: sessao.tipo,
        status: sessao.status,
        expiraEm: sessao.expiraEm
      }
    });
  } catch (error) {
    console.error('❌ Erro ao criar sessão de assinatura:', error);
    if (error.errors) {
      console.error('❌ Detalhes:', JSON.stringify(error.errors, null, 2));
    }
    res.status(500).json({ 
      success: false, 
      error: error.message,
      detalhes: error.errors ? Object.keys(error.errors).reduce((acc, k) => {
        acc[k] = error.errors[k].message;
        return acc;
      }, {}) : null
    });
  }
});

/**
 * Busca uma sessão de assinatura pelo ID
 * PÚBLICO
 * GET /api/gestao-geral/sessoes-assinatura/:sessaoId
 */
router.get('/sessoes-assinatura/:sessaoId', async (req, res) => {
  try {
    const { sessaoId } = req.params;

    const sessao = await SessaoAssinatura.findOne({ sessaoId });

    if (!sessao) {
      return res.status(404).json({
        success: false,
        error: 'Sessão não encontrada ou expirada'
      });
    }

    if (sessao.expiraEm && new Date() > new Date(sessao.expiraEm)) {
      sessao.status = 'cancelado';
      await sessao.save();
      return res.status(404).json({
        success: false,
        error: 'Sessão expirada (30 minutos)'
      });
    }

    res.json({
      success: true,
      sessao: {
        sessaoId: sessao.sessaoId,
        tipo: sessao.tipo,
        status: sessao.status,
        dadosAtendimento: sessao.dadosAtendimento,
        assinaturaBase64: sessao.assinaturaBase64 || null,
        assinadaPorNome: sessao.assinadaPorNome || null,
        assinadaEm: sessao.assinadaEm || null,
        expiraEm: sessao.expiraEm
      }
    });
  } catch (error) {
    console.error('Erro ao buscar sessão:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

/**
 * Registra a assinatura (responsável OU aluno)
 * PÚBLICO
 * PUT /api/gestao-geral/sessoes-assinatura/:sessaoId/assinar
 */
router.put('/sessoes-assinatura/:sessaoId/assinar', async (req, res) => {
  try {
    const { sessaoId } = req.params;
    const { assinaturaBase64, assinanteNome } = req.body;

    if (!assinaturaBase64) {
      return res.status(400).json({
        success: false,
        error: 'Assinatura é obrigatória'
      });
    }

    const sessao = await SessaoAssinatura.findOne({ sessaoId });

    if (!sessao) {
      return res.status(404).json({
        success: false,
        error: 'Sessão não encontrada'
      });
    }

    if (sessao.status === 'assinado') {
      return res.status(400).json({
        success: false,
        error: 'Esta sessão já foi assinada'
      });
    }

    if (sessao.status === 'cancelado') {
      return res.status(400).json({
        success: false,
        error: 'Esta sessão foi cancelada'
      });
    }

    if (sessao.expiraEm && new Date() > new Date(sessao.expiraEm)) {
      sessao.status = 'cancelado';
      await sessao.save();
      return res.status(400).json({
        success: false,
        error: 'Sessão expirada'
      });
    }

    sessao.assinaturaBase64 = assinaturaBase64;
    
    const ehAluno = sessao.dadosAtendimento?.tipoAssinante === 'aluno';
    
    let nomeFinal = assinanteNome;
    if (!nomeFinal || nomeFinal === 'Responsável') {
      if (ehAluno && sessao.dadosAtendimento?.alunoNome) {
        nomeFinal = sessao.dadosAtendimento.alunoNome;
      } else if (!ehAluno && sessao.dadosAtendimento?.responsavelNome) {
        nomeFinal = sessao.dadosAtendimento.responsavelNome;
      } else {
        nomeFinal = ehAluno ? 'Aluno' : 'Responsável';
      }
    }
    
    sessao.assinadaPorNome = nomeFinal;
    sessao.assinadaEm = new Date();
    sessao.status = 'assinado';

    await sessao.save();

    console.log(`✅ [GESTÃO] Assinatura capturada: ${sessaoId} por ${sessao.assinadaPorNome} (${ehAluno ? 'ALUNO' : 'RESPONSÁVEL'})`);

    res.json({
      success: true,
      message: 'Assinatura registrada com sucesso!',
      sessao: {
        sessaoId: sessao.sessaoId,
        status: sessao.status,
        assinadaPorNome: sessao.assinadaPorNome,
        assinadaEm: sessao.assinadaEm
      }
    });
  } catch (error) {
    console.error('Erro ao registrar assinatura:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

/**
 * Cancela uma sessão de assinatura
 * DELETE /api/gestao-geral/sessoes-assinatura/:sessaoId
 */
router.delete('/sessoes-assinatura/:sessaoId', authenticateToken, verificarGestaoGeral, async (req, res) => {
  try {
    const { sessaoId } = req.params;

    const sessao = await SessaoAssinatura.findOne({ sessaoId });

    if (!sessao) {
      return res.status(404).json({
        success: false,
        error: 'Sessão não encontrada'
      });
    }

    sessao.status = 'cancelado';
    await sessao.save();

    console.log(`🗑️ [GESTÃO] Sessão cancelada: ${sessaoId}`);

    res.json({
      success: true,
      message: 'Sessão cancelada com sucesso'
    });
  } catch (error) {
    console.error('Erro ao cancelar sessão:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

// ============================================
// 📅 RODÍZIOS
// ============================================
router.get('/rodizios', authenticateToken, verificarGestaoGeral, async (req, res) => {
  try {
    const rodizios = await RodizioRefeicao.find().sort({ turma: 1 });
    const todasTurmas = await User.distinct('turma', { 
      role: 'aluno', ativo: true, 
      turma: { $nin: [null, '', 'Não informada'] } 
    });
    
    res.json({ success: true, rodizios, todasTurmas, total: rodizios.length });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

router.get('/rodizios/:turma', authenticateToken, verificarGestaoGeral, async (req, res) => {
  try {
    const rodizio = await RodizioRefeicao.findOne({ turma: req.params.turma });
    res.json({ success: true, rodizio: rodizio || null });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

router.post('/rodizios', authenticateToken, verificarGestaoGeral, async (req, res) => {
  try {
    const { turma, tipoRodizio, diasSemana, diasMes, semanasMes, horarioInicio, horarioFim, ativo, descricao } = req.body;
    
    if (!turma) {
      return res.status(400).json({ success: false, error: 'Turma é obrigatória' });
    }
    
    let rodizio = await RodizioRefeicao.findOne({ turma });
    
    if (rodizio) {
      rodizio.tipoRodizio = tipoRodizio || rodizio.tipoRodizio;
      rodizio.diasSemana = diasSemana !== undefined ? diasSemana : rodizio.diasSemana;
      rodizio.diasMes = diasMes !== undefined ? diasMes : rodizio.diasMes;
      rodizio.semanasMes = semanasMes !== undefined ? semanasMes : rodizio.semanasMes;
      rodizio.horarioInicio = horarioInicio || rodizio.horarioInicio;
      rodizio.horarioFim = horarioFim || rodizio.horarioFim;
      rodizio.ativo = ativo !== undefined ? ativo : rodizio.ativo;
      rodizio.descricao = descricao || rodizio.descricao;
      rodizio.atualizadoEm = new Date();
    } else {
      rodizio = new RodizioRefeicao({
        turma,
        tipoRodizio: tipoRodizio || 'semanal',
        diasSemana: diasSemana || [1, 2, 3, 4, 5],
        diasMes: diasMes || [],
        semanasMes: semanasMes || [1, 2, 3, 4],
        horarioInicio: horarioInicio || '11:00',
        horarioFim: horarioFim || '13:00',
        ativo: ativo !== false,
        descricao: descricao || '',
        criadoPor: req.userId
      });
    }
    
    await rodizio.save();
    res.json({ success: true, message: 'Rodízio salvo com sucesso!', rodizio });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

router.delete('/rodizios/:turma', authenticateToken, verificarGestaoGeral, async (req, res) => {
  try {
    const result = await RodizioRefeicao.deleteOne({ turma: req.params.turma });
    if (result.deletedCount === 0) {
      return res.status(404).json({ success: false, error: 'Rodízio não encontrado' });
    }
    res.json({ success: true, message: 'Rodízio excluído com sucesso!' });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

router.get('/estatisticas', authenticateToken, verificarGestaoGeral, async (req, res) => {
  try {
    const totalRodizios = await RodizioRefeicao.countDocuments();
    const rodiziosAtivos = await RodizioRefeicao.countDocuments({ ativo: true });
    const rodiziosInativos = totalRodizios - rodiziosAtivos;
    
    const todasTurmas = await User.distinct('turma', { 
      role: 'aluno', ativo: true, 
      turma: { $nin: [null, '', 'Não informada'] } 
    });
    
    const turmasComRodizio = await RodizioRefeicao.distinct('turma', { ativo: true });
    const turmasSemRodizio = todasTurmas.filter(t => !turmasComRodizio.includes(t));
    
    res.json({
      success: true,
      estatisticas: {
        totalRodizios, rodiziosAtivos, rodiziosInativos,
        totalTurmas: todasTurmas.length,
        turmasComRodizio: turmasComRodizio.length,
        turmasSemRodizio: turmasSemRodizio.length,
        turmasSemRodizioLista: turmasSemRodizio
      }
    });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// ============================================
// ⏰ ATRAZOS
// ============================================
router.get('/atraso/turmas', authenticateToken, verificarGestaoGeral, async (req, res) => {
  try {
    const turmas = await listarTurmasDoAno(req);
    res.json({ success: true, turmas });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

router.get('/atraso/alunos-por-turma', authenticateToken, verificarGestaoGeral, async (req, res) => {
  try {
    const { turma } = req.query;
    if (!turma) return res.status(400).json({ success: false, error: 'Turma é obrigatória' });
    
    const turmaOrigem = turmaOrigemParaAno(turma, req);
    if (!turmaOrigem) return res.json({ success: true, total: 0, alunos: [] });
    
    const alunos = await User.find({ role: 'aluno', ativo: true, turma: turmaOrigem })
      .select('nome matricula turma curso fotoPerfil')
      .sort({ nome: 1 });
    
    res.json({
      success: true,
      total: alunos.length,
      alunos: alunos.map(a => ({
        id: a._id, nome: a.nome, matricula: a.matricula,
        turma: exibirTurma(a.turma, req), curso: a.curso, fotoPerfil: a.fotoPerfil
      }))
    });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

router.get('/atraso/aluno/:id', authenticateToken, verificarGestaoGeral, async (req, res) => {
  try {
    const aluno = await User.findOne({ _id: req.params.id, ativo: true })
      .select('nome email matricula curso turma fotoPerfil role');
    
    if (!aluno) return res.status(404).json({ success: false, error: 'Aluno não encontrado' });
    if (aluno.role !== 'aluno') return res.status(400).json({ success: false, error: 'Usuário não é aluno' });
    
    const historicoRecente = await Atraso.find(comAno({ alunoId: aluno._id }, req))
      .sort({ dataHora: -1 }).limit(5);
    
    const totalAtrasos = await Atraso.countDocuments(comAno({ alunoId: aluno._id }, req));
    
    const trintaDias = new Date();
    trintaDias.setDate(trintaDias.getDate() - 30);
    const atrasosUltimos30 = await Atraso.countDocuments(comAno({ alunoId: aluno._id, dataHora: { $gte: trintaDias } }, req));
    
    res.json({
      success: true,
      aluno: {
        id: aluno._id, nome: aluno.nome, matricula: aluno.matricula,
        turma: exibirTurma(aluno.turma, req), curso: aluno.curso, fotoPerfil: aluno.fotoPerfil || null
      },
      estatisticas: { totalAtrasos, atrasosUltimos30 },
      historicoRecente: historicoRecente.map(a => ({
        id: a._id, motivo: a.motivo,
        motivoLabel: Atraso.getMotivoLabel(a.motivo),
        descricao: a.descricao, dataHora: a.dataHora
      })),
      ultimasAutorizacoes: historicoRecente.map(a => ({
        id: a._id,
        motivoLabel: Atraso.getMotivoLabel(a.motivo),
        data: a.dataHora,
        horarioEntrada: a.detalhes?.horarioChegada || '',
        horarioSaida: a.detalhes?.horarioPrevisto || '',
        observacoes: a.descricao
      }))
    });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

router.get('/atraso/buscar-aluno', authenticateToken, verificarGestaoGeral, async (req, res) => {
  try {
    const { termo } = req.query;
    if (!termo || termo.length < 2) {
      return res.status(400).json({ success: false, error: 'Digite pelo menos 2 caracteres' });
    }
    
    const alunos = await User.find({
      role: 'aluno', ativo: true,
      $or: [
        { nome: { $regex: termo, $options: 'i' } },
        { matricula: { $regex: termo, $options: 'i' } }
      ]
    })
    .select('nome matricula turma curso fotoPerfil')
    .limit(20).sort({ nome: 1 });
    
    res.json({
      success: true,
      total: alunos.length,
      alunos: alunos.map(a => ({
        id: a._id, nome: a.nome, matricula: a.matricula,
        turma: exibirTurma(a.turma, req), curso: a.curso, fotoPerfil: a.fotoPerfil
      }))
    });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// ============================================
// 📝 REGISTRAR ATRASO
// ============================================
router.post('/atraso/registrar', authenticateToken, verificarGestaoGeral, async (req, res) => {
  try {
    if (anoSomenteConsulta(req, res)) return;
    const { 
      alunoId, 
      motivos, motivo,
      descricao, observacoes, detalhes, dataHora,
      precisaAssinatura = false,
      assinaturaBase64 = '',
      sessaoAssinaturaId = null,
      precisaAssinaturaAluno = false,
      assinaturaAlunoBase64 = '',
      sessaoAssinaturaAlunoId = null,
      responsavelNome = '',
      responsavelCPF = '',
      responsavelTelefone = ''
    } = req.body;
    
    let motivosFinal = Array.isArray(motivos) && motivos.length > 0
      ? motivos
      : (motivo ? [motivo] : []);
    motivosFinal = [...new Set(motivosFinal.filter(Boolean))];
    
    if (motivosFinal.length === 0) {
      return res.status(400).json({ success: false, error: 'Selecione pelo menos um motivo' });
    }
    
    if (!descricao || descricao.trim() === '') {
      return res.status(400).json({ success: false, error: 'A descrição é obrigatória' });
    }
    
    const motivosValidos = ['onibus', 'transito', 'problemas_pessoais', 'fardamento', 'outros'];
    for (const m of motivosFinal) {
      if (!motivosValidos.includes(m)) {
        return res.status(400).json({ success: false, error: `Motivo inválido: ${m}` });
      }
    }
    
    const aluno = await User.findById(alunoId);
    if (!aluno || aluno.role !== 'aluno') {
      return res.status(404).json({ success: false, error: 'Aluno não encontrado' });
    }
    
    const gestor = await User.findById(req.userId).select('nome');
    
    let dataFinal = new Date();
    if (dataHora) {
      const dataParsed = new Date(dataHora);
      if (!isNaN(dataParsed.getTime())) dataFinal = dataParsed;
    }
    
    const umAnoFuturo = new Date();
    umAnoFuturo.setFullYear(umAnoFuturo.getFullYear() + 1);
    if (dataFinal > umAnoFuturo) {
      return res.status(400).json({ success: false, error: 'Data do atraso não pode ser superior a 1 ano no futuro' });
    }
    
    let assinaturaValida = '';
    let assinadaPorNome = null;
    let assinadaEm = null;
    
    if (assinaturaBase64 && typeof assinaturaBase64 === 'string') {
      if (assinaturaBase64.startsWith('data:image/png;base64,')) {
        if (assinaturaBase64.length > 500 * 1024) {
          return res.status(400).json({ success: false, error: 'Assinatura muito grande (máx 500KB)' });
        }
        assinaturaValida = assinaturaBase64;
        assinadaPorNome = responsavelNome || gestor?.nome || req.userNome || 'Responsável';
        assinadaEm = new Date();
      }
    }
    
    if (sessaoAssinaturaId && !assinaturaValida) {
      try {
        const sessao = await SessaoAssinatura.findOne({ 
          sessaoId: sessaoAssinaturaId, status: 'assinado'
        });
        if (sessao && sessao.assinaturaBase64) {
          assinaturaValida = sessao.assinaturaBase64;
          assinadaPorNome = sessao.assinadaPorNome || responsavelNome || 'Responsável';
          assinadaEm = sessao.assinadaEm;
          sessao.status = 'cancelado';
          await sessao.save();
        }
      } catch (e) { console.warn('Erro ao buscar assinatura (resp):', e.message); }
    }
    
    const statusAssinatura = assinaturaValida.length > 100
      ? 'assinada'
      : (precisaAssinatura ? 'pendente' : 'nao_necessaria');
    
    let assinaturaAlunoValida = '';
    let assinadaPorNomeAluno = null;
    let assinadaEmAluno = null;
    
    if (assinaturaAlunoBase64 && typeof assinaturaAlunoBase64 === 'string') {
      if (assinaturaAlunoBase64.startsWith('data:image/png;base64,')) {
        if (assinaturaAlunoBase64.length > 500 * 1024) {
          return res.status(400).json({ success: false, error: 'Assinatura do aluno muito grande (máx 500KB)' });
        }
        assinaturaAlunoValida = assinaturaAlunoBase64;
        assinadaPorNomeAluno = aluno.nome;
        assinadaEmAluno = new Date();
      }
    }
    
    if (sessaoAssinaturaAlunoId && !assinaturaAlunoValida) {
      try {
        const sessaoAluno = await SessaoAssinatura.findOne({ 
          sessaoId: sessaoAssinaturaAlunoId, status: 'assinado'
        });
        if (sessaoAluno && sessaoAluno.assinaturaBase64) {
          assinaturaAlunoValida = sessaoAluno.assinaturaBase64;
          assinadaPorNomeAluno = sessaoAluno.assinadaPorNome || aluno.nome;
          assinadaEmAluno = sessaoAluno.assinadaEm;
          sessaoAluno.status = 'cancelado';
          await sessaoAluno.save();
        }
      } catch (e) { console.warn('Erro ao buscar assinatura (aluno):', e.message); }
    }
    
    const statusAssinaturaAluno = assinaturaAlunoValida.length > 100
      ? 'assinada'
      : (precisaAssinaturaAluno ? 'pendente' : 'nao_necessaria');
    
    const atraso = new Atraso({
      alunoId: aluno._id,
      alunoNome: aluno.nome,
      alunoMatricula: aluno.matricula,
      anoLetivo: req.anoLetivo || undefined,
      alunoTurma: turmaParaAno(aluno.turma, req) || 'Não informada',
      alunoCurso: aluno.curso || 'Não informado',
      alunoFoto: aluno.fotoPerfil,
      
      motivo: motivosFinal[0],
      motivos: motivosFinal,
      
      dataHora: dataFinal,
      descricao: descricao.trim(),
      observacoes: observacoes || '',
      detalhes: detalhes || {},
      
      responsavelNome: (responsavelNome || '').trim(),
      responsavelCPF: (responsavelCPF || '').trim(),
      responsavelTelefone: (responsavelTelefone || '').trim(),
      
      registradoPor: req.userId,
      registradoPorNome: gestor?.nome || req.userNome || 'Gestão Geral',
      
      precisaAssinatura: !!precisaAssinatura,
      assinaturaBase64: assinaturaValida,
      temAssinatura: assinaturaValida.length > 100,
      statusAssinatura: statusAssinatura,
      assinadaEm: assinadaEm,
      assinadaPorNome: assinadaPorNome,
      
      precisaAssinaturaAluno: !!precisaAssinaturaAluno,
      assinaturaAlunoBase64: assinaturaAlunoValida,
      temAssinaturaAluno: assinaturaAlunoValida.length > 100,
      statusAssinaturaAluno: statusAssinaturaAluno,
      assinadaEmAluno: assinadaEmAluno,
      assinadaPorNomeAluno: assinadaPorNomeAluno
    });
    
    await atraso.save();
    
    const dataFormatada = dataFinal.toLocaleString('pt-BR');
    const labelMotivos = Atraso.getMotivosLabels(motivosFinal);
    
    let msgExtras = '';
    if (statusAssinatura === 'pendente') msgExtras += ' — aguardando assinatura do responsável';
    if (statusAssinaturaAluno === 'pendente') msgExtras += ' — aguardando assinatura do aluno';
    
    res.json({
      success: true,
      message: `Atraso de ${dataFormatada} registrado para ${aluno.nome} (${labelMotivos})${msgExtras}`,
      atraso: {
        id: atraso._id,
        motivo: atraso.motivo,
        motivos: atraso.motivos,
        motivoLabel: labelMotivos,
        dataHora: atraso.dataHora,
        dataHoraFormatada: dataFormatada,
        temAssinatura: atraso.temAssinatura,
        statusAssinatura: atraso.statusAssinatura,
        temAssinaturaAluno: atraso.temAssinaturaAluno,
        statusAssinaturaAluno: atraso.statusAssinaturaAluno,
        responsavelNome: atraso.responsavelNome,
        responsavelCPF: atraso.responsavelCPF,
        responsavelTelefone: atraso.responsavelTelefone
      }
    });
  } catch (error) {
    console.error('Erro ao registrar atraso:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

// ============================================
// 🆕 DASHBOARD (CORRIGIDO — FUSO BRT)
// ============================================
router.get('/atraso/dashboard', authenticateToken, verificarGestaoGeral, async (req, res) => {
  try {
    const refStr = dataReferenciaDashboard(req); // 🆕 ano letivo
    const filtroAno = filtroAnoReq(req);
    // Datas em BRT
    const hojeStr = refStr;
    const inicioSemanaStr = getInicioSemanaBR(refStr);
    const inicioMesStr = getInicioMesBR(refStr);

    const inicioHojeDate = inicioDoDiaBrasil(hojeStr);
    const fimHojeDate = fimDoDiaBrasil(hojeStr);
    const inicioSemanaDate = inicioDoDiaBrasil(inicioSemanaStr);
    const inicioMesDate = inicioDoDiaBrasil(inicioMesStr);

    const ultimos30Dias = new Date(fimDoDiaBrasil(refStr).getTime() - 30 * 24 * 60 * 60 * 1000);

    // Mínimo de atrasos para ser considerado reincidente (padrão 3, mínimo 2)
    const minReincidencia = Math.max(2, parseInt(req.query.minAtrasos) || 3);

    const [atrasosHoje, atrasosSemana, atrasosMes, total] = await Promise.all([
      Atraso.countDocuments({ ...filtroAno,
        dataHora: { $gte: inicioHojeDate, $lte: fimHojeDate }
      }),
      Atraso.countDocuments({ ...filtroAno, dataHora: { $gte: inicioSemanaDate, $lte: fimDoDiaBrasil(refStr) } }),
      Atraso.countDocuments({ ...filtroAno, dataHora: { $gte: inicioMesDate, $lte: fimDoDiaBrasil(refStr) } }),
      Atraso.countDocuments(filtroAno)
    ]);

    // Agrupa pelo array de motivos (cada motivo conta 1x)
    const porMotivo = await Atraso.aggregate([
      { $match: { ...filtroAno, dataHora: { $gte: ultimos30Dias, $lte: fimDoDiaBrasil(refStr) } } },
      { $project: {
          motivosEfetivos: {
            $cond: [
              { $gt: [{ $size: { $ifNull: ['$motivos', []] } }, 0] },
              '$motivos',
              ['$motivo']
            ]
          }
      }},
      { $unwind: '$motivosEfetivos' },
      { $group: { _id: '$motivosEfetivos', count: { $sum: 1 } } },
      { $sort: { count: -1 } }
    ]);

    // Últimos 7 dias em BRT
    const ultimos7Dias = [];
    for (let i = 6; i >= 0; i--) {
      const dataStr = getDataNDiasBR(i, refStr);
      const count = await Atraso.countDocuments({ ...filtroAno,
        dataHora: {
          $gte: inicioDoDiaBrasil(dataStr),
          $lte: fimDoDiaBrasil(dataStr)
        }
      });

      const dataObj = new Date(dataStr + 'T12:00:00.000-03:00');
      ultimos7Dias.push({
        data: dataStr,
        dia: dataObj.toLocaleDateString('pt-BR', {
          weekday: 'short',
          timeZone: 'America/Sao_Paulo'
        }),
        atrasos: count
      });
    }

    const porTurma = await Atraso.aggregate([
      { $match: { ...filtroAno, dataHora: { $gte: ultimos30Dias, $lte: fimDoDiaBrasil(refStr) } } },
      { $group: { _id: '$alunoTurma', count: { $sum: 1 } } },
      { $sort: { count: -1 } },
      { $limit: 8 }
    ]);

    // Alunos reincidentes (todo o histórico)
    const alunosReincidentes = await Atraso.aggregate([
      { $match: { ...filtroAnoReq(req),
          alunoId: { $exists: true, $ne: null }
      }},
      { $sort: { dataHora: -1 } },
      { $group: {
          _id: '$alunoId',
          alunoNome: { $first: '$alunoNome' },
          alunoTurma: { $first: '$alunoTurma' },
          count: { $sum: 1 }
      }},
      { $match: { count: { $gte: minReincidencia } } },
      { $sort: { count: -1, alunoNome: 1 } },
      { $limit: 10 }
    ]);

    res.json({
      success: true,
      _debug: {
        hojeBR: hojeStr,
        inicioSemanaBR: inicioSemanaStr,
        inicioMesBR: inicioMesStr,
        minReincidencia,
        timezone: Intl.DateTimeFormat().resolvedOptions().timeZone
      },
      metricas: { hoje: atrasosHoje, semana: atrasosSemana, mes: atrasosMes, total },
      porMotivo: porMotivo.map(m => ({
        motivo: m._id,
        label: Atraso.getMotivoLabel(m._id),
        count: m.count
      })),
      tendencias: {
        ultimos7Dias,
        porTurma: porTurma.map(t => ({ turma: t._id || 'Sem turma', count: t.count })),
        alunosReincidentes
      }
    });
  } catch (error) {
    console.error('[GET /atraso/dashboard] Erro:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

// ============================================
// 📋 LISTAR ATRASOS (COM PAGINAÇÃO + BUSCA)
// ============================================
router.get('/atraso/listar', authenticateToken, verificarGestaoGeral, async (req, res) => {
  try {
    const { 
      limit = 100, 
      page = 1, 
      motivo, 
      turma, 
      dataInicio, 
      dataFim,
      alunoNome
    } = req.query;
    
    let query = {};
    
    if (motivo && motivo !== 'todos') {
      query.motivos = motivo;
    }
    
    if (turma && turma !== 'todas') {
      query.alunoTurma = turma;
    }
    
    if (alunoNome && alunoNome.trim()) {
      const termoBusca = alunoNome.trim();
      query.$or = [
        { alunoNome: { $regex: termoBusca, $options: 'i' } },
        { alunoMatricula: { $regex: termoBusca, $options: 'i' } }
      ];
    }
    
    if (dataInicio || dataFim) {
      query.dataHora = {};
      if (dataInicio) query.dataHora.$gte = inicioDoDiaBrasil(dataInicio);
      if (dataFim) query.dataHora.$lte = fimDoDiaBrasil(dataFim);
    }
    
    const limitNum = parseInt(limit) || 100;
    const pageNum = parseInt(page) || 1;
    const skip = (pageNum - 1) * limitNum;
    
    const [atrasos, total] = await Promise.all([
      Atraso.find(comAno(query, req))
        .select('-assinaturaBase64 -assinaturaAlunoBase64')
        .sort({ dataHora: -1 })
        .skip(skip)
        .limit(limitNum),
      Atraso.countDocuments(comAno(query, req))
    ]);
    
    res.json({
      success: true,
      total,
      page: pageNum,
      limit: limitNum,
      totalPages: Math.ceil(total / limitNum),
      atrasos: atrasos.map(a => {
        const motivosArr = (a.motivos && a.motivos.length > 0) ? a.motivos : [a.motivo];
        return {
          id: a._id,
          alunoId: a.alunoId,
          alunoNome: a.alunoNome,
          alunoMatricula: a.alunoMatricula,
          alunoTurma: a.alunoTurma,
          alunoCurso: a.alunoCurso,
          motivo: a.motivo,
          motivos: motivosArr,
          motivoLabel: Atraso.getMotivosLabels(motivosArr),
          descricao: a.descricao,
          observacoes: a.observacoes,
          dataHora: a.dataHora,
          dataHoraFormatada: new Date(a.dataHora).toLocaleString('pt-BR'),
          registradoPor: a.registradoPorNome,
          responsavelNome: a.responsavelNome || '',
          responsavelCPF: a.responsavelCPF || '',
          responsavelTelefone: a.responsavelTelefone || '',
          temAssinatura: a.temAssinatura,
          statusAssinatura: a.statusAssinatura,
          temAssinaturaAluno: a.temAssinaturaAluno,
          statusAssinaturaAluno: a.statusAssinaturaAluno,
          createdAt: a.createdAt
        };
      })
    });
  } catch (error) {
    console.error('Erro ao listar atrasos:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

// ============================================
// 🔍 BUSCAR ATRASO POR ID
// ============================================
router.get('/atraso/:id', authenticateToken, verificarGestaoGeral, async (req, res) => {
  try {
    if (req.params.id === 'listar' || req.params.id === 'dashboard' || req.params.id === 'registrar') {
      return res.status(404).json({ success: false, error: 'Rota não encontrada' });
    }

    const atraso = await Atraso.findById(req.params.id);
    if (!atraso) {
      return res.status(404).json({ success: false, error: 'Atraso não encontrado' });
    }

    const motivosArr = (atraso.motivos && atraso.motivos.length > 0) ? atraso.motivos : [atraso.motivo];

    res.json({
      success: true,
      atraso: {
        id: atraso._id,
        alunoId: atraso.alunoId,
        alunoNome: atraso.alunoNome,
        alunoMatricula: atraso.alunoMatricula,
        alunoTurma: atraso.alunoTurma,
        alunoCurso: atraso.alunoCurso,
        alunoFoto: atraso.alunoFoto,
        motivo: atraso.motivo,
        motivos: motivosArr,
        motivoLabel: Atraso.getMotivosLabels(motivosArr),
        dataHora: atraso.dataHora,
        dataHoraFormatada: new Date(atraso.dataHora).toLocaleString('pt-BR'),
        descricao: atraso.descricao,
        observacoes: atraso.observacoes,
        detalhes: atraso.detalhes,
        
        responsavelNome: atraso.responsavelNome || '',
        responsavelCPF: atraso.responsavelCPF || '',
        responsavelTelefone: atraso.responsavelTelefone || '',
        
        registradoPor: atraso.registradoPorNome,
        
        precisaAssinatura: atraso.precisaAssinatura || false,
        assinaturaBase64: atraso.assinaturaBase64 || '',
        temAssinatura: atraso.temAssinatura || false,
        statusAssinatura: atraso.statusAssinatura,
        assinadaEm: atraso.assinadaEm,
        assinadaPorNome: atraso.assinadaPorNome,
        
        precisaAssinaturaAluno: atraso.precisaAssinaturaAluno || false,
        assinaturaAlunoBase64: atraso.assinaturaAlunoBase64 || '',
        temAssinaturaAluno: atraso.temAssinaturaAluno || false,
        statusAssinaturaAluno: atraso.statusAssinaturaAluno,
        assinadaEmAluno: atraso.assinadaEmAluno,
        assinadaPorNomeAluno: atraso.assinadaPorNomeAluno,
        
        createdAt: atraso.createdAt,
        updatedAt: atraso.updatedAt
      }
    });
  } catch (error) {
    console.error('Erro ao buscar atraso:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

// Editar
router.put('/atraso/:id', authenticateToken, verificarGestaoGeral, async (req, res) => {
  try {
    const { 
      motivos, motivo, dataHora, descricao, observacoes, detalhes,
      responsavelNome, responsavelCPF, responsavelTelefone
    } = req.body;

    const atraso = await Atraso.findById(req.params.id);
    if (!atraso) {
      return res.status(404).json({ success: false, error: 'Atraso não encontrado' });
    }

    let motivosFinal = null;
    if (Array.isArray(motivos) && motivos.length > 0) {
      motivosFinal = [...new Set(motivos.filter(Boolean))];
    } else if (motivo) {
      motivosFinal = [motivo];
    }

    if (motivosFinal && motivosFinal.length > 0) {
      const motivosValidos = ['onibus', 'transito', 'problemas_pessoais', 'fardamento', 'outros'];
      for (const m of motivosFinal) {
        if (!motivosValidos.includes(m)) {
          return res.status(400).json({ success: false, error: `Motivo inválido: ${m}` });
        }
      }
      atraso.motivo = motivosFinal[0];
      atraso.motivos = motivosFinal;
    }

    if (dataHora) {
      const dataParsed = new Date(dataHora);
      if (isNaN(dataParsed.getTime())) {
        return res.status(400).json({ success: false, error: 'Data/hora inválida' });
      }
      const umAnoFuturo = new Date();
      umAnoFuturo.setFullYear(umAnoFuturo.getFullYear() + 1);
      if (dataParsed > umAnoFuturo) {
        return res.status(400).json({ success: false, error: 'Data do atraso não pode ser superior a 1 ano no futuro' });
      }
      atraso.dataHora = dataParsed;
    }

    if (descricao !== undefined) {
      if (!descricao || descricao.trim() === '') {
        return res.status(400).json({ success: false, error: 'A descrição é obrigatória' });
      }
      atraso.descricao = descricao.trim();
    }

    if (observacoes !== undefined) atraso.observacoes = observacoes;
    if (detalhes !== undefined) atraso.detalhes = { ...atraso.detalhes, ...detalhes };

    if (responsavelNome !== undefined) atraso.responsavelNome = (responsavelNome || '').trim();
    if (responsavelCPF !== undefined) atraso.responsavelCPF = (responsavelCPF || '').trim();
    if (responsavelTelefone !== undefined) atraso.responsavelTelefone = (responsavelTelefone || '').trim();

    atraso.updatedAt = new Date();
    await atraso.save();

    const motivosArr = (atraso.motivos && atraso.motivos.length > 0) ? atraso.motivos : [atraso.motivo];

    console.log(`✏️ Atraso editado: ${atraso.alunoNome} (${atraso._id}) por ${req.userNome}`);

    res.json({
      success: true,
      message: 'Atraso atualizado com sucesso!',
      atraso: {
        id: atraso._id,
        motivo: atraso.motivo,
        motivos: motivosArr,
        motivoLabel: Atraso.getMotivosLabels(motivosArr),
        dataHora: atraso.dataHora,
        dataHoraFormatada: new Date(atraso.dataHora).toLocaleString('pt-BR'),
        descricao: atraso.descricao,
        observacoes: atraso.observacoes,
        responsavelNome: atraso.responsavelNome,
        responsavelCPF: atraso.responsavelCPF,
        responsavelTelefone: atraso.responsavelTelefone
      }
    });
  } catch (error) {
    console.error('Erro ao editar atraso:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

// Excluir
router.delete('/atraso/:id', authenticateToken, verificarGestaoGeral, async (req, res) => {
  try {
    const atraso = await Atraso.findByIdAndDelete(req.params.id);
    if (!atraso) return res.status(404).json({ success: false, error: 'Atraso não encontrado' });
    res.json({ success: true, message: 'Atraso excluído com sucesso' });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Relatório por aluno
router.get('/atraso/relatorio/aluno/:alunoId', authenticateToken, verificarGestaoGeral, async (req, res) => {
  try {
    const { dataInicio, dataFim } = req.query;
    
    let query = { alunoId: req.params.alunoId };
    if (dataInicio || dataFim) {
      query.dataHora = {};
      if (dataInicio) query.dataHora.$gte = inicioDoDiaBrasil(dataInicio);
      if (dataFim) query.dataHora.$lte = fimDoDiaBrasil(dataFim);
    }
    
    const atrasos = await Atraso.find(comAno(query, req)).select('-assinaturaBase64 -assinaturaAlunoBase64').sort({ dataHora: -1 });
    const aluno = await User.findById(req.params.alunoId).select('nome matricula turma curso');
    
    const porMotivo = {};
    atrasos.forEach(a => {
      const motivosArr = (a.motivos && a.motivos.length > 0) ? a.motivos : [a.motivo];
      motivosArr.forEach(m => {
        porMotivo[m] = (porMotivo[m] || 0) + 1;
      });
    });
    
    res.json({
      success: true,
      aluno: { id: aluno._id, nome: aluno.nome, matricula: aluno.matricula,
        turma: exibirTurma(aluno.turma, req), curso: aluno.curso },
      periodo: { dataInicio, dataFim },
      estatisticas: {
        totalAtrasos: atrasos.length,
        porMotivo: Object.entries(porMotivo).map(([m, c]) => ({
          motivo: m, label: Atraso.getMotivoLabel(m), count: c
        }))
      },
      atrasos: atrasos.map(a => {
        const motivosArr = (a.motivos && a.motivos.length > 0) ? a.motivos : [a.motivo];
        return {
          id: a._id,
          motivo: a.motivo,
          motivos: motivosArr,
          motivoLabel: Atraso.getMotivosLabels(motivosArr),
          dataHora: a.dataHora, 
          descricao: a.descricao,
          observacoes: a.observacoes, 
          registradoPor: a.registradoPorNome,
          responsavelNome: a.responsavelNome || '',
          responsavelCPF: a.responsavelCPF || '',
          responsavelTelefone: a.responsavelTelefone || '',
          createdAt: a.createdAt
        };
      })
    });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Relatório por turma
router.get('/atraso/relatorio/turma/:turma', authenticateToken, verificarGestaoGeral, async (req, res) => {
  try {
    const { dataInicio, dataFim } = req.query;
    
    let query = { alunoTurma: req.params.turma };
    if (dataInicio || dataFim) {
      query.dataHora = {};
      if (dataInicio) query.dataHora.$gte = inicioDoDiaBrasil(dataInicio);
      if (dataFim) query.dataHora.$lte = fimDoDiaBrasil(dataFim);
    }
    
    const atrasos = await Atraso.find(comAno(query, req)).select('-assinaturaBase64 -assinaturaAlunoBase64').sort({ dataHora: -1 });
    
    const porAluno = {};
    const porMotivoGlobal = {};
    
    atrasos.forEach(a => {
      const key = a.alunoId.toString();
      if (!porAluno[key]) {
        porAluno[key] = {
          alunoId: a.alunoId, alunoNome: a.alunoNome,
          alunoMatricula: a.alunoMatricula, total: 0, motivos: {}
        };
      }
      porAluno[key].total++;
      
      const motivosArr = (a.motivos && a.motivos.length > 0) ? a.motivos : [a.motivo];
      motivosArr.forEach(m => {
        porAluno[key].motivos[m] = (porAluno[key].motivos[m] || 0) + 1;
        porMotivoGlobal[m] = (porMotivoGlobal[m] || 0) + 1;
      });
    });
    
    res.json({
      success: true,
      turma: req.params.turma,
      periodo: { dataInicio, dataFim },
      estatisticas: {
        totalAtrasos: atrasos.length,
        totalAlunos: Object.keys(porAluno).length,
        porMotivo: Object.entries(porMotivoGlobal).map(([m, c]) => ({
          motivo: m, label: Atraso.getMotivoLabel(m), count: c
        }))
      },
      porAluno: Object.values(porAluno).sort((a, b) => b.total - a.total),
      atrasos: atrasos.slice(0, 100).map(a => {
        const motivosArr = (a.motivos && a.motivos.length > 0) ? a.motivos : [a.motivo];
        return {
          id: a._id, 
          alunoNome: a.alunoNome, 
          motivo: a.motivo,
          motivos: motivosArr,
          motivoLabel: Atraso.getMotivosLabels(motivosArr),
          dataHora: a.dataHora, 
          descricao: a.descricao,
          createdAt: a.createdAt
        };
      })
    });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Relatório geral
router.get('/atraso/relatorio/geral', authenticateToken, verificarGestaoGeral, async (req, res) => {
  try {
    const { dataInicio, dataFim, turma, motivo } = req.query;
    
    let query = {};
    if (turma && turma !== 'todas') query.alunoTurma = turma;
    if (motivo && motivo !== 'todos') query.motivos = motivo;
    if (dataInicio || dataFim) {
      query.dataHora = {};
      if (dataInicio) query.dataHora.$gte = inicioDoDiaBrasil(dataInicio);
      if (dataFim) query.dataHora.$lte = fimDoDiaBrasil(dataFim);
    }
    
    const atrasos = await Atraso.find(comAno(query, req)).select('-assinaturaBase64 -assinaturaAlunoBase64').sort({ dataHora: -1 });
    
    const porTurma = {};
    const porMotivo = {};
    
    atrasos.forEach(a => {
      if (!porTurma[a.alunoTurma]) {
        porTurma[a.alunoTurma] = { turma: a.alunoTurma, total: 0, alunos: new Set() };
      }
      porTurma[a.alunoTurma].total++;
      porTurma[a.alunoTurma].alunos.add(a.alunoId.toString());
      
      const motivosArr = (a.motivos && a.motivos.length > 0) ? a.motivos : [a.motivo];
      motivosArr.forEach(m => {
        porMotivo[m] = (porMotivo[m] || 0) + 1;
      });
    });
    
    Object.values(porTurma).forEach(t => {
      t.totalAlunos = t.alunos.size;
      delete t.alunos;
    });
    
    const turmas = await listarTurmasDoAno(req);
    
    res.json({
      success: true,
      filtros: { dataInicio, dataFim, turma, motivo },
      turmasDisponiveis: turmas,
      totalAtrasos: atrasos.length,
      porTurma: Object.values(porTurma).sort((a, b) => b.total - a.total),
      porMotivo: Object.entries(porMotivo).map(([m, c]) => ({
        motivo: m, label: Atraso.getMotivoLabel(m), count: c
      })).sort((a, b) => b.count - a.count),
      atrasos: atrasos.slice(0, 100).map(a => {
        const motivosArr = (a.motivos && a.motivos.length > 0) ? a.motivos : [a.motivo];
        return {
          id: a._id, 
          alunoNome: a.alunoNome, 
          alunoTurma: a.alunoTurma,
          motivo: a.motivo, 
          motivos: motivosArr,
          motivoLabel: Atraso.getMotivosLabels(motivosArr),
          dataHora: a.dataHora, 
          descricao: a.descricao.substring(0, 100),
          registradoPor: a.registradoPorNome,
          createdAt: a.createdAt
        };
      })
    });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

module.exports = router;