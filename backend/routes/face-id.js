// ============================================================================
// ROUTES/FACE-ID.JS
// ============================================================================
// Rotas NÃO-ADMIN do sistema de reconhecimento facial (Face ID).
//   - Rotas administrativas (/api/admin/faces/*) continuam em routes/admin.js
//   - O modelo FaceID vem de models/FaceID.js
//
// O QUE MUDOU NESTA VERSÃO
//   Cadastro
//     - Só o próprio usuário (ou admin) cadastra; ObjectId validado.
//     - Erros 500 não vazam mais mensagem interna.
//   Validação (era o ponto mais frágil)
//     - A DECISÃO agora é do servidor. Ao aprovar, o servidor emite um
//       "comprovante" (JWT curto, preso ao aluno + prova). A rota que libera a
//       prova DEVE exigir esse comprovante (ver exigirComprovanteFace abaixo).
//     - Desafio de prova de vida emitido pelo servidor (aleatório, uso único,
//       expira em 2 min): impede reaproveitar uma requisição gravada.
//     - Tentativas controladas no servidor (bloqueio temporário após N falhas).
//     - Aprovação por consenso entre frames (antes bastava UM frame bom).
//     - Frames duplicados/estáticos (foto, replay) são rejeitados.
//     - A rota /validar-camera-stream foi desativada: aprovava frame a frame
//       no navegador e expunha distâncias (permitia "adivinhar" o rosto).
//   Geral
//     - /testar-deteccao restrita a admin.
//     - Limitador simples de requisições por usuário nas rotas pesadas.
//     - Carregamento de modelos sem corrida (uma única Promise).
//
// LIMITAÇÃO HONESTA: a prova de vida (sorrir/virar) é medida no
// navegador. Ela barra foto e vídeo simples, mas quem altera o JavaScript do
// cliente pode falsificá-la. Para exames de alto risco, combine com revisão
// humana das fotos (o admin já guarda) ou um serviço de anti-spoofing no servidor.
// ============================================================================

const express = require('express');
const router = express.Router();
const jwt = require('jsonwebtoken');
const mongoose = require('mongoose');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const logger = require('../utils/logger');

// Motor de reconhecimento: @vladmandic/face-api + @tensorflow/tfjs-node (código nativo).
// O pacote antigo "face-api.js" trazia TensorFlow 1.7, incompatível com o tfjs-node no
// Node 20, e por isso rodava em JavaScript puro (dezenas de segundos por imagem num
// servidor pequeno). Aqui a imagem é decodificada direto em tensor (sem "canvas").
//
// O motor é carregado SOB DEMANDA e dentro de try/catch: se o módulo nativo falhar ou
// faltar memória, o Face ID fica indisponível (503) mas o SERVIDOR INTEIRO continua de pé.
// Para desligar o Face ID sem mexer no código: variável de ambiente FACE_ENGINE=off.
let tf = null;
let faceapi = null;
let motorErro = null;

function carregarMotor() {
    if (faceapi) return true;
    if (process.env.FACE_ENGINE === 'off') {
        motorErro = 'desativado por FACE_ENGINE=off';
        return false;
    }
    try {
        tf = require('@tensorflow/tfjs-node');
        faceapi = require('@vladmandic/face-api');
        return true;
    } catch (e) {
        motorErro = e.message;
        logger.error('❌ Motor de reconhecimento facial indisponível (o servidor continua funcionando): ' + e.message);
        return false;
    }
}

/** Mostra memória do processo no log: no Render free (512 MB) é o primeiro suspeito de travamentos. */
function logMemoria(rotulo) {
    try {
        const m = process.memoryUsage();
        const tensores = faceapi ? faceapi.tf.memory().numTensors : 0;
        logger.info(`🧠 [${rotulo}] RSS ${(m.rss / 1048576).toFixed(0)}MB | heap ${(m.heapUsed / 1048576).toFixed(0)}MB | tensores ${tensores}`);
    } catch (_) { /* só diagnóstico */ }
}

// O TensorFlow nativo executa as contas na thread principal. Duas coisas evitam que o servidor "congele":
//  1) uma FILA: só um reconhecimento por vez (vários alunos juntos estouravam CPU/memória);
//  2) ceder() entre as etapas pesadas, para o Node atender outras requisições (ex.: health check do Render).
const FILA_MAX = 6;
let filaFace = Promise.resolve();
let pendentesFila = 0;
const filaCheia = () => pendentesFila >= FILA_MAX;
function emFila(tarefa) {
    pendentesFila++;
    const exec = filaFace.then(tarefa, tarefa);
    filaFace = exec.then(() => {}, () => {}).finally(() => { pendentesFila--; });
    return exec;
}
const ceder = () => new Promise((resolve) => setImmediate(resolve));
const RESPOSTA_OCUPADO = { success: false, error: 'Muitos alunos validando ao mesmo tempo. Tente novamente em alguns segundos.' };

const FaceID = require('../models/FaceID');
const User = require('../models/User');

// ============================================================================
// CONFIGURAÇÃO
// ============================================================================
const VERSAO_DESCRIPTOR = 2;

const num = (v, padrao) => {
    const n = parseFloat(v);
    return Number.isFinite(n) ? n : padrao;
};

const CADASTRO = {
    MAX_FRAMES: 5,
    MIN_FRAMES_VALIDOS: 2,
    ALVO_FRAMES_VALIDOS: 2,
    MAX_TAMANHO_FRAME_B64: 600 * 1024,
    DET_INPUT_SIZE: 160,      // o recorte do rosto ocupa ~65% da imagem: entrada menor detecta melhor
    DET_SCORE_MIN: 0.45,
    FACE_LARGURA_MIN_PX: 90,
    YAW_MAX: 0.14,
    DIST_MAX_ENTRE_FRAMES: 0.45
};

