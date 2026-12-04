const mongoose = require('mongoose');

// ============================================================================
// QUESTÃO (suporta múltipla escolha E discursiva)
// ============================================================================
const QuestaoSchema = new mongoose.Schema({
  tipo: {
    type: String,
    enum: ['multipla_escolha', 'discursiva'],
    default: 'multipla_escolha',
    required: true
  },

  pergunta: {
    type: String,
    required: true,
    trim: true
  },

  // 🔥 NOVO CAMPO: Valor/Peso da questão (0.5, 1, 2, etc.)
  valor: {
    type: Number,
    default: 1,
    min: 0.1
  },

  // Múltipla escolha
  opcoes: [{
    type: String
  }],

  // Discursiva
  respostaEsperada: {
    type: String,
    default: ''
  },
  palavrasChave: [{
    type: String
  }],
  pontuacaoMaxima: {
    type: Number,
    default: 10,
    min: 0,
    max: 100
  },
  linhasResposta: {
    type: Number,
    default: 8,
    min: 1,
    max: 30
  },

  // 🔥 NOVOS CAMPOS PARA METADADOS
  tags: [{
    type: String
  }],
  temLatex: {
    type: Boolean,
    default: false
  },

  imagens: [{
    url: String,
    nome: String,
    nomeArquivo: String,
    tipo: String,
    tamanho: Number,
    dataUpload: Date,
    posicao: String,
    opcaoIndex: Number
  }],

  // Índice da alternativa correta (só para múltipla escolha)
  respostaCorreta: {
    type: Number,
    min: 0,
    max: 4
  },

  explicacao: {
    type: String,
    default: ''
  },

  dificuldade: {
    type: String,
    enum: ['facil', 'media', 'dificil'],
    default: 'media'
  }
}, { _id: true });

// Validação condicional: múltipla escolha exige opcoes e respostaCorreta
QuestaoSchema.pre('validate', function (next) {
  if (this.tipo === 'multipla_escolha') {
    if (!this.opcoes || this.opcoes.length < 2) {
      return next(new Error('Questão de múltipla escolha precisa de ao menos 2 opções'));
    }
    if (this.respostaCorreta === undefined || this.respostaCorreta === null) {
      return next(new Error('Questão de múltipla escolha precisa de respostaCorreta'));
    }
    if (this.respostaCorreta < 0 || this.respostaCorreta >= this.opcoes.length) {
      return next(new Error('respostaCorreta fora do intervalo das opções'));
    }
  }
  if (this.tipo === 'discursiva') {
    // remove resíduos de múltipla escolha
    if (!this.opcoes || this.opcoes.length === 0) this.opcoes = undefined;
    this.respostaCorreta = undefined;
  }
  next();
});

