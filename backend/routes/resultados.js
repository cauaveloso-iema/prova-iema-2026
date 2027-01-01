// routes/resultados.js
const express = require('express');
const router = express.Router();
const mongoose = require('mongoose');
const Resultado = require('../models/Resultado');
const Prova = require('../models/Prova');
require('../models/Turma');

// Middleware simples
// Só admin ou professor; o professor só acessa o que é das próprias provas/turmas
const exigirPerfil = require('../middleware/exigirEquipe');

const somenteDono = async (req, res, next) => {
    if (req.userRole !== 'professor') return next();
    try {
        const { provaId, resultadoId, turmaId } = req.params;
        const meu = id => String(id) === String(req.userId);
        let permitido = true;
        if (turmaId) {
            const turma = await mongoose.model('Turma').findById(turmaId).select('professorId');
            permitido = !!turma && meu(turma.professorId);
        } else if (provaId || resultadoId) {
            const idProva = provaId || (await Resultado.findById(resultadoId).select('provaId'))?.provaId;
            const prova = idProva && await Prova.findById(idProva).select('userId');
            permitido = !!prova && meu(prova.userId);
        } else {
            const provas = await Prova.find({ userId: req.userId }).select('_id');
            req.filtroResultados = { provaId: { $in: provas.map(p => p._id) } };
        }
        if (!permitido) return res.status(403).json({ success: false, error: 'Acesso negado a este resultado' });
        next();
    } catch (error) {
        console.error('Erro ao conferir permissão:', error.message);
        res.status(500).json({ success: false, error: 'Erro ao conferir permissão' });
    }
};

const verificarProfessor = [exigirPerfil('professor', 'admin', 'super_admin'), somenteDono];

// ============================================
// HELPERS
// ============================================
function isDiscursiva(q) {
    return q && q.tipo === 'discursiva';
}

function stripHtml(html) {
    if (!html) return '';
    return String(html).replace(/<[^>]*>/g, '').replace(/&nbsp;/g, ' ').trim();
}

function calcularNotaDiscursiva(questao, respostaAluno, correcaoManual) {
    const pontuacaoMaxima = Number(questao.pontuacaoMaxima) || 10;

    if (correcaoManual && typeof correcaoManual.nota === 'number') {
        return {
            nota: Math.min(Math.max(correcaoManual.nota, 0), pontuacaoMaxima),
            status: 'corrigida',
            observacao: correcaoManual.observacao || '',
            pontuacaoMaxima
        };
    }

    if (!respostaAluno || !stripHtml(respostaAluno)) {
        return { nota: 0, status: 'nao_respondida', pontuacaoMaxima };
    }

    return { nota: null, status: 'pendente', pontuacaoMaxima };
}

function recalcularNotaFinal(resultado, prova) {
    const questoes = prova.questoes || [];
    const totalQuestoes = questoes.length;
    if (totalQuestoes === 0) return 0;

    const pesoPorQuestao = 10 / totalQuestoes;
    const respostas = resultado.respostas || [];
    let notaTotal = 0;

    questoes.forEach((q, idx) => {
        if (isDiscursiva(q)) {
            const correcao = (resultado.correcoesDiscursivas || []).find(c => c.questaoIndex === idx);
            if (correcao && typeof correcao.nota === 'number') {
                const max = Number(q.pontuacaoMaxima) || 10;
                notaTotal += (correcao.nota / max) * pesoPorQuestao;
            }
        } else {
            if (respostas[idx] === q.respostaCorreta) {
                notaTotal += pesoPorQuestao;
            }
        }
    });

    return Number(notaTotal.toFixed(2));
}

// ============================================
// ROTA 1: Listar todos os resultados (professor)
// ============================================
router.get('/professor', verificarProfessor, async (req, res) => {
    try {
        const resultados = await Resultado.find(req.filtroResultados || {})
            .populate('userId', 'nome email')
            .populate('provaId', 'titulo conteudo')
            .populate('turmaId', 'nome')
            .sort({ dataEntrega: -1 })
            .lean();

        const total = resultados.length;
        const completos = resultados.filter(r => r.completa).length;
        const media = total > 0
            ? resultados.reduce((sum, r) => sum + (r.nota || 0), 0) / total
            : 0;

        res.json({
            success: true,
            total,
            completos,
            pendentes: total - completos,
            media: media.toFixed(1),
            resultados
        });
    } catch (error) {
        console.error('Erro ao buscar resultados:', error);
        res.status(500).json({ success: false, error: 'Erro interno do servidor' });
    }
});

