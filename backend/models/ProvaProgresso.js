// backend/models/ProvaProgresso.js — andamento da prova (permite continuar em outro aparelho)
const mongoose = require('mongoose');

const schema = new mongoose.Schema({
  provaId: { type: mongoose.Schema.Types.ObjectId, ref: 'Prova', required: true },
  alunoId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  sessao: { type: String, required: true },          // aparelho que está com a prova
  inicio: { type: Date, default: Date.now },
  ultimoSinal: { type: Date, default: Date.now },
  respostas: { type: mongoose.Schema.Types.Mixed, default: {} },
  finalizada: { type: Boolean, default: false },
  interrupcoes: [{ _id: false, em: Date, segundos: Number, aparelho: String, trocouAparelho: Boolean }]
}, { minimize: false });

schema.index({ provaId: 1, alunoId: 1 }, { unique: true });
// O MongoDB apaga sozinho os registros parados há mais de 180 dias
schema.index({ ultimoSinal: 1 }, { expireAfterSeconds: 180 * 24 * 60 * 60 });

// Prova entregue ou cancelada: sem interrupção, apaga; com interrupção, guarda só o histórico
schema.statics.encerrar = async function (provaId, alunoId) {
  try {
    await this.deleteOne({ provaId, alunoId, 'interrupcoes.0': { $exists: false } });
    await this.updateOne({ provaId, alunoId }, { $set: { respostas: {}, finalizada: true } });
  } catch (e) {
    console.warn('[ProvaProgresso] falha na limpeza:', e.message);
  }
};

// Junta as interrupções a uma lista de resultados (cada item com provaId e alunoId)
schema.statics.anexar = async function (lista) {
  try {
    const provas = [...new Set(lista.map(r => String(r.provaId || '')).filter(id => mongoose.Types.ObjectId.isValid(id)))];
    const docs = await this.find({ provaId: { $in: provas }, 'interrupcoes.0': { $exists: true } })
      .select('provaId alunoId interrupcoes').lean();
    const mapa = new Map(docs.map(d => [`${d.provaId}-${d.alunoId}`, d.interrupcoes]));
    lista.forEach(r => { r.interrupcoes = mapa.get(`${r.provaId}-${r.alunoId}`) || []; });
  } catch (e) {
    console.warn('[ProvaProgresso] não foi possível anexar interrupções:', e.message);
  }
};

// Junta também os alertas da câmera (guardados à parte: não são apagados na entrega)
const anexarInterrupcoes = schema.statics.anexar;
schema.statics.anexar = async function (lista) {
  await anexarInterrupcoes.call(this, lista);
  try {
    const CameraAlerta = require('../inscricoes/models/CameraAlerta');
    const provas = [...new Set(lista.map(r => String(r.provaId || '')).filter(id => mongoose.Types.ObjectId.isValid(id)))];
    const docs = await CameraAlerta.find({ provaId: { $in: provas } }).sort({ em: 1 }).lean();
    const mapa = new Map();
    docs.forEach(d => {
      const k = `${d.provaId}-${d.alunoId}`;
      if (!mapa.has(k)) mapa.set(k, []);
      mapa.get(k).push({ camera: d.tipo, em: d.em, segundos: d.segundos });
    });
    lista.forEach(r => { r.interrupcoes = [...(r.interrupcoes || []), ...(mapa.get(`${r.provaId}-${r.alunoId}`) || [])]; });
  } catch (e) {
    console.warn('[ProvaProgresso] não foi possível anexar alertas da câmera:', e.message);
  }
};

module.exports = mongoose.model('ProvaProgresso', schema);