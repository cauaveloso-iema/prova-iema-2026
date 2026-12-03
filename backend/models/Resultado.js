// models/Resultado.js
const mongoose = require('mongoose');

const resultadoSchema = new mongoose.Schema({
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },

  provaId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Prova',
    required: true
  },

  turmaId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Turma'
  },

  alunoNome: String,
  alunoEmail: String,
  alunoMatricula: String,

  // Respostas:
  //  - MC: string 'A'/'B'/'C'/'D'/'E' OU número índice
  //  - Discursiva: string com o texto
  respostas: [mongoose.Schema.Types.Mixed],

  nota: {
    type: Number,
    required: true,
    default: 0
  },

  acertos: Number,
  total: Number,
  porcentagem: Number,
  tempoGasto: Number, // segundos

  // Detalhamento por questão (MC e discursiva)
  resultadoDetalhado: [{
    questaoId: mongoose.Schema.Types.ObjectId,
    questaoNumero: Number,
    tipo: {
      type: String,
      enum: ['multipla_escolha', 'discursiva'],
      default: 'multipla_escolha'
    },
    pergunta: String,

    // MC
    opcoes: [String],
    respostaAluno: mongoose.Schema.Types.Mixed,
    respostaCorreta: mongoose.Schema.Types.Mixed,
    correto: Boolean,

    // Discursiva
    respostaTexto: String,
    respostaEsperada: String,
    palavrasChave: [String],
    pontuacaoMaxima: Number,
    pontuacaoObtida: Number,
    corrigida: { type: Boolean, default: false },
    corrigidaPor: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    corrigidaEm: Date,
    observacaoProfessor: String,
    sugestaoIA: {
      pontuacao: Number,
      comentario: String
    },

    explicacao: String
  }],

  // Compat: campo antigo
  detalhes: [{
    pergunta: String,
    respostaAluno: mongoose.Schema.Types.Mixed,
    respostaCorreta: mongoose.Schema.Types.Mixed,
    explicacao: String,
    acertou: Boolean,
    opcoes: [String]
  }],

  // ========== STATUS / CORREÇÃO ==========
  status: {
    type: String,
    enum: ['pendente', 'corrigida', 'cancelada', 'aguardando_correcao'],
    default: 'pendente'
  },

  notaLiberada: { type: Boolean, default: false },

  // ========== DISCURSIVAS ==========
  temDiscursivas: { type: Boolean, default: false },
  discursivasTotal: { type: Number, default: 0 },
  discursivasCorrigidas: { type: Number, default: 0 },
  notaAutomatica: { type: Number, default: 0 },
  notaDiscursivas: { type: Number, default: 0 },

  // 🆕 Correções discursivas individuais (usadas pelas rotas novas)
  correcoesDiscursivas: [{
    questaoIndex: { type: Number, required: true },
    nota: { type: Number, required: true },
    observacao: { type: String, default: '' },
    professorId: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    corrigidaEm: { type: Date, default: Date.now }
  }],

  // ========== CORREÇÃO MANUAL GLOBAL ==========
  notaManual: { type: Number, default: null },
  notaManualLiberada: { type: Boolean, default: false },
  notaManualObservacao: { type: String, default: '' },
  notaManualEm: { type: Date, default: null },
  notaManualData: Date,
  notaManualAtribuidaPor: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  resultadoDetalhadoManual: [{
    pergunta: String,
    respostaAluno: mongoose.Schema.Types.Mixed,
    respostaCorreta: mongoose.Schema.Types.Mixed,
    explicacao: String,
    acertou: Boolean,
    opcoes: [String]
  }],

  tipoNota: {
    type: String,
    enum: ['automatica', 'manual', 'mista'],
    default: 'automatica'
  },

  // ========== CANCELAMENTO ==========
  cancelada: { type: Boolean, default: false },
  motivoCancelamento: String,
  motivoCancelamentoTipo: String,
  flagViolacao: { type: Boolean, default: false },
  estatisticasCancelamento: mongoose.Schema.Types.Mixed,
  tipoCancelamento: {
    type: String,
    enum: ['violacao', 'prazo', null],
    default: null
  },

  // ========== AUDITORIA ==========
  ipAddress: String,
  userAgent: String,
  inicioProva: Date,
  fimProva: Date,
  dataEntrega: { type: Date, default: Date.now },
  tempoExcedido: { type: Boolean, default: false },
  tentativaNumero: { type: Number, default: 1 },
  isValidado: { type: Boolean, default: false },
  observacoes: String,
  completa: { type: Boolean, default: false },

  createdAt: { type: Date, default: Date.now }
}, { timestamps: true });

// Índices
resultadoSchema.index({ userId: 1, provaId: 1 }, { unique: true });
resultadoSchema.index({ provaId: 1, nota: -1 });
resultadoSchema.index({ createdAt: -1 });
resultadoSchema.index({ status: 1 });
resultadoSchema.index({ temDiscursivas: 1, status: 1 });

// Método utilitário: há discursivas pendentes?
resultadoSchema.methods.temPendenciaDiscursiva = function () {
  return (this.resultadoDetalhado || []).some(
    (d) => d.tipo === 'discursiva' && !d.corrigida
  );
};

// Método utilitário: verifica discursivas pendentes por correcoesDiscursivas
resultadoSchema.methods.temDiscursivaPendente = function (questoes) {
  const correcoes = this.correcoesDiscursivas || [];
  return (questoes || []).some((q, i) => {
    if (!q || q.tipo !== 'discursiva') return false;
    return !correcoes.find(c => c.questaoIndex === i);
  });
};

const Resultado = mongoose.model('Resultado', resultadoSchema);

module.exports = Resultado;