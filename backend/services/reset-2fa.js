// Apaga o autenticador e os códigos de backup. No próximo login a pessoa configura de novo.
const User = require('../models/User');
const Reset2FA = require('../models/Reset2FA');

async function redefinir2FA(userId) {
    await User.updateOne({ _id: userId }, {
        $set: { twoFactorEnabled: false, twoFactorBackupCodes: [], twoFactorBackupCodesShown: false },
        $unset: { twoFactorSecret: 1, twoFactorTempSecret: 1, twoFactorSecretSms: 1 },
        $inc: { tokenVersion: 1 } // encerra as sessões abertas
    });
    await Reset2FA.deleteOne({ userId });
    await require('../models/Notificacao').deleteMany({ 'dados.tipoSolicitacao': '2fa_reset', 'dados.solicitanteId': String(userId) });
}
module.exports = { redefinir2FA };