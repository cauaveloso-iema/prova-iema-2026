// routes/visitas-publico.js
const express = require('express');
const router = express.Router();
const mongoose = require('mongoose');
const axios = require('axios');
const fs = require('fs');
const path = require('path');
const QRCode = require('qrcode');

const User = require('../models/User');
const Turma = require('../models/Turma');
const TermoVisita = require('../models/TermoVisita');
const ConfiguracaoVisita = require('../models/ConfiguracaoVisita');
const NotificacaoVisita = require('../models/NotificacaoVisita');
const ConsentimentoLGPD = require('../models/ConsentimentoLGPD');

const { encrypt, decrypt, hash, mascararCPF } = require('../utils/crypto-utils');

// ============================================
// 🔥 UTILITÁRIOS
// ============================================
const normalizarId = (id) => {
  if (!id) return '';
  if (typeof id === 'string') return id.trim();
  if (id._id) return id._id.toString().trim();
  if (id.toString) return id.toString().trim();
  return '';
};

const paraObjectId = (id) => {
  if (!id) return null;
  try {
    const str = id.toString().trim();
    if (mongoose.Types.ObjectId.isValid(str)) {
      return new mongoose.Types.ObjectId(str);
    }
  } catch (e) {
    return null;
  }
  return null;
};

// ============================================
// 🎯 LOCALIZA O RESPONSÁVEL-ALVO DENTRO DO TERMO
//   Estratégia (em ordem):
//   1. Por alunoId (se informado)
//   2. Por responsável pendente (sem nome ou status pendente)
//   3. Por responsável já autenticado cujo alunoId bate
//   4. Fallback: índice 0
// ============================================
function localizarResponsavelIndex(termo, alunoId = null, { exigirPendente = true } = {}) {
  if (!termo || !Array.isArray(termo.responsaveis) || termo.responsaveis.length === 0) {
    return -1;
  }

  const alunoIdNorm = normalizarId(alunoId);

  // 1) Pelo alunoId exato
  if (alunoIdNorm) {
    const idx = termo.responsaveis.findIndex(
      r => normalizarId(r.alunoId) === alunoIdNorm
    );
    if (idx !== -1) return idx;
  }

  // 2) Primeiro pendente
  const idxPendente = termo.responsaveis.findIndex(
    r => !r.status || r.status === 'pendente' || (!r.nome && r.status !== 'autorizado' && r.status !== 'recusado')
  );
  if (idxPendente !== -1) return idxPendente;

  // 3) Se não exigir pendente, cai no primeiro
  if (!exigirPendente) return 0;

  // 4) Fallback (não deveria chegar aqui em fluxo normal)
  return 0;
}

// ============================================
// 🔔 NOTIFICAR: PROFESSOR + CRIADOR
// ============================================
async function notificarTermoCompleto(termo) {
  try {
    const totalResponsaveis = (termo.responsaveis || []).length;
    const totalAutorizados = (termo.responsaveis || []).filter(r => r.status === 'autorizado').length;
    const totalAlunos = (termo.alunos || []).length;

    if (totalResponsaveis === 0) {
      return { notificado: false, motivo: 'Termo sem responsáveis' };
    }
    if (totalAutorizados < totalResponsaveis) {
      console.log(`⏳ Termo ${termo.codigo}: ${totalAutorizados}/${totalResponsaveis} assinaturas — aguardando`);
      return { notificado: false, motivo: 'Ainda faltam assinaturas' };
    }

    const destinatariosSet = new Set();

    if (termo.criadoPor) destinatariosSet.add(normalizarId(termo.criadoPor));

    (termo.professores || []).forEach(p => {
      const pid = normalizarId(p.professorId) || normalizarId(p._id);
      if (pid) destinatariosSet.add(pid);
    });

    const destinatarios = Array.from(destinatariosSet).filter(Boolean);

    if (destinatarios.length === 0) {
      console.warn(`⚠️ Termo ${termo.codigo} sem destinatários válidos`);
      return { notificado: false, motivo: 'Sem destinatários' };
    }

    console.log(`🎉 Termo ${termo.codigo} 100% autorizado — notificando ${destinatarios.length} destinatário(s)`);

    const titulo = '✅ Termo Totalmente Autorizado';
    const mensagem = `Todas as ${totalResponsaveis} assinatura(s) foram coletadas. ` +
                     `${totalAlunos} aluno(s) confirmado(s) para "${termo.atividade}" (${termo.codigo}).`;

    const notificacoesCriadas = [];
    for (const usuarioId of destinatarios) {
      try {
        const notificacao = new NotificacaoVisita({
          usuarioId,
          tipo: 'autorizacao',
          titulo,
          mensagem,
          termoId: termo._id
        });
        await notificacao.save();
        notificacoesCriadas.push(usuarioId);
      } catch (err) {
        console.warn(`⚠️ Erro ao salvar NotificacaoVisita para ${usuarioId}:`, err.message);
      }
    }

    const pushesEnviados = [];
    try {
      const OneSignalService = require('../services/onesignal-service');
      const oneSignal = new OneSignalService();

      const dadosPush = {
        tipo: 'visita_autorizada_completa',
        termoId: termo._id.toString(),
        codigo: termo.codigo,
        totalAlunos,
        totalResponsaveis
      };

      for (const usuarioId of destinatarios) {
        try {
          const ok = await oneSignal.enviarPush(usuarioId, titulo, mensagem, dadosPush);
          if (ok) {
            pushesEnviados.push(usuarioId);
            console.log(`📱 Push enviado para ${usuarioId}`);
          }
        } catch (pushErr) {
          console.warn(`⚠️ Erro no push para ${usuarioId}:`, pushErr.message);
        }
      }
    } catch (serviceErr) {
      console.warn('⚠️ OneSignalService indisponível:', serviceErr.message);
    }

    return {
      notificado: notificacoesCriadas.length > 0 || pushesEnviados.length > 0,
      destinatarios,
      notificacoesCriadas: notificacoesCriadas.length,
      pushesEnviados: pushesEnviados.length
    };
  } catch (error) {
    console.error('❌ Erro em notificarTermoCompleto:', error.message);
    return { notificado: false, erro: error.message };
  }
}

// ============================================
// 🔥 ASSINATURA PADRÃO DO GESTOR
// ============================================
let ASSINATURA_GESTOR_PADRAO_BASE64 = '';
try {
  const caminhoIcone = path.join(__dirname, '..', '..', 'frontend', 'icons', 'assinatura_gpeda.ico');
  
  if (fs.existsSync(caminhoIcone)) {
    const buffer = fs.readFileSync(caminhoIcone);
    ASSINATURA_GESTOR_PADRAO_BASE64 = `data:image/x-icon;base64,${buffer.toString('base64')}`;
    console.log('✅ Assinatura padrão do gestor carregada');
  } else {
    const caminhoAlternativo = path.join(__dirname, '..', 'frontend', 'icons', 'assinatura_gpeda.ico');
    if (fs.existsSync(caminhoAlternativo)) {
      const buffer = fs.readFileSync(caminhoAlternativo);
      ASSINATURA_GESTOR_PADRAO_BASE64 = `data:image/x-icon;base64,${buffer.toString('base64')}`;
      console.log('✅ Assinatura padrão do gestor carregada (alt)');
    } else {
      console.warn('⚠️ Assinatura padrão do gestor não encontrada');
    }
  }
} catch (err) {
  console.warn('⚠️ Erro ao carregar assinatura padrão:', err.message);
}

// ============================================
// RATE LIMITING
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
// HEALTH
// ============================================
router.get('/health', (req, res) => {
  res.json({ success: true, status: 'online', service: 'Visitas - Publico' });
});

