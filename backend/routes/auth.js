// routes/auth.js
// ============================================================
// ROTAS DE AUTENTICAÇÃO — CADASTRO
// ============================================================
const express = require('express');
const router = express.Router();
const jwt = require('jsonwebtoken');
const crypto = require('crypto');
const User = require('../models/User');
const logger = require('../utils/logger');
const rateLimit = require('express-rate-limit');
const EmailService = require('../services/email-service');

const limiteCodigo = rateLimit({ windowMs: 15 * 60 * 1000, max: 20,
  message: { success: false, error: 'Muitas tentativas. Aguarde alguns minutos.' } });
const hashCodigo = c => crypto.createHash('sha256').update(c + process.env.JWT_SECRET).digest('hex');

async function enviarCodigo(user) {
  const codigo = String(crypto.randomInt(100000, 1000000));
  user.codigoVerificacaoHash = hashCodigo(codigo);
  user.codigoVerificacaoExpira = new Date(Date.now() + 15 * 60 * 1000);
  user.codigoVerificacaoEnviadoEm = new Date();
  user.codigoVerificacaoTentativas = 0;
  await user.save();

  const email = new EmailService();
  await email.init();
  const r = await email.sendEmail({
    to: user.email,
    subject: 'Código de confirmação - EducaPleno',
    html: `<p>Seu código de confirmação de cadastro é:</p>
           <h1 style="letter-spacing:5px">${codigo}</h1>
           <p>Válido por 15 minutos. Se você não pediu este cadastro, ignore este e-mail.</p>`
  });
  return !!(r && r.success !== false);
}

