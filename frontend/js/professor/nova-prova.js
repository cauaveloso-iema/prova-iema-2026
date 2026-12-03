// frontend/js/professor/nova-prova.js
// Versão multi-turma via turmasIds[] (gera 1x no backend, duplica por turma)
// + Edição em memória: persiste no salvar/publicar, aplicando a TODAS as turmas

function mudarTipoProva() {
    const tipoProva = document.getElementById('tipoProva').value;
    const secaoAnexos = document.getElementById('secaoAnexos');

    if (tipoProva === 'enem') {
        secaoAnexos.style.display = 'block';
        setTimeout(() => {
            if (typeof mostrarTabAnexo === 'function') {
                mostrarTabAnexo('upload');
            }
        }, 100);
    } else {
        secaoAnexos.style.display = 'none';
        anexos = [];
        arquivosParaUpload = [];
        atualizarListaAnexos();
    }

    if (tipoProva === 'adaptada') {
        mostrarAlerta('mostrarAlertaGeralProva',
            '🎯 Modo Prova Adaptada ativado! As questões terão apenas 3 alternativas e serão enviadas exclusivamente para alunos com necessidades de acessibilidade.',
            'info'
        );

        const dificuldadeSelect = document.getElementById('dificuldade');
        if (dificuldadeSelect && dificuldadeSelect.value === 'dificil') {
            dificuldadeSelect.value = 'media';
            mostrarAlerta('mostrarAlertaGeralProva', 'ℹ️ Dificuldade ajustada para "Médio" (recomendado para prova adaptada)', 'info');
        }
    }

    const campoDiscursivas = document.getElementById('containerQuantidadeDiscursivas');
    if (campoDiscursivas) {
        campoDiscursivas.style.display = (tipoProva === 'enem') ? 'none' : 'block';
        if (tipoProva === 'enem') {
            const inputDisc = document.getElementById('quantidadeDiscursivas');
            if (inputDisc) inputDisc.value = 0;
        }
    }
}

// Lê e valida a quantidade de discursivas
function obterQuantidadeDiscursivas(quantidadeTotal) {
    const input = document.getElementById('quantidadeDiscursivas');
    if (!input) return 0;

    let qtd = parseInt(input.value, 10);
    if (isNaN(qtd) || qtd < 0) qtd = 0;

    const total = parseInt(quantidadeTotal, 10) || 0;
    const maxDisc = Math.max(0, total - 1);
    if (qtd > maxDisc) {
        qtd = maxDisc;
        input.value = qtd;
    }
    return qtd;
}

// Monta composicao + mixQuestoes
function montarComposicaoQuestoes(quantidadeTotal, quantidadeDiscursivas) {
    const total = parseInt(quantidadeTotal, 10) || 0;
    const disc = Math.max(0, Math.min(parseInt(quantidadeDiscursivas, 10) || 0, total));

    let composicao = 'mc';
    if (disc >= total && total > 0) {
        composicao = 'discursiva';
    } else if (disc > 0) {
        composicao = 'mista';
    }

    const mixQuestoes = {
        discursiva: composicao === 'discursiva' ? total : disc,
        multiplaEscolha: composicao === 'discursiva' ? 0 : (total - disc)
    };

    return {
        composicao,
        permiteDiscursivas: composicao !== 'mc',
        quantidadeDiscursivas: mixQuestoes.discursiva,
        mixQuestoes
    };
}

// Normaliza resposta do backend (aceita formato antigo e novo)
function normalizarRespostaProva(data) {
    const provasPorTurma = [];

    // Formato NOVO (com duplicação): data.provas[]
    if (Array.isArray(data.provas) && data.provas.length > 0) {
        data.provas.forEach(p => {
            provasPorTurma.push({
                turmaId: p.turmaId,
                turmaNome: p.turmaNome || p.turmaId,
                provaId: p.id || p.provaId,
                titulo: p.titulo,
                codigo: p.codigo,
                questoes: data.questoes || []   // mesmas questões para todas
            });
        });
        return provasPorTurma;
    }

    // Formato ANTIGO (1 prova só): data.prova / data.provaId
    const provaId = data.provaId || data.prova?.id || data.prova?._id;
    const turmaId = data.prova?.turmaId;
    const turmaNome = data.prova?.turmaNome || turmaId;
    const questoes = data.questoes || data.prova?.questoes || [];

    if (provaId) {
        provasPorTurma.push({
            turmaId,
            turmaNome: turmaNome || 'Turma',
            provaId,
            titulo: data.prova?.titulo,
            codigo: data.prova?.codigo,
            questoes
        });
    }

    return provasPorTurma;
}

