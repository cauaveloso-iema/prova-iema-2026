// frontend/js/gestao-geral.js — arquivo principal do painel da Gestão Geral
// Os módulos grandes ficam em frontend/js/gestao-geral/ e são carregados ANTES deste arquivo.
// ⚠️ Este arquivo precisa ser o ÚLTIMO da lista: o objeto window.gestaoGeral é montado aqui.

// ============================================
// ESTADO
// ============================================

// ============================================
// GESTÃO GERAL - SISTEMA COMPLETO
// Atrasos + Autorização + Justificativa + 2ª Chamada + Uniforme
// Com Assinatura Digital + Integração Automática
// + Tipo de Prova Perdida + Verificação de Duplicidade
// + CPF Obrigatório com Validação
// + 🆕 ASSINATURA VIA QR CODE (SESSÃO)
// + 🆕 PAGINAÇÃO (10 POR PÁGINA)
// + 🆕 MODO ASSINATURA VIA URL (?assinatura=UUID)
// + 🆕 SUB-ABA UNIFORME (Autorização)
// ============================================

let token = localStorage.getItem('auth_token');

let currentAluno = null;

let relatorioData = null;

let dashboardCharts = {};

let motivoSelecionado = null;

let __motivosSelecionados = [];

let scannerAuto = null;

let scannerAutoAtivo = false;

let modoAtual = 'automatico';

let turmasDisponiveis = [];

let alunosPorTurma = [];

// Autocomplete (Atrasos)
let __alunosParaRelatorio = [];

let __alunosFiltrados = [];

let __indiceSelecionado = -1;

let __alunosCarregados = false;

// ============================================
// 🆕 ESTADO DA SESSÃO DE ASSINATURA POR MÓDULO
// ============================================
const estadoSessaoAssinatura = {
    atraso: {
        sessaoId: null,
        assinaturaCapturada: null,
        qrCodeDataUrl: null,
        monitoramentoInterval: null,
        modalInstance: null
    },
    autorizacao: {
        sessaoId: null,
        assinaturaCapturada: null,
        qrCodeDataUrl: null,
        monitoramentoInterval: null,
        modalInstance: null
    },
    justificativa: {
        sessaoId: null,
        assinaturaCapturada: null,
        qrCodeDataUrl: null,
        monitoramentoInterval: null,
        modalInstance: null
    },
    segundaChamada: {
        sessaoId: null,
        assinaturaCapturada: null,
        qrCodeDataUrl: null,
        monitoramentoInterval: null,
        modalInstance: null
    },
    uniforme: {
        sessaoId: null,
        assinaturaCapturada: null,
        qrCodeDataUrl: null,
        monitoramentoInterval: null,
        modalInstance: null
    }
};

