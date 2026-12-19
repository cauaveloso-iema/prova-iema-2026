// frontend/js/assistente-social.js — núcleo do painel do Assistente Social (proteções, estado, utilitários, init, exports)
// Os módulos ficam em frontend/js/assistente-social/ e são carregados ANTES deste arquivo.
// ⚠️ Este arquivo precisa ser o ÚLTIMO da lista: o init registra o DOMContentLoaded principal e os exports usam funções dos módulos.

// ============================================
// PROTECOES
// ============================================

// ============================================
// 🛡️ PROTEÇÃO CONTRA alert() NATIVO (Kodular)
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
                            style="width:100%;padding:12px;background:#8b5cf6;color:white;
                                   border:none;border-radius:10px;font-size:14px;
                                   font-weight:600;cursor:pointer;">OK</button>
                </div>
            `;
            document.body.appendChild(modal);
        } finally {
            __alertaEmProgresso = false;
        }
    };
})();

// ============================================
// ESTADO
// ============================================

// ============================================
// ASSISTENTE SOCIAL - SISTEMA DE ATENDIMENTOS
// Com Filtros, Remarcação, Assinatura, Sino, Notificações
// + 🆕 ASSINATURA VIA QR CODE (SESSÃO)
// 🚀 VERSÃO OTIMIZADA: Câmera rápida, Retry automático, Sem logs desnecessários
// ============================================

let token = localStorage.getItem('auth_token');

let currentAluno = null;

let currentAtendimento = null;

let relatorioData = null;

let dashboardCharts = {};

let tipoTarefaSelecionado = null;

let __tiposSelecionados = [];

let scannerAuto = null;

let scannerAutoAtivo = false;

let __scannerIniciando = false;

let modoAtual = 'automatico';

let turmasDisponiveis = [];

let alunosPorTurma = [];

let __alunosParaRelatorio = [];

let __alunosFiltrados = [];

let __indiceSelecionado = -1;

let __alunosCarregados = false;

let __lembretesAtuais = [];

let __atendimentosAtivosBrutos = [];

let __atendimentosAtivosFiltrados = [];

let __concluidosPaginaAtual = 1;

let __concluidosPorPagina = 10;

let __concluidosTotal = 0;

let __concluidosDados = [];

// Cache de turmas
let __turmasCache = { dados: null, timestamp: 0 };

const __TURMAS_CACHE_MS = 60000;

// Controle de carga
let __carregandoRecentes = false;

let __ultimaCargaRecentes = 0;

const CACHE_RECENTES_MS = 5000;

// ============================================
// 🆕 RASCUNHO DE ATENDIMENTO EM ANDAMENTO
// ============================================
const RASCUNHO_KEY = 'as_rascunho_atendimento';

const RASCUNHO_VERSAO = 2;

const RASCUNHO_INTERVALO_MS = 700;

let __rascunhoTimer = null;

let __rascunhoRestaurando = false;

// ============================================
// 🆕 ESTADO DA SESSÃO DE ASSINATURA VIA QR CODE
// ============================================
const estadoSessaoAssinatura = {
    assistenteSocial: {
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
// ESTADO DA ASSINATURA DIGITAL (CANVAS TRADICIONAL)
// ============================================
const assinaturaState = {
    canvas: null, ctx: null, desenhando: false, temAssinatura: false,
    lastX: 0, lastY: 0, larguraBase: 0, alturaBase: 0
};

const TIPO_LABELS = {
    'evasao_escolar': 'Evasão Escolar',
    'desinteresse_aprendizado': 'Desinteresse pelo Aprendizado',
    'problemas_disciplina': 'Problemas com Disciplina',
    'insubordinacao_limites': 'Insubordinação a Limites/Regras',
    'vulnerabilidade_drogas': 'Vulnerabilidade às Drogas',
    'atitudes_agressivas': 'Atitudes Agressivas/Violentas',
    'baixo_rendimento': 'Baixo Rendimento Escolar',
    'encaminhamento': 'Encaminhamento',
    'intervencao': 'Intervenção',
    'atendimento': 'Atendimento',
    'outros': 'Outros'
};

let __inlineCanvasStateAS = { ctx: null, canvas: null, wrapper: null, placeholder: null, desenhando: false, temAssinatura: false, lastX: 0, lastY: 0, inicializado: false };

// ============================================
// 🔔 SISTEMA DE NOTIFICAÇÕES UNIFICADO
// ============================================
let notificacoesInterval = null;

let __notificacoesCache = [];

let __lembretesCache = [];

let __totalNaoLidasServidor = null;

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
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="100" height="100" viewBox="0 0 100 100"><defs><linearGradient id="g" x1="0%" y1="0%" x2="100%" y2="100%"><stop offset="0%" stop-color="#8b5cf6"/><stop offset="100%" stop-color="#7c3aed"/></linearGradient></defs><circle cx="50" cy="50" r="50" fill="url(#g)"/><text x="50" y="50" font-family="Arial,sans-serif" font-size="45" font-weight="bold" fill="white" text-anchor="middle" dominant-baseline="central">${inicial}</text></svg>`;
    return 'data:image/svg+xml;base64,' + btoa(unescape(encodeURIComponent(svg)));
}

