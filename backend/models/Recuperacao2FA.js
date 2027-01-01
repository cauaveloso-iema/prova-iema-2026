// models/Recuperacao2FA.js — perguntas de recuperação do super admin (respostas só em hash)
const mongoose = require('mongoose');
const schema = new mongoose.Schema({
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, unique: true },
    perguntas: [{ _id: false, pergunta: String, respostaHash: String }],
    erros: { type: Number, default: 0 },
    bloqueadoAte: Date
}, { versionKey: false, collection: 'recuperacao_2fa' });
module.exports = mongoose.models.Recuperacao2FA || mongoose.model('Recuperacao2FA', schema);