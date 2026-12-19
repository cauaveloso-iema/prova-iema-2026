// frontend/js/supervisao.js — arquivo principal do painel da Supervisão
// Os módulos grandes ficam em frontend/js/supervisao/ e são carregados ANTES deste arquivo.

// ============================================
// ESTADO
// ============================================

// ============================================
// SUPERVISÃO - SISTEMA DE ATENDIMENTOS
// Com Filtros, Remarcação, Assinatura via QR Code, Sino e Notificações
// + MÚLTIPLOS PARTICIPANTES COM ASSINATURA
// + MÚLTIPLOS TIPOS DE TAREFA (UNIFICADOS)
// ============================================

let token = localStorage.getItem('auth_token');

let currentAluno = null;

let currentAtendimento = null;

let relatorioData = null;

let dashboardCharts = {};

let tipoTarefaSelecionado = null;

let scannerAuto = null;

let scannerAutoAtivo = false;

let modoAtual = 'automatico';

let turmasDisponiveis = [];

let alunosPorTurma = [];

let __alunosParaRelatorio = [];

let __alunosFiltrados = [];

let __indiceSelecionado = -1;

let __alunosCarregados = false;

let __lembretesAtuais = [];

let __alunosColetivo = [];

let __atendimentosAtivosBrutos = [];

let __atendimentosAtivosFiltrados = [];

let __concluidosPaginaAtual = 1;

let __concluidosPorPagina = 10;

let __concluidosTotal = 0;

let __concluidosDados = [];

let __perfisCache = { dados: null, timestamp: 0 };

const PERFIS_CACHE_TTL_MS = 60 * 1000;

// ============================================
// 🆕 MULTI-TIPO: ESTADO GLOBAL
// ============================================
let __tiposSelecionados = [];

// ============================================
// ESTADO DOS PARTICIPANTES DO ATENDIMENTO
// ============================================
let __participantesAtendimento = [];

let __perfisDisponiveis = [];

let __contadorParticipanteId = 0;

// ============================================
// ESTADO DA SESSÃO DE ASSINATURA (RESPONSÁVEL)
// ============================================
const estadoSessaoAssinatura = {
    supervisao: {
        sessaoId: null,
        assinaturaCapturada: null,
        qrCodeDataUrl: null,
        monitoramentoInterval: null,
        modalInstance: null
    }
};

let sessaoAssinaturaModo = null;

let sessaoAssinaturaAtual = null;

let telaCanvas = null;

let telaCtx = null;

let telaWrapper = null;

let telaPlaceholder = null;

let telaTemAssinatura = false;

let telaDesenhando = false;

let telaLastX = 0;

let telaLastY = 0;

// ============================================
// 🆕 ESTADO DO SCANNER (anti-concorrência)
// ============================================
let __scannerIniciando = false;

let __ultimoScaneamento = 0;

// ============================================
// 🆕 ESTADO DE CARREGAMENTO (anti-duplicação)
// ============================================
let __carregandoAtivos = false;

let __debounceAtivosTimer = null;

let __carregandoAlunosRelatorio = false;

let __carregandoAlunosPorTurma = false;

let __debounceFiltroManualTimer = null;

let __pollingIntervalId = null;

let __ultimoFetchLembretes = 0;

const __CACHE_LEMBRETES_MS = 30000;

// ============================================
// 🆕 CACHE DE TURMAS
// ============================================
let __turmasCache = { dados: null, timestamp: 0 };

const __TURMAS_CACHE_MS = 60000;

// ============================================
// 🆕 FETCHES CANCELÁVEIS
// ============================================
const __fetchesAtivos = new Map();

const TIPO_LABELS = {
    'advertencia_verbal': 'Advertência Verbal',
    'advertencia_escrita': 'Advertência Escrita',
    'atendimento_aluno': 'Atendimento Aluno',
    'atendimento_responsavel': 'Atendimento Responsável',
    'atendimento_professor': 'Atendimento Professor',
    'suspensao': 'Suspensão',
    'encaminhamento': 'Encaminhamento',
    'outros': 'Outros'
};

// ============================================
// 🆕 RASCUNHO DE ATENDIMENTO EM ANDAMENTO
// ============================================
const RASCUNHO_KEY = 'supervisao_rascunho_atendimento';

