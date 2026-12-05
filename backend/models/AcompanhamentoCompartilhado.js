// ============================================
// MODEL: ACOMPANHAMENTO COMPARTILHADO
// Log de compartilhamento entre setores (opcional)
// ============================================
const mongoose = require('mongoose');

const AcompanhamentoCompartilhadoSchema = new mongoose.Schema({
  alunoId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true,
    index: true
  },
  alunoNome: { type: String, required: true },
  alunoMatricula: String,
  alunoTurma: String,
  alunoCurso: String,

  // 🆕 ANO LETIVO (2026, 2027...). alunoTurma continua sendo a turma no momento do registro.
  anoLetivo: { type: Number, index: true },

  setorOrigem: {
    type: String,
    enum: ['gestao', 'assistente_social', 'psicologia', 'supervisao'],
    required: true,
    index: true
  },

  tipoRegistro: {
    type: String,
    enum: ['atraso', 'ocorrencia', 'atendimento', 'remarcacao'],
    required: true
  },

  resumo: {
    motivo: String,
    tipoTarefa: String,
    tipoTarefaLabel: String,
    data: Date,
    descricaoBreve: String,
    quantidade: Number,
    temAssinatura: Boolean,
    temRemarcacao: Boolean
  },

  referenciaId: {
    type: mongoose.Schema.Types.ObjectId,
    required: true
  },
  referenciaModel: {
    type: String,
    enum: ['Atraso', 'AtendimentoAssistenteSocial', 'AtendimentoPsicologia', 'AtendimentoSupervisao'],
    required: true
  },

  visualizadoPor: [{
    setor: String,
    userId: mongoose.Schema.Types.ObjectId,
    dataVisualizacao: { type: Date, default: Date.now }
  }],

  createdAt: { type: Date, default: Date.now },
  updatedAt: { type: Date, default: Date.now }
});

AcompanhamentoCompartilhadoSchema.index({ alunoId: 1, createdAt: -1 });
AcompanhamentoCompartilhadoSchema.index({ setorOrigem: 1, createdAt: -1 });
AcompanhamentoCompartilhadoSchema.index({ anoLetivo: 1, createdAt: -1 });

// 🆕 Ano letivo padrão (se não vier informado, usa o ano da data do registro, no fuso de Brasília)
AcompanhamentoCompartilhadoSchema.pre('save', function(next) {
  if (!this.anoLetivo) {
    const base = (this.resumo && this.resumo.data) || this.createdAt || new Date();
    this.anoLetivo = parseInt(
      new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo', year: 'numeric' }).format(base),
      10
    );
  }
  next();
});

module.exports = mongoose.model('AcompanhamentoCompartilhado', AcompanhamentoCompartilhadoSchema);