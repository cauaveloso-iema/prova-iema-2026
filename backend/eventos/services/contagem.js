// ============================================================================
// backend/eventos/services/contagem.js
// Total de inscritos de cada evento, contado nas inscrições (canceladas não
// ocupam vaga). O campo Evento.totalParticipantes é só uma cópia desse número.
// ============================================================================

const Evento = require('../models/Evento');
const Inscricao = require('../models/Inscricao');

const VALIDAS = { status: { $ne: 'Cancelada' } };

// Corrige totalParticipantes nos eventos recebidos (documento ou objeto).
// gravar: false apenas ajusta o que vai ser exibido (telas públicas), para não
// atrapalhar a reserva de vaga de quem está se inscrevendo naquele instante.
async function atualizarTotais(eventos, { gravar = true } = {}) {
    const lista = eventos.filter(Boolean);
    if (!lista.length) return;
    const contagens = await Inscricao.aggregate([
        { $match: { eventoId: { $in: lista.map(e => e._id) }, ...VALIDAS } },
        { $group: { _id: '$eventoId', total: { $sum: 1 } } }
    ]);
    const porEvento = new Map(contagens.map(c => [String(c._id), c.total]));
    await Promise.all(lista.map(async e => {
        const total = porEvento.get(String(e._id)) || 0;
        if (e.totalParticipantes === total) return;
        e.totalParticipantes = total;
        if (gravar) await Evento.updateOne({ _id: e._id }, { $set: { totalParticipantes: total } });
    }));
}

async function atualizarTotalDoEvento(eventoId) {
    const evento = await Evento.findById(eventoId).select('totalParticipantes');
    if (evento) await atualizarTotais([evento]);
}

module.exports = { atualizarTotais, atualizarTotalDoEvento, VALIDAS };