// Ajustáveis por variável de ambiente, ex.: FACE_LIMIAR=0.5
const VALIDACAO = {
    LIMIAR_RECONHECIMENTO: num(process.env.FACE_LIMIAR, 0.55),   // menor = mais rígido
    PROPORCAO_MINIMA: num(process.env.FACE_PROPORCAO_MIN, 0.6),  // % dos frames válidos que precisam bater
    MIN_FRAMES_RECEBIDOS: 4,
    MIN_FRAMES_VALIDOS: 3,
    MAX_FRAMES: 8,
    MAX_TAMANHO_FRAME_B64: 400 * 1024,
    DET_INPUT_SIZE: 160,
    FACE_LARGURA_MIN_PX: 70,
    // Se TODOS os frames forem quase idênticos, é imagem estática (foto/replay)
    DISPERSAO_MIN_FRAMES: num(process.env.FACE_DISPERSAO_MIN, 0.008),
    MAX_FALHAS: parseInt(process.env.FACE_MAX_FALHAS, 10) || 3,
    BLOQUEIO_MS: (parseInt(process.env.FACE_BLOQUEIO_MIN, 10) || 5) * 60 * 1000,
    DESAFIO_TTL_MS: 2 * 60 * 1000,
    DESAFIO_TEMPO_MIN_MS: 2500,       // ninguém cumpre 2 desafios em menos que isso
    COMPROVANTE_TTL: process.env.FACE_COMPROVANTE_TTL || '3h'   // cobre a duração da prova e recarregamentos
};

// Gestos pedidos na prova de vida (o desafio sorteia a ORDEM; piscar foi removido por ser
// difícil de detectar de forma confiável em câmeras comuns).
const ACOES_LIVENESS = ['sorrir', 'virar'];
const SEGREDO_COMPROVANTE = process.env.FACE_PROOF_SECRET || process.env.JWT_SECRET;

const MENSAGENS = {
    SEM_ROSTO: 'Nenhum rosto detectado na imagem. Centralize o rosto e melhore a iluminação.',
    MULTIPLOS_ROSTOS: 'Mais de uma pessoa apareceu na imagem. Fique sozinho(a) na câmera.',
    ROSTO_PEQUENO: 'O rosto ficou muito pequeno. Aproxime-se da câmera.',
    ROSTO_DE_LADO: 'O rosto estava virado ou inclinado. Olhe de frente para a câmera.',
    QUALIDADE: 'A qualidade da imagem ficou baixa. Melhore a iluminação e fique parado(a).',
    FRAMES_INCONSISTENTES: 'Não foi possível confirmar que as imagens são da mesma pessoa. Tente novamente.'
};

// ============================================================================
// MODELOS DE IA
// ============================================================================
// Os modelos vêm dentro do pacote @vladmandic/face-api (pasta "model").
// Para usar outra pasta: variável de ambiente FACE_MODELS_PATH.
function resolverPastaModelos() {
    if (process.env.FACE_MODELS_PATH) return process.env.FACE_MODELS_PATH;
    try {
        return path.join(path.dirname(require.resolve('@vladmandic/face-api/package.json')), 'model');
    } catch (_) {
        return null; // pacote não instalado: o Face ID fica indisponível, o servidor não cai
    }
}
const MODELS_PATH = resolverPastaModelos();
let modelsLoaded = false;
let modelsLoading = null;

// Cada modelo = 1 arquivo de configuração (manifesto) + 1 arquivo .bin de pesos.
// Dependendo da versão do pacote, o manifesto se chama "<nome>.json" ou
// "<nome>-weights_manifest.json"; aceitamos os dois.
const MODELOS_NECESSARIOS = [
    'tiny_face_detector_model',
    'face_landmark_68_model',
    'face_recognition_model'
];

function manifestoDoModelo(nome) {
    if (!MODELS_PATH) return null;
    const candidatos = [`${nome}-weights_manifest.json`, `${nome}.json`];
    return candidatos.find(c => fs.existsSync(path.join(MODELS_PATH, c))) || null;
}

function verificarArquivosModelos() {
    if (!MODELS_PATH) return ['pasta de modelos (@vladmandic/face-api não instalado)'];
    const faltando = [];
    for (const nome of MODELOS_NECESSARIOS) {
        if (!manifestoDoModelo(nome)) faltando.push(`${nome}(.json|-weights_manifest.json)`);
        if (!fs.existsSync(path.join(MODELS_PATH, `${nome}.bin`))) faltando.push(`${nome}.bin`);
    }
    return faltando;
}

async function carregarModelosInterno() {
    if (!carregarMotor()) return false;
    const faltando = verificarArquivosModelos();
    if (faltando.length > 0) {
        let conteudo = '(pasta inexistente)';
        try { conteudo = fs.readdirSync(MODELS_PATH).join(', '); } catch (_) { /* ignora */ }
        logger.error('❌ Arquivos de modelo ausentes em ' + MODELS_PATH + ': ' + faltando.join(', '));
        logger.error('   Conteúdo da pasta: ' + conteudo);
        return false;
    }
    try {
        await faceapi.tf.setBackend('tensorflow');
        await faceapi.tf.ready();

        // Passa o caminho do manifesto explicitamente (funciona com qualquer um dos nomes)
        const caminho = (nome) => path.join(MODELS_PATH, manifestoDoModelo(nome));
        await faceapi.nets.tinyFaceDetector.loadFromDisk(caminho('tiny_face_detector_model'));
        await faceapi.nets.faceLandmark68Net.loadFromDisk(caminho('face_landmark_68_model'));
        await faceapi.nets.faceRecognitionNet.loadFromDisk(caminho('face_recognition_model'));

        // Aquecimento: a 1ª inferência é a mais lenta
        const t0 = Date.now();
        const vazio = faceapi.tf.zeros([240, 240, 3], 'int32');
        try {
            await faceapi.detectAllFaces(vazio, new faceapi.TinyFaceDetectorOptions({ inputSize: 224, scoreThreshold: 0.4 }));
        } finally {
            vazio.dispose();
        }

        modelsLoaded = true;
        logger.info(`✅ Modelos faciais carregados (backend: ${faceapi.tf.getBackend()}, aquecimento ${Date.now() - t0}ms)`);
        logMemoria('após carregar modelos');
        return true;
    } catch (error) {
        logger.error('❌ Erro ao carregar modelos faciais:', error.message);
        return false;
    }
}

