// js/draggable.js — Gerenciador de botões flutuantes (v3)
// ---------------------------------------------------------------------------
// Controla os botões: 🎮 Controle, ♿ Acessibilidade, 🎤 Voz, 🎓 Chatbot e VLibras.
//  • Todos podem ser ARRASTADOS (mouse, toque e caneta).
//  • Os botões nunca ficam colados: há um espaço mínimo entre eles e, se um for
//    solto em cima/perto de outro, ele é empurrado para um lugar livre.
//  • A janela do chatbot abre PARA O LADO do botão (atributos data-fw-h / data-fw-v).
//  • O painel de acessibilidade abre junto do botão e também pode ser arrastado
//    pelo cabeçalho. Só uma janela (chat ou painel) fica aberta por vez.
//  • Não clona nem substitui nenhum botão: os cliques originais continuam funcionando.
// ---------------------------------------------------------------------------
(function () {
    'use strict';
    if (window.__widgetsManager) return;
    window.__widgetsManager = true;

    const CFG = {
        limiar: 6,            // px de movimento para começar a arrastar (abaixo disso é clique)
        folga: 16,            // espaço mínimo entre botões (px)
        margem: 10,           // distância mínima da borda da tela (px)
        espacamento: 36,      // espaço entre botões na pilha padrão (px)
        margemPilha: 20,      // distância da borda direita/inferior na pilha padrão (px)
        tamanhoPadrao: 56     // tamanho assumido de um botão que ainda não carregou (px)
    };

    // Ordem da pilha padrão (de baixo para cima), no canto inferior direito
    const PILHA = ['chat', 'acessibilidade', 'voz'];

    const WIDGETS = [
        { id: 'controle',       seletor: '#toggle-buttons-btn' },
        { id: 'acessibilidade', seletor: '#accessibilityToggle' },
        { id: 'voz',            seletor: '#voiceCommandToggle' },
        { id: 'chat',           seletor: '#chatbotContainer', alcaSel: '#chatbotToggle' },
        // O VLibras só entra depois que o plugin carregou e o botão está visível
        // lazy: a posição do plugin NÃO é alterada até o primeiro arrasto (evita "pular" de lugar)
        { id: 'vlibras',        seletor: '[vw-access-button]', lazy: true, exigeVisivel: true, exigePlugin: true }
    ];

    const porId = {};
    WIDGETS.forEach(w => { porId[w.id] = w; w.el = null; w.alca = null; w.movido = false; w.delta = { x: 0, y: 0 }; });

    let ultimoArrasto = { w: null, t: 0 };

    // ------------------------------------------------------------------
    // Utilitários
    // ------------------------------------------------------------------
    const vw = () => document.documentElement.clientWidth || window.innerWidth;
    const vh = () => document.documentElement.clientHeight || window.innerHeight;
    const limitar = (v, min, max) => Math.max(min, Math.min(v, Math.max(min, max)));
    const px = (v) => (v && /px$/.test(v)) ? parseFloat(v) : null;

    function setImp(el, prop, valor) { el.style.setProperty(prop, valor, 'important'); }

    function visivelNaTela(el) {
        if (!el || !el.offsetWidth) return false;
        const cs = getComputedStyle(el);
        return cs.display !== 'none' && cs.visibility !== 'hidden' && cs.opacity !== '0';
    }

    // ------------------------------------------------------------------
    // Posicionamento (left/top com !important; âncora em um dos cantos)
    // ------------------------------------------------------------------
    function colocar(w, left, top) {
        const el = w.el;
        const ew = el.offsetWidth, eh = el.offsetHeight;
        left = limitar(left, CFG.margem, vw() - ew - CFG.margem);
        top = limitar(top, CFG.margem, vh() - eh - CFG.margem);
        w.pos = { left, top };
        setImp(el, 'position', 'fixed');
        setImp(el, 'left', (left - w.delta.x) + 'px');
        setImp(el, 'top', (top - w.delta.y) + 'px');
        setImp(el, 'right', 'auto');
        setImp(el, 'bottom', 'auto');
    }

    function ancoraDe(w) {          // guarda a distância ao canto mais próximo (para o redimensionar)
        const ew = w.el.offsetWidth, eh = w.el.offsetHeight;
        const { left, top } = w.pos;
        const h = (left + ew / 2) > vw() / 2 ? 'r' : 'l';
        const v = (top + eh / 2) > vh() / 2 ? 'b' : 't';
        w.ancora = {
            h, v,
            dx: h === 'r' ? vw() - left - ew : left,
            dy: v === 'b' ? vh() - top - eh : top
        };
    }

    function aplicarAncora(w) {
        const ew = w.el.offsetWidth, eh = w.el.offsetHeight;
        if (!ew || !w.ancora) return;
        const a = w.ancora;
        colocar(w,
            a.h === 'r' ? vw() - a.dx - ew : a.dx,
            a.v === 'b' ? vh() - a.dy - eh : a.dy);
    }

    // Botões "lazy" (VLibras): só no primeiro arrasto passam a usar left/top,
    // compensando transform/posição do plugin (ex.: translateY(-50%))
    function garantirPos(w) {
        if (w.pos) return;
        const r = w.el.getBoundingClientRect();
        w.delta = { x: 0, y: 0 };
        colocar(w, r.left, r.top);
        const r2 = w.el.getBoundingClientRect();
        w.delta = { x: r2.left - r.left, y: r2.top - r.top };
        colocar(w, r.left, r.top);
        ancoraDe(w);
    }

    function alturaBase(w) {        // distância do chão para este botão na pilha padrão
        let base = CFG.margemPilha;
        for (const id of PILHA) {
            if (id === w.id) break;
            const o = porId[id];
            base += ((o && o.el && o.el.offsetHeight) || CFG.tamanhoPadrao) + CFG.espacamento;
        }
        return base;
    }

    function layoutPadrao(w) {
        if (PILHA.includes(w.id)) {
            w.ancora = { h: 'r', v: 'b', dx: CFG.margemPilha, dy: alturaBase(w) };
        }
        aplicarAncora(w);
    }

    // ------------------------------------------------------------------
    // Anti-sobreposição: empurra o botão para o espaço livre mais próximo
    // ------------------------------------------------------------------
    function retangulo(el) {
        const r = el.getBoundingClientRect();
        return { l: r.left, t: r.top, r: r.right, b: r.bottom };
    }

    function colide(a, b, folga) {
        return a.l < b.r + folga && a.r > b.l - folga && a.t < b.b + folga && a.b > b.t - folga;
    }

    function resolverColisoes(w) {
        for (let i = 0; i < 10; i++) {
            const a = retangulo(w.el);
            const outro = WIDGETS.find(o => o !== w && o.el && visivelNaTela(o.el) && colide(a, retangulo(o.el), CFG.folga));
            if (!outro) return;
            const b = retangulo(outro.el);
            const F = CFG.folga;
            const ew = a.r - a.l, eh = a.b - a.t;
            const opcoes = [
                { dx: 0, dy: (b.t - F) - a.b },       // sobe
                { dx: 0, dy: (b.b + F) - a.t },       // desce
                { dx: (b.l - F) - a.r, dy: 0 },       // esquerda
                { dx: (b.r + F) - a.l, dy: 0 }        // direita
            ].filter(o => {
                const l = a.l + o.dx, t = a.t + o.dy;
                return l >= CFG.margem && t >= CFG.margem && l + ew <= vw() - CFG.margem && t + eh <= vh() - CFG.margem;
            }).sort((x, y) => (Math.abs(x.dy) + 3 * Math.abs(x.dx)) - (Math.abs(y.dy) + 3 * Math.abs(y.dx)));
            if (!opcoes.length) return;
            colocar(w, w.pos.left + opcoes[0].dx, w.pos.top + opcoes[0].dy);
        }
    }

    // ------------------------------------------------------------------
    // Arrasto genérico (Pointer Events)
    // ------------------------------------------------------------------
    function arrastar({ alca, mover, obterPos, aoIniciar, aoFinalizar, ignorar }) {
        let ativo = false, arrastando = false, x0 = 0, y0 = 0, dx = 0, dy = 0, id = null;

        alca.style.touchAction = 'none';

        alca.addEventListener('pointerdown', (e) => {
            if (e.pointerType === 'mouse' && e.button !== 0) return;
            if (ignorar && ignorar(e)) return;
            const p = obterPos();
            ativo = true; arrastando = false; id = e.pointerId;
            try { alca.setPointerCapture(id); } catch (err) { /* ok */ }
            x0 = e.clientX; y0 = e.clientY;
            dx = e.clientX - p.left; dy = e.clientY - p.top;
        });

        alca.addEventListener('pointermove', (e) => {
            if (!ativo || e.pointerId !== id) return;
            if (!arrastando) {
                if (Math.max(Math.abs(e.clientX - x0), Math.abs(e.clientY - y0)) < CFG.limiar) return;
                arrastando = true;
                document.body.style.userSelect = 'none';
                alca.style.cursor = 'grabbing';
                if (aoIniciar) aoIniciar();
            }
            e.preventDefault();
            mover(e.clientX - dx, e.clientY - dy);
        });

        const fim = (e) => {
            if (!ativo || e.pointerId !== id) return;
            const moveu = arrastando;
            ativo = false; arrastando = false;
            alca.style.cursor = 'grab';
            document.body.style.userSelect = '';
            alca.style.cursor = 'grab';
            try { alca.releasePointerCapture(id); } catch (err) { /* ok */ }
            if (moveu && aoFinalizar) aoFinalizar();
        };
        alca.addEventListener('pointerup', fim);
        alca.addEventListener('pointercancel', fim);
        alca.style.cursor = 'grab';
    }

    // O clique que "sobra" depois de um arrasto não pode abrir/fechar nada
    window.addEventListener('click', (e) => {
        const w = ultimoArrasto.w;
        if (w && performance.now() - ultimoArrasto.t < 400 && w.el && w.el.contains(e.target)) {
            e.stopImmediatePropagation();
            e.preventDefault();
            ultimoArrasto = { w: null, t: 0 };
        }
    }, true);

    // ------------------------------------------------------------------
    // Configuração de cada botão
    // ------------------------------------------------------------------
    function lerAncoraInline(el) {
        const l = px(el.style.left), r = px(el.style.right), t = px(el.style.top), b = px(el.style.bottom);
        const h = l !== null ? { h: 'l', dx: l } : r !== null ? { h: 'r', dx: r } : null;
        const v = t !== null ? { v: 't', dy: t } : b !== null ? { v: 'b', dy: b } : null;
        return h && v ? { ...h, ...v } : null;
    }

    // O plugin do VLibras pode posicionar o botão em um elemento FILHO (o pai fica com altura 0).
    // Move-se sempre o elemento que realmente está fixo e visível na tela.
    function alvoMovel(w, el) {
        if (!w.lazy) return el;
        const candidatos = [el, ...el.querySelectorAll('*')];
        return candidatos.find(c => c.offsetWidth > 8 && c.offsetHeight > 8 && getComputedStyle(c).position === 'fixed') || null;
    }

    function configurar(w, elOriginal) {
        const el = alvoMovel(w, elOriginal);
        if (!el) return false;
        const alcaFinal = w.alcaSel ? el.querySelector(w.alcaSel) : el;
        if (!alcaFinal || !el.offsetWidth) return false;
        // espera o plugin terminar de carregar (evento do vlibras-oficial.js; se a página usa outro
        // arquivo do VLibras, aceita depois de 5 s com o botão já visível)
        if (w.exigePlugin && !window.__vlibrasPronto && performance.now() < 5000) return false;
        if (w.exigeVisivel && !visivelNaTela(el)) return false;         // o 🎮 pode estar escondendo o botão

        w.el = el;
        w.alca = alcaFinal;
        el.setAttribute('data-widget', w.id);

        if (w.id === 'chat') {
            // Alguns CSS antigos aplicam bottom/right ao botão (que é relative) e o empurram para fora do lugar
            ['top', 'left', 'right', 'bottom', 'margin'].forEach(p => setImp(alcaFinal, p, '0px'));
            w.delta = { x: alcaFinal.offsetLeft, y: alcaFinal.offsetTop };   // compensa qualquer deslocamento que restar
        }

        if (w.lazy) {
            w.pos = null;                       // mantém a posição original do plugin por enquanto
        } else if (PILHA.includes(w.id)) {
            layoutPadrao(w);
        } else {
            // Mantém a posição atual do botão (ex.: 🎮 em left:110px / bottom:620px)
            const ancoraCss = lerAncoraInline(el);
            const r = el.getBoundingClientRect();
            w.ancora = ancoraCss || null;
            colocar(w, r.left, r.top);
            if (ancoraCss) aplicarAncora(w); else ancoraDe(w);
        }
        w.ancoraInicial = w.ancora ? { ...w.ancora } : null;

        arrastar({
            alca: alcaFinal,
            obterPos: () => { if (w.lazy) garantirPos(w); return w.pos; },
            mover: (l, t) => colocar(w, l, t),
            aoIniciar: () => {
                w.movido = true;
                w.guardado = ['transition', 'z-index'].map(p => [p, el.style.getPropertyValue(p), el.style.getPropertyPriority(p)]);
                setImp(el, 'transition', 'none');
                setImp(el, 'z-index', '100000');
            },
            aoFinalizar: () => {
                (w.guardado || []).forEach(([p, v, prio]) => { if (v) el.style.setProperty(p, v, prio); else el.style.removeProperty(p); });
                resolverColisoes(w);
                ancoraDe(w);
                ultimoArrasto = { w, t: performance.now() };
                if (w.id === 'chat') orientarChat();
                if (w.id === 'acessibilidade') reposicionarPainelSeAberto();
            }
        });

        if (w.id === 'chat') orientarChat();
        if (w.id === 'acessibilidade') observarPainel();
        return true;
    }

    function configurarPendentes() {
        WIDGETS.forEach(w => {
            if (w.configurado) return;
            const el = document.querySelector(w.seletor);
            if (el && configurar(w, el)) w.configurado = true;
        });
        observarPainel();
    }

    // ------------------------------------------------------------------
    // Chatbot: a janela abre para o lado do botão
    // ------------------------------------------------------------------
    function orientarChat() {
        const w = porId.chat;
        if (!w.el || !w.pos) return;
        const cx = w.pos.left + w.el.offsetWidth / 2;
        const cy = w.pos.top + w.el.offsetHeight / 2;
        w.el.setAttribute('data-fw-h', cx > vw() / 2 ? 'r' : 'l');
        w.el.setAttribute('data-fw-v', cy > vh() / 2 ? 'b' : 't');
    }

    window.addEventListener('widgets:abriu', (e) => {
        if (e.detail && e.detail.id === 'chat') {
            orientarChat();
            const a = window.acessibilidade;
            if (a && a.toolsVisible && a.closePanel) a.closePanel();
        }
    });

    // ------------------------------------------------------------------
    // Painel de acessibilidade: abre junto do botão e é arrastável
    // ------------------------------------------------------------------
    function posicionarPainel() {
        const painel = document.getElementById('accessibilityPanel');
        const btn = document.getElementById('accessibilityToggle');
        if (!painel || !btn || !painel.offsetWidth) return;
        const b = btn.getBoundingClientRect();
        const pw = painel.offsetWidth, ph = painel.offsetHeight;
        const F = CFG.folga, M = CFG.margem;
        const alinhaDireita = (b.left + b.width / 2) > vw() / 2;
        const esquerdaV = limitar(alinhaDireita ? b.right - pw : b.left, M, vw() - pw - M);
        const topoLado = limitar(b.bottom - ph, M, vh() - ph - M);

        // Tenta, nesta ordem: acima, abaixo, ao lado (direita/esquerda) — sempre sem cobrir o botão
        const candidatos = [
            { left: esquerdaV, top: b.top - F - ph },
            { left: esquerdaV, top: b.bottom + F },
            { left: b.right + F, top: topoLado },
            { left: b.left - F - pw, top: topoLado }
        ];
        const cabe = (c) => c.left >= M && c.top >= M && c.left + pw <= vw() - M && c.top + ph <= vh() - M;
        const escolhido = candidatos.find(cabe) || { left: esquerdaV, top: topoLado };
        colocarPainel(painel, escolhido.left, escolhido.top);
    }

    function colocarPainel(painel, left, top) {
        const pw = painel.offsetWidth, ph = painel.offsetHeight;
        left = limitar(left, CFG.margem, vw() - pw - CFG.margem);
        top = limitar(top, CFG.margem, vh() - ph - CFG.margem);
        painel.__pos = { left, top };
        setImp(painel, 'left', left + 'px');
        setImp(painel, 'top', top + 'px');
        setImp(painel, 'right', 'auto');
        setImp(painel, 'bottom', 'auto');
    }

    function reposicionarPainelSeAberto() {
        const painel = document.getElementById('accessibilityPanel');
        if (painel && painel.classList.contains('visible') && !painel.__movido) posicionarPainel();
    }

    function observarPainel() {
        const painel = document.getElementById('accessibilityPanel');
        if (!painel || painel.__observado) return;
        painel.__observado = true;

        // Arrastar pelo cabeçalho
        const cab = painel.querySelector('.panel-header');
        if (cab) {
            cab.title = 'Arraste para mover o painel';
            arrastar({
                alca: cab,
                ignorar: (e) => !!e.target.closest('button, a, input, select, textarea'),
                obterPos: () => painel.__pos || { left: painel.getBoundingClientRect().left, top: painel.getBoundingClientRect().top },
                mover: (l, t) => colocarPainel(painel, l, t),
                aoIniciar: () => { painel.__movido = true; },
                aoFinalizar: () => {}
            });
        }

        new MutationObserver(() => {
            const aberto = painel.classList.contains('visible');
            if (aberto && !painel.__aberto) {
                painel.__aberto = true;
                if (window.chatbot && window.chatbot.isOpen && window.chatbot.minimizeChat) window.chatbot.minimizeChat();
                if (painel.__movido && painel.__pos) colocarPainel(painel, painel.__pos.left, painel.__pos.top);
                else posicionarPainel();
            } else if (!aberto) {
                painel.__aberto = false;
            }
        }).observe(painel, { attributes: true, attributeFilter: ['class'] });
    }

    // ------------------------------------------------------------------
    // Ciclo de vida
    // ------------------------------------------------------------------
    let timerResize = null;
    window.addEventListener('resize', () => {
        clearTimeout(timerResize);
        timerResize = setTimeout(() => {
            WIDGETS.forEach(w => { if (w.configurado && w.el && w.pos) { if (!w.movido && PILHA.includes(w.id)) layoutPadrao(w); else aplicarAncora(w); } });
            orientarChat();
            const painel = document.getElementById('accessibilityPanel');
            if (painel && painel.classList.contains('visible')) {
                if (painel.__movido && painel.__pos) colocarPainel(painel, painel.__pos.left, painel.__pos.top); else posicionarPainel();
            }
        }, 120);
    });

    // ------------------------------------------------------------------
    // 🆕 Celular: com uma janela aberta (chat ou painel = html.fw-sheet-open),
    // TODOS os botões flutuantes somem — inclusive o VLibras, que tem z-index enorme
    // e fica por cima de tudo. Este arquivo sabe exatamente qual elemento do VLibras
    // está fixo na tela (w.el), então esconde o elemento certo.
    // ------------------------------------------------------------------
    const OCULTO = 'data-fw-oculto';
    const PROPS_OCULTAR = [['opacity', '0'], ['visibility', 'hidden'], ['pointer-events', 'none']];
    const mobileQ = window.matchMedia('(max-width: 768px)');

    function aplicarOcultacao() {
        const ocultar = document.documentElement.classList.contains('fw-sheet-open') && mobileQ.matches;
        if (!ocultar) {
            document.querySelectorAll('[' + OCULTO + ']').forEach(el => {
                PROPS_OCULTAR.forEach(([p]) => el.style.removeProperty(p));
                el.removeAttribute(OCULTO);
            });
            return;
        }
        const alvos = new Set();
        WIDGETS.forEach(w => { if (w.id !== 'chat' && w.el) alvos.add(w.el); });
        document.querySelectorAll('[vw-access-button], [vw-access-button] *, [vw] .access-button, #toggle-buttons-btn, #voiceCommandToggle')
            .forEach(el => alvos.add(el));
        const painelAberto = document.querySelector('#accessibilityPanel.visible');
        const toggleAcess = document.getElementById('accessibilityToggle');
        if (toggleAcess && !painelAberto) alvos.add(toggleAcess);
        alvos.forEach(el => {
            if (el.closest('#chatbotWindow, #accessibilityPanel, [vw-plugin-wrapper]')) return;   // nunca esconde a janela aberta
            el.setAttribute(OCULTO, '');
            PROPS_OCULTAR.forEach(([p, v]) => {
                if (el.style.getPropertyValue(p) !== v || el.style.getPropertyPriority(p) !== 'important') setImp(el, p, v);
            });
        });
    }
    new MutationObserver(aplicarOcultacao).observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
    if (mobileQ.addEventListener) mobileQ.addEventListener('change', aplicarOcultacao);
    window.addEventListener('fw:sheet', () => { aplicarOcultacao(); setTimeout(aplicarOcultacao, 400); });

    // O VLibras só pode ser configurado quando o plugin terminou de carregar e está visível
    window.addEventListener('vlibras:pronto', () => { window.__vlibrasPronto = true; setTimeout(configurarPendentes, 600); });

    function iniciar() {
        configurarPendentes();
        // Os botões são criados por scripts diferentes, em momentos diferentes (e o 🎮 mostra/esconde o VLibras)
        setInterval(() => {
            configurarPendentes();
            // o VLibras pode redesenhar o botão e "desfazer" o esconderijo: reaplica enquanto houver janela aberta
            if (document.documentElement.classList.contains('fw-sheet-open')) aplicarOcultacao();
        }, 800);
        document.addEventListener('click', (e) => {
            if (e.target.closest && e.target.closest('#toggle-buttons-btn')) setTimeout(configurarPendentes, 400);
        });
    }

    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', iniciar);
    else iniciar();

    // Utilitários (console)
    window.arrasto = window.widgets = {
        status: () => WIDGETS.map(w => ({ nome: w.id, configurado: !!w.configurado, movido: w.movido, pos: w.pos || null })),
        resetar: () => {
            WIDGETS.forEach(w => {
                if (!w.configurado || !w.el) return;
                w.movido = false;
                if (w.lazy) { ['position', 'left', 'top', 'right', 'bottom'].forEach(p => w.el.style.removeProperty(p)); w.pos = null; w.delta = { x: 0, y: 0 }; }
                else if (PILHA.includes(w.id)) layoutPadrao(w);
                else if (w.ancoraInicial) { w.ancora = { ...w.ancoraInicial }; aplicarAncora(w); }
            });
            const painel = document.getElementById('accessibilityPanel');
            if (painel) painel.__movido = false;
            orientarChat();
            console.log('✅ Posições dos botões restauradas');
        }
    };
})();