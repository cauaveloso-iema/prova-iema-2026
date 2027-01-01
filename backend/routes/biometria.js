// ============================================================================
// ROUTES/BIOMETRIA.JS
// ============================================================================
// Descrição: Rotas de biometria usadas no 2FA.
//
// Dois tipos de credencial (campo `tipo` no model):
//   - 'webauthn' → passkey real do NAVEGADOR (assinatura verificada no servidor)
//   - 'app'      → biometria NATIVA do aplicativo Kodular (atalho de conveniência)
//
// Fluxo navegador:
//   1) Login por senha → backend emite "2fa_token" (JWT temporário)
//   2) /autenticar/iniciar (ambiente: 'navegador') → challenge
//   3) Usuário confirma com digital/rosto/PIN
//   4) /autenticar/concluir → valida assinatura e devolve JWT final
//
// Fluxo app (Kodular):
//   1) /autenticar/iniciar (ambiente: 'app') → só confirma que há registro 'app'
//   2) App abre Biometric_Prompt nativo
//   3) /autenticar/nativo → emite JWT final
//
// ⚠️ LIMITE DO FLUXO 'app': o servidor NÃO consegue provar que a digital foi
// lida no aparelho. Por isso:
//   - há rate limit em /autenticar/nativo
//   - é possível bloquear admin/super_admin com BIOMETRIA_APP_BLOQUEAR_ADMIN=1
//
// Model:  models/BiometriaSistema.js
// Utils:  utils/passkeyCrypto.js
// ============================================================================
'use strict';

const express = require('express');
const router = express.Router();
const jwt = require('jsonwebtoken');
const crypto = require('crypto');

// ============================================================================
// IMPORTS COM FALLBACK SEGURO
// ============================================================================

let BiometriaSistema;
try {
    BiometriaSistema = require('../models/BiometriaSistema');
} catch (err) {
    console.error('❌ [BIOMETRIA] Não foi possível carregar models/BiometriaSistema.js:');
    console.error('   ', err.message);
    throw err;
}

let User = null;
try {
    User = require('../models/User');
} catch (_) {
    try {
        User = require('../models/Usuario');
    } catch (_) {
        console.warn('⚠️ [BIOMETRIA] Model de usuário não encontrado (User/Usuario). Usando apenas dados do JWT.');
        User = null;
    }
}

let passkeyCrypto;
try {
    passkeyCrypto = require('../utils/passkeyCrypto');
} catch (_) {
    try {
        passkeyCrypto = require('../inscricoes/utils/passkeyCrypto');
    } catch (err) {
        console.error('❌ [BIOMETRIA] passkeyCrypto não encontrado em:');
        console.error('   - utils/passkeyCrypto.js');
        console.error('   - inscricoes/utils/passkeyCrypto.js');
        throw err;
    }
}

let logger;
try {
    logger = require('../utils/logger');
} catch (_) {
    logger = {
        info: (...a) => console.log('ℹ️', ...a),
        warn: (...a) => console.warn('⚠️', ...a),
        error: (...a) => console.error('❌', ...a)
    };
}

// ============================================================================
// CONFIGURAÇÕES
// ============================================================================
const JWT_SECRET = process.env.JWT_SECRET;
const TOKEN_FINAL_TTL = '7d';

// Se '1', admin e super_admin NÃO podem usar a biometria nativa do app
// (recomendado em produção; desligado por padrão para facilitar testes).
const BLOQUEAR_ADMIN_NO_APP = process.env.BIOMETRIA_APP_BLOQUEAR_ADMIN === '1';

function ehRoleAdmin(role) {
    return role === 'admin' || role === 'super_admin';
}

function obterRpId(req) {
    const host = (req.headers['x-forwarded-host'] || req.headers.host || 'localhost')
        .split(',')[0].split(':')[0].trim();
    const configurado = process.env.WEBAUTHN_RP_ID;
    // Só usa o valor configurado se ele for o próprio host ou um sufixo dele
    if (configurado && (host === configurado || host.endsWith('.' + configurado))) {
        return configurado;
    }
    return host;
}

function obterOrigin(req) {
    const host = (req.headers['x-forwarded-host'] || req.headers.host || '')
        .split(',')[0].trim();
    const proto = (req.headers['x-forwarded-proto'] || req.protocol || 'https')
        .split(',')[0].trim();
    return `${proto}://${host}`;
}