// ============================================
// PREVIEW (com seletor de turma quando há várias)
// ============================================
function mostrarPreviewQuestoes(questoes, tituloSecao) {
    const previewContainer = document.getElementById('previewQuestoes');
    const questoesContainer = document.getElementById('questoesPreview');

    if (!previewContainer || !questoesContainer) return;

    if (!questoes || questoes.length === 0) {
        questoesContainer.innerHTML = `
            <div style="text-align: center; padding: 40px; color: #6b7280;">
                <i class="fas fa-exclamation-triangle" style="font-size: 2rem; margin-bottom: 10px;"></i>
                <p>Não foi possível carregar as questões geradas</p>
            </div>
        `;
        return;
    }

    const questoesHTML = questoes.map((questao, index) => {
        if (questao.tipo === 'discursiva') {
            const palavrasChave = Array.isArray(questao.palavrasChave) && questao.palavrasChave.length
                ? `<div style="margin-top: 8px; font-size: 0.85rem; color: #3730a3;"><strong>Palavras-chave:</strong> ${questao.palavrasChave.join(', ')}</div>`
                : '';

            return `
                <div class="questao-preview" style="margin-bottom: 25px; padding: 20px; background: #fffbeb; border-radius: 10px; border-left: 4px solid #f59e0b;">
                    <div style="display: flex; align-items: center; gap: 10px; margin-bottom: 15px;">
                        <span style="background: #f59e0b; color: white; padding: 2px 10px; border-radius: 12px; font-size: 0.9rem; font-weight: 600;">DISCURSIVA</span>
                        <strong style="color: #92400e;">Questão ${index + 1}</strong>
                    </div>
                    <div class="questao-texto" style="margin-bottom: 15px; font-weight: 600; color: #92400e;">${questao.pergunta}</div>
                    <div style="font-size: 0.9rem; color: #6b7280; margin-bottom: 10px;">
                        <strong>Linhas:</strong> ${questao.linhasResposta || 8} &nbsp;•&nbsp; <strong>Pontuação máx.:</strong> ${questao.pontuacaoMaxima || 10}
                    </div>
                    <div class="explicacao-preview" style="margin-top: 15px; padding: 15px; background: #fef9c3; border-radius: 8px; border-left: 3px solid #f59e0b;">
                        <strong><i class="fas fa-check-double"></i> Resposta esperada:</strong> ${questao.respostaEsperada || '<em>(não definida)</em>'} ${palavrasChave}
                    </div>
                    ${questao.explicacao ? `<div style="margin-top: 10px; padding: 12px; background: #f0fdf4; border-radius: 8px; border-left: 3px solid #10b981; font-size: 0.9rem;"><strong><i class="fas fa-lightbulb"></i> Critérios de correção:</strong> ${questao.explicacao}</div>` : ''}
                </div>
            `;
        }

        if (questao.tipo === 'enem') {
            return `
                <div class="questao-preview" style="margin-bottom: 25px; padding: 20px; background: #f0f9ff; border-radius: 10px; border-left: 4px solid #3b82f6;">
                    <div style="display: flex; align-items: center; gap: 10px; margin-bottom: 15px;">
                        <span style="background: #3b82f6; color: white; padding: 2px 10px; border-radius: 12px; font-size: 0.9rem; font-weight: 600;">ENEM</span>
                        <strong style="color: #1e40af;">Questão ${index + 1}</strong>
                    </div>
                    ${questao.contexto ? `<div class="contexto" style="margin-bottom: 15px; padding: 15px; background: #e0f2fe; border-radius: 8px; font-style: italic;"><p style="margin: 0; color: #0369a1;">${questao.contexto}</p></div>` : ''}
                    <div class="questao-texto" style="margin-bottom: 15px; font-weight: 600; color: #1e40af;">${questao.pergunta}</div>
                    <div class="opcoes-preview">
                        ${(questao.opcoes || []).map((opcao, opcaoIndex) => `
                            <div class="opcao-item ${opcaoIndex === questao.respostaCorreta ? 'opcao-correta' : ''}" style="padding: 10px; margin-bottom: 8px; border-radius: 6px; border: 2px solid ${opcaoIndex === questao.respostaCorreta ? '#10b981' : '#d1d5db'}; background: ${opcaoIndex === questao.respostaCorreta ? '#d1fae5' : 'white'};">
                                <span>${opcao}</span>
                                ${opcaoIndex === questao.respostaCorreta ? '<i class="fas fa-check-circle" style="color: #10b981; float: right;"></i>' : ''}
                            </div>
                        `).join('')}
                    </div>
                    <div class="explicacao-preview" style="margin-top: 15px; padding: 15px; background: #f0fdf4; border-radius: 8px; border-left: 3px solid #10b981;">
                        <strong><i class="fas fa-lightbulb"></i> Explicação:</strong> ${questao.explicacao}
                    </div>
                </div>
            `;
        }

        return `
            <div class="questao-preview" style="margin-bottom: 25px; padding: 20px; background: #f9fafb; border-radius: 10px; border-left: 4px solid #10b981;">
                <div style="display: flex; align-items: center; gap: 10px; margin-bottom: 15px;">
                    <span style="background: #10b981; color: white; padding: 2px 10px; border-radius: 12px; font-size: 0.9rem; font-weight: 600;">SIMPLES</span>
                    <strong style="color: #065f46;">Questão ${index + 1}</strong>
                </div>
                <div class="questao-texto" style="margin-bottom: 15px; font-weight: 600; color: #065f46;">${questao.pergunta}</div>
                <div class="opcoes-preview">
                    ${(questao.opcoes || []).map((opcao, opcaoIndex) => `
                        <div class="opcao-item ${opcaoIndex === questao.respostaCorreta ? 'opcao-correta' : ''}" style="padding: 10px; margin-bottom: 8px; border-radius: 6px; border: 2px solid ${opcaoIndex === questao.respostaCorreta ? '#10b981' : '#d1d5db'}; background: ${opcaoIndex === questao.respostaCorreta ? '#d1fae5' : 'white'};">
                            <span>${opcao}</span>
                            ${opcaoIndex === questao.respostaCorreta ? '<i class="fas fa-check-circle" style="color: #10b981; float: right;"></i>' : ''}
                        </div>
                    `).join('')}
                </div>
                <div class="explicacao-preview" style="margin-top: 15px; padding: 15px; background: #f0fdf4; border-radius: 8px; border-left: 3px solid #10b981;">
                    <strong><i class="fas fa-lightbulb"></i> Explicação:</strong> ${questao.explicacao}
                </div>
            </div>
        `;
    }).join('');

    // Seletor de turma (quando há múltiplas provas no banco)
    const multiplas = provaGerada && provaGerada.provasPorTurma && provaGerada.provasPorTurma.length > 1;
    const indiceAtivo = provaGerada?.turmaPreviewAtiva || 0;
    const seletorHTML = multiplas ? `
        <div id="seletorTurmaPreview" style="display:flex; gap:8px; flex-wrap:wrap; margin-bottom:20px; padding:12px; background:#eef2ff; border-radius:8px; border:1px solid #c7d2fe;">
            <span style="font-weight:600; color:#3730a3; align-self:center; margin-right:8px;"><i class="fas fa-users"></i> Turmas:</span>
            ${provaGerada.provasPorTurma.map((p, i) => `
                <button type="button"
                        data-index="${i}"
                        class="btn-turma-preview"
                        style="padding:6px 14px; border-radius:16px; border:2px solid ${i === indiceAtivo ? '#4f46e5' : '#c7d2fe'}; background:${i === indiceAtivo ? '#4f46e5' : 'white'}; color:${i === indiceAtivo ? 'white' : '#3730a3'}; cursor:pointer; font-size:0.85rem; font-weight:600;"
                        onclick="trocarTurmaPreview(${i})">
                    ${p.turmaNome || p.turmaId} (${p.questoes.length})
                </button>
            `).join('')}
        </div>
    ` : '';

    questoesContainer.innerHTML = `
        <div style="margin-bottom: 20px;">
            <h3 style="color: #4b5563; margin-bottom: 20px; display: flex; align-items: center; gap: 10px;">
                <i class="fas fa-check-circle" style="color: #10b981;"></i>
                Questões Geradas
                <span style="font-size: 0.9rem; background: #e5e7eb; padding: 2px 10px; border-radius: 12px; color: #6b7280;">
                    ${questoes.length} questões${tituloSecao ? ' • ' + tituloSecao : ''}
                </span>
            </h3>
            <p style="color: #6b7280; font-size: 0.9rem; margin-bottom: 20px;">
                A prova foi gerada com sucesso! ${multiplas ? 'As questões são idênticas em todas as turmas selecionadas.' : 'Revise as questões abaixo e escolha como deseja salvá-la.'}
            </p>
        </div>
        ${seletorHTML}
        ${questoesHTML}
    `;

    previewContainer.style.display = 'block';
}