/** Carrega os modelos uma única vez, mesmo com várias chamadas simultâneas. */
function loadFaceModels() {
    if (modelsLoaded) return Promise.resolve(true);
    if (!modelsLoading) {
        modelsLoading = carregarModelosInterno().finally(() => { modelsLoading = null; });
    }
    return modelsLoading;
}

function getModelStatus() {
    return {
        modelsLoaded,
        modelsPath: MODELS_PATH,
        backend: modelsLoaded && faceapi ? faceapi.tf.getBackend() : null,
        motorErro,
        arquivosPresentes: verificarArquivosModelos().length === 0,
        timestamp: new Date().toISOString()
    };
}

// Pré-carrega os modelos DEPOIS que o servidor já está de pé (carregar o TensorFlow nativo
// competia com a inicialização do resto do sistema). Se algum aluno chegar antes, o
// carregamento é feito na hora, na primeira requisição.
setTimeout(() => { loadFaceModels().catch(() => {}); },
    parseInt(process.env.FACE_PRELOAD_DELAY_MS, 10) || 45000).unref();

// ============================================================================
// AUTENTICAÇÃO / AUTORIZAÇÃO / LIMITADOR
// ============================================================================
const authenticateTokenLocal = (req, res, next) => {
    const authHeader = req.headers['authorization'];
    const token = authHeader && authHeader.split(' ')[1];

    if (!token) {
        return res.status(401).json({ success: false, error: 'Acesso negado. Token não fornecido.' });
    }

    jwt.verify(token, process.env.JWT_SECRET, { algorithms: ['HS256'] }, (err, decoded) => {
        if (err) {
            return res.status(403).json({ success: false, error: 'Token inválido ou expirado.' });
        }
        req.userId = decoded.id;
        req.userRole = decoded.role;
        req.userNome = decoded.nome;
        next();
    });
};

/** O usuário só mexe no PRÓPRIO Face ID; admin pode consultar/gerir qualquer um. */
function podeAcessarUsuario(req, usuarioId) {
    if (req.userRole === 'admin') return true;
    return String(req.userId) === String(usuarioId);
}

/** Limitador em memória (por usuário). Em vários servidores, troque por express-rate-limit + Redis. */
function limitarPorUsuario({ max, janelaMs }) {
    const hits = new Map();
    setInterval(() => {
        const agora = Date.now();
        for (const [k, v] of hits) if (v.reset <= agora) hits.delete(k);
    }, janelaMs).unref();

    return (req, res, next) => {
        const chave = String(req.userId);
        const agora = Date.now();
        let h = hits.get(chave);
        if (!h || h.reset <= agora) {
            h = { n: 0, reset: agora + janelaMs };
            hits.set(chave, h);
        }
        if (++h.n > max) {
            res.set('Retry-After', Math.ceil((h.reset - agora) / 1000));
            return res.status(429).json({
                success: false,
                error: 'Muitas requisições. Aguarde um instante e tente novamente.'
            });
        }
        next();
    };
}
const limitePesado = limitarPorUsuario({ max: 12, janelaMs: 60 * 1000 });

// ============================================================================
// FUNÇÕES AUXILIARES DE RECONHECIMENTO
// ============================================================================
/**
 * Decodifica o base64 (JPEG/PNG) em tensor. QUEM CHAMA deve liberar com img.dispose()
 * (sempre em try/finally), senão a memória do servidor vaza a cada requisição.
 */
function carregarImagemBase64(base64) {
    const limpo = String(base64).replace(/^data:image\/\w+;base64,/, '');
    const bruto = tf.node.decodeImage(Buffer.from(limpo, 'base64'), 3);
    // O detector perde precisão com tensor inteiro (int32): converte para float32 já na entrada.
    const img = bruto.toFloat();
    bruto.dispose();
    return img;
}

function mediaDescriptors(lista) {
    const n = lista[0].length;
    const media = new Array(n).fill(0);
    for (const d of lista) {
        for (let i = 0; i < n; i++) media[i] += d[i] / lista.length;
    }
    return media;
}

function filtrarConsistentes(validos) {
    const media = mediaDescriptors(validos.map(v => v.descriptor));
    const mediaF32 = new Float32Array(media);
    const consistentes = validos.filter(v =>
        faceapi.euclideanDistance(new Float32Array(v.descriptor), mediaF32) <= CADASTRO.DIST_MAX_ENTRE_FRAMES
    );
    if (consistentes.length === 0) return { media, consistentes, distanciaMax: 0 };

    const mediaFinal = mediaDescriptors(consistentes.map(v => v.descriptor));
    const mediaFinalF32 = new Float32Array(mediaFinal);
    let distanciaMax = 0;
    consistentes.forEach(v => {
        const d = faceapi.euclideanDistance(new Float32Array(v.descriptor), mediaFinalF32);
        if (d > distanciaMax) distanciaMax = d;
    });
    return { media: mediaFinal, consistentes, distanciaMax };
}

function calcularYaw(landmarks) {
    const pts = landmarks.positions;
    const largura = (pts[16].x - pts[0].x) || 1;
    return (pts[30].x - pts[0].x) / largura - 0.5;
}

/**
 * Detecta rosto + landmarks + descriptor. Se a 1ª tentativa não achar nada, tenta outras
 * configurações (tensor em float, detector maior, limiar menor) antes de desistir.
 */
async function detectarRostosComFallback(img) {
    const tentativas = [
        { inputSize: CADASTRO.DET_INPUT_SIZE, scoreThreshold: 0.4 },
        { inputSize: 224, scoreThreshold: 0.3 },
        { inputSize: 128, scoreThreshold: 0.3 },
        { inputSize: 320, scoreThreshold: 0.25 }
    ];

    for (let i = 0; i < tentativas.length; i++) {
        const t = tentativas[i];
        const r = await faceapi
            .detectAllFaces(img, new faceapi.TinyFaceDetectorOptions({ inputSize: t.inputSize, scoreThreshold: t.scoreThreshold }))
            .withFaceLandmarks()
            .withFaceDescriptors();
        if (r.length > 0) {
            if (i > 0) logger.info(`ℹ️ Rosto achado só na tentativa ${i + 1} (inputSize ${t.inputSize}, limiar ${t.scoreThreshold})`);
            return r;
        }
        await ceder();
    }
    return [];
}