function obterRpName() {
    return process.env.WEBAUTHN_RP_NAME || 'IEMA EducaPleno';
}

// ============================================================================
// RATE LIMIT SIMPLES (em memória) — usado em /autenticar/nativo
// ============================================================================
const _tentativasNativo = new Map(); // chave -> { count, resetEm }
const NATIVO_MAX_TENTATIVAS = 5;
const NATIVO_JANELA_MS = 5 * 60 * 1000;

function nativoExcedeuLimite(chave) {
    const agora = Date.now();
    const reg = _tentativasNativo.get(chave);
    if (!reg || reg.resetEm < agora) {
        _tentativasNativo.set(chave, { count: 1, resetEm: agora + NATIVO_JANELA_MS });
        return false;
    }
    reg.count += 1;
    return reg.count > NATIVO_MAX_TENTATIVAS;
}

// Limpeza periódica para não crescer indefinidamente
setInterval(() => {
    const agora = Date.now();
    for (const [k, v] of _tentativasNativo) {
        if (v.resetEm < agora) _tentativasNativo.delete(k);
    }
}, 10 * 60 * 1000).unref();

// ============================================================================
// MIDDLEWARES
// ============================================================================

function autenticarJWT(req, res, next) {
    try {
        const auth = req.headers.authorization || '';
        const token = auth.startsWith('Bearer ') ? auth.slice(7) : null;

        if (!token) {
            return res.status(401).json({ success: false, error: 'Token ausente.' });
        }

        req.user = jwt.verify(token, JWT_SECRET);
        next();
    } catch (_) {
        return res.status(401).json({ success: false, error: 'Token inválido ou expirado.' });
    }
}

function exigirAdmin(req, res, next) {
    if (!ehRoleAdmin(req.user?.role)) {
        return res.status(403).json({ success: false, error: 'Acesso restrito a administradores.' });
    }
    next();
}

function autenticar2FA(req, res, next) {
    try {
        const auth = req.headers.authorization || '';
        const token = auth.startsWith('Bearer ') ? auth.slice(7) : null;

        if (!token) {
            return res.status(401).json({ success: false, error: 'Token 2FA ausente.' });
        }

        let payload;
        try {
            payload = jwt.verify(token, JWT_SECRET);
        } catch (_) {
            return res.status(401).json({ success: false, error: 'Token 2FA inválido/expirado.' });
        }

        if (!payload.id) {
            return res.status(400).json({ success: false, error: 'userId ausente no token.' });
        }

        req.twoFA = payload;
        next();
    } catch (err) {
        logger.error('❌ [BIOMETRIA] autenticar2FA:', err);
        return res.status(500).json({ success: false, error: 'Falha ao validar token 2FA.' });
    }
}

// ============================================================================
// HELPERS
// ============================================================================

function validarClientData(req, credentialResponse, tipoEsperado, challengeEsperado) {
    let clientData;
    try {
        const buf = passkeyCrypto.b64urlDecode(credentialResponse.clientDataJSON);
        clientData = JSON.parse(buf.toString('utf8'));
    } catch (_) {
        return { ok: false, error: 'clientDataJSON inválido.' };
    }

    if (clientData.type !== tipoEsperado) {
        return { ok: false, error: `Tipo de cerimônia inválido (esperado ${tipoEsperado}).` };
    }
    if (clientData.challenge !== challengeEsperado) {
        return { ok: false, error: 'Challenge não confere.' };
    }
    if (clientData.origin !== obterOrigin(req)) {
        return { ok: false, error: 'Origin não confere.' };
    }

    return { ok: true, clientData };
}

function calcularRedirect(role) {
    if (role === 'super_admin') return '/admin.html';
    if (role === 'admin') return '/admin-simples.html';
    if (role === 'professor') return '/index.html';
    if (role === 'aluno') return '/aluno.html';
    return '/login.html';
}

