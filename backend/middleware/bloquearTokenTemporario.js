// O token temporário do 2FA (só a senha foi conferida) vale apenas nas rotas abaixo.
const jwt = require('jsonwebtoken');
const User = require('../models/User');

const PERMITIDAS = new Set([
  '/api/auth/login',
  '/api/auth/me',
  '/api/auth/2fa/status',
  '/api/auth/2fa/resend',
  '/api/auth/2fa/generate-qr',
  '/api/auth/2fa/verify-totp',
  '/api/auth/2fa/backup-codes',
  '/api/auth/webauthn/authenticate-options',
  '/api/auth/webauthn/authenticate-verify',
  '/api/biometria/autenticar/iniciar',
  '/api/biometria/autenticar/concluir',
  '/api/biometria/autenticar/nativo',
  '/api/backup/solicitar',
  '/api/auth/2fa/reset/solicitar',
  '/api/auth/2fa/reset/recuperar'
]);

function ler(token) {
  try {
    return jwt.verify(token, process.env.JWT_SECRET);
  } catch (_) {
    return null; // token inválido: a própria rota recusa
  }
}

// Sessão encerrada pelo admin (tokenVersion) ou conta desativada
async function encerrada(d) {
  // ignora tokens que não são de login de usuário (prova, eventos, "ver como")
  if (!d.id || !d.role || d.type || d.temp || d.impersonadoPor) return false;
  const u = await User.findById(d.id).select('ativo tokenVersion').lean();
  return !!u && (u.ativo === false || (u.tokenVersion || 0) !== (d.tokenVersion || 0));
}

module.exports = async function protegerSessao(req, res, next) {
  const tokens = [(req.headers.authorization || '').split(' ')[1], req.query && req.query.token];
  const dados = tokens.filter(Boolean).map(ler).filter(Boolean);
  const caminho = req.path.replace(/\/+$/, '');
  if (dados.some(d => d.temp) && !PERMITIDAS.has(caminho)) {
    return res.status(403).json({ success: false, error: 'Conclua a verificação em duas etapas.' });
  }
  // o login precisa funcionar mesmo com um token antigo no navegador
  if (!caminho.startsWith('/api/auth/login') && caminho.startsWith('/api/')) {
    try {
      for (const d of dados) {
        if (await encerrada(d)) {
          return res.status(401).json({ success: false, error: 'Sua sessão foi encerrada. Faça login novamente.', precisaLogin: true });
        }
      }
    } catch (err) {
      console.error('Erro ao conferir a sessão:', err.message); // não derruba o sistema se o banco falhar
    }
  }
  next();
};