// ============================================================================
// backend/eventos/routes/avaliacoes.js
// Base: /api/eventos/avaliacoes
// ============================================================================

const express = require('express');
const router = express.Router();
const mongoose = require('mongoose');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

let multer = null;
try { multer = require('multer'); } catch (_) {}

let logger = console;
try { logger = require('../../../utils/logger'); } catch (_) {}

const Evento = require('../models/Evento');
const Inscricao = require('../models/Inscricao');
const Avaliacao = require('../models/Avaliacao');
const Avaliador = require('../models/Avaliador');
const ModeloEvento = require('../models/ModeloEvento');
const EventoConfigAvaliacao = require('../models/EventoConfigAvaliacao');
const EventoCertificado = require('../models/EventoCertificado');
const { authenticateAvaliador, authenticateGestor } = require('../middlewares/auth-eventos');
const regras = require('../services/regras');
const arquivos = require('../services/arquivos');
const arquivosBanco = require('../services/arquivos-banco');

const ehAdmin = (req) => req.userRole === 'admin' || req.userRole === 'super_admin';

// ============================================================================
// HELPERS
// ============================================================================

async function obterConfigEvento(evento, modelo) {
    const anexoAv = modelo?.anexos?.find(a => a.isAvaliativo);

    const defaults = {
        eventoId: evento._id,
        numAvaliadores: Math.max(1, parseInt(anexoAv?.numAvaliadores) || 1),
        modoDistribuicao: ['aleatorio', 'manual'].includes(anexoAv?.modoDistribuicao)
            ? anexoAv.modoDistribuicao
            : 'aleatorio',
        calcularMedia: anexoAv?.calcularMedia !== false,
        tipoMedia: anexoAv?.tipoMedia || 'aritmetica',
        exigeAssinaturaAvaliador: anexoAv?.exigeAssinaturaAvaliador === true
    };

    return EventoConfigAvaliacao.findOneAndUpdate(
        { eventoId: evento._id },
        { $setOnInsert: defaults },
        { upsert: true, new: true, setDefaultsOnInsert: true }
    );
}

const categoriasDoEvento = (evento) => (evento.modeloId?.usarCategorias
    ? (evento.modeloId.categorias || []).map(c => c.label)
    : []);

async function podeGerenciar(req, evento) {
    return ehAdmin(req) || (!!req.avaliadorId && regras.coordenaEvento(req.avaliadorId, evento));
}

async function recalcularMediaInscricao(inscricaoId, criterios) {
    const avaliacoes = await Avaliacao.find({
        inscricaoId,
        ehConsolidacao: false,
        status: 'Concluída'
    }).lean();

    if (avaliacoes.length === 0) return null;

    const media = regras.media(avaliacoes.map(a => regras.notaDaAvaliacao(a, criterios)));

    await Avaliacao.updateMany(
        { inscricaoId, ehConsolidacao: false },
        { $set: { notaFinalCalculada: media } }
    );

    return media;
}

// ============================================================================
// GET /minhas-avaliacoes
// ============================================================================
// Tudo o que o jurado já concluiu, mesmo de evento encerrado ou desvinculado
async function listarConcluidas(avaliadorId) {
    const avaliacoes = await Avaliacao.find({ avaliadorId, status: 'Concluída', ehConsolidacao: false })
        .select('eventoId inscricaoId notas parecer notaFinal dataConclusao')
        .sort({ dataConclusao: -1 })
        .lean();

    const [eventos, inscricoes] = await Promise.all([
        Evento.find({ _id: { $in: avaliacoes.map(a => a.eventoId) } }).populate('modeloId').lean(),
        Inscricao.find({ _id: { $in: avaliacoes.map(a => a.inscricaoId) } })
            .populate('participanteId', 'nomeCompleto').lean()
    ]);
    const porEvento = new Map(eventos.map(e => [String(e._id), e]));
    const porInscricao = new Map(inscricoes.map(i => [String(i._id), i]));

    return avaliacoes.map(a => {
        const evento = porEvento.get(String(a.eventoId));
        const inscricao = porInscricao.get(String(a.inscricaoId));
        if (!evento || !inscricao) return null;

        const modelo = evento.modeloId;
        const dados = inscricao.dadosPreenchidos || {};
        const categoria = dados.__categoria || '';
        const cega = (modelo?.anexos || []).find(x => x.isAvaliativo)?.avaliacaoCega === true;
        const criterios = modelo ? regras.obterCriterios(evento, modelo, categoria) : [];

        return {
            eventoId: evento._id,
            eventoNome: evento.titulo,
            protocolo: inscricao.protocolo,
            categoria,
            participante: regras.nomeDaEquipe(dados)
                || (cega ? `Inscrição ${inscricao.protocolo}` : (inscricao.participanteId?.nomeCompleto || '—')),
            notaFinal: a.notaFinal,
            parecer: a.parecer || '',
            dataConclusao: a.dataConclusao,
            notas: criterios.map(k => ({ label: k.label, nota: a.notas?.[k.label], maxima: k.notaMaxima }))
        };
    }).filter(Boolean);
}