// ============================================================================
// ROTA: CADASTRAR PASSKEY (NAVEGADOR) — INICIAR
// ============================================================================
router.post('/registrar/iniciar', autenticarJWT, async (req, res) => {
    try {
        const userId = req.user.id;
        if (!userId) {
            return res.status(400).json({ success: false, error: 'userId ausente no token.' });
        }

        const challenge = passkeyCrypto.gerarChallenge();

        // ObjectId tem 12 bytes (24 hex). user.id do WebAuthn aceita até 64 bytes.
        const userIdBuf = Buffer.from(String(userId).padEnd(24, '0').slice(0, 24), 'hex');

        const userNome = req.user.nome || 'Usuário';
        const userEmail = req.user.email || '';

        // Exclui apenas passkeys WebAuthn já cadastradas (ignora registros 'app')
        const credenciaisExistentes = await BiometriaSistema
            .find({ userId, ativo: true, tipo: { $ne: 'app' } })
            .select('credentialId')
            .lean();

        logger.info(`🔐 [BIOMETRIA] Registro iniciado — user ${userNome} (${userId})`);

        res.json({
            success: true,
            opcoes: {
                challenge,
                rp: {
                    name: obterRpName(),
                    id: obterRpId(req)
                },
                user: {
                    id: passkeyCrypto.b64urlEncode(userIdBuf),
                    name: userEmail || String(userId),
                    displayName: userNome
                },
                pubKeyCredParams: [
                    { type: 'public-key', alg: -7 },   // ES256
                    { type: 'public-key', alg: -257 }  // RS256
                ],
                authenticatorSelection: {
                    userVerification: 'required',
                    residentKey: 'required',
                    requireResidentKey: true
                },
                timeout: 60000,
                attestation: 'none',
                excludeCredentials: credenciaisExistentes.map(c => ({
                    id: c.credentialId,
                    type: 'public-key'
                }))
            },
            _challenge: challenge
        });
    } catch (err) {
        logger.error('❌ [BIOMETRIA] registrar/iniciar:', err);
        res.status(500).json({ success: false, error: 'Falha ao iniciar cadastro de biometria.' });
    }
});

// ============================================================================
// ROTA: CADASTRAR PASSKEY (NAVEGADOR) — CONCLUIR
// ============================================================================
router.post('/registrar/concluir', autenticarJWT, async (req, res) => {
    try {
        const userId = req.user.id;
        const { credential, challenge, deviceLabel } = req.body || {};

        if (!credential || !credential.response) {
            return res.status(400).json({ success: false, error: 'Credencial ausente.' });
        }
        if (!challenge) {
            return res.status(400).json({ success: false, error: 'Challenge ausente.' });
        }

        const check = validarClientData(req, credential.response, 'webauthn.create', challenge);
        if (!check.ok) {
            return res.status(400).json({ success: false, error: check.error });
        }

        let extraido;
        try {
            extraido = passkeyCrypto.extrairChavePublicaDaAttestation(
                credential.response.attestationObject
            );
        } catch (e) {
            return res.status(400).json({ success: false, error: 'Attestation inválida: ' + e.message });
        }

        const existente = await BiometriaSistema
            .findOne({ credentialId: extraido.credentialId })
            .lean();

        if (existente) {
            return res.status(409).json({ success: false, error: 'Esta passkey já está registrada.' });
        }

        const doc = new BiometriaSistema({
            userId,
            userNome: req.user.nome || '',
            userRole: req.user.role || '',
            tipo: 'webauthn',
            credentialId: extraido.credentialId,
            publicKeyJwk: extraido.publicKeyJwk,
            alg: extraido.publicKeyJwk.alg || -7,
            counter: 0,
            transports: credential.response.transports || [],
            aaguid: extraido.aaguid || '',
            attestationType: 'none',
            userVerification: 'required',
            deviceLabel: (deviceLabel || 'Navegador').slice(0, 120),
            ip: req.ip || '',
            userAgent: req.headers['user-agent'] || ''
        });

        await doc.save();

        logger.info(`✅ [BIOMETRIA] Passkey cadastrada — ${req.user.nome} (${doc.deviceLabel})`);

        res.status(201).json({
            success: true,
            mensagem: 'Biometria cadastrada com sucesso!',
            credentialId: doc.credentialId
        });
    } catch (err) {
        if (err && (err.code === 11000 || /duplicate key/i.test(err.message || ''))) {
            return res.status(409).json({ success: false, error: 'Credencial já registrada.' });
        }
        logger.error('❌ [BIOMETRIA] registrar/concluir:', err);
        res.status(500).json({ success: false, error: 'Falha ao concluir cadastro de biometria.' });
    }
});

// ============================================================================
// ROTA: CADASTRAR BIOMETRIA DO APP (NATIVA)
// ============================================================================
/**
 * POST /api/biometria/app/registrar
 * Requer: JWT completo (2FA já concluído).
 * Cria um marcador 'app' para o usuário (sem chave pública).
 */
