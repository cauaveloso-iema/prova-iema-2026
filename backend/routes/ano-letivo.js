// ============================================================================
// ROTA (autenticada) DO ANO LETIVO
// Arquivo: routes/ano-letivo.js   |   montada em /api/ano-letivo
// O frontend (js/ano-letivo.js) consulta aqui para saber se mostra o seletor.
// ============================================================================
const express = require('express');
const router = express.Router();
const jwt = require('jsonwebtoken');
const anoLetivoService = require('../services/ano-letivo-service');

const authenticateToken = (req, res, next) => {
  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.split(' ')[1];
  if (!token) return res.status(401).json({ success: false, error: 'Token não fornecido' });
  jwt.verify(token, process.env.JWT_SECRET, (err, user) => {
    if (err) return res.status(403).json({ success: false, error: 'Token inválido' });
    req.userId = user.id;
    req.userRole = user.role;
    next();
  });
};

router.get('/', authenticateToken, async (req, res) => {
  try {
    const cfg = await anoLetivoService.obterConfig();
    res.json({ success: true, ...cfg });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

module.exports = router;