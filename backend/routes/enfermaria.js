// routes/enfermaria.js
const express = require('express');
const exigirPerfil = require('../middleware/exigirEquipe');
const router = express.Router();
const jwt = require('jsonwebtoken');
const mongoose = require('mongoose');
const User = require('../models/User');
const anoSvc = require('../services/ano-letivo-service'); // 🆕 ano letivo (configurado pelo admin)
const AtendimentoEnfermaria = require('../models/AtendimentoEnfermaria');
const Notificacao = require('../models/Notificacao');
const { descriptografar } = require('../utils/criptografia');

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

// ============================================
// MASCARAR DADOS SENSÍVEIS
// ============================================
const MASCARA_TEXTO = '🔒 Conteúdo protegido (visível apenas para o profissional responsável)';
const ROLES_MASCARADOS = ['super_admin'];

function mascararParaAdmin(dados, req) {
  if (!req?.userRole || !ROLES_MASCARADOS.includes(req.userRole)) return dados;
  if (Array.isArray(dados)) return dados.map(item => mascararItem(item, req));
  return mascararItem(dados, req);
}

function mascararItem(item, req) {
  if (!item) return item;
  const obj = item.toObject ? item.toObject() : JSON.parse(JSON.stringify(item));
  const adminId = req.userId?.toString();
  const criadorId = (obj.entrada?.registradoPor || obj.registradoPorId || obj.criadoPor)?.toString();
  
  if (criadorId && adminId && criadorId === adminId) {
    obj._mascarado = false;
    obj._criadoPorMim = true;
    return obj;
  }
  
  obj._mascarado = true;
  obj._criadoPorMim = false;
  
  if (obj.entrada) {
    if (obj.entrada.queixa) obj.entrada.queixa = MASCARA_TEXTO;
    if (obj.entrada.observacoes) obj.entrada.observacoes = MASCARA_TEXTO;
  }
  if (obj.queixa) obj.queixa = MASCARA_TEXTO;
  if (obj.saida) {
    if (obj.saida.observacoes) obj.saida.observacoes = MASCARA_TEXTO;
  }
  return obj;
}

function adminPodeModificar(atendimento, req) {
  if (!ROLES_MASCARADOS.includes(req.userRole)) return { permitido: true };
  const adminId = req.userId?.toString();
  const criadorId = atendimento?.entrada?.registradoPor?.toString();
  if (criadorId === adminId) return { permitido: true };
  return {
    permitido: false,
    motivo: 'Você não pode editar/excluir atendimentos criados por outros profissionais.'
  };
}

// ============================================
// FORMATAR TEMPO
// ============================================
function formatarTempoAtendimento(dataEntrada) {
  if (!dataEntrada) return { minutos: 0, texto: '0 min', nivel: 'normal' };
  const agora = new Date();
  const entrada = new Date(dataEntrada);
  const minutosTotal = Math.floor((agora - entrada) / 60000);
  if (minutosTotal < 0) return { minutos: 0, texto: 'agora', nivel: 'normal' };
  if (minutosTotal < 60) {
    return { minutos: minutosTotal, texto: `${minutosTotal} min`, nivel: minutosTotal >= 45 ? 'atencao' : 'normal' };
  }
  if (minutosTotal < 1440) {
    const horas = Math.floor(minutosTotal / 60);
    const mins = minutosTotal % 60;
    const texto = mins > 0 ? `${horas}h ${mins}min` : `${horas}h`;
    return { minutos: minutosTotal, texto, nivel: minutosTotal >= 720 ? 'alerta' : 'atencao' };
  }
  const dias = Math.floor(minutosTotal / 1440);
  const horasRestantes = Math.floor((minutosTotal % 1440) / 60);
  const minsRestantes = minutosTotal % 60;
  let texto = `${dias}d`;
  if (horasRestantes > 0) texto += ` ${horasRestantes}h`;
  if (minsRestantes > 0) texto += ` ${minsRestantes}min`;
  return { minutos: minutosTotal, texto, nivel: 'critico' };
}

// ============================================
// NOTIFICAÇÃO INTERNA
// ============================================
async function criarNotificacaoInterna({ usuarioId, titulo, mensagem, tipo, link, icone, cor, metadata }) {
  const TIPOS_VALIDOS = ['resultado_liberado', 'resultado_editado', 'prova_corrigida', 'sistema', 'cancelamento'];
  const tipoFinal = TIPOS_VALIDOS.includes(tipo) ? tipo : 'sistema';
  const notif = new Notificacao({
    usuarioId, titulo, mensagem,
    tipo: tipoFinal,
    link: link || '/enfermaria.html',
    icone: icone || '⏰',
    cor: cor || '#f59e0b',
    lida: false,
    metadata: metadata || {}
  });
  await notif.save();
  return notif;
}

// ============================================
// PROCESSAR ALERTAS 24H
// ============================================
async function processarAlertas24h() {
  const atendimentos = await AtendimentoEnfermaria.buscarAtendimentosParaAlerta();
  if (atendimentos.length === 0) return { processados: 0, pulados: 0 };
  
  let processados = 0;
  let pulados = 0;
  const agora = new Date();
  const INTERVALO_MINIMO_MS = 24 * 60 * 60 * 1000;
  
  for (const atendimento of atendimentos) {
    const registradoPor = atendimento.entrada?.registradoPor;
    if (!registradoPor) continue;
    
    if (atendimento.ultimoAlerta24h) {
      const diff = agora - new Date(atendimento.ultimoAlerta24h);
      if (diff < INTERVALO_MINIMO_MS) {
        pulados++;
        continue;
      }
    }
    
    const tempo = formatarTempoAtendimento(atendimento.entrada.dataHora);
    const totalAlertas = (atendimento.totalAlertas24h || 0) + 1;
    const nivelLabel = totalAlertas === 1 
      ? '24h' 
      : totalAlertas === 2 
        ? '48h' 
        : totalAlertas === 3 
          ? '72h' 
          : `${totalAlertas * 24}h`;
    
    try {
      await criarNotificacaoInterna({
        usuarioId: registradoPor._id || registradoPor,
        titulo: `⏰ Aluno na Enfermaria há mais de ${nivelLabel}`,
        mensagem: `O aluno ${atendimento.alunoNome} (${atendimento.alunoTurma || '-'}) está na enfermaria desde ${new Date(atendimento.entrada.dataHora).toLocaleString('pt-BR')} — já são ${tempo.texto}. Verifique se o atendimento foi finalizado.`,
        tipo: 'sistema',
        link: `/enfermaria.html?verificar=${atendimento._id}`,
        icone: '⏰',
        cor: '#dc2626',
        metadata: {
          atendimentoId: atendimento._id.toString(),
          alunoId: atendimento.alunoId.toString(),
          alunoNome: atendimento.alunoNome,
          minutosEmAndamento: tempo.minutos,
          tempoTexto: tempo.texto,
          nivelAlerta: nivelLabel
        }
      });
      
      atendimento.ultimoAlerta24h = agora;
      atendimento.totalAlertas24h = totalAlertas;
      await atendimento.save();
      
      processados++;
    } catch (e) {
      console.error(`[ALERTA 24H] Falha para ${atendimento.alunoNome}:`, e.message);
    }
  }
  
  return { processados, pulados };
}

