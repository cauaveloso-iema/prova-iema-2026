// ============================================================================
// backend/eventos/models/EventoAcessoAdmin.js
// Histórico do "Ver como": quem acessou a conta de quem e o que alterou.
// ============================================================================

const mongoose = require('mongoose');

const EventoAcessoAdminSchema = new mongoose.Schema({
    adminId: { type: String, required: true },
    tipo: { type: String, enum: ['coordenador', 'avaliador', 'participante'], required: true },
    alvoId: { type: String, required: true },
    alvoNome: { type: String, default: '' },
    acao: { type: String, required: true }
}, { timestamps: true });

// O próprio MongoDB apaga cada registro depois deste prazo.
// Se mudar o número depois de em uso, apague o índice createdAt_1 para ele ser recriado.
const DIAS_GUARDADOS = 90;
EventoAcessoAdminSchema.index({ createdAt: 1 }, { expireAfterSeconds: DIAS_GUARDADOS * 24 * 60 * 60 });

module.exports = mongoose.models.EventoAcessoAdmin
    || mongoose.model('EventoAcessoAdmin', EventoAcessoAdminSchema);