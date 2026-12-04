// frontend/js/professor/provas-edicao.js
// (com suporte a discursivas, valor/peso, troca de questões e status)

// ============================================
// HELPERS
// ============================================
function _peStripHtml(html) {
    if (!html) return '';
    return String(html).replace(/<[^>]*>/g, '').replace(/&nbsp;/g, ' ').trim();
}

function _peIsDiscursiva(q) {
    return q && q.tipo === 'discursiva';
}

// Estado local do modal de edição (para re-renderizar questões ao adicionar/remover)
let _peEdicaoState = {
    provaId: null,
    prova: null,
    questoes: [],
    dataLimiteStr: '',
    horarioInicio: '08:00',
    horarioTermino: '09:30'
};

// Recalcula os números das questões e o contador
function _peAtualizarContadores() {
    const container = document.getElementById('questoes-edit-container');
    if (!container) return;
    const cards = container.querySelectorAll('.questao-edicao');
    cards.forEach((card, idx) => {
        const badge = card.querySelector('.pe-numero-badge');
        if (badge) badge.textContent = idx + 1;
        const titulo = card.querySelector('.pe-titulo-questao');
        if (titulo) titulo.textContent = `Questão ${idx + 1}`;
    });
    const hidden = document.getElementById('questoes-count');
    if (hidden) hidden.value = cards.length;
    const h4 = document.getElementById('questoes-titulo');
    if (h4) {
        const total = cards.length;
        const totalDisc = Array.from(cards).filter(c => c.dataset.tipo === 'discursiva').length;
        const totalMC = total - totalDisc;
        h4.innerHTML = `
            Questões (${total})
            ${totalDisc > 0 ? `
                <span style="font-size: 0.85rem; font-weight: normal; color: #92400e; background: #fef3c7; padding: 3px 10px; border-radius: 12px; margin-left: 10px;">
                    ${totalMC} MC · ${totalDisc} discursiva${totalDisc > 1 ? 's' : ''}
                </span>
            ` : ''}
        `;
    }
}