router.get('/minhas-avaliacoes', authenticateAvaliador, async (req, res) => {
    try {
        const avaliadorId = req.avaliadorId;

        const avaliador = await Avaliador.findById(avaliadorId).select('eventos isCoordenador').lean();
        if (!avaliador) {
            return res.status(404).json({ success: false, error: 'Avaliador não encontrado' });
        }

        const eventosVinculadosIds = avaliador.eventos || [];
        const eventosCoordenados = await Evento.find({ coordenadores: avaliadorId }).select('_id').lean();
        const todosEventosIds = [...new Set([
            ...eventosVinculadosIds.map(id => String(id)),
            ...eventosCoordenados.map(e => String(e._id))
        ])].map(id => new mongoose.Types.ObjectId(id));

        if (todosEventosIds.length === 0) {
            return res.json({ success: true, pendentes: [], concluidas: await listarConcluidas(avaliadorId) });
        }

        const eventos = await Evento.find({ _id: { $in: todosEventosIds } })
            .populate({ path: 'modeloId', select: 'nomeModelo anexos anexosExtras requerAvaliacao' })
            .lean();

        const inscricoes = await Inscricao.find({
            eventoId: { $in: todosEventosIds },
            status: { $in: regras.STATUS_AVALIAVEIS }
        })
        .populate('participanteId', 'nomeCompleto')
        .lean();

        const avaliacoesDoAvaliador = await Avaliacao.find({
            avaliadorId,
            ehConsolidacao: false,
            inscricaoId: { $in: inscricoes.map(i => i._id) }
        }).select('inscricaoId status notas parecer').lean();

        const concluidasPorMim = new Set(
            avaliacoesDoAvaliador.filter(a => a.status === 'Concluída').map(a => String(a.inscricaoId))
        );
        const atribuidasParaMim = new Set(
            avaliacoesDoAvaliador.filter(a => a.status === 'Pendente').map(a => String(a.inscricaoId))
        );

        const rascunhos = new Map(avaliacoesDoAvaliador.map(a => [String(a.inscricaoId), a]));

        const contagem = await Avaliacao.aggregate([
            {
                $match: {
                    inscricaoId: { $in: inscricoes.map(i => i._id) },
                    ehConsolidacao: false
                }
            },
            { $group: { _id: '$inscricaoId', total: { $sum: 1 } } }
        ]);
        const totalPorInscricao = {};
        contagem.forEach(c => { totalPorInscricao[String(c._id)] = c.total; });

        const pendentes = [];

        for (const inscricao of inscricoes) {
            const inscIdStr = String(inscricao._id);
            if (concluidasPorMim.has(inscIdStr)) continue;

            const evento = eventos.find(e => String(e._id) === String(inscricao.eventoId));
            if (!evento) continue;
            const modelo = evento.modeloId;
            if (!modelo) continue;

            const anexoAvaliativo = (modelo.anexos || []).find(a => a.isAvaliativo);
            if (!anexoAvaliativo) continue;

            const cfg = await obterConfigEvento(evento, modelo);
            // vagas ocupadas = avaliações concluídas + atribuições em aberto
            const ocupadas = totalPorInscricao[inscIdStr] || 0;
            const atribuida = atribuidasParaMim.has(inscIdStr);
            if (!atribuida && (cfg.modoDistribuicao === 'manual' || ocupadas >= cfg.numAvaliadores)) continue;

            const dados = inscricao.dadosPreenchidos || {};
            const categoria = dados.__categoria || '';
            if (!regras.podeJulgar(cfg, avaliadorId, categoria)) continue;
            const criterios = regras.obterCriterios(evento, modelo, categoria);
            if (criterios.length === 0) continue;

            const cega = anexoAvaliativo.avaliacaoCega === true;
            const equipe = regras.nomeDaEquipe(dados);
            const anterior = rascunhos.get(inscIdStr);

            pendentes.push({
                eventoId: evento._id,
                eventoNome: evento.titulo,
                modeloNome: modelo.nomeModelo,
                anexoLabel: anexoAvaliativo.labelCustom || anexoAvaliativo.nomeOriginal || 'Ficha de Avaliação',
                inscricaoId: inscricao._id,
                protocolo: inscricao.protocolo,
                categoria,
                participante: equipe || (cega ? `Inscrição ${inscricao.protocolo}` : (inscricao.participanteId?.nomeCompleto || '—')),
                avaliacaoCega: cega,
                dadosPreenchidos: regras.dadosParaJurado(dados, cega),
                anexosParticipante: arquivos.assinarMapa(regras.anexosParaJurado(inscricao.anexosParticipante, modelo)),
                criteriosAvaliacao: criterios,
                notasAnteriores: anterior?.notas || {},
                parecerAnterior: anterior?.parecer || '',
                informacoesDocumento: anexoAvaliativo.informacoesDocumento || '',
                legendasNotas: anexoAvaliativo.legendasNotas || [],
                exigeAssinaturaAvaliador: cfg.exigeAssinaturaAvaliador === true,
                numAvaliadores: cfg.numAvaliadores,
                modoDistribuicao: cfg.modoDistribuicao,
                calcularMedia: cfg.calcularMedia,
                avaliacoesJaFeitas: ocupadas - (atribuida ? 1 : 0),
                atribuidoAMim: atribuida
            });
        }

        res.json({ success: true, pendentes, concluidas: await listarConcluidas(avaliadorId) });
    } catch (error) {
        logger.error('❌ [AVALIACOES] Erro em /minhas-avaliacoes:', error);
        res.status(500).json({ success: false, error: error.message });
    }
});

// ============================================================================
// POST / — Salvar avaliação
// ============================================================================
router.post('/', authenticateAvaliador, async (req, res) => {
    try {
        const { eventoId, inscricaoId, notas, parecer, assinaturaAvaliadorBase64 } = req.body;
        const anexoAvaliador = arquivos.limparMapa(req.body.anexoAvaliador);

        if (!mongoose.Types.ObjectId.isValid(eventoId) || !mongoose.Types.ObjectId.isValid(inscricaoId)) {
            return res.status(400).json({ success: false, error: 'eventoId e inscricaoId são obrigatórios' });
        }

        const avaliador = await Avaliador.findById(req.avaliadorId);
        if (!avaliador) return res.status(404).json({ success: false, error: 'Avaliador não encontrado' });

        const evento = await Evento.findById(eventoId).populate('modeloId');
        if (!evento) return res.status(404).json({ success: false, error: 'Evento não encontrado' });

        const vinculado = (avaliador.eventos || []).some(id => String(id) === String(eventoId))
            || regras.coordenaEvento(req.avaliadorId, evento);
        if (!vinculado) {
            return res.status(403).json({ success: false, error: 'Você não está vinculado a este evento' });
        }

        const inscricao = await Inscricao.findOne({ _id: inscricaoId, eventoId, status: { $in: regras.STATUS_AVALIAVEIS } });
        if (!inscricao) return res.status(404).json({ success: false, error: 'Inscrição não encontrada ou cancelada' });

        const cfg = await obterConfigEvento(evento, evento.modeloId);
        const existentes = await Avaliacao.find({ inscricaoId, ehConsolidacao: false })
            .select('avaliadorId status').lean();
        const minha = existentes.find(a => String(a.avaliadorId) === String(req.avaliadorId));

        if (minha?.status === 'Concluída') {
            return res.status(409).json({ success: false, error: 'Você já avaliou. Peça ao coordenador para reabrir.' });
        }
        if (!minha) {
            if (cfg.modoDistribuicao === 'manual') {
                return res.status(403).json({ success: false, error: 'Esta inscrição não foi atribuída a você.' });
            }
            if (existentes.length >= cfg.numAvaliadores) {
                return res.status(409).json({
                    success: false,
                    error: `Esta inscrição já tem os ${cfg.numAvaliadores} avaliador(es) previstos.`
                });
            }
        }

        if (cfg.exigeAssinaturaAvaliador && !regras.ehImagemBase64(assinaturaAvaliadorBase64)) {
            return res.status(400).json({
                success: false,
                error: 'Este termo exige a assinatura do avaliador. Assine antes de salvar.'
            });
        }

        // A nota é sempre calculada aqui; o valor enviado pelo navegador é ignorado
        const categoria = inscricao.dadosPreenchidos?.__categoria || '';
        if (!regras.podeJulgar(cfg, req.avaliadorId, categoria)) {
            return res.status(403).json({ success: false, error: `Você não é jurado da modalidade ${categoria}.` });
        }
        const criterios = regras.obterCriterios(evento, evento.modeloId, categoria);
        if (!criterios.length) {
            return res.status(400).json({ success: false, error: 'Não há critérios para esta categoria.' });
        }
        const validacao = regras.validarNotas(criterios, notas);
        if (validacao.erro) return res.status(400).json({ success: false, error: validacao.erro });

        const notaFinal = regras.calcularNota(criterios, validacao.notas);
        const anexo = anexoAvaliador && regras.ehArquivoAvaliador(anexoAvaliador.arquivo)
            ? { arquivo: anexoAvaliador.arquivo, nome: String(anexoAvaliador.nome || 'anexo').slice(0, 200) }
            : null;

        const av = await Avaliacao.findOneAndUpdate(
            { eventoId, inscricaoId, avaliadorId: req.avaliadorId },
            {
                $set: {
                    notas: validacao.notas,
                    parecer: String(parecer || '').trim().slice(0, 5000),
                    notaFinal,
                    assinaturaAvaliadorBase64: regras.ehImagemBase64(assinaturaAvaliadorBase64) ? assinaturaAvaliadorBase64 : null,
                    anexoAvaliador: anexo,
                    status: 'Concluída',
                    dataConclusao: new Date(),
                    modoDistribuicaoAplicado: cfg.modoDistribuicao,
                    lancadoPorAdmin: req.impersonadoPor || null
                },
                $setOnInsert: { atribuicao: cfg.modoDistribuicao }
            },
            { upsert: true, new: true }
        );

        // Congela a ficha: editar o modelo não muda mais este evento
        await Evento.updateOne(
            { _id: evento._id, 'fichaAvaliacao.0': { $exists: false } },
            { $set: { fichaAvaliacao: regras.criteriosDoModelo(evento.modeloId) } }
        );

        const media = cfg.calcularMedia ? await recalcularMediaInscricao(inscricaoId, criterios) : null;

        res.status(201).json({
            success: true,
            mensagem: 'Avaliação salva com sucesso!',
            avaliacao: { _id: av._id, notaFinal: av.notaFinal, notaFinalCalculada: media, createdAt: av.createdAt }
        });
    } catch (error) {
        logger.error('❌ [AVALIACOES] Erro ao salvar:', error);
        res.status(500).json({ success: false, error: error.message });
    }
});

