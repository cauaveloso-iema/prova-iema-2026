// frontend/js/professor/editor-questoes.js (com suporte a discursivas + VALOR/PESO)
// Versão multi-turma EM MEMÓRIA — só persiste em Salvar/Publicar do nova-prova.js
// ✅ CORRIGIDO: usa window.provaGerada em todos os lugares (ponte entre scripts clássicos)

// ============ EDITOR AVANÇADO DE QUESTÕES ============
let questoesParaEditar = [];
let editoresAtivos = {};
let imagensCarregadas = {};

// ============================================
// 🔗 PONTE GLOBAL — garante que window.provaGerada exista
// ============================================
// Motivo: `let provaGerada` no topo de script clássico NÃO vira window.provaGerada.
// Resultado: cada arquivo tinha sua PRÓPRIA cópia isolada.
// Solução: sempre ler/escrever via window.provaGerada.
// ============================================
if (typeof window.provaGerada === 'undefined') {
    window.provaGerada = null;
}

// ============================================
// HELPERS LOCAIS
// ============================================
function _stripHtml(html) {
    if (!html) return '';
    return String(html).replace(/<[^>]*>/g, '').replace(/&nbsp;/g, ' ').trim();
}

// ============================================
// COLAGEM LIMPA (Ctrl+V nos editores de pergunta, alternativas, resposta e explicação)
// Remove estilos/fontes/cores do texto copiado de sites, Word, Docs etc.
// Se o conteúdo copiado for o CÓDIGO HTML (ex.: <span style="...">texto</span>),
// ele é convertido em texto formatado em vez de aparecer como código.
// ============================================

