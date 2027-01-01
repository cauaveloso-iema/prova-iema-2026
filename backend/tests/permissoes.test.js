// Rodar na pasta do backend:  node --test tests/permissoes.test.js
// Não usa o banco real. Verifica se quem não deve entrar é barrado em cada rota.
const test = require('node:test');
const assert = require('node:assert');
process.env.JWT_SECRET = process.env.SESSION_SECRET = 'segredo-de-teste';
process.env.ATENDIMENTO_ENCRYPTION_KEY = process.env.ENCRYPTION_KEY = process.env.AUTH_ENCRYPTION_KEY = 'a'.repeat(64); // chaves só de teste
const mongoose = require('mongoose');
mongoose.set('bufferCommands', false); // sem banco: consultas falham na hora
const express = require('express');
const jwt = require('jsonwebtoken');

// qualquer busca de usuário devolve um aluno ativo
const aluno = { _id: '000000000000000000000001', id: '000000000000000000000001', role: 'aluno', ativo: true, tokenVersion: 0, nome: 'Aluno Teste' };
const User = require('../models/User');
const consulta = v => ({ select() { return this; }, lean() { return this; }, populate() { return this; }, then: (a, b) => Promise.resolve(v).then(a, b) });
User.findById = () => consulta(aluno);
User.findOne = () => consulta(aluno);

const AREAS = ['admin', 'psicologia', 'enfermaria', 'assistente-social', 'supervisao', 'secretaria', 'gestaoGeral', 'gestao-atendimento', 'protagonismo', 'setor-pedagogico', 'aee-routes'];
const token = jwt.sign({ id: aluno.id, role: 'aluno', tokenVersion: 0 }, process.env.JWT_SECRET);

for (const area of AREAS) {
  test(area, { timeout: 120000 }, async () => {
    const router = require('../routes/' + area);
    const app = express();
    app.use(express.json());
    app.use('/x', router);
    app.use((err, req, res, next) => res.status(500).end());
    const servidor = app.listen(0);
    const base = 'http://127.0.0.1:' + servidor.address().port + '/x';
    const abertas = [];
    // públicas de propósito ou com conferência própria (revisadas)
    const ESPERADAS = [/ \/health$/, /POST \/backups\/cron$/, /PUT \/provas\/:id$/, /sessoes-assinatura\/:sessaoId(\/assinar)?$/];
    let total = 0;
    for (const camada of router.stack.filter(c => c.route && typeof c.route.path === 'string')) {
      for (const metodo of Object.keys(camada.route.methods)) {
        const caminho = camada.route.path.replace(/:\w+\??/g, aluno.id);
        total++;
        for (const [quem, headers] of [['sem login', {}], ['aluno', { authorization: 'Bearer ' + token }]]) {
          let status;
          try {
            status = (await fetch(base + caminho, { method: metodo.toUpperCase(), headers, signal: AbortSignal.timeout(3000) })).status;
          } catch (_) { status = 'sem resposta'; }
          const rota = metodo.toUpperCase() + ' ' + camada.route.path;
          if (status !== 401 && status !== 403 && !ESPERADAS.some(r => r.test(rota))) abertas.push(`${quem}: ${metodo.toUpperCase()} ${camada.route.path} -> ${status}`);
        }
      }
    }
    servidor.closeAllConnections(); servidor.close();
    console.log(`# ${area}: ${total} rotas, ${abertas.length} passagens`);
    assert.deepStrictEqual(abertas, []);
  });
}