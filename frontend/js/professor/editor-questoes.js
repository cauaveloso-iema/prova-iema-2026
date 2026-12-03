// frontend/js/professor/editor-questoes.js (com suporte a discursivas)

// ============ EDITOR AVANÇADO DE QUESTÕES ============
let questoesParaEditar = [];

let editoresAtivos = {};

let imagensCarregadas = {};

// ============================================
// HELPERS LOCAIS (discursivas)
// ============================================
function _stripHtml(html) {
    if (!html) return '';
    return String(html).replace(/<[^>]*>/g, '').replace(/&nbsp;/g, ' ').trim();
}

function _isDiscursiva(questao) {
    return questao && questao.tipo === 'discursiva';
}

function _normalizarQuestaoParaEditor(questao, index) {
    const base = {
        pergunta: questao.pergunta || '<p>Digite aqui a pergunta da questão...</p>',
        explicacao: questao.explicacao || '<p>Explique por que esta resposta está correta...</p>',
        dificuldade: questao.dificuldade || 'media',
        tags: questao.tags || [],
        imagens: questao.imagens || [],
        temLatex: questao.temLatex || false,
        _id: questao._id || `temp-${index}`
    };

    if (questao.tipo === 'discursiva') {
        return {
            ...base,
            tipo: 'discursiva',
            respostaEsperada: questao.respostaEsperada || '<p>Resposta esperada (modelo)...</p>',
            palavrasChave: Array.isArray(questao.palavrasChave) ? [...questao.palavrasChave] : [],
            pontuacaoMaxima: questao.pontuacaoMaxima != null ? Number(questao.pontuacaoMaxima) : 10,
            linhasResposta: questao.linhasResposta != null ? Number(questao.linhasResposta) : 8
        };
    }

    return {
        ...base,
        tipo: 'multipla_escolha',
        opcoes: questao.opcoes || [
            '<p>Resposta correta</p>',
            '<p>Resposta incorreta</p>',
            '<p>Resposta incorreta</p>',
            '<p>Resposta incorreta</p>',
            '<p>Resposta incorreta</p>'
        ],
        respostaCorreta: questao.respostaCorreta !== undefined ? questao.respostaCorreta : 0
    };
}

// ============================================
// ABRIR EDITOR
// ============================================
async function abrirEdicaoQuestoesPreview() {
    if (!provaGerada || !provaGerada.questoes || provaGerada.questoes.length === 0) {
        mostrarAlerta('mostrarAlertaGeralProva', '⚠️ Nenhuma prova gerada para editar', 'info');
        return;
    }
    
    try {
        const token = localStorage.getItem('auth_token');
        const response = await fetch(`/api/provas/${provaGerada.id}`, {
            headers: { 'Authorization': `Bearer ${token}` }
        });
        
        if (response.ok) {
            const data = await response.json();
            if (data.success && data.prova.publicada) {
                mostrarAlerta('mostrarAlertaGeralProva', 
                    '❌ Esta prova já foi publicada e não pode ser editada.\n' +
                    'Crie uma nova prova para fazer alterações.', 
                    'error');
                return;
            }
        }
    } catch (error) {
        console.warn('Não foi possível verificar status da prova:', error);
    }
    
    console.log('✅ Abrindo editor avançado de questões...');
    
    questoesParaEditar = JSON.parse(JSON.stringify(provaGerada.questoes));
    
    questoesParaEditar = questoesParaEditar.map((questao, index) =>
        _normalizarQuestaoParaEditor(questao, index)
    );
    
    console.log('📝 Preparando editor com', questoesParaEditar.length, 'questões');
    
    let modal = document.getElementById('modalEditorAvancado');
    if (!modal) {
        modal = document.createElement('div');
        modal.className = 'modal';
        modal.id = 'modalEditorAvancado';
        document.body.appendChild(modal);
    }
    
    modal.innerHTML = `
        <div class="modal-content" style="max-width: 1000px; max-height: 95vh; width: 95%; padding: 0; overflow: hidden;">
            <div class="modal-header" style="position: sticky; top: 0; background: white; z-index: 100; border-bottom: 1px solid #e5e7eb; padding: 15px 20px;">
                <h3 style="margin: 0; color: var(--gray-800); display: flex; align-items: center; gap: 10px;">
                    <i class="fas fa-edit" style="color: #f59e0b;"></i> 
                    <div>
                        <div>Editor Avançado de Questões</div>
                        <div style="font-size: 0.9rem; font-weight: normal; color: #6b7280; margin-top: 5px;">
                            "${provaGerada.titulo || 'Prova Gerada'}" • Suporte a MC + discursivas, imagens e fórmulas
                        </div>
                    </div>
                </h3>
                <button class="modal-close" onclick="fecharEditorAvancado()" style="font-size: 1.5rem; background: none; border: none; cursor: pointer;">&times;</button>
            </div>
            
            <div style="padding: 0; height: calc(95vh - 70px); display: flex; flex-direction: column;">
                <div style="background: #f8fafc; padding: 15px 20px; border-bottom: 1px solid #e5e7eb; display: flex; gap: 10px; flex-wrap: wrap;">
                    <button onclick="adicionarNovaQuestaoEditor()" 
                            style="padding: 8px 16px; background: #4f46e5; color: white; border: none; border-radius: 6px; cursor: pointer; font-weight: 600; display: flex; align-items: center; gap: 8px;">
                        <i class="fas fa-plus-circle"></i> Nova MC
                    </button>
                    
                    <button onclick="adicionarNovaQuestaoDiscursiva()" 
                            style="padding: 8px 16px; background: #f59e0b; color: white; border: none; border-radius: 6px; cursor: pointer; font-weight: 600; display: flex; align-items: center; gap: 8px;">
                        <i class="fas fa-pen-fancy"></i> Nova Discursiva
                    </button>
                    
                    <button onclick="visualizarProvaEditada()" 
                            style="padding: 8px 16px; background: #3b82f6; color: white; border: none; border-radius: 6px; cursor: pointer; font-weight: 600; display: flex; align-items: center; gap: 8px;">
                        <i class="fas fa-eye"></i> Visualizar
                    </button>
                    
                    <div style="margin-left: auto; display: flex; gap: 10px;">
                        <button onclick="fecharEditorAvancado()" 
                                style="padding: 8px 16px; background: #6b7280; color: white; border: none; border-radius: 6px; cursor: pointer; font-weight: 600;">
                            Cancelar
                        </button>
                        <button onclick="salvarQuestoesEditadasAvancado()" 
                                style="padding: 8px 16px; background: #10b981; color: white; border: none; border-radius: 6px; cursor: pointer; font-weight: 600; display: flex; align-items: center; gap: 8px;">
                            <i class="fas fa-save"></i> Salvar Tudo
                        </button>
                    </div>
                </div>
                
                <div id="mostrarAlertaGeralEditorAvancado" class="mostrarAlertaGeral" style="display: none; margin: 0; border-radius: 0;"></div>
                
                <div style="background: #f1f5f9; padding: 10px 20px; border-bottom: 1px solid #e5e7eb;">
                    <div style="display: flex; align-items: center; gap: 15px; overflow-x: auto;">
                        <span style="font-weight: 600; color: #4b5563; white-space: nowrap;">Navegar:</span>
                        <div id="navegacaoQuestoes" style="display: flex; gap: 5px;">
                        </div>
                    </div>
                </div>
                
                <div id="containerEditorQuestoes" style="flex: 1; overflow-y: auto; padding: 20px;">
                </div>
            </div>
        </div>
    `;
    
    carregarNavegacaoQuestoes();
    await carregarQuestoesEditorAvancado();
    
    modal.style.display = 'flex';
}

// ============================================
// NAVEGAÇÃO
// ============================================
function carregarNavegacaoQuestoes() {
    const container = document.getElementById('navegacaoQuestoes');
    if (!container) return;
    
    let html = '';
    
    questoesParaEditar.forEach((questao, index) => {
        const temImagem = questao.imagens && questao.imagens.length > 0;
        const temLatex = questao.temLatex;
        const isDisc = _isDiscursiva(questao);
        
        html += `
            <button onclick="mostrarQuestaoEditor(${index})" 
                    class="btn-navegacao-questao" 
                    data-index="${index}"
                    title="${isDisc ? 'Discursiva' : 'Múltipla escolha'}"
                    style="padding: 8px 12px; background: white; border: 2px solid ${isDisc ? '#f59e0b' : '#e5e7eb'}; border-radius: 6px; cursor: pointer; font-weight: 600; color: #4b5563; min-width: 40px; display: flex; align-items: center; gap: 5px; white-space: nowrap;">
                ${index + 1}
                ${isDisc ? '<i class="fas fa-pen-fancy" style="color: #f59e0b; font-size: 0.8rem;"></i>' : ''}
                ${temImagem ? '<i class="fas fa-image" style="color: #8b5cf6; font-size: 0.8rem;"></i>' : ''}
                ${temLatex ? '<i class="fas fa-square-root-alt" style="color: #ef4444; font-size: 0.8rem;"></i>' : ''}
            </button>
        `;
    });
    
    html += `
        <button onclick="adicionarNovaQuestaoEditor()" 
                style="padding: 8px 12px; background: #4f46e5; color: white; border: none; border-radius: 6px; cursor: pointer; font-weight: 600; display: flex; align-items: center; gap: 5px; white-space: nowrap;">
            <i class="fas fa-plus"></i> MC
        </button>
        <button onclick="adicionarNovaQuestaoDiscursiva()" 
                style="padding: 8px 12px; background: #f59e0b; color: white; border: none; border-radius: 6px; cursor: pointer; font-weight: 600; display: flex; align-items: center; gap: 5px; white-space: nowrap;">
            <i class="fas fa-pen-fancy"></i> Disc
        </button>
    `;
    
    container.innerHTML = html;
    
    if (questoesParaEditar.length > 0) {
        setTimeout(() => mostrarQuestaoEditor(0), 100);
    }
}