// ============================================================================
// POST /anexo — documento anexado pelo jurado
// ============================================================================
let uploadAvaliador = null;
if (multer) {
    const dir = path.join(__dirname, '..', '..', 'uploads', 'eventos', 'avaliadores');
    fs.mkdirSync(dir, { recursive: true });
    uploadAvaliador = multer({
        storage: multer.diskStorage({
            destination: (req, file, cb) => cb(null, dir),
            filename: (req, file, cb) => cb(null,
                `avaliador-${crypto.randomBytes(16).toString('hex')}${path.extname(file.originalname).toLowerCase()}`)
        }),
        limits: { fileSize: 2 * 1024 * 1024, files: 1 },
        fileFilter: (req, file, cb) => {
            const ext = path.extname(file.originalname).toLowerCase();
            if (['.pdf', '.png', '.jpg', '.jpeg', '.doc', '.docx'].includes(ext)) return cb(null, true);
            cb(new Error('Tipo não permitido: ' + ext));
        }
    }).single('anexo');
}

router.post('/anexo', authenticateAvaliador, (req, res) => {
    if (!uploadAvaliador) return res.status(500).json({ success: false, error: 'Upload indisponível' });
    uploadAvaliador(req, res, async (err) => {
        if (err) return res.status(400).json({ success: false, error: err.code === 'LIMIT_FILE_SIZE' ? 'O arquivo passa de 2 MB.' : err.message });
        if (!req.file) return res.status(400).json({ success: false, error: 'Nenhum arquivo enviado' });
        try {
            await arquivosBanco.guardar(req.file, 'eventos/avaliadores');
        } catch (error) {
            logger.error('❌ [AVALIACOES] Erro ao guardar anexo:', error.message);
            return res.status(500).json({ success: false, error: 'Não foi possível salvar o arquivo' });
        }
        res.status(201).json({
            success: true,
            arquivo: arquivos.assinar(`/uploads/eventos/avaliadores/${req.file.filename}`),
            nome: req.file.originalname
        });
    });
});

