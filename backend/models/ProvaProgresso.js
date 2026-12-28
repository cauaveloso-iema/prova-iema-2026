// backend/models/ProvaProgresso.js — andamento da prova (permite continuar em outro aparelho)
const mongoose = require('mongoose');

const schema = new mongoose.Schema({
  provaId: { type: mongoose.Schema.Types.ObjectId, ref: 'Prova', required: true },
  alunoId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  sessao: { type: String, required: true },          // aparelho que está com a prova
  inicio: { type: Date, default: Date.now },
  ultimoSinal: { type: Date, default: Date.now },
  rival: { type: String, default: null },           // segundo aparelho aguardando a escolha
  rivalEm: Date,
  passou: { type: Boolean, default: false },        // a prova acabou de mudar de aparelho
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
    // fecha os alertas da câmera desta tentativa
    await require('../inscricoes/models/CameraAlerta')
      .updateMany({ provaId, alunoId, aberta: true }, { $set: { aberta: false, entregueEm: new Date() } });
  } catch (e) {
    console.warn('[ProvaProgresso] falha ao fechar alertas da câmera:', e.message);
  }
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
      .select('provaId alunoId interrupcoes inicio').lean();
    const mapa = new Map(docs.map(d => [`${d.provaId}-${d.alunoId}`, d.interrupcoes]));
    const inicios = new Map(docs.map(d => [`${d.provaId}-${d.alunoId}`, d.inicio]));
    lista.forEach(r => {
      const k = `${r.provaId}-${r.alunoId}`;
      r.interrupcoes = mapa.get(k) || [];
      r.inicioTentativa = inicios.get(k);
    });
  } catch (e) {
    console.warn('[ProvaProgresso] não foi possível anexar interrupções:', e.message);
  }
};

// Só os alertas da tentativa entregue: os de tentativas antigas continuam no banco, mas não são somados
function daTentativa(todos, r) {
  const fim = new Date(r.dataEntrega || r.dataRealizacao || 0).getTime();
  // alertas fechados junto com esta entrega
  const fechados = todos.filter(a => a.entregueEm);
  const ultima = Math.max(0, ...fechados.map(a => new Date(a.entregueEm).getTime()));
  if (ultima && (!fim || Math.abs(ultima - fim) < 300000)) {
    return fechados.filter(a => new Date(a.entregueEm).getTime() === ultima);
  }
  // registros anteriores a esta atualização: separa pelo horário
  const alertas = todos.filter(a => !a.entregueEm && !a.aberta);
  const minutos = Number(r.tempoGasto) || 0;
  if (!fim || !minutos) return alertas; // sem data ou duração não dá para separar
  let inicio = fim - minutos * 60000;
  if (r.inicioTentativa) inicio = Math.min(inicio, new Date(r.inicioTentativa).getTime());
  return alertas.filter(a => {
    const em = new Date(a.em).getTime();
    return em >= inicio - 120000 && em <= fim + 60000; // folga para envio e relógio
  });
}

// Um episódio longo chega em partes de 30s: junta as partes em um só registro
function juntarEpisodios(alertas) {
  const lista = [], ultimo = {};
  for (const a of alertas) {
    const u = ultimo[a.tipo];
    const inicio = new Date(a.em).getTime() - (a.segundos || 0) * 1000;
    if (u && u.parte >= 30 && inicio - new Date(u.em).getTime() <= 2000) {
      u.segundos += a.segundos || 0;
      u.parte = a.segundos;
      u.em = a.em;
    } else {
      lista.push(ultimo[a.tipo] = { camera: a.tipo, em: a.em, segundos: a.segundos, parte: a.segundos });
    }
  }
  return lista.map(({ parte, ...item }) => item);
}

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
      mapa.get(k).push(d);
    });
    lista.forEach(r => {
      const alertas = daTentativa(mapa.get(`${r.provaId}-${r.alunoId}`) || [], r);
      r.interrupcoes = [...(r.interrupcoes || []), ...juntarEpisodios(alertas)];
      delete r.inicioTentativa;
    });
  } catch (e) {
    console.warn('[ProvaProgresso] não foi possível anexar alertas da câmera:', e.message);
  }
};

module.exports = mongoose.model('ProvaProgresso', schema);