// ============================================
// VISUALIZAR PROVA
// ============================================
window.visualizarProva = async function(provaId) {
    try {
        const token = localStorage.getItem('auth_token');

        const modalContent = `
            <div class="modal-header">
                <h3><i class="fas fa-eye"></i> Visualizar Prova</h3>
                <button class="modal-close" onclick="fecharModal('modalVisualizarProva')">&times;</button>
            </div>
            <div style="padding: 20px; text-align: center;">
                <i class="fas fa-spinner fa-spin" style="font-size: 2rem; color: #4f46e5;"></i>
                <p>Carregando detalhes da prova...</p>
            </div>
        `;

        let modal = document.getElementById('modalVisualizarProva');
        if (!modal) {
            modal = document.createElement('div');
            modal.className = 'modal';
            modal.id = 'modalVisualizarProva';
            modal.innerHTML = `
                <div class="modal-content" style="max-width: 800px; max-height: 80vh; overflow-y: auto;">
                    ${modalContent}
                </div>
            `;
            document.body.appendChild(modal);
        } else {
            modal.querySelector('.modal-content').innerHTML = modalContent;
        }

        modal.style.display = 'flex';

        const response = await fetch(`/api/provas/${provaId}`, {
            headers: { 'Authorization': `Bearer ${token}` }
        });

        if (!response.ok) {
            throw new Error(`Erro ${response.status}: Não foi possível carregar a prova`);
        }

        const data = await response.json();

        if (data.success) {
            const prova = data.prova;
            const questoes = data.questoes || [];

            let duracaoTexto = 'Não definida';
            let duracaoMinutos = 0;

            if (prova.duracao) {
                duracaoTexto = prova.duracao;
                duracaoMinutos = parseInt(prova.duracao) || 0;
            } else if (prova.duracaoMinutos) {
                duracaoMinutos = prova.duracaoMinutos;
                if (duracaoMinutos >= 60) {
                    const horas = Math.floor(duracaoMinutos / 60);
                    const minutos = duracaoMinutos % 60;
                    duracaoTexto = minutos > 0 ? `${horas}h ${minutos}min` : `${horas}h`;
                } else {
                    duracaoTexto = `${duracaoMinutos}min`;
                }
            } else if (prova.horarioInicio && prova.horarioTermino) {
                const [h1, m1] = prova.horarioInicio.split(':').map(Number);
                const [h2, m2] = prova.horarioTermino.split(':').map(Number);
                duracaoMinutos = (h2 * 60 + m2) - (h1 * 60 + m1);

                if (duracaoMinutos >= 60) {
                    const horas = Math.floor(duracaoMinutos / 60);
                    const minutos = duracaoMinutos % 60;
                    duracaoTexto = minutos > 0 ? `${horas}h ${minutos}min` : `${horas}h`;
                } else {
                    duracaoTexto = `${duracaoMinutos}min`;
                }
            }

            let questoesHTML = '';

            if (questoes.length === 0) {
                questoesHTML = `
                    <div style="text-align: center; padding: 40px; color: #6b7280;">
                        <i class="fas fa-question-circle" style="font-size: 3rem; margin-bottom: 15px;"></i>
                        <h3>Nenhuma questão disponível</h3>
                        <p>Esta prova não possui questões ou elas não puderam ser carregadas.</p>
                    </div>
                `;
            } else {
                questoesHTML = questoes.map((questao, index) => {
                    const isDisc = _peIsDiscursiva(questao);
                    const valorQ = questao.valor != null ? Number(questao.valor) : 1;
                    const valorBadge = `<span style="font-size: 0.85rem; padding: 5px 10px; border-radius: 20px; background: #ede9fe; color: #5b21b6; font-weight: 600; margin-left: 6px;">
                        <i class="fas fa-balance-scale"></i> Peso: ${valorQ}
                    </span>`;

                    if (isDisc) {
                        const palavras = Array.isArray(questao.palavrasChave) ? questao.palavrasChave : [];
                        return `
                            <div class="questao-completa" style="margin-bottom: 30px; padding: 20px; background: #fffbeb; border-radius: 10px; border-left: 4px solid #f59e0b;">
                                <div class="questao-header" style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 15px;">
                                    <h4 style="margin: 0; color: #1f2937;">
                                        <span style="background: #f59e0b; color: white; padding: 2px 10px; border-radius: 12px; font-size: 0.9rem; margin-right: 10px;">
                                            ${index + 1}
                                        </span>
                                        Questão ${index + 1}
                                    </h4>
                                    <div>
                                        <span style="font-size: 0.85rem; padding: 5px 10px; border-radius: 20px; background: #fef3c7; color: #92400e; font-weight: 600;">
                                            <i class="fas fa-pen-fancy"></i> Discursiva
                                        </span>
                                        ${valorBadge}
                                    </div>
                                </div>

                                <div class="questao-texto" style="margin-bottom: 20px; padding: 15px; background: white; border-radius: 8px;">
                                    <p style="margin: 0; font-size: 1.1rem; line-height: 1.6;">${questao.pergunta || 'Pergunta não disponível'}</p>
                                </div>

                                <div style="display: flex; gap: 15px; margin-bottom: 15px; font-size: 0.9rem; color: #6b7280;">
                                    <span><i class="fas fa-list-ol"></i> Linhas: <strong>${questao.linhasResposta || 8}</strong></span>
                                    <span><i class="fas fa-star"></i> Pontuação máxima: <strong>${questao.pontuacaoMaxima || 10}</strong></span>
                                </div>

                                ${palavras.length ? `
                                <div style="margin-bottom: 15px;">
                                    <div style="font-size: 0.85rem; font-weight: 600; color: #4b5563; margin-bottom: 6px;">
                                        <i class="fas fa-key"></i> Palavras-chave:
                                    </div>
                                    <div style="display: flex; flex-wrap: wrap; gap: 6px;">
                                        ${palavras.map(p => `<span style="background: #eef2ff; color: #3730a3; border: 1px solid #c7d2fe; border-radius: 999px; padding: 3px 10px; font-size: 0.8rem;">${p}</span>`).join('')}
                                    </div>
                                </div>
                                ` : ''}

                                ${questao.respostaEsperada ? `
                                <div style="margin-top: 15px; padding: 15px; background: #fef9c3; border-radius: 8px; border-left: 3px solid #eab308;">
                                    <h5 style="margin: 0 0 10px 0; color: #854d0e; display: flex; align-items: center; gap: 8px;">
                                        <i class="fas fa-check-double"></i> Resposta Esperada (modelo)
                                    </h5>
                                    <div style="margin: 0; color: #713f12; line-height: 1.5;">
                                        ${questao.respostaEsperada}
                                    </div>
                                </div>
                                ` : ''}

                                ${questao.explicacao ? `
                                <div style="margin-top: 15px; padding: 15px; background: #f0fdf4; border-radius: 8px; border-left: 3px solid #10b981;">
                                    <h5 style="margin: 0 0 10px 0; color: #065f46; display: flex; align-items: center; gap: 8px;">
                                        <i class="fas fa-lightbulb"></i> Critérios de Correção
                                    </h5>
                                    <div style="margin: 0; color: #065f46; line-height: 1.5;">
                                        ${questao.explicacao}
                                    </div>
                                </div>
                                ` : ''}

                                <div class="questao-metadata" style="margin-top: 15px; padding-top: 15px; border-top: 1px solid #e5e7eb; display: flex; justify-content: space-between; font-size: 0.85rem; color: #6b7280;">
                                    <span><i class="fas fa-hashtag"></i> ID: ${questao.id || 'N/A'}</span>
                                    <span><i class="fas fa-star"></i> Dificuldade: ${questao.dificuldade || 'Média'}</span>
                                </div>
                            </div>
                        `;
                    }

                    const respostaCorreta = questao.respostaCorreta;
                    const letras = ['A', 'B', 'C', 'D', 'E'];
                    const letraCorreta = letras[respostaCorreta];
                    const opcoes = questao.opcoes || [];

                    return `
                        <div class="questao-completa" style="margin-bottom: 30px; padding: 20px; background: #f9fafb; border-radius: 10px; border-left: 4px solid #4f46e5;">
                            <div class="questao-header" style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 15px;">
                                <h4 style="margin: 0; color: #1f2937;">
                                    <span style="background: #4f46e5; color: white; padding: 2px 10px; border-radius: 12px; font-size: 0.9rem; margin-right: 10px;">
                                        ${index + 1}
                                    </span>
                                    Questão ${index + 1}
                                </h4>
                                <div>
                                    <span style="font-size: 0.85rem; padding: 5px 10px; border-radius: 20px; background: #d1fae5; color: #065f46; font-weight: 600;">
                                        <i class="fas fa-check-circle"></i> Resposta: ${letraCorreta}
                                    </span>
                                    ${valorBadge}
                                </div>
                            </div>

                            <div class="questao-texto" style="margin-bottom: 20px; padding: 15px; background: white; border-radius: 8px;">
                                <p style="margin: 0; font-size: 1.1rem; line-height: 1.6;">${questao.pergunta || 'Pergunta não disponível'}</p>
                            </div>

                            <div class="opcoes-container" style="margin-bottom: 20px;">
                                ${opcoes.map((opcao, opcaoIndex) => {
                                    const letra = letras[opcaoIndex];
                                    const isCorreta = opcaoIndex === respostaCorreta;
                                    return `
                                        <div class="opcao-item" style="display: flex; align-items: center; gap: 10px; padding: 12px 15px; margin-bottom: 8px; background: ${isCorreta ? '#d1fae5' : 'white'}; border: 2px solid ${isCorreta ? '#10b981' : '#e5e7eb'}; border-radius: 8px;">
                                            <span style="width: 30px; height: 30px; display: flex; align-items: center; justify-content: center; border-radius: 50%; background: ${isCorreta ? '#10b981' : '#f3f4f6'}; color: ${isCorreta ? 'white' : '#4b5563'}; font-weight: 600;">
                                                ${letra}
                                            </span>
                                            <span style="flex: 1; ${isCorreta ? 'color: #065f46; font-weight: 600;' : 'color: #4b5563;'}">
                                                ${opcao || 'Opção não disponível'}
                                            </span>
                                            ${isCorreta ? '<span style="color: #10b981;"><i class="fas fa-check-circle"></i> Correta</span>' : '<span style="color: #9ca3af;"><i class="fas fa-circle"></i></span>'}
                                        </div>
                                    `;
                                }).join('')}
                            </div>

                            ${questao.explicacao ? `
                            <div class="explicacao" style="margin-top: 15px; padding: 15px; background: #f0fdf4; border-radius: 8px; border-left: 3px solid #10b981;">
                                <h5 style="margin: 0 0 10px 0; color: #065f46; display: flex; align-items: center; gap: 8px;">
                                    <i class="fas fa-lightbulb"></i> Explicação
                                </h5>
                                <p style="margin: 0; color: #065f46; line-height: 1.5;">
                                    ${questao.explicacao}
                                </p>
                            </div>
                            ` : ''}

                            <div class="questao-metadata" style="margin-top: 15px; padding-top: 15px; border-top: 1px solid #e5e7eb; display: flex; justify-content: space-between; font-size: 0.85rem; color: #6b7280;">
                                <span><i class="fas fa-hashtag"></i> ID: ${questao.id || 'N/A'}</span>
                                <span><i class="fas fa-star"></i> Dificuldade: ${questao.dificuldade || 'Média'}</span>
                            </div>
                        </div>
                    `;
                }).join('');
            }

            const dataCriacao = prova.dataCriacao ? new Date(prova.dataCriacao).toLocaleDateString('pt-BR') : 'Não disponível';
            const dataLimite = prova.dataLimite ? new Date(prova.dataLimite).toLocaleDateString('pt-BR') : 'Sem limite';
            const totalDisc = questoes.filter(q => _peIsDiscursiva(q)).length;

            const modalFinalContent = `
                <div class="modal-header">
                    <h3><i class="fas fa-eye"></i> Visualizar Prova</h3>
                    <button class="modal-close" onclick="fecharModal('modalVisualizarProva')">&times;</button>
                </div>

                <div style="padding: 25px;">
                    <div class="prova-header" style="background: linear-gradient(135deg, #4f46e5, #7c3aed); color: white; padding: 25px; border-radius: 12px; margin-bottom: 25px;">
                        <h2 style="margin: 0 0 10px 0;">${prova.titulo || 'Prova sem título'}</h2>
                        <p style="margin: 0; opacity: 0.9;">${prova.conteudo || 'Conteúdo não especificado'}</p>

                        <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); gap: 15px; margin-top: 20px;">
                            <div>
                                <div style="font-size: 0.9rem; opacity: 0.8;">Data de Criação</div>
                                <div style="font-weight: 600;">${dataCriacao}</div>
                            </div>
                            <div>
                                <div style="font-size: 0.9rem; opacity: 0.8;">Data Limite</div>
                                <div style="font-weight: 600;">${dataLimite}</div>
                            </div>
                            <div>
                                <div style="font-size: 0.9rem; opacity: 0.8;">Questões</div>
                                <div style="font-weight: 600;">
                                    ${questoes.length}
                                    ${totalDisc > 0 ? `<span style="font-size:0.8rem; opacity:.85;">(${totalDisc} discursiva${totalDisc > 1 ? 's' : ''})</span>` : ''}
                                </div>
                            </div>
                            <div>
                                <div style="font-size: 0.9rem; opacity: 0.8;">Duração</div>
                                <div style="font-weight: 600;">${duracaoTexto}</div>
                            </div>
                        </div>

                        ${prova.horarioInicio && prova.horarioTermino ? `
                        <div style="margin-top: 15px; padding-top: 15px; border-top: 1px solid rgba(255,255,255,0.2); display: flex; gap: 20px;">
                            <div>
                                <div style="font-size: 0.9rem; opacity: 0.8;">Horário Início</div>
                                <div style="font-weight: 600;">${prova.horarioInicio}</div>
                            </div>
                            <div>
                                <div style="font-size: 0.9rem; opacity: 0.8;">Horário Término</div>
                                <div style="font-weight: 600;">${prova.horarioTermino}</div>
                            </div>
                        </div>
                        ` : ''}
                    </div>

                    <div style="margin-bottom: 25px;">
                        <h3 style="color: #4b5563; margin-bottom: 20px; display: flex; align-items: center; gap: 10px;">
                            <i class="fas fa-list-ol"></i> Questões
                            <span style="font-size: 0.9rem; background: #e5e7eb; padding: 2px 10px; border-radius: 12px; color: #6b7280;">
                                ${questoes.length} questões
                            </span>
                        </h3>

                        ${questoesHTML}
                    </div>

                    <div style="display: flex; gap: 10px; margin-top: 30px; padding-top: 20px; border-top: 2px solid #e5e7eb;">
                        <button onclick="imprimirProva('${provaId}')" style="flex: 1; padding: 12px; background: #3b82f6; color: white; border: none; border-radius: 8px; cursor: pointer; font-weight: 600; display: flex; align-items: center; justify-content: center; gap: 8px;">
                            <i class="fas fa-print"></i> Imprimir
                        </button>
                        <button onclick="compartilharProva('${prova.codigo || ''}')" style="flex: 1; padding: 12px; background: #10b981; color: white; border: none; border-radius: 8px; cursor: pointer; font-weight: 600; display: flex; align-items: center; justify-content: center; gap: 8px;">
                            <i class="fas fa-share-alt"></i> Compartilhar
                        </button>
                        <button onclick="fecharModal('modalVisualizarProva')" style="flex: 1; padding: 12px; background: #6b7280; color: white; border: none; border-radius: 8px; cursor: pointer; font-weight: 600; display: flex; align-items: center; justify-content: center; gap: 8px;">
                            <i class="fas fa-times"></i> Fechar
                        </button>
                    </div>
                </div>
            `;

            modal.querySelector('.modal-content').innerHTML = modalFinalContent;

        } else {
            throw new Error(data.error || 'Erro ao carregar detalhes da prova');
        }

    } catch (error) {
        console.error('Erro ao visualizar prova:', error);

        const modal = document.getElementById('modalVisualizarProva');
        if (modal) {
            modal.querySelector('.modal-content').innerHTML = `
                <div class="modal-header">
                    <h3><i class="fas fa-exclamation-triangle"></i> Erro</h3>
                    <button class="modal-close" onclick="fecharModal('modalVisualizarProva')">&times;</button>
                </div>
                <div style="padding: 30px; text-align: center;">
                    <i class="fas fa-exclamation-circle" style="font-size: 3rem; color: #ef4444; margin-bottom: 15px;"></i>
                    <h3 style="color: #7f1d1d;">Erro ao carregar a prova</h3>
                    <p style="color: #6b7280;">${error.message}</p>
                    <button onclick="fecharModal('modalVisualizarProva')" style="margin-top: 20px; padding: 10px 20px; background: #4f46e5; color: white; border: none; border-radius: 6px; cursor: pointer; font-weight: 600;">
                        <i class="fas fa-times"></i> Fechar
                    </button>
                </div>
            `;
        }
    }
};

