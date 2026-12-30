// Exige login válido de uma conta ativa. exigirPerfil() = qualquer funcionário.
const jwt = require('jsonwebtoken');
const User = require('../models/User');

module.exports = function exigirPerfil(...perfis) {
  return async (req, res, next) => {
    try {
      const token = (req.headers.authorization || '').split(' ')[1];
      if (!token) return res.status(401).json({ success: false, error: 'Faça login' });
      const d = jwt.verify(token, process.env.JWT_SECRET);
      const u = !d.temp && d.id && await User.findById(d.id).select('role ativo tokenVersion');
      if (!u || u.ativo === false || (u.tokenVersion || 0) !== (d.tokenVersion || 0)) {
        return res.status(401).json({ success: false, error: 'Sessão inválida' });
      }
      if (perfis.length ? !perfis.includes(u.role) : u.role === 'aluno') {
        return res.status(403).json({ success: false, error: 'Acesso negado' });
      }
      req.userId = d.id;
      req.userRole = u.role;
      next();
    } catch (_) {
      res.status(401).json({ success: false, error: 'Sessão inválida ou expirada' });
    }
  };
};