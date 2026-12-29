// frontend/js/admin-simples.js — arquivo principal do painel admin (núcleo da classe AdminSimples)
// Os demais métodos ficam em frontend/js/admin-simples/ e são carregados ANTES deste arquivo.

// frontend/js/admin-simples.js
// v2.0 - CORRIGIDO: modais com onClick isolado, funções faltantes adicionadas

// ============================================
// 🛡️ PROTEÇÃO CONTRA alert() NATIVO (Kodular)
// ============================================
(function protegerContraAlertNativo() {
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

            if (typeof window.adminSimples !== 'undefined' &&
                typeof window.adminSimples.showToast === 'function') {
                window.adminSimples.showToast(String(mensagem), 'info');
                return;
            }

            if (!isWebView) {
                console.log('%c[ALERT] ' + mensagem, 'background:#4f46e5;color:white;padding:4px 8px;border-radius:4px;');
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
                            style="width:100%;padding:12px;background:#4f46e5;color:white;
                                   border:none;border-radius:10px;font-size:14px;
                                   font-weight:600;cursor:pointer;">OK</button>
                </div>
            `;
            document.body.appendChild(modal);
        } finally {
            __alertaEmProgresso = false;
        }
    };

    console.log('🛡️ [Proteção] window.alert sobrescrito (admin-simples)');
})();

class AdminSimples {
    constructor() {
        this.abaAtual = 'dashboard';
        this.usuarios = [];
        this.turmas = [];
        this.provas = [];
        this.resultados = [];
        this.notificacoes = [];
        this.paginaAtual = 1;
        this.itensPorPagina = 10;
        this.usuario = null;

        // ===== SELECTS =====
        this.turmasParaSelect = [];
        this.professoresParaSelect = [];
        this.professoresLista = [];
        this.todosProfessoresLista = [];
        this.contagemPorProfessor = {};

        // ===== PROVAS =====
        this.provaGeradaSimples = null;
        this.anexosSimples = [];
        this.arquivosParaUploadSimples = [];

        // ===== NOTIFICAÇÕES =====
        this.usuariosSelecionados = new Set();
        this.tipoDestinatarioAtual = 'todos';
        this.filtroAtualNotificacao = '';
        this.roleFiltroNotificacao = 'todos';
        this.modoSelecaoIndividual = false;
        this.usuarioIndividualSelecionado = null;
        this.usuariosParaNotificacao = [];

        // ===== EIXOS / CURSOS =====
        this.eixos = [];
        this.cursos = [];
        this.arquivoSelecionado = null;

        // ===== RESULTADOS =====
        this.resultadosCompletos = [];
        this.resultadosFiltrados = [];
        this.paginaAtualResultados = 1;
        this.itensPorPaginaResultados = 15;

        // ===== PAGINAÇÃO USUÁRIOS / TURMAS =====
        this.paginaAtualUsuario = 1;
        this.usuariosFiltrados = [];
        this.paginaAtualTurma = 1;
        this.turmasFiltradas = [];

        // ===== CONTROLE DE MODAL =====
        this._modalTokenAtual = null;

        this.init();
    }

    async init() {
        console.log('🚀 Inicializando admin simples v2.0...');
        this.iniciarMenuMobileAutoFechar();
        this.iniciarTabelasResponsivas();
        await this.verificarAuth();
        this.atualizarDataHora();
        setInterval(() => this.atualizarDataHora(), 1000);

        // Carrega só o dashboard na inicialização (não puxa usuários)
        this.carregarFotoPerfilAdmin(); // em paralelo: não espera o dashboard
        await this.carregarDashboard();

        // Notificações em background (não bloqueia)
        this.carregarNotificacoes();
        setInterval(() => this.carregarNotificacoes(), 30000);

        // Recarrega foto se voltou da tela de editar perfil
        window.addEventListener('pageshow', async (event) => {
            if (event.persisted || (document.referrer && document.referrer.includes('editar-perfil'))) {
                setTimeout(() => {
                    if (adminSimples && typeof adminSimples.carregarFotoPerfilAdmin === 'function') {
                        adminSimples.carregarFotoPerfilAdmin();
                    }
                }, 300);
            }
        });
    }

    // ============================================================================
    // 🎯 SISTEMA DE MODAL CENTRALIZADO (CORRIGE O PROBLEMA DOS NOMES ERRADOS)
    // ============================================================================
    /**
     * Abre o modal principal.
     * @param {string} titulo - HTML do título
     * @param {string} conteudo - HTML do corpo
     * @param {boolean} mostrarSalvar - Se true, mostra o botão salvar
     * @param {Function|null} onSalvar - Callback do botão salvar (ISOLADO!)
     */
    abrirModal(titulo, conteudo, mostrarSalvar = true, onSalvar = null) {
        console.log('📂 Abrindo modal:', { titulo, mostrarSalvar, temOnSalvar: !!onSalvar });

        const modalTitle = document.getElementById('modalTitle');
        const modalBody = document.getElementById('modalBody');
        const modalSaveBtn = document.getElementById('modalSaveBtn');
        const modal = document.getElementById('modal');

        if (!modalTitle || !modalBody || !modal) {
            console.error('❌ Elementos do modal não encontrados');
            return;
        }

        modalTitle.innerHTML = titulo || 'Título';
        modalBody.innerHTML = conteudo || '<p style="padding: 20px; text-align: center;">Nenhum conteúdo disponível</p>';

        if (modalSaveBtn) {
            // 🔥 LIMPA QUALQUER ONCLICK ANTIGO PRIMEIRO
            modalSaveBtn.onclick = null;
            modalSaveBtn.removeAttribute('onclick');

            if (mostrarSalvar) {
                modalSaveBtn.style.display = 'inline-block';
                // 🔥 SE FOI PASSADO onSalvar, USA; SENÃO, NÃO FAZ NADA
                if (typeof onSalvar === 'function') {
                    modalSaveBtn.onclick = (e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        onSalvar();
                    };
                } else {
                    // Se não passou callback, o botão não faz nada (evita herdar onclick antigo)
                    modalSaveBtn.onclick = (e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        console.warn('⚠️ Botão salvar clicado, mas nenhum callback foi definido.');
                    };
                }
            } else {
                modalSaveBtn.style.display = 'none';
            }
        }

        modal.style.display = 'flex';
    }

    /**
     * Alias para compatibilidade — aponta para o mesmo modal.
     */
    openModal() {
        const modal = document.getElementById('modal');
        if (modal) modal.style.display = 'flex';
    }

    /**
     * Fecha o modal principal e RESETA o botão salvar.
     */
    fecharModal() {
        console.log('🔚 Fechando modal');
        const modal = document.getElementById('modal');
        if (modal) modal.style.display = 'none';

        const modalSaveBtn = document.getElementById('modalSaveBtn');
        if (modalSaveBtn) {
            modalSaveBtn.onclick = null;
            modalSaveBtn.removeAttribute('onclick');
            modalSaveBtn.style.display = 'inline-block';
            modalSaveBtn.innerHTML = '<i class="fas fa-save"></i> Salvar';
        }
    }

    /**
     * Alias — algumas funções chamam closeModal()
     */
    closeModal() {
        this.fecharModal();
    }

    // ============================================================================
    // AUTENTICAÇÃO / NAVEGAÇÃO
    // ============================================================================
    async verificarAuth() {
        const token = localStorage.getItem('auth_token');
        const userData = JSON.parse(localStorage.getItem('user_data') || '{}');

        if (!token) {
            window.location.href = 'login.html';
            return;
        }

        if (userData.role !== 'admin' && userData.role !== 'super_admin') {
            this.showToast('❌ Acesso negado', 'error');
            window.location.href = userData.role === 'professor' ? 'index.html' : 'aluno.html';
            return;
        }

        this.usuario = userData;
        const nomeEl = document.getElementById('adminNome');
        const emailEl = document.getElementById('adminEmail');
        if (nomeEl) nomeEl.textContent = userData.nome || 'Administrador';
        if (emailEl) emailEl.textContent = userData.email || 'admin@iemasaoluiscentro.net';

        document.querySelectorAll('.nav-item').forEach(item => {
            item.classList.remove('active');
            if (item.dataset.section === 'dashboard') {
                item.classList.add('active');
            }
        });
    }

    toggleMenu() {
        const sidebar = document.getElementById('sidebar');
        if (sidebar) sidebar.classList.toggle('active');
    }

    atualizarDataHora() {
        const agora = new Date();
        const el = document.getElementById('datetime');
        if (el) el.textContent = agora.toLocaleString('pt-BR');
    }

    // ============================================================================
    // DASHBOARD
    // ============================================================================
    async mudarAba(aba) {
        this.abaAtual = aba;

        // 📱 No mobile o menu é um "bottom sheet": fecha assim que a pessoa escolhe uma aba
        this.fecharMenuMobileSeAberto();

        document.querySelectorAll('.nav-item').forEach(item => item.classList.remove('active'));
        document.querySelectorAll('.nav-item[data-section="' + aba + '"]').forEach(item => item.classList.add('active'));

        const titulos = {
            dashboard: 'Dashboard', usuarios: 'Gerenciar Usuários', turmas: 'Gerenciar Turmas',
            provas: 'Gerenciar Provas', eixos: 'Gerenciar Eixos', cursos: 'Gerenciar Cursos',
            resultados: 'Resultados'
        };
        const pageTitle = document.getElementById('pageTitle');
        if (pageTitle) pageTitle.textContent = titulos[aba] || 'Dashboard';

        this.fecharPainelNotificacoes();
        if (typeof this.updateBottomNav === 'function') this.updateBottomNav(aba);

        // ⚡ Troca a área de conteúdo na hora: a tela anterior some no clique, e uma
        // resposta atrasada da aba antiga cai no elemento descartado (não sobrescreve a nova)
        const antiga = document.getElementById('contentArea');
        if (antiga) {
            const nova = antiga.cloneNode(false);
            nova.innerHTML = '<div class="loading-spinner"><div class="spinner"></div><p>Carregando...</p></div>';
            antiga.replaceWith(nova);
        }

        switch (aba) {
            case 'dashboard': await this.carregarDashboard(); break;
            case 'usuarios': await this.carregarUsuarios(); break;
            case 'turmas': await this.carregarTurmas(); break;
            case 'provas': await this.carregarProvas(); break;
            case 'eixos': await this.carregarEixos(); break;
            case 'cursos': await this.carregarCursos(); break;
            case 'resultados': await this.carregarResultados(); break;
        }
    }

    escapeHtml(text) {
        if (!text) return '';
        return String(text)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#039;')
            .replace(/\n/g, '\\n');
    }

    // ============================================================================
    // CARREGAR FOTO DE PERFIL
    // ============================================================================
    async carregarFotoPerfilAdmin() {
        try {
            const token = localStorage.getItem('auth_token');
            if (!token) return;

            const response = await fetch('/api/perfil/me', {
                headers: { 'Authorization': `Bearer ${token}` }
            });
            const data = await response.json();

            if (data.success && data.perfil && data.perfil.fotoPerfil) {
                const imgElement = document.getElementById('adminFotoPerfil');
                const iconElement = document.getElementById('adminAvatarIcon');
                if (imgElement && iconElement) {
                    imgElement.src = data.perfil.fotoPerfil;
                    imgElement.style.display = 'block';
                    iconElement.style.display = 'none';
                }
            }
        } catch (error) {
            console.error('❌ Erro ao carregar foto:', error);
        }
    }

    // ============================================================================
    // CONFIRMAÇÃO E TOAST
    // ============================================================================
    async confirmar(titulo, mensagem, textoSim = 'Sim', textoNao = 'Não') {
        return new Promise((resolve) => {
            const modal = document.getElementById('confirmModal');
            const titleEl = document.getElementById('confirmTitle');
            const messageEl = document.getElementById('confirmMessage');
            const btnSim = document.getElementById('confirmBtn');
            const btnNao = document.querySelector('#confirmModal .btn-cancel');

            if (!modal || !titleEl || !messageEl || !btnSim || !btnNao) {
                console.warn('⚠️ Modal de confirmação não encontrado, assumindo SIM');
                return resolve(true);
            }

            titleEl.innerHTML = titulo;
            messageEl.innerHTML = mensagem;
            btnSim.textContent = textoSim;
            btnNao.textContent = textoNao;

            modal.style.display = 'flex';

            const novoBtnSim = btnSim.cloneNode(true);
            const novoBtnNao = btnNao.cloneNode(true);
            btnSim.parentNode.replaceChild(novoBtnSim, btnSim);
            btnNao.parentNode.replaceChild(novoBtnNao, btnNao);

            const fechar = (resultado) => {
                modal.style.display = 'none';
                resolve(resultado);
            };

            novoBtnSim.addEventListener('click', () => fechar(true));
            novoBtnNao.addEventListener('click', () => fechar(false));

            const closeBtn = modal.querySelector('.modal-close');
            if (closeBtn) {
                const novoClose = closeBtn.cloneNode(true);
                closeBtn.parentNode.replaceChild(novoClose, closeBtn);
                novoClose.addEventListener('click', () => fechar(false));
            }
        });
    }

    fecharConfirmModal() {
        const modal = document.getElementById('confirmModal');
        if (modal) modal.style.display = 'none';
    }

    showToast(mensagem, tipo = 'info', duracao = 3000) {
        let container = document.getElementById('toastContainer');

        if (!container) {
            container = document.createElement('div');
            container.id = 'toastContainer';
            container.style.cssText = `position:fixed;top:20px;right:20px;z-index:99999;
                display:flex;flex-direction:column;gap:10px;pointer-events:none;`;
            document.body.appendChild(container);
        }

        const toast = document.createElement('div');
        toast.className = `toast ${tipo}`;
        toast.style.cssText = `background:${tipo === 'success' ? '#10b981' : tipo === 'error' ? '#ef4444' : tipo === 'warning' ? '#f59e0b' : '#3b82f6'};
            color:white;padding:14px 20px;border-radius:12px;font-size:14px;font-weight:500;
            box-shadow:0 4px 12px rgba(0,0,0,0.15);display:flex;align-items:center;gap:10px;
            pointer-events:auto;animation:slideIn 0.3s ease;max-width:400px;`;

        const icone = tipo === 'success' ? 'fa-check-circle'
            : tipo === 'error' ? 'fa-exclamation-circle'
            : tipo === 'warning' ? 'fa-exclamation-triangle'
            : 'fa-info-circle';

        toast.innerHTML = `<i class="fas ${icone}"></i> ${mensagem}`;

        if (!document.getElementById('toastStyle')) {
            const style = document.createElement('style');
            style.id = 'toastStyle';
            style.textContent = `
                @keyframes slideIn {
                    from { transform: translateX(100%); opacity: 0; }
                    to { transform: translateX(0); opacity: 1; }
                }`;
            document.head.appendChild(style);
        }

        container.appendChild(toast);

        setTimeout(() => {
            toast.style.transition = 'all 0.3s ease';
            toast.style.opacity = '0';
            toast.style.transform = 'translateX(100%)';
            setTimeout(() => toast.remove(), 300);
        }, duracao);
    }

    logout() {
        localStorage.removeItem('auth_token');
        localStorage.removeItem('user_data');
        window.location.href = 'login.html';
    }

    // ============================================================================
    // MENU MOBILE
    // ============================================================================
    abrirMenuLateral() {
        const sidebar = document.getElementById('sidebar');
        const overlay = document.getElementById('sidebarOverlay');
        if (sidebar) sidebar.classList.add('active');
        if (overlay) overlay.classList.add('active');
        document.body.style.overflow = 'hidden';
    }

    fecharMenuLateral() {
        const sidebar = document.getElementById('sidebar');
        if (sidebar) sidebar.classList.remove('active');
        // cobre tanto #sidebarOverlay quanto .sidebar-overlay
        document.querySelectorAll('#sidebarOverlay, .sidebar-overlay').forEach(o => o.classList.remove('active'));
        document.body.style.overflow = '';
    }

    // Fecha o menu só no mobile e só se estiver aberto
    fecharMenuMobileSeAberto() {
        if (!window.matchMedia('(max-width: 768px)').matches) return;
        const sidebar = document.getElementById('sidebar');
        if (sidebar && sidebar.classList.contains('active')) this.fecharMenuLateral();
    }

    // Qualquer toque num item do menu (inclusive os que não passam por mudarAba) fecha o menu
    iniciarMenuMobileAutoFechar() {
        if (this._menuAutoFecharAtivo) return;
        this._menuAutoFecharAtivo = true;
        document.addEventListener('click', (e) => {
            const item = e.target.closest && e.target.closest('#sidebar .nav-item');
            if (!item) return;
            // setTimeout: deixa o onclick do próprio item rodar primeiro
            setTimeout(() => this.fecharMenuMobileSeAberto(), 0);
        });
    }

    // ============================================================================
    // 📱 TABELAS → CARDS EM GRADE NO MOBILE
    // Copia o texto de cada <th> para o atributo data-label das <td> da mesma coluna
    // (o CSS usa isso para mostrar "rótulo: valor" dentro de cada card). Roda de novo
    // sozinho sempre que uma aba (usuários, provas, resultados...) re-renderiza a tabela.
    // ============================================================================
    rotularTabelas(raiz) {
        const escopo = raiz || document;
        escopo.querySelectorAll('#contentArea table:not(.tabela-original), .tab-content table:not(.tabela-original)').forEach(tabela => {
            const ths = tabela.querySelectorAll('thead tr:first-child th');
            if (!ths.length) return;

            const rotulos = Array.from(ths).map(th => (th.textContent || '').replace(/\s+/g, ' ').trim());
            // coluna-título = primeira coluna com texto (pula colunas só de checkbox)
            const idxTitulo = rotulos.findIndex(r => r !== '');
            const idxAcoes = rotulos.findIndex(r => /^a[cç][õo]es$/i.test(r));

            tabela.classList.add('tabela-cards');

            tabela.querySelectorAll('tbody tr').forEach(tr => {
                const tds = Array.from(tr.children).filter(c => c.tagName === 'TD');
                // linha de "carregando"/"nenhum resultado" (colspan) fica como está
                if (tds.length === 1 && tds[0].colSpan > 1) {
                    tr.classList.add('linha-aviso');
                    return;
                }
                tds.forEach((td, i) => {
                    if (td.dataset.label === undefined) td.dataset.label = rotulos[i] || '';
                    if (i === idxTitulo) td.classList.add('td-titulo');
                    else if (i === idxAcoes || (idxAcoes === -1 && i === tds.length - 1 && td.querySelector('button, a.btn'))) td.classList.add('td-acoes');
                    else if (!rotulos[i]) td.classList.add('td-sem-rotulo');
                });
            });
        });
    }

    iniciarTabelasResponsivas() {
        if (this._observadorTabelas) return;
        const iniciar = () => {
            const alvo = document.getElementById('contentArea') || document.querySelector('.main-content') || document.body;
            let agendado = false;
            const rodar = () => {
                agendado = false;
                try { this.rotularTabelas(); } catch (err) { console.warn('rotularTabelas:', err); }
            };
            this._observadorTabelas = new MutationObserver(() => {
                if (agendado) return;
                agendado = true;
                requestAnimationFrame(rodar);
            });
            this._observadorTabelas.observe(alvo, { childList: true, subtree: true });
            rodar();
        };
        if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', iniciar);
        else iniciar();
    }

    updateBottomNav(section) {
        document.querySelectorAll('#bottomNavSimples .nav-item-bottom').forEach(item => {
            item.classList.remove('active');
            if (item.dataset.section === section) item.classList.add('active');
        });
    }
}

// ============================================
// 🧩 ACOPLA OS MÓDULOS (frontend/js/admin-simples/*.js) À CLASSE
// Os módulos precisam ser carregados ANTES deste arquivo.
// ============================================
const __ADMIN_SIMPLES_MODULOS = ["adaptar-documento","notificacoes","notificacoes-massa","dashboard","usuarios","usuarios-form","turmas","turmas-alunos","eixos","cursos","provas-lista","provas-criar","provas-acoes","provas-impressao","resultados","resultados-exportacao"];

(function acoplarModulosAdminSimples() {
    const registro = window.__adminSimplesMixins || {};

    const faltando = __ADMIN_SIMPLES_MODULOS.filter(function (m) { return !registro[m]; });
    if (faltando.length) {
        console.error('❌ [admin-simples] Módulos não carregados: ' + faltando.join(', ') +
            ' — confira as tags <script> no HTML (eles vêm ANTES do admin-simples.js).');
    }

    const definidos = new Set(Object.getOwnPropertyNames(AdminSimples.prototype));
    __ADMIN_SIMPLES_MODULOS.forEach(function (nome) {
        const mixin = registro[nome];
        if (!mixin) return;
        Object.getOwnPropertyNames(mixin).forEach(function (metodo) {
            if (definidos.has(metodo)) {
                console.warn('⚠️ [admin-simples] "' + metodo + '" está definido em mais de um lugar (o módulo ' + nome + ' sobrescreve)');
            }
            definidos.add(metodo);
        });
        Object.defineProperties(AdminSimples.prototype, Object.getOwnPropertyDescriptors(mixin));
    });
})();

// fim da classe AdminSimples

// ============================================
// INICIALIZAÇÃO
// ============================================
const adminSimples = new AdminSimples();

window.adminSimples = adminSimples;

// ============================================
// FUNÇÕES GLOBAIS
// ============================================

/**
 * Fecha o menu lateral e volta ao topo
 */
function fecharMenuEVoltar() {
    const sidebar = document.getElementById('sidebar');
    const overlay = document.querySelector('.sidebar-overlay');
    const overlayAlt = document.getElementById('sidebarOverlay');

    if (sidebar) sidebar.classList.remove('active');
    if (overlay) overlay.classList.remove('active');
    if (overlayAlt) overlayAlt.classList.remove('active');

    document.body.style.overflow = '';
    window.scrollTo({ top: 0, behavior: 'smooth' });
}

/**
 * Fecha o modal de edição de prova (chamado por botão HTML inline)
 */
function fecharModalEditarSimples() {
    const modal = document.getElementById('modalEditarProvaSimples');
    if (modal) modal.style.display = 'none';
}

/**
 * Formata CPF no input
 */
function formatarCPF(input) {
    let cpf = input.value.replace(/\D/g, '').substring(0, 11);
    if (cpf.length > 9) {
        cpf = cpf.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, '$1.$2.$3-$4');
    } else if (cpf.length > 6) {
        cpf = cpf.replace(/(\d{3})(\d{3})(\d{1,3})/, '$1.$2.$3');
    } else if (cpf.length > 3) {
        cpf = cpf.replace(/(\d{3})(\d{1,3})/, '$1.$2');
    }
    input.value = cpf;
}

/**
 * Formata telefone no input
 */
function formatarTelefone(input) {
    let telefone = input.value.replace(/\D/g, '').substring(0, 11);
    if (telefone.length > 10) {
        telefone = telefone.replace(/(\d{2})(\d{5})(\d{4})/, '($1) $2-$3');
    } else if (telefone.length > 6) {
        telefone = telefone.replace(/(\d{2})(\d{4})(\d{0,4})/, '($1) $2-$3');
    } else if (telefone.length > 2) {
        telefone = telefone.replace(/(\d{2})(\d{0,5})/, '($1) $2');
    }
    input.value = telefone;
}

// Log de inicialização
console.log('%c✅ admin-simples.js v2.0 carregado com sucesso!',
    'background:#10b981;color:white;padding:4px 12px;border-radius:6px;font-weight:600;');