function formatarDataBR(dataStr) {
    if (!dataStr) return '-';
    const d = new Date(dataStr + 'T00:00:00');
    return d.toLocaleDateString('pt-BR');
}

// ============================================
// 🚀 FETCH COM TIMEOUT E RETRY
// ============================================
async function fetchComRetry(url, options = {}, timeoutMs = 45000, tentativas = 2) {
    for (let i = 1; i <= tentativas; i++) {
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), timeoutMs);

        try {
            const response = await fetch(url, { ...options, signal: controller.signal });
            clearTimeout(timeoutId);

            if (!response.ok && [502, 503, 504].includes(response.status)) {
                throw new Error(`Servidor acordando (${response.status})`);
            }
            return response;
        } catch (error) {
            clearTimeout(timeoutId);
            const isLastTry = (i === tentativas);
            
            if (isLastTry || (error.message.includes('acordando') === false && error.name !== 'AbortError')) {
                if (error.name === 'AbortError') throw new Error(`Tempo esgotado (${timeoutMs / 1000}s)`);
                throw error;
            }
            await new Promise(r => setTimeout(r, 3000));
        }
    }
}

// ============================================
// 🍞 TOAST
// ============================================
function mostrarToastConcluido(mensagem, tipo = 'info') {
    const msg = String(mensagem || '');
    let tipoFinal = tipo;
    
    if (msg.trim().startsWith('✅')) tipoFinal = 'success';
    else if (msg.trim().startsWith('❌') || msg.trim().startsWith('⚠️')) tipoFinal = msg.trim().startsWith('⚠️') ? 'warning' : 'error';
    
    const cores = { success: '#10b981', error: '#ef4444', warning: '#f59e0b', info: '#8b5cf6' };
    const icons = { success: 'fa-check-circle', error: 'fa-times-circle', warning: 'fa-exclamation-triangle', info: 'fa-info-circle' };
    
    const toast = document.createElement('div');
    toast.style.cssText = `position: fixed; bottom: 20px; right: 20px; background: ${cores[tipoFinal] || cores.info}; color: white; padding: 12px 20px; border-radius: 10px; box-shadow: 0 8px 24px rgba(0,0,0,0.2); z-index: 99999; font-size: 14px; font-weight: 600; display: flex; align-items: center; gap: 10px; animation: slideInRight 0.3s ease-out; max-width: 400px;`;
    toast.innerHTML = `<i class="fas ${icons[tipoFinal] || icons.info}"></i> ${msg}`;
    
    if (!document.getElementById('toastAnimation')) {
        const style = document.createElement('style');
        style.id = 'toastAnimation';
        style.textContent = `@keyframes slideInRight { from { transform: translateX(100%); opacity: 0; } to { transform: translateX(0); opacity: 1; } } @keyframes slideOutRight { from { transform: translateX(0); opacity: 1; } to { transform: translateX(100%); opacity: 0; } }`;
        document.head.appendChild(style);
    }
    
    document.body.appendChild(toast);
    setTimeout(() => { toast.style.animation = 'slideOutRight 0.3s ease-in'; setTimeout(() => toast.remove(), 300); }, 3500);
}

function isWebView() {
    return /wv|WebView|Android.*Version\/[\d.]+.*Chrome/i.test(navigator.userAgent) || (typeof window.AppInventor !== 'undefined');
}