async function carregarQuestoesEditorAvancado() {
    const container = document.getElementById('containerEditorQuestoes');
    if (!container) return;
    
    if (!questoesParaEditar || questoesParaEditar.length === 0) {
        container.innerHTML = `
            <div style="text-align: center; padding: 40px; color: #6b7280;">
                <i class="fas fa-question-circle" style="font-size: 2rem; margin-bottom: 10px;"></i>
                <p>Nenhuma questão para editar</p>
                <button onclick="adicionarNovaQuestaoEditor()" 
                        style="margin-top: 15px; padding: 10px 20px; background: #4f46e5; color: white; border: none; border-radius: 6px; cursor: pointer;">
                    Criar Primeira Questão
                </button>
            </div>
        `;
        return;
    }
    
    container.innerHTML = `
        <div style="text-align: center; padding: 20px; color: #6b7280;">
            <i class="fas fa-spinner fa-spin"></i>
            <p>Carregando editor...</p>
        </div>
    `;
    
    await mostrarQuestaoEditor(0);
}

// ============================================
// RENDER — MC
// ============================================
function _renderEditorMC(index, questao) {
    return `
        <div style="margin-bottom: 30px;">
            <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 15px;">
                <label style="font-weight: 700; color: #4b5563; font-size: 1.1rem;">
                    <i class="fas fa-question-circle"></i> Texto da Pergunta:
                </label>
                
                <div style="display: flex; gap: 10px;">
                    <button onclick="inserirFormulaMatematica(${index})" 
                            style="padding: 6px 12px; background: #fef3c7; color: #92400e; border: none; border-radius: 6px; cursor: pointer; font-weight: 600; display: flex; align-items: center; gap: 5px; font-size: 0.85rem;">
                        <i class="fas fa-square-root-alt"></i> Fórmula
                    </button>
                    
                    <button onclick="inserirImagemQuestao(${index}, 'pergunta')" 
                            style="padding: 6px 12px; background: #e0e7ff; color: #3730a3; border: none; border-radius: 6px; cursor: pointer; font-weight: 600; display: flex; align-items: center; gap: 5px; font-size: 0.85rem;">
                        <i class="fas fa-image"></i> Imagem
                    </button>
                    
                    <button onclick="inserirTabelaQuestao(${index})" 
                            style="padding: 6px 12px; background: #d1fae5; color: #065f46; border: none; border-radius: 6px; cursor: pointer; font-weight: 600; display: flex; align-items: center; gap: 5px; font-size: 0.85rem;">
                        <i class="fas fa-table"></i> Tabela
                    </button>
                </div>
            </div>
            
            <div id="editor-pergunta-${index}" class="editor-ckeditor" style="min-height: 150px; border: 1px solid #d1d5db; border-radius: 8px; overflow: hidden;">
                ${questao.pergunta || '<p>Digite aqui a pergunta da questão...</p>'}
            </div>
        </div>
        
        <div style="margin-bottom: 30px;">
            <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 15px;">
                <label style="font-weight: 700; color: #4b5563; font-size: 1.1rem;">
                    <i class="fas fa-list-ul"></i> Opções de Resposta:
                </label>
                
                <button onclick="adicionarOpcaoAvancada(${index})" 
                        style="padding: 8px 16px; background: #4f46e5; color: white; border: none; border-radius: 6px; cursor: pointer; font-weight: 600; display: flex; align-items: center; gap: 5px;">
                    <i class="fas fa-plus"></i> Nova Opção
                </button>
            </div>
            
            <div id="container-opcoes-${index}" style="display: flex; flex-direction: column; gap: 15px;">
                ${(questao.opcoes || []).map((opcao, opcaoIndex) => `
                    <div class="opcao-editor" data-opcao-index="${opcaoIndex}" style="border: 2px solid ${opcaoIndex === questao.respostaCorreta ? '#10b981' : '#e5e7eb'}; border-radius: 8px; overflow: hidden; background: ${opcaoIndex === questao.respostaCorreta ? '#f0fdf4' : 'white'}; transition: all 0.3s;">
                        <div style="display: flex; justify-content: space-between; align-items: center; padding: 12px 15px; background: ${opcaoIndex === questao.respostaCorreta ? '#d1fae5' : '#f8fafc'}; border-bottom: 1px solid ${opcaoIndex === questao.respostaCorreta ? '#10b981' : '#e5e7eb'};">
                            <div style="display: flex; align-items: center; gap: 15px;">
                                <span style="font-weight: 700; font-size: 1.2rem; color: ${opcaoIndex === questao.respostaCorreta ? '#065f46' : '#4b5563'};">
                                    ${String.fromCharCode(65 + opcaoIndex)}
                                </span>
                                
                                <div style="display: flex; gap: 8px;">
                                    <button onclick="marcarOpcaoCorreta(${index}, ${opcaoIndex})" 
                                            style="padding: 6px 12px; background: ${opcaoIndex === questao.respostaCorreta ? '#10b981' : '#e5e7eb'}; color: ${opcaoIndex === questao.respostaCorreta ? 'white' : '#4b5563'}; border: none; border-radius: 6px; cursor: pointer; font-weight: ${opcaoIndex === questao.respostaCorreta ? 'bold' : 'normal'}; display: flex; align-items: center; gap: 5px;">
                                        ${opcaoIndex === questao.respostaCorreta ? '<i class="fas fa-check-circle"></i> Correta' : 'Marcar como correta'}
                                    </button>
                                    
                                    <button onclick="inserirImagemQuestao(${index}, 'opcao', ${opcaoIndex})" 
                                            style="padding: 6px 12px; background: #e0e7ff; color: #3730a3; border: none; border-radius: 6px; cursor: pointer; display: flex; align-items: center; gap: 5px;">
                                        <i class="fas fa-image"></i>
                                    </button>
                                </div>
                            </div>
                            
                            <div style="display: flex; gap: 8px;">
                                ${opcaoIndex >= 2 ? `
                                    <button onclick="removerOpcaoAvancada(${index}, ${opcaoIndex})" 
                                            style="padding: 6px 10px; background: #fee2e2; color: #dc2626; border: none; border-radius: 6px; cursor: pointer;">
                                        <i class="fas fa-times"></i>
                                    </button>
                                ` : ''}
                            </div>
                        </div>
                        
                        <div id="editor-opcao-${index}-${opcaoIndex}" class="editor-ckeditor-opcao" style="min-height: 100px; padding: 15px;">
                            ${opcao || `<p>Texto da opção ${String.fromCharCode(65 + opcaoIndex)}...</p>`}
                        </div>
                    </div>
                `).join('')}
            </div>
        </div>
        
        <div style="margin-bottom: 20px;">
            <label style="font-weight: 700; color: #4b5563; font-size: 1.1rem; display: block; margin-bottom: 15px;">
                <i class="fas fa-lightbulb"></i> Explicação da Resposta (Opcional):
            </label>
            
            <div id="editor-explicacao-${index}" class="editor-ckeditor" style="min-height: 120px; border: 1px solid #d1d5db; border-radius: 8px; overflow: hidden;">
                ${questao.explicacao || '<p>Explique por que esta resposta está correta...</p>'}
            </div>
        </div>
    `;
}

// ============================================
// RENDER — DISCURSIVA
// ============================================
function _renderEditorDiscursiva(index, questao) {
    const palavras = (questao.palavrasChave || []).map((p, pIdx) => `
        <span class="palavra-chip" data-palavra-index="${pIdx}" style="display: inline-flex; align-items: center; gap: 6px; background: #eef2ff; color: #3730a3; border: 1px solid #c7d2fe; border-radius: 999px; padding: 4px 10px; font-size: 0.85rem; font-weight: 600;">
            ${p}
            <button onclick="removerPalavraChave(${index}, ${pIdx})" 
                    style="background: none; border: none; color: #4338ca; cursor: pointer; padding: 0; font-size: 0.9rem; line-height: 1;">
                &times;
            </button>
        </span>
    `).join('');

    return `
        <div style="background: #fffbeb; border: 1px solid #fcd34d; border-radius: 8px; padding: 10px 15px; margin-bottom: 20px; color: #92400e; font-size: 0.9rem;">
            <i class="fas fa-pen-fancy"></i>
            <strong> Questão discursiva:</strong> o aluno responderá com texto livre. Você fará a correção depois, atribuindo pontos a cada resposta.
        </div>

        <div style="margin-bottom: 30px;">
            <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 15px;">
                <label style="font-weight: 700; color: #4b5563; font-size: 1.1rem;">
                    <i class="fas fa-question-circle"></i> Enunciado da Pergunta:
                </label>
                
                <div style="display: flex; gap: 10px;">
                    <button onclick="inserirFormulaMatematica(${index})" 
                            style="padding: 6px 12px; background: #fef3c7; color: #92400e; border: none; border-radius: 6px; cursor: pointer; font-weight: 600; display: flex; align-items: center; gap: 5px; font-size: 0.85rem;">
                        <i class="fas fa-square-root-alt"></i> Fórmula
                    </button>
                    
                    <button onclick="inserirImagemQuestao(${index}, 'pergunta')" 
                            style="padding: 6px 12px; background: #e0e7ff; color: #3730a3; border: none; border-radius: 6px; cursor: pointer; font-weight: 600; display: flex; align-items: center; gap: 5px; font-size: 0.85rem;">
                        <i class="fas fa-image"></i> Imagem
                    </button>
                </div>
            </div>
            
            <div id="editor-pergunta-${index}" class="editor-ckeditor" style="min-height: 150px; border: 1px solid #d1d5db; border-radius: 8px; overflow: hidden;">
                ${questao.pergunta || '<p>Digite aqui a pergunta discursiva...</p>'}
            </div>
        </div>

        <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 15px; margin-bottom: 25px;">
            <div>
                <label style="font-weight: 700; color: #4b5563; display: block; margin-bottom: 6px;">
                    <i class="fas fa-list-ol"></i> Linhas para resposta:
                </label>
                <input type="number" min="3" max="30" id="linhasResposta-${index}" class="form-control"
                       value="${questao.linhasResposta || 8}"
                       style="width: 100%; padding: 8px 12px; border: 1px solid #d1d5db; border-radius: 6px;">
            </div>
            <div>
                <label style="font-weight: 700; color: #4b5563; display: block; margin-bottom: 6px;">
                    <i class="fas fa-star"></i> Pontuação máxima:
                </label>
                <input type="number" min="1" max="100" id="pontuacaoMaxima-${index}" class="form-control"
                       value="${questao.pontuacaoMaxima || 10}"
                       style="width: 100%; padding: 8px 12px; border: 1px solid #d1d5db; border-radius: 6px;">
            </div>
        </div>

        <div style="margin-bottom: 25px;">
            <label style="font-weight: 700; color: #4b5563; font-size: 1.1rem; display: block; margin-bottom: 15px;">
                <i class="fas fa-check-double"></i> Resposta Esperada (modelo para correção):
            </label>
            <div id="editor-resposta-esperada-${index}" class="editor-ckeditor" style="min-height: 120px; border: 1px solid #d1d5db; border-radius: 8px; overflow: hidden;">
                ${questao.respostaEsperada || '<p>Descreva aqui o que o aluno precisa responder para ganhar a nota máxima...</p>'}
            </div>
        </div>

        <div style="margin-bottom: 25px;">
            <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 10px;">
                <label style="font-weight: 700; color: #4b5563;">
                    <i class="fas fa-key"></i> Palavras-chave (sugestão de correção):
                </label>
                <button onclick="adicionarPalavraChave(${index})" 
                        style="padding: 6px 12px; background: #4f46e5; color: white; border: none; border-radius: 6px; cursor: pointer; font-weight: 600; display: flex; align-items: center; gap: 5px; font-size: 0.85rem;">
                    <i class="fas fa-plus"></i> Adicionar
                </button>
            </div>
            <div id="container-palavras-${index}" style="display: flex; flex-wrap: wrap; gap: 8px; min-height: 40px; padding: 8px; background: #f9fafb; border: 1px dashed #d1d5db; border-radius: 8px;">
                ${palavras || '<span style="color: #9ca3af; font-size: 0.9rem;">Nenhuma palavra-chave cadastrada</span>'}
            </div>
        </div>

        <div style="margin-bottom: 20px;">
            <label style="font-weight: 700; color: #4b5563; font-size: 1.1rem; display: block; margin-bottom: 15px;">
                <i class="fas fa-lightbulb"></i> Explicação / Critérios de correção (Opcional):
            </label>
            <div id="editor-explicacao-${index}" class="editor-ckeditor" style="min-height: 120px; border: 1px solid #d1d5db; border-radius: 8px; overflow: hidden;">
                ${questao.explicacao || '<p>O que a resposta deve conter para ser considerada completa...</p>'}
            </div>
        </div>
    `;
}

