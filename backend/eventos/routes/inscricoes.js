// ============================================================================
// backend/eventos/routes/inscricoes.js
// Base: /api/eventos/inscricoes
// ============================================================================

const express = require('express');
const router = express.Router();
const mongoose = require('mongoose');
const jwt = require('jsonwebtoken');

let logger = console;
try { logger = require('../../../utils/logger'); } catch (_) {}

const Inscricao = require('../models/Inscricao');
const Evento = require('../models/Evento');
const Avaliacao = require('../models/Avaliacao');
const arquivos = require('../services/arquivos');
const arquivosBanco = require('../services/arquivos-banco');
const { atualizarTotalDoEvento } = require('../services/contagem');
const regras = require('../services/regras');
const { authenticateToken, isSuperAdmin, authenticateAvaliador } = require('../middlewares/auth-eventos');

// ---- /minhas — participante autenticado vê suas inscrições ----
router.get('/minhas', async (req, res) => {
    try {
        const auth = req.headers['authorization'];
        const token = auth && auth.split(' ')[1];
        if (!token) return res.status(401).json({ success: false, error: 'Token não fornecido' });

        let participanteId;
        try {
            const decoded = jwt.verify(token, process.env.JWT_SECRET);
            if (decoded.type !== 'participante_eventos') {
                return res.status(403).json({ success: false, error: 'Token inválido' });
            }
            participanteId = decoded.id;
        } catch (e) {
            return res.status(403).json({ success: false, error: 'Token inválido ou expirado' });
        }

        const inscricoes = await Inscricao.find({ participanteId })
            .sort({ createdAt: -1 })
            .populate({
                path: 'eventoId',
                select: 'titulo slug status dataInicioInscricao dataFimInscricao dataInicioEvento dataFimEvento vagas totalParticipantes local descricaoPublica'
            })
            .lean();

        const agora = new Date();
        const resultado = inscricoes
            .filter(i => i.eventoId)
            .map(i => {
                const ev = i.eventoId;
                let categoria = 'encerradas';
                if (ev.status === 'Publicado' && ev.dataFimInscricao && agora <= new Date(ev.dataFimInscricao)) {
                    categoria = 'abertas';
                } else if (ev.status === 'Encerrado' || (ev.dataFimEvento && agora > new Date(ev.dataFimEvento))) {
                    categoria = 'concluidas';
                }
                return {
                    _id: i._id,
                    protocolo: i.protocolo,
                    status: i.status,
                    createdAt: i.createdAt,
                    dadosPreenchidos: Object.fromEntries(
                        Object.entries(i.dadosPreenchidos || {}).filter(([k]) => k !== '__assinaturas')
                    ),
                    anexosParticipante: arquivos.assinarMapa(i.anexosParticipante),
                    temAssinatura: !!i.assinaturaBase64,
                    categoria,
                    evento: {
                        _id: ev._id,
                        titulo: ev.titulo,
                        slug: ev.slug,
                        status: ev.status,
                        local: ev.local,
                        dataInicioInscricao: ev.dataInicioInscricao,
                        dataFimInscricao: ev.dataFimInscricao,
                        dataInicioEvento: ev.dataInicioEvento,
                        dataFimEvento: ev.dataFimEvento
                    }
                };
            });

        res.json({ success: true, inscricoes: resultado });
    } catch (error) {
        logger.error('❌ [EVENTOS] Erro em /minhas:', error);
        res.status(500).json({ success: false, error: error.message });
    }
});

// ---- Coordenador: conferência das inscrições do próprio evento ----
async function coordena(req, eventoId) {
    if (!mongoose.Types.ObjectId.isValid(eventoId)) return false;
    const evento = await Evento.findById(eventoId).select('coordenadores criadoPor').lean();
    return !!evento && regras.coordenaEvento(req.avaliadorId, evento);
}