router.post('/app/registrar', autenticarJWT, async (req, res) => {
    try {
        const userId = req.user.id;

        if (BLOQUEAR_ADMIN_NO_APP && ehRoleAdmin(req.user.role)) {
            return res.status(403).json({
                success: false,
                error: 'Contas de administrador não podem usar biometria do app. Use SMS/QR/backup ou o navegador.'
            });
        }

        const existente = await BiometriaSistema
            .findOne({ userId, tipo: 'app', ativo: true })
            .lean();
        if (existente) {
            return res.json({ success: true, jaExistia: true });
        }

        await BiometriaSistema.create({
            userId,
            userNome: req.user.nome || '',
            userRole: req.user.role || '',
            tipo: 'app',
            credentialId: 'app-' + crypto.randomBytes(24).toString('base64url'),
            deviceLabel: 'App Android (biometria nativa)',
            ip: req.ip || '',
            userAgent: req.headers['user-agent'] || ''
        });

        logger.info(`✅ [BIOMETRIA] Biometria do app ativada — ${req.user.nome}`);
        res.status(201).json({ success: true });
    } catch (err) {
        logger.error('❌ [BIOMETRIA] app/registrar:', err);
        res.status(500).json({ success: false, error: 'Falha ao ativar biometria do app.' });
    }
});

// ============================================================================
// ROTA: AUTENTICAR COM BIOMETRIA — INICIAR
// ============================================================================
/**
 * POST /api/biometria/autenticar/iniciar
 * Requer: 2fa_token
 * Body: { ambiente: 'app' | 'navegador' }
 *
 * - 'navegador' → retorna challenge + allowCredentials (só passkeys webauthn)
 * - 'app'       → retorna { tipo: 'app' } se houver registro do app
 * - sem credencial do ambiente → 404 NO_CREDENTIALS
 */
router.post('/autenticar/iniciar', autenticar2FA, async (req, res) => {
    try {
        const userId = req.twoFA.id;
        const tipoApp = req.body?.ambiente === 'app';

        const creds = await BiometriaSistema
            .find({ userId, ativo: true, tipo: tipoApp ? 'app' : { $ne: 'app' } })
            .select('credentialId transports')
            .lean();

        if (creds.length === 0) {
            return res.status(404).json({
                success: false,
                codigo: 'NO_CREDENTIALS',
                error: 'Nenhuma biometria cadastrada para este ambiente.'
            });
        }

        if (tipoApp) {
            if (BLOQUEAR_ADMIN_NO_APP && ehRoleAdmin(req.twoFA.role)) {
                return res.status(404).json({
                    success: false,
                    codigo: 'NO_CREDENTIALS',
                    error: 'Biometria do app indisponível para este perfil.'
                });
            }
            return res.json({ success: true, tipo: 'app' });
        }

        const challenge = passkeyCrypto.gerarChallenge();

        res.json({
            success: true,
            opcoes: {
                challenge,
                rpId: obterRpId(req),
                timeout: 60000,
                userVerification: 'required',
                allowCredentials: creds.map(c => ({
                    id: c.credentialId,
                    type: 'public-key',
                    transports: c.transports || []
                }))
            },
            _challenge: challenge
        });
    } catch (err) {
        logger.error('❌ [BIOMETRIA] autenticar/iniciar:', err);
        res.status(500).json({ success: false, error: 'Falha ao iniciar autenticação por biometria.' });
    }
});