// ============================================
// MIDDLEWARES
// ============================================
const authenticateToken = (req, res, next) => {
  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.split(' ')[1];
  if (!token) return res.status(401).json({ success: false, error: 'Token não fornecido.' });
  jwt.verify(token, process.env.JWT_SECRET, (err, decoded) => {
    if (err) return res.status(403).json({ success: false, error: 'Token inválido.' });
    req.userId = decoded.id;
    req.userRole = decoded.role;
    req.userNome = decoded.nome;
    next();
  });
};

const verificarEnfermaria = (req, res, next) => {
  const allowedRoles = ['enfermaria', 'super_admin', 'admin'];
  if (!allowedRoles.includes(req.userRole)) {
    return res.status(403).json({ success: false, error: 'Acesso permitido apenas para Enfermaria' });
  }
  next();
};

function inicioDoDiaBrasil(dataStr) { return new Date(dataStr + 'T00:00:00.000-03:00'); }
function fimDoDiaBrasil(dataStr) { return new Date(dataStr + 'T23:59:59.999-03:00'); }

// ============================================
// 🆕 ANO LETIVO (habilitado pelo admin em Configurações > Ano Letivo)
// req.anoLetivo = null  -> recurso desabilitado: tudo funciona como antes
// ============================================
const CAMPO_DATA_ANO = 'entrada.dataHora';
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
  const doAno = await AtendimentoEnfermaria.distinct('alunoTurma', filtroAnoReq(req));
  // Turmas criadas no sistema (cadastro) convertidas para o ano escolhido, em QUALQUER ano:
  // 2027 mostra as turmas antigas (101, 201...), 2027 as atuais (201, 301...). Quem ainda não existia vira null e sai.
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

