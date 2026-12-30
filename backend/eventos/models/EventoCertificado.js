// ============================================================================
// backend/eventos/models/EventoCertificado.js
// Certificados liberados aos participantes: uma cópia fiel do momento da liberação
// ============================================================================
const mongoose = require('mongoose');

const EventoCertificadoSchema = new mongoose.Schema({
    eventoId: { type: mongoose.Schema.Types.ObjectId, ref: 'Evento', required: true, unique: true },
    publicadoEm: { type: Date, default: Date.now },
    titulo: String,
    org: String,
    data: String,
    assinaturas: { type: [String], default: [] },
    mostrarPontuacao: { type: Boolean, default: false },
    logo: { type: String, default: null },
    comAvaliacao: { type: Boolean, default: false },
    linhas: { type: [mongoose.Schema.Types.Mixed], default: [] }
}, { timestamps: true });

module.exports = mongoose.models.EventoCertificado
    || mongoose.model('EventoCertificado', EventoCertificadoSchema);