// ============================================
// STATUS
// ============================================
router.get('/status', async (req, res) => {
  try {
    const config = await ConfiguracaoVisita.getConfig();
    const agora = new Date();
    let dentroDoPrazo = true;
    
    if (config.dataAbertura && config.dataFechamento) {
      dentroDoPrazo = agora >= config.dataAbertura && agora <= config.dataFechamento;
    }
    
    res.json({
      success: true,
      status: {
        visitasAbertas: config.visitasAbertas && dentroDoPrazo,
        avisoPublico: config.avisoPublico || ''
      }
    });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// ============================================
// BUSCAR TURMAS
// ============================================
router.get('/turmas', async (req, res) => {
  try {
    const config = await ConfiguracaoVisita.getConfig();
    
    if (!config.visitasAbertas && req.query.contexto !== 'biometria') {
      return res.json({
        success: true,
        visitasAbertas: false,
        mensagem: 'As autorizações ainda não foram abertas.',
        turmas: []
      });
    }
    
    const turmas = await User.distinct('turma', {
      role: 'aluno',
      ativo: true,
      turma: { $nin: [null, '', 'Não informada'] }
    });
    
    let turmasDaCollection = [];
    try {
      const turmasColl = await Turma.find({ ativa: true }).select('nome').lean();
      turmasDaCollection = turmasColl.map(t => t.nome).filter(Boolean);
    } catch (e) {
      console.warn('⚠️ Erro ao buscar da collection Turma:', e.message);
    }
    
    const todasTurmas = [...new Set([...turmas, ...turmasDaCollection])].sort();
    
    res.json({
      success: true,
      visitasAbertas: true,
      turmas: todasTurmas.map(nome => ({
        id: nome,
        nome: nome,
        disciplina: '',
        codigo: ''
      })),
      total: todasTurmas.length
    });
  } catch (error) {
    console.error('❌ Erro ao buscar turmas:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

// ============================================
// BUSCAR CURSOS
// ============================================
router.get('/cursos', async (req, res) => {
  try {
    const config = await ConfiguracaoVisita.getConfig();
    
    if (!config.visitasAbertas && req.query.contexto !== 'biometria') {
      return res.json({ success: true, visitasAbertas: false, cursos: [] });
    }
    
    const cursos = await User.distinct('curso', {
      role: 'aluno',
      ativo: true,
      curso: { $nin: [null, '', 'Não informado'] }
    });
    
    res.json({ 
      success: true, 
      visitasAbertas: true, 
      cursos: cursos.sort() 
    });
  } catch (error) {
    console.error('❌ Erro ao buscar cursos:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

// ============================================
// BUSCAR ALUNOS
// ============================================
router.get('/alunos', async (req, res) => {
  try {
    const { turma, curso, nome } = req.query;
    
    // ✅ Exige pelo menos um filtro (evita dump de todos)
    if (!turma && !curso && !nome) {
      return res.json({
        success: true,
        alunos: [],
        total: 0,
        mensagem: 'Informe turma, curso ou nome para buscar alunos'
      });
    }
    
    let query = { role: 'aluno', ativo: true };
    
    if (turma && turma.trim() !== '') query.turma = turma;
    if (curso && curso.trim() !== '') query.curso = curso;
    if (nome && nome.trim() !== '') {
      query.nome = { $regex: nome.trim(), $options: 'i' };
    }
    
    const alunos = await User.find(query)
      .select('nome matricula turma curso')
      .sort({ nome: 1 })
      .limit(50)            // ✅ reduzido de 100 para 50
      .lean();
    
    res.json({
      success: true,
      alunos: alunos.map(a => ({
        id: a._id,
        nome: a.nome,
        matricula: a.matricula || '',
        turma: a.turma || '',
        curso: a.curso || '',
        origem: 'Matrícula'
      })),
      total: alunos.length
    });
  } catch (error) {
    console.error('❌ Erro ao buscar alunos:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

// ============================================
// BUSCAR TERMOS DO ALUNO
// ============================================
router.get('/termos/:alunoId', async (req, res) => {
  try {
    const { alunoId } = req.params;
    
    if (!alunoId) {
      return res.status(400).json({ success: false, error: 'alunoId é obrigatório' });
    }
    
    const objectIdAluno = paraObjectId(alunoId);
    
    const queryBusca = objectIdAluno
      ? {
          $or: [
            { 'alunos.alunoId': objectIdAluno },
            { 'alunos.alunoId': alunoId },
            { 'alunos._id': objectIdAluno }
          ],
          ativo: true
        }
      : {
          $or: [
            { 'alunos.alunoId': alunoId },
            { 'alunos._id': alunoId }
          ],
          ativo: true
        };
    
    const termos = await TermoVisita.find(queryBusca)
      .select('codigo atividade professores periodo horario local dataVisita alunos status responsaveis createdAt')
      .sort({ createdAt: -1 })
      .lean();
    
    const termosFormatados = termos.map(t => {
      const responsavelDoAluno = (t.responsaveis || []).find(r => {
        const rId = normalizarId(r.alunoId);
        const aId = normalizarId(alunoId);
        return rId && aId && rId === aId;
      });
      
      let statusResponsavel = responsavelDoAluno?.status || 'pendente';
      let nomeResponsavel = responsavelDoAluno?.nome || '';
      
      if (!responsavelDoAluno && t.alunos?.length === 1 && t.responsaveis?.length === 1) {
        statusResponsavel = t.responsaveis[0].status || 'pendente';
        nomeResponsavel = t.responsaveis[0].nome || '';
      }
      
      if (!responsavelDoAluno && !nomeResponsavel) {
        const primeiroAutorizado = (t.responsaveis || []).find(r => r.status === 'autorizado');
        if (primeiroAutorizado && t.alunos?.length === 1) {
          statusResponsavel = primeiroAutorizado.status;
          nomeResponsavel = primeiroAutorizado.nome || '';
        }
      }
      
      if (!responsavelDoAluno && !nomeResponsavel) {
        const idxAluno = (t.alunos || []).findIndex(a => 
          normalizarId(a.alunoId) === normalizarId(alunoId)
        );
        if (idxAluno >= 0 && t.responsaveis?.[idxAluno]) {
          statusResponsavel = t.responsaveis[idxAluno].status || 'pendente';
          nomeResponsavel = t.responsaveis[idxAluno].nome || '';
        }
      }
      
      const jaAutorizou = statusResponsavel === 'autorizado';
      const jaRecusou = statusResponsavel === 'recusado';
      
      return {
        id: t._id,
        _id: t._id,
        codigo: t.codigo,
        atividade: t.atividade,
        professor: t.professores?.[0]?.nome || 'Professor',
        totalProfessores: t.professores?.length || 0,
        periodo: t.periodo,
        horario: t.horario,
        local: t.local,
        dataVisita: t.dataVisita,
        status: t.status,
        statusResponsavel,
        nomeResponsavel,
        jaAutorizou,
        jaRecusou,
        pendente: !jaAutorizou && !jaRecusou,
        criadoEm: t.createdAt
      };
    });
    
    termosFormatados.sort((a, b) => {
      const ordem = { pendente: 0, autorizado: 1, recusado: 2 };
      const aOrdem = ordem[a.statusResponsavel] ?? 3;
      const bOrdem = ordem[b.statusResponsavel] ?? 3;
      if (aOrdem !== bOrdem) return aOrdem - bOrdem;
      return new Date(b.criadoEm) - new Date(a.criadoEm);
    });
    
    res.json({
      success: true,
      termos: termosFormatados,
      total: termosFormatados.length,
      alunoId
    });
  } catch (error) {
    console.error('❌ Erro ao buscar termos do aluno:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

// ============================================
// 🔎 BUSCAR TERMOS POR CÓDIGO
// ============================================
router.get('/termos-por-codigo/:codigo', async (req, res) => {
  try {
    const { codigo } = req.params;
    
    if (!codigo || codigo.trim().length < 4) {
      return res.status(400).json({ success: false, error: 'Digite pelo menos 4 caracteres do código' });
    }
    
    const codigoBusca = codigo.trim().toUpperCase();
    
    const termos = await TermoVisita.find({
      codigo: { $regex: codigoBusca, $options: 'i' },
      ativo: true
    })
    .select('codigo atividade professores periodo horario local dataVisita alunos status responsaveis createdAt')
    .sort({ createdAt: -1 })
    .limit(20)
    .lean();
    
    if (termos.length === 0) {
      return res.json({ success: true, termos: [], total: 0, mensagem: 'Nenhum termo encontrado com este código' });
    }
    
    const termosFormatados = termos.map(t => {
      const responsaveis = (t.responsaveis || []);
      
      return {
        id: t._id,
        _id: t._id,
        codigo: t.codigo,
        atividade: t.atividade,
        professor: t.professores?.[0]?.nome || 'Professor',
        totalProfessores: t.professores?.length || 0,
        periodo: t.periodo,
        horario: t.horario,
        local: t.local,
        dataVisita: t.dataVisita,
        status: t.status,
        totalAlunos: t.alunos?.length || 1,
        alunos: (t.alunos || []).map(a => ({
          alunoId: a.alunoId,
          nome: a.nome,
          turma: a.turma,
          curso: a.curso,
          matricula: a.matricula
        })),
        responsaveis: {
          total: responsaveis.length,
          autorizados: responsaveis.filter(r => r.status === 'autorizado').length,
          recusados: responsaveis.filter(r => r.status === 'recusado').length,
          pendentes: responsaveis.filter(r => r.status === 'pendente' || !r.status).length
        },
        criadoEm: t.createdAt
      };
    });
    
    res.json({ success: true, termos: termosFormatados, total: termosFormatados.length });
    
  } catch (error) {
    console.error('❌ Erro ao buscar termos por código:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

// ============================================
// BUSCAR TERMO COMPLETO
// ============================================
router.get('/termo/:id', async (req, res) => {
  try {
    const termo = await TermoVisita.findById(req.params.id)
      .select('-responsaveis.assinaturaBase64 -responsaveis.codigoTemp -responsaveis.totpSecret -assinaturaGestor.base64')
      .lean();
    
    if (!termo) {
      return res.status(404).json({ success: false, error: 'Termo não encontrado' });
    }
    
    const primeiroAluno = termo.alunos?.[0];
    const primeiroProf = termo.professores?.[0];
    
    res.json({
      success: true,
      termo: {
        id: termo._id,
        _id: termo._id,
        codigo: termo.codigo,
        atividade: termo.atividade,
        
        alunoNome: termo.alunos?.length > 1 
          ? `${primeiroAluno?.nome || 'Aluno'} + ${termo.alunos.length - 1}`
          : (primeiroAluno?.nome || 'Aluno'),
        alunoTurma: primeiroAluno?.turma || termo.turmaPrincipal || 'N/A',
        alunoCurso: primeiroAluno?.curso || termo.cursoPrincipal || 'N/A',
        alunoMatricula: primeiroAluno?.matricula || '',
        
        alunos: termo.alunos || [],
        totalAlunos: termo.alunos?.length || 1,
        
        professorNome: termo.professores?.length > 1
          ? `${primeiroProf?.nome || 'Professor'} + ${termo.professores.length - 1}`
          : (primeiroProf?.nome || 'Professor'),
        professores: termo.professores || [],
        totalProfessores: termo.professores?.length || 1,
        
        periodo: termo.periodo,
        horario: termo.horario,
        local: termo.local,
        localizacao: termo.localizacao,
        dataVisita: termo.dataVisita,
        cidade: termo.cidade,
        status: termo.status,
        
        responsaveis: (termo.responsaveis || []).map(r => ({
          alunoId: r.alunoId,
          alunoNome: r.alunoNome,
          nome: r.nome,
          status: r.status,
          autenticado: r.autenticado
        })),
        
        assinaturaGestor: termo.assinaturaGestor ? {
          nome: termo.assinaturaGestor.nome,
          cargo: termo.assinaturaGestor.cargo,
          data: termo.assinaturaGestor.data
        } : null
      }
    });
  } catch (error) {
    console.error('❌ Erro:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

// ============================================
// 🔐 TOTP - GERAR QR CODE (POR RESPONSÁVEL)
// ============================================
router.post('/gerar-qrcode-totp', rateLimit(10, 5), async (req, res) => {
  try {
    const { termoId, alunoId } = req.body;
    
    if (!termoId) {
      return res.status(400).json({ success: false, error: 'Termo ID é obrigatório' });
    }
    
    const termo = await TermoVisita.findById(termoId);
    if (!termo) {
      return res.status(404).json({ success: false, error: 'Termo não encontrado' });
    }
    
    // ============================================
    // 🎯 LOCALIZAR O RESPONSÁVEL ALVO
    // ============================================
    const respIndex = localizarResponsavelIndex(termo, alunoId);
    
    if (respIndex === -1) {
      return res.status(400).json({ 
        success: false, 
        error: 'Nenhum responsável encontrado para este termo' 
      });
    }
    
    const responsavel = termo.responsaveis[respIndex];
    
    // 🆕 Verifica o estado TOTP DAQUELE responsável, não do termo
    if (responsavel.totpSecret && responsavel.totpVerified) {
      return res.json({
        success: true,
        jaVerificado: true,
        message: 'Este responsável já foi autenticado',
        alunoId: normalizarId(responsavel.alunoId)
      });
    }
    
    const speakeasy = require('speakeasy');
    
    let secret = responsavel.totpSecret;
    if (!secret) {
      const generated = speakeasy.generateSecret({
        name: `EducaPleno:${termo.codigo}:${normalizarId(responsavel.alunoId) || respIndex}`,
        issuer: 'EducaPleno Visitas',
        length: 32
      });
      secret = generated.base32;
    }
    
    // 🆕 Salva no responsável, NÃO no termo
    termo.responsaveis[respIndex].totpSecret = secret;
    termo.responsaveis[respIndex].totpCreatedAt = new Date();
    termo.responsaveis[respIndex].totpVerified = false;
    await termo.save();
    
    const otpauth = speakeasy.otpauthURL({
      secret: secret,
      label: `Visita ${termo.codigo} - ${responsavel.alunoNome || responsavel.nome || normalizarId(responsavel.alunoId)}`,
      issuer: 'EducaPleno Visitas',
      encoding: 'base32'
    });
    
    const qrCodeDataUrl = await QRCode.toDataURL(otpauth, {
      errorCorrectionLevel: 'H',
      margin: 1,
      width: 250,
      color: { dark: '#1e40af', light: '#ffffff' }
    });
    
    res.json({
      success: true,
      qrCode: qrCodeDataUrl,
      secret: secret,
      alunoId: normalizarId(responsavel.alunoId),
      termo: {
        codigo: termo.codigo,
        alunoNome: responsavel.alunoNome || termo.alunos?.[0]?.nome || 'Aluno'
      },
      message: 'Escaneie o QR Code com o Google Authenticator'
    });
    
  } catch (error) {
    console.error('❌ Erro ao gerar QR Code TOTP:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

// ============================================
// 🔐 TOTP - VERIFICAR CÓDIGO (POR RESPONSÁVEL)
// ============================================
router.post('/verificar-totp', rateLimit(10, 5), async (req, res) => {
  try {
    const { termoId, codigo, alunoId } = req.body;
    
    if (!termoId || !codigo) {
      return res.status(400).json({ 
        success: false, 
        error: 'Termo ID e código são obrigatórios' 
      });
    }
    
    const termo = await TermoVisita.findById(termoId);
    if (!termo) {
      return res.status(404).json({ success: false, error: 'Termo não encontrado' });
    }
    
    const respIndex = localizarResponsavelIndex(termo, alunoId);
    
    if (respIndex === -1) {
      return res.status(400).json({ success: false, error: 'Responsável não encontrado no termo' });
    }
    
    const responsavel = termo.responsaveis[respIndex];
    
    if (!responsavel.totpSecret) {
      return res.status(400).json({ 
        success: false, 
        error: 'Nenhum QR Code gerado. Solicite um novo.' 
      });
    }
    
    const speakeasy = require('speakeasy');
    
    const verified = speakeasy.totp.verify({
      secret: responsavel.totpSecret,
      encoding: 'base32',
      token: codigo.toString().trim(),
      window: 1
    });
    
    if (!verified) {
      return res.status(400).json({ 
        success: false, 
        error: 'Código inválido. Verifique no Google Authenticator e tente novamente.' 
      });
    }
    
    // 🆕 Marca verificado SÓ naquele responsável
    termo.responsaveis[respIndex].totpVerified = true;
    termo.responsaveis[respIndex].totpVerifiedAt = new Date();
    await termo.save();
    
    res.json({
      success: true,
      message: 'Código verificado com sucesso!',
      alunoId: normalizarId(responsavel.alunoId),
      termo: {
        codigo: termo.codigo,
        alunoNome: responsavel.alunoNome || termo.alunos?.[0]?.nome || 'Aluno'
      }
    });
    
  } catch (error) {
    console.error('❌ Erro ao verificar TOTP:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

// ============================================
// ✅ AUTORIZAR VISITA (passkey OU TOTP)
// ============================================
router.post('/autorizar/:termoId', rateLimit(3, 10), async (req, res) => {
  try {
    const { termoId } = req.params;
    const {
      nome, rg, cpf, telefone, email,
      lgpdAceito,
      assinaturaBase64,
      localizacao,
      alunoId,
      metodoAutenticacao,     // 'passkey' | 'totp' (ou omitido = totp)
      passkeyCredentialId
    } = req.body;

    // Mesma regra do /status: fechado ou fora do prazo não autoriza
    const config = await ConfiguracaoVisita.getConfig();
    const agora = new Date();
    const foraDoPrazo = config.dataAbertura && config.dataFechamento &&
      (agora < config.dataAbertura || agora > config.dataFechamento);
    if (!config.visitasAbertas || foraDoPrazo) {
      return res.status(403).json({ success: false, error: 'As autorizações de visita estão fechadas.' });
    }

    // ──────────────────────────────────────────────
    // Validações básicas
    // ──────────────────────────────────────────────
    if (!nome || !rg || !cpf || !telefone) {
      return res.status(400).json({ success: false, error: 'Nome, RG, CPF e telefone são obrigatórios' });
    }
    if (!lgpdAceito) {
      return res.status(400).json({ success: false, error: 'Aceite os termos da LGPD' });
    }
    if (!assinaturaBase64) {
      return res.status(400).json({ success: false, error: 'Assinatura é obrigatória' });
    }

    const termo = await TermoVisita.findById(termoId);
    if (!termo) return res.status(404).json({ success: false, error: 'Termo não encontrado' });

    // ──────────────────────────────────────────────
    // Localiza o responsável-alvo
    // ──────────────────────────────────────────────
    const respIndex = localizarResponsavelIndex(termo, alunoId);
    if (respIndex === -1) {
      return res.status(400).json({ success: false, error: 'Responsável não encontrado no termo' });
    }

    const responsavelAlvo = termo.responsaveis[respIndex];

    // ──────────────────────────────────────────────
    // Identifica o aluno para salvar (antes da auth, para usar na validação)
    // ──────────────────────────────────────────────
    let alunoIdParaSalvar = paraObjectId(normalizarId(alunoId));
    if (!alunoIdParaSalvar) alunoIdParaSalvar = paraObjectId(responsavelAlvo.alunoId);
    if (!alunoIdParaSalvar) {
      const alunoCorrespondente = termo.alunos?.[respIndex] || termo.alunos?.[0];
      alunoIdParaSalvar = paraObjectId(alunoCorrespondente?.alunoId || alunoCorrespondente?._id);
    }
    if (!alunoIdParaSalvar && termo.alunos?.[0]) {
      alunoIdParaSalvar = paraObjectId(termo.alunos[0].alunoId || termo.alunos[0]._id);
    }
    if (!alunoIdParaSalvar) {
      return res.status(500).json({
        success: false,
        error: 'Não foi possível identificar o aluno no termo'
      });
    }

    const alunoCorrespondente = termo.alunos?.find(a =>
      normalizarId(a.alunoId) === alunoIdParaSalvar.toString()
    ) || termo.alunos?.[respIndex] || termo.alunos?.[0];

    const alunoNomeParaSalvar = alunoCorrespondente?.nome || responsavelAlvo.alunoNome || '';

    // ──────────────────────────────────────────────
    // 🔐 Autenticação — passkey OU totp
    // ──────────────────────────────────────────────
    let autenticacaoMetodoFinal = null;
    let passkeyDoc = null;

    if (metodoAutenticacao === 'passkey') {
      // --- Caminho PASSKEY ---
      if (!passkeyCredentialId) {
        return res.status(400).json({
          success: false,
          error: 'Credencial de biometria ausente.'
        });
      }

      const PasskeyCredencial = require('../inscricoes/models/PasskeyCredencial');
      passkeyDoc = await PasskeyCredencial.findOne({
        credentialId: passkeyCredentialId,
        ativo: true
      }).lean();

      if (!passkeyDoc) {
        return res.status(401).json({
          success: false,
          error: 'Biometria inválida ou revogada. Use o QR Code.'
        });
      }

      // Confere vínculo: matrícula, CPF OU nome do aluno
      const cpfLimpoAuth = (cpf || '').replace(/\D/g, '');
      const cpfHashAuth = cpfLimpoAuth.length === 11 ? hash(cpfLimpoAuth) : null;

      const alunoIdNorm = normalizarId(alunoId);
      const pertenceAoAluno = alunoIdNorm && String(passkeyDoc.matriculaId) === alunoIdNorm;
      const pertenceAoResponsavel = cpfHashAuth && passkeyDoc.responsavelCpfHash === cpfHashAuth;

      // 🔥 NOVO: validação por nome do aluno
      const nomeAlunoNorm = (alunoNomeParaSalvar || '').trim().toLowerCase();
      const nomePasskeyNorm = (passkeyDoc.alunoNome || '').trim().toLowerCase();
      const pertencePorNome = nomeAlunoNorm && nomePasskeyNorm && nomeAlunoNorm === nomePasskeyNorm;

      if (!pertenceAoAluno && !pertenceAoResponsavel && !pertencePorNome) {
        return res.status(403).json({
          success: false,
          error: 'Esta biometria não pertence a este aluno/responsável.'
        });
      }

      autenticacaoMetodoFinal = 'passkey';

    } else if (metodoAutenticacao === 'totp' || !metodoAutenticacao) {
      // --- Caminho TOTP ---
      if (!responsavelAlvo.totpVerified) {
        return res.status(400).json({
          success: false,
          error: 'Autentique-se por biometria ou pelo Google Authenticator.'
        });
      }
      autenticacaoMetodoFinal = 'totp';

    } else {
      return res.status(400).json({
        success: false,
        error: 'Método de autenticação inválido.'
      });
    }

    // ──────────────────────────────────────────────
    // 🔁 Validação de status
    // ──────────────────────────────────────────────
    if (responsavelAlvo.status === 'autorizado') {
      return res.status(400).json({ success: false, error: 'Este aluno já foi autorizado por você' });
    }
    if (responsavelAlvo.status === 'recusado') {
      return res.status(400).json({ success: false, error: 'Este aluno já foi recusado por você' });
    }

    const cpfLimpo = cpf.replace(/\D/g, '');
    if (cpfLimpo.length !== 11) {
      return res.status(400).json({ success: false, error: 'CPF inválido' });
    }

    // ──────────────────────────────────────────────
    // 💾 Salva autorização
    // ──────────────────────────────────────────────
    termo.responsaveis[respIndex] = {
      ...termo.responsaveis[respIndex],
      alunoId: alunoIdParaSalvar,
      alunoNome: alunoNomeParaSalvar,
      nome: nome.trim(),

      rg: encrypt(rg.trim()),
      cpf: encrypt(cpfLimpo),
      telefone: encrypt(telefone.replace(/\D/g, '')),

      cpfHash: hash(cpfLimpo),

      email: email ? email.toLowerCase().trim() : '',

      autenticado: true,
      autenticacaoData: new Date(),
      autenticacaoMetodo: autenticacaoMetodoFinal,

      passkeyCredentialId: passkeyDoc?.credentialId || null,
      passkeyAutenticadoEm: passkeyDoc ? new Date() : null,

      assinaturaBase64: encrypt(assinaturaBase64),
      assinaturaData: new Date(),

      lgpdAceito: true,
      lgpdAceitoData: new Date(),
      lgpdVersao: process.env.LGPD_VERSAO || '1.0',
      lgpdIp: req.ip || req.headers['x-forwarded-for'] || 'unknown',
      lgpdUserAgent: req.headers['user-agent'],

      localizacaoAssinatura: {
        latitude: localizacao?.latitude || null,
        longitude: localizacao?.longitude || null,
        endereco: localizacao?.endereco || '',
        cidade: localizacao?.cidade || '',
        estado: localizacao?.estado || '',
        timestamp: new Date()
      },

      status: 'autorizado'
    };

    termo.atualizarStatusGeral();
    await termo.save();

    // ──────────────────────────────────────────────
    // 🔔 Notifica quando 100% autorizado
    // ──────────────────────────────────────────────
    if (termo.status === 'autorizado') {
      notificarTermoCompleto(termo).catch(err =>
        console.error('❌ Erro na notificação:', err.message)
      );
    }

    res.json({
      success: true,
      tokenTermo: jwtTermo.sign(
        { termoId: String(termo._id), alunoId: alunoIdParaSalvar.toString() },
        chaveTermo(), { expiresIn: '15m' }
      ),
      message: 'Autorização registrada com sucesso!',
      termo: {
        id: termo._id,
        codigo: termo.codigo,
        alunoNome: alunoNomeParaSalvar,
        atividade: termo.atividade,
        dataVisita: termo.dataVisita,
        local: termo.local,
        status: termo.status,
        alunoId: alunoIdParaSalvar.toString()
      },
      autenticacaoMetodo: autenticacaoMetodoFinal
    });

  } catch (error) {
    console.error('❌ Erro ao autorizar:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

// ============================================
// RECUSAR VISITA
// ============================================
router.post('/recusar/:termoId', rateLimit(5, 10), async (req, res) => {
  try {
    const { motivo, nome, alunoId } = req.body;
    
    const termo = await TermoVisita.findById(req.params.termoId);
    if (!termo) return res.status(404).json({ success: false, error: 'Termo não encontrado' });
    
    const respIndex = localizarResponsavelIndex(termo, alunoId);
    
    if (respIndex === -1) {
      return res.status(400).json({ success: false, error: 'Responsável não encontrado no termo' });
    }
    
    const responsavelAlvo = termo.responsaveis[respIndex];
    
    let alunoIdParaSalvar = paraObjectId(normalizarId(alunoId)) || paraObjectId(responsavelAlvo.alunoId);
    
    if (!alunoIdParaSalvar) {
      const alunoCorrespondente = termo.alunos?.[respIndex] || termo.alunos?.[0];
      alunoIdParaSalvar = paraObjectId(alunoCorrespondente?.alunoId || alunoCorrespondente?._id);
    }
    
    const alunoCorrespondente = termo.alunos?.find(a => 
      normalizarId(a.alunoId) === normalizarId(alunoIdParaSalvar)
    ) || termo.alunos?.[respIndex] || termo.alunos?.[0];
    
    termo.responsaveis[respIndex].alunoId = alunoIdParaSalvar;
    termo.responsaveis[respIndex].alunoNome = alunoCorrespondente?.nome || termo.responsaveis[respIndex].alunoNome || '';
    termo.responsaveis[respIndex].status = 'recusado';
    termo.responsaveis[respIndex].recusaData = new Date();
    termo.responsaveis[respIndex].motivoRecusa = motivo || 'Não informado';
    termo.responsaveis[respIndex].nome = nome || 'Responsável';
    
    termo.atualizarStatusGeral();
    await termo.save();
    
    // Notificar recusa
    try {
      const destinatariosSet = new Set();
      if (termo.criadoPor) destinatariosSet.add(normalizarId(termo.criadoPor));
      (termo.professores || []).forEach(p => {
        const pid = normalizarId(p.professorId) || normalizarId(p._id);
        if (pid) destinatariosSet.add(pid);
      });

      for (const usuarioId of destinatariosSet) {
        try {
          const notificacao = new NotificacaoVisita({
            usuarioId,
            tipo: 'recusa',
            titulo: '❌ Visita Recusada',
            mensagem: `A visita de ${alunoCorrespondente?.nome || 'Aluno'} foi recusada. Motivo: ${motivo || 'Não informado'}`,
            termoId: termo._id
          });
          await notificacao.save();
        } catch (e) {
          console.warn(`⚠️ Erro ao notificar recusa para ${usuarioId}:`, e.message);
        }
      }
    } catch (notifError) {
      console.warn('⚠️ Erro ao notificar recusa:', notifError.message);
    }
    
    res.json({ success: true, message: 'Visita recusada' });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// ============================================
// 📱 GERAR QR CODE DO ALUNO (BASE64)
// ============================================
async function gerarQRCodeAlunoBase64(alunoId) {
  try {
    if (!alunoId) return '';
    
    const url = `${process.env.BASE_URL || 'https://sistema-avaliativo.onrender.com'}/aluno.html?aluno=${alunoId}`;
    
    const qrCodeDataUrl = await QRCode.toDataURL(url, {
      errorCorrectionLevel: 'H',
      margin: 1,
      width: 250,
      color: { 
        dark: '#000000', 
        light: '#ffffff' 
      }
    });
    
    return qrCodeDataUrl;
  } catch (error) {
    console.error('❌ Erro ao gerar QR Code:', error);
    return '';
  }
}

// ============================================
// 📄 GERAR TERMO OFICIAL
// ============================================
// ============================================
// 🔒 QUEM PODE ABRIR O TERMO (contém CPF e assinatura)
// Equipe logada, ou o responsável que acabou de autorizar (15 min)
// ============================================
const jwtTermo = require('jsonwebtoken');
const chaveTermo = () => process.env.JWT_SECRET + ':termo'; // não serve como login

async function ehEquipe(req) {
  const token = (req.headers.authorization || '').split(' ')[1];
  if (!token) return false;
  try {
    const d = jwtTermo.verify(token, process.env.JWT_SECRET);
    if (d.temp || !d.id) return false;
    const u = await User.findById(d.id).select('role ativo tokenVersion');
    return !!u && u.ativo !== false && u.role !== 'aluno'
      && (u.tokenVersion || 0) === (d.tokenVersion || 0);
  } catch (_) {
    return false;
  }
}

function ehResponsavelDoTermo(req) {
  try {
    const d = jwtTermo.verify(req.get('x-termo-token') || '', chaveTermo());
    return d.termoId === req.params.id && d.alunoId === req.query.alunoId;
  } catch (_) {
    return false;
  }
}

const negar = res => res.status(401).json({
  success: false,
  error: 'Por segurança, este termo só abre logo após a autorização. Peça uma cópia à escola.'
});

router.get('/termo-oficial/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const { alunoId } = req.query;

    if (!ehResponsavelDoTermo(req) && !await ehEquipe(req)) return negar(res);
    res.set('Cache-Control', 'no-store');
    
    console.log(`📄 [TERMO-OFICIAL] Termo: ${id} | Aluno: ${alunoId || 'TODOS'}`);
    
    const termo = await TermoVisita.findById(id).lean();
    
    if (!termo) {
      return res.status(404).json({ success: false, error: 'Termo não encontrado' });
    }
    
    let termoParaImprimir = termo;
    let modoIndividual = false;
    let alunoFoco = null;
    
    if (alunoId) {
      const alunoIdNorm = normalizarId(alunoId);
      
      const alunoEncontrado = (termo.alunos || []).find(a => 
        normalizarId(a.alunoId) === alunoIdNorm || 
        normalizarId(a._id) === alunoIdNorm
      );
      
      if (!alunoEncontrado) {
        return res.status(404).json({ 
          success: false, 
          error: 'Aluno não encontrado neste termo' 
        });
      }
      
      alunoFoco = alunoEncontrado;
      termoParaImprimir = {
        ...termo,
        alunos: [alunoEncontrado]
      };
      
      modoIndividual = true;
      
      console.log(`   → Modo INDIVIDUAL: ${alunoEncontrado.nome}`);
    }
    
    const responsaveisAutorizados = (termoParaImprimir.responsaveis || []).filter(r => {
      if (r.status !== 'autorizado') return false;
      
      if (modoIndividual && alunoFoco) {
        const rId = normalizarId(r.alunoId);
        const aId = normalizarId(alunoFoco.alunoId);
        return rId === aId;
      }
      
      return true;
    });
    
    if (!modoIndividual && responsaveisAutorizados.length === 0) {
      return res.status(400).json({ 
        success: false, 
        error: 'Este termo ainda não foi autorizado por nenhum responsável' 
      });
    }
    
    let html;
    
    if (modoIndividual) {
      html = await gerarPaginaTermoOficial(termoParaImprimir, alunoFoco, 1, 1);
    } else {
      html = await gerarHTMLTermoOficial(termoParaImprimir);
    }
    
    res.json({
      success: true,
      html,
      modoIndividual,
      termo: {
        codigo: termo.codigo,
        totalAutorizados: responsaveisAutorizados.length,
        totalAlunos: modoIndividual ? 1 : (termo.alunos?.length || 1),
        totalPaginas: modoIndividual ? 1 : (termo.alunos?.length || 1),
        alunoImpresso: modoIndividual ? alunoFoco.nome : null
      }
    });
    
  } catch (error) {
    console.error('❌ Erro ao gerar termo oficial:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

// ============================================
// 📄 GERAR MÚLTIPLOS TERMOS (LOTE)
// ============================================
router.post('/termos-oficiais-lote', async (req, res) => {
  try {
    if (!await ehEquipe(req)) return negar(res);
    res.set('Cache-Control', 'no-store');
    const { termoIds, incluirSemAutorizacao = true } = req.body;
    
    if (!termoIds || !Array.isArray(termoIds) || termoIds.length === 0) {
      return res.status(400).json({ success: false, error: 'Nenhum termo informado' });
    }
    
    if (termoIds.length > 100) {
      return res.status(400).json({ 
        success: false, 
        error: 'Limite de 100 termos por impressão. Refine os filtros.' 
      });
    }
    
    const termos = await TermoVisita.find({ 
      _id: { $in: termoIds } 
    })
    .sort({ dataVisita: 1, createdAt: -1 })
    .lean();
    
    if (termos.length === 0) {
      return res.status(404).json({ success: false, error: 'Nenhum termo encontrado' });
    }
    
    let termosParaImprimir = termos;
    let termosIgnorados = [];
    
    if (!incluirSemAutorizacao) {
      termosParaImprimir = termos.filter(t => 
        (t.responsaveis || []).some(r => r.status === 'autorizado')
      );
      termosIgnorados = termos.filter(t => 
        !(t.responsaveis || []).some(r => r.status === 'autorizado')
      );
    }
    
    if (termosParaImprimir.length === 0) {
      return res.status(400).json({ 
        success: false, 
        error: 'Nenhum termo pôde ser gerado' 
      });
    }
    
    const htmlsGerados = [];
    const errosGeracao = [];
    let totalPaginas = 0;
    
    for (const termo of termosParaImprimir) {
      try {
        const html = await gerarHTMLTermoOficial(termo);
        const numAlunos = termo.alunos?.length || 1;
        totalPaginas += numAlunos;
        
        htmlsGerados.push({ 
          termoId: termo._id, 
          codigo: termo.codigo, 
          totalAlunos: numAlunos,
          html 
        });
      } catch (err) {
        errosGeracao.push({ codigo: termo.codigo, erro: err.message });
      }
    }
    
    if (htmlsGerados.length === 0) {
      return res.status(500).json({ success: false, error: 'Não foi possível gerar nenhum termo' });
    }
    
    const htmlCombinado = combinarHTMLsTermos(htmlsGerados.map(h => h.html));
    
    console.log(`✅ [LOTE] ${htmlsGerados.length} termo(s) / ${totalPaginas} página(s)`);
    
    res.json({
      success: true,
      html: htmlCombinado,
      total: htmlsGerados.length,
      totalPaginas: totalPaginas,
      totalSolicitados: termoIds.length,
      ignorados: termosIgnorados.length,
      erros: errosGeracao.length,
      termos: htmlsGerados.map(h => ({ 
        id: h.termoId, 
        codigo: h.codigo,
        totalAlunos: h.totalAlunos
      }))
    });
    
  } catch (error) {
    console.error('❌ Erro ao gerar termos em lote:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

// ============================================
// 🎨 GERAR HTML DO TERMO OFICIAL
// ============================================
async function gerarHTMLTermoOficial(termo) {
  const alunos = termo.alunos || [];
  
  if (alunos.length === 0) return '';

  const paginasHTML = await Promise.all(
    alunos.map((aluno, index) => 
      gerarPaginaTermoOficial(termo, aluno, index + 1, alunos.length)
    )
  );

  if (paginasHTML.length === 1) {
    return paginasHTML[0];
  }

  return combinarPaginasTermo(paginasHTML, termo);
}

// ============================================
// 📄 GERAR UMA PÁGINA PARA UM ALUNO
// ============================================
async function gerarPaginaTermoOficial(termo, aluno, numeroPagina, totalPaginas) {
  const dataVisita = new Date(termo.dataVisita).toLocaleDateString('pt-BR', {
    day: '2-digit', month: 'long', year: 'numeric'
  });

  const alunoIdStr = normalizarId(aluno.alunoId) || normalizarId(aluno._id);
  
  let responsavelFinal = (termo.responsaveis || []).find(r => {
    const rId = normalizarId(r.alunoId);
    return rId && alunoIdStr && rId === alunoIdStr;
  });
  
  if (!responsavelFinal && aluno.nome) {
    responsavelFinal = (termo.responsaveis || []).find(r => 
      r.alunoNome && r.alunoNome === aluno.nome
    );
  }
  
  if (!responsavelFinal && (termo.alunos || []).length === 1 && (termo.responsaveis || []).length === 1) {
    responsavelFinal = termo.responsaveis[0];
  }
  
  if (!responsavelFinal) {
    responsavelFinal = (termo.responsaveis || []).find(r => r.status === 'autorizado');
  }
  
  if (!responsavelFinal) {
    const idxAluno = (termo.alunos || []).findIndex(a => 
      normalizarId(a.alunoId) === alunoIdStr
    );
    if (idxAluno >= 0 && termo.responsaveis?.[idxAluno]) {
      responsavelFinal = termo.responsaveis[idxAluno];
    }
  }
  
  if (!responsavelFinal && (termo.responsaveis || []).length > 0) {
    responsavelFinal = termo.responsaveis[0];
  }

  const nomeResponsavel = responsavelFinal?.nome || 'Aguardando responsável';
  const statusResponsavel = responsavelFinal?.status || 'pendente';

  let assinaturaResponsavel = '';
  try {
    if (responsavelFinal?.assinaturaBase64) {
      assinaturaResponsavel = decrypt(responsavelFinal.assinaturaBase64);
    }
  } catch (err) {
    console.warn('⚠️ Erro ao descriptografar assinatura:', err.message);
  }

  let cpfResponsavel = '';
  try {
    if (responsavelFinal?.cpf) {
      cpfResponsavel = decrypt(responsavelFinal.cpf);
    }
  } catch (err) {
    console.warn('⚠️ Erro ao descriptografar CPF:', err.message);
  }

  const cpfFormatado = cpfResponsavel 
    ? String(cpfResponsavel).replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, '$1.$2.$3-$4')
    : '—';

  const professores = termo.professores || [];
  let professoresTexto = '';
  
  if (professores.length === 1) {
    professoresTexto = `<span class="destaque">${professores[0].nome}</span>`;
  } else if (professores.length === 2) {
    professoresTexto = `<span class="destaque">${professores[0].nome}</span> e <span class="destaque">${professores[1].nome}</span>`;
  } else if (professores.length > 2) {
    const ultimos = professores.slice(-1)[0];
    const primeiros = professores.slice(0, -1).map(p => p.nome).join(', ');
    professoresTexto = `<span class="destaque">${primeiros}</span> e <span class="destaque">${ultimos.nome}</span>`;
  } else {
    professoresTexto = '<span class="destaque">Professor(a)</span>';
  }

  let assinaturaGestorDigital = '';
  try {
    if (termo.assinaturaGestor?.base64) {
      assinaturaGestorDigital = decrypt(termo.assinaturaGestor.base64);
    }
  } catch (err) {
    console.warn('⚠️ Erro ao descriptografar assinatura do gestor:', err.message);
  }
  
  const assinaturaGestor = assinaturaGestorDigital || ASSINATURA_GESTOR_PADRAO_BASE64;
  const nomeGestor = termo.assinaturaGestor?.nome || 'Cristovam Araújo da Silva';
  const cargoGestor = termo.assinaturaGestor?.cargo || 'Gestor Pedagógico';

  const indicadorPagina = totalPaginas > 1 
    ? `<div class="page-indicator">Página ${numeroPagina} de ${totalPaginas}</div>`
    : '';

  let statusBadge = '';
  if (statusResponsavel === 'autorizado') {
    statusBadge = '<span class="badge autorizado">✓ Autorizado</span>';
  } else if (statusResponsavel === 'recusado') {
    statusBadge = '<span class="badge recusado">✗ Recusado</span>';
  } else {
    statusBadge = '<span class="badge pendente">⏳ Pendente</span>';
  }

  const alunoIdParaQR = aluno.alunoId || aluno._id;
  let qrCodeAlunoBase64 = '';
  
  if (alunoIdParaQR) {
    qrCodeAlunoBase64 = await gerarQRCodeAlunoBase64(alunoIdParaQR);
  }
  
  const qrCodeHTML = qrCodeAlunoBase64 ? `
    <div class="qr-code-container">
      <img 
        src="${qrCodeAlunoBase64}" 
        alt="QR Code do Aluno"
        class="qr-code-img"
      >
      <p class="qr-code-label">Identificação do Aluno</p>
    </div>
  ` : '';

  return `
    <!DOCTYPE html>
    <html lang="pt-BR">
    <head>
      <meta charset="UTF-8">
      <title>Termo de Visita - ${termo.codigo} - ${aluno.nome}</title>
      <style>
        @page { size: A4 portrait; margin: 8mm; }
        * { box-sizing: border-box; margin: 0; padding: 0; }
        body {
          font-family: 'Times New Roman', Times, serif;
          font-size: 9.5pt;
          line-height: 1.35;
          color: #000;
          padding: 0;
        }
        
        .page-wrapper {
          max-width: 190mm;
          margin: 0 auto;
          padding: 4mm 0;
          display: flex;
          flex-direction: column;
          min-height: auto;
        }
        
        .header {
          text-align: center;
          border-bottom: 1.5px double #000;
          padding-bottom: 3px;
          margin-bottom: 5px;
        }
        .header h1 { 
          font-size: 10pt; 
          text-transform: uppercase; 
          font-weight: bold;
          margin-bottom: 1px; 
        }
        .header h2 { 
          font-size: 7.5pt; 
          font-weight: normal; 
        }
        
        .codigo-topo { 
          display: flex;
          justify-content: space-between;
          align-items: center;
          font-size: 7pt; 
          margin-bottom: 4px;
          color: #555;
        }
        .codigo-topo code {
          background: #f0f0f0;
          padding: 1px 5px;
          border-radius: 2px;
          font-family: monospace;
          font-size: 6.5pt;
          color: #000;
        }
        
        .titulo {
          text-align: center;
          font-size: 10.5pt;
          font-weight: bold;
          text-transform: uppercase;
          margin: 5px 0;
          padding: 3px 8px;
          background: #e8e8e8;
          border: 1.5px solid #000;
          letter-spacing: 0.5px;
        }
        
        .status-badge-container {
          text-align: center;
          margin: 3px 0 5px;
        }
        .badge {
          display: inline-block;
          padding: 2px 8px;
          border-radius: 10px;
          font-size: 7pt;
          font-weight: bold;
        }
        .badge.autorizado { background: #d1fae5; color: #065f46; border: 1px solid #10b981; }
        .badge.recusado { background: #fee2e2; color: #991b1b; border: 1px solid #ef4444; }
        .badge.pendente { background: #fef3c7; color: #92400e; border: 1px solid #f59e0b; }
        
        .conteudo {
          text-align: justify;
          font-size: 9.5pt;
          line-height: 1.4;
          margin: 5px 0;
        }
        .conteudo p { 
          margin-bottom: 5px; 
          text-indent: 8mm;
        }
        .conteudo p:first-child { text-indent: 0; }
        
        .destaque {
          font-weight: bold;
          background: #f5f5f5;
          padding: 0 3px;
        }
        
        .aluno-destaque {
          background: #fff9e6;
          padding: 5px 8px;
          border-left: 3px solid #ffc107;
          margin: 6px 0;
          font-size: 8.5pt;
        }
        .aluno-destaque strong {
          font-size: 9pt;
          color: #856404;
        }
        .aluno-info {
          font-size: 8pt;
          color: #333;
          margin-top: 2px;
        }
        
        .cidade-data { 
          text-align: right; 
          margin: 8px 0 4px; 
          font-size: 9pt; 
        }
        
        .assinaturas {
          display: flex;
          justify-content: center;
          gap: 20mm;
          margin-top: 15px;
          padding-top: 5px;
        }
        
        .assinatura { 
          flex: 0 0 65mm;
          text-align: center; 
        }
        
        .assinatura-img {
          max-height: 18mm;
          max-width: 100%;
          display: block;
          margin: 0 auto 2px;
        }
        
        .assinatura-linha {
          border-top: 1px solid #000;
          padding-top: 3px;
          font-size: 8pt;
          margin-top: 15mm;
        }
        .assinatura-linha.com-assinatura { margin-top: 3px; }
        .assinatura-linha strong { 
          display: block; 
          margin-bottom: 1px; 
          font-size: 8pt; 
        }
        .assinatura-linha small { 
          font-size: 6.5pt; 
          color: #666; 
          display: block; 
        }
        
        .qr-code-container {
          text-align: center;
          margin-top: 8px;
          margin-bottom: 4px;
        }
        .qr-code-img {
          width: 22mm;
          height: 22mm;
          border: 1px solid #000;
          padding: 2px;
          display: block;
          margin: 0 auto;
          background: #fff;
        }
        .qr-code-label {
          font-size: 6.5pt;
          color: #444;
          font-weight: bold;
          margin-top: 2px;
        }
        
        .rodape {
          text-align: center;
          font-size: 6.5pt;
          color: #666;
          border-top: 1px solid #ccc;
          padding: 3px 0 0;
          margin-top: 8px;
        }
        .rodape p { margin: 1px 0; }
        
        @media print {
          .no-print { display: none !important; }
        }
      </style>
    </head>
    <body>
      <div class="page-wrapper">
        
        <div class="header">
          <h1>IEMA Pleno: São Luís - Centro</h1>
          <h2>Termo de Autorização de Visita Técnica</h2>
        </div>
        
        <div class="codigo-topo">
          <div class="page-indicator">${indicadorPagina}</div>
          <code>${termo.codigo}</code>
        </div>
        
        <div class="titulo">Autorização de Visita</div>
        
        <div class="status-badge-container">
          ${statusBadge}
        </div>
        
        <div class="conteudo">
          <p>
            <strong>AUTORIZO</strong> a participação do(a) aluno(a) 
            <span class="destaque">${aluno.nome}</span>, 
            ${aluno.turma ? `da turma <span class="destaque">${aluno.turma}</span>, ` : ''}
            ${aluno.curso ? `do curso <span class="destaque">${aluno.curso}</span>, ` : ''}
            na atividade <span class="destaque">${termo.atividade}</span>, 
            sob coordenação do(a) ${professoresTexto}, 
            a ser realizada no dia <span class="destaque">${dataVisita}</span>, 
            no período <span class="destaque">${termo.periodo}</span>, 
            no horário <span class="destaque">${termo.horario}</span>, 
            no local <span class="destaque">${termo.local}</span>.
          </p>
          
          ${termo.localizacao?.enderecoCompleto ? `
            <p style="font-size: 8pt; color: #555; text-indent: 0;">
              <strong>Endereço:</strong> ${termo.localizacao.enderecoCompleto}
            </p>
          ` : ''}
          
          <div class="aluno-destaque">
            <strong>📌 ALUNO(A) AUTORIZADO(A):</strong>
            <div class="aluno-info">
              <strong>${aluno.nome}</strong>
              ${aluno.matricula ? ` • Matrícula: ${aluno.matricula}` : ''}
              ${aluno.turma ? `<br>Turma: ${aluno.turma}` : ''}
              ${aluno.curso ? ` • Curso: ${aluno.curso}` : ''}
            </div>
          </div>
          
          <p>
            Declaro estar ciente das normas e responsabilidades referentes a esta atividade, 
            bem como das medidas de segurança adotadas pela instituição.
          </p>
        </div>
        
        <div class="cidade-data">
          ${termo.cidade || 'São Luís'} - MA, ${new Date().toLocaleDateString('pt-BR', { 
            day: '2-digit', month: 'long', year: 'numeric' 
          })}
        </div>
        
        <div class="assinaturas">
          <div class="assinatura">
            ${assinaturaResponsavel ? `
              <img src="${assinaturaResponsavel}" class="assinatura-img" alt="Assinatura do Responsável">
            ` : ''}
            <div class="assinatura-linha ${assinaturaResponsavel ? 'com-assinatura' : ''}">
              <strong>${nomeResponsavel}</strong>
              <small>Responsável Legal${cpfResponsavel ? ` • CPF: ${cpfFormatado}` : ''}</small>
            </div>
          </div>
          
          <div class="assinatura">
            ${assinaturaGestor ? `
              <img src="${assinaturaGestor}" class="assinatura-img" alt="Assinatura do Gestor">
            ` : ''}
            <div class="assinatura-linha ${assinaturaGestor ? 'com-assinatura' : ''}">
              <strong>${nomeGestor}</strong>
              <small>${cargoGestor}</small>
            </div>
          </div>
        </div>
        
        ${qrCodeHTML}
        
        <div class="rodape">
          <p>Documento gerado em ${new Date().toLocaleString('pt-BR')} - EducaPleno</p>
          <p>Este documento é válido como autorização oficial de visita técnica</p>
        </div>
        
      </div>
    </body>
    </html>
  `;
}

// ============================================
// 🎨 COMBINAR MÚLTIPLAS PÁGINAS
// ============================================
function combinarPaginasTermo(paginas, termo) {
  if (paginas.length === 0) {
    return '<!DOCTYPE html><html><body><p>Nenhuma página para exibir</p></body></html>';
  }

  if (paginas.length === 1) return paginas[0];

  const headMatch = paginas[0].match(/<head[^>]*>([\s\S]*?)<\/head>/i);
  const headOriginal = headMatch ? headMatch[1] : '';

  const bodies = paginas.map((html, index) => {
    const bodyMatch = html.match(/<body[^>]*>([\s\S]*)<\/body>/i);
    const conteudo = bodyMatch ? bodyMatch[1] : html;
    
    return `
      <div class="termo-aluno-pagina" data-pagina="${index + 1}">
        ${conteudo}
      </div>
    `;
  });

  return `
    <!DOCTYPE html>
    <html lang="pt-BR">
    <head>
      <meta charset="UTF-8">
      <title>Termo ${termo.codigo} - ${paginas.length} aluno(s)</title>
      ${headOriginal}
      <style>
        .termo-aluno-pagina {
          page-break-after: always;
          page-break-inside: avoid;
          position: relative;
        }
        .termo-aluno-pagina:last-child { page-break-after: auto; }
        @media print {
          .termo-aluno-pagina { page-break-after: always; }
          .termo-aluno-pagina:last-child { page-break-after: auto; }
        }
      </style>
    </head>
    <body>
      ${bodies.join('\n')}
    </body>
    </html>
  `;
}

// ============================================
// 🎨 COMBINAR HTMLs DE MÚLTIPLOS TERMOS
// ============================================
function combinarHTMLsTermos(htmls) {
  if (!htmls || htmls.length === 0) {
    return '<!DOCTYPE html><html><body><p>Nenhum termo para exibir</p></body></html>';
  }
  
  const headMatch = htmls[0].match(/<head[^>]*>([\s\S]*?)<\/head>/i);
  const headOriginal = headMatch ? headMatch[1] : '';
  
  const bodies = htmls.map((html, index) => {
    const bodyMatch = html.match(/<body[^>]*>([\s\S]*)<\/body>/i);
    const conteudo = bodyMatch ? bodyMatch[1] : html;
    
    return `
      <div class="termo-lote-page" data-termo-index="${index + 1}">
        ${conteudo}
      </div>
    `;
  });
  
  return `
    <!DOCTYPE html>
    <html lang="pt-BR">
    <head>
      <meta charset="UTF-8">
      <meta name="viewport" content="width=device-width, initial-scale=1.0">
      <title>Termos de Visita - Impressão em Lote (${htmls.length} termos)</title>
      ${headOriginal}
      <style>
        .termo-lote-page {
          page-break-after: always;
          page-break-inside: avoid;
          position: relative;
        }
        .termo-lote-page:last-child { page-break-after: auto; }
        
        .termo-aluno-pagina {
          page-break-after: always;
          page-break-inside: avoid;
        }
        .termo-aluno-pagina:last-child { page-break-after: auto; }
        
        .lote-info {
          position: fixed;
          top: 5mm;
          right: 15mm;
          font-size: 8pt;
          color: #999;
          font-family: Arial, sans-serif;
          z-index: 9999;
        }
        
        @media print {
          .lote-info { display: none; }
          .termo-lote-page { page-break-after: always; page-break-inside: avoid; }
          .termo-lote-page:last-child { page-break-after: auto; }
          .termo-aluno-pagina { page-break-after: always; page-break-inside: avoid; }
          .termo-aluno-pagina:last-child { page-break-after: auto; }
        }
        
        @media screen {
          body { background: #e5e7eb; padding: 20px; }
          .termo-lote-page {
            background: white;
            padding: 15mm;
            margin: 0 auto 20px;
            max-width: 210mm;
            box-shadow: 0 4px 20px rgba(0,0,0,0.15);
            border-radius: 4px;
          }
        }
      </style>
    </head>
    <body>
      <div class="lote-info">📄 ${htmls.length} termo(s) • Impressão em lote</div>
      ${bodies.join('\n')}
    </body>
    </html>
  `;
}

// ============================================
// GEOCODING REVERSO
// ============================================
router.post('/geocoding-reverso', async (req, res) => {
  try {
    const { latitude, longitude } = req.body;
    if (!latitude || !longitude) {
      return res.status(400).json({ success: false, error: 'Coordenadas obrigatórias' });
    }
    
    const response = await axios.get('https://nominatim.openstreetmap.org/reverse', {
      params: { lat: latitude, lon: longitude, format: 'json', addressdetails: 1 },
      headers: { 'User-Agent': 'EducaPleno/1.0 (contato@iemasaoluiscentro.net)' },
      timeout: 10000
    });
    
    if (response.data) {
      const addr = response.data.address || {};
      res.json({
        success: true,
        endereco: response.data.display_name,
        cidade: addr.city || addr.town || addr.village || '',
        estado: addr.state || '',
        cep: addr.postcode || ''
      });
    } else {
      res.json({ success: false, endereco: 'Endereço não encontrado' });
    }
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

module.exports = router;