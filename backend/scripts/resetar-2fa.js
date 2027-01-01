// Emergência (super admin sem acesso). Rode no servidor: node scripts/resetar-2fa.js email@escola.com
require('dotenv').config();
const mongoose = require('mongoose');
const User = require('../models/User');
const { redefinir2FA } = require('../services/reset-2fa');

(async () => {
    const email = String(process.argv[2] || '').trim().toLowerCase();
    if (!email) throw new Error('Informe o e-mail.');
    const uri = process.env.NODE_ENV === 'production'
        ? process.env.MONGODB_ATLAS_URI || process.env.MONGODB_URI
        : process.env.MONGODB_LOCAL_URI || process.env.MONGODB_URI;
    await mongoose.connect(uri);
    console.log('Banco:', mongoose.connection.host, mongoose.connection.name);
    const u = await User.findOne({ email }).select('_id nome');
    if (!u) throw new Error('Usuário não encontrado neste banco.');
    await redefinir2FA(u._id);
    console.log(`2FA redefinido para ${u.nome}. Faça login e leia o novo QR Code.`);
})().catch(e => { console.error(e.message); process.exitCode = 1; }).finally(() => mongoose.disconnect());