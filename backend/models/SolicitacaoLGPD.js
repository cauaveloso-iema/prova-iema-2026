// models/SolicitacaoLGPD.js — pedidos de titulares (correção e exclusão)
const mongoose = require('mongoose');

const schema = new mongoose.Schema({
    tipo: { type: String, enum: ['correcao', 'exclusao'], required: true },
    cpf: String,      // criptografado
    email: String,
    detalhes: String, // criptografado
    status: { type: String, enum: ['pendente', 'respondida'], default: 'pendente' },
    respondidaEm: Date,
    respondidaPor: String,
    expiraEm: Date    // só as respondidas expiram; pendentes ficam
}, { timestamps: true, collection: 'solicitacoes_lgpd' });

schema.index({ expiraEm: 1 }, { expireAfterSeconds: 0 });

module.exports = mongoose.models.SolicitacaoLGPD || mongoose.model('SolicitacaoLGPD', schema);