// models/Reset2FA.js — pedidos de redefinição do autenticador (expiram em 7 dias)
const mongoose = require('mongoose');
const schema = new mongoose.Schema({
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, unique: true },
    nome: String, email: String, role: String,
    pedidoEm: { type: Date, default: Date.now }
}, { versionKey: false, collection: 'pedidos_reset_2fa' });
schema.index({ pedidoEm: 1 }, { expireAfterSeconds: 7 * 86400 });
module.exports = mongoose.models.Reset2FA || mongoose.model('Reset2FA', schema);

// em produção o autoIndex é desligado: cria o índice de expiração aqui
const criarIndices = () => module.exports.createIndexes().catch(e => console.error('Índice Reset2FA:', e.message));
if (mongoose.connection.readyState === 1) criarIndices();
else mongoose.connection.once('open', criarIndices);