// Converte HTML "sujo" (colado de sites/Word/Docs) em HTML limpo: mantém só
// negrito, itálico, sublinhado, sub/sobrescrito, quebras, listas, tabelas e imagens.
// Remove style/class/font/span (cores, fontes, tamanhos) e qualquer script.
function limparHtmlColado(html) {
    const doc = new DOMParser().parseFromString(String(html), 'text/html');
    doc.querySelectorAll('script,style,head,meta,link,iframe,object,embed,noscript').forEach(n => n.remove());

    const esc = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    const BLOCOS = new Set(['P', 'DIV', 'H1', 'H2', 'H3', 'H4', 'H5', 'H6', 'BLOCKQUOTE', 'PRE', 'SECTION', 'ARTICLE']);

    const percorrer = (pai) => {
        let out = '';
        pai.childNodes.forEach(no => {
            if (no.nodeType === 3) { out += esc(no.nodeValue.replace(/\u00a0/g, ' ')); return; }
            if (no.nodeType !== 1) return;

            const tag = no.tagName;
            if (tag === 'BR') { out += '<br>'; return; }
            if (tag === 'IMG') {
                const src = no.getAttribute('src') || '';
                if (/^(data:image\/|https?:\/\/|\/)/i.test(src)) {
                    out += '<img src="' + src.replace(/"/g, '&quot;') + '" style="max-width:100%;">';
                }
                return;
            }

            let r = percorrer(no);
            const st = (no.getAttribute('style') || '').toLowerCase();

            if (tag === 'TABLE') return void (out += '<table border="1" style="border-collapse:collapse;">' + r + '</table>');
            if (tag === 'THEAD' || tag === 'TBODY') return void (out += '<' + tag.toLowerCase() + '>' + r + '</' + tag.toLowerCase() + '>');
            if (tag === 'TR') return void (out += '<tr>' + r + '</tr>');
            if (tag === 'TD' || tag === 'TH') return void (out += '<' + tag.toLowerCase() + ' style="padding:4px;">' + r + '</' + tag.toLowerCase() + '>');
            if (tag === 'UL' || tag === 'OL' || tag === 'LI') return void (out += '<' + tag.toLowerCase() + '>' + r + '</' + tag.toLowerCase() + '>');

            if (r.trim() !== '') {
                const negrito = (tag === 'B' || tag === 'STRONG') ? !/font-weight:\s*(normal|400)/.test(st) : /font-weight:\s*(bold|[6-9]00)/.test(st);
                const italico = tag === 'I' || tag === 'EM' || /font-style:\s*italic/.test(st);
                const sublinhado = tag === 'U' || /text-decoration[^;]*underline/.test(st);
                const sub = tag === 'SUB' || /vertical-align:\s*sub/.test(st);
                const sup = tag === 'SUP' || /vertical-align:\s*super/.test(st);
                if (sub) r = '<sub>' + r + '</sub>';
                if (sup) r = '<sup>' + r + '</sup>';
                if (sublinhado) r = '<u>' + r + '</u>';
                if (italico) r = '<i>' + r + '</i>';
                if (negrito) r = '<b>' + r + '</b>';
                if (BLOCOS.has(tag)) r += '<br>';
            }
            out += r;
        });
        return out;
    };

    return percorrer(doc.body).replace(/^(\s|<br>)+|(\s|<br>)+$/g, '');
}

(function instalarColagemLimpaEditor() {
    if (window.__colagemLimpaEditorInstalada) return;
    window.__colagemLimpaEditorInstalada = true;

    document.addEventListener('paste', function (ev) {
        const alvo = ev.target && ev.target.closest ? ev.target.closest('[contenteditable="true"]') : null;
        if (!alvo || !/^editor-/.test(alvo.id || '')) return;

        const cd = ev.clipboardData;
        if (!cd) return;
        const html = cd.getData('text/html');
        const texto = cd.getData('text/plain') || '';
        const pareceCodigoHtml = /<\/?[a-z][a-z0-9]*(\s[^>]*)?>/i.test(texto);

        let limpo;
        if (pareceCodigoHtml) {
            limpo = limparHtmlColado(texto.replace(/&nbsp;/g, ' '));
        } else if (html) {
            limpo = limparHtmlColado(html);
        } else if (texto) {
            limpo = texto.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/\r?\n/g, '<br>');
        } else {
            return; // nada de texto (ex.: imagem): deixa o comportamento padrão
        }

        ev.preventDefault();
        document.execCommand('insertHTML', false, limpo);
        // os listeners "input" existentes atualizam questao.pergunta / opcoes / etc.
        alvo.dispatchEvent(new Event('input', { bubbles: true }));
    }, true);
})();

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
        _id: questao._id || `temp-${index}`,
        valor: questao.valor != null ? Number(questao.valor) : (questao.tipo === 'discursiva' ? 10 : 1)
    };

    if (questao.tipo === 'discursiva') {
        return {
            ...base,
            tipo: 'discursiva',
            respostaEsperada: questao.respostaEsperada || '<p>Resposta esperada (modelo)...</p>',
            palavrasChave: Array.isArray(questao.palavrasChave) ? [...questao.palavrasChave] : [],
            pontuacaoMaxima: questao.pontuacaoMaxima != null ? Number(questao.pontuacaoMaxima) : (base.valor || 10),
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

function _obterProvaAtiva() {
    const pg = window.provaGerada;
    if (!pg) return null;
    const provas = pg.provasPorTurma || [];
    if (provas.length > 0) {
        return provas[pg.turmaPreviewAtiva || 0] || provas[0];
    }
    return null;
}

// ============================================
// ABRIR EDITOR
// ============================================
async function abrirEdicaoQuestoesPreview() {
    const pg = window.provaGerada;
    const provaAtiva = _obterProvaAtiva();
    const questoesBase = provaAtiva?.questoes || pg?.questoes || [];

    if (!pg || questoesBase.length === 0) {
        mostrarAlerta('mostrarAlertaGeralProva', '⚠️ Nenhuma prova gerada para editar', 'info');
        return;
    }

    console.log('✅ Abrindo editor avançado de questões (modo memória)...');

    questoesParaEditar = JSON.parse(JSON.stringify(questoesBase));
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

    const tituloProva = (window.provaGerada?.titulo) || 'Prova Gerada';

    modal.innerHTML = `
        <div class="modal-content" style="max-width: 1000px; height: 90vh; width: 95%; padding: 0; display: flex; flex-direction: column; overflow: hidden;">
            
            <!-- CABEÇALHO FIXO -->
            <div class="modal-header" style="flex-shrink: 0; background: white; border-bottom: 1px solid #e5e7eb; padding: 15px 20px; display: flex; justify-content: space-between; align-items: center;">
                <h3 style="margin: 0; color: var(--gray-800); display: flex; align-items: center; gap: 10px;">
                    <i class="fas fa-edit" style="color: #f59e0b;"></i>
                    <div>
                        <div>Editor Avançado de Questões</div>
                        <div style="font-size: 0.9rem; font-weight: normal; color: #6b7280; margin-top: 5px;">
                            "${tituloProva}" • Edição aplicada a TODAS as turmas
                        </div>
                    </div>
                </h3>
                <button class="modal-close" onclick="fecharEditorAvancado()" style="font-size: 1.5rem; background: none; border: none; cursor: pointer;">&times;</button>
            </div>

            <!-- BARRA DE FERRAMENTAS FIXA -->
            <div style="flex-shrink: 0; background: #f8fafc; padding: 15px 20px; border-bottom: 1px solid #e5e7eb; display: flex; gap: 10px; flex-wrap: wrap;">
                <button type="button" onclick="adicionarNovaQuestaoEditor()" style="padding: 8px 16px; background: #4f46e5; color: white; border: none; border-radius: 6px; cursor: pointer; font-weight: 600; display: flex; align-items: center; gap: 8px;">
                    <i class="fas fa-plus-circle"></i> Nova MC
                </button>
                <button type="button" onclick="adicionarNovaQuestaoDiscursiva()" style="padding: 8px 16px; background: #f59e0b; color: white; border: none; border-radius: 6px; cursor: pointer; font-weight: 600; display: flex; align-items: center; gap: 8px;">
                    <i class="fas fa-pen-fancy"></i> Nova Discursiva
                </button>
                <button type="button" onclick="visualizarProvaEditada()" style="padding: 8px 16px; background: #3b82f6; color: white; border: none; border-radius: 6px; cursor: pointer; font-weight: 600; display: flex; align-items: center; gap: 8px;">
                    <i class="fas fa-eye"></i> Visualizar
                </button>
                <div style="margin-left: auto; display: flex; gap: 10px;">
                    <button type="button" onclick="fecharEditorAvancado()" style="padding: 8px 16px; background: #6b7280; color: white; border: none; border-radius: 6px; cursor: pointer; font-weight: 600;">Cancelar</button>
                    <button type="button" onclick="salvarQuestoesEditadasAvancado()" style="padding: 8px 16px; background: #10b981; color: white; border: none; border-radius: 6px; cursor: pointer; font-weight: 600; display: flex; align-items: center; gap: 8px;">
                        <i class="fas fa-save"></i> Aplicar em todas as turmas
                    </button>
                </div>
            </div>

            <div id="mostrarAlertaGeralEditorAvancado" class="mostrarAlertaGeral" style="display: none; margin: 0; border-radius: 0; flex-shrink: 0;"></div>

            <!-- NAVEGAÇÃO FIXA -->
            <div style="flex-shrink: 0; background: #f1f5f9; padding: 10px 20px; border-bottom: 1px solid #e5e7eb;">
                <div style="display: flex; align-items: center; gap: 15px; overflow-x: auto;">
                    <span style="font-weight: 600; color: #4b5563; white-space: nowrap;">Navegar:</span>
                    <div id="navegacaoQuestoes" style="display: flex; gap: 5px;"></div>
                </div>
            </div>

            <!-- CONTEÚDO ROLÁVEL -->
            <div id="containerEditorQuestoes" style="flex: 1; overflow-y: auto; padding: 20px; min-height: 0;"></div>
            
            <!-- RODAPÉ FIXO -->
            <div id="rodapeNavegacaoEditor" style="flex-shrink: 0; background: white; border-top: 1px solid #e5e7eb; padding: 15px 20px; display: flex; justify-content: space-between; align-items: center;">
                <button type="button" onclick="navegarQuestaoEditor(-1)" id="btnAnteriorEditor" style="padding: 10px 20px; background: #e5e7eb; color: #374151; border: none; border-radius: 8px; font-weight: 600; cursor: pointer; display: flex; align-items: center; gap: 8px;">
                    <i class="fas fa-arrow-left"></i> Anterior
                </button>
                
                <span id="indicadorNavegacaoEditor" style="font-weight: 600; color: #6b7280;">
                    Questão 1 de ${questoesParaEditar.length}
                </span>

                <button type="button" onclick="navegarQuestaoEditor(1)" id="btnProximoEditor" style="padding: 10px 20px; background: #4f46e5; color: white; border: none; border-radius: 8px; font-weight: 600; cursor: pointer; display: flex; align-items: center; gap: 8px;">
                    Próximo <i class="fas fa-arrow-right"></i>
                </button>
            </div>
        </div>
    `;

    carregarNavegacaoQuestoes();
    await carregarQuestoesEditorAvancado();
    modal.style.display = 'flex';
    atualizarBotoesNavegacaoEditor();
}

// ============================================
// NAVEGAÇÃO (Anterior/Próximo)
// ============================================
let indiceQuestaoAtual = 0;

function navegarQuestaoEditor(direcao) {
    const novoIndice = indiceQuestaoAtual + direcao;
    if (novoIndice >= 0 && novoIndice < questoesParaEditar.length) {
        mostrarQuestaoEditor(novoIndice);
    }
}

function atualizarBotoesNavegacaoEditor() {
    const btnAnterior = document.getElementById('btnAnteriorEditor');
    const btnProximo = document.getElementById('btnProximoEditor');
    const indicador = document.getElementById('indicadorNavegacaoEditor');
    
    if (!btnAnterior || !btnProximo || !indicador) return;

    indicador.innerText = `Questão ${indiceQuestaoAtual + 1} de ${questoesParaEditar.length}`;

    if (indiceQuestaoAtual === 0) {
        btnAnterior.disabled = true;
        btnAnterior.style.opacity = '0.5';
        btnAnterior.style.cursor = 'not-allowed';
    } else {
        btnAnterior.disabled = false;
        btnAnterior.style.opacity = '1';
        btnAnterior.style.cursor = 'pointer';
    }

    if (indiceQuestaoAtual === questoesParaEditar.length - 1) {
        btnProximo.disabled = true;
        btnProximo.style.opacity = '0.5';
        btnProximo.style.cursor = 'not-allowed';
    } else {
        btnProximo.disabled = false;
        btnProximo.style.opacity = '1';
        btnProximo.style.cursor = 'pointer';
    }
}

function carregarNavegacaoQuestoes() {
    const container = document.getElementById('navegacaoQuestoes');
    if (!container) return;

    let html = '';

    questoesParaEditar.forEach((questao, index) => {
        const temImagem = questao.imagens && questao.imagens.length > 0;
        const temLatex = questao.temLatex;
        const isDisc = _isDiscursiva(questao);

        html += `
            <button type="button" onclick="mostrarQuestaoEditor(${index})" 
                    class="btn-navegacao-questao" 
                    data-index="${index}"
                    title="${isDisc ? 'Discursiva' : 'Múltipla escolha'} • Valor: ${questao.valor}"
                    style="padding: 8px 12px; background: white; border: 2px solid ${isDisc ? '#f59e0b' : '#e5e7eb'}; border-radius: 6px; cursor: pointer; font-weight: 600; color: #4b5563; min-width: 40px; display: flex; align-items: center; gap: 5px; white-space: nowrap;">
                ${index + 1}
                <span style="font-size:0.7rem;color:#6b7280;">(${questao.valor})</span>
                ${isDisc ? '<i class="fas fa-pen-fancy" style="color: #f59e0b; font-size: 0.8rem;"></i>' : ''}
                ${temImagem ? '<i class="fas fa-image" style="color: #8b5cf6; font-size: 0.8rem;"></i>' : ''}
                ${temLatex ? '<i class="fas fa-square-root-alt" style="color: #ef4444; font-size: 0.8rem;"></i>' : ''}
            </button>
        `;
    });

    html += `
        <button type="button" onclick="adicionarNovaQuestaoEditor()" 
                style="padding: 8px 12px; background: #4f46e5; color: white; border: none; border-radius: 6px; cursor: pointer; font-weight: 600; display: flex; align-items: center; gap: 5px; white-space: nowrap;">
            <i class="fas fa-plus"></i> MC
        </button>
        <button type="button" onclick="adicionarNovaQuestaoDiscursiva()" 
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
                <button type="button" onclick="adicionarNovaQuestaoEditor()" 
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
                    <button type="button" onclick="inserirFormulaMatematica(${index})" 
                            style="padding: 6px 12px; background: #fef3c7; color: #92400e; border: none; border-radius: 6px; cursor: pointer; font-weight: 600; display: flex; align-items: center; gap: 5px; font-size: 0.85rem;">
                        <i class="fas fa-square-root-alt"></i> Fórmula
                    </button>
                    <button type="button" onclick="inserirImagemQuestao(${index}, 'pergunta')" 
                            style="padding: 6px 12px; background: #e0e7ff; color: #3730a3; border: none; border-radius: 6px; cursor: pointer; font-weight: 600; display: flex; align-items: center; gap: 5px; font-size: 0.85rem;">
                        <i class="fas fa-image"></i> Imagem
                    </button>
                    <button type="button" onclick="inserirTabelaQuestao(${index})" 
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
                <button type="button" onclick="adicionarOpcaoAvancada(${index})" 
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
                                    <button type="button" onclick="marcarOpcaoCorreta(${index}, ${opcaoIndex})" 
                                            style="padding: 6px 12px; background: ${opcaoIndex === questao.respostaCorreta ? '#10b981' : '#e5e7eb'}; color: ${opcaoIndex === questao.respostaCorreta ? 'white' : '#4b5563'}; border: none; border-radius: 6px; cursor: pointer; font-weight: ${opcaoIndex === questao.respostaCorreta ? 'bold' : 'normal'}; display: flex; align-items: center; gap: 5px;">
                                        ${opcaoIndex === questao.respostaCorreta ? '<i class="fas fa-check-circle"></i> Correta' : 'Marcar como correta'}
                                    </button>
                                    <button type="button" onclick="inserirImagemQuestao(${index}, 'opcao', ${opcaoIndex})" 
                                            style="padding: 6px 12px; background: #e0e7ff; color: #3730a3; border: none; border-radius: 6px; cursor: pointer; display: flex; align-items: center; gap: 5px;">
                                        <i class="fas fa-image"></i>
                                    </button>
                                </div>
                            </div>
                            <div style="display: flex; gap: 8px;">
                                ${opcaoIndex >= 2 ? `
                                    <button type="button" onclick="removerOpcaoAvancada(${index}, ${opcaoIndex})" 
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
            <button type="button" onclick="removerPalavraChave(${index}, ${pIdx})" 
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
                    <button type="button" onclick="inserirFormulaMatematica(${index})" 
                            style="padding: 6px 12px; background: #fef3c7; color: #92400e; border: none; border-radius: 6px; cursor: pointer; font-weight: 600; display: flex; align-items: center; gap: 5px; font-size: 0.85rem;">
                        <i class="fas fa-square-root-alt"></i> Fórmula
                    </button>
                    <button type="button" onclick="inserirImagemQuestao(${index}, 'pergunta')" 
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
                    <i class="fas fa-star"></i> Valor da questão:
                </label>
                <input type="number" min="0.1" max="100" step="0.1" id="valor-questao-${index}" class="form-control"
                       value="${questao.valor}"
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
                <button type="button" onclick="adicionarPalavraChave(${index})" 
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

    indiceQuestaoAtual = index;

    const container = document.getElementById('containerEditorQuestoes');
    if (!container) return;

    const questao = questoesParaEditar[index];
    const questaoId = `questao-${index}`;
    const isDisc = _isDiscursiva(questao);

    document.querySelectorAll('.btn-navegacao-questao').forEach(btn => {
        btn.style.background = 'white';
        btn.style.borderColor = btn.title && btn.title.startsWith('Discursiva') ? '#f59e0b' : '#e5e7eb';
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
                            (${index + 1} de ${questoesParaEditar.length}) • <strong>Valor: ${questao.valor}</strong>
                        </span>
                    </h3>
                </div>
                <div style="display: flex; gap: 10px;">
                    <button type="button" onclick="alternarTipoQuestao(${index})" 
                            title="${isDisc ? 'Converter para múltipla escolha' : 'Converter para discursiva'}"
                            style="padding: 8px 12px; background: #e0e7ff; color: #3730a3; border: none; border-radius: 6px; cursor: pointer; font-weight: 600; display: flex; align-items: center; gap: 5px;">
                        <i class="fas fa-exchange-alt"></i>
                    </button>
                    <button type="button" onclick="removerQuestaoEditor(${index})" 
                            style="padding: 8px 12px; background: #fee2e2; color: #dc2626; border: none; border-radius: 6px; cursor: pointer; font-weight: 600; display: flex; align-items: center; gap: 5px;">
                        <i class="fas fa-trash"></i> Remover
                    </button>
                    ${index > 0 ? `
                        <button type="button" onclick="moverQuestaoEditor(${index}, 'cima')" 
                                style="padding: 8px 12px; background: #e5e7eb; color: #4b5563; border: none; border-radius: 6px; cursor: pointer; display: flex; align-items: center; gap: 5px;">
                            <i class="fas fa-arrow-up"></i>
                        </button>
                    ` : ''}
                    ${index < questoesParaEditar.length - 1 ? `
                        <button type="button" onclick="moverQuestaoEditor(${index}, 'baixo')" 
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
                            <i class="fas fa-star"></i> Valor/Peso desta questão:
                        </label>
                        <input type="number" min="0.1" max="100" step="0.1" 
                               id="valor-geral-questao-${index}" 
                               class="form-control" 
                               value="${questao.valor}"
                               style="width: 100%; padding: 8px 12px; border: 1px solid #d1d5db; border-radius: 6px; font-weight: 600;">
                        <small style="color: #6b7280; font-size: 0.8rem;">A nota final será proporcional à soma dos valores.</small>
                    </div>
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
                                <img src="${img.url || img}" style="width: 100%; height: 80px; object-fit: cover;">
                                <div style="padding: 8px; background: #f8fafc; font-size: 0.8rem; color: #6b7280; word-break: break-all;">
                                    ${img.nome || `Imagem ${imgIndex + 1}`}
                                </div>
                                <button type="button" onclick="removerImagemQuestao(${index}, ${imgIndex})" 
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
                    <button type="button" onclick="mostrarQuestaoEditor(${index - 1})" 
                            style="padding: 10px 20px; background: #e5e7eb; color: #4b5563; border: none; border-radius: 6px; cursor: pointer; font-weight: 600; display: flex; align-items: center; gap: 8px;">
                        <i class="fas fa-arrow-left"></i> Questão Anterior
                    </button>
                ` : '<div></div>'}
                ${index < questoesParaEditar.length - 1 ? `
                    <button type="button" onclick="mostrarQuestaoEditor(${index + 1})" 
                            style="padding: 10px 20px; background: #4f46e5; color: white; border: none; border-radius: 6px; cursor: pointer; font-weight: 600; display: flex; align-items: center; gap: 8px;">
                        Próxima Questão <i class="fas fa-arrow-right"></i>
                    </button>
                ` : '<div></div>'}
            </div>
        </div>
    `;

    container.innerHTML = html;
    await inicializarEditoresQuestao(index);
    atualizarBotoesNavegacaoEditor();

    if (typeof MathJax !== 'undefined' && MathJax.typesetPromise) {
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
                    font-size: 0.95rem;
                    line-height: 1.5;
                `;
                respElement.addEventListener('input', function() {
                    questao.respostaEsperada = this.innerHTML;
                });
                adicionarBarraFerramentas(respElement, index, 'resposta-esperada');
            }

            const linhasInput = document.getElementById(`linhasResposta-${index}`);
            if (linhasInput) {
                linhasInput.addEventListener('input', function() {
                    let v = parseInt(this.value, 10);
                    if (isNaN(v)) v = 8;
                    questao.linhasResposta = Math.max(3, Math.min(30, v));
                });
            }
            const valorDiscInput = document.getElementById(`valor-questao-${index}`);
            if (valorDiscInput) {
                valorDiscInput.addEventListener('input', function() {
                    let v = parseFloat(this.value);
                    if (isNaN(v) || v <= 0) v = 10;
                    questao.valor = Math.max(0.1, Math.min(100, v));
                    questao.pontuacaoMaxima = questao.valor;
                    atualizarValorGeral(index, v);
                });
            }
        } else {
            const opcoes = questao.opcoes || [];
            for (let opcaoIndex = 0; opcaoIndex < opcoes.length; opcaoIndex++) {
                const opcaoElement = document.getElementById(`editor-opcao-${index}-${opcaoIndex}`);
                if (opcaoElement) {
                    opcaoElement.setAttribute('contenteditable', 'true');
                    opcaoElement.style.cssText = `
                        min-height: 100px;
                        padding: 15px;
                        outline: none;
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
                font-size: 0.95rem;
                line-height: 1.5;
            `;
            explicacaoElement.addEventListener('input', function() {
                questao.explicacao = this.innerHTML;
            });
            adicionarBarraFerramentas(explicacaoElement, index, 'explicacao');
        }

        const valorGeralInput = document.getElementById(`valor-geral-questao-${index}`);
        if (valorGeralInput) {
            valorGeralInput.addEventListener('input', function() {
                let v = parseFloat(this.value);
                if (isNaN(v) || v <= 0) v = 1;
                questao.valor = Math.max(0.1, Math.min(100, v));
                if (isDisc) questao.pontuacaoMaxima = questao.valor;
                const valorDiscInput = document.getElementById(`valor-questao-${index}`);
                if (valorDiscInput) valorDiscInput.value = questao.valor;
                const btnNav = document.querySelector(`.btn-navegacao-questao[data-index="${index}"]`);
                if (btnNav) {
                    const spanValor = btnNav.querySelector('span');
                    if (spanValor) spanValor.textContent = `(${questao.valor})`;
                    btnNav.title = `${isDisc ? 'Discursiva' : 'Múltipla escolha'} • Valor: ${questao.valor}`;
                }
            });
        }

        configurarControlesQuestao(index);

    } catch (error) {
        console.error('❌ Erro ao inicializar editores:', error);
        mostrarAlertaEditor('⚠️ Editores configurados em modo básico.', 'warning');
    }
}

function atualizarValorGeral(index, valor) {
    const valorGeral = document.getElementById(`valor-geral-questao-${index}`);
    if (valorGeral) valorGeral.value = valor;
    const btnNav = document.querySelector(`.btn-navegacao-questao[data-index="${index}"]`);
    if (btnNav) {
        const spanValor = btnNav.querySelector('span');
        if (spanValor) spanValor.textContent = `(${valor})`;
        btnNav.title = `${_isDiscursiva(questoesParaEditar[index]) ? 'Discursiva' : 'Múltipla escolha'} • Valor: ${valor}`;
    }
}

// ============================================
// BARRA DE FERRAMENTAS
// ============================================
function adicionarBarraFerramentas(elementoEditor, questaoIndex, tipo) {
    const toolbar = document.createElement('div');
    toolbar.style.cssText = `
        display: flex; gap: 5px; padding: 8px; background: #f8fafc;
        border-bottom: 1px solid #e5e7eb; border-radius: 8px 8px 0 0; flex-wrap: wrap;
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
            width: 32px; height: 32px; border: 1px solid #d1d5db; background: white;
            border-radius: 4px; cursor: pointer; display: flex; align-items: center;
            justify-content: center; color: #4b5563; transition: all 0.2s;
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
            if (questoesParaEditar[index]) questoesParaEditar[index].dificuldade = this.value;
        });
    }
    const inputTags = document.getElementById(`tags-questao-${index}`);
    if (inputTags) {
        inputTags.addEventListener('input', function() {
            if (questoesParaEditar[index]) {
                questoesParaEditar[index].tags =
                    this.value.split(',').map(t => t.trim()).filter(Boolean);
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
    questoesParaEditar.push({
        tipo: 'multipla_escolha',
        pergunta: '<p>Digite aqui a nova pergunta...</p>',
        opcoes: ['<p>Resposta correta</p>', '<p>Resposta incorreta</p>', '<p>Resposta incorreta</p>', '<p>Resposta incorreta</p>', '<p>Resposta incorreta</p>'],
        respostaCorreta: 0,
        explicacao: '<p>Explique por que esta resposta está correta...</p>',
        dificuldade: 'media',
        tags: [], imagens: [], temLatex: false,
        valor: 1
    });
    carregarNavegacaoQuestoes();
    const novoIndex = questoesParaEditar.length - 1;
    mostrarQuestaoEditor(novoIndex);
    const container = document.getElementById('containerEditorQuestoes');
    if (container) container.scrollTop = 0;
}

function adicionarNovaQuestaoDiscursiva() {
    questoesParaEditar.push({
        tipo: 'discursiva',
        pergunta: '<p>Digite aqui a pergunta discursiva...</p>',
        respostaEsperada: '<p>Resposta esperada (modelo para correção)...</p>',
        palavrasChave: [],
        pontuacaoMaxima: 10,
        valor: 10,
        linhasResposta: 8,
        explicacao: '<p>O que a resposta deve conter para ser considerada completa...</p>',
        dificuldade: 'media',
        tags: [], imagens: [], temLatex: false
    });
    carregarNavegacaoQuestoes();
    const novoIndex = questoesParaEditar.length - 1;
    mostrarQuestaoEditor(novoIndex);
    const container = document.getElementById('containerEditorQuestoes');
    if (container) container.scrollTop = 0;
}

// ============================================
// ALTERNAR TIPO
// ============================================
async function alternarTipoQuestao(index) {
    const q = questoesParaEditar[index];
    if (!q) return;

    if (_isDiscursiva(q)) {
        if (!await confirm('Converter para múltipla escolha? A resposta esperada vira explicação.')) return;
        questoesParaEditar[index] = {
            tipo: 'multipla_escolha',
            pergunta: q.pergunta,
            explicacao: q.explicacao || (q.respostaEsperada ? `<p><strong>Resposta modelo:</strong> ${q.respostaEsperada}</p>` : ''),
            dificuldade: q.dificuldade,
            tags: q.tags || [], imagens: q.imagens || [], temLatex: q.temLatex || false,
            _id: q._id,
            valor: q.valor != null ? q.valor : 1,
            opcoes: ['<p>Resposta correta</p>', '<p>Resposta incorreta</p>', '<p>Resposta incorreta</p>', '<p>Resposta incorreta</p>', '<p>Resposta incorreta</p>'],
            respostaCorreta: 0
        };
    } else {
        if (!await confirm('Converter para discursiva? As alternativas serão descartadas.')) return;
        questoesParaEditar[index] = {
            tipo: 'discursiva',
            pergunta: q.pergunta,
            explicacao: q.explicacao || '',
            dificuldade: q.dificuldade,
            tags: q.tags || [], imagens: q.imagens || [], temLatex: q.temLatex || false,
            _id: q._id,
            valor: q.valor != null ? q.valor : 10,
            pontuacaoMaxima: q.valor != null ? q.valor : 10,
            respostaEsperada: '<p>Descreva a resposta esperada...</p>',
            palavrasChave: [],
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
    if (!questoesParaEditar || questoesParaEditar.length === 0) return;
    if (index < 0 || index >= questoesParaEditar.length) return;
    if (questoesParaEditar.length <= 1) {
        mostrarAlertaEditor('❌ A prova deve ter pelo menos uma questão.', 'error');
        return;
    }

    const confirmacao = await confirm(`Remover a Questão ${index + 1}?`);
    if (!confirmacao) return;

    limparEditoresQuestao(index);
    questoesParaEditar.splice(index, 1);
    atualizarNavegacaoQuestoes();

    const novaIndex = index > 0 ? index - 1 : 0;
    mostrarQuestaoEditor(novaIndex);
    mostrarAlertaEditor('✅ Questão removida.', 'success');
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
            <button type="button" onclick="mostrarQuestaoEditor(${index})" 
                    class="btn-navegacao-questao" data-index="${index}"
                    title="${isDisc ? 'Discursiva' : 'Múltipla escolha'} • Valor: ${questao.valor}"
                    style="padding: 8px 12px; background: white; border: 2px solid ${isDisc ? '#f59e0b' : '#e5e7eb'}; border-radius: 6px; cursor: pointer; font-weight: 600; color: #4b5563; min-width: 40px; display: flex; align-items: center; gap: 5px; white-space: nowrap;">
                ${index + 1}
                <span style="font-size:0.7rem;color:#6b7280;">(${questao.valor})</span>
                ${isDisc ? '<i class="fas fa-pen-fancy" style="color: #f59e0b; font-size: 0.8rem;"></i>' : ''}
                ${temImagem ? '<i class="fas fa-image" style="color: #8b5cf6; font-size: 0.8rem;"></i>' : ''}
                ${temLatex ? '<i class="fas fa-square-root-alt" style="color: #ef4444; font-size: 0.8rem;"></i>' : ''}
            </button>
        `;
    });

    html += `
        <button type="button" onclick="adicionarNovaQuestaoEditor()" style="padding: 8px 12px; background: #4f46e5; color: white; border: none; border-radius: 6px; cursor: pointer; font-weight: 600; display: flex; align-items: center; gap: 5px; white-space: nowrap;"><i class="fas fa-plus"></i> MC</button>
        <button type="button" onclick="adicionarNovaQuestaoDiscursiva()" style="padding: 8px 12px; background: #f59e0b; color: white; border: none; border-radius: 6px; cursor: pointer; font-weight: 600; display: flex; align-items: center; gap: 5px; white-space: nowrap;"><i class="fas fa-pen-fancy"></i> Disc</button>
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
        `editor-pergunta-${index}`, `editor-explicacao-${index}`,
        `editor-resposta-esperada-${index}`
    ];
    const questao = questoesParaEditar[index];
    if (questao && questao.opcoes) {
        for (let i = 0; i < questao.opcoes.length; i++) ids.push(`editor-opcao-${index}-${i}`);
    }
    ids.forEach(id => {
        const el = document.getElementById(id);
        if (el && el.parentNode) {
            const clone = el.cloneNode(false);
            el.parentNode.replaceChild(clone, el);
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
    if (!questoesParaEditar[questaoIndex]) return;
    questoesParaEditar[questaoIndex].respostaCorreta = opcaoIndex;
    const opcaoElement = document.querySelector(`#container-opcoes-${questaoIndex} .opcao-editor[data-opcao-index="${opcaoIndex}"]`);
    if (!opcaoElement) return;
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

function adicionarOpcaoAvancada(questaoIndex) {
    if (_isDiscursiva(questoesParaEditar[questaoIndex])) {
        mostrarAlertaEditor('❌ Questão discursiva não tem alternativas.', 'error');
        return;
    }
    const q = questoesParaEditar[questaoIndex];
    if (!q) return;
    if (q.opcoes.length >= 5) {
        mostrarAlertaEditor('❌ Limite de 5 opções.', 'error');
        return;
    }
    const novaLetra = String.fromCharCode(65 + q.opcoes.length);
    q.opcoes.push(`<p>Texto da opção ${novaLetra}...</p>`);
    mostrarQuestaoEditor(questaoIndex);
}

function removerOpcaoAvancada(questaoIndex, opcaoIndex) {
    if (_isDiscursiva(questoesParaEditar[questaoIndex])) return;
    const q = questoesParaEditar[questaoIndex];
    if (!q || q.opcoes.length <= 2) return;
    if (opcaoIndex === q.respostaCorreta) q.respostaCorreta = 0;
    else if (opcaoIndex < q.respostaCorreta) q.respostaCorreta--;
    q.opcoes.splice(opcaoIndex, 1);
    mostrarQuestaoEditor(questaoIndex);
}

// ============================================
// PALAVRAS-CHAVE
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
        mostrarAlertaEditor('⚠️ Já cadastrada.', 'warning');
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

// Reduz imagens grandes (máx. 1280px) antes do envio, para ocupar menos no banco
async function reduzirImagemQuestao(file) {
    if (file.type === 'image/gif') return file;
    try {
        const bitmap = await createImageBitmap(file);
        const escala = Math.min(1, 1280 / Math.max(bitmap.width, bitmap.height));
        if (escala === 1) return file;
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(bitmap.width * escala);
        canvas.height = Math.round(bitmap.height * escala);
        canvas.getContext('2d').drawImage(bitmap, 0, 0, canvas.width, canvas.height);
        const tipo = file.type === 'image/jpeg' ? 'image/jpeg' : 'image/png';
        const blob = await new Promise(resolve => canvas.toBlob(resolve, tipo, 0.85));
        if (!blob || blob.size >= file.size) return file;
        const nome = file.name.replace(/\.\w+$/, tipo === 'image/jpeg' ? '.jpg' : '.png');
        return new File([blob], nome, { type: tipo });
    } catch (e) {
        return file;
    }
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
            mostrarAlertaEditor('❌ Máximo 5MB.', 'error'); input.remove(); return;
        }
        const tiposPermitidos = ['image/jpeg', 'image/png', 'image/gif', 'image/webp'];
        if (!tiposPermitidos.includes(file.type)) {
            mostrarAlertaEditor('❌ Tipo não suportado.', 'error'); input.remove(); return;
        }
        try {
            mostrarAlertaEditor('📤 Enviando imagem...', 'info');
            const token = localStorage.getItem('auth_token');
            if (!token) throw new Error('Token não encontrado');
            const formData = new FormData();
            formData.append('imagem', await reduzirImagemQuestao(file));
            const response = await fetch('/api/upload/imagem', {
                method: 'POST',
                headers: { 'Authorization': `Bearer ${token}` },
                body: formData
            });
            if (!response.ok) throw new Error(`Erro ${response.status}`);
            const data = await response.json();
            if (!data.success) throw new Error(data.error || 'Erro upload');

            let editorElement;
            if (tipo === 'pergunta') editorElement = document.getElementById(`editor-pergunta-${questaoIndex}`);
            else if (tipo === 'opcao' && opcaoIndex !== null) editorElement = document.getElementById(`editor-opcao-${questaoIndex}-${opcaoIndex}`);
            else if (tipo === 'explicacao') editorElement = document.getElementById(`editor-explicacao-${questaoIndex}`);
            else if (tipo === 'resposta-esperada') editorElement = document.getElementById(`editor-resposta-esperada-${questaoIndex}`);
            if (!editorElement) throw new Error('Editor não encontrado');

            editorElement.focus();
            const img = document.createElement('img');
            img.src = data.url;
            img.alt = data.nome;
            img.style.cssText = 'max-width: 100%; max-height: 300px; display: block; margin: 10px 0; border-radius: 4px; border: 1px solid #e5e7eb;';
            editorElement.appendChild(img);
            editorElement.appendChild(document.createElement('br'));

            const questao = questoesParaEditar[questaoIndex];
            if (!questao.imagens) questao.imagens = [];
            questao.imagens.push({
                url: data.url, nome: data.nome,
                nomeArquivo: data.nomeArquivo, tamanho: data.tamanho,
                tipo: data.tipo, posicao: tipo, opcaoIndex
            });
            atualizarGaleriaImagens(questaoIndex);
            mostrarAlertaEditor('✅ Imagem adicionada.', 'success');
        } catch (err) {
            console.error('❌ Erro no upload:', err);
            mostrarAlertaEditor(`❌ Erro: ${err.message}`, 'error');
        } finally {
            setTimeout(() => { if (input.parentNode) input.remove(); }, 100);
        }
    };
    input.click();
}