let ultimoDiagnostico = 0;
/** Quando nenhuma tentativa acha rosto, registra no log o que o servidor "enxergou" (no máx. 1x/20 s). */
async function diagnosticarSemRosto(img) {
    if (Date.now() - ultimoDiagnostico < 20000) return;
    ultimoDiagnostico = Date.now();
    try {
        const stats = {
            min: img.min().dataSync()[0],
            max: img.max().dataSync()[0],
            media: img.mean().dataSync()[0]
        };
        logger.info(`🧪 SEM_ROSTO → tensor shape=[${img.shape}] dtype=${img.dtype} min=${stats.min} max=${stats.max} média=${stats.media.toFixed(1)}`);

        for (const [inputSize, thr] of [[160, 0.1], [224, 0.1], [320, 0.1], [416, 0.1]]) {
            const det = await faceapi.detectAllFaces(img, new faceapi.TinyFaceDetectorOptions({ inputSize, scoreThreshold: thr }));
            logger.info(`   detector ${inputSize}/${thr}: ${det.length} caixa(s) ${det.slice(0, 3).map(d => `score=${d.score.toFixed(2)} larg=${Math.round(d.box.width)}`).join(' | ')}`);
        }
        const comLm = await faceapi
            .detectAllFaces(img, new faceapi.TinyFaceDetectorOptions({ inputSize: 224, scoreThreshold: 0.1 }))
            .withFaceLandmarks();
        logger.info(`   com landmarks: ${comLm.length} rosto(s)`);
    } catch (e) {
        logger.info('🧪 Falha no diagnóstico: ' + e.message);
    }
}

async function analisarFrameCadastro(base64) {
    const img = carregarImagemBase64(base64);
    try {
        return await analisarImagemCadastro(img, base64);
    } finally {
        img.dispose();
    }
}

async function analisarImagemCadastro(img, base64) {
    const resultados = await detectarRostosComFallback(img);

    if (resultados.length === 0) {
        await diagnosticarSemRosto(img);
        return { ok: false, codigo: 'SEM_ROSTO' };
    }

    const area = (r) => r.detection.box.width * r.detection.box.height;
    resultados.sort((a, b) => area(b) - area(a));

    if (resultados.length > 1 && area(resultados[1]) > 0.35 * area(resultados[0])) {
        return { ok: false, codigo: 'MULTIPLOS_ROSTOS' };
    }

    const r = resultados[0];
    const box = r.detection.box;
    const score = r.detection.score;

    if (box.width < CADASTRO.FACE_LARGURA_MIN_PX) return { ok: false, codigo: 'ROSTO_PEQUENO' };
    if (score < CADASTRO.DET_SCORE_MIN) return { ok: false, codigo: 'QUALIDADE' };

    const yaw = calcularYaw(r.landmarks);
    if (Math.abs(yaw) > CADASTRO.YAW_MAX) return { ok: false, codigo: 'ROSTO_DE_LADO' };

    return {
        ok: true,
        descriptor: Array.from(r.descriptor),
        score,
        larguraPx: Math.round(box.width),
        yaw,
        base64
    };
}

/**
 * Descriptor de um frame de VALIDAÇÃO respeitando a versão do cadastro.
 * v2: rosto alinhado | v1 (legado): cálculo antigo, até a pessoa recadastrar.
 */
async function calcularDescriptorFrame(img, versao) {
    // Recortes de rosto são grandes na imagem: 160 funciona melhor; os outros são reserva.
    for (const inputSize of [VALIDACAO.DET_INPUT_SIZE, 224, 128]) {
        const options = new faceapi.TinyFaceDetectorOptions({ inputSize, scoreThreshold: 0.3 });

        if (versao >= 2) {
            const r = await faceapi
                .detectSingleFace(img, options)
                .withFaceLandmarks()
                .withFaceDescriptor();
            if (r) return { descriptor: r.descriptor, detection: r.detection };
            continue;
        }

        const detection = await faceapi.detectSingleFace(img, options);
        if (!detection) continue;
        const descriptor = await faceapi.computeFaceDescriptor(img);
        if (descriptor) return { descriptor, detection };
    }
    return null;
}

function obterTemplates(faceDoc) {
    const templates = [];
    if (Array.isArray(faceDoc.faceDescriptors) && faceDoc.faceDescriptors.length > 0) {
        faceDoc.faceDescriptors.forEach(d => templates.push(new Float32Array(d)));
    }
    if (faceDoc.faceDescriptor && faceDoc.faceDescriptor.length > 0) {
        templates.push(new Float32Array(faceDoc.faceDescriptor));
    }
    return templates;
}

function menorDistancia(descriptor, templates) {
    let menor = Infinity;
    for (const t of templates) {
        const d = faceapi.euclideanDistance(descriptor, t);
        if (d < menor) menor = d;
    }
    return menor;
}

const mediana = (arr) => {
    const s = [...arr].sort((a, b) => a - b);
    const m = Math.floor(s.length / 2);
    return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};

const similaridadePct = (distancia) => Math.max(0, Math.min(100, (1 - distancia / 0.8) * 100));

/** Maior distância entre quaisquer dois descriptors (mede se há variação real entre os frames). */
function dispersaoEntreFrames(descriptors) {
    let max = 0;
    for (let i = 0; i < descriptors.length; i++) {
        for (let j = i + 1; j < descriptors.length; j++) {
            const d = faceapi.euclideanDistance(descriptors[i], descriptors[j]);
            if (d > max) max = d;
        }
    }
    return max;
}

// ============================================================================
// DESAFIO DE PROVA DE VIDA (uso único)
// ============================================================================
const desafiosUsados = new Map(); // jti -> expiração (ms)
setInterval(() => {
    const agora = Date.now();
    for (const [k, exp] of desafiosUsados) if (exp <= agora) desafiosUsados.delete(k);
}, 60 * 1000).unref();

function sortearAcoes(qtd = 2) {
    const pool = [...ACOES_LIVENESS];
    const acoes = [];
    while (acoes.length < qtd && pool.length) {
        acoes.push(pool.splice(crypto.randomInt(pool.length), 1)[0]);
    }
    return acoes;
}

