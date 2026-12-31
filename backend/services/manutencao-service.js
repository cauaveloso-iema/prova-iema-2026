// ============================================================================
// MODO MANUTENÇÃO: só o super_admin continua usando o sistema
// ============================================================================
// O navegador não envia o token (Authorization) ao abrir páginas e iframes.
// Por isso o super_admin recebe também um cookie de liberação, que vai junto
// em toda requisição.
const jwt = require('jsonwebtoken');
const mongoose = require('mongoose');

const COOKIE = 'ep_manutencao';
const DURACAO_MS = 12 * 60 * 60 * 1000;
const TTL_MS = 30 * 1000;
const MENSAGEM_PADRAO = 'Sistema em manutenção. Volte mais tarde.';

// Continuam acessíveis para todos durante a manutenção
const ROTAS_LIVRES = [
    '/api/auth/', '/api/login', '/api/webauthn', '/api/health', '/api/test',
    '/api/sistema/status', '/api/cursos', '/api/eixos', '/api/app/versao',
    '/api/matriculas-autorizadas/verificar',
    '/login.html', '/register.html', '/recuperar-senha.html', '/trocar-senha.html',
    '/manutencao.html', '/eventos/', '/css/', '/js/', '/uploads/'
];

const cache = { ativo: false, mensagem: MENSAGEM_PADRAO, em: 0 };

async function obterConfig() {
    if (Date.now() - cache.em < TTL_MS) return cache;
    try {
        const Config = mongoose.model('Config');
        const [modo, msg] = await Promise.all([
            Config.findOne({ chave: 'sistema.modoManutencao' }).lean(),
            Config.findOne({ chave: 'sistema.manutencaoMensagem' }).lean()
        ]);
        cache.ativo = modo?.valor === true || modo?.valor === 'true';
        cache.mensagem = msg?.valor || MENSAGEM_PADRAO;
        cache.em = Date.now();
    } catch (error) {
        console.warn('⚠️ Erro ao buscar config de manutenção:', error.message);
    }
    return cache;
}

const segredoCookie = () => `${process.env.JWT_SECRET}:manutencao`;

function verificar(token, segredo) {
    try { return token ? jwt.verify(token, segredo) : null; } catch { return null; }
}

function lerBearer(req) {
    const dados = verificar(req.headers.authorization?.split(' ')[1], process.env.JWT_SECRET);
    return dados && !dados.temp ? dados : null;
}

const opcoesCookie = () => ({
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/'
});

function liberar(res, dados) {
    const restante = dados.exp ? dados.exp * 1000 - Date.now() : DURACAO_MS;
    const duracao = Math.max(1000, Math.min(restante, DURACAO_MS));
    const valor = jwt.sign({ id: dados.id, role: 'super_admin' }, segredoCookie(), {
        expiresIn: Math.ceil(duracao / 1000)
    });
    res.cookie(COOKIE, valor, { ...opcoesCookie(), maxAge: duracao });
}

const revogar = (res) => res.clearCookie(COOKIE, opcoesCookie());

// Quando o login devolve um token, já grava (ou apaga) o cookie
function observarLogin(req, res) {
    const enviar = res.json.bind(res);
    res.json = (corpo) => {
        const dados = verificar(corpo?.token, process.env.JWT_SECRET);
        if (dados && !dados.temp) {
            if (dados.role === 'super_admin') liberar(res, dados);
            else revogar(res);
        }
        return enviar(corpo);
    };
}

async function ehSuperAdmin(req, res) {
    // O token da requisição vale mais que o cookie (ex.: outro usuário no mesmo PC)
    const bearer = lerBearer(req);
    if (bearer) {
        if (bearer.role !== 'super_admin') {
            if (req.cookies?.[COOKIE]) revogar(res);
            return false;
        }
        if (!req.cookies?.[COOKIE]) liberar(res, bearer);
        return true;
    }

    if (verificar(req.cookies?.[COOKIE], segredoCookie())?.role === 'super_admin') return true;
    if (verificar(req.cookies?.auth_token, process.env.JWT_SECRET)?.role === 'super_admin') return true;

    if (req.session?.userId) {
        try {
            const user = await mongoose.model('User').findById(req.session.userId).select('role').lean();
            return user?.role === 'super_admin';
        } catch { return false; }
    }
    return false;
}

// Página entregue no lugar da solicitada: se houver um super_admin logado neste
// navegador, libera o acesso e recarrega; caso contrário, vai para a manutenção.
const PAGINA_VERIFICACAO = `<!DOCTYPE html>
<html lang="pt-BR"><head><meta charset="UTF-8"><title>Verificando acesso...</title></head>
<body><p style="font-family:sans-serif;text-align:center;margin-top:20vh">Verificando acesso...</p>
<script>
(async function () {
    var sair = function () { location.replace('/manutencao.html'); };
    try {
        var token = localStorage.getItem('auth_token');
        var chave = 'manut:' + location.pathname;
        var ultima = Number(sessionStorage.getItem(chave) || 0);
        if (!token || Date.now() - ultima < 5000) return sair();
        var r = await fetch('/api/sistema/liberar-manutencao', {
            method: 'POST', headers: { Authorization: 'Bearer ' + token }
        });
        if (!r.ok) return sair();
        sessionStorage.setItem(chave, String(Date.now()));
        location.reload();
    } catch (e) { sair(); }
})();
</script></body></html>`;

async function manutencaoMiddleware(req, res, next) {
    try {
        if (req.method === 'OPTIONS') return next();

        if (req.path === '/api/sistema/liberar-manutencao' && req.method === 'POST') {
            if (lerBearer(req)?.role !== 'super_admin') {
                revogar(res);
                return res.status(403).json({ success: false });
            }
            liberar(res, lerBearer(req));
            return res.json({ success: true });
        }

        if (req.path === '/api/auth/logout') revogar(res);
        if (req.method === 'POST' && /^\/api\/(auth|login|webauthn)/.test(req.path)) observarLogin(req, res);

        // Mantém o cookie do super_admin em dia, mesmo antes de ativar a manutenção
        const bearer = lerBearer(req);
        if (bearer?.role === 'super_admin' && !req.cookies?.[COOKIE] && req.path !== '/api/auth/logout') {
            liberar(res, bearer);
        }

        if (ROTAS_LIVRES.some(rota => req.path.startsWith(rota))) return next();

        const cfg = await obterConfig();
        if (!cfg.ativo) return next();

        const ehApi = req.path.startsWith('/api/');
        const ehPagina = req.method === 'GET' &&
            (req.path === '/' || req.path.endsWith('.html') ||
             String(req.headers.accept || '').includes('text/html'));

        // Imagens, fontes, manifest etc. não são bloqueados
        if (!ehApi && !ehPagina) return next();

        if (await ehSuperAdmin(req, res)) return next();

        res.set('Cache-Control', 'no-store');
        if (ehApi) {
            return res.status(503).json({ success: false, error: cfg.mensagem, modoManutencao: true });
        }
        return res.status(503).type('html').send(PAGINA_VERIFICACAO);
    } catch (error) {
        console.error('❌ Erro no middleware de manutenção:', error);
        next();
    }
}

module.exports = { manutencaoMiddleware, TTL_MANUTENCAO_MS: TTL_MS };