// ============================================================================
// ROTA: AUTENTICAR COM PASSKEY (NAVEGADOR) — CONCLUIR
// ============================================================================
router.post('/autenticar/concluir', autenticar2FA, async (req, res) => {
    try {
        const userId = req.twoFA.id;
        const { credential, challenge } = req.body || {};

        if (!credential || !credential.response) {
            return res.status(400).json({ success: false, error: 'Credencial ausente.' });
        }
        if (!challenge) {
            return res.status(400).json({ success: false, error: 'Challenge ausente.' });
        }

        const credIdRaw = credential.rawId || credential.id;
        if (!credIdRaw) {
            return res.status(400).json({ success: false, error: 'rawId ausente.' });
        }

        // Só credenciais WebAuthn (nunca as do tipo 'app')
        const doc = await BiometriaSistema.findOne({
            userId,
            credentialId: credIdRaw,
            ativo: true,
            tipo: { $ne: 'app' }
        });

        if (!doc) {
            return res.status(404).json({
                success: false,
                codigo: 'NO_CREDENTIALS',
                error: 'Credencial não encontrada para este usuário.'
            });
        }

        const check = validarClientData(req, credential.response, 'webauthn.get', challenge);
        if (!check.ok) {
            return res.status(400).json({ success: false, error: check.error });
        }

        const assinaturaOk = passkeyCrypto.verificarAssertion({
            publicKeyJwk: doc.publicKeyJwk,
            clientDataJSON: credential.response.clientDataJSON,
            authenticatorData: credential.response.authenticatorData,
            signature: credential.response.signature
        });

        if (!assinaturaOk) {
            return res.status(401).json({ success: false, error: 'Assinatura inválida.' });
        }

        // Counter (anti-replay básico)
        try {
            const authDataBuf = passkeyCrypto.b64urlDecode(credential.response.authenticatorData);
            const novoCounter = authDataBuf.readUInt32BE(33);
            if (novoCounter > 0 && novoCounter <= doc.counter) {
                return res.status(401).json({ success: false, error: 'Counter inválido (possível replay).' });
            }
            doc.counter = novoCounter;
        } catch (_) {
            // Alguns autenticadores não incrementam counter
        }

        doc.ultimoUsoEm = new Date();
        await doc.save();

        let userDoc = null;
        if (User) {
            try { userDoc = await User.findById(userId).lean(); } catch (_) { /* silencioso */ }
        }

        const userRole = userDoc?.role || req.twoFA.role || 'aluno';
        const userNome = userDoc?.nome || req.twoFA.nome || 'Usuário';
        const userEmail = userDoc?.email || req.twoFA.email || '';

        const novoToken = jwt.sign(
            { id: String(userId), nome: userNome, email: userEmail, role: userRole, tokenVersion: userDoc?.tokenVersion || 0 },
            JWT_SECRET,
            { expiresIn: TOKEN_FINAL_TTL }
        );

        req.usuarioAuditoria = { _id: userId, nome: userNome, role: userRole };
        logger.info(`✅ [BIOMETRIA] Login por passkey — ${userNome} (${userRole})`);

        res.json({
            success: true,
            token: novoToken,
            user: { id: String(userId), nome: userNome, email: userEmail, role: userRole },
            redirectTo: calcularRedirect(userRole)
        });
    } catch (err) {
        logger.error('❌ [BIOMETRIA] autenticar/concluir:', err);
        res.status(500).json({ success: false, error: 'Falha na autenticação por biometria.' });
    }
});

// ============================================================================
// ROTA: AUTENTICAR COM BIOMETRIA NATIVA DO APP (KODULAR)
// ============================================================================
/**
 * POST /api/biometria/autenticar/nativo
 * Requer: 2fa_token + usuário com registro tipo 'app' ativo.
 *
 * ⚠️ O servidor não consegue provar que a digital foi lida no aparelho.
 * Mitigações: rate limit, bloqueio opcional de admin, registro só após 2FA completo.
 */
router.post('/autenticar/nativo', autenticar2FA, async (req, res) => {
    try {
        const userId = String(req.twoFA.id);

        if (nativoExcedeuLimite(`${userId}|${req.ip}`)) {
            return res.status(429).json({
                success: false,
                error: 'Muitas tentativas. Aguarde alguns minutos ou use um código.'
            });
        }

        const cred = await BiometriaSistema.findOne({ userId, ativo: true, tipo: 'app' });
        if (!cred) {
            return res.status(404).json({
                success: false,
                codigo: 'NO_CREDENTIALS',
                error: 'Nenhuma biometria do app cadastrada.'
            });
        }

        let userDoc = null;
        if (User) {
            try { userDoc = await User.findById(userId).lean(); } catch (_) { /* silencioso */ }
        }

        const role = userDoc?.role || req.twoFA.role || 'aluno';
        const nome = userDoc?.nome || req.twoFA.nome || 'Usuário';
        const email = userDoc?.email || req.twoFA.email || '';

        if (BLOQUEAR_ADMIN_NO_APP && ehRoleAdmin(role)) {
            return res.status(403).json({
                success: false,
                error: 'Contas de administrador devem usar um código (SMS/QR/backup).'
            });
        }

        cred.ultimoUsoEm = new Date();
        await cred.save();

        const novoToken = jwt.sign(
            { id: userId, nome, email, role, tokenVersion: userDoc?.tokenVersion || 0 },
            JWT_SECRET,
            { expiresIn: TOKEN_FINAL_TTL }
        );

        req.usuarioAuditoria = { _id: userId, nome, role };
        logger.info(`✅ [BIOMETRIA] Login por biometria do app — ${nome} (${role})`);

        res.json({
            success: true,
            token: novoToken,
            user: { id: userId, nome, email, role },
            redirectTo: calcularRedirect(role)
        });
    } catch (err) {
        logger.error('❌ [BIOMETRIA] autenticar/nativo:', err);
        res.status(500).json({ success: false, error: 'Falha na autenticação nativa.' });
    }
});