function mostrarNotificacaoInterna(mensagem, tipo = 'info') {
    if (!isWebView()) { mostrarToastConcluido(mensagem); return; }
    const modal = document.createElement('div');
    modal.style.cssText = `position: fixed; top: 0; left: 0; width: 100%; height: 100%; background: rgba(0,0,0,0.6); display: flex; align-items: center; justify-content: center; z-index: 999999; padding: 20px; box-sizing: border-box;`;
    const icones = { success: '✅', error: '❌', warning: '⚠️', info: 'ℹ️' };
    const cores = { success: '#10b981', error: '#dc2626', warning: '#f59e0b', info: '#8b5cf6' };
    modal.innerHTML = `<div style="background: white; border-radius: 16px; padding: 25px; max-width: 380px; width: 100%; box-shadow: 0 20px 60px rgba(0,0,0,0.3); text-align: center;"><div style="font-size: 48px; margin-bottom: 15px;">${icones[tipo] || 'ℹ️'}</div><p style="margin: 0 0 20px; color: #374151; font-size: 15px; line-height: 1.5; white-space: pre-line;">${mensagem}</p><button onclick="this.closest('div').parentElement.remove()" style="width: 100%; padding: 12px; background: ${cores[tipo] || cores.info}; color: white; border: none; border-radius: 10px; font-size: 14px; font-weight: 600; cursor: pointer;">OK</button></div>`;
    document.body.appendChild(modal);
}

function confirmarInterno(mensagem) {
    return new Promise((resolve) => {
        const old = document.getElementById('confirmInternoModal');
        if (old) old.remove();
        const modalHtml = `<div class="modal fade" id="confirmInternoModal" tabindex="-1" data-bs-backdrop="static"><div class="modal-dialog modal-dialog-centered"><div class="modal-content"><div class="modal-header" style="background: linear-gradient(135deg, #8b5cf6, #7c3aed); color: white;"><h5 class="modal-title"><i class="fas fa-question-circle"></i> Confirmação</h5></div><div class="modal-body" style="white-space: pre-line; font-size: 15px;">${escapeHTML(mensagem)}</div><div class="modal-footer"><button type="button" class="btn btn-secondary" id="btnCancelarConfirmInterno"><i class="fas fa-times"></i> Cancelar</button><button type="button" class="btn btn-danger" id="btnConfirmarConfirmInterno"><i class="fas fa-check"></i> Confirmar</button></div></div></div></div>`;
        document.body.insertAdjacentHTML('beforeend', modalHtml);
        const modalEl = document.getElementById('confirmInternoModal');
        const modal = new bootstrap.Modal(modalEl);
        modal.show();
        const finalizar = (resultado) => { modal.hide(); setTimeout(() => modalEl.remove(), 300); resolve(resultado); };
        document.getElementById('btnConfirmarConfirmInterno').addEventListener('click', () => finalizar(true));
        document.getElementById('btnCancelarConfirmInterno').addEventListener('click', () => finalizar(false));
    });
}

async function logout() {
    const confirmar = await confirm('Tem certeza que deseja sair?');
    if (confirmar) { localStorage.removeItem('auth_token'); localStorage.removeItem('user_data'); window.location.href = '/login.html'; }
}

// ============================================
// INIT
// ============================================

