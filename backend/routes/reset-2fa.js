// routes/reset-2fa.js — redefinição do aplicativo autenticador
const express = require('express');
const jwt = require('jsonwebtoken');
const mongoose = require('mongoose');
const rateLimit = require('express-rate-limit');
const auth = require('../middleware/auth');
const User = require('../models/User');
const Reset2FA = require('../models/Reset2FA');
const Notificacao = require('../models/Notificacao');
const Recuperacao = require('../models/Recuperacao2FA');
const bcrypt = require('bcryptjs');

// ignora maiúsculas, acentos e espaços sobrando
const normalizar = v => String(v || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim().replace(/\s+/g, ' ').slice(0, 72);

function lerTemporario(req) {
    try {
        const d = jwt.verify((req.headers.authorization || '').split(' ')[1], process.env.JWT_SECRET);
        return d.temp && d.purpose === '2fa' ? d : null;
    } catch (_) { return null; }
}
const { redefinir2FA } = require('../services/reset-2fa');

const router = express.Router();
const limite = rateLimit({ windowMs: 15 * 60 * 1000, max: 5, message: { success: false, error: 'Muitas tentativas. Aguarde 15 minutos.' } });
const tratar = fn => (req, res) => fn(req, res).catch(err => {
    console.error('❌ [Reset2FA]', err.message);
    res.status(500).json({ success: false, error: 'Erro ao processar o pedido.' });
});
const erro = (res, status, error) => res.status(status).json({ success: false, error });

// Quem pede já acertou a senha (token temporário do 2FA). Só registra o pedido, não muda nada.
router.post('/solicitar', limite, tratar(async (req, res) => {
    const d = lerTemporario(req);
    if (!d) return erro(res, 401, 'Faça o login novamente.');
    const u = await User.findById(d.id).select('nome email role');
    if (!u) return erro(res, 404, 'Usuário não encontrado');
    await Reset2FA.updateOne({ userId: u._id }, { nome: u.nome, email: u.email, role: u.role, pedidoEm: new Date() }, { upsert: true });

    // avisa os super admins no sino (um aviso por solicitante)
    const nome = String(u.nome || u.email).replace(/[<>"'&]/g, '');
    const supers = await User.find({ role: 'super_admin', _id: { $ne: u._id } }).select('_id').lean();
    await Notificacao.deleteMany({ 'dados.tipoSolicitacao': '2fa_reset', 'dados.solicitanteId': String(u._id) });
    if (supers.length) await Notificacao.insertMany(supers.map(s => ({
        usuarioId: s._id, tipo: 'sistema', titulo: '🔐 Redefinição de autenticador', icone: '🔐', prioridade: 4,
        mensagem: `${nome} (${u.role}) perdeu o acesso ao autenticador.`,
        dados: { tipoSolicitacao: '2fa_reset', solicitanteId: String(u._id), solicitanteNome: nome }
    })));
    const rec = u.role === 'super_admin' ? await Recuperacao.findOne({ userId: u._id }).lean() : null;
    res.json({
        success: true,
        message: u.role !== 'super_admin' ? 'Pedido enviado. Procure o super admin para confirmar sua identidade.'
            : rec ? 'Responda às suas perguntas de recuperação.'
            : 'Você não cadastrou perguntas de recuperação. Use um código de backup ou peça a quem cuida do servidor.',
        perguntas: rec?.perguntas.map(p => p.pergunta)
    });
}));

// Super admin: senha (token temporário) + todas as respostas certas. 3 erros bloqueiam por 24 horas.
router.post('/recuperar', limite, tratar(async (req, res) => {
    const d = lerTemporario(req);
    if (!d) return erro(res, 401, 'Faça o login novamente.');
    const u = await User.findById(d.id).select('nome role');
    if (u?.role !== 'super_admin') return erro(res, 403, 'Disponível apenas para o super admin.');

    // a tentativa é contada antes de conferir, para envios simultâneos não passarem do limite
    const rec = await Recuperacao.findOneAndUpdate(
        { userId: u._id, erros: { $lt: 3 }, $or: [{ bloqueadoAte: null }, { bloqueadoAte: { $lt: new Date() } }] },
        { $inc: { erros: 1 } }, { new: true }
    );
    if (!rec) return erro(res, 429, 'Recuperação bloqueada ou não cadastrada.');

    // na 3ª tentativa o bloqueio já é gravado antes de conferir: se algo falhar no meio,
    // ele expira em 24 horas em vez de travar para sempre (acerto limpa o bloqueio)
    if (rec.erros >= 3) await Recuperacao.updateOne({ _id: rec._id }, { erros: 0, bloqueadoAte: new Date(Date.now() + 86400000) });

    const respostas = Array.isArray(req.body?.respostas) ? req.body.respostas : [];
    const certas = await Promise.all(rec.perguntas.map((p, i) => bcrypt.compare(normalizar(respostas[i]), p.respostaHash)));
    if (!rec.perguntas.length || !certas.every(Boolean)) {
        return erro(res, 400, 'Respostas não conferem.');
    }
    await Recuperacao.updateOne({ _id: rec._id }, { erros: 0, bloqueadoAte: null });
    await redefinir2FA(u._id);

    // avisa todos os super admins, inclusive o dono da conta
    const supers = await User.find({ role: 'super_admin' }).select('_id').lean();
    await Notificacao.insertMany(supers.map(s => ({
        usuarioId: s._id, tipo: 'sistema', titulo: '⚠️ Autenticador recuperado por perguntas', icone: '⚠️', prioridade: 4,
        mensagem: `O autenticador de ${String(u.nome).replace(/[<>"'&]/g, '')} foi redefinido por perguntas de recuperação.`
    })));
    res.json({ success: true });
}));

router.use(auth, (req, res, next) => {
    const d = jwt.decode(req.headers.authorization.split(' ')[1]);
    if (req.userRole !== 'super_admin' || d.impersonadoPor) return erro(res, 403, 'Somente o super admin.');
    next();
});

// O super admin redefine o próprio autenticador (troca de celular), confirmando a senha
router.post('/proprio', limite, tratar(async (req, res) => {
    const u = await User.findById(req.userId).select('+password');
    if (!u || !(await u.comparePassword(String(req.body?.senha || '')))) return erro(res, 400, 'Senha incorreta.');
    await redefinir2FA(u._id);
    res.json({ success: true });
}));

router.post('/:userId/aprovar', tratar(async (req, res) => {
    const { userId } = req.params;
    if (!mongoose.isValidObjectId(userId) || !(await User.exists({ _id: userId }))) return erro(res, 404, 'Usuário não encontrado.');
    if (userId === String(req.userId)) return erro(res, 400, 'Para o seu próprio usuário, confirme a senha.');
    await redefinir2FA(userId);
    res.json({ success: true });
}));

// O super admin cadastra as próprias perguntas, confirmando a senha
router.post('/perguntas', limite, tratar(async (req, res) => {
    const u = await User.findById(req.userId).select('+password');
    if (!u || !(await u.comparePassword(String(req.body?.senha || '')))) return erro(res, 400, 'Senha incorreta.');
    const itens = Array.isArray(req.body?.itens) ? req.body.itens : [];
    if (itens.length !== 3 || itens.some(i => String(i?.pergunta || '').trim().length < 10 || normalizar(i?.resposta).length < 4)) {
        return erro(res, 400, 'Preencha 3 perguntas (mínimo 10 letras) e 3 respostas (mínimo 4).');
    }
    const perguntas = await Promise.all(itens.map(async i => ({
        pergunta: String(i.pergunta).trim().slice(0, 200),
        respostaHash: await bcrypt.hash(normalizar(i.resposta), 12)
    })));
    await Recuperacao.updateOne({ userId: u._id }, { perguntas, erros: 0, bloqueadoAte: null }, { upsert: true });
    res.json({ success: true });
}));

module.exports = router;