// Troca a turma exibida no preview
window.trocarTurmaPreview = function (index) {
    if (!provaGerada || !provaGerada.provasPorTurma) return;
    const p = provaGerada.provasPorTurma[index];
    if (!p) return;
    provaGerada.turmaPreviewAtiva = index;
    mostrarPreviewQuestoes(p.questoes, p.turmaNome || p.turmaId);
};

// ============================================
// Persiste as questões editadas (se houver) em TODAS as provas
// ============================================
async function persistirQuestoesEditadas(token, provas) {
    if (!Array.isArray(provas) || provas.length === 0) return;

    // Se o editor não mexeu em nada, não faz nada
    const questoesEditadas = window.questoesEditadasPendentes;
    if (!questoesEditadas) return;

    const sucessos = [];
    const falhas = [];

    for (const p of provas) {
        if (!p.provaId) continue;
        try {
            const r = await fetch(`/api/provas/${p.provaId}/questoes`, {
                method: 'PUT',
                headers: {
                    'Authorization': `Bearer ${token}`,
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({
                    questoes: questoesEditadas,
                    publicada: false,
                    cancelada: false
                })
            });

            const d = await r.json();
            if (r.ok && d.success) sucessos.push(p);
            else falhas.push({ turma: p.turmaNome || p.turmaId, erro: d.error || 'Erro' });
        } catch (err) {
            falhas.push({ turma: p.turmaNome || p.turmaId, erro: err.message });
        }
    }

    if (sucessos.length === 0) {
        throw new Error(
            falhas.map(f => `${f.turma}: ${f.erro}`).join('; ') ||
            'Falha ao persistir questões editadas'
        );
    }

    window.questoesEditadasPendentes = null;
    if (falhas.length > 0) {
        console.warn('⚠️ Algumas turmas falharam ao persistir questões:', falhas);
    }
}

// ============================================
// SALVAR COMO RASCUNHO (itera sobre todas as provas)
// ============================================
async function salvarComoRascunho() {
    if (!provaGerada) {
        mostrarAlerta('mostrarAlertaGeralProva', '⚠️ Nenhuma prova válida para salvar', 'info');
        return;
    }

    const provasParaSalvar = (provaGerada.provasPorTurma && provaGerada.provasPorTurma.length > 0)
        ? provaGerada.provasPorTurma
        : (provaGerada.id ? [{ provaId: provaGerada.id, turmaNome: provaGerada.titulo }] : []);

    if (provasParaSalvar.length === 0 || !provasParaSalvar.every(p => p.provaId)) {
        mostrarAlerta('mostrarAlertaGeralProva', '⚠️ Nenhuma prova válida para salvar', 'info');
        return;
    }

    const btnRascunho = document.querySelector('button[onclick="salvarComoRascunho()"]');
    const btnPublicar = document.querySelector('button[onclick="publicarProva()"]');
    const originalRascunhoText = btnRascunho ? btnRascunho.innerHTML : '';
    if (btnRascunho) { btnRascunho.disabled = true; btnRascunho.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Salvando...'; }
    if (btnPublicar) btnPublicar.disabled = true;

    const token = localStorage.getItem('auth_token');

    // 🔥 Persiste edições do editor avançado (se houver) em todas as turmas
    try {
        await persistirQuestoesEditadas(token, provasParaSalvar);
    } catch (err) {
        mostrarAlerta('mostrarAlertaGeralProva', `❌ Erro ao aplicar edições: ${err.message}`, 'error');
        if (btnRascunho) { btnRascunho.disabled = false; btnRascunho.innerHTML = originalRascunhoText || '<i class="fas fa-save"></i> Salvar como Rascunho'; }
        if (btnPublicar) btnPublicar.disabled = false;
        return;
    }

    const sucessos = [];
    const falhas = [];

    for (const p of provasParaSalvar) {
        try {
            const response = await fetch(`/api/provas/${p.provaId}`, {
                method: 'PUT',
                headers: {
                    'Authorization': `Bearer ${token}`,
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({ publicada: false, cancelada: false })
            });

            const data = await response.json();
            if (data.success) sucessos.push(p);
            else falhas.push({ ...p, erro: data.error || 'Erro desconhecido' });
        } catch (err) {
            falhas.push({ ...p, erro: err.message });
        }
    }

    try {
        if (sucessos.length > 0) {
            mostrarAlerta('mostrarAlertaGeralProva',
                `✅ ${sucessos.length} prova(s) salva(s) como Rascunho!${falhas.length ? ` • ${falhas.length} falha(s)` : ''} Acesse em "Minhas Provas".`,
                falhas.length ? 'warning' : 'success'
            );

            document.getElementById('formNovaProva').reset();
            document.getElementById('previewQuestoes').style.display = 'none';
            arquivosOriginaisParaRegeneracao = [];
            arquivosParaUpload = [];
            anexos = [];
            atualizarListaAnexos();
            provaGerada = null;
            window.questoesEditadasPendentes = null;

            setTimeout(() => {
                if (typeof carregarProvasProfessor === 'function') carregarProvasProfessor();
                if (typeof mostrarTab === 'function') mostrarTab('minhas-provas');
            }, 1500);
        } else {
            throw new Error(falhas.map(f => `${f.turmaNome}: ${f.erro}`).join('; ') || 'Erro ao salvar rascunho');
        }
    } catch (error) {
        console.error('❌ Erro ao salvar rascunho:', error);
        mostrarAlerta('mostrarAlertaGeralProva', `❌ Erro: ${error.message}`, 'error');
    } finally {
        if (btnRascunho) { btnRascunho.disabled = false; btnRascunho.innerHTML = originalRascunhoText || '<i class="fas fa-save"></i> Salvar como Rascunho'; }
        if (btnPublicar) btnPublicar.disabled = false;
    }
}

// ============================================
// PUBLICAR (itera sobre todas as provas)
// ============================================
async function publicarProva() {
    if (!provaGerada) {
        mostrarAlerta('mostrarAlertaGeralProva', '⚠️ Nenhuma prova válida para publicar', 'info');
        return;
    }

    const provasParaPublicar = (provaGerada.provasPorTurma && provaGerada.provasPorTurma.length > 0)
        ? provaGerada.provasPorTurma
        : (provaGerada.id ? [{ provaId: provaGerada.id, turmaNome: provaGerada.titulo }] : []);

    if (provasParaPublicar.length === 0 || !provasParaPublicar.every(p => p.provaId)) {
        mostrarAlerta('mostrarAlertaGeralProva', '⚠️ Nenhuma prova válida para publicar', 'info');
        return;
    }

    const btnPublicar = document.querySelector('button[onclick="publicarProva()"]');
    const originalText = btnPublicar ? btnPublicar.innerHTML : 'Publicar';
    if (btnPublicar) {
        btnPublicar.innerHTML = `<i class="fas fa-spinner fa-spin"></i> Publicando (${provasParaPublicar.length})...`;
        btnPublicar.disabled = true;
    }

    const token = localStorage.getItem('auth_token');

    // 🔥 Persiste edições do editor avançado (se houver) em todas as turmas
    try {
        await persistirQuestoesEditadas(token, provasParaPublicar);
    } catch (err) {
        mostrarAlerta('mostrarAlertaGeralProva', `❌ Erro ao aplicar edições: ${err.message}`, 'error');
        if (btnPublicar) {
            btnPublicar.innerHTML = originalText || '<i class="fas fa-paper-plane"></i> Publicar para Turma';
            btnPublicar.disabled = false;
        }
        return;
    }

    const sucessos = [];
    const falhas = [];

    for (const p of provasParaPublicar) {
        try {
            console.log(`📤 Publicando prova ${p.provaId} (${p.turmaNome})`);

            const response = await fetch(`/api/professor/provas/${p.provaId}/publicar`, {
                method: 'POST',
                headers: {
                    'Authorization': `Bearer ${token}`,
                    'Content-Type': 'application/json'
                }
            });

            const data = await response.json();

            if (data.success) {
                sucessos.push(p);

                // Notificações (por prova/turma)
                try {
                    const rp = await fetch(`/api/provas/${p.provaId}`, {
                        headers: { 'Authorization': `Bearer ${token}` }
                    });
                    const dp = await rp.json();
                    const provaCompleta = dp.success ? dp.prova : null;

                    if (provaCompleta && provaCompleta.turmaId) {
                        const turmaRes = await fetch(`/api/turmas/${provaCompleta.turmaId}`, {
                            headers: { 'Authorization': `Bearer ${token}` }
                        });
                        const turmaData = await turmaRes.json();
                        const turma = turmaData.success ? turmaData.turma : null;

                        if (turma && turma.alunos && turma.alunos.length > 0) {
                            const configRes = await fetch('/api/admin/configuracoes', {
                                headers: { 'Authorization': `Bearer ${token}` }
                            }).catch(() => ({ json: () => ({ configuracoes: { notificacoes: { push: false } } }) }));
                            const configData = await configRes.json();
                            const pushAtivado = configData.configuracoes?.notificacoes?.push === true;

                            for (const aluno of turma.alunos) {
                                try {
                                    const alunoId = aluno._id || aluno.id;
                                    await fetch('/api/notificacoes', {
                                        method: 'POST',
                                        headers: {
                                            'Authorization': `Bearer ${token}`,
                                            'Content-Type': 'application/json'
                                        },
                                        body: JSON.stringify({
                                            usuarioId: alunoId,
                                            tipo: 'sistema',
                                            titulo: '📝 Nova Prova Publicada',
                                            mensagem: `A prova "${provaCompleta.titulo}" foi publicada na turma ${turma.nome}.`,
                                            icone: '📚',
                                            cor: '#10b981',
                                            link: `/aluno.html`,
                                            prioridade: 3,
                                            dados: {
                                                provaId: p.provaId,
                                                provaTitulo: provaCompleta.titulo,
                                                turmaId: turma._id,
                                                turmaNome: turma.nome,
                                                tipo: 'nova_prova'
                                            }
                                        })
                                    });
                                } catch (alunoError) {
                                    console.error('Erro ao notificar aluno:', alunoError);
                                }
                            }
                        }
                    }
                } catch (notifError) {
                    console.warn('Erro ao notificar alunos:', notifError);
                }
            } else {
                falhas.push({ ...p, erro: data.error || 'Erro ao publicar' });
            }
        } catch (err) {
            falhas.push({ ...p, erro: err.message });
        }
    }

    try {
        if (sucessos.length > 0) {
            mostrarAlerta('mostrarAlertaGeralProva',
                `✅ ${sucessos.length} prova(s) publicada(s)!${falhas.length ? ` • ${falhas.length} falha(s): ${falhas.map(f => f.turmaNome).join(', ')}` : ''}`,
                falhas.length ? 'warning' : 'success'
            );

            document.getElementById('formNovaProva').reset();
            document.getElementById('previewQuestoes').style.display = 'none';
            arquivosOriginaisParaRegeneracao = [];
            arquivosParaUpload = [];
            anexos = [];
            atualizarListaAnexos();
            provaGerada = null;
            window.questoesEditadasPendentes = null;

            setTimeout(() => {
                if (typeof carregarProvasProfessor === 'function') carregarProvasProfessor();
            }, 2000);
        } else {
            throw new Error(falhas.map(f => `${f.turmaNome}: ${f.erro}`).join('; ') || 'Erro ao publicar prova');
        }
    } catch (error) {
        console.error('❌ Erro ao publicar prova:', error);
        mostrarAlerta('mostrarAlertaGeralProva', `❌ Erro: ${error.message}`, 'error');
    } finally {
        if (btnPublicar) {
            btnPublicar.innerHTML = originalText || '<i class="fas fa-paper-plane"></i> Publicar para Turma';
            btnPublicar.disabled = false;
        }
    }
}

// ============================================
// REGENERAR (1 POST com turmasIds[] + deleta as antigas)
// ============================================
async function regenerarProva() {
    if (!provaGerada) {
        mostrarAlerta('mostrarAlertaGeralProva', '⚠️ Nenhuma prova para regenerar', 'info');
        return;
    }

    const periodoProva = document.getElementById('periodoProva').value;

    const questoesPreview = document.getElementById('questoesPreview');
    if (questoesPreview) {
        questoesPreview.innerHTML = `
            <div style="text-align: center; padding: 40px;">
                <i class="fas fa-spinner fa-spin" style="font-size: 2rem; color: #4f46e5; margin-bottom: 15px;"></i>
                <p style="color: #6b7280;">Regenerando prova com IA...</p>
                <p style="font-size: 0.9rem; color: #6b7280;">Por favor, aguarde enquanto criamos novas questões.</p>
            </div>
        `;
    }

    const btnPublicar = document.querySelector('button[onclick="publicarProva()"]');
    const btnRascunho = document.querySelector('button[onclick="salvarComoRascunho()"]');
    const btnRegenerar = document.querySelector('button[onclick="regenerarProva()"]');

    if (btnPublicar) btnPublicar.disabled = true;
    if (btnRascunho) btnRascunho.disabled = true;
    if (btnRegenerar) btnRegenerar.disabled = true;

    const token = localStorage.getItem('auth_token');
    const provasAntigas = (provaGerada.provasPorTurma && provaGerada.provasPorTurma.length > 0)
        ? [...provaGerada.provasPorTurma]
        : (provaGerada.id ? [{ provaId: provaGerada.id, turmaId: null }] : []);

    try {
        // Turmas: preferência para as selecionadas no form; fallback para as provas antigas
        const checkboxesTurmas = document.querySelectorAll('input[name="turmasSelecionadas"]:checked');
        let turmasSelecionadas = Array.from(checkboxesTurmas).map(cb => cb.value).filter(Boolean);

        if (turmasSelecionadas.length === 0 && provasAntigas.length > 0) {
            turmasSelecionadas = provasAntigas.map(p => p.turmaId).filter(Boolean);
        }

        if (turmasSelecionadas.length === 0) {
            throw new Error('Selecione pelo menos uma turma para regenerar');
        }

        const titulo = document.getElementById('tituloProva').value;
        const tema = document.getElementById('temaProva').value;
        const quantidadeQuestoes = document.getElementById('quantidadeQuestoes').value;
        const dificuldade = document.getElementById('dificuldade').value;
        const dataLimiteInput = document.getElementById('dataLimite').value;
        const tipoProva = document.getElementById('tipoProva').value;

        if (!tema || !titulo) throw new Error('Preencha tema e título primeiro');

        const quantidadeDiscursivas = obterQuantidadeDiscursivas(quantidadeQuestoes);
        const composicaoData = montarComposicaoQuestoes(quantidadeQuestoes, quantidadeDiscursivas);

        let dataLimiteEnviar = null;
        if (dataLimiteInput) {
            const [ano, mes, dia] = dataLimiteInput.split('-').map(Number);
            dataLimiteEnviar = new Date(ano, mes - 1, dia, 23, 59, 59, 999).toISOString();
        }

        const basePayload = {
            titulo: titulo,
            conteudo: tema,
            tipoProva: tipoProva,
            periodo: periodoProva,
            quantidadeQuestoes: parseInt(quantidadeQuestoes),
            quantidadeDiscursivas: composicaoData.quantidadeDiscursivas,
            composicao: composicaoData.composicao,
            permiteDiscursivas: composicaoData.permiteDiscursivas,
            mixQuestoes: composicaoData.mixQuestoes,
            dificuldade: dificuldade,
            dataLimite: dataLimiteEnviar,
            horarioInicio: document.getElementById('horarioInicio').value,
            horarioTermino: document.getElementById('horarioTermino').value,
            turmasIds: turmasSelecionadas   // 🔥 backend gera 1x e duplica
        };

        // Reconstrói anexos se for ENEM
        if (tipoProva === 'enem') {
            if (arquivosOriginaisBackup.length > 0) {
                arquivosParaUpload = [...arquivosOriginaisBackup];
            }
            basePayload.anexos = [];
            if (typeof processarAnexosParaEnvio === 'function' && arquivosParaUpload.length > 0) {
                try {
                    const todosAnexos = await processarAnexosParaEnvio();
                    basePayload.anexosData = JSON.stringify(todosAnexos);
                } catch (err) {
                    console.warn('Falha ao processar anexos:', err);
                }
            }
        }

        console.log('🔄 Dados para regeneração (multi-turma):', basePayload);

        const response = await fetch(`/api/turmas/${turmasSelecionadas[0]}/prova-v2`, {
            method: 'POST',
            headers: {
                'Authorization': `Bearer ${token}`,
                'Content-Type': 'application/json'
            },
            body: JSON.stringify(basePayload)
        });

        if (!response.ok) {
            const errorText = await response.text();
            throw new Error(`HTTP ${response.status}: ${errorText}`);
        }

        const data = await response.json();

        if (!data.success) {
            throw new Error(data.error || 'Erro ao regenerar prova');
        }

        // Deleta as provas antigas
        for (const p of provasAntigas) {
            if (!p.provaId) continue;
            try {
                await fetch(`/api/professor/provas/${p.provaId}`, {
                    method: 'DELETE',
                    headers: { 'Authorization': `Bearer ${token}` }
                });
                console.log(`🗑️ Prova antiga ${p.provaId} deletada`);
            } catch (err) {
                console.warn(`⚠️ Falha ao deletar prova antiga ${p.provaId}:`, err);
            }
        }

        // Atualiza provaGerada
        const provasPorTurma = normalizarRespostaProva(data);
        provaGerada = {
            titulo: titulo,
            provasPorTurma,
            turmaPreviewAtiva: 0
        };

        // Regenerar invalida edições pendentes
        window.questoesEditadasPendentes = null;

        const questoesExibir = provasPorTurma[0]?.questoes || [];
        mostrarPreviewQuestoes(questoesExibir, provasPorTurma[0]?.turmaNome);
        mostrarAlerta('mostrarAlertaGeralProva', data.mensagem || '✅ Prova regenerada com sucesso!', 'success');

    } catch (error) {
        console.error('❌ Erro ao regenerar prova:', error);

        const questoesPreview2 = document.getElementById('questoesPreview');
        if (questoesPreview2) {
            questoesPreview2.innerHTML = `
                <div style="text-align: center; padding: 40px;">
                    <i class="fas fa-exclamation-triangle" style="font-size: 2rem; color: #ef4444; margin-bottom: 15px;"></i>
                    <h3 style="color: #7f1d1d;">Erro ao regenerar prova</h3>
                    <p style="color: #6b7280;">${error.message}</p>
                    <button onclick="regenerarProva()" style="margin-top: 15px; padding: 10px 20px; background: #4f46e5; color: white; border: none; border-radius: 6px; cursor: pointer;">
                        <i class="fas fa-redo"></i> Tentar novamente
                    </button>
                </div>
            `;
        }

        mostrarAlerta('mostrarAlertaGeralProva', `❌ Erro: ${error.message}`, 'error');
    } finally {
        if (btnPublicar) { btnPublicar.disabled = false; btnPublicar.innerHTML = '<i class="fas fa-paper-plane"></i> Publicar para Turma'; }
        if (btnRascunho) { btnRascunho.disabled = false; btnRascunho.innerHTML = '<i class="fas fa-save"></i> Salvar como Rascunho'; }
        if (btnRegenerar) { btnRegenerar.disabled = false; btnRegenerar.innerHTML = '<i class="fas fa-redo"></i> Regenerar Prova'; }
    }
}

function calcularDuracao() {
    const inicio = document.getElementById('horarioInicio').value;
    const termino = document.getElementById('horarioTermino').value;

    if (!inicio || !termino) return;

    const [h1, m1] = inicio.split(':').map(Number);
    const [h2, m2] = termino.split(':').map(Number);
    const totalMinutos = (h2 * 60 + m2) - (h1 * 60 + m1);

    if (totalMinutos <= 0) {
        document.getElementById('duracaoCalculada').innerHTML = '<span style="color: #ef4444;">Horário inválido</span>';
        return null;
    }

    const horas = Math.floor(totalMinutos / 60);
    const minutos = totalMinutos % 60;

    let duracaoTexto = '';
    if (horas > 0) duracaoTexto += `${horas} hora${horas > 1 ? 's' : ''}`;
    if (minutos > 0) {
        if (horas > 0) duracaoTexto += ' e ';
        duracaoTexto += `${minutos} minuto${minutos > 1 ? 's' : ''}`;
    }

    document.getElementById('duracaoCalculada').innerHTML = `<strong>${duracaoTexto}</strong> (${totalMinutos} minutos)`;
    return totalMinutos;
}

window.publicarProva = publicarProva;
window.salvarComoRascunho = salvarComoRascunho;
window.regenerarProva = regenerarProva;
window.mostrarPreviewQuestoes = mostrarPreviewQuestoes;
window.persistirQuestoesEditadas = persistirQuestoesEditadas;

document.addEventListener('DOMContentLoaded', function () {

    const dataLimiteInput = document.getElementById('dataLimite');
    if (dataLimiteInput) {
        const hoje = new Date();
        const offset = hoje.getTimezoneOffset() * 60000;
        const localDate = new Date(hoje.getTime() - offset);
        const hojeFormatado = localDate.toISOString().split('T')[0];
        dataLimiteInput.min = hojeFormatado;
        dataLimiteInput.value = hojeFormatado;
    }

    const inicioInput = document.getElementById('horarioInicio');
    const terminoInput = document.getElementById('horarioTermino');
    if (inicioInput && terminoInput) {
        inicioInput.addEventListener('change', calcularDuracao);
        terminoInput.addEventListener('change', calcularDuracao);
        setTimeout(calcularDuracao, 500);
    }

    const inputDiscursivas = document.getElementById('quantidadeDiscursivas');
    const inputTotal = document.getElementById('quantidadeQuestoes');
    if (inputDiscursivas && inputTotal) {
        inputDiscursivas.addEventListener('change', () => obterQuantidadeDiscursivas(inputTotal.value));
        inputTotal.addEventListener('change', () => obterQuantidadeDiscursivas(inputTotal.value));
    }

    setTimeout(() => {
        const secaoAnexos = document.getElementById('secaoAnexos');
        if (secaoAnexos) {
            secaoAnexos.querySelectorAll('.anexo-tab').forEach(tab => {
                tab.type = 'button';
                const onclick = tab.getAttribute('onclick');
                if (onclick) {
                    tab.onclick = null;
                    tab.addEventListener('click', function (e) {
                        e.preventDefault();
                        e.stopPropagation();
                        const match = onclick.match(/mostrarTabAnexo\('([^']+)'\)/);
                        if (match && typeof mostrarTabAnexo === 'function') {
                            mostrarTabAnexo(match[1]);
                        }
                    });
                }
            });

            secaoAnexos.querySelectorAll('button').forEach(btn => {
                if (!btn.closest('.anexo-tab')) {
                    btn.type = 'button';
                    btn.addEventListener('click', function (e) {
                        e.stopPropagation();
                        if (btn.closest('form')) e.preventDefault();
                    });
                }
            });

            const btnLimpar = secaoAnexos.querySelector('button[onclick*="limparTodosAnexos"]');
            if (btnLimpar) {
                btnLimpar.type = 'button';
                const limparOnclick = btnLimpar.getAttribute('onclick');
                if (limparOnclick) {
                    btnLimpar.onclick = null;
                    btnLimpar.addEventListener('click', function (e) {
                        e.preventDefault();
                        e.stopPropagation();
                        if (typeof limparTodosAnexos === 'function') limparTodosAnexos();
                    });
                }
            }

            const btnAdicionarTexto = secaoAnexos.querySelector('button[onclick*="adicionarTexto"]');
            if (btnAdicionarTexto) {
                btnAdicionarTexto.type = 'button';
                btnAdicionarTexto.addEventListener('click', function (e) {
                    e.stopPropagation();
                    e.preventDefault();
                });
            }

            const btnAdicionarLink = secaoAnexos.querySelector('button[onclick*="adicionarLink"]');
            if (btnAdicionarLink) {
                btnAdicionarLink.type = 'button';
                btnAdicionarLink.addEventListener('click', function (e) {
                    e.stopPropagation();
                    e.preventDefault();
                });
            }
        }
    }, 200);

    const formNovaProva = document.getElementById('formNovaProva');

    if (formNovaProva) {
        formNovaProva.addEventListener('submit', async function (e) {
            e.preventDefault();

            const tema = document.getElementById('temaProva').value.trim();
            const titulo = document.getElementById('tituloProva').value.trim();
            const checkboxesTurmas = document.querySelectorAll('input[name="turmasSelecionadas"]:checked');
            const turmasSelecionadas = Array.from(checkboxesTurmas).map(cb => cb.value).filter(Boolean);

            if (turmasSelecionadas.length === 0) {
                mostrarAlerta('mostrarAlertaGeralProva', '⚠️ Selecione pelo menos uma turma', 'info');
                return;
            }

            const periodoProva = document.getElementById('periodoProva').value;

            if (!tema) {
                mostrarAlerta('mostrarAlertaGeralProva', '⚠️ Digite o tema da prova', 'info');
                document.getElementById('temaProva').focus();
                return;
            }
            if (!titulo) {
                mostrarAlerta('mostrarAlertaGeralProva', '⚠️ Digite o título da prova', 'info');
                document.getElementById('tituloProva').focus();
                return;
            }
            if (!periodoProva) {
                mostrarAlerta('mostrarAlertaGeralProva', '⚠️ Selecione o período letivo', 'info');
                document.getElementById('periodoProva').focus();
                return;
            }

            // Valida se ao menos uma turma existe e tem alunos
            const turmasValidas = turmasSelecionadas.filter(turmaId => {
                const t = (typeof turmasProfessor !== 'undefined')
                    ? turmasProfessor.find(x => x.id === turmaId)
                    : null;
                return t && t.totalAlunos > 0;
            });

            if (turmasValidas.length === 0) {
                mostrarAlerta('mostrarAlertaGeralProva', '⚠️ Nenhuma das turmas selecionadas tem alunos. Adicione alunos primeiro.', 'warning');
                return;
            }

            let dataLimiteEnviar = null;
            const dataLimiteInput = document.getElementById('dataLimite').value;
            if (dataLimiteInput) {
                const [ano, mes, dia] = dataLimiteInput.split('-').map(Number);
                dataLimiteEnviar = new Date(ano, mes - 1, dia, 23, 59, 59, 999).toISOString();
            }

            const btn = document.getElementById('btnGerarProva');
            const originalText = btn.innerHTML;
            btn.innerHTML = `<i class="fas fa-spinner fa-spin"></i> Gerando prova para ${turmasValidas.length} turma(s)...`;
            btn.disabled = true;

            const token = localStorage.getItem('auth_token');
            if (!token) {
                mostrarAlerta('mostrarAlertaGeralProva', '❌ Sessão expirada. Faça login novamente.', 'error');
                window.location.href = 'login.html';
                btn.innerHTML = originalText;
                btn.disabled = false;
                return;
            }

            const tipoProva = document.getElementById('tipoProva').value;
            const quantidadeQuestoes = parseInt(document.getElementById('quantidadeQuestoes').value);

            const quantidadeDiscursivas = obterQuantidadeDiscursivas(quantidadeQuestoes);
            const composicaoData = montarComposicaoQuestoes(quantidadeQuestoes, quantidadeDiscursivas);

            const basePayload = {
                titulo: titulo,
                conteudo: tema,
                tipoProva: tipoProva,
                periodo: periodoProva,
                quantidadeQuestoes: quantidadeQuestoes,
                quantidadeDiscursivas: composicaoData.quantidadeDiscursivas,
                composicao: composicaoData.composicao,
                permiteDiscursivas: composicaoData.permiteDiscursivas,
                mixQuestoes: composicaoData.mixQuestoes,
                dificuldade: document.getElementById('dificuldade').value,
                dataLimite: dataLimiteEnviar,
                horarioInicio: document.getElementById('horarioInicio').value,
                horarioTermino: document.getElementById('horarioTermino').value,
                anexos: tipoProva === 'enem' ? anexos : [],
                turmasIds: turmasValidas   // 🔥 1 requisição → N provas no banco
            };

            if (tipoProva === 'adaptada') {
                Object.assign(basePayload, {
                    adaptada: true,
                    alternativas: 3,
                    formato: 'acessibilidade',
                    recursosAcessibilidade: ['fonte_ampliada', 'alto_contraste', 'leitor_tela', 'tempo_adicional'],
                    publicoAlvo: 'alunos_acessibilidade'
                });
            }

            console.log(`📤 Preparando envio (1 POST) para ${turmasValidas.length} turma(s):`, turmasValidas, basePayload);

            try {
                let response;

                if (tipoProva === 'enem') {
                    arquivosOriginaisBackup = [...arquivosParaUpload];
                    const todosAnexos = (typeof processarAnexosParaEnvio === 'function')
                        ? await processarAnexosParaEnvio()
                        : [];

                    const formDataObj = new FormData();
                    formDataObj.append('titulo', basePayload.titulo);
                    formDataObj.append('conteudo', basePayload.conteudo);
                    formDataObj.append('tipoProva', basePayload.tipoProva);
                    formDataObj.append('periodo', basePayload.periodo);
                    formDataObj.append('quantidadeQuestoes', basePayload.quantidadeQuestoes);
                    formDataObj.append('quantidadeDiscursivas', basePayload.quantidadeDiscursivas);
                    formDataObj.append('composicao', basePayload.composicao);
                    formDataObj.append('permiteDiscursivas', String(basePayload.permiteDiscursivas));
                    formDataObj.append('mixQuestoes', JSON.stringify(basePayload.mixQuestoes));
                    formDataObj.append('dificuldade', basePayload.dificuldade);
                    formDataObj.append('dataLimite', basePayload.dataLimite || '');
                    formDataObj.append('horarioInicio', basePayload.horarioInicio);
                    formDataObj.append('horarioTermino', basePayload.horarioTermino);
                    formDataObj.append('anexosData', JSON.stringify(todosAnexos.length > 0 ? todosAnexos : []));
                    formDataObj.append('turmasIds', JSON.stringify(turmasValidas));   // 🔥

                    response = await fetch(`/api/turmas/${turmasValidas[0]}/prova-v2`, {
                        method: 'POST',
                        headers: { 'Authorization': `Bearer ${token}` },
                        body: formDataObj
                    });
                } else {
                    response = await fetch(`/api/turmas/${turmasValidas[0]}/prova-v2`, {
                        method: 'POST',
                        headers: {
                            'Authorization': `Bearer ${token}`,
                            'Content-Type': 'application/json'
                        },
                        body: JSON.stringify(basePayload)
                    });
                }

                if (!response.ok) {
                    const errorText = await response.text();
                    throw new Error(`HTTP ${response.status}: ${errorText}`);
                }

                const data = await response.json();
                console.log('✅ Resposta do servidor:', data);

                if (data.success) {
                    const provasPorTurma = normalizarRespostaProva(data);

                    if (provasPorTurma.length === 0) {
                        throw new Error('Backend não retornou nenhuma prova');
                    }

                    provaGerada = {
                        titulo: titulo,
                        provasPorTurma,
                        turmaPreviewAtiva: 0
                    };

                    // Nova prova gerada → limpa edições pendentes anteriores
                    window.questoesEditadasPendentes = null;

                    const questoesExibir = provasPorTurma[0].questoes;
                    mostrarPreviewQuestoes(questoesExibir, provasPorTurma[0].turmaNome);

                    mostrarAlerta('mostrarAlertaGeralProva',
                        data.mensagem || `✅ ${provasPorTurma.length} prova(s) gerada(s) com sucesso!`,
                        'success'
                    );

                    anexos = [];
                    atualizarListaAnexos();
                } else {
                    throw new Error(data.error || 'Erro ao criar prova');
                }
            } catch (error) {
                console.error('❌ Erro ao gerar prova:', error);
                mostrarAlerta('mostrarAlertaGeralProva', `❌ Erro: ${error.message}`, 'error');
            } finally {
                btn.innerHTML = originalText;
                btn.disabled = false;
            }
        });
    }

    const temaInput = document.getElementById('temaProva');
    const tituloInput = document.getElementById('tituloProva');
    if (temaInput && tituloInput) {
        temaInput.addEventListener('input', function () {
            if (this.value.trim().length > 0 && (!tituloInput.value || tituloInput.value.startsWith('Prova: '))) {
                const tema = this.value.trim();
                tituloInput.value = tema.length > 50 ? `Prova: ${tema.substring(0, 50)}...` : `Prova: ${tema}`;
            }
        });
    }
});