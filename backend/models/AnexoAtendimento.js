const mongoose = require('mongoose');

// grupo = id do atendimento, ou "tmp-..." enquanto ele ainda não foi registrado
const anexo = new mongoose.Schema({
  grupo: { type: String, required: true, index: true },
  tipo: { type: String, required: true },
  nome: String,
  mime: String,
  tamanho: Number,
  dados: { type: Buffer, required: true },
  enviadoPor: String,
  criadoEm: { type: Date, default: Date.now },
  expiraEm: { type: Date, expires: 0 } // só os temporários têm; o MongoDB apaga sozinho
});

// Para fotos enviadas pelo link DEPOIS de o atendimento ter sido registrado
const vinculo = new mongoose.Schema({
  grupo: { type: String, required: true, unique: true },
  atendimentoId: String,
  criadoEm: { type: Date, default: Date.now, expires: 86400 }
});

module.exports = {
  Anexo: mongoose.model('AnexoAtendimento', anexo),
  Vinculo: mongoose.model('AnexoVinculo', vinculo)
};
