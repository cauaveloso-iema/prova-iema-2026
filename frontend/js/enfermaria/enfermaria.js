// frontend/js/enfermaria.js — núcleo do painel da Enfermaria (proteções, estado, utilitários, init, exports)
// Os módulos ficam em frontend/js/enfermaria/ e são carregados ANTES deste arquivo.
// ⚠️ Este arquivo precisa ser o ÚLTIMO da lista: o init registra o DOMContentLoaded principal e os exports usam funções dos módulos.

// ============================================
// PROTECOES
// ============================================

// ============================================
// ENFERMARIA - SISTEMA DE ATENDIMENTOS
// Modo Automático (QR) + Modo Manual (Clique direto no aluno)
// 🚀 VERSÃO OTIMIZADA: Câmera rápida, Retry automático
// ============================================

// ============================================
// 🚫 BLOQUEAR ALERTS NATIVOS (KODULAR/WEBVIEW)
// ============================================
window.alert = function(mensagem) {
    if (typeof window.mostrarToast === 'function') {
        window.mostrarToast(String(mensagem), 'info', 4000);
    }
};

window.confirm = function(mensagem) {
    return true;
};

window.prompt = function(mensagem, valorPadrao) {
    return null;
};

// ============================================
// ESTADO
// ============================================

let token = localStorage.getItem('auth_token');

let currentAluno = null;

let currentAtendimento = null;

let relatorioData = null;

let dashboardCharts = {};

// Scanner Auto
let scannerAuto = null;

let scannerAutoAtivo = false;

let __scannerIniciando = false;

// Estado
let modoAtual = 'automatico';

let turmasDisponiveis = [];

let alunosPorTurma = [];

let __atendimentosRecentes = [];

// Paginação
let __atendimentosRecentesPaginacao = {
    page: 1,
    total: 0,
    pages: 1,
    limit: 20
};

// Controle de carga
let __carregandoRecentes = false;

let __ultimaCargaRecentes = 0;

const CACHE_RECENTES_MS = 5000;

// Cache de turmas
let __turmasCache = { dados: null, timestamp: 0 };

const __TURMAS_CACHE_MS = 60000;

// ============================================
// 🆕 RASCUNHO DE ATENDIMENTO EM ANDAMENTO
// ============================================
const RASCUNHO_KEY = 'enfermaria_rascunho_atendimento';

const RASCUNHO_VERSAO = 1;

const RASCUNHO_INTERVALO_MS = 800;

let __rascunhoTimer = null;

let __rascunhoRestaurando = false;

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