document.addEventListener('DOMContentLoaded', async () => {
    
    // 🆕 MODO ASSINATURA (URL ?assinatura=UUID)
    const modoAssinatura = new URLSearchParams(window.location.search).get('assinatura');
    if (modoAssinatura) {
        await mostrarTelaAssinatura(modoAssinatura);
        return;
    }
    
    // 🆕 VERIFICA SE VEIO COM ?verificar=ID
    const verificarAtendimentoId = new URLSearchParams(window.location.search).get('verificar');
    
    if (!token) { 
        window.location.href = '/login.html'; 
        return; 
    }
    
    const userData = JSON.parse(localStorage.getItem('user_data') || '{}');
    const allowedRoles = ['assistente-social', 'super_admin', 'admin'];
    if (!allowedRoles.includes(userData.role)) {
        mostrarToastConcluido('Acesso negado.', 'error');
        window.location.href = '/login.html';
        return;
    }
    
    safeSetText('userName', userData.nome || 'Usuário');
    safeSetText('dataAtual', new Date().toLocaleDateString('pt-BR'));
    atualizarStatusNotificacao();
    
    // 🚀 PRIORIDADE 1: Câmera abre primeiro
    await iniciarScannerAutomatico();
    
    // 🚀 PRIORIDADE 2: Carrega o resto em background (cascata)
    setTimeout(async () => {
        try { await carregarFotoPerfil(); } catch (e) {}
        setTimeout(() => carregarTurmasParaManual(), 300);
        setTimeout(() => carregarTurmasParaRelatorio(), 600);
        setTimeout(() => carregarAtendimentosAtivos(), 900);
        setTimeout(() => carregarDashboard(), 1200);
        setTimeout(() => carregarLembretes(), 1500);
    }, 100);
    
    setTimeout(() => inicializarAssinatura(), 800);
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
    
    // 🔄 Polling inteligente
    setInterval(() => {
        if (__scannerIniciando) return;
        if (safeGet('ativos')?.classList.contains('active')) carregarAtendimentosAtivos();
        if (safeGet('dashboard')?.classList.contains('active')) carregarDashboard();
        carregarLembretes();
    }, 45000);
    
    setInterval(() => {
        if (__lembretesAtuais && __lembretesAtuais.length > 0) {
            atualizarBadgeComUrgencia();
            verificarLembretesNotificar();
        }
    }, 60000);
    
    // 🆕 Polling de atendimentos +24h (a cada 1 min)
    setTimeout(() => atualizarContadorAtendimentosAntigos(), 5000);
    setInterval(() => atualizarContadorAtendimentosAntigos(), 60000);
    
    // 🆕 Se veio com ?verificar=ID, abre modal direto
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

window.addEventListener('beforeunload', () => {
    pararScannerAutomatico();
    pararMonitoramentoSessao('assistenteSocial');
    window.removeEventListener('resize', handleResizeCanvasTela);
});

// ============================================
// EXPORTS
// ============================================

// ============================================
// EXPORTAR GLOBAIS
// ============================================
window.selecionarTipo = selecionarTipo;

window.registrarOcorrencia = registrarOcorrencia;

window.limparTela = limparTela;

window.abrirFinalizacao = abrirFinalizacao;

window.confirmarFinalizacao = confirmarFinalizacao;

window.abrirRemarcar = abrirRemarcar;

window.confirmarRemarcacao = confirmarRemarcacao;

window.abrirFinalizacaoRemarcacao = abrirFinalizacaoRemarcacao;

window.confirmarFinalizacaoRemarcacao = confirmarFinalizacaoRemarcacao;

window.abrirRemarcarPorRemarcacao = abrirRemarcarPorRemarcacao;

window.excluirAtendimento = excluirAtendimento;

window.excluirAtendimentoConcluido = excluirAtendimentoConcluido;

window.verAtendimento = verAtendimento;

window.fecharVerAtendimento = fecharVerAtendimento;

window.toggleRelatorioFiltros = toggleRelatorioFiltros;

window.carregarRelatorio = carregarRelatorio;

window.exportarCSV = exportarCSV;

window.logout = logout;

window.selecionarAlunoAutocomplete = selecionarAlunoAutocomplete;

window.limparAssinatura = limparAssinatura;

window.inicializarAssinatura = inicializarAssinatura;

window.obterAssinaturaBase64 = obterAssinaturaBase64;

window.carregarLembretes = carregarLembretes;

window.toggleFiltrosAvancados = toggleFiltrosAvancados;

window.limparFiltrosAndamento = limparFiltrosAndamento;

window.limparFiltroIndividual = limparFiltroIndividual;

window.carregarAtendimentosConcluidos = carregarAtendimentosConcluidos;

window.limparFiltrosConcluidos = limparFiltrosConcluidos;

window.abrirExclusaoEmMassa = abrirExclusaoEmMassa;

window.confirmarExclusaoMassa = confirmarExclusaoMassa;

window.imprimirAtendimento = imprimirAtendimento;

window.mostrarToastConcluido = mostrarToastConcluido;

window.abrirNotificacoes = abrirNotificacoes;

window.abrirNotificacao = abrirNotificacao;

window.marcarTodasLidas = marcarTodasLidas;

window.limparMinhasNotificacoes = limparMinhasNotificacoes;

window.fecharNotificacoes = fecharNotificacoes;

window.mostrarNotificacaoInterna = mostrarNotificacaoInterna;

window.confirmarInterno = confirmarInterno;

window.exportarPDF = exportarPDF;

window.habilitarBotoesRelatorioAS = habilitarBotoesRelatorioAS;

window.gerarHTMLRelatorioAS = gerarHTMLRelatorioAS;

window.finalizarAposSucesso = finalizarAposSucesso;

window.assistenteSocial = {
    toggleNecessitaAssinatura,
    abrirModalAssinatura,
    fecharModalAssinatura,
    reabrirModalAssinatura,
    copiarLinkAssinatura,
    cancelarSessaoAssinatura,
    refazerAssinatura,
    mostrarTelaAssinatura,
    limparAssinaturaTela,
    salvarAssinaturaTela
};

window.mostrarCanvasAssinaturaInline = mostrarCanvasAssinaturaInline;

window.voltarParaQRCode = voltarParaQRCode;

window.limparCanvasInline = limparCanvasInline;

window.salvarAssinaturaInline = salvarAssinaturaInline;

window.abrirModalVerificacao24h = abrirModalVerificacao24h;

window.verificarAtendimento24h = verificarAtendimento24h;

window.atualizarContadorAtendimentosAntigos = atualizarContadorAtendimentosAntigos;