// ============================================
// 🆕 ESTADO DA SESSÃO DE ASSINATURA DO ALUNO (Apenas Atrasos)
// ============================================
const estadoSessaoAssinaturaAluno = {
    atraso: {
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
// CONFIGURAÇÃO DOS MÓDULOS
// ============================================
const CONFIG_MODULOS = {
    autorizacao: { 
        tipo: 'autorizacao', 
        prefixo: 'Autorizacao', 
        prefixoInput: 'autorizacao',
        nomeAmigavel: 'Autorização', 
        containerLista: 'listaAutorizacoes' 
    },
    justificativa: { 
        tipo: 'justificativa', 
        prefixo: 'Justificativa', 
        prefixoInput: 'justificativa',
        nomeAmigavel: 'Justificativa', 
        containerLista: 'listaJustificativas' 
    },
    segundaChamada: { 
        tipo: 'segunda_chamada', 
        prefixo: 'SegundaChamada', 
        prefixoInput: 'segundaChamada',
        nomeAmigavel: '2ª Chamada', 
        containerLista: 'listaSegundaChamada' 
    },
    uniforme: {
        tipo: 'uniforme',
        prefixo: 'Uniforme',
        prefixoInput: 'uniforme',
        nomeAmigavel: 'Uniforme',
        containerLista: 'listaUniformes'
    }
};

const estados = {
    autorizacao: { currentAluno: null, motivoSelecionado: null, scanner: null, scannerAtivo: false, modoAtual: 'automatico', alunosPorTurma: [] },
    justificativa: { currentAluno: null, motivoSelecionado: null, scanner: null, scannerAtivo: false, modoAtual: 'automatico', alunosPorTurma: [] },
    segundaChamada: { currentAluno: null, motivoSelecionado: null, scanner: null, scannerAtivo: false, modoAtual: 'automatico', alunosPorTurma: [] },
    uniforme: { currentAluno: null, motivoSelecionado: null, scanner: null, scannerAtivo: false, modoAtual: 'automatico', alunosPorTurma: [] }
};

const relatoriosModulo = {
    autorizacao: null,
    justificativa: null,
    segundaChamada: null,
    uniforme: null
};

// 🆕 ESTADO DA PAGINAÇÃO POR MÓDULO (10 por página)
const paginacaoModuloState = {
    autorizacao: { paginaAtual: 1, porPagina: 10, totalRegistros: 0, totalPaginas: 0 },
    justificativa: { paginaAtual: 1, porPagina: 10, totalRegistros: 0, totalPaginas: 0 },
    segundaChamada: { paginaAtual: 1, porPagina: 10, totalRegistros: 0, totalPaginas: 0 },
    uniforme: { paginaAtual: 1, porPagina: 10, totalRegistros: 0, totalPaginas: 0 }
};

// 🆕 ESTADO DA PAGINAÇÃO - ATRASOS RECENTES (Dashboard)
const paginacaoAtrasosState = { paginaAtual: 1, porPagina: 10, totalRegistros: 0, totalPaginas: 0 };

const dashboardChartsModulo = {
    autorizacao: { motivos: null, atrasos: null, turmas: null },
    justificativa: { motivos: null, atrasos: null, turmas: null },
    segundaChamada: { motivos: null, atrasos: null, turmas: null },
    uniforme: { motivos: null, atrasos: null, turmas: null }
};

const autocompleteModuloState = {
    autorizacao: { alunos: [], filtrados: [], indice: -1, carregado: false, carregando: false },
    justificativa: { alunos: [], filtrados: [], indice: -1, carregado: false, carregando: false },
    segundaChamada: { alunos: [], filtrados: [], indice: -1, carregado: false, carregando: false },
    uniforme: { alunos: [], filtrados: [], indice: -1, carregado: false, carregando: false }
};

const assinaturaState = {
    autorizacao: { canvas: null, ctx: null, desenhando: false, temAssinatura: false, lastX: 0, lastY: 0, larguraBase: 0, alturaBase: 0 },
    justificativa: { canvas: null, ctx: null, desenhando: false, temAssinatura: false, lastX: 0, lastY: 0, larguraBase: 0, alturaBase: 0 },
    segundaChamada: { canvas: null, ctx: null, desenhando: false, temAssinatura: false, lastX: 0, lastY: 0, larguraBase: 0, alturaBase: 0 }
};

// ============================================
// REGRAS DE INTEGRAÇÃO AUTOMÁTICA
// ============================================
const MOTIVOS_AUTORIZACAO_GERAM_JUSTIFICATIVA = {
    'problemas_saude_responsavel_buscou': 'problemas_saude',
    'problemas_saude_responsavel_whatsapp': 'problemas_saude',
    'consultas': 'problemas_saude',
    'necessita_ausentar_retornar': 'problemas_saude'
};

const MOTIVOS_SEGUNDA_CHAMADA_PARA_JUSTIFICATIVA = {
    'problemas_pessoais': 'problemas_pessoais',
    'problemas_saude': 'problemas_saude',
    'viagem': 'viagem',
    'outros': 'outros'
};

// ============================================
// 📋 ATRASOS RECENTES (DASHBOARD) - COM PAGINAÇÃO
// ============================================
let __atrasosRecentes = [];

// ============================================
// 🆕 CANVAS INLINE (assinatura direto no modal)
// ============================================
let __inlineCanvasState = {
    ctx: null,
    canvas: null,
    wrapper: null,
    placeholder: null,
    desenhando: false,
    temAssinatura: false,
    lastX: 0,
    lastY: 0,
    inicializado: false,
    modulo: null
};

// ============================================
// 🆕 CANVAS INLINE DO ALUNO (IDs prefixados com "Aluno")
// ============================================
let __inlineCanvasAlunoState = {
    ctx: null,
    canvas: null,
    wrapper: null,
    placeholder: null,
    desenhando: false,
    temAssinatura: false,
    lastX: 0,
    lastY: 0,
    inicializado: false,
    modulo: null
};

// ============================================
// 🔔 SISTEMA DE NOTIFICAÇÕES UNIFICADO
// ============================================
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

function escapeHTML(str) {
    if (typeof str !== 'string') return '';
    return str.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
              .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

function escapeRegex(str) {
    return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

// ✅ Helper: retorna data LOCAL no formato YYYY-MM-DD (evita bug de UTC)
function getDataLocalISO(dateObj) {
    const d = dateObj || new Date();
    return d.getFullYear() + '-' + 
        String(d.getMonth() + 1).padStart(2, '0') + '-' + 
        String(d.getDate()).padStart(2, '0');
}

function gerarAvatarSVG(nome) {
    const inicial = (nome || '?').charAt(0).toUpperCase();
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="100" height="100" viewBox="0 0 100 100"><defs><linearGradient id="g" x1="0%" y1="0%" x2="100%" y2="100%"><stop offset="0%" stop-color="#1e3c72"/><stop offset="100%" stop-color="#2a5298"/></linearGradient></defs><circle cx="50" cy="50" r="50" fill="url(#g)"/><text x="50" y="50" font-family="Arial,sans-serif" font-size="45" font-weight="bold" fill="white" text-anchor="middle" dominant-baseline="central">${inicial}</text></svg>`;
    return 'data:image/svg+xml;base64,' + btoa(unescape(encodeURIComponent(svg)));
}

// 🆕 FORMATAÇÃO DE CPF E TELEFONE
function formatarCPF(input) {
    if (!input) return;
    let v = input.value.replace(/\D/g, '');
    if (v.length > 11) v = v.substring(0, 11);
    v = v.replace(/(\d{3})(\d)/, '$1.$2');
    v = v.replace(/(\d{3})(\d)/, '$1.$2');
    v = v.replace(/(\d{3})(\d{1,2})$/, '$1-$2');
    input.value = v;
}

function formatarTelefone(input) {
    if (!input) return;
    let v = input.value.replace(/\D/g, '');
    if (v.length > 11) v = v.substring(0, 11);
    if (v.length <= 10) {
        v = v.replace(/(\d{2})(\d)/, '($1) $2');
        v = v.replace(/(\d{4})(\d)/, '$1-$2');
    } else {
        v = v.replace(/(\d{2})(\d)/, '($1) $2');
        v = v.replace(/(\d{5})(\d)/, '$1-$2');
    }
    input.value = v;
}

// 🆕 VALIDAÇÃO DE CPF (frontend)
function validarCPFCliente(cpf) {
    if (!cpf || typeof cpf !== 'string') {
        return { valido: false, erro: 'CPF não informado' };
    }
    
    const cpfLimpo = cpf.replace(/\D/g, '');
    
    if (cpfLimpo.length !== 11) {
        return { valido: false, erro: 'CPF deve conter 11 dígitos' };
    }
    
    if (/^(\d)\1{10}$/.test(cpfLimpo)) {
        return { valido: false, erro: 'CPF inválido (dígitos repetidos)' };
    }
    
    let soma = 0;
    for (let i = 0; i < 9; i++) {
        soma += parseInt(cpfLimpo.charAt(i)) * (10 - i);
    }
    let resto = (soma * 10) % 11;
    if (resto === 10 || resto === 11) resto = 0;
    if (resto !== parseInt(cpfLimpo.charAt(9))) {
        return { valido: false, erro: 'CPF inválido (1º dígito verificador)' };
    }
    
    soma = 0;
    for (let i = 0; i < 10; i++) {
        soma += parseInt(cpfLimpo.charAt(i)) * (11 - i);
    }
    resto = (soma * 10) % 11;
    if (resto === 10 || resto === 11) resto = 0;
    if (resto !== parseInt(cpfLimpo.charAt(10))) {
        return { valido: false, erro: 'CPF inválido (2º dígito verificador)' };
    }
    
    return { valido: true, cpfLimpo };
}

// ============================================================================
// ============ MÓDULOS: AUTORIZAÇÃO / JUSTIFICATIVA / 2ª CHAMADA / UNIFORME ==
// ============================================================================

function getCfg(modulo) { return CONFIG_MODULOS[modulo]; }

function getPrefixo(modulo) { return CONFIG_MODULOS[modulo].prefixo; }

function getPrefixoInput(modulo) { return CONFIG_MODULOS[modulo].prefixoInput; }

// ============================================================================
// 🆕 SISTEMA DE SESSÃO DE ASSINATURA VIA QR CODE
// ============================================================================

/**
 * Gera UUID v4
 */
function gerarUUID() {
    return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, c => {
        const r = Math.random() * 16 | 0;
        const v = c === 'x' ? r : (r & 0x3 | 0x8);
        return v.toString(16);
    });
}

window.getPrefixoInput = getPrefixoInput;

// 🆕 Formatação de CPF e Telefone
window.formatarCPF = formatarCPF;

window.formatarTelefone = formatarTelefone;

window.validarCPFCliente = validarCPFCliente;

// ============================================
// PROTECOES
// ============================================

// ============================================
// 🛡️ PROTEÇÃO CONTRA alert() NATIVO (Kodular)
// ============================================
(function protegerContraAlertNativo() {
    const alertOriginal = window.alert.bind(window);
    let __alertaEmProgresso = false;
    
    window.alert = function(mensagem) {
        if (__alertaEmProgresso) {
            console.log('[ALERT-RECURSÃO-EVITADA]', mensagem);
            return;
        }
        __alertaEmProgresso = true;
        
        try {
            const isWebView = /wv|WebView|Android.*Version\/[\d.]+.*Chrome/i.test(navigator.userAgent) ||
                              (typeof window.AppInventor !== 'undefined');
            
            if (!isWebView) {
                console.log('%c[ALERT] ' + mensagem, 'background:#8b5cf6;color:white;padding:4px 8px;border-radius:4px;');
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
    
    console.log('🛡️ [Proteção] window.alert sobrescrito (sem recursão)');
})();

// ============================================
// UI-GERAL
// ============================================

// ============================================================
// HEADER DA GESTÃO GERAL
// Relógio + Menu do Usuário + Sino + Badge + Boas-vindas + Turno
// ============================================================

// ------------------------------------------------------------
// 1. RELÓGIO EM TEMPO REAL
// ------------------------------------------------------------
function atualizarRelogioGestao() {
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

// ------------------------------------------------------------
// 2. MENU DO USUÁRIO (toggle)
// ------------------------------------------------------------
function toggleUserMenu(event) {
    if (event) event.stopPropagation();
    const dropdown = document.getElementById('userDropdown');
    const chevron = document.getElementById('userChevron');
    if (!dropdown) return;

    const isShowing = dropdown.classList.contains('show');
    if (isShowing) {
        dropdown.classList.remove('show');
        if (chevron) chevron.style.transform = 'rotate(0deg)';
    } else {
        dropdown.classList.add('show');
        if (chevron) chevron.style.transform = 'rotate(180deg)';
    }
}

// ------------------------------------------------------------
// 5. CARREGAR FOTO DO PERFIL NO AVATAR
// ------------------------------------------------------------
async function carregarFotoPerfilGestao() {
    try {
        const token = localStorage.getItem('auth_token');
        if (!token) return;
        const response = await fetch('/api/perfil/me', {
            headers: { 'Authorization': `Bearer ${token}` }
        });
        const data = await response.json();
        if (data.success && data.perfil?.fotoPerfil) {
            const avatar = document.getElementById('userAvatar');
            if (avatar) {
                avatar.innerHTML = `<img src="${data.perfil.fotoPerfil}" alt="Foto">`;
            }
        }
    } catch (error) {
        console.error('Erro ao carregar foto do perfil:', error);
    }
}

// ------------------------------------------------------------
// 6. PREENCHER NOME/ROLE NO TRIGGER
// ------------------------------------------------------------
function preencherDadosUsuarioHeader() {
    try {
        const userData = JSON.parse(localStorage.getItem('user_data') || '{}');
        const nameEl = document.getElementById('userName');
        const roleEl = document.getElementById('userRole');
        if (nameEl && userData.nome) nameEl.textContent = userData.nome;
        if (roleEl) {
            roleEl.textContent = userData.role === 'super_admin' ? 'Super Admin' : 'Gestão Geral';
        }
    } catch (e) {}
}

// ------------------------------------------------------------
// 7. BOAS-VINDAS E TURNO NO CARD DE TÍTULO
// ------------------------------------------------------------
function atualizarBoasVindasETurnoGestao() {
    // Nome do usuário logado
    try {
        const userData = JSON.parse(localStorage.getItem('user_data') || '{}');
        const nomeEl = document.getElementById('headerNomeUsuario');
        if (nomeEl && userData.nome) {
            nomeEl.textContent = userData.nome.split(' ')[0];
        }
    } catch (e) {}

    // Turno baseado na hora
    const agora = new Date();
    const hora = agora.getHours();
    let turno = 'Matutino';
    let icone = 'fa-sun text-warning';

    if (hora >= 12 && hora < 18) {
        turno = 'Vespertino';
        icone = 'fa-cloud-sun text-warning';
    } else if (hora >= 18 || hora < 5) {
        turno = 'Noturno';
        icone = 'fa-moon text-primary';
    }

    const turnoEl = document.getElementById('headerTurno');
    const iconeEl = document.getElementById('headerTurnoIcone');

    if (turnoEl) turnoEl.textContent = turno;
    if (iconeEl) iconeEl.className = `fas ${icone} me-1`;
}

// ------------------------------------------------------------
// 8. FECHAR DROPDOWNS AO CLICAR FORA
// ------------------------------------------------------------
document.addEventListener('click', function (event) {
    // Fecha dropdown do usuário
    const userContainer = document.getElementById('userMenuContainer');
    const userDropdown = document.getElementById('userDropdown');
    const chevron = document.getElementById('userChevron');
    if (userContainer && !userContainer.contains(event.target)) {
        if (userDropdown) userDropdown.classList.remove('show');
        if (chevron) chevron.style.transform = 'rotate(0deg)';
    }

    // Fecha dropdown do sino
    const notifDropdown = document.getElementById('notificacoesDropdown');
    const containerSino = document.getElementById('containerSinoOriginal');
    if (notifDropdown && notifDropdown.classList.contains('show')) {
        if (containerSino && !containerSino.contains(event.target)) {
            if (typeof fecharNotificacoes === 'function') {
                fecharNotificacoes();
            } else {
                notifDropdown.classList.remove('show');
                notifDropdown.style.display = 'none';
            }
        }
    }
});

// ------------------------------------------------------------
// 9. INICIALIZAÇÃO DO HEADER
// ------------------------------------------------------------
document.addEventListener('DOMContentLoaded', function () {
    // Relógio
    atualizarRelogioGestao();
    setInterval(atualizarRelogioGestao, 1000);

    // Nome/role no avatar
    preencherDadosUsuarioHeader();

    // Boas-vindas + turno
    atualizarBoasVindasETurnoGestao();
    setInterval(atualizarBoasVindasETurnoGestao, 60000);

    // Foto do perfil
    carregarFotoPerfilGestao();

    // Badge inicial
    setTimeout(() => {
        atualizarBadgeUnificado();
    }, 500);

    // Carrega notificações iniciais
    setTimeout(() => {
        if (typeof carregarNotificacoesHeader === 'function') {
            carregarNotificacoesHeader();
        } else if (typeof carregarNotificacoes === 'function') {
            carregarNotificacoes();
        }
    }, 1500);
});

// ============================================
// 🔔 TOAST NATIVO
// ============================================
function notificar(mensagem, tipo = 'success', duracao = 3500) {
    if (typeof window.mostrarToastConcluido === 'function') {
        window.mostrarToastConcluido(mensagem, tipo);
        return;
    }

    let container = document.getElementById('__toastContainerGG');
    if (!container) {
        container = document.createElement('div');
        container.id = '__toastContainerGG';
        container.style.cssText = `
            position: fixed; top: 20px; right: 20px; z-index: 999999;
            display: flex; flex-direction: column; gap: 10px; pointer-events: none;
        `;
        document.body.appendChild(container);
    }

    const cores = {
        success: { bg: '#10b981', icon: '✅' },
        error:   { bg: '#ef4444', icon: '❌' },
        warning: { bg: '#f59e0b', icon: '⚠️' },
        info:    { bg: '#3b82f6', icon: 'ℹ️' }
    };
    const c = cores[tipo] || cores.info;

    const toast = document.createElement('div');
    toast.style.cssText = `
        background: ${c.bg}; color: white; padding: 14px 20px; border-radius: 10px;
        box-shadow: 0 4px 12px rgba(0,0,0,0.2);
        font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;
        font-size: 14px; max-width: 380px; display: flex; align-items: center; gap: 10px;
        pointer-events: auto; opacity: 0; transform: translateX(100%);
        transition: all 0.3s ease; white-space: pre-line;
    `;
    toast.innerHTML = `<span style="font-size:18px;">${c.icon}</span><span>${mensagem}</span>`;

    container.appendChild(toast);

    requestAnimationFrame(() => {
        toast.style.opacity = '1';
        toast.style.transform = 'translateX(0)';
    });

    setTimeout(() => {
        toast.style.opacity = '0';
        toast.style.transform = 'translateX(100%)';
        setTimeout(() => toast.remove(), 300);
    }, duracao);
}

window.notificar = notificar;

window.toggleUserMenu = toggleUserMenu;

window.atualizarBoasVindasETurnoGestao = atualizarBoasVindasETurnoGestao;

window.atualizarRelogioGestao = atualizarRelogioGestao;

// ============================================
// AUTH
// ============================================

async function carregarFotoPerfil() {
    try {
        const response = await fetch('/api/perfil/me', {
            headers: { 'Authorization': `Bearer ${token}` }
        });
        const data = await response.json();
        if (data.success && data.perfil?.fotoPerfil) {
            const avatar = safeGet('userAvatar');
            if (avatar) avatar.innerHTML = `<img src="${data.perfil.fotoPerfil}" alt="Foto">`;
        }
    } catch (error) {
        console.error('Erro ao carregar foto:', error);
    }
}

// ============================================
// LOGOUT
// ============================================
async function logout() {
    const confirmar = await confirm('Tem certeza que deseja sair do sistema?');
    if (confirmar) {
        localStorage.removeItem('auth_token');
        localStorage.removeItem('user_data');
        window.location.href = '/login.html';
    }
}

window.logout = logout;

// ============================================
// WRAPPERS
// ============================================

// ============================================
// WRAPPERS PARA O HTML
// ============================================
function selecionarMotivoAutorizacao(motivo) { selecionarMotivoModulo('autorizacao', motivo); }

function selecionarMotivoJustificativa(motivo) { selecionarMotivoModulo('justificativa', motivo); }

function selecionarMotivoSegundaChamada(motivo) { selecionarMotivoModulo('segundaChamada', motivo); }

// 🆕 UNIFORME
function selecionarMotivoUniforme(motivo) { selecionarMotivoModulo('uniforme', motivo); }

function registrarAutorizacao() { registrarModulo('autorizacao'); }

function registrarJustificativa() { registrarModulo('justificativa'); }

function registrarSegundaChamada() { registrarModulo('segundaChamada'); }

// 🆕 UNIFORME
function registrarUniforme() { registrarModulo('uniforme'); }

function limparTelaAutorizacao() { limparTelaModulo('autorizacao'); }

function limparTelaJustificativa() { limparTelaModulo('justificativa'); }

function limparTelaSegundaChamada() { limparTelaModulo('segundaChamada'); }

// 🆕 UNIFORME
function limparTelaUniforme() { limparTelaModulo('uniforme'); }

function carregarAutorizacoes() { carregarListaModulo('autorizacao', 1); }

function carregarJustificativas() { carregarListaModulo('justificativa', 1); }

function carregarSegundaChamada() { carregarListaModulo('segundaChamada', 1); }

// 🆕 UNIFORME
function carregarUniformes() { carregarListaModulo('uniforme', 1); }

function imprimirAutorizacao(id) { imprimirModulo('autorizacao', id); }

function imprimirJustificativa(id) { imprimirModulo('justificativa', id); }

function imprimirSegundaChamada(id) { imprimirModulo('segundaChamada', id); }

function excluirAutorizacao(id) { excluirModulo('autorizacao', id); }

function excluirJustificativa(id) { excluirModulo('justificativa', id); }

function excluirSegundaChamada(id) { excluirModulo('segundaChamada', id); }

window.selecionarMotivoAutorizacao = selecionarMotivoAutorizacao;

window.selecionarMotivoJustificativa = selecionarMotivoJustificativa;

window.selecionarMotivoSegundaChamada = selecionarMotivoSegundaChamada;

// 🆕 UNIFORME
window.selecionarMotivoUniforme = selecionarMotivoUniforme;

window.registrarAutorizacao = registrarAutorizacao;

window.registrarJustificativa = registrarJustificativa;

window.registrarSegundaChamada = registrarSegundaChamada;

// 🆕 UNIFORME
window.registrarUniforme = registrarUniforme;

window.limparTelaAutorizacao = limparTelaAutorizacao;

window.limparTelaJustificativa = limparTelaJustificativa;

window.limparTelaSegundaChamada = limparTelaSegundaChamada;

// 🆕 UNIFORME
window.limparTelaUniforme = limparTelaUniforme;

window.carregarAutorizacoes = carregarAutorizacoes;

window.carregarJustificativas = carregarJustificativas;

window.carregarSegundaChamada = carregarSegundaChamada;

// 🆕 UNIFORME
window.carregarUniformes = carregarUniformes;

// ============================================
// INIT
// ============================================

// ============================================
// INICIALIZAÇÃO
// ============================================
document.addEventListener('DOMContentLoaded', async () => {
    // ============================================
    // 🆕 MODO ASSINATURA (via URL ?assinatura=UUID)
    // ============================================
    const modoAssinatura = new URLSearchParams(window.location.search).get('assinatura');
    if (modoAssinatura) {
        console.log('📱 Modo assinatura detectado:', modoAssinatura);
        window.__MODO_ASSINATURA__ = true;
        await mostrarTelaAssinatura(modoAssinatura);
        return;
    }
    
    // ============================================
    // ⬇️ FLUXO NORMAL (com login)
    // ============================================
    if (!token) { 
        window.location.href = '/login.html'; 
        return; 
    }
    
    const userData = JSON.parse(localStorage.getItem('user_data') || '{}');
    const allowedRoles = ['gestao_geral', 'super_admin', 'admin'];
    
    if (!allowedRoles.includes(userData.role)) {
        notificar('Acesso negado.');
        window.location.href = '/login.html';
        return;
    }
    
    safeSetText('userName', userData.nome || 'Gestão Geral');
    safeSetText('dataAtual', new Date().toLocaleDateString('pt-BR'));
    
    await carregarFotoPerfil();
    await carregarTurmasParaManual();
    await carregarTurmasParaRelatorio();
    
    setTimeout(() => {
        if (document.getElementById('modoAutomatico')?.offsetParent !== null) {
            iniciarScannerAutomatico();
        }
    }, 1000);

    // ============ RODÍZIOS ============
    safeGet('aba-rodizios')?.addEventListener('shown.bs.tab', () => {
        console.log('🔄 Aba rodízios ativada — carregando...');
        if (typeof carregarRodizios === 'function') {
            carregarRodizios();
        } else {
            console.error('❌ carregarRodizios não existe! O gestao-geral-rodizio.js não foi carregado.');
        }
    });

    setTimeout(() => {
        if (document.getElementById('aba-rodizios')?.classList.contains('active')) {
            console.log('🔄 Aba rodízios é a inicial — carregando no load...');
            if (typeof carregarRodizios === 'function') {
                carregarRodizios();
            }
        }
    }, 1500);
    
    // ============ ATRASOS (LISTENERS) ============
    safeGet('modoAutomaticoBtn')?.addEventListener('click', () => setModo('automatico'));
    safeGet('modoManualBtn')?.addEventListener('click', () => setModo('manual'));
    safeGet('filtroTurmaManual')?.addEventListener('change', () => carregarAlunosPorTurma());
    safeGet('filtroBuscaManual')?.addEventListener('input', () => filtrarAlunosManual());
    
    safeGet('atraso-dashboard-tab')?.addEventListener('shown.bs.tab', () => {
        carregarDashboardAtrasos();
        carregarAtrasosRecentes(1);
    });
    safeGet('atraso-relatorios-tab')?.addEventListener('shown.bs.tab', () => carregarTurmasParaRelatorio());
    
    // 🆕 Evento da Aba Atrasos: Carrega Scanner, Filtros e Lista ao entrar
    safeGet('aba-atrasos')?.addEventListener('shown.bs.tab', () => {
        setTimeout(() => {
            if (modoAtual === 'automatico' && !scannerAutoAtivo) iniciarScannerAutomatico();
        }, 300);
        configurarFiltrosAtrasosRecentes();
        carregarAtrasosRecentes(1);
    });
    
    // ============ MÓDULOS EXTRAS ============
    const hoje = getDataLocalISO();
    ['autorizacaoData', 'justificativaData', 'segundaChamadaData'].forEach(id => {
        const el = safeGet(id);
        if (el) el.value = hoje;
    });
    
    // AUTORIZAÇÃO
    safeGet('modoAutomaticoAutorizacaoBtn')?.addEventListener('click', () => setModoModulo('autorizacao', 'automatico'));
    safeGet('modoManualAutorizacaoBtn')?.addEventListener('click', () => setModoModulo('autorizacao', 'manual'));
    safeGet('filtroTurmaManualAutorizacao')?.addEventListener('change', () => carregarAlunosTurmaModulo('autorizacao'));
    safeGet('filtroBuscaManualAutorizacao')?.addEventListener('input', () => filtrarAlunosManualModulo('autorizacao'));
    safeGet('aba-autorizacao')?.addEventListener('shown.bs.tab', () => {
        carregarTurmasManualModulo('autorizacao');
        carregarListaModulo('autorizacao', 1);
        setTimeout(() => {
            if (estados.autorizacao.modoAtual === 'automatico' && !estados.autorizacao.scannerAtivo) {
                iniciarScannerModulo('autorizacao');
            }
        }, 300);
        setTimeout(() => travarDataRegistroAutorizacao(), 400);
    });
    
    // JUSTIFICATIVA
    safeGet('modoAutomaticoJustificativaBtn')?.addEventListener('click', () => setModoModulo('justificativa', 'automatico'));
    safeGet('modoManualJustificativaBtn')?.addEventListener('click', () => setModoModulo('justificativa', 'manual'));
    safeGet('filtroTurmaManualJustificativa')?.addEventListener('change', () => carregarAlunosTurmaModulo('justificativa'));
    safeGet('filtroBuscaManualJustificativa')?.addEventListener('input', () => filtrarAlunosManualModulo('justificativa'));
    safeGet('aba-justificativa')?.addEventListener('shown.bs.tab', () => {
        carregarTurmasManualModulo('justificativa');
        carregarListaModulo('justificativa', 1);
        setTimeout(() => {
            if (estados.justificativa.modoAtual === 'automatico' && !estados.justificativa.scannerAtivo) {
                iniciarScannerModulo('justificativa');
            }
        }, 300);
    });
    
    // 2ª CHAMADA
    safeGet('modoAutomaticoSegundaChamadaBtn')?.addEventListener('click', () => setModoModulo('segundaChamada', 'automatico'));
    safeGet('modoManualSegundaChamadaBtn')?.addEventListener('click', () => setModoModulo('segundaChamada', 'manual'));
    safeGet('filtroTurmaManualSegundaChamada')?.addEventListener('change', () => carregarAlunosTurmaModulo('segundaChamada'));
    safeGet('filtroBuscaManualSegundaChamada')?.addEventListener('input', () => filtrarAlunosManualModulo('segundaChamada'));
    safeGet('aba-segunda-chamada')?.addEventListener('shown.bs.tab', () => {
        carregarTurmasManualModulo('segundaChamada');
        carregarListaModulo('segundaChamada', 1);
        setTimeout(() => {
            if (estados.segundaChamada.modoAtual === 'automatico' && !estados.segundaChamada.scannerAtivo) {
                iniciarScannerModulo('segundaChamada');
            }
        }, 300);
    });
    
    // UNIFORME
    safeGet('modoAutomaticoUniformeBtn')?.addEventListener('click', () => setModoModulo('uniforme', 'automatico'));
    safeGet('modoManualUniformeBtn')?.addEventListener('click', () => setModoModulo('uniforme', 'manual'));
    safeGet('filtroTurmaManualUniforme')?.addEventListener('change', () => carregarAlunosTurmaModulo('uniforme'));
    safeGet('filtroBuscaManualUniforme')?.addEventListener('input', () => filtrarAlunosManualModulo('uniforme'));
    safeGet('aba-uniforme')?.addEventListener('shown.bs.tab', () => {
        carregarTurmasManualModulo('uniforme');
        carregarListaModulo('uniforme', 1);
        setTimeout(() => {
            if (estados.uniforme.modoAtual === 'automatico' && !estados.uniforme.scannerAtivo) {
                iniciarScannerModulo('uniforme');
            }
        }, 300);
    });
    
    // ============ CARREGAMENTO INICIAL GERAL ============
    // 🆕 TRAVA A DATA DO REGISTRO JÁ NO CARREGAMENTO INICIAL
    setTimeout(() => travarDataRegistroAutorizacao(), 800);
    
    // Carrega as listas e os filtros de todos os módulos logo que a página abre
    carregarListaModulo('autorizacao', 1);
    carregarListaModulo('justificativa', 1);
    carregarListaModulo('segundaChamada', 1);
    
    // 🆕 CARREGA OS FILTROS E A LISTA DE ATRASOS NA INICIALIZAÇÃO
    configurarFiltrosAtrasosRecentes();
    carregarAtrasosRecentes(1);
    
    // ============ EVENTOS DOS MÓDULOS ============
    ['autorizacao', 'justificativa', 'segundaChamada', 'uniforme'].forEach(modulo => {
        configurarEventosModulo(modulo);
    });
    
    console.log('✅ Gestão Geral inicializada com sucesso');
});

window.addEventListener('beforeunload', () => {
    pararScannerAutomatico();
    pararScannerModulo('autorizacao');
    pararScannerModulo('justificativa');
    pararScannerModulo('segundaChamada');
    pararScannerModulo('uniforme');
    ['atraso', 'autorizacao', 'justificativa', 'segundaChamada', 'uniforme'].forEach(modulo => {
        pararMonitoramentoSessao(modulo);
    });
    // 🆕 Para o monitoramento do aluno
    pararMonitoramentoSessaoAluno('atraso');
    window.removeEventListener('resize', handleResizeCanvasTela);
});

// ============================================
// EXPORTS
// ============================================

// ============================================
// 🆕 SISTEMA DE SESSÃO DE ASSINATURA
// ============================================
(function exportarGestaoGeral() {
    const funcoes = {
        // ============================================
        // RESPONSÁVEL
        // ============================================
        toggleNecessitaAssinatura: typeof toggleNecessitaAssinatura !== 'undefined' ? toggleNecessitaAssinatura : null,
        abrirModalAssinatura: typeof abrirModalAssinatura !== 'undefined' ? abrirModalAssinatura : null,
        fecharModalAssinatura: typeof fecharModalAssinatura !== 'undefined' ? fecharModalAssinatura : null,
        reabrirModalAssinatura: typeof reabrirModalAssinatura !== 'undefined' ? reabrirModalAssinatura : null,
        copiarLinkAssinatura: typeof copiarLinkAssinatura !== 'undefined' ? copiarLinkAssinatura : null,
        cancelarSessaoAssinatura: typeof cancelarSessaoAssinatura !== 'undefined' ? cancelarSessaoAssinatura : null,
        refazerAssinatura: typeof refazerAssinatura !== 'undefined' ? refazerAssinatura : null,

        // ============================================
        // CANVAS INLINE (Responsável)
        // Responsável assina na própria tela da gestão
        // ============================================
        mostrarCanvasAssinaturaInline: typeof mostrarCanvasAssinaturaInline !== 'undefined' ? mostrarCanvasAssinaturaInline : null,
        voltarParaQRCode: typeof voltarParaQRCode !== 'undefined' ? voltarParaQRCode : null,
        limparCanvasInline: typeof limparCanvasInline !== 'undefined' ? limparCanvasInline : null,
        salvarAssinaturaInline: typeof salvarAssinaturaInline !== 'undefined' ? salvarAssinaturaInline : null,
        refazerAssinaturaInline: typeof refazerAssinaturaInline !== 'undefined' ? refazerAssinaturaInline : null,

        // ============================================
        // ALUNO (Apenas Atrasos)
        // ============================================
        toggleNecessitaAssinaturaAluno: typeof toggleNecessitaAssinaturaAluno !== 'undefined' ? toggleNecessitaAssinaturaAluno : null,
        abrirModalAssinaturaAluno: typeof abrirModalAssinaturaAluno !== 'undefined' ? abrirModalAssinaturaAluno : null,
        fecharModalAssinaturaAluno: typeof fecharModalAssinaturaAluno !== 'undefined' ? fecharModalAssinaturaAluno : null,
        reabrirModalAssinaturaAluno: typeof reabrirModalAssinaturaAluno !== 'undefined' ? reabrirModalAssinaturaAluno : null,
        cancelarSessaoAssinaturaAluno: typeof cancelarSessaoAssinaturaAluno !== 'undefined' ? cancelarSessaoAssinaturaAluno : null,
        refazerAssinaturaAluno: typeof refazerAssinaturaAluno !== 'undefined' ? refazerAssinaturaAluno : null,

        // ============================================
        // 🆕 CANVAS INLINE (Aluno)
        // Aluno assina na própria tela da gestão
        // ============================================
        mostrarCanvasAssinaturaAlunoInline: typeof mostrarCanvasAssinaturaAlunoInline !== 'undefined' ? mostrarCanvasAssinaturaAlunoInline : null,
        voltarParaQRCodeAluno: typeof voltarParaQRCodeAluno !== 'undefined' ? voltarParaQRCodeAluno : null,
        limparCanvasAlunoInline: typeof limparCanvasAlunoInline !== 'undefined' ? limparCanvasAlunoInline : null,
        salvarAssinaturaAlunoInline: typeof salvarAssinaturaAlunoInline !== 'undefined' ? salvarAssinaturaAlunoInline : null,
        refazerAssinaturaAlunoInline: typeof refazerAssinaturaAlunoInline !== 'undefined' ? refazerAssinaturaAlunoInline : null,

        // ============================================
        // COMUM (tela de assinatura via URL)
        // ============================================
        mostrarTelaAssinatura: typeof mostrarTelaAssinatura !== 'undefined' ? mostrarTelaAssinatura : null,
        limparAssinaturaTela: typeof limparAssinaturaTela !== 'undefined' ? limparAssinaturaTela : null,
        salvarAssinaturaTela: typeof salvarAssinaturaTela !== 'undefined' ? salvarAssinaturaTela : null
    };

    // Remove funções nulas
    Object.keys(funcoes).forEach(k => {
        if (funcoes[k] === null) {
            console.warn(`⚠️ [gestaoGeral] Função "${k}" não foi definida`);
            delete funcoes[k];
        }
    });

    window.gestaoGeral = funcoes;
    console.log('✅ [gestaoGeral] Exportado com', Object.keys(funcoes).length, 'funções:', Object.keys(funcoes).join(', '));
})();
