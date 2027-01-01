// routes/auditoria.js — consulta da auditoria e pedidos LGPD (somente super_admin)
const express = require('express');
const mongoose = require('mongoose');
const jwt = require('jsonwebtoken');
const auth = require('../middleware/auth');
const Auditoria = require('../models/Auditoria');
const SolicitacaoLGPD = require('../models/SolicitacaoLGPD');
const { decrypt } = require('../utils/crypto-utils');

const router = express.Router();

router.use(auth, (req, res, next) => {
    const d = jwt.decode(req.headers.authorization.split(' ')[1]);
    if (req.userRole !== 'super_admin' || d.impersonadoPor) {
        return res.status(403).json({ success: false, error: 'Somente o super admin pode ver a auditoria.' });
    }
    next();
});

const tratar = fn => (req, res) => fn(req, res).catch(err => {
    console.error('❌ [Auditoria]', err.message);
    res.status(500).json({ success: false, error: 'Erro ao consultar a auditoria.' });
});

function montarFiltro(q) {
    const f = {};
    const texto = String(q.usuario || '').trim().slice(0, 60);
    if (texto) f.nome = { $regex: texto.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), $options: 'i' };
    if (q.acao) f.acao = String(q.acao);
    if (q.modulo) f.modulo = String(q.modulo);
    const dia = v => /^\d{4}-\d{2}-\d{2}$/.test(v || '') ? v : null;
    // datas no fuso do Maranhão (UTC-3)
    if (dia(q.de)) f.em = { $gte: new Date(`${q.de}T00:00:00-03:00`) };
    if (dia(q.ate)) f.em = { ...f.em, $lte: new Date(`${q.ate}T23:59:59.999-03:00`) };
    return f;
}

router.get('/', tratar(async (req, res) => {
    const page = Math.max(parseInt(req.query.page) || 1, 1);
    const filtro = montarFiltro(req.query);
    const [registros, total, modulos, stats] = await Promise.all([
        Auditoria.find(filtro).sort({ em: -1 }).skip((page - 1) * 50).limit(50).lean(),
        Auditoria.countDocuments(filtro),
        Auditoria.distinct('modulo'),
        mongoose.connection.db.command({ collStats: Auditoria.collection.name }).catch(() => null)
    ]);
    res.json({
        success: true, registros, total, page, paginas: Math.ceil(total / 50), modulos: modulos.sort(),
        dias: Auditoria.DIAS_RETENCAO,
        tamanhoMB: stats ? +(((stats.storageSize || 0) + (stats.totalIndexSize || 0)) / 1048576).toFixed(2) : null
    });
}));

// célula que começa com = + - @ vira fórmula no Excel
const celula = v => {
    let t = String(v ?? '');
    if (/^[=+\-@\t\r]/.test(t)) t = `'${t}`;
    return `"${t.replace(/"/g, '""')}"`;
};

router.get('/exportar', tratar(async (req, res) => {
    const itens = await Auditoria.find(montarFiltro(req.query)).sort({ em: -1 }).limit(10000).lean();
    const linhas = itens.map(r => [
        r.em.toLocaleString('pt-BR', { timeZone: 'America/Fortaleza' }),
        r.nome, r.role, r.acao, r.modulo, r.rota, r.alvoId, r.status, r.ip, r.porAdmin
    ].map(celula).join(';'));
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="auditoria.csv"');
    res.send('\uFEFF' + ['Data;Usuário;Perfil;Ação;Módulo;Rota;Registro;Status;IP;Via admin', ...linhas].join('\r\n'));
}));

router.get('/solicitacoes', tratar(async (req, res) => {
    const itens = await SolicitacaoLGPD.find().sort({ status: 1, createdAt: -1 }).limit(200).lean();
    res.json({
        success: true,
        solicitacoes: itens.map(s => ({ ...s, cpf: decrypt(s.cpf), detalhes: decrypt(s.detalhes) }))
    });
}));

router.put('/solicitacoes/:id/respondida', tratar(async (req, res) => {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ success: false, error: 'ID inválido' });
    const item = await SolicitacaoLGPD.findByIdAndUpdate(req.params.id, {
        status: 'respondida', respondidaEm: new Date(), respondidaPor: req.userNome,
        expiraEm: new Date(Date.now() + Auditoria.DIAS_RETENCAO * 86400000)
    });
    if (!item) return res.status(404).json({ success: false, error: 'Pedido não encontrado' });
    res.json({ success: true });
}));

module.exports = router;