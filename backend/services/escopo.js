// Recorte por escola para consultas feitas direto na coleção (sem o filtro automático do Mongoose)
const mongoose = require('mongoose');
const tenant = require('./tenant');

// campos que nunca saem do servidor
const OCULTOS = {
  password: 0, twoFactorSecret: 0, twoFactorBackupCodes: 0, tokenVersion: 0,
  codigoVerificacaoHash: 0, resetPasswordToken: 0, resetPasswordExpire: 0
};

// {}   = super_admin sem escola escolhida (vê tudo)
// {..} = filtro da escola
// null = a coleção não é separada por escola, ou não há escola: não mostrar
function filtroColecao(nome, role, id = tenant.atual()) {
  if (!id) return role === 'super_admin' ? {} : null;
  const model = Object.values(mongoose.models).find(m => m.collection.name === nome);
  if (!model) return null;
  const campo = model.schema.options.campoTenant || 'instituicao';
  if (!/ObjectI[dD]/.test(model.schema.path(campo)?.instance)) return null;
  const filtro = { [campo]: new mongoose.Types.ObjectId(id) };
  // o admin da escola não enxerga nem apaga o super_admin
  if (nome === 'users' && role !== 'super_admin') filtro.role = { $ne: 'super_admin' };
  return filtro;
}

module.exports = { filtroColecao, OCULTOS };