function emitirDesafio(userId, provaId) {
    const jti = crypto.randomBytes(12).toString('hex');
    const acoes = sortearAcoes(2);
    const token = jwt.sign(
        { sub: String(userId), provaId: provaId ? String(provaId) : null, acoes, jti, emitidoEm: Date.now(), tipo: 'face_desafio' },
        SEGREDO_COMPROVANTE,
        { expiresIn: Math.floor(VALIDACAO.DESAFIO_TTL_MS / 1000), audience: 'face-desafio' }
    );
    return { token, acoes };
}

/** Valida e CONSOME o desafio. Retorna o payload ou lança Error com mensagem para o aluno. */
function consumirDesafio(token, userId) {
    let p;
    try {
        p = jwt.verify(token, SEGREDO_COMPROVANTE, { audience: 'face-desafio', algorithms: ['HS256'] });
    } catch (e) {
        throw new Error('Desafio expirado. Inicie a validação novamente.');
    }
    if (p.tipo !== 'face_desafio' || p.sub !== String(userId)) {
        throw new Error('Desafio inválido.');
    }
    if (desafiosUsados.has(p.jti)) {
        throw new Error('Desafio já utilizado. Inicie a validação novamente.');
    }
    desafiosUsados.set(p.jti, Date.now() + VALIDACAO.DESAFIO_TTL_MS + 5000);
    return p;
}

// ============================================================================
// COMPROVANTE DE VALIDAÇÃO (usado pela rota que libera a prova)
// ============================================================================
function emitirComprovante(userId, provaId) {
    return jwt.sign(
        { sub: String(userId), provaId: provaId ? String(provaId) : null, tipo: 'face_ok' },
        SEGREDO_COMPROVANTE,
        { expiresIn: VALIDACAO.COMPROVANTE_TTL, audience: 'face-prova' }
    );
}

/**
 * Confere se o comprovante é válido, é do usuário e (se informado) da prova.
 * @returns {boolean}
 */
function verificarComprovanteFace(comprovante, usuarioId, provaId) {
    try {
        const p = jwt.verify(comprovante, SEGREDO_COMPROVANTE, { audience: 'face-prova', algorithms: ['HS256'] });
        if (p.tipo !== 'face_ok' || p.sub !== String(usuarioId)) return false;
        if (provaId && p.provaId && p.provaId !== String(provaId)) return false;
        return true;
    } catch (e) {
        return false;
    }
}

/**
 * Middleware para a rota que INICIA/ENTREGA a prova (ex.: GET /api/provas/:id/iniciar).
 * Depois do authenticateToken, adicione:  router.post('/:id/iniciar', auth, exigirComprovanteFace, ...)
 * O comprovante vem no header "x-face-comprovante" (ou body.comprovanteFace).
 * O id da prova é lido de req.params.id / req.params.provaId / req.body.provaId.
 */
function exigirComprovanteFace(req, res, next) {
    const comprovante = req.headers['x-face-comprovante'] || (req.body && req.body.comprovanteFace);
    const provaId = (req.params && (req.params.provaId || req.params.id)) || (req.body && req.body.provaId);
    if (!comprovante || !verificarComprovanteFace(comprovante, req.userId, provaId)) {
        return res.status(403).json({
            success: false,
            codigo: 'FACE_NAO_VALIDADA',
            error: 'Validação facial necessária para acessar a prova.'
        });
    }
    next();
}

// ============================================================================
// ROTA: CADASTRAR FACE ID
// ============================================================================
/**
 * POST /api/auth/cadastrar-face
 * Body: { usuarioId, imagens: [base64, ...] }   (ou { usuarioId, imagem })
 */
