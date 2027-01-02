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

// Só o necessário para fazer login continua aberto. Todo o resto é bloqueado
// para quem não é super_admin, inclusive as páginas públicas.
const ROTAS_LIVRES = [
    '/login.html', '/validar-2fa.html', '/recuperar-senha.html', '/trocar-senha.html',
    '/manutencao.html', '/offline.html', '/css/', '/js/', '/uploads/',
    '/api/auth/', '/api/login', '/api/webauthn', '/api/health', '/api/test',
    '/api/sistema/status', '/api/app/versao',
    // usadas pela tela do 2FA
    '/api/biometria/autenticar/', '/api/biometria/registrar/', '/api/biometria/minhas',
    '/api/biometria/app/registrar', '/api/backup/solicitar'
];

const CHAVES = ['modoManutencao', 'manutencaoMensagem', 'manutencaoPrevisao', 'manutencaoInicio', 'manutencaoFim', 'manutencaoAtivadaEm'];
const caches = new Map(); // um por escola

async function obterConfig() {
    const escola = require('./tenant').atual() || 'todas';
    let cache = caches.get(escola) || { valores: {}, em: 0 };
    if (Date.now() - cache.em >= TTL_MS) {
        try {
            const Config = mongoose.model('Config');
            const docs = await Promise.all(CHAVES.map(c => Config.findOne({ chave: `sistema.${c}` }).lean()));
            const valores = Object.fromEntries(CHAVES.map((c, i) => [c, docs[i]?.valor]));

            // Guarda quando a manutenção começou (para o tablet carregar igual para todos)
            const chave = 'sistema.manutencaoAtivadaEm';
            const marcada = String(valores.modoManutencao) === 'true';
            if (marcada && !valores.manutencaoInicio && !valores.manutencaoAtivadaEm) {
                await Config.updateOne({ chave },
                    { $setOnInsert: { valor: new Date().toISOString(), tipo: 'string', categoria: 'sistema' } },
                    { upsert: true });
                valores.manutencaoAtivadaEm = (await Config.findOne({ chave }).lean())?.valor;
            } else if (!marcada && valores.manutencaoAtivadaEm) {
                await Config.deleteOne({ chave });
                delete valores.manutencaoAtivadaEm;
            }
            cache = { valores, em: Date.now() };
            caches.set(escola, cache);
        } catch (error) {
            console.warn('⚠️ Erro ao buscar config de manutenção:', error.message);
        }
    }

    // Calculado a cada requisição, para o agendamento começar e terminar na hora certa
    const v = cache.valores;
    const agora = Date.now();
    const inicio = Date.parse(v.manutencaoInicio) || null;
    // A caixinha é a chave geral: desmarcada, as datas não têm efeito
    const marcada = v.modoManutencao === true || v.modoManutencao === 'true';
    // O término só alimenta o contador: quem desliga é a caixinha
    const ativo = marcada && (!inicio || agora >= inicio);
    return {
        ativo,
        mensagem: v.manutencaoMensagem || MENSAGEM_PADRAO,
        previsao: v.manutencaoPrevisao || v.manutencaoFim || null,
        iniciadaEm: ativo ? (v.manutencaoInicio || v.manutencaoAtivadaEm || null) : null,
        inicio: marcada && inicio && inicio > agora ? v.manutencaoInicio : null
    };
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

        // Responde aqui para considerar também o agendamento
        if (req.path === '/api/sistema/status' && req.method === 'GET') {
            const c = await obterConfig();
            res.set('Cache-Control', 'no-store');
            return res.json({ success: true, modoManutencao: c.ativo, mensagem: c.mensagem, previsao: c.previsao, inicio: c.inicio, iniciadaEm: c.iniciadaEm, agora: Date.now() });
        }

        if (req.path === '/api/auth/logout') revogar(res);
        if (req.method === 'POST' && /^\/api\/(auth|login|webauthn)/.test(req.path)) observarLogin(req, res);

        // Mantém o cookie do super_admin em dia, mesmo antes de ativar a manutenção
        const bearer = lerBearer(req);
        if (bearer?.role === 'super_admin' && !req.cookies?.[COOKIE] && req.path !== '/api/auth/logout') {
            liberar(res, bearer);
        }

        if (ROTAS_LIVRES.some(rota => req.path.startsWith(rota))) return next();
        if (req.path === '/') return next(); // a raiz só redireciona (login ou painel)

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