function fecharModalVisualizarProva() {
    const modal = document.getElementById('modalVisualizarProva');
    if (modal) modal.style.display = 'none';
}

// ============================================
// EDITAR PROVA (modal)
// ============================================
async function editarProvaProfessor(provaId) {
    console.log('✏️ Professor editando prova:', provaId);

    try {
        mostrarAlerta('mostrarAlertaGeralMinhasProvas', '📝 Carregando dados da prova...', 'info');

        const token = localStorage.getItem('auth_token');
        const response = await fetch(`/api/provas/${provaId}`, {
            headers: { 'Authorization': `Bearer ${token}` }
        });

        const data = await response.json();

        if (!data.success) {
            throw new Error(data.error || 'Erro ao carregar dados da prova');
        }

        const prova = data.prova;
        const questoes = data.questoes || [];

        console.log('📦 Dados da prova:', prova);
        console.log('📚 Questões:', questoes.map(q => ({ id: q.id, tipo: q.tipo, valor: q.valor })));

        let dataLimiteStr = '';
        if (prova.dataLimite) {
            const dataLimite = new Date(prova.dataLimite);
            const ano = dataLimite.getFullYear();
            const mes = String(dataLimite.getMonth() + 1).padStart(2, '0');
            const dia = String(dataLimite.getDate()).padStart(2, '0');
            dataLimiteStr = `${ano}-${mes}-${dia}`;
        }

        const horarioInicio = prova.horarioInicio || '08:00';
        const horarioTermino = prova.horarioTermino || '09:30';

        // Guarda no estado global do modal
        _peEdicaoState = {
            provaId,
            prova,
            questoes: questoes.map(q => ({ ...q })),
            dataLimiteStr,
            horarioInicio,
            horarioTermino
        };

        criarModalEdicaoProva(provaId, prova, _peEdicaoState.questoes, dataLimiteStr, horarioInicio, horarioTermino);

    } catch (error) {
        console.error('❌ Erro ao carregar prova para edição:', error);
        mostrarAlerta('mostrarAlertaGeralMinhasProvas', '❌ Erro: ' + error.message, 'error');
    }
}

