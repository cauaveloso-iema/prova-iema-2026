// ROUTES/APP-VERSAO.JS — montagem no server.js: app.use('/api/app/versao', ...)
const express = require('express');
const jwt = require('jsonwebtoken');
const logger = require('../utils/logger');
const servico = require('../services/app-versao-service');

const router = express.Router();

function somenteAdmin(req, res, next) {
    const token = req.headers.authorization?.split(' ')[1];
    if (!token) return res.status(401).json({ success: false, error: 'Token não fornecido' });
    jwt.verify(token, process.env.JWT_SECRET, (err, decoded) => {
        if (err || decoded.temp || !['admin', 'super_admin'].includes(decoded.role)) {
            return res.status(403).json({ success: false, error: 'Acesso restrito ao administrador' });
        }
        next();
    });
}

const tratar = fn => async (req, res) => {
    try {
        res.set('Cache-Control', 'no-store');
        res.json({ success: true, ...await fn(req, res) });
    } catch (error) {
        logger.error('❌ Erro na versão do app:', error);
        res.status(error.status || 500).json({ success: false, error: error.message });
    }
};
const invalido = msg => Object.assign(new Error(msg), { status: 400 });

// Público: o app consulta antes do login (e isso também dispara a detecção)
router.get('/', tratar(async () => {
    const app = await servico.obter();
    servico.verificar().catch(e => logger.warn('⚠️ Detecção de versão:', e.message));
    return {
        app: app?.versao ? { versao: app.versao, link: app.link, novidades: app.novidades, obrigatoria: app.obrigatoria } : null
    };
}));

router.get('/admin', somenteAdmin, tratar(async () => ({ app: await servico.obter() })));

router.post('/verificar', somenteAdmin, tratar(async () => ({ resultado: await servico.verificar(true) })));

router.put('/', somenteAdmin, tratar(async req => {
    const versao = String(req.body.versao || '').trim();
    const link = String(req.body.link || '').trim();
    const automatico = req.body.automatico === true;
    if (versao && !/^\d+(\.\d+)*$/.test(versao)) throw invalido('Versão inválida (ex.: 2.1)');
    if (!versao && !automatico) throw invalido('Informe a versão ou ligue a detecção automática');
    if (!/^https:\/\//.test(link)) throw invalido('O link precisa começar com https://');
    return servico.publicar({
        versao, link, automatico,
        novidades: String(req.body.novidades || '').trim().slice(0, 500),
        obrigatoria: req.body.obrigatoria === true,
        avisar: req.body.avisar === true
    });
}));

// Com o servidor acordado, confere o Drive sozinho
setInterval(() => servico.verificar().catch(e => logger.warn('⚠️ Detecção de versão:', e.message)), 15 * 60 * 1000).unref();

module.exports = router;