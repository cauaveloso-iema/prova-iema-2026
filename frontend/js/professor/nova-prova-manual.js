// frontend/js/professor/nova-prova-manual.js
// Aba "Montar manualmente" dentro de Nova Prova (sem IA).
// Carregar DEPOIS de nova-prova.js.

(function () {
    const MAX_QUESTOES = 50;
    const $ = id => document.getElementById(id);

    let questoes = [];
    let enviando = false;
    let displayPreviewIA = 'none';

    window.modoCriacaoProva = 'ia';

    // ---------- regras por tipo de prova ----------
    const tipoProva = () => $('tipoProva').value;
    const totalAlternativas = () => (tipoProva() === 'adaptada' ? 3 : 5);
    const letra = i => String.fromCharCode(65 + i);

    function novaQuestao(tipo) {
        return {
            tipo, // 'objetiva' | 'discursiva'
            contexto: '', pergunta: '', explicacao: '',
            opcoes: ['', '', '', '', ''], respostaCorreta: null,
            respostaEsperada: '', palavrasChave: '', linhasResposta: 8, pontuacaoMaxima: 10
        };
    }

    // ---------- rascunho local (não perder o que foi digitado) ----------
    function chaveRascunho() {
        let u = {};
        try { u = JSON.parse(localStorage.getItem('user_data') || '{}'); } catch (e) { /* ignora */ }
        return `prova_manual_rascunho_${u.id || u._id || u.email || 'professor'}`;
    }
    function guardarRascunho() {
        try {
            if (questoes.length) localStorage.setItem(chaveRascunho(), JSON.stringify(questoes));
            else localStorage.removeItem(chaveRascunho());
        } catch (e) { console.warn('Não foi possível guardar o rascunho local:', e); }
    }
    function recuperarRascunho() {
        try {
            const salvo = JSON.parse(localStorage.getItem(chaveRascunho()) || '[]');
            if (Array.isArray(salvo)) questoes = salvo.map(q => ({ ...novaQuestao(q.tipo), ...q }));
        } catch (e) { questoes = []; }
    }

    // ---------- editor ----------
    function el(tag, attrs = {}, ...filhos) {
        const node = document.createElement(tag);
        Object.entries(attrs).forEach(([k, v]) => {
            if (k === 'style') node.style.cssText = v;
            else if (k.startsWith('on')) node.addEventListener(k.slice(2), v);
            else node[k] = v;
        });
        node.append(...filhos.filter(Boolean));
        return node;
    }

    function campo(rotulo, q, chave, { linhas, numero, placeholder } = {}) {
        const input = el(linhas ? 'textarea' : 'input', {
            className: 'form-control',
            placeholder: placeholder || '',
            oninput: e => { q[chave] = e.target.value; guardarRascunho(); esconderPreview(); }
        });
        if (linhas) input.rows = linhas;
        else input.type = numero ? 'number' : 'text';
        if (numero) input.min = 1;
        input.value = q[chave];
        return el('div', { className: 'form-group' },
            el('label', { className: 'form-label', textContent: rotulo }), input);
    }

    function botao(icone, titulo, acao, desabilitado) {
        return el('button', {
            type: 'button', title: titulo, ariaLabel: titulo, disabled: !!desabilitado, onclick: acao,
            style: 'border:1px solid #d1d5db; background:white; border-radius:6px; width:34px; height:34px; cursor:pointer;'
        }, el('i', { className: `fas fa-${icone}` }));
    }

    function mover(i, passo) {
        const [q] = questoes.splice(i, 1);
        questoes.splice(i + passo, 0, q);
        atualizar();
    }

    async function remover(i) {
        if (!await confirm(`Excluir a questão ${i + 1}?`)) return;
        questoes.splice(i, 1);
        atualizar();
    }

    function cartao(q, i) {
        const discursiva = q.tipo === 'discursiva';
        const card = el('div', {
            className: 'questao-manual',
            style: `margin-bottom:20px; padding:18px; border-radius:10px; background:${discursiva ? '#fffbeb' : '#f9fafb'}; border-left:4px solid ${discursiva ? '#f59e0b' : '#10b981'};`
        });

        card.append(el('div', { style: 'display:flex; align-items:center; gap:8px; margin-bottom:12px;' },
            el('strong', { textContent: `Questão ${i + 1} • ${discursiva ? 'Discursiva' : 'Múltipla escolha'}`, style: 'flex:1;' }),
            botao('arrow-up', 'Subir', () => mover(i, -1), i === 0),
            botao('arrow-down', 'Descer', () => mover(i, 1), i === questoes.length - 1),
            botao('copy', 'Duplicar', () => {
                if (questoes.length >= MAX_QUESTOES) return;
                questoes.splice(i + 1, 0, JSON.parse(JSON.stringify(q)));
                atualizar();
            }),
            botao('trash', 'Excluir', () => remover(i))
        ));

        if (tipoProva() === 'enem') card.append(campo('Texto base', q, 'contexto', { linhas: 4 }));
        card.append(campo('Enunciado', q, 'pergunta', { linhas: 3 }));

        if (discursiva) {
            card.append(
                campo('Resposta esperada', q, 'respostaEsperada', { linhas: 3 }),
                campo('Palavras-chave (separadas por vírgula, opcional)', q, 'palavrasChave'),
                el('div', { style: 'display:flex; gap:12px; flex-wrap:wrap;' },
                    campo('Linhas para resposta', q, 'linhasResposta', { numero: true }),
                    campo('Pontuação máxima', q, 'pontuacaoMaxima', { numero: true })),
                campo('Critérios de correção (opcional)', q, 'explicacao', { linhas: 2 })
            );
        } else {
            card.append(el('div', { className: 'form-label', textContent: 'Alternativas (marque a correta)' }));
            for (let a = 0; a < totalAlternativas(); a++) {
                const radio = el('input', {
                    type: 'radio', name: `correta-manual-${i}`, checked: q.respostaCorreta === a,
                    ariaLabel: `Alternativa ${letra(a)} é a correta`,
                    onchange: () => { q.respostaCorreta = a; guardarRascunho(); esconderPreview(); }
                });
                const texto = el('input', {
                    type: 'text', className: 'form-control', placeholder: `Alternativa ${letra(a)}`,
                    style: 'flex:1;',
                    oninput: e => { q.opcoes[a] = e.target.value; guardarRascunho(); esconderPreview(); }
                });
                texto.value = q.opcoes[a] || '';
                card.append(el('div', { style: 'display:flex; align-items:center; gap:10px; margin-bottom:8px;' },
                    radio, el('strong', { textContent: letra(a) }), texto));
            }
            card.append(campo('Explicação (opcional)', q, 'explicacao', { linhas: 2 }));
        }
        return card;
    }

    function renderizar() {
        const lista = $('listaQuestoesManuais');
        lista.replaceChildren(...questoes.map(cartao));
        if (!questoes.length) {
            lista.append(el('p', {
                textContent: 'Nenhuma questão ainda. Use os botões abaixo para adicionar.',
                style: 'text-align:center; color:#6b7280; padding:20px;'
            }));
        }
        const disc = questoes.filter(q => q.tipo === 'discursiva').length;
        $('resumoQuestoesManuais').textContent =
            `${questoes.length} questão(ões): ${questoes.length - disc} objetiva(s), ${disc} discursiva(s)`;
        // ENEM não tem discursivas (mesma regra da geração com IA)
        $('btnAddDiscursiva').style.display = tipoProva() === 'enem' ? 'none' : '';
    }

    function atualizar() {
        guardarRascunho();
        esconderPreview();
        renderizar();
    }

    function adicionar(tipo) {
        if (questoes.length >= MAX_QUESTOES) {
            mostrarAlerta('mostrarAlertaGeralProva', `⚠️ Limite de ${MAX_QUESTOES} questões`, 'info');
            return;
        }
        questoes.push(novaQuestao(tipo));
        atualizar();
        $('listaQuestoesManuais').lastElementChild.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }

    // ---------- validação e montagem ----------
    function validar() {
        if (!questoes.length) return 'Adicione pelo menos uma questão';
        for (let i = 0; i < questoes.length; i++) {
            const q = questoes[i];
            const n = `Questão ${i + 1}:`;
            if (!q.pergunta.trim()) return `${n} escreva o enunciado`;
            if (q.tipo === 'discursiva') {
                if (tipoProva() === 'enem') return `${n} o formato ENEM não aceita discursiva`;
                if (!q.respostaEsperada.trim()) return `${n} escreva a resposta esperada`;
            } else {
                if (tipoProva() === 'enem' && !q.contexto.trim()) return `${n} escreva o texto base`;
                if (q.opcoes.slice(0, totalAlternativas()).some(o => !o.trim())) return `${n} preencha as ${totalAlternativas()} alternativas`;
                if (q.respostaCorreta === null || q.respostaCorreta >= totalAlternativas()) return `${n} marque a alternativa correta`;
            }
        }
        return null;
    }

    function montarQuestoes() {
        return questoes.map(q => q.tipo === 'discursiva'
            ? {
                tipo: 'discursiva',
                pergunta: q.pergunta.trim(),
                respostaEsperada: q.respostaEsperada.trim(),
                palavrasChave: q.palavrasChave.split(',').map(p => p.trim()).filter(Boolean),
                linhasResposta: parseInt(q.linhasResposta, 10) || 8,
                pontuacaoMaxima: Number(q.pontuacaoMaxima) || 10,
                explicacao: q.explicacao.trim()
            }
            : {
                tipo: tipoProva() === 'enem' ? 'enem' : 'multipla_escolha',
                contexto: tipoProva() === 'enem' ? q.contexto.trim() : '',
                pergunta: q.pergunta.trim(),
                opcoes: q.opcoes.slice(0, totalAlternativas()).map(o => o.trim()),
                respostaCorreta: q.respostaCorreta,
                explicacao: q.explicacao.trim()
            });
    }

    // ---------- pré-visualização ----------
    function escapar(v) {
        if (typeof v === 'string') return v.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
        if (Array.isArray(v)) return v.map(escapar);
        if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, escapar(x)]));
        return v;
    }
    function esconderPreview() {
        $('previewManual').style.display = 'none';
    }
    function preVisualizar() {
        const erro = validar();
        if (erro) return avisar(`⚠️ ${erro}`, 'info');
        $('previewManual').innerHTML = montarHTMLQuestoes(escapar(montarQuestoes()));
        $('previewManual').style.display = 'block';
        $('previewManual').scrollIntoView({ behavior: 'smooth' });
    }

    function avisar(mensagem, tipo) {
        mostrarAlerta('mostrarAlertaGeralProva', mensagem, tipo);
        $('mostrarAlertaGeralProva').scrollIntoView({ behavior: 'smooth', block: 'center' });
    }

    // ---------- salvar / publicar ----------
    async function enviar(publicar) {
        if (enviando) return;

        const titulo = $('tituloProva').value.trim();
        const periodo = $('periodoProva').value;
        const marcadas = Array.from(document.querySelectorAll('input[name="turmasSelecionadas"]:checked'))
            .map(cb => cb.value).filter(Boolean);
        const turmasIds = marcadas.filter(id =>
            turmasProfessor.some(t => t.id === id && t.totalAlunos > 0));
        const inicio = $('horarioInicio').value;
        const termino = $('horarioTermino').value;

        if (!titulo) return avisar('⚠️ Digite o título da prova', 'info');
        if (!periodo) return avisar('⚠️ Selecione o período letivo', 'info');
        if (!marcadas.length) return avisar('⚠️ Selecione pelo menos uma turma', 'info');
        if (!turmasIds.length) return avisar('⚠️ Nenhuma das turmas selecionadas tem alunos', 'info');
        if (!inicio || !termino || termino <= inicio) return avisar('⚠️ Confira os horários de início e término', 'info');
        const erro = validar();
        if (erro) return avisar(`⚠️ ${erro}`, 'info');

        let dataLimite = null;
        if ($('dataLimite').value) {
            const [ano, mes, dia] = $('dataLimite').value.split('-').map(Number);
            dataLimite = new Date(ano, mes - 1, dia, 23, 59, 59, 999).toISOString();
        }

        const lista = montarQuestoes();
        const discursivas = lista.filter(q => q.tipo === 'discursiva').length;
        const payload = {
            titulo,
            conteudo: $('temaProva').value.trim() || titulo,
            tipoProva: tipoProva(),
            periodo,
            dificuldade: $('dificuldade').value,
            dataLimite,
            horarioInicio: inicio,
            horarioTermino: termino,
            turmasIds,
            questoes: lista,
            quantidadeQuestoes: lista.length,
            ...montarComposicaoQuestoes(lista.length, discursivas)
        };
        if (tipoProva() === 'adaptada') {
            Object.assign(payload, {
                adaptada: true,
                alternativas: 3,
                formato: 'acessibilidade',
                recursosAcessibilidade: ['fonte_ampliada', 'alto_contraste', 'leitor_tela', 'tempo_adicional'],
                publicoAlvo: 'alunos_acessibilidade'
            });
        }

        enviando = true;
        const botoes = [$('btnPublicarManual'), $('btnRascunhoManual')];
        botoes.forEach(b => { b.disabled = true; });
        mostrarLoading(publicar ? 'Publicando prova...' : 'Salvando rascunho...');

        try {
            const headers = {
                'Authorization': `Bearer ${localStorage.getItem('auth_token')}`,
                'Content-Type': 'application/json'
            };
            const response = await fetch(`/api/turmas/${turmasIds[0]}/prova-manual`, {
                method: 'POST', headers, body: JSON.stringify(payload)
            });
            if (response.status === 404) throw new Error('O servidor ainda não tem a rota de prova manual. Suas questões continuam guardadas neste navegador.');

            const data = await response.json();
            if (!response.ok || !data.success) throw new Error(data.error || `HTTP ${response.status}`);

            const provas = normalizarRespostaProva(data);
            if (!provas.length) throw new Error('O servidor não retornou nenhuma prova');

            const falhas = [];
            if (publicar) {
                for (const p of provas) {
                    try {
                        const r = await fetch(`/api/professor/provas/${p.provaId}/publicar`, { method: 'POST', headers });
                        const d = await r.json();
                        if (!d.success) falhas.push(p.turmaNome);
                    } catch (e) { falhas.push(p.turmaNome); }
                }
            }

            // A prova já existe no banco: limpa o editor para não duplicar
            questoes = [];
            atualizar();
            $('formNovaProva').reset();
            aplicarModo();

            if (falhas.length) avisar(`⚠️ Prova salva, mas não publicada em: ${falhas.join(', ')}. Publique em "Minhas Provas".`, 'error');
            else avisar(`✅ ${provas.length} prova(s) ${publicar ? 'publicada(s)' : 'salva(s) como rascunho'}!`, 'success');

            if (typeof carregarProvasProfessor === 'function') carregarProvasProfessor();
        } catch (error) {
            console.error('❌ Erro na prova manual:', error);
            avisar(`❌ ${error.message}`, 'error');
        } finally {
            enviando = false;
            botoes.forEach(b => { b.disabled = false; });
            esconderLoading();
        }
    }

    // ---------- troca de aba ----------
    // Tolerante a HTML diferente do esperado: se um elemento não existir (ou um campo não
    // estiver dentro de .form-group), aquela parte é ignorada em vez de quebrar a troca de aba.
    function exibir(el, visivel, displayVisivel = '') {
        if (el) el.style.display = visivel ? displayVisivel : 'none';
    }

    // esconde/mostra o campo inteiro: contêiner (.form-group ou o pai) + o rótulo "for"
    function exibirCampo(id, visivel) {
        const campo = $(id);
        if (!campo) return;
        exibir(campo.closest('.form-group') || campo.parentElement, visivel);
        exibir(document.querySelector(`label[for="${id}"]`), visivel);
    }

    function aplicarModo() {
        const manual = window.modoCriacaoProva === 'manual';
        const form = $('formNovaProva');

        document.querySelectorAll('.modo-prova-btn').forEach(b => {
            const ativo = b.dataset.modo === window.modoCriacaoProva;
            b.setAttribute('aria-selected', ativo);
            b.style.background = ativo ? '#4f46e5' : 'white';
            b.style.color = ativo ? 'white' : '#3730a3';
        });

        exibirCampo('quantidadeQuestoes', !manual);
        exibir($('containerQuantidadeDiscursivas'), !(manual || tipoProva() === 'enem'), 'block');
        exibir($('secaoAnexos'), !manual && tipoProva() === 'enem', 'block');
        if (form) exibir(form.querySelector(':scope > .info-card'), !manual);
        exibir($('btnGerarProva'), !manual);

        const tema = $('temaProva');
        if (tema) {
            tema.required = !manual;
            const grupoTema = tema.closest('.form-group') || tema.parentElement;
            exibir(grupoTema && grupoTema.querySelector('small'), !manual, 'block');
            const rotulo = grupoTema && grupoTema.querySelector('label');
            if (rotulo && rotulo.lastChild) {
                rotulo.lastChild.textContent = manual ? ' Tema da Prova (opcional)' : ' Tema da Prova';
            }
        }

        const cabecalho = document.querySelector('#nova-prova .theme-card');
        if (cabecalho) {
            const h2 = cabecalho.querySelector('h2');
            if (h2) h2.textContent = manual ? 'Montar Prova' : 'Gerar Prova com IA';
            const sub = cabecalho.querySelector('.theme-header p');
            if (sub) sub.textContent = manual ? 'Escreva suas próprias questões' : 'Crie provas personalizadas automaticamente';
            exibir(cabecalho.querySelector('.theme-info'), !manual);
        }

        exibir($('editorManual'), manual, 'block');
        if (manual) renderizar();
    }

    function mudarModo(modo) {
        if (modo === window.modoCriacaoProva) return;
        const preview = $('previewQuestoes');
        // preserva o preview de uma prova gerada pela IA
        if (modo === 'manual') {
            if (preview) {
                displayPreviewIA = preview.style.display;
                preview.style.display = 'none';
            }
        } else if (preview) {
            preview.style.display = window.provaGerada ? displayPreviewIA : 'none';
        }
        window.modoCriacaoProva = modo;
        aplicarModo();
    }

    document.addEventListener('DOMContentLoaded', function () {
        if (!$('editorManual')) return;

        document.querySelectorAll('.modo-prova-btn').forEach(b =>
            b.addEventListener('click', () => mudarModo(b.dataset.modo)));
        $('btnAddObjetiva').addEventListener('click', () => adicionar('objetiva'));
        $('btnAddDiscursiva').addEventListener('click', () => adicionar('discursiva'));
        $('btnPreviewManual').addEventListener('click', preVisualizar);
        $('btnPublicarManual').addEventListener('click', () => enviar(true));
        $('btnRascunhoManual').addEventListener('click', () => enviar(false));

        // roda depois do onchange="mudarTipoProva()" do HTML
        $('tipoProva').addEventListener('change', () => {
            if (window.modoCriacaoProva !== 'manual') return;
            esconderPreview();
            aplicarModo();
        });

        recuperarRascunho();
    });
})();