// ============================================================================
// POST /reabrir/:avaliacaoId — devolve a avaliação ao jurado para correção
// ============================================================================
router.post('/reabrir/:avaliacaoId', authenticateGestor, async (req, res) => {
    try {
        if (!mongoose.Types.ObjectId.isValid(req.params.avaliacaoId)) {
            return res.status(400).json({ success: false, error: 'ID inválido' });
        }
        const avaliacao = await Avaliacao.findById(req.params.avaliacaoId);
        if (!avaliacao) return res.status(404).json({ success: false, error: 'Avaliação não encontrada' });
        const evento = await Evento.findById(avaliacao.eventoId);
        if (!evento || !(await podeGerenciar(req, evento))) {
            return res.status(403).json({ success: false, error: 'Acesso negado' });
        }
        avaliacao.status = 'Pendente';
        avaliacao.atribuicao = 'manual';   // "Limpar sorteio" não apaga
        await avaliacao.save();
        logger.info(`🔓 [AVALIACOES] Avaliação ${avaliacao._id} reabrida por ${req.avaliadorId || req.userId}`);
        res.json({ success: true, mensagem: 'Avaliação reaberta para o jurado.' });
    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});

// ============================================================================
// GET /configuracao/:eventoId
// ============================================================================
router.get('/configuracao/:eventoId', authenticateGestor, async (req, res) => {
    try {
        const { eventoId } = req.params;
        if (!mongoose.Types.ObjectId.isValid(eventoId)) {
            return res.status(400).json({ success: false, error: 'ID inválido' });
        }

        const evento = await Evento.findById(eventoId).populate('modeloId');
        if (!evento) return res.status(404).json({ success: false, error: 'Evento não encontrado' });

        if (!(await podeGerenciar(req, evento))) {
            return res.status(403).json({ success: false, error: 'Acesso negado' });
        }

        const anexoAv = (evento.modeloId?.anexos || []).find(a => a.isAvaliativo);
        if (!anexoAv) {
            return res.json({ success: true, configuracao: null, temAnexoAvaliativo: false });
        }

        const cfg = await obterConfigEvento(evento, evento.modeloId);

        res.json({
            success: true,
            configuracao: {
                numAvaliadores: cfg.numAvaliadores,
                modoDistribuicao: cfg.modoDistribuicao,
                calcularMedia: cfg.calcularMedia,
                tipoMedia: cfg.tipoMedia,
                exigeAssinaturaAvaliador: cfg.exigeAssinaturaAvaliador,
                sorteioExecutadoEm: cfg.sorteioExecutadoEm,
                sorteioExecutadoPor: cfg.sorteioExecutadoPor,
                categoriasPorJurado: cfg.categoriasPorJurado || {}
            },
            categorias: categoriasDoEvento(evento),
            temAnexoAvaliativo: true
        });
    } catch (error) {
        logger.error('❌ [AVALIACOES] Erro em GET /configuracao:', error);
        res.status(500).json({ success: false, error: error.message });
    }
});

// ============================================================================
// PUT /configuracao/:eventoId
// ============================================================================
router.put('/configuracao/:eventoId', authenticateGestor, async (req, res) => {
    try {
        const { eventoId } = req.params;
        const {
            numAvaliadores, modoDistribuicao, calcularMedia, tipoMedia, exigeAssinaturaAvaliador
        } = req.body;

        if (!mongoose.Types.ObjectId.isValid(eventoId)) {
            return res.status(400).json({ success: false, error: 'ID inválido' });
        }

        const evento = await Evento.findById(eventoId).populate('modeloId');
        if (!evento) return res.status(404).json({ success: false, error: 'Evento não encontrado' });

        if (!(await podeGerenciar(req, evento))) {
            return res.status(403).json({ success: false, error: 'Acesso negado' });
        }

        const anexoAv = (evento.modeloId?.anexos || []).find(a => a.isAvaliativo);
        if (!anexoAv) {
            return res.status(400).json({ success: false, error: 'Modelo não possui anexo avaliativo' });
        }

        const cfg = await obterConfigEvento(evento, evento.modeloId);

        if (typeof numAvaliadores !== 'undefined') {
            cfg.numAvaliadores = Math.max(1, Math.min(20, parseInt(numAvaliadores) || 1));
        }
        if (typeof modoDistribuicao !== 'undefined') {
            if (!['aleatorio', 'manual'].includes(modoDistribuicao)) {
                return res.status(400).json({ success: false, error: 'modoDistribuicao inválido' });
            }
            cfg.modoDistribuicao = modoDistribuicao;
        }
        if (typeof calcularMedia !== 'undefined') {
            cfg.calcularMedia = calcularMedia !== false;
        }
        if (typeof tipoMedia !== 'undefined') {
            if (!['aritmetica', 'ponderada'].includes(tipoMedia)) {
                return res.status(400).json({ success: false, error: 'tipoMedia inválido' });
            }
            cfg.tipoMedia = tipoMedia;
        }
        if (typeof exigeAssinaturaAvaliador !== 'undefined') {
            cfg.exigeAssinaturaAvaliador = exigeAssinaturaAvaliador === true;
        }

        await cfg.save();

        const verificado = await EventoConfigAvaliacao.findOne({ eventoId: evento._id }).lean();
        if (!verificado) {
            logger.error('❌ [AVALIACOES] Config desapareceu após save()');
            return res.status(500).json({ success: false, error: 'Erro ao salvar configuração' });
        }
        if (typeof modoDistribuicao !== 'undefined' && verificado.modoDistribuicao !== modoDistribuicao) {
            logger.error('❌ [AVALIACOES] modoDistribuicao não persistiu', {
                esperado: modoDistribuicao,
                obtido: verificado.modoDistribuicao
            });
            return res.status(500).json({
                success: false,
                error: 'Configuração não foi salva corretamente. Tente novamente.'
            });
        }

        res.json({
            success: true,
            mensagem: 'Configuração atualizada',
            configuracao: {
                numAvaliadores: verificado.numAvaliadores,
                modoDistribuicao: verificado.modoDistribuicao,
                calcularMedia: verificado.calcularMedia,
                tipoMedia: verificado.tipoMedia,
                exigeAssinaturaAvaliador: verificado.exigeAssinaturaAvaliador
            }
        });
    } catch (error) {
        logger.error('❌ [AVALIACOES] Erro em PUT /configuracao:', error);
        res.status(500).json({ success: false, error: error.message });
    }
});

// ============================================================================
// PUT /jurado-categorias/:eventoId — modalidades que cada jurado julga
// ============================================================================
router.put('/jurado-categorias/:eventoId', authenticateGestor, async (req, res) => {
    try {
        const { eventoId } = req.params;
        const { avaliadorId, categorias } = req.body || {};
        if (!mongoose.Types.ObjectId.isValid(eventoId) || !mongoose.Types.ObjectId.isValid(avaliadorId)
            || !Array.isArray(categorias)) {
            return res.status(400).json({ success: false, error: 'Dados inválidos' });
        }

        const evento = await Evento.findById(eventoId).populate('modeloId');
        if (!evento) return res.status(404).json({ success: false, error: 'Evento não encontrado' });
        if (!(await podeGerenciar(req, evento))) {
            return res.status(403).json({ success: false, error: 'Acesso negado' });
        }
        if (!(await Avaliador.findOne({ _id: avaliadorId, eventos: eventoId }))) {
            return res.status(404).json({ success: false, error: 'Avaliador não vinculado a este evento' });
        }
        const validas = categoriasDoEvento(evento);
        const escolhidas = validas.filter(c => categorias.includes(c));
        if (escolhidas.length !== categorias.length) {
            return res.status(400).json({ success: false, error: 'Modalidade inválida' });
        }

        const cfg = await obterConfigEvento(evento, evento.modeloId);
        cfg.categoriasPorJurado = { ...(cfg.categoriasPorJurado || {}), [avaliadorId]: escolhidas };
        cfg.markModified('categoriasPorJurado');
        await cfg.save();

        // Atribuições ainda não feitas, de modalidades que ele deixou de julgar, são desfeitas
        const abertas = await Avaliacao.find({ eventoId, avaliadorId, status: 'Pendente', ehConsolidacao: false })
            .populate('inscricaoId', 'dadosPreenchidos').lean();
        const remover = abertas
            .filter(a => !regras.podeJulgar(cfg, avaliadorId, a.inscricaoId?.dadosPreenchidos?.__categoria || ''))
            .map(a => a._id);
        if (remover.length) await Avaliacao.deleteMany({ _id: { $in: remover } });

        res.json({ success: true, mensagem: 'Modalidades salvas', atribuicoesRemovidas: remover.length });
    } catch (error) {
        logger.error('❌ [AVALIACOES] Erro em /jurado-categorias:', error);
        res.status(500).json({ success: false, error: error.message });
    }
});

// ============================================================================
// POST /sortear/:eventoId
// ============================================================================
router.post('/sortear/:eventoId', authenticateGestor, async (req, res) => {
    try {
        const { eventoId } = req.params;
        if (!mongoose.Types.ObjectId.isValid(eventoId)) {
            return res.status(400).json({ success: false, error: 'ID inválido' });
        }

        const evento = await Evento.findById(eventoId).populate('modeloId');
        if (!evento) return res.status(404).json({ success: false, error: 'Evento não encontrado' });

        if (!(await podeGerenciar(req, evento))) {
            return res.status(403).json({ success: false, error: 'Acesso negado' });
        }

        const anexoAv = (evento.modeloId?.anexos || []).find(a => a.isAvaliativo);
        if (!anexoAv) {
            return res.status(400).json({ success: false, error: 'Modelo não possui anexo avaliativo' });
        }

        const cfg = await obterConfigEvento(evento, evento.modeloId);
        if (cfg.modoDistribuicao !== 'aleatorio') {
            return res.status(400).json({
                success: false,
                error: 'Sorteio só está disponível no modo aleatório. Altere o modo na configuração.'
            });
        }

        const avaliadores = await Avaliador.find({
            eventos: eventoId,
            status: 'Ativo',
            isCoordenador: false
        }).select('_id nomeCompleto email').lean();

        if (avaliadores.length === 0) {
            return res.status(400).json({
                success: false,
                error: 'Nenhum avaliador ativo vinculado a este evento.'
            });
        }

        const inscricoes = await Inscricao.find({
            eventoId,
            status: { $in: regras.STATUS_AVALIAVEIS }
        }).select('_id dadosPreenchidos').lean();

        if (inscricoes.length === 0) {
            return res.json({ success: true, mensagem: 'Nenhuma inscrição para sortear.', criadas: 0 });
        }

        // carga atual de cada jurado, para dividir por igual
        const carga = new Map(avaliadores.map(a => [String(a._id), 0]));
        (await Avaliacao.find({ eventoId, ehConsolidacao: false }).select('avaliadorId').lean())
            .forEach(a => { const k = String(a.avaliadorId); if (carga.has(k)) carga.set(k, carga.get(k) + 1); });

        let criadas = 0;
        const jaAtribuidas = [];
        const semSorteio = [];

        for (const inscricao of inscricoes) {
            const existentes = await Avaliacao.find({
                inscricaoId: inscricao._id,
                ehConsolidacao: false
            }).select('avaliadorId status').lean();

            const concluidas = existentes.filter(e => e.status === 'Concluída');
            const pendentes = existentes.filter(e => e.status === 'Pendente');
            const faltam = cfg.numAvaliadores - concluidas.length - pendentes.length;

            if (faltam <= 0) {
                jaAtribuidas.push(inscricao._id);
                continue;
            }

            const idsJaVinculados = new Set(existentes.map(e => String(e.avaliadorId)));
            const categoria = inscricao.dadosPreenchidos?.__categoria || '';
            const candidatos = avaliadores.filter(a => !idsJaVinculados.has(String(a._id))
                && regras.podeJulgar(cfg, a._id, categoria));

            if (candidatos.length < faltam) {
                semSorteio.push({ inscricaoId: inscricao._id, faltam, disponiveis: candidatos.length });
            }

            const sorteados = candidatos
                .map(a => ({ a, carga: carga.get(String(a._id)), acaso: Math.random() }))
                .sort((x, y) => x.carga - y.carga || x.acaso - y.acaso)
                .slice(0, faltam)
                .map(x => x.a);
            sorteados.forEach(a => carga.set(String(a._id), carga.get(String(a._id)) + 1));

            for (const av of sorteados) {
                await Avaliacao.findOneAndUpdate(
                    { eventoId, inscricaoId: inscricao._id, avaliadorId: av._id },
                    {
                        $setOnInsert: {
                            notas: {}, parecer: '', notaFinal: null,
                            status: 'Pendente',
                            modoDistribuicaoAplicado: 'aleatorio',
                            atribuicao: 'aleatorio',
                            ehConsolidacao: false
                        }
                    },
                    { upsert: true }
                );
                criadas++;
            }
        }

        cfg.sorteioExecutadoEm = new Date();
        cfg.sorteioExecutadoPor = req.avaliadorId || null;
        await cfg.save();

        res.json({
            success: true,
            mensagem: `Sorteio concluído: ${criadas} atribuição(ões) criada(s).`,
            criadas,
            jaAtribuidas: jaAtribuidas.length,
            semSorteio: semSorteio.length,
            detalhes: semSorteio
        });
    } catch (error) {
        logger.error('❌ [AVALIACOES] Erro em /sortear:', error);
        res.status(500).json({ success: false, error: error.message });
    }
});

// ============================================================================
// POST /limpar-sorteio/:eventoId
// ============================================================================
router.post('/limpar-sorteio/:eventoId', authenticateGestor, async (req, res) => {
    try {
        const { eventoId } = req.params;
        if (!mongoose.Types.ObjectId.isValid(eventoId)) {
            return res.status(400).json({ success: false, error: 'ID inválido' });
        }

        const evento = await Evento.findById(eventoId).populate('modeloId');
        if (!evento) return res.status(404).json({ success: false, error: 'Evento não encontrado' });

        if (!(await podeGerenciar(req, evento))) {
            return res.status(403).json({ success: false, error: 'Acesso negado' });
        }

        const resultado = await Avaliacao.deleteMany({
            eventoId,
            ehConsolidacao: false,
            status: 'Pendente',
            atribuicao: 'aleatorio'
        });

        const cfg = await obterConfigEvento(evento, evento.modeloId);
        cfg.sorteioExecutadoEm = null;
        cfg.sorteioExecutadoPor = null;
        await cfg.save();

        res.json({
            success: true,
            mensagem: `${resultado.deletedCount} atribuição(ões) removida(s).`,
            removidas: resultado.deletedCount
        });
    } catch (error) {
        logger.error('❌ [AVALIACOES] Erro em /limpar-sorteio:', error);
        res.status(500).json({ success: false, error: error.message });
    }
});

// ============================================================================
// GET /pendentes-coordenador/:eventoId
// ============================================================================
router.get('/pendentes-coordenador/:eventoId', authenticateGestor, async (req, res) => {
    try {
        const { eventoId } = req.params;
        if (!mongoose.Types.ObjectId.isValid(eventoId)) {
            return res.status(400).json({ success: false, error: 'ID inválido' });
        }

        const evento = await Evento.findById(eventoId).populate('modeloId');
        if (!evento) return res.status(404).json({ success: false, error: 'Evento não encontrado' });

        if (!(await podeGerenciar(req, evento))) {
            return res.status(403).json({ success: false, error: 'Acesso negado' });
        }

        const inscricoes = await Inscricao.find({
            eventoId,
            status: { $in: regras.STATUS_AVALIAVEIS }
        })
        .populate('participanteId', 'nomeCompleto email')
        .sort({ createdAt: 1 })
        .lean();

        const todasAvaliacoes = await Avaliacao.find({ eventoId, ehConsolidacao: false })
            .populate('avaliadorId', 'nomeCompleto email')
            .lean();

        const porInscricao = {};
        todasAvaliacoes.forEach(a => {
            const k = String(a.inscricaoId);
            if (!porInscricao[k]) porInscricao[k] = [];
            porInscricao[k].push(a);
        });

        const cfg = await obterConfigEvento(evento, evento.modeloId);

        const pendentes = inscricoes.map(i => {
            const avs = porInscricao[String(i._id)] || [];
            const concluidas = avs.filter(a => a.status === 'Concluída');
            const pendentesAtribuidas = avs.filter(a => a.status === 'Pendente');
            
            // 🔥 Captura a categoria que o aluno escolheu no ato da inscrição
            const dados = i.dadosPreenchidos || {};
            const categoria = dados['__categoria'] || null;

            return {
                inscricaoId: i._id,
                protocolo: i.protocolo,
                participante: i.participanteId?.nomeCompleto || '—',
                participanteEmail: i.participanteId?.email || '',
                categoria: categoria, // Adicionado aqui
                totalAvaliacoes: avs.length,
                concluidas: concluidas.length,
                pendentesAtribuidas: pendentesAtribuidas.length,
                faltamAtribuir: Math.max(0, cfg.numAvaliadores - avs.length),
                avaliadores: avs.map(a => ({
                    avaliacaoId: a._id,
                    avaliadorId: a.avaliadorId?._id,
                    nome: a.avaliadorId?.nomeCompleto || '—',
                    email: a.avaliadorId?.email || '',
                    status: a.status,
                    nota: a.notaFinal,
                    atribuicao: a.atribuicao
                }))
            };
        });

        res.json({
            success: true,
            pendentes,
            configuracao: {
                numAvaliadores: cfg.numAvaliadores,
                modoDistribuicao: cfg.modoDistribuicao,
                calcularMedia: cfg.calcularMedia,
                tipoMedia: cfg.tipoMedia,
                exigeAssinaturaAvaliador: cfg.exigeAssinaturaAvaliador,
                sorteioExecutadoEm: cfg.sorteioExecutadoEm,
                categoriasPorJurado: cfg.categoriasPorJurado || {}
            }
        });
    } catch (error) {
        logger.error('❌ [AVALIACOES] Erro em /pendentes-coordenador:', error);
        res.status(500).json({ success: false, error: error.message });
    }
});

// ============================================================================
// POST /atribuir-manual
// ============================================================================
router.post('/atribuir-manual', authenticateGestor, async (req, res) => {
    try {
        const { eventoId, inscricaoId, avaliadorId } = req.body;

        if (!eventoId || !inscricaoId || !avaliadorId) {
            return res.status(400).json({ success: false, error: 'eventoId, inscricaoId e avaliadorId são obrigatórios' });
        }

        const evento = await Evento.findById(eventoId).populate('modeloId');
        if (!evento) return res.status(404).json({ success: false, error: 'Evento não encontrado' });

        if (!(await podeGerenciar(req, evento))) {
            return res.status(403).json({ success: false, error: 'Acesso negado' });
        }

        const inscricao = await Inscricao.findOne({ _id: inscricaoId, eventoId });
        if (!inscricao) return res.status(404).json({ success: false, error: 'Inscrição não encontrada' });

        const avaliadorDestino = await Avaliador.findOne({ _id: avaliadorId, eventos: eventoId });
        if (!avaliadorDestino) return res.status(404).json({ success: false, error: 'Avaliador não vinculado a este evento' });

        const categoria = inscricao.dadosPreenchidos?.__categoria || '';
        if (!regras.podeJulgar(await obterConfigEvento(evento, evento.modeloId), avaliadorId, categoria)) {
            return res.status(400).json({ success: false, error: `Este jurado não julga a modalidade ${categoria}.` });
        }

        const existente = await Avaliacao.findOne({
            avaliadorId,
            inscricaoId,
            ehConsolidacao: false
        });
        if (existente) {
            return res.status(409).json({ success: false, error: 'Este avaliador já foi atribuído/avaliou esta inscrição' });
        }

        const pendente = new Avaliacao({
            avaliadorId,
            eventoId,
            inscricaoId,
            notas: {},
            parecer: '',
            notaFinal: null,
            status: 'Pendente',
            modoDistribuicaoAplicado: 'manual',
            atribuicao: 'manual',
            ehConsolidacao: false
        });
        await pendente.save();

        res.json({ success: true, mensagem: 'Avaliador atribuído com sucesso', avaliacao: pendente });
    } catch (error) {
        logger.error('❌ [AVALIACOES] Erro em /atribuir-manual:', error);
        res.status(500).json({ success: false, error: error.message });
    }
});

// ============================================================================
// POST /atribuir-manual-lote
// ============================================================================
router.post('/atribuir-manual-lote', authenticateGestor, async (req, res) => {
    try {
        const { eventoId, inscricaoId, avaliadoresIds } = req.body;

        if (!eventoId || !inscricaoId || !Array.isArray(avaliadoresIds) || avaliadoresIds.length === 0) {
            return res.status(400).json({ success: false, error: 'eventoId, inscricaoId e avaliadoresIds são obrigatórios' });
        }

        const evento = await Evento.findById(eventoId).populate('modeloId');
        if (!evento) return res.status(404).json({ success: false, error: 'Evento não encontrado' });

        if (!(await podeGerenciar(req, evento))) {
            return res.status(403).json({ success: false, error: 'Acesso negado' });
        }

        const inscricao = await Inscricao.findOne({ _id: inscricaoId, eventoId });
        if (!inscricao) return res.status(404).json({ success: false, error: 'Inscrição não encontrada' });

        const cfg = await obterConfigEvento(evento, evento.modeloId);

        const jaAtribuidas = await Avaliacao.countDocuments({
            inscricaoId,
            ehConsolidacao: false
        });

        const criadas = [];
        const erros = [];

        for (const avId of avaliadoresIds) {
            if (jaAtribuidas + criadas.length >= cfg.numAvaliadores) {
                erros.push({ avaliadorId: avId, erro: `Limite de ${cfg.numAvaliadores} avaliação(ões) já atingido` });
                continue;
            }

            const avaliadorDestino = await Avaliador.findOne({ _id: avId, eventos: eventoId });
            if (!avaliadorDestino) {
                erros.push({ avaliadorId: avId, erro: 'Avaliador não encontrado' });
                continue;
            }
            if (!regras.podeJulgar(cfg, avId, inscricao.dadosPreenchidos?.__categoria || '')) {
                erros.push({ avaliadorId: avId, erro: 'Não julga esta modalidade' });
                continue;
            }

            const existente = await Avaliacao.findOne({
                avaliadorId: avId,
                inscricaoId,
                ehConsolidacao: false
            });
            if (existente) {
                erros.push({ avaliadorId: avId, erro: 'Já atribuído/avaliou' });
                continue;
            }

            const pendente = new Avaliacao({
                avaliadorId: avId,
                eventoId,
                inscricaoId,
                notas: {},
                parecer: '',
                notaFinal: null,
                status: 'Pendente',
                modoDistribuicaoAplicado: 'manual',
                atribuicao: 'manual',
                ehConsolidacao: false
            });
            await pendente.save();
            criadas.push(pendente._id);
        }

        res.json({
            success: true,
            mensagem: `${criadas.length} atribuição(ões) criada(s)`,
            criadas,
            erros
        });
    } catch (error) {
        logger.error('❌ [AVALIACOES] Erro em /atribuir-manual-lote:', error);
        res.status(500).json({ success: false, error: error.message });
    }
});

// ============================================================================
// DELETE /atribuir-manual/:avaliacaoId
// ============================================================================
router.delete('/atribuir-manual/:avaliacaoId', authenticateGestor, async (req, res) => {
    try {
        const { avaliacaoId } = req.params;

        const avaliacao = await Avaliacao.findById(avaliacaoId).populate('eventoId');
        if (!avaliacao) return res.status(404).json({ success: false, error: 'Avaliação não encontrada' });

        if (avaliacao.status !== 'Pendente') {
            return res.status(400).json({ success: false, error: 'Só é possível remover atribuições pendentes' });
        }

        const evento = avaliacao.eventoId;
        if (!(await podeGerenciar(req, evento))) {
            return res.status(403).json({ success: false, error: 'Acesso negado' });
        }

        await Avaliacao.findByIdAndDelete(avaliacaoId);
        res.json({ success: true, mensagem: 'Atribuição removida' });
    } catch (error) {
        logger.error('❌ [AVALIACOES] Erro ao remover atribuição:', error);
        res.status(500).json({ success: false, error: error.message });
    }
});

// ============================================================================
// GET /coordenador-relatorio/:eventoId
// ============================================================================
router.get('/coordenador-relatorio/:eventoId', authenticateGestor, async (req, res) => {
    try {
        const { eventoId } = req.params;
        if (!mongoose.Types.ObjectId.isValid(eventoId)) {
            return res.status(400).json({ success: false, error: 'ID inválido' });
        }

        const evento = await Evento.findById(eventoId).populate('modeloId');
        if (!evento) return res.status(404).json({ success: false, error: 'Evento não encontrado' });

        if (!(await podeGerenciar(req, evento))) {
            return res.status(403).json({ success: false, error: 'Acesso negado' });
        }

        const cfg = await obterConfigEvento(evento, evento.modeloId);

        const avaliacoes = await Avaliacao.find({
            eventoId,
            ehConsolidacao: false,
            status: 'Concluída'
        })
            .populate({
                path: 'inscricaoId',
                populate: { path: 'participanteId', select: 'nomeCompleto email' }
            })
            .populate('avaliadorId', 'nomeCompleto email')
            .lean();

        const inscricoes = await Inscricao.find({ eventoId, status: { $in: regras.STATUS_AVALIAVEIS } })
            .populate('participanteId', 'nomeCompleto')
            .lean();

        const ranking = regras.montarRanking({
            inscricoes,
            avaliacoes: avaliacoes.map(a => ({ ...a, inscricaoId: a.inscricaoId?._id || a.inscricaoId })),
            evento, modelo: evento.modeloId, numAvaliadores: cfg.numAvaliadores
        });

        const relatorio = ranking.filter(l => l.quantidade > 0).map(l => {
            const inscricao = inscricoes.find(i => String(i._id) === l.inscricaoId);
            const criterios = regras.obterCriterios(evento, evento.modeloId, l.categoria);
            return {
                inscricao: { _id: l.inscricaoId, protocolo: inscricao.protocolo, participanteId: inscricao.participanteId },
                equipe: l.equipe,
                integrantes: regras.integrantes(inscricao.dadosPreenchidos),
                categoria: l.categoria,
                posicao: l.posicao,
                completa: l.completa,
                notas: avaliacoes
                    .filter(a => String(a.inscricaoId?._id || a.inscricaoId) === l.inscricaoId)
                    .map(a => ({
                        avaliacaoId: a._id,
                        avaliador: a.avaliadorId?.nomeCompleto || '—',
                        notaFinal: regras.notaDaAvaliacao(a, criterios),
                        parecer: a.parecer,
                        createdAt: a.createdAt,
                        notas: a.notas || {},
                        anexoAvaliador: a.anexoAvaliador
                            ? { ...a.anexoAvaliador, arquivo: arquivos.assinar(a.anexoAvaliador.arquivo) } : null,
                        lancadoPorAdmin: !!a.lancadoPorAdmin,
                        assinaturaAvaliadorBase64: a.assinaturaAvaliadorBase64 || null,
                        atribuicao: a.atribuicao
                    })),
                mediaFinal: l.media === null ? '—' : l.media.toFixed(2),
                quantidadeAvaliacoes: l.quantidade
            };
        });

        res.json({
            success: true,
            relatorio,
            evento: {
                titulo: evento.titulo,
                local: evento.local || '',
                data: evento.dataInicioEvento || null
            },
            semAvaliacao: ranking.filter(l => l.quantidade === 0).length,
            configuracao: {
                numAvaliadores: cfg.numAvaliadores,
                modoDistribuicao: cfg.modoDistribuicao,
                calcularMedia: cfg.calcularMedia,
                tipoMedia: cfg.tipoMedia,
                exigeAssinaturaAvaliador: cfg.exigeAssinaturaAvaliador
            }
        });
    } catch (error) {
        logger.error('❌ [AVALIACOES] Erro em /coordenador-relatorio:', error);
        res.status(500).json({ success: false, error: error.message });
    }
});

// ============================================================================
// CERTIFICADOS — valem para eventos com e sem avaliação
// ============================================================================
async function linhasDeCertificado(evento) {
    const comAvaliacao = !!regras.anexoAvaliativo(evento.modeloId);
    const inscricoes = await Inscricao.find({
        eventoId: evento._id,
        // sem jurados, só quem foi confirmado ou compareceu recebe certificado
        status: { $in: comAvaliacao ? regras.STATUS_AVALIAVEIS : ['Confirmada', 'Presente'] }
    }).populate('participanteId', 'nomeCompleto email').lean();

    const base = (i) => ({
        inscricaoId: String(i._id),
        equipe: regras.nomeDaEquipe(i.dadosPreenchidos),
        nome: i.participanteId?.nomeCompleto || 'Participante',
        integrantes: regras.integrantes(i.dadosPreenchidos),
        categoria: i.dadosPreenchidos?.__categoria || ''
    });
    const emails = [];
    let linhas, incompletas = 0;

    if (comAvaliacao) {
        const cfg = await obterConfigEvento(evento, evento.modeloId);
        const avaliacoes = await Avaliacao.find({ eventoId: evento._id, ehConsolidacao: false, status: 'Concluída' }).lean();
        const ranking = regras.montarRanking({
            inscricoes, avaliacoes, evento, modelo: evento.modeloId, numAvaliadores: cfg.numAvaliadores
        }).filter(l => l.quantidade > 0);
        linhas = ranking.map(l => {
            const i = inscricoes.find(x => String(x._id) === l.inscricaoId);
            if (!l.completa) incompletas++;
            return { ...base(i), posicao: l.posicao, mediaFinal: l.media === null ? null : l.media.toFixed(2) };
        });
    } else {
        linhas = inscricoes.map(i => ({ ...base(i), posicao: null, mediaFinal: null }))
            .sort((a, b) => a.categoria.localeCompare(b.categoria, 'pt-BR') || (a.equipe || a.nome).localeCompare(b.equipe || b.nome, 'pt-BR'));
    }

    const incluidas = new Set(linhas.map(l => l.inscricaoId));
    inscricoes.forEach(i => {
        if (incluidas.has(String(i._id)) && i.participanteId?.email) emails.push(i.participanteId.email);
    });
    const total = await Inscricao.countDocuments({ eventoId: evento._id, status: { $ne: 'Cancelada' } });

    return { comAvaliacao, linhas, incompletas, fora: total - linhas.length, emails: [...new Set(emails)].filter(e => e.includes('@')) };
}

async function eventoDoGestor(req, res) {
    if (!mongoose.Types.ObjectId.isValid(req.params.eventoId)) {
        res.status(400).json({ success: false, error: 'ID inválido' });
        return null;
    }
    const evento = await Evento.findById(req.params.eventoId).populate('modeloId');
    if (!evento) { res.status(404).json({ success: false, error: 'Evento não encontrado' }); return null; }
    if (!(await podeGerenciar(req, evento))) { res.status(403).json({ success: false, error: 'Acesso negado' }); return null; }
    return evento;
}

router.get('/certificados/:eventoId', authenticateGestor, async (req, res) => {
    try {
        const evento = await eventoDoGestor(req, res);
        if (!evento) return;
        const dados = await linhasDeCertificado(evento);
        const salvo = await EventoCertificado.findOne({ eventoId: evento._id }).select('-linhas').lean();
        res.json({
            success: true,
            ...dados,
            publicado: salvo,
            evento: { titulo: evento.titulo, local: evento.local || '', data: evento.dataInicioEvento || null }
        });
    } catch (error) {
        logger.error('❌ [AVALIACOES] Erro em GET /certificados:', error);
        res.status(500).json({ success: false, error: error.message });
    }
});

router.post('/certificados/:eventoId', authenticateGestor, async (req, res) => {
    try {
        const evento = await eventoDoGestor(req, res);
        if (!evento) return;
        const { titulo, org, data, assinaturas, mostrarPontuacao, logo } = req.body || {};
        const curto = (v) => String(v || '').trim().slice(0, 200);
        if (logo && !regras.ehImagemBase64(logo)) {
            return res.status(400).json({ success: false, error: 'Logo inválido. Use uma imagem PNG ou JPG menor.' });
        }
        const { linhas, comAvaliacao } = await linhasDeCertificado(evento);
        if (!linhas.length) {
            return res.status(400).json({
                success: false,
                error: comAvaliacao
                    ? 'Ainda não há equipes avaliadas.'
                    : 'Marque as inscrições como "Confirmada" ou "Presente" antes de liberar.'
            });
        }
        await EventoCertificado.findOneAndUpdate(
            { eventoId: evento._id },
            { $set: {
                publicadoEm: new Date(),
                titulo: curto(titulo) || evento.titulo,
                org: curto(org),
                data: curto(data),
                assinaturas: (Array.isArray(assinaturas) ? assinaturas : []).map(curto).filter(Boolean).slice(0, 2),
                mostrarPontuacao: mostrarPontuacao === true,
                logo: logo || null,
                comAvaliacao,
                linhas
            } },
            { upsert: true }
        );
        res.json({ success: true, mensagem: `${linhas.length} certificado(s) liberado(s) aos participantes.` });
    } catch (error) {
        logger.error('❌ [AVALIACOES] Erro em POST /certificados:', error);
        res.status(500).json({ success: false, error: error.message });
    }
});

router.delete('/certificados/:eventoId', authenticateGestor, async (req, res) => {
    try {
        const evento = await eventoDoGestor(req, res);
        if (!evento) return;
        await EventoCertificado.deleteOne({ eventoId: evento._id });
        res.json({ success: true, mensagem: 'Certificados recolhidos. Os participantes não os veem mais.' });
    } catch (error) {
        logger.error('❌ [AVALIACOES] Erro em DELETE /certificados:', error);
        res.status(500).json({ success: false, error: error.message });
    }
});

// ============================================================================
// GET /estatisticas/:eventoId
// ============================================================================
router.get('/estatisticas/:eventoId', authenticateGestor, async (req, res) => {
    try {
        const { eventoId } = req.params;
        if (!mongoose.Types.ObjectId.isValid(eventoId)) {
            return res.status(400).json({ success: false, error: 'ID inválido' });
        }

        const evento = await Evento.findById(eventoId).populate('modeloId');
        if (!evento) return res.status(404).json({ success: false, error: 'Evento não encontrado' });

        if (!(await podeGerenciar(req, evento))) {
            return res.status(403).json({ success: false, error: 'Acesso negado' });
        }

        const cfg = await obterConfigEvento(evento, evento.modeloId);

        const inscricoes = await Inscricao.find({
            eventoId,
            status: { $in: regras.STATUS_AVALIAVEIS }
        })
            .populate('participanteId', 'nomeCompleto email')
            .sort({ createdAt: 1 })
            .lean();

        const avaliacoes = await Avaliacao.find({
            eventoId,
            ehConsolidacao: false
        })
            .populate('avaliadorId', 'nomeCompleto email')
            .lean();

        const porInscricao = {};
        avaliacoes.forEach(a => {
            const k = String(a.inscricaoId);
            if (!porInscricao[k]) porInscricao[k] = [];
            porInscricao[k].push(a);
        });

        const detalhes = inscricoes.map(i => {
            const avs = porInscricao[String(i._id)] || [];
            const concluidas = avs.filter(a => a.status === 'Concluída');
            const pendentes = avs.filter(a => a.status === 'Pendente');
            const somaNotas = concluidas.reduce((acc, a) => acc + (a.notaFinal || 0), 0);
            const media = concluidas.length > 0 ? parseFloat((somaNotas / concluidas.length).toFixed(2)) : null;
            const completo = concluidas.length >= cfg.numAvaliadores;

            return {
                inscricaoId: i._id,
                protocolo: i.protocolo,
                participante: i.participanteId?.nomeCompleto || '—',
                participanteEmail: i.participanteId?.email || '',
                statusInscricao: i.status,
                totalAvaliadores: concluidas.length,
                pendentes: pendentes.length,
                faltam: Math.max(0, cfg.numAvaliadores - concluidas.length),
                media,
                completo,
                avaliacoes: avs.map(a => ({
                    avaliacaoId: a._id,
                    avaliador: a.avaliadorId?.nomeCompleto || '—',
                    avaliadorEmail: a.avaliadorId?.email || '',
                    status: a.status,
                    notaFinal: a.notaFinal,
                    parecer: a.parecer || '',
                    notas: a.notas || {},
                    lancadoPorAdmin: !!a.lancadoPorAdmin,
                    assinaturaAvaliadorBase64: a.assinaturaAvaliadorBase64 || null,
                    atribuicao: a.atribuicao,
                    createdAt: a.createdAt
                }))
            };
        });

        const totalInscricoes = detalhes.length;
        const comMedia = detalhes.filter(d => d.media !== null);
        const medias = comMedia.map(d => d.media);
        const somaMedias = medias.reduce((a, b) => a + b, 0);
        const mediaGeral = medias.length > 0 ? parseFloat((somaMedias / medias.length).toFixed(2)) : null;
        const maiorNota = medias.length > 0 ? Math.max(...medias) : null;
        const menorNota = medias.length > 0 ? Math.min(...medias) : null;

        const completaAvaliacoes = detalhes.filter(d => d.completo).length;
        const pendentesAvaliacao = detalhes.filter(d => !d.completo && d.totalAvaliadores > 0).length;
        const semAvaliacao = detalhes.filter(d => d.totalAvaliadores === 0).length;
        const totalAvaliacoesConcluidas = detalhes.reduce((acc, d) => acc + d.totalAvaliadores, 0);
        const totalAvaliacoesPendentes = detalhes.reduce((acc, d) => acc + d.pendentes, 0);

        res.json({
            success: true,
            resumo: {
                totalInscricoes,
                completaAvaliacoes,
                pendentesAvaliacao,
                semAvaliacao,
                totalAvaliacoesConcluidas,
                totalAvaliacoesPendentes,
                mediaGeral,
                maiorNota,
                menorNota
            },
            configuracao: {
                numAvaliadores: cfg.numAvaliadores,
                modoDistribuicao: cfg.modoDistribuicao,
                calcularMedia: cfg.calcularMedia,
                tipoMedia: cfg.tipoMedia,
                exigeAssinaturaAvaliador: cfg.exigeAssinaturaAvaliador,
                sorteioExecutadoEm: cfg.sorteioExecutadoEm
            },
            detalhes
        });
    } catch (error) {
        logger.error('❌ [AVALIACOES] Erro em /estatisticas:', error);
        res.status(500).json({ success: false, error: error.message });
    }
});

module.exports = router;