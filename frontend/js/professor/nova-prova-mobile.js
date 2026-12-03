// frontend/js/professor/nova-prova-mobile.js
// Versão definitiva — move elementos originais para seções mobile.
// Preserva listeners, IDs e comportamento do nova-prova.js.
// Compatível com index.html (form-grid, listaTurmasCheckbox, etc).

(function () {
    'use strict';

    function isMobile() {
        return window.innerWidth < 768;
    }

    // Rastreia o "lar original" de cada elemento movido
    const movidos = new Map();

    function guardarLar(el) {
        if (!el || movidos.has(el)) return;
        movidos.set(el, { parent: el.parentNode, nextSibling: el.nextSibling });
    }

    function devolverAoLar(el) {
        const lar = movidos.get(el);
        if (!lar || !lar.parent) return;
        try {
            if (lar.nextSibling && lar.nextSibling.parentNode === lar.parent) {
                lar.parent.insertBefore(el, lar.nextSibling);
            } else {
                lar.parent.appendChild(el);
            }
        } catch (_) {
            lar.parent.appendChild(el);
        }
        movidos.delete(el);
    }

    // Alerta com fallback
    function avisar(msg) {
        if (typeof window.mostrarAlerta === 'function' &&
            document.getElementById('mostrarAlertaGeralProva')) {
            try {
                window.mostrarAlerta('mostrarAlertaGeralProva', msg, 'info');
                return;
            } catch (_) { /* fallback */ }
        }
        alert(msg);
    }

    // ============================================
    // ÍCONE POR CAMPO
    // ============================================
    function iconeParaCampo(id) {
        const map = {
            temaProva: 'fa-lightbulb',
            tituloProva: 'fa-heading',
            periodoProva: 'fa-calendar-check',
            tipoProva: 'fa-tags',
            quantidadeQuestoes: 'fa-list-ol',
            quantidadeDiscursivas: 'fa-pen-fancy',
            dificuldade: 'fa-signal',
            dataLimite: 'fa-calendar',
            horarioInicio: 'fa-clock',
            horarioTermino: 'fa-clock',
            listaTurmasCheckbox: 'fa-users'
        };
        return map[id] || 'fa-list';
    }

    // ============================================
    // CRIA UM CAMPO (MOVE o original, não clona)
    // ============================================
    function criarCampo(campo, corSecao) {
        const el = document.getElementById(campo.id);
        if (!el) {
            console.warn(`[mobile] Campo #${campo.id} não encontrado — pulando`);
            return null;
        }

        // Duração calculada: cria um card espelho e sincroniza
        if (campo.tipo === 'custom') {
            const wrap = document.createElement('div');
            wrap.style.marginBottom = '15px';
            wrap.innerHTML = `
                <label style="display:block; margin-bottom:8px; font-weight:600; color:#374151; font-size:0.85rem;">
                    <i class="fas fa-hourglass-half" style="color:${corSecao}; margin-right:5px;"></i>
                    ${campo.label}
                </label>
                <div id="duracaoCalculadaMobile" style="
                    background:${corSecao}10; padding:15px; border-radius:12px; text-align:center;
                    font-weight:bold; color:${corSecao}; border:2px solid ${corSecao}30; font-size:1.1rem;">
                    ${el.innerHTML || 'Calculando...'}
                </div>
            `;
            const obs = new MutationObserver(() => {
                const m = document.getElementById('duracaoCalculadaMobile');
                if (m) m.innerHTML = el.innerHTML;
            });
            obs.observe(el, { childList: true, subtree: true, characterData: true });
            return wrap;
        }

        // Container de turmas (checkboxes): move o container INTEIRO
        if (campo.id === 'listaTurmasCheckbox') {
            const wrap = document.createElement('div');
            wrap.style.marginBottom = '15px';

            guardarLar(el);
            if (el.parentNode && el.parentNode !== wrap) {
                el.parentNode.removeChild(el);
            }

            el.style.width = '100%';
            el.style.boxSizing = 'border-box';

            const label = document.createElement('label');
            label.style.cssText = 'display:block; margin-bottom:8px; font-weight:600; color:#374151; font-size:0.85rem;';
            label.innerHTML = `<i class="fas ${iconeParaCampo(campo.id)}" style="color:${corSecao}; margin-right:5px;"></i>${campo.label}`;

            wrap.appendChild(label);
            wrap.appendChild(el);
            return wrap;
        }

        // Inputs/selects/textareas normais: MOVE o original
        const wrap = document.createElement('div');
        wrap.style.marginBottom = '15px';

        guardarLar(el);
        if (el.parentNode && el.parentNode !== wrap) {
            el.parentNode.removeChild(el);
        }

        el.style.width = '100%';
        el.style.boxSizing = 'border-box';
        if (campo.tipo === 'textarea') {
            el.style.minHeight = '80px';
            el.style.padding = '10px';
        } else {
            el.style.padding = '12px';
        }
        el.style.border = '2px solid #e5e7eb';
        el.style.borderRadius = '12px';
        el.style.fontSize = '14px';

        const label = document.createElement('label');
        label.style.cssText = 'display:block; margin-bottom:8px; font-weight:600; color:#374151; font-size:0.85rem;';
        label.innerHTML = `<i class="fas ${iconeParaCampo(campo.id)}" style="color:${corSecao}; margin-right:5px;"></i>${campo.label}`;

        wrap.appendChild(label);
        wrap.appendChild(el);
        return wrap;
    }

    // ============================================
    // CRIA UMA SEÇÃO (accordion)
    // ============================================
    function criarSecao(titulo, icone, cor, campos) {
        const secao = document.createElement('div');
        secao.className = 'mobile-form-section';
        secao.style.cssText = `
            background:white; border-radius:16px; overflow:hidden;
            box-shadow:0 2px 8px rgba(0,0,0,0.08); border-left:4px solid ${cor};
        `;

        const header = document.createElement('div');
        header.style.cssText = `
            display:flex; align-items:center; justify-content:space-between;
            padding:15px; background:${cor}10; color:${cor};
            cursor:pointer; font-weight:600; transition:all 0.3s;
        `;
        header.innerHTML = `
            <div style="display:flex; align-items:center; gap:10px;">
                <i class="fas ${icone}" style="color:${cor};"></i>
                <span>${titulo}</span>
            </div>
            <i class="fas fa-chevron-down" style="transition:transform 0.3s; color:${cor};"></i>
        `;

        const body = document.createElement('div');
        body.style.cssText = `
            padding:0 15px; max-height:0; overflow:hidden;
            transition:max-height 0.3s ease-out, padding 0.3s; background:white;
        `;

        let temConteudo = false;
        campos.forEach(campo => {
            const wrap = criarCampo(campo, cor);
            if (wrap) {
                body.appendChild(wrap);
                temConteudo = true;
            }
        });

        if (!temConteudo) return null;

        header.addEventListener('click', () => {
            const isOpen = body.style.maxHeight && body.style.maxHeight !== '0px';
            const icon = header.querySelector('.fa-chevron-down');
            if (isOpen) {
                body.style.maxHeight = '0px';
                body.style.padding = '0 15px';
                if (icon) icon.style.transform = 'rotate(0deg)';
            } else {
                body.style.maxHeight = body.scrollHeight + 'px';
                body.style.padding = '15px';
                if (icon) icon.style.transform = 'rotate(180deg)';

                if (titulo.includes('Data') && typeof window.calcularDuracao === 'function') {
                    setTimeout(() => window.calcularDuracao(), 100);
                }
            }
        });

        secao.appendChild(header);
        secao.appendChild(body);
        return secao;
    }

    // ============================================
    // ORGANIZAÇÃO MOBILE
    // ============================================
    function organizarFormularioMobile() {
        if (!isMobile()) {
            restaurarFormularioOriginal();
            return;
        }

        const formContainer = document.getElementById('formNovaProva');
        if (!formContainer) {
            console.warn('[mobile] #formNovaProva não encontrado — abortando');
            return;
        }

        // Se já organizado, não duplica
        if (formContainer.hasAttribute('data-mobile-organized')) return;
        formContainer.setAttribute('data-mobile-organized', 'true');

        console.log('📱 Organizando formulário de prova para mobile...');

        // ---- Esconde TODOS os form-group diretos do .form-grid ----
        // (para não sobrar espaço em branco no desktop escondido)
        const formGrid = formContainer.querySelector('.form-grid');
        if (formGrid) {
            formGrid.style.display = 'none';
        }

        // ---- Cria container mobile ----
        const container = document.createElement('div');
        container.className = 'mobile-form-sections';
        container.style.cssText = 'display:flex; flex-direction:column; gap:12px;';

        // ---- Seção 1: Informações básicas ----
        const s1 = criarSecao('📝 Informações Básicas', 'fa-info-circle', '#4f46e5', [
            { id: 'temaProva', label: 'Tema da Prova', tipo: 'textarea' },
            { id: 'tituloProva', label: 'Título da Prova', tipo: 'input' },
            { id: 'periodoProva', label: 'Período Letivo', tipo: 'select' },
            { id: 'tipoProva', label: 'Tipo de Prova', tipo: 'select' }
        ]);
        if (s1) container.appendChild(s1);

        // ---- Seção 2: Turmas (listaTurmasCheckbox) ----
        const s2 = criarSecao('🏫 Turmas', 'fa-users', '#0891b2', [
            { id: 'listaTurmasCheckbox', label: 'Selecione uma ou mais turmas', tipo: 'custom-turmas' }
        ]);
        if (s2) container.appendChild(s2);

        // ---- Seção 3: Configurações ----
        const s3 = criarSecao('⚙️ Configurações', 'fa-sliders-h', '#10b981', [
            { id: 'quantidadeQuestoes', label: 'Quantidade de Questões', tipo: 'select' },
            { id: 'quantidadeDiscursivas', label: 'Questões Discursivas', tipo: 'select' },
            { id: 'dificuldade', label: 'Dificuldade', tipo: 'select' }
        ]);
        if (s3) container.appendChild(s3);

        // ---- Seção 4: Data e horário ----
        const s4 = criarSecao('📅 Data e Horário', 'fa-calendar-alt', '#f59e0b', [
            { id: 'dataLimite', label: 'Data Limite', tipo: 'date' },
            { id: 'horarioInicio', label: 'Horário Início', tipo: 'time' },
            { id: 'horarioTermino', label: 'Horário Término', tipo: 'time' }
        ]);
        if (s4) container.appendChild(s4);

        // ---- Seção 5: Duração ----
        const s5 = criarSecao('⏱️ Duração da Prova', 'fa-hourglass-half', '#8b5cf6', [
            { id: 'duracaoCalculada', label: 'Duração Calculada', tipo: 'custom' }
        ]);
        if (s5) container.appendChild(s5);

        // ---- Move o botão "Gerar Prova" (o ORIGINAL) ----
        const btnGerar = document.getElementById('btnGerarProva');
        if (btnGerar) {
            guardarLar(btnGerar);
            const btnWrap = document.createElement('div');
            btnWrap.style.cssText = 'margin-top:20px; display:flex; flex-direction:column; gap:10px;';

            if (btnGerar.parentNode) btnGerar.parentNode.removeChild(btnGerar);
            btnGerar.style.width = '100%';
            btnGerar.style.padding = '14px';
            btnGerar.style.fontSize = '16px';
            btnGerar.style.borderRadius = '40px';
            btnWrap.appendChild(btnGerar);
            container.appendChild(btnWrap);
        }

        // ---- Insere o container DEPOIS do formContainer ----
        // (é o único lugar seguro: dentro do #formNovaProva, mas depois do .form-grid)
        formContainer.appendChild(container);

        // ---- Estilo auxiliar ----
        if (!document.getElementById('mobile-nova-prova-style')) {
            const style = document.createElement('style');
            style.id = 'mobile-nova-prova-style';
            style.textContent = `
                @media (max-width: 768px) {
                    .mobile-form-section { animation: fadeInUp 0.4s ease-out; }
                    @keyframes fadeInUp {
                        from { opacity:0; transform: translateY(20px); }
                        to { opacity:1; transform: translateY(0); }
                    }
                    .mobile-form-sections input,
                    .mobile-form-sections select,
                    .mobile-form-sections textarea {
                        width:100% !important;
                        font-size:14px;
                        box-sizing:border-box;
                    }
                }
            `;
            document.head.appendChild(style);
        }

        // ---- Botão de ajuda ----
        if (!document.querySelector('.mobile-help-btn')) {
            const helpBtn = document.createElement('div');
            helpBtn.className = 'mobile-help-btn';
            helpBtn.style.cssText = `
                position:fixed; bottom:20px; left:20px; width:44px; height:44px;
                background:#4f46e5; border-radius:50%; display:flex; align-items:center;
                justify-content:center; color:white; box-shadow:0 4px 12px rgba(79,70,229,0.4);
                cursor:pointer; z-index:1000; border:2px solid white;
            `;
            helpBtn.innerHTML = '<i class="fas fa-question"></i>';
            helpBtn.title = 'Dicas para preencher a prova';
            helpBtn.onclick = () => avisar(
                '💡 DICAS:\n\n• Clique em cada seção para expandir\n• Preencha todos os campos necessários\n• A duração é calculada automaticamente\n• Após preencher, clique em "Gerar Prova com IA"'
            );
            document.body.appendChild(helpBtn);
        }

        console.log('✅ Formulário mobile pronto (elementos movidos, listeners preservados).');
    }

    // ============================================
    // RESTAURAR DESKTOP
    // ============================================
    function restaurarFormularioOriginal() {
        const formContainer = document.getElementById('formNovaProva');
        if (!formContainer) return;

        if (!formContainer.hasAttribute('data-mobile-organized')) return;

        formContainer.removeAttribute('data-mobile-organized');

        // Devolve todos os elementos ao lar original
        movidos.forEach((_lar, el) => devolverAoLar(el));

        // Remove o container mobile
        const container = formContainer.querySelector('.mobile-form-sections');
        if (container) container.remove();

        // Reexibe o form-grid
        const formGrid = formContainer.querySelector('.form-grid');
        if (formGrid) formGrid.style.display = '';

        // Remove o botão de ajuda
        const helpBtn = document.querySelector('.mobile-help-btn');
        if (helpBtn) helpBtn.remove();

        console.log('💻 Formulário restaurado para desktop');
    }

    // ============================================
    // LIFECYCLE
    // ============================================
    // Espera o nova-prova.js já ter registrado os listeners (ele roda logo depois)
    function tentarOrganizar() {
        // Se o nova-prova.js ainda não definiu window.calcularDuracao, espera um pouco
        let tentativas = 0;
        const maxTentativas = 20;

        const check = () => {
            tentativas++;
            const formExiste = !!document.getElementById('formNovaProva');
            const jaOrganizado = document.getElementById('formNovaProva')?.hasAttribute('data-mobile-organized');
            const novaProvaPronto = typeof window.calcularDuracao === 'function';

            if (formExiste && (novaProvaPronto || tentativas >= maxTentativas)) {
                if (!jaOrganizado) organizarFormularioMobile();
            } else if (tentativas < maxTentativas) {
                setTimeout(check, 150);
            }
        };
        check();
    }

    document.addEventListener('DOMContentLoaded', () => setTimeout(tentarOrganizar, 800));
    window.addEventListener('resize', () => setTimeout(organizarFormularioMobile, 250));

    // Reorganiza quando a aba "Nova Prova" fica ativa
    const observer = new MutationObserver(() => {
        const tab = document.getElementById('nova-prova');
        if (tab && tab.classList.contains('active')) {
            setTimeout(() => {
                const form = document.getElementById('formNovaProva');
                if (form && !form.hasAttribute('data-mobile-organized')) {
                    tentarOrganizar();
                }
            }, 200);
        }
    });
    const tabEl = document.getElementById('nova-prova');
    if (tabEl) observer.observe(tabEl, { attributes: true, attributeFilter: ['class'] });

    // Expõe para debug
    window.__organizarFormularioMobile = organizarFormularioMobile;
    window.__restaurarFormularioOriginal = restaurarFormularioOriginal;
})();