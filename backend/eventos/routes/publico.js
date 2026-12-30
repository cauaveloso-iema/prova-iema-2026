// ============================================================================
// backend/eventos/routes/publico.js
// ============================================================================

const express = require('express');
const router = express.Router();
const mongoose = require('mongoose');
const jwt = require('jsonwebtoken');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

let logger = console;
try { logger = require('../../../utils/logger'); } catch (_) {}

const arquivosBanco = require('../services/arquivos-banco');
let multer = null;
try { multer = require('multer'); } catch (_) {}

const Evento = require('../models/Evento');
const ParticipanteEvento = require('../models/ParticipanteEvento');
const Inscricao = require('../models/Inscricao');
const { atualizarTotais } = require('../services/contagem');
const EventoCertificado = require('../models/EventoCertificado');
const SessaoAssinatura = require('../models/SessaoAssinaturaEvento');
const regras = require('../services/regras');
const arquivos = require('../services/arquivos');

let QRCode = null;
try { QRCode = require('qrcode'); } catch (_) {}

// ---- Normalização ----
function norm(s) {
    return String(s == null ? '' : s)
        .toLowerCase()
        .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
        .trim();
}

const CAMPOS_RESPONSAVEL_NORM = [
    'nome do responsavel', 'responsavel', 'nome responsavel',
    'naturalidade', 'estado civil', 'rg', 'cpf',
    'endereco (rua/avenida)', 'endereco (av/rua)', 'endereco', 'rua',
    'numero', 'nº', 'bairro', 'cep', 'municipio', 'municipio de', 'cidade',
    'estado', 'uf',
    'relacao (pai, mae ou representante legal)', '(pai, mae ou representante legal)',
    'qualidade (pai, mae ou representante legal)', 'data'
];

function ehCampoResponsavel(label) {
    const l = norm(label);
    return CAMPOS_RESPONSAVEL_NORM.some(c => l === c || l.includes(c));
}

function temValorParaCampo(dados, label) {
    if (!dados || !label) return false;
    if (dados[label] !== undefined && String(dados[label]).trim() !== '') return true;

    const labelNorm = norm(label);
    for (const [k, v] of Object.entries(dados)) {
        if (v === undefined || v === null || String(v).trim() === '') continue;
        if (norm(k) === labelNorm) return true;
    }

    const sufixoAluno = new RegExp(`_aluno_\\d+$`);
    for (const [k, v] of Object.entries(dados)) {
        if (v === undefined || v === null || String(v).trim() === '') continue;
        if (norm(k).replace(sufixoAluno, '') === labelNorm) return true;
    }

    const prefixoEstudante = /^estudante\[\d+\]\./;
    for (const [k, v] of Object.entries(dados)) {
        if (v === undefined || v === null || String(v).trim() === '') continue;
        const kN = norm(k);
        if (prefixoEstudante.test(kN) && kN.replace(prefixoEstudante, '') === labelNorm) return true;
    }

    if (ehCampoResponsavel(label)) {
        for (const [k, v] of Object.entries(dados)) {
            if (v === undefined || v === null || String(v).trim() === '') continue;
            if (norm(k).includes(labelNorm)) return true;
        }
    }
    return false;
}

// ---- Multer anexo do participante ----
let uploadParticipante = (req, res, next) => next();
try {
    const dir = path.join(__dirname, '..', '..', 'uploads', 'eventos', 'participantes');
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });

    if (multer) {
        const storage = multer.diskStorage({
            destination: (req, file, cb) => cb(null, dir),
            filename: (req, file, cb) => {
                const unique = crypto.randomBytes(16).toString('hex');
                const ext = path.extname(file.originalname).toLowerCase();
                cb(null, `participante-${unique}${ext}`);
            }
        });
        uploadParticipante = multer({
            storage,
            limits: { fileSize: 2 * 1024 * 1024, files: 1 },
            fileFilter: (req, file, cb) => {
                const ext = path.extname(file.originalname).toLowerCase();
                if (['.pdf', '.png', '.jpg', '.jpeg', '.doc', '.docx'].includes(ext)) return cb(null, true);
                cb(new Error('Tipo não permitido: ' + ext));
            }
        }).single('anexo');
    }
} catch (err) {
    logger.warn('⚠️ [EVENTOS] Multer participante não configurado:', err.message);
}

let pdfParse = null;
try { pdfParse = require('pdf-parse'); } catch (_) {}
let mammoth = null;
try { mammoth = require('mammoth'); } catch (_) {}

