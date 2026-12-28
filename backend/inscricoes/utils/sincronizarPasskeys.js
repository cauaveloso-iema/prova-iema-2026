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

    await revogarApagados(passkeys, alunos.length);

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

// Revoga (não apaga) o vínculo de quem foi excluído do cadastro. Inativo não conta como excluído.
async function revogarApagados(passkeys, totalAlunos) {
    const comId = passkeys.filter(p => p.matriculaId);
    if (!comId.length || !totalAlunos) return; // cadastro vazio: não mexe em nada

    const existentes = await User.find({ _id: { $in: comId.map(p => p.matriculaId) } }).select('_id').lean();
    const ids = new Set(existentes.map(u => String(u._id)));
    const orfas = comId.filter(p => !ids.has(String(p.matriculaId)));
    if (!orfas.length) return;

    // Trava: mais da metade sumindo de uma vez indica reimportação ou erro
    if (orfas.length > 5 && orfas.length > comId.length / 2) {
        console.warn(`⚠️ [PASSKEYS] ${orfas.length} de ${comId.length} vínculos sem aluno. Nada foi revogado, confira o cadastro.`);
        return;
    }

    await PasskeyCredencial.updateMany({ _id: { $in: orfas.map(p => p._id) } }, { $set: { ativo: false } });
    console.log(`🚫 [PASSKEYS] ${orfas.length} vínculo(s) revogado(s): aluno excluído do cadastro.`);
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