// ============================================
// RENDER — GERAL (mostra questão)
// ============================================
async function mostrarQuestaoEditor(index) {
    if (!questoesParaEditar[index]) return;
    
    const container = document.getElementById('containerEditorQuestoes');
    if (!container) return;
    
    const questao = questoesParaEditar[index];
    const questaoId = `questao-${index}`;
    const isDisc = _isDiscursiva(questao);
    
    document.querySelectorAll('.btn-navegacao-questao').forEach(btn => {
        btn.style.background = 'white';
        btn.style.borderColor = btn.title === 'Discursiva' ? '#f59e0b' : '#e5e7eb';
        btn.style.color = '#4b5563';
    });
    
    const btnAtivo = document.querySelector(`.btn-navegacao-questao[data-index="${index}"]`);
    if (btnAtivo) {
        btnAtivo.style.background = isDisc ? '#f59e0b' : '#4f46e5';
        btnAtivo.style.borderColor = isDisc ? '#f59e0b' : '#4f46e5';
        btnAtivo.style.color = 'white';
    }
    
    const badgeTipo = isDisc
        ? `<span style="background: #f59e0b; color: white; padding: 2px 10px; border-radius: 12px; font-size: 0.85rem;">
              <i class="fas fa-pen-fancy"></i> Discursiva
           </span>`
        : `<span style="background: #4f46e5; color: white; padding: 2px 10px; border-radius: 12px; font-size: 0.85rem;">
              <i class="fas fa-list-ul"></i> Múltipla Escolha
           </span>`;
    
    const corpo = isDisc
        ? _renderEditorDiscursiva(index, questao)
        : _renderEditorMC(index, questao);
    
    const html = `
        <div id="${questaoId}" class="editor-questao-container" data-tipo="${questao.tipo}" style="max-width: 900px; margin: 0 auto;">
            <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 25px; padding-bottom: 15px; border-bottom: 2px solid #e5e7eb;">
                <div>
                    <h3 style="margin: 0; color: #4b5563; display: flex; align-items: center; gap: 10px;">
                        <span style="background: ${isDisc ? '#f59e0b' : '#4f46e5'}; color: white; padding: 2px 12px; border-radius: 12px; font-size: 1rem;">
                            Questão ${index + 1}
                        </span>
                        ${badgeTipo}
                        <span style="font-size: 0.9rem; color: #6b7280;">
                            (${index + 1} de ${questoesParaEditar.length})
                        </span>
                    </h3>
                </div>
                
                <div style="display: flex; gap: 10px;">
                    <button onclick="alternarTipoQuestao(${index})" 
                            title="${isDisc ? 'Converter para múltipla escolha' : 'Converter para discursiva'}"
                            style="padding: 8px 12px; background: #e0e7ff; color: #3730a3; border: none; border-radius: 6px; cursor: pointer; font-weight: 600; display: flex; align-items: center; gap: 5px;">
                        <i class="fas fa-exchange-alt"></i>
                    </button>
                    <button onclick="removerQuestaoEditor(${index})" 
                            style="padding: 8px 12px; background: #fee2e2; color: #dc2626; border: none; border-radius: 6px; cursor: pointer; font-weight: 600; display: flex; align-items: center; gap: 5px;">
                        <i class="fas fa-trash"></i> Remover
                    </button>
                    
                    ${index > 0 ? `
                        <button onclick="moverQuestaoEditor(${index}, 'cima')" 
                                style="padding: 8px 12px; background: #e5e7eb; color: #4b5563; border: none; border-radius: 6px; cursor: pointer; display: flex; align-items: center; gap: 5px;">
                            <i class="fas fa-arrow-up"></i>
                        </button>
                    ` : ''}
                    
                    ${index < questoesParaEditar.length - 1 ? `
                        <button onclick="moverQuestaoEditor(${index}, 'baixo')" 
                                style="padding: 8px 12px; background: #e5e7eb; color: #4b5563; border: none; border-radius: 6px; cursor: pointer; display: flex; align-items: center; gap: 5px;">
                            <i class="fas fa-arrow-down"></i>
                        </button>
                    ` : ''}
                </div>
            </div>
            
            ${corpo}
            
            <div style="margin-top: 30px; padding-top: 20px; border-top: 1px solid #e5e7eb;">
                <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(200px, 1fr)); gap: 20px;">
                    <div>
                        <label style="display: block; margin-bottom: 8px; font-weight: 600; color: #4b5563;">
                            <i class="fas fa-chart-line"></i> Dificuldade:
                        </label>
                        <select id="dificuldade-questao-${index}" class="form-control" style="width: 100%;">
                            <option value="facil" ${questao.dificuldade === 'facil' ? 'selected' : ''}>Fácil</option>
                            <option value="media" ${!questao.dificuldade || questao.dificuldade === 'media' ? 'selected' : ''}>Médio</option>
                            <option value="dificil" ${questao.dificuldade === 'dificil' ? 'selected' : ''}>Difícil</option>
                        </select>
                    </div>
                    
                    <div>
                        <label style="display: block; margin-bottom: 8px; font-weight: 600; color: #4b5563;">
                            <i class="fas fa-tags"></i> Tópicos (separados por vírgula):
                        </label>
                        <input type="text" 
                            id="tags-questao-${index}" 
                            class="form-control" 
                            value="${questao.tags ? questao.tags.join(', ') : ''}"
                            placeholder="Ex: matemática, álgebra, equações">
                    </div>
                </div>
            </div>
            
            ${questao.imagens && questao.imagens.length > 0 ? `
                <div style="margin-top: 25px; padding-top: 20px; border-top: 1px solid #e5e7eb;">
                    <h4 style="color: #4b5563; margin-bottom: 15px; display: flex; align-items: center; gap: 10px;">
                        <i class="fas fa-images"></i> Imagens desta Questão
                    </h4>
                    
                    <div id="galeria-imagens-${index}" style="display: flex; flex-wrap: wrap; gap: 15px;">
                        ${questao.imagens.map((img, imgIndex) => `
                            <div style="position: relative; border: 1px solid #e5e7eb; border-radius: 8px; overflow: hidden; width: 120px;">
                                <img src="${img.url || img}" 
                                    style="width: 100%; height: 80px; object-fit: cover;">
                                <div style="padding: 8px; background: #f8fafc; font-size: 0.8rem; color: #6b7280; word-break: break-all;">
                                    ${img.nome || `Imagem ${imgIndex + 1}`}
                                </div>
                                <button onclick="removerImagemQuestao(${index}, ${imgIndex})" 
                                        style="position: absolute; top: 5px; right: 5px; background: rgba(239, 68, 68, 0.9); color: white; border: none; border-radius: 50%; width: 24px; height: 24px; cursor: pointer; display: flex; align-items: center; justify-content: center; font-size: 0.8rem;">
                                    <i class="fas fa-times"></i>
                                </button>
                            </div>
                        `).join('')}
                    </div>
                </div>
            ` : ''}
            
            <div style="display: flex; justify-content: space-between; margin-top: 40px; padding-top: 20px; border-top: 1px solid #e5e7eb;">
                ${index > 0 ? `
                    <button onclick="mostrarQuestaoEditor(${index - 1})" 
                            style="padding: 10px 20px; background: #e5e7eb; color: #4b5563; border: none; border-radius: 6px; cursor: pointer; font-weight: 600; display: flex; align-items: center; gap: 8px;">
                        <i class="fas fa-arrow-left"></i> Questão Anterior
                    </button>
                ` : '<div></div>'}
                
                ${index < questoesParaEditar.length - 1 ? `
                    <button onclick="mostrarQuestaoEditor(${index + 1})" 
                            style="padding: 10px 20px; background: #4f46e5; color: white; border: none; border-radius: 6px; cursor: pointer; font-weight: 600; display: flex; align-items: center; gap: 8px;">
                        Próxima Questão <i class="fas fa-arrow-right"></i>
                    </button>
                ` : '<div></div>'}
            </div>
        </div>
    `;
    
    container.innerHTML = html;
    
    await inicializarEditoresQuestao(index);
    
    if (typeof MathJax !== 'undefined') {
        MathJax.typesetPromise();
    }
}

