// middleware/registrar-auditoria.js
// Grava quem fez o quê depois que a resposta é enviada. Nunca atrasa nem derruba a requisição.
const jwt = require('jsonwebtoken');
const mongoose = require('mongoose');
const Auditoria = require('../models/Auditoria');

// Nestes módulos as CONSULTAS também são registradas
const SENSIVEIS = [
    'psicologia', 'enfermaria', 'assistente-social', 'supervisao', 'aee',
    'acompanhamento', 'acompanhamento-compartilhado', 'atendimento-protagonismo',
    'gestao-atendimento', 'gestao-geral', 'lgpd', 'admin/banco-dados/colecao', 'admin/auditoria', 'ajuda/admin'
];
// Chamadas automáticas, que só fariam volume
const IGNORAR = /\/(progresso|registrar-localizacao|validar-camera(-stream)?|lida|marcar-todas-lidas)$|^\/api\/(push|onesignal)\b/;
const LOGIN = /^\/api\/(auth\/(login|2fa\/validate-totp|webauthn\/authenticate-verify)|biometria\/autenticar\/(concluir|nativo)|login-social\/[^/]+|inscricoes\/passkeys[^/]*\/autenticar\/concluir)$/;
const ACOES = { GET: 'consultou', POST: 'criou', PUT: 'alterou', PATCH: 'alterou', DELETE: 'excluiu' };

const consultasRecentes = new Map(); // evita repetir a mesma consulta a cada atualização de tela
const REPETIR_APOS = 5 * 60 * 1000;

const dentro = (caminho, prefixo) => caminho === `/api/${prefixo}` || caminho.startsWith(`/api/${prefixo}/`);

function moduloDe(caminho) {
    const p = caminho.split('/').filter(Boolean).slice(1); // tira "api"
    return (p[0] === 'admin' && p[1] ? `admin/${p[1]}` : p[0]) || 'geral';
}

// CPF, matrícula, e-mail e tokens que apareçam no endereço não são guardados
function limparRota(caminho) {
    return caminho.split('/').map(s => {
        if (/^[a-f0-9]{24}$/i.test(s)) return s;
        if (/^EP-[A-Z0-9]{7}$/i.test(s)) return ':protocolo'; // o protocolo dá acesso ao chamado
        return (/\d{6,}|@|%40/.test(s) || s.length > 40) ? ':valor' : s;
    }).join('/').slice(0, 200);
}

function mascarar(v) {
    const t = String(v || '');
    if (t.includes('@')) return t.replace(/^(.{2}).*(@.*)$/, '$1***$2');
    return t ? `***${t.slice(-3)}` : '';
}

function lerToken(req) {
    const token = (req.headers.authorization || '').split(' ')[1] || req.cookies?.auth_token;
    if (!token) return null;
    try {
        const d = jwt.verify(token, process.env.JWT_SECRET);
        return d.temp ? null : d;
    } catch (_) { return null; }
}

async function gravar(registro) {
    try {
        if (registro.userId && !mongoose.isValidObjectId(registro.userId)) delete registro.userId;
        if (registro.userId) {
            const u = await require('../models/User').findById(registro.userId).select('nome role').lean();
            if (u) { registro.nome = u.nome; registro.role = u.role; }
        }
        await Auditoria.create(registro);
    } catch (err) {
        console.warn('⚠️ Falha na auditoria:', err.message);
    }
}

module.exports = function registrarAuditoria(req, res, next) {
    const inicio = String(req.originalUrl).split('?')[0].replace(/\/+$/, '');
    const caminho = inicio.toLowerCase();
    if (!caminho.startsWith('/api/') || !ACOES[req.method] || IGNORAR.test(caminho)) return next();

    const ehLogin = req.method === 'POST' && LOGIN.test(caminho);
    const sensivel = SENSIVEIS.some(p => dentro(caminho, p));
    if (req.method === 'GET' && !sensivel) return next();

    const token = lerToken(req); // lido antes: o logout invalida a sessão durante a requisição

    res.once('finish', () => {
        const status = res.statusCode;
        let acao = ACOES[req.method];
        let quem = token;

        if (ehLogin) {
            if (req.usuarioAuditoria) { acao = 'entrou'; quem = req.usuarioAuditoria; }
            else if (status >= 400) acao = 'falha_login';
            else return; // etapa intermediária (2FA)
        } else if (caminho === '/api/auth/logout') {
            acao = 'saiu';
        } else if (status === 401 || status === 403) {
            if (!token) return; // robôs e sessões vencidas
            acao = 'negado';
        } else if (status >= 400) {
            return;
        }

        const userId = String(quem?.id || quem?._id || '') || undefined;

        if (acao === 'consultou') {
            const chave = `${userId}|${caminho}`;
            const agora = Date.now();
            if (agora - (consultasRecentes.get(chave) || 0) < REPETIR_APOS) return;
            if (consultasRecentes.size > 5000) consultasRecentes.clear();
            consultasRecentes.set(chave, agora);
        }

        const identificador = ehLogin ? mascarar(req.body?.email || req.body?.cpf) : '';
        gravar({
            userId,
            nome: quem?.nome || identificador || (userId ? undefined : 'Sem login'),
            role: quem?.role,
            acao,
            modulo: ehLogin || acao === 'saiu' ? 'acesso' : moduloDe(caminho),
            rota: limparRota(inicio),
            alvoId: inicio.split('/').reverse().find(s => /^[a-f0-9]{24}$/i.test(s)),
            status,
            ip: req.ip,
            porAdmin: token?.impersonadoPor
        });
    });
    next();
};
module.exports.limparRota = limparRota;