// ============================================
// ROTA 2: Resultados de uma prova específica
// ============================================
router.get('/prova/:provaId', verificarProfessor, async (req, res) => {
    try {
        const { provaId } = req.params;

        if (!mongoose.Types.ObjectId.isValid(provaId)) {
            return res.status(400).json({ success: false, error: 'provaId inválido' });
        }

        const prova = await Prova.findById(provaId).lean();
        if (!prova) {
            return res.status(404).json({ success: false, error: 'Prova não encontrada' });
        }

        // ⚠️ SÓ POPULA userId (o schema NÃO tem alunoId)
        const resultados = await Resultado.find({ provaId })
            .populate('userId', 'nome email matricula')
            .lean();

        const questoes = prova.questoes || [];
        const totalQuestoes = questoes.length;
        const questoesDiscursivas = questoes
            .map((q, idx) => ({ q, idx }))
            .filter(x => isDiscursiva(x.q));

        const totalDiscursivas = questoesDiscursivas.length;

        const resultadosEnriquecidos = resultados.map(r => {
            const respostas = r.respostas || [];

            const discursivas = questoesDiscursivas.map(({ q, idx }) => {
                const respostaAluno = respostas[idx];
                const correcao = (r.correcoesDiscursivas || []).find(c => c.questaoIndex === idx);
                const calc = calcularNotaDiscursiva(q, respostaAluno, correcao);

                return {
                    questaoIndex: idx,
                    questaoNumero: idx + 1,
                    pergunta: q.pergunta,
                    perguntaTexto: stripHtml(q.pergunta),
                    respostaEsperada: q.respostaEsperada || '',
                    respostaEsperadaTexto: stripHtml(q.respostaEsperada || ''),
                    palavrasChave: q.palavrasChave || [],
                    pontuacaoMaxima: calc.pontuacaoMaxima,
                    respostaAluno: respostaAluno || '',
                    respostaAlunoTexto: stripHtml(respostaAluno || ''),
                    nota: calc.nota,
                    status: calc.status,
                    observacao: calc.observacao || ''
                };
            });

            const corrigidas = discursivas.filter(d => d.nota !== null && d.status !== 'nao_respondida');
            const somaNotaDisc = corrigidas.reduce((s, d) => s + (d.nota || 0), 0);
            const somaMaxDisc = discursivas.reduce((s, d) => s + (d.pontuacaoMaxima || 0), 0);
            const todasCorrigidas = discursivas.length === 0 ||
                discursivas.every(d => d.nota !== null || d.status === 'nao_respondida');

            // Compatibilidade: aluno pode estar em userId OU em alunoId (string)
            const alunoObj = r.userId || null;
            const alunoNome = (alunoObj && alunoObj.nome) || r.alunoNome || 'Aluno';
            const alunoEmail = (alunoObj && alunoObj.email) || r.alunoEmail || '';
            const alunoMatricula = (alunoObj && alunoObj.matricula) || r.alunoMatricula || '';
            const alunoIdStr = (alunoObj && alunoObj._id)
                ? alunoObj._id.toString()
                : String(r.userId || r.alunoId || '');

            return {
                ...r,
                alunoId: alunoIdStr,
                alunoNome,
                alunoEmail,
                alunoMatricula,
                discursivas,
                totalDiscursivas,
                todasDiscursivasCorrigidas: todasCorrigidas,
                somaNotaDiscursivas: somaNotaDisc,
                somaMaxDiscursivas: somaMaxDisc,
                temDiscursivas: totalDiscursivas > 0,
                temDiscursivasPendentes: discursivas.some(d => d.status === 'pendente')
            };
        });

        const alunosComDiscursivasPendentes = resultadosEnriquecidos.filter(
            r => r.temDiscursivas && r.temDiscursivasPendentes
        ).length;

        const mediaNotas = resultadosEnriquecidos.length > 0
            ? resultadosEnriquecidos.reduce((s, r) => s + (r.nota || 0), 0) / resultadosEnriquecidos.length
            : 0;

        const maiorNota = resultadosEnriquecidos.length > 0
            ? Math.max(...resultadosEnriquecidos.map(r => r.nota || 0))
            : 0;

        const menorNota = resultadosEnriquecidos.length > 0
            ? Math.min(...resultadosEnriquecidos.map(r => r.nota || 0))
            : 0;

        const distribuicao = {
            excelente: resultadosEnriquecidos.filter(r => (r.nota || 0) >= 7).length,
            bom: resultadosEnriquecidos.filter(r => (r.nota || 0) >= 5 && (r.nota || 0) < 7).length,
            regular: resultadosEnriquecidos.filter(r => (r.nota || 0) >= 3 && (r.nota || 0) < 5).length,
            insuficiente: resultadosEnriquecidos.filter(r => (r.nota || 0) < 3).length
        };

        res.json({
            success: true,
            prova: {
                id: prova._id,
                _id: prova._id,
                titulo: prova.titulo,
                conteudo: prova.conteudo,
                quantidadeQuestoes: totalQuestoes,
                totalQuestoes,
                totalDiscursivas,
                temDiscursivas: totalDiscursivas > 0,
                dataLimite: prova.dataLimite,
                tipoProva: prova.tipoProva,
                adaptada: prova.adaptada || false,
                questoes: questoes.map((q, idx) => ({
                    numero: idx + 1,
                    tipo: q.tipo || 'multipla_escolha',
                    pergunta: q.pergunta,
                    perguntaTexto: stripHtml(q.pergunta),
                    respostaEsperada: q.respostaEsperada || '',
                    palavrasChave: q.palavrasChave || [],
                    pontuacaoMaxima: Number(q.pontuacaoMaxima) || 10,
                    linhasResposta: Number(q.linhasResposta) || 8,
                    opcoes: q.opcoes || [],
                    respostaCorreta: q.respostaCorreta
                }))
            },
            resultados: resultadosEnriquecidos,
            estatisticas: {
                totalAlunos: resultadosEnriquecidos.length,
                alunosCompletaram: resultadosEnriquecidos.filter(r => r.completa).length,
                alunosPendentes: resultadosEnriquecidos.filter(r => !r.completa).length,
                alunosComDiscursivasPendentes,
                totalDiscursivas,
                mediaNotas: mediaNotas.toFixed(1),
                maiorNota: maiorNota.toFixed(1),
                menorNota: menorNota.toFixed(1),
                distribuicao
            }
        });
    } catch (error) {
        console.error('❌ Erro ao buscar resultados da prova:', error);
        console.error('   Stack:', error.stack);
        res.status(500).json({
            success: false,
            error: 'Erro interno do servidor',
            detalhes: process.env.NODE_ENV !== 'production' ? error.message : undefined
        });
    }
});

