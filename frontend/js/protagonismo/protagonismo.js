// frontend/js/protagonismo.js — núcleo do painel do Protagonismo (proteções, estado, utilitários, init)
// Os módulos ficam em frontend/js/protagonismo/ e são carregados ANTES deste arquivo.
// ⚠️ Este arquivo precisa ser o ÚLTIMO da lista: o init chama inicializarPainel() assim que carrega.

// ============================================
// PROTECOES
// ============================================

// ✅ renomeado para evitar conflito com o ID

// ============================================
// 🛡️ PROTEÇÃO CONTRA alert() NATIVO (Kodular)
// ============================================
(function protegerContraAlertNativo() {
    const alertOriginal = window.alert;
    
    window.alert = function(mensagem) {
        const isWebView = /wv|WebView|Android.*Version\/[\d.]+.*Chrome/i.test(navigator.userAgent) ||
                          (typeof window.AppInventor !== 'undefined');
        
        if (!isWebView) {
            console.log('%c[ALERT] ' + mensagem, 'background:#f59e0b;color:white;padding:4px 8px;border-radius:4px;');
            return;
        }
        
        try {
            const modal = document.createElement('div');
            modal.style.cssText = `
                position: fixed; top: 0; left: 0; width: 100%; height: 100%;
                background: rgba(0,0,0,0.6); display: flex; align-items: center;
                justify-content: center; z-index: 999999; padding: 20px;
                box-sizing: border-box;
            `;
            modal.innerHTML = `
                <div style="background:white;border-radius:16px;padding:25px;max-width:380px;
                            width:100%;box-shadow:0 20px 60px rgba(0,0,0,0.3);text-align:center;">
                    <div style="font-size:48px;margin-bottom:15px;">ℹ️</div>
                    <p style="margin:0 0 20px;color:#374151;font-size:15px;
                              line-height:1.5;white-space:pre-line;">${String(mensagem)}</p>
                    <button onclick="this.closest('div').parentElement.remove()"
                            style="width:100%;padding:12px;background:#f97316;color:white;
                                   border:none;border-radius:10px;font-size:14px;
                                   font-weight:600;cursor:pointer;">OK</button>
                </div>
            `;
            document.body.appendChild(modal);
        } catch (e) {
            console.log('[ALERT-FALLBACK]', mensagem);
        }
    };
    
    console.log('🛡️ [Proteção] window.alert foi sobrescrito para não travar no Kodular');
})();

// ============================================
// ESTADO
// ============================================

// ============================================
// PROTAGONISMO - PAINEL ADMINISTRATIVO
// ✅ VERSÃO CORRIGIDA - Inicialização à prova de falhas
// ============================================

let token = localStorage.getItem('auth_token');

let userData = {};

let clubesData = [];

let tutoresData = [];

let candidatosData = [];

let cursosList = [];

let turmasList = [];

let vinculosCursoTurma = {};

let clubeEditandoId = null;

let tutorEditandoId = null;

let modalClube = null;

let modalTutor = null;

let modalCandidato = null;

let chartTopClubesInstance = null;

// ============================================
// QR CODE DO LINK PÚBLICO
// ============================================
let modalQRCode = null;

// ============================================
// 🔔 SISTEMA DE NOTIFICAÇÕES INTERNAS
// ============================================

let notificacoesInterval;

let __totalNaoLidasServidor = null;

let __notificacoesCache = [];

// ============================================
// UTILITARIOS
// ============================================

// ============================================
// HELPERS
// ============================================
function safeGet(id) { return document.getElementById(id); }

function safeSetText(id, value) { const el = safeGet(id); if (el) el.textContent = value; }