// ============================================
// INICIALIZAR EDITORES
// ============================================
async function inicializarEditoresQuestao(index) {
    try {
        const questao = questoesParaEditar[index];
        if (!questao) return;
        
        const isDisc = _isDiscursiva(questao);
        
        // Editor da pergunta
        const perguntaElement = document.getElementById(`editor-pergunta-${index}`);
        if (perguntaElement) {
            perguntaElement.setAttribute('contenteditable', 'true');
            perguntaElement.style.cssText = `
                min-height: 150px;
                border: 1px solid #d1d5db;
                border-radius: 8px;
                padding: 15px;
                background: white;
                outline: none;
                overflow-y: auto;
                font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
                font-size: 1rem;
                line-height: 1.5;
            `;
            perguntaElement.addEventListener('input', function() {
                questao.pergunta = this.innerHTML;
            });
            adicionarBarraFerramentas(perguntaElement, index, 'pergunta');
        }
        
        if (isDisc) {
            // Resposta esperada
            const respElement = document.getElementById(`editor-resposta-esperada-${index}`);
            if (respElement) {
                respElement.setAttribute('contenteditable', 'true');
                respElement.style.cssText = `
                    min-height: 120px;
                    border: 1px solid #d1d5db;
                    border-radius: 8px;
                    padding: 15px;
                    background: white;
                    outline: none;
                    overflow-y: auto;
                    font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
                    font-size: 0.95rem;
                    line-height: 1.5;
                `;
                respElement.addEventListener('input', function() {
                    questao.respostaEsperada = this.innerHTML;
                });
                adicionarBarraFerramentas(respElement, index, 'resposta-esperada');
            }
            
            // Pontuação e linhas
            const linhasInput = document.getElementById(`linhasResposta-${index}`);
            if (linhasInput) {
                linhasInput.addEventListener('input', function() {
                    let v = parseInt(this.value, 10);
                    if (isNaN(v)) v = 8;
                    v = Math.max(3, Math.min(30, v));
                    questao.linhasResposta = v;
                });
            }
            const pontInput = document.getElementById(`pontuacaoMaxima-${index}`);
            if (pontInput) {
                pontInput.addEventListener('input', function() {
                    let v = parseInt(this.value, 10);
                    if (isNaN(v)) v = 10;
                    v = Math.max(1, Math.min(100, v));
                    questao.pontuacaoMaxima = v;
                });
            }
        } else {
            // Opções MC
            const opcoes = questao.opcoes || [];
            for (let opcaoIndex = 0; opcaoIndex < opcoes.length; opcaoIndex++) {
                const opcaoElement = document.getElementById(`editor-opcao-${index}-${opcaoIndex}`);
                if (opcaoElement) {
                    opcaoElement.setAttribute('contenteditable', 'true');
                    opcaoElement.style.cssText = `
                        min-height: 100px;
                        padding: 15px;
                        outline: none;
                        font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
                        font-size: 0.95rem;
                        line-height: 1.5;
                    `;
                    opcaoElement.addEventListener('input', function() {
                        if (questao.opcoes && questao.opcoes[opcaoIndex] !== undefined) {
                            questao.opcoes[opcaoIndex] = this.innerHTML;
                        }
                    });
                }
            }
        }
        
        // Explicação
        const explicacaoElement = document.getElementById(`editor-explicacao-${index}`);
        if (explicacaoElement) {
            explicacaoElement.setAttribute('contenteditable', 'true');
            explicacaoElement.style.cssText = `
                min-height: 120px;
                border: 1px solid #d1d5db;
                border-radius: 8px;
                padding: 15px;
                background: white;
                outline: none;
                overflow-y: auto;
                font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
                font-size: 0.95rem;
                line-height: 1.5;
            `;
            explicacaoElement.addEventListener('input', function() {
                questao.explicacao = this.innerHTML;
            });
            adicionarBarraFerramentas(explicacaoElement, index, 'explicacao');
        }
        
        configurarControlesQuestao(index);
        
    } catch (error) {
        console.error('❌ Erro ao inicializar editores:', error);
        mostrarAlertaEditor('⚠️ Editores configurados em modo básico. Recursos avançados limitados.', 'warning');
    }
}

// ============================================
// BARRA DE FERRAMENTAS
// ============================================
function adicionarBarraFerramentas(elementoEditor, questaoIndex, tipo) {
    const toolbar = document.createElement('div');
    toolbar.style.cssText = `
        display: flex;
        gap: 5px;
        padding: 8px;
        background: #f8fafc;
        border-bottom: 1px solid #e5e7eb;
        border-radius: 8px 8px 0 0;
        flex-wrap: wrap;
    `;
    
    const botoes = [
        { icon: 'bold', title: 'Negrito', cmd: 'bold' },
        { icon: 'italic', title: 'Itálico', cmd: 'italic' },
        { icon: 'underline', title: 'Sublinhado', cmd: 'underline' },
        { icon: 'list-ul', title: 'Lista', cmd: 'insertUnorderedList' },
        { icon: 'list-ol', title: 'Lista numerada', cmd: 'insertOrderedList' },
        { icon: 'link', title: 'Link', cmd: 'createLink' },
        { icon: 'image', title: 'Imagem', onclick: () => inserirImagemQuestao(questaoIndex, tipo) }
    ];
    
    botoes.forEach(botao => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.title = botao.title;
        btn.innerHTML = `<i class="fas fa-${botao.icon}"></i>`;
        btn.style.cssText = `
            width: 32px;
            height: 32px;
            border: 1px solid #d1d5db;
            background: white;
            border-radius: 4px;
            cursor: pointer;
            display: flex;
            align-items: center;
            justify-content: center;
            color: #4b5563;
            transition: all 0.2s;
        `;
        
        btn.addEventListener('mouseenter', () => { btn.style.background = '#f3f4f6'; });
        btn.addEventListener('mouseleave', () => { btn.style.background = 'white'; });
        
        if (botao.onclick) {
            btn.addEventListener('click', botao.onclick);
        } else {
            btn.addEventListener('click', (e) => {
                e.preventDefault();
                elementoEditor.focus();
                document.execCommand(botao.cmd, false, null);
            });
        }
        
        toolbar.appendChild(btn);
    });
    
    elementoEditor.parentNode.insertBefore(toolbar, elementoEditor);
    
    elementoEditor.addEventListener('focus', () => { toolbar.style.display = 'flex'; });
    elementoEditor.addEventListener('blur', () => {
        setTimeout(() => {
            if (!toolbar.contains(document.activeElement) && document.activeElement !== elementoEditor) {
                toolbar.style.display = 'none';
            }
        }, 200);
    });
    
    toolbar.style.display = 'none';
}

function configurarControlesQuestao(index) {
    const selectDificuldade = document.getElementById(`dificuldade-questao-${index}`);
    if (selectDificuldade) {
        selectDificuldade.addEventListener('change', function() {
            if (questoesParaEditar[index]) {
                questoesParaEditar[index].dificuldade = this.value;
            }
        });
    }
    
    const inputTags = document.getElementById(`tags-questao-${index}`);
    if (inputTags) {
        inputTags.addEventListener('input', function() {
            if (questoesParaEditar[index]) {
                const tags = this.value.split(',').map(tag => tag.trim()).filter(tag => tag);
                questoesParaEditar[index].tags = tags;
            }
        });
    }
}

function destruirEditoresQuestao(index) {
    const perguntaEditor = document.getElementById(`editor-pergunta-${index}`);
    if (perguntaEditor) perguntaEditor.removeEventListener('input', perguntaEditor._listener);
    
    const explicacaoEditor = document.getElementById(`editor-explicacao-${index}`);
    if (explicacaoEditor) explicacaoEditor.removeEventListener('input', explicacaoEditor._listener);
}

// ============================================
// ADICIONAR QUESTÕES
// ============================================
function adicionarNovaQuestaoEditor() {
    const novaQuestao = {
        tipo: 'multipla_escolha',
        pergunta: '<p>Digite aqui a nova pergunta...</p>',
        opcoes: [
            '<p>Resposta correta</p>',
            '<p>Resposta incorreta</p>',
            '<p>Resposta incorreta</p>',
            '<p>Resposta incorreta</p>',
            '<p>Resposta incorreta</p>'
        ],
        respostaCorreta: 0,
        explicacao: '<p>Explique por que esta resposta está correta...</p>',
        dificuldade: 'media',
        tags: [],
        imagens: [],
        temLatex: false
    };
    
    questoesParaEditar.push(novaQuestao);
    carregarNavegacaoQuestoes();
    
    const novoIndex = questoesParaEditar.length - 1;
    mostrarQuestaoEditor(novoIndex);
    
    const container = document.getElementById('containerEditorQuestoes');
    if (container) container.scrollTop = 0;
}

function adicionarNovaQuestaoDiscursiva() {
    const novaQuestao = {
        tipo: 'discursiva',
        pergunta: '<p>Digite aqui a pergunta discursiva...</p>',
        respostaEsperada: '<p>Resposta esperada (modelo para correção)...</p>',
        palavrasChave: [],
        pontuacaoMaxima: 10,
        linhasResposta: 8,
        explicacao: '<p>O que a resposta deve conter para ser considerada completa...</p>',
        dificuldade: 'media',
        tags: [],
        imagens: [],
        temLatex: false
    };
    
    questoesParaEditar.push(novaQuestao);
    carregarNavegacaoQuestoes();
    
    const novoIndex = questoesParaEditar.length - 1;
    mostrarQuestaoEditor(novoIndex);
    
    const container = document.getElementById('containerEditorQuestoes');
    if (container) container.scrollTop = 0;
}