// ============================================
// ROTA: Corrigir discursiva (nota manual)
// POST /api/resultados/:resultadoId/discursiva
// body: { questaoIndex, nota, observacao }
// ============================================
router.post('/:resultadoId/discursiva', verificarProfessor, async (req, res) => {
    try {
        const { resultadoId } = req.params;
        const { questaoIndex, nota, observacao } = req.body;

        if (questaoIndex === undefined || nota === undefined) {
            return res.status(400).json({
                success: false,
                error: 'questaoIndex e nota são obrigatórios'
            });
        }

        if (!mongoose.Types.ObjectId.isValid(resultadoId)) {
            return res.status(400).json({ success: false, error: 'resultadoId inválido' });
        }

        const resultado = await Resultado.findById(resultadoId);
        if (!resultado) {
            return res.status(404).json({ success: false, error: 'Resultado não encontrado' });
        }

        const prova = await Prova.findById(resultado.provaId);
        if (!prova) {
            return res.status(404).json({ success: false, error: 'Prova não encontrada' });
        }

        const idx = Number(questaoIndex);
        const questao = prova.questoes[idx];
        if (!questao || !isDiscursiva(questao)) {
            return res.status(400).json({
                success: false,
                error: 'Questão inválida ou não é discursiva'
            });
        }

        const max = Number(questao.pontuacaoMaxima) || 10;
        const notaAjustada = Math.min(Math.max(Number(nota), 0), max);

        if (!resultado.correcoesDiscursivas) resultado.correcoesDiscursivas = [];

        resultado.correcoesDiscursivas = resultado.correcoesDiscursivas.filter(
            c => c.questaoIndex !== idx
        );

        resultado.correcoesDiscursivas.push({
            questaoIndex: idx,
            nota: notaAjustada,
            observacao: observacao || '',
            professorId: req.user?.id || null,
            corrigidaEm: new Date()
        });

        // Recalcula a nota final
        resultado.nota = recalcularNotaFinal(resultado, prova);

        // Atualiza campos de discursiva
        const discursivasQ = (prova.questoes || [])
            .map((q, i) => ({ q, i }))
            .filter(x => isDiscursiva(x.q));
        resultado.temDiscursivas = discursivasQ.length > 0;
        resultado.discursivasTotal = discursivasQ.length;
        resultado.discursivasCorrigidas = discursivasQ.filter(
            x => resultado.correcoesDiscursivas.find(c => c.questaoIndex === x.i)
        ).length;

        // Verifica se ainda há discursivas pendentes
        const temDiscPendente = discursivasQ.some(x => {
            const c = resultado.correcoesDiscursivas.find(cd => cd.questaoIndex === x.i);
            return !c;
        });
        resultado.completa = !temDiscPendente;
        resultado.status = temDiscPendente ? 'aguardando_correcao' : 'corrigida';

        await resultado.save();

        res.json({
            success: true,
            message: 'Nota da discursiva registrada',
            resultado: {
                id: resultado._id,
                nota: resultado.nota,
                completa: resultado.completa,
                status: resultado.status,
                correcoesDiscursivas: resultado.correcoesDiscursivas
            }
        });
    } catch (error) {
        console.error('Erro ao corrigir discursiva:', error);
        res.status(500).json({ success: false, error: 'Erro interno do servidor' });
    }
});