router.post('/cadastrar-face', authenticateTokenLocal, limitePesado, async (req, res) => {
    try {
        const { usuarioId } = req.body;
        let imagens = req.body.imagens;
        if (!Array.isArray(imagens) && req.body.imagem) imagens = [req.body.imagem];

        if (!usuarioId || !mongoose.isValidObjectId(usuarioId) || !Array.isArray(imagens) || imagens.length === 0) {
            return res.status(400).json({ success: false, error: 'Dados incompletos para cadastro de face' });
        }

        if (!podeAcessarUsuario(req, usuarioId)) {
            return res.status(403).json({ success: false, error: 'Você só pode cadastrar o seu próprio Face ID.' });
        }

        logger.info(`📸 Cadastro Face ID: usuário ${usuarioId}, ${imagens.length} frame(s)`);

        imagens = imagens.slice(0, CADASTRO.MAX_FRAMES);
        if (imagens.some(i => typeof i !== 'string' || i.length > CADASTRO.MAX_TAMANHO_FRAME_B64)) {
            return res.status(413).json({ success: false, error: 'Imagem inválida ou muito grande.' });
        }

        // Câmera ativada e sem autorização do responsável: não coletar o rosto
        if (await require('../inscricoes/utils/consentimentoCamera').cameraBloqueada(usuarioId)) {
            return res.status(403).json({ success: false, codigo: 'CAMERA_NAO_AUTORIZADA', error: 'O cadastro facial precisa da autorização do seu responsável.' });
        }

        const user = await User.findById(usuarioId);
        if (!user) {
            return res.status(404).json({ success: false, error: 'Usuário não encontrado' });
        }

        if (filaCheia()) return res.status(503).json(RESPOSTA_OCUPADO);

        if (!(await loadFaceModels())) {
            return res.status(503).json({
                success: false,
                error: 'Serviço de reconhecimento facial indisponível no momento.'
            });
        }

        // Analisa um por vez; para assim que houver frames bons E consistentes entre si.
        const t0 = Date.now();
        const validos = [];
        const erros = [];
        await emFila(async () => {
            for (const base64 of imagens) {
                try {
                    const r = await analisarFrameCadastro(base64);
                    if (r.ok) validos.push(r);
                    else erros.push(r.codigo);
                } catch (e) {
                    logger.info('⚠️ Frame ignorado:', e.message);
                    erros.push('QUALIDADE');
                }
                if (validos.length >= CADASTRO.ALVO_FRAMES_VALIDOS &&
                    filtrarConsistentes(validos).consistentes.length >= CADASTRO.ALVO_FRAMES_VALIDOS) {
                    break;
                }
                await ceder();
            }
        });
        logger.info(`🔍 Cadastro: ${validos.length}/${imagens.length} frame(s) válidos em ${Date.now() - t0}ms (backend ${faceapi.tf.getBackend()})`);
        logMemoria('após cadastro');

        const codigoMaisComum = (lista) => {
            const cont = {};
            lista.forEach(c => { cont[c] = (cont[c] || 0) + 1; });
            return Object.keys(cont).sort((a, b) => cont[b] - cont[a])[0] || 'QUALIDADE';
        };

        const minimo = Math.min(CADASTRO.MIN_FRAMES_VALIDOS, imagens.length);
        if (validos.length < minimo) {
            const codigo = codigoMaisComum(erros);
            return res.status(400).json({ success: false, codigo, error: MENSAGENS[codigo] || MENSAGENS.QUALIDADE });
        }

        const { media, consistentes, distanciaMax } = filtrarConsistentes(validos);
        if (consistentes.length < minimo) {
            return res.status(400).json({
                success: false,
                codigo: 'FRAMES_INCONSISTENTES',
                error: MENSAGENS.FRAMES_INCONSISTENTES
            });
        }

        const melhor = consistentes.reduce((a, b) => (b.score > a.score ? b : a), consistentes[0]);
        const imagemHash = crypto.createHash('sha256').update(melhor.base64).digest('hex');
        const scoreMedio = consistentes.reduce((s, v) => s + v.score, 0) / consistentes.length;

        const dados = {
            imagemBase64: melhor.base64,
            imagemHash,
            faceDescriptor: media,
            faceDescriptors: consistentes.map(v => v.descriptor),
            versaoDescriptor: VERSAO_DESCRIPTOR,
            qualidadeCadastro: {
                framesRecebidos: imagens.length,
                framesValidos: consistentes.length,
                scoreDeteccao: Number(scoreMedio.toFixed(3)),
                distanciaMaxEntreFrames: Number(distanciaMax.toFixed(3))
            },
            dataCadastro: new Date(),
            // Novo cadastro zera o controle de tentativas
            falhasConsecutivas: 0,
            bloqueadoAte: null,
            ativo: true
        };

        // upsert atômico (evita duplicidade se o aluno clicar duas vezes)
        await FaceID.findOneAndUpdate(
            { usuarioId },
            { $set: dados, $setOnInsert: { usuarioId } },
            { upsert: true, new: true, runValidators: true }
        );

        res.json({
            success: true,
            message: 'Face ID cadastrado com sucesso',
            usuario: user.nome,
            framesValidos: consistentes.length
        });

    } catch (error) {
        logger.error('❌ Erro no cadastro:', error);
        res.status(500).json({ success: false, error: 'Erro interno ao cadastrar o Face ID.' });
    }
});

// ============================================================================
// ROTA: TESTAR DETECÇÃO (SOMENTE ADMIN)
// ============================================================================
router.post('/testar-deteccao', authenticateTokenLocal, async (req, res) => {
    try {
        if (req.userRole !== 'admin') {
            return res.status(403).json({ success: false, error: 'Acesso restrito.' });
        }
        const { imagem } = req.body;
        if (!imagem) return res.status(400).json({ success: false, error: 'Imagem não fornecida' });

        if (!(await loadFaceModels())) {
            return res.status(503).json({ success: false, error: 'Modelos indisponíveis.' });
        }

        const img = carregarImagemBase64(imagem);
        const configuracoes = [
            { inputSize: 128, threshold: 0.2 },
            { inputSize: 160, threshold: 0.3 },
            { inputSize: 224, threshold: 0.3 },
            { inputSize: 320, threshold: 0.3 }
        ];

        const resultados = [];
        for (const config of configuracoes) {
            const inicio = Date.now();
            const options = new faceapi.TinyFaceDetectorOptions({
                inputSize: config.inputSize,
                scoreThreshold: config.threshold
            });
            const d = await faceapi.detectSingleFace(img, options).withFaceLandmarks().withFaceDescriptor();
            resultados.push({
                config: `inputSize: ${config.inputSize}, threshold: ${config.threshold}`,
                tempo: (Date.now() - inicio) + 'ms',
                detectou: !!d,
                score: d ? Number(d.detection.score.toFixed(3)) : 0,
                larguraRostoPx: d ? Math.round(d.detection.box.width) : 0,
                descriptorLength: d ? d.descriptor.length : 0
            });
        }
        img.dispose();
        res.json({ success: true, resultados });
    } catch (error) {
        logger.error('❌ Erro em testar-deteccao:', error);
        res.status(500).json({ success: false, error: 'Erro interno.' });
    }
});

// ============================================================================
// ROTA: VERIFICAR SE USUÁRIO TEM FACE CADASTRADA
// ============================================================================
/**
 * GET /api/auth/verificar-face/:usuarioId
 *   temFace          -> existe cadastro UTILIZÁVEL (com descriptor)
 *   temRegistro      -> existe documento, mesmo sem descriptor
 *   precisaAtualizar -> cadastro v1 (funciona, mas é menos preciso)
 *   ativo            -> admin pode desativar o cadastro
 */
router.get('/verificar-face/:usuarioId', authenticateTokenLocal, async (req, res) => {
    try {
        const { usuarioId } = req.params;

        if (!mongoose.isValidObjectId(usuarioId)) {
            return res.status(400).json({ success: false, error: 'Usuário inválido.' });
        }
        if (!podeAcessarUsuario(req, usuarioId)) {
            return res.status(403).json({ success: false, error: 'Acesso negado.' });
        }

        // Para o próprio aluno sem autorização: não pede cadastro
        if (String(req.userId) === String(usuarioId) && await require('../inscricoes/utils/consentimentoCamera').cameraBloqueada(usuarioId)) {
            return res.json({ success: true, temFace: true, precisaAtualizar: false, cameraBloqueada: true });
        }

        const face = await FaceID.findOne({ usuarioId })
            .select('faceDescriptor versaoDescriptor dataCadastro ultimaValidacao totalValidacoes ativo bloqueadoAte');

        const temDescriptor = !!(face && face.faceDescriptor && face.faceDescriptor.length > 0);
        const versao = (face && face.versaoDescriptor) || 1;
        const bloqueado = !!(face && face.bloqueadoAte && face.bloqueadoAte > new Date());

        res.json({
            success: true,
            temFace: temDescriptor && face.ativo !== false,
            temRegistro: !!face,
            temDescriptor,
            ativo: face ? face.ativo !== false : null,
            versaoDescriptor: face ? versao : null,
            precisaAtualizar: temDescriptor && versao < VERSAO_DESCRIPTOR,
            bloqueadoAte: bloqueado ? face.bloqueadoAte : null,
            dataCadastro: face?.dataCadastro || null,
            ultimaValidacao: face?.ultimaValidacao || null,
            totalValidacoes: face?.totalValidacoes || 0
        });
    } catch (error) {
        logger.error('❌ Erro ao verificar face:', error);
        res.status(500).json({ success: false, error: 'Erro interno.' });
    }
});