async function removerImagemQuestao(questaoIndex, imgIndex) {
    if (!await confirm('Remover esta imagem?')) return;
    const q = questoesParaEditar[questaoIndex];
    if (!q || !q.imagens || !q.imagens[imgIndex]) return;
    try {
        const rem = q.imagens[imgIndex];
        q.imagens.splice(imgIndex, 1);
        const editores = [
            document.getElementById(`editor-pergunta-${questaoIndex}`),
            document.getElementById(`editor-explicacao-${questaoIndex}`),
            document.getElementById(`editor-resposta-esperada-${questaoIndex}`)
        ];
        if (q.opcoes) {
            for (let i = 0; i < q.opcoes.length; i++) {
                const el = document.getElementById(`editor-opcao-${questaoIndex}-${i}`);
                if (el) editores.push(el);
            }
        }
        editores.forEach(editor => {
            if (editor) editor.querySelectorAll('img').forEach(img => {
                if (img.getAttribute('src') === (rem.url || rem)) img.remove();
            });
        });
        atualizarGaleriaImagens(questaoIndex);
        mostrarAlertaEditor('🗑️ Imagem removida.', 'success');
    } catch (error) {
        console.error('❌ Erro:', error);
        mostrarAlertaEditor('❌ Erro ao remover imagem', 'error');
    }
}