// ============================================================================
// ROTA: LISTAR MINHAS BIOMETRIAS
// ============================================================================
router.get('/minhas', autenticarJWT, async (req, res) => {
    try {
        const lista = await BiometriaSistema
            .find({ userId: req.user.id })
            .select('-publicKeyJwk -challengeAtual -challengeExpiraEm')
            .sort({ createdAt: -1 })
            .lean();

        res.json({ success: true, biometrias: lista });
    } catch (err) {
        logger.error('❌ [BIOMETRIA] /minhas:', err);
        res.status(500).json({ success: false, error: err.message });
    }
});

// ============================================================================
// ROTA: REVOGAR MINHA BIOMETRIA
// ============================================================================
router.delete('/:id', autenticarJWT, async (req, res) => {
    try {
        const doc = await BiometriaSistema.findOneAndUpdate(
            { _id: req.params.id, userId: req.user.id },
            { ativo: false },
            { new: true }
        );

        if (!doc) {
            return res.status(404).json({ success: false, error: 'Biometria não encontrada.' });
        }

        logger.info(`🔒 [BIOMETRIA] Revogada pelo próprio usuário — ${doc.userNome} (${doc.deviceLabel})`);

        res.json({ success: true, mensagem: 'Biometria revogada.' });
    } catch (err) {
        logger.error('❌ [BIOMETRIA] DELETE /:id:', err);
        res.status(500).json({ success: false, error: err.message });
    }
});

// ============================================================================
// ADMIN — LISTAR TODAS AS BIOMETRIAS
// ============================================================================
/**
 * GET /api/biometria/admin
 * Query: pagina, limite, busca, role, ativo ('sim'|'nao'), tipo ('webauthn'|'app')
 */
