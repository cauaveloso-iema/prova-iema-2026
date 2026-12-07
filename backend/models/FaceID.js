// ============================================================================
// MODELS/FACEID.JS
// ============================================================================
// Modelo centralizado do Face ID (reconhecimento facial).
// Usado por routes/face-id.js, routes/admin.js, e outros módulos.
//
// Campos (compatíveis com documentos antigos):
//   - faceDescriptor:    descriptor principal (média dos frames válidos)
//   - faceDescriptors:   descriptors individuais de cada frame do cadastro (templates)
//   - versaoDescriptor:  1 = formato antigo (imagem inteira), 2 = rosto alinhado
//   - qualidadeCadastro: métricas do cadastro (diagnóstico no admin)
//   - falhasConsecutivas / bloqueadoAte: proteção contra tentativas em série
//     (controlada no SERVIDOR; o contador do navegador é só visual)
// ============================================================================

const mongoose = require('mongoose');

const FaceIDSchema = new mongoose.Schema({
    usuarioId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
        required: true,
        unique: true            // já cria o índice; não declare outro index em usuarioId
    },
    imagemBase64: { type: String, required: true },
    imagemHash: { type: String, required: true },

    // Descriptor principal (média dos frames válidos). Mantido por compatibilidade.
    faceDescriptor: {
        type: [Number],
        required: false,
        validate: {
            validator: (v) => !v || v.length === 0 || v.length === 128,
            message: 'faceDescriptor deve ter 128 posições'
        }
    },

    // Templates individuais (um por frame válido do cadastro)
    faceDescriptors: { type: [[Number]], default: undefined },

    // 1 = legado (calculado sobre a imagem inteira) | 2 = rosto alinhado por landmarks
    versaoDescriptor: { type: Number, default: 1, enum: [1, 2] },

    qualidadeCadastro: {
        framesRecebidos: { type: Number },
        framesValidos: { type: Number },
        scoreDeteccao: { type: Number },
        distanciaMaxEntreFrames: { type: Number }
    },

    dataCadastro: { type: Date, default: Date.now },
    ultimaValidacao: { type: Date },
    totalValidacoes: { type: Number, default: 0 },

    // Controle de tentativas (servidor)
    falhasConsecutivas: { type: Number, default: 0 },
    ultimaFalha: { type: Date },
    bloqueadoAte: { type: Date },
    totalFalhas: { type: Number, default: 0 },

    ativo: { type: Boolean, default: true }
}, { timestamps: true });

// Consultas do painel admin (filtro por status / ordenação por validação)
FaceIDSchema.index({ ativo: 1, ultimaValidacao: -1 });

module.exports = mongoose.models.FaceID || mongoose.model('FaceID', FaceIDSchema);