function atualizarGaleriaImagens(questaoIndex) {
    const q = questoesParaEditar[questaoIndex];
    if (!q) return;
    let galeria = document.getElementById(`galeria-imagens-${questaoIndex}`);
    if (!galeria) {
        const container = document.getElementById(`questao-${questaoIndex}`);
        if (!container) return;
        const div = document.createElement('div');
        div.id = `galeria-imagens-${questaoIndex}`;
        div.style.cssText = 'display:flex;flex-wrap:wrap;gap:15px;margin-top:20px;padding-top:20px;border-top:1px solid #e5e7eb;';
        container.appendChild(div);
        galeria = div;
    }
    if (!q.imagens || q.imagens.length === 0) {
        galeria.style.display = 'none';
        galeria.innerHTML = '';
        return;
    }
    galeria.style.display = 'flex';
    galeria.innerHTML = q.imagens.map((img, i) => {
        const nome = (img.nome || `Imagem ${i + 1}`);
        const nomeTrunc = nome.length > 15 ? nome.substring(0, 15) + '...' : nome;
        let badge = '';
        if (img.posicao === 'pergunta') badge = '<span style="background:#3b82f6;color:white;padding:2px 6px;border-radius:4px;font-size:0.7rem;">Pergunta</span>';
        else if (img.posicao === 'opcao') badge = `<span style="background:#8b5cf6;color:white;padding:2px 6px;border-radius:4px;font-size:0.7rem;">Opção ${String.fromCharCode(65 + (img.opcaoIndex || 0))}</span>`;
        else if (img.posicao === 'explicacao') badge = '<span style="background:#10b981;color:white;padding:2px 6px;border-radius:4px;font-size:0.7rem;">Explicação</span>';
        else if (img.posicao === 'resposta-esperada') badge = '<span style="background:#f59e0b;color:white;padding:2px 6px;border-radius:4px;font-size:0.7rem;">Resposta</span>';
        return `
            <div style="border:1px solid #e5e7eb;border-radius:8px;overflow:hidden;width:140px;background:#f8fafc;">
                <div style="height:100px;background:#f1f5f9;display:flex;align-items:center;justify-content:center;">
                    <img src="${img.url}" style="max-width:100%;max-height:100px;object-fit:contain;" alt="${nome}">
                </div>
                <div style="padding:8px;">
                    <div style="font-size:0.8rem;color:#4b5563;font-weight:600;margin-bottom:4px;word-break:break-all;">${nomeTrunc}</div>
                    <div style="margin-bottom:8px;">${badge}</div>
                    <button type="button" onclick="removerImagemQuestao(${questaoIndex}, ${i})" style="width:100%;padding:4px 8px;background:#ef4444;color:white;border:none;border-radius:4px;cursor:pointer;font-size:0.75rem;">
                        <i class="fas fa-trash"></i> Remover
                    </button>
                </div>
            </div>
        `;
    }).join('');
}

