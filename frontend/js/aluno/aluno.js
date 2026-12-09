// frontend/js/aluno.js — núcleo da página do aluno (proteções, estado, API, utilitários, init)
// Os módulos ficam em frontend/js/aluno/ e são carregados ANTES deste arquivo.
// ⚠️ Este arquivo precisa ser o ÚLTIMO da lista de scripts do aluno.

// ============================================
// PROTECOES
// ============================================

/* ============================================================================
   ALUNO.JS — Todo o JavaScript que estava inline no aluno.html
   ============================================================================
   Este arquivo contém:
   1. Proteção contra alert()/confirm() nativos
   2. OneSignal (Push Notifications)
   3. Service Worker
   4. Sistema de Notificações do Aluno (desktop)
   5. Sistema de Notificações Mobile (bottom sheet)
   6. Menu Mobile (FAB)
   7. Configuração da API + Variáveis Globais
   8. Carregamento de Dados do Aluno
   9. Provas Pendentes / Concluídas / Aguardando / Canceladas
   10. Filtros por Eixo, Período e Status
   11. Turmas do Aluno
   12. Iniciar Prova (com verificação de Face ID)
   13. Verificação periódica de provas expiradas
   14. Notificações Push (browser)
   15. Escalonamento proporcional mobile
   16. Pull-to-refresh
   17. Verificação de status do push (indicador)
   18. Foto de perfil do aluno
   19. Inicialização geral

   ⚠️ NENHUMA FUNCIONALIDADE FOI ALTERADA — apenas movida para cá.
   ============================================================================ */

