// Resposta do responsável sobre a câmera nas provas (uma por aluno)
'use strict';
const mongoose = require('mongoose');

const schema = new mongoose.Schema({
  alunoId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, unique: true },
  autorizado: { type: Boolean, required: true },
  responsavelNome: { type: String, required: true },
  responsavelCpfHash: { type: String, required: true },
  credentialId: { type: String, required: true },
  versaoTermo: { type: String, required: true },
  respondidoEm: { type: Date, default: Date.now },
  ip: String,
  confirmadoEm: { type: Date, default: null },
  confirmadoPor: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  historico: [{ _id: false, autorizado: Boolean, em: Date, versaoTermo: String }]
}, { timestamps: true });

module.exports = mongoose.models.CameraConsentimento || mongoose.model('CameraConsentimento', schema);