// ============================================
// ALTERNAR TIPO
// ============================================
function alternarTipoQuestao(index) {
    const q = questoesParaEditar[index];
    if (!q) return;
    
    if (_isDiscursiva(q)) {
        // Discursiva → MC
        if (!confirm('Converter esta questão discursiva em múltipla escolha?\nA resposta esperada e as palavras-chave serão mantidas apenas como explicação.')) return;
        
        questoesParaEditar[index] = {
            tipo: 'multipla_escolha',
            pergunta: q.pergunta,
            explicacao: q.explicacao || (q.respostaEsperada ? `<p><strong>Resposta modelo:</strong> ${q.respostaEsperada}</p>` : ''),
            dificuldade: q.dificuldade,
            tags: q.tags || [],
            imagens: q.imagens || [],
            temLatex: q.temLatex || false,
            _id: q._id,
            opcoes: ['<p>Resposta correta</p>', '<p>Resposta incorreta</p>', '<p>Resposta incorreta</p>', '<p>Resposta incorreta</p>', '<p>Resposta incorreta</p>'],
            respostaCorreta: 0
        };
    } else {
        // MC → Discursiva
        if (!confirm('Converter esta questão de múltipla escolha em discursiva?\nAs alternativas serão descartadas.')) return;
        
        questoesParaEditar[index] = {
            tipo: 'discursiva',
            pergunta: q.pergunta,
            explicacao: q.explicacao || '',
            dificuldade: q.dificuldade,
            tags: q.tags || [],
            imagens: q.imagens || [],
            temLatex: q.temLatex || false,
            _id: q._id,
            respostaEsperada: '<p>Descreva a resposta esperada...</p>',
            palavrasChave: [],
            pontuacaoMaxima: 10,
            linhasResposta: 8
        };
    }
    
    carregarNavegacaoQuestoes();
    mostrarQuestaoEditor(index);
}

// ============================================
// REMOVER / MOVER
// ============================================
async function removerQuestaoEditor(index) {
    if (!questoesParaEditar || questoesParaEditar.length === 0) {
        mostrarAlertaEditor('❌ Não há questões para remover', 'error');
        return;
    }
    
    if (index < 0 || index >= questoesParaEditar.length) {
        mostrarAlertaEditor(`❌ Índice da questão inválido`, 'error');
        return;
    }
    
    if (questoesParaEditar.length <= 1) {
        mostrarAlertaEditor('❌ A prova deve ter pelo menos uma questão.', 'error');
        return;
    }
    
    const confirmacao = await confirm(`Tem certeza que deseja remover a Questão ${index + 1}?\n\nEsta ação não pode ser desfeita.`);
    if (!confirmacao) return;
    
    try {
        limparEditoresQuestao(index);
        questoesParaEditar.splice(index, 1);
        atualizarNavegacaoQuestoes();
        
        let novaQuestaoIndex;
        if (index > 0) {
            novaQuestaoIndex = index - 1;
        } else if (questoesParaEditar.length > 0) {
            novaQuestaoIndex = 0;
        } else {
            mostrarAlertaEditor('❌ Todas as questões foram removidas. Fechando editor...', 'error');
            setTimeout(() => fecharEditorAvancado(), 2000);
            return;
        }
        
        mostrarQuestaoEditor(novaQuestaoIndex);
        mostrarAlertaEditor(`✅ Questão removida com sucesso!`, 'success');
        
        if (window.provaGerada && window.provaGerada.questoes) {
            window.provaGerada.questoes = [...questoesParaEditar];
        }
    } catch (error) {
        console.error('❌ Erro ao remover questão:', error);
        mostrarAlertaEditor(`❌ Erro ao remover questão: ${error.message}`, 'error');
    }
}

function atualizarNavegacaoQuestoes() {
    const container = document.getElementById('navegacaoQuestoes');
    if (!container) return;
    
    let html = '';
    
    questoesParaEditar.forEach((questao, index) => {
        const temImagem = questao.imagens && questao.imagens.length > 0;
        const temLatex = questao.temLatex;
        const isDisc = _isDiscursiva(questao);
        
        html += `
            <button onclick="mostrarQuestaoEditor(${index})" 
                    class="btn-navegacao-questao" 
                    data-index="${index}"
                    title="${isDisc ? 'Discursiva' : 'Múltipla escolha'}"
                    style="padding: 8px 12px; background: white; border: 2px solid ${isDisc ? '#f59e0b' : '#e5e7eb'}; border-radius: 6px; cursor: pointer; font-weight: 600; color: #4b5563; min-width: 40px; display: flex; align-items: center; gap: 5px; white-space: nowrap;">
                ${index + 1}
                ${isDisc ? '<i class="fas fa-pen-fancy" style="color: #f59e0b; font-size: 0.8rem;"></i>' : ''}
                ${temImagem ? '<i class="fas fa-image" style="color: #8b5cf6; font-size: 0.8rem;"></i>' : ''}
                ${temLatex ? '<i class="fas fa-square-root-alt" style="color: #ef4444; font-size: 0.8rem;"></i>' : ''}
            </button>
        `;
    });
    
    html += `
        <button onclick="adicionarNovaQuestaoEditor()" 
                style="padding: 8px 12px; background: #4f46e5; color: white; border: none; border-radius: 6px; cursor: pointer; font-weight: 600; display: flex; align-items: center; gap: 5px; white-space: nowrap;">
            <i class="fas fa-plus"></i> MC
        </button>
        <button onclick="adicionarNovaQuestaoDiscursiva()" 
                style="padding: 8px 12px; background: #f59e0b; color: white; border: none; border-radius: 6px; cursor: pointer; font-weight: 600; display: flex; align-items: center; gap: 5px; white-space: nowrap;">
            <i class="fas fa-pen-fancy"></i> Disc
        </button>
    `;
    
    container.innerHTML = html;
    
    const questaoAtiva = document.querySelector('.editor-questao-container');
    if (questaoAtiva && questaoAtiva.id) {
        const match = questaoAtiva.id.match(/questao-(\d+)/);
        if (match) {
            const indexAtivo = parseInt(match[1]);
            const btnAtivo = container.querySelector(`[data-index="${indexAtivo}"]`);
            if (btnAtivo) {
                const isDisc = _isDiscursiva(questoesParaEditar[indexAtivo]);
                btnAtivo.style.background = isDisc ? '#f59e0b' : '#4f46e5';
                btnAtivo.style.borderColor = isDisc ? '#f59e0b' : '#4f46e5';
                btnAtivo.style.color = 'white';
            }
        }
    }
}

function limparEditoresQuestao(index) {
    const ids = [
        `editor-pergunta-${index}`,
        `editor-explicacao-${index}`,
        `editor-resposta-esperada-${index}`,
        `toolbar-pergunta-${index}`,
        `toolbar-explicacao-${index}`,
        `toolbar-resposta-esperada-${index}`
    ];
    
    const questao = questoesParaEditar[index];
    if (questao && questao.opcoes) {
        for (let i = 0; i < questao.opcoes.length; i++) {
            ids.push(`editor-opcao-${index}-${i}`);
        }
    }
    
    ids.forEach(id => {
        const elemento = document.getElementById(id);
        if (elemento && elemento.parentNode) {
            const clone = elemento.cloneNode(false);
            elemento.parentNode.replaceChild(clone, elemento);
        }
    });
    
    [`dificuldade-questao-${index}`, `tags-questao-${index}`].forEach(id => {
        const controle = document.getElementById(id);
        if (controle) controle.replaceWith(controle.cloneNode(true));
    });
}

function moverQuestaoEditor(index, direcao) {
    if (direcao === 'cima' && index > 0) {
        destruirEditoresQuestao(index);
        destruirEditoresQuestao(index - 1);
        
        const temp = questoesParaEditar[index];
        questoesParaEditar[index] = questoesParaEditar[index - 1];
        questoesParaEditar[index - 1] = temp;
        
        carregarNavegacaoQuestoes();
        mostrarQuestaoEditor(index - 1);
        
    } else if (direcao === 'baixo' && index < questoesParaEditar.length - 1) {
        destruirEditoresQuestao(index);
        destruirEditoresQuestao(index + 1);
        
        const temp = questoesParaEditar[index];
        questoesParaEditar[index] = questoesParaEditar[index + 1];
        questoesParaEditar[index + 1] = temp;
        
        carregarNavegacaoQuestoes();
        mostrarQuestaoEditor(index + 1);
    }
}

// ============================================
// OPÇÕES MC
// ============================================
function marcarOpcaoCorreta(questaoIndex, opcaoIndex) {
    if (_isDiscursiva(questoesParaEditar[questaoIndex])) return;
    if (questoesParaEditar[questaoIndex]) {
        questoesParaEditar[questaoIndex].respostaCorreta = opcaoIndex;
        
        const opcaoElement = document.querySelector(`.opcao-editor[data-opcao-index="${opcaoIndex}"]`);
        if (opcaoElement) {
            document.querySelectorAll(`#container-opcoes-${questaoIndex} .opcao-editor`).forEach(el => {
                el.style.borderColor = '#e5e7eb';
                el.style.background = 'white';
                const btn = el.querySelector('button');
                if (btn) {
                    btn.style.background = '#e5e7eb';
                    btn.style.color = '#4b5563';
                    btn.innerHTML = 'Marcar como correta';
                }
            });
            
            opcaoElement.style.borderColor = '#10b981';
            opcaoElement.style.background = '#f0fdf4';
            const btnCorreta = opcaoElement.querySelector('button');
            if (btnCorreta) {
                btnCorreta.style.background = '#10b981';
                btnCorreta.style.color = 'white';
                btnCorreta.innerHTML = '<i class="fas fa-check-circle"></i> Correta';
            }
        }
    }
}