// ============================================
// RENDER DE CADA QUESTÃO NO MODAL DE EDIÇÃO
// (agora com campo "valor" e botão "remover")
// ============================================
function _peRenderQuestaoEdicao(q, index) {
    const isDisc = _peIsDiscursiva(q);
    const valorQ = q.valor != null ? Number(q.valor) : (isDisc ? 10 : 1);

    const headerBadge = isDisc
        ? `<span style="background: #f59e0b; color: white; padding: 3px 10px; border-radius: 12px; font-size: 0.8rem;">
              <i class="fas fa-pen-fancy"></i> Discursiva
           </span>`
        : `<span style="background: #4f46e5; color: white; padding: 3px 10px; border-radius: 12px; font-size: 0.8rem;">
              <i class="fas fa-list-ul"></i> Múltipla Escolha
           </span>`;

    const corBorda = isDisc ? '#f59e0b' : '#4f46e5';
    const corHeader = isDisc ? '#f59e0b' : '#4f46e5';

    // 🔥 BLOCO DE VALOR/PESO (comum às duas)
    const blocoValor = `
        <div style="margin-bottom: 15px; padding: 12px; background: #ede9fe; border-radius: 8px; border-left: 3px solid #8b5cf6;">
            <label style="display: block; margin-bottom: 5px; font-weight: 700; color: #5b21b6;">
                <i class="fas fa-balance-scale"></i> Peso da questão (valor)
            </label>
            <input type="number" step="0.1" min="0.1" max="100" id="edit-valor-${index}"
                   value="${valorQ}"
                   style="width: 100%; max-width: 200px; padding: 10px; border: 2px solid #c4b5fd; border-radius: 8px; font-size: 1rem; font-weight: 600;">
            <div style="font-size: 0.8rem; color: #6b21a8; margin-top: 5px;">
                Ex: 0.5 (metade), 1 (padrão), 2 (dobro). A soma dos pesos define o total da prova.
            </div>
        </div>
    `;

    let corpo = '';

    if (isDisc) {
        const palavras = Array.isArray(q.palavrasChave) ? q.palavrasChave : [];
        corpo = `
            ${blocoValor}

            <div style="margin-bottom: 15px;">
                <label style="display: block; margin-bottom: 5px; font-weight: 600;">Enunciado</label>
                <textarea id="edit-pergunta-${index}" rows="3" style="width: 100%; padding: 10px; border: 2px solid #e5e7eb; border-radius: 8px;">${q.pergunta || ''}</textarea>
            </div>

            <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 15px; margin-bottom: 15px;">
                <div>
                    <label style="display: block; margin-bottom: 5px; font-weight: 600;">Linhas para resposta</label>
                    <input type="number" min="3" max="30" id="edit-linhas-${index}"
                           value="${q.linhasResposta || 8}"
                           style="width: 100%; padding: 10px; border: 2px solid #e5e7eb; border-radius: 8px;">
                </div>
                <div>
                    <label style="display: block; margin-bottom: 5px; font-weight: 600;">Pontuação máxima</label>
                    <input type="number" min="1" max="100" id="edit-pontuacao-${index}"
                           value="${q.pontuacaoMaxima != null ? q.pontuacaoMaxima : valorQ}"
                           style="width: 100%; padding: 10px; border: 2px solid #e5e7eb; border-radius: 8px;">
                </div>
            </div>

            <div style="margin-bottom: 15px;">
                <label style="display: block; margin-bottom: 5px; font-weight: 600;">Resposta Esperada (modelo)</label>
                <textarea id="edit-resposta-esperada-${index}" rows="3" style="width: 100%; padding: 10px; border: 2px solid #e5e7eb; border-radius: 8px;">${q.respostaEsperada || ''}</textarea>
            </div>

            <div style="margin-bottom: 15px;">
                <label style="display: block; margin-bottom: 5px; font-weight: 600;">Palavras-chave (separadas por vírgula)</label>
                <input type="text" id="edit-palavras-${index}"
                       value="${palavras.join(', ')}"
                       placeholder="Ex: fotossíntese, clorofila, luz solar"
                       style="width: 100%; padding: 10px; border: 2px solid #e5e7eb; border-radius: 8px;">
            </div>

            <div>
                <label style="display: block; margin-bottom: 5px; font-weight: 600;">Critérios de correção / Explicação</label>
                <textarea id="edit-explicacao-${index}" rows="2" style="width: 100%; padding: 10px; border: 2px solid #e5e7eb; border-radius: 8px;">${q.explicacao || ''}</textarea>
            </div>
        `;
    } else {
        const opcoes = q.opcoes || ['', '', '', '', ''];
        corpo = `
            ${blocoValor}

            <div style="margin-bottom: 15px;">
                <label style="display: block; margin-bottom: 5px; font-weight: 600;">Pergunta</label>
                <textarea id="edit-pergunta-${index}" rows="3" style="width: 100%; padding: 10px; border: 2px solid #e5e7eb; border-radius: 8px;">${q.pergunta || ''}</textarea>
            </div>

            <div style="margin-bottom: 15px;">
                <label style="display: block; margin-bottom: 5px; font-weight: 600;">Opções</label>
                ${opcoes.map((opcao, optIdx) => {
                    const letra = String.fromCharCode(65 + optIdx);
                    const isCorreta = optIdx === q.respostaCorreta;
                    return `
                    <div style="display: flex; gap: 10px; margin-bottom: 8px; align-items: center;">
                        <span style="font-weight: 600; min-width: 30px;">${letra})</span>
                        <input type="text" id="edit-opcao-${index}-${optIdx}" value="${opcao || ''}" style="flex: 1; padding: 8px; border: 2px solid #e5e7eb; border-radius: 6px;">
                        <div style="display: flex; align-items: center; gap: 5px;">
                            <input type="radio" name="resposta-correta-${index}" value="${optIdx}" ${isCorreta ? 'checked' : ''} onchange="marcarRespostaCorretaProfessor(${index}, ${optIdx})">
                            <span>Correta</span>
                        </div>
                    </div>
                `}).join('')}
            </div>

            <div>
                <label style="display: block; margin-bottom: 5px; font-weight: 600;">Explicação</label>
                <textarea id="edit-explicacao-${index}" rows="2" style="width: 100%; padding: 10px; border: 2px solid #e5e7eb; border-radius: 8px;">${q.explicacao || ''}</textarea>
            </div>
        `;
    }

    return `
        <div class="questao-edicao" data-tipo="${isDisc ? 'discursiva' : 'multipla_escolha'}"
             style="margin-bottom: 30px; padding: 20px; background: ${isDisc ? '#fffbeb' : '#f8fafc'}; border-radius: 12px; border-left: 4px solid ${corBorda}; position: relative;">
            <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 15px;">
                <h4 style="margin: 0; display: flex; align-items: center; gap: 10px;">
                    <span class="pe-numero-badge" style="background: ${corHeader}; color: white; width: 30px; height: 30px; display: flex; align-items: center; justify-content: center; border-radius: 50%;">
                        ${index + 1}
                    </span>
                    <span class="pe-titulo-questao">Questão ${index + 1}</span>
                </h4>
                <div style="display: flex; align-items: center; gap: 8px;">
                    ${headerBadge}
                    <button type="button" onclick="removerQuestaoEdicao(${index})"
                            title="Remover questão"
                            style="background: #ef4444; color: white; border: none; border-radius: 6px; padding: 6px 10px; cursor: pointer; font-size: 0.8rem;">
                        <i class="fas fa-trash"></i> Remover
                    </button>
                </div>
            </div>

            ${corpo}
        </div>
    `;
}

