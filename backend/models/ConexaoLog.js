// models/ConexaoLog.js
// Um documento por login ou logout, para o Histórico de Conexões
const mongoose = require('mongoose');

const schema = new mongoose.Schema({
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    tipo: { type: String, enum: ['login', 'logout'], required: true },
    data: { type: Date, default: Date.now },
    duracao: { type: Number, default: null } // minutos
}, { versionKey: false });

schema.index({ userId: 1, data: -1 });
// O próprio MongoDB apaga os registros depois deste prazo
const DIAS_RETENCAO = 180; // mesmo prazo da política de privacidade
// índice decrescente: não conflita com o índice { data: 1 } da versão anterior
schema.index({ data: -1 }, { expireAfterSeconds: DIAS_RETENCAO * 24 * 60 * 60 });

// Nunca lança erro: uma falha aqui não pode impedir o login nem o logout
schema.statics.registrar = async function (userId, tipo, data = new Date()) {
    try {
        let duracao = null;
        if (tipo === 'logout') {
            const anterior = await this.findOne({ userId, data: { $lte: data } }).sort({ data: -1 });
            if (anterior?.tipo === 'login') {
                duracao = Math.floor((data - anterior.data) / 60000);
                await this.updateOne({ _id: anterior._id }, { duracao });
            }
        }
        await this.create({ userId, tipo, data, duracao });
    } catch (error) {
        console.error('❌ Erro ao registrar conexão:', error.message);
    }
};

module.exports = mongoose.models.ConexaoLog || mongoose.model('ConexaoLog', schema);
module.exports.DIAS_RETENCAO = DIAS_RETENCAO;