// ============================================================================
// ROTA: INICIAR VALIDAÇÃO (emite o desafio de prova de vida)
// ============================================================================
/**
 * GET /api/auth/validar-camera/desafio?provaId=...
 * Resposta: { success, desafioToken, acoes:['virar','sorrir'], expiraEmMs }
 */
router.get('/validar-camera/desafio', authenticateTokenLocal, limitePesado, async (req, res) => {
    try {
        const face = await FaceID.findOne({ usuarioId: req.userId })
            .select('faceDescriptor ativo bloqueadoAte');

        if (!face || !face.faceDescriptor || face.faceDescriptor.length === 0) {
            return res.status(404).json({ success: false, codigo: 'SEM_CADASTRO', error: 'Nenhum Face ID cadastrado.' });
        }
        if (face.ativo === false) {
            return res.status(403).json({ success: false, codigo: 'INATIVO', error: 'Seu Face ID está desativado. Procure a coordenação.' });
        }
        if (face.bloqueadoAte && face.bloqueadoAte > new Date()) {
            const min = Math.ceil((face.bloqueadoAte - Date.now()) / 60000);
            return res.status(429).json({
                success: false,
                codigo: 'BLOQUEADO',
                bloqueadoAte: face.bloqueadoAte,
                error: `Muitas tentativas. Tente novamente em ${min} min.`
            });
        }

        const { token, acoes } = emitirDesafio(req.userId, req.query.provaId);
        res.json({ success: true, desafioToken: token, acoes, expiraEmMs: VALIDACAO.DESAFIO_TTL_MS });
    } catch (error) {
        logger.error('❌ Erro ao emitir desafio:', error);
        res.status(500).json({ success: false, error: 'Erro interno.' });
    }
});

// ============================================================================
// ROTA: VALIDAR (batch)
// ============================================================================
/**
 * POST /api/auth/validar-camera
 * Body: {
 *   desafioToken,                // de /validar-camera/desafio
 *   provaId,                     // opcional (liga o comprovante à prova)
 *   frames: [base64 do ROSTO RECORTADO, ...],   // 4 a 8
 *   liveness: { acoes:[...], duracaoMs }
 * }
 * O usuário é SEMPRE o do token (usuarioId do body é ignorado).
 * Aprovado -> { success:true, reconhecido:true, comprovante }.
 */