// ============================================
// CRIAR MODAL DE EDIÇÃO
// ============================================
function criarModalEdicaoProva(provaId, prova, questoes, dataLimiteStr, horarioInicio, horarioTermino) {
    let modal = document.getElementById('modalEditarProvaProfessor');
    if (!modal) {
        modal = document.createElement('div');
        modal.className = 'modal';
        modal.id = 'modalEditarProvaProfessor';
        document.body.appendChild(modal);
    }

    const questoesHTML = questoes.map((q, i) => _peRenderQuestaoEdicao(q, i)).join('');

    const totalDisc = questoes.filter(q => _peIsDiscursiva(q)).length;
    const totalMC = questoes.length - totalDisc;

    const statusAtual = prova.cancelada ? 'cancelada' : (prova.publicada ? 'publicada' : 'rascunho');

    modal.innerHTML = `
        <div class="modal-content" style="max-width: 900px; max-height: 90vh; overflow-y: auto;">
            <div class="modal-header" style="background: linear-gradient(135deg, #4f46e5, #7c3aed); color: white; padding: 20px;">
                <h3 style="margin: 0; display: flex; align-items: center; gap: 10px;">
                    <i class="fas fa-edit"></i> Editar Prova
                </h3>
                <button class="modal-close" onclick="fecharModal('modalEditarProvaProfessor')" style="color: white;">&times;</button>
            </div>

            <div style="padding: 25px;">
                <div style="background: #f8fafc; padding: 20px; border-radius: 12px; margin-bottom: 25px;">
                    <h4 style="margin: 0 0 15px 0;">Informações Básicas</h4>

                    <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 15px; margin-bottom: 15px;">
                        <div>
                            <label style="display: block; margin-bottom: 5px; font-weight: 600;">Título</label>
                            <input type="text" id="edit-titulo" value="${prova.titulo || ''}" style="width: 100%; padding: 10px; border: 2px solid #e5e7eb; border-radius: 8px;">
                        </div>

                        <div>
                            <label style="display: block; margin-bottom: 5px; font-weight: 600;">Conteúdo</label>
                            <input type="text" id="edit-conteudo" value="${prova.conteudo || ''}" style="width: 100%; padding: 10px; border: 2px solid #e5e7eb; border-radius: 8px;">
                        </div>
                    </div>

                    <div style="margin-bottom: 15px;">
                        <label style="display: block; margin-bottom: 5px; font-weight: 600;">
                            <i class="fas fa-toggle-on" style="color:#4f46e5;"></i> Status da Prova
                        </label>
                        <select id="edit-status" style="width: 100%; padding: 10px; border: 2px solid #e5e7eb; border-radius: 8px; font-weight: 600; background: white; cursor: pointer;">
                            <option value="rascunho" ${statusAtual === 'rascunho' ? 'selected' : ''}>
                                📝 Rascunho (Aluno não vê)
                            </option>
                            <option value="publicada" ${statusAtual === 'publicada' ? 'selected' : ''}>
                                🟢 Publicada (Aluno pode fazer)
                            </option>
                            <option value="cancelada" ${statusAtual === 'cancelada' ? 'selected' : ''}>
                                🔴 Cancelada (Bloqueada)
                            </option>
                        </select>
                    </div>

                    <div style="display: grid; grid-template-columns: 1fr 1fr 1fr; gap: 15px;">
                        <div>
                            <label style="display: block; margin-bottom: 5px; font-weight: 600;">Data Limite</label>
                            <input type="date" id="edit-data-limite" value="${dataLimiteStr}" style="width: 100%; padding: 10px; border: 2px solid #e5e7eb; border-radius: 8px;">
                        </div>

                        <div>
                            <label style="display: block; margin-bottom: 5px; font-weight: 600;">Horário Início</label>
                            <input type="time" id="edit-horario-inicio" value="${horarioInicio}" style="width: 100%; padding: 10px; border: 2px solid #e5e7eb; border-radius: 8px;">
                        </div>

                        <div>
                            <label style="display: block; margin-bottom: 5px; font-weight: 600;">Horário Término</label>
                            <input type="time" id="edit-horario-termino" value="${horarioTermino}" style="width: 100%; padding: 10px; border: 2px solid #e5e7eb; border-radius: 8px;">
                        </div>
                    </div>
                </div>

                <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 15px;">
                    <h4 id="questoes-titulo" style="margin: 0;">
                        Questões (${questoes.length})
                        ${totalDisc > 0 ? `
                            <span style="font-size: 0.85rem; font-weight: normal; color: #92400e; background: #fef3c7; padding: 3px 10px; border-radius: 12px; margin-left: 10px;">
                                ${totalMC} MC · ${totalDisc} discursiva${totalDisc > 1 ? 's' : ''}
                            </span>
                        ` : ''}
                    </h4>
                    <div style="display: flex; gap: 8px;">
                        <button type="button" onclick="adicionarQuestaoEdicao('multipla_escolha')"
                                style="padding: 8px 14px; background: #4f46e5; color: white; border: none; border-radius: 6px; cursor: pointer; font-weight: 600;">
                            <i class="fas fa-plus"></i> Nova MC
                        </button>
                        <button type="button" onclick="adicionarQuestaoEdicao('discursiva')"
                                style="padding: 8px 14px; background: #f59e0b; color: white; border: none; border-radius: 6px; cursor: pointer; font-weight: 600;">
                            <i class="fas fa-plus"></i> Nova Discursiva
                        </button>
                    </div>
                </div>
                <div id="questoes-edit-container">
                    ${questoesHTML || '<p style="color:#6b7280;">Nenhuma questão cadastrada. Use os botões acima para adicionar.</p>'}
                </div>

                <input type="hidden" id="questoes-count" value="${questoes.length}">

                <div style="display: flex; gap: 10px; margin-top: 25px;">
                    <button onclick="salvarEdicaoProvaProfessor('${provaId}')" style="flex: 1; padding: 12px; background: #10b981; color: white; border: none; border-radius: 8px; font-weight: 600; cursor: pointer;">
                        <i class="fas fa-save"></i> Salvar Alterações
                    </button>
                    <button onclick="fecharModal('modalEditarProvaProfessor')" style="flex: 1; padding: 12px; background: #6b7280; color: white; border: none; border-radius: 8px; font-weight: 600; cursor: pointer;">
                        <i class="fas fa-times"></i> Cancelar
                    </button>
                </div>
            </div>
        </div>
    `;

    modal.style.display = 'flex';
}

