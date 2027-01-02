const mongoose = require('mongoose');
const PERFIS = require('../constants/perfis');
const schema = new mongoose.Schema({
  nome: { type: String, required: true, trim: true },
  slug: { type: String, required: true, unique: true, lowercase: true, match: /^[a-z0-9-]+$/ },
  tipo: { type: String, enum: ['escola_publica', 'escola_privada', 'instituto', 'universidade', 'outro'], default: 'escola_publica' },
  cidade: String, uf: String, endereco: String, telefone: String, email: String, diretor: String, inep: { type: String, set: v => String(v || '').trim() || undefined, match: [/^\d{8}$/, 'O código INEP tem 8 números.'] }, cnpj: String,
  regras: { // objeto simples (sem subschema) para não receber o filtro por instituição
    periodo: { type: String, enum: ['bimestre', 'trimestre', 'semestre'] },
    notaMaxima: { type: Number, min: 1, max: 100 }, mediaAprovacao: { type: Number, min: 0, max: 100 },
    frequenciaMinima: { type: Number, min: 0, max: 100 }, recuperacao: { type: String, enum: ['por_periodo', 'final', 'ambas', 'nao'] },
    metodologia: String, entrada: String, saida: String, aulasPorDia: { type: Number, min: 1, max: 15 }, duracaoAula: { type: Number, min: 20, max: 120 } },
  jornada: { type: String, enum: ['integral', 'parcial', 'mista'] },
  etapas: [{ type: String, enum: ['infantil', 'fundamental_1', 'fundamental_2', 'medio', 'tecnico', 'eja', 'superior'] }],
  turnos: [{ type: String, enum: ['matutino', 'vespertino', 'noturno'] }],
  cor: { type: String, match: /^#[0-9a-fA-F]{6}$/ },
  logo: { type: String, maxlength: 400000, match: /^(data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+\/=]+)?$/ },
  dominioEmail: { type: String, trim: true, lowercase: true, set: v => String(v || '').replace(/^@/, '') },
  perfis: [{ type: String, enum: PERFIS }],
  modulos: [{ type: String, enum: ['turmas', 'cursos', 'eixos', 'matriculas', 'provas'] }],
  ativo: { type: Boolean, default: true }
}, { timestamps: true, semTenant: true });
schema.index({ inep: 1 }, { unique: true, partialFilterExpression: { inep: { $type: 'string' } } });
module.exports = mongoose.model('Instituicao', schema);