// ============================================================================
// PROVA
// ============================================================================
const ProvaSchema = new mongoose.Schema({
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  turmaId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Turma',
    required: false
  },
  titulo: {
    type: String,
    required: true,
    trim: true
  },
  conteudo: {
    type: String,
    required: true,
    trim: true
  },
  questoes: [QuestaoSchema],
  quantidadeQuestoes: {
    type: Number,
    required: true,
    min: 1,
    max: 50
  },

  // ========== TIPO DE PROVA ==========
  tipoProva: {
    type: String,
    enum: ['simples', 'enem', 'adaptada'],
    default: 'simples',
    required: true
  },

  // 🆕 Mistura de tipos de questão: se true, a prova pode ter MC + discursiva
  permiteDiscursivas: {
    type: Boolean,
    default: false
  },

  // 🆕 Configuração do mix de questões (usado pela geração IA)
  mixQuestoes: {
    multiplaEscolha: { type: Number, default: null },
    discursiva: { type: Number, default: null }
  },

  adaptada: {
    type: Boolean,
    default: false
  },

  alternativas: {
    type: Number,
    default: 5,
    min: 3,
    max: 5
  },

  periodo: {
    type: String,
    enum: ['1', '2', '3', '4'],
    default: '1',
    required: true
  },

  eixo: {
    type: String,
    enum: ['natureza', 'humanas', 'linguagens', 'desenvolvimento', 'redes', 'turismo', 'gestao', 'producao', 'ambiente'],
    required: true
  },
  disciplina: {
    type: String,
    default: ''
  },

  dificuldade: {
    type: String,
    enum: ['facil', 'media', 'dificil'],
    default: 'media'
  },
  dataLimite: {
    type: Date,
    required: false
  },
  horarioInicio: {
    type: String,
    required: true,
    default: '08:00',
    validate: {
      validator: (v) => /^([01]?[0-9]|2[0-3]):[0-5][0-9]$/.test(v),
      message: (props) => `${props.value} não é um horário válido! Use HH:mm`
    }
  },
  horarioTermino: {
    type: String,
    required: true,
    default: '09:30',
    validate: {
      validator: (v) => /^([01]?[0-9]|2[0-3]):[0-5][0-9]$/.test(v),
      message: (props) => `${props.value} não é um horário válido! Use HH:mm`
    }
  },
  duracaoMinutos: {
    type: Number,
    default: 60,
    min: 10,
    max: 480
  },
  codigo: {
    type: String,
    unique: true,
    uppercase: true
  },
  status: {
    type: String,
    enum: ['rascunho', 'ativa', 'concluida', 'pendente'],
    default: 'rascunho'
  },

  // === CONTROLE DE PUBLICAÇÃO ===
  publicada: {
    type: Boolean,
    default: false
  },
  dataPublicacao: {
    type: Date,
    default: null
  },

  // TTL para rascunhos
  expiraEm: {
    type: Date,
    default: null
  },

  enviadaParaAlunos: {
    type: Boolean,
    default: false,
    description: 'Indica se a prova foi efetivamente enviada para os alunos'
  },

  // ========== ATRIBUIÇÃO DE ALUNOS ==========
  alunosAtribuidos: [{
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User'
  }],

  totalAlunosAlvo: {
    type: Number,
    default: 0
  },

  alunosComAcessibilidade: {
    type: Number,
    default: 0
  },

  recursosAcessibilidade: [{
    type: String,
    enum: ['fonte_ampliada', 'alto_contraste', 'leitor_tela', 'tempo_adicional', 'libras', 'ledor']
  }],

  // ========== ESTATÍSTICAS ==========
  totalParticipantes: {
    type: Number,
    default: 0
  },
  mediaNotas: {
    type: Number,
    default: 0
  },

  // 🆕 Indica se a prova contém questões que exigem correção manual
  temDiscursivas: {
    type: Boolean,
    default: false
  },
  // Contadores de correção
  totalDiscursivasParaCorrigir: {
    type: Number,
    default: 0
  },
  totalDiscursivasCorrigidas: {
    type: Number,
    default: 0
  },

  fonteGeracao: {
    type: String,
    default: 'manual'
  }
}, {
  timestamps: true
});

// Índice para o worker de limpeza
ProvaSchema.index({ publicada: 1, expiraEm: 1 });
ProvaSchema.index({ temDiscursivas: 1 });