window.marcarRespostaCorretaProfessor = function(questaoIndex, opcaoIndex) {
    console.log(`✅ Questão ${questaoIndex} - Resposta correta: ${opcaoIndex}`);
};

// ============================================
// ADICIONAR / REMOVER QUESTÕES
// ============================================

// 🔥 Adicionar questão (MC ou discursiva) em branco no fim do container
window.adicionarQuestaoEdicao = function(tipo) {
    // 1. Coleta o estado atual do DOM em memória (para não perder edições)
    const questoesAtuais = _peColetarQuestoesDoDOM();
    if (questoesAtuais === null) return; // erro de validação, aborta

    // 2. Monta a nova questão vazia
    const novaQuestao = (tipo === 'discursiva')
        ? {
            id: null,
            tipo: 'discursiva',
            pergunta: '',
            explicacao: '',
            valor: 10,
            pontuacaoMaxima: 10,
            linhasResposta: 8,
            respostaEsperada: '',
            palavrasChave: [],
            dificuldade: 'media'
        }
        : {
            id: null,
            tipo: 'multipla_escolha',
            pergunta: '',
            explicacao: '',
            valor: 1,
            opcoes: ['', '', '', '', ''],
            respostaCorreta: 0,
            dificuldade: 'media'
        };

    questoesAtuais.push(novaQuestao);

    // 3. Re-renderiza todas as questões
    _peReRenderizarQuestoes(questoesAtuais);

    // 4. Scroll para a última questão adicionada
    setTimeout(() => {
        const container = document.getElementById('questoes-edit-container');
        if (container) {
            const cards = container.querySelectorAll('.questao-edicao');
            const ultimo = cards[cards.length - 1];
            if (ultimo) ultimo.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }
    }, 100);

    console.log(`✅ Questão ${tipo} adicionada. Total: ${questoesAtuais.length}`);
};