const RASCUNHO_VERSAO = 3;

const RASCUNHO_INTERVALO_MS = 800;

let __rascunhoTimer = null;

let __rascunhoRestaurando = false;

// ============================================================================
// 🆕 CANVAS INLINE (RESPONSÁVEL)
// ============================================================================
let __inlineCanvasStateSup = {
    ctx: null, canvas: null, wrapper: null, placeholder: null,
    desenhando: false, temAssinatura: false, lastX: 0, lastY: 0, inicializado: false
};

// ============================================================================
// CANVAS INLINE DO PARTICIPANTE
// ============================================================================
let __inlineCanvasStatePart = {
    ctx: null, canvas: null, wrapper: null, placeholder: null,
    desenhando: false, temAssinatura: false, lastX: 0, lastY: 0, inicializado: false, participanteId: null
};

// ============================================================================
// SISTEMA DE NOTIFICAÇÕES UNIFICADO
// ============================================================================
let notificacoesInterval = null;

let __notificacoesCache = [];

let __lembretesCache = [];

// ============================================
// UTILITARIOS
// ============================================

// ============================================
// UTILITÁRIOS
// ============================================
function safeGet(id) { return document.getElementById(id); }

function safeSetText(id, value) { const el = safeGet(id); if (el) el.textContent = value; }

function safeSetHTML(id, value) { const el = safeGet(id); if (el) el.innerHTML = value; }