router.get('/coordenador/:eventoId', authenticateAvaliador, async (req, res) => {
    try {
        if (!await coordena(req, req.params.eventoId)) {
            return res.status(403).json({ success: false, error: 'Você não coordena este evento' });
        }
        const lista = await Inscricao.find({ eventoId: req.params.eventoId })
            .sort({ createdAt: -1 })
            .populate('participanteId', 'nomeCompleto')
            .lean();

        res.json({
            success: true,
            inscricoes: lista.map(i => {
                const { __laudo_cota: laudo, ...anexos } = i.anexosParticipante || {};
                return {
                    _id: i._id,
                    protocolo: i.protocolo,
                    status: i.status,
                    participante: i.participanteId?.nomeCompleto || '—',
                    categoria: i.dadosPreenchidos?.__categoria || '',
                    dados: regras.dadosParaJurado(i.dadosPreenchidos, false), // sem CPF, endereço etc.
                    anexos: arquivos.assinarMapa(anexos),
                    temLaudo: !!laudo,
                    temAssinatura: !!i.assinaturaBase64
                };
            })
        });
    } catch (error) {
        logger.error('❌ [EVENTOS] Erro ao listar para o coordenador:', error);
        res.status(500).json({ success: false, error: error.message });
    }
});

router.put('/coordenador/:id/status', authenticateAvaliador, async (req, res) => {
    try {
        const { status } = req.body;
        if (!['Confirmada', 'Cancelada'].includes(status) || !mongoose.Types.ObjectId.isValid(req.params.id)) {
            return res.status(400).json({ success: false, error: 'Pedido inválido' });
        }
        const inscricao = await Inscricao.findById(req.params.id).select('eventoId status').lean();
        if (!inscricao) return res.status(404).json({ success: false, error: 'Inscrição não encontrada' });
        if (!await coordena(req, inscricao.eventoId)) {
            return res.status(403).json({ success: false, error: 'Você não coordena este evento' });
        }
        // só decide o que ainda está pendente
        const r = await Inscricao.updateOne({ _id: inscricao._id, status: 'Pendente' }, { status });
        if (!r.modifiedCount) return res.status(409).json({ success: false, error: 'Esta inscrição já foi conferida' });
        await atualizarTotalDoEvento(inscricao.eventoId);
        res.json({ success: true });
    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});

// ---- Rotas admin (abaixo) ----

router.get('/', authenticateToken, isSuperAdmin, async (req, res) => {
    try {
        const { eventoId, status } = req.query;
        if (!eventoId || !mongoose.Types.ObjectId.isValid(eventoId)) {
            return res.status(400).json({ success: false, error: 'eventoId inválido' });
        }
        const filtro = { eventoId };
        if (status) filtro.status = status;

        const inscricoes = await Inscricao.find(filtro)
            .sort({ createdAt: -1 })
            .populate('participanteId', 'nomeCompleto dataNascimento genero endereco instituicao funcao serieEstudantes')
            .lean();

        const lista = inscricoes.map(i => {
            const p = i.participanteId || {};
            return {
                _id: i._id,
                protocolo: i.protocolo,
                status: i.status,
                dadosPreenchidos: i.dadosPreenchidos,
                anexosParticipante: arquivos.assinarMapa(i.anexosParticipante),
                observacoesAdmin: i.observacoesAdmin,
                createdAt: i.createdAt,
                temAssinatura: !!i.assinaturaBase64,
                participante: p._id ? {
                    _id: p._id,
                    nomeCompleto: p.nomeCompleto,
                    dataNascimento: p.dataNascimento,
                    genero: p.genero,
                    endereco: p.endereco,
                    instituicao: p.instituicao,
                    funcao: p.funcao,
                    serieEstudantes: p.serieEstudantes
                } : null
            };
        });

        res.json({ success: true, inscricoes: lista });
    } catch (error) {
        logger.error('❌ [EVENTOS] Erro ao listar inscrições:', error);
        res.status(500).json({ success: false, error: error.message });
    }
});

router.get('/:id', authenticateToken, isSuperAdmin, async (req, res) => {
    try {
        if (!mongoose.Types.ObjectId.isValid(req.params.id)) return res.status(400).json({ success: false, error: 'ID inválido' });
        const i = await Inscricao.findById(req.params.id).populate('participanteId', 'nomeCompleto dataNascimento genero endereco instituicao funcao serieEstudantes').lean();
        if (!i) return res.status(404).json({ success: false, error: 'Inscrição não encontrada' });
        const p = i.participanteId || {};
        const inscricao = {
            _id: i._id,
            protocolo: i.protocolo,
            status: i.status,
            dadosPreenchidos: i.dadosPreenchidos,
            anexosParticipante: arquivos.assinarMapa(i.anexosParticipante),
            observacoesAdmin: i.observacoesAdmin,
            createdAt: i.createdAt,
            temAssinatura: !!i.assinaturaBase64,
            assinaturaBase64: i.assinaturaBase64,
            participante: p._id ? {
                _id: p._id,
                nomeCompleto: p.nomeCompleto,
                dataNascimento: p.dataNascimento,
                genero: p.genero,
                endereco: p.endereco,
                instituicao: p.instituicao,
                funcao: p.funcao,
                serieEstudantes: p.serieEstudantes
            } : null
        };
        res.json({ success: true, inscricao });
    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});

router.put('/:id', authenticateToken, isSuperAdmin, async (req, res) => {
    try {
        if (!mongoose.Types.ObjectId.isValid(req.params.id)) return res.status(400).json({ success: false, error: 'ID inválido' });
        const { status, observacoesAdmin, dadosPreenchidos } = req.body;
        const update = {};
        if (status) {
            const validos = ['Pendente', 'Confirmada', 'Cancelada', 'Presente', 'Ausente'];
            if (!validos.includes(status)) return res.status(400).json({ success: false, error: 'Status inválido' });
            update.status = status;
        }
        if (observacoesAdmin !== undefined) update.observacoesAdmin = observacoesAdmin;
        if (dadosPreenchidos && typeof dadosPreenchidos === 'object') update.dadosPreenchidos = dadosPreenchidos;

        const inscricao = await Inscricao.findByIdAndUpdate(req.params.id, update, { new: true })
            .populate('participanteId', 'nomeCompleto');
        if (!inscricao) return res.status(404).json({ success: false, error: 'Inscrição não encontrada' });
        await atualizarTotalDoEvento(inscricao.eventoId);
        res.json({ success: true, inscricao });
    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});

router.put('/:id/status', authenticateToken, isSuperAdmin, async (req, res) => {
    try {
        const { status, observacoesAdmin } = req.body;
        const validos = ['Pendente', 'Confirmada', 'Cancelada', 'Presente', 'Ausente'];
        if (!validos.includes(status)) {
            return res.status(400).json({ success: false, error: 'Status inválido' });
        }
        const inscricao = await Inscricao.findByIdAndUpdate(
            req.params.id,
            { status, ...(observacoesAdmin !== undefined ? { observacoesAdmin } : {}) },
            { new: true }
        ).populate('participanteId', 'nomeCompleto');
        if (!inscricao) return res.status(404).json({ success: false, error: 'Inscrição não encontrada' });
        await atualizarTotalDoEvento(inscricao.eventoId);
        res.json({ success: true, inscricao });
    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});

router.delete('/:id', authenticateToken, isSuperAdmin, async (req, res) => {
    try {
        const inscricao = await Inscricao.findByIdAndDelete(req.params.id);
        if (!inscricao) return res.status(404).json({ success: false, error: 'Inscrição não encontrada' });
        const avaliacoes = await Avaliacao.find({ inscricaoId: inscricao._id }).select('anexoAvaliador').lean();
        await arquivosBanco.apagar(inscricao.anexosParticipante);
        await arquivosBanco.apagar(avaliacoes.map(a => a.anexoAvaliador));
        await Avaliacao.deleteMany({ inscricaoId: inscricao._id });
        await atualizarTotalDoEvento(inscricao.eventoId);
        res.json({ success: true, mensagem: 'Inscrição removida' });
    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});

module.exports = router;