// 🔥 Remover questão por índice
window.removerQuestaoEdicao = function(index) {
    // 1. Coleta o estado atual
    const questoesAtuais = _peColetarQuestoesDoDOM();
    if (questoesAtuais === null) return;

    if (questoesAtuais.length <= 1) {
        mostrarAlerta('mostrarAlertaGeralMinhasProvas', '⚠️ A prova precisa ter ao menos 1 questão.', 'error');
        return;
    }

    if (!confirm(`Remover a Questão ${index + 1}?`)) return;

    // 2. Remove do array
    questoesAtuais.splice(index, 1);

    // 3. Re-renderiza
    _peReRenderizarQuestoes(questoesAtuais);

    console.log(`🗑️ Questão ${index + 1} removida. Total: ${questoesAtuais.length}`);
};

// Re-renderiza a lista de questões no container
function _peReRenderizarQuestoes(questoesArray) {
    const container = document.getElementById('questoes-edit-container');
    if (!container) return;

    container.innerHTML = questoesArray.map((q, i) => _peRenderQuestaoEdicao(q, i)).join('');

    // Atualiza contadores
    _peAtualizarContadores();

    // Guarda no estado global
    _peEdicaoState.questoes = questoesArray.map(q => ({ ...q }));
}

// ============================================
// COLETA DE DADOS DO DOM → ARRAY
// (usada antes de adicionar/remover e antes de salvar)
// ============================================
function _peColetarQuestoesDoDOM() {
    const container = document.getElementById('questoes-edit-container');
    if (!container) return [];

    const cards = container.querySelectorAll('.questao-edicao');
    const questoes = [];

    for (let i = 0; i < cards.length; i++) {
        const card = cards[i];
        const tipo = card.dataset.tipo === 'discursiva' ? 'discursiva' : 'multipla_escolha';

        const pergunta = document.getElementById(`edit-pergunta-${i}`)?.value || '';
        const explicacao = document.getElementById(`edit-explicacao-${i}`)?.value || '';
        const valorRaw = document.getElementById(`edit-valor-${i}`)?.value;
        const valor = Math.max(0.1, parseFloat(valorRaw) || (tipo === 'discursiva' ? 10 : 1));

        // Guarda o ID original (se existir) para o backend preservar
        const idOriginal = _peEdicaoState.questoes[i]?.id || _peEdicaoState.questoes[i]?._id || null;

        if (tipo === 'discursiva') {
            const respostaEsperada = document.getElementById(`edit-resposta-esperada-${i}`)?.value || '';
            const pontuacaoRaw = document.getElementById(`edit-pontuacao-${i}`)?.value;
            const linhasRaw = document.getElementById(`edit-linhas-${i}`)?.value;
            const palavrasRaw = document.getElementById(`edit-palavras-${i}`)?.value || '';

            const pontuacaoMaxima = Math.max(1, Math.min(100, parseFloat(pontuacaoRaw) || valor));
            const linhasResposta = Math.max(3, Math.min(30, parseInt(linhasRaw, 10) || 8));
            const palavrasChave = palavrasRaw.split(',').map(p => p.trim()).filter(Boolean);

            questoes.push({
                id: idOriginal,
                tipo: 'discursiva',
                pergunta,
                explicacao,
                valor,
                respostaEsperada,
                palavrasChave,
                pontuacaoMaxima,
                linhasResposta
            });
        } else {
            const opcoes = [];
            let respostaCorreta = 0;

            const radios = document.getElementsByName(`resposta-correta-${i}`);
            for (let r of radios) {
                if (r.checked) {
                    respostaCorreta = parseInt(r.value);
                    break;
                }
            }

            for (let j = 0; j < 5; j++) {
                const opcao = document.getElementById(`edit-opcao-${i}-${j}`)?.value;
                if (opcao && opcao.trim()) opcoes.push(opcao);
            }

            if (respostaCorreta >= opcoes.length) respostaCorreta = 0;

            questoes.push({
                id: idOriginal,
                tipo: 'multipla_escolha',
                pergunta,
                explicacao,
                valor,
                opcoes,
                respostaCorreta
            });
        }
    }

    return questoes;
}

