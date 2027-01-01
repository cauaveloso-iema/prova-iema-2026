// backend/middleware/auth.js
const jwt = require('jsonwebtoken');
const User = require('../models/User');

// Exige login completo e respeita sessões encerradas (tokenVersion) e contas desativadas.
module.exports = async (req, res, next) => {
    const token = (req.headers['authorization'] || '').split(' ')[1];
    if (!token) {
        return res.status(401).json({ success: false, error: 'Acesso negado. Token não fornecido.' });
    }
    try {
        const d = jwt.verify(token, process.env.JWT_SECRET);
        const u = !d.temp && await User.findById(d.id).select('role ativo tokenVersion');
        if (!u || u.ativo === false || (u.tokenVersion || 0) !== (d.tokenVersion || 0)) {
            return res.status(401).json({ success: false, error: 'Sessão inválida. Faça login novamente.' });
        }
        req.userId = d.id;
        req.userRole = u.role;
        req.userNome = d.nome;
        next();
    } catch (_) {
        res.status(403).json({ success: false, error: 'Token inválido ou expirado.' });
    }
};