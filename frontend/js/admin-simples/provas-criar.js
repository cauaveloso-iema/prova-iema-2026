// frontend/js/admin-simples/provas-criar.js
// Métodos da classe AdminSimples. São acoplados à classe pelo admin-simples.js,
// por isso este arquivo precisa ser carregado ANTES dele.
'use strict';

(function () {
// ============================================================================
// EDITOR DE QUESTÕES DO ADMIN (independente, não usa arquivos do professor)
// 🔥 Agora com atribuição de VALOR (peso/nota) por questão
// ============================================================================
    // ============================================================================
    // HTML DE QUESTÃO: limpeza e exibição (compartilhado por editor, preview e telas de prova)
    // ============================================================================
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

    const QUESTAO_REGEX_TAG = /<\/?(?:span|p|div|font|b|strong|i|em|u|sub|sup|br|table|thead|tbody|tr|td|th|ul|ol|li|img|a|h[1-6]|blockquote|section|article)(?=[\s\/>])[^>]*>/i;
    const QUESTAO_REGEX_TAG_ESCAPADA = /&lt;\/?(?:span|p|div|font|b|strong|i|em|u|sub|sup|br|table|thead|tbody|tr|td|th|ul|ol|li|img|a|h[1-6]|blockquote|section|article)(?=[\s\/]|&gt;)[\s\S]*?&gt;/i;

    // Texto/HTML de questão -> HTML seguro para EXIBIR (mostra imagens e formatação,
    // nunca o código). Texto simples é escapado e mantém as quebras de linha.
    function renderQuestaoHtmlAdmin(valor) {
        let texto = String(valor ?? '');
        if (!QUESTAO_REGEX_TAG.test(texto) && QUESTAO_REGEX_TAG_ESCAPADA.test(texto)) {
            const ta = document.createElement('textarea');
            ta.innerHTML = texto;
            texto = ta.value;
        }
        if (QUESTAO_REGEX_TAG.test(texto)) {
            if (!/<(p|div|br|li|tr|h[1-6])[\s/>]/i.test(texto)) texto = texto.replace(/\r?\n/g, '<br>');
            return limparHtmlColado(texto);
        }
        return texto.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/\r?\n/g, '<br>');
    }

    // Lê um campo editável rico: texto puro se não há formatação, senão o HTML.
    function lerCampoRicoAdmin(el) {
        if (!el) return '';
        if (!el.querySelector('*')) return (el.textContent || '').replace(/\u00a0/g, ' ').trim();
        return el.innerHTML.trim();
    }

    // Os métodos do mixin (abaixo, fora desta função) usam estes helpers
    window.renderQuestaoHtmlAdmin = renderQuestaoHtmlAdmin;
    window.lerCampoRicoAdmin = lerCampoRicoAdmin;

const EditorAdmin = (function () {
let provaGerada = null;
let aoAplicar = () => {};
let alertar = () => {};
const mostrarAlerta = (id, mensagem, tipo) => alertar(mensagem, tipo);
// ============ EDITOR AVANÇADO DE QUESTÕES ============
let questoesParaEditar = [];
let editoresAtivos = {};
let imagensCarregadas = {};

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

(function instalarColagemLimpaEditor() {
    if (window.__colagemLimpaEditorInstalada) return;
    window.__colagemLimpaEditorInstalada = true;

    document.addEventListener('paste', function (ev) {
        const alvo = ev.target && ev.target.closest ? ev.target.closest('[contenteditable="true"]') : null;
        if (!alvo || !/^(editor-|edit_pergunta_|edit_disc_pergunta_)/.test(alvo.id || '')) return;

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

// 🔥 VALOR (peso) DA QUESTÃO ---------------------------------------------
// Mesmo padrão do backend: MC = 1, discursiva = 10.
// A nota final da prova é normalizada para 0–10 pela soma dos valores.
function _valorPadrao(tipo) {
    return tipo === 'discursiva' ? 10 : 1;
}

function _clampValor(v, tipo) {
    let n = parseFloat(String(v == null ? '' : v).replace(',', '.'));
    if (isNaN(n) || n <= 0) n = _valorPadrao(tipo);
    return Math.max(0.1, Math.min(100, Math.round(n * 100) / 100));
}

function _pesoTotal() {
    return questoesParaEditar.reduce((soma, q) => {
        const v = Number(q.valor);
        return soma + (v > 0 ? v : _valorPadrao(q.tipo));
    }, 0);
}

function _fmtNum(n) {
    return String(Number(Number(n).toFixed(2))).replace('.', ',');
}

function _textoInfoValor(questao) {
    const total = _pesoTotal();
    const valor = Number(questao.valor) > 0 ? Number(questao.valor) : _valorPadrao(questao.tipo);
    const pts = total > 0 ? (valor / total) * 10 : 0;
    return `Vale ${_fmtNum(pts)} pt(s) na nota final (0–10) • peso ${_fmtNum(valor)} de ${_fmtNum(total)}`;
}

function atualizarInfoValor(index) {
    const q = questoesParaEditar[index];
    const el = document.getElementById(`valor-info-${index}`);
    if (q && el) el.textContent = _textoInfoValor(q);
}

function atualizarIndicadorPeso() {
    const el = document.getElementById('indicadorPesoTotal');
    if (!el) return;
    const total = _pesoTotal();
    el.innerHTML = `<i class="fas fa-balance-scale"></i> Soma dos valores: <strong>${_fmtNum(total)}</strong>
        <span style="color:#6b7280;">(a nota final é normalizada para 10 de acordo com o peso de cada questão)</span>`;
}

function _campoValorHTML(index, questao) {
    return `
        <div>
            <label style="font-weight: 700; color: #4b5563; display: block; margin-bottom: 6px;">
                <i class="fas fa-star"></i> Valor da questão (peso):
            </label>
            <input type="number" min="0.1" max="100" step="0.5" id="valor-questao-${index}" class="form-control"
                   value="${questao.valor}"
                   style="width: 100%; padding: 8px 12px; border: 1px solid #d1d5db; border-radius: 6px;">
            <small id="valor-info-${index}" style="display:block; margin-top:6px; color:#6b7280; font-size:0.8rem;">${_textoInfoValor(questao)}</small>
        </div>
    `;
}

function _normalizarQuestaoParaEditor(questao, index) {
    const tipo = questao.tipo === 'discursiva' ? 'discursiva' : 'multipla_escolha';

    // 🔥 Preserva o valor vindo do backend; se não houver, usa pontuacaoMaxima (discursiva) ou o padrão
    let valorBruto = questao.valor;
    if (valorBruto == null && tipo === 'discursiva' && questao.pontuacaoMaxima != null) {
        valorBruto = questao.pontuacaoMaxima;
    }

    const base = {
        pergunta: questao.pergunta || '<p>Digite aqui a pergunta da questão...</p>',
        explicacao: questao.explicacao || '<p>Explique por que esta resposta está correta...</p>',
        dificuldade: questao.dificuldade || 'media',
        tags: questao.tags || [],
        imagens: questao.imagens || [],
        temLatex: questao.temLatex || false,
        valor: _clampValor(valorBruto, tipo),
        _id: questao._id || `temp-${index}`,
        ...(questao.contexto ? { contexto: questao.contexto } : {})
    };

    if (tipo === 'discursiva') {
        return {
            ...base,
            tipo: 'discursiva',
            respostaEsperada: questao.respostaEsperada || '<p>Resposta esperada (modelo)...</p>',
            palavrasChave: Array.isArray(questao.palavrasChave) ? [...questao.palavrasChave] : [],
            pontuacaoMaxima: base.valor, // 🔥 sempre igual ao valor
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

// Retorna a prova ativa (turma selecionada no preview) ou null
function _obterProvaAtiva() {
    if (typeof provaGerada === 'undefined' || !provaGerada) return null;
    const provas = provaGerada.provasPorTurma || [];
    if (provas.length > 0) {
        return provas[provaGerada.turmaPreviewAtiva || 0] || provas[0];
    }
    return null;
}

// Retorna lista de provas-alvo para salvar (multi-turma) ou fallback
function _obterProvasAlvo() {
    if (typeof provaGerada === 'undefined' || !provaGerada) return [];
    const provas = provaGerada.provasPorTurma || [];
    if (provas.length > 0) {
        return provas.filter(p => p && p.provaId);
    }
    if (provaGerada.id) {
        return [{ provaId: provaGerada.id, turmaNome: provaGerada.titulo }];
    }
    return [];
}

// ============================================
// ABRIR EDITOR
// ============================================
async function abrirEdicaoQuestoesPreview() {
    const provaAtiva = _obterProvaAtiva();
    const questoesBase = provaAtiva?.questoes || provaGerada?.questoes || [];

    if (!provaGerada || (questoesBase.length === 0 && !provaGerada.modoManual)) {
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

    modal.innerHTML = `
        <div class="modal-content" style="max-width: 1000px; max-height: 95vh; width: 95%; padding: 0; overflow: hidden;">
            <div class="modal-header" style="position: sticky; top: 0; background: white; z-index: 100; border-bottom: 1px solid #e5e7eb; padding: 15px 20px;">
                <h3 style="margin: 0; color: var(--gray-800); display: flex; align-items: center; gap: 10px;">
                    <i class="fas fa-edit" style="color: #f59e0b;"></i>
                    <div>
                        <div>Editor Avançado de Questões</div>
                        <div style="font-size: 0.9rem; font-weight: normal; color: #6b7280; margin-top: 5px;">
                            "${provaGerada.titulo || 'Prova Gerada'}" • Edição aplicada a TODAS as turmas selecionadas
                        </div>
                    </div>
                </h3>
                <button class="modal-close" onclick="EditorAdmin.fecharEditorAvancado()" style="font-size: 1.5rem; background: none; border: none; cursor: pointer;">&times;</button>
            </div>

            <div style="padding: 0; height: calc(95vh - 70px); display: flex; flex-direction: column;">
                <div style="background: #f8fafc; padding: 15px 20px; border-bottom: 1px solid #e5e7eb; display: flex; gap: 10px; flex-wrap: wrap;">
                    <button onclick="EditorAdmin.adicionarNovaQuestaoEditor()" style="padding: 8px 16px; background: #4f46e5; color: white; border: none; border-radius: 6px; cursor: pointer; font-weight: 600; display: flex; align-items: center; gap: 8px;">
                        <i class="fas fa-plus-circle"></i> Nova MC
                    </button>
                    <button onclick="EditorAdmin.adicionarNovaQuestaoDiscursiva()" style="padding: 8px 16px; background: #f59e0b; color: white; border: none; border-radius: 6px; cursor: pointer; font-weight: 600; display: flex; align-items: center; gap: 8px;">
                        <i class="fas fa-pen-fancy"></i> Nova Discursiva
                    </button>
                    <button onclick="EditorAdmin.visualizarProvaEditada()" style="padding: 8px 16px; background: #3b82f6; color: white; border: none; border-radius: 6px; cursor: pointer; font-weight: 600; display: flex; align-items: center; gap: 8px;">
                        <i class="fas fa-eye"></i> Visualizar
                    </button>
                    <div style="margin-left: auto; display: flex; gap: 10px;">
                        <button onclick="EditorAdmin.fecharEditorAvancado()" style="padding: 8px 16px; background: #6b7280; color: white; border: none; border-radius: 6px; cursor: pointer; font-weight: 600;">Cancelar</button>
                        <button onclick="EditorAdmin.salvarQuestoesEditadasAvancado()" style="padding: 8px 16px; background: #10b981; color: white; border: none; border-radius: 6px; cursor: pointer; font-weight: 600; display: flex; align-items: center; gap: 8px;">
                            <i class="fas fa-save"></i> Aplicar em todas as turmas
                        </button>
                    </div>
                </div>

                <div id="mostrarAlertaGeralEditorAvancado" class="mostrarAlertaGeral" style="display: none; margin: 0; border-radius: 0;"></div>

                <div style="background: #f1f5f9; padding: 10px 20px; border-bottom: 1px solid #e5e7eb;">
                    <div style="display: flex; align-items: center; gap: 15px; overflow-x: auto;">
                        <span style="font-weight: 600; color: #4b5563; white-space: nowrap;">Navegar:</span>
                        <div id="navegacaoQuestoes" style="display: flex; gap: 5px;"></div>
                    </div>
                    <div id="indicadorPesoTotal" style="margin-top: 8px; font-size: 0.85rem; color: #4b5563;"></div>
                </div>

                <div id="containerEditorQuestoes" style="flex: 1; overflow-y: auto; padding: 20px;"></div>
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
            <button onclick="EditorAdmin.mostrarQuestaoEditor(${index})" 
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
        <button onclick="EditorAdmin.adicionarNovaQuestaoEditor()" 
                style="padding: 8px 12px; background: #4f46e5; color: white; border: none; border-radius: 6px; cursor: pointer; font-weight: 600; display: flex; align-items: center; gap: 5px; white-space: nowrap;">
            <i class="fas fa-plus"></i> MC
        </button>
        <button onclick="EditorAdmin.adicionarNovaQuestaoDiscursiva()" 
                style="padding: 8px 12px; background: #f59e0b; color: white; border: none; border-radius: 6px; cursor: pointer; font-weight: 600; display: flex; align-items: center; gap: 5px; white-space: nowrap;">
            <i class="fas fa-pen-fancy"></i> Disc
        </button>
    `;

    container.innerHTML = html;
    atualizarIndicadorPeso();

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
                <button onclick="EditorAdmin.adicionarNovaQuestaoEditor()" 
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
                    <button onclick="EditorAdmin.inserirFormulaMatematica(${index})" 
                            style="padding: 6px 12px; background: #fef3c7; color: #92400e; border: none; border-radius: 6px; cursor: pointer; font-weight: 600; display: flex; align-items: center; gap: 5px; font-size: 0.85rem;">
                        <i class="fas fa-square-root-alt"></i> Fórmula
                    </button>
                    <button onclick="EditorAdmin.inserirImagemQuestao(${index}, 'pergunta')" 
                            style="padding: 6px 12px; background: #e0e7ff; color: #3730a3; border: none; border-radius: 6px; cursor: pointer; font-weight: 600; display: flex; align-items: center; gap: 5px; font-size: 0.85rem;">
                        <i class="fas fa-image"></i> Imagem
                    </button>
                    <button onclick="EditorAdmin.inserirTabelaQuestao(${index})" 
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
                <button onclick="EditorAdmin.adicionarOpcaoAvancada(${index})" 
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
                                    <button onclick="EditorAdmin.marcarOpcaoCorreta(${index}, ${opcaoIndex})" 
                                            style="padding: 6px 12px; background: ${opcaoIndex === questao.respostaCorreta ? '#10b981' : '#e5e7eb'}; color: ${opcaoIndex === questao.respostaCorreta ? 'white' : '#4b5563'}; border: none; border-radius: 6px; cursor: pointer; font-weight: ${opcaoIndex === questao.respostaCorreta ? 'bold' : 'normal'}; display: flex; align-items: center; gap: 5px;">
                                        ${opcaoIndex === questao.respostaCorreta ? '<i class="fas fa-check-circle"></i> Correta' : 'Marcar como correta'}
                                    </button>
                                    <button onclick="EditorAdmin.inserirImagemQuestao(${index}, 'opcao', ${opcaoIndex})" 
                                            style="padding: 6px 12px; background: #e0e7ff; color: #3730a3; border: none; border-radius: 6px; cursor: pointer; display: flex; align-items: center; gap: 5px;">
                                        <i class="fas fa-image"></i>
                                    </button>
                                </div>
                            </div>
                            <div style="display: flex; gap: 8px;">
                                ${opcaoIndex >= 2 ? `
                                    <button onclick="EditorAdmin.removerOpcaoAvancada(${index}, ${opcaoIndex})" 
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
            <button onclick="EditorAdmin.removerPalavraChave(${index}, ${pIdx})" 
                    style="background: none; border: none; color: #4338ca; cursor: pointer; padding: 0; font-size: 0.9rem; line-height: 1;">
                &times;
            </button>
        </span>
    `).join('');

    return `
        <div style="background: #fffbeb; border: 1px solid #fcd34d; border-radius: 8px; padding: 10px 15px; margin-bottom: 20px; color: #92400e; font-size: 0.9rem;">
            <i class="fas fa-pen-fancy"></i>
            <strong> Questão discursiva:</strong> o aluno responderá com texto livre. Você fará a correção depois, atribuindo pontos a cada resposta (até o valor da questão).
        </div>
        <div style="margin-bottom: 30px;">
            <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 15px;">
                <label style="font-weight: 700; color: #4b5563; font-size: 1.1rem;">
                    <i class="fas fa-question-circle"></i> Enunciado da Pergunta:
                </label>
                <div style="display: flex; gap: 10px;">
                    <button onclick="EditorAdmin.inserirFormulaMatematica(${index})" 
                            style="padding: 6px 12px; background: #fef3c7; color: #92400e; border: none; border-radius: 6px; cursor: pointer; font-weight: 600; display: flex; align-items: center; gap: 5px; font-size: 0.85rem;">
                        <i class="fas fa-square-root-alt"></i> Fórmula
                    </button>
                    <button onclick="EditorAdmin.inserirImagemQuestao(${index}, 'pergunta')" 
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
            ${_campoValorHTML(index, questao)}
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
                <button onclick="EditorAdmin.adicionarPalavraChave(${index})" 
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
                    <button onclick="EditorAdmin.alternarTipoQuestao(${index})" 
                            title="${isDisc ? 'Converter para múltipla escolha' : 'Converter para discursiva'}"
                            style="padding: 8px 12px; background: #e0e7ff; color: #3730a3; border: none; border-radius: 6px; cursor: pointer; font-weight: 600; display: flex; align-items: center; gap: 5px;">
                        <i class="fas fa-exchange-alt"></i>
                    </button>
                    <button onclick="EditorAdmin.removerQuestaoEditor(${index})" 
                            style="padding: 8px 12px; background: #fee2e2; color: #dc2626; border: none; border-radius: 6px; cursor: pointer; font-weight: 600; display: flex; align-items: center; gap: 5px;">
                        <i class="fas fa-trash"></i> Remover
                    </button>
                    ${index > 0 ? `
                        <button onclick="EditorAdmin.moverQuestaoEditor(${index}, 'cima')" 
                                style="padding: 8px 12px; background: #e5e7eb; color: #4b5563; border: none; border-radius: 6px; cursor: pointer; display: flex; align-items: center; gap: 5px;">
                            <i class="fas fa-arrow-up"></i>
                        </button>
                    ` : ''}
                    ${index < questoesParaEditar.length - 1 ? `
                        <button onclick="EditorAdmin.moverQuestaoEditor(${index}, 'baixo')" 
                                style="padding: 8px 12px; background: #e5e7eb; color: #4b5563; border: none; border-radius: 6px; cursor: pointer; display: flex; align-items: center; gap: 5px;">
                            <i class="fas fa-arrow-down"></i>
                        </button>
                    ` : ''}
                </div>
            </div>
            ${corpo}
            <div style="margin-top: 30px; padding-top: 20px; border-top: 1px solid #e5e7eb;">
                <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(200px, 1fr)); gap: 20px;">
                    ${!isDisc ? _campoValorHTML(index, questao) : ''}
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
                                <button onclick="EditorAdmin.removerImagemQuestao(${index}, ${imgIndex})" 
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
                    <button onclick="EditorAdmin.mostrarQuestaoEditor(${index - 1})" 
                            style="padding: 10px 20px; background: #e5e7eb; color: #4b5563; border: none; border-radius: 6px; cursor: pointer; font-weight: 600; display: flex; align-items: center; gap: 8px;">
                        <i class="fas fa-arrow-left"></i> Questão Anterior
                    </button>
                ` : '<div></div>'}
                ${index < questoesParaEditar.length - 1 ? `
                    <button onclick="EditorAdmin.mostrarQuestaoEditor(${index + 1})" 
                            style="padding: 10px 20px; background: #4f46e5; color: white; border: none; border-radius: 6px; cursor: pointer; font-weight: 600; display: flex; align-items: center; gap: 8px;">
                        Próxima Questão <i class="fas fa-arrow-right"></i>
                    </button>
                ` : '<div></div>'}
            </div>
        </div>
    `;

    container.innerHTML = html;
    await inicializarEditoresQuestao(index);
    atualizarIndicadorPeso();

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
            // 🔥 A pontuação máxima agora é o próprio "valor da questão" (ver configurarControlesQuestao)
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

        configurarControlesQuestao(index);

    } catch (error) {
        console.error('❌ Erro ao inicializar editores:', error);
        mostrarAlertaEditor('⚠️ Editores configurados em modo básico.', 'warning');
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

    // 🔥 VALOR DA QUESTÃO (vale para MC e discursiva)
    const inputValor = document.getElementById(`valor-questao-${index}`);
    if (inputValor) {
        inputValor.addEventListener('input', function() {
            const q = questoesParaEditar[index];
            if (!q) return;
            const n = parseFloat(String(this.value).replace(',', '.'));
            if (isNaN(n) || n <= 0) return; // aguarda um valor válido
            q.valor = Math.min(100, n);
            if (_isDiscursiva(q)) q.pontuacaoMaxima = q.valor; // mantém sincronizado
            atualizarInfoValor(index);
            atualizarIndicadorPeso();
        });
        inputValor.addEventListener('blur', function() {
            const q = questoesParaEditar[index];
            if (!q) return;
            q.valor = _clampValor(this.value, q.tipo);
            if (_isDiscursiva(q)) q.pontuacaoMaxima = q.valor;
            this.value = q.valor;
            atualizarInfoValor(index);
            atualizarIndicadorPeso();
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
        valor: _valorPadrao('multipla_escolha'),
        tags: [], imagens: [], temLatex: false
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
        valor: _valorPadrao('discursiva'),
        pontuacaoMaxima: _valorPadrao('discursiva'),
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
function alternarTipoQuestao(index) {
    const q = questoesParaEditar[index];
    if (!q) return;

    if (_isDiscursiva(q)) {
        if (!confirm('Converter para múltipla escolha? A resposta esperada vira explicação e o valor volta ao padrão (1).')) return;
        questoesParaEditar[index] = {
            tipo: 'multipla_escolha',
            pergunta: q.pergunta,
            explicacao: q.explicacao || (q.respostaEsperada ? `<p><strong>Resposta modelo:</strong> ${q.respostaEsperada}</p>` : ''),
            dificuldade: q.dificuldade,
            valor: _valorPadrao('multipla_escolha'),
            tags: q.tags || [], imagens: q.imagens || [], temLatex: q.temLatex || false,
            _id: q._id,
            opcoes: ['<p>Resposta correta</p>', '<p>Resposta incorreta</p>', '<p>Resposta incorreta</p>', '<p>Resposta incorreta</p>', '<p>Resposta incorreta</p>'],
            respostaCorreta: 0
        };
    } else {
        if (!confirm('Converter para discursiva? As alternativas serão descartadas e o valor volta ao padrão (10).')) return;
        questoesParaEditar[index] = {
            tipo: 'discursiva',
            pergunta: q.pergunta,
            explicacao: q.explicacao || '',
            dificuldade: q.dificuldade,
            valor: _valorPadrao('discursiva'),
            tags: q.tags || [], imagens: q.imagens || [], temLatex: q.temLatex || false,
            _id: q._id,
            respostaEsperada: '<p>Descreva a resposta esperada...</p>',
            palavrasChave: [],
            pontuacaoMaxima: _valorPadrao('discursiva'),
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
            <button onclick="EditorAdmin.mostrarQuestaoEditor(${index})" 
                    class="btn-navegacao-questao" data-index="${index}"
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
        <button onclick="EditorAdmin.adicionarNovaQuestaoEditor()" style="padding: 8px 12px; background: #4f46e5; color: white; border: none; border-radius: 6px; cursor: pointer; font-weight: 600; display: flex; align-items: center; gap: 5px; white-space: nowrap;"><i class="fas fa-plus"></i> MC</button>
        <button onclick="EditorAdmin.adicionarNovaQuestaoDiscursiva()" style="padding: 8px 12px; background: #f59e0b; color: white; border: none; border-radius: 6px; cursor: pointer; font-weight: 600; display: flex; align-items: center; gap: 5px; white-space: nowrap;"><i class="fas fa-pen-fancy"></i> Disc</button>
    `;

    container.innerHTML = html;
    atualizarIndicadorPeso();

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
    [`dificuldade-questao-${index}`, `tags-questao-${index}`, `valor-questao-${index}`].forEach(id => {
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
                    <button onclick="EditorAdmin.removerImagemQuestao(${questaoIndex}, ${i})" style="width:100%;padding:4px 8px;background:#ef4444;color:white;border:none;border-radius:4px;cursor:pointer;font-size:0.75rem;">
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

    const pesoTotal = _pesoTotal();

    let html = '<div style="max-width:800px;margin:0 auto;padding:20px;">';
    html += '<h2 style="color:#4b5563;margin-bottom:8px;">Pré-visualização da Prova Editada</h2>';
    html += `<p style="color:#6b7280;font-size:0.9rem;margin-bottom:20px;">Soma dos valores: <strong>${_fmtNum(pesoTotal)}</strong> • a nota final é normalizada para 10.</p>`;
    questoesParaEditar.forEach((q, i) => {
        const isDisc = _isDiscursiva(q);
        const badge = isDisc
            ? '<span style="background:#f59e0b;color:white;padding:2px 8px;border-radius:10px;font-size:.75rem;margin-left:8px;">DISCURSIVA</span>'
            : '<span style="background:#4f46e5;color:white;padding:2px 8px;border-radius:10px;font-size:.75rem;margin-left:8px;">MC</span>';
        const valorQ = Number(q.valor) > 0 ? Number(q.valor) : _valorPadrao(q.tipo);
        const ptsFinais = pesoTotal > 0 ? (valorQ / pesoTotal) * 10 : 0;
        const badgeValor = `<span style="background:#e0e7ff;color:#3730a3;padding:2px 8px;border-radius:10px;font-size:.75rem;margin-left:8px;">Valor ${_fmtNum(valorQ)} (${_fmtNum(ptsFinais)} pt na nota)</span>`;
        let corpo = '';
        if (isDisc) {
            corpo = `
                <div style="margin:15px 0;">
                    <div style="font-size:0.9rem;color:#6b7280;margin-bottom:6px;">
                        <strong>Linhas:</strong> ${q.linhasResposta || 8} &nbsp;•&nbsp;
                        <strong>Valor / pontuação máx.:</strong> ${_fmtNum(valorQ)}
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
                    ${badge}${badgeValor}
                </h3>
                ${corpo}
                <div style="font-size:0.9rem;color:#6b7280;margin-top:10px;">
                    Dificuldade: <span style="font-weight:600;color:#4b5563;">${q.dificuldade || 'Média'}</span>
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
                <button class="modal-close" onclick="EditorAdmin.fecharModal('modalVisualizacaoEditada')">&times;</button>
            </div>
            ${html}
            <div style="padding:20px;text-align:center;border-top:1px solid #e5e7eb;">
                <button onclick="EditorAdmin.fecharModal('modalVisualizacaoEditada')" style="padding:10px 30px;background:#4f46e5;color:white;border:none;border-radius:6px;cursor:pointer;font-weight:600;">Fechar</button>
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
        } else {
            const opcoes = questao.opcoes || [];
            for (let oi = 0; oi < opcoes.length; oi++) {
                const el = document.getElementById(`editor-opcao-${index}-${oi}`);
                if (el) questao.opcoes[oi] = el.innerHTML;
            }
        }

        // 🔥 VALOR da questão (MC e discursiva). Se o campo não está na tela, mantém o do modelo.
        const valorEl = document.getElementById(`valor-questao-${index}`);
        if (valorEl) questao.valor = _clampValor(valorEl.value, questao.tipo);
        else questao.valor = _clampValor(questao.valor, questao.tipo);
        if (isDisc) questao.pontuacaoMaxima = questao.valor;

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
            // 🔥 valor obrigatório e > 0 para qualquer tipo
            if (!q.valor || q.valor <= 0 || q.valor > 100) {
                mostrarAlertaEditor(`❌ Questão ${i + 1}: valor inválido (entre 0,1 e 100).`, 'error');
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
            const valor = _clampValor(q.valor, q.tipo);
            const base = {
                tipo: q.tipo,
                pergunta: q.pergunta,
                explicacao: q.explicacao || '',
                dificuldade: q.dificuldade || 'media',
                valor, // 🔥 enviado ao backend (PUT /api/provas/:id/questoes preserva)
                tags: Array.isArray(q.tags) ? q.tags : [],
                imagens: Array.isArray(q.imagens) ? q.imagens : [],
                temLatex: !!q.temLatex
            };
            if (q._id && !String(q._id).startsWith('temp-')) base._id = q._id;
            if (q.contexto) base.contexto = q.contexto;
            ['pergunta', 'explicacao'].forEach(c => { base[c] = String(base[c]).trim(); });
            if (_isDiscursiva(q)) {
                base.respostaEsperada = (q.respostaEsperada || '').trim();
                base.palavrasChave = Array.isArray(q.palavrasChave) ? q.palavrasChave : [];
                base.pontuacaoMaxima = valor; // 🔥 sempre igual ao valor
                base.linhasResposta = Number(q.linhasResposta) || 8;
            } else {
                base.opcoes = q.opcoes.map(o => String(o).trim());
                base.respostaCorreta = q.respostaCorreta;
            }
            return base;
        });

        // 🔥 Modo memória: propaga para todas as turmas
        const provas = (typeof provaGerada !== 'undefined' && provaGerada && provaGerada.provasPorTurma)
            ? provaGerada.provasPorTurma
            : [];
        if (provas.length > 0) {
            provas.forEach(p => { p.questoes = JSON.parse(JSON.stringify(questoesFinal)); });
        } else if (typeof provaGerada !== 'undefined' && provaGerada) {
            provaGerada.questoes = JSON.parse(JSON.stringify(questoesFinal));
        }

        // Guarda a última edição aplicada
        aoAplicar(JSON.parse(JSON.stringify(questoesFinal)));

        const qtd = provas.length > 0 ? provas.length : 1;
        mostrarAlertaEditor(
            (provaGerada && provaGerada.modoManual)
                ? '✅ Questões prontas! Criando a prova como rascunho...'
                : `✅ Edições aplicadas em memória para ${qtd} turma(s). Clique em "Publicar" para gravar.`,
            'success'
        );

        setTimeout(() => {
            const modoManual = !!(provaGerada && provaGerada.modoManual);
            fecharEditorAvancado();
            if (!modoManual) mostrarAlerta('mostrarAlertaGeralProva',
                `✅ Questões atualizadas. Serão aplicadas a ${qtd} turma(s) ao publicar.`,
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

function fecharModal(id) {
    const modal = document.getElementById(id || 'modalVisualizacaoEditada');
    if (modal) modal.style.display = 'none';
}

function abrir(dados, quandoAplicar, funcaoAlerta) {
    provaGerada = dados;
    aoAplicar = quandoAplicar;
    alertar = funcaoAlerta;
    return abrirEdicaoQuestoesPreview();
}

return {
    abrir,
    adicionarNovaQuestaoDiscursiva,
    adicionarNovaQuestaoEditor,
    adicionarOpcaoAvancada,
    adicionarPalavraChave,
    alternarTipoQuestao,
    fecharEditorAvancado,
    inserirFormulaMatematica,
    inserirImagemQuestao,
    inserirTabelaQuestao,
    marcarOpcaoCorreta,
    mostrarQuestaoEditor,
    moverQuestaoEditor,
    removerImagemQuestao,
    removerOpcaoAvancada,
    removerPalavraChave,
    removerQuestaoEditor,
    salvarQuestoesEditadasAvancado,
    visualizarProvaEditada,
    fecharModal
};
})();
window.EditorAdmin = EditorAdmin;
})();

window.__adminSimplesMixins = window.__adminSimplesMixins || {};
window.__adminSimplesMixins['provas-criar'] = {
    // Mesmo formulário do painel admin
    mostrarFormCriarProva() {
        this.carregarNovaProva();
    },

    fecharFormCriarProva() {
        this.provaGeradaAdmin = null;
        this.carregarProvas();
    },

    async carregarNovaProva() {
        this._questoesManualAdmin = null;
        const contentArea = document.getElementById('contentArea');

        contentArea.innerHTML = `
            <div class="prova-professional-container">
                <!-- HEADER PROFISSIONAL -->
                <div class="prova-header-gradient">
                    <div class="header-content">
                        <div class="header-icon">
                            <i class="fas fa-magic"></i>
                        </div>
                        <div class="header-text">
                            <h1>Criar Nova Prova com IA</h1>
                            <p>Preencha os dados abaixo e a inteligência artificial criará as questões automaticamente</p>
                        </div>
                        <button class="btn-voltar" onclick="adminSimples.switchSection('provas')">
                            <i class="fas fa-arrow-left"></i> Voltar
                        </button>
                    </div>

                    <!-- Status Steps -->
                    <div class="progress-steps">
                        <div class="step active" id="step1">
                            <div class="step-number">1</div>
                            <div class="step-label">Configuração</div>
                        </div>
                        <div class="step" id="step2">
                            <div class="step-number">2</div>
                            <div class="step-label">Geração</div>
                        </div>
                        <div class="step" id="step3">
                            <div class="step-number">3</div>
                            <div class="step-label">Revisão</div>
                        </div>
                        <div class="step" id="step4">
                            <div class="step-number">4</div>
                            <div class="step-label">Publicação</div>
                        </div>
                    </div>
                </div>

                <!-- Alertas -->
                <div id="alertProvaAdmin" class="alert-professional" style="display: none;"></div>

                <!-- Formulário Principal -->
                <div class="form-professional-card" id="formCard">
                    <div class="card-header">
                        <div class="header-title">
                            <i class="fas fa-cog"></i>
                            <h2>Configurações da Prova</h2>
                        </div>
                        <span class="badge-novo">NOVA</span>
                    </div>

                    <form id="formNovaProvaAdmin">
                        <!-- Linha 1: Tema (Full Width) -->
                        <div class="form-row full-width">
                            <div class="form-group tema-group">
                                <label class="form-label">
                                    <i class="fas fa-lightbulb"></i>
                                    <span>Tema da Prova <span class="required">*</span></span>
                                </label>
                                <div class="input-wrapper">
                                    <textarea
                                        id="temaProvaAdmin"
                                        class="form-control tema-input"
                                        placeholder="Ex: 'Equações do 2º grau', 'Segunda Guerra Mundial', 'Fotossíntese'..."
                                        required
                                        rows="2"
                                    ></textarea>
                                    <div class="input-hint">
                                        <i class="fas fa-info-circle"></i>
                                        Seja específico para melhores resultados
                                    </div>
                                </div>
                            </div>
                        </div>

                        <!-- Linha 2: Título e Período -->
                        <div class="form-row">
                            <div class="form-group">
                                <label class="form-label">
                                    <i class="fas fa-heading"></i>
                                    <span>Título <span class="required">*</span></span>
                                </label>
                                <div class="input-wrapper">
                                    <input
                                        type="text"
                                        id="tituloProvaAdmin"
                                        class="form-control"
                                        placeholder="Ex: Prova Bimestral"
                                        required
                                    >
                                </div>
                            </div>

                            <div class="form-group">
                                <label class="form-label">
                                    <i class="fas fa-calendar-week"></i>
                                    <span>Período <span class="required">*</span></span>
                                </label>
                                <div class="input-wrapper">
                                    <select id="periodoProvaAdmin" class="form-control" required>
                                        <option value="" disabled selected>Selecione...</option>
                                        <option value="1">1º Período</option>
                                        <option value="2">2º Período</option>
                                        <option value="3">3º Período</option>
                                        <option value="4">4º Período</option>
                                    </select>
                                </div>
                            </div>
                        </div>

                        <!-- Linha 3: Professor e Turma -->
                        <div class="form-row">
                            <div class="form-group">
                                <label class="form-label">
                                    <i class="fas fa-chalkboard-teacher"></i>
                                    <span>Professor Responsável <span class="required">*</span></span>
                                </label>
                                <div class="input-wrapper select-wrapper">
                                    <select id="professorProvaAdmin" class="form-control" required>
                                        <option value="" disabled selected>Carregando professores...</option>
                                    </select>
                                    <i class="fas fa-chevron-down select-arrow"></i>
                                </div>
                                <div class="input-hint">
                                    <i class="fas fa-info-circle"></i>
                                    A prova será atribuída a este professor
                                </div>
                            </div>

                            <div class="form-group">
                                <label class="form-label">
                                    <i class="fas fa-school"></i>
                                    <span>Turmas (selecione uma ou mais) <span class="required">*</span></span>
                                </label>
                                <div id="turmasProvaAdmin" style="display:flex;flex-wrap:wrap;gap:8px;padding:12px;border:1px solid #e2e8f0;border-radius:12px;background:#f8fafc;max-height:220px;overflow-y:auto;">
                                    <span style="color:#94a3b8;font-size:13px;">Selecione um professor para ver as turmas</span>
                                </div>
                            </div>
                        </div>

                        <!-- Linha 4: Tipo e Quantidade -->
                        <div class="form-row">
                            <div class="form-group">
                                <label class="form-label">
                                    <i class="fas fa-file-alt"></i>
                                    <span>Tipo de Prova <span class="required">*</span></span>
                                </label>
                                <div class="input-wrapper select-wrapper">
                                    <select id="tipoProvaAdmin" class="form-control" required onchange="adminSimples.mudarTipoProvaAdmin()">
                                        <option value="simples">📝 Simples (5 alternativas)</option>
                                        <option value="enem">🎯 Formato ENEM (com texto base)</option>
                                        <option value="adaptada">♿ Adaptada (3 alternativas)</option>
                                    </select>
                                    <i class="fas fa-chevron-down select-arrow"></i>
                                </div>
                            </div>

                            <div class="form-group">
                                <label class="form-label">
                                    <i class="fas fa-question-circle"></i>
                                    <span>Quantidade <span class="required">*</span></span>
                                </label>
                                <div class="input-wrapper select-wrapper">
                                    <select id="quantidadeQuestoesAdmin" class="form-control" required>
                                        <option value="5">5 questões</option>
                                        <option value="10" selected>10 questões</option>
                                        <option value="15">15 questões</option>
                                        <option value="20">20 questões</option>
                                        <option value="25">25 questões</option>
                                        <option value="30">30 questões</option>
                                    </select>
                                    <i class="fas fa-chevron-down select-arrow"></i>
                                </div>
                            </div>

                            <div class="form-group">
                                <label class="form-label">
                                    <i class="fas fa-chart-line"></i>
                                    <span>Dificuldade <span class="required">*</span></span>
                                </label>
                                <div class="input-wrapper select-wrapper">
                                    <select id="dificuldadeAdmin" class="form-control" required>
                                        <option value="facil">🟢 Fácil</option>
                                        <option value="media" selected>🟡 Médio</option>
                                        <option value="dificil">🔴 Difícil</option>
                                    </select>
                                    <i class="fas fa-chevron-down select-arrow"></i>
                                </div>
                            </div>
                        </div>

                        <!-- 🆕 COMPOSIÇÃO DAS QUESTÕES -->
                        <div class="form-row">
                            <div class="form-group">
                                <label class="form-label">
                                    <i class="fas fa-list-ul"></i>
                                    <span>Composição das questões <span class="required">*</span></span>
                                </label>
                                <div class="input-wrapper select-wrapper">
                                    <select id="composicaoProvaAdmin" class="form-control" onchange="adminSimples.mudarComposicaoProva()">
                                        <option value="mc">📋 Só múltipla escolha</option>
                                        <option value="mista">📝 Mista (MC + discursivas)</option>
                                        <option value="discursiva">✍️ Só discursivas</option>
                                    </select>
                                    <i class="fas fa-chevron-down select-arrow"></i>
                                </div>
                            </div>

                            <div class="form-group" id="qtdDiscursivasGroup" style="display: none;">
                                <label class="form-label">
                                    <i class="fas fa-pen-fancy"></i>
                                    <span>Qtd. de discursivas</span>
                                </label>
                                <div class="input-wrapper">
                                    <input type="number" id="qtdDiscursivasAdmin" class="form-control"
                                        min="0" value="2">
                                </div>
                                <div class="input-hint">
                                    <i class="fas fa-info-circle"></i>
                                    Será subtraído do total de questões
                                </div>
                            </div>
                        </div>

                        <!-- Linha 5: Datas e Horários -->
                        <div class="form-row">
                            <div class="form-group">
                                <label class="form-label">
                                    <i class="fas fa-calendar-alt"></i>
                                    <span>Data Limite</span>
                                </label>
                                <div class="input-wrapper">
                                    <input type="date" id="dataLimiteAdmin" class="form-control">
                                </div>
                            </div>

                            <div class="form-group">
                                <label class="form-label">
                                    <i class="fas fa-clock"></i>
                                    <span>Horário Início <span class="required">*</span></span>
                                </label>
                                <div class="input-wrapper">
                                    <input type="time" id="horarioInicioAdmin" class="form-control" value="08:00" required>
                                </div>
                            </div>

                            <div class="form-group">
                                <label class="form-label">
                                    <i class="fas fa-clock"></i>
                                    <span>Horário Término <span class="required">*</span></span>
                                </label>
                                <div class="input-wrapper">
                                    <input type="time" id="horarioTerminoAdmin" class="form-control" value="09:30" required>
                                </div>
                            </div>
                        </div>

                        <!-- Duração Calculada -->
                        <div class="duracao-card">
                            <div class="duracao-icon">
                                <i class="fas fa-hourglass-half"></i>
                            </div>
                            <div class="duracao-content">
                                <span class="duracao-label">Duração da Prova</span>
                                <span class="duracao-valor" id="duracaoCalculadaAdmin">Calculando...</span>
                            </div>
                        </div>

                        <!-- Seção de Anexos (ENEM) -->
                        <div id="secaoAnexosAdmin" class="anexos-section" style="display: none;">
                            <div class="anexos-header">
                                <div class="anexos-title">
                                    <i class="fas fa-paperclip"></i>
                                    <h3>Materiais de Referência</h3>
                                </div>
                                <p class="anexos-subtitle">Adicione arquivos, textos ou links para a IA usar como base</p>
                            </div>

                            <!-- Tabs de Anexos -->
                            <div class="anexos-tabs">
                                <button type="button" class="anexo-tab active" onclick="adminSimples.mostrarTabAnexoAdmin('upload')">
                                    <i class="fas fa-upload"></i>
                                    Upload
                                </button>
                                <button type="button" class="anexo-tab" onclick="adminSimples.mostrarTabAnexoAdmin('texto')">
                                    <i class="fas fa-file-alt"></i>
                                    Texto
                                </button>
                                <button type="button" class="anexo-tab" onclick="adminSimples.mostrarTabAnexoAdmin('link')">
                                    <i class="fas fa-link"></i>
                                    Link
                                </button>
                            </div>

                            <!-- Tab Upload -->
                            <div id="tab-upload-admin" class="anexo-tab-content active">
                                <div class="upload-area"
                                    onclick="document.getElementById('fileInputAdmin').click()"
                                    ondrop="adminSimples.handleDropAdmin(event)"
                                    ondragover="adminSimples.handleDragOverAdmin(event)"
                                    ondragleave="adminSimples.handleDragLeaveAdmin(event)">
                                    <i class="fas fa-cloud-upload-alt"></i>
                                    <h4>Arraste arquivos ou clique para selecionar</h4>
                                    <p>PDF, imagens, TXT, DOC, DOCX (até 10MB)</p>
                                    <button type="button" class="btn-upload">
                                        <i class="fas fa-folder-open"></i>
                                        Selecionar Arquivos
                                    </button>
                                </div>
                                <input type="file" id="fileInputAdmin" multiple style="display: none;"
                                    accept=".pdf,.jpg,.jpeg,.png,.gif,.txt,.doc,.docx" onchange="adminSimples.handleFileSelectAdmin(event)">
                            </div>

                            <!-- Tab Texto -->
                            <div id="tab-texto-admin" class="anexo-tab-content">
                                <div class="form-group">
                                    <label>Título do Texto</label>
                                    <input type="text" id="textoTituloAdmin" class="form-control" placeholder="Ex: Artigo sobre fotossíntese">
                                </div>
                                <div class="form-group">
                                    <label>Conteúdo</label>
                                    <textarea id="textoConteudoAdmin" class="form-control" rows="4" placeholder="Cole o texto completo aqui..."></textarea>
                                </div>
                                <button type="button" class="btn-add-anexo" onclick="adminSimples.adicionarTextoAdmin()">
                                    <i class="fas fa-plus"></i>
                                    Adicionar Texto
                                </button>
                            </div>

                            <!-- Tab Link -->
                            <div id="tab-link-admin" class="anexo-tab-content">
                                <div class="form-group">
                                    <label>Título</label>
                                    <input type="text" id="linkTituloAdmin" class="form-control" placeholder="Ex: Artigo da NASA">
                                </div>
                                <div class="form-group">
                                    <label>URL</label>
                                    <input type="url" id="linkURLAdmin" class="form-control" placeholder="https://...">
                                </div>
                                <button type="button" class="btn-add-anexo" onclick="adminSimples.adicionarLinkAdmin()">
                                    <i class="fas fa-plus"></i>
                                    Adicionar Link
                                </button>
                            </div>

                            <!-- Lista de Anexos -->
                            <div class="anexos-lista" id="listaAnexosAdmin">
                                <div id="emptyAnexosAdmin" class="empty-anexos">
                                    <i class="fas fa-inbox"></i>
                                    <p>Nenhum material adicionado</p>
                                </div>
                            </div>
                            <div class="anexos-counter" id="contadorAnexosAdmin">0</div>
                        </div>

                        <!-- Informações IA -->
                        <div class="info-ia-card">
                            <div class="ia-icon">
                                <i class="fas fa-robot"></i>
                            </div>
                            <div class="ia-content">
                                <h4>Sobre a Inteligência Artificial</h4>
                                <p>A prova será gerada automaticamente usando IA com questões adaptadas ao tema e dificuldade selecionados.</p>
                                <ul class="ia-features">
                                    <li><i class="fas fa-check-circle"></i> Questões personalizadas</li>
                                    <li><i class="fas fa-check-circle"></i> Respostas com explicações</li>
                                    <li><i class="fas fa-check-circle"></i> Nível de dificuldade ajustado</li>
                                </ul>
                            </div>
                        </div>

                        <!-- Botão Gerar (DENTRO do form, tipo submit) -->
                        <button type="submit" class="btn-generate" id="btnGerarProvaAdmin">
                            <i class="fas fa-magic"></i>
                            <span>Gerar Prova com IA</span>
                            <i class="fas fa-arrow-right"></i>
                        </button>

                        <!-- Botão Montar manualmente (sem IA) -->
                        <button type="button" class="btn-generate" id="btnMontarManualAdmin" onclick="adminSimples.montarProvaManualAdmin()" style="margin-top: 12px; background: linear-gradient(135deg, #f59e0b, #d97706);">
                            <i class="fas fa-pen-fancy"></i>
                            <span>Montar manualmente (sem IA)</span>
                            <i class="fas fa-arrow-right"></i>
                        </button>
                    </form>
                </div>

                <!-- Preview das Questões -->
                <div id="previewQuestoesAdmin" class="preview-professional-card" style="display: none;">
                    <div class="preview-header">
                        <div class="preview-title">
                            <i class="fas fa-eye"></i>
                            <h2>Pré-visualização da Prova</h2>
                        </div>
                        <span class="preview-badge" id="questoesCount">0 questões</span>
                    </div>

                    <div class="questoes-container" id="questoesPreviewAdmin"></div>

                    <div class="preview-actions">
                        <button class="btn-preview btn-publish" onclick="adminSimples.publicarProvaAdmin()">
                            <i class="fas fa-paper-plane"></i>
                            Publicar Prova
                        </button>
                        <button class="btn-preview btn-draft" onclick="adminSimples.salvarComoRascunhoAdmin()">
                            <i class="fas fa-save"></i>
                            Salvar como Rascunho
                        </button>
                        <button class="btn-preview btn-edit" onclick="adminSimples.abrirEdicaoQuestoesPreview()">
                            <i class="fas fa-edit"></i>
                            Editar Questões
                        </button>
                        <button class="btn-preview btn-regenerate" onclick="adminSimples.regenerarProvaAdmin()">
                            <i class="fas fa-redo"></i>
                            Regenerar
                        </button>
                        <button class="btn-preview btn-cancel" onclick="adminSimples.cancelarProvaAdmin()">
                            <i class="fas fa-times"></i>
                            Cancelar
                        </button>
                    </div>
                </div>
            </div>

            <style>
                .prova-professional-container {
                    max-width: 1200px;
                    margin: 0 auto;
                    padding: 20px;
                }

                .prova-header-gradient {
                    background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
                    border-radius: 20px;
                    padding: 30px;
                    margin-bottom: 30px;
                    color: white;
                    position: relative;
                    overflow: hidden;
                    box-shadow: 0 10px 30px rgba(102, 126, 234, 0.3);
                }

                .prova-header-gradient::before {
                    content: '';
                    position: absolute;
                    top: -50px;
                    right: -50px;
                    width: 200px;
                    height: 200px;
                    background: rgba(255, 255, 255, 0.1);
                    border-radius: 50%;
                }

                .prova-header-gradient::after {
                    content: '';
                    position: absolute;
                    bottom: -80px;
                    left: -80px;
                    width: 300px;
                    height: 300px;
                    background: rgba(255, 255, 255, 0.05);
                    border-radius: 50%;
                }

                .header-content {
                    display: flex;
                    align-items: center;
                    gap: 20px;
                    position: relative;
                    z-index: 2;
                    flex-wrap: wrap;
                }

                .header-icon {
                    width: 70px;
                    height: 70px;
                    background: rgba(255, 255, 255, 0.2);
                    border-radius: 20px;
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    font-size: 30px;
                    backdrop-filter: blur(10px);
                    border: 1px solid rgba(255, 255, 255, 0.3);
                }

                .header-text {
                    flex: 1;
                }

                .header-text h1 {
                    margin: 0;
                    font-size: 28px;
                    font-weight: 600;
                }

                .header-text p {
                    margin: 5px 0 0;
                    opacity: 0.9;
                    font-size: 14px;
                }

                .btn-voltar {
                    background: rgba(255, 255, 255, 0.15);
                    border: 1px solid rgba(255, 255, 255, 0.3);
                    color: white;
                    padding: 12px 24px;
                    border-radius: 40px;
                    font-size: 14px;
                    font-weight: 600;
                    cursor: pointer;
                    display: flex;
                    align-items: center;
                    gap: 8px;
                    transition: all 0.3s;
                    backdrop-filter: blur(10px);
                }

                .btn-voltar:hover {
                    background: rgba(255, 255, 255, 0.25);
                    transform: translateX(-5px);
                }

                .progress-steps {
                    display: flex;
                    justify-content: space-between;
                    margin-top: 40px;
                    position: relative;
                    z-index: 2;
                    max-width: 600px;
                    margin-left: auto;
                    margin-right: auto;
                }

                .progress-steps::before {
                    content: '';
                    position: absolute;
                    top: 15px;
                    left: 0;
                    right: 0;
                    height: 2px;
                    background: rgba(255, 255, 255, 0.2);
                    z-index: 1;
                }

                .step {
                    position: relative;
                    z-index: 2;
                    text-align: center;
                    flex: 1;
                }

                .step-number {
                    width: 32px;
                    height: 32px;
                    background: rgba(255, 255, 255, 0.2);
                    border-radius: 50%;
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    font-weight: 600;
                    margin: 0 auto 8px;
                    border: 2px solid transparent;
                    transition: all 0.3s;
                }

                .step.active .step-number {
                    background: white;
                    color: #667eea;
                    border-color: white;
                    box-shadow: 0 0 20px rgba(255, 255, 255, 0.5);
                }

                .step-label {
                    font-size: 12px;
                    opacity: 0.8;
                }

                .step.active .step-label {
                    opacity: 1;
                    font-weight: 600;
                }

                .form-professional-card {
                    background: white;
                    border-radius: 24px;
                    padding: 30px;
                    box-shadow: 0 20px 40px rgba(0, 0, 0, 0.05);
                    margin-bottom: 30px;
                    border: 1px solid rgba(0, 0, 0, 0.05);
                }

                .card-header {
                    display: flex;
                    justify-content: space-between;
                    align-items: center;
                    margin-bottom: 30px;
                    padding-bottom: 20px;
                    border-bottom: 2px solid #f0f0f0;
                }

                .header-title {
                    display: flex;
                    align-items: center;
                    gap: 12px;
                }

                .header-title i {
                    font-size: 24px;
                    color: #667eea;
                    background: #f0f4ff;
                    padding: 10px;
                    border-radius: 12px;
                }

                .header-title h2 {
                    margin: 0;
                    font-size: 20px;
                    color: #333;
                }

                .badge-novo {
                    background: linear-gradient(135deg, #10b981, #059669);
                    color: white;
                    padding: 6px 12px;
                    border-radius: 30px;
                    font-size: 12px;
                    font-weight: 600;
                }

                .form-row {
                    display: grid;
                    grid-template-columns: repeat(auto-fit, minmax(250px, 1fr));
                    gap: 20px;
                    margin-bottom: 20px;
                }

                .form-row.full-width {
                    grid-template-columns: 1fr;
                }

                .form-group {
                    position: relative;
                }

                .form-label {
                    display: flex;
                    align-items: center;
                    gap: 8px;
                    margin-bottom: 8px;
                    font-weight: 500;
                    color: #4a5568;
                    font-size: 14px;
                }

                .form-label i {
                    color: #667eea;
                    font-size: 14px;
                }

                .required {
                    color: #ef4444;
                    margin-left: 4px;
                }

                .input-wrapper {
                    position: relative;
                }

                .form-control {
                    width: 100%;
                    padding: 12px 16px;
                    border: 2px solid #e2e8f0;
                    border-radius: 12px;
                    font-size: 14px;
                    transition: all 0.3s;
                    background: white;
                    box-sizing: border-box;
                }

                .form-control:focus {
                    outline: none;
                    border-color: #667eea;
                    box-shadow: 0 0 0 4px rgba(102, 126, 234, 0.1);
                }

                .tema-input {
                    min-height: 80px;
                    resize: vertical;
                }

                .input-hint {
                    margin-top: 6px;
                    font-size: 12px;
                    color: #94a3b8;
                    display: flex;
                    align-items: center;
                    gap: 4px;
                }

                .select-wrapper {
                    position: relative;
                }

                .select-wrapper select {
                    appearance: none;
                    padding-right: 40px;
                }

                .select-arrow {
                    position: absolute;
                    right: 16px;
                    top: 50%;
                    transform: translateY(-50%);
                    color: #94a3b8;
                    pointer-events: none;
                    font-size: 12px;
                }

                .duracao-card {
                    background: linear-gradient(135deg, #f8f9fa, #e9ecef);
                    border-radius: 16px;
                    padding: 20px;
                    display: flex;
                    align-items: center;
                    gap: 20px;
                    margin: 30px 0 20px;
                    border: 1px solid #dee2e6;
                }

                .duracao-icon {
                    width: 60px;
                    height: 60px;
                    background: linear-gradient(135deg, #667eea, #764ba2);
                    border-radius: 16px;
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    color: white;
                    font-size: 24px;
                }

                .duracao-content {
                    flex: 1;
                    display: flex;
                    justify-content: space-between;
                    align-items: center;
                }

                .duracao-label {
                    font-size: 16px;
                    font-weight: 500;
                    color: #4a5568;
                }

                .duracao-valor {
                    font-size: 24px;
                    font-weight: 700;
                    background: linear-gradient(135deg, #667eea, #764ba2);
                    -webkit-background-clip: text;
                    -webkit-text-fill-color: transparent;
                }

                .anexos-section {
                    background: #f8fafc;
                    border-radius: 20px;
                    padding: 25px;
                    margin: 20px 0;
                    border: 2px dashed #cbd5e0;
                }

                .anexos-header {
                    margin-bottom: 20px;
                }

                .anexos-title {
                    display: flex;
                    align-items: center;
                    gap: 10px;
                    margin-bottom: 5px;
                }

                .anexos-title i {
                    font-size: 20px;
                    color: #667eea;
                }

                .anexos-title h3 {
                    margin: 0;
                    font-size: 18px;
                    color: #333;
                }

                .anexos-subtitle {
                    margin: 0;
                    color: #718096;
                    font-size: 14px;
                }

                .anexos-tabs {
                    display: flex;
                    gap: 10px;
                    margin-bottom: 20px;
                    border-bottom: 2px solid #e2e8f0;
                    padding-bottom: 10px;
                }

                .anexo-tab {
                    padding: 8px 20px;
                    background: none;
                    border: none;
                    border-radius: 30px;
                    font-size: 14px;
                    font-weight: 600;
                    color: #718096;
                    cursor: pointer;
                    display: flex;
                    align-items: center;
                    gap: 8px;
                    transition: all 0.3s;
                }

                .anexo-tab:hover {
                    color: #667eea;
                    background: #f0f4ff;
                }

                .anexo-tab.active {
                    background: linear-gradient(135deg, #667eea, #764ba2);
                    color: white;
                }

                .anexo-tab-content {
                    display: none;
                }

                .anexo-tab-content.active {
                    display: block;
                }

                .upload-area {
                    background: white;
                    border: 3px dashed #cbd5e0;
                    border-radius: 16px;
                    padding: 40px;
                    text-align: center;
                    cursor: pointer;
                    transition: all 0.3s;
                }

                .upload-area:hover {
                    border-color: #667eea;
                    background: #f0f4ff;
                }

                .upload-area i {
                    font-size: 48px;
                    color: #667eea;
                    margin-bottom: 15px;
                }

                .upload-area h4 {
                    margin: 0 0 5px;
                    color: #333;
                }

                .upload-area p {
                    margin: 0 0 20px;
                    color: #718096;
                    font-size: 14px;
                }

                .btn-upload {
                    background: linear-gradient(135deg, #667eea, #764ba2);
                    color: white;
                    border: none;
                    padding: 12px 30px;
                    border-radius: 40px;
                    font-weight: 600;
                    cursor: pointer;
                    transition: all 0.3s;
                }

                .btn-upload:hover {
                    transform: translateY(-2px);
                    box-shadow: 0 10px 20px rgba(102, 126, 234, 0.3);
                }

                .btn-add-anexo {
                    width: 100%;
                    padding: 12px;
                    background: linear-gradient(135deg, #10b981, #059669);
                    color: white;
                    border: none;
                    border-radius: 12px;
                    font-weight: 600;
                    cursor: pointer;
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    gap: 8px;
                    transition: all 0.3s;
                }

                .btn-add-anexo:hover {
                    transform: translateY(-2px);
                    box-shadow: 0 10px 20px rgba(16, 185, 129, 0.3);
                }

                .anexos-lista {
                    margin-top: 20px;
                    min-height: 50px;
                }

                .empty-anexos {
                    text-align: center;
                    padding: 20px;
                    color: #94a3b8;
                }

                .empty-anexos i {
                    font-size: 32px;
                    margin-bottom: 10px;
                    opacity: 0.5;
                }

                .empty-anexos p {
                    margin: 0;
                    font-size: 14px;
                }

                .anexos-counter {
                    margin-top: 15px;
                    text-align: right;
                    font-size: 14px;
                    font-weight: 600;
                    color: #667eea;
                }

                .info-ia-card {
                    background: linear-gradient(135deg, #f0f9ff, #e6f0ff);
                    border-radius: 20px;
                    padding: 25px;
                    margin: 30px 0 20px;
                    display: flex;
                    gap: 20px;
                    border: 1px solid #b3d9ff;
                }

                .ia-icon {
                    width: 70px;
                    height: 70px;
                    background: linear-gradient(135deg, #667eea, #764ba2);
                    border-radius: 20px;
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    color: white;
                    font-size: 30px;
                    flex-shrink: 0;
                }

                .ia-content {
                    flex: 1;
                }

                .ia-content h4 {
                    margin: 0 0 10px;
                    color: #333;
                    font-size: 18px;
                }

                .ia-content p {
                    margin: 0 0 15px;
                    color: #4a5568;
                    font-size: 14px;
                    line-height: 1.6;
                }

                .ia-features {
                    list-style: none;
                    padding: 0;
                    margin: 0;
                    display: flex;
                    flex-wrap: wrap;
                    gap: 15px;
                }

                .ia-features li {
                    display: flex;
                    align-items: center;
                    gap: 6px;
                    font-size: 13px;
                    color: #2d3748;
                }

                .ia-features i {
                    color: #10b981;
                    font-size: 14px;
                }

                .btn-generate {
                    width: 100%;
                    padding: 18px;
                    background: linear-gradient(135deg, #667eea, #764ba2);
                    color: white;
                    border: none;
                    border-radius: 50px;
                    font-size: 18px;
                    font-weight: 600;
                    cursor: pointer;
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    gap: 12px;
                    transition: all 0.3s;
                    box-shadow: 0 10px 30px rgba(102, 126, 234, 0.3);
                    margin-top: 30px;
                }

                .btn-generate:hover {
                    transform: translateY(-3px);
                    box-shadow: 0 20px 40px rgba(102, 126, 234, 0.4);
                }

                .btn-generate:disabled {
                    opacity: 0.7;
                    cursor: not-allowed;
                    transform: none;
                }

                .preview-professional-card {
                    background: white;
                    border-radius: 24px;
                    padding: 30px;
                    box-shadow: 0 20px 40px rgba(0, 0, 0, 0.05);
                    border: 1px solid #e2e8f0;
                    animation: slideUp 0.5s ease-out;
                }

                .preview-header {
                    display: flex;
                    justify-content: space-between;
                    align-items: center;
                    margin-bottom: 25px;
                    padding-bottom: 20px;
                    border-bottom: 2px solid #f0f0f0;
                }

                .preview-title {
                    display: flex;
                    align-items: center;
                    gap: 12px;
                }

                .preview-title i {
                    font-size: 24px;
                    color: #667eea;
                    background: #f0f4ff;
                    padding: 10px;
                    border-radius: 12px;
                }

                .preview-title h2 {
                    margin: 0;
                    font-size: 20px;
                    color: #333;
                }

                .preview-badge {
                    background: #f0f4ff;
                    color: #667eea;
                    padding: 6px 15px;
                    border-radius: 30px;
                    font-size: 14px;
                    font-weight: 600;
                }

                .questoes-container {
                    max-height: 600px;
                    overflow-y: auto;
                    padding: 10px;
                    margin-bottom: 25px;
                }

                .questao-preview-item {
                    background: #f8fafc;
                    border-radius: 16px;
                    padding: 20px;
                    margin-bottom: 20px;
                    border-left: 4px solid #667eea;
                    animation: fadeIn 0.5s ease-out;
                }

                .questao-header {
                    display: flex;
                    justify-content: space-between;
                    align-items: center;
                    margin-bottom: 15px;
                }

                .questao-numero {
                    background: #667eea;
                    color: white;
                    padding: 4px 12px;
                    border-radius: 30px;
                    font-size: 12px;
                    font-weight: 600;
                }

                .questao-tipo {
                    padding: 4px 12px;
                    border-radius: 30px;
                    font-size: 12px;
                    font-weight: 600;
                }

                .tipo-simples { background: #dbeafe; color: #1e40af; }
                .tipo-enem { background: #fef3c7; color: #92400e; }
                .tipo-adaptada { background: #d1fae5; color: #065f46; }

                .questao-pergunta {
                    font-size: 16px;
                    font-weight: 600;
                    color: #333;
                    margin-bottom: 15px;
                    line-height: 1.6;
                }

                .opcoes-preview {
                    margin-bottom: 15px;
                }

                .opcao-preview {
                    padding: 10px 15px;
                    margin-bottom: 8px;
                    border: 2px solid #e2e8f0;
                    border-radius: 10px;
                    font-size: 14px;
                    color: #4a5568;
                    transition: all 0.3s;
                }

                .opcao-preview.correta {
                    background: #d1fae5;
                    border-color: #10b981;
                    color: #065f46;
                    font-weight: 500;
                }

                .preview-actions {
                    display: flex;
                    gap: 12px;
                    flex-wrap: wrap;
                    justify-content: center;
                    padding-top: 20px;
                    border-top: 2px solid #f0f0f0;
                }

                .btn-preview {
                    padding: 12px 24px;
                    border: none;
                    border-radius: 40px;
                    font-size: 14px;
                    font-weight: 600;
                    cursor: pointer;
                    display: flex;
                    align-items: center;
                    gap: 8px;
                    transition: all 0.3s;
                    flex: 1;
                    min-width: 150px;
                    justify-content: center;
                }

                .btn-publish {
                    background: linear-gradient(135deg, #10b981, #059669);
                    color: white;
                }

                .btn-draft {
                    background: linear-gradient(135deg, #6366f1, #4f46e5);
                    color: white;
                }

                .btn-edit {
                    background: linear-gradient(135deg, #f59e0b, #d97706);
                    color: white;
                }

                .btn-regenerate {
                    background: linear-gradient(135deg, #ef4444, #dc2626);
                    color: white;
                }

                .btn-cancel {
                    background: #e2e8f0;
                    color: #4a5568;
                }

                .btn-preview:hover {
                    transform: translateY(-2px);
                    box-shadow: 0 10px 20px rgba(0, 0, 0, 0.1);
                }

                .alert-professional {
                    padding: 16px 24px;
                    border-radius: 12px;
                    margin-bottom: 20px;
                    display: flex;
                    align-items: center;
                    gap: 12px;
                    animation: slideIn 0.3s ease-out;
                    border-left: 4px solid transparent;
                }

                .alert-professional.alert-success {
                    background: #d1fae5;
                    border-color: #10b981;
                    color: #065f46;
                }

                .alert-professional.alert-error {
                    background: #fee2e2;
                    border-color: #ef4444;
                    color: #7f1d1d;
                }

                .alert-professional.alert-info {
                    background: #dbeafe;
                    border-color: #3b82f6;
                    color: #1e40af;
                }

                .alert-professional i {
                    font-size: 20px;
                }

                @keyframes slideUp {
                    from { opacity: 0; transform: translateY(30px); }
                    to { opacity: 1; transform: translateY(0); }
                }

                @keyframes slideIn {
                    from { opacity: 0; transform: translateX(-20px); }
                    to { opacity: 1; transform: translateX(0); }
                }

                @keyframes fadeIn {
                    from { opacity: 0; transform: translateY(10px); }
                    to { opacity: 1; transform: translateY(0); }
                }

                @media (max-width: 768px) {
                    .prova-header-gradient { padding: 20px; }
                    .header-content { flex-direction: column; text-align: center; }
                    .progress-steps { display: none; }
                    .form-row { grid-template-columns: 1fr; }
                    .duracao-content { flex-direction: column; align-items: flex-start; gap: 10px; }
                    .preview-actions { flex-direction: column; }
                    .btn-preview { width: 100%; }
                    .info-ia-card { flex-direction: column; align-items: center; text-align: center; }
                    .ia-features { justify-content: center; }
                }
            </style>
        `;

        // Configurar eventos (submit do form + cálculo de duração + etc)
        this.configurarEventosProvaAdmin();

        // Carregar dados após o HTML estar no DOM
        setTimeout(() => {
            this.carregarTurmasParaProva();
            this.carregarProfessoresParaProva();
        }, 100);

        // 🔧 REDE DE SEGURANÇA: se por qualquer motivo o form.addEventListener
        // não tiver sido anexado corretamente, adiciona um fallback no botão
        setTimeout(() => {
            const btn = document.getElementById('btnGerarProvaAdmin');
            if (!btn) return;

            // Se o botão não está em um form (bug estrutural), força onclick
            if (!btn.form) {
                console.warn('⚠️ btnGerarProvaAdmin sem form — ativando fallback onclick');
                btn.addEventListener('click', (e) => {
                    e.preventDefault();
                    this.gerarProvaAdmin();
                });
            }
        }, 200);
    },

    // ============ MONTAR PROVA MANUALMENTE (sem IA) ============
    // Reaproveita o EditorAdmin (o mesmo da edição do preview) para o admin escrever
    // as questões e grava como RASCUNHO via POST /api/turmas/:id/prova-manual.
    // Depois segue o mesmo fluxo do gerarProvaAdmin: preview + Publicar / Rascunho / Editar.
    _coletarDadosProvaManualAdmin() {
        const val = (id) => document.getElementById(id)?.value || '';

        const professorSelect = document.getElementById('professorProvaAdmin');
        const professorId = professorSelect?.value;
        if (!professorId) throw new Error('Selecione um professor responsável pela prova');
        const professorNome = professorSelect.options[professorSelect.selectedIndex]?.text || 'Desconhecido';

        const turmasSelecionadas = Array.from(
            document.querySelectorAll('input[name="turmasProvaAdmin"]:checked')
        ).map(cb => ({ id: cb.value, nome: cb.dataset.nome }));
        if (turmasSelecionadas.length === 0) throw new Error('Selecione pelo menos uma turma');

        const titulo = val('tituloProvaAdmin').trim();
        const periodo = val('periodoProvaAdmin');
        if (!titulo) throw new Error('Preencha o título da prova');
        if (!periodo) throw new Error('Selecione o período letivo');

        const horarioInicio = val('horarioInicioAdmin');
        const horarioTermino = val('horarioTerminoAdmin');
        if (!horarioInicio || !horarioTermino || horarioTermino <= horarioInicio) {
            throw new Error('Confira os horários de início e término');
        }

        let dataLimite = null;
        if (val('dataLimiteAdmin')) {
            const [ano, mes, dia] = val('dataLimiteAdmin').split('-').map(Number);
            dataLimite = new Date(ano, mes - 1, dia, 23, 59, 59).toISOString();
        }

        const tipoProva = val('tipoProvaAdmin') || 'simples';

        const dados = {
            professorId,
            turmasIds: turmasSelecionadas.map(t => t.id),
            titulo,
            conteudo: val('temaProvaAdmin').trim() || titulo,   // tema é opcional no modo manual
            tipoProva,
            periodo,
            dificuldade: val('dificuldadeAdmin') || 'media',
            dataLimite,
            horarioInicio,
            horarioTermino
        };

        if (tipoProva === 'adaptada') {
            dados.adaptada = true;
            dados.alternativas = 3;
        }

        return { dados, turmasSelecionadas, professorId, professorNome };
    },

    montarProvaManualAdmin() {
        if (this._gerandoProva || this._enviandoProvaManual) return false;

        let contexto;
        try {
            contexto = this._coletarDadosProvaManualAdmin();
        } catch (error) {
            this.mostrarAlertaAdmin('⚠️ ' + error.message, 'error');
            return false;
        }

        // Se um envio anterior falhou, reabre com as questões que já foram digitadas
        EditorAdmin.abrir(
            {
                titulo: contexto.dados.titulo,
                questoes: this._questoesManualAdmin || [],
                provasPorTurma: [],
                modoManual: true
            },
            (editadas) => {
                this._questoesManualAdmin = editadas;
                // espera o editor fechar (1,5 s) para o alerta de resultado aparecer na página
                setTimeout(() => this.enviarProvaManualAdmin(contexto, editadas), 1600);
            },
            (mensagem, tipo) => this.mostrarAlertaAdmin(mensagem, tipo)
        );
        return true;
    },

    async enviarProvaManualAdmin({ dados, turmasSelecionadas, professorId, professorNome }, questoes) {
        if (this._enviandoProvaManual) return false;
        this._enviandoProvaManual = true;

        const btn = document.getElementById('btnMontarManualAdmin');
        const htmlOriginal = btn ? btn.innerHTML : '';
        if (btn) {
            btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Criando prova...';
            btn.disabled = true;
        }

        try {
            const token = localStorage.getItem('auth_token');
            const response = await fetch(`/api/turmas/${dados.turmasIds[0]}/prova-manual`, {
                method: 'POST',
                headers: {
                    'Authorization': `Bearer ${token}`,
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({ ...dados, questoes, quantidadeQuestoes: questoes.length })
            });

            const texto = await response.text();
            let data;
            try {
                data = JSON.parse(texto);
            } catch (e) {
                throw new Error(response.status === 404
                    ? 'O servidor ainda não tem a rota de prova manual. Suas questões continuam guardadas nesta tela.'
                    : `Erro ${response.status}: ${texto.substring(0, 100)}`);
            }
            if (!response.ok || !data.success) {
                throw new Error(data.error || `Erro HTTP ${response.status}`);
            }

            const provasPorTurma = this.normalizarRespostaProvaAdmin(data, turmasSelecionadas);
            if (provasPorTurma.length === 0) throw new Error('Backend não retornou nenhuma prova');

            const questoesSalvas = data.questoes || data.prova?.questoes || [];

            this.provaGeradaAdmin = {
                ...(data.prova || {}),
                id: provasPorTurma[0].provaId,
                titulo: dados.titulo,
                provasPorTurma,
                questoes: questoesSalvas,
                questoesOriginaisJSON: JSON.stringify(questoesSalvas),
                professor: { id: professorId, nome: professorNome },
                manual: true
            };

            this._questoesManualAdmin = null;   // a prova já existe no banco: não reabrir o editor com cópia antiga
            this.mostrarPreviewQuestoesAdmin(questoesSalvas);
            this._ajustarBotoesPreviewManualAdmin(true);

            const nomes = provasPorTurma.map(p => p.turmaNome).join(', ');
            const faltou = dados.turmasIds.length - provasPorTurma.length;
            this.mostrarAlertaAdmin(
                faltou > 0
                    ? `⚠️ Atenção: ${dados.turmasIds.length} turmas marcadas, mas só ${provasPorTurma.length} prova(s) criada(s): ${nomes}`
                    : `✅ Prova criada como rascunho para ${provasPorTurma.length} turma(s): ${nomes}`,
                faltou > 0 ? 'error' : 'success'
            );
            return true;

        } catch (error) {
            console.error('❌ Erro na prova manual (admin):', error);
            this.mostrarAlertaAdmin('❌ ' + error.message, 'error');
            return false;
        } finally {
            this._enviandoProvaManual = false;
            if (btn) {
                btn.innerHTML = htmlOriginal;
                btn.disabled = false;
            }
        }
    },

    // Prova manual não tem tema/IA: esconde "Regenerar" (que chamaria o prova-v2 sem tema)
    _ajustarBotoesPreviewManualAdmin(manual) {
        const btnRegenerar = document.querySelector('#previewQuestoesAdmin .btn-regenerate');
        if (btnRegenerar) btnRegenerar.style.display = manual ? 'none' : '';
    },

    async gerarProvaAdmin() {
        if (this._gerandoProva) return false;
        this._gerandoProva = true;

        const btn = document.getElementById('btnGerarProvaAdmin');
        if (btn) {
            btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Gerando...';
            btn.disabled = true;
        }

        try {
            const token = localStorage.getItem('auth_token');
            const val = (id) => document.getElementById(id)?.value || '';

            const professorSelect = document.getElementById('professorProvaAdmin');
            const professorId = professorSelect?.value;
            if (!professorId) throw new Error('Selecione um professor responsável pela prova');
            const professorNome = professorSelect.options[professorSelect.selectedIndex]?.text || 'Desconhecido';

            const turmasSelecionadas = Array.from(
                document.querySelectorAll('input[name="turmasProvaAdmin"]:checked')
            ).map(cb => ({ id: cb.value, nome: cb.dataset.nome }));
            if (turmasSelecionadas.length === 0) throw new Error('Selecione pelo menos uma turma');
            const turmasIds = turmasSelecionadas.map(t => t.id);

            const titulo = val('tituloProvaAdmin').trim();
            const tema = val('temaProvaAdmin').trim();
            const periodo = val('periodoProvaAdmin');
            if (!tema || !titulo) throw new Error('Preencha o tema e o título');
            if (!periodo) throw new Error('Selecione o período letivo');

            const tipoProva = val('tipoProvaAdmin');
            const quantidade = parseInt(val('quantidadeQuestoesAdmin'), 10);
            const composicao = val('composicaoProvaAdmin') || 'mc';

            let discursivas = 0;
            if (composicao === 'discursiva') discursivas = quantidade;
            if (composicao === 'mista') {
                discursivas = Math.max(0, Math.min(parseInt(val('qtdDiscursivasAdmin'), 10) || 0, Math.max(0, quantidade - 1)));
            }

            let dataLimite = null;
            if (val('dataLimiteAdmin')) {
                const [ano, mes, dia] = val('dataLimiteAdmin').split('-').map(Number);
                dataLimite = new Date(ano, mes - 1, dia, 23, 59, 59).toISOString();
            }

            const dados = {
                professorId,
                turmasIds,   // 1 requisição: o backend gera 1x e duplica por turma
                titulo,
                conteudo: tema,
                tipoProva,
                periodo,
                quantidadeQuestoes: quantidade,
                quantidadeDiscursivas: discursivas,
                dificuldade: val('dificuldadeAdmin'),
                dataLimite,
                horarioInicio: val('horarioInicioAdmin'),
                horarioTermino: val('horarioTerminoAdmin'),
                composicao,
                permiteDiscursivas: composicao !== 'mc',
                mixQuestoes: composicao === 'mc'
                    ? null
                    : { discursiva: discursivas, multiplaEscolha: quantidade - discursivas }
            };

            if (tipoProva === 'adaptada') {
                dados.adaptada = true;
                dados.alternativas = 3;
            }

            const anexos = this.anexosAdmin || [];
            const arquivos = this.arquivosParaUploadAdmin || [];
            const temAnexos = tipoProva === 'enem' && (anexos.length + arquivos.length) > 0;

            const opcoesFetch = { method: 'POST', headers: { 'Authorization': `Bearer ${token}` } };

            if (temAnexos) {
                const formData = new FormData();
                Object.entries(dados).forEach(([chave, valor]) => {
                    const ehObjeto = valor !== null && typeof valor === 'object';
                    formData.append(chave, ehObjeto ? JSON.stringify(valor) : (valor ?? ''));
                });
                arquivos.forEach(file => formData.append('arquivos', file));
                formData.append('anexosData', JSON.stringify(anexos));
                opcoesFetch.body = formData;
            } else {
                opcoesFetch.headers['Content-Type'] = 'application/json';
                opcoesFetch.body = JSON.stringify(dados);
            }

            console.log('📤 Gerando prova para as turmas:', turmasIds);
            const response = await fetch(`/api/turmas/${turmasIds[0]}/prova-v2`, opcoesFetch);

            const texto = await response.text();
            let data;
            try {
                data = JSON.parse(texto);
            } catch (e) {
                throw new Error(`Erro ${response.status}: ${texto.substring(0, 100)}`);
            }
            if (!response.ok || !data.success) {
                throw new Error(data.error || `Erro HTTP ${response.status}`);
            }

            const provasPorTurma = this.normalizarRespostaProvaAdmin(data, turmasSelecionadas);
            if (provasPorTurma.length === 0) throw new Error('Backend não retornou nenhuma prova');

            const questoes = data.questoes || data.prova?.questoes || [];

            this.provaGeradaAdmin = {
                ...(data.prova || {}),
                id: provasPorTurma[0].provaId,
                titulo,
                provasPorTurma,
                questoes,
                questoesOriginaisJSON: JSON.stringify(questoes),
                professor: { id: professorId, nome: professorNome }
            };

            this.mostrarPreviewQuestoesAdmin(questoes);
            this._ajustarBotoesPreviewManualAdmin(false);

            const nomes = provasPorTurma.map(p => p.turmaNome).join(', ');
            const faltou = turmasIds.length - provasPorTurma.length;
            this.mostrarAlertaAdmin(
                faltou > 0
                    ? `⚠️ Atenção: ${turmasIds.length} turmas marcadas, mas só ${provasPorTurma.length} prova(s) criada(s): ${nomes}`
                    : `✅ Prova gerada para ${provasPorTurma.length} turma(s): ${nomes}`,
                faltou > 0 ? 'error' : 'success'
            );
            return true;

        } catch (error) {
            console.error('❌ Erro ao gerar prova:', error);
            this.mostrarAlertaAdmin('❌ ' + error.message, 'error');
            return false;

        } finally {
            this._gerandoProva = false;
            if (btn) {
                btn.innerHTML = '<i class="fas fa-magic"></i> Gerar Prova com IA';
                btn.disabled = false;
            }
        }
    },

    async publicarProvaAdmin() {
        const gerada = this.provaGeradaAdmin;
        if (!gerada?.provasPorTurma?.length) {
            this.mostrarAlertaAdmin('❌ Nenhuma prova para publicar', 'error');
            return;
        }
        if (this._publicandoProva) return;
        this._publicandoProva = true;

        const btnPublicar = document.querySelector('#previewQuestoesAdmin .btn-publish');
        if (btnPublicar) {
            btnPublicar.innerHTML = `<i class="fas fa-spinner fa-spin"></i> Publicando (${gerada.provasPorTurma.length})...`;
            btnPublicar.disabled = true;
        }

        try {
            const token = localStorage.getItem('auth_token');
            const auth = { 'Authorization': `Bearer ${token}` };
            const json = { ...auth, 'Content-Type': 'application/json' };

            const foiEditada = JSON.stringify(gerada.questoes) !== gerada.questoesOriginaisJSON;

            const questoes = gerada.questoes.map(q => {
                const tipoQ = q.tipo === 'discursiva' ? 'discursiva' : 'multipla_escolha';
                // 🔥 valor (peso) da questão — padrão do backend: MC = 1, discursiva = pontuacaoMaxima ou 10
                let valorQ = Number(q.valor);
                if (!(valorQ > 0) && tipoQ === 'discursiva') valorQ = Number(q.pontuacaoMaxima);
                if (!(valorQ > 0)) valorQ = tipoQ === 'discursiva' ? 10 : 1;

                const base = {
                    tipo: tipoQ,
                    pergunta: q.pergunta,
                    explicacao: q.explicacao || '',
                    dificuldade: q.dificuldade || 'media',
                    valor: valorQ
                };
                if (q._id && !String(q._id).startsWith('temp-')) base._id = q._id;
                if (q.contexto) base.contexto = q.contexto;
                if (q.imagens) base.imagens = q.imagens;
                if (q.tags) base.tags = q.tags;
                if (q.temLatex) base.temLatex = true;

                if (base.tipo === 'discursiva') {
                    base.respostaEsperada = q.respostaEsperada || '';
                    base.palavrasChave = q.palavrasChave || [];
                    base.pontuacaoMaxima = valorQ; // sempre igual ao valor
                    base.linhasResposta = q.linhasResposta ?? 8;
                } else {
                    base.opcoes = q.opcoes;
                    base.respostaCorreta = q.respostaCorreta;
                }
                return base;
            });

            // Retorna true só se o servidor responder JSON com success
            const chamar = async (url, opcoes) => {
                try {
                    const r = await fetch(url, opcoes);
                    const d = await r.json();
                    return r.ok && d.success === true;
                } catch (e) {
                    console.warn(`⚠️ Falha em ${url}:`, e.message);
                    return false;
                }
            };

            const sucessos = [];
            const falhas = [];

            for (const p of gerada.provasPorTurma) {
                // Igual ao fluxo do professor: só regrava as questões se houve edição
                // (sem edição, o que o backend gerou é mantido intacto)
                if (foiEditada) {
                    const salvou = await chamar(`/api/provas/${p.provaId}/questoes`, {
                        method: 'PUT', headers: json, body: JSON.stringify({ questoes })
                    });
                    // Não publica a versão antiga se a edição não foi gravada
                    if (!salvou) {
                        falhas.push(p);
                        continue;
                    }
                }

                const publicou =
                    await chamar(`/api/professor/provas/${p.provaId}/publicar`, { method: 'POST', headers: json })
                    || await chamar(`/api/provas/${p.provaId}/publicar`, { method: 'POST', headers: json });

                (publicou ? sucessos : falhas).push(p);
            }

            if (sucessos.length === 0) {
                throw new Error('Não foi possível publicar a prova em nenhuma turma');
            }

            // ===== NOTIFICAR ALUNOS DE CADA TURMA =====
            let pushAtivado = false;
            try {
                const config = await (await fetch('/api/admin/configuracoes', { headers: auth })).json();
                pushAtivado = config.configuracoes?.notificacoes?.push === true;
            } catch (e) {
                console.warn('⚠️ Não foi possível ler as configurações:', e.message);
            }

            for (const p of sucessos) {
                try {
                    const turmaData = await (await fetch(`/api/admin/turmas/${p.turmaId}`, { headers: auth })).json();
                    const alunos = turmaData.turma?.alunos || [];

                    for (const aluno of alunos) {
                        const alunoId = aluno?._id || aluno?.id || aluno;

                        await fetch('/api/notificacoes', {
                            method: 'POST',
                            headers: json,
                            body: JSON.stringify({
                                usuarioId: alunoId,
                                tipo: 'sistema',
                                titulo: '📝 Nova Prova Publicada',
                                mensagem: `A prova "${gerada.titulo}" foi publicada na turma ${p.turmaNome}.`,
                                icone: '📚',
                                cor: '#10b981',
                                link: '/aluno.html',
                                prioridade: 3,
                                dados: {
                                    provaId: p.provaId,
                                    provaTitulo: gerada.titulo,
                                    turmaId: p.turmaId,
                                    turmaNome: p.turmaNome,
                                    tipo: 'nova_prova'
                                }
                            })
                        });

                        if (pushAtivado && typeof this.enviarPushParaUsuario === 'function') {
                            await this.enviarPushParaUsuario(
                                alunoId,
                                '📝 Nova Prova',
                                `Prova "${gerada.titulo}" publicada em ${p.turmaNome}`,
                                { tipo: 'nova_prova', provaId: p.provaId, provaTitulo: gerada.titulo }
                            );
                        }
                    }
                } catch (e) {
                    console.error(`❌ Erro ao notificar a turma ${p.turmaNome}:`, e);
                }
            }

            if (falhas.length > 0) {
                // Mantém só as que falharam: clicar em Publicar de novo tenta apenas elas
                gerada.provasPorTurma = falhas;
                gerada.id = falhas[0].provaId;
                this.mostrarAlertaAdmin(
                    `⚠️ Publicada em ${sucessos.length} turma(s). Falhou em: ${falhas.map(f => f.turmaNome).join(', ')}. Clique em Publicar para tentar de novo.`,
                    'error'
                );
                return;
            }

            this.mostrarAlertaAdmin(`✅ Prova publicada em ${sucessos.length} turma(s)!`, 'success');

            document.getElementById('formNovaProvaAdmin')?.reset();
            this.renderizarTurmasDoProfessor();
            const preview = document.getElementById('previewQuestoesAdmin');
            if (preview) preview.style.display = 'none';

            this.anexosAdmin = [];
            this.arquivosParaUploadAdmin = [];
            this.atualizarListaAnexosAdmin();
            this.provaGeradaAdmin = null;

            ['step1', 'step2', 'step3', 'step4'].forEach(id =>
                document.getElementById(id)?.classList.toggle('active', id === 'step1'));

            setTimeout(() => {
                this.switchSection('provas');
                this.loadProvas();
            }, 2000);

        } catch (error) {
            console.error('❌ Erro ao publicar prova:', error);
            this.mostrarAlertaAdmin('❌ ' + error.message, 'error');

        } finally {
            this._publicandoProva = false;
            if (btnPublicar) {
                btnPublicar.innerHTML = '<i class="fas fa-paper-plane"></i> Publicar Prova';
                btnPublicar.disabled = false;
            }
        }
    },

    // ============ SALVAR COMO RASCUNHO (igual ao fluxo do professor) ============
    // Mantém a prova de cada turma como rascunho (não publicada, sem notificar alunos).
    // Se as questões foram editadas, grava as edições antes.
    async salvarComoRascunhoAdmin() {
        const gerada = this.provaGeradaAdmin;
        if (!gerada?.provasPorTurma?.length || !gerada.provasPorTurma.every(p => p.provaId)) {
            this.mostrarAlertaAdmin('⚠️ Nenhuma prova válida para salvar', 'info');
            return;
        }
        if (this._publicandoProva) return;
        this._publicandoProva = true;

        const btnRascunho = document.querySelector('#previewQuestoesAdmin .btn-draft');
        const btnPublicar = document.querySelector('#previewQuestoesAdmin .btn-publish');
        const textoOriginal = '<i class="fas fa-save"></i> Salvar como Rascunho';
        if (btnRascunho) {
            btnRascunho.innerHTML = `<i class="fas fa-spinner fa-spin"></i> Salvando (${gerada.provasPorTurma.length})...`;
            btnRascunho.disabled = true;
        }
        if (btnPublicar) btnPublicar.disabled = true;

        try {
            const token = localStorage.getItem('auth_token');
            const json = { 'Authorization': `Bearer ${token}`, 'Content-Type': 'application/json' };

            const foiEditada = JSON.stringify(gerada.questoes) !== gerada.questoesOriginaisJSON;

            const questoes = (gerada.questoes || []).map(q => {
                const tipoQ = q.tipo === 'discursiva' ? 'discursiva' : 'multipla_escolha';
                let valorQ = Number(q.valor);
                if (!(valorQ > 0) && tipoQ === 'discursiva') valorQ = Number(q.pontuacaoMaxima);
                if (!(valorQ > 0)) valorQ = tipoQ === 'discursiva' ? 10 : 1;

                const base = {
                    tipo: tipoQ,
                    pergunta: q.pergunta,
                    explicacao: q.explicacao || '',
                    dificuldade: q.dificuldade || 'media',
                    valor: valorQ
                };
                if (q._id && !String(q._id).startsWith('temp-')) base._id = q._id;
                if (q.contexto) base.contexto = q.contexto;
                if (q.imagens) base.imagens = q.imagens;
                if (q.tags) base.tags = q.tags;
                if (q.temLatex) base.temLatex = true;

                if (base.tipo === 'discursiva') {
                    base.respostaEsperada = q.respostaEsperada || '';
                    base.palavrasChave = q.palavrasChave || [];
                    base.pontuacaoMaxima = valorQ;
                    base.linhasResposta = q.linhasResposta ?? 8;
                } else {
                    base.opcoes = q.opcoes;
                    base.respostaCorreta = q.respostaCorreta;
                }
                return base;
            });

            // true só se o servidor responder JSON com success
            const chamar = async (url, opcoes) => {
                try {
                    const r = await fetch(url, opcoes);
                    const d = await r.json();
                    return r.ok && d.success === true;
                } catch (err) {
                    console.warn(`⚠️ Falha em ${url}:`, err.message);
                    return false;
                }
            };

            const sucessos = [];
            const falhas = [];

            for (const p of gerada.provasPorTurma) {
                if (foiEditada) {
                    const salvou = await chamar(`/api/provas/${p.provaId}/questoes`, {
                        method: 'PUT', headers: json, body: JSON.stringify({ questoes })
                    });
                    if (!salvou) { falhas.push(p); continue; }
                }

                const ok = await chamar(`/api/provas/${p.provaId}`, {
                    method: 'PUT', headers: json,
                    body: JSON.stringify({ publicada: false, cancelada: false })
                });
                (ok ? sucessos : falhas).push(p);
            }

            if (sucessos.length === 0) {
                throw new Error('Não foi possível salvar o rascunho em nenhuma turma');
            }

            if (falhas.length > 0) {
                // Mantém só as que falharam: clicar de novo tenta apenas elas
                gerada.provasPorTurma = falhas;
                gerada.id = falhas[0].provaId;
                this.mostrarAlertaAdmin(
                    `⚠️ Rascunho salvo em ${sucessos.length} turma(s). Falhou em: ${falhas.map(f => f.turmaNome).join(', ')}. Clique em Salvar como Rascunho para tentar de novo.`,
                    'error'
                );
                return;
            }

            this.mostrarAlertaAdmin(`✅ ${sucessos.length} prova(s) salva(s) como Rascunho! Acesse em Provas.`, 'success');

            document.getElementById('formNovaProvaAdmin')?.reset();
            this.renderizarTurmasDoProfessor();
            const preview = document.getElementById('previewQuestoesAdmin');
            if (preview) preview.style.display = 'none';

            this.anexosAdmin = [];
            this.arquivosParaUploadAdmin = [];
            this.atualizarListaAnexosAdmin();
            this.provaGeradaAdmin = null;

            ['step1', 'step2', 'step3', 'step4'].forEach(id =>
                document.getElementById(id)?.classList.toggle('active', id === 'step1'));

            setTimeout(() => {
                this.switchSection('provas');
                this.loadProvas();
            }, 1500);

        } catch (error) {
            console.error('❌ Erro ao salvar rascunho:', error);
            this.mostrarAlertaAdmin('❌ ' + error.message, 'error');

        } finally {
            this._publicandoProva = false;
            if (btnRascunho) { btnRascunho.innerHTML = textoOriginal; btnRascunho.disabled = false; }
            if (btnPublicar) btnPublicar.disabled = false;
        }
    },

    async regenerarProvaAdmin() {
        if (!this.provaGeradaAdmin) {
            this.mostrarAlertaAdmin('❌ Nenhuma prova para regenerar', 'error');
            return;
        }

        const antigas = [...(this.provaGeradaAdmin.provasPorTurma || [])];
        const preview = document.getElementById('previewQuestoesAdmin');
        const lista = document.getElementById('questoesPreviewAdmin');
        const botoes = preview.querySelectorAll('button');

        botoes.forEach(b => b.disabled = true);
        lista.innerHTML = `
            <div style="text-align:center;padding:40px;">
                <i class="fas fa-spinner fa-spin" style="font-size:3rem;color:#0d6efd;"></i>
                <h3 style="color:#495057;">Regenerando prova...</h3>
            </div>
        `;

        const ok = await this.gerarProvaAdmin();

        if (ok) {
            // Apaga os rascunhos anteriores só depois que a nova prova existe
            const token = localStorage.getItem('auth_token');
            for (const p of antigas) {
                try {
                    await fetch(`/api/professor/provas/${p.provaId}`, {
                        method: 'DELETE',
                        headers: { 'Authorization': `Bearer ${token}` }
                    });
                } catch (e) {
                    console.warn(`⚠️ Falha ao apagar a prova antiga ${p.provaId}:`, e);
                }
            }
        } else {
            this.mostrarPreviewQuestoesAdmin(this.provaGeradaAdmin.questoes);
        }

        botoes.forEach(b => b.disabled = false);
    },

    cancelarProvaAdmin() {
        document.getElementById('previewQuestoesAdmin').style.display = 'none';
        this.provaGeradaAdmin = null;
        
        // Resetar steps
        document.getElementById('step1').classList.add('active');
        document.getElementById('step2').classList.remove('active');
        document.getElementById('step3').classList.remove('active');
        document.getElementById('step4').classList.remove('active');
        
        this.mostrarAlertaAdmin('❌ Geração cancelada', 'info');
    },

    abrirEdicaoQuestoesPreview() {
        const gerada = this.provaGeradaAdmin;
        if (!gerada?.questoes?.length) {
            this.mostrarAlertaAdmin('⚠️ Nenhuma prova gerada para editar', 'info');
            return;
        }

        EditorAdmin.abrir(
            {
                titulo: gerada.titulo,
                questoes: gerada.questoes,
                provasPorTurma: gerada.provasPorTurma.map(p => ({ ...p }))
            },
            (editadas) => {
                gerada.questoes = editadas;
                this.mostrarPreviewQuestoesAdmin(editadas);
            },
            (mensagem, tipo) => this.mostrarAlertaAdmin(mensagem, tipo)
        );
    },

    async carregarProfessoresParaProva() {
        const select = document.getElementById('professorProvaAdmin');
        if (!select) return;
 
        this.professoresAdmin = [];
 
        try {
            const token = localStorage.getItem('auth_token');
            const response = await fetch(`/api/admin/usuarios?role=professor&limit=100`, {
                headers: { 'Authorization': `Bearer ${token}` }
            });
            const data = await response.json();
            if (!data.success) throw new Error(data.error || 'Erro ao carregar professores');
 
            this.professoresAdmin = data.usuarios || [];
 
            select.innerHTML = '<option value="">Selecione um professor...</option>'
                + this.professoresAdmin.map(p =>
                    `<option value="${this.escAdmin(p._id || p.id)}">${this.escAdmin(p.nome)} - ${this.escAdmin(p.email)}</option>`
                ).join('');
 
            select.onchange = () => this.renderizarTurmasDoProfessor();
            this.renderizarTurmasDoProfessor();
 
        } catch (error) {
            console.error('Erro ao carregar professores:', error);
            select.innerHTML = '<option value="">Erro ao carregar professores</option>';
        }
    },

    async carregarTurmasParaProva() {
        this._turmasCarregadas = false;
 
        try {
            const token = localStorage.getItem('auth_token');
            const response = await fetch('/api/admin/turmas?limit=100', {
                headers: { 'Authorization': `Bearer ${token}` }
            });
            const data = await response.json();
            if (!data.success) throw new Error(data.error || 'Erro ao carregar turmas');
 
            this.turmasNovaProva = data.turmas || [];
            this._turmasCarregadas = true;
            this.renderizarTurmasDoProfessor();
 
        } catch (error) {
            console.error('Erro ao carregar turmas:', error);
            const box = document.getElementById('turmasProvaAdmin');
            if (box) box.innerHTML = '<span style="color:#dc2626;">Erro ao carregar turmas</span>';
        }
    },

    mudarTipoProvaAdmin() {
        const tipo = document.getElementById('tipoProvaAdmin').value;
        const secaoAnexos = document.getElementById('secaoAnexosAdmin');
        
        if (tipo === 'enem') {
            secaoAnexos.style.display = 'block';
        } else {
            secaoAnexos.style.display = 'none';
            this.anexosAdmin = [];
            this.arquivosParaUploadAdmin = [];
            this.atualizarListaAnexosAdmin();
        }
        
        if (tipo === 'adaptada') {
            this.mostrarAlertaAdmin('🎯 Modo Prova Adaptada ativado! 3 alternativas por questão.', 'info');
        }
    },

    mudarComposicaoProva() {
        const v = document.getElementById('composicaoProvaAdmin')?.value;
        const grpDisc = document.getElementById('qtdDiscursivasGroup');
        const tipoSel = document.getElementById('tipoProvaAdmin');
        const qtdSel = document.getElementById('quantidadeQuestoesAdmin');
        const qtdDiscInput = document.getElementById('qtdDiscursivasAdmin');

        if (grpDisc) grpDisc.style.display = (v === 'mista') ? '' : 'none';

        if (v === 'discursiva') {
            if (tipoSel) { tipoSel.value = 'simples'; tipoSel.disabled = true; }
            if (qtdSel && qtdDiscInput) qtdDiscInput.value = qtdSel.value || 10;
        } else if (tipoSel) {
            tipoSel.disabled = false;
        }
    },

    mostrarTabAnexoAdmin(tipo) {
        // As abas usam as classes .anexo-tab / .anexo-tab-content (+ .active)
        const btn = (typeof event !== 'undefined' && event && event.currentTarget) ? event.currentTarget : null;
        document.querySelectorAll('#secaoAnexosAdmin .anexo-tab').forEach(b => b.classList.remove('active'));
        if (btn && btn.classList) btn.classList.add('active');

        document.querySelectorAll('#secaoAnexosAdmin .anexo-tab-content').forEach(tab => {
            tab.classList.remove('active');
            tab.style.display = '';
        });

        const alvo = document.getElementById(`tab-${tipo}-admin`);
        if (alvo) { alvo.classList.add('active'); alvo.style.display = ''; }
    },

    handleDropAdmin(e) {
        e.preventDefault();
        e.currentTarget.style.background = '';
        
        const files = e.dataTransfer.files;
        if (files.length > 0) {
            this.handleFilesAdmin(files);
        }
    },

    handleDragOverAdmin(e) {
        e.preventDefault();
        e.currentTarget.style.background = '#f8f9fa';
    },

    handleDragLeaveAdmin(e) {
        e.currentTarget.style.background = '';
    },

    handleFileSelectAdmin(e) {
        const files = e.target.files;
        if (files.length > 0) {
            this.handleFilesAdmin(files);
        }
    },

    adicionarTextoAdmin() {
        const titulo = document.getElementById('textoTituloAdmin').value.trim();
        const conteudo = document.getElementById('textoConteudoAdmin').value.trim();
        
        if (!titulo || !conteudo) {
            this.mostrarAlertaAdmin('⚠️ Título e conteúdo são obrigatórios', 'error');
            return;
        }
        
        if (!this.anexosAdmin) this.anexosAdmin = [];
        
        this.anexosAdmin.push({
            tipo: 'texto',
            titulo: titulo,
            conteudo: conteudo
        });
        
        document.getElementById('textoTituloAdmin').value = '';
        document.getElementById('textoConteudoAdmin').value = '';
        
        this.atualizarListaAnexosAdmin();
        this.mostrarAlertaAdmin('✅ Texto adicionado!', 'success');
    },

    adicionarLinkAdmin() {
        const titulo = document.getElementById('linkTituloAdmin').value.trim();
        const url = document.getElementById('linkURLAdmin').value.trim();
        
        if (!titulo || !url) {
            this.mostrarAlertaAdmin('⚠️ Título e URL são obrigatórios', 'error');
            return;
        }
        
        if (!url.startsWith('http')) {
            this.mostrarAlertaAdmin('⚠️ URL deve começar com http:// ou https://', 'error');
            return;
        }
        
        if (!this.anexosAdmin) this.anexosAdmin = [];
        
        this.anexosAdmin.push({
            tipo: 'link',
            titulo: titulo,
            url: url
        });
        
        document.getElementById('linkTituloAdmin').value = '';
        document.getElementById('linkURLAdmin').value = '';
        
        this.atualizarListaAnexosAdmin();
        this.mostrarAlertaAdmin('✅ Link adicionado!', 'success');
    },

    configurarEventosProvaAdmin() {
        // Calcular duração
        const inicio = document.getElementById('horarioInicioAdmin');
        const termino = document.getElementById('horarioTerminoAdmin');
        
        if (inicio && termino) {
            inicio.addEventListener('change', () => this.calcularDuracaoAdmin());
            termino.addEventListener('change', () => this.calcularDuracaoAdmin());
            setTimeout(() => this.calcularDuracaoAdmin(), 500);
        }

        // Formulário
        const form = document.getElementById('formNovaProvaAdmin');
        if (form) {
            form.addEventListener('submit', async (e) => {
                e.preventDefault();
                await this.gerarProvaAdmin();
            });
        }
    },

    normalizarRespostaProvaAdmin(data, turmasSelecionadas) {
        const nomeDa = (id) => turmasSelecionadas.find(t => t.id === String(id))?.nome;

        if (Array.isArray(data.provas) && data.provas.length > 0) {
            return data.provas.map(p => ({
                provaId: p.id || p.provaId || p._id,
                turmaId: p.turmaId,
                turmaNome: p.turmaNome || nomeDa(p.turmaId) || p.turmaId
            }));
        }

        const provaId = data.provaId || data.prova?.id || data.prova?._id;
        if (!provaId) return [];

        const turmaId = data.prova?.turmaId || turmasSelecionadas[0].id;
        return [{ provaId, turmaId, turmaNome: nomeDa(turmaId) || turmasSelecionadas[0].nome }];
    },

    mostrarPreviewQuestoesAdmin(questoes) {
        const container = document.getElementById('questoesPreviewAdmin');
        const preview = document.getElementById('previewQuestoesAdmin');
        const questoesCount = document.getElementById('questoesCount');

        if (!questoes || questoes.length === 0) {
            container.innerHTML = '<p style="color: #dc3545; text-align: center; padding: 40px;">Nenhuma questão gerada</p>';
            return;
        }

        if (questoesCount) {
            const disc = questoes.filter(q => q.tipo === 'discursiva').length;
            questoesCount.textContent = `${questoes.length} ${questoes.length === 1 ? 'questão' : 'questões'}`
                + (disc > 0 ? ` (${disc} discursiva${disc > 1 ? 's' : ''})` : '');
        }

        document.getElementById('step1')?.classList.remove('active');
        document.getElementById('step2')?.classList.add('active');
        document.getElementById('step3')?.classList.add('active');

        const esc = (s) => String(s ?? '').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
        // O editor avançado gera HTML (<p>, <strong>...). Aqui mostramos como texto limpo.
        const txt = (s) => esc(String(s ?? '').replace(/<[^>]*>/g, ' ').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim());
        let html = '';

        questoes.forEach((q, i) => {
            const isDisc = q.tipo === 'discursiva';

            if (isDisc) {
                const chaves = (q.palavrasChave || []).map(p =>
                    `<span style="display:inline-block;background:#fef3c7;color:#92400e;padding:2px 8px;border-radius:12px;font-size:11px;margin-right:4px;">${esc(p)}</span>`
                ).join('');

                html += `
                    <div class="questao-preview-item" data-index="${i}" data-tipo="discursiva"
                         style="background:#fffbeb;border-left:4px solid #f59e0b;">
                        <div class="questao-header">
                            <span class="questao-numero" style="background:#f59e0b;">Questão ${i + 1}</span>
                            <span class="questao-tipo" style="background:#fef3c7;color:#92400e;">
                                <i class="fas fa-pen-fancy"></i> DISCURSIVA • ${q.valor ?? q.pontuacaoMaxima ?? 10} pts
                            </span>
                        </div>
                        <div class="questao-pergunta">${renderQuestaoHtmlAdmin(q.pergunta || q.enunciado || '')}</div>

                        <textarea readonly rows="${q.linhasResposta || 5}"
                            style="width:100%;padding:10px;border:2px dashed #fde68a;border-radius:8px;font-family:inherit;font-size:13px;color:#9ca3af;background:#fffbeb;resize:vertical;margin-top:10px;box-sizing:border-box;"
                            placeholder="Espaço para resposta do aluno (${q.linhasResposta || 8} linhas)"></textarea>

                        ${q.respostaEsperada ? `
                            <details style="margin-top:10px;font-size:12px;">
                                <summary style="cursor:pointer;color:#1e3a8a;font-weight:600;">Ver gabarito esperado</summary>
                                <div style="margin-top:6px;padding:10px;background:#f9fafb;border-radius:8px;">${renderQuestaoHtmlAdmin(q.respostaEsperada)}</div>
                            </details>` : ''}

                        ${chaves ? `<div style="margin-top:8px;font-size:11px;color:#6b7280;">Palavras-chave: ${chaves}</div>` : ''}
                    </div>
                `;
                return;
            }

            // Múltipla escolha
            const tipoLabel = q.tipo === 'enem' ? 'ENEM' : (q.tipo === 'adaptada' ? 'ADAPTADA' : 'SIMPLES');
            const tipoClass = q.tipo === 'enem' ? 'tipo-enem' : (q.tipo === 'adaptada' ? 'tipo-adaptada' : 'tipo-simples');

            html += `
                <div class="questao-preview-item" data-index="${i}" data-tipo="multipla_escolha">
                    <div class="questao-header">
                        <span class="questao-numero">Questão ${i + 1}</span>
                        <span class="questao-tipo ${tipoClass}">${tipoLabel}</span>
                    </div>
                    <div class="questao-pergunta">${renderQuestaoHtmlAdmin(q.pergunta || q.enunciado || '')}</div>
                    <div class="opcoes-preview">
                        ${(q.opcoes || []).map((opcao, idx) => `
                            <div class="opcao-preview ${idx === q.respostaCorreta ? 'correta' : ''}">
                                ${renderQuestaoHtmlAdmin(opcao)}
                                ${idx === q.respostaCorreta ? ' ✓' : ''}
                            </div>
                        `).join('')}
                    </div>
                </div>
            `;
        });

        container.innerHTML = html;
        preview.style.display = 'block';
        preview.scrollIntoView({ behavior: 'smooth', block: 'start' });
    },

    mostrarAlertaAdmin(mensagem, tipo = 'info') {
        const alerta = document.getElementById('alertProvaAdmin');
        if (!alerta) return;
        
        alerta.innerHTML = `
            <div style="display: flex; align-items: center; gap: 10px;">
                <i class="fas fa-${tipo === 'success' ? 'check-circle' : tipo === 'error' ? 'exclamation-circle' : 'info-circle'}"></i>
                <span>${mensagem}</span>
            </div>
        `;
        alerta.className = `alert alert-${tipo}`;
        alerta.style.display = 'block';
        
        if (tipo !== 'error') {
            setTimeout(() => {
                alerta.style.display = 'none';
            }, 5000);
        }
    },

    renderizarTurmasDoProfessor() {
        const box = document.getElementById('turmasProvaAdmin');
        if (!box) return;

        const aviso = (texto) => { box.innerHTML = `<span style="color:#94a3b8;font-size:13px;">${texto}</span>`; };

        const profId = document.getElementById('professorProvaAdmin')?.value;
        if (!profId) return aviso('Selecione um professor para ver as turmas');
        if (!this._turmasCarregadas) return aviso('Carregando turmas...');

        const professor = (this.professoresAdmin || []).find(p => String(p._id || p.id) === profId);
        if (!professor) return aviso('Professor não encontrado');

        const turmas = this.turmasNovaProva.filter(t => this.turmaPertenceAoProfessor(t, professor));

        if (turmas.length === 0) {
            console.warn('Nenhuma turma vinculada. Professor:', professor, 'Exemplo de turma:', this.turmasNovaProva[0]);
            return aviso('Nenhuma turma encontrada para este professor');
        }

        box.innerHTML = turmas.map(t => {
            const semAlunos = t.totalAlunos === 0;
            const total = t.totalAlunos || 0;
            return `
                <label style="display:inline-flex;align-items:center;gap:8px;padding:8px 12px;border:1px solid #e2e8f0;border-radius:10px;background:white;margin:0;cursor:${semAlunos ? 'not-allowed' : 'pointer'};opacity:${semAlunos ? '.5' : '1'};">
                    <input type="checkbox" name="turmasProvaAdmin" value="${this.escAdmin(t.id || t._id)}"
                        data-nome="${this.escAdmin(t.nome)}" ${semAlunos ? 'disabled' : ''}
                        style="width:16px;height:16px;margin:0;padding:0;">
                    <span>${this.escAdmin(t.nome)}${t.disciplina ? ' — ' + this.escAdmin(t.disciplina) : ''}
                        <small style="color:#64748b;">(${total} aluno${total === 1 ? '' : 's'})</small>
                    </span>
                </label>
            `;
        }).join('');
    },

    atualizarListaAnexosAdmin() {
        const container = document.getElementById('listaAnexosAdmin');
        const empty = document.getElementById('emptyAnexosAdmin');
        
        if ((!this.anexosAdmin || this.anexosAdmin.length === 0) && 
            (!this.arquivosParaUploadAdmin || this.arquivosParaUploadAdmin.length === 0)) {
            if (empty) empty.style.display = 'block';
            return;
        }
        
        if (empty) empty.style.display = 'none';
        
        // Limpar apenas os anexos de texto/link (manter arquivos)
        const elementos = container.querySelectorAll('.anexo-item');
        elementos.forEach(el => {
            if (!el.id.startsWith('file-')) {
                el.remove();
            }
        });
        
        // Adicionar anexos de texto/link
        if (this.anexosAdmin) {
            this.anexosAdmin.forEach((anexo, index) => {
                const icon = anexo.tipo === 'texto' ? 'fa-file-alt' : 'fa-link';
                const html = `
                    <div class="anexo-item" style="
                        display: flex;
                        align-items: center;
                        gap: 10px;
                        padding: 10px;
                        background: #e7f3ff;
                        border-radius: 6px;
                        margin-bottom: 8px;
                    ">
                        <i class="fas ${icon}" style="color: #0d6efd;"></i>
                        <div style="flex: 1;">
                            <div><strong>${anexo.titulo}</strong></div>
                            <small>${anexo.tipo === 'texto' ? 'Texto' : 'Link'}</small>
                        </div>
                        <button onclick="adminSimples.removerAnexoAdmin(${index})" style="
                            background: none;
                            border: none;
                            color: #dc3545;
                            cursor: pointer;
                        ">
                            <i class="fas fa-times"></i>
                        </button>
                    </div>
                `;
                container.insertAdjacentHTML('beforeend', html);
            });
        }
        
        this.atualizarContadorAnexosAdmin();
    },

    escAdmin(s) {
        return String(s ?? '').replace(/&/g, '&amp;').replace(/"/g, '&quot;')
            .replace(/</g, '&lt;').replace(/>/g, '&gt;');
    },

    handleFilesAdmin(files) {
        if (!this.arquivosParaUploadAdmin) this.arquivosParaUploadAdmin = [];
        
        Array.from(files).forEach(file => {
            if (file.size > 10 * 1024 * 1024) {
                this.mostrarAlertaAdmin(`⚠️ Arquivo "${file.name}" muito grande (máx: 10MB)`, 'error');
                return;
            }
            
            this.arquivosParaUploadAdmin.push(file);
            this.mostrarPreviewArquivoAdmin(file);
        });
        
        this.atualizarContadorAnexosAdmin();
        document.getElementById('fileInputAdmin').value = '';
    },

    calcularDuracaoAdmin() {
        const inicio = document.getElementById('horarioInicioAdmin')?.value;
        const termino = document.getElementById('horarioTerminoAdmin')?.value;
        
        if (!inicio || !termino) return;
        
        const [h1, m1] = inicio.split(':').map(Number);
        const [h2, m2] = termino.split(':').map(Number);
        
        const totalMinutos = (h2 * 60 + m2) - (h1 * 60 + m1);
        
        if (totalMinutos <= 0) {
            document.getElementById('duracaoCalculadaAdmin').innerHTML = 
                '<span style="color: #dc3545;">Horário inválido</span>';
            return;
        }
        
        const horas = Math.floor(totalMinutos / 60);
        const minutos = totalMinutos % 60;
        
        let duracaoTexto = '';
        if (horas > 0) duracaoTexto += `${horas} hora${horas > 1 ? 's' : ''}`;
        if (minutos > 0) {
            if (horas > 0) duracaoTexto += ' e ';
            duracaoTexto += `${minutos} minuto${minutos > 1 ? 's' : ''}`;
        }
        
        document.getElementById('duracaoCalculadaAdmin').innerHTML = 
            `<strong>${duracaoTexto}</strong> (${totalMinutos} minutos)`;
    },

    turmaPertenceAoProfessor(turma, professor) {
        const idDe = (v) => String(v?._id || v?.id || v || '');
        const profId = idDe(professor);

        // 1) A turma aponta para o professor
        const professoresDaTurma = [
            turma.professorId,
            turma.professor,
            turma.userId,
            ...(turma.professoresIds || []),
            ...(turma.professores || []).map(p => p?.professorId || p)
        ].filter(Boolean).map(idDe);

        if (professoresDaTurma.includes(profId)) return true;

        // 2) O professor aponta para a turma
        const turmasDoProfessor = [...(professor.turmas || []), ...(professor.turmasIds || [])]
            .map(t => idDe(t?.turmaId || t));

        if (turmasDoProfessor.includes(idDe(turma))) return true;

        // 3) Mesmo eixo
        const norm = (v) => String(v?.nome || v || '').trim().toLowerCase();
        return !!norm(professor.eixo) && norm(professor.eixo) === norm(turma.eixo);
    },

    removerAnexoAdmin(index) {
        this.anexosAdmin.splice(index, 1);
        this.atualizarListaAnexosAdmin();
    },

    atualizarContadorAnexosAdmin() {
        const total = (this.anexosAdmin?.length || 0) + (this.arquivosParaUploadAdmin?.length || 0);
        const contador = document.getElementById('contadorAnexosAdmin');
        if (contador) contador.textContent = total;
    },

    mostrarPreviewArquivoAdmin(file) {
        const container = document.getElementById('listaAnexosAdmin');
        const empty = document.getElementById('emptyAnexosAdmin');
        
        if (empty) empty.style.display = 'none';
        
        const icon = file.type.includes('pdf') ? 'fa-file-pdf' :
                    file.type.includes('image') ? 'fa-file-image' :
                    file.type.includes('word') ? 'fa-file-word' : 'fa-file';
        
        const fileId = 'file-' + Date.now() + '-' + Math.random().toString(36).substr(2, 9);
        
        const html = `
            <div class="anexo-item" id="${fileId}" style="
                display: flex;
                align-items: center;
                gap: 10px;
                padding: 10px;
                background: #f8f9fa;
                border-radius: 6px;
                margin-bottom: 8px;
            ">
                <i class="fas ${icon}" style="color: #0d6efd;"></i>
                <div style="flex: 1;">
                    <div><strong>${file.name}</strong></div>
                    <small>${(file.size / 1024).toFixed(2)} KB</small>
                </div>
                <button onclick="adminSimples.removerArquivoAdmin('${fileId}', '${file.name}')" style="
                    background: none;
                    border: none;
                    color: #dc3545;
                    cursor: pointer;
                    font-size: 1.2rem;
                ">
                    <i class="fas fa-times"></i>
                </button>
            </div>
        `;
        
        container.insertAdjacentHTML('beforeend', html);
    },

    removerArquivoAdmin(fileId, fileName) {
        document.getElementById(fileId)?.remove();
        this.arquivosParaUploadAdmin = this.arquivosParaUploadAdmin.filter(f => f.name !== fileName);
        this.atualizarContadorAnexosAdmin();
        
        if (this.arquivosParaUploadAdmin.length === 0 && (!this.anexosAdmin || this.anexosAdmin.length === 0)) {
            document.getElementById('emptyAnexosAdmin').style.display = 'block';
        }
    }
};