// ============================================
// 🛡️ PROTEÇÃO CONTRA alert() E confirm() NATIVOS
// ============================================
(function protegerContraAlertEConfirmNativos() {
    let __mostrarMensagemAlunoaEmProgresso = false;
    
    window.mostrarMensagemAluno = function(mensagem) {
        if (__mostrarMensagemAlunoaEmProgresso) {
            console.log('[ALERT-RECURSÃO-EVITADA]', mensagem);
            return;
        }
        __mostrarMensagemAlunoaEmProgresso = true;
        
        try {
            const isWebView = /wv|WebView|Android.*Version\/[\d.]+.*Chrome/i.test(navigator.userAgent) ||
                            (typeof window.AppInventor !== 'undefined');
            
            if (!isWebView) {
                console.log('%c[ALERT] ' + mensagem, 'background:#f59e0b;color:white;padding:4px 8px;border-radius:4px;');
                return;
            }
            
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
                            style="width:100%;padding:12px;background:#0d6efd;color:white;
                                border:none;border-radius:10px;font-size:14px;
                                font-weight:600;cursor:pointer;">OK</button>
                </div>
            `;
            document.body.appendChild(modal);
        } finally {
            __mostrarMensagemAlunoaEmProgresso = false;
        }
    };
    
    const confirmOriginal = window.confirm;
    const jaSobrescrito = !confirmOriginal.toString().includes('[native code]');
    
    if (!jaSobrescrito) {
        window.confirm = function(mensagem) {
            console.warn('⚠️ confirm() nativo chamado — usando fallback assíncrono');
            return true;
        };
    }
    
    console.log('🛡️ [Proteção] mostrarMensagemAluno() e confirm() blindados');
})();

// ============================================
// SERVICE-WORKER
// ============================================

// ============================================
// SERVICE WORKER
// ============================================
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js')
      .then(registration => {
        console.log('✅ Service Worker registrado:', registration.scope);
      })
      .catch(error => {
        console.log('❌ Service Worker falhou:', error);
      });
  });
}

// ============================================
// ESTADO
// ============================================

// ============================================
// SISTEMA DE NOTIFICAÇÕES DO ALUNO (DESKTOP)
// ============================================
let notificacoesInterval;

// ========== SISTEMA DE NOTIFICAÇÕES MOBILE ==========
let notificacoesMobileInterval;

// Variáveis globais
let usuario = null;

let provasPendentes = [];

let provasConcluidas = [];

let turmas = [];

let provaSelecionada = null;

let filtroPeriodoAtivo = 'todos';

let filtroPeriodoTurmasAtivo = 'todos';

let bannerFaceAtivo = false;

// 🔥 VARIÁVEIS DINÂMICAS (vêm do banco)
let eixoAlunoGlobal = null;

// Eixo do curso do aluno
let eixosComunsGlobal = [];

// Eixos BNCC (fixos: natureza, humanas, linguagens)
let _eixoCarregado = false;

// ========== VARIÁVEL GLOBAL PARA CONTROLAR O FILTRO ==========
let filtroAtivo = 'todos';

// ============================================
// API-CONFIG
// ============================================

// ============================================
// CONFIGURAÇÃO DA API E VARIÁVEIS GLOBAIS
// ============================================
const IS_LOCALHOST = window.location.hostname === 'localhost' || 
                    window.location.hostname === '127.0.0.1';

const IS_RENDER = window.location.hostname.includes('render.com') || 
                window.location.hostname.includes('sistema-avaliativo');

let API_BASE_URL;

if (IS_LOCALHOST) {
    API_BASE_URL = 'http://localhost:3000/api';
    console.log('🔧 Modo: DESENVOLVIMENTO LOCAL');
} else if (IS_RENDER) {
    API_BASE_URL = window.location.origin + '/api';
    console.log('🚀 Modo: PRODUÇÃO (Render)');
} else {
    API_BASE_URL = '/api';
    console.log('⚙️ Modo: FALLBACK');
}

console.log('📡 Host:', window.location.hostname);

console.log('🌐 API URL:', API_BASE_URL);

window.API_BASE_URL = API_BASE_URL;

// ============================================
// UTILITARIOS
// ============================================

// Flag de cache

// Funções do modal
function mostrarModal(id) {
    document.getElementById(id).style.display = 'flex';
}

function fecharModal(id) {
    document.getElementById(id).style.display = 'none';
}

// Logout
function logout() {
    localStorage.removeItem('auth_token');
    localStorage.removeItem('user_data');
    sessionStorage.removeItem('auth_token');
    sessionStorage.removeItem('user_data');
    window.location.href = 'login.html';
}

// Mostrar erro
function mostrarErro(mensagem) {
    const mostrarMensagemAlunoa = document.createElement('div');
    mostrarMensagemAlunoa.style.cssText = `
        position: fixed;
        top: 20px;
        right: 20px;
        background: #ef4444;
        color: white;
        padding: 15px 20px;
        border-radius: 8px;
        z-index: 1000;
        box-shadow: 0 4px 12px rgba(0,0,0,0.1);
    `;
    mostrarMensagemAlunoa.innerHTML = `<i class="fas fa-exclamation-circle"></i> ${mensagem}`;
    document.body.appendChild(mostrarMensagemAlunoa);
    
    setTimeout(() => {
        mostrarMensagemAlunoa.remove();
    }, 5000);
}

// Funções de loading
function mostrarLoading(mensagem) {
    let loadingDiv = document.getElementById('loading-overlay');
    
    if (!loadingDiv) {
        loadingDiv = document.createElement('div');
        loadingDiv.id = 'loading-overlay';
        loadingDiv.style.cssText = `
            position: fixed;
            top: 0;
            left: 0;
            width: 100%;
            height: 100%;
            background: rgba(0,0,0,0.5);
            display: flex;
            justify-content: center;
            align-items: center;
            z-index: 9999;
            color: white;
            font-size: 18px;
        `;
        document.body.appendChild(loadingDiv);
    }
    
    loadingDiv.innerHTML = `
        <div style="text-align: center; background: white; padding: 30px; border-radius: 10px; color: #333;">
            <div style="border: 4px solid #f3f3f3; border-top: 4px solid #3498db; border-radius: 50%; width: 40px; height: 40px; animation: spin 1s linear infinite; margin: 0 auto 10px;"></div>
            <h3 style="margin: 10px 0;">${mensagem}</h3>
        </div>
    `;
    
    const style = document.createElement('style');
    style.textContent = `
        @keyframes spin {
            0% { transform: rotate(0deg); }
            100% { transform: rotate(360deg); }
        }
    `;
    document.head.appendChild(style);
    
    loadingDiv.style.display = 'flex';
}

function esconderLoading() {
    const loadingDiv = document.getElementById('loading-overlay');
    if (loadingDiv) {
        loadingDiv.style.display = 'none';
    }
}

// ============================================
// 🛟 ROBUSTEZ: nada pode ficar "Carregando..." para sempre
// ============================================

// 1) Toda chamada à API tem tempo limite (evita requisição pendurada)
(function instalarTimeoutNaApi() {
    if (window.__fetchComTimeoutInstalado) return;
    window.__fetchComTimeoutInstalado = true;
    const fetchOriginal = window.fetch.bind(window);
    const LIMITE_MS = 45000;

    window.fetch = function(input, init) {
        try {
            const url = typeof input === 'string' ? input : ((input && input.url) || '');
            const temSignal = !!(init && init.signal);
            if (!url.includes('/api/') || temSignal) return fetchOriginal(input, init);

            const ctrl = new AbortController();
            const timer = setTimeout(() => ctrl.abort(), LIMITE_MS);
            return fetchOriginal(input, Object.assign({}, init || {}, { signal: ctrl.signal }))
                .finally(() => clearTimeout(timer));
        } catch (e) {
            return fetchOriginal(input, init);
        }
    };
})();

// 2) Desliga qualquer tela de loading (overlay do aluno.js e loader global do aluno.html)
function desligarLoadings() {
    try { esconderLoading(); } catch (_) {}
    const g = document.getElementById('global-loader');
    if (g) g.classList.remove('ativo');
}

// 3) Recarregar o painel (botão "Tentar novamente")
window.recarregarPainelAluno = function() {
    desligarLoadings();
    window.location.reload();
};

// 4) Se alguma seção continuar com o spinner depois do prazo, troca por mensagem + botão
function verificarCarregamentoPreso() {
    const secoes = [
        ['provasPendentes', 'as provas pendentes'],
        ['provasConcluidas', 'as provas concluídas'],
        ['turmasAluno', 'suas turmas']
    ];
    let algumaPresa = false;
    secoes.forEach(([id, rotulo]) => {
        const el = document.getElementById(id);
        if (el && el.querySelector(':scope > .loading')) {
            algumaPresa = true;
            el.innerHTML = `
                <div class="loading" style="text-align:center;padding:24px;">
                    <i class="fas fa-exclamation-triangle" style="font-size:28px;color:#f59e0b;"></i>
                    <p style="margin:10px 0;">Não foi possível carregar ${rotulo}.</p>
                    <button type="button" onclick="recarregarPainelAluno()"
                        style="padding:10px 18px;border:none;border-radius:10px;background:#0d6efd;color:#fff;font-weight:600;cursor:pointer;">
                        <i class="fas fa-rotate-right"></i> Tentar novamente
                    </button>
                </div>`;
        }
    });
    if (algumaPresa) desligarLoadings();
}

// 5) Erros não tratados também não podem deixar a tela presa
window.addEventListener('unhandledrejection', (e) => {
    console.error('⚠️ Promise rejeitada sem tratamento:', e.reason);
    desligarLoadings();
});

// 6) Voltou do histórico (bfcache): garante estado limpo
window.addEventListener('pageshow', () => {
    desligarLoadings();
});

// ============================================
// INIT
// ============================================

// Inicialização
document.addEventListener('DOMContentLoaded', function() {
    document.getElementById('btnEntrarTurma').addEventListener('click', () => {
        mostrarModal('modalEntrarTurma');
    });
    
    document.getElementById('btnLogout').addEventListener('click', logout);
    
    document.querySelectorAll('.modal').forEach(modal => {
        modal.addEventListener('click', (e) => {
            if (e.target === modal) {
                modal.style.display = 'none';
            }
        });
    });

    const filtroStatus = document.getElementById('filtroStatusProvas');
    if (filtroStatus) {
        filtroStatus.addEventListener('change', function() {
            const backup = JSON.parse(localStorage.getItem('backupProvasConcluidas') || '[]');
            aplicarFiltroEStatus(backup);
        });
    }
    
    const filtroPeriodo = document.getElementById('filtroPeriodoProvas');
    if (filtroPeriodo) {
        filtroPeriodo.addEventListener('change', function() {
            const backup = JSON.parse(localStorage.getItem('backupProvasConcluidas') || '[]');
            aplicarFiltroEStatus(backup);
        });
    }

    const filtroPeriodoProvas = document.getElementById('filtroPeriodoProvas');
    const filtroPeriodoHeader = document.getElementById('filtroPeriodoHeader');
    
    if (filtroPeriodoProvas) {
        filtroPeriodoProvas.addEventListener('change', function() {
            const backup = JSON.parse(localStorage.getItem('backupProvasConcluidas') || '[]');
            aplicarFiltroEStatus(backup);
        });
    }
    
    if (filtroPeriodoHeader) {
        filtroPeriodoHeader.addEventListener('change', function() {
            const filtroProvas = document.getElementById('filtroPeriodoProvas');
            if (filtroProvas) {
                filtroProvas.value = this.value;
                const backup = JSON.parse(localStorage.getItem('backupProvasConcluidas') || '[]');
                aplicarFiltroEStatus(backup);
            }
        });
    }

    // Rede de segurança: se algo ficar preso, mostra erro + botão "Tentar novamente"
    setTimeout(verificarCarregamentoPreso, 20000);

    Promise.resolve()
        .then(() => carregarDadosAluno())
        .catch(err => {
            console.error('❌ Erro ao carregar dados do aluno:', err);
            try { mostrarErro('Não foi possível carregar tudo. Tente novamente.'); } catch (_) {}
        })
        .finally(desligarLoadings)
        .then(() => {
            // Cada rotina isolada: uma falha não derruba as outras
            [verificarAtualizacoesStatus, iniciarVerificacaoPeriodica, iniciarVerificacaoPeriodicaFace].forEach(fn => {
                try { if (typeof fn === 'function') fn(); } catch (e) { console.error('⚠️ Falha em rotina de inicialização:', e); }
            });
        });
    setTimeout(() => {
        carregarFotoPerfilAluno();
    }, 500);
});

// ============================================
// MISC
// ============================================

window.addEventListener('online', () => console.log('🌐 Online'));

window.addEventListener('offline', () => console.log('📴 Offline'));