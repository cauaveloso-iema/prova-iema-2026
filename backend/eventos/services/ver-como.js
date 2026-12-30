// ============================================================================
// backend/eventos/services/ver-como.js
// Token do "Ver como" (super admin agindo por um usuário) e registro das
// alterações. Só abrir a tela não registra nada.
// ============================================================================

const jwt = require('jsonwebtoken');
const EventoAcessoAdmin = require('../models/EventoAcessoAdmin');

let logger = console;
try { logger = require('../../../utils/logger'); } catch (_) { }

function registrar(dados) {
    EventoAcessoAdmin.create(dados)
        .catch(e => logger.warn('⚠️ [VER-COMO] Não registrou o acesso:', e.message));
}

function gerarToken({ adminId, tipo, alvoId, email, nome }) {
    const payload = tipo === 'participante'
        ? { id: alvoId, type: 'participante_eventos', email }
        : { id: alvoId, type: 'avaliador_eventos' };
    return jwt.sign({ ...payload, impersonadoPor: String(adminId), perfil: tipo, nomeAlvo: nome },
        process.env.JWT_SECRET, { expiresIn: '2h' });
}

// Chamado pelos autenticadores: marca a requisição e anota o que foi alterado
function marcar(req, res, decoded) {
    if (!decoded.impersonadoPor) return;
    req.impersonadoPor = decoded.impersonadoPor;
    if (req.method === 'GET') return;
    res.on('finish', () => {
        if (res.statusCode >= 400) return;
        registrar({
            adminId: decoded.impersonadoPor,
            tipo: decoded.perfil,
            alvoId: String(decoded.id),
            alvoNome: decoded.nomeAlvo || '',
            acao: `${req.method} ${req.originalUrl.split('?')[0]}`
        });
    });
}

module.exports = { gerarToken, marcar };