router.get('/admin', autenticarJWT, exigirAdmin, async (req, res) => {
    try {
        const pagina = Math.max(1, parseInt(req.query.pagina, 10) || 1);
        const limite = Math.min(100, Math.max(5, parseInt(req.query.limite, 10) || 20));
        const filtro = {};

        if (req.query.busca) {
            const termo = String(req.query.busca).trim();
            const rx = new RegExp(termo.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
            filtro.$or = [
                { userNome: rx },
                { deviceLabel: rx },
                { credentialId: rx }
            ];
        }

        if (req.query.role && req.query.role !== 'todos') {
            filtro.userRole = req.query.role;
        }

        if (req.query.ativo === 'sim') filtro.ativo = true;
        if (req.query.ativo === 'nao') filtro.ativo = false;

        if (req.query.tipo === 'app') filtro.tipo = 'app';
        if (req.query.tipo === 'webauthn') filtro.tipo = { $ne: 'app' };

        const [total, docs, stats] = await Promise.all([
            BiometriaSistema.countDocuments(filtro),
            BiometriaSistema.find(filtro)
                .sort({ createdAt: -1 })
                .skip((pagina - 1) * limite)
                .limit(limite)
                .select('-publicKeyJwk -challengeAtual -challengeExpiraEm')
                .lean(),
            (async () => {
                const [totalGeral, ativas, revogadas, usuariosUnicos] = await Promise.all([
                    BiometriaSistema.countDocuments({}),
                    BiometriaSistema.countDocuments({ ativo: true }),
                    BiometriaSistema.countDocuments({ ativo: false }),
                    BiometriaSistema.distinct('userId')
                ]);
                return {
                    total: totalGeral,
                    ativas,
                    revogadas,
                    usuariosComPasskey: usuariosUnicos.length
                };
            })()
        ]);

        const rolesDisponiveis = await BiometriaSistema.distinct('userRole', { userRole: { $ne: '' } });

        // Fotos de perfil dos usuários desta página (uma única consulta, sem repetir usuários)
        const fotosPorUsuario = {};
        if (User) {
            try {
                const idsUnicos = [...new Set(docs.map(d => String(d.userId)).filter(Boolean))];
                if (idsUnicos.length) {
                    const usuarios = await User.find({ _id: { $in: idsUnicos } })
                        .select('fotoPerfil')
                        .lean();
                    usuarios.forEach(u => { fotosPorUsuario[String(u._id)] = u.fotoPerfil || ''; });
                }
            } catch (e) {
                logger.warn(`⚠️ [BIOMETRIA-ADMIN] Não foi possível carregar fotos: ${e.message}`);
            }
        }

        res.json({
            success: true,
            biometrias: docs.map(d => ({
                _id: d._id,
                userId: d.userId,
                userNome: d.userNome || '—',
                userRole: d.userRole || '—',
                fotoPerfil: fotosPorUsuario[String(d.userId)] || '',
                tipo: d.tipo || 'webauthn',
                deviceLabel: d.deviceLabel || 'Dispositivo',
                credentialId: d.credentialId,
                transports: d.transports || [],
                aaguid: d.aaguid || '',
                ativo: d.ativo,
                createdAt: d.createdAt,
                ultimoUsoEm: d.ultimoUsoEm,
                ip: d.ip || '',
                userAgent: d.userAgent || '',
                counter: d.counter || 0
            })),
            estatisticas: stats,
            opcoes: { roles: rolesDisponiveis.filter(Boolean).sort() },
            paginacao: {
                pagina,
                limite,
                total,
                totalPaginas: Math.max(1, Math.ceil(total / limite))
            }
        });
    } catch (error) {
        logger.error('❌ [BIOMETRIA-ADMIN] GET /admin:', error);
        res.status(500).json({ success: false, error: error.message });
    }
});

// ============================================================================
// ADMIN — REVOGAR / REATIVAR / EXCLUIR
// ============================================================================
router.put('/admin/:id/revogar', autenticarJWT, exigirAdmin, async (req, res) => {
    try {
        const doc = await BiometriaSistema.findByIdAndUpdate(
            req.params.id,
            { ativo: false },
            { new: true }
        );

        if (!doc) {
            return res.status(404).json({ success: false, error: 'Biometria não encontrada.' });
        }

        logger.info(`🔒 [BIOMETRIA-ADMIN] Revogada por ${req.user.nome} — ${doc.userNome} (${doc.deviceLabel})`);

        res.json({ success: true, mensagem: 'Biometria revogada com sucesso.' });
    } catch (error) {
        logger.error('❌ [BIOMETRIA-ADMIN] revogar:', error);
        res.status(500).json({ success: false, error: error.message });
    }
});

router.put('/admin/:id/reativar', autenticarJWT, exigirAdmin, async (req, res) => {
    try {
        const doc = await BiometriaSistema.findByIdAndUpdate(
            req.params.id,
            { ativo: true },
            { new: true }
        );

        if (!doc) {
            return res.status(404).json({ success: false, error: 'Biometria não encontrada.' });
        }

        logger.info(`🔓 [BIOMETRIA-ADMIN] Reativada por ${req.user.nome} — ${doc.userNome}`);

        res.json({ success: true, mensagem: 'Biometria reativada com sucesso.' });
    } catch (error) {
        logger.error('❌ [BIOMETRIA-ADMIN] reativar:', error);
        res.status(500).json({ success: false, error: error.message });
    }
});

router.delete('/admin/:id', autenticarJWT, exigirAdmin, async (req, res) => {
    try {
        const doc = await BiometriaSistema.findByIdAndDelete(req.params.id);

        if (!doc) {
            return res.status(404).json({ success: false, error: 'Biometria não encontrada.' });
        }

        logger.info(`🗑️ [BIOMETRIA-ADMIN] Excluída por ${req.user.nome} — ${doc.userNome}`);

        res.json({ success: true, mensagem: 'Biometria excluída permanentemente.' });
    } catch (error) {
        logger.error('❌ [BIOMETRIA-ADMIN] excluir:', error);
        res.status(500).json({ success: false, error: error.message });
    }
});

// ============================================================================
// EXPORTAR
// ============================================================================
module.exports = router;