function escapeHTML(str) {
    if (typeof str !== 'string') return '';
    return str.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
              .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

function escapeRegex(str) {
    return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function gerarAvatarSVG(nome) {
    const inicial = (nome || '?').charAt(0).toUpperCase();
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="100" height="100" viewBox="0 0 100 100"><defs><linearGradient id="g" x1="0%" y1="0%" x2="100%" y2="100%"><stop offset="0%" stop-color="#0ea5e9"/><stop offset="100%" stop-color="#0284c7"/></linearGradient></defs><circle cx="50" cy="50" r="50" fill="url(#g)"/><text x="50" y="50" font-family="Arial,sans-serif" font-size="45" font-weight="bold" fill="white" text-anchor="middle" dominant-baseline="central">${inicial}</text></svg>`;
    return 'data:image/svg+xml;base64,' + btoa(unescape(encodeURIComponent(svg)));
}

function formatarDataBR(dataStr) {
    if (!dataStr) return '-';
    const d = new Date(dataStr + 'T00:00:00');
    return d.toLocaleDateString('pt-BR');
}

function gerarUUID() {
    return 'supervisao-' + Date.now().toString(36) + '-' + Math.random().toString(36).substring(2, 15);
}

// ============================================================================
// 🚀 POOL DE CONCORRÊNCIA LIMITADA
// Executa N promises com no máximo K em paralelo.
// ============================================================================
async function __promisePool(items, fn, concorrencia = 5) {
    const resultados = new Array(items.length);
    let indice = 0;

    async function worker() {
        while (indice < items.length) {
            const i = indice++;
            try {
                resultados[i] = await fn(items[i], i);
            } catch (e) {
                console.warn(`[Pool] Erro item ${i}:`, e?.message);
                resultados[i] = null;
            }
        }
    }

    const workers = Array(Math.min(concorrencia, items.length))
        .fill(null)
        .map(() => worker());

    await Promise.all(workers);
    return resultados;
}

// ============================================================================
// 🛡️ FETCH CANCELÁVEL
// Cancela o fetch anterior com a mesma chave antes de iniciar outro.
// ============================================================================
function __fetchComAbort(chave, url, opcoes = {}) {
    if (__fetchesAtivos.has(chave)) {
        try { __fetchesAtivos.get(chave).abort(); } catch (e) {}
    }
    const controller = new AbortController();
    __fetchesAtivos.set(chave, controller);
    return fetch(url, { ...opcoes, signal: controller.signal }).finally(() => {
        if (__fetchesAtivos.get(chave) === controller) {
            __fetchesAtivos.delete(chave);
        }
    });
}

// ============================================
// PROTECOES
// ============================================

// ============================================
// PROTEÇÃO CONTRA alert() NATIVO
// ============================================
(function protegerContraAlertNativo() {
    let __alertaEmProgresso = false;
    window.alert = function(mensagem) {
        if (__alertaEmProgresso) return;
        __alertaEmProgresso = true;
        try {
            const isWebView = /wv|WebView|Android.*Version\/[\d.]+.*Chrome/i.test(navigator.userAgent) ||
                              (typeof window.AppInventor !== 'undefined');
            if (!isWebView) return;

            const modal = document.createElement('div');
            modal.style.cssText = `position:fixed;top:0;left:0;width:100%;height:100%;
                background:rgba(0,0,0,0.6);display:flex;align-items:center;
                justify-content:center;z-index:999999;padding:20px;box-sizing:border-box;`;
            modal.innerHTML = `
                <div style="background:white;border-radius:16px;padding:25px;max-width:380px;
                            width:100%;box-shadow:0 20px 60px rgba(0,0,0,0.3);text-align:center;">
                    <div style="font-size:48px;margin-bottom:15px;">ℹ️</div>
                    <p style="margin:0 0 20px;color:#374151;font-size:15px;
                              line-height:1.5;white-space:pre-line;">${String(mensagem)}</p>
                    <button onclick="this.closest('div').parentElement.remove()"
                            style="width:100%;padding:12px;background:#0ea5e9;color:white;
                                   border:none;border-radius:10px;font-size:14px;
                                   font-weight:600;cursor:pointer;">OK</button>
                </div>`;
            document.body.appendChild(modal);
        } finally {
            __alertaEmProgresso = false;
        }
    };
})();

// ============================================
// UI-GERAL
// ============================================

function notificar(mensagem, tipo = 'success', duracao = 3500) {
    if (typeof window.mostrarToastConcluido === 'function') {
        window.mostrarToastConcluido(mensagem, tipo, duracao);
        return;
    }
    console.log(`[${tipo}] ${mensagem}`);
}

window.notificar = notificar;

// ============================================
// TOAST
// ============================================
// ============================================
// TOAST
// ============================================
function mostrarToastConcluido(mensagem, tipo = 'info', duracao = 3500) {
    const msg = String(mensagem || '');
    let tipoFinal = tipo;
    if (msg.trim().startsWith('✅')) tipoFinal = 'success';
    else if (msg.trim().startsWith('❌')) tipoFinal = 'error';
    else if (msg.trim().startsWith('⚠️')) tipoFinal = 'warning';

    const cores = { success: '#10b981', error: '#ef4444', warning: '#f59e0b', info: '#0ea5e9' };
    const icons = { success: 'fa-check-circle', error: 'fa-times-circle', warning: 'fa-exclamation-triangle', info: 'fa-info-circle' };

    const toast = document.createElement('div');
    toast.style.cssText = `
        position: fixed; bottom: 20px; right: 20px;
        background: ${cores[tipoFinal] || cores.info}; color: white;
        padding: 12px 20px; border-radius: 10px;
        box-shadow: 0 8px 24px rgba(0,0,0,0.2); z-index: 99999;
        font-size: 14px; font-weight: 600;
        display: flex; align-items: center; gap: 10px;
        animation: slideInRight 0.3s ease-out; max-width: 400px;`;
    toast.innerHTML = `<i class="fas ${icons[tipoFinal] || icons.info}"></i> ${msg}`;

    if (!document.getElementById('toastAnimation')) {
        const style = document.createElement('style');
        style.id = 'toastAnimation';
        style.textContent = `
            @keyframes slideInRight { from { transform: translateX(100%); opacity: 0; } to { transform: translateX(0); opacity: 1; } }
            @keyframes slideOutRight { from { transform: translateX(0); opacity: 1; } to { transform: translateX(100%); opacity: 0; } }`;
        document.head.appendChild(style);
    }

    document.body.appendChild(toast);
    setTimeout(() => {
        toast.style.animation = 'slideOutRight 0.3s ease-in';
        setTimeout(() => toast.remove(), 300);
    }, duracao);
}

window.mostrarToastConcluido = mostrarToastConcluido;

// ============================================
// FOTO DO PERFIL
// ============================================
async function carregarFotoPerfil() {
    try {
        const response = await fetch('/api/perfil/me', { headers: { 'Authorization': `Bearer ${token}` } });
        const data = await response.json();
        if (data.success && data.perfil?.fotoPerfil) {
            const avatar = safeGet('userAvatar');
            if (avatar) avatar.innerHTML = `<img src="${data.perfil.fotoPerfil}" alt="Foto">`;
        }
    } catch (error) {}
}

// ============================================
// RELÓGIO E MENUS
// ============================================
function atualizarRelogio() {
    const elTempo = document.getElementById('relogioTempoReal');
    const elData = document.getElementById('relogioData');
    if (!elTempo) return;
    const agora = new Date();
    const horas = String(agora.getHours()).padStart(2, '0');
    const minutos = String(agora.getMinutes()).padStart(2, '0');
    const segundos = String(agora.getSeconds()).padStart(2, '0');
    elTempo.textContent = `${horas}:${minutos}:${segundos}`;
    if (elData) {
        const dataFormatada = agora.toLocaleDateString('pt-BR', {
            weekday: 'short', day: '2-digit', month: 'short', year: 'numeric'
        });
        elData.textContent = dataFormatada.replace(/\./g, '').replace(/,/g, ' •');
    }
}

setInterval(atualizarRelogio, 1000);

atualizarRelogio();

function toggleUserMenu(event) {
    if (event) event.stopPropagation();
    const dropdown = document.getElementById('userDropdown');
    const chevron = document.getElementById('userChevron');
    if (dropdown) {
        const isShowing = dropdown.classList.contains('show');
        if (isShowing) {
            dropdown.classList.remove('show');
            if (chevron) chevron.style.transform = 'rotate(0deg)';
        } else {
            dropdown.classList.add('show');
            if (chevron) chevron.style.transform = 'rotate(180deg)';
        }
    }
}

document.addEventListener('click', function (event) {
    const container = document.getElementById('userMenuContainer');
    const dropdown = document.getElementById('userDropdown');
    const chevron = document.getElementById('userChevron');
    if (container && !container.contains(event.target)) {
        if (dropdown) dropdown.classList.remove('show');
        if (chevron) chevron.style.transform = 'rotate(0deg)';
    }
});

function atualizarBoasVindasETurno() {
    const userData = JSON.parse(localStorage.getItem('user_data') || '{}');
    const nomeEl = document.getElementById('headerNomeUsuario');
    if (nomeEl && userData.nome) nomeEl.textContent = userData.nome.split(' ')[0];

    const agora = new Date();
    const hora = agora.getHours();
    let turno = 'Matutino';
    let icone = 'fa-sun text-warning';
    if (hora >= 12 && hora < 18) { turno = 'Vespertino'; icone = 'fa-cloud-sun text-warning'; }
    else if (hora >= 18 || hora < 5) { turno = 'Noturno'; icone = 'fa-moon text-primary'; }

    const turnoEl = document.getElementById('headerTurno');
    const iconeEl = document.getElementById('headerTurnoIcone');
    if (turnoEl) turnoEl.textContent = turno;
    if (iconeEl) iconeEl.className = `fas ${icone} me-1`;
}

document.addEventListener('DOMContentLoaded', () => {
    atualizarBoasVindasETurno();
    setInterval(atualizarBoasVindasETurno, 60000);
});

// ============================================
// AUTH
// ============================================

window.logout = logout;

// ============================================================================
// LOGOUT
// ============================================================================
async function logout() {
    const confirmar = await confirm('Tem certeza que deseja sair?');
    if (confirmar) {
        localStorage.removeItem('auth_token');
        localStorage.removeItem('user_data');
        window.location.href = '/login.html';
    }
}

// ============================================
// INIT
// ============================================

// ============================================
// INICIALIZAÇÃO
// ============================================
document.addEventListener('DOMContentLoaded', async () => {

    const modoAssinatura = new URLSearchParams(window.location.search).get('assinatura');
    if (modoAssinatura) {
        await mostrarTelaAssinatura(modoAssinatura);
        return;
    }

    const verificarAtendimentoId = new URLSearchParams(window.location.search).get('verificar');

    if (!token) {
        window.location.href = '/login.html';
        return;
    }

    const userData = JSON.parse(localStorage.getItem('user_data') || '{}');
    const allowedRoles = ['supervisao', 'super_admin', 'admin'];
    if (!allowedRoles.includes(userData.role)) {
        notificar('Acesso negado.', 'error');
        window.location.href = '/login.html';
        return;
    }

    safeSetText('userName', userData.nome || 'Usuário');
    safeSetText('dataAtual', new Date().toLocaleDateString('pt-BR'));
    atualizarStatusNotificacao();

    await iniciarScannerAutomatico();

    setTimeout(async () => {
        try { await carregarFotoPerfil(); } catch (e) {}
        setTimeout(() => carregarLembretes(), 300);
        setTimeout(() => carregarTurmasParaManual(), 600);
        setTimeout(() => carregarTurmasParaRelatorio(), 900);
        setTimeout(() => carregarAtendimentosAtivos(), 1200);
        setTimeout(() => carregarDashboard(), 1500);
    }, 100);

    configurarFiltrosAndamento();
    configurarFiltrosConcluidos();

    // 🆕 RASCUNHO: vincula auto-save e mostra banner se existir
    setTimeout(async () => {
        vincularAutoSaveRascunho();
        const rascunho = obterRascunho();
        // 📅 Em ano só de consulta não oferece restaurar rascunho (não dá para registrar)
        if (rascunho && !(await registroBloqueadoPorAno())) mostrarBannerRascunho(rascunho);
    }, 1000);

    setTimeout(async () => {
        const permitido = await solicitarPermissaoNotificacao();
        if (permitido) setTimeout(() => verificarLembretesNotificar(), 2000);
    }, 3000);

    setTimeout(() => atualizarContadorAtendimentosAntigos(), 5000);

    iniciarPollingInteligente();

    setInterval(() => {
        if (__lembretesAtuais && __lembretesAtuais.length > 0) {
            atualizarBadgeComUrgencia();
            verificarLembretesNotificar();
        }
    }, 60000);

    if (verificarAtendimentoId) {
        setTimeout(async () => {
            const urlLimpa = new URL(window.location.href);
            urlLimpa.searchParams.delete('verificar');
            window.history.replaceState({}, '', urlLimpa.toString());
            await abrirModalVerificacao24h();
        }, 2500);
    }

    safeGet('dashboard-tab')?.addEventListener('shown.bs.tab', () => {
        carregarDashboard();
        carregarAtendimentosConcluidos(1);
        atualizarContadorAtendimentosAntigos();
    });
    safeGet('relatorios-tab')?.addEventListener('shown.bs.tab', () => carregarTurmasParaRelatorio());
    safeGet('ativos-tab')?.addEventListener('shown.bs.tab', () => {
        carregarAtendimentosAtivos();
        atualizarContadorAtendimentosAntigos();
    });

    safeGet('modoAutomaticoBtn')?.addEventListener('click', () => setModo('automatico'));
    safeGet('modoManualBtn')?.addEventListener('click', () => setModo('manual'));

    safeGet('filtroTurmaManual')?.addEventListener('change', () => carregarAlunosPorTurma());
    safeGet('filtroBuscaManual')?.addEventListener('input', () => filtrarAlunosManual());

    document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') {
            if (currentAluno) {
                limparTela();
                if (modoAtual === 'automatico') reiniciarScannerAutomatico();
            }
        }
    });
});

// ============================================================================
// 🔄 POLLING INTELIGENTE
// Só faz fetch se a aba estiver visível. Não roda enquanto o scanner inicializa.
// ============================================================================
function iniciarPollingInteligente() {
    if (__pollingIntervalId) clearInterval(__pollingIntervalId);

    __pollingIntervalId = setInterval(() => {
        // 🛡️ GUARDA CRÍTICA: scanner inicializando → pula ciclo
        if (__scannerIniciando) return;

        const abaAtiva = document.querySelector('.tab-pane.active')?.id;

        if (abaAtiva === 'ativos') {
            carregarAtendimentosAtivos();
        } else if (abaAtiva === 'dashboard') {
            carregarDashboard();
            carregarAtendimentosConcluidos(__concluidosPaginaAtual);
        }

        // Lembretes só a cada 60s (proteção extra)
        if (Date.now() - __ultimoFetchLembretes > 60000) {
            carregarLembretes();
        }

        atualizarContadorAtendimentosAntigos();
    }, 30000);
}

window.addEventListener('beforeunload', () => {
    pararScannerAutomatico();
    pararMonitoramentoSessao();
    if (__pollingIntervalId) clearInterval(__pollingIntervalId);
    window.removeEventListener('resize', handleResizeCanvasTela);
});