function adicionarOpcaoAvancada(questaoIndex) {
    if (_isDiscursiva(questoesParaEditar[questaoIndex])) {
        mostrarAlertaEditor('❌ Questão discursiva não tem alternativas.', 'error');
        return;
    }
    if (questoesParaEditar[questaoIndex]) {
        const numOpcoes = questoesParaEditar[questaoIndex].opcoes.length;
        if (numOpcoes >= 5) {
            mostrarAlertaEditor('❌ Limite de 5 opções por questão.', 'error');
            return;
        }
        
        const novaLetra = String.fromCharCode(65 + numOpcoes);
        questoesParaEditar[questaoIndex].opcoes.push(`<p>Texto da opção ${novaLetra}...</p>`);
        
        destruirEditoresQuestao(questaoIndex);
        mostrarQuestaoEditor(questaoIndex);
    }
}

function removerOpcaoAvancada(questaoIndex, opcaoIndex) {
    if (_isDiscursiva(questoesParaEditar[questaoIndex])) return;
    if (questoesParaEditar[questaoIndex] && questoesParaEditar[questaoIndex].opcoes.length > 2) {
        if (opcaoIndex === questoesParaEditar[questaoIndex].respostaCorreta) {
            questoesParaEditar[questaoIndex].respostaCorreta = 0;
        } else if (opcaoIndex < questoesParaEditar[questaoIndex].respostaCorreta) {
            questoesParaEditar[questaoIndex].respostaCorreta--;
        }
        
        if (editoresCKEditor[`opcao-${questaoIndex}-${opcaoIndex}`]) {
            editoresCKEditor[`opcao-${questaoIndex}-${opcaoIndex}`].destroy();
            delete editoresCKEditor[`opcao-${questaoIndex}-${opcaoIndex}`];
        }
        
        questoesParaEditar[questaoIndex].opcoes.splice(opcaoIndex, 1);
        mostrarQuestaoEditor(questaoIndex);
    }
}

// ============================================
// PALAVRAS-CHAVE (discursivas)
// ============================================
function adicionarPalavraChave(index) {
    const q = questoesParaEditar[index];
    if (!_isDiscursiva(q)) return;
    
    const palavra = prompt('Digite a palavra-chave:');
    if (!palavra) return;
    
    const limpa = palavra.trim();
    if (!limpa) return;
    
    if (!Array.isArray(q.palavrasChave)) q.palavrasChave = [];
    if (q.palavrasChave.some(p => String(p).toLowerCase() === limpa.toLowerCase())) {
        mostrarAlertaEditor('⚠️ Essa palavra-chave já está cadastrada.', 'warning');
        return;
    }
    
    q.palavrasChave.push(limpa);
    mostrarQuestaoEditor(index);
}

function removerPalavraChave(index, palavraIndex) {
    const q = questoesParaEditar[index];
    if (!_isDiscursiva(q) || !Array.isArray(q.palavrasChave)) return;
    
    q.palavrasChave.splice(palavraIndex, 1);
    mostrarQuestaoEditor(index);
}

// ============================================
// IMAGENS
// ============================================
function getEditorId(questaoIndex, tipo, opcaoIndex = null) {
    if (tipo === 'pergunta') return `editor-pergunta-${questaoIndex}`;
    if (tipo === 'opcao' && opcaoIndex !== null) return `editor-opcao-${questaoIndex}-${opcaoIndex}`;
    if (tipo === 'explicacao') return `editor-explicacao-${questaoIndex}`;
    if (tipo === 'resposta-esperada') return `editor-resposta-esperada-${questaoIndex}`;
    return null;
}

function inserirImagemQuestao(questaoIndex, tipo, opcaoIndex = null) {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'image/*,.jpg,.jpeg,.png,.gif,.webp';
    input.style.display = 'none';
    document.body.appendChild(input);
    
    input.onchange = async (e) => {
        const file = e.target.files[0];
        if (!file) { input.remove(); return; }
        
        if (file.size > 5 * 1024 * 1024) {
            mostrarAlertaEditor('❌ A imagem deve ter no máximo 5MB.', 'error');
            input.remove();
            return;
        }
        
        const tiposPermitidos = ['image/jpeg', 'image/png', 'image/gif', 'image/webp'];
        if (!tiposPermitidos.includes(file.type)) {
            mostrarAlertaEditor('❌ Tipo de imagem não suportado. Use JPEG, PNG, GIF ou WebP.', 'error');
            input.remove();
            return;
        }
        
        try {
            mostrarAlertaEditor('📤 Enviando imagem...', 'info');
            
            const token = localStorage.getItem('auth_token');
            if (!token) throw new Error('Token de autenticação não encontrado');
            
            const formData = new FormData();
            formData.append('imagem', file);
            
            const response = await fetch('/api/upload/imagem', {
                method: 'POST',
                headers: { 'Authorization': `Bearer ${token}` },
                body: formData
            });
            
            if (!response.ok) throw new Error(`Erro ${response.status}: ${response.statusText}`);
            
            const data = await response.json();
            if (!data.success) throw new Error(data.error || 'Erro ao enviar imagem');
            
            let editorElement;
            if (tipo === 'pergunta') editorElement = document.getElementById(`editor-pergunta-${questaoIndex}`);
            else if (tipo === 'opcao' && opcaoIndex !== null) editorElement = document.getElementById(`editor-opcao-${questaoIndex}-${opcaoIndex}`);
            else if (tipo === 'explicacao') editorElement = document.getElementById(`editor-explicacao-${questaoIndex}`);
            else if (tipo === 'resposta-esperada') editorElement = document.getElementById(`editor-resposta-esperada-${questaoIndex}`);
            
            if (!editorElement) throw new Error('Editor não encontrado');
            
            editorElement.focus();
            
            const imgElement = document.createElement('img');
            imgElement.src = data.url;
            imgElement.alt = data.nome;
            imgElement.style.cssText = 'max-width: 100%; max-height: 300px; display: block; margin: 10px 0; border-radius: 4px; border: 1px solid #e5e7eb; box-shadow: 0 2px 4px rgba(0,0,0,0.1);';
            
            editorElement.appendChild(imgElement);
            editorElement.appendChild(document.createElement('br'));
            
            const questao = questoesParaEditar[questaoIndex];
            if (!questao.imagens) questao.imagens = [];
            
            questao.imagens.push({
                url: data.url,
                nome: data.nome,
                nomeArquivo: data.nomeArquivo,
                tamanho: data.tamanho,
                tipo: data.tipo,
                dataUpload: data.dataUpload,
                posicao: tipo,
                opcaoIndex
            });
            
            atualizarGaleriaImagens(questaoIndex);
            mostrarAlertaEditor('✅ Imagem adicionada com sucesso!', 'success');
            
        } catch (error) {
            console.error('❌ Erro no upload:', error);
            mostrarAlertaEditor(`❌ Erro: ${error.message}`, 'error');
        } finally {
            setTimeout(() => { if (input.parentNode) input.remove(); }, 100);
        }
    };
    
    input.click();
}

async function removerImagemQuestao(questaoIndex, imgIndex) {
    const confirmar = await confirm('🗑️ Remover esta imagem da questão?');
    if (!confirmar) return;
    
    const questao = questoesParaEditar[questaoIndex];
    if (!questao || !questao.imagens || !questao.imagens[imgIndex]) return;
    
    try {
        const imagemRemovida = questao.imagens[imgIndex];
        questao.imagens.splice(imgIndex, 1);
        
        const editores = [
            document.getElementById(`editor-pergunta-${questaoIndex}`),
            document.getElementById(`editor-explicacao-${questaoIndex}`),
            document.getElementById(`editor-resposta-esperada-${questaoIndex}`)
        ];
        
        if (questao.opcoes) {
            for (let i = 0; i < questao.opcoes.length; i++) {
                const opcaoEditor = document.getElementById(`editor-opcao-${questaoIndex}-${i}`);
                if (opcaoEditor) editores.push(opcaoEditor);
            }
        }
        
        editores.forEach(editor => {
            if (editor) {
                editor.querySelectorAll('img').forEach(img => {
                    if (img.src.includes(imagemRemovida.url) ||
                        img.src.endsWith(imagemRemovida.nomeArquivo) ||
                        img.src.includes(imagemRemovida.nome)) {
                        img.remove();
                    }
                });
            }
        });
        
        atualizarGaleriaImagens(questaoIndex);
        mostrarAlertaEditor('🗑️ Imagem removida com sucesso!', 'success');
    } catch (error) {
        console.error('❌ Erro ao remover imagem:', error);
        mostrarAlertaEditor('❌ Erro ao remover imagem', 'error');
    }
}

function atualizarGaleriaImagens(questaoIndex) {
    const questao = questoesParaEditar[questaoIndex];
    if (!questao) return;
    
    let galeria = document.getElementById(`galeria-imagens-${questaoIndex}`);
    
    if (!galeria) {
        const container = document.getElementById(`questao-${questaoIndex}`);
        if (container) {
            const divImagens = document.createElement('div');
            divImagens.id = `galeria-imagens-${questaoIndex}`;
            divImagens.style.cssText = 'display: flex; flex-wrap: wrap; gap: 15px; margin-top: 20px; padding-top: 20px; border-top: 1px solid #e5e7eb;';
            container.appendChild(divImagens);
            galeria = divImagens;
        }
    }
    
    if (!galeria) return;
    
    if (!questao.imagens || questao.imagens.length === 0) {
        galeria.style.display = 'none';
        galeria.innerHTML = '';
        return;
    }
    
    galeria.style.display = 'flex';
    
    let html = '';
    questao.imagens.forEach((img, imgIndex) => {
        const nomeExibicao = img.nome || `Imagem ${imgIndex + 1}`;
        const nomeTruncado = nomeExibicao.length > 15 ? nomeExibicao.substring(0, 15) + '...' : nomeExibicao;
        
        let badge = '';
        if (img.posicao === 'pergunta') badge = '<span style="background: #3b82f6; color: white; padding: 2px 6px; border-radius: 4px; font-size: 0.7rem;">Pergunta</span>';
        else if (img.posicao === 'opcao') badge = `<span style="background: #8b5cf6; color: white; padding: 2px 6px; border-radius: 4px; font-size: 0.7rem;">Opção ${String.fromCharCode(65 + (img.opcaoIndex || 0))}</span>`;
        else if (img.posicao === 'explicacao') badge = '<span style="background: #10b981; color: white; padding: 2px 6px; border-radius: 4px; font-size: 0.7rem;">Explicação</span>';
        else if (img.posicao === 'resposta-esperada') badge = '<span style="background: #f59e0b; color: white; padding: 2px 6px; border-radius: 4px; font-size: 0.7rem;">Resposta</span>';
        
        html += `
            <div style="position: relative; border: 1px solid #e5e7eb; border-radius: 8px; overflow: hidden; width: 140px; background: #f8fafc; box-shadow: 0 2px 4px rgba(0,0,0,0.05);">
                <div style="position: relative; height: 100px; background: #f1f5f9; display: flex; align-items: center; justify-content: center;">
                    <img src="${img.url}" style="max-width: 100%; max-height: 100px; object-fit: contain;" alt="${nomeExibicao}">
                </div>
                <div style="padding: 8px;">
                    <div style="font-size: 0.8rem; color: #4b5563; font-weight: 600; margin-bottom: 4px; word-break: break-all;">${nomeTruncado}</div>
                    <div style="margin-bottom: 8px;">${badge}</div>
                    <button onclick="removerImagemQuestao(${questaoIndex}, ${imgIndex})" 
                            style="width: 100%; padding: 4px 8px; background: #ef4444; color: white; border: none; border-radius: 4px; cursor: pointer; font-size: 0.75rem;">
                        <i class="fas fa-trash"></i> Remover
                    </button>
                </div>
            </div>
        `;
    });
    
    galeria.innerHTML = html;
}