// ============================================
// ROTA: Lançar nota MANUAL (prova impressa)
// POST /api/resultados/:resultadoId/nota-manual
// body: { nota, observacao }
// ============================================
router.post('/:resultadoId/nota-manual', verificarProfessor, async (req, res) => {
    try {
        const { resultadoId } = req.params;
        const { nota, observacao } = req.body;

        if (nota === undefined) {
            return res.status(400).json({ success: false, error: 'nota é obrigatória' });
        }

        if (!mongoose.Types.ObjectId.isValid(resultadoId)) {
            return res.status(400).json({ success: false, error: 'resultadoId inválido' });
        }

        const resultado = await Resultado.findById(resultadoId);
        if (!resultado) {
            return res.status(404).json({ success: false, error: 'Resultado não encontrado' });
        }

        const notaAjustada = Math.min(Math.max(Number(nota), 0), 10);

        resultado.notaManual = notaAjustada;
        resultado.notaManualObservacao = observacao || '';
        resultado.notaManualEm = new Date();
        resultado.nota = notaAjustada;
        resultado.tipoNota = 'manual';
        await resultado.save();

        res.json({
            success: true,
            message: 'Nota manual registrada',
            resultado: {
                id: resultado._id,
                nota: resultado.nota,
                notaManual: resultado.notaManual
            }
        });
    } catch (error) {
        console.error('Erro ao registrar nota manual:', error);
        res.status(500).json({ success: false, error: 'Erro interno do servidor' });
    }
});

