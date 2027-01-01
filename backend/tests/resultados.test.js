// Rodar na pasta do backend:  node --test --test-force-exit tests/resultados.test.js
const test = require('node:test');
const assert = require('node:assert');
process.env.JWT_SECRET = 'segredo-de-teste';
const mongoose = require('mongoose');
mongoose.set('bufferCommands', false);
const express = require('express');
const jwt = require('jsonwebtoken');

const consulta = v => ({ select() { return this; }, lean() { return this; }, populate() { return this; }, sort() { return this; }, then: (a, b) => Promise.resolve(v).then(a, b) });
const router = require('../routes/resultados');
const User = require('../models/User');
let papel = 'aluno';
User.findById = () => consulta({ role: papel, ativo: true, tokenVersion: 0 });
mongoose.model('Prova').findById = () => consulta({ userId: 'dono', questoes: [] });
mongoose.model('Resultado').find = () => consulta([]);

async function pedir(token) {
  const app = express();
  app.use('/r', router);
  const s = app.listen(0);
  const r = await fetch(`http://127.0.0.1:${s.address().port}/r/prova/000000000000000000000001`, { headers: { authorization: 'Bearer ' + token } });
  s.closeAllConnections(); s.close();
  return r.status;
}
const login = (role, id) => { papel = role; return jwt.sign({ id, role, tokenVersion: 0 }, process.env.JWT_SECRET); };

test('token falso é recusado', async () => assert.equal(await pedir('qualquercoisa'), 401));
test('aluno não vê resultados da turma', async () => assert.equal(await pedir(login('aluno', 'a')), 403));
test('professor de outra prova é recusado', async () => assert.equal(await pedir(login('professor', 'outro')), 403));
test('professor dono acessa', async () => assert.equal(await pedir(login('professor', 'dono')), 200));
test('admin acessa', async () => assert.equal(await pedir(login('admin', 'x')), 200));