function escapeHTML(str) {
    if (typeof str !== 'string') return '';
    return str.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
              .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

function gerarAvatarSVG(nome) {
    const inicial = (nome || '?').charAt(0).toUpperCase();
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="100" height="100" viewBox="0 0 100 100"><defs><linearGradient id="g" x1="0%" y1="0%" x2="100%" y2="100%"><stop offset="0%" stop-color="#f97316"/><stop offset="100%" stop-color="#ea580c"/></linearGradient></defs><circle cx="50" cy="50" r="50" fill="url(#g)"/><text x="50" y="50" font-family="Arial,sans-serif" font-size="45" font-weight="bold" fill="white" text-anchor="middle" dominant-baseline="central">${inicial}</text></svg>`;
    return 'data:image/svg+xml;base64,' + btoa(unescape(encodeURIComponent(svg)));
}

function mostrarToast(mensagem, tipo = 'info') {
    const cores = {
        success: '#10b981',
        error: '#ef4444',
        info: '#3b82f6',
        warning: '#f59e0b'
    };
    
    const toast = document.createElement('div');
    toast.style.cssText = `
        position: fixed; bottom: 20px; right: 20px; z-index: 99999;
        background: ${cores[tipo] || cores.info};
        color: white; padding: 14px 24px; border-radius: 12px;
        box-shadow: 0 8px 24px rgba(0,0,0,0.2);
        font-weight: 500; font-size: 14px;
        display: flex; align-items: center; gap: 10px;
        animation: slideIn 0.3s ease;
    `;
    toast.innerHTML = `<i class="fas fa-check-circle"></i> ${escapeHTML(mensagem)}`;
    
    document.body.appendChild(toast);
    setTimeout(() => toast.remove(), 3000);
}

async function logout() {
    const confirmar = await confirm('Tem certeza que deseja sair do sistema?');
    if (confirmar) {
        localStorage.removeItem('auth_token');
        localStorage.removeItem('user_data');
        window.location.href = '/login.html';
    }
}

function isWebView() {
    return /wv|WebView|Android.*Version\/[\d.]+.*Chrome/i.test(navigator.userAgent) ||
           (typeof window.AppInventor !== 'undefined');
}

function mostrarNotificacao(mensagem, tipo = 'info') {
    if (!isWebView()) {
        mostrarToast(mensagem);
        return;
    }
    
    const modal = document.createElement('div');
    modal.style.cssText = `
        position: fixed;
        top: 0; left: 0; width: 100%; height: 100%;
        background: rgba(0,0,0,0.6);
        display: flex;
        align-items: center;
        justify-content: center;
        z-index: 999999;
        padding: 20px;
        box-sizing: border-box;
    `;
    
    const icones = { success: '✅', error: '❌', warning: '⚠️', info: 'ℹ️' };
    const cores = { success: '#10b981', error: '#dc2626', warning: '#f59e0b', info: '#3b82f6' };
    
    modal.innerHTML = `
        <div style="
            background: white;
            border-radius: 16px;
            padding: 25px;
            max-width: 380px;
            width: 100%;
            box-shadow: 0 20px 60px rgba(0,0,0,0.3);
            text-align: center;
        ">
            <div style="font-size: 48px; margin-bottom: 15px;">${icones[tipo] || 'ℹ️'}</div>
            <p style="margin: 0 0 20px; color: #374151; font-size: 15px; line-height: 1.5; white-space: pre-line;">
                ${mensagem}
            </p>
            <button onclick="this.closest('div').parentElement.remove()" style="
                width: 100%;
                padding: 12px;
                background: ${cores[tipo] || cores.info};
                color: white;
                border: none;
                border-radius: 10px;
                font-size: 14px;
                font-weight: 600;
                cursor: pointer;
            ">OK</button>
        </div>
    `;
    
    document.body.appendChild(modal);
}

function confirmar(mensagem) {
    return new Promise((resolve) => {
        const oldModal = document.getElementById('modalConfirmacao');
        if (oldModal) oldModal.remove();
        
        const modalHtml = `
            <div class="modal fade" id="modalConfirmacao" tabindex="-1" data-bs-backdrop="static">
                <div class="modal-dialog modal-dialog-centered">
                    <div class="modal-content">
                        <div class="modal-header" style="background: linear-gradient(135deg, #f97316, #ea580c); color: white;">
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
// INIT
// ============================================

// ============================================
// ✅ INICIALIZAÇÃO À PROVA DE FALHAS
// ============================================
async function inicializarPainel() {
    console.log('🚀 [protagonismo] iniciando painel...');
    
    try {
        // 1) Validações básicas
        if (!token) {
            console.warn('⚠️ Sem token → redirecionando para login');
            window.location.href = '/login.html';
            return;
        }
        
        userData = JSON.parse(localStorage.getItem('user_data') || '{}');
        const allowedRoles = ['protagonismo', 'super_admin', 'admin'];
        
        if (!allowedRoles.includes(userData.role)) {
            console.warn('⚠️ Role inválido:', userData.role);
            if (typeof mostrarToast === 'function') mostrarToast('Acesso negado.');
            window.location.href = '/login.html';
            return;
        }
        
        // 2) Atualiza cabeçalho
        try {
            const elNome = document.getElementById('userName');
            if (elNome) elNome.textContent = userData.nome || 'Protagonismo';
            
            const elData = document.getElementById('dataAtual');
            if (elData) elData.textContent = new Date().toLocaleDateString('pt-BR');
            
            const linkPublico = window.location.origin + '/protagonismo-publico.html';
            const inputLink = document.getElementById('linkPublicoInput');
            if (inputLink) inputLink.value = linkPublico;
        } catch (e) {
            console.error('❌ Erro no cabeçalho:', e);
        }
        
        // 3) Modais (Bootstrap)
        try {
            if (typeof bootstrap !== 'undefined' && bootstrap.Modal) {
                const elClube = document.getElementById('modalClube');
                const elTutor = document.getElementById('modalTutor');
                const elCand = document.getElementById('modalCandidato');
                
                if (elClube) modalClube = new bootstrap.Modal(elClube);
                if (elTutor) modalTutor = new bootstrap.Modal(elTutor);
                if (elCand) modalCandidato = new bootstrap.Modal(elCand);
                console.log('✅ Modais prontos');
            } else {
                console.warn('⚠️ Bootstrap não disponível ainda');
            }
        } catch (e) {
            console.error('❌ Erro nos modais:', e);
        }
        
        // 4) Carrega dados em PARALELO (com timeout de 15s cada)
        const tarefas = [
            { nome: 'Foto',       fn: carregarFotoPerfil },
            { nome: 'Cursos',     fn: carregarCursosTurmas },
            { nome: 'Stats',      fn: carregarEstatisticas },
            { nome: 'Config',     fn: carregarConfiguracao },
            { nome: 'Clubes',     fn: carregarClubes },
            { nome: 'Tutores',    fn: carregarTutores },
            { nome: 'Candidatos', fn: carregarCandidatos }
        ];
        
        const resultados = await Promise.allSettled(
            tarefas.map(t => 
                Promise.race([
                    t.fn(),
                    new Promise((_, rej) => 
                        setTimeout(() => rej(new Error(`${t.nome} timeout 15s`)), 15000)
                    )
                ])
            )
        );
        
        resultados.forEach((r, i) => {
            if (r.status === 'fulfilled') {
                console.log(`✅ ${tarefas[i].nome} carregado`);
            } else {
                console.error(`❌ ${tarefas[i].nome} falhou:`, r.reason?.message || r.reason);
            }
        });
        
        // 5) Preenche selects auxiliares
        try {
            preencherSelectsAuxiliares();
        } catch (e) {
            console.error('❌ Erro nos selects:', e);
        }
        
        // 6) Listeners das abas
        const abas = {
            'aba-clubes':     carregarClubes,
            'aba-inscricoes': carregarInscricoes,
            'aba-tutoria':    carregarTutores,
            'aba-candidatos': carregarCandidatos,
            'aba-eleicao':    carregarResultadosEleicao
        };
        
        Object.entries(abas).forEach(([id, fn]) => {
            const el = document.getElementById(id);
            if (el) {
                el.addEventListener('shown.bs.tab', () => {
                    try { fn(); } catch (e) { console.error(`Erro aba ${id}:`, e); }
                });
            }
        });
        
        console.log('🎉 [protagonismo] painel inicializado com sucesso');
        
    } catch (e) {
        console.error('❌ ERRO FATAL na inicialização:', e);
    }
}

// Dispara no DOMContentLoaded OU imediatamente se já carregou
if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', inicializarPainel);
} else {
    console.log('⚡ DOM já pronto, executando inicializarPainel direto');
    inicializarPainel();
}

// ============================================
// EXPORTS
// ============================================

// ============================================
// EXPORTAR FUNÇÕES GLOBAIS
// ============================================
window.abrirModalClube = abrirModalClube;

window.editarClube = editarClube;

window.excluirClube = excluirClube;

window.salvarClube = salvarClube;

window.verInscricoesClube = verInscricoesClube;

window.abrirModalTutor = abrirModalTutor;

window.editarTutor = editarTutor;

window.excluirTutor = excluirTutor;

window.salvarTutor = salvarTutor;

window.abrirModalCandidato = abrirModalCandidato;

window.carregarAlunosTurma = carregarAlunosTurma;

window.excluirCandidato = excluirCandidato;

window.salvarCandidato = salvarCandidato;

window.abrirNotificacoes = abrirNotificacoes;

window.abrirNotificacao = abrirNotificacao;

window.marcarTodasLidas = marcarTodasLidas;

window.limparMinhasNotificacoes = limparMinhasNotificacoes;

window.fecharNotificacoes = fecharNotificacoes;

window.abrirMenuNotificacoesSeguro = abrirMenuNotificacoesSeguro;

window.carregarListaNotificacoes = carregarListaNotificacoes;

window.carregarNotificacoes = carregarNotificacoes;

window.atualizarBadgeUnificado = atualizarBadgeUnificado;

window.toggleUserMenu = toggleUserMenu;

window.excluirInscricao = excluirInscricao;

window.carregarInscricoes = carregarInscricoes;

window.carregarTutores = carregarTutores;

window.carregarCandidatos = carregarCandidatos;

window.carregarClubes = carregarClubes;

window.carregarEstatisticas = carregarEstatisticas;

window.carregarResultadosEleicao = carregarResultadosEleicao;

window.atualizarConfiguracao = atualizarConfiguracao;

window.abrirModalQRCode = abrirModalQRCode;

window.baixarQRCode = baixarQRCode;

window.imprimirQRCode = imprimirQRCode;

window.copiarLinkDoQR = copiarLinkDoQR;

window.copiarLinkPublico = copiarLinkPublico;

window.logout = logout;

window.mostrarToast = mostrarToast;

window.exportarPDFDashboard = exportarPDFDashboard;

window.exportarPDFClubes = exportarPDFClubes;

window.exportarPDFInscricoes = exportarPDFInscricoes;

window.exportarPDFTutores = exportarPDFTutores;

window.exportarPDFCandidatos = exportarPDFCandidatos;

window.exportarPDFEleicao = exportarPDFEleicao;

console.log('✅ [protagonismo.js] Todas as funções exportadas para window');
