// frontend/js/setor-pedagogico.js — NÚCLEO do painel do Setor Pedagógico
// ⚠️ Carregue ANTES dos módulos de frontend/js/setor-pedagogico/ .
// Os módulos estendem SetorPedagogico.prototype. A instanciação fica em setor-pedagogico/iniciar.js (último).

// js/setor-pedagogico.js
// ============================================================================
// CLASSE PRINCIPAL - SETOR PEDAGÓGICO (REFATORADO)
// ============================================================================
// Responsabilidades:
//   - Boas-vindas (home)
//   - Provas (visualizar/imprimir normal)
//   - 2ª Chamada
//   - Substituição de Professores
//   - Gestão de Professores
//   - Autorização de Visitas
//   - Adaptar Documento (global)
//   - Notificações
//
// ⚠️ Módulo AEE (Alunos, Relatórios de Acessibilidade, Provas Adaptadas)
//    está em: js/aee-module.js
// ============================================================================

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

            if (typeof window.setorPedagogico !== 'undefined' &&
                typeof window.setorPedagogico.showToast === 'function') {
                window.setorPedagogico.showToast(String(mensagem), 'info');
                return;
            }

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
                            style="width:100%;padding:12px;background:#f59e0b;color:white;
                                   border:none;border-radius:10px;font-size:14px;
                                   font-weight:600;cursor:pointer;">OK</button>
                </div>
            `;
            document.body.appendChild(modal);
        } finally {
            __alertaEmProgresso = false;
        }
    };

    console.log('🛡️ [Proteção] window.alert sobrescrito (setor pedagógico)');
})();

// ✅ Helper: retorna data LOCAL no formato YYYY-MM-DD (evita bug de UTC)
function getDataLocalISO(dateObj) {
    const d = dateObj || new Date();
    return d.getFullYear() + '-' +
        String(d.getMonth() + 1).padStart(2, '0') + '-' +
        String(d.getDate()).padStart(2, '0');
}

class SetorPedagogico {
    constructor() {
        this.token = localStorage.getItem('auth_token');
        this.currentUser = null;
        this.notificacoes = [];
        this.arquivoSelecionadoSetor = null;
        this.temPermissao2Chamada = false;
        this.temPermissaoSubstituicao = false;
        this.temPermissaoVisitas = false;
        this.temPermissaoGestaoProfessores = false;
        this.temPermissaoAEE = false;
        this.temPermissaoProtocoloProvas = false;
        this._visitasInicializado = false;

        this.estadoSegundaChamada = {
            currentAluno: null,
            motivoSelecionado: null,
            modoAtual: 'automatico',
            alunosPorTurma: [],
            scanner: null,
            scannerAtivo: false,
            sessaoAssinaturaId: null,
            assinaturaCapturada: null,
            monitoramentoInterval: null,
            qrCodeDataUrl: null
        };

        this.assinaturaSegundaChamada = {
            canvas: null, ctx: null, desenhando: false,
            temAssinatura: false, lastX: 0, lastY: 0
        };

        this.relatorio2Chamada = null;

        this.paginacao2Chamada = {
            paginaAtual: 1,
            porPagina: 10,
            totalRegistros: 0,
            totalPaginas: 0
        };

        this.autocomplete2Chamada = {
            alunos: [], filtrados: [], indice: -1,
            carregado: false, carregando: false
        };

        this.charts2Chamada = { motivos: null, atrasos: null, turmas: null };

        this.substituicaoState = {
            professores: [],
            turmas: [],
            substituicoes: [],
            relatorioAtual: null,
            editandoId: null,
            substituicaoParaImprimir: null,
            charts: { motivos: null, horarios: null, dias: null, turmas: null },
            formData: {
                professorAusente: null,
                professorSubstituto: null,
                turma: '',
                data: '',
                horario: null,
                motivo: '',
                motivoDetalhes: '',
                observacoes: '',
                substitutoAusente: false,
                substitutoAusenteMotivo: '',
                substitutoAusenteObservacoes: ''
            }
        };

        this.atrasosState = {
            professores: [],
            turmas: [],
            atrasos: [],
            relatorioAtual: null,
            editandoId: null,
            professorSelecionado: null,
            charts: { motivos: null, horarios: null, dias: null }
        };

        this.init();
    }

    async init() {
        console.log('🚀 Inicializando Setor Pedagógico...');

        // ============================================
        // 🆕 MODO ASSINATURA (URL com ?assinatura=UUID)
        // ============================================
        const modoAssinatura = new URLSearchParams(window.location.search).get('assinatura');
        if (modoAssinatura) {
            console.log('📱 Modo assinatura detectado:', modoAssinatura);
            try {
                const userData = JSON.parse(localStorage.getItem('user_data') || '{}');
                if (userData.nome) this.currentUser = userData;

                if (this.token) {
                    const data = await this.apiRequest('/api/auth/me');
                    if (data.success) {
                        this.currentUser = data.user;
                        localStorage.setItem('user_data', JSON.stringify(this.currentUser));
                    }
                }
            } catch (e) {
                console.warn('Erro ao carregar usuário no modo assinatura:', e);
            }
            await this.mostrarTelaAssinatura(modoAssinatura);
            return;
        }

        // ============================================
        // INIT NORMAL (exige login)
        // ============================================
        if (!this.token) {
            window.location.href = '/login.html';
            return;
        }

        // 🚀 1) Usuário local (síncrono) — já mostra nome na hora
        try {
            const userData = JSON.parse(localStorage.getItem('user_data') || '{}');
            if (userData.nome) {
                this.currentUser = userData;
                const el = document.getElementById('userName');
                if (el) el.textContent = userData.nome;
            }
        } catch (e) {}

        // 🚀 2) Renderiza a home IMEDIATAMENTE (sem esperar rede)
        this.setupNavigation();
        this.loadBoasVindas();

        // 🚀 3) Tudo em paralelo (não bloqueia a tela)
        Promise.allSettled([
            this.loadUser(),
            this.carregarFotoPerfil(),
            this.carregarNotificacoes(),
            this.verificarPermissoesEspeciais()
        ]).then(() => {
            // Re-renderiza a home quando as permissões chegarem (pra mostrar módulos corretos)
            this.loadBoasVindas();
        });

        // 🚀 4) Preaquece visitas em background (NÃO bloqueia)
        setTimeout(() => {
            if (this.temPermissaoVisitas) this._preaquecerModuloVisitas();
        }, 1500);

        // 🚀 5) Notificações com lock interno (a própria função já controla)
        setInterval(() => this.carregarNotificacoes(), 30000);

        // ============================================
        // 🔥 MÓDULO FORÇADO VIA URL
        // ============================================
        const urlParams = new URLSearchParams(window.location.search);
        const moduloForcado = urlParams.get('modulo');

        if (moduloForcado) {
            setTimeout(async () => {
                const modulosValidos = {
                    'gestao-professores': { metodo: () => this.loadGestaoProfessores(), permissao: () => this.temPermissaoGestaoProfessores, nome: 'Gestão de Professores' },
                    'substituicao-professores': { metodo: () => this.loadSubstituicaoProfessores(), permissao: () => this.temPermissaoSubstituicao, nome: 'Substituição de Professores' },
                    'segunda-chamada': { metodo: () => this.loadSegundaChamada(), permissao: () => this.temPermissao2Chamada, nome: '2ª Chamada' },
                    'visitas': { metodo: () => this.loadVisitas(), permissao: () => this.temPermissaoVisitas, nome: 'Autorização de Visitas' },
                    'aee': { metodo: () => this.loadAEE(), permissao: () => this.temPermissaoAEE, nome: 'AEE' },
                    'protocolo-provas': { metodo: () => this.loadProtocoloProvas(), permissao: () => this.temPermissaoProtocoloProvas, nome: 'Protocolo de Provas' }
                };

                if (modulosValidos[moduloForcado]) {
                    const modulo = modulosValidos[moduloForcado];
                    const userData = JSON.parse(localStorage.getItem('user_data') || '{}');
                    const isAdmin = ['admin', 'super_admin'].includes(userData.role);

                    if (modulo.permissao() || isAdmin) {
                        if (isAdmin) {
                            if (moduloForcado === 'gestao-professores') this.temPermissaoGestaoProfessores = true;
                            if (moduloForcado === 'substituicao-professores') this.temPermissaoSubstituicao = true;
                            if (moduloForcado === 'segunda-chamada') this.temPermissao2Chamada = true;
                            if (moduloForcado === 'visitas') this.temPermissaoVisitas = true;
                            if (moduloForcado === 'aee') this.temPermissaoAEE = true;
                            if (moduloForcado === 'protocolo-provas') this.temPermissaoProtocoloProvas = true;
                        }
                        console.log(`✅ Abrindo módulo: ${modulo.nome}`);
                        await modulo.metodo();
                        this.navigateTo(moduloForcado);
                    } else {
                        console.warn(`⚠️ Sem permissão para ${modulo.nome}`);
                    }
                } else {
                    console.warn('⚠️ Módulo inválido:', moduloForcado);
                }
            }, 500);
        }
    }

    async loadUser() {
        try {
            const userData = JSON.parse(localStorage.getItem('user_data') || '{}');
            if (userData.nome) {
                this.currentUser = userData;
                document.getElementById('userName').textContent = userData.nome;
            }

            const data = await this.apiRequest('/api/auth/me');
            if (data.success) {
                this.currentUser = data.user;
                document.getElementById('userName').textContent = this.currentUser.nome;
                localStorage.setItem('user_data', JSON.stringify(this.currentUser));

                if (this.currentUser.role !== 'setor_pedagogico' &&
                    this.currentUser.role !== 'admin' &&
                    this.currentUser.role !== 'super_admin') {
                    window.location.href = '/login.html';
                }
            }
        } catch (error) {
            console.error('Erro ao carregar usuário:', error);
        }
    }

    async verificarPermissoesEspeciais() {
        if (!this.token) return;

        const CACHE_KEY = '_permissoesSetorPedagogico';
        const CACHE_TTL = 5 * 60 * 1000; // 5 min

        // 🔥 1) Cache em sessionStorage
        try {
            const cached = sessionStorage.getItem(CACHE_KEY);
            if (cached) {
                const { data, ts } = JSON.parse(cached);
                if (Date.now() - ts < CACHE_TTL) {
                    console.log('⚡ Permissões do cache (sessionStorage)');
                    this._aplicarPermissoes(data);
                    return;
                }
            }
        } catch (e) {}

        const modulos = [
            { key: 'segunda_chamada_setor_pedagogico', prop: 'temPermissao2Chamada', nav: 'navSegundaChamada', menu: 'menuItemSegundaChamada' },
            { key: 'substituicao_professores_setor_pedagogico', prop: 'temPermissaoSubstituicao', nav: 'navSubstituicaoProfessores', menu: 'menuItemSubstituicaoProfessores' },
            { key: 'autorizacao_visitas', prop: 'temPermissaoVisitas', nav: 'navVisitas', menu: 'menuItemVisitas' },
            { key: 'gestao_professores_setor_pedagogico', prop: 'temPermissaoGestaoProfessores', nav: 'navGestaoProfessores', menu: 'menuItemGestaoProfessores' },
            { key: 'aee_setor_pedagogico', prop: 'temPermissaoAEE', nav: 'navAEE', menu: 'menuItemAEE' },
            { key: 'protocolo_provas_setor_pedagogico', prop: 'temPermissaoProtocoloProvas', nav: 'navProtocoloProvas', menu: null }
        ];

        // 🚀 2) TUDO EM PARALELO
        const resultados = await Promise.allSettled(
            modulos.map(m =>
                fetch(`/api/admin/permissoes-modulos/verificar/${m.key}`, {
                    headers: { 'Authorization': `Bearer ${this.token}` }
                }).then(r => r.json()).then(d => ({ ...m, temPermissao: !!(d.success && d.temPermissao) }))
                .catch(err => ({ ...m, temPermissao: false, erro: err.message }))
            )
        );

        const permissoes = {};
        resultados.forEach(r => {
            if (r.status === 'fulfilled') {
                const { prop, temPermissao } = r.value;
                permissoes[prop] = temPermissao;
            }
        });

        // 🚀 3) Aplica
        this._aplicarPermissoes(permissoes);

        // 🚀 4) Salva cache
        try {
            sessionStorage.setItem(CACHE_KEY, JSON.stringify({ data: permissoes, ts: Date.now() }));
        } catch (e) {}
    }

    _aplicarPermissoes(permissoes) {
        const map = {
            temPermissao2Chamada: { nav: 'navSegundaChamada', menu: 'menuItemSegundaChamada', label: '2ª Chamada' },
            temPermissaoSubstituicao: { nav: 'navSubstituicaoProfessores', menu: 'menuItemSubstituicaoProfessores', label: 'Substituição' },
            temPermissaoVisitas: { nav: 'navVisitas', menu: 'menuItemVisitas', label: 'Visitas' },
            temPermissaoGestaoProfessores: { nav: 'navGestaoProfessores', menu: 'menuItemGestaoProfessores', label: 'Gestão de Professores' },
            temPermissaoAEE: { nav: 'navAEE', menu: 'menuItemAEE', label: 'AEE' },
            temPermissaoProtocoloProvas: { nav: 'navProtocoloProvas', menu: null, label: 'Protocolo de Provas' }
        };

        Object.entries(map).forEach(([prop, cfg]) => {
            const tem = permissoes[prop] === true;
            this[prop] = tem;
            if (tem) {
                const navEl = document.getElementById(cfg.nav);
                if (navEl) navEl.style.display = 'flex';
                if (cfg.menu) {
                    const menuEl = document.getElementById(cfg.menu);
                    if (menuEl) menuEl.style.display = 'flex';
                }
                console.log(`✅ Permissão ${cfg.label} concedida`);
            } else {
                const navEl = document.getElementById(cfg.nav);
                if (navEl) navEl.style.display = 'none';
                if (cfg.menu) {
                    const menuEl = document.getElementById(cfg.menu);
                    if (menuEl) menuEl.style.display = 'none';
                }
            }
        });
    }

    async carregarFotoPerfil() {
        try {
            const data = await this.apiRequest('/api/perfil/me');
            if (data.success && data.perfil && data.perfil.fotoPerfil) {
                const avatarDiv = document.getElementById('userAvatar');
                if (avatarDiv) {
                    avatarDiv.innerHTML = `<img src="${data.perfil.fotoPerfil}" alt="Foto de perfil">`;
                }
            }
        } catch (error) {
            console.error('❌ Erro ao carregar foto:', error);
        }
    }

    async apiRequest(url, options = {}) {
        const response = await fetch(url, {
            ...options,
            headers: {
                'Authorization': `Bearer ${this.token}`,
                'Content-Type': 'application/json',
                ...options.headers
            }
        });

        const data = await response.json();

        if (!response.ok && (response.status === 401 || response.status === 403)) {
            localStorage.removeItem('auth_token');
            localStorage.removeItem('user_data');
            window.location.href = '/login.html';
            throw new Error('Sessão expirada');
        }

        return data;
    }

    showToast(mensagem, tipo = 'info') {
        const toast = document.createElement('div');
        toast.className = `toast-notification ${tipo}`;
        toast.innerHTML = `
            <i class="fas ${tipo === 'success' ? 'fa-check-circle' : tipo === 'error' ? 'fa-exclamation-circle' : 'fa-info-circle'}"></i>
            <span>${mensagem}</span>
        `;
        document.body.appendChild(toast);
        setTimeout(() => toast.remove(), 3000);
    }

    mostrarNotificacao(mensagem, tipo = 'info') {
        if (typeof this.showToast === 'function') {
            this.showToast(mensagem, tipo);
        } else {
            console.log(`[${tipo}] ${mensagem}`);
        }
    }

    confirmarAcao(mensagem) {
        return new Promise((resolve) => {
            const old = document.getElementById('confirmSetorModal');
            if (old) old.remove();

            const modalHtml = `
                <div class="modal fade" id="confirmSetorModal" tabindex="-1" data-bs-backdrop="static">
                    <div class="modal-dialog modal-dialog-centered">
                        <div class="modal-content">
                            <div class="modal-header" style="background: linear-gradient(135deg, #f59e0b, #d97706); color: white;">
                                <h5 class="modal-title"><i class="fas fa-question-circle"></i> Confirmação</h5>
                            </div>
                            <div class="modal-body" style="white-space: pre-line; font-size: 15px;">${this.escapeHtml(mensagem)}</div>
                            <div class="modal-footer">
                                <button type="button" class="btn btn-secondary" id="btnCancelarSetor">
                                    <i class="fas fa-times"></i> Cancelar
                                </button>
                                <button type="button" class="btn btn-warning" id="btnConfirmarSetor">
                                    <i class="fas fa-check"></i> Confirmar
                                </button>
                            </div>
                        </div>
                    </div>
                </div>`;
            document.body.insertAdjacentHTML('beforeend', modalHtml);

            const modalEl = document.getElementById('confirmSetorModal');
            const modal = new bootstrap.Modal(modalEl);
            modal.show();

            const finalizar = (resultado) => {
                modal.hide();
                setTimeout(() => modalEl.remove(), 300);
                resolve(resultado);
            };

            document.getElementById('btnConfirmarSetor').addEventListener('click', () => finalizar(true));
            document.getElementById('btnCancelarSetor').addEventListener('click', () => finalizar(false));
        });
    }

    escapeHtml(text) {
        if (!text) return '';
        const div = document.createElement('div');
        div.textContent = text;
        return div.innerHTML;
    }

    safeSetText(id, value) {
        const el = document.getElementById(id);
        if (el) el.textContent = value;
    }

    gerarAvatarSVG(nome) {
        const inicial = (nome || '?').charAt(0).toUpperCase();
        const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="80" height="80" viewBox="0 0 80 80"><circle cx="40" cy="40" r="40" fill="#f59e0b"/><text x="40" y="40" font-family="Arial" font-size="36" font-weight="bold" fill="white" text-anchor="middle" dominant-baseline="central">${inicial}</text></svg>`;
        return 'data:image/svg+xml;base64,' + btoa(unescape(encodeURIComponent(svg)));
    }

    setupNavigation() {
        document.querySelectorAll('.nav-link[data-section]').forEach(link => {
            link.addEventListener('click', (e) => {
                e.preventDefault();
                const section = link.getAttribute('data-section');
                this.navigateTo(section);
                if (window.innerWidth < 768) {
                    document.getElementById('sidebar').classList.remove('mobile-open');
                }
            });
        });

        const mobileMenuBtn = document.getElementById('mobileMenuBtn');
        if (mobileMenuBtn) {
            mobileMenuBtn.addEventListener('click', () => {
                document.getElementById('sidebar').classList.toggle('mobile-open');
            });
        }

        const logoutBtn = document.getElementById('logoutBtn');
        if (logoutBtn) {
            logoutBtn.addEventListener('click', (e) => {
                e.preventDefault();
                localStorage.removeItem('auth_token');
                localStorage.removeItem('user_data');
                window.location.href = '/login.html';
            });
        }

        console.log('✅ Navegação configurada');
    }

    navigateTo(section) {
        // Verificações de permissão
        if (section === 'segunda-chamada' && !this.temPermissao2Chamada) {
            this.showToast('❌ Você não tem permissão para acessar 2ª Chamada', 'error');
            return;
        }
        if (section === 'substituicao-professores' && !this.temPermissaoSubstituicao) {
            this.showToast('❌ Você não tem permissão para acessar Substituição de Professores', 'error');
            return;
        }
        if (section === 'atrasos' && !this.temPermissaoSubstituicao) {
            this.showToast('❌ Você não tem permissão para acessar Atrasos', 'error');
            return;
        }
        if (section === 'visitas' && !this.temPermissaoVisitas) {
            this.showToast('❌ Você não tem permissão para acessar Autorização de Visitas', 'error');
            return;
        }
        if (section === 'gestao-professores' && !this.temPermissaoGestaoProfessores) {
            this.showToast('❌ Você não tem permissão para acessar Gestão de Professores', 'error');
            return;
        }
        if (section === 'aee' && !this.temPermissaoAEE) {
            this.showToast('❌ Você não tem permissão para acessar AEE', 'error');
            return;
        }
        if (section === 'protocolo-provas' && !this.temPermissaoProtocoloProvas) {
            this.showToast('❌ Você não tem permissão para acessar Protocolo de Provas', 'error');
            return;
        }

        // Atualizar nav ativo
        document.querySelectorAll('.nav-link[data-section]').forEach(link => link.classList.remove('active'));
        document.querySelector(`.nav-link[data-section="${section}"]`)?.classList.add('active');

        // Bottom nav (mobile)
        const bottomNavSections = ['boas-vindas', 'provas'];
        if (bottomNavSections.includes(section)) {
            this.updateBottomNav(section);
        } else {
            document.querySelectorAll('#bottomNavSp .nav-item-sp').forEach(item => item.classList.remove('active'));
            document.querySelector('#bottomNavSp .nav-item-sp[data-section="menu"]')?.classList.add('active');
        }

        if (window.innerWidth <= 768) {
            setTimeout(() => this.fecharMenuLateral(), 100);
        }

        // Títulos
        const titles = {
            'boas-vindas': 'Setor Pedagógico',
            'provas': 'Provas',
            'segunda-chamada': '2ª Chamada',
            'substituicao-professores': 'Substituição de Professores',
            'atrasos': 'Atrasos de Professores',
            'visitas': 'Autorização de Visitas',
            'gestao-professores': 'Gestão de Professores',
            'aee': 'AEE - Atendimento Educacional Especializado',
            'protocolo-provas': 'Protocolo de Provas'
        };

        const pageTitle = document.getElementById('pageTitle');
        if (pageTitle) {
            pageTitle.textContent = titles[section] || 'Setor Pedagógico';
        }

        // Carregar conteúdo
        if (section === 'boas-vindas') {
            this.loadBoasVindas();
        } else if (section === 'provas') {
            this.loadProvas();
        } else if (section === 'segunda-chamada') {
            this.loadSegundaChamada();
        } else if (section === 'substituicao-professores') {
            this.loadSubstituicaoProfessores();
        } else if (section === 'atrasos') {
            this.loadAtrasos();
        } else if (section === 'visitas') {
            this.loadVisitas();
        } else if (section === 'gestao-professores') {
            this.loadGestaoProfessores();
        } else if (section === 'aee') {
            this.loadAEE();
        } else if (section === 'protocolo-provas') {
            this.loadProtocoloProvas();
        }
    }

    // ============================================================================
    // 📱 MÉTODOS DO MENU MOBILE
    // ============================================================================
    abrirMenuLateral() {
        console.log('🍔 Abrindo menu lateral...');

        const sidebar = document.getElementById('sidebar');
        const overlay = document.getElementById('sidebarOverlaySp');

        if (!sidebar) {
            console.error('❌ Sidebar não encontrada');
            return;
        }

        sidebar.classList.add('mobile-open');

        if (overlay) {
            overlay.classList.add('active');
        }

        document.body.style.overflow = 'hidden';
    }

    fecharMenuLateral() {
        console.log('🔚 Fechando menu lateral...');

        const sidebar = document.getElementById('sidebar');
        const overlay = document.getElementById('sidebarOverlaySp');

        if (sidebar) sidebar.classList.remove('mobile-open');
        if (overlay) overlay.classList.remove('active');

        document.body.style.overflow = '';
    }

    updateBottomNav(section) {
        document.querySelectorAll('#bottomNavSp .nav-item-sp').forEach(item => {
            item.classList.remove('active');
            if (item.dataset.section === section) {
                item.classList.add('active');
            }
        });
    }
}

window.SetorPedagogico = SetorPedagogico;

// ============================================================================
// 🔓 HELPER GLOBAL: MOSTRAR/OCULTAR SENHA
// ============================================================================
function toggleSenhaVisivel(inputId, btn) {
    const input = document.getElementById(inputId);
    if (!input) return;

    if (input.type === 'password') {
        input.type = 'text';
        btn.innerHTML = '<i class="fas fa-eye-slash"></i>';
    } else {
        input.type = 'password';
        btn.innerHTML = '<i class="fas fa-eye"></i>';
    }
}
