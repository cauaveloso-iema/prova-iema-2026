// ============================================================================
// MÓDULO PROVAS ADMIN
// Arquivo: frontend/js/admin/provas-admin.js
// ============================================================================    

(function () {
    'use strict';
    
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

    const ProvasadminModule = {
    // ============ PROVAS ============

    // ============ PROVAS - VERSÃO FINAL COMPLETA (SELECTS DE PROFESSOR E TURMA) ============

    // ============ CARREGAR OPÇÕES DOS SELECTS (PROFESSORES E TURMAS) ============
    async carregarOpcoesFiltrosProvas(force = false) {
        if (this._provasOpcoes && !force) return this._provasOpcoes;

        try {
            const token = localStorage.getItem('auth_token');
            const headers = { 'Authorization': `Bearer ${token}`, 'Content-Type': 'application/json' };

            const [rProf, rTurma] = await Promise.all([
                fetch(`${this.apiBase}/professores-lista`, { headers }),
                fetch(`${this.apiBase}/turmas`, { headers })
            ]);

            const dProf = rProf.ok ? await rProf.json() : {};
            const dTurma = rTurma.ok ? await rTurma.json() : {};

            const professores = (dProf.professores || [])
                .sort((a, b) => (a.nome || '').localeCompare(b.nome || '', 'pt-BR'));

            const turmas = (dTurma.turmas || [])
                .sort((a, b) => (a.nome || '').localeCompare(b.nome || '', 'pt-BR'));

            this._provasOpcoes = { professores, turmas };
            return this._provasOpcoes;

        } catch (error) {
            console.error('❌ Erro ao carregar opções de filtros:', error);
            return { professores: [], turmas: [] }; // sem cache: tenta de novo na próxima vez
        }
    },

    // ============ CARREGAR PROVAS (COM ATUALIZAÇÃO SILENCIOSA) ============
    async loadProvas(silent = false) {
        const contentArea = document.getElementById('contentArea');
        const jaRenderizado = !!document.getElementById('tabelaProvasBody');
        const modoSilencioso = silent && jaRenderizado;

        // Cancela requisição anterior (evita resposta antiga sobrescrever a nova)
        if (this._provasAbort) this._provasAbort.abort();
        const controller = new AbortController();
        this._provasAbort = controller;

        try {
            const f = this.filtros.provas;

            if (modoSilencioso) {
                // Só um indicador leve — NÃO mexe nos inputs
                const tbody = document.getElementById('tabelaProvasBody');
                if (tbody) tbody.style.opacity = '0.5';
                const badge = document.getElementById('resultadosBadge');
                if (badge) badge.textContent = 'Buscando...';
            } else {
                contentArea.innerHTML = `
                    <div style="text-align: center; padding: 60px; background: white; border-radius: 12px;">
                        <div style="width: 50px; height: 50px; border: 5px solid #f3f3f3; border-top: 5px solid #1e3a8a; border-radius: 50%; margin: 0 auto 20px; animation: spin 1s linear infinite;"></div>
                        <p style="color: #6b7280;">Carregando provas...</p>
                    </div>
                    <style>@keyframes spin { 0% { transform: rotate(0deg); } 100% { transform: rotate(360deg); } }</style>
                `;
            }

            // Monta a query com todos os filtros (o banco faz o trabalho)
            const params = new URLSearchParams();
            params.set('page', f.page);
            params.set('limit', f.limit);

            const add = (chave, valor, ignorar = []) => {
                const v = (valor ?? '').toString().trim();
                if (v !== '' && !ignorar.includes(v)) params.set(chave, v);
            };

            add('search', f.search);
            add('professor', f.professor);   // ID do professor (vem do select)
            add('turma', f.turma);           // ID da turma (vem do select)
            add('status', f.status, ['todos']);
            add('dificuldade', f.dificuldade, ['todas']);
            add('periodo', f.periodo, ['todos']);
            add('tipo', f.tipo, ['todos']);
            add('questoesMin', f.questoesMin);
            add('questoesMax', f.questoesMax);
            add('dataInicio', f.dataInicio);
            add('dataFim', f.dataFim);

            const url = `${this.apiBase}/provas?${params.toString()}`;
            const token = localStorage.getItem('auth_token');

            // Busca provas e (na primeira vez) as opções dos selects em paralelo
            const [response, opcoes] = await Promise.all([
                fetch(url, {
                    headers: {
                        'Authorization': `Bearer ${token}`,
                        'Content-Type': 'application/json'
                    },
                    signal: controller.signal
                }),
                this.carregarOpcoesFiltrosProvas()
            ]);

            if (!response.ok) throw new Error(`Erro HTTP: ${response.status}`);

            const data = await response.json();
            if (!data.success) throw new Error(data.error || 'Erro ao carregar provas');

            this.provas = data.provas || [];

            const dadosTela = {
                filtros: f,
                opcoes,
                provas: this.provas,
                pagination: data.pagination,
                stats: data.stats || {},
                total: data.pagination?.total ?? this.provas.length
            };

            if (modoSilencioso) {
                this.atualizarResultadosProvas(dadosTela);
            } else {
                contentArea.innerHTML = this.renderProvasProfissional(dadosTela);
                this.configurarEventosFiltrosProvas();
            }

        } catch (error) {
            if (error.name === 'AbortError') return; // substituída por uma requisição mais nova

            console.error('❌ Erro ao carregar provas:', error);

            if (modoSilencioso) {
                // Não destrói a tela (nem os filtros) por causa de um erro
                const tbody = document.getElementById('tabelaProvasBody');
                if (tbody) tbody.style.opacity = '1';
                this.showToast('❌ Erro ao buscar provas: ' + error.message, 'error');
            } else {
                contentArea.innerHTML = this.renderErroProvas(error.message);
            }
        }
    },

    // ============ ATUALIZA SÓ A PARTE DE RESULTADOS (SEM RECRIAR OS FILTROS) ============
    atualizarResultadosProvas({ provas, pagination, stats, total }) {
        const set = (id, valor) => {
            const el = document.getElementById(id);
            if (el) el.textContent = valor;
        };

        const tbody = document.getElementById('tabelaProvasBody');
        if (tbody) {
            tbody.innerHTML = this.gerarLinhasProvas(provas);
            tbody.style.opacity = '1';
        }

        set('totalProvasCard', stats.total ?? 0);
        set('ativasCard', stats.ativas ?? 0);
        set('rascunhosCard', stats.rascunhos ?? 0);
        set('concluidasCard', stats.concluidas ?? 0);
        set('canceladasCard', stats.canceladas ?? 0);

        set('resultadosBadge', `${total} ${total === 1 ? 'prova' : 'provas'}`);
        set('itemsCounter', `${provas.length} ${provas.length === 1 ? 'registro' : 'registros'}`);

        const pag = document.getElementById('paginacaoProvas');
        if (pag) {
            pag.innerHTML = (pagination && pagination.pages > 1)
                ? this.gerarPaginacaoProfissional(pagination, 'provas')
                : '';
        }
    },

    // ============ RENDERIZAR PROVAS (VERSÃO PROFISSIONAL + NOVOS FILTROS) ============
    renderProvasProfissional({ filtros, opcoes, provas, pagination, stats, total }) {
        const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
        const sel = (a, b) => (a === b ? 'selected' : '');

        const { search, professor, turma, status, dificuldade, periodo, tipo,
                questoesMin, questoesMax, dataInicio, dataFim } = filtros;

        return `
            <div class="provas-container">
                <!-- HEADER PROFISSIONAL -->
                <div class="provas-header">
                    <div class="header-left">
                        <div class="header-icon"><i class="fas fa-file-alt"></i></div>
                        <div class="header-text">
                            <h1>Gerenciar Provas</h1>
                            <p>Gerencie todas as provas do sistema</p>
                        </div>
                    </div>
                    <div class="header-actions" style="display:flex; gap:10px; flex-wrap:wrap;">
                        <button class="btn-header btn-refresh" onclick="admin.atualizarProvas()" title="Atualizar">
                            <i class="fas fa-sync-alt"></i>
                        </button>
                        <button class="btn-header btn-primary" onclick="admin.switchSection('nova-prova')">
                            <i class="fas fa-magic"></i>
                            <span>Nova Prova com IA</span>
                        </button>
                        <button class="btn-header" style="background: #8b5cf6; color: white; border: none;"
                                onclick="admin.abrirModalUploadAdaptarDocumento()" title="Adaptar documento para acessibilidade">
                            <i class="fas fa-universal-access"></i>
                            <span>📤 Upload para Adaptar</span>
                        </button>
                    </div>
                </div>

                <!-- CARDS DE ESTATÍSTICAS (vêm do banco) -->
                <div class="stats-grid">
                    <div class="stat-card primary" onclick="admin.filtrarPorStatus('todos')">
                        <div class="stat-icon"><i class="fas fa-file-alt"></i></div>
                        <div class="stat-content">
                            <span class="stat-label">Total de Provas</span>
                            <span class="stat-value" id="totalProvasCard">${stats.total ?? 0}</span>
                            <span class="stat-detail">Clique para ver todas</span>
                        </div>
                    </div>
                    <div class="stat-card success" onclick="admin.filtrarPorStatus('ativa')">
                        <div class="stat-icon"><i class="fas fa-check-circle"></i></div>
                        <div class="stat-content">
                            <span class="stat-label">Ativas</span>
                            <span class="stat-value" id="ativasCard">${stats.ativas ?? 0}</span>
                            <span class="stat-detail">Disponíveis</span>
                        </div>
                    </div>
                    <div class="stat-card warning" onclick="admin.filtrarPorStatus('rascunho')">
                        <div class="stat-icon"><i class="fas fa-clock"></i></div>
                        <div class="stat-content">
                            <span class="stat-label">Rascunhos</span>
                            <span class="stat-value" id="rascunhosCard">${stats.rascunhos ?? 0}</span>
                            <span class="stat-detail">Aguardando</span>
                        </div>
                    </div>
                    <div class="stat-card info" onclick="admin.filtrarPorStatus('concluida')">
                        <div class="stat-icon"><i class="fas fa-check-double"></i></div>
                        <div class="stat-content">
                            <span class="stat-label">Concluídas</span>
                            <span class="stat-value" id="concluidasCard">${stats.concluidas ?? 0}</span>
                            <span class="stat-detail">Encerradas</span>
                        </div>
                    </div>
                    <div class="stat-card danger" onclick="admin.filtrarPorStatus('cancelada')">
                        <div class="stat-icon"><i class="fas fa-ban"></i></div>
                        <div class="stat-content">
                            <span class="stat-label">Canceladas</span>
                            <span class="stat-value" id="canceladasCard">${stats.canceladas ?? 0}</span>
                            <span class="stat-detail">Com violações</span>
                        </div>
                    </div>
                </div>

                <!-- BARRA DE FILTROS -->
                <div class="filters-card">
                    <div class="filters-header">
                        <div class="filters-title">
                            <i class="fas fa-sliders-h"></i>
                            <h3>Filtros</h3>
                        </div>
                        <span class="filters-badge" id="resultadosBadge">${total} ${total === 1 ? 'prova' : 'provas'}</span>
                    </div>

                    <div class="filters-grid">
                        <!-- Busca geral -->
                        <div class="filter-group span-2">
                            <label><i class="fas fa-search"></i> Buscar</label>
                            <div class="input-wrapper">
                                <input type="text" id="searchProvas" autocomplete="off"
                                    placeholder="Título, conteúdo, professor ou turma..."
                                    value="${esc(search)}">
                                <i class="fas fa-search input-icon"></i>
                            </div>
                        </div>

                        <!-- Professor (select) -->
                        <div class="filter-group">
                            <label><i class="fas fa-chalkboard-teacher"></i> Professor</label>
                            <select id="filterProfessor" class="filter-select">
                                <option value="">Todos os professores</option>
                                ${(opcoes?.professores || []).map(p => `
                                    <option value="${esc(p.id)}" ${sel(professor, String(p.id))}>${esc(p.nome)}</option>
                                `).join('')}
                            </select>
                        </div>

                        <!-- Turma (select) -->
                        <div class="filter-group">
                            <label><i class="fas fa-users"></i> Turma</label>
                            <select id="filterTurma" class="filter-select">
                                <option value="">Todas as turmas</option>
                                ${(opcoes?.turmas || []).map(t => `
                                    <option value="${esc(t.id)}" ${sel(turma, String(t.id))}>${esc(t.nome)}${t.disciplina ? ' — ' + esc(t.disciplina) : ''}</option>
                                `).join('')}
                            </select>
                        </div>

                        <!-- Status -->
                        <div class="filter-group">
                            <label><i class="fas fa-circle"></i> Status</label>
                            <select id="filterStatus" class="filter-select">
                                <option value="todos" ${sel(status, 'todos')}>Todos</option>
                                <option value="ativa" ${sel(status, 'ativa')}>✅ Ativas</option>
                                <option value="rascunho" ${sel(status, 'rascunho')}>📝 Rascunhos</option>
                                <option value="concluida" ${sel(status, 'concluida')}>🏁 Concluídas</option>
                                <option value="cancelada" ${sel(status, 'cancelada')}>🚫 Canceladas</option>
                            </select>
                        </div>

                        <!-- Tipo de prova -->
                        <div class="filter-group">
                            <label><i class="fas fa-layer-group"></i> Tipo de prova</label>
                            <select id="filterTipo" class="filter-select">
                                <option value="todos" ${sel(tipo, 'todos')}>Todos</option>
                                <option value="simples" ${sel(tipo, 'simples')}>📄 Simples</option>
                                <option value="enem" ${sel(tipo, 'enem')}>🎓 ENEM</option>
                                <option value="adaptada" ${sel(tipo, 'adaptada')}>♿ Adaptada</option>
                            </select>
                        </div>

                        <!-- Dificuldade -->
                        <div class="filter-group">
                            <label><i class="fas fa-chart-line"></i> Dificuldade</label>
                            <select id="filterDificuldade" class="filter-select">
                                <option value="todas" ${sel(dificuldade, 'todas')}>Todas</option>
                                <option value="facil" ${sel(dificuldade, 'facil')}>🟢 Fácil</option>
                                <option value="media" ${sel(dificuldade, 'media')}>🟡 Médio</option>
                                <option value="dificil" ${sel(dificuldade, 'dificil')}>🔴 Difícil</option>
                            </select>
                        </div>

                        <!-- Período -->
                        <div class="filter-group">
                            <label><i class="fas fa-calendar-week"></i> Período</label>
                            <select id="filterPeriodo" class="filter-select">
                                <option value="todos" ${sel(periodo, 'todos')}>Todos</option>
                                <option value="1" ${sel(periodo, '1')}>1º Período</option>
                                <option value="2" ${sel(periodo, '2')}>2º Período</option>
                                <option value="3" ${sel(periodo, '3')}>3º Período</option>
                                <option value="4" ${sel(periodo, '4')}>4º Período</option>
                            </select>
                        </div>

                        <!-- Questões (mín / máx) -->
                        <div class="filter-group">
                            <label><i class="fas fa-list-ol"></i> Questões (mín – máx)</label>
                            <div style="display:flex; gap:8px;">
                                <input type="number" min="0" id="filterQuestoesMin" class="filter-select"
                                    placeholder="Mín" value="${esc(questoesMin)}">
                                <input type="number" min="0" id="filterQuestoesMax" class="filter-select"
                                    placeholder="Máx" value="${esc(questoesMax)}">
                            </div>
                        </div>

                        <!-- Data de criação -->
                        <div class="filter-group span-2">
                            <label><i class="fas fa-calendar-alt"></i> Data de criação (de – até)</label>
                            <div style="display:flex; gap:8px;">
                                <input type="date" id="filterDataInicio" class="filter-select" value="${esc(dataInicio)}">
                                <input type="date" id="filterDataFim" class="filter-select" value="${esc(dataFim)}">
                            </div>
                        </div>

                        <!-- Botões -->
                        <div class="filter-actions span-all">
                            <button class="btn-filter btn-clear" onclick="admin.limparFiltrosProvas()">
                                <i class="fas fa-eraser"></i> Limpar filtros
                            </button>
                        </div>
                    </div>
                </div>

                <!-- TABELA DE PROVAS -->
                <div class="table-professional">
                    <div class="table-header">
                        <div class="table-title">
                            <i class="fas fa-list"></i>
                            <h3>Lista de Provas</h3>
                        </div>
                        <div class="table-info">
                            <span class="items-counter" id="itemsCounter">${provas.length} ${provas.length === 1 ? 'registro' : 'registros'}</span>
                        </div>
                    </div>

                    <div class="table-responsive">
                        <table class="data-table">
                            <thead>
                                <tr>
                                    <th>Título</th>
                                    <th>Professor</th>
                                    <th>Turma</th>
                                    <th>Período</th>
                                    <th>Tipo</th>
                                    <th>Questões</th>
                                    <th>Status</th>
                                    <th>Data</th>
                                    <th>Ações</th>
                                </tr>
                            </thead>
                            <tbody id="tabelaProvasBody" style="transition: opacity .15s;">
                                ${this.gerarLinhasProvas(provas)}
                            </tbody>
                        </table>
                    </div>

                    <!-- Paginação -->
                    <div id="paginacaoProvas">
                        ${pagination && pagination.pages > 1 ? this.gerarPaginacaoProfissional(pagination, 'provas') : ''}
                    </div>
                </div>
            </div>

            <style>
                .provas-container { padding: 24px; max-width: 1400px; margin: 0 auto; }
                .provas-header { background: linear-gradient(135deg, #1e3a8a 0%, #1e40af 100%); border-radius: 20px; padding: 30px; margin-bottom: 30px; display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 20px; box-shadow: 0 10px 30px rgba(30,58,138,.3); position: relative; overflow: hidden; }
                .provas-header::before { content: ''; position: absolute; top: -50px; right: -50px; width: 200px; height: 200px; background: rgba(255,255,255,.1); border-radius: 50%; }
                .header-left { display: flex; align-items: center; gap: 20px; position: relative; z-index: 2; }
                .header-icon { width: 70px; height: 70px; background: rgba(255,255,255,.15); border-radius: 20px; display: flex; align-items: center; justify-content: center; font-size: 32px; color: white; backdrop-filter: blur(10px); border: 1px solid rgba(255,255,255,.2); }
                .header-text h1 { color: white; font-size: 28px; font-weight: 600; margin: 0 0 5px; }
                .header-text p { color: rgba(255,255,255,.9); font-size: 14px; margin: 0; }
                .btn-header { padding: 12px 24px; border-radius: 40px; font-size: 14px; font-weight: 600; cursor: pointer; display: flex; align-items: center; gap: 8px; transition: all .3s; border: none; position: relative; z-index: 2; }
                .btn-header.btn-primary { background: white; color: #1e3a8a; box-shadow: 0 4px 10px rgba(0,0,0,.1); }
                .btn-header.btn-primary:hover { transform: translateY(-2px); box-shadow: 0 6px 15px rgba(0,0,0,.15); }
                .btn-header.btn-refresh { background: rgba(255,255,255,.15); color: white; border: 1px solid rgba(255,255,255,.3); backdrop-filter: blur(5px); padding: 12px; }
                .btn-header.btn-refresh:hover { background: rgba(255,255,255,.25); transform: rotate(180deg); }

                .stats-grid { display: grid; grid-template-columns: repeat(5, 1fr); gap: 20px; margin-bottom: 30px; }
                .stat-card { background: white; border-radius: 16px; padding: 20px; box-shadow: 0 2px 8px rgba(0,0,0,.05); display: flex; align-items: center; gap: 20px; transition: all .3s; border: 1px solid rgba(0,0,0,.05); cursor: pointer; }
                .stat-card:hover { transform: translateY(-4px); box-shadow: 0 8px 16px rgba(0,0,0,.1); }
                .stat-card.primary .stat-icon { background: linear-gradient(135deg, #1e3a8a, #1e40af); }
                .stat-card.success .stat-icon { background: linear-gradient(135deg, #10b981, #059669); }
                .stat-card.warning .stat-icon { background: linear-gradient(135deg, #f59e0b, #d97706); }
                .stat-card.info .stat-icon { background: linear-gradient(135deg, #3b82f6, #2563eb); }
                .stat-card.danger .stat-icon { background: linear-gradient(135deg, #ef4444, #dc2626); }
                .stat-icon { width: 60px; height: 60px; border-radius: 16px; display: flex; align-items: center; justify-content: center; font-size: 24px; color: white; }
                .stat-content { flex: 1; }
                .stat-label { display: block; font-size: 12px; color: #6b7280; margin-bottom: 4px; }
                .stat-value { display: block; font-size: 28px; font-weight: 700; color: #1f2937; line-height: 1.2; }
                .stat-detail { font-size: 11px; color: #9ca3af; }

                .filters-card { background: white; border-radius: 16px; padding: 20px; margin-bottom: 30px; box-shadow: 0 2px 8px rgba(0,0,0,.05); border: 1px solid rgba(0,0,0,.05); }
                .filters-header { display: flex; justify-content: space-between; align-items: center; margin-bottom: 20px; padding-bottom: 15px; border-bottom: 2px solid #f0f0f0; }
                .filters-title { display: flex; align-items: center; gap: 10px; }
                .filters-title i { font-size: 18px; color: #1e3a8a; background: #e0e7ff; padding: 8px; border-radius: 10px; }
                .filters-title h3 { margin: 0; font-size: 16px; color: #374151; }
                .filters-badge { background: #1e3a8a; color: white; padding: 4px 12px; border-radius: 30px; font-size: 12px; font-weight: 600; }

                .filters-grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 15px; }
                .filters-grid .span-2 { grid-column: span 2; }
                .filters-grid .span-all { grid-column: 1 / -1; }
                .filter-group { display: flex; flex-direction: column; gap: 5px; min-width: 0; }
                .filter-group label { font-size: 12px; font-weight: 600; color: #4b5563; display: flex; align-items: center; gap: 5px; }

                .input-wrapper { position: relative; }
                .input-wrapper input { width: 100%; padding: 10px 35px 10px 40px; border: 2px solid #e5e7eb; border-radius: 12px; font-size: 14px; transition: all .3s; box-sizing: border-box; }
                .input-wrapper input:focus { outline: none; border-color: #1e3a8a; box-shadow: 0 0 0 4px rgba(30,58,138,.1); }
                .input-icon { position: absolute; left: 15px; top: 50%; transform: translateY(-50%); color: #9ca3af; font-size: 14px; }

                .filter-select { width: 100%; padding: 10px 15px; border: 2px solid #e5e7eb; border-radius: 12px; font-size: 14px; background: white; cursor: pointer; box-sizing: border-box; min-width: 0; }
                .filter-select:focus { outline: none; border-color: #1e3a8a; box-shadow: 0 0 0 4px rgba(30,58,138,.1); }

                .filter-actions { display: flex; gap: 10px; align-items: flex-end; justify-content: flex-end; }
                .btn-filter { padding: 10px 20px; border: none; border-radius: 12px; font-size: 13px; font-weight: 600; cursor: pointer; display: flex; align-items: center; gap: 8px; transition: all .3s; white-space: nowrap; background: #1e3a8a; color: white; }
                .btn-filter:hover { background: #1e40af; transform: translateY(-2px); }
                .btn-filter.btn-clear { background: #6b7280; }
                .btn-filter.btn-clear:hover { background: #4b5563; }

                .table-professional { background: white; border-radius: 16px; box-shadow: 0 2px 8px rgba(0,0,0,.05); overflow: hidden; border: 1px solid rgba(0,0,0,.05); }
                .table-header { padding: 16px 20px; background: #f9fafb; border-bottom: 1px solid #e5e7eb; display: flex; justify-content: space-between; align-items: center; }
                .table-title { display: flex; align-items: center; gap: 10px; }
                .table-title i { color: #1e3a8a; font-size: 16px; }
                .table-title h3 { margin: 0; font-size: 15px; color: #374151; }
                .table-info { font-size: 13px; color: #6b7280; font-weight: 500; }
                .data-table { width: 100%; border-collapse: collapse; }
                .data-table th { padding: 15px 20px; text-align: left; font-size: 13px; font-weight: 600; color: #4b5563; background: #f9fafb; border-bottom: 2px solid #e5e7eb; }
                .data-table td { padding: 15px 20px; border-bottom: 1px solid #e5e7eb; font-size: 14px; color: #1f2937; }
                .data-table tr:hover td { background: #f9fafb; }

                .status-badge { display: inline-block; padding: 4px 10px; border-radius: 30px; font-size: 11px; font-weight: 600; }
                .status-badge.ativa { background: #d1fae5; color: #065f46; }
                .status-badge.rascunho { background: #fef3c7; color: #92400e; }
                .status-badge.concluida { background: #e5e7eb; color: #374151; }
                .status-badge.cancelada { background: #fee2e2; color: #991b1b; }

                .action-buttons { display: flex; gap: 5px; }
                .btn-icon { width: 32px; height: 32px; border: none; border-radius: 6px; background: transparent; color: #6c757d; cursor: pointer; display: inline-flex; align-items: center; justify-content: center; transition: all .2s; }
                .btn-icon:hover { background: #e9ecef; color: #1e3a8a; }
                .btn-icon.danger:hover { color: #dc3545; }

                .pagination-professional { padding: 16px 20px; border-top: 1px solid #e5e7eb; display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 15px; }
                .pagination-info { font-size: 13px; color: #6b7280; }
                .pagination-controls { display: flex; gap: 8px; align-items: center; }
                .btn-page { min-width: 38px; height: 38px; border: 1px solid #e5e7eb; background: white; border-radius: 10px; cursor: pointer; font-size: 13px; font-weight: 500; color: #4b5563; transition: all .2s; }
                .btn-page:hover { background: #f3f4f6; border-color: #1e3a8a; color: #1e3a8a; }
                .btn-page.active { background: #1e3a8a; border-color: #1e3a8a; color: white; }

                @media (max-width: 1024px) {
                    .stats-grid { grid-template-columns: repeat(3, 1fr); }
                    .filters-grid { grid-template-columns: repeat(2, 1fr); }
                }
                @media (max-width: 768px) {
                    .stats-grid { grid-template-columns: repeat(2, 1fr); }
                    .filters-grid { grid-template-columns: 1fr; }
                    .filters-grid .span-2 { grid-column: auto; }
                    .provas-header { flex-direction: column; align-items: flex-start; }
                    .btn-header { flex: 1; }
                }
            </style>
        `;
    },

    // ============ GERAR LINHAS DA TABELA DE PROVAS (COM BOTÃO ADIAR) ============
    gerarLinhasProvas(provas) {
        if (!provas || provas.length === 0) {
            return `
                <tr>
                    <td colspan="9" style="text-align: center; padding: 40px;">
                        <i class="fas fa-file-alt" style="font-size: 2rem; color: #dee2e6; margin-bottom: 10px; display: block;"></i>
                        Nenhuma prova encontrada
                    </td>
                </tr>
            `;
        }

        const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

        return provas.map(prova => {
            const tipo = prova.tipoProva === 'enem' ? 'ENEM' :
                        (prova.adaptada ? 'Adaptada' : 'Simples');

            // Calcular status
            const agora = new Date();
            const dataLimite = prova.dataLimite ? new Date(prova.dataLimite) : null;

            let statusClass = '';
            let statusText = '';

            if (prova.cancelada === true) {
                statusClass = 'cancelada';
                statusText = 'Cancelada';
            } else if (prova.publicada !== true) {
                statusClass = 'rascunho';
                statusText = 'Rascunho';
            } else if (dataLimite && dataLimite < agora) {
                statusClass = 'concluida';
                statusText = 'Concluída';
            } else {
                statusClass = 'ativa';
                statusText = 'Ativa';
            }

            // Só pode adiar se: publicada, não cancelada e com data limite no futuro
            const podeAdiar =
                prova.publicada === true &&
                prova.cancelada !== true &&
                !!dataLimite &&
                dataLimite > agora;

            // Nome do professor
            let nomeProfessor = 'Desconhecido';
            if (prova.professor) {
                if (typeof prova.professor === 'object') {
                    nomeProfessor = prova.professor.nome || prova.professor.name || 'Desconhecido';
                } else if (typeof prova.professor === 'string') {
                    nomeProfessor = prova.professor;
                }
            } else if (prova.professorNome) {
                nomeProfessor = prova.professorNome;
            }

            // Turma
            const turmaNome = (prova.turma && typeof prova.turma === 'object')
                ? (prova.turma.nome || 'N/A')
                : (prova.turma || 'N/A');

            // Data
            const dataCriacao = prova.createdAt ?
                new Date(prova.createdAt).toLocaleDateString('pt-BR') :
                (prova.dataCriacao ? new Date(prova.dataCriacao).toLocaleDateString('pt-BR') : 'N/A');

            return `
                <tr>
                    <td>
                        <strong>${esc(prova.titulo || 'Sem título')}</strong>
                        ${prova.adaptada ? '<span class="badge-acessibilidade" title="Adaptada"><i class="fas fa-universal-access"></i></span>' : ''}
                        ${prova.temDiscursivas ? '<span style="display:inline-block;margin-left:6px;background:#fef3c7;color:#92400e;padding:2px 8px;border-radius:12px;font-size:10px;font-weight:600;" title="Contém questões discursivas"><i class="fas fa-pen-fancy"></i> Disc.</span>' : ''}
                    </td>
                    <td>
                        <span style="display: flex; align-items: center; gap: 5px;">
                            <i class="fas fa-chalkboard-teacher" style="color: #1e3a8a;"></i>
                            ${esc(nomeProfessor)}
                        </span>
                    </td>
                    <td>${esc(turmaNome)}</td>
                    <td>${prova.periodo || '1'}º</td>
                    <td>${tipo}</td>
                    <td>${prova.quantidadeQuestoes || prova.questoes?.length || 0}</td>
                    <td>
                        <span class="status-badge ${statusClass}">
                            ${statusText}
                        </span>
                    </td>
                    <td>${dataCriacao}</td>
                    <td>
                        <div class="action-buttons" style="display: flex; gap: 5px; flex-wrap: wrap;">
                            <!-- Ver detalhes -->
                            <button class="btn-icon" onclick="admin.verProva('${prova.id}')" title="Ver detalhes">
                                <i class="fas fa-eye"></i>
                            </button>

                            <!-- Editar -->
                            <button class="btn-icon edit" onclick="admin.editarProva('${prova.id}')" title="Editar prova">
                                <i class="fas fa-edit"></i>
                            </button>

                            <!-- Liberar notas -->
                            <button class="btn-icon" onclick="admin.abrirModalLiberarNotas('${prova.id}', '${(prova.titulo || '').replace(/\\/g, '\\\\').replace(/'/g, "\\'").replace(/"/g, '&quot;')}')" title="Liberar notas dos alunos" style="color: #10b981;">
                                <i class="fas fa-check-double"></i>
                            </button>

                            <!-- Corrigir prova (QR Code) -->
                            <button class="btn-icon" onclick="admin.corrigirProvaComQRCode('${prova.id}')" title="Corrigir prova (QR Code)">
                                <i class="fas fa-qrcode"></i>
                            </button>

                            <!-- Adiar (só para provas ativas) -->
                            ${podeAdiar ? `
                            <button class="btn-icon" onclick="admin.adiarProva('${prova.id}')" title="Adiar data limite">
                                <i class="fas fa-calendar-plus" style="color: #e67e22;"></i>
                            </button>
                            ` : ''}

                            <!-- Baixar / Imprimir -->
                            <button class="btn-icon success" onclick="admin.baixarImprimirProva('${prova.id}')" title="Baixar/Imprimir prova">
                                <i class="fas fa-print"></i>
                            </button>

                            <!-- Excluir -->
                            <button class="btn-icon danger" onclick="admin.excluirProva('${prova.id}')" title="Excluir">
                                <i class="fas fa-trash"></i>
                            </button>
                        </div>
                    </td>
                </tr>
            `;
        }).join('');
    },

    // ============ CONFIGURAR EVENTOS DOS FILTROS ============
    configurarEventosFiltrosProvas() {
        // Campos de texto/número: busca enquanto digita (debounce), sem recarregar a tela
        ['searchProvas', 'filterQuestoesMin', 'filterQuestoesMax'].forEach(id => {
            const el = document.getElementById(id);
            if (!el) return;

            el.addEventListener('input', () => {
                clearTimeout(this._provasTimer);
                this._provasTimer = setTimeout(() => this.aplicarFiltrosProvas(true), 400);
            });

            el.addEventListener('keydown', (e) => {
                if (e.key === 'Enter') {
                    clearTimeout(this._provasTimer);
                    this.aplicarFiltrosProvas(true);
                }
            });
        });

        // Selects e datas: aplica na hora
        ['filterProfessor', 'filterTurma', 'filterStatus', 'filterTipo', 'filterDificuldade',
         'filterPeriodo', 'filterDataInicio', 'filterDataFim'].forEach(id => {
            const el = document.getElementById(id);
            if (el) el.addEventListener('change', () => this.aplicarFiltrosProvas(true));
        });
    },

    // ============ APLICAR FILTROS ============
    aplicarFiltrosProvas(silent = true) {
        const val = (id, padrao = '') => document.getElementById(id)?.value ?? padrao;

        this.filtros.provas = {
            ...this.filtros.provas,
            search: val('searchProvas').trim(),
            professor: val('filterProfessor'),
            turma: val('filterTurma'),
            status: val('filterStatus', 'todos'),
            tipo: val('filterTipo', 'todos'),
            dificuldade: val('filterDificuldade', 'todas'),
            periodo: val('filterPeriodo', 'todos'),
            questoesMin: val('filterQuestoesMin'),
            questoesMax: val('filterQuestoesMax'),
            dataInicio: val('filterDataInicio'),
            dataFim: val('filterDataFim'),
            page: 1
        };

        this.loadProvas(silent);
    },

    // ============ LIMPAR FILTROS ============
    limparFiltrosProvas() {
        clearTimeout(this._provasTimer);

        this.filtros.provas = {
            status: 'todos', dificuldade: 'todas', periodo: 'todos', tipo: 'todos',
            search: '', professor: '', turma: '',
            questoesMin: '', questoesMax: '',
            dataInicio: '', dataFim: '',
            page: 1, limit: this.filtros.provas?.limit || 10
        };

        const set = (id, v) => { const el = document.getElementById(id); if (el) el.value = v; };
        set('searchProvas', '');
        set('filterProfessor', '');
        set('filterTurma', '');
        set('filterStatus', 'todos');
        set('filterTipo', 'todos');
        set('filterDificuldade', 'todas');
        set('filterPeriodo', 'todos');
        set('filterQuestoesMin', '');
        set('filterQuestoesMax', '');
        set('filterDataInicio', '');
        set('filterDataFim', '');

        this.loadProvas(true);
    },

    // ============ FILTRAR POR STATUS (CLICANDO NOS CARDS) ============
    filtrarPorStatus(status) {
        this.filtros.provas.status = status;
        this.filtros.provas.page = 1;

        const select = document.getElementById('filterStatus');
        if (select) select.value = status;

        this.loadProvas(true);
    },

    // ============ ATUALIZAR PROVAS (BOTÃO DO HEADER) ============
    async atualizarProvas() {
        const refreshBtn = document.querySelector('.provas-header .btn-refresh i');

        try {
            if (refreshBtn) refreshBtn.className = 'fas fa-spinner fa-spin';

            this.showToast('🔄 Atualizando provas...', 'info');

            // Recarrega também as listas de professores e turmas (caso tenha cadastrado novos)
            this._provasOpcoes = null;
            await this.loadProvas(true);

            this.showToast('✅ Provas atualizadas!', 'success');

        } catch (error) {
            console.error('Erro:', error);
            this.showToast('❌ Erro ao atualizar', 'error');
        } finally {
            if (refreshBtn) {
                setTimeout(() => { refreshBtn.className = 'fas fa-sync-alt'; }, 500);
            }
        }
    },

    // ============ RENDERIZAR ERRO ============
    renderErroProvas(mensagem) {
        return `
            <div style="text-align: center; padding: 60px; background: white; border-radius: 16px;">
                <i class="fas fa-exclamation-triangle" style="font-size: 48px; color: #dc3545; margin-bottom: 20px;"></i>
                <h3 style="color: #721c24; margin-bottom: 10px;">Erro ao carregar provas</h3>
                <p style="color: #6c757d; margin-bottom: 20px;">${mensagem}</p>
                <button onclick="admin.loadProvas()" style="
                    background: #1e3a8a;
                    color: white;
                    border: none;
                    padding: 10px 30px;
                    border-radius: 8px;
                    cursor: pointer;
                    font-size: 14px;
                ">
                    <i class="fas fa-sync-alt"></i> Tentar novamente
                </button>
            </div>
        `;
    },

    // ============ NOVA PROVA (VERSÃO PROFISSIONAL) ============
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
                        <button class="btn-voltar" onclick="admin.switchSection('provas')">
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
                                    <select id="tipoProvaAdmin" class="form-control" required onchange="admin.mudarTipoProvaAdmin()">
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
                                    <select id="composicaoProvaAdmin" class="form-control" onchange="admin.mudarComposicaoProva()">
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
                                <button type="button" class="anexo-tab active" onclick="admin.mostrarTabAnexoAdmin('upload')">
                                    <i class="fas fa-upload"></i>
                                    Upload
                                </button>
                                <button type="button" class="anexo-tab" onclick="admin.mostrarTabAnexoAdmin('texto')">
                                    <i class="fas fa-file-alt"></i>
                                    Texto
                                </button>
                                <button type="button" class="anexo-tab" onclick="admin.mostrarTabAnexoAdmin('link')">
                                    <i class="fas fa-link"></i>
                                    Link
                                </button>
                            </div>

                            <!-- Tab Upload -->
                            <div id="tab-upload-admin" class="anexo-tab-content active">
                                <div class="upload-area"
                                    onclick="document.getElementById('fileInputAdmin').click()"
                                    ondrop="admin.handleDropAdmin(event)"
                                    ondragover="admin.handleDragOverAdmin(event)"
                                    ondragleave="admin.handleDragLeaveAdmin(event)">
                                    <i class="fas fa-cloud-upload-alt"></i>
                                    <h4>Arraste arquivos ou clique para selecionar</h4>
                                    <p>PDF, imagens, TXT, DOC, DOCX (até 10MB)</p>
                                    <button type="button" class="btn-upload">
                                        <i class="fas fa-folder-open"></i>
                                        Selecionar Arquivos
                                    </button>
                                </div>
                                <input type="file" id="fileInputAdmin" multiple style="display: none;"
                                    accept=".pdf,.jpg,.jpeg,.png,.gif,.txt,.doc,.docx" onchange="admin.handleFileSelectAdmin(event)">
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
                                <button type="button" class="btn-add-anexo" onclick="admin.adicionarTextoAdmin()">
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
                                <button type="button" class="btn-add-anexo" onclick="admin.adicionarLinkAdmin()">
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
                        <button type="button" class="btn-generate" id="btnMontarManualAdmin" onclick="admin.montarProvaManualAdmin()" style="margin-top: 12px; background: linear-gradient(135deg, #f59e0b, #d97706);">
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
                        <button class="btn-preview btn-publish" onclick="admin.publicarProvaAdmin()">
                            <i class="fas fa-paper-plane"></i>
                            Publicar Prova
                        </button>
                        <button class="btn-preview btn-draft" onclick="admin.salvarComoRascunhoAdmin()">
                            <i class="fas fa-save"></i>
                            Salvar como Rascunho
                        </button>
                        <button class="btn-preview btn-edit" onclick="admin.abrirEdicaoQuestoesPreview()">
                            <i class="fas fa-edit"></i>
                            Editar Questões
                        </button>
                        <button class="btn-preview btn-regenerate" onclick="admin.regenerarProvaAdmin()">
                            <i class="fas fa-redo"></i>
                            Regenerar
                        </button>
                        <button class="btn-preview btn-cancel" onclick="admin.cancelarProvaAdmin()">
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

    // [NOVA] ============ ESCAPAR TEXTO ============
    escAdmin(s) {
        return String(s ?? '').replace(/&/g, '&amp;').replace(/"/g, '&quot;')
            .replace(/</g, '&lt;').replace(/>/g, '&gt;');
    },

    // [NOVA] ============ A TURMA É DESTE PROFESSOR? ============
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

    // [NOVA] ============ CAIXAS DE SELEÇÃO DAS TURMAS ============
    renderizarTurmasDoProfessor() {
        const box = document.getElementById('turmasProvaAdmin');
        if (!box) return;

        const aviso = (texto) => { box.innerHTML = `<span style="color:#94a3b8;font-size:13px;">${texto}</span>`; };

        const profId = document.getElementById('professorProvaAdmin')?.value;
        if (!profId) return aviso('Selecione um professor para ver as turmas');
        if (!this._turmasCarregadas) return aviso('Carregando turmas...');

        const professor = (this.professoresAdmin || []).find(p => String(p._id || p.id) === profId);
        if (!professor) return aviso('Professor não encontrado');

        const turmas = this.turmas.filter(t => this.turmaPertenceAoProfessor(t, professor));

        if (turmas.length === 0) {
            console.warn('Nenhuma turma vinculada. Professor:', professor, 'Exemplo de turma:', this.turmas[0]);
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

    // [NOVA] ============ NORMALIZAR RESPOSTA DO BACKEND ============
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

    // ============ CARREGAR PROFESSORES PARA O SELECT ============
    async carregarProfessoresParaProva() {
        const select = document.getElementById('professorProvaAdmin');
        if (!select) return;
 
        this.professoresAdmin = [];
 
        try {
            const token = localStorage.getItem('auth_token');
            const response = await fetch(`${this.apiBase}/usuarios?role=professor&limit=100`, {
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

    // ============ CARREGAR TURMAS ============
    async carregarTurmasParaProva() {
        this._turmasCarregadas = false;
 
        try {
            const token = localStorage.getItem('auth_token');
            const response = await fetch('/api/admin/turmas?limit=100', {
                headers: { 'Authorization': `Bearer ${token}` }
            });
            const data = await response.json();
            if (!data.success) throw new Error(data.error || 'Erro ao carregar turmas');
 
            this.turmas = data.turmas || [];
            this._turmasCarregadas = true;
            this.renderizarTurmasDoProfessor();
 
        } catch (error) {
            console.error('Erro ao carregar turmas:', error);
            const box = document.getElementById('turmasProvaAdmin');
            if (box) box.innerHTML = '<span style="color:#dc2626;">Erro ao carregar turmas</span>';
        }
    },

    // ============ CONFIGURAR EVENTOS ============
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

    // ============ CALCULAR DURAÇÃO ============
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

    // ============ MUDAR TIPO DE PROVA ============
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

    // ============ MUDAR COMPOSIÇÃO DAS QUESTÕES ============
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

    // ============ FUNÇÕES DE ANEXOS ============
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

    handleDragOverAdmin(e) {
        e.preventDefault();
        e.currentTarget.style.background = '#f8f9fa';
    },

    handleDragLeaveAdmin(e) {
        e.currentTarget.style.background = '';
    },

    handleDropAdmin(e) {
        e.preventDefault();
        e.currentTarget.style.background = '';
        
        const files = e.dataTransfer.files;
        if (files.length > 0) {
            this.handleFilesAdmin(files);
        }
    },

    handleFileSelectAdmin(e) {
        const files = e.target.files;
        if (files.length > 0) {
            this.handleFilesAdmin(files);
        }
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
                <button onclick="admin.removerArquivoAdmin('${fileId}', '${file.name}')" style="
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
                        <button onclick="admin.removerAnexoAdmin(${index})" style="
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

    removerAnexoAdmin(index) {
        this.anexosAdmin.splice(index, 1);
        this.atualizarListaAnexosAdmin();
    },

    atualizarContadorAnexosAdmin() {
        const total = (this.anexosAdmin?.length || 0) + (this.arquivosParaUploadAdmin?.length || 0);
        const contador = document.getElementById('contadorAnexosAdmin');
        if (contador) contador.textContent = total;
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

    // ============ GERAR PROVA ============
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

// ============ MOSTRAR PREVIEW DAS QUESTÕES (MC + DISCURSIVAS) ============
    mostrarPreviewQuestoesAdmin(questoes) {
        const container = document.getElementById('questoesPreviewAdmin');
        const preview = document.getElementById('previewQuestoesAdmin');
        const questoesCount = document.getElementById('questoesCount');

        if (!questoes || questoes.length === 0) {
            container.innerHTML = '<p style="color: #dc3545; text-align: center; padding: 40px;">Nenhuma questão gerada</p>';
            return;
        }

        // 🔥 VALOR (peso) por questão — mesmo padrão do backend: MC = 1, discursiva = 10
        const valorDe = (q) => {
            let v = Number(q.valor);
            if (!(v > 0) && q.tipo === 'discursiva') v = Number(q.pontuacaoMaxima);
            if (!(v > 0)) v = q.tipo === 'discursiva' ? 10 : 1;
            return v;
        };
        const fmt = (n) => String(Number(Number(n).toFixed(2))).replace('.', ',');
        const pesoTotal = questoes.reduce((s, q) => s + valorDe(q), 0);

        if (questoesCount) {
            const disc = questoes.filter(q => q.tipo === 'discursiva').length;
            questoesCount.textContent = `${questoes.length} ${questoes.length === 1 ? 'questão' : 'questões'}`
                + (disc > 0 ? ` (${disc} discursiva${disc > 1 ? 's' : ''})` : '')
                + ` • soma dos valores: ${fmt(pesoTotal)}`;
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
            const valor = valorDe(q);
            const ptsNota = pesoTotal > 0 ? (valor / pesoTotal) * 10 : 0;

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
                                <i class="fas fa-pen-fancy"></i> DISCURSIVA • valor ${fmt(valor)} (${fmt(ptsNota)} pt na nota)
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
                        <span class="questao-tipo" style="background:#e0e7ff;color:#3730a3;margin-left:6px;">
                            valor ${fmt(valor)} (${fmt(ptsNota)} pt na nota)
                        </span>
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

    // ============ EDITAR QUESTÕES ============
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
                provasPorTurma: (gerada.provasPorTurma || []).map(p => ({ ...p }))
            },
            (editadas) => {
                // 🔥 as questões editadas já carregam "valor" e "pontuacaoMaxima"
                gerada.questoes = editadas;

                // 🔥 EditorAdmin trabalha em cópias rasas das provas por turma,
                // então propagamos as questões editadas para as originais
                // (é o que o publicar/rascunho lê).
                (gerada.provasPorTurma || []).forEach(p => {
                    p.questoes = JSON.parse(JSON.stringify(editadas));
                });

                this.mostrarPreviewQuestoesAdmin(editadas);
            },
            (mensagem, tipo) => this.mostrarAlertaAdmin(mensagem, tipo)
        );
    },
    
    // ============ PUBLICAR PROVA (COM NOTIFICAÇÕES PUSH) ============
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

    // ============ REGENERAR PROVA ============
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

    // ============ CANCELAR PROVA ============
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

    // ============ MOSTRAR ALERTA ============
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

    // ============================================================================
    // FUNÇÕES DE ADAPTAÇÃO DE DOCUMENTOS COM GOOGLE DOCS API
    // ============================================================================

    // ============ ABRIR MODAL DE ADAPTAÇÃO ============
    async abrirModalUploadAdaptarDocumento() {
        const modalBody = document.getElementById('modalBody');
        const modalTitle = document.getElementById('modalTitle');
        const modalSaveBtn = document.getElementById('modalSaveBtn');
        
        modalTitle.innerHTML = '<i class="fas fa-universal-access"></i> Adaptar Documento';
        
        modalBody.innerHTML = `
            <div style="padding: 20px;">
                <div class="upload-area" 
                    onclick="document.getElementById('fileInputAdaptar').click()"
                    ondrop="admin.handleDropAdaptar(event)"
                    ondragover="admin.handleDragOverAdaptar(event)"
                    style="
                        background: #f8fafc;
                        border: 3px dashed #cbd5e0;
                        border-radius: 16px;
                        padding: 40px;
                        text-align: center;
                        cursor: pointer;
                        transition: all 0.3s;
                    ">
                    <i class="fas fa-cloud-upload-alt" style="font-size: 48px; color: #667eea; margin-bottom: 15px;"></i>
                    <h4 style="margin: 0 0 5px;">Arraste ou clique para enviar</h4>
                    <p style="margin: 0; color: #718096;">PDF, DOCX, DOC (até 10MB)</p>
                    <p style="margin-top: 10px; font-size: 12px; color: #f59e0b;">
                        <i class="fas fa-info-circle"></i> O documento mantém 100% da formatação original
                    </p>
                </div>
                <input type="file" id="fileInputAdaptar" style="display: none;" accept=".pdf,.docx,.doc" onchange="admin.handleFileSelectAdaptar(event)">
                
                <div id="previewArquivo" style="display: none; margin-top: 20px; padding: 15px; background: #f1f5f9; border-radius: 12px;">
                    <div style="display: flex; align-items: center; gap: 15px;">
                        <i id="fileIcon" class="fas fa-file-word" style="font-size: 40px; color: #2b5797;"></i>
                        <div style="flex: 1;">
                            <div><strong id="nomeArquivo">-</strong></div>
                            <div><small id="tamanhoArquivo">-</small></div>
                        </div>
                        <button onclick="admin.removerArquivoAdaptar()" style="background: #fee2e2; border: none; width: 32px; height: 32px; border-radius: 50%; cursor: pointer; color: #dc2626;">
                            <i class="fas fa-times"></i>
                        </button>
                    </div>
                </div>
                
                <div id="opcoesAdaptacao" style="display: none; margin-top: 20px;">
                    <div style="background: #f8fafc; border-radius: 16px; padding: 20px; border: 2px solid #e5e7eb;">
                        <h3 style="margin: 0 0 15px; display: flex; align-items: center; gap: 8px;">
                            <i class="fas fa-universal-access" style="color: #10b981;"></i>
                            Opções de Acessibilidade
                        </h3>
                        
                        <div style="display: flex; flex-direction: column; gap: 15px;">
                            <div style="background: #f1f5f9; padding: 15px; border-radius: 12px;">
                                <label style="display: flex; align-items: center; gap: 12px; cursor: pointer;">
                                    <input type="checkbox" id="optFonteAmpliada" onchange="admin.toggleSliderFonte()" style="width: 18px; height: 18px;">
                                    <div>
                                        <strong style="font-size: 1rem;">🔍 Fonte Ampliada</strong>
                                        <p style="margin: 5px 0 0; font-size: 0.85rem; color: #6b7280;">Aumenta o tamanho da fonte</p>
                                    </div>
                                </label>
                                <div id="sliderFonte" style="display: none; margin-top: 15px; padding-top: 10px; border-top: 1px solid #e5e7eb;">
                                    <div style="display: flex; justify-content: space-between; margin-bottom: 8px;">
                                        <span>Normal (12pt)</span>
                                        <span id="fonteValue">18pt</span>
                                        <span>Grande (24pt)</span>
                                    </div>
                                    <input type="range" id="fonteSlider" min="12" max="24" step="1" value="18" style="width: 100%;">
                                </div>
                            </div>
                            
                            <div style="background: #f1f5f9; padding: 15px; border-radius: 12px;">
                                <label style="display: flex; align-items: center; gap: 12px; cursor: pointer;">
                                    <input type="checkbox" id="optCaixaAlta" style="width: 18px; height: 18px;">
                                    <div>
                                        <strong style="font-size: 1rem;">🔠 CAIXA ALTA (Maiúsculas)</strong>
                                        <p style="margin: 5px 0 0; font-size: 0.85rem; color: #6b7280;">Converte todo o texto para maiúsculas</p>
                                    </div>
                                </label>
                            </div>
                            
                            <div style="background: #f1f5f9; padding: 15px; border-radius: 12px;">
                                <label style="display: flex; align-items: center; gap: 12px; cursor: pointer;">
                                    <input type="checkbox" id="optNegrito" style="width: 18px; height: 18px;">
                                    <div>
                                        <strong style="font-size: 1rem;">🔤 Negrito</strong>
                                        <p style="margin: 5px 0 0; font-size: 0.85rem; color: #6b7280;">Deixa o texto em negrito</p>
                                    </div>
                                </label>
                            </div>
                            
                            <div style="background: #f1f5f9; padding: 15px; border-radius: 12px;">
                                <label style="display: flex; align-items: center; gap: 12px; cursor: pointer;">
                                    <input type="checkbox" id="optAltoContraste" style="width: 18px; height: 18px;">
                                    <div>
                                        <strong style="font-size: 1rem;">🎨 Alto Contraste</strong>
                                        <p style="margin: 5px 0 0; font-size: 0.85rem; color: #6b7280;">Fundo escuro com texto claro</p>
                                    </div>
                                </label>
                            </div>
                            
                            <div style="background: #f1f5f9; padding: 15px; border-radius: 12px;">
                                <label style="display: flex; align-items: center; gap: 12px; cursor: pointer;">
                                    <input type="checkbox" id="optFonteDislexia" style="width: 18px; height: 18px;">
                                    <div>
                                        <strong style="font-size: 1rem;">📖 Fonte para Dislexia</strong>
                                        <p style="margin: 5px 0 0; font-size: 0.85rem; color: #6b7280;">Utiliza fonte OpenDyslexic</p>
                                    </div>
                                </label>
                            </div>
                        </div>
                        
                        <div style="margin-top: 20px; padding: 12px; background: #fef3c7; border-radius: 12px;">
                            <p style="margin: 0; font-size: 0.85rem;">
                                <i class="fas fa-lightbulb"></i> 
                                <strong>Processado pelo Google Docs!</strong> Mantém 100% da formatação original.
                            </p>
                        </div>
                    </div>
                </div>
                
                <div id="processandoMsg" style="display: none; margin-top: 20px; padding: 15px; background: #e6f7ff; border-radius: 12px; text-align: center;">
                    <i class="fas fa-spinner fa-spin" style="font-size: 20px; color: #1890ff;"></i>
                    <span style="margin-left: 10px;">Processando documento no Google Docs...</span>
                    <div style="font-size: 12px; color: #666; margin-top: 8px;">Isso pode levar alguns segundos</div>
                </div>
            </div>
            
            <style>
                .upload-area:hover {
                    background: #f0f9ff !important;
                    border-color: #667eea !important;
                }
            </style>
        `;
        
        modalSaveBtn.innerHTML = '<i class="fas fa-magic"></i> Aplicar Adaptações';
        modalSaveBtn.onclick = () => this.aplicarAdaptacoesComGoogle();
        modalSaveBtn.style.display = 'inline-block';
        
        this.arquivoSelecionado = null;
        
        const fonteCheckbox = document.getElementById('optFonteAmpliada');
        const slider = document.getElementById('fonteSlider');
        const fonteValue = document.getElementById('fonteValue');
        
        if (fonteCheckbox) {
            fonteCheckbox.addEventListener('change', () => {
                const sliderDiv = document.getElementById('sliderFonte');
                if (sliderDiv) sliderDiv.style.display = fonteCheckbox.checked ? 'block' : 'none';
            });
        }
        
        if (slider) {
            slider.addEventListener('input', () => {
                if (fonteValue) fonteValue.textContent = slider.value + 'pt';
            });
        }
        
        this.openModal();
    },

    // ============ HANDLE DROP ============
    handleDropAdaptar(e) {
        e.preventDefault();
        const area = e.currentTarget;
        area.style.background = '';
        area.style.borderColor = '#cbd5e0';
        
        const files = e.dataTransfer.files;
        if (files.length > 0) {
            this.processarArquivoAdaptar(files[0]);
        }
    },

    handleDragOverAdaptar(e) {
        e.preventDefault();
        const area = e.currentTarget;
        area.style.background = '#f0f9ff';
        area.style.borderColor = '#667eea';
    },

    handleFileSelectAdaptar(e) {
        const files = e.target.files;
        if (files.length > 0) {
            this.processarArquivoAdaptar(files[0]);
        }
    },

    // ============ PROCESSAR ARQUIVO ============
    processarArquivoAdaptar(file) {
        const extensoes = ['pdf', 'docx', 'doc'];
        const ext = file.name.split('.').pop().toLowerCase();
        
        if (!extensoes.includes(ext)) {
            this.showToast('❌ Tipo de arquivo não suportado', 'error');
            return;
        }
        
        if (file.size > 10 * 1024 * 1024) {
            this.showToast('❌ Arquivo muito grande. Máximo 10MB.', 'error');
            return;
        }
        
        this.arquivoSelecionado = file;
        
        const fileIcon = document.getElementById('fileIcon');
        if (fileIcon) {
            if (ext === 'pdf') {
                fileIcon.className = 'fas fa-file-pdf';
                fileIcon.style.color = '#dc2626';
            } else {
                fileIcon.className = 'fas fa-file-word';
                fileIcon.style.color = '#2b5797';
            }
        }
        
        document.getElementById('previewArquivo').style.display = 'block';
        document.getElementById('nomeArquivo').textContent = file.name;
        document.getElementById('tamanhoArquivo').textContent = `${(file.size / 1024).toFixed(2)} KB`;
        document.getElementById('opcoesAdaptacao').style.display = 'block';
    },

    // ============ REMOVER ARQUIVO ============
    removerArquivoAdaptar() {
        this.arquivoSelecionado = null;
        document.getElementById('previewArquivo').style.display = 'none';
        document.getElementById('opcoesAdaptacao').style.display = 'none';
        document.getElementById('fileInputAdaptar').value = '';
    },

    // ============ TOGGLE SLIDER FONTE ============
    toggleSliderFonte() {
        const slider = document.getElementById('sliderFonte');
        if (slider) {
            slider.style.display = document.getElementById('optFonteAmpliada').checked ? 'block' : 'none';
        }
    },

    // ============ APLICAR ADAPTAÇÕES COM GOOGLE DOCS ============
    async aplicarAdaptacoesComGoogle() {
        if (!this.arquivoSelecionado) {
            this.showToast('❌ Nenhum arquivo selecionado', 'error');
            return;
        }
        
        const opcoes = {
            caixa_alta: document.getElementById('optCaixaAlta')?.checked || false,
            negrito: document.getElementById('optNegrito')?.checked || false,
            alto_contraste: document.getElementById('optAltoContraste')?.checked || false,
            fonte_dislexia: document.getElementById('optFonteDislexia')?.checked || false,
            tamanho_fonte: document.getElementById('optFonteAmpliada')?.checked 
                ? parseInt(document.getElementById('fonteSlider')?.value) || 18 
                : 12
        };
        
        const nenhumaOpcao = !opcoes.caixa_alta && !opcoes.negrito && 
                            !opcoes.alto_contraste && !opcoes.fonte_dislexia && 
                            opcoes.tamanho_fonte === 12;
        
        if (nenhumaOpcao) {
            const confirmar = await this.confirmar(
                '⚠️ Nenhuma Adaptação',
                'Nenhuma opção de acessibilidade foi selecionada. Deseja apenas converter o documento?'
            );
            if (!confirmar) return;
        }
        
        const processandoDiv = document.getElementById('processandoMsg');
        const btnSalvar = document.getElementById('modalSaveBtn');
        
        processandoDiv.style.display = 'block';
        btnSalvar.disabled = true;
        btnSalvar.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Processando...';
        
        try {
            const token = localStorage.getItem('auth_token');
            const formData = new FormData();
            formData.append('arquivo', this.arquivoSelecionado);
            formData.append('opcoes', JSON.stringify(opcoes));
            
            const response = await fetch('/api/adaptar-documento', {
                method: 'POST',
                headers: { 'Authorization': `Bearer ${token}` },
                body: formData
            });
            
            const data = await response.json();
            
            if (data.success) {
                // Converter base64 para blob
                const byteCharacters = atob(data.pdf);
                const byteNumbers = new Array(byteCharacters.length);
                for (let i = 0; i < byteCharacters.length; i++) {
                    byteNumbers[i] = byteCharacters.charCodeAt(i);
                }
                const byteArray = new Uint8Array(byteNumbers);
                const blob = new Blob([byteArray], { type: 'application/pdf' });
                const url = URL.createObjectURL(blob);
                
                // No aplicativo: só baixa o PDF
                if (window.AppInventor) {
                    const link = document.createElement('a');
                    link.href = url;
                    link.download = 'documento_adaptado_' + Date.now() + '.pdf';
                    document.body.appendChild(link);
                    link.click();
                    link.remove();
                    this.closeModal();
                    this.showToast('✅ Documento adaptado! Download enviado.', 'success');
                    return;
                }

                // Abrir para impressão
                const novaJanela = window.open(url, '_blank');
                if (novaJanela) {
                    novaJanela.onload = () => {
                        setTimeout(() => novaJanela.print(), 1000);
                    };
                    this.closeModal();
                    this.showToast('✅ Documento adaptado! Aguardando impressão...', 'success');
                } else {
                    this.showToast('⚠️ Permita pop-ups para abrir o documento', 'warning');
                }
            } else {
                throw new Error(data.error || 'Erro ao processar documento');
            }
            
        } catch (error) {
            console.error('❌ Erro:', error);
            this.showToast('❌ ' + error.message, 'error');
        } finally {
            processandoDiv.style.display = 'none';
            btnSalvar.disabled = false;
            btnSalvar.innerHTML = '<i class="fas fa-magic"></i> Aplicar Adaptações';
        }
    },

    filtrarProvas() {
        this.filtros.provas.search = document.getElementById('searchProvas')?.value || '';
        this.filtros.provas.status = document.getElementById('filterStatus')?.value || 'todos';
        this.filtros.provas.dificuldade = document.getElementById('filterDificuldade')?.value || 'todas';
        this.filtros.provas.periodo = document.getElementById('filterPeriodo')?.value || 'todos';
        this.filtros.provas.page = 1;
        this.loadProvas();
    },

    // ============ VER DETALHES DA PROVA (COM DISCURSIVAS E VALOR/PESO) ============
    async verProva(provaId) {
        try {
            console.log('🔍 Buscando detalhes da prova:', provaId);
            this.showToast('🔄 Carregando detalhes...', 'info');
 
            const token = localStorage.getItem('auth_token');
            const apiBaseProvas = (this.apiBase || '/api').replace(/\/admin\/?$/, '');
 
            const response = await fetch(`${apiBaseProvas}/provas/${provaId}`, {
                headers: { 'Authorization': `Bearer ${token}` }
            });
 
            if (!response.ok) {
                throw new Error(`Erro HTTP ${response.status}`);
            }
 
            const data = await response.json();
 
            if (!data.success) {
                throw new Error(data.error || 'Erro ao carregar prova');
            }
 
            const prova = data.prova;
            const questoes = data.questoes || [];
 
            console.log('📦 Dados da prova recebidos:', prova);
            console.log('   Total de questões:', questoes.length);
            console.log('   Valores:', questoes.map(q => q.valor).join(', '));
 
            const duracaoMinutos = prova.duracaoMinutos || 0;
            const duracaoFormatada = this.formatarDuracao(duracaoMinutos);
 
            const horarioInicio = prova.horarioInicio || 'Não definido';
            const horarioTermino = prova.horarioTermino || 'Não definido';
 
            let dataLimiteFormatada = 'Sem limite';
            if (prova.dataLimite) {
                const dataLimite = new Date(prova.dataLimite);
                dataLimiteFormatada = dataLimite.toLocaleDateString('pt-BR', {
                    day: '2-digit', month: '2-digit', year: 'numeric'
                });
                if (prova.horarioTermino) {
                    dataLimiteFormatada += ` às ${prova.horarioTermino}`;
                }
            }
 
            const nomeProfessor = prova.professor?.nome || prova.professor || 'Desconhecido';
 
            // Contadores por tipo
            const totalDiscursivas = questoes.filter(q => q.tipo === 'discursiva').length;
            const totalMC = questoes.length - totalDiscursivas;
 
            // 🆕 Valor/peso de cada questão (mesma regra do backend)
            const getValor = (q) => {
                if (q.valor != null && !isNaN(Number(q.valor))) return Number(q.valor);
                return q.tipo === 'discursiva' ? (Number(q.pontuacaoMaxima) || 10) : 1;
            };
            const fmtValor = (n) => Number.isInteger(n) ? String(n) : n.toFixed(2).replace(/\.?0+$/, '');
            const valorTotal = questoes.reduce((soma, q) => soma + getValor(q), 0);
 
            const esc = (s) => String(s ?? '').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
 
            const modalBody = document.getElementById('modalBody');
            modalBody.innerHTML = `
                <div style="padding: 10px;">
                    <h3 style="margin: 0 0 20px 0; color: #495057;">${esc(prova.titulo || 'Prova')}</h3>
 
                    <div style="background: #f8f9fa; padding: 15px; border-radius: 8px; margin-bottom: 20px;">
                        <p><strong><i class="fas fa-align-left"></i> Conteúdo:</strong> ${esc(prova.conteudo || 'Não especificado')}</p>
                        <p><strong><i class="fas fa-user"></i> Professor:</strong>
                            <span style="display: inline-flex; align-items: center; gap: 5px;">
                                <i class="fas fa-chalkboard-teacher" style="color: #0d6efd;"></i>
                                ${esc(nomeProfessor)}
                            </span>
                        </p>
                        <p><strong><i class="fas fa-school"></i> Turma:</strong> ${esc(prova.turma?.nome || prova.turma || 'N/A')}</p>
                        <p><strong><i class="fas fa-calendar-week"></i> Período:</strong> ${prova.periodo ? prova.periodo + 'º' : '1º'}</p>
 
                        <div style="background: linear-gradient(135deg, #e3f2fd, #bbdefb); padding: 15px; border-radius: 8px; margin: 15px 0;">
                            <div style="display: grid; grid-template-columns: repeat(3, 1fr); gap: 15px;">
                                <div style="text-align: center;">
                                    <div style="font-size: 0.8rem; color: #1976d2; margin-bottom: 5px;">
                                        <i class="fas fa-play"></i> INÍCIO
                                    </div>
                                    <div style="font-size: 1.3rem; font-weight: bold; color: #0d47a1;">${esc(horarioInicio)}</div>
                                </div>
                                <div style="text-align: center;">
                                    <div style="font-size: 0.8rem; color: #1976d2; margin-bottom: 5px;">
                                        <i class="fas fa-stop"></i> TÉRMINO
                                    </div>
                                    <div style="font-size: 1.3rem; font-weight: bold; color: #0d47a1;">${esc(horarioTermino)}</div>
                                </div>
                                <div style="text-align: center;">
                                    <div style="font-size: 0.8rem; color: #1976d2; margin-bottom: 5px;">
                                        <i class="fas fa-hourglass-half"></i> DURAÇÃO
                                    </div>
                                    <div style="font-size: 1.3rem; font-weight: bold; color: #0d47a1;">${duracaoFormatada}</div>
                                </div>
                            </div>
                        </div>
 
                        <p><strong><i class="fas fa-calendar-alt"></i> Data Limite:</strong> ${esc(dataLimiteFormatada)}</p>
                        <p><strong><i class="fas fa-circle"></i> Status:</strong>
                            <span class="status-badge ${prova.publicada ? (prova.cancelada ? 'inactive' : 'active') : 'inactive'}">
                                ${prova.publicada ? (prova.cancelada ? 'Cancelada' : (prova.dataLimite && new Date(prova.dataLimite) < new Date() ? 'Concluída' : 'Ativa')) : 'Rascunho'}
                            </span>
                        </p>
                        <p><strong><i class="fas fa-hashtag"></i> Código:</strong> ${esc(prova.codigo || 'N/A')}</p>
 
                        <!-- COMPOSIÇÃO DA PROVA -->
                        <p><strong><i class="fas fa-layer-group"></i> Composição:</strong>
                            <span style="display: inline-flex; gap: 8px; margin-left: 6px; flex-wrap: wrap;">
                                <span style="background:#e0e7ff;color:#1e3a8a;padding:2px 10px;border-radius:12px;font-size:0.8rem;font-weight:600;">
                                    <i class="fas fa-list-ul"></i> ${totalMC} MC
                                </span>
                                ${totalDiscursivas > 0 ? `
                                    <span style="background:#fef3c7;color:#92400e;padding:2px 10px;border-radius:12px;font-size:0.8rem;font-weight:600;">
                                        <i class="fas fa-pen-fancy"></i> ${totalDiscursivas} Discursiva${totalDiscursivas > 1 ? 's' : ''}
                                    </span>
                                ` : ''}
                                <span style="background:#dcfce7;color:#166534;padding:2px 10px;border-radius:12px;font-size:0.8rem;font-weight:600;">
                                    <i class="fas fa-star"></i> Valor total: ${fmtValor(valorTotal)}
                                </span>
                            </span>
                        </p>
                    </div>
 
                    <h4 style="margin: 20px 0 10px 0;">📊 Estatísticas</h4>
                    <div style="display: grid; grid-template-columns: repeat(3, 1fr); gap: 10px; margin-bottom: 20px;">
                        <div style="text-align: center; background: #e9ecef; padding: 15px; border-radius: 8px;">
                            <div style="font-size: 24px; font-weight: bold; color: #0d6efd;">${prova.alunosRealizaram || 0}</div>
                            <div style="font-size: 12px; color: #6c757d;">Realizações</div>
                        </div>
                        <div style="text-align: center; background: #e9ecef; padding: 15px; border-radius: 8px;">
                            <div style="font-size: 24px; font-weight: bold; color: #198754;">${(prova.mediaNotas || 0).toFixed(1)}</div>
                            <div style="font-size: 12px; color: #6c757d;">Média</div>
                        </div>
                        <div style="text-align: center; background: #e9ecef; padding: 15px; border-radius: 8px;">
                            <div style="font-size: 24px; font-weight: bold; color: #ffc107;">${prova.totalParticipantes || 0}</div>
                            <div style="font-size: 12px; color: #6c757d;">Participantes</div>
                        </div>
                    </div>
 
                    <!-- LISTA DE QUESTÕES (MC + DISCURSIVAS) -->
                    ${questoes.length > 0 ? `
                    <h4 style="margin: 20px 0 10px 0;">📝 Questões (${questoes.length})</h4>
                    <div style="max-height: 400px; overflow-y: auto; border: 1px solid #dee2e6; border-radius: 8px; padding: 10px;">
                        ${questoes.map((q, idx) => {
                            const isDisc = q.tipo === 'discursiva';
                            const valorQ = getValor(q);
                            const pesoNota = valorTotal > 0 ? (valorQ / valorTotal) * 10 : 0;
 
                            // 🆕 Badge de valor/peso (vale para MC e discursiva)
                            const valorBadge = `<span title="Equivale a ${pesoNota.toFixed(2)} pontos na nota final (0 a 10)" style="background:#dcfce7;color:#166534;padding:2px 8px;border-radius:10px;font-size:0.7rem;font-weight:600;"><i class="fas fa-star"></i> Valor: ${fmtValor(valorQ)}</span>`;
 
                            const tipoLabel = isDisc
                                ? `<span style="background:#fef3c7;color:#92400e;padding:2px 8px;border-radius:10px;font-size:0.7rem;font-weight:600;"><i class="fas fa-pen-fancy"></i> Discursiva</span>`
                                : `<span style="background:#e0e7ff;color:#1e3a8a;padding:2px 8px;border-radius:10px;font-size:0.7rem;font-weight:600;"><i class="fas fa-list-ul"></i> Múltipla escolha</span>`;
 
                            const badges = `<span style="display:inline-flex;gap:6px;flex-wrap:wrap;justify-content:flex-end;">${tipoLabel}${valorBadge}</span>`;
 
                            if (isDisc) {
                                const chaves = (q.palavrasChave || []).map(p =>
                                    `<span style="display:inline-block;background:#fef3c7;color:#92400e;padding:1px 8px;border-radius:10px;font-size:0.7rem;margin-right:4px;">${esc(p)}</span>`
                                ).join('');
 
                                return `
                                    <div style="margin-bottom: 15px; padding: 12px; background: #fffbeb; border-radius: 6px; border-left: 3px solid #f59e0b;">
                                        <div style="display: flex; justify-content: space-between; align-items: center; gap: 10px; margin-bottom: 8px;">
                                            <strong>${idx + 1}. ${renderQuestaoHtmlAdmin(q.pergunta)}</strong>
                                            ${badges}
                                        </div>
                                        ${q.respostaEsperada ? `
                                            <details style="margin-top: 8px; font-size: 0.85rem;">
                                                <summary style="cursor:pointer;color:#1e3a8a;font-weight:600;">
                                                    <i class="fas fa-check-double"></i> Ver gabarito esperado
                                                </summary>
                                                <div style="margin-top:6px;padding:10px;background:#fff;border-radius:6px;white-space:pre-wrap;">${renderQuestaoHtmlAdmin(q.respostaEsperada)}</div>
                                            </details>
                                        ` : ''}
                                        ${chaves ? `<div style="margin-top:8px;font-size:0.75rem;color:#6b7280;"><strong>Palavras-chave:</strong> ${chaves}</div>` : ''}
                                        ${q.explicacao ? `<div style="margin-top:8px;font-size:0.8rem;color:#6b7280;"><em>${renderQuestaoHtmlAdmin(q.explicacao)}</em></div>` : ''}
                                    </div>
                                `;
                            }
 
                            // Múltipla escolha
                            return `
                                <div style="margin-bottom: 15px; padding: 10px; background: #f8f9fa; border-radius: 6px;">
                                    <div style="display: flex; justify-content: space-between; align-items: center; gap: 10px; margin-bottom: 8px;">
                                        <strong>${idx + 1}. ${renderQuestaoHtmlAdmin(q.pergunta)}</strong>
                                        ${badges}
                                    </div>
                                    <div style="margin-top: 8px; font-size: 0.9rem;">
                                        ${(q.opcoes || []).map((opcao, optIdx) => `
                                            <div style="padding: 3px 0; ${optIdx === q.respostaCorreta ? 'color: #198754; font-weight: 500;' : ''}">
                                                ${renderQuestaoHtmlAdmin(opcao)} ${optIdx === q.respostaCorreta ? ' ✓' : ''}
                                            </div>
                                        `).join('')}
                                    </div>
                                    ${q.explicacao ? `<div style="margin-top:8px;font-size:0.8rem;color:#6b7280;"><em>${renderQuestaoHtmlAdmin(q.explicacao)}</em></div>` : ''}
                                </div>
                            `;
                        }).join('')}
                    </div>
                    ` : ''}
 
                    <div style="margin-top: 20px; padding: 10px; background: #f1f3f4; border-radius: 6px; font-size: 0.7rem; color: #6c757d;">
                        <i class="fas fa-database"></i> ID: ${esc(prova.id)}
                    </div>
                </div>
            `;
 
            document.getElementById('modalTitle').innerHTML = `<i class="fas fa-eye"></i> Detalhes da Prova`;
            this.configurarModal({ hideSave: true });
            this.openModal();
 
        } catch (error) {
            console.error('❌ Erro ao carregar detalhes da prova:', error);
            this.showToast('❌ Erro ao carregar detalhes: ' + error.message, 'error');
        }
    },

    // ============ CORRIGIR PROVA COM QR CODE ============
    corrigirProvaComQRCode(provaId) {
        console.log('📱 Abrindo correção da prova via QR Code:', provaId);
        
        // Pega o token atual
        const token = localStorage.getItem('auth_token');
        
        if (!token) {
            this.showToast('❌ Você precisa estar logado para corrigir provas', 'error');
            return;
        }
        
        // Abre a página de correção em uma nova aba com o token na URL
        const url = `/corrigir-prova?prova=${provaId}&token=${encodeURIComponent(token)}`;
        window.open(url, '_blank');
        
        this.showToast('📱 Abrindo página de correção em nova aba...', 'info');
    },

    // ============================================================================
    // ============================================================================
    // 🔓 LIBERAR NOTAS - INDIVIDUAL OU EM CONJUNTO (ADMIN)
    // ⚠️ URLs ABSOLUTAS: /api/provas/... e /api/professor/provas/...
    // ⚠️ NÃO usa this.apiBase (que é /api/admin)
    // ⚠️ SEM window.confirm() - usa modal customizado (compatível com Kodular)
    // ============================================================================

    // ============================================================================
    // MODAL GENÉRICO DE CONFIRMAÇÃO (compatível com WebView/Kodular)
    // ============================================================================
    /**
     * Mostra um modal de confirmação customizado
     * Retorna Promise<boolean>
     */
    mostrarConfirmacao(titulo, mensagemHTML, opcoes = {}) {
        return new Promise((resolve) => {
            const {
                textoConfirmar = 'Confirmar',
                textoCancelar = 'Cancelar',
                corConfirmar = 'linear-gradient(135deg, #10b981, #059669)',
                corCancelar = '#6b7280',
                icone = '❓'
            } = opcoes;

            const modalAntigo = document.getElementById('modalConfirmacaoCustom');
            if (modalAntigo) modalAntigo.remove();

            const modal = document.createElement('div');
            modal.id = 'modalConfirmacaoCustom';
            modal.style.cssText = `
                position: fixed;
                top: 0; left: 0;
                width: 100%; height: 100%;
                background: rgba(0,0,0,0.6);
                z-index: 200000;
                display: flex;
                align-items: center;
                justify-content: center;
                padding: 20px;
                box-sizing: border-box;
            `;

            modal.innerHTML = `
                <div style="background: white; border-radius: 20px; max-width: 480px; width: 100%; overflow: hidden; box-shadow: 0 25px 50px rgba(0,0,0,0.3); animation: modalFadeIn 0.2s ease-out;">
                    <div style="background: linear-gradient(135deg, #4f46e5, #7c3aed); color: white; padding: 18px 22px; display: flex; align-items: center; gap: 12px;">
                        <span style="font-size: 1.5rem;">${icone}</span>
                        <h3 style="margin: 0; font-size: 1.05rem; font-weight: 700;">${titulo}</h3>
                    </div>
                    <div style="padding: 22px; color: #374151; font-size: 0.92rem; line-height: 1.55;">
                        ${mensagemHTML}
                    </div>
                    <div style="padding: 14px 22px; background: #f8fafc; border-top: 1px solid #e5e7eb; display: flex; gap: 10px; justify-content: flex-end; flex-wrap: wrap;">
                        <button id="btnConfirmacaoCancelar" style="padding: 10px 22px; background: ${corCancelar}; color: white; border: none; border-radius: 10px; cursor: pointer; font-weight: 600; font-size: 0.88rem;">
                            ${textoCancelar}
                        </button>
                        <button id="btnConfirmacaoOk" style="padding: 10px 22px; background: ${corConfirmar}; color: white; border: none; border-radius: 10px; cursor: pointer; font-weight: 600; font-size: 0.88rem;">
                            ${textoConfirmar}
                        </button>
                    </div>
                </div>
                <style>
                    @keyframes modalFadeIn {
                        from { opacity: 0; transform: scale(0.95); }
                        to { opacity: 1; transform: scale(1); }
                    }
                </style>
            `;

            document.body.appendChild(modal);

            const finalizar = (resultado) => {
                modal.remove();
                resolve(resultado);
            };

            modal.querySelector('#btnConfirmacaoOk').addEventListener('click', () => finalizar(true));
            modal.querySelector('#btnConfirmacaoCancelar').addEventListener('click', () => finalizar(false));
            modal.addEventListener('click', (e) => {
                if (e.target === modal) finalizar(false);
            });
        });
    },

    // ============================================================================
    // MODAL DE REVOGAÇÃO/EDIÇÃO DE NOTA (novo comportamento)
    // ============================================================================
    /**
     * Abre modal para REVOGAR/EDITAR a nota de um aluno
     * Permite alterar a nota antes de revogar a liberação
     * Retorna Promise<{confirmado: boolean, novaNota?: number, motivo?: string}>
     */
    abrirModalRevogarNota(provaId, alunoId, alunoNome, notaAtual) {
        return new Promise((resolve) => {
            const modalAntigo = document.getElementById('modalRevogarNotaAdmin');
            if (modalAntigo) modalAntigo.remove();

            const modal = document.createElement('div');
            modal.id = 'modalRevogarNotaAdmin';
            modal.style.cssText = `
                position: fixed;
                top: 0; left: 0;
                width: 100%; height: 100%;
                background: rgba(0,0,0,0.6);
                z-index: 200000;
                display: flex;
                align-items: center;
                justify-content: center;
                padding: 20px;
                box-sizing: border-box;
            `;

            const notaFormatada = (notaAtual !== null && notaAtual !== undefined)
                ? parseFloat(notaAtual).toFixed(1)
                : '0.0';

            modal.innerHTML = `
                <div style="background: white; border-radius: 20px; max-width: 480px; width: 100%; overflow: hidden; box-shadow: 0 25px 50px rgba(0,0,0,0.3); animation: modalFadeIn 0.2s ease-out;">
                    <!-- HEADER -->
                    <div style="background: linear-gradient(135deg, #f59e0b, #d97706); color: white; padding: 18px 22px; display: flex; align-items: center; gap: 12px;">
                        <span style="font-size: 1.5rem;">🔒</span>
                        <div>
                            <h3 style="margin: 0; font-size: 1.05rem; font-weight: 700;">Revogar / Editar Nota</h3>
                            <p style="margin: 3px 0 0 0; font-size: 0.8rem; opacity: 0.9;">${alunoNome}</p>
                        </div>
                    </div>

                    <!-- BODY -->
                    <div style="padding: 22px;">
                        <div style="background: #fef3c7; border-left: 4px solid #f59e0b; padding: 12px 15px; border-radius: 8px; margin-bottom: 20px; font-size: 0.85rem; color: #92400e;">
                            <i class="fas fa-info-circle"></i> 
                            Você pode alterar a nota antes de revogar. O aluno voltará a <strong>não ver</strong> a nota até liberá-la novamente.
                        </div>

                        <!-- CAMPO DE NOTA -->
                        <div style="margin-bottom: 18px;">
                            <label style="display: block; margin-bottom: 8px; font-weight: 600; color: #374151; font-size: 0.9rem;">
                                <i class="fas fa-star" style="color: #f59e0b; margin-right: 5px;"></i>
                                Nota do Aluno (0 a 10)
                            </label>
                            <div style="display: flex; gap: 8px; align-items: center;">
                                <input type="number"
                                    id="inputNotaRevogar"
                                    value="${notaFormatada}"
                                    min="0"
                                    max="10"
                                    step="0.1"
                                    style="
                                        flex: 1;
                                        padding: 14px;
                                        border: 2px solid #e5e7eb;
                                        border-radius: 12px;
                                        font-size: 1.4rem;
                                        font-weight: 700;
                                        text-align: center;
                                        color: #1f2937;
                                        outline: none;
                                        transition: all 0.2s;
                                    ">
                                <div style="display: flex; flex-direction: column; gap: 4px;">
                                    <button type="button" id="btnAumentarNota" style="width: 40px; height: 30px; background: #d1fae5; color: #065f46; border: none; border-radius: 8px; cursor: pointer; font-weight: 700; font-size: 1rem;">+</button>
                                    <button type="button" id="btnDiminuirNota" style="width: 40px; height: 30px; background: #fee2e2; color: #991b1b; border: none; border-radius: 8px; cursor: pointer; font-weight: 700; font-size: 1rem;">−</button>
                                </div>
                            </div>
                            <div style="margin-top: 8px; text-align: center; font-size: 0.8rem; color: #6b7280;">
                                Nota anterior: <strong style="color: #f59e0b;">${notaFormatada}</strong>
                            </div>
                        </div>

                        <!-- MOTIVO (OPCIONAL) -->
                        <div style="margin-bottom: 10px;">
                            <label style="display: block; margin-bottom: 8px; font-weight: 600; color: #374151; font-size: 0.9rem;">
                                <i class="fas fa-comment-alt" style="color: #6b7280; margin-right: 5px;"></i>
                                Motivo da alteração (opcional)
                            </label>
                            <textarea id="inputMotivoRevogar"
                                    rows="2"
                                    placeholder="Ex: Erro na correção, revisão de gabarito..."
                                    style="
                                        width: 100%;
                                        padding: 10px 14px;
                                        border: 2px solid #e5e7eb;
                                        border-radius: 12px;
                                        font-size: 0.9rem;
                                        font-family: inherit;
                                        resize: vertical;
                                        outline: none;
                                        box-sizing: border-box;
                                    "></textarea>
                        </div>
                    </div>

                    <!-- FOOTER -->
                    <div style="padding: 14px 22px; background: #f8fafc; border-top: 1px solid #e5e7eb; display: flex; gap: 10px; justify-content: flex-end; flex-wrap: wrap;">
                        <button id="btnRevogarCancelar" style="padding: 10px 22px; background: #6b7280; color: white; border: none; border-radius: 10px; cursor: pointer; font-weight: 600; font-size: 0.88rem;">
                            Cancelar
                        </button>
                        <button id="btnRevogarConfirmar" style="padding: 10px 22px; background: linear-gradient(135deg, #f59e0b, #d97706); color: white; border: none; border-radius: 10px; cursor: pointer; font-weight: 600; font-size: 0.88rem; display: flex; align-items: center; gap: 8px;">
                            <i class="fas fa-lock"></i> Revogar com Nova Nota
                        </button>
                    </div>
                </div>
                <style>
                    @keyframes modalFadeIn {
                        from { opacity: 0; transform: scale(0.95); }
                        to { opacity: 1; transform: scale(1); }
                    }
                </style>
            `;

            document.body.appendChild(modal);

            const inputNota = modal.querySelector('#inputNotaRevogar');
            const inputMotivo = modal.querySelector('#inputMotivoRevogar');

            // Focar no input e selecionar
            setTimeout(() => {
                inputNota.focus();
                inputNota.select();
            }, 100);

            // Botões +/-
            modal.querySelector('#btnAumentarNota').addEventListener('click', () => {
                let v = parseFloat(inputNota.value) || 0;
                v = Math.min(10, v + 0.5);
                inputNota.value = v.toFixed(1);
            });

            modal.querySelector('#btnDiminuirNota').addEventListener('click', () => {
                let v = parseFloat(inputNota.value) || 0;
                v = Math.max(0, v - 0.5);
                inputNota.value = v.toFixed(1);
            });

            // Enter confirma, Escape cancela
            const handleKey = (e) => {
                if (e.key === 'Enter') {
                    e.preventDefault();
                    finalizar(true);
                } else if (e.key === 'Escape') {
                    e.preventDefault();
                    finalizar(false);
                }
            };
            inputNota.addEventListener('keydown', handleKey);
            inputMotivo.addEventListener('keydown', handleKey);

            const finalizar = (confirmado) => {
                let resultado = { confirmado: false };
                
                if (confirmado) {
                    const novaNota = parseFloat(inputNota.value);
                    const motivo = (inputMotivo.value || '').trim();
                    
                    if (isNaN(novaNota) || novaNota < 0 || novaNota > 10) {
                        // Destacar erro
                        inputNota.style.borderColor = '#ef4444';
                        inputNota.style.background = '#fef2f2';
                        setTimeout(() => {
                            inputNota.style.borderColor = '#e5e7eb';
                            inputNota.style.background = 'white';
                        }, 1500);
                        return;
                    }
                    
                    resultado = {
                        confirmado: true,
                        novaNota: novaNota,
                        motivo: motivo || null
                    };
                }
                
                modal.remove();
                resolve(resultado);
            };

            modal.querySelector('#btnRevogarConfirmar').addEventListener('click', () => finalizar(true));
            modal.querySelector('#btnRevogarCancelar').addEventListener('click', () => finalizar(false));
            modal.addEventListener('click', (e) => {
                if (e.target === modal) finalizar(false);
            });
        });
    },

    // ============================================================================
    // MODAL PRINCIPAL DE LIBERAÇÃO DE NOTAS
    // ============================================================================

    /**
     * Abre o modal principal de liberação de notas
     */
    async abrirModalLiberarNotas(provaId, provaTitulo) {
        try {
            console.log(`🔓 Admin abrindo modal de liberação de notas: ${provaId}`);

            const token = localStorage.getItem('auth_token');
            if (!token) {
                this.showToast('❌ Sessão expirada', 'error');
                return;
            }

            let modal = document.getElementById('modalLiberarNotasAdmin');
            if (!modal) {
                modal = document.createElement('div');
                modal.id = 'modalLiberarNotasAdmin';
                modal.style.cssText = `
                    display: none;
                    position: fixed;
                    top: 0; left: 0;
                    width: 100%; height: 100%;
                    background: rgba(0,0,0,0.6);
                    z-index: 100000;
                    align-items: center;
                    justify-content: center;
                    padding: 20px;
                    box-sizing: border-box;
                `;
                document.body.appendChild(modal);
            }

            modal.innerHTML = `
                <div style="background: white; border-radius: 20px; max-width: 950px; width: 100%; max-height: 90vh; overflow: hidden; display: flex; flex-direction: column; box-shadow: 0 25px 50px rgba(0,0,0,0.25);">
                    <div style="background: linear-gradient(135deg, #10b981, #059669); color: white; padding: 20px 25px;">
                        <h3 style="margin: 0; display: flex; align-items: center; gap: 10px;">
                            <i class="fas fa-check-double"></i> Liberar Notas
                        </h3>
                    </div>
                    <div style="padding: 40px; text-align: center;">
                        <i class="fas fa-spinner fa-spin" style="font-size: 2.5rem; color: #10b981;"></i>
                        <p style="color: #6b7280; margin-top: 15px;">Carregando alunos...</p>
                    </div>
                </div>
            `;
            modal.style.display = 'flex';

            const response = await fetch(`/api/provas/${provaId}/resultados`, {
                headers: { 'Authorization': `Bearer ${token}` }
            });

            const data = await response.json();

            if (!data.success) {
                throw new Error(data.error || 'Erro ao carregar alunos');
            }

            const resultados = data.resultados || [];

            this._provaAtualLiberacao = {
                provaId,
                provaTitulo,
                resultados
            };

            this.renderizarModalLiberarNotas(provaId, provaTitulo, resultados);

        } catch (error) {
            console.error('❌ Erro:', error);
            this.showToast(`❌ ${error.message}`, 'error');

            const modal = document.getElementById('modalLiberarNotasAdmin');
            if (modal) {
                modal.innerHTML = `
                    <div style="background: white; border-radius: 20px; max-width: 500px; padding: 40px; text-align: center;">
                        <i class="fas fa-exclamation-triangle" style="font-size: 3rem; color: #ef4444;"></i>
                        <h3 style="color: #7f1d1d; margin: 15px 0;">Erro ao carregar</h3>
                        <p style="color: #6b7280;">${error.message}</p>
                        <button onclick="admin.fecharModalLiberarNotas()" style="margin-top: 20px; padding: 10px 25px; background: #6b7280; color: white; border: none; border-radius: 8px; cursor: pointer;">
                            Fechar
                        </button>
                    </div>
                `;
            }
        }
    },

    // ============ CORREÇÃO DE DISCURSIVAS ============
    async abrirModalCorrigirDiscursivas(provaId, alunoId, alunoNome) {
        try {
            const token = localStorage.getItem('auth_token');
            const resp = await fetch(`${this.apiBase}/provas/${provaId}/resultados?alunoId=${alunoId}`, {
                headers: { Authorization: `Bearer ${token}` }
            });
            const data = await resp.json();
            if (!data.success) throw new Error(data.error);

            const resultado = (data.resultados || []).find(r => String(r.alunoId) === String(alunoId));
            if (!resultado) throw new Error('Resultado não encontrado');

            const discursivas = (resultado.resultadoDetalhado || []).filter(d => d.tipo === 'discursiva');

            const esc = (s) => String(s ?? '').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');

            const htmlDisc = discursivas.map((d) => {
                const pts = d.pontuacaoObtida ?? '';
                return `
                    <div class="corrigir-disc" data-questao-id="${d.questaoId}" style="border:1px solid #e5e7eb;border-radius:12px;padding:16px;margin-bottom:16px;">
                        <div style="font-weight:600;margin-bottom:10px;">Q${d.questaoNumero} — ${esc(d.pergunta)}</div>
                        <div style="background:#f9fafb;border-radius:8px;padding:12px;margin-bottom:12px;white-space:pre-wrap;min-height:60px;">${esc(d.respostaTexto) || '<em>Sem resposta</em>'}</div>
                        ${d.respostaEsperada ? `<details style="margin-bottom:8px;"><summary style="cursor:pointer;color:#1e3a8a;font-weight:600;">Gabarito esperado</summary><div style="padding:8px;margin-top:6px;background:#f9fafb;border-radius:8px;">${esc(d.respostaEsperada)}</div></details>` : ''}
                        ${(d.palavrasChave||[]).length ? `<div style="margin-bottom:8px;font-size:12px;color:#6b7280;">Palavras-chave: ${d.palavrasChave.map(esc).join(', ')}</div>` : ''}
                        <label style="font-size:13px;font-weight:600;display:block;margin-bottom:4px;">Pontuação (0–${d.pontuacaoMaxima||10})</label>
                        <input type="number" class="corr-pts" data-id="${d.questaoId}" min="0" max="${d.pontuacaoMaxima||10}" step="0.5" value="${pts}" style="width:100%;padding:8px;border:2px solid #e5e7eb;border-radius:8px;box-sizing:border-box;">
                        <textarea class="corr-obs" data-id="${d.questaoId}" placeholder="Observação (opcional)" style="width:100%;margin-top:8px;padding:8px;border:2px solid #e5e7eb;border-radius:8px;box-sizing:border-box;" rows="2">${esc(d.observacaoProfessor) || ''}</textarea>
                    </div>
                `;
            }).join('');

            const modal = document.createElement('div');
            modal.id = 'modalCorrigirDiscursivas';
            modal.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,.6);z-index:99999;display:flex;align-items:center;justify-content:center;padding:20px;';
            modal.innerHTML = `
                <div style="background:#fff;border-radius:16px;max-width:900px;width:100%;max-height:90vh;overflow:auto;">
                    <div style="padding:20px;border-bottom:1px solid #e5e7eb;display:flex;justify-content:space-between;align-items:center;">
                        <h3 style="margin:0;">Corrigir discursivas — ${esc(alunoNome)}</h3>
                        <button onclick="document.getElementById('modalCorrigirDiscursivas').remove()" style="border:none;background:transparent;font-size:22px;cursor:pointer;">×</button>
                    </div>
                    <div style="padding:20px;">
                        ${discursivas.length ? htmlDisc : '<p>Nenhuma questão discursiva.</p>'}
                    </div>
                    <div style="padding:16px 20px;border-top:1px solid #e5e7eb;display:flex;justify-content:flex-end;align-items:center;gap:12px;">
                        <label style="display:flex;align-items:center;gap:6px;font-size:13px;">
                            <input type="checkbox" id="liberarNotaDisc" ${resultado.notaLiberada ? 'checked' : ''}> Liberar nota
                        </label>
                        <button id="btnSalvarCorrDisc" style="background:#10b981;color:#fff;border:none;padding:10px 20px;border-radius:10px;font-weight:600;cursor:pointer;">
                            <i class="fas fa-check"></i> Salvar correção
                        </button>
                    </div>
                </div>
            `;
            document.body.appendChild(modal);

            document.getElementById('btnSalvarCorrDisc').onclick = () => this.salvarCorrecaoDiscursivas(provaId, alunoId);
        } catch (e) {
            console.error(e);
            this.showToast('❌ ' + e.message, 'error');
        }
    },

    async salvarCorrecaoDiscursivas(provaId, alunoId) {
        try {
            const correcoes = [];
            document.querySelectorAll('#modalCorrigirDiscursivas .corrigir-disc').forEach((el) => {
                const questaoId = el.getAttribute('data-questao-id');
                const pts = parseFloat(el.querySelector('.corr-pts').value);
                const obs = el.querySelector('.corr-obs').value;
                correcoes.push({ questaoId, pontuacaoObtida: isNaN(pts) ? 0 : pts, observacaoProfessor: obs });
            });
            const liberarNota = document.getElementById('liberarNotaDisc').checked;

            const token = localStorage.getItem('auth_token');
            const resp = await fetch(`${this.apiBase}/provas/${provaId}/corrigir-discursivas`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
                body: JSON.stringify({ alunoId, correcoes, liberarNota })
            });
            const data = await resp.json();
            if (!data.success) throw new Error(data.error);

            this.showToast(`✅ Correção salva! Nota: ${data.nota}`, 'success');
            document.getElementById('modalCorrigirDiscursivas').remove();
            if (this.loadProvas) this.loadProvas(true);
        } catch (e) {
            console.error(e);
            this.showToast('❌ ' + e.message, 'error');
        }
    },

    /**
     * Renderiza o modal com lista de alunos e controles
     */
    renderizarModalLiberarNotas(provaId, provaTitulo, resultados) {
        const modal = document.getElementById('modalLiberarNotasAdmin');
        if (!modal) return;

        const total = resultados.length;
        const pendentes = resultados.filter(r =>
            r.nota !== null && r.nota !== undefined &&
            !r.notaLiberada && !r.cancelada
        ).length;
        const liberados = resultados.filter(r => r.notaLiberada && !r.cancelada).length;
        const cancelados = resultados.filter(r => r.cancelada).length;

        const resultadosOrdenados = [...resultados].sort((a, b) => {
            const getPrioridade = (r) => {
                if (r.cancelada) return 3;
                if (r.notaLiberada) return 2;
                if (r.nota !== null && r.nota !== undefined) return 0;
                return 4;
            };
            return getPrioridade(a) - getPrioridade(b);
        });

        let alunosHTML = '';

        if (resultados.length === 0) {
            alunosHTML = `
                <div style="text-align: center; padding: 60px 20px; color: #6b7280;">
                    <i class="fas fa-users-slash" style="font-size: 3rem; opacity: 0.5; margin-bottom: 15px;"></i>
                    <h3 style="margin: 0 0 10px; color: #4b5563;">Nenhum aluno realizou esta prova</h3>
                </div>
            `;
        } else {
            alunosHTML = resultadosOrdenados.map(aluno => {
                const isCancelado = aluno.cancelada === true;
                const notaLiberada = aluno.notaLiberada === true;
                const temNota = aluno.nota !== null && aluno.nota !== undefined;
                const notaFormatada = temNota ? parseFloat(aluno.nota).toFixed(1) : '—';

                const nome = aluno.alunoNome || 'Aluno';
                const partes = nome.split(' ');
                const iniciais = ((partes[0]?.[0] || '') + (partes[1]?.[0] || '')).toUpperCase() || 'A';

                let statusCor, statusTexto, statusIcon, statusBg;
                if (isCancelado) {
                    statusCor = '#dc2626'; statusBg = '#fee2e2';
                    statusTexto = 'Cancelada'; statusIcon = 'fa-ban';
                } else if (notaLiberada) {
                    statusCor = '#10b981'; statusBg = '#d1fae5';
                    statusTexto = 'Liberada'; statusIcon = 'fa-check-circle';
                } else if (temNota) {
                    statusCor = '#f59e0b'; statusBg = '#fef3c7';
                    statusTexto = 'Pendente'; statusIcon = 'fa-clock';
                } else {
                    statusCor = '#6b7280'; statusBg = '#f3f4f6';
                    statusTexto = 'Sem nota'; statusIcon = 'fa-hourglass-half';
                }

                let checkboxHTML = '';
                if (temNota && !notaLiberada && !isCancelado) {
                    checkboxHTML = `
                        <input type="checkbox" class="check-liberar-nota" data-aluno-id="${aluno.alunoId}"
                            style="width: 20px; height: 20px; cursor: pointer; accent-color: #10b981;"
                            onchange="admin.atualizarSelecaoNotas()">
                    `;
                } else {
                    checkboxHTML = `<div style="width: 20px;"></div>`;
                }

                let botaoHTML = '';
                if (isCancelado) {
                    botaoHTML = `
                        <span style="padding: 6px 12px; background: #f3f4f6; color: #9ca3af; border-radius: 8px; font-weight: 600; font-size: 0.75rem; display: inline-flex; align-items: center; gap: 4px;">
                            <i class="fas fa-ban"></i> Cancelada
                        </span>
                    `;
                } else if (!temNota) {
                    botaoHTML = `
                        <span style="padding: 6px 12px; background: #f3f4f6; color: #9ca3af; border-radius: 8px; font-weight: 600; font-size: 0.75rem; display: inline-flex; align-items: center; gap: 4px;">
                            <i class="fas fa-hourglass-half"></i> Aguardando
                        </span>
                    `;
                } else if (notaLiberada) {
                    // 🔥 BOTÃO REVOGAR AGORA ABRE O MODAL DE EDIÇÃO
                    botaoHTML = `
                        <button onclick="admin.revogarNotaAdmin('${provaId}', '${aluno.alunoId}', '${nome.replace(/'/g, "\\'")}', ${aluno.nota})" 
                                style="padding: 6px 12px; background: #fef3c7; color: #92400e; border: 1px solid #fcd34d; border-radius: 8px; font-weight: 600; font-size: 0.75rem; cursor: pointer; display: inline-flex; align-items: center; gap: 4px;">
                            <i class="fas fa-lock"></i> Revogar
                        </button>
                    `;
                } else {
                    botaoHTML = `
                        <button onclick="admin.liberarNotaIndividualAdmin('${provaId}', '${aluno.alunoId}', '${nome.replace(/'/g, "\\'")}', ${aluno.nota})" 
                                style="padding: 6px 14px; background: linear-gradient(135deg, #10b981, #059669); color: white; border: none; border-radius: 8px; font-weight: 600; font-size: 0.75rem; cursor: pointer; display: inline-flex; align-items: center; gap: 4px;">
                            <i class="fas fa-unlock"></i> Liberar
                        </button>
                    `;
                }

                return `
                    <div style="background: white; border: 1px solid #e5e7eb; border-radius: 12px; padding: 12px 15px; margin-bottom: 8px; display: flex; align-items: center; gap: 12px;">
                        ${checkboxHTML}
                        <div style="width: 40px; height: 40px; border-radius: 50%; background: linear-gradient(135deg, #4f46e5, #7c3aed); display: flex; align-items: center; justify-content: center; color: white; font-weight: 700; font-size: 0.85rem; flex-shrink: 0;">
                            ${iniciais}
                        </div>
                        <div style="flex: 1; min-width: 0;">
                            <div style="font-weight: 600; color: #1f2937; font-size: 0.9rem; margin-bottom: 2px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;">
                                ${nome}
                            </div>
                            <div style="font-size: 0.75rem; color: #6b7280; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;">
                                ${aluno.alunoMatricula || 'Sem matrícula'}
                            </div>
                        </div>
                        <div style="text-align: center; min-width: 80px;">
                            <div style="font-size: 1.3rem; font-weight: 700; color: ${statusCor}; line-height: 1;">
                                ${notaFormatada}
                            </div>
                            <div style="font-size: 0.65rem; color: ${statusCor}; background: ${statusBg}; padding: 2px 8px; border-radius: 10px; margin-top: 4px; display: inline-flex; align-items: center; gap: 3px; font-weight: 600;">
                                <i class="fas ${statusIcon}"></i> ${statusTexto}
                            </div>
                        </div>
                        <div style="flex-shrink: 0;">
                            ${botaoHTML}
                        </div>
                    </div>
                `;
            }).join('');
        }

        modal.innerHTML = `
            <div style="background: white; border-radius: 20px; max-width: 950px; width: 100%; max-height: 90vh; overflow: hidden; display: flex; flex-direction: column; box-shadow: 0 25px 50px rgba(0,0,0,0.25);">
                <div style="background: linear-gradient(135deg, #10b981, #059669); color: white; padding: 20px 25px; display: flex; justify-content: space-between; align-items: center; flex-shrink: 0;">
                    <div>
                        <h3 style="margin: 0; display: flex; align-items: center; gap: 10px; font-size: 1.2rem;">
                            <i class="fas fa-check-double"></i> Liberar Notas dos Alunos
                        </h3>
                        <p style="margin: 5px 0 0; opacity: 0.9; font-size: 0.85rem;">${provaTitulo || ''}</p>
                    </div>
                    <button onclick="admin.fecharModalLiberarNotas()" style="background: none; border: none; color: white; font-size: 28px; cursor: pointer; line-height: 1;">&times;</button>
                </div>

                <div style="padding: 12px 25px; background: #f8fafc; border-bottom: 1px solid #e5e7eb; display: flex; gap: 12px; flex-wrap: wrap; flex-shrink: 0; align-items: center;">
                    <span style="background: #dbeafe; color: #1e40af; padding: 4px 12px; border-radius: 20px; font-size: 0.75rem; font-weight: 600;">
                        <i class="fas fa-users"></i> Total: ${total}
                    </span>
                    <span style="background: #d1fae5; color: #065f46; padding: 4px 12px; border-radius: 20px; font-size: 0.75rem; font-weight: 600;">
                        <i class="fas fa-check-circle"></i> Liberadas: ${liberados}
                    </span>
                    <span style="background: #fef3c7; color: #92400e; padding: 4px 12px; border-radius: 20px; font-size: 0.75rem; font-weight: 600;">
                        <i class="fas fa-clock"></i> Pendentes: ${pendentes}
                    </span>
                    <span style="background: #fee2e2; color: #991b1b; padding: 4px 12px; border-radius: 20px; font-size: 0.75rem; font-weight: 600;">
                        <i class="fas fa-ban"></i> Canceladas: ${cancelados}
                    </span>

                    ${pendentes > 0 ? `
                        <div style="margin-left: auto; display: flex; gap: 8px; align-items: center;">
                            <label style="display: flex; align-items: center; gap: 6px; cursor: pointer; font-size: 0.8rem; color: #4b5563; font-weight: 600;">
                                <input type="checkbox" id="checkSelecionarTodos" onchange="admin.toggleSelecionarTodosNotas(this.checked)"
                                    style="width: 18px; height: 18px; cursor: pointer; accent-color: #10b981;">
                                Selecionar todos
                            </label>
                        </div>
                    ` : ''}
                </div>

                <div style="padding: 15px 25px; overflow-y: auto; flex: 1;">
                    ${alunosHTML}
                </div>

                <div style="padding: 15px 25px; background: #f8fafc; border-top: 1px solid #e5e7eb; display: flex; gap: 10px; justify-content: space-between; align-items: center; flex-shrink: 0; flex-wrap: wrap;">
                    <div style="font-size: 0.85rem; color: #6b7280;">
                        <i class="fas fa-info-circle"></i> 
                        <span id="infoSelecaoNotas">Selecione os alunos para liberar em massa</span>
                    </div>

                    <div style="display: flex; gap: 10px; flex-wrap: wrap;">
                        <button onclick="admin.liberarNotasSelecionadas('${provaId}')" id="btnLiberarSelecionadas"
                                style="padding: 10px 24px; background: linear-gradient(135deg, #3b82f6, #2563eb); color: white; border: none; border-radius: 10px; cursor: pointer; font-weight: 600; display: flex; align-items: center; gap: 8px; opacity: 0.5; pointer-events: none;">
                            <i class="fas fa-check-double"></i> Liberar Selecionadas (<span id="countSelecionadas">0</span>)
                        </button>

                        ${pendentes > 0 ? `
                            <button onclick="admin.liberarTodasNotasAdmin('${provaId}', '${(provaTitulo || '').replace(/'/g, "\\'")}')" 
                                    style="padding: 10px 24px; background: linear-gradient(135deg, #10b981, #059669); color: white; border: none; border-radius: 10px; cursor: pointer; font-weight: 600; display: flex; align-items: center; gap: 8px;">
                                <i class="fas fa-unlock-alt"></i> Liberar Todas (${pendentes})
                            </button>
                        ` : ''}

                        <button onclick="admin.fecharModalLiberarNotas()" 
                                style="padding: 10px 24px; background: #6b7280; color: white; border: none; border-radius: 10px; cursor: pointer; font-weight: 600;">
                            Fechar
                        </button>
                    </div>
                </div>
            </div>
        `;
    },

    /**
     * Fecha o modal
     */
    fecharModalLiberarNotas() {
        const modal = document.getElementById('modalLiberarNotasAdmin');
        if (modal) {
            modal.style.display = 'none';
        }
        this._provaAtualLiberacao = null;
    },

    /**
     * Atualiza contador de notas selecionadas
     */
    atualizarSelecaoNotas() {
        const checkboxes = document.querySelectorAll('.check-liberar-nota:checked');
        const count = checkboxes.length;

        const countEl = document.getElementById('countSelecionadas');
        const btn = document.getElementById('btnLiberarSelecionadas');
        const info = document.getElementById('infoSelecaoNotas');

        if (countEl) countEl.textContent = count;

        if (btn) {
            if (count > 0) {
                btn.style.opacity = '1';
                btn.style.pointerEvents = 'auto';
            } else {
                btn.style.opacity = '0.5';
                btn.style.pointerEvents = 'none';
            }
        }

        if (info) {
            if (count > 0) {
                info.innerHTML = `<strong style="color: #3b82f6;">${count}</strong> aluno(s) selecionado(s) para liberação`;
            } else {
                info.innerHTML = 'Selecione os alunos para liberar em massa';
            }
        }

        const checkTodos = document.getElementById('checkSelecionarTodos');
        if (checkTodos) {
            const todos = document.querySelectorAll('.check-liberar-nota').length;
            const todosMarcados = document.querySelectorAll('.check-liberar-nota:checked').length;
            checkTodos.checked = todos > 0 && todosMarcados === todos;
            checkTodos.indeterminate = todosMarcados > 0 && todosMarcados < todos;
        }
    },

    /**
     * Marca/desmarca todos os checkboxes
     */
    toggleSelecionarTodosNotas(marcar) {
        document.querySelectorAll('.check-liberar-nota').forEach(cb => {
            cb.checked = marcar;
        });
        this.atualizarSelecaoNotas();
    },

    // ============================================================================
    // LIBERAR NOTAS SELECIONADAS (COM NOTA OBRIGATÓRIA - CORREÇÃO DO 400)
    // ============================================================================
    async liberarNotasSelecionadas(provaId) {
        const checkboxes = document.querySelectorAll('.check-liberar-nota:checked');

        if (checkboxes.length === 0) {
            this.showToast('⚠️ Nenhum aluno selecionado', 'warning');
            return;
        }

        const alunosIds = Array.from(checkboxes).map(cb => cb.dataset.alunoId);

        const confirmar = await this.mostrarConfirmacao(
            'Liberar Notas Selecionadas',
            `Deseja liberar as notas de <strong>${alunosIds.length} aluno(s)</strong> selecionado(s)?<br><br>
            <span style="color: #10b981; font-weight: 600;">✅ Todos os alunos selecionados poderão visualizar suas notas.</span>`,
            {
                textoConfirmar: 'Liberar Notas',
                textoCancelar: 'Cancelar',
                corConfirmar: 'linear-gradient(135deg, #3b82f6, #2563eb)',
                icone: '🔓'
            }
        );

        if (!confirmar) return;

        const btn = document.getElementById('btnLiberarSelecionadas');
        const textoOriginal = btn.innerHTML;
        btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Liberando...';
        btn.disabled = true;

        try {
            const token = localStorage.getItem('auth_token');
            const resultados = this._provaAtualLiberacao?.resultados || [];

            let sucessos = 0;
            let erros = 0;

            for (const alunoId of alunosIds) {
                try {
                    // 🔥 BUSCAR A NOTA DO ALUNO NA LISTA ATUAL (RESOLVE O 400)
                    const aluno = resultados.find(r =>
                        (r.alunoId?._id?.toString() || r.alunoId?.toString()) === alunoId.toString()
                    );

                    if (!aluno || aluno.nota === null || aluno.nota === undefined) {
                        console.warn(`⚠️ Nota não encontrada para aluno ${alunoId}, pulando...`);
                        erros++;
                        continue;
                    }

                    const response = await fetch(`/api/professor/provas/${provaId}/corrigir`, {
                        method: 'POST',
                        headers: {
                            'Authorization': `Bearer ${token}`,
                            'Content-Type': 'application/json'
                        },
                        body: JSON.stringify({
                            alunoId: alunoId,
                            nota: aluno.nota, // 🔥 AGORA MANDA A NOTA!
                            liberarNota: true
                        })
                    });

                    const contentType = response.headers.get('content-type');
                    if (!contentType || !contentType.includes('application/json')) {
                        erros++;
                        continue;
                    }

                    const data = await response.json();
                    if (data.success) sucessos++;
                    else erros++;

                } catch (err) {
                    console.error(`Erro ao liberar ${alunoId}:`, err);
                    erros++;
                }
            }

            if (sucessos > 0) {
                this.showToast(`✅ ${sucessos} notas liberadas${erros > 0 ? ` (${erros} erros)` : ''}!`, 'success');
            } else {
                this.showToast(`❌ Nenhuma nota foi liberada. ${erros} erro(s).`, 'error');
            }

            await this.recarregarModalLiberarNotas(provaId);
            await this.loadProvas();

        } catch (error) {
            console.error('❌ Erro:', error);
            this.showToast(`❌ ${error.message}`, 'error');
        } finally {
            btn.innerHTML = textoOriginal;
            btn.disabled = false;
        }
    },

    /**
     * Libera a nota de UM aluno individualmente
     */
    async liberarNotaIndividualAdmin(provaId, alunoId, alunoNome, nota) {
        try {
            const confirmar = await this.mostrarConfirmacao(
                'Liberar Nota',
                `Deseja liberar a nota <strong>${parseFloat(nota).toFixed(1)}</strong> para o aluno <strong>${alunoNome}</strong>?`,
                {
                    textoConfirmar: 'Liberar',
                    textoCancelar: 'Cancelar',
                    corConfirmar: 'linear-gradient(135deg, #10b981, #059669)',
                    icone: '🔓'
                }
            );

            if (!confirmar) return;

            this.showToast(`🔓 Liberando nota para ${alunoNome}...`, 'info');

            const token = localStorage.getItem('auth_token');
            const response = await fetch(`/api/professor/provas/${provaId}/corrigir`, {
                method: 'POST',
                headers: {
                    'Authorization': `Bearer ${token}`,
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({
                    alunoId: alunoId,
                    nota: nota,
                    liberarNota: true
                })
            });

            const contentType = response.headers.get('content-type');
            if (!contentType || !contentType.includes('application/json')) {
                throw new Error('Servidor retornou resposta inválida.');
            }

            const data = await response.json();

            if (data.success) {
                this.showToast(`✅ Nota de ${alunoNome} liberada!`, 'success');
                await this.recarregarModalLiberarNotas(provaId);
                await this.loadProvas();
            } else {
                throw new Error(data.error || 'Erro ao liberar nota');
            }

        } catch (error) {
            console.error('❌ Erro:', error);
            this.showToast(`❌ ${error.message}`, 'error');
        }
    },

    // ============================================================================
    // REVOGAR NOTA (AGORA COM MODAL DE EDIÇÃO)
    // ============================================================================
    /**
     * Revoga a liberação (oculta novamente) E permite editar a nota
     * Abre um modal customizado com campo de edição da nota
     */
    async revogarNotaAdmin(provaId, alunoId, alunoNome, notaAtual) {
        try {
            const resultado = await this.abrirModalRevogarNota(provaId, alunoId, alunoNome, notaAtual);
            if (!resultado.confirmado) return;

            const { novaNota, motivo } = resultado;

            this.showToast(`🔒 Revogando liberação de ${alunoNome}...`, 'info');

            const token = localStorage.getItem('auth_token');
            const response = await fetch(`/api/professor/provas/${provaId}/corrigir`, {
                method: 'POST',
                headers: {
                    'Authorization': `Bearer ${token}`,
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({
                    alunoId: alunoId,
                    nota: novaNota,
                    liberarNota: false,
                    motivo: motivo || null
                })
            });

            const data = await response.json();

            if (data.success) {
                const notaMudou = Math.abs(parseFloat(notaAtual) - novaNota) > 0.001;

                const mensagem = notaMudou
                    ? `✅ Nota de ${alunoNome} alterada para ${novaNota.toFixed(1)} e ocultada! 📩 Aluno notificado.`
                    : `✅ Nota de ${alunoNome} ocultada! 📩 Aluno notificado.`;

                this.showToast(mensagem, 'success');
                await this.recarregarModalLiberarNotas(provaId);
                await this.loadProvas();
            } else {
                throw new Error(data.error || 'Erro ao revogar');
            }

        } catch (error) {
            console.error('❌ Erro:', error);
            this.showToast(`❌ ${error.message}`, 'error');
        }
    },

    // ============================================================================
    // LIBERAR TODAS AS NOTAS
    // ============================================================================
    async liberarTodasNotasAdmin(provaId, provaTitulo) {
        try {
            const pendentes = this._provaAtualLiberacao?.resultados.filter(r =>
                r.nota !== null && r.nota !== undefined && !r.notaLiberada && !r.cancelada
            ).length || 0;

            if (pendentes === 0) {
                this.showToast('ℹ️ Nenhuma nota pendente', 'info');
                return;
            }

            const confirmar = await this.mostrarConfirmacao(
                'Liberar TODAS as Notas',
                `Deseja liberar <strong>TODAS as ${pendentes} notas pendentes</strong> desta prova?<br><br>
                <strong>Prova:</strong> ${provaTitulo}<br><br>
                <span style="color: #10b981; font-weight: 600;">✅ Todos os alunos poderão visualizar suas notas.</span>`,
                {
                    textoConfirmar: 'Liberar Todas',
                    textoCancelar: 'Cancelar',
                    corConfirmar: 'linear-gradient(135deg, #10b981, #059669)',
                    icone: '🔓'
                }
            );

            if (!confirmar) return;

            this.showToast(`🔓 Liberando ${pendentes} notas...`, 'info');

            const token = localStorage.getItem('auth_token');
            const response = await fetch(`/api/provas/${provaId}/liberar-notas-todos`, {
                method: 'POST',
                headers: {
                    'Authorization': `Bearer ${token}`,
                    'Content-Type': 'application/json'
                }
            });

            const contentType = response.headers.get('content-type');
            if (!contentType || !contentType.includes('application/json')) {
                throw new Error('Servidor retornou resposta inválida.');
            }

            const data = await response.json();

            if (data.success) {
                this.showToast(`✅ ${data.message || 'Todas as notas liberadas!'}`, 'success');
                this.fecharModalLiberarNotas();
                await this.loadProvas();
            } else {
                throw new Error(data.error || 'Erro ao liberar notas');
            }

        } catch (error) {
            console.error('❌ Erro:', error);
            this.showToast(`❌ ${error.message}`, 'error');
        }
    },

    // ============================================================================
    // RECARREGAR MODAL
    // ============================================================================
    async recarregarModalLiberarNotas(provaId) {
        try {
            const token = localStorage.getItem('auth_token');
            const response = await fetch(`/api/provas/${provaId}/resultados`, {
                headers: { 'Authorization': `Bearer ${token}` }
            });

            const data = await response.json();

            if (data.success) {
                const { provaTitulo } = this._provaAtualLiberacao || {};
                const resultados = data.resultados || [];

                this._provaAtualLiberacao = {
                    provaId,
                    provaTitulo,
                    resultados
                };

                this.renderizarModalLiberarNotas(provaId, provaTitulo, resultados);
            }
        } catch (error) {
            console.error('❌ Erro ao recarregar modal:', error);
        }
    },

    // ============ ORDENAR PROVAS POR COLUNA ============
    ordenarProvasPor(coluna) {
        console.log(`🔤 Ordenando por: ${coluna}`);
        
        // Alternar ordem
        this.ordenacaoProvas = this.ordenacaoProvas || {};
        this.ordenacaoProvas[coluna] = this.ordenacaoProvas[coluna] === 'asc' ? 'desc' : 'asc';
        const ordem = this.ordenacaoProvas[coluna];
        
        // Atualizar ícones
        document.querySelectorAll('.sortable i').forEach(i => i.className = 'fas fa-sort');
        const icone = document.getElementById(`sort-${coluna}`);
        if (icone) {
            icone.className = `fas fa-sort-${ordem === 'asc' ? 'up' : 'down'}`;
        }
        
        // Ordenar as provas
        const provasOrdenadas = [...this.provas];
        
        provasOrdenadas.sort((a, b) => {
            let valA, valB;
            
            switch(coluna) {
                case 'titulo':
                    valA = a.titulo || '';
                    valB = b.titulo || '';
                    break;
                case 'professor':
                    valA = this.obterNomeProfessor(a) || '';
                    valB = this.obterNomeProfessor(b) || '';
                    break;
                case 'turma':
                    valA = a.turma?.nome || a.turma || '';
                    valB = b.turma?.nome || b.turma || '';
                    break;
                case 'questoes':
                    valA = a.quantidadeQuestoes || a.questoes?.length || 0;
                    valB = b.quantidadeQuestoes || b.questoes?.length || 0;
                    break;
                case 'status':
                    valA = this.obterStatusOrdenacao(a);
                    valB = this.obterStatusOrdenacao(b);
                    break;
                case 'data':
                    valA = a.createdAt ? new Date(a.createdAt) : new Date(0);
                    valB = b.createdAt ? new Date(b.createdAt) : new Date(0);
                    break;
                default:
                    return 0;
            }
            
            if (typeof valA === 'string') valA = valA.toLowerCase();
            if (typeof valB === 'string') valB = valB.toLowerCase();
            
            if (valA < valB) return ordem === 'asc' ? -1 : 1;
            if (valA > valB) return ordem === 'asc' ? 1 : -1;
            return 0;
        });
        
        // Atualizar a tabela
        const tbody = document.getElementById('tabelaProvasBody');
        if (tbody) {
            tbody.innerHTML = this.gerarLinhasProvas(provasOrdenadas);
        }
    },

    // ============ OBTER STATUS PARA ORDENAÇÃO ============
    obterStatusOrdenacao(prova) {
        if (prova.cancelada === true) return 4; // Cancelada
        if (prova.publicada !== true) return 3; // Rascunho
        
        const agora = new Date();
        const dataLimite = prova.dataLimite ? new Date(prova.dataLimite) : null;
        
        if (dataLimite && dataLimite < agora) return 2; // Concluída
        return 1; // Ativa
    },

    // ============ ADIAR PROVA (IGUAL AO ADMIN SIMPLES) ============
    async adiarProva(provaId) {
        console.log('📅 adiarProva chamado com ID:', provaId);
        
        // Buscar a prova na lista
        const prova = this.provas.find(p => p.id === provaId || p._id === provaId);
        if (!prova) {
            this.showToast('❌ Prova não encontrada', 'error');
            return;
        }
        
        if (!prova.publicada) {
            this.showToast('❌ Apenas provas publicadas podem ser adiadas', 'error');
            return;
        }
        
        if (prova.cancelada) {
            this.showToast('❌ Não é possível adiar uma prova cancelada', 'error');
            return;
        }
        
        // Formatar data atual para o input date
        const dataAtual = prova.dataLimite ? new Date(prova.dataLimite).toISOString().split('T')[0] : '';
        const hoje = new Date().toISOString().split('T')[0];
        
        // Extrair horário de término atual
        const horarioTerminoAtual = prova.horarioTermino || prova.horaTermino || '23:59';
        
        // Criar o HTML do modal
        const html = `
            <div style="padding: 20px;">
                <div style="background: #f8f9fa; padding: 15px; border-radius: 8px; margin-bottom: 20px;">
                    <p><strong>Prova:</strong> ${prova.titulo}</p>
                    <p><strong>Data limite atual:</strong> ${prova.dataLimite ? new Date(prova.dataLimite).toLocaleDateString('pt-BR') : 'Não definida'}</p>
                    <p><strong>Horário atual:</strong> ${horarioTerminoAtual}</p>
                </div>
                
                <div class="form-group" style="margin-bottom: 15px;">
                    <label style="display: block; margin-bottom: 5px; font-weight: 600;">Nova data limite</label>
                    <input type="date" id="novaDataLimite" class="form-control" value="${dataAtual}" min="${hoje}" 
                        style="width: 100%; padding: 10px; border: 2px solid #dee2e6; border-radius: 8px;" required>
                    <small style="color: #6c757d;">Escolha a nova data de encerramento</small>
                </div>
                
                <div class="form-group" style="margin-bottom: 15px;">
                    <label style="display: block; margin-bottom: 5px; font-weight: 600;">Novo horário de término</label>
                    <input type="time" id="novoHorarioTermino" class="form-control" value="${horarioTerminoAtual}" 
                        style="width: 100%; padding: 10px; border: 2px solid #dee2e6; border-radius: 8px;">
                    <small style="color: #6c757d;">Horário em que a prova será encerrada</small>
                </div>
                
                <div class="form-group" style="margin-bottom: 15px;">
                    <label style="display: block; margin-bottom: 5px; font-weight: 600;">Justificativa (opcional)</label>
                    <input type="text" id="justificativaAdiamento" class="form-control" placeholder="Motivo do adiamento..." 
                        style="width: 100%; padding: 10px; border: 2px solid #dee2e6; border-radius: 8px;">
                    <small style="color: #6c757d;">Informe o motivo para os alunos</small>
                </div>
                
                <div style="background: #e7f3ff; border-left: 4px solid #0d6efd; padding: 15px; border-radius: 8px; margin-top: 20px; display: flex; align-items: center; gap: 10px;">
                    <i class="fas fa-info-circle" style="color: #0d6efd; font-size: 18px;"></i>
                    <div style="color: #084298; font-size: 13px;">
                        <strong>Notificação:</strong> Os alunos serão notificados sobre a nova data e horário.
                    </div>
                </div>
            </div>
        `;
        
        // 🔥 CORREÇÃO: usar openModal em vez de abrirModal
        document.getElementById('modalTitle').innerHTML = '📅 Adiar Prova';
        document.getElementById('modalBody').innerHTML = html;
        this.configurarModal({ saveText: '💾 Confirmar Adiamento', onSave: () => this.confirmarAdiamento(provaId) });
        
        this.openModal(); // <-- MUDANÇA AQUI!
    },

    // ============ CONFIRMAR ADIAMENTO (COM NOTIFICAÇÕES) ============
    async confirmarAdiamento(provaId) {
        const novaData = document.getElementById('novaDataLimite')?.value;
        const novoHorario = document.getElementById('novoHorarioTermino')?.value;
        const justificativa = document.getElementById('justificativaAdiamento')?.value;
        
        if (!novaData) {
            this.showToast('❌ Selecione uma nova data', 'error');
            return;
        }
        
        try {
            this.showToast('📅 Adiando prova...', 'info');
            
            // Buscar a prova completa
            const token = localStorage.getItem('auth_token');
            
            // Buscar dados completos da prova (para pegar professor e turma)
            const responseProva = await fetch(`/api/provas/${provaId}`, {
                headers: { 'Authorization': `Bearer ${token}` }
            });
            
            const dataProva = await responseProva.json();
            const prova = dataProva.success ? dataProva.prova : null;
            
            if (!prova) {
                throw new Error('Prova não encontrada');
            }
            
            // Construir nova data com horário
            const novaDataLimite = `${novaData}T${novoHorario || '23:59'}:00`;
            const dataFormatada = new Date(novaDataLimite).toLocaleString('pt-BR', {
                day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit'
            });
            
            // Atualizar a prova via API
            const response = await fetch(`/api/admin/provas/${provaId}`, {
                method: 'PUT',
                headers: {
                    'Authorization': `Bearer ${token}`,
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({
                    dataLimite: novaDataLimite,
                    horarioTermino: novoHorario,
                    justificativaAdiamento: justificativa
                })
            });
            
            const data = await response.json();
            
            if (data.success) {
                // ===== NOTIFICAR PROFESSOR =====
                if (prova.userId) {
                    const professorNome = prova.professor?.nome || 'Professor';
                    
                    // Notificação no sistema para o professor
                    await fetch('/api/notificacoes', {
                        method: 'POST',
                        headers: {
                            'Authorization': `Bearer ${token}`,
                            'Content-Type': 'application/json'
                        },
                        body: JSON.stringify({
                            usuarioId: prova.userId,
                            tipo: 'sistema',
                            titulo: '📅 Prova Adiada',
                            mensagem: `A prova "${prova.titulo}" foi adiada para ${dataFormatada}. ${justificativa ? `Motivo: ${justificativa}` : ''}`,
                            icone: '📅',
                            cor: '#e67e22',
                            link: `/admin.html?prova=${provaId}`,
                            prioridade: 3,
                            dados: {
                                provaId: provaId,
                                provaTitulo: prova.titulo,
                                novaData: novaDataLimite,
                                justificativa: justificativa,
                                tipo: 'adiamento'
                            }
                        })
                    });
                    
                    // Push para o professor
                    await this.enviarPushParaUsuario(
                        prova.userId,
                        '📅 Prova Adiada',
                        `A prova "${prova.titulo}" foi adiada para ${dataFormatada}`,
                        {
                            tipo: 'adiamento',
                            provaId: provaId,
                            novaData: novaDataLimite
                        }
                    );
                    
                    console.log('✅ Professor notificado sobre adiamento');
                }
                
                // ===== NOTIFICAR ALUNOS DA TURMA =====
                if (prova.turmaId && prova.turmaId.alunos && prova.turmaId.alunos.length > 0) {
                    const alunos = prova.turmaId.alunos;
                    console.log(`📢 Notificando ${alunos.length} alunos sobre adiamento...`);
                    
                    let notificacoesEnviadas = 0;
                    
                    for (const alunoId of alunos) {
                        try {
                            // Notificação no sistema para cada aluno
                            await fetch('/api/notificacoes', {
                                method: 'POST',
                                headers: {
                                    'Authorization': `Bearer ${token}`,
                                    'Content-Type': 'application/json'
                                },
                                body: JSON.stringify({
                                    usuarioId: alunoId,
                                    tipo: 'sistema',
                                    titulo: '📅 Prova Adiada',
                                    mensagem: `A prova "${prova.titulo}" foi adiada para ${dataFormatada}. ${justificativa ? `Motivo: ${justificativa}` : 'Verifique o novo prazo.'}`,
                                    icone: '📅',
                                    cor: '#e67e22',
                                    link: `/aluno.html`,
                                    prioridade: 3,
                                    dados: {
                                        provaId: provaId,
                                        provaTitulo: prova.titulo,
                                        novaData: novaDataLimite,
                                        tipo: 'adiamento'
                                    }
                                })
                            });
                            
                            // Push para o aluno
                            await this.enviarPushParaUsuario(
                                alunoId,
                                '📅 Prova Adiada',
                                `A prova "${prova.titulo}" foi adiada para ${dataFormatada}`,
                                {
                                    tipo: 'adiamento',
                                    provaId: provaId,
                                    novaData: novaDataLimite
                                }
                            );
                            
                            notificacoesEnviadas++;
                            
                        } catch (alunoError) {
                            console.error(`Erro ao notificar aluno ${alunoId}:`, alunoError);
                        }
                    }
                    
                    console.log(`✅ ${notificacoesEnviadas} alunos notificados sobre adiamento`);
                }
                
                this.showToast('✅ Data limite atualizada com sucesso!', 'success');
                this.closeModal();
                
                // Recarregar a lista de provas
                await this.loadProvas();
                
                // Mostrar mensagem detalhada
                setTimeout(() => {
                    this.showToast(`📅 Nova data: ${dataFormatada}`, 'info');
                }, 1500);
                
            } else {
                throw new Error(data.error || 'Erro ao adiar prova');
            }
            
        } catch (error) {
            console.error('❌ Erro ao adiar prova:', error);
            this.showToast('❌ ' + error.message, 'error');
        }
    },

    // ============ FORMATAR DURAÇÃO ============
    formatarDuracao(minutos) {
        if (!minutos || minutos <= 0) return 'Não definida';
        
        const horas = Math.floor(minutos / 60);
        const mins = minutos % 60;
        
        if (horas > 0 && mins > 0) {
            return `${horas} hora${horas > 1 ? 's' : ''} e ${mins} minuto${mins > 1 ? 's' : ''}`;
        }
        if (horas > 0) {
            return `${horas} hora${horas > 1 ? 's' : ''}`;
        }
        return `${mins} minuto${mins > 1 ? 's' : ''}`;
    },

    // ============ EDITAR PROVA (COM DISCURSIVAS, STATUS E VALOR/PESO) ============
    async editarProva(provaId) {
        console.log('✏️ Editando prova:', provaId);
 
        const prova = this.provas.find(p => p.id === provaId);
        if (!prova) {
            this.showToast('❌ Prova não encontrada', 'error');
            return;
        }
 
        try {
            this.showToast('📝 Carregando dados da prova...', 'info');
 
            const apiBaseProvas = (this.apiBase || '/api').replace(/\/admin\/?$/, '');
            const response = await fetch(`${apiBaseProvas}/provas/${provaId}`, {
                headers: { 'Authorization': `Bearer ${localStorage.getItem('auth_token')}` }
            });
 
            if (!response.ok) {
                throw new Error(`Erro HTTP ${response.status}`);
            }
 
            const data = await response.json();
            if (!data.success) {
                throw new Error(data.error || 'Erro ao carregar dados da prova');
            }
 
            const provaCompleta = data.prova || prova;
            const questoes = data.questoes || [];
 
            // 🆕 Guarda as questões originais em memória (preserva id, tags, imagens, temLatex, valor...)
            // Substitui o <input hidden> com JSON, que quebrava com aspas/&/< no texto.
            this._questoesEdicaoOriginais = JSON.parse(JSON.stringify(questoes));
 
            const dataLimite = prova.dataLimite ? new Date(prova.dataLimite).toISOString().split('T')[0] : '';
            const horarioInicio = prova.horarioInicio || prova.horaInicio || '08:00';
            const horarioTermino = prova.horarioTermino || prova.horaTermino || '09:30';
 
            const esc = (s) => String(s ?? '').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
            const escAttr = (s) => String(s ?? '').replace(/&/g,'&amp;').replace(/"/g,'&quot;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
 
            // 🆕 Valor/peso de cada questão (mesma regra do backend)
            const getValor = (q) => {
                if (q.valor != null && !isNaN(Number(q.valor))) return Number(q.valor);
                return q.tipo === 'discursiva' ? (Number(q.pontuacaoMaxima) || 10) : 1;
            };
            const valorTotalInicial = questoes.reduce((soma, q) => soma + getValor(q), 0);
 
            // 🆕 Atualiza o "Valor total" ao digitar em qualquer campo de valor
            const onInputValor = `(function(){var t=0;document.querySelectorAll('[data-valor-questao]').forEach(function(i){t+=parseFloat(i.value)||0;});var el=document.getElementById('edit_valor_total');if(el)el.textContent=(Math.round(t*100)/100).toString();})()`;
 
            const selectDificuldade = (idx, atual) => `
                <select id="edit_dificuldade_${idx}"
                    style="width: 100%; padding: 10px 12px; border: 2px solid #e2e8f0; border-radius: 8px; font-size: 0.9rem; box-sizing: border-box; background: white;">
                    <option value="facil" ${atual === 'facil' ? 'selected' : ''}>Fácil</option>
                    <option value="media" ${(!atual || atual === 'media') ? 'selected' : ''}>Média</option>
                    <option value="dificil" ${atual === 'dificil' ? 'selected' : ''}>Difícil</option>
                </select>
            `;
 
            const modalHtml = `
                <div style="font-family: 'Inter', -apple-system, BlinkMacSystemFont, sans-serif; max-height: 80vh; overflow-y: auto; padding: 5px;">
 
                    <!-- HEADER -->
                    <div style="background: linear-gradient(135deg, #667eea, #764ba2); margin: -20px -20px 20px -20px; padding: 25px 30px; border-radius: 12px 12px 0 0; color: white;">
                        <div style="display: flex; align-items: center; gap: 15px;">
                            <div style="width: 50px; height: 50px; background: rgba(255,255,255,0.2); border-radius: 12px; display: flex; align-items: center; justify-content: center; font-size: 24px;">
                                <i class="fas fa-pen-fancy"></i>
                            </div>
                            <div>
                                <h2 style="margin: 0; font-size: 1.5rem; font-weight: 600;">✏️ Editando Prova</h2>
                                <p style="margin: 5px 0 0; opacity: 0.9; font-size: 0.9rem;">
                                    <i class="fas fa-file-alt"></i> ${esc(prova.titulo)}
                                </p>
                            </div>
                        </div>
                    </div>
 
                    <!-- STATUS DA PROVA E INFORMAÇÕES RÁPIDAS -->
                    <div style="display: grid; grid-template-columns: 1fr 1fr 1fr; gap: 15px; margin-bottom: 25px; background: #f8fafc; padding: 15px; border-radius: 12px; border: 1px solid #e2e8f0;">
 
                        <div style="display: flex; flex-direction: column; justify-content: center;">
                            <label style="display: block; font-size: 0.8rem; color: #64748b; margin-bottom: 5px;">
                                <i class="fas fa-toggle-on" style="margin-right: 5px;"></i>Status da Prova
                            </label>
                            <select id="edit_status_prova" style="width: 100%; padding: 10px 12px; border: 2px solid #e2e8f0; border-radius: 8px; font-size: 0.9rem; font-weight: 600; background: white; cursor: pointer; color: #1e293b; outline: none; transition: border-color 0.2s;" onfocus="this.style.borderColor='#667eea'" onblur="this.style.borderColor='#e2e8f0'">
                                <option value="rascunho" ${(!prova.publicada && !prova.cancelada) ? 'selected' : ''}>📝 Rascunho</option>
                                <option value="publicada" ${(prova.publicada && !prova.cancelada) ? 'selected' : ''}>🟢 Publicada</option>
                                <option value="cancelada" ${(prova.cancelada) ? 'selected' : ''}>🔴 Cancelada</option>
                            </select>
                        </div>
 
                        <div style="flex: 1; display: flex; align-items: center; gap: 10px;">
                            <div style="width: 40px; height: 40px; background: #e2e8f0; border-radius: 10px; display: flex; align-items: center; justify-content: center; color: #334155;">
                                <i class="fas fa-calendar-alt"></i>
                            </div>
                            <div>
                                <div style="font-size: 0.75rem; color: #64748b;">Data Limite</div>
                                <div style="font-weight: 600;">${prova.dataLimite ? new Date(prova.dataLimite).toLocaleDateString('pt-BR') : 'Não definida'}</div>
                            </div>
                        </div>
                        <div style="flex: 1; display: flex; align-items: center; gap: 10px;">
                            <div style="width: 40px; height: 40px; background: #e2e8f0; border-radius: 10px; display: flex; align-items: center; justify-content: center; color: #334155;">
                                <i class="fas fa-users"></i>
                            </div>
                            <div>
                                <div style="font-size: 0.75rem; color: #64748b;">Realizações</div>
                                <div style="font-weight: 600;">${prova.totalParticipantes || 0} alunos</div>
                            </div>
                        </div>
                    </div>
 
                    <!-- SEÇÃO 1: INFORMAÇÕES BÁSICAS -->
                    <div style="margin-bottom: 30px;">
                        <h3 style="display: flex; align-items: center; gap: 8px; font-size: 1rem; color: #334155; margin: 0 0 15px 0; padding-bottom: 8px; border-bottom: 2px solid #e2e8f0;">
                            <i class="fas fa-info-circle" style="color: #667eea;"></i>
                            Informações Básicas
                        </h3>
 
                        <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 15px;">
                            <div style="background: #f8fafc; padding: 15px; border-radius: 10px;">
                                <label style="display: block; font-size: 0.8rem; color: #64748b; margin-bottom: 5px;">
                                    <i class="fas fa-heading" style="margin-right: 5px;"></i>Título da Prova
                                </label>
                                <input type="text" id="edit_titulo" value="${escAttr(prova.titulo || '')}"
                                    style="width: 100%; padding: 10px 12px; border: 2px solid #e2e8f0; border-radius: 8px; font-size: 0.9rem; transition: all 0.3s; box-sizing: border-box;">
                            </div>
 
                            <div style="background: #f8fafc; padding: 15px; border-radius: 10px;">
                                <label style="display: block; font-size: 0.8rem; color: #64748b; margin-bottom: 5px;">
                                    <i class="fas fa-align-left" style="margin-right: 5px;"></i>Conteúdo / Tema
                                </label>
                                <input type="text" id="edit_conteudo" value="${escAttr(prova.conteudo || '')}"
                                    style="width: 100%; padding: 10px 12px; border: 2px solid #e2e8f0; border-radius: 8px; font-size: 0.9rem; box-sizing: border-box;">
                            </div>
 
                            <div style="background: #f8fafc; padding: 15px; border-radius: 10px;">
                                <label style="display: block; font-size: 0.8rem; color: #64748b; margin-bottom: 5px;">
                                    <i class="fas fa-calendar" style="margin-right: 5px;"></i>Data Limite
                                </label>
                                <input type="date" id="edit_dataLimite" value="${dataLimite}"
                                    style="width: 100%; padding: 10px 12px; border: 2px solid #e2e8f0; border-radius: 8px; font-size: 0.9rem; box-sizing: border-box;">
                            </div>
 
                            <div style="background: #f8fafc; padding: 15px; border-radius: 10px;">
                                <label style="display: block; font-size: 0.8rem; color: #64748b; margin-bottom: 5px;">
                                    <i class="fas fa-clock" style="margin-right: 5px;"></i>Duração (minutos)
                                </label>
                                <input type="number" id="edit_duracao" value="${prova.duracaoMinutos || 60}" min="5" max="300"
                                    style="width: 100%; padding: 10px 12px; border: 2px solid #e2e8f0; border-radius: 8px; font-size: 0.9rem; box-sizing: border-box;">
                            </div>
                        </div>
                    </div>
 
                    <!-- HORÁRIOS -->
                    <div style="margin-bottom: 30px;">
                        <h3 style="display: flex; align-items: center; gap: 8px; font-size: 1rem; color: #334155; margin: 0 0 15px 0; padding-bottom: 8px; border-bottom: 2px solid #e2e8f0;">
                            <i class="fas fa-clock" style="color: #667eea;"></i>
                            Horários da Prova
                        </h3>
 
                        <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 20px;">
                            <div style="background: linear-gradient(135deg, #f0f9ff, #e6f0ff); padding: 20px; border-radius: 12px; border: 1px solid #b3d9ff;">
                                <div style="display: flex; align-items: center; gap: 12px; margin-bottom: 15px;">
                                    <div style="width: 45px; height: 45px; background: #3b82f6; border-radius: 12px; display: flex; align-items: center; justify-content: center; color: white; font-size: 20px;">
                                        <i class="fas fa-play"></i>
                                    </div>
                                    <div>
                                        <h4 style="margin: 0; font-size: 0.95rem; color: #1e293b;">Horário de Início</h4>
                                        <p style="margin: 2px 0 0; font-size: 0.75rem; color: #64748b;">Quando os alunos podem começar</p>
                                    </div>
                                </div>
                                <input type="time" id="edit_horario_inicio" value="${horarioInicio}"
                                    style="width: 100%; padding: 12px; border: 2px solid #e2e8f0; border-radius: 10px; font-size: 1rem; font-family: monospace; text-align: center; box-sizing: border-box;">
                            </div>
 
                            <div style="background: linear-gradient(135deg, #fef2f2, #fee2e2); padding: 20px; border-radius: 12px; border: 1px solid #fecaca;">
                                <div style="display: flex; align-items: center; gap: 12px; margin-bottom: 15px;">
                                    <div style="width: 45px; height: 45px; background: #ef4444; border-radius: 12px; display: flex; align-items: center; justify-content: center; color: white; font-size: 20px;">
                                        <i class="fas fa-stop"></i>
                                    </div>
                                    <div>
                                        <h4 style="margin: 0; font-size: 0.95rem; color: #1e293b;">Horário de Término</h4>
                                        <p style="margin: 2px 0 0; font-size: 0.75rem; color: #64748b;">Quando a prova será encerrada</p>
                                    </div>
                                </div>
                                <input type="time" id="edit_horario_termino" value="${horarioTermino}"
                                    style="width: 100%; padding: 12px; border: 2px solid #e2e8f0; border-radius: 10px; font-size: 1rem; font-family: monospace; text-align: center; box-sizing: border-box;">
                            </div>
                        </div>
 
                        <div style="margin-top: 20px; background: #f8fafc; border-radius: 12px; padding: 15px; display: flex; align-items: center; gap: 15px; border: 1px dashed #94a3b8;">
                            <div style="width: 40px; height: 40px; background: #e2e8f0; border-radius: 10px; display: flex; align-items: center; justify-content: center; color: #475569;">
                                <i class="fas fa-hourglass-half"></i>
                            </div>
                            <div style="flex: 1;">
                                <div style="font-size: 0.75rem; color: #64748b;">Duração da Prova</div>
                                <div style="font-size: 1.2rem; font-weight: 600; color: #1e293b;" id="duracao_calculada_edit">
                                    ${this.calcularDuracaoTexto(horarioInicio, horarioTermino)}
                                </div>
                            </div>
                        </div>
                    </div>
 
                    <!-- SEÇÃO 2: QUESTÕES (MC + DISCURSIVAS) -->
                    <div style="margin-bottom: 20px;">
                        <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 15px; gap: 10px; flex-wrap: wrap;">
                            <h3 style="display: flex; align-items: center; gap: 8px; font-size: 1rem; color: #334155; margin: 0;">
                                <i class="fas fa-list" style="color: #667eea;"></i>
                                Questões (${questoes.length})
                            </h3>
                            <div style="display: flex; gap: 8px; align-items: center; flex-wrap: wrap;">
                                <span style="background: #dcfce7; color: #166534; padding: 4px 12px; border-radius: 30px; font-size: 0.75rem; font-weight: 600;">
                                    <i class="fas fa-star"></i> Valor total: <span id="edit_valor_total">${Math.round(valorTotalInicial * 100) / 100}</span>
                                </span>
                                <span style="background: #e2e8f0; padding: 4px 12px; border-radius: 30px; font-size: 0.75rem; color: #475569;">
                                    <i class="fas fa-pencil-alt"></i> Edite as questões abaixo
                                </span>
                            </div>
                        </div>
 
                        <div style="display: flex; flex-direction: column; gap: 15px;">
                            ${questoes.map((q, idx) => {
                                const isDisc = q.tipo === 'discursiva';
                                const valorQ = getValor(q);
 
                                // ============ DISCURSIVA ============
                                if (isDisc) {
                                    return `
                                        <div class="questao-edit-disc" data-index="${idx}" style="background: #fffbeb; border: 1px solid #fde68a; border-radius: 12px; overflow: hidden; box-shadow: 0 2px 4px rgba(0,0,0,0.02);">
                                            <div style="background: linear-gradient(90deg, #fef3c7, #fde68a); padding: 12px 15px; border-bottom: 1px solid #fde68a; display: flex; justify-content: space-between; align-items: center;">
                                                <div style="display: flex; align-items: center; gap: 10px;">
                                                    <span style="background: #f59e0b; color: white; width: 28px; height: 28px; display: flex; align-items: center; justify-content: center; border-radius: 8px; font-weight: 600; font-size: 0.85rem;">
                                                        ${idx + 1}
                                                    </span>
                                                    <span style="font-weight: 600; color: #92400e;">
                                                        <i class="fas fa-pen-fancy"></i> Discursiva
                                                    </span>
                                                </div>
                                            </div>
 
                                            <div style="padding: 15px;">
                                                <div style="margin-bottom: 15px;">
                                                    <label style="display: block; font-size: 0.8rem; color: #64748b; margin-bottom: 5px;">
                                                        <i class="fas fa-question-circle"></i> Pergunta
                                                    </label>
                                                    <div id="edit_disc_pergunta_${idx}" contenteditable="true"
                                                        style="width: 100%; min-height: 60px; max-height: 420px; overflow-y: auto; padding: 10px 12px; border: 2px solid #e2e8f0; border-radius: 8px; font-size: 0.9rem; line-height: 1.4; box-sizing: border-box; background: white; outline: none;">${renderQuestaoHtmlAdmin(q.pergunta || '')}</div>
                                                </div>
 
                                                <div style="display: grid; grid-template-columns: 1fr 1fr 1fr; gap: 15px; margin-bottom: 15px;">
                                                    <div>
                                                        <label style="display: block; font-size: 0.8rem; color: #64748b; margin-bottom: 5px;">
                                                            <i class="fas fa-star"></i> Valor/Peso da questão
                                                        </label>
                                                        <input type="number" id="edit_valor_${idx}" data-valor-questao="1"
                                                            min="0.1" max="100" step="0.1" value="${valorQ}"
                                                            oninput="${onInputValor}"
                                                            style="width: 100%; padding: 10px 12px; border: 2px solid #e2e8f0; border-radius: 8px; font-size: 0.9rem; font-weight: 600; box-sizing: border-box;">
                                                        <small style="color: #6b7280; font-size: 0.72rem;">Também é a pontuação máxima da correção.</small>
                                                    </div>
                                                    <div>
                                                        <label style="display: block; font-size: 0.8rem; color: #64748b; margin-bottom: 5px;">
                                                            <i class="fas fa-align-left"></i> Linhas p/ resposta
                                                        </label>
                                                        <input type="number" id="edit_disc_linhas_${idx}"
                                                            min="3" max="30" value="${q.linhasResposta || 8}"
                                                            style="width: 100%; padding: 10px 12px; border: 2px solid #e2e8f0; border-radius: 8px; font-size: 0.9rem; box-sizing: border-box;">
                                                    </div>
                                                    <div>
                                                        <label style="display: block; font-size: 0.8rem; color: #64748b; margin-bottom: 5px;">
                                                            <i class="fas fa-chart-line"></i> Dificuldade
                                                        </label>
                                                        ${selectDificuldade(idx, q.dificuldade)}
                                                    </div>
                                                </div>
 
                                                <div style="margin-bottom: 15px;">
                                                    <label style="display: block; font-size: 0.8rem; color: #64748b; margin-bottom: 5px;">
                                                        <i class="fas fa-check-double"></i> Resposta esperada (gabarito)
                                                    </label>
                                                    <textarea id="edit_disc_resposta_${idx}" rows="3"
                                                        style="width: 100%; padding: 10px 12px; border: 2px solid #e2e8f0; border-radius: 8px; font-size: 0.85rem; resize: vertical; box-sizing: border-box; background: #fefce8;">${esc(q.respostaEsperada || '')}</textarea>
                                                </div>
 
                                                <div style="margin-bottom: 15px;">
                                                    <label style="display: block; font-size: 0.8rem; color: #64748b; margin-bottom: 5px;">
                                                        <i class="fas fa-tags"></i> Palavras-chave (separadas por vírgula)
                                                    </label>
                                                    <input type="text" id="edit_disc_chaves_${idx}"
                                                        value="${escAttr((q.palavrasChave || []).join(', '))}"
                                                        placeholder="Ex: fotossíntese, clorofila, luz solar"
                                                        style="width: 100%; padding: 10px 12px; border: 2px solid #e2e8f0; border-radius: 8px; font-size: 0.85rem; box-sizing: border-box;">
                                                </div>
 
                                                <div>
                                                    <label style="display: block; font-size: 0.8rem; color: #64748b; margin-bottom: 5px;">
                                                        <i class="fas fa-lightbulb"></i> Explicação (opcional)
                                                    </label>
                                                    <textarea id="edit_disc_explicacao_${idx}" rows="2"
                                                        style="width: 100%; padding: 10px 12px; border: 2px solid #e2e8f0; border-radius: 8px; font-size: 0.85rem; resize: vertical; box-sizing: border-box; background: #faf9fe;">${esc(q.explicacao || '')}</textarea>
                                                </div>
                                            </div>
                                        </div>
                                    `;
                                }
 
                                // ============ MÚLTIPLA ESCOLHA ============
                                const opcoes = q.opcoes || ['', '', '', '', ''];
                                return `
                                    <div class="questao-edit-mc" data-index="${idx}" style="background: white; border: 1px solid #e2e8f0; border-radius: 12px; overflow: hidden; box-shadow: 0 2px 4px rgba(0,0,0,0.02);">
                                        <div style="background: linear-gradient(90deg, #f8fafc, #f1f5f9); padding: 12px 15px; border-bottom: 1px solid #e2e8f0; display: flex; justify-content: space-between; align-items: center;">
                                            <div style="display: flex; align-items: center; gap: 10px;">
                                                <span style="background: #667eea; color: white; width: 28px; height: 28px; display: flex; align-items: center; justify-content: center; border-radius: 8px; font-weight: 600; font-size: 0.85rem;">
                                                    ${idx + 1}
                                                </span>
                                                <span style="font-weight: 600; color: #1e293b;">
                                                    <i class="fas fa-list-ul"></i> Múltipla escolha
                                                </span>
                                            </div>
                                        </div>
 
                                        <div style="padding: 15px;">
                                            <div style="margin-bottom: 15px;">
                                                <label style="display: block; font-size: 0.8rem; color: #64748b; margin-bottom: 5px;">
                                                    <i class="fas fa-question-circle"></i> Pergunta
                                                </label>
                                                <div id="edit_pergunta_${idx}" contenteditable="true"
                                                    style="width: 100%; min-height: 48px; max-height: 420px; overflow-y: auto; padding: 10px 12px; border: 2px solid #e2e8f0; border-radius: 8px; font-size: 0.9rem; line-height: 1.4; box-sizing: border-box; background: white; outline: none;">${renderQuestaoHtmlAdmin(q.pergunta || '')}</div>
                                            </div>
 
                                            <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 15px; margin-bottom: 15px;">
                                                <div>
                                                    <label style="display: block; font-size: 0.8rem; color: #64748b; margin-bottom: 5px;">
                                                        <i class="fas fa-star"></i> Valor/Peso da questão
                                                    </label>
                                                    <input type="number" id="edit_valor_${idx}" data-valor-questao="1"
                                                        min="0.1" max="100" step="0.1" value="${valorQ}"
                                                        oninput="${onInputValor}"
                                                        style="width: 100%; padding: 10px 12px; border: 2px solid #e2e8f0; border-radius: 8px; font-size: 0.9rem; font-weight: 600; box-sizing: border-box;">
                                                    <small style="color: #6b7280; font-size: 0.72rem;">A nota final é proporcional à soma dos valores.</small>
                                                </div>
                                                <div>
                                                    <label style="display: block; font-size: 0.8rem; color: #64748b; margin-bottom: 5px;">
                                                        <i class="fas fa-chart-line"></i> Dificuldade
                                                    </label>
                                                    ${selectDificuldade(idx, q.dificuldade)}
                                                </div>
                                            </div>
 
                                            <div style="margin-bottom: 15px;">
                                                <label style="display: block; font-size: 0.8rem; color: #64748b; margin-bottom: 8px;">
                                                    <i class="fas fa-list-ul"></i> Alternativas
                                                </label>
                                                <div style="display: flex; flex-direction: column; gap: 8px;">
                                                    ${opcoes.map((opcao, optIdx) => {
                                                        const letra = String.fromCharCode(65 + optIdx);
                                                        const isCorreta = optIdx === q.respostaCorreta;
                                                        return `
                                                        <div style="display: flex; gap: 10px; align-items: center; background: ${isCorreta ? '#f0f9ff' : '#f8fafc'}; padding: 8px; border-radius: 8px; border: 2px solid ${isCorreta ? '#667eea' : 'transparent'};">
                                                            <span style="font-weight: 600; min-width: 30px; color: ${isCorreta ? '#667eea' : '#64748b'};">${letra})</span>
                                                            <input type="text" id="edit_opcao_${idx}_${optIdx}" value="${escAttr(opcao)}"
                                                                style="flex: 1; padding: 8px 10px; border: 1px solid #e2e8f0; border-radius: 6px; font-size: 0.85rem; box-sizing: border-box;">
                                                            <div style="display: flex; align-items: center; gap: 5px;">
                                                                <input type="radio" name="resposta_correta_${idx}" value="${optIdx}" ${isCorreta ? 'checked' : ''}
                                                                    onchange="admin.marcarRespostaCorreta(${idx}, ${optIdx})" style="cursor: pointer;">
                                                                <span style="font-size: 0.7rem; color: #64748b;">Correta</span>
                                                            </div>
                                                        </div>
                                                    `}).join('')}
                                                </div>
                                            </div>
 
                                            <div>
                                                <label style="display: block; font-size: 0.8rem; color: #64748b; margin-bottom: 5px;">
                                                    <i class="fas fa-lightbulb"></i> Explicação (opcional)
                                                </label>
                                                <textarea id="edit_explicacao_${idx}" rows="2"
                                                    style="width: 100%; padding: 10px 12px; border: 2px solid #e2e8f0; border-radius: 8px; font-size: 0.85rem; resize: vertical; box-sizing: border-box; background: #faf9fe;">${esc(q.explicacao || '')}</textarea>
                                            </div>
                                        </div>
                                    </div>
                                `;
                            }).join('')}
                        </div>
                    </div>
 
                    <div style="background: #f0f9ff; border-left: 4px solid #667eea; padding: 12px 15px; border-radius: 8px; margin: 20px 0; display: flex; align-items: center; gap: 10px;">
                        <i class="fas fa-info-circle" style="color: #667eea; font-size: 1.2rem;"></i>
                        <div style="font-size: 0.85rem; color: #334155;">
                            <strong>Importante:</strong> As alterações serão salvas apenas quando você clicar em "Salvar Alterações".
                        </div>
                    </div>
                </div>
            `;
 
            document.getElementById('modalBody').innerHTML = modalHtml;
            document.getElementById('modalTitle').innerHTML = '<i class="fas fa-edit"></i> Editor de Prova';
 
            this.configurarModal({ saveText: '💾 Salvar Alterações', onSave: () => this.salvarEdicaoProva(provaId, questoes.length) });
 
            setTimeout(() => {
                const inicioInput = document.getElementById('edit_horario_inicio');
                const terminoInput = document.getElementById('edit_horario_termino');
                if (inicioInput && terminoInput) {
                    inicioInput.addEventListener('change', () => this.atualizarDuracaoEdit());
                    terminoInput.addEventListener('change', () => this.atualizarDuracaoEdit());
                }
            }, 500);
 
            this.openModal();
 
        } catch (error) {
            console.error('❌ Erro ao editar prova:', error);
            this.showToast('❌ ' + error.message, 'error');
        }
    },

    // ============ CALCULAR DURAÇÃO TEXTO ============
    calcularDuracaoTexto(inicio, termino) {
        if (!inicio || !termino) return 'Horários não definidos';
        
        const [h1, m1] = inicio.split(':').map(Number);
        const [h2, m2] = termino.split(':').map(Number);
        
        const totalMinutos = (h2 * 60 + m2) - (h1 * 60 + m1);
        
        if (totalMinutos <= 0) {
            return '<span style="color: #dc3545;">Horário inválido</span>';
        }
        
        const horas = Math.floor(totalMinutos / 60);
        const minutos = totalMinutos % 60;
        
        let duracaoTexto = '';
        if (horas > 0) duracaoTexto += `${horas}h`;
        if (minutos > 0) {
            if (horas > 0) duracaoTexto += ' ';
            duracaoTexto += `${minutos}min`;
        }
        
        return duracaoTexto;
    },

    // ============ ATUALIZAR DURAÇÃO NO EDIT ============
    atualizarDuracaoEdit() {
        const inicio = document.getElementById('edit_horario_inicio')?.value;
        const termino = document.getElementById('edit_horario_termino')?.value;
        
        if (!inicio || !termino) return;
        
        const duracaoElement = document.getElementById('duracao_calculada_edit');
        if (!duracaoElement) return;
        
        duracaoElement.innerHTML = this.calcularDuracaoTexto(inicio, termino);
    },

    // ============ MARCAR RESPOSTA CORRETA ============
    marcarRespostaCorreta(questaoIndex, opcaoIndex) {
        // Esta função será chamada pelos radio buttons
        console.log(`✅ Questão ${questaoIndex} - Resposta correta: ${opcaoIndex}`);
    },

    // ============ SALVAR EDIÇÃO DA PROVA (COM DISCURSIVAS, STATUS E VALOR/PESO) ============
    async salvarEdicaoProva(provaId, totalQuestoes) {
        try {
            this.showToast('💾 Salvando alterações...', 'info');
 
            // Coletar dados básicos
            const titulo = document.getElementById('edit_titulo')?.value;
            const conteudo = document.getElementById('edit_conteudo')?.value;
            const dataLimiteStr = document.getElementById('edit_dataLimite')?.value;
            const horarioInicio = document.getElementById('edit_horario_inicio')?.value;
            const horarioTermino = document.getElementById('edit_horario_termino')?.value;
            const duracaoMinutos = parseInt(document.getElementById('edit_duracao')?.value) || 60;
 
            // Status selecionado
            const selectStatus = document.getElementById('edit_status_prova') || document.getElementById('edit-status');
            const statusSelecionado = selectStatus ? selectStatus.value : 'rascunho';
 
            // Data limite no formato ISO sem timezone (America/Sao_Paulo)
            let dataLimiteComHorario = null;
            if (dataLimiteStr && horarioTermino) {
                dataLimiteComHorario = `${dataLimiteStr}T${horarioTermino}:00`;
                console.log('📅 Data limite (São Paulo):', dataLimiteComHorario);
            } else if (dataLimiteStr) {
                dataLimiteComHorario = `${dataLimiteStr}T23:59:59`;
            }
 
            // 🆕 Questões originais guardadas em memória pelo editarProva()
            // (têm id, tags, imagens, temLatex... que não aparecem no formulário)
            const questoesOriginais = Array.isArray(this._questoesEdicaoOriginais)
                ? this._questoesEdicaoOriginais
                : [];
 
            const dados = {
                titulo,
                conteudo,
                dataLimite: dataLimiteComHorario,
                horarioInicio,
                horarioTermino,
                duracaoMinutos,
                questoes: [],
                timezone: 'America/Sao_Paulo',
                usarHorarioLocal: true,
                publicada: (statusSelecionado === 'publicada'),
                cancelada: (statusSelecionado === 'cancelada')
            };
 
            // ============ COLETA DE QUESTÕES (MC + DISCURSIVAS) ============
            for (let i = 0; i < totalQuestoes; i++) {
                const original = questoesOriginais[i] || {};
                const isDisc = original.tipo === 'discursiva'
                    || !!document.getElementById(`edit_disc_pergunta_${i}`);
 
                // 🆕 VALOR/PESO — igual ao editor-questoes.js (> 0 e <= 100)
                const valor = parseFloat(document.getElementById(`edit_valor_${i}`)?.value);
                if (isNaN(valor) || valor <= 0 || valor > 100) {
                    this.showToast(`❌ Questão ${i + 1}: valor/peso inválido (use entre 0,1 e 100).`, 'error');
                    return;
                }
 
                // 🆕 Campos que não aparecem no formulário, mas precisam ser preservados
                // (o GET devolve "id"; o PUT usa "_id" para manter o vínculo com as correções)
                const idOriginal = original._id || original.id;
                const preservados = {
                    tags: Array.isArray(original.tags) ? original.tags : [],
                    imagens: Array.isArray(original.imagens) ? original.imagens : [],
                    temLatex: !!original.temLatex
                };
                if (idOriginal && !String(idOriginal).startsWith('temp-')) {
                    preservados._id = idOriginal;
                }
 
                const dificuldade = document.getElementById(`edit_dificuldade_${i}`)?.value
                    || original.dificuldade
                    || 'media';
 
                // ---------- DISCURSIVA ----------
                if (isDisc) {
                    const pergunta = lerCampoRicoAdmin(document.getElementById(`edit_disc_pergunta_${i}`));
                    let linhasResposta = parseInt(
                        document.getElementById(`edit_disc_linhas_${i}`)?.value
                    );
                    if (isNaN(linhasResposta)) linhasResposta = 8;
                    linhasResposta = Math.max(3, Math.min(30, linhasResposta));
 
                    const respostaEsperada = document.getElementById(`edit_disc_resposta_${i}`)?.value || '';
                    const chavesRaw = document.getElementById(`edit_disc_chaves_${i}`)?.value || '';
                    const palavrasChave = chavesRaw
                        .split(',')
                        .map(s => s.trim())
                        .filter(Boolean);
                    const explicacao = document.getElementById(`edit_disc_explicacao_${i}`)?.value || '';
 
                    dados.questoes.push({
                        ...preservados,
                        tipo: 'discursiva',
                        pergunta,
                        respostaEsperada,
                        palavrasChave,
                        valor,
                        pontuacaoMaxima: valor, // mesma regra do professor: pontuação máxima = valor
                        linhasResposta,
                        explicacao,
                        dificuldade
                    });
                    continue;
                }
 
                // ---------- MÚLTIPLA ESCOLHA ----------
                const pergunta = lerCampoRicoAdmin(document.getElementById(`edit_pergunta_${i}`));
                const explicacao = document.getElementById(`edit_explicacao_${i}`)?.value || '';
 
                let respostaCorretaOriginal = 0;
                const radios = document.getElementsByName(`resposta_correta_${i}`);
                for (const r of radios) {
                    if (r.checked) {
                        respostaCorretaOriginal = parseInt(r.value);
                        break;
                    }
                }
 
                // 🆕 Ao descartar alternativas vazias, o índice da correta precisa acompanhar
                const opcoes = [];
                let respostaCorreta = -1;
                for (let j = 0; j < 5; j++) {
                    const el = document.getElementById(`edit_opcao_${i}_${j}`);
                    if (!el) continue;
                    const texto = (el.value || '').trim();
                    if (!texto) continue;
                    if (j === respostaCorretaOriginal) respostaCorreta = opcoes.length;
                    opcoes.push(texto);
                }
 
                if (opcoes.length < 2) {
                    this.showToast(`❌ Questão ${i + 1}: precisa de pelo menos 2 alternativas preenchidas.`, 'error');
                    return;
                }
                if (respostaCorreta === -1) {
                    this.showToast(`❌ Questão ${i + 1}: a alternativa marcada como correta está vazia.`, 'error');
                    return;
                }
 
                dados.questoes.push({
                    ...preservados,
                    tipo: 'multipla_escolha',
                    pergunta,
                    opcoes,
                    respostaCorreta,
                    valor,
                    explicacao,
                    dificuldade
                });
            }
 
            // Recalcula flags de discursiva
            const totalDiscursivas = dados.questoes.filter(q => q.tipo === 'discursiva').length;
            dados.temDiscursivas = totalDiscursivas > 0;
            dados.quantidadeQuestoes = dados.questoes.length;
 
            console.log('📤 Enviando dados (com status e valores):', {
                titulo: dados.titulo,
                status: statusSelecionado,
                publicada: dados.publicada,
                cancelada: dados.cancelada,
                dataLimite: dados.dataLimite,
                totalQuestoes: dados.questoes.length,
                totalDiscursivas,
                valores: dados.questoes.map(q => q.valor).join(', ')
            });
 
            // URL CORRETA: /api/provas/:id
            const apiBaseProvas = (this.apiBase || '/api').replace(/\/admin\/?$/, '');
 
            const response = await fetch(`${apiBaseProvas}/provas/${provaId}`, {
                method: 'PUT',
                headers: {
                    'Authorization': `Bearer ${localStorage.getItem('auth_token')}`,
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify(dados)
            });
 
            // Validação de content-type antes de .json()
            const contentType = response.headers.get('content-type') || '';
            if (!contentType.includes('application/json')) {
                const text = await response.text();
                console.error('❌ Resposta não é JSON:', text.substring(0, 200));
                throw new Error(`Servidor respondeu ${response.status} (${contentType || 'sem content-type'})`);
            }
 
            const data = await response.json();
 
            if (!response.ok || !data.success) {
                throw new Error(data.error || `Erro HTTP ${response.status}`);
            }
 
            this._questoesEdicaoOriginais = null;
 
            this.showToast('✅ Prova atualizada com sucesso!', 'success');
            this.closeModal();
 
            // Recarrega a lista
            await this.loadProvas(true);
 
        } catch (error) {
            console.error('❌ Erro ao salvar prova:', error);
            this.showToast('❌ ' + error.message, 'error');
        }
    },

    // ============ FORMATAR HORÁRIO PARA EXIBIÇÃO (SEM UTC) ============
    formatarHorarioParaEdicao(prova) {
        let horarioInicio = '08:00';
        let horarioTermino = '09:30';
        
        // Se a prova tiver horários definidos
        if (prova.horarioInicio) {
            // Se veio como ISO string, extrair apenas a parte da hora (ignorar UTC)
            if (typeof prova.horarioInicio === 'string' && prova.horarioInicio.includes('T')) {
                // Pegar apenas HH:MM da string ISO (ignorar timezone)
                const match = prova.horarioInicio.match(/T(\d{2}:\d{2})/);
                if (match) {
                    horarioInicio = match[1];
                }
            } else {
                horarioInicio = prova.horarioInicio;
            }
        }
        
        if (prova.horarioTermino) {
            if (typeof prova.horarioTermino === 'string' && prova.horarioTermino.includes('T')) {
                const match = prova.horarioTermino.match(/T(\d{2}:\d{2})/);
                if (match) {
                    horarioTermino = match[1];
                }
            } else {
                horarioTermino = prova.horarioTermino;
            }
        } else if (prova.duracaoMinutos && horarioInicio) {
            // Calcular horário de término baseado na duração
            const [h, m] = horarioInicio.split(':').map(Number);
            const totalMinutos = h * 60 + m + prova.duracaoMinutos;
            const horas = Math.floor(totalMinutos / 60);
            const minutos = totalMinutos % 60;
            horarioTermino = `${horas.toString().padStart(2, '0')}:${minutos.toString().padStart(2, '0')}`;
        }
        
        return { horarioInicio, horarioTermino };
    },

    async excluirProva(provaId) {
        const prova = this.provas.find(p => p.id === provaId);
        if (!prova) return;

        const confirmar = await this.confirmar(
            `Excluir prova ${prova.titulo}?`,
            `Esta ação não pode ser desfeita. Todos os resultados associados também serão excluídos.`
        );

        if (!confirmar) return;

        try {
            this.showToast('Excluindo prova...', 'info');

            const response = await fetch(`/api/professor/provas/${provaId}`, {
                method: 'DELETE',
                headers: { 'Authorization': `Bearer ${localStorage.getItem('auth_token')}` }
            });

            const data = await response.json();

            if (data.success) {
                this.showToast('Prova excluída com sucesso!', 'success');
                this.loadProvas();
                this.carregarDadosReais();
            } else {
                throw new Error(data.error || 'Erro ao excluir prova');
            }

        } catch (error) {
            console.error('Erro ao excluir prova:', error);
            this.showToast('Erro: ' + error.message, 'error');
        }
    }
    };

    // ========== ANEXAR AO ADMIN ==========
    (function anexarAoAdmin() {
        function tentarAnexar() {
            if (typeof window.admin !== 'undefined' && window.admin !== null) {
                Object.assign(window.admin, ProvasadminModule);
                console.log('✅ BackupAdmin anexado ao admin. loadBackups:', typeof window.admin.loadBackups);
                return true;
            }
            return false;
        }
        if (tentarAnexar()) return;
        let tentativas = 0;
        const interval = setInterval(() => {
            tentativas++;
            if (tentarAnexar() || tentativas > 20) clearInterval(interval);
        }, 100);
    })();
})();