function inserirTabelaQuestao(questaoIndex) {
    const linhas = parseInt(prompt('Número de linhas:', '3')) || 3;
    const colunas = parseInt(prompt('Número de colunas:', '2')) || 2;
    
    const editor = editoresCKEditor[`pergunta-${questaoIndex}`];
    if (editor) {
        editor.execute('insertTable', { rows: linhas, columns: colunas, headingRows: 1 });
    } else {
        const el = document.getElementById(`editor-pergunta-${questaoIndex}`);
        if (el) {
            let html = '<table border="1" style="border-collapse:collapse; width:100%;"><tbody>';
            for (let i = 0; i < linhas; i++) {
                html += '<tr>';
                for (let j = 0; j < colunas; j++) {
                    html += `<td style="padding:6px; min-width:40px;">${i === 0 ? 'Cabeçalho' : ''}</td>`;
                }
                html += '</tr>';
            }
            html += '</tbody></table>';
            el.focus();
            document.execCommand('insertHTML', false, html);
            questoesParaEditar[questaoIndex].pergunta = el.innerHTML;
        }
    }
}

function inserirFormulaMatematica(questaoIndex) {
    const formula = prompt('Digite a fórmula matemática em LaTeX (ex: \\frac{a}{b} ou x^2 + y^2 = z^2):');
    if (!formula) return;
    
    const editor = editoresCKEditor[`pergunta-${questaoIndex}`];
    if (editor) {
        editor.model.change(writer => {
            const insertPosition = editor.model.document.selection.getFirstPosition();
            writer.insertText(`\\(${formula}\\)`, insertPosition);
        });
    } else {
        const el = document.getElementById(`editor-pergunta-${questaoIndex}`);
        if (el) {
            el.focus();
            document.execCommand('insertHTML', false, `\\(${formula}\\)`);
            questoesParaEditar[questaoIndex].pergunta = el.innerHTML;
        }
    }
}

// ============================================
// VISUALIZAR
// ============================================
function visualizarProvaEditada() {
    coletarDadosQuestoesEditadas();
    
    let modal = document.getElementById('modalVisualizacaoEditada');
    if (!modal) {
        modal = document.createElement('div');
        modal.className = 'modal';
        modal.id = 'modalVisualizacaoEditada';
        document.body.appendChild(modal);
    }
    
    let htmlVisualizacao = '<div style="max-width: 800px; margin: 0 auto; padding: 20px;">';
    htmlVisualizacao += '<h2 style="color: #4b5563; margin-bottom: 20px;">Pré-visualização da Prova Editada</h2>';
    
    questoesParaEditar.forEach((questao, index) => {
        const isDisc = _isDiscursiva(questao);
        const badge = isDisc
            ? '<span style="background:#f59e0b;color:white;padding:2px 8px;border-radius:10px;font-size:.75rem;margin-left:8px;">DISCURSIVA</span>'
            : '<span style="background:#4f46e5;color:white;padding:2px 8px;border-radius:10px;font-size:.75rem;margin-left:8px;">MC</span>';
        
        let corpo = '';
        if (isDisc) {
            corpo = `
                <div style="margin: 15px 0;">
                    <div style="font-size: 0.9rem; color: #6b7280; margin-bottom: 6px;">
                        <strong>Linhas:</strong> ${questao.linhasResposta || 8}
                        &nbsp;•&nbsp;
                        <strong>Pontuação máx.:</strong> ${questao.pontuacaoMaxima || 10}
                    </div>
                    ${Array.isArray(questao.palavrasChave) && questao.palavrasChave.length ? `
                        <div style="font-size: 0.85rem; color: #3730a3;">
                            <strong>Palavras-chave:</strong> ${questao.palavrasChave.join(', ')}
                        </div>
                    ` : ''}
                    <div style="margin-top: 10px; padding: 10px; background: #f9fafb; border-left: 3px solid #f59e0b; font-size: 0.85rem; color: #4b5563;">
                        <strong>Resposta esperada:</strong> ${_stripHtml(questao.respostaEsperada).substring(0, 200) || '(não definida)'}
                    </div>
                </div>
            `;
        } else {
            corpo = `
                <div style="margin: 15px 0;">
                    <strong>Opções:</strong>
                    <ul style="margin: 10px 0 0 20px;">
                        ${(questao.opcoes || []).map((opcao, opcaoIndex) => `
                            <li style="color: ${opcaoIndex === questao.respostaCorreta ? '#10b981' : '#6b7280'};">
                                ${String.fromCharCode(65 + opcaoIndex)}: ${_stripHtml(opcao).substring(0, 60)}${opcaoIndex === questao.respostaCorreta ? ' ✓' : ''}
                            </li>
                        `).join('')}
                    </ul>
                </div>
            `;
        }
        
        htmlVisualizacao += `
            <div style="margin-bottom: 30px; padding: 20px; border: 1px solid #e5e7eb; border-radius: 10px; background: white;">
                <h3 style="color: #4b5563; margin-bottom: 15px;">
                    <span style="background: ${isDisc ? '#f59e0b' : '#4f46e5'}; color: white; padding: 2px 10px; border-radius: 12px; margin-right: 10px;">${index + 1}</span>
                    ${_stripHtml(questao.pergunta).substring(0, 100) || 'Pergunta'}...
                    ${badge}
                </h3>
                ${corpo}
                <div style="font-size: 0.9rem; color: #6b7280; margin-top: 10px;">
                    Dificuldade: <span style="font-weight: 600; color: #4b5563;">${questao.dificuldade || 'Média'}</span>
                </div>
            </div>
        `;
    });
    
    htmlVisualizacao += '</div>';
    
    modal.innerHTML = `
        <div class="modal-content" style="max-width: 900px; max-height: 90vh; overflow-y: auto;">
            <div class="modal-header">
                <h3 style="margin: 0; color: var(--gray-800); display: flex; align-items: center; gap: 10px;">
                    <i class="fas fa-eye"></i> Visualização da Prova Editada
                </h3>
                <button class="modal-close" onclick="fecharModal('modalVisualizacaoEditada')">&times;</button>
            </div>
            ${htmlVisualizacao}
            <div style="padding: 20px; text-align: center; border-top: 1px solid #e5e7eb;">
                <button onclick="fecharModal('modalVisualizacaoEditada')" 
                        style="padding: 10px 30px; background: #4f46e5; color: white; border: none; border-radius: 6px; cursor: pointer; font-weight: 600;">
                    Fechar Visualização
                </button>
            </div>
        </div>
    `;
    
    modal.style.display = 'flex';
}

// ============================================
// COLETAR DADOS
// ============================================
function coletarDadosQuestoesEditadas() {
    questoesParaEditar.forEach((questao, index) => {
        const isDisc = _isDiscursiva(questao);
        
        const perguntaElement = document.getElementById(`editor-pergunta-${index}`);
        if (perguntaElement) questao.pergunta = perguntaElement.innerHTML;
        
        if (isDisc) {
            const respElement = document.getElementById(`editor-resposta-esperada-${index}`);
            if (respElement) questao.respostaEsperada = respElement.innerHTML;
            
            const linhasInput = document.getElementById(`linhasResposta-${index}`);
            if (linhasInput) {
                let v = parseInt(linhasInput.value, 10);
                if (isNaN(v)) v = 8;
                questao.linhasResposta = Math.max(3, Math.min(30, v));
            }
            const pontInput = document.getElementById(`pontuacaoMaxima-${index}`);
            if (pontInput) {
                let v = parseInt(pontInput.value, 10);
                if (isNaN(v)) v = 10;
                questao.pontuacaoMaxima = Math.max(1, Math.min(100, v));
            }
        } else {
            const opcoes = questao.opcoes || [];
            for (let opcaoIndex = 0; opcaoIndex < opcoes.length; opcaoIndex++) {
                const opcaoElement = document.getElementById(`editor-opcao-${index}-${opcaoIndex}`);
                if (opcaoElement) questao.opcoes[opcaoIndex] = opcaoElement.innerHTML;
            }
        }
        
        const explicacaoElement = document.getElementById(`editor-explicacao-${index}`);
        if (explicacaoElement) questao.explicacao = explicacaoElement.innerHTML;
        
        const selectDificuldade = document.getElementById(`dificuldade-questao-${index}`);
        if (selectDificuldade) questao.dificuldade = selectDificuldade.value;
        
        const inputTags = document.getElementById(`tags-questao-${index}`);
        if (inputTags) {
            questao.tags = inputTags.value.split(',').map(tag => tag.trim()).filter(tag => tag);
        }
    });
}

