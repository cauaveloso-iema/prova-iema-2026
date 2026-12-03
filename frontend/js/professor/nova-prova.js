// frontend/js/professor/nova-prova.js
// Versão alinhada com o backend (composicao + mixQuestoes + quantidadeDiscursivas)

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

// 🆕 Lê e valida a quantidade de discursivas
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

// 🆕 Monta composicao + mixQuestoes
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

async function gerarProvaComIA(dadosProva) {
    try {
        const token = localStorage.getItem('auth_token');
        console.log('🤖 Enviando dados para gerar prova:', dadosProva);

        let response;

        if (dadosProva.tipoProva === 'enem' && dadosProva.anexos && dadosProva.anexos.length > 0) {
            const formDataObj = new FormData();
            for (const key in dadosProva) {
                if (key === 'anexos' || key === 'turmaId' || key === 'mixQuestoes') continue;
                const valor = dadosProva[key];
                if (valor === null || valor === undefined) continue;
                formDataObj.append(key, typeof valor === 'object' ? JSON.stringify(valor) : String(valor));
            }
            formDataObj.append('mixQuestoes', JSON.stringify(dadosProva.mixQuestoes || null));
            formDataObj.append('anexosData', JSON.stringify(dadosProva.anexos));

            response = await fetch(`/api/turmas/${dadosProva.turmaId}/prova-v2`, {
                method: 'POST',
                headers: { 'Authorization': `Bearer ${token}` },
                body: formDataObj
            });
        } else {
            response = await fetch(`/api/turmas/${dadosProva.turmaId}/prova-v2`, {
                method: 'POST',
                headers: {
                    'Authorization': `Bearer ${token}`,
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify(dadosProva)
            });
        }

        if (!response.ok) {
            const errorText = await response.text();
            throw new Error(`Erro HTTP ${response.status}: ${errorText}`);
        }

        const data = await response.json();
        if (data.success) {
            return { success: true, data: data, mensagem: data.mensagem || '✅ Prova gerada com sucesso!' };
        } else {
            throw new Error(data.error || 'Erro desconhecido');
        }
    } catch (error) {
        console.error('❌ Erro ao gerar prova:', error);
        return { success: false, error: '❌ Erro ao gerar prova: ' + error.message };
    }
}

function mostrarPreviewQuestoes(questoes) {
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

    // 🔥 REMOVIDO O HTML DE BOTÕES DAQUI! Agora ele usa os botões do index.html.
    questoesContainer.innerHTML = `
        <div style="margin-bottom: 20px;">
            <h3 style="color: #4b5563; margin-bottom: 20px; display: flex; align-items: center; gap: 10px;">
                <i class="fas fa-check-circle" style="color: #10b981;"></i>
                Questões Geradas
                <span style="font-size: 0.9rem; background: #e5e7eb; padding: 2px 10px; border-radius: 12px; color: #6b7280;">
                    ${questoes.length} questões
                </span>
            </h3>
            <p style="color: #6b7280; font-size: 0.9rem; margin-bottom: 20px;">
                A prova foi gerada com sucesso! Revise as questões abaixo e escolha como deseja salvá-la.
            </p>
        </div>
        ${questoesHTML}
    `;

    previewContainer.style.display = 'block';
}

// ============================================
// 🔥 SALVAR COMO RASCUNHO
// ============================================
async function salvarComoRascunho() {
    if (!provaGerada || !provaGerada.id) {
        mostrarAlerta('mostrarAlertaGeralProva', '⚠️ Nenhuma prova válida para salvar', 'info');
        return;
    }

    try {
        const token = localStorage.getItem('auth_token');
        
        // Busca o botão no HTML
        const btnRascunho = document.querySelector('button[onclick="salvarComoRascunho()"]');
        const btnPublicar = document.querySelector('button[onclick="publicarProva()"]');
        
        if (btnRascunho) { btnRascunho.disabled = true; btnRascunho.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Salvando...'; }
        if (btnPublicar) btnPublicar.disabled = true;

        // Chama a rota PUT para apenas atualizar o status como Rascunho (publicada = false)
        const response = await fetch(`/api/provas/${provaGerada.id}`, {
            method: 'PUT',
            headers: {
                'Authorization': `Bearer ${token}`,
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({ publicada: false, cancelada: false })
        });

        const data = await response.json();

        if (data.success) {
            mostrarAlerta('mostrarAlertaGeralProva', '✅ Prova salva como Rascunho! Você pode acessá-la depois em "Minhas Provas".', 'success');
            
            document.getElementById('formNovaProva').reset();
            document.getElementById('previewQuestoes').style.display = 'none';
            arquivosOriginaisParaRegeneracao = [];
            arquivosParaUpload = [];
            anexos = [];
            atualizarListaAnexos();
            provaGerada = null;

            setTimeout(() => {
                if (typeof carregarProvasProfessor === 'function') {
                    carregarProvasProfessor();
                }
                if (typeof mostrarTab === 'function') {
                    mostrarTab('minhas-provas');
                }
            }, 1500);
        } else {
            throw new Error(data.error || 'Erro ao salvar rascunho');
        }
    } catch (error) {
        console.error('❌ Erro ao salvar rascunho:', error);
        mostrarAlerta('mostrarAlertaGeralProva', `❌ Erro: ${error.message}`, 'error');
    } finally {
        const btnRascunho = document.querySelector('button[onclick="salvarComoRascunho()"]');
        const btnPublicar = document.querySelector('button[onclick="publicarProva()"]');
        if (btnRascunho) { btnRascunho.disabled = false; btnRascunho.innerHTML = '<i class="fas fa-save"></i> Salvar como Rascunho'; }
        if (btnPublicar) btnPublicar.disabled = false;
    }
}

async function publicarProva() {
    if (!provaGerada || !provaGerada.id) {
        mostrarAlerta('mostrarAlertaGeralProva', '⚠️ Nenhuma prova válida para publicar', 'info');
        return;
    }

    try {
        const token = localStorage.getItem('auth_token');

        const btnPublicar = document.querySelector('button[onclick="publicarProva()"]');
        const originalText = btnPublicar ? btnPublicar.innerHTML : 'Publicar';
        if (btnPublicar) {
            btnPublicar.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Publicando...';
            btnPublicar.disabled = true;
        }

        console.log('📤 Publicando prova ID:', provaGerada.id);

        const responseProva = await fetch(`/api/provas/${provaGerada.id}`, {
            headers: { 'Authorization': `Bearer ${token}` }
        });

        const dataProva = await responseProva.json();
        const provaCompleta = dataProva.success ? dataProva.prova : null;

        const response = await fetch(`/api/professor/provas/${provaGerada.id}/publicar`, {
            method: 'POST',
            headers: {
                'Authorization': `Bearer ${token}`,
                'Content-Type': 'application/json'
            }
        });

        const data = await response.json();

        if (data.success) {
            mostrarAlerta('mostrarAlertaGeralProva', '✅ Prova publicada com sucesso! Agora está visível para os alunos.', 'success');

            if (provaCompleta && provaCompleta.turmaId) {
                try {
                    const turmaRes = await fetch(`/api/turmas/${provaCompleta.turmaId}`, {
                        headers: { 'Authorization': `Bearer ${token}` }
                    });

                    const turmaData = await turmaRes.json();
                    const turma = turmaData.success ? turmaData.turma : null;

                    if (turma && turma.alunos && turma.alunos.length > 0) {
                        const alunos = turma.alunos;
                        console.log(`📢 Notificando ${alunos.length} alunos sobre nova prova...`);

                        const configRes = await fetch('/api/admin/configuracoes', {
                            headers: { 'Authorization': `Bearer ${token}` }
                        }).catch(() => ({ json: () => ({ configuracoes: { notificacoes: { push: false } } }) }));

                        const configData = await configRes.json();
                        const pushAtivado = configData.configuracoes?.notificacoes?.push === true;

                        let notificacoesEnviadas = 0;

                        for (const aluno of alunos) {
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
                                        mensagem: `A prova "${provaGerada.titulo}" foi publicada na turma ${turma.nome}.`,
                                        icone: '📚',
                                        cor: '#10b981',
                                        link: `/aluno.html`,
                                        prioridade: 3,
                                        dados: { provaId: provaGerada.id, provaTitulo: provaGerada.titulo, turmaId: turma._id, turmaNome: turma.nome, tipo: 'nova_prova' }
                                    })
                                });

                                if (pushAtivado && typeof enviarPushParaUsuario === 'function') {
                                    await enviarPushParaUsuario(alunoId, '📝 Nova Prova', `Prova "${provaGerada.titulo}" publicada em ${turma.nome}`, { tipo: 'nova_prova', provaId: provaGerada.id, provaTitulo: provaGerada.titulo });
                                }

                                notificacoesEnviadas++;
                            } catch (alunoError) {
                                console.error(`Erro ao notificar aluno:`, alunoError);
                            }
                        }
                        console.log(`✅ ${notificacoesEnviadas} alunos notificados sobre nova prova`);
                        mostrarAlerta('mostrarAlertaGeralProva', `📢 ${notificacoesEnviadas} alunos notificados!`, 'info');
                    }
                } catch (notifError) {
                    console.error('❌ Erro ao notificar alunos:', notifError);
                }
            }

            document.getElementById('formNovaProva').reset();
            document.getElementById('previewQuestoes').style.display = 'none';
            arquivosOriginaisParaRegeneracao = [];
            arquivosParaUpload = [];
            anexos = [];
            atualizarListaAnexos();
            provaGerada = null;

            setTimeout(() => {
                if (typeof carregarProvasProfessor === 'function') {
                    carregarProvasProfessor();
                }
            }, 2000);

        } else {
            throw new Error(data.error || 'Erro ao publicar prova');
        }

    } catch (error) {
        console.error('❌ Erro ao publicar prova:', error);
        mostrarAlerta('mostrarAlertaGeralProva', `❌ Erro: ${error.message}`, 'error');
    } finally {
        const btnPublicar = document.querySelector('button[onclick="publicarProva()"]');
        if (btnPublicar) {
            btnPublicar.innerHTML = '<i class="fas fa-paper-plane"></i> Publicar para Turma';
            btnPublicar.disabled = false;
        }
    }
}