// ============================================
// ROTA 3: Detalhes de um resultado
// ============================================
router.get('/detalhe/:resultadoId', verificarProfessor, async (req, res) => {
    try {
        const { resultadoId } = req.params;

        if (!mongoose.Types.ObjectId.isValid(resultadoId)) {
            return res.status(400).json({ success: false, error: 'resultadoId inválido' });
        }

        const resultado = await Resultado.findById(resultadoId)
            .populate('userId', 'nome email matricula')
            .populate('provaId', 'titulo conteudo questoes')
            .lean();

        if (!resultado) {
            return res.status(404).json({ success: false, error: 'Resultado não encontrado' });
        }

        const prova = resultado.provaId || {};
        const respostas = resultado.respostas || [];

        const questoesComRespostas = (prova.questoes || []).map((questao, index) => {
            const respostaAluno = respostas[index];
            const isDisc = isDiscursiva(questao);

            if (isDisc) {
                const correcao = (resultado.correcoesDiscursivas || []).find(
                    c => c.questaoIndex === index
                );
                const calc = calcularNotaDiscursiva(questao, respostaAluno, correcao);

                return {
                    numero: index + 1,
                    tipo: 'discursiva',
                    pergunta: questao.pergunta,
                    perguntaTexto: stripHtml(questao.pergunta),
                    respostaEsperada: questao.respostaEsperada || '',
                    palavrasChave: questao.palavrasChave || [],
                    pontuacaoMaxima: calc.pontuacaoMaxima,
                    respostaAluno: respostaAluno || '',
                    nota: calc.nota,
                    status: calc.status,
                    observacao: calc.observacao || ''
                };
            }

            return {
                numero: index + 1,
                tipo: questao.tipo || 'multipla_escolha',
                pergunta: questao.pergunta,
                opcoes: questao.opcoes,
                respostaAluno: respostaAluno !== null && respostaAluno !== undefined ? respostaAluno : null,
                respostaCorreta: questao.respostaCorreta,
                acertou: respostaAluno === questao.respostaCorreta,
                explicacao: questao.explicacao
            };
        });

        const totalQuestoes = (prova.questoes || []).length;
        const respondidas = respostas.filter(r => r !== null && r !== undefined && r !== '').length;
        const acertos = (prova.questoes || []).reduce((count, q, idx) => {
            if (isDiscursiva(q)) return count;
            return count + (respostas[idx] === q.respostaCorreta ? 1 : 0);
        }, 0);

        res.json({
            success: true,
            resultado: {
                _id: resultado._id,
                nota: resultado.nota,
                notaManual: resultado.notaManual,
                tempoGasto: resultado.tempoGasto,
                completa: resultado.completa,
                dataEntrega: resultado.dataEntrega
            },
            aluno: resultado.userId,
            prova: {
                _id: prova._id,
                titulo: prova.titulo,
                conteudo: prova.conteudo,
                temDiscursivas: (prova.questoes || []).some(isDiscursiva)
            },
            questoes: questoesComRespostas,
            resumo: {
                totalQuestoes,
                respondidas,
                acertos,
                taxaAcerto: totalQuestoes > 0 ? ((acertos / totalQuestoes) * 100).toFixed(1) : '0.0'
            }
        });
    } catch (error) {
        console.error('Erro ao buscar detalhes:', error);
        res.status(500).json({ success: false, error: 'Erro interno do servidor' });
    }
});

// ============================================
// ROTA 4: Resultados por turma
// ============================================
router.get('/turma/:turmaId', verificarProfessor, async (req, res) => {
    try {
        const { turmaId } = req.params;

        const resultados = await Resultado.find({ turmaId })
            .populate('userId', 'nome email')
            .populate('provaId', 'titulo')
            .sort({ dataEntrega: -1 })
            .lean();

        const alunos = {};
        resultados.forEach(r => {
            const id = r.userId ? r.userId._id.toString() : String(r.userId || r.alunoId || '');
            if (!alunos[id]) {
                alunos[id] = { aluno: r.userId, resultados: [], media: 0 };
            }
            alunos[id].resultados.push(r);
        });

        Object.keys(alunos).forEach(id => {
            const a = alunos[id];
            a.media = a.resultados.length > 0
                ? a.resultados.reduce((s, r) => s + (r.nota || 0), 0) / a.resultados.length
                : 0;
        });

        res.json({
            success: true,
            turmaId,
            totalResultados: resultados.length,
            totalAlunos: Object.keys(alunos).length,
            alunos: Object.values(alunos)
        });
    } catch (error) {
        console.error('Erro ao buscar resultados da turma:', error);
        res.status(500).json({ success: false, error: 'Erro interno do servidor' });
    }
});

module.exports = router;