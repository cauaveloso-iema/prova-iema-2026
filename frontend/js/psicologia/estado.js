// frontend/js/psicologia/estado.js
// Estado global (let/const) e proteção do alert(). DEVE ser o primeiro a carregar.

// ============================================
// PSICOLOGIA - SISTEMA DE ATENDIMENTOS
// Modo Automático (QR) + Modo Manual (Clique direto no aluno)
// Tema: Verde-Água / Teal
// Com Autocomplete + Remarcação + Assinatura via QR Code + Sino + Notificações + Filtros + Gerenciar Concluídos
// ============================================

let token = localStorage.getItem('auth_token');

let currentAluno = null;

let currentAtendimento = null;

let relatorioData = null;

let dashboardCharts = {};

let tipoTarefaSelecionado = null;

let __tiposSelecionados = [];

// Scanner Auto
let scannerAuto = null;

let scannerAutoAtivo = false;

let __scannerIniciando = false;

// Estado
let modoAtual = 'automatico';

let turmasDisponiveis = [];

let alunosPorTurma = [];

// Autocomplete de aluno
let __alunosParaRelatorio = [];

let __alunosFiltrados = [];

let __indiceSelecionado = -1;

let __alunosCarregados = false;

// Estado do sino
let __lembretesAtuais = [];

// Estado dos filtros de atendimentos ativos
let __atendimentosAtivosBrutos = [];

let __atendimentosAtivosFiltrados = [];

// Estado dos atendimentos concluídos
let __concluidosPaginaAtual = 1;

let __concluidosPorPagina = 10;

let __concluidosTotal = 0;

let __concluidosDados = [];

// ============================================
// 🆕 RASCUNHO DE ATENDIMENTO EM ANDAMENTO
// ============================================
const RASCUNHO_KEY = 'psicologia_rascunho_atendimento';

const RASCUNHO_VERSAO = 2;

const RASCUNHO_INTERVALO_MS = 700;

let __rascunhoTimer = null;

let __rascunhoRestaurando = false;

// ============================================
// ESTADO DA SESSÃO DE ASSINATURA (QR CODE)
// ============================================
const estadoSessaoAssinatura = {
    psicologia: {
        sessaoId: null,
        assinaturaCapturada: null,
        qrCodeDataUrl: null,
        monitoramentoInterval: null,
        modalInstance: null
    }
};

// Modo assinatura (quando abre via ?assinatura=UUID)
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
                            style="width:100%;padding:12px;background:#14b8a6;color:white;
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

const TIPO_LABELS = {
    'escuta_acolhimento': 'Escutas de Acolhimento',
    'manejo_crises_emocionais': 'Manejo de Crises Emocionais',
    'atividades_grupos': 'Atividades em Grupos',
    'acoes_atividades_saude': 'Ações e Atividades em Saúde',
    'acoes_socioemocionais_culturais': 'Ações e Atividades Socioemocionais e Culturais',
    'outros': 'Outros'
};

let __inlineCanvasStatePsico = { ctx: null, canvas: null, wrapper: null, placeholder: null, desenhando: false, temAssinatura: false, lastX: 0, lastY: 0, inicializado: false };

// ============================================
// SISTEMA DE NOTIFICAÇÕES
// ============================================
let notificacoesInterval = null;

let __notificacoesCache = [];

let __lembretesCache = [];
