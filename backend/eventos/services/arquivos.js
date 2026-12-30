// ============================================================================
// backend/eventos/services/arquivos.js
// Links temporários para documentos de inscritos e jurados.
// Sem a assinatura válida, /uploads/eventos/participantes|avaliadores não abre.
// ============================================================================
const crypto = require('crypto');
const path = require('path');

const VALIDADE_MS = 8 * 60 * 60 * 1000;
const PASTAS = /^\/uploads\/eventos\/(participantes|avaliadores)\//i;

const hmac = (caminho, exp) => crypto
    .createHmac('sha256', 'arquivos-eventos:' + process.env.JWT_SECRET)
    .update(`${caminho}|${exp}`).digest('hex');

const semAssinatura = (url) => (typeof url === 'string' ? url.split('?')[0] : url);

function assinar(url) {
    const caminho = semAssinatura(url);
    if (typeof caminho !== 'string' || !PASTAS.test(caminho)) return url;
    const exp = Date.now() + VALIDADE_MS;
    return `${caminho}?exp=${exp}&sig=${hmac(caminho, exp)}`;
}

const assinarMapa = (mapa) => Object.fromEntries(
    Object.entries(mapa || {}).map(([k, v]) => [k, assinar(v)]));

const limparMapa = (mapa) => (mapa && typeof mapa === 'object' && !Array.isArray(mapa)
    ? Object.fromEntries(Object.entries(mapa).map(([k, v]) => [k, semAssinatura(v)]))
    : mapa);

/** Middleware para app.use('/uploads', ...), ANTES do express.static. */
function protegerUploads(req, res, next) {
    let relativo;
    try { relativo = decodeURIComponent(req.path); }
    catch (_) { return res.status(400).end(); }
    // mesma normalização que o servidor de arquivos aplica (%2F, //, ./, ..)
    const caminho = path.posix.normalize('/uploads/' + relativo.replace(/\\/g, '/'));
    if (!PASTAS.test(caminho)) return next();

    const exp = Number(req.query.exp);
    const sig = Buffer.from(String(req.query.sig || ''));
    const esperado = Buffer.from(hmac(caminho, exp));
    if (!(exp > Date.now()) || sig.length !== esperado.length || !crypto.timingSafeEqual(sig, esperado)) {
        return res.status(403).type('text/plain; charset=utf-8')
            .send('Link expirado ou sem permissão. Abra o arquivo novamente pelo sistema.');
    }
    res.setHeader('Cache-Control', 'private, no-store');
    next();
}

module.exports = { assinar, assinarMapa, semAssinatura, limparMapa, protegerUploads };