async function lerTextoArquivo(caminhoRelativo) {
    if (!caminhoRelativo) return '';
    const rel = caminhoRelativo.replace(/^\/+/, '');
    const abs = path.join(__dirname, '..', '..', rel);
    try { await arquivosBanco.restaurar(rel); } catch (e) { logger.error('❌ [EVENTOS] Erro restaurando arquivo:', e.message); }
    if (!fs.existsSync(abs)) return '';

    const ext = path.extname(abs).toLowerCase();
    try {
        if (ext === '.txt') return fs.readFileSync(abs, 'utf8');
        if (ext === '.pdf' && pdfParse) {
            const buffer = fs.readFileSync(abs);
            const data = await pdfParse(buffer);
            return data.text || '';
        }
        if (ext === '.docx' && mammoth) {
            const result = await mammoth.extractRawText({ path: abs });
            return result.value || '';
        }
    } catch (err) {
        logger.error(`❌ [EVENTOS] Erro lendo arquivo:`, err.message);
    }
    return '';
}

function gerarProtocolo() {
    return 'EVT-' + Date.now().toString(36).toUpperCase() + '-' + crypto.randomBytes(3).toString('hex').toUpperCase();
}

function opcionalmenteAutenticar(req, res, next) {
    const auth = req.headers['authorization'];
    const token = auth && auth.split(' ')[1];
    if (!token) return next();

    try {
        jwt.verify(token, process.env.JWT_SECRET, async (err, decoded) => {
            if (err) return next();
            if (!decoded || decoded.type !== 'participante_eventos') return next();
            try {
                const p = await ParticipanteEvento.findById(decoded.id);
                if (p) req.participanteId = p._id.toString();
            } catch (_) {}
            next();
        });
    } catch (e) {
        return next();
    }
}

function autenticarParticipante(req, res, next) {
    const auth = req.headers['authorization'];
    const token = auth && auth.split(' ')[1];
    if (!token) return res.status(401).json({ success: false, error: 'Token não fornecido' });

    try {
        jwt.verify(token, process.env.JWT_SECRET, (err, decoded) => {
            if (err) return res.status(403).json({ success: false, error: 'Token inválido' });
            if (!decoded || decoded.type !== 'participante_eventos') {
                return res.status(403).json({ success: false, error: 'Token inválido' });
            }
            req.participanteId = decoded.id;
            require('../services/ver-como').marcar(req, res, decoded);
            next();
        });
    } catch (e) {
        return res.status(403).json({ success: false, error: 'Token inválido' });
    }
}

// ============================================================================
// SESSÕES DE ASSINATURA
// ============================================================================

router.post('/sessoes-assinatura', async (req, res) => {
    try {
        const { sessaoId, tipo, dadosAtendimento } = req.body;
        if (!sessaoId || String(sessaoId).length < 6) {
            return res.status(400).json({ success: false, error: 'sessaoId inválido' });
        }
        if (tipo !== 'evento_termo') {
            return res.status(400).json({ success: false, error: 'tipo inválido' });
        }

        if (await SessaoAssinatura.exists({ sessaoId })) {
            return res.status(409).json({ success: false, error: 'Sessão já existe' });
        }

        const nova = new SessaoAssinatura({
            sessaoId,
            tipo,
            dadosAtendimento: dadosAtendimento || {},
            status: 'aguardando',
            expiraEm: new Date(Date.now() + 30 * 60 * 1000)
        });

        await nova.save();
        res.status(201).json({ success: true, sessao: nova });
    } catch (error) {
        logger.error('❌ [EVENTOS] Erro ao criar sessão:', error);
        res.status(500).json({ success: false, error: error.message });
    }
});

