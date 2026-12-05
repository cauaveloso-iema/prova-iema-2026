// ============================================================================
// SELETOR DE ANO LETIVO (universal)
// Arquivo: frontend/js/ano-letivo.js
//
// Basta incluir UMA linha no <head> das páginas de atendimento (depois do core-security.js):
//     <script src="/js/ano-letivo.js"></script>
//
// - Consulta /api/ano-letivo. Se o admin NÃO habilitou o ano letivo: não faz nada.
// - Se habilitou: mostra o seletor ao lado do perfil do usuário e acrescenta
//   ?anoLetivo=XXXX em todas as chamadas dos módulos de atendimento (sem mexer nos outros JS).
// - O ano escolhido vale só para a aba atual (sessionStorage). Sem escolha, usa o ano vigente.
// ============================================================================
(function () {
    'use strict';
    if (window.__anoLetivoCarregado || typeof window.fetch !== 'function') return;
    window.__anoLetivoCarregado = true;

    // APIs que recebem o ano. Para incluir um módulo novo, é só acrescentar aqui.
    const PREFIXOS_API = [
        '/api/psicologia',
        '/api/assistente-social',
        '/api/enfermaria',
        '/api/supervisao',
        '/api/gestao-geral',
        '/api/gestao-atendimento',
        '/api/atendimento-protagonismo', // só a aba de atendimento do Protagonismo (as outras abas não usam o ano)
        '/api/acompanhamento-compartilhado'
    ];
    const STORAGE_KEY = 'ano_letivo_selecionado';
    const fetchOriginal = window.fetch.bind(window);

    let config = null; // null = carregando | { habilitado:false } | { habilitado:true, anos, anoVigente, ... }

    function getToken() {
        try { return localStorage.getItem('auth_token') || localStorage.getItem('token') || ''; }
        catch (e) { return ''; }
    }

    async function carregarConfig() {
        const token = getToken();
        if (!token) { config = { habilitado: false }; return config; }
        const controle = new AbortController();
        const timer = setTimeout(() => controle.abort(), 4000);
        try {
            const resp = await fetchOriginal('/api/ano-letivo', {
                headers: { Authorization: 'Bearer ' + token },
                signal: controle.signal
            });
            const dados = await resp.json();
            config = (dados && dados.success && dados.habilitado && Array.isArray(dados.anos) && dados.anos.length)
                ? dados
                : { habilitado: false };
        } catch (e) {
            // Falhou: não manda o ano; o servidor usa o ano vigente por padrão.
            config = { habilitado: false };
        } finally {
            clearTimeout(timer);
        }
        return config;
    }

    const pronto = carregarConfig();

    function anoSelecionado() {
        if (!config || !config.habilitado) return null;
        try {
            const salvo = parseInt(sessionStorage.getItem(STORAGE_KEY), 10);
            if (config.anos.includes(salvo)) return salvo;
        } catch (e) {}
        return config.anoVigente;
    }

    function ehApiDeAtendimento(url) {
        if (!url) return false;
        try {
            const caminho = new URL(url, window.location.origin).pathname;
            return PREFIXOS_API.some(p => caminho === p || caminho.startsWith(p + '/'));
        } catch (e) { return false; }
    }

    function comAnoNaUrl(url, ano) {
        if (/[?&]anoLetivo=/.test(url)) return url;
        const partes = url.split('#');
        const sep = partes[0].includes('?') ? '&' : '?';
        return partes[0] + sep + 'anoLetivo=' + ano + (partes[1] ? '#' + partes[1] : '');
    }

    // Todas as chamadas aos módulos de atendimento levam o ano escolhido
    window.fetch = async function (input, init) {
        try {
            const url = typeof input === 'string' ? input
                : (input instanceof URL ? input.toString() : (input && input.url) || '');
            if (ehApiDeAtendimento(url)) {
                await pronto;
                const ano = anoSelecionado();
                if (ano) {
                    const novaUrl = comAnoNaUrl(url, ano);
                    if (typeof input === 'string' || input instanceof URL) return fetchOriginal(novaUrl, init);
                    return fetchOriginal(new Request(novaUrl, input), init);
                }
            }
        } catch (e) { /* segue com a chamada original */ }
        return fetchOriginal(input, init);
    };

    // ---------------- Seletor ----------------
    function injetarEstilo() {
        if (document.getElementById('anoLetivoEstilo')) return;
        const st = document.createElement('style');
        st.id = 'anoLetivoEstilo';
        st.textContent = `
            .ano-letivo-container { display:flex; align-items:center; gap:8px; background:#fff; border-radius:50px;
                padding:8px 14px; box-shadow:0 4px 14px rgba(0,0,0,.10); border:2px solid transparent;
                transition:border-color .2s, background .2s; }
            .ano-letivo-container i { color:#14b8a6; font-size:1rem; }
            .ano-letivo-container select { border:none; outline:none; background:transparent; cursor:pointer;
                font-weight:700; font-size:.95rem; color:#1f2937; padding-right:2px; }
            .ano-letivo-container.ano-diferente { background:#fff7ed; border-color:#f59e0b; }
            .ano-letivo-container.ano-diferente i { color:#d97706; }
            .ano-letivo-container.ano-diferente select { color:#b45309; }
            .ano-letivo-flutuante { position:fixed; top:12px; right:12px; z-index:9998; }
            @media (max-width:768px) {
                .ano-letivo-container { padding:6px 10px; }
                .ano-letivo-container select { font-size:.85rem; }
            }`;
        document.head.appendChild(st);
    }

    function montarSeletor() {
        if (!config || !config.habilitado || document.getElementById('anoLetivoContainer')) return;
        injetarEstilo();

        const atual = anoSelecionado();
        const caixa = document.createElement('div');
        caixa.className = 'ano-letivo-container';
        caixa.id = 'anoLetivoContainer';

        const icone = document.createElement('i');
        icone.className = 'fas fa-calendar-alt';
        const select = document.createElement('select');
        select.id = 'anoLetivoSelect';
        select.setAttribute('aria-label', 'Ano letivo');
        config.anos.forEach(a => {
            const op = document.createElement('option');
            op.value = String(a);
            op.textContent = String(a);
            if (a === atual) op.selected = true;
            select.appendChild(op);
        });

        const diferente = atual !== config.anoVigente;
        caixa.classList.toggle('ano-diferente', diferente);
        caixa.title = diferente
            ? 'Ano letivo ' + atual + ' — diferente do ano vigente (' + config.anoVigente + '). Cadastros e consultas serão feitos em ' + atual + '.'
            : 'Ano letivo ' + atual + ' (vigente)';

        select.addEventListener('change', () => {
            try { sessionStorage.setItem(STORAGE_KEY, select.value); } catch (e) {}
            window.location.reload(); // todas as abas recarregam já com o novo ano
        });

        caixa.appendChild(icone);
        caixa.appendChild(select);

        // Ao lado do perfil do usuário; se a página for diferente, flutua no canto superior direito
        const alvo = document.querySelector('#userMenuContainer, .user-menu-container');
        if (alvo && alvo.parentNode) {
            alvo.parentNode.insertBefore(caixa, alvo);
        } else {
            caixa.classList.add('ano-letivo-flutuante');
            document.body.appendChild(caixa);
        }
    }

    function aoCarregarPagina() {
        pronto.then(() => {
            montarSeletor();
            // Se o perfil só aparecer depois (páginas que montam o cabeçalho via JS), tenta de novo
            if (config.habilitado && !document.getElementById('anoLetivoContainer')) setTimeout(montarSeletor, 1500);
        });
    }

    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', aoCarregarPagina);
    else aoCarregarPagina();

    // Para outros scripts (ex.: títulos de relatório, impressão)
    window.AnoLetivo = {
        pronto,
        get habilitado() { return !!(config && config.habilitado); },
        get ano() { return anoSelecionado(); },
        get config() { return config; }
    };
})();