// ============================================================
// POST /api/auth/register
// ============================================================
router.post('/register', async (req, res) => {
  try {
    const {
      nome, cpf, telefone, email, password, role,
      curso, turma, ano, matricula,
      precisaAcessibilidade, condicaoAcessibilidade, outraCondicao,
      eixo, departamento, titulacao,
      socialProvider, socialEmail, socialPicture,
      lgpdConsent, lgpdConsentAt
    } = req.body || {};

    // ---------- 1. Validações ----------
    if (!nome || !cpf || !telefone || !email) {
      return res.status(400).json({
        success: false,
        error: 'Preencha todos os campos obrigatórios (nome, cpf, telefone, email)'
      });
    }

    const emailNormalizado = String(email).toLowerCase().trim();
    if (!emailNormalizado.endsWith('@iemasaoluiscentro.net')) {
      return res.status(400).json({
        success: false,
        error: 'Apenas emails institucionais (@iemasaoluiscentro.net) são permitidos'
      });
    }

    if (lgpdConsent !== true) {
      return res.status(400).json({
        success: false,
        error: 'É necessário aceitar a Política de Privacidade (LGPD)'
      });
    }

    const isSocial = !!socialProvider;

    if (!isSocial && (!password || String(password).length < 6)) {
      return res.status(400).json({
        success: false,
        error: 'Senha deve ter no mínimo 6 caracteres'
      });
    }

    const cpfNumeros = String(cpf).replace(/\D/g, '');
    const telefoneNumeros = String(telefone).replace(/\D/g, '');

    if (cpfNumeros.length !== 11) {
      return res.status(400).json({ success: false, error: 'CPF inválido (deve ter 11 dígitos)' });
    }
    if (telefoneNumeros.length !== 10 && telefoneNumeros.length !== 11) {
      return res.status(400).json({ success: false, error: 'Telefone inválido (10 ou 11 dígitos com DDD)' });
    }

    const roleFinal = role || 'aluno';
    if (!['aluno', 'professor'].includes(roleFinal)) {
      return res.status(400).json({
        success: false,
        error: 'Tipo de conta inválido. Use "aluno" ou "professor".'
      });
    }

    // O nome é exibido no painel do admin: não aceitar HTML
    if (/[<>"]/.test(String(nome))) {
      return res.status(400).json({ success: false, error: 'Nome contém caracteres inválidos' });
    }

    // Cadastro que nunca confirmou o e-mail pode ser refeito pelo dono
    await User.deleteMany({ email: emailNormalizado, statusCadastro: 'aguardando_email' });

    // ---------- 2. Duplicatas ----------
    const existente = await User.findOne({
      $or: [{ email: emailNormalizado }, { cpf: cpfNumeros }]
    });

    if (existente) {
      if (existente.email === emailNormalizado) {
        return res.status(409).json({ success: false, error: 'Este email já está cadastrado' });
      }
      if (existente.cpf === cpfNumeros) {
        return res.status(409).json({ success: false, error: 'Este CPF já está cadastrado' });
      }
    }

    // ---------- 3. Montar dados ----------
    const dadosUsuario = {
      nome: String(nome).trim(),
      email: emailNormalizado,
      cpf: cpfNumeros,
      telefone: telefoneNumeros,
      role: roleFinal,
      ativo: true,
      dataCadastro: new Date(),
      lgpdConsent: true,
      lgpdConsentAt: lgpdConsentAt ? new Date(lgpdConsentAt) : new Date(),
      lgpdConsentIp:
        (req.headers['x-forwarded-for'] || '').split(',')[0].trim() ||
        req.socket?.remoteAddress ||
        null
    };

    dadosUsuario.password = isSocial
      ? crypto.randomBytes(32).toString('hex')
      : password;

    if (roleFinal === 'aluno') {
      if (!curso) {
        return res.status(400).json({ success: false, error: 'Curso é obrigatório para aluno' });
      }
      if (!turma) {
        return res.status(400).json({ success: false, error: 'Turma é obrigatória para aluno' });
      }

      dadosUsuario.curso = curso;
      dadosUsuario.turma = turma;
      dadosUsuario.ano = ano ? String(ano) : null;

      if (matricula && String(matricula).replace(/\D/g, '').length > 0) {
        dadosUsuario.matricula = String(matricula).replace(/\D/g, '').slice(0, 6);
      }

      dadosUsuario.precisaAcessibilidade = !!precisaAcessibilidade;

      if (precisaAcessibilidade) {
        dadosUsuario.condicaoAcessibilidade = condicaoAcessibilidade || null;
        dadosUsuario.outraCondicao = outraCondicao || null;
        dadosUsuario.dataSolicitacaoAcessibilidade = new Date();
      }
    } else {
      if (!eixo) {
        return res.status(400).json({ success: false, error: 'Eixo é obrigatório para professor' });
      }
      const matriculaNumeros = String(matricula || '').replace(/\D/g, '');
      if (matriculaNumeros.length !== 6) {
        return res.status(400).json({
          success: false,
          error: 'Matrícula de 6 dígitos é obrigatória para professor'
        });
      }

      dadosUsuario.eixo = eixo;
      dadosUsuario.matricula = matriculaNumeros;
      dadosUsuario.departamento = departamento || null;
      dadosUsuario.titulacao = titulacao || null;
    }

    // Professor só entra depois de confirmar o e-mail E ser aprovado
    if (roleFinal === 'professor') {
      dadosUsuario.ativo = false;
      dadosUsuario.statusCadastro = 'aguardando_email';
    }

    // ---------- 4. Criar usuário ----------
    const user = new User(dadosUsuario);
    await user.save();

    if (roleFinal === 'professor') {
      const enviado = await enviarCodigo(user);
      return res.status(201).json({
        success: true,
        requiresVerification: true,
        email: user.email,
        message: enviado
          ? 'Enviamos um código para o seu e-mail.'
          : 'Cadastro criado, mas o e-mail falhou. Use "Reenviar código".'
      });
    }

    logger.info(`✅ Novo cadastro: ${user.email} (${user.role})`);

    // ---------- 5. JWT ----------
    const token = jwt.sign(
      {
        id: user._id,
        role: user.role,
        email: user.email,
        nome: user.nome,
        tokenVersion: user.tokenVersion || 0
      },
      process.env.JWT_SECRET,
      { expiresIn: process.env.JWT_EXPIRES_IN || '7d' }
    );

    return res.status(201).json({
      success: true,
      message: 'Conta criada com sucesso',
      token,
      user: {
        id: user._id,
        nome: user.nome,
        email: user.email,
        role: user.role,
        curso: user.curso,
        turma: user.turma,
        eixo: user.eixo,
        matricula: user.matricula
      },
      redirectTo: user.role === 'aluno' ? '/capturar-face.html' : '/index.html'
    });

  } catch (error) {
    logger.error('❌ Erro no cadastro:', error);

    if (error.name === 'ValidationError') {
      const mensagens = Object.values(error.errors).map(e => e.message);
      return res.status(400).json({ success: false, error: mensagens.join(' | ') });
    }

    if (error.code === 11000) {
      const campo = Object.keys(error.keyPattern || error.keyValue || {})[0] || 'campo';
      return res.status(409).json({
        success: false,
        error: `Já existe um cadastro com este ${campo}`
      });
    }

    return res.status(500).json({
      success: false,
      error: 'Erro interno ao criar conta. Tente novamente.'
    });
  }
});

// ============================================================
// CONFIRMAÇÃO DE E-MAIL DO PROFESSOR
// ============================================================
const buscarPendente = email => User.findOne({
  email: String(email || '').toLowerCase().trim(),
  statusCadastro: 'aguardando_email'
}).select('+codigoVerificacaoHash +codigoVerificacaoExpira +codigoVerificacaoEnviadoEm +codigoVerificacaoTentativas');

router.post('/verificar-email', limiteCodigo, async (req, res) => {
  try {
    const user = await buscarPendente(req.body?.email);
    const falhar = error => res.status(400).json({ success: false, error });
    if (!user) return falhar('Código inválido ou expirado.');
    if (!user.codigoVerificacaoExpira || user.codigoVerificacaoExpira < new Date()) return falhar('Código expirado. Peça um novo.');
    if (user.codigoVerificacaoTentativas >= 5) return falhar('Muitas tentativas. Peça um novo código.');

    if (hashCodigo(String(req.body?.codigo || '').trim()) !== user.codigoVerificacaoHash) {
      await User.updateOne({ _id: user._id }, { $inc: { codigoVerificacaoTentativas: 1 } });
      return falhar('Código incorreto.');
    }

    user.emailVerificado = true;
    user.statusCadastro = 'aguardando_aprovacao';
    user.codigoVerificacaoHash = null;
    user.codigoVerificacaoExpira = null;
    await user.save();
    res.json({ success: true, message: 'E-mail confirmado! Aguarde a aprovação do administrador para entrar.' });
  } catch (error) {
    logger.error('❌ Erro ao verificar e-mail:', error);
    res.status(500).json({ success: false, error: 'Erro ao verificar o código' });
  }
});

router.post('/reenviar-codigo', limiteCodigo, async (req, res) => {
  try {
    const user = await buscarPendente(req.body?.email);
    if (user) {
      if (Date.now() - new Date(user.codigoVerificacaoEnviadoEm || 0).getTime() < 60000) {
        return res.status(429).json({ success: false, error: 'Aguarde 1 minuto para pedir outro código.' });
      }
      if (!await enviarCodigo(user)) {
        return res.status(502).json({ success: false, error: 'Não foi possível enviar o e-mail. Tente mais tarde.' });
      }
    }
    res.json({ success: true, message: 'Se o cadastro estiver pendente, um novo código foi enviado.' });
  } catch (error) {
    logger.error('❌ Erro ao reenviar código:', error);
    res.status(500).json({ success: false, error: 'Erro ao reenviar o código' });
  }
});

module.exports = router;