// ============================================
// SALVAR
// ============================================
async function salvarQuestoesEditadasAvancado() {
    try {
        coletarDadosQuestoesEditadas();
        
        // Validação
        for (let i = 0; i < questoesParaEditar.length; i++) {
            const q = questoesParaEditar[i];
            const perguntaLimpa = _stripHtml(q.pergunta);
            
            if (!perguntaLimpa || perguntaLimpa.length < 5) {
                mostrarAlertaEditor(`❌ A questão ${i + 1} precisa de uma pergunta válida (mínimo 5 caracteres).`, 'error');
                mostrarQuestaoEditor(i);
                return;
            }
            
            if (_isDiscursiva(q)) {
                const respLimpa = _stripHtml(q.respostaEsperada || '');
                if (!respLimpa || respLimpa.length < 5) {
                    mostrarAlertaEditor(`❌ A questão ${i + 1} (discursiva) precisa da resposta esperada (mínimo 5 caracteres).`, 'error');
                    mostrarQuestaoEditor(i);
                    return;
                }
                if (!q.pontuacaoMaxima || q.pontuacaoMaxima < 1) {
                    mostrarAlertaEditor(`❌ A questão ${i + 1}: pontuação máxima inválida.`, 'error');
                    mostrarQuestaoEditor(i);
                    return;
                }
                if (!q.linhasResposta || q.linhasResposta < 3) {
                    mostrarAlertaEditor(`❌ A questão ${i + 1}: número de linhas inválido (mínimo 3).`, 'error');
                    mostrarQuestaoEditor(i);
                    return;
                }
            } else {
                if (!q.opcoes || q.opcoes.length < 2) {
                    mostrarAlertaEditor(`❌ A questão ${i + 1} precisa de pelo menos 2 opções.`, 'error');
                    mostrarQuestaoEditor(i);
                    return;
                }
                for (let j = 0; j < q.opcoes.length; j++) {
                    if (!_stripHtml(q.opcoes[j])) {
                        mostrarAlertaEditor(`❌ A opção ${String.fromCharCode(65 + j)} da questão ${i + 1} está vazia.`, 'error');
                        mostrarQuestaoEditor(i);
                        return;
                    }
                }
                if (q.respostaCorreta < 0 || q.respostaCorreta >= q.opcoes.length) {
                    mostrarAlertaEditor(`❌ A questão ${i + 1} tem uma resposta correta inválida.`, 'error');
                    mostrarQuestaoEditor(i);
                    return;
                }
            }
        }
        
        if (!provaGerada || !provaGerada.id) {
            throw new Error('Prova não encontrada para atualização');
        }
        
        mostrarAlertaEditor('💾 Salvando alterações no servidor...', 'info');
        
        const token = localStorage.getItem('auth_token');
        
        // Prepara payload limpo
        const questoesPayload = questoesParaEditar.map(q => {
            const base = {
                tipo: q.tipo,
                pergunta: q.pergunta,
                explicacao: q.explicacao || '',
                dificuldade: q.dificuldade || 'media'
            };
            
            if (q._id && !String(q._id).startsWith('temp-')) base._id = q._id;
            
            if (_isDiscursiva(q)) {
                base.respostaEsperada = q.respostaEsperada || '';
                base.palavrasChave = Array.isArray(q.palavrasChave) ? q.palavrasChave : [];
                base.pontuacaoMaxima = Number(q.pontuacaoMaxima) || 10;
                base.linhasResposta = Number(q.linhasResposta) || 8;
            } else {
                base.opcoes = q.opcoes;
                base.respostaCorreta = q.respostaCorreta;
            }
            
            return base;
        });
        
        // 🔥 NOVO: Envia as flags de status para não zerar no backend
        const payload = {
            questoes: questoesPayload,
            // Pega o status atual que está no objeto provaGerada
            publicada: !!provaGerada.publicada,
            cancelada: !!provaGerada.cancelada
        };

        console.log('🔄 Enviando edições para:', `/api/provas/${provaGerada.id}/questoes`);
        console.log('📝 Questões:', questoesPayload.length);
        
        const response = await fetch(`/api/provas/${provaGerada.id}/questoes`, {
            method: 'PUT',
            headers: {
                'Authorization': `Bearer ${token}`,
                'Content-Type': 'application/json'
            },
            body: JSON.stringify(payload)
        });
        
        let data;
        try {
            data = await response.json();
        } catch (e) {
            throw new Error(`Resposta inválida do servidor: ${response.status}`);
        }
        
        if (!response.ok) {
            throw new Error(data.error || `Erro ${response.status}: ${response.statusText}`);
        }
        
        if (data.success) {
            provaGerada.questoes = [...questoesParaEditar];
            if (data.temDiscursivas != null) provaGerada.temDiscursivas = data.temDiscursivas;
            
            // Atualiza o status local se o backend retornou
            if (data.publicada !== undefined) provaGerada.publicada = data.publicada;
            if (data.cancelada !== undefined) provaGerada.cancelada = data.cancelada;
            
            mostrarPreviewQuestoes(provaGerada.questoes);
            arquivosOriginaisBackup = [...arquivosParaUpload];
            
            mostrarAlertaEditor('✅ Questões atualizadas com sucesso no servidor!', 'success');
            
            setTimeout(() => {
                fecharEditorAvancado();
                mostrarAlerta('mostrarAlertaGeralProva', '✅ Questões editadas com sucesso! A prova foi atualizada.', 'success');
            }, 1500);
        } else {
            throw new Error(data.error || 'Erro ao atualizar questões');
        }
        
    } catch (error) {
        console.error('❌ Erro ao salvar questões:', error);
        mostrarAlertaEditor(`❌ Erro ao salvar: ${error.message}`, 'error');
    }
}

// ============================================
// ALERTA / FECHAR
// ============================================
function mostrarAlertaEditor(mensagem, tipo = 'info') {
    const alerta = document.getElementById('mostrarAlertaGeralEditorAvancado');
    if (alerta) {
        alerta.innerHTML = `
            <div style="display: flex; align-items: center; gap: 10px;">
                <i class="fas fa-${tipo === 'success' ? 'check-circle' : tipo === 'error' ? 'exclamation-circle' : 'info-circle'}"></i>
                <div>${mensagem}</div>
            </div>
        `;
        alerta.className = `mostrarAlertaGeral mostrarAlertaGeral-${tipo}`;
        alerta.style.display = 'block';
        
        if (tipo !== 'error') {
            setTimeout(() => { alerta.style.display = 'none'; }, 3000);
        }
    }
}

function processarConteudoQuestao(conteudo) {
    if (!conteudo) return '';
    let processado = conteudo.replace(/\\\(([^)]+)\\\)/g, '<span class="math-inline">\\($1\\)</span>');
    processado = processado.replace(/\\\[([^\]]+)\\\]/g, '<div class="math-display">\\[$1\\]</div>');
    return processado;
}

function fecharEditorAvancado() {
    const editores = document.querySelectorAll('[contenteditable="true"]');
    editores.forEach(editor => editor.setAttribute('contenteditable', 'false'));
    
    document.removeEventListener('focusin', handleFocusIn);
    document.removeEventListener('keydown', handleKeyDown);
    
    const modal = document.getElementById('modalEditorAvancado');
    if (modal) {
        modal.style.transition = 'opacity 0.2s ease-out';
        modal.style.opacity = '0';
        setTimeout(() => {
            modal.style.display = 'none';
            modal.style.opacity = '1';
            modal.style.transition = '';
            modal.remove();
        }, 200);
    }
    
    questoesParaEditar = [];
}

function handleFocusIn(e) {}
function handleKeyDown(e) {}

// ============================================
// UTILITÁRIOS COMPLEMENTARES (mantidos)
// ============================================
async function verificarProvaEditavel(provaId) {
    try {
        const token = localStorage.getItem('auth_token');
        const response = await fetch(`/api/provas/${provaId}`, {
            headers: { 'Authorization': `Bearer ${token}` }
        });
        
        if (!response.ok) return { editavel: false, error: 'Não foi possível verificar a prova' };
        
        const data = await response.json();
        if (data.success) {
            return { editavel: !data.prova.publicada, publicada: data.prova.publicada, prova: data.prova };
        }
        return { editavel: false, publicada: false };
    } catch (error) {
        console.error('Erro ao verificar prova:', error);
        return { editavel: false, publicada: false, error: error.message };
    }
}

async function duplicarProvaParaEdicao(provaId) {
    try {
        const token = localStorage.getItem('auth_token');
        const response = await fetch(`/api/provas/${provaId}`, {
            headers: { 'Authorization': `Bearer ${token}` }
        });
        
        const data = await response.json();
        if (!data.success) throw new Error(data.error || 'Erro ao carregar prova');
        
        const provaOriginal = data.prova;
        const questoes = data.questoes || [];
        
        const novaProva = {
            turmaId: provaOriginal.turmaId,
            titulo: `${provaOriginal.titulo} (cópia)`,
            conteudo: provaOriginal.conteudo,
            tipoProva: provaOriginal.tipoProva || 'simples',
            quantidadeQuestoes: questoes.length,
            dificuldade: provaOriginal.dificuldade,
            questoesManuais: questoes,
            publicada: false
        };
        
        const createResponse = await fetch(`/api/turmas/${provaOriginal.turmaId}/prova-v2`, {
            method: 'POST',
            headers: {
                'Authorization': `Bearer ${token}`,
                'Content-Type': 'application/json'
            },
            body: JSON.stringify(novaProva)
        });
        
        const result = await createResponse.json();
        
        if (result.success) {
            mostrarAlerta('mostrarAlertaGeralMinhasProvas', '✅ Cópia da prova criada com sucesso! Agora você pode editá-la.', 'success');
            setTimeout(() => carregarProvasProfessor(), 2000);
            return result.provaId;
        }
        
        throw new Error(result.error || 'Erro ao duplicar prova');
    } catch (error) {
        console.error('Erro ao duplicar prova:', error);
        mostrarAlerta('mostrarAlertaGeralMinhasProvas', `❌ Erro ao duplicar: ${error.message}`, 'error');
        return null;
    }
}