function gerarAvatarSVG(nome) {
    const inicial = (nome || '?').charAt(0).toUpperCase();
    const svg = `
        <svg xmlns="http://www.w3.org/2000/svg" width="100" height="100" viewBox="0 0 100 100">
            <defs>
                <linearGradient id="grad" x1="0%" y1="0%" x2="100%" y2="100%">
                    <stop offset="0%" style="stop-color:#10b981;stop-opacity:1" />
                    <stop offset="100%" style="stop-color:#059669;stop-opacity:1" />
                </linearGradient>
            </defs>
            <circle cx="50" cy="50" r="50" fill="url(#grad)"/>
            <text x="50" y="50" font-family="Arial, sans-serif" font-size="45" font-weight="bold" 
                  fill="white" text-anchor="middle" dominant-baseline="central">${inicial}</text>
        </svg>
    `;
    return 'data:image/svg+xml;base64,' + btoa(unescape(encodeURIComponent(svg)));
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
// MODAL DE CONFIRMAÇÃO CUSTOMIZADO
// ============================================
function confirmar(mensagem) {
    return new Promise((resolve) => {
        const oldModal = document.getElementById('modalConfirmacao');
        if (oldModal) oldModal.remove();
        
        const modalHtml = `
            <div class="modal fade" id="modalConfirmacao" tabindex="-1" data-bs-backdrop="static">
                <div class="modal-dialog modal-dialog-centered">
                    <div class="modal-content">
                        <div class="modal-header" style="background: linear-gradient(135deg, #ef4444, #dc2626); color: white;">
                            <h5 class="modal-title"><i class="fas fa-exclamation-triangle"></i> Confirmação</h5>
                        </div>
                        <div class="modal-body" style="white-space: pre-line; font-size: 15px;">
                            ${escapeHTML(mensagem)}
                        </div>
                        <div class="modal-footer">
                            <button type="button" class="btn btn-secondary" id="btnCancelarConfirmacao">
                                <i class="fas fa-times"></i> Cancelar
                            </button>
                            <button type="button" class="btn btn-danger" id="btnConfirmarConfirmacao">
                                <i class="fas fa-check"></i> Confirmar
                            </button>
                        </div>
                    </div>
                </div>
            </div>
        `;
        
        document.body.insertAdjacentHTML('beforeend', modalHtml);
        
        const modalEl = document.getElementById('modalConfirmacao');
        const modal = new bootstrap.Modal(modalEl);
        modal.show();
        
        const finalizar = (resultado) => {
            modal.hide();
            setTimeout(() => modalEl.remove(), 300);
            resolve(resultado);
        };
        
        document.getElementById('btnConfirmarConfirmacao').addEventListener('click', () => finalizar(true));
        document.getElementById('btnCancelarConfirmacao').addEventListener('click', () => finalizar(false));
        
        modalEl.addEventListener('hidden.bs.modal', () => {
            if (!modalEl.dataset.resolvido) {
                resolve(false);
            }
        });
    });
}

// ============================================
// TOAST CUSTOMIZADO
// ============================================
window.mostrarToast = function(mensagem, tipo = 'info', duracao = 3000) {
    const anterior = document.getElementById('toastCustom');
    if (anterior) anterior.remove();
    
    const cores = {
        success: { bg: '#10b981', icone: 'fa-check-circle' },
        error:   { bg: '#ef4444', icone: 'fa-exclamation-circle' },
        warning: { bg: '#f59e0b', icone: 'fa-exclamation-triangle' },
        info:    { bg: '#3b82f6', icone: 'fa-info-circle' }
    };
    
    const cor = cores[tipo] || cores.info;
    
    const toast = document.createElement('div');
    toast.id = 'toastCustom';
    toast.style.cssText = `
        position: fixed;
        top: 20px;
        left: 50%;
        transform: translateX(-50%) translateY(-100px);
        background: ${cor.bg};
        color: white;
        padding: 14px 22px;
        border-radius: 10px;
        box-shadow: 0 6px 24px rgba(0,0,0,0.2);
        z-index: 99999;
        display: flex;
        align-items: center;
        gap: 10px;
        font-family: -apple-system, sans-serif;
        font-size: 14px;
        font-weight: 500;
        max-width: 90%;
        transition: transform 0.3s ease;
    `;
    
    toast.innerHTML = `
        <i class="fas ${cor.icone}" style="font-size: 18px;"></i>
        <span>${escapeHTML(mensagem)}</span>
    `;
    
    document.body.appendChild(toast);
    
    setTimeout(() => {
        toast.style.transform = 'translateX(-50%) translateY(0)';
    }, 50);
    
    setTimeout(() => {
        toast.style.transform = 'translateX(-50%) translateY(-100px)';
        setTimeout(() => toast.remove(), 300);
    }, duracao);
};

window.logout = function() {
    const confirmarAcao = confirm('Tem certeza que deseja sair do sistema?');
    if (confirmarAcao) {
        localStorage.removeItem('auth_token');
        localStorage.removeItem('user_data');
        window.location.href = '/login.html';
    }
};

// ============================================
// INIT
// ============================================

// ============================================
// INICIALIZAÇÃO
// ============================================
document.addEventListener('DOMContentLoaded', async () => {
    if (!token) { window.location.href = '/login.html'; return; }
    
    const userData = JSON.parse(localStorage.getItem('user_data') || '{}');
    const allowedRoles = ['enfermaria', 'super_admin', 'admin'];
    
    if (!allowedRoles.includes(userData.role)) {
        if (typeof window.mostrarToast === 'function') window.mostrarToast('Acesso negado.');
        window.location.href = '/login.html';
        return;
    }
    
    const verificarAtendimentoId = new URLSearchParams(window.location.search).get('verificar');
    
    safeSetText('userName', userData.nome || 'Usuário');
    safeSetText('dataAtual', new Date().toLocaleDateString('pt-BR'));
    
    await iniciarScannerAutomatico();
    
    setTimeout(async () => {
        try { await carregarFotoPerfil(); } catch (e) {}
        setTimeout(() => carregarTurmasParaManual(), 300);
        setTimeout(() => carregarTurmasParaDashboardRecentes(), 600);
        setTimeout(() => carregarTurmasParaRelatorio(), 900);
        setTimeout(() => carregarAtendimentosAtivos(), 1200);
        setTimeout(() => carregarDashboard(), 1500);
    }, 100);

    // 🆕 RASCUNHO: vincula auto-save e mostra banner se existir
    setTimeout(async () => {
        vincularAutoSaveRascunho();
        const rascunho = obterRascunho();
        // 📅 Em ano só de consulta não oferece restaurar rascunho (não dá para registrar)
        if (rascunho && !(await registroBloqueadoPorAno())) mostrarBannerRascunho(rascunho);
    }, 1000);
    
    setTimeout(() => atualizarContadorAtendimentosAntigos(), 3000);
    setInterval(() => atualizarContadorAtendimentosAntigos(), 60000);
    
    setInterval(() => {
        if (safeGet('ativos')?.classList.contains('active')) carregarAtendimentosAtivos();
        if (safeGet('dashboard')?.classList.contains('active')) carregarDashboard();
    }, 45000);
    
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
        configurarFiltrosAtendimentosRecentes();
        carregarAtendimentosRecentes(1);
        atualizarContadorAtendimentosAntigos();
    });
    
    safeGet('ativos-tab')?.addEventListener('shown.bs.tab', () => {
        carregarAtendimentosAtivos();
        atualizarContadorAtendimentosAntigos();
    });
    
    safeGet('modoAutomaticoBtn')?.addEventListener('click', () => setModo('automatico'));
    safeGet('modoManualBtn')?.addEventListener('click', () => setModo('manual'));
    safeGet('filtroTurmaManual')?.addEventListener('change', () => carregarAlunosPorTurma());
    safeGet('filtroBuscaManual')?.addEventListener('input', () => filtrarAlunosManual());
    
    document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape' && currentAluno) {
            limparTela();
            if (modoAtual === 'automatico') reiniciarScannerAutomatico();
        }
    });
});

