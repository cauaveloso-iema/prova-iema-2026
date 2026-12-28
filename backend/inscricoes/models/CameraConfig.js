// Receber ou não as respostas dos responsáveis (a prova com Face ID é ligada no admin-config)
'use strict';
const mongoose = require('mongoose');
const schema = new mongoose.Schema({
  chave: { type: String, unique: true, default: 'camera' },
  receber: { type: Boolean, default: true },
  alteradoPor: { type: mongoose.Schema.Types.ObjectId, ref: 'User' }
}, { timestamps: true });
module.exports = mongoose.models.CameraConfig || mongoose.model('CameraConfig', schema);