router.get('/sessoes-assinatura/:id', async (req, res) => {
    try {
        const sessao = await SessaoAssinatura.findOne({ sessaoId: req.params.id, tipo: 'evento_termo' }).lean();
        if (!sessao) {
            return res.status(404).json({ success: false, error: 'Sessão não encontrada' });
        }
        if (sessao.expiraEm && new Date() > new Date(sessao.expiraEm) && sessao.status === 'aguardando') {
            sessao.status = 'cancelado';
        }
        res.json({ success: true, sessao });
    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});

router.put('/sessoes-assinatura/:id/assinar', async (req, res) => {
    try {
        const { assinaturaBase64, assinanteNome } = req.body;
        if (!regras.ehImagemBase64(assinaturaBase64)) {
            return res.status(400).json({ success: false, error: 'Assinatura inválida' });
        }

        const sessao = await SessaoAssinatura.findOne({ sessaoId: req.params.id, tipo: 'evento_termo' });
        if (!sessao) return res.status(404).json({ success: false, error: 'Sessão não encontrada' });
        if (sessao.expiraEm && new Date() > new Date(sessao.expiraEm)) {
            return res.status(400).json({ success: false, error: 'Sessão expirada' });
        }
        if (sessao.status === 'assinado') {
            return res.status(400).json({ success: false, error: 'Sessão já assinada' });
        }

        sessao.status = 'assinado';
        sessao.assinaturaBase64 = assinaturaBase64;
        sessao.assinadaPorNome = assinanteNome || 'Responsável';
        sessao.assinadaEm = new Date();
        await sessao.save();
        res.json({ success: true, sessao });
    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});

router.delete('/sessoes-assinatura/:id', async (req, res) => {
    try {
        const sessao = await SessaoAssinatura.findOne({ sessaoId: req.params.id, tipo: 'evento_termo' });
        if (!sessao) return res.status(404).json({ success: false, error: 'Sessão não encontrada' });
        sessao.status = 'cancelado';
        await sessao.save();
        res.json({ success: true, sessao });
    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});

// QR Code do link de assinatura (só para endereços do próprio sistema)
router.post('/qrcode', async (req, res) => {
    try {
        const destino = new URL(String(req.body?.url || ''));
        if (!QRCode || destino.host !== req.get('host') || destino.href.length > 2000) {
            return res.status(400).json({ success: false, error: 'URL inválida' });
        }
        res.json({ success: true, qrCode: await QRCode.toDataURL(destino.href, { margin: 1, width: 300 }) });
    } catch (_) {
        res.status(400).json({ success: false, error: 'URL inválida' });
    }
});

// ============================================================================
// CADASTRO / LOGIN
// ============================================================================

router.post('/cadastro', async (req, res) => {
    try {
        const { nomeCompleto, email, senha, dataNascimento, genero, cpf, rg, telefone, instituicao, funcao, serieEstudantes, lgpd } = req.body;
        if (!nomeCompleto || !email || !senha) return res.status(400).json({ success: false, error: 'Nome, e-mail e senha são obrigatórios' });
        if (senha.length < 6) return res.status(400).json({ success: false, error: 'Senha deve ter no mínimo 6 caracteres' });
        if (!lgpd || lgpd.aceito !== true) return res.status(400).json({ success: false, error: 'Aceite os termos LGPD' });

        const normalizado = String(email).trim().toLowerCase();
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizado)) return res.status(400).json({ success: false, error: 'E-mail inválido' });

        const cryptoUtils = require('../../utils/crypto-utils');
        const emailHash = cryptoUtils.hash(normalizado);
        if (await ParticipanteEvento.findOne({ emailHash })) return res.status(409).json({ success: false, error: 'E-mail já cadastrado. Faça login.' });

        const participante = new ParticipanteEvento({
            nomeCompleto: nomeCompleto.trim(),
            dataNascimento: dataNascimento ? new Date(dataNascimento) : null,
            genero: genero || null,
            instituicao: instituicao || null,
            funcao: funcao || null,
            serieEstudantes: serieEstudantes || null,
            consentimentoLGPD: { aceito: true, dataAceite: new Date(), versaoTermo: lgpd.versaoTermo || '1.0' }
        });

        participante.setEmail(normalizado);
        await participante.setSenha(senha);
        if (cpf) participante.setCPF(cpf);
        if (rg) participante.setRG(rg);
        if (telefone) participante.setTelefone(telefone);
        await participante.save();

        const token = jwt.sign({ id: participante._id, type: 'participante_eventos', email: normalizado }, process.env.JWT_SECRET, { expiresIn: '7d' });
        res.status(201).json({ success: true, token, participante: participante.toSafeJSON({ incluirSensiveis: true }) });
    } catch (error) {
        logger.error('❌ [EVENTOS] Erro no cadastro:', error);
        res.status(500).json({ success: false, error: error.message });
    }
});

router.post('/login', async (req, res) => {
    try {
        const { email, senha } = req.body;
        if (!email || !senha) return res.status(400).json({ success: false, error: 'E-mail e senha obrigatórios' });
        const cryptoUtils = require('../../utils/crypto-utils');
        const emailHash = cryptoUtils.hash(String(email).trim().toLowerCase());
        const participante = await ParticipanteEvento.findOne({ emailHash }).select('+senhaHash');
        if (!participante) return res.status(401).json({ success: false, error: 'E-mail ou senha incorretos' });
        const ok = await participante.verificarSenha(senha);
        if (!ok) return res.status(401).json({ success: false, error: 'E-mail ou senha incorretos' });
        const token = jwt.sign({ id: participante._id, type: 'participante_eventos', email: participante.getEmail() }, process.env.JWT_SECRET, { expiresIn: '7d' });
        res.json({ success: true, token, participante: participante.toSafeJSON({ incluirSensiveis: true }) });
    } catch (error) {
        logger.error('❌ [EVENTOS] Erro no login:', error);
        res.status(500).json({ success: false, error: error.message });
    }
});

// ============================================================================
// UPLOAD DE ANEXO
// ============================================================================

router.post('/:slug/anexo-participante', autenticarParticipante, (req, res, next) => {
    uploadParticipante(req, res, (err) => {
        if (err) return res.status(400).json({ success: false, error: err.code === 'LIMIT_FILE_SIZE' ? 'O arquivo passa de 2 MB.' : err.message });
        next();
    });
}, arquivosBanco.salvar('eventos/participantes'), async (req, res) => {
    try {
        if (!req.file) return res.status(400).json({ success: false, error: 'Nenhum arquivo enviado' });

        const evento = await Evento.findOne({ slug: req.params.slug, status: 'Publicado' }).populate('modeloId');
        if (!evento) return res.status(404).json({ success: false, error: 'Evento não encontrado' });

        const existente = await Inscricao.findOne({ participanteId: req.participanteId, eventoId: evento._id });
        if (existente && !evento.permiteMultiplasInscricoes) {
            return res.status(409).json({ success: false, error: 'Você já está inscrito', protocolo: existente.protocolo });
        }

        const url = `/uploads/eventos/participantes/${req.file.filename}`;
        return res.status(201).json({
            success: true,
            arquivo: arquivos.assinar(url),
            nomeOriginal: req.file.originalname,
            mimetype: req.file.mimetype,
            tamanho: req.file.size
        });
    } catch (error) {
        logger.error('❌ [EVENTOS] Erro no upload de anexo:', error);
        res.status(500).json({ success: false, error: error.message });
    }
});

// ============================================================================
// POST /:slug/inscrever — respeita permiteMultiplasInscricoes e sistema de cotas
// ============================================================================
router.post('/:slug/inscrever', autenticarParticipante, async (req, res) => {
    try {
        const evento = await Evento.findOne({ slug: req.params.slug }).populate('modeloId');
        if (!evento) return res.status(404).json({ success: false, error: 'Evento não encontrado' });
        const agora = new Date();
        if (evento.status !== 'Publicado') return res.status(400).json({ success: false, error: 'Evento fechado' });
        if (agora < new Date(evento.dataInicioInscricao)) return res.status(400).json({ success: false, error: 'Inscrições ainda não começaram' });
        if (agora > new Date(evento.dataFimInscricao)) return res.status(400).json({ success: false, error: 'Inscrições encerradas' });
        // Contador cheio pode estar desatualizado: confere nas inscrições antes de recusar
        if (evento.vagas !== null && evento.totalParticipantes >= evento.vagas) await atualizarTotais([evento]);
        if (evento.vagas !== null && evento.totalParticipantes >= evento.vagas) return res.status(400).json({ success: false, error: 'Vagas esgotadas' });

        const existente = await Inscricao.findOne({ participanteId: req.participanteId, eventoId: evento._id });
        if (existente && !evento.permiteMultiplasInscricoes) {
            return res.status(409).json({
                success: false,
                error: 'Você já está inscrito neste evento',
                protocolo: existente.protocolo,
                status: existente.status,
                jaInscrito: true
            });
        }

        const participante = await ParticipanteEvento.findById(req.participanteId);
        if (!participante) return res.status(404).json({ success: false, error: 'Participante não encontrado' });

        const { dadosPreenchidos, assinaturaBase64, assinaturasPorAnexo } = req.body;
        const anexosParticipante = arquivos.limparMapa(req.body.anexosParticipante);
        const dados = dadosPreenchidos && typeof dadosPreenchidos === 'object' && !Array.isArray(dadosPreenchidos)
            ? dadosPreenchidos : {};

        // Só imagens e arquivos enviados pelo próprio sistema são aceitos
        const objeto = (o) => (o && typeof o === 'object' && !Array.isArray(o) ? o : {});
        if (assinaturaBase64 && !regras.ehImagemBase64(assinaturaBase64)) {
            return res.status(400).json({ success: false, error: 'Assinatura inválida' });
        }
        if (!Object.values(objeto(assinaturasPorAnexo)).every(regras.ehImagemBase64)) {
            return res.status(400).json({ success: false, error: 'Assinatura inválida' });
        }
        if (!Object.values(objeto(anexosParticipante)).every(regras.ehArquivoParticipante)) {
            return res.status(400).json({ success: false, error: 'Anexo inválido. Envie o arquivo novamente.' });
        }
        const chavesAnexos = new Map(Object.entries(objeto(anexosParticipante))
            .map(([k, v]) => [regras.chaveSegura(k), v]));

        const dadosAuto = {
            'Nome Completo': participante.nomeCompleto,
            'E-mail': participante.getEmail(),
            'CPF': participante.getCPF(),
            'RG': participante.getRG(),
            'Telefone': participante.getTelefone(),
            'Instituição': participante.instituicao,
            'Função/Cargo': participante.funcao
        };
        for (const [k, v] of Object.entries(dadosAuto)) {
            if (v && !dados[k]) dados[k] = String(v);
        }

        const assinaturasMap = (assinaturasPorAnexo && Object.keys(objeto(assinaturasPorAnexo)).length)
            ? assinaturasPorAnexo
            : (assinaturaBase64 ? { principal: assinaturaBase64 } : {});

        const existeAssinaturaPara = (anexo) => {
            const chaves = [anexo.labelCustom, anexo.nomeOriginal, anexo.tipo].filter(Boolean);
            for (const k of chaves) {
                const kn = norm(k);
                for (const chave of Object.keys(assinaturasMap)) {
                    if (norm(chave).includes(kn)) return true;
                }
            }
            return false;
        };

        const modelo = evento.modeloId;
        for (const anexo of (modelo?.anexos || [])) {
            if (anexo.isAvaliativo) continue;
            if (anexo.tipo === 'edital') continue;

            for (const campo of (anexo.campos || [])) {
                if (!campo.obrigatorio) continue;
                if (temValorParaCampo(dados, campo.label)) continue;

                if (ehCampoResponsavel(campo.label)) {
                    const qualquerAlunoPreencheu = Object.keys(dados).some(k => {
                        const kN = norm(k);
                        const labelN = norm(campo.label);
                        const temValor = dados[k] !== undefined && dados[k] !== null && String(dados[k]).trim() !== '';
                        return temValor && kN.includes(labelN);
                    });
                    if (qualquerAlunoPreencheu) continue;
                }

                return res.status(400).json({ success: false, error: `Campo obrigatório: ${campo.label}` });
            }

            // Campos por integrante: chaves "Estudante[0].Nome" ou "Nome_aluno_0"
            if (anexo.repetivel || anexo.tipoDadosTermo === 'estudante') {
                const porAluno = (anexo.camposRepetiveis || []).length ? anexo.camposRepetiveis : (anexo.campos || []);
                const porNome = new Map(porAluno.map(c => [norm(c.label), c]));
                const integrantes = new Map();
                for (const [k, v] of Object.entries(dados)) {
                    const a = k.match(/^[^\[]+\[(\d+)\]\.(.+)$/);
                    const b = a ? null : k.match(/^(.+)_aluno_(\d+)$/);
                    if (!a && !b) continue;
                    const indice = Number(a ? a[1] : b[2]);
                    const nome = norm(a ? a[2] : b[1]);
                    if (!porNome.has(nome)) continue;
                    if (!integrantes.has(indice)) integrantes.set(indice, new Set());
                    // datas vêm preenchidas sozinhas, então não indicam uso do bloco
                    if (String(v ?? '').trim()) integrantes.get(indice).add(nome);
                }
                const usados = [...integrantes].filter(([, campos]) =>
                    [...campos].some(n => porNome.get(n).tipo !== 'date'));
                const obrigatorios = porAluno.filter(c => c.obrigatorio);
                const grupo = anexo.labelGrupoRepetivel || 'Estudante';

                if (obrigatorios.length && !usados.length) {
                    return res.status(400).json({ success: false, error: `Preencha os dados de pelo menos um integrante (${grupo})` });
                }
                for (const [indice, preenchidos] of usados) {
                    const falta = obrigatorios.find(c => !preenchidos.has(norm(c.label)));
                    if (falta) {
                        return res.status(400).json({ success: false, error: `Campo obrigatório (${grupo} ${indice + 1}): ${falta.label}` });
                    }
                }
            }

            if (anexo.exigeAssinatura) {
                const temPorAnexo = existeAssinaturaPara(anexo);
                const temBase64 = assinaturaBase64 && String(assinaturaBase64).trim() !== '';
                if (!temPorAnexo && !temBase64) {
                    return res.status(400).json({
                        success: false,
                        error: `Assinatura obrigatória para o termo: ${anexo.labelCustom || anexo.nomeOriginal}`
                    });
                }
            }

            if (anexo.solicitaAnexo && anexo.anexoSolicitacaoObrigatorio) {
                const chave = anexo.labelSolicitacaoAnexo || anexo.labelCustom || anexo.nomeOriginal;
                if (!chavesAnexos.has(regras.chaveSegura(chave))) {
                    return res.status(400).json({ success: false, error: `Anexo obrigatório: ${chave}` });
                }
            }
        }

        // Categoria e documentos extras
        if (modelo?.usarCategorias && modelo.categorias?.length) {
            const escolhida = dados.__categoria;
            if (!escolhida && modelo.categoriaObrigatoria !== false) {
                return res.status(400).json({ success: false, error: `Selecione: ${modelo.labelCategorias || 'Categoria'}` });
            }
            if (escolhida && !modelo.categorias.some(c => c.label === escolhida)) {
                return res.status(400).json({ success: false, error: 'Categoria inválida' });
            }
        } else {
            delete dados.__categoria;
        }
        const extraFaltando = (modelo?.anexosExtras || [])
            .find(e => e.obrigatorio && !chavesAnexos.has(regras.chaveSegura(e.label)));
        if (extraFaltando) {
            return res.status(400).json({ success: false, error: `Anexo obrigatório: ${extraFaltando.label}` });
        }

        // Validação de cotas
        if (modelo?.usarSistemaCotas) {
            const usaCota = dados['__usa_cota'] === 'sim';
            if (usaCota) {
                const laudoKey = `__laudo_cota`;
                if (modelo.laudoCotasObrigatorio && (!anexosParticipante || !anexosParticipante[laudoKey])) {
                    return res.status(400).json({
                        success: false,
                        error: `O laudo é obrigatório para quem opta pelo sistema de cotas.`
                    });
                }
            }
        }

        function sanitizarChaves(obj) {
            if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return obj;
            const out = {};
            for (const [k, v] of Object.entries(obj)) {
                const chaveSegura = String(k).replace(/\./g, '_').replace(/\[/g, '_').replace(/\]/g, '');
                out[chaveSegura] = v;
            }
            return out;
        }

        const dadosSanitizados = sanitizarChaves(dados);

        // Uma equipe pode entrar em várias modalidades, mas só uma vez em cada
        const equipe = regras.nomeDaEquipe(dadosSanitizados);
        if (existente && equipe && dadosSanitizados.__categoria) {
            const minhas = await Inscricao.find({
                participanteId: req.participanteId, eventoId: evento._id, status: { $ne: 'Cancelada' }
            }).select('dadosPreenchidos protocolo').lean();
            const repetida = minhas.find(i => i.dadosPreenchidos?.__categoria === dadosSanitizados.__categoria
                && regras.norm(regras.nomeDaEquipe(i.dadosPreenchidos) || '') === regras.norm(equipe));
            if (repetida) {
                return res.status(409).json({
                    success: false,
                    error: `A equipe "${equipe}" já está inscrita em ${dadosSanitizados.__categoria} (protocolo ${repetida.protocolo}).`
                });
            }
        }
        const assinaturasSanitizadas = sanitizarChaves(assinaturasMap);
        const anexosSanitizados = sanitizarChaves(anexosParticipante || {});

        const inscricao = new Inscricao({
            participanteId: req.participanteId,
            eventoId: evento._id,
            dadosPreenchidos: dadosSanitizados,
            protocolo: gerarProtocolo(),
            status: evento.modeloId?.confirmacaoAutomatica === false ? 'Pendente' : 'Confirmada',
            ipInscricao: req.ip,
            userAgent: req.headers['user-agent'] || null,
            lancadoPorAdmin: req.impersonadoPor || null,
            assinaturaBase64: assinaturaBase64 || Object.values(assinaturasMap)[0] || null,
            assinaturasPorAnexo: assinaturasSanitizadas,
            anexosParticipante: anexosSanitizados
        });

        // Reserva a vaga antes de gravar, para duas pessoas não pegarem a última
        const reserva = await Evento.updateOne(
            evento.vagas === null ? { _id: evento._id } : { _id: evento._id, totalParticipantes: { $lt: evento.vagas } },
            { $inc: { totalParticipantes: 1 } }
        );
        if (!reserva.modifiedCount) {
            return res.status(400).json({ success: false, error: 'Vagas esgotadas' });
        }
        try {
            await inscricao.save();
        } catch (e) {
            await Evento.updateOne({ _id: evento._id }, { $inc: { totalParticipantes: -1 } });
            throw e;
        }
        res.status(201).json({
            success: true,
            inscricao: {
                _id: inscricao._id,
                protocolo: inscricao.protocolo,
                status: inscricao.status,
                createdAt: inscricao.createdAt
            }
        });
    } catch (error) {
        logger.error('❌ [EVENTOS] Erro ao inscrever:', error);
        res.status(500).json({ success: false, error: error.message });
    }
});

// ============================================================================
// GET /minhas-inscricoes/:id/certificado — só o dono da inscrição
// ============================================================================
router.get('/minhas-inscricoes/:id/certificado', autenticarParticipante, async (req, res) => {
    try {
        const naoHa = () => res.status(404).json({ success: false, error: 'Certificado ainda não disponível.' });
        if (!/^[a-f0-9]{24}$/i.test(req.params.id)) return naoHa();
        const inscricao = await Inscricao.findOne({ _id: req.params.id, participanteId: req.participanteId })
            .select('eventoId status').lean();
        if (!inscricao || inscricao.status === 'Cancelada') return naoHa();
        const cert = await EventoCertificado.findOne({ eventoId: inscricao.eventoId }).lean();
        const linha = cert?.linhas.find(l => l.inscricaoId === String(inscricao._id));
        if (!linha) return naoHa();
        const { titulo, org, data, assinaturas, mostrarPontuacao, logo, comAvaliacao } = cert;
        res.json({ success: true, certificado: { titulo, org, data, assinaturas, mostrarPontuacao, logo, comAvaliacao }, linha });
    } catch (error) {
        logger.error('❌ [EVENTOS] Erro no certificado:', error);
        res.status(500).json({ success: false, error: error.message });
    }
});

// ============================================================================
// GET /minhas-inscricoes
// ============================================================================
router.get('/minhas-inscricoes', autenticarParticipante, async (req, res) => {
    try {
        const inscricoes = await Inscricao.find({ participanteId: req.participanteId })
            .sort({ createdAt: -1 })
            .populate({ path: 'eventoId', select: 'titulo slug status dataInicioInscricao dataFimInscricao dataInicioEvento dataFimEvento vagas totalParticipantes local descricaoPublica permiteMultiplasInscricoes' })
            .lean();
        const liberados = await EventoCertificado.find({ eventoId: { $in: inscricoes.map(i => i.eventoId?._id).filter(Boolean) } })
            .select('linhas.inscricaoId').lean();
        const comCertificado = new Set(liberados.flatMap(c => c.linhas.map(l => l.inscricaoId)));
        await atualizarTotais(inscricoes.map(i => i.eventoId), { gravar: false });
        const agora = new Date();
        const resultado = inscricoes.filter(i => i.eventoId).map(i => {
            const ev = i.eventoId;
            let categoria = 'encerradas';
            if (ev.status === 'Publicado' && ev.dataFimInscricao && agora <= new Date(ev.dataFimInscricao)) categoria = 'abertas';
            else if (ev.status === 'Encerrado' || (ev.dataFimEvento && agora > new Date(ev.dataFimEvento))) categoria = 'concluidas';
            return {
                _id: i._id, protocolo: i.protocolo, status: i.status, createdAt: i.createdAt,
                dadosPreenchidos: Object.fromEntries(Object.entries(i.dadosPreenchidos || {}).filter(([k]) => k !== '__assinaturas')),
                anexosParticipante: arquivos.assinarMapa(i.anexosParticipante),
                temAssinatura: !!i.assinaturaBase64, categoria,
                temCertificado: comCertificado.has(String(i._id)),
                // Só quando o evento aceita várias e ainda está recebendo
                podeInscreverNovamente: !!ev.permiteMultiplasInscricoes && ev.status === 'Publicado' &&
                    !!ev.dataInicioInscricao && !!ev.dataFimInscricao &&
                    agora >= new Date(ev.dataInicioInscricao) && agora <= new Date(ev.dataFimInscricao) &&
                    (ev.vagas == null || ev.totalParticipantes < ev.vagas),
                evento: {
                    _id: ev._id, titulo: ev.titulo, slug: ev.slug, status: ev.status, local: ev.local,
                    descricaoPublica: ev.descricaoPublica,
                    dataInicioInscricao: ev.dataInicioInscricao, dataFimInscricao: ev.dataFimInscricao,
                    dataInicioEvento: ev.dataInicioEvento, dataFimEvento: ev.dataFimEvento,
                    permiteMultiplasInscricoes: !!ev.permiteMultiplasInscricoes
                }
            };
        });
        res.json({ success: true, inscricoes: resultado });
    } catch (error) {
        logger.error('❌ [EVENTOS] Erro em /minhas-inscricoes:', error);
        res.status(500).json({ success: false, error: error.message });
    }
});

// ============================================================================
// GET /:slug (público) — CORRIGIDO: repassa categorias, anexosExtras, cotas
// ============================================================================
router.get('/:slug', opcionalmenteAutenticar, async (req, res) => {
    if (req.params.slug === 'sessoes-assinatura') {
        return res.status(404).json({ success: false, error: 'Rota específica tratada acima' });
    }

    try {
        const evento = await Evento.findOne({ slug: req.params.slug, status: 'Publicado' })
            .populate('modeloId')
            .lean();

        if (!evento) return res.status(404).json({ success: false, error: 'Evento não encontrado' });

        await atualizarTotais([evento], { gravar: false });
        const agora = new Date();
        const inscricaoAberta = evento.status === 'Publicado' &&
            evento.dataInicioInscricao && evento.dataFimInscricao &&
            agora >= new Date(evento.dataInicioInscricao) &&
            agora <= new Date(evento.dataFimInscricao) &&
            (evento.vagas === null || evento.totalParticipantes < evento.vagas);

        const modelo = evento.modeloId || {};

        const anexos = await Promise.all((modelo.anexos || []).map(async (a) => {
            const ehEdital = a.tipo === 'edital';
            let textoArquivo = '';
            if (a.exigeAssinatura && !ehEdital) {
                textoArquivo = await lerTextoArquivo(a.arquivo);
            }
            return {
                tipo: a.tipo,
                labelCustom: a.labelCustom || '',
                nomeOriginal: a.nomeOriginal,
                arquivo: a.arquivo,
                campos: ehEdital ? [] : (a.campos || []),
                repetivel: ehEdital ? false : !!a.repetivel,
                labelGrupoRepetivel: ehEdital ? '' : (a.labelGrupoRepetivel || ''),
                camposRepetiveis: ehEdital ? [] : (a.camposRepetiveis || []),
                quantidadePadrao: ehEdital ? 1 : (a.quantidadePadrao || 1),
                maxRepeticoes: ehEdital ? 10 : (a.maxRepeticoes || 10),
                exigeAssinatura: ehEdital ? false : !!a.exigeAssinatura,
                exibeModalLeitura: ehEdital ? false : (a.exibeModalLeitura !== false),
                tipoDadosTermo: ehEdital ? 'auto' : (a.tipoDadosTermo || 'auto'),
                textoArquivo: textoArquivo,
                solicitaAnexo: ehEdital ? false : !!a.solicitaAnexo,
                labelSolicitacaoAnexo: ehEdital ? '' : (a.labelSolicitacaoAnexo || ''),
                anexoSolicitacaoObrigatorio: ehEdital ? false : !!a.anexoSolicitacaoObrigatorio,
                isAvaliativo: ehEdital ? false : !!a.isAvaliativo,
                numAvaliadores: ehEdital ? 1 : (a.numAvaliadores || 1)
            };
        }));

        let perfilParticipante = null;
        let jaInscritoInfo = null;

        if (req.participanteId) {
            const p = await ParticipanteEvento.findById(req.participanteId);
            if (p) perfilParticipante = p.toSafeJSON({ incluirSensiveis: true });

            const existente = await Inscricao.findOne({
                participanteId: req.participanteId,
                eventoId: evento._id
            }).select('protocolo status createdAt').lean();

            if (existente) {
                jaInscritoInfo = {
                    jaInscrito: true,
                    protocolo: existente.protocolo,
                    status: existente.status,
                    dataInscricao: existente.createdAt
                };
            }
        }

        // 🔥 Sistema de cotas (do modelo)
        const sistemaCotas = modelo.usarSistemaCotas ? {
            usarSistemaCotas: true,
            publicoLaudoCotas: modelo.publicoLaudoCotas || 'professor',
            labelLaudoCotas: modelo.labelLaudoCotas || 'Laudo Médico',
            laudoCotasObrigatorio: modelo.laudoCotasObrigatorio !== false
        } : null;

        // 🔥 Categorias (do modelo)
        const usarCategorias = !!modelo.usarCategorias;
        const labelCategorias = modelo.labelCategorias || 'Categoria / Modalidade';
        const categoriaObrigatoria = modelo.categoriaObrigatoria !== false;
        const categorias = Array.isArray(modelo.categorias) ? modelo.categorias : [];

        // 🔥 Anexos extras (do modelo)
        const anexosExtras = Array.isArray(modelo.anexosExtras)
            ? modelo.anexosExtras.map(e => ({
                label: e.label,
                obrigatorio: !!e.obrigatorio,
                ajuda: e.ajuda || ''
            }))
            : [];

        res.json({
            success: true,
            evento: {
                _id: evento._id, titulo: evento.titulo, slug: evento.slug,
                descricaoPublica: evento.descricaoPublica, local: evento.local,
                publicoAlvo: evento.publicoAlvo,
                dataInicioInscricao: evento.dataInicioInscricao,
                dataFimInscricao: evento.dataFimInscricao,
                dataInicioEvento: evento.dataInicioEvento,
                dataFimEvento: evento.dataFimEvento,
                vagas: evento.vagas, totalParticipantes: evento.totalParticipantes,
                inscricaoAberta,
                permiteMultiplasInscricoes: !!evento.permiteMultiplasInscricoes,

                // 🔥 CATEGORIAS
                usarCategorias,
                labelCategorias,
                categoriaObrigatoria,
                categorias,

                // 🔥 ANEXOS EXTRAS
                anexosExtras
            },
            sistemaCotas,
            anexos,
            perfilParticipante,
            jaInscritoInfo
        });
    } catch (error) {
        logger.error('❌ [EVENTOS] Erro ao buscar evento público:', error);
        res.status(500).json({ success: false, error: error.message });
    }
});

module.exports = router;