function inserirTabelaQuestao(questaoIndex) {
    const linhas = parseInt(prompt('Número de linhas:', '3')) || 3;
    const colunas = parseInt(prompt('Número de colunas:', '2')) || 2;
    const el = document.getElementById(`editor-pergunta-${questaoIndex}`);
    if (!el) return;
    let html = '<table border="1" style="border-collapse:collapse;width:100%;"><tbody>';
    for (let i = 0; i < linhas; i++) {
        html += '<tr>';
        for (let j = 0; j < colunas; j++) {
            html += `<td style="padding:6px;min-width:40px;">${i === 0 ? 'Cabeçalho' : ''}</td>`;
        }
        html += '</tr>';
    }
    html += '</tbody></table>';
    el.focus();
    document.execCommand('insertHTML', false, html);
    questoesParaEditar[questaoIndex].pergunta = el.innerHTML;
}

function inserirFormulaMatematica(questaoIndex) {
    const formula = prompt('Fórmula LaTeX (ex: \\frac{a}{b} ou x^2):');
    if (!formula) return;
    const el = document.getElementById(`editor-pergunta-${questaoIndex}`);
    if (!el) return;
    el.focus();
    document.execCommand('insertHTML', false, `\\(${formula}\\)`);
    questoesParaEditar[questaoIndex].pergunta = el.innerHTML;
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

    const totalValor = questoesParaEditar.reduce((s, q) => s + (Number(q.valor) || 0), 0);

    let html = '<div style="max-width:800px;margin:0 auto;padding:20px;">';
    html += `<h2 style="color:#4b5563;margin-bottom:10px;">Pré-visualização da Prova Editada</h2>`;
    html += `<p style="color:#6b7280;margin-bottom:20px;">Valor total da prova: <strong>${totalValor.toFixed(2)}</strong> pontos</p>`;
    questoesParaEditar.forEach((q, i) => {
        const isDisc = _isDiscursiva(q);
        const badge = isDisc
            ? '<span style="background:#f59e0b;color:white;padding:2px 8px;border-radius:10px;font-size:.75rem;margin-left:8px;">DISCURSIVA</span>'
            : '<span style="background:#4f46e5;color:white;padding:2px 8px;border-radius:10px;font-size:.75rem;margin-left:8px;">MC</span>';
        let corpo = '';
        if (isDisc) {
            corpo = `
                <div style="margin:15px 0;">
                    <div style="font-size:0.9rem;color:#6b7280;margin-bottom:6px;">
                        <strong>Linhas:</strong> ${q.linhasResposta || 8} &nbsp;•&nbsp;
                        <strong>Valor:</strong> ${q.valor}
                    </div>
                    ${Array.isArray(q.palavrasChave) && q.palavrasChave.length ? `<div style="font-size:0.85rem;color:#3730a3;"><strong>Palavras-chave:</strong> ${q.palavrasChave.join(', ')}</div>` : ''}
                    <div style="margin-top:10px;padding:10px;background:#f9fafb;border-left:3px solid #f59e0b;font-size:0.85rem;color:#4b5563;">
                        <strong>Resposta esperada:</strong> ${_stripHtml(q.respostaEsperada).substring(0, 200) || '(não definida)'}
                    </div>
                </div>
            `;
        } else {
            corpo = `
                <div style="margin:15px 0;">
                    <strong>Opções:</strong>
                    <ul style="margin:10px 0 0 20px;">
                        ${(q.opcoes || []).map((o, oi) => `<li style="color:${oi === q.respostaCorreta ? '#10b981' : '#6b7280'};">
                            ${String.fromCharCode(65 + oi)}: ${_stripHtml(o).substring(0, 60)}${oi === q.respostaCorreta ? ' ✓' : ''}
                        </li>`).join('')}
                    </ul>
                </div>
            `;
        }
        html += `
            <div style="margin-bottom:30px;padding:20px;border:1px solid #e5e7eb;border-radius:10px;background:white;">
                <h3 style="color:#4b5563;margin-bottom:15px;">
                    <span style="background:${isDisc ? '#f59e0b' : '#4f46e5'};color:white;padding:2px 10px;border-radius:12px;margin-right:10px;">${i + 1}</span>
                    ${_stripHtml(q.pergunta).substring(0, 100) || 'Pergunta'}...
                    ${badge}
                </h3>
                ${corpo}
                <div style="font-size:0.9rem;color:#6b7280;margin-top:10px;">
                    Dificuldade: <span style="font-weight:600;color:#4b5563;">${q.dificuldade || 'Média'}</span>
                    &nbsp;•&nbsp; Valor: <span style="font-weight:600;color:#4f46e5;">${q.valor}</span>
                </div>
            </div>
        `;
    });
    html += '</div>';

    modal.innerHTML = `
        <div class="modal-content" style="max-width:900px;max-height:90vh;overflow-y:auto;">
            <div class="modal-header">
                <h3 style="margin:0;color:var(--gray-800);display:flex;align-items:center;gap:10px;">
                    <i class="fas fa-eye"></i> Visualização da Prova Editada
                </h3>
                <button class="modal-close" onclick="fecharModal('modalVisualizacaoEditada')">&times;</button>
            </div>
            ${html}
            <div style="padding:20px;text-align:center;border-top:1px solid #e5e7eb;">
                <button type="button" onclick="fecharModal('modalVisualizacaoEditada')" style="padding:10px 30px;background:#4f46e5;color:white;border:none;border-radius:6px;cursor:pointer;font-weight:600;">Fechar</button>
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
        const perguntaEl = document.getElementById(`editor-pergunta-${index}`);
        if (perguntaEl) questao.pergunta = perguntaEl.innerHTML;

        if (isDisc) {
            const respEl = document.getElementById(`editor-resposta-esperada-${index}`);
            if (respEl) questao.respostaEsperada = respEl.innerHTML;
            const linhasEl = document.getElementById(`linhasResposta-${index}`);
            if (linhasEl) {
                let v = parseInt(linhasEl.value, 10);
                questao.linhasResposta = isNaN(v) ? 8 : Math.max(3, Math.min(30, v));
            }
            const valorDiscEl = document.getElementById(`valor-questao-${index}`);
            if (valorDiscEl) {
                let v = parseFloat(valorDiscEl.value);
                if (!isNaN(v) && v > 0) questao.valor = Math.max(0.1, Math.min(100, v));
            }
        } else {
            const opcoes = questao.opcoes || [];
            for (let oi = 0; oi < opcoes.length; oi++) {
                const el = document.getElementById(`editor-opcao-${index}-${oi}`);
                if (el) questao.opcoes[oi] = el.innerHTML;
            }
        }

        const valorGeralEl = document.getElementById(`valor-geral-questao-${index}`);
        if (valorGeralEl) {
            let v = parseFloat(valorGeralEl.value);
            if (!isNaN(v) && v > 0) questao.valor = Math.max(0.1, Math.min(100, v));
        }

        if (isDisc && questao.valor != null) {
            questao.pontuacaoMaxima = questao.valor;
        }

        const explEl = document.getElementById(`editor-explicacao-${index}`);
        if (explEl) questao.explicacao = explEl.innerHTML;

        const selDif = document.getElementById(`dificuldade-questao-${index}`);
        if (selDif) questao.dificuldade = selDif.value;

        const tagsEl = document.getElementById(`tags-questao-${index}`);
        if (tagsEl) questao.tags = tagsEl.value.split(',').map(t => t.trim()).filter(Boolean);
    });
}

// ============================================
// SALVAR — EM MEMÓRIA (aplica a TODAS as provas)
// ============================================
async function salvarQuestoesEditadasAvancado() {
    try {
        coletarDadosQuestoesEditadas();

        for (let i = 0; i < questoesParaEditar.length; i++) {
            const q = questoesParaEditar[i];
            const perguntaLimpa = _stripHtml(q.pergunta);
            if (!perguntaLimpa || perguntaLimpa.length < 5) {
                mostrarAlertaEditor(`❌ Questão ${i + 1}: pergunta inválida (mín. 5).`, 'error');
                mostrarQuestaoEditor(i); return;
            }
            if (!q.valor || Number(q.valor) <= 0) {
                mostrarAlertaEditor(`❌ Questão ${i + 1}: valor/peso inválido (deve ser > 0).`, 'error');
                mostrarQuestaoEditor(i); return;
            }
            if (_isDiscursiva(q)) {
                const respLimpa = _stripHtml(q.respostaEsperada || '');
                if (!respLimpa || respLimpa.length < 5) {
                    mostrarAlertaEditor(`❌ Questão ${i + 1}: resposta esperada inválida.`, 'error');
                    mostrarQuestaoEditor(i); return;
                }
                if (!q.linhasResposta || q.linhasResposta < 3) {
                    mostrarAlertaEditor(`❌ Questão ${i + 1}: linhas inválidas.`, 'error');
                    mostrarQuestaoEditor(i); return;
                }
            } else {
                if (!q.opcoes || q.opcoes.length < 2) {
                    mostrarAlertaEditor(`❌ Questão ${i + 1}: precisa de 2+ opções.`, 'error');
                    mostrarQuestaoEditor(i); return;
                }
                for (let j = 0; j < q.opcoes.length; j++) {
                    if (!_stripHtml(q.opcoes[j])) {
                        mostrarAlertaEditor(`❌ Opção ${String.fromCharCode(65 + j)} da questão ${i + 1} vazia.`, 'error');
                        mostrarQuestaoEditor(i); return;
                    }
                }
                if (q.respostaCorreta < 0 || q.respostaCorreta >= q.opcoes.length) {
                    mostrarAlertaEditor(`❌ Questão ${i + 1}: resposta correta inválida.`, 'error');
                    mostrarQuestaoEditor(i); return;
                }
            }
        }

        const questoesFinal = questoesParaEditar.map(q => {
            const base = {
                tipo: q.tipo,
                pergunta: q.pergunta,
                explicacao: q.explicacao || '',
                dificuldade: q.dificuldade || 'media',
                tags: Array.isArray(q.tags) ? q.tags : [],
                imagens: Array.isArray(q.imagens) ? q.imagens : [],
                temLatex: !!q.temLatex,
                valor: Number(q.valor) || (q.tipo === 'discursiva' ? 10 : 1)
            };
            if (q._id && !String(q._id).startsWith('temp-')) base._id = q._id;
            if (_isDiscursiva(q)) {
                base.respostaEsperada = q.respostaEsperada || '';
                base.palavrasChave = Array.isArray(q.palavrasChave) ? q.palavrasChave : [];
                base.pontuacaoMaxima = base.valor;
                base.linhasResposta = Number(q.linhasResposta) || 8;
            } else {
                base.opcoes = [...q.opcoes];
                base.respostaCorreta = q.respostaCorreta;
            }
            return base;
        });

        // 🔥 CORRIGIDO: usa window.provaGerada
        const pg = window.provaGerada;
        const provas = (pg && pg.provasPorTurma) ? pg.provasPorTurma : [];
        if (provas.length > 0) {
            provas.forEach(p => { p.questoes = JSON.parse(JSON.stringify(questoesFinal)); });
        } else if (pg) {
            pg.questoes = JSON.parse(JSON.stringify(questoesFinal));
        }

        window.questoesEditadasPendentes = JSON.parse(JSON.stringify(questoesFinal));

        const ativa = provas.length > 0 ? (provas[pg.turmaPreviewAtiva || 0] || provas[0]) : null;
        if (typeof mostrarPreviewQuestoes === 'function') {
            mostrarPreviewQuestoes(
                ativa ? ativa.questoes : pg?.questoes,
                ativa ? ativa.turmaNome : undefined
            );
        }

        const qtd = provas.length > 0 ? provas.length : 1;
        mostrarAlertaEditor(
            `✅ Edições aplicadas em memória para ${qtd} turma(s). Clique em "Salvar como Rascunho" ou "Publicar" para persistir.`,
            'success'
        );

        setTimeout(() => {
            fecharEditorAvancado();
            mostrarAlerta('mostrarAlertaGeralProva',
                `✅ Questões atualizadas. Serão aplicadas a ${qtd} turma(s) ao salvar/publicar.`,
                'success');
        }, 1500);

    } catch (error) {
        console.error('❌ Erro ao aplicar edições:', error);
        mostrarAlertaEditor(`❌ Erro: ${error.message}`, 'error');
    }
}

// ============================================
// ALERTA / FECHAR
// ============================================
function mostrarAlertaEditor(mensagem, tipo = 'info') {
    const alerta = document.getElementById('mostrarAlertaGeralEditorAvancado');
    if (alerta) {
        alerta.innerHTML = `
            <div style="display:flex;align-items:center;gap:10px;">
                <i class="fas fa-${tipo === 'success' ? 'check-circle' : tipo === 'error' ? 'exclamation-circle' : 'info-circle'}"></i>
                <div>${mensagem}</div>
            </div>
        `;
        alerta.className = `mostrarAlertaGeral mostrarAlertaGeral-${tipo}`;
        alerta.style.display = 'block';
        if (tipo !== 'error') {
            setTimeout(() => { alerta.style.display = 'none'; }, 3000);
        }
    } else {
        alert(mensagem);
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

// ============================================
// UTILITÁRIOS COMPLEMENTARES
// ============================================
async function verificarProvaEditavel(provaId) {
    try {
        const token = localStorage.getItem('auth_token');
        const response = await fetch(`/api/provas/${provaId}`, {
            headers: { 'Authorization': `Bearer ${token}` }
        });
        if (!response.ok) return { editavel: false, error: 'Não foi possível verificar' };
        const data = await response.json();
        if (data.success) return { editavel: !data.prova.publicada, publicada: data.prova.publicada, prova: data.prova };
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
            mostrarAlerta('mostrarAlertaGeralMinhasProvas', '✅ Cópia da prova criada com sucesso!', 'success');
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

// ============================================
// EXPOR FUNÇÕES NO WINDOW (para os onclick dinâmicos)
// ============================================
window.abrirEdicaoQuestoesPreview = abrirEdicaoQuestoesPreview;
window.fecharEditorAvancado = fecharEditorAvancado;
window.adicionarNovaQuestaoEditor = adicionarNovaQuestaoEditor;
window.adicionarNovaQuestaoDiscursiva = adicionarNovaQuestaoDiscursiva;
window.mostrarQuestaoEditor = mostrarQuestaoEditor;
window.visualizarProvaEditada = visualizarProvaEditada;
window.salvarQuestoesEditadasAvancado = salvarQuestoesEditadasAvancado;
window.alternarTipoQuestao = alternarTipoQuestao;
window.removerQuestaoEditor = removerQuestaoEditor;
window.moverQuestaoEditor = moverQuestaoEditor;
window.marcarOpcaoCorreta = marcarOpcaoCorreta;
window.adicionarOpcaoAvancada = adicionarOpcaoAvancada;
window.removerOpcaoAvancada = removerOpcaoAvancada;
window.adicionarPalavraChave = adicionarPalavraChave;
window.removerPalavraChave = removerPalavraChave;
window.inserirImagemQuestao = inserirImagemQuestao;
window.removerImagemQuestao = removerImagemQuestao;
window.inserirTabelaQuestao = inserirTabelaQuestao;
window.inserirFormulaMatematica = inserirFormulaMatematica;
window.verificarProvaEditavel = verificarProvaEditavel;
window.duplicarProvaParaEdicao = duplicarProvaParaEdicao;