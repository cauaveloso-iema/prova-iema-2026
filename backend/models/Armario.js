// backend/models/Armario.js
const mongoose = require('mongoose');

const ArmarioSchema = new mongoose.Schema({
  numero: { type: String, required: true, unique: true, trim: true },
  alunoId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, unique: true },
  alunoNome: String,
  matricula: String,
  turma: String,
  observacoes: { type: String, default: '' },
  assinatura: { type: String, default: '' },
  registradoPor: String,
  // Uma entrada para cada chave nova entregue por perda
  trocasChave: [{ numeroChave: { type: String, trim: true }, data: { type: Date, default: Date.now }, registradoPor: String }]
}, { timestamps: true });

module.exports = mongoose.models.Armario || mongoose.model('Armario', ArmarioSchema);