// 🆕 Ano letivo diferente do vigente = SOMENTE CONSULTA (não registra entrada/saída)
function anoSomenteConsulta(req, res) {
  const vigente = Number(req.anoLetivoConfig && req.anoLetivoConfig.anoVigente);
  const selecionado = Number(req.anoLetivo);
  if (req.anoLetivo && vigente && selecionado !== vigente) {
    res.status(403).json({
      success: false,
      error: `O ano letivo ${selecionado} é somente para consulta. Selecione o ano vigente (${vigente}) para registrar atendimentos.`
    });
    return true;
  }
  return false;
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
// HEALTH CHECK
// ============================================
// 🆕 Define req.anoLetivo a partir de ?anoLetivo= (só se o admin habilitou o recurso)
router.use(anoSvc.middleware);

router.get('/health', (req, res) => {
  res.json({ 
    success: true, status: 'online', service: 'Enfermaria',
    versao: '2.1-fuso-br', 
    _debug: {
      hojeBR: getDataHojeBR(),
      timezone: Intl.DateTimeFormat().resolvedOptions().timeZone
    },
    timestamp: new Date().toISOString()
  });
});

// ============================================
// MIGRAÇÃO
// ============================================
router.post('/admin/migrar-alertas-24h', exigirPerfil('admin', 'super_admin'), async (req, res) => {
  try {
    const resultado = await AtendimentoEnfermaria.updateMany(
      { status: 'em_atendimento', alerta24hReconhecido: { $exists: false } },
      { $set: { ultimoAlerta24h: null, alerta24hReconhecido: false, totalAlertas24h: 0 } }
    );
    res.json({ success: true, modified: resultado.modifiedCount });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// ============================================
// TURMAS E ALUNOS
// ============================================
router.get('/turmas', authenticateToken, verificarEnfermaria, async (req, res) => {
  try {
    const turmas = await listarTurmasDoAno(req);
    res.json({ success: true, turmas });
  } catch (error) { res.status(500).json({ success: false, error: error.message }); }
});

router.get('/alunos-por-turma', authenticateToken, verificarEnfermaria, async (req, res) => {
  try {
    const { turma } = req.query;
    if (!turma) return res.status(400).json({ success: false, error: 'Turma é obrigatória' });
    const turmaOrigem = turmaOrigemParaAno(turma, req);
    if (!turmaOrigem) return res.json({ success: true, total: 0, alunos: [] });
    const alunos = await User.find({ role: 'aluno', ativo: true, turma: turmaOrigem })
      .select('nome matricula turma curso fotoPerfil').sort({ nome: 1 });
    res.json({
      success: true, total: alunos.length,
      alunos: alunos.map(a => ({
        id: a._id, nome: a.nome, matricula: a.matricula,
        turma: exibirTurma(a.turma, req), curso: a.curso, fotoPerfil: a.fotoPerfil
      }))
    });
  } catch (error) { res.status(500).json({ success: false, error: error.message }); }
});

router.get('/aluno/:id', authenticateToken, verificarEnfermaria, async (req, res) => {
  try {
    const alunoId = req.params.id;
    const aluno = await User.findOne({ _id: alunoId, ativo: true })
      .select('nome email matricula curso turma fotoPerfil role');
    if (!aluno) return res.status(404).json({ success: false, error: 'Aluno não encontrado' });
    if (aluno.role !== 'aluno') return res.status(400).json({ success: false, error: 'Usuário não é um aluno' });
    
    const emAtendimento = await AtendimentoEnfermaria.alunoEmAtendimento(alunoId);
    const atendimentoAtivo = emAtendimento ? await AtendimentoEnfermaria.getAtendimentoAtivo(alunoId) : null;
    
    res.json({
      success: true,
      aluno: {
        id: aluno._id, nome: aluno.nome, matricula: aluno.matricula,
        turma: exibirTurma(aluno.turma, req), curso: aluno.curso, fotoPerfil: aluno.fotoPerfil || null
      },
      emAtendimento,
      atendimentoAtivo: atendimentoAtivo ? {
        id: atendimentoAtivo._id,
        queixa: atendimentoAtivo.entrada.queixa,
        dataHoraEntrada: atendimentoAtivo.entrada.dataHora,
        status: atendimentoAtivo.status
      } : null
    });
  } catch (error) { res.status(500).json({ success: false, error: error.message }); }
});

// ============================================
// REGISTRAR ENTRADA
// ============================================
router.post('/entrada', authenticateToken, verificarEnfermaria, async (req, res) => {
  try {
    if (anoSomenteConsulta(req, res)) return;
    const { alunoId, queixa, observacoes, dataEntrada } = req.body;
    if (!queixa || queixa.trim() === '') {
      return res.status(400).json({ success: false, error: 'A queixa é obrigatória' });
    }
    
    const aluno = await User.findById(alunoId);
    if (!aluno || aluno.role !== 'aluno') {
      return res.status(404).json({ success: false, error: 'Aluno não encontrado' });
    }
    
    const emAtendimento = await AtendimentoEnfermaria.alunoEmAtendimento(alunoId);
    if (emAtendimento) {
      return res.status(400).json({ success: false, error: 'Aluno já está em atendimento. Finalize o atendimento atual primeiro.' });
    }
    
    const enfermeiro = await User.findById(req.userId).select('nome');
    
    let dataHoraEntrada = new Date();
    if (dataEntrada) {
      const dataParsed = new Date(dataEntrada);
      if (isNaN(dataParsed.getTime())) {
        return res.status(400).json({ success: false, error: 'Data de entrada inválida' });
      }
      if (dataParsed > new Date()) {
        return res.status(400).json({ success: false, error: 'Data de entrada não pode ser no futuro' });
      }
      dataHoraEntrada = dataParsed;
    }
    
    const atendimento = new AtendimentoEnfermaria({
      alunoId: aluno._id,
      alunoNome: aluno.nome,
      alunoMatricula: aluno.matricula,
      anoLetivo: req.anoLetivo || undefined,
      alunoTurma: turmaParaAno(aluno.turma, req) || 'Não informada',
      alunoCurso: aluno.curso || 'Não informado',
      alunoFoto: aluno.fotoPerfil,
      entrada: {
        dataHora: dataHoraEntrada,
        queixa: queixa.trim(),
        observacoes: observacoes || '',
        registradoPor: req.userId,
        registradoPorNome: enfermeiro?.nome || req.userNome || 'Enfermeiro'
      },
      status: 'em_atendimento',
      ultimoAlerta24h: null,
      alerta24hReconhecido: false,
      totalAlertas24h: 0
    });
    
    await atendimento.save();
    
    res.json({
      success: true,
      message: `Atendimento registrado para ${aluno.nome}`,
      atendimento: {
        id: atendimento._id, status: atendimento.status,
        queixa: atendimento.entrada.queixa, dataHora: atendimento.entrada.dataHora
      }
    });
  } catch (error) { res.status(500).json({ success: false, error: error.message }); }
});

// ============================================
// REGISTRAR SAÍDA
// ============================================
router.post('/saida', authenticateToken, verificarEnfermaria, async (req, res) => {
  try {
    if (anoSomenteConsulta(req, res)) return;
    const { 
      alunoId, desfecho, desfechoOutrosTexto, coordenadorPatioNome, 
      observacoes, dataSaida
    } = req.body;
    
    const desfechosValidos = ['retornou_sala', 'encaminhado_gestao', 'liberado_responsavel', 'liberado_coordenador', 'outros'];
    if (!desfechosValidos.includes(desfecho)) {
      return res.status(400).json({ success: false, error: 'Desfecho inválido' });
    }
    
    if (desfecho === 'outros' && (!desfechoOutrosTexto || desfechoOutrosTexto.trim() === '')) {
      return res.status(400).json({ success: false, error: 'Descreva o desfecho no campo "outros"' });
    }
    
    const atendimento = await AtendimentoEnfermaria.findOne({ alunoId, status: 'em_atendimento' });
    if (!atendimento) {
      return res.status(404).json({ success: false, error: 'Nenhum atendimento ativo encontrado' });
    }
    
    let dataHoraSaida = new Date();
    if (dataSaida) {
      const dataParsed = new Date(dataSaida);
      if (isNaN(dataParsed.getTime())) {
        return res.status(400).json({ success: false, error: 'Data de saída inválida' });
      }
      if (dataParsed > new Date()) {
        return res.status(400).json({ success: false, error: 'Data de saída não pode ser no futuro' });
      }
      if (dataParsed < new Date(atendimento.entrada.dataHora)) {
        return res.status(400).json({ 
          success: false, 
          error: 'Data de saída não pode ser anterior à data de entrada' 
        });
      }
      dataHoraSaida = dataParsed;
    }
    
    const enfermeiro = await User.findById(req.userId).select('nome');
    
    atendimento.saida = {
      dataHora: dataHoraSaida,
      desfecho,
      desfechoOutrosTexto: desfecho === 'outros' ? desfechoOutrosTexto : undefined,
      coordenadorPatioNome: desfecho === 'liberado_coordenador' ? coordenadorPatioNome : undefined,
      observacoes: observacoes || '',
      registradoPor: req.userId,
      registradoPorNome: enfermeiro?.nome || req.userNome || 'Enfermeiro'
    };
    atendimento.status = 'finalizado';
    atendimento.alerta24hReconhecido = true;
    atendimento.updatedAt = new Date();
    
    await atendimento.save();
    
    const desfechoTexto = {
      'retornou_sala': 'Retornou para Sala de Aula',
      'encaminhado_gestao': 'Encaminhado para Gestão Geral',
      'liberado_responsavel': 'Liberado com o Responsável',
      'liberado_coordenador': `Liberado com o Coordenador de Pátio${coordenadorPatioNome ? ` (${coordenadorPatioNome})` : ''}`,
      'outros': `Outros: ${desfechoOutrosTexto}`
    }[desfecho];
    
    res.json({
      success: true,
      message: `Atendimento finalizado para ${atendimento.alunoNome}. Desfecho: ${desfechoTexto}`,
      atendimento: {
        id: atendimento._id, 
        status: atendimento.status,
        desfecho: desfechoTexto, 
        dataHoraSaida: atendimento.saida.dataHora
      }
    });
  } catch (error) { res.status(500).json({ success: false, error: error.message }); }
});

// ============================================
// ATENDIMENTOS ATIVOS
// ============================================
router.get('/atendimentos-ativos', authenticateToken, verificarEnfermaria, async (req, res) => {
  try {
    const atendimentos = await AtendimentoEnfermaria.find({ status: 'em_atendimento' })
      .sort({ 'entrada.dataHora': -1 });
    
    const lista = atendimentos.map(a => {
      const tempo = formatarTempoAtendimento(a.entrada.dataHora);
      return {
        id: a._id, alunoId: a.alunoId, alunoNome: a.alunoNome,
        alunoTurma: a.alunoTurma, alunoFoto: a.alunoFoto,
        queixa: a.entrada.queixa,
        dataHoraEntrada: a.entrada.dataHora,
        tempoAtendimento: tempo.minutos,
        tempoTexto: tempo.texto,
        nivelTempo: tempo.nivel,
        alerta24hAtivo: tempo.minutos >= 1440 && !a.alerta24hReconhecido,
        totalAlertas24h: a.totalAlertas24h || 0,
        registradoPor: a.entrada.registradoPor,
        registradoPorNome: a.entrada.registradoPorNome,
        _criadorNome: a.entrada?.registradoPorNome || 'Desconhecido',
        entrada: {
          queixa: a.entrada.queixa, observacoes: a.entrada.observacoes,
          registradoPor: a.entrada.registradoPor
        }
      };
    });
    
    const listaMascarada = mascararParaAdmin(lista, req);
    res.json({ success: true, total: listaMascarada.length, atendimentos: listaMascarada });
  } catch (error) { res.status(500).json({ success: false, error: error.message }); }
});

// ============================================
// LISTAR ATENDIMENTOS
// ============================================
router.get('/listar', authenticateToken, verificarEnfermaria, async (req, res) => {
  try {
    const { turma, status, dataInicio, dataFim, busca, page = 1, limit = 20 } = req.query;
    
    let query = {};
    if (turma && turma.trim() !== '') query.alunoTurma = turma;
    if (status && status !== 'todos') query.status = status;
    
    if (dataInicio || dataFim) {
      query['entrada.dataHora'] = {};
      if (dataInicio) query['entrada.dataHora'].$gte = inicioDoDiaBrasil(dataInicio);
      if (dataFim) query['entrada.dataHora'].$lte = fimDoDiaBrasil(dataFim);
    }
    
    if (busca && busca.trim() !== '') {
      const termo = busca.trim();
      query.$or = [
        { alunoNome: { $regex: termo, $options: 'i' } },
        { alunoMatricula: { $regex: termo, $options: 'i' } }
      ];
    }
    
    const skip = (parseInt(page) - 1) * parseInt(limit);
    
    const [atendimentos, total] = await Promise.all([
      AtendimentoEnfermaria.find(comAno(query, req))
        .sort({ 'entrada.dataHora': -1 })
        .skip(skip)
        .limit(parseInt(limit))
        .lean(),
      AtendimentoEnfermaria.countDocuments(comAno(query, req))
    ]);
    
    const desfechoLabel = {
      'retornou_sala': 'Retornou à Sala',
      'encaminhado_gestao': 'Encaminhado à Gestão',
      'liberado_responsavel': 'Liberado com Responsável',
      'liberado_coordenador': 'Liberado com Coordenador',
      'outros': 'Outros'
    };
    
    const lista = atendimentos.map(a => {
      const tempo = formatarTempoAtendimento(a.entrada?.dataHora);
      return {
        id: a._id, alunoId: a.alunoId, alunoNome: a.alunoNome,
        alunoMatricula: a.alunoMatricula, alunoTurma: a.alunoTurma,
        alunoCurso: a.alunoCurso, alunoFoto: a.alunoFoto,
        status: a.status,
        entrada: {
          dataHora: a.entrada?.dataHora,
          dataHoraFormatada: a.entrada?.dataHora 
            ? new Date(a.entrada.dataHora).toLocaleString('pt-BR') 
            : '-',
          queixa: a.entrada?.queixa || '',
          observacoes: a.entrada?.observacoes || '',
          registradoPor: a.entrada?.registradoPor,
          registradoPorNome: a.entrada?.registradoPorNome || '-'
        },
        saida: a.saida ? {
          dataHora: a.saida.dataHora,
          dataHoraFormatada: new Date(a.saida.dataHora).toLocaleString('pt-BR'),
          desfecho: a.saida.desfecho,
          desfechoTexto: desfechoLabel[a.saida.desfecho] || a.saida.desfecho,
          observacoes: a.saida.observacoes || ''
        } : null,
        tempoAtendimento: tempo.minutos,
        tempoTexto: tempo.texto,
        nivelTempo: tempo.nivel,
        alerta24hAtivo: tempo.minutos >= 1440 && !a.alerta24hReconhecido,
        totalAlertas24h: a.totalAlertas24h || 0,
        createdAt: a.createdAt,
        updatedAt: a.updatedAt,
        _criadorNome: a.entrada?.registradoPorNome || 'Desconhecido',
        entrada_flat: { queixa: a.entrada?.queixa }
      };
    });
    
    const listaMascarada = mascararParaAdmin(lista, req);
    
    res.json({
      success: true, total,
      paginacao: {
        page: parseInt(page), limit: parseInt(limit),
        pages: Math.ceil(total / parseInt(limit)), total
      },
      atendimentos: listaMascarada
    });
  } catch (error) { res.status(500).json({ success: false, error: error.message }); }
});

// ============================================
// BUSCAR ATENDIMENTO POR ID
// ============================================
router.get('/atendimento/:id', authenticateToken, verificarEnfermaria, async (req, res) => {
  try {
    const atendimento = await AtendimentoEnfermaria.findById(req.params.id);
    if (!atendimento) {
      return res.status(404).json({ success: false, error: 'Atendimento não encontrado' });
    }
    
    const tempo = formatarTempoAtendimento(atendimento.entrada.dataHora);
    
    const desfechoTexto = atendimento.saida?.desfecho ? {
      'retornou_sala': 'Retornou para Sala de Aula',
      'encaminhado_gestao': 'Encaminhado para Gestão Geral',
      'liberado_responsavel': 'Liberado com o Responsável',
      'liberado_coordenador': `Liberado com Coordenador${atendimento.saida?.coordenadorPatioNome ? ` (${atendimento.saida.coordenadorPatioNome})` : ''}`,
      'outros': `Outros: ${atendimento.saida?.desfechoOutrosTexto || ''}`
    }[atendimento.saida.desfecho] : null;
    
    const payload = {
      id: atendimento._id, alunoId: atendimento.alunoId,
      alunoNome: atendimento.alunoNome, alunoMatricula: atendimento.alunoMatricula,
      alunoTurma: atendimento.alunoTurma, alunoCurso: atendimento.alunoCurso,
      alunoFoto: atendimento.alunoFoto,
      status: atendimento.status,
      entrada: {
        dataHora: atendimento.entrada.dataHora,
        dataHoraFormatada: new Date(atendimento.entrada.dataHora).toLocaleString('pt-BR'),
        queixa: atendimento.entrada.queixa,
        observacoes: atendimento.entrada.observacoes,
        registradoPor: atendimento.entrada.registradoPor,
        registradoPorNome: atendimento.entrada.registradoPorNome,
        editadoEm: atendimento.entrada.editadoEm,
        editadoPorNome: atendimento.entrada.editadoPorNome
      },
      saida: atendimento.saida ? {
        dataHora: atendimento.saida.dataHora,
        dataHoraFormatada: new Date(atendimento.saida.dataHora).toLocaleString('pt-BR'),
        desfecho: atendimento.saida.desfecho,
        desfechoTexto,
        desfechoOutrosTexto: atendimento.saida.desfechoOutrosTexto,
        coordenadorPatioNome: atendimento.saida.coordenadorPatioNome,
        observacoes: atendimento.saida.observacoes,
        registradoPorNome: atendimento.saida.registradoPorNome
      } : null,
      tempoTexto: tempo.texto,
      tempoMinutos: tempo.minutos,
      nivelTempo: tempo.nivel,
      alerta24hAtivo: tempo.minutos >= 1440 && !atendimento.alerta24hReconhecido,
      totalAlertas24h: atendimento.totalAlertas24h || 0,
      alerta24hReconhecido: atendimento.alerta24hReconhecido || false,
      ultimoAlerta24h: atendimento.ultimoAlerta24h || null,
      createdAt: atendimento.createdAt,
      updatedAt: atendimento.updatedAt
    };
    
    const payloadMascarado = mascararParaAdmin(payload, req);
    res.json({ success: true, atendimento: payloadMascarado });
  } catch (error) { res.status(500).json({ success: false, error: error.message }); }
});

// ============================================
// EDITAR ATENDIMENTO
// ============================================
router.put('/atendimento/:id', authenticateToken, verificarEnfermaria, async (req, res) => {
  try {
    const { 
      queixa, observacoes, dataEntrada, dataSaida, desfecho,
      desfechoOutrosTexto, coordenadorPatioNome, observacoesSaida
    } = req.body;
    
    const atendimento = await AtendimentoEnfermaria.findById(req.params.id);
    if (!atendimento) {
      return res.status(404).json({ success: false, error: 'Atendimento não encontrado' });
    }
    
    const check = adminPodeModificar(atendimento, req);
    if (!check.permitido) {
      return res.status(403).json({ success: false, error: check.motivo, code: 'ADMIN_NAO_CRIADOR' });
    }
    
    if (!queixa || queixa.trim() === '') {
      return res.status(400).json({ success: false, error: 'A queixa é obrigatória' });
    }
    
    const enfermeiro = await User.findById(req.userId).select('nome');
    const agora = new Date();
    
    if (dataEntrada) {
      const dataParsed = new Date(dataEntrada);
      if (isNaN(dataParsed.getTime())) {
        return res.status(400).json({ success: false, error: 'Data de entrada inválida' });
      }
      if (dataParsed > agora) {
        return res.status(400).json({ success: false, error: 'Data de entrada não pode ser no futuro' });
      }
      atendimento.entrada.dataHora = dataParsed;
    }
    
    atendimento.entrada.queixa = queixa.trim();
    atendimento.entrada.observacoes = observacoes || '';
    atendimento.entrada.editadoEm = agora;
    atendimento.entrada.editadoPor = req.userId;
    atendimento.entrada.editadoPorNome = enfermeiro?.nome || req.userNome || 'Enfermeiro';
    
    if (atendimento.status === 'finalizado' && atendimento.saida) {
      if (desfecho) {
        const desfechosValidos = ['retornou_sala', 'encaminhado_gestao', 'liberado_responsavel', 'liberado_coordenador', 'outros'];
        if (!desfechosValidos.includes(desfecho)) {
          return res.status(400).json({ success: false, error: 'Desfecho inválido' });
        }
        atendimento.saida.desfecho = desfecho;
        atendimento.saida.desfechoOutrosTexto = desfecho === 'outros' ? desfechoOutrosTexto : undefined;
        atendimento.saida.coordenadorPatioNome = desfecho === 'liberado_coordenador' ? coordenadorPatioNome : undefined;
      }
      
      if (typeof observacoesSaida === 'string') {
        atendimento.saida.observacoes = observacoesSaida;
      }
      
      if (dataSaida) {
        const dataParsed = new Date(dataSaida);
        if (isNaN(dataParsed.getTime())) {
          return res.status(400).json({ success: false, error: 'Data de saída inválida' });
        }
        if (dataParsed > agora) {
          return res.status(400).json({ success: false, error: 'Data de saída não pode ser no futuro' });
        }
        if (dataParsed < new Date(atendimento.entrada.dataHora)) {
          return res.status(400).json({ success: false, error: 'Data de saída anterior à entrada' });
        }
        atendimento.saida.dataHora = dataParsed;
      }
      
      atendimento.saida.editadoEm = agora;
      atendimento.saida.editadoPor = req.userId;
      atendimento.saida.editadoPorNome = enfermeiro?.nome || req.userNome || 'Enfermeiro';
    }
    
    atendimento.updatedAt = agora;
    await atendimento.save();
    
    res.json({
      success: true,
      message: 'Atendimento atualizado com sucesso',
      atendimento: {
        id: atendimento._id,
        queixa: atendimento.entrada.queixa,
        observacoes: atendimento.entrada.observacoes,
        dataHora: atendimento.entrada.dataHora,
        editadoEm: atendimento.entrada.editadoEm,
        saida: atendimento.saida ? {
          dataHora: atendimento.saida.dataHora,
          desfecho: atendimento.saida.desfecho,
          observacoes: atendimento.saida.observacoes
        } : null
      }
    });
  } catch (error) { res.status(500).json({ success: false, error: error.message }); }
});

// ============================================
// EXCLUIR ATENDIMENTO
// ============================================
router.delete('/atendimento/:id', authenticateToken, verificarEnfermaria, async (req, res) => {
  try {
    const atendimento = await AtendimentoEnfermaria.findById(req.params.id);
    if (!atendimento) {
      return res.status(404).json({ success: false, error: 'Atendimento não encontrado' });
    }
    
    const check = adminPodeModificar(atendimento, req);
    if (!check.permitido) {
      return res.status(403).json({ success: false, error: check.motivo, code: 'ADMIN_NAO_CRIADOR' });
    }
    
    await AtendimentoEnfermaria.findByIdAndDelete(req.params.id);
    res.json({ success: true, message: `Atendimento de ${atendimento.alunoNome} excluído com sucesso` });
  } catch (error) { res.status(500).json({ success: false, error: error.message }); }
});

// ============================================
// 🆕 DASHBOARD (CORRIGIDO — FUSO BRT)
// ============================================
router.get('/dashboard', authenticateToken, verificarEnfermaria, async (req, res) => {
  try {
    const refStr = dataReferenciaDashboard(req); // 🆕 ano letivo
    const filtroAno = filtroAnoReq(req);
    // 🆕 Datas em BRT
    const hojeStr = refStr;
    const inicioSemanaStr = getInicioSemanaBR(refStr);
    const inicioMesStr = getInicioMesBR(refStr);

    const inicioHojeDate = inicioDoDiaBrasil(hojeStr);
    const fimHojeDate = fimDoDiaBrasil(hojeStr);
    const inicioSemanaDate = inicioDoDiaBrasil(inicioSemanaStr);
    const inicioMesDate = inicioDoDiaBrasil(inicioMesStr);

    const atendimentosHoje = await AtendimentoEnfermaria.countDocuments({ ...filtroAno,
      'entrada.dataHora': { $gte: inicioHojeDate, $lte: fimHojeDate }
    });
    
    const atendimentosSemana = await AtendimentoEnfermaria.countDocuments({ ...filtroAno, 'entrada.dataHora': { $gte: inicioSemanaDate, $lte: fimDoDiaBrasil(refStr) } });
    const atendimentosMes = await AtendimentoEnfermaria.countDocuments({ ...filtroAno, 'entrada.dataHora': { $gte: inicioMesDate, $lte: fimDoDiaBrasil(refStr) } });
    const totalAtendimentos = await AtendimentoEnfermaria.countDocuments(filtroAno);
    
    const ultimos30Dias = new Date(fimDoDiaBrasil(refStr).getTime() - 30 * 24 * 60 * 60 * 1000);
    
    const limite24h = new Date(Date.now() - 24 * 60 * 60 * 1000);
    const atendimentosAntigos = await AtendimentoEnfermaria.countDocuments({
      status: 'em_atendimento',
      $or: [{ alerta24hReconhecido: false }, { alerta24hReconhecido: { $exists: false } }],
      'entrada.dataHora': { $lte: limite24h }
    });
    
    const desfechos = await AtendimentoEnfermaria.aggregate([
      { $match: { ...filtroAno, 'saida.desfecho': { $exists: true }, 'entrada.dataHora': { $gte: ultimos30Dias, $lte: fimDoDiaBrasil(refStr) } } },
      { $group: { _id: '$saida.desfecho', count: { $sum: 1 } } },
      { $sort: { count: -1 } }
    ]);
    
    // 🆕 Últimos 7 dias em BRT
    const ultimos7Dias = [];
    for (let i = 6; i >= 0; i--) {
      const dataStr = getDataNDiasBR(i, refStr);
      const count = await AtendimentoEnfermaria.countDocuments({ ...filtroAno,
        'entrada.dataHora': {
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
        atendimentos: count
      });
    }
    
    const porTurma = await AtendimentoEnfermaria.aggregate([
      { $match: { ...filtroAno, 'entrada.dataHora': { $gte: ultimos30Dias, $lte: fimDoDiaBrasil(refStr) } } },
      { $group: { _id: '$alunoTurma', count: { $sum: 1 } } },
      { $sort: { count: -1 } }, { $limit: 5 }
    ]);
    
    const queixasRaw = await AtendimentoEnfermaria.aggregate([
      { $match: { ...filtroAno, 'entrada.dataHora': { $gte: ultimos30Dias, $lte: fimDoDiaBrasil(refStr) } } },
      { $group: { _id: '$entrada.queixa', count: { $sum: 1 } } },
      { $sort: { count: -1 } }, 
      { $limit: 20 }
    ]);
    
    const queixasMap = new Map();
    queixasRaw.forEach(q => {
      let texto = q._id;
      try { texto = descriptografar(q._id); } catch (e) {}
      const textoChave = (texto || '').substring(0, 50).trim();
      if (queixasMap.has(textoChave)) {
        queixasMap.set(textoChave, queixasMap.get(textoChave) + q.count);
      } else {
        queixasMap.set(textoChave, q.count);
      }
    });
    
    const queixasOrdenadas = Array.from(queixasMap.entries())
      .map(([queixa, count]) => ({ queixa, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 5);
    
    const queixasParaEnviar = ROLES_MASCARADOS.includes(req.userRole)
      ? queixasOrdenadas.map(q => ({ queixa: '🔒 Conteúdo protegido', count: q.count }))
      : queixasOrdenadas;
    
    const porHora = await AtendimentoEnfermaria.aggregate([
      { $match: { ...filtroAno, 'entrada.dataHora': { $gte: ultimos30Dias, $lte: fimDoDiaBrasil(refStr) } } },
      { $group: { _id: { $hour: '$entrada.dataHora' }, count: { $sum: 1 } } },
      { $sort: { _id: 1 } }
    ]);
    
    const horasDistribuicao = Array(24).fill(0);
    porHora.forEach(h => { horasDistribuicao[h._id] = h.count; });
    
    const tempoMedio = await AtendimentoEnfermaria.aggregate([
      { $match: { ...filtroAno, 'saida.dataHora': { $exists: true } } },
      { $project: { tempo: { $subtract: ['$saida.dataHora', '$entrada.dataHora'] } } },
      { $group: { _id: null, media: { $avg: '$tempo' } } }
    ]);
    
    const mediaMinutos = tempoMedio.length > 0 ? Math.round(tempoMedio[0].media / 60000) : 0;
    
    res.json({
      success: true,
      _debug: {
        hojeBR: hojeStr,
        inicioSemanaBR: inicioSemanaStr,
        inicioMesBR: inicioMesStr,
        timezone: Intl.DateTimeFormat().resolvedOptions().timeZone
      },
      periodo: {
        hoje: hojeStr,
        inicioSemana: inicioSemanaStr,
        inicioMes: inicioMesStr
      },
      metricas: {
        hoje: atendimentosHoje, semana: atendimentosSemana,
        mes: atendimentosMes, total: totalAtendimentos,
        tempoMedioMinutos: mediaMinutos, atendimentosAntigos
      },
      desfechos: desfechos.map(d => ({
        tipo: d._id,
        label: {
          'retornou_sala': 'Retornou à Sala',
          'encaminhado_gestao': 'Encaminhado à Gestão',
          'liberado_responsavel': 'Liberado com Responsável',
          'liberado_coordenador': 'Liberado com Coordenador',
          'outros': 'Outros'
        }[d._id] || d._id,
        count: d.count
      })),
      tendencias: {
        ultimos7Dias,
        porTurma: porTurma.map(t => ({ turma: t._id || 'Sem turma', count: t.count })),
        queixasComuns: queixasParaEnviar,
        distribuicaoHoraria: horasDistribuicao
      }
    });
  } catch (error) {
    console.error('[GET /dashboard] Erro:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

// ============================================
// ATENDIMENTOS COM +24H
// ============================================
router.get('/atendimentos-antigos', authenticateToken, verificarEnfermaria, async (req, res) => {
  try {
    const agora = new Date();
    const limite24h = new Date(agora.getTime() - 24 * 60 * 60 * 1000);
    
    const atendimentos = await AtendimentoEnfermaria.find({
      status: 'em_atendimento',
      $or: [
        { alerta24hReconhecido: false },
        { alerta24hReconhecido: { $exists: false } }
      ],
      'entrada.dataHora': { $lte: limite24h }
    }).sort({ 'entrada.dataHora': 1 });
    
    const lista = atendimentos.map(a => {
      const tempo = formatarTempoAtendimento(a.entrada.dataHora);
      return {
        id: a._id,
        alunoId: a.alunoId,
        alunoNome: a.alunoNome,
        alunoMatricula: a.alunoMatricula,
        alunoTurma: a.alunoTurma,
        alunoFoto: a.alunoFoto,
        queixa: a.entrada.queixa,
        dataHoraEntrada: a.entrada.dataHora,
        tempoTexto: tempo.texto,
        minutosEmAndamento: tempo.minutos,
        nivelAlerta: tempo.nivel,
        registradoPorNome: a.entrada.registradoPorNome,
        registradoPor: a.entrada.registradoPor,
        ultimoAlerta24h: a.ultimoAlerta24h,
        totalAlertas24h: a.totalAlertas24h || 0,
        alerta24hReconhecido: a.alerta24hReconhecido || false,
        _criadorNome: a.entrada?.registradoPorNome || 'Desconhecido',
        entrada: {
          queixa: a.entrada.queixa,
          observacoes: a.entrada.observacoes,
          registradoPor: a.entrada.registradoPor
        }
      };
    });
    
    const listaMascarada = mascararParaAdmin(lista, req);
    
    res.json({ success: true, total: listaMascarada.length, atendimentos: listaMascarada });
  } catch (error) { res.status(500).json({ success: false, error: error.message }); }
});

// ============================================
// VERIFICAR ATENDIMENTO +24H
// ============================================
router.post('/atendimento/:id/verificar-24h', authenticateToken, verificarEnfermaria, async (req, res) => {
  try {
    const { acao, desfecho, desfechoOutrosTexto, coordenadorPatioNome, observacoes } = req.body;
    const atendimentoId = req.params.id;
    
    if (!['ja_encerrou', 'manter_aberto'].includes(acao)) {
      return res.status(400).json({ success: false, error: 'Ação inválida' });
    }
    
    const atendimento = await AtendimentoEnfermaria.findById(atendimentoId);
    if (!atendimento) return res.status(404).json({ success: false, error: 'Atendimento não encontrado' });
    if (atendimento.status !== 'em_atendimento') {
      return res.status(400).json({ success: false, error: 'Atendimento não está em andamento' });
    }
    
    const check = adminPodeModificar(atendimento, req);
    if (!check.permitido) {
      return res.status(403).json({ success: false, error: check.motivo, code: 'ADMIN_NAO_CRIADOR' });
    }
    
    const enfermeiro = await User.findById(req.userId).select('nome');
    const nomeResponsavel = enfermeiro?.nome || req.userNome || 'Enfermaria';
    
    if (acao === 'ja_encerrou') {
      const desfechosValidos = ['retornou_sala', 'encaminhado_gestao', 'liberado_responsavel', 'liberado_coordenador', 'outros'];
      const desfechoFinal = desfechosValidos.includes(desfecho) ? desfecho : 'outros';
      
      atendimento.saida = {
        dataHora: new Date(),
        desfecho: desfechoFinal,
        desfechoOutrosTexto: desfechoFinal === 'outros' 
          ? (desfechoOutrosTexto || `Encerrado após verificação de atendimento antigo (>24h) por ${nomeResponsavel}`) 
          : undefined,
        coordenadorPatioNome: desfechoFinal === 'liberado_coordenador' 
          ? (coordenadorPatioNome || nomeResponsavel) 
          : undefined,
        observacoes: observacoes || `Verificado e encerrado por ${nomeResponsavel} em ${new Date().toLocaleString('pt-BR')}`,
        registradoPor: req.userId, registradoPorNome: nomeResponsavel
      };
      atendimento.status = 'finalizado';
      atendimento.alerta24hReconhecido = true;
      atendimento.updatedAt = new Date();
      await atendimento.save();
      
      return res.json({
        success: true, message: 'Atendimento encerrado com sucesso!',
        atendimento: {
          id: atendimento._id, status: 'finalizado',
          desfecho: desfechoFinal, dataHoraSaida: atendimento.saida.dataHora
        }
      });
    }
    
    const proximoAlerta = new Date(Date.now() + 20 * 60 * 1000);
    atendimento.ultimoAlerta24h = proximoAlerta;
    atendimento.updatedAt = new Date();
    await atendimento.save();
    
    res.json({
      success: true,
      message: 'Atendimento mantido aberto. Você será lembrado novamente em 20 minutos.',
      proximoAlerta,
      atendimento: { id: atendimento._id, status: 'em_atendimento', proximoAlerta }
    });
  } catch (error) { res.status(500).json({ success: false, error: error.message }); }
});

// ============================================
// PROCESSAR ALERTAS MANUALMENTE
// ============================================
router.post('/processar-alertas-24h', exigirPerfil('admin', 'super_admin'), async (req, res) => {
  try {
    const resultado = await processarAlertas24h();
    res.json({ success: true, ...resultado });
  } catch (error) { res.status(500).json({ success: false, error: error.message }); }
});

// ============================================
// RELATÓRIOS
// ============================================
router.get('/relatorio/aluno/:alunoId', authenticateToken, verificarEnfermaria, async (req, res) => {
  try {
    const { alunoId } = req.params;
    const { dataInicio, dataFim } = req.query;
    
    let query = { alunoId };
    if (dataInicio || dataFim) {
      query['entrada.dataHora'] = {};
      if (dataInicio) query['entrada.dataHora'].$gte = inicioDoDiaBrasil(dataInicio);
      if (dataFim) query['entrada.dataHora'].$lte = fimDoDiaBrasil(dataFim);
    }
    
    const atendimentos = await AtendimentoEnfermaria.find(comAno(query, req)).sort({ 'entrada.dataHora': -1 });
    const desfechosCount = {};
    const queixasComuns = {};
    
    atendimentos.forEach(a => {
      const desfecho = a.saida?.desfecho || 'em_andamento';
      desfechosCount[desfecho] = (desfechosCount[desfecho] || 0) + 1;
      const palavras = (a.entrada.queixa || '').toLowerCase().split(/\s+/);
      palavras.forEach(p => { if (p.length > 3) queixasComuns[p] = (queixasComuns[p] || 0) + 1; });
    });
    
    const aluno = await User.findById(alunoId).select('nome matricula turma curso');
    
    res.json({
      success: true,
      aluno: { id: aluno._id, nome: aluno.nome, matricula: aluno.matricula, turma: exibirTurma(aluno.turma, req), curso: aluno.curso },
      periodo: { dataInicio, dataFim },
      estatisticas: {
        totalAtendimentos: atendimentos.length,
        desfechos: desfechosCount,
        principaisQueixas: Object.entries(queixasComuns).sort((a, b) => b[1] - a[1]).slice(0, 10)
          .map(([palavra, count]) => ({ palavra, count }))
      },
      atendimentos: atendimentos.map(a => ({
        id: a._id,
        dataEntrada: a.entrada.dataHora,
        queixa: a.entrada.queixa,
        observacoesEntrada: a.entrada.observacoes,
        registradoPor: a.entrada.registradoPorNome,
        dataSaida: a.saida?.dataHora || null,
        desfecho: a.saida?.desfecho || 'em_atendimento',
        desfechoTexto: a.saida?.desfecho ? {
          'retornou_sala': 'Retornou para Sala de Aula',
          'encaminhado_gestao': 'Encaminhado para Gestão Geral',
          'liberado_responsavel': 'Liberado com o Responsável',
          'liberado_coordenador': `Liberado com Coordenador${a.saida?.coordenadorPatioNome ? ` (${a.saida.coordenadorPatioNome})` : ''}`,
          'outros': `Outros: ${a.saida?.desfechoOutrosTexto}`
        }[a.saida.desfecho] : 'Em atendimento',
        observacoesSaida: a.saida?.observacoes || '',
        registradoPorSaida: a.saida?.registradoPorNome || null
      }))
    });
  } catch (error) { res.status(500).json({ success: false, error: error.message }); }
});

router.get('/relatorio/turma/:turma', authenticateToken, verificarEnfermaria, async (req, res) => {
  try {
    const { turma } = req.params;
    const { dataInicio, dataFim } = req.query;
    
    let query = { alunoTurma: turma };
    if (dataInicio || dataFim) {
      query['entrada.dataHora'] = {};
      if (dataInicio) query['entrada.dataHora'].$gte = inicioDoDiaBrasil(dataInicio);
      if (dataFim) query['entrada.dataHora'].$lte = fimDoDiaBrasil(dataFim);
    }
    
    const atendimentos = await AtendimentoEnfermaria.find(comAno(query, req)).sort({ 'entrada.dataHora': -1 });
    const porAluno = {};
    
    atendimentos.forEach(a => {
      if (!porAluno[a.alunoId]) {
        porAluno[a.alunoId] = { 
          alunoId: a.alunoId, alunoNome: a.alunoNome,
          alunoMatricula: a.alunoMatricula, total: 0, desfechos: {} 
        };
      }
      porAluno[a.alunoId].total++;
      const desfecho = a.saida?.desfecho || 'em_andamento';
      porAluno[a.alunoId].desfechos[desfecho] = (porAluno[a.alunoId].desfechos[desfecho] || 0) + 1;
    });
    
    const desfechosCount = {};
    atendimentos.forEach(a => {
      const desfecho = a.saida?.desfecho || 'em_andamento';
      desfechosCount[desfecho] = (desfechosCount[desfecho] || 0) + 1;
    });
    
    res.json({
      success: true, turma,
      periodo: { dataInicio, dataFim },
      estatisticas: {
        totalAtendimentos: atendimentos.length,
        totalAlunosAtendidos: Object.keys(porAluno).length,
        desfechos: desfechosCount
      },
      porAluno: Object.values(porAluno).sort((a, b) => b.total - a.total),
      ultimosAtendimentos: atendimentos.slice(0, 50).map(a => ({
        id: a._id, alunoNome: a.alunoNome,
        dataEntrada: a.entrada.dataHora,
        queixa: a.entrada.queixa,
        desfecho: a.saida?.desfecho || 'em_atendimento'
      }))
    });
  } catch (error) { res.status(500).json({ success: false, error: error.message }); }
});

router.get('/relatorio/geral', authenticateToken, verificarEnfermaria, async (req, res) => {
  try {
    const { dataInicio, dataFim, turma } = req.query;
    
    let query = {};
    if (dataInicio || dataFim) {
      query['entrada.dataHora'] = {};
      if (dataInicio) query['entrada.dataHora'].$gte = inicioDoDiaBrasil(dataInicio);
      if (dataFim) query['entrada.dataHora'].$lte = fimDoDiaBrasil(dataFim);
    }
    if (turma) query.alunoTurma = turma;
    
    const atendimentos = await AtendimentoEnfermaria.find(comAno(query, req)).sort({ 'entrada.dataHora': -1 });
    const porTurma = {};
    
    atendimentos.forEach(a => {
      if (!porTurma[a.alunoTurma]) {
        porTurma[a.alunoTurma] = { turma: a.alunoTurma, total: 0, alunos: new Set(), desfechos: {} };
      }
      porTurma[a.alunoTurma].total++;
      porTurma[a.alunoTurma].alunos.add(a.alunoId.toString());
      const desfecho = a.saida?.desfecho || 'em_andamento';
      porTurma[a.alunoTurma].desfechos[desfecho] = (porTurma[a.alunoTurma].desfechos[desfecho] || 0) + 1;
    });
    
    Object.values(porTurma).forEach(t => { t.totalAlunos = t.alunos.size; delete t.alunos; });
    
    const turmas = await listarTurmasDoAno(req);
    
    res.json({
      success: true,
      filtros: { dataInicio, dataFim, turma },
      turmasDisponiveis: turmas.filter(t => t && t !== 'Não informada'),
      totalAtendimentos: atendimentos.length,
      porTurma: Object.values(porTurma).sort((a, b) => b.total - a.total),
      ultimosAtendimentos: atendimentos.slice(0, 30).map(a => ({
        id: a._id, alunoNome: a.alunoNome, alunoTurma: a.alunoTurma,
        dataEntrada: a.entrada.dataHora,
        queixa: a.entrada.queixa.substring(0, 50),
        status: a.status
      }))
    });
  } catch (error) { res.status(500).json({ success: false, error: error.message }); }
});

// ============================================
// SCHEDULER
// ============================================
let schedulerInterval = null;

function iniciarSchedulerAlertas24h() {
  if (schedulerInterval) clearInterval(schedulerInterval);
  setTimeout(async () => { await require('../services/tenant').porEscola(processarAlertas24h); }, 30000);
  schedulerInterval = setInterval(async () => { await require('../services/tenant').porEscola(processarAlertas24h); }, 5 * 60 * 1000);
  console.log('⏰ [SCHEDULER ENF] Agendador iniciado');
}

iniciarSchedulerAlertas24h();

router.pararScheduler = () => {
  if (schedulerInterval) {
    clearInterval(schedulerInterval);
    schedulerInterval = null;
  }
};

module.exports = router;