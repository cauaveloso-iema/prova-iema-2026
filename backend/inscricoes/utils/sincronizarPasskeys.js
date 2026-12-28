// Mantém turma/curso das passkeys iguais ao cadastro atual do aluno (User)
'use strict';
const User = require('../../models/User');
const PasskeyCredencial = require('../models/PasskeyCredencial');

const norm = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .toLowerCase().replace(/\s+/g, ' ').trim();

async function executar() {
    const [alunos, passkeys] = await Promise.all([
        User.find({ role: 'aluno', ativo: { $ne: false } }).select('nome turma curso').lean(),
        PasskeyCredencial.find({ ativo: true }).select('matriculaId alunoNome alunoTurma alunoCurso alunoOrigem').lean()
    ]);

    const porId = new Map(alunos.map(a => [String(a._id), a]));
    const porNome = new Map(); // null = homônimos: não arrisca
    for (const a of alunos) porNome.set(norm(a.nome), porNome.has(norm(a.nome)) ? null : a);

    let atualizadas = 0;
    for (const p of passkeys) {
        const aluno = p.matriculaId ? porId.get(String(p.matriculaId)) : porNome.get(norm(p.alunoNome));
        if (!aluno) continue; // inativo, homônimo ou ainda não matriculado: fica como está

        const novo = {};
        if (aluno.turma && aluno.turma !== p.alunoTurma) novo.alunoTurma = aluno.turma;
        if (aluno.curso && aluno.curso !== p.alunoCurso) novo.alunoCurso = aluno.curso;
        if (!p.matriculaId) Object.assign(novo, { matriculaId: aluno._id, alunoOrigem: 'Matrícula' });
        if (!Object.keys(novo).length) continue;

        try {
            await PasskeyCredencial.updateOne({ _id: p._id }, { $set: novo });
        } catch (e) {
            if (e.code !== 11000) throw e;
            // outra passkey ativa já usa essa matrícula: atualiza só turma e curso
            delete novo.matriculaId;
            delete novo.alunoOrigem;
            if (!Object.keys(novo).length) continue;
            await PasskeyCredencial.updateOne({ _id: p._id }, { $set: novo });
        }
        atualizadas++;
    }
    if (atualizadas) console.log(`🔄 [PASSKEYS] ${atualizadas} vínculo(s) atualizado(s) com o cadastro de alunos.`);
    return atualizadas;
}

let emAndamento = null;
function sincronizarPasskeys() {
    if (!emAndamento) emAndamento = executar().finally(() => { emAndamento = null; });
    return emAndamento;
}

// Também roda sozinho a cada 10 minutos
setInterval(() => sincronizarPasskeys().catch(e => console.warn('⚠️ [PASSKEYS] Sincronização:', e.message)),
    10 * 60 * 1000).unref();

module.exports = sincronizarPasskeys;