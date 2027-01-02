const mongoose = require('mongoose');

// Dados do anexo que ficam na mensagem (o arquivo fica em ChamadoAnexo)
const anexo = new mongoose.Schema({ id: mongoose.Schema.Types.ObjectId, nome: String, tipo: String, tamanho: Number, expiraEm: Date }, { _id: false });

module.exports = mongoose.model('Chamado', new mongoose.Schema({
    protocolo: { type: String, unique: true, required: true },
    nome: String,
    telefone: String,
    nomeHash: String,
    telefoneHash: { type: String, index: true },
    busca: { type: [String], select: false }, // índice cego (HMAC) para a pesquisa do admin
    usuarioId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', index: true },
    perfil: { type: String, default: 'publico' },
    turma: String,
    curso: String,
    categoria: { type: String, default: 'Outro' },
    tema: String, // preenchido quando o assunto é "Outro"
    prioridade: { type: String, enum: ['baixa', 'normal', 'alta'], default: 'normal' },
    email: String,
    pagina: String,
    status: { type: String, enum: ['aberto', 'em_andamento', 'resolvido'], default: 'aberto' },
    naoLidoEquipe: { type: Boolean, default: true },
    mensagens: [{ autor: { type: String, enum: ['usuario', 'equipe'] }, nome: String, texto: String, data: { type: Date, default: Date.now }, anexos: [anexo] }]
}, { timestamps: true })
    .index({ updatedAt: -1 })
    .index({ status: 1, updatedAt: -1 })
    .index({ busca: 1 }));

// Arquivo separado do chamado: o MongoDB apaga sozinho quando chega a data de expiraEm (índice TTL)
module.exports.Anexo = mongoose.model('ChamadoAnexo', new mongoose.Schema({
    chamadoId: { type: mongoose.Schema.Types.ObjectId, ref: 'Chamado', index: true },
    dados: { type: Buffer, required: true },
    expiraEm: { type: Date, required: true, expires: 0 }
}, { timestamps: true }));

// autoIndex fica desligado em produção: cria o índice do prazo ao conectar
mongoose.connection.once('open', () => {
    module.exports.createIndexes().catch(e => console.error('❌ Índices dos chamados:', e.message));
    module.exports.Anexo.createIndexes().catch(e => console.error('❌ Índice dos anexos:', e.message));
});