async function regenerarProva() {
    if (!provaGerada) {
        mostrarAlerta('mostrarAlertaGeralProva', '⚠️ Nenhuma prova para regenerar', 'info');
        return;
    }

    const idAntigo = provaGerada.id;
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

    try {
        const checkboxesTurmas = document.querySelectorAll('input[name="turmasSelecionadas"]:checked');
        const turmasSelecionadas = Array.from(checkboxesTurmas).map(cb => cb.value);

        if (turmasSelecionadas.length === 0) {
            mostrarAlerta('mostrarAlertaGeralProva', '⚠️ Selecione pelo menos uma turma', 'info');
            return;
        }
        const titulo = document.getElementById('tituloProva').value;
        const tema = document.getElementById('temaProva').value;
        const quantidadeQuestoes = document.getElementById('quantidadeQuestoes').value;
        const dificuldade = document.getElementById('dificuldade').value;
        const dataLimiteInput = document.getElementById('dataLimite').value;
        const tipoProva = document.getElementById('tipoProva').value;

        if (!turmaId) throw new Error('Selecione uma turma primeiro');

        const quantidadeDiscursivas = obterQuantidadeDiscursivas(quantidadeQuestoes);
        const composicaoData = montarComposicaoQuestoes(quantidadeQuestoes, quantidadeDiscursivas);

        let dataLimiteEnviar = null;
        if (dataLimiteInput) {
            const partes = dataLimiteInput.split('-');
            const ano = parseInt(partes[0]);
            const mes = parseInt(partes[1]) - 1;
            const dia = parseInt(partes[2]);
            const dataLimiteFimDia = new Date(ano, mes, dia, 23, 59, 59, 999);
            dataLimiteEnviar = dataLimiteFimDia.toISOString();
        }

        const dadosProva = {
            turmaId: turmaId,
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
            anexos: tipoProva === 'enem' ? [] : []
        };

        console.log('🔄 Dados para regeneração:', dadosProva);

        const token = localStorage.getItem('auth_token');
        let response;

        if (tipoProva === 'enem') {
            let arquivosParaProcessar = [];
            let todosAnexos = [];

            if (arquivosOriginaisBackup.length > 0) {
                arquivosParaProcessar = [...arquivosOriginaisBackup];
            } else if (arquivosParaUpload.length > 0) {
                arquivosParaProcessar = [...arquivosParaUpload];
            }

            if (arquivosParaProcessar.length > 0) {
                const arquivosAtuaisBackup = [...arquivosParaUpload];
                const anexosAtuaisBackup = [...anexos];
                arquivosParaUpload = [...arquivosParaProcessar];
                anexos = [];
                try {
                    todosAnexos = await processarAnexosParaEnvio();
                } catch (error) {
                    console.error('❌ Erro ao processar arquivos para regeneração:', error);
                } finally {
                    arquivosParaUpload = [...arquivosAtuaisBackup];
                    anexos = [...anexosAtuaisBackup];
                }
            }

            if (todosAnexos.length === 0 && idAntigo) {
                try {
                    const responseProva = await fetch(`/api/provas/${idAntigo}`, { headers: { 'Authorization': `Bearer ${token}` } });
                    if (responseProva.ok) {
                        const dataProva = await responseProva.json();
                        if (dataProva.success && dataProva.prova && dataProva.prova.anexos) todosAnexos = dataProva.prova.anexos;
                    }
                } catch (error) { console.warn('⚠️ Não foi possível recuperar anexos:', error.message); }
            }

            const formDataObj = new FormData();
            formDataObj.append('titulo', dadosProva.titulo);
            formDataObj.append('conteudo', dadosProva.conteudo);
            formDataObj.append('tipoProva', dadosProva.tipoProva);
            formDataObj.append('quantidadeQuestoes', dadosProva.quantidadeQuestoes);
            formDataObj.append('quantidadeDiscursivas', dadosProva.quantidadeDiscursivas);
            formDataObj.append('composicao', dadosProva.composicao);
            formDataObj.append('permiteDiscursivas', String(dadosProva.permiteDiscursivas));
            formDataObj.append('mixQuestoes', JSON.stringify(dadosProva.mixQuestoes));
            formDataObj.append('dificuldade', dadosProva.dificuldade);
            formDataObj.append('dataLimite', dadosProva.dataLimite || '');
            formDataObj.append('horarioInicio', dadosProva.horarioInicio);
            formDataObj.append('horarioTermino', dadosProva.horarioTermino);
            formDataObj.append('anexos', JSON.stringify(todosAnexos.length > 0 ? todosAnexos : []));
            arquivosParaProcessar.forEach(file => formDataObj.append('arquivos', file));

            response = await fetch(`/api/turmas/${turmaId}/prova-v2`, {
                method: 'POST',
                headers: { 'Authorization': `Bearer ${token}` },
                body: formDataObj
            });
        } else {
            response = await fetch(`/api/turmas/${turmaId}/prova-v2`, {
                method: 'POST',
                headers: {
                    'Authorization': `Bearer ${token}`,
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify(dadosProva)
            });
        }

        if (!response.ok) {
            const errorText = await response.text();
            throw new Error(`Erro HTTP ${response.status}: ${errorText}`);
        }

        const data = await response.json();

        if (data.success) {
            if (idAntigo) {
                try {
                    console.log(`🗑️ Deletando prova antiga (ID: ${idAntigo})...`);
                    await fetch(`/api/professor/provas/${idAntigo}`, {
                        method: 'DELETE',
                        headers: { 'Authorization': `Bearer ${token}` }
                    });
                } catch (err) {
                    console.warn('⚠️ Não foi possível deletar a prova antiga, mas a nova foi gerada.', err);
                }
            }

            provaGerada = {
                id: data.provaId || data.prova?.id,
                titulo: data.prova?.titulo || titulo,
                ...data.prova,
                questoes: data.questoes || []
            };

            if (data.questoes && data.questoes.length > 0) {
                mostrarPreviewQuestoes(data.questoes);
            } else if (provaGerada.questoes && provaGerada.questoes.length > 0) {
                mostrarPreviewQuestoes(provaGerada.questoes);
            }

            mostrarAlerta('mostrarAlertaGeralProva', '✅ Prova regenerada com sucesso!', 'success');
        } else {
            throw new Error(data.error || 'Erro ao regenerar prova');
        }

    } catch (error) {
        console.error('❌ Erro ao regenerar prova:', error);

        const questoesPreview = document.getElementById('questoesPreview');
        if (questoesPreview) {
            questoesPreview.innerHTML = `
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
        const btnPublicar = document.querySelector('button[onclick="publicarProva()"]');
        const btnRascunho = document.querySelector('button[onclick="salvarComoRascunho()"]');
        const btnRegenerar = document.querySelector('button[onclick="regenerarProva()"]');
        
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

document.addEventListener('DOMContentLoaded', function() {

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
                    tab.addEventListener('click', function(e) {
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
                    btn.addEventListener('click', function(e) {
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
                    btnLimpar.addEventListener('click', function(e) {
                        e.preventDefault();
                        e.stopPropagation();
                        if (typeof limparTodosAnexos === 'function') limparTodosAnexos();
                    });
                }
            }

            const btnAdicionarTexto = secaoAnexos.querySelector('button[onclick*="adicionarTexto"]');
            if (btnAdicionarTexto) {
                btnAdicionarTexto.type = 'button';
                btnAdicionarTexto.addEventListener('click', function(e) {
                    e.stopPropagation();
                    e.preventDefault();
                });
            }

            const btnAdicionarLink = secaoAnexos.querySelector('button[onclick*="adicionarLink"]');
            if (btnAdicionarLink) {
                btnAdicionarLink.type = 'button';
                btnAdicionarLink.addEventListener('click', function(e) {
                    e.stopPropagation();
                    e.preventDefault();
                });
            }
        }
    }, 200);

    const formNovaProva = document.getElementById('formNovaProva');

    if (formNovaProva) {
        formNovaProva.addEventListener('submit', async function(e) {
            e.preventDefault();

            const tema = document.getElementById('temaProva').value.trim();
            const titulo = document.getElementById('tituloProva').value.trim();
            const checkboxesTurmas = document.querySelectorAll('input[name="turmasSelecionadas"]:checked');
            const turmasSelecionadas = Array.from(checkboxesTurmas).map(cb => cb.value);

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
            if (!turmaId) {
                mostrarAlerta('mostrarAlertaGeralProva', '⚠️ Selecione uma turma', 'info');
                document.getElementById('turmaProva').focus();
                return;
            }
            if (!periodoProva) {
                mostrarAlerta('mostrarAlertaGeralProva', '⚠️ Selecione o período letivo', 'info');
                document.getElementById('periodoProva').focus();
                return;
            }

            const turmaSelecionada = turmasProfessor.find(t => t.id === turmaId);
            if (!turmaSelecionada) {
                mostrarAlerta('mostrarAlertaGeralProva', '⚠️ Turma selecionada não encontrada', 'error');
                return;
            }
            if (turmaSelecionada.totalAlunos === 0) {
                mostrarAlerta('mostrarAlertaGeralProva', '⚠️ Esta turma não tem alunos. Adicione alunos primeiro.', 'warning');
                return;
            }

            let dataLimiteEnviar = null;
            const dataLimiteInput = document.getElementById('dataLimite').value;
            if (dataLimiteInput) {
                const partes = dataLimiteInput.split('-');
                const ano = parseInt(partes[0]);
                const mes = parseInt(partes[1]) - 1;
                const dia = parseInt(partes[2]);
                const dataLimiteFimDia = new Date(ano, mes, dia, 23, 59, 59, 999);
                dataLimiteEnviar = dataLimiteFimDia.toISOString();
            }

            const btn = document.getElementById('btnGerarProva');
            const originalText = btn.innerHTML;
            btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Gerando prova com IA...';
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

            const dadosProva = {
                turmaId: turmaId,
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
                anexos: tipoProva === 'enem' ? anexos : []
            };

            if (tipoProva === 'adaptada') {
                dadosProva.adaptada = true;
                dadosProva.alternativas = 3;
                dadosProva.formato = 'acessibilidade';
                dadosProva.recursosAcessibilidade = ['fonte_ampliada', 'alto_contraste', 'leitor_tela', 'tempo_adicional'];
                dadosProva.publicoAlvo = 'alunos_acessibilidade';
            }

            console.log('📤 Preparando envio da prova:', dadosProva);

            try {
                let response;

                if (tipoProva === 'enem') {
                    arquivosOriginaisBackup = [...arquivosParaUpload];
                    const todosAnexos = await processarAnexosParaEnvio();

                    const formDataObj = new FormData();
                    formDataObj.append('titulo', dadosProva.titulo);
                    formDataObj.append('conteudo', dadosProva.conteudo);
                    formDataObj.append('tipoProva', dadosProva.tipoProva);
                    formDataObj.append('periodo', dadosProva.periodo);
                    formDataObj.append('quantidadeQuestoes', dadosProva.quantidadeQuestoes);
                    formDataObj.append('quantidadeDiscursivas', dadosProva.quantidadeDiscursivas);
                    formDataObj.append('composicao', dadosProva.composicao);
                    formDataObj.append('permiteDiscursivas', String(dadosProva.permiteDiscursivas));
                    formDataObj.append('mixQuestoes', JSON.stringify(dadosProva.mixQuestoes));
                    formDataObj.append('dificuldade', dadosProva.dificuldade);
                    formDataObj.append('dataLimite', dadosProva.dataLimite || '');
                    formDataObj.append('horarioInicio', dadosProva.horarioInicio);
                    formDataObj.append('horarioTermino', dadosProva.horarioTermino);
                    formDataObj.append('anexosData', JSON.stringify(todosAnexos.length > 0 ? todosAnexos : []));

                    response = await fetch(`/api/turmas/${turmaId}/prova-v2`, {
                        method: 'POST',
                        headers: { 'Authorization': `Bearer ${token}` },
                        body: formDataObj
                    });
                } else {
                    response = await fetch(`/api/turmas/${turmaId}/prova-v2`, {
                        method: 'POST',
                        headers: {
                            'Authorization': `Bearer ${token}`,
                            'Content-Type': 'application/json'
                        },
                        body: JSON.stringify(dadosProva)
                    });
                }

                if (!response.ok) {
                    const errorText = await response.text();
                    throw new Error(`Erro HTTP ${response.status}: ${errorText}`);
                }

                const data = await response.json();
                console.log('✅ Resposta do servidor:', data);

                if (data.success) {
                    mostrarAlerta('mostrarAlertaGeralProva', data.mensagem || '✅ Prova criada com sucesso!', 'success');

                    provaGerada = { ...data.prova, questoes: data.questoes || [] };

                    if (data.questoes && data.questoes.length > 0) {
                        mostrarPreviewQuestoes(data.questoes);
                    } else if (provaGerada.questoes && provaGerada.questoes.length > 0) {
                        mostrarPreviewQuestoes(provaGerada.questoes);
                    }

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
        temaInput.addEventListener('input', function() {
            if (this.value.trim().length > 0 && (!tituloInput.value || tituloInput.value.startsWith('Prova: '))) {
                const tema = this.value.trim();
                tituloInput.value = tema.length > 50 ? `Prova: ${tema.substring(0, 50)}...` : `Prova: ${tema}`;
            }
        });
    }
});