// Gerar código único antes de salvar
ProvaSchema.pre('save', async function (next) {
  if (!this.codigo) {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    let code = '';
    for (let i = 0; i < 6; i++) {
      code += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    this.codigo = code;
  }

  // Adaptada força 3 alternativas
  if (this.tipoProva === 'adaptada' || this.adaptada === true) {
    this.alternativas = 3;
    this.adaptada = true;
  }

  if (this.publicada === true && this.expiraEm) {
    this.expiraEm = null;
  }

  if (this.publicada === false && !this.expiraEm) {
    this.expiraEm = new Date(Date.now() + 24 * 60 * 60 * 1000);
  }

  // 🆕 Recalcula flags de discursiva
  const temDisc = (this.questoes || []).some((q) => q.tipo === 'discursiva');
  this.temDiscursivas = temDisc;

  // 🆕 Garante defaults das discursivas
  (this.questoes || []).forEach((q) => {
    if (q.tipo === 'discursiva') {
      if (q.pontuacaoMaxima == null) q.pontuacaoMaxima = 10;
      if (q.linhasResposta == null) q.linhasResposta = 8;
    }
  });

  next();
});

// Validar horário de término
ProvaSchema.pre('save', function (next) {
  if (this.horarioInicio && this.horarioTermino) {
    const [h1, m1] = this.horarioInicio.split(':').map(Number);
    const [h2, m2] = this.horarioTermino.split(':').map(Number);
    const inicioMinutos = h1 * 60 + m1;
    const terminoMinutos = h2 * 60 + m2;

    if (terminoMinutos <= inicioMinutos) {
      next(new Error('Horário de término deve ser depois do horário de início'));
    } else {
      this.duracaoMinutos = terminoMinutos - inicioMinutos;
      next();
    }
  } else {
    next();
  }
});

// ============ MÉTODOS ============
ProvaSchema.methods.editarQuestao = function (questaoId, dadosAtualizados) {
  const questao = this.questoes.id(questaoId);
  if (!questao) return;

  if (dadosAtualizados.tipo && ['multipla_escolha', 'discursiva'].includes(dadosAtualizados.tipo)) {
    questao.tipo = dadosAtualizados.tipo;
  }
  if (dadosAtualizados.pergunta != null) questao.pergunta = dadosAtualizados.pergunta;
  if (dadosAtualizados.opcoes != null) questao.opcoes = dadosAtualizados.opcoes;
  if (dadosAtualizados.respostaEsperada != null) questao.respostaEsperada = dadosAtualizados.respostaEsperada;
  if (dadosAtualizados.palavrasChave != null) questao.palavrasChave = dadosAtualizados.palavrasChave;
  if (dadosAtualizados.pontuacaoMaxima != null) questao.pontuacaoMaxima = dadosAtualizados.pontuacaoMaxima;
  if (dadosAtualizados.linhasResposta != null) questao.linhasResposta = dadosAtualizados.linhasResposta;
  if (dadosAtualizados.respostaCorreta !== undefined) questao.respostaCorreta = dadosAtualizados.respostaCorreta;
  if (dadosAtualizados.explicacao !== undefined) questao.explicacao = dadosAtualizados.explicacao;
  if (dadosAtualizados.valor != null) questao.valor = Number(dadosAtualizados.valor); // 🔥 ADICIONADO
  if (dadosAtualizados.tags != null) questao.tags = dadosAtualizados.tags; // 🔥 ADICIONADO
  if (dadosAtualizados.temLatex != null) questao.temLatex = dadosAtualizados.temLatex; // 🔥 ADICIONADO

  if (!questao.tipo || questao.tipo === 'ia') {
    questao.tipo = 'editada';
  }
};

ProvaSchema.methods.atualizarQuestoes = function (novasQuestoes) {
  if (!Array.isArray(novasQuestoes)) return;

  this.questoes = [];

  novasQuestoes.forEach((q) => {
    const nova = {
      tipo: q.tipo || (q.opcoes && q.opcoes.length ? 'multipla_escolha' : 'discursiva'),
      pergunta: q.pergunta,
      explicacao: q.explicacao || '',
      dificuldade: q.dificuldade || 'media',
      valor: q.valor != null ? Number(q.valor) : 1, // 🔥 ADICIONADO
      tags: Array.isArray(q.tags) ? q.tags : [], // 🔥 ADICIONADO
      temLatex: !!q.temLatex, // 🔥 ADICIONADO
      imagens: Array.isArray(q.imagens) ? q.imagens : [] // 🔥 ADICIONADO
    };

    if (nova.tipo === 'multipla_escolha') {
      nova.opcoes = q.opcoes;
      nova.respostaCorreta = q.respostaCorreta;
    } else {
      nova.respostaEsperada = q.respostaEsperada || '';
      nova.palavrasChave = q.palavrasChave || [];
      nova.pontuacaoMaxima = q.pontuacaoMaxima ?? nova.valor; // 🔥 Sincroniza com valor
      nova.linhasResposta = q.linhasResposta ?? 8;
    }

    if (q._id) nova._id = q._id;
    this.questoes.push(nova);
  });

  this.quantidadeQuestoes = this.questoes.length;
  this.fonteGeracao = 'mista';
};

module.exports = mongoose.model('Prova', ProvaSchema);