router.post('/validar-camera', authenticateTokenLocal, limitePesado, async (req, res) => {
    const usuarioId = req.userId;

    // Registra falha de forma atômica e aplica bloqueio quando passar do limite
    const registrarFalha = async () => {
        const doc = await FaceID.findOneAndUpdate(
            { usuarioId },
            { $inc: { falhasConsecutivas: 1, totalFalhas: 1 }, $set: { ultimaFalha: new Date() } },
            { new: true }
        );
        let restantes = VALIDACAO.MAX_FALHAS;
        if (doc) {
            restantes = Math.max(0, VALIDACAO.MAX_FALHAS - doc.falhasConsecutivas);
            if (doc.falhasConsecutivas >= VALIDACAO.MAX_FALHAS) {
                doc.bloqueadoAte = new Date(Date.now() + VALIDACAO.BLOQUEIO_MS);
                doc.falhasConsecutivas = 0;
                await doc.save();
                return { restantes: 0, bloqueadoAte: doc.bloqueadoAte };
            }
        }
        return { restantes, bloqueadoAte: null };
    };

    const recusar = async (status, error, extra = {}) => {
        const f = await registrarFalha();
        return res.status(status).json({
            success: false,
            reconhecido: false,
            error: f.bloqueadoAte
                ? `${error} Muitas tentativas: validação bloqueada por alguns minutos.`
                : error,
            tentativasRestantes: f.restantes,
            bloqueadoAte: f.bloqueadoAte,
            ...extra
        });
    };

    try {
        const { desafioToken, provaId, liveness } = req.body;
        let frames = req.body.frames;

        if (!desafioToken || !Array.isArray(frames) || frames.length < VALIDACAO.MIN_FRAMES_RECEBIDOS) {
            return res.status(400).json({ success: false, error: 'Dados insuficientes para validação segura.' });
        }
        if (provaId && !mongoose.isValidObjectId(provaId)) {
            return res.status(400).json({ success: false, error: 'Prova inválida.' });
        }

        frames = frames.slice(0, VALIDACAO.MAX_FRAMES);
        if (frames.some(f => typeof f !== 'string' || f.length > VALIDACAO.MAX_TAMANHO_FRAME_B64)) {
            return res.status(413).json({ success: false, error: 'Imagem inválida ou muito grande.' });
        }

        const faceCadastrada = await FaceID.findOne({ usuarioId });
        if (!faceCadastrada || !faceCadastrada.faceDescriptor || faceCadastrada.faceDescriptor.length === 0) {
            return res.status(404).json({ success: false, codigo: 'SEM_CADASTRO', error: 'Nenhum Face ID cadastrado.' });
        }
        if (faceCadastrada.ativo === false) {
            return res.status(403).json({ success: false, codigo: 'INATIVO', error: 'Seu Face ID está desativado. Procure a coordenação.' });
        }
        if (faceCadastrada.bloqueadoAte && faceCadastrada.bloqueadoAte > new Date()) {
            return res.status(429).json({
                success: false,
                codigo: 'BLOQUEADO',
                bloqueadoAte: faceCadastrada.bloqueadoAte,
                error: 'Muitas tentativas. Aguarde alguns minutos.'
            });
        }

        // Servidor sobrecarregado? Responde ANTES de gastar o desafio e as tentativas do aluno
        if (filaCheia()) return res.status(503).json(RESPOSTA_OCUPADO);

        // 1) Desafio de prova de vida (uso único)
        let desafio;
        try {
            desafio = consumirDesafio(desafioToken, usuarioId);
        } catch (e) {
            return res.status(400).json({ success: false, codigo: 'DESAFIO', error: e.message });
        }
        if (desafio.provaId && provaId && desafio.provaId !== String(provaId)) {
            return res.status(400).json({ success: false, codigo: 'DESAFIO', error: 'Desafio inválido para esta prova.' });
        }

        const decorrido = Date.now() - desafio.emitidoEm;
        const feitas = (liveness && Array.isArray(liveness.acoes)) ? liveness.acoes : [];
        const cumpriu = desafio.acoes.every(a => feitas.includes(a));
        if (!cumpriu || decorrido < VALIDACAO.DESAFIO_TEMPO_MIN_MS) {
            return recusar(400, 'Não foi possível confirmar que você é uma pessoa real. Siga as instruções na tela.', { codigo: 'LIVENESS' });
        }

        // 2) Reconhecimento
        if (!(await loadFaceModels())) {
            return res.status(503).json({ success: false, error: 'Serviço de reconhecimento facial indisponível no momento.' });
        }

        const versao = faceCadastrada.versaoDescriptor || 1;
        const templates = obterTemplates(faceCadastrada);
        const t0 = Date.now();

        // Um frame por vez, dentro da fila: menos pico de memória e o servidor continua respondendo
        const resultados = await emFila(async () => {
            const saida = [];
            for (const f of frames) {
                let img = null;
                try {
                    img = carregarImagemBase64(f);
                    const calc = await calcularDescriptorFrame(img, versao);
                    if (calc && calc.detection.box.width >= VALIDACAO.FACE_LARGURA_MIN_PX) {
                        saida.push({ descriptor: calc.descriptor, distancia: menorDistancia(calc.descriptor, templates) });
                    } else {
                        saida.push(null);
                    }
                } catch (err) {
                    saida.push(null);
                } finally {
                    if (img) img.dispose();
                }
                await ceder();
            }
            return saida;
        });
        const validos = resultados.filter(Boolean);
        logger.info(`🔍 Validação u=${usuarioId}: ${validos.length}/${frames.length} frames em ${Date.now() - t0}ms (cadastro v${versao})`);
        logMemoria('após validação');

        if (validos.length < VALIDACAO.MIN_FRAMES_VALIDOS) {
            return recusar(400, 'Rosto não detectado em frames suficientes. Melhore a iluminação e olhe para a câmera.', { codigo: 'SEM_ROSTO' });
        }

        // 3) Imagem estática? (foto/replay: descriptors praticamente idênticos)
        const dispersao = dispersaoEntreFrames(validos.map(v => v.descriptor));
        if (dispersao < VALIDACAO.DISPERSAO_MIN_FRAMES) {
            logger.info(`⚠️ Frames estáticos (dispersão ${dispersao.toFixed(4)}) - usuário ${usuarioId}`);
            return recusar(400, 'Movimento não detectado. Não use fotos ou vídeos.', { codigo: 'ESTATICO' });
        }

        // 4) Decisão por consenso: maioria dos frames precisa bater, não só o melhor
        const distancias = validos.map(v => v.distancia);
        const bateram = distancias.filter(d => d < VALIDACAO.LIMIAR_RECONHECIMENTO).length;
        const necessarios = Math.max(2, Math.ceil(validos.length * VALIDACAO.PROPORCAO_MINIMA));
        const med = mediana(distancias);
        const melhor = Math.min(...distancias);
        const reconhecido = bateram >= necessarios && med < VALIDACAO.LIMIAR_RECONHECIMENTO;
        const sim = similaridadePct(med);

        logger.info(`   dist melhor=${melhor.toFixed(3)} mediana=${med.toFixed(3)} bateram=${bateram}/${validos.length} (exige ${necessarios}) dispersão=${dispersao.toFixed(3)} → ${reconhecido ? 'OK' : 'NEGADO'}`);

        if (!reconhecido) {
            return recusar(400, `Face não reconhecida (${sim.toFixed(0)}% de similaridade).`, {
                codigo: 'NAO_RECONHECIDO',
                similaridade: sim.toFixed(1)
            });
        }

        // 5) Aprovado
        await FaceID.updateOne(
            { usuarioId },
            { $set: { ultimaValidacao: new Date(), falhasConsecutivas: 0, bloqueadoAte: null }, $inc: { totalValidacoes: 1 } }
        );

        res.json({
            success: true,
            reconhecido: true,
            mensagem: 'Validação facial concluída',
            similaridade: sim.toFixed(1),
            framesValidados: validos.length,
            comprovante: emitirComprovante(usuarioId, provaId || desafio.provaId)
        });

    } catch (error) {
        logger.error('❌ Erro na validação:', error);
        res.status(500).json({ success: false, error: 'Erro interno na validação facial.' });
    }
});

// ============================================================================
// ROTA DESATIVADA: VALIDAÇÃO EM STREAMING
// ============================================================================
// Aprovava frame a frame (decisão no navegador) e devolvia a distância de cada
// frame, o que permitia testar rostos até acertar. Use /validar-camera.
router.post('/validar-camera-stream', authenticateTokenLocal, (req, res) => {
    res.status(410).json({
        success: false,
        error: 'Rota desativada. Atualize a página para usar a nova validação.'
    });
});

// ============================================================================
// EXPORTAÇÕES
// ============================================================================
module.exports = router;
module.exports.loadFaceModels = loadFaceModels;
module.exports.getModelStatus = getModelStatus;
module.exports.modelsLoaded = () => modelsLoaded;
module.exports.verificarComprovanteFace = verificarComprovanteFace;
module.exports.exigirComprovanteFace = exigirComprovanteFace;