window.addEventListener('beforeunload', () => { pararScannerAutomatico(); });

// ============================================
// EXPORTS
// ============================================

// ============================================
// EXPORTAR FUNÇÕES GLOBAIS (Para o HTML encontrar)
// ============================================
window.toggleOutrosCampos = toggleOutrosCampos;

window.registrarEntrada = registrarEntrada;

window.registrarSaida = registrarSaida;

window.carregarRelatorio = carregarRelatorio;

window.exportarCSV = exportarCSV;

window.exportarPDF = exportarPDF;

window.toggleRelatorioFiltros = toggleRelatorioFiltros;

window.verAtendimento = verAtendimento;

window.fecharVerAtendimento = fecharVerAtendimento;

window.editarAtendimento = editarAtendimento;

window.salvarEdicaoAtendimento = salvarEdicaoAtendimento;

window.excluirAtendimento = excluirAtendimento;

window.finalizarAtendimentoAtivo = finalizarAtendimentoAtivo;

window.imprimirAtendimentosAtivos = imprimirAtendimentosAtivos;

window.imprimirAtendimentoIndividual = imprimirAtendimentoIndividual;

window.carregarNotificacoesHeader = carregarNotificacoesHeader;

window.abrirNotificacaoEnfermaria = abrirNotificacaoEnfermaria;

window.atualizarBadgeNotificacoes = atualizarBadgeNotificacoes;

window.marcarTodasLidas = marcarTodasLidas;

window.limparMinhasNotificacoes = limparMinhasNotificacoes;

window.abrirMenuNotificacoesSeguro = abrirMenuNotificacoesSeguro;

window.fecharNotificacoes = fecharNotificacoes;

window.marcarNotificacaoLidaHeader = marcarNotificacaoLidaHeader;

window.carregarAtendimentosRecentes = carregarAtendimentosRecentes;

window.verAtendimento = verAtendimento;

window.editarAtendimento = editarAtendimento;

window.imprimirAtendimentoIndividual = imprimirAtendimentoIndividual;

window.excluirAtendimento = excluirAtendimento;

window.abrirModalVerificacao24h = abrirModalVerificacao24h;

window.verificarAtendimento24h = verificarAtendimento24h;

window.atualizarContadorAtendimentosAntigos = atualizarContadorAtendimentosAntigos;

window.formatarTempoAtendimentoFront = formatarTempoAtendimentoFront;

window.carregarTurmasParaDashboardRecentes = carregarTurmasParaDashboardRecentes;

window.confirmar = confirmar;