// ============================================
// SALVAR EDIÇÃO (agora preserva "valor" e "id")
// ============================================
async function salvarEdicaoProvaProfessor(provaId) {
    try {
        mostrarAlerta('mostrarAlertaGeralMinhasProvas', '💾 Salvando alterações...', 'info');

        const token = localStorage.getItem('auth_token');
        const statusSelecionado = document.getElementById('edit-status')?.value || 'rascunho';

        // 1. Coleta questões do DOM (já com "valor" e "id")
        const questoes = _peColetarQuestoesDoDOM();

        // 2. Validações por questão
        for (let i = 0; i < questoes.length; i++) {
            const q = questoes[i];
            if (!q.pergunta || q.pergunta.trim().length < 5) {
                mostrarAlerta('mostrarAlertaGeralMinhasProvas', `❌ Questão ${i + 1}: enunciado muito curto.`, 'error');
                return;
            }

            if (q.tipo === 'discursiva') {
                if (!q.respostaEsperada || q.respostaEsperada.trim().length < 5) {
                    mostrarAlerta('mostrarAlertaGeralMinhasProvas', `❌ Questão ${i + 1} (discursiva): preencha a resposta esperada.`, 'error');
                    return;
                }
            } else {
                if (!q.opcoes || q.opcoes.length < 2) {
                    mostrarAlerta('mostrarAlertaGeralMinhasProvas', `❌ Questão ${i + 1}: precisa de ao menos 2 opções.`, 'error');
                    return;
                }
            }
        }

        // 3. Monta payload final
        const dados = {
            titulo: document.getElementById('edit-titulo')?.value,
            conteudo: document.getElementById('edit-conteudo')?.value,
            dataLimite: document.getElementById('edit-data-limite')?.value,
            horarioInicio: document.getElementById('edit-horario-inicio')?.value,
            horarioTermino: document.getElementById('edit-horario-termino')?.value,

            publicada: statusSelecionado === 'publicada',
            cancelada: statusSelecionado === 'cancelada',

            questoes
        };

        console.log('📤 Enviando dados para:', `/api/provas/${provaId}`);
        console.log('📦 Dados:', dados);
        console.log(`💰 Soma dos pesos: ${questoes.reduce((s, q) => s + Number(q.valor || 0), 0).toFixed(2)}`);

        const response = await fetch(`/api/provas/${provaId}`, {
            method: 'PUT',
            headers: {
                'Authorization': `Bearer ${token}`,
                'Content-Type': 'application/json'
            },
            body: JSON.stringify(dados)
        });

        const contentType = response.headers.get('content-type');
        if (!contentType || !contentType.includes('application/json')) {
            const text = await response.text();
            console.error('❌ Resposta não é JSON:', text.substring(0, 200));
            throw new Error('Resposta do servidor não é JSON');
        }

        const data = await response.json();

        if (data.success) {
            mostrarAlerta('mostrarAlertaGeralMinhasProvas', '✅ Prova atualizada com sucesso!', 'success');
            fecharModal('modalEditarProvaProfessor');

            setTimeout(() => {
                if (typeof carregarProvasProfessor === 'function') carregarProvasProfessor();
            }, 1500);
        } else {
            throw new Error(data.error || 'Erro ao salvar');
        }

    } catch (error) {
        console.error('❌ Erro:', error);
        mostrarAlerta('mostrarAlertaGeralMinhasProvas', '❌ ' + error.message, 'error');
    }
}