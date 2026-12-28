// Regras da câmera: ligada no admin-config E autorizada pelo responsável
'use strict';
const CameraConsentimento = require('../models/CameraConsentimento');
const CameraConfig = require('../models/CameraConfig');
const PasskeyCredencial = require('../models/PasskeyCredencial');
const User = require('../../models/User');
const VERSAO = '1.0'; // ao mudar o texto do termo, mude aqui: todos respondem de novo

// Ligada pela caixinha "exigir Face ID nas provas" do admin-config
async function cameraAtiva() {
  const Config = require('mongoose').models.Config; // definido no server.js
  const c = Config && await Config.findOne({ chave: 'seguranca.exigirFaceIdProvas' }).lean();
  return !!c && (c.valor === true || c.valor === 'true');
}

async function recebendoRespostas() {
  const c = await CameraConfig.findOne({ chave: 'camera' }).lean();
  return c?.receber !== false;
}

/** 'autorizado' | 'recusado' | 'sem_resposta' */
async function statusCamera(alunoId) {
  const c = await CameraConsentimento.findOne({ alunoId }).lean();
  if (!c || c.versaoTermo !== VERSAO) return 'sem_resposta';
  if (!c.autorizado) return 'recusado';
  if (!c.confirmadoEm) return 'sem_resposta';
  const ativa = await PasskeyCredencial.exists({ credentialId: c.credentialId, ativo: true });
  return ativa ? 'autorizado' : 'sem_resposta';
}

/** true = a câmera está ligada e este aluno não tem autorização (não coletar rosto) */
async function cameraBloqueada(alunoId) {
  if (!await cameraAtiva()) return false;
  const u = await User.findById(alunoId).select('role').lean();
  return !!u && u.role === 'aluno' && await statusCamera(alunoId) !== 'autorizado';
}

/** Com a câmera ligada: exige validação facial antes da prova? (acessibilidade dispensa) */
async function exigeValidacao(alunoId) {
  const u = await User.findById(alunoId).select('precisaAcessibilidade').lean();
  return !u?.precisaAcessibilidade && await statusCamera(alunoId) === 'autorizado';
}

module.exports = { statusCamera, cameraAtiva, cameraBloqueada, exigeValidacao, recebendoRespostas, VERSAO };