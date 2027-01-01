// models/Auditoria.js — um documento por ação. O conteúdo enviado nunca é guardado.
const mongoose = require('mongoose');

const DIAS_RETENCAO = 180;

const schema = new mongoose.Schema({
    em: { type: Date, default: Date.now },
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    nome: String,
    role: String,
    acao: String,        // consultou, criou, alterou, excluiu, entrou, saiu, falha_login, negado
    modulo: String,
    rota: String,        // sem query string
    alvoId: String,
    status: Number,
    ip: String,
    porAdmin: String     // preenchido quando é o "Ver como"
}, { versionKey: false, collection: 'auditorias' });

// O MongoDB apaga sozinho depois do prazo (o índice é criado em services/indices-expiracao.js)
schema.index({ em: 1 }, { expireAfterSeconds: DIAS_RETENCAO * 86400 });
schema.index({ userId: 1, em: -1 });

module.exports = mongoose.models.Auditoria || mongoose.model('Auditoria', schema);
module.exports.DIAS_RETENCAO = DIAS_RETENCAO;