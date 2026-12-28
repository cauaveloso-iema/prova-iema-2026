// Alertas da câmera (só hora, tipo e duração — sem imagem). Apagados após 180 dias.
'use strict';
const mongoose = require('mongoose');
const TIPOS = ['rosto_ausente', 'mais_de_uma_pessoa', 'outra_pessoa', 'desvio_olhar', 'camera_indisponivel', 'sem_camera'];
const schema = new mongoose.Schema({
  provaId: { type: mongoose.Schema.Types.ObjectId, ref: 'Prova', required: true },
  alunoId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  tipo: { type: String, enum: TIPOS, required: true },
  em: { type: Date, default: Date.now },
  segundos: { type: Number, default: 0 },
  aberta: Boolean,     // tentativa em andamento (registros antigos não têm)
  entregueEm: Date     // quando a tentativa foi entregue ou cancelada
});
schema.index({ provaId: 1, alunoId: 1 });
schema.index({ em: 1 }, { expireAfterSeconds: 180 * 24 * 60 * 60 });
schema.statics.TIPOS = TIPOS;
module.exports = mongoose.models.CameraAlerta || mongoose.model('CameraAlerta', schema);