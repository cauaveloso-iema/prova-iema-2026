// frontend/js/secretaria.js — núcleo do painel da Secretaria (estado, utilitários, init, exports)
// Os módulos ficam em frontend/js/secretaria/ e são carregados ANTES deste arquivo.
// ⚠️ Este arquivo precisa ser o ÚLTIMO da lista: o init registra o DOMContentLoaded principal e os exports usam funções dos módulos.

// ============================================
// ESTADO
// ============================================

// frontend/js/secretaria.js
// ============================================
// SECRETARIA - CONSULTA + DECLARAÇÕES
// ============================================

let token = localStorage.getItem('auth_token');

let modoAtual = 'automatico';

let currentAluno = null;

let scannerAuto = null;

let scannerAutoAtivo = false;

let turmasDisponiveis = [];

let cursosDisponiveis = [];

let alunosPorTurma = [];

let motivoConsulta = 'todos';

let resultadosPorData = [];

const autocompleteState = {
    alunos: [],
    carregado: false,
    carregando: false
};

let relatorioAtual = null;

let tipoRelatorioAtual = 'geral';

const charts = { motivos: null };

let notificacoesInterval = null;

let __notificacoesCache = [];

let __lembretesCache = [];

// ============================================
// 🔥 ESTADO DAS DECLARAÇÕES
// ============================================
let tipoDeclaracaoAtual = 'aluno';

let usuarioSelecionadoDeclaracao = null;

let usuarioSelecionadoAlunoResp = null;

let declaracoesHistorico = [];

let opcoesDeclaracao = {
    cargos: [],
    funcoes: [],
    cargasHorarias: [],
    motivosDeclaracao: [],
    parentescos: [],
    anosCursados: []
};

// Cache de alunos para a busca por turma nas declarações
let alunosDeclaracaoPorTurma = [];

// Cache do contador vindo direto do servidor (mais confiável)
let __totalNaoLidasServidor = null;

// ============================================
// UTILITARIOS
// ============================================

// ============================================
// UTILITÁRIOS
// ============================================
function safeGet(id) { return document.getElementById(id); }

function safeSetText(id, value) { const el = safeGet(id); if (el) el.textContent = value; }

function getDataLocalISO(dateObj) {
    const d = dateObj || new Date();
    return d.getFullYear() + '-' +
        String(d.getMonth() + 1).padStart(2, '0') + '-' +
        String(d.getDate()).padStart(2, '0');
}

// Converte "YYYY-MM-DD" para "DD de mês de YYYY"
function formatarDataEmissaoExtenso(isoDate) {
    if (!isoDate) return '';
    if (!/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) return isoDate;

    const meses = [
        'janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho',
        'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'
    ];
    const [ano, mes, dia] = isoDate.split('-').map(Number);
    return `${String(dia).padStart(2, '0')} de ${meses[mes - 1]} de ${ano}`;
}

function escapeHTML(str) {
    if (typeof str !== 'string') return '';
    return str.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
              .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

function escapeRegex(str) {
    return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function formatarCPF(cpf) {
    if (!cpf) return '';
    const numeros = cpf.replace(/\D/g, '');
    if (numeros.length !== 11) return cpf;
    return numeros.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, '$1.$2.$3-$4');
}

function gerarAvatarSVG(nome) {
    const inicial = (nome || '?').charAt(0).toUpperCase();
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="100" height="100" viewBox="0 0 100 100"><defs><linearGradient id="g" x1="0%" y1="0%" x2="100%" y2="100%"><stop offset="0%" stop-color="#10b981"/><stop offset="100%" stop-color="#059669"/></linearGradient></defs><circle cx="50" cy="50" r="50" fill="url(#g)"/><text x="50" y="50" font-family="Arial,sans-serif" font-size="45" font-weight="bold" fill="white" text-anchor="middle" dominant-baseline="central">${inicial}</text></svg>`;
    return 'data:image/svg+xml;base64,' + btoa(unescape(encodeURIComponent(svg)));
}

function getMotivoLabel(motivo) {
    const labels = {
        'problemas_pessoais': 'Problemas Pessoais',
        'problemas_saude': 'Problemas de Saúde',
        'viagem': 'Viagem',
        'outros': 'Outros'
    };
    return labels[motivo] || motivo;
}

function getPeriodoFaltaFormatado(j) {
    if (!j) return null;
    if (j.periodoFaltaFormatado) return j.periodoFaltaFormatado;
    if (!j.periodoFaltaInicio) return null;
    const ini = new Date(j.periodoFaltaInicio);
    const fim = j.periodoFaltaFim ? new Date(j.periodoFaltaFim) : ini;
    const fmt = (d) => d.toLocaleDateString('pt-BR');
    const iniDia = new Date(ini.getFullYear(), ini.getMonth(), ini.getDate());
    const fimDia = new Date(fim.getFullYear(), fim.getMonth(), fim.getDate());
    if (iniDia.getTime() === fimDia.getTime()) return fmt(iniDia);
    return `${fmt(iniDia)} a ${fmt(fimDia)}`;
}

function getTipoProvaFormatado(j) {
    if (!j) return null;
    if (j.tipoProvaPerdidaFormatado) return j.tipoProvaPerdidaFormatado;
    if (!j.tipoProvaPerdida) return null;
    if (j.tipoProvaPerdida === 'Outros' && j.tipoProvaPerdidaOutros) {
        return `Outros (${j.tipoProvaPerdidaOutros})`;
    }
    return j.tipoProvaPerdida;
}

function notificar(mensagem, tipo = 'success', duracao = 3500) {
    let container = document.getElementById('toastContainer');
    if (!container) {
        container = document.createElement('div');
        container.id = 'toastContainer';
        container.style.cssText = `
            position: fixed; top: 20px; right: 20px; z-index: 99999;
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
        box-shadow: 0 4px 12px rgba(0,0,0,0.2); font-size: 14px; max-width: 380px;
        display: flex; align-items: center; gap: 10px; pointer-events: auto;
        animation: slideInToast 0.3s ease; font-family: inherit;
    `;
    toast.innerHTML = `<span style="font-size:18px;">${c.icon}</span><span>${escapeHTML(mensagem)}</span>`;
    container.appendChild(toast);
    setTimeout(() => {
        toast.style.opacity = '0';
        toast.style.transform = 'translateX(100%)';
        toast.style.transition = 'all 0.3s ease';
        setTimeout(() => toast.remove(), 300);
    }, duracao);
}

// ============================================
// SISTEMA DE NOTIFICAÇÕES
// ============================================
function isWebViewNotif() {
    return /wv|WebView|Android.*Version\/[\d.]+.*Chrome/i.test(navigator.userAgent) ||
           (typeof window.AppInventor !== 'undefined');
}

function mostrarNotificacaoInterna(mensagem, tipo = 'info') {
    if (!isWebViewNotif()) { alert(mensagem); return; }
    const modal = document.createElement('div');
    modal.style.cssText = `position: fixed; top: 0; left: 0; width: 100%; height: 100%;
        background: rgba(0,0,0,0.6); display: flex; align-items: center; justify-content: center;
        z-index: 999999; padding: 20px; box-sizing: border-box;`;
    const icones = { success: '✅', error: '❌', warning: '⚠️', info: 'ℹ️' };
    const cores = { success: '#10b981', error: '#dc2626', warning: '#f59e0b', info: '#10b981' };
    modal.innerHTML = `
        <div style="background: white; border-radius: 16px; padding: 25px; max-width: 380px; width: 100%;
                    box-shadow: 0 20px 60px rgba(0,0,0,0.3); text-align: center;">
            <div style="font-size: 48px; margin-bottom: 15px;">${icones[tipo] || 'ℹ️'}</div>
            <p style="margin: 0 0 20px; color: #374151; font-size: 15px; line-height: 1.5; white-space: pre-line;">${mensagem}</p>
            <button onclick="this.closest('div').parentElement.remove()"
                    style="width: 100%; padding: 12px; background: ${cores[tipo] || cores.info};
                           color: white; border: none; border-radius: 10px; font-size: 14px;
                           font-weight: 600; cursor: pointer;">OK</button>
        </div>`;
    document.body.appendChild(modal);
}

function confirmarInternoNotif(mensagem) {
    return new Promise((resolve) => {
        const old = document.getElementById('confirmInternoModalNotif');
        if (old) old.remove();
        const modalHtml = `
            <div class="modal fade" id="confirmInternoModalNotif" tabindex="-1" data-bs-backdrop="static">
                <div class="modal-dialog modal-dialog-centered">
                    <div class="modal-content">
                        <div class="modal-header" style="background: linear-gradient(135deg, #10b981, #059669); color: white;">
                            <h5 class="modal-title"><i class="fas fa-question-circle"></i> Confirmação</h5>
                        </div>
                        <div class="modal-body" style="white-space: pre-line; font-size: 15px;">${escapeHTML(mensagem)}</div>
                        <div class="modal-footer">
                            <button type="button" class="btn btn-secondary" id="btnCancelarConfirmInternoNotif">
                                <i class="fas fa-times"></i> Cancelar</button>
                            <button type="button" class="btn btn-danger" id="btnConfirmarConfirmInternoNotif">
                                <i class="fas fa-check"></i> Confirmar</button>
                        </div>
                    </div>
                </div>
            </div>`;
        document.body.insertAdjacentHTML('beforeend', modalHtml);
        const modalEl = document.getElementById('confirmInternoModalNotif');
        const modal = new bootstrap.Modal(modalEl);
        modal.show();
        const finalizar = (resultado) => {
            modal.hide();
            setTimeout(() => modalEl.remove(), 300);
            resolve(resultado);
        };
        document.getElementById('btnConfirmarConfirmInternoNotif').addEventListener('click', () => finalizar(true));
        document.getElementById('btnCancelarConfirmInternoNotif').addEventListener('click', () => finalizar(false));
    });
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

// ============================================
// INIT
// ============================================

// ============================================
// INICIALIZAÇÃO
// ============================================
document.addEventListener('DOMContentLoaded', async () => {
    if (!token) { window.location.href = '/login.html'; return; }
    const userData = JSON.parse(localStorage.getItem('user_data') || '{}');
    const allowedRoles = ['secretaria', 'super_admin', 'admin'];
    if (!allowedRoles.includes(userData.role)) {
        alert('Acesso negado.'); window.location.href = '/login.html'; return;
    }
    safeSetText('userName', userData.nome || 'Secretaria');
    safeSetText('userRole', 'Secretaria');
    safeSetText('dataAtual', new Date().toLocaleDateString('pt-BR'));

    await carregarFotoPerfil();
    configurarEventos();
    await carregarTurmasParaManual();
    await carregarCursosDisponiveis();
    await carregarOpcoesDeclaracao();
    await carregarTurmasDeclaracao();

    setTimeout(iniciarSistemaNotificacoes, 500);
    // Garante que o badge apareça logo (sem esperar 30s do polling)
    setTimeout(async () => {
        try { await carregarTudo(); } catch (e) { /* silencioso */ }
    }, 1200);
    setTimeout(() => { if (safeGet('modoAutomatico')?.offsetParent !== null) iniciarScannerAutomatico(); }, 800);

    selecionarTipoDeclaracao('aluno');

    // 🆕 Listener da aba Dashboard → carrega ao abrir
    const abaDashboard = safeGet('aba-dashboard');
    if (abaDashboard) {
        abaDashboard.addEventListener('shown.bs.tab', carregarDashboard);
    }

    // Se a aba Dashboard já estiver ativa no load, carrega
    if (abaDashboard && abaDashboard.classList.contains('active')) {
        carregarDashboard();
    }

    // 🆕 Processa deep-link (?tab=por-data&dataInicio=...&autorizacaoId=...)
    await processarDeepLink();
});

window.addEventListener('beforeunload', () => {
    pararScannerAutomatico();
    if (notificacoesInterval) clearInterval(notificacoesInterval);
});

// ============================================
// EVENTOS
// ============================================
function configurarEventos() {
    safeGet('modoAutomaticoBtn')?.addEventListener('click', () => setModo('automatico'));
    safeGet('modoManualBtn')?.addEventListener('click', () => setModo('manual'));
    safeGet('modoDataBtn')?.addEventListener('click', () => setModo('data'));
    safeGet('filtroTurmaManual')?.addEventListener('change', () => carregarAlunosPorTurma());
    safeGet('filtroBuscaManual')?.addEventListener('input', () => filtrarAlunosManual());
    safeGet('btnBuscarPorData')?.addEventListener('click', () => buscarPorData());
    safeGet('filtroDataNome')?.addEventListener('keypress', (e) => { if (e.key === 'Enter') buscarPorData(); });
    safeGet('btnBuscarJustificativas')?.addEventListener('click', () => buscarJustificativasDoAluno());

    safeGet('tipoRelatorio')?.addEventListener('change', (e) => {
        const tipo = e.target.value;
        const divTurma = safeGet('filtroTurmaDiv');
        const divAluno = safeGet('filtroAlunoDiv');
        if (divTurma) divTurma.style.display = tipo === 'turma' ? 'block' : 'none';
        if (divAluno) divAluno.style.display = tipo === 'aluno' ? 'block' : 'none';
        safeGet('btnExportarCSV').disabled = true;
        safeGet('btnExportarPDF').disabled = true;
        relatorioAtual = null;
        if (tipo === 'aluno') configurarAutocompleteRelatorio();
    });

    safeGet('buscaAlunoRelatorio')?.addEventListener('input', (e) => {
        const termo = e.target.value.trim();
        const hiddenInput = safeGet('filtroAluno');
        if (hiddenInput) hiddenInput.value = '';
        const infoEl = safeGet('alunoSelecionadoInfo');
        if (infoEl) infoEl.textContent = '';
        if (termo.length < 2) {
            const listEl = safeGet('autocompleteAlunoList');
            if (listEl) listEl.style.display = 'none';
            return;
        }
        filtrarAutocompleteRelatorio(termo);
    });

    safeGet('btnExportarCSV')?.addEventListener('click', exportarCSV);
    safeGet('btnExportarPDF')?.addEventListener('click', exportarPDF);

    // Declarações — busca principal por nome
    safeGet('declBuscaUsuario')?.addEventListener('input', (e) => {
        const termo = e.target.value.trim();
        if (termo.length < 2) {
            const listEl = safeGet('declAutocompleteList');
            if (listEl) listEl.style.display = 'none';
            return;
        }
        buscarUsuarioDeclaracao(termo);
    });

    // Declarações — busca por turma
    safeGet('declFiltroTurma')?.addEventListener('change', () => carregarAlunosDeclaracaoPorTurma());
    safeGet('declFiltroNomeTurma')?.addEventListener('input', () => filtrarAlunosDeclaracaoTurma());

    safeGet('histFiltroNome')?.addEventListener('keypress', (e) => { if (e.key === 'Enter') carregarHistoricoDeclaracoes(); });
}

// ============================================
// EXPORTS
// ============================================

// ============================================
// EXPORTAR GLOBAIS
// ============================================
window.setModo = setModo;

window.selecionarMotivoConsulta = selecionarMotivoConsulta;

window.limparAlunoSelecionado = limparAlunoSelecionado;

window.buscarJustificativasDoAluno = buscarJustificativasDoAluno;

window.verJustificativa = verJustificativa;

window.imprimirJustificativa = imprimirJustificativa;

window.carregarRelatorio = carregarRelatorio;

window.exportarCSV = exportarCSV;

window.exportarPDF = exportarPDF;

window.logout = logout;

window.notificar = notificar;

window.buscarPorData = buscarPorData;

window.exportarCSVData = exportarCSVData;

window.exportarPDFData = exportarPDFData;

window.limparFiltrosData = limparFiltrosData;

window.toggleVistoJustificativa = toggleVistoJustificativa;

window.marcarComoVistoAutomatico = marcarComoVistoAutomatico;

window.marcarTodasVisiveisComoVistas = marcarTodasVisiveisComoVistas;

window.selecionarTipoDeclaracao = selecionarTipoDeclaracao;

window.limparFormularioDeclaracao = limparFormularioDeclaracao;

window.emitirDeclaracao = emitirDeclaracao;

window.visualizarDeclaracao = visualizarDeclaracao;

window.reimprimirDeclaracao = reimprimirDeclaracao;

window.excluirDeclaracao = excluirDeclaracao;

window.carregarHistoricoDeclaracoes = carregarHistoricoDeclaracoes;

window.limparFiltrosHistorico = limparFiltrosHistorico;

window.selecionarUsuarioDeclaracao = selecionarUsuarioDeclaracao;

window.selecionarAlunoResponsavel = selecionarAlunoResponsavel;

window.onSelectComOutro = onSelectComOutro;

// 🆕 Lembretes retroativos
window.abrirLembreteRetroativo = abrirLembreteRetroativo;

window.destacarRegistroPorId = destacarRegistroPorId;

window.processarDeepLink = processarDeepLink;

// 🆕 Dashboard
window.carregarDashboard = carregarDashboard;

window.renderizarGraficoMotivos = renderizarGraficoMotivos;

window.abrirNotificacoes = abrirNotificacoes;

window.fecharNotificacoes = fecharNotificacoes;

window.marcarTodasLidas = marcarTodasLidas;

window.limparMinhasNotificacoes = limparMinhasNotificacoes;

window.mostrarNotificacaoInterna = mostrarNotificacaoInterna;

window.confirmarInternoNotif = confirmarInternoNotif;

window.abrirNotificacao = abrirNotificacao;
