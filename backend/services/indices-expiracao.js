// services/indices-expiracao.js
// Em produção o autoIndex é desligado, então os índices que apagam dados antigos precisam ser criados aqui.
const mongoose = require('mongoose');
require('../models/Auditoria');
require('../models/SolicitacaoLGPD');
require('../models/AuditoriaVisita');
require('../models/ConexaoLog');
require('../models/Reset2FA');

async function criarIndices() {
    for (const model of Object.values(mongoose.models)) {
        for (const [campos, opcoes] of model.schema.indexes()) {
            const prazo = opcoes.expireAfterSeconds;
            const ehAuditoria = model.modelName === 'Auditoria';
            if (prazo === undefined && !ehAuditoria) continue; // não mexe nos demais índices
            try {
                await model.collection.createIndex(campos, { ...opcoes, background: true });
            } catch (err) {
                // o índice já existe com outro prazo: só atualiza o prazo
                if ([85, 86].includes(err.code) && prazo !== undefined) {
                    await mongoose.connection.db
                        .command({ collMod: model.collection.name, index: { keyPattern: campos, expireAfterSeconds: prazo } })
                        .catch(e => console.error(`❌ Prazo de ${model.modelName}:`, e.message));
                } else {
                    console.error(`❌ Índice de ${model.modelName}:`, err.message);
                }
            }
        }
    }
}

// espera as rotas carregarem seus models
const agendar = () => setTimeout(() => criarIndices().catch(e => console.error('❌ Índices:', e.message)), 15000).unref();
if (mongoose.connection.readyState === 1) agendar();
else mongoose.connection.once('open', agendar);

module.exports = { criarIndices };