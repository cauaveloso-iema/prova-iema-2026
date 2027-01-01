// Rodar na pasta do backend:  node --test tests/sessao.test.js
const test = require('node:test');
const assert = require('node:assert');
const jwt = require('jsonwebtoken');
process.env.JWT_SECRET = 'segredo-de-teste';

// substitui o model do banco por usuários falsos
const usuarios = { 1: { ativo: true, tokenVersion: 0 }, 2: { ativo: false }, 3: { ativo: true, tokenVersion: 5 } };
const caminhoModel = require.resolve('../models/User');
require.cache[caminhoModel] = { id: caminhoModel, filename: caminhoModel, loaded: true,
  exports: { findById: id => ({ select: () => ({ lean: async () => usuarios[id] }) }) } };
const proteger = require('../middleware/bloquearTokenTemporario');

async function pedir(path, payload) {
  const token = jwt.sign(payload, process.env.JWT_SECRET);
  let status = 200;
  const res = { status(s) { status = s; return this; }, json() {} };
  await proteger({ path, query: {}, headers: { authorization: 'Bearer ' + token } }, res, () => {});
  return status;
}
const admin = { id: 1, role: 'admin', tokenVersion: 0 };
const temp = { id: 1, role: 'admin', temp: true, purpose: '2fa' };

test('token temporário não acessa o painel', async () => assert.equal(await pedir('/api/admin/usuarios', temp), 403));
test('token temporário não cadastra biometria', async () => assert.equal(await pedir('/api/biometria/registrar/iniciar', temp), 403));
test('token temporário conclui o 2FA', async () => assert.equal(await pedir('/api/auth/2fa/status', temp), 200));
test('login completo acessa', async () => assert.equal(await pedir('/api/admin/usuarios', admin), 200));
test('conta desativada é recusada', async () => assert.equal(await pedir('/api/turmas', { id: 2, role: 'aluno' }), 401));
test('sessão encerrada é recusada', async () => assert.equal(await pedir('/api/turmas', { id: 3, role: 'professor', tokenVersion: 4 }), 401));
test('participante de eventos não é afetado', async () => assert.equal(await pedir('/api/eventos/publico', { id: 3, type: 'participante_eventos' }), 200));