// frontend/js/admin.js

class AdminPanel {
    constructor() {
        this.apiBase = '/api/admin';
        this.currentSection = 'dashboard';
        this.usuarios = [];
        this.turmas = [];
        this.provas = [];
        this.questoes = [];
        this.resultados = [];
        this.backups = [];
        this.monitoramento = [];
        this.graficos = {};
        this.wsListener = null;
        this.cozinhaMonitoramento = null;

        this.filtros = {
            usuarios: { role: 'todos', search: '', status: 'todos', turma: 'todas', page: 1, limit: 10 },
            turmas: { 
                search: '', 
                eixo: 'todos', 
                professor: 'todos',      
                status: 'todas',          
                page: 1, 
                limit: 10 
            },
            provas: {
                status: 'todos', dificuldade: 'todas', periodo: 'todos', tipo: 'todos',
                search: '', professor: '', turma: '',
                questoesMin: '', questoesMax: '',
                dataInicio: '', dataFim: '',
                page: 1, limit: 10
            }
        };
        
        // ===== VARIÁVEIS PARA CRIAÇÃO DE PROVAS =====
        this.provaGeradaAdmin = null;
        this.anexosAdmin = [];
        this.arquivosParaUploadAdmin = [];
        this.arquivosOriginaisBackupAdmin = [];
        this.carregarCssIframes();
        
        if (document.readyState === 'loading') {
            document.addEventListener('DOMContentLoaded', () => this.init());
        } else {
            this.init();
        }
    }

    carregarCssIframes() {
        if (document.getElementById('css-iframes-admin')) return;
        const link = document.createElement('link');
        link.id = 'css-iframes-admin';
        link.rel = 'stylesheet';
        link.href = '/css/iframes-admin.css';   // ← caminho relativo ao express.static
        document.head.appendChild(link);
        console.log('📥 CSS de iframes carregado: /css/iframes-admin.css');
    }

    async init() {
        console.log('🚀 Inicializando Super Admin Panel...');
        
        // 🔥 NOVO: Verificar se é uma URL de assinatura de tablet (MODO PÚBLICO)
        const urlParams = new URLSearchParams(window.location.search);
        const sessaoAssinaturaTablet = urlParams.get('assinatura-tablet');
        
        if (sessaoAssinaturaTablet) {
            console.log('📱 Modo assinatura de tablet detectado:', sessaoAssinaturaTablet);
            // Aguarda o tablets.js carregar e delega a função
            setTimeout(() => {
                if (typeof window.mostrarTelaAssinaturaTablet === 'function') {
                    window.mostrarTelaAssinaturaTablet(sessaoAssinaturaTablet);
                } else {
                    console.error('❌ função mostrarTelaAssinaturaTablet não encontrada');
                }
            }, 500);
            return; // 🚫 Para aqui: NÃO carrega o painel admin
        }
        
        // ============ Resto do init() original ============
        await this.checkAuth();
        this.setupEventListeners();
        this.setupMobileMenu();
        this.updateDateTime();
        setInterval(() => this.updateDateTime(), 1000);
        await this.loadSection('dashboard');
        this.startAutoRefresh();
        this.carregarDadosReais();
        
        this.aplicarModoEscuro(this.getConfiguracoesPadrao());
        this.criarBotaoModoEscuro();
        
        setTimeout(() => this.verificarConexaoWebSocket(), 2000);
        setTimeout(() => this.mostrarStatusConexao(), 3000);
        setTimeout(() => this.verificarVinculoPlayerId(), 1000);
        setTimeout(() => this.carregarFotoPerfilAdmin(), 1000);
        
        window.addEventListener('pageshow', async function(event) {
            if (event.persisted || (document.referrer && document.referrer.includes('editar-perfil'))) {
                console.log('🔄 Página restaurada, recarregando foto...');
                setTimeout(() => {
                    if (admin && typeof admin.carregarFotoPerfilAdmin === 'function') {
                        admin.carregarFotoPerfilAdmin();
                    }
                }, 300);
            }
        });
    }

    async checkAuth() {
        const token = localStorage.getItem('auth_token');
        const userData = JSON.parse(localStorage.getItem('user_data') || '{}');

        if (!token) {
            window.location.href = 'login.html';
            return;
        }

        if (userData.role !== 'admin' && userData.role !== 'super_admin') {
            alert('Acesso negado. Você não tem permissão para acessar esta página.');
            window.location.href = userData.role === 'professor' ? 'index.html' : 'aluno.html';
            return;
        }

        // Atualizar informações do admin
        const adminNome = document.getElementById('adminNome');
        const adminEmail = document.getElementById('adminEmail');
        const adminAvatar = document.getElementById('adminAvatar');

        if (adminNome) adminNome.textContent = userData.nome || 'Super Admin';
        if (adminEmail) adminEmail.textContent = userData.email || 'admin@iemasaoluiscentro.net';
        if (adminAvatar) {
            const iniciais = (userData.nome || 'Admin').split(' ').map(n => n[0]).join('').substring(0,2).toUpperCase();
            adminAvatar.textContent = iniciais || 'A';
        }

        await this.carregarFotoPerfilAdmin();

        console.log('✅ Autenticação OK - Role:', userData.role);
    }

    setupEventListeners() {
        // Navegação do menu
        document.querySelectorAll('.nav-link[data-section]').forEach(item => {
            item.addEventListener('click', (e) => {
                e.preventDefault();
                const section = e.currentTarget.dataset.section;
                this.switchSection(section);
            });
        });

         // Garantir que o botão de fechar do modal funciona
        const modalCloseBtn = document.querySelector('#modal .modal-close');
        if (modalCloseBtn) {
            modalCloseBtn.addEventListener('click', (e) => {
                e.preventDefault();
                this.closeModal();
            });
        }
        
        // Garantir que clicar fora do modal fecha
        const modal = document.getElementById('modal');
        if (modal) {
            modal.addEventListener('click', (e) => {
                if (e.target === modal) {
                    this.closeModal();
                }
            });
        }


        // Botão de refresh
        const refreshBtn = document.getElementById('refreshBtn');
        if (refreshBtn) {
            refreshBtn.addEventListener('click', () => {
                this.loadSection(this.currentSection);
                this.carregarDadosReais();
            });
        }

        // Pesquisa global
        const globalSearch = document.getElementById('globalSearch');
        if (globalSearch) {
            globalSearch.addEventListener('input', (e) => {
                this.handleGlobalSearch(e.target.value);
            });
        }

        // Logout
        const logoutBtn = document.getElementById('logoutBtn');
        if (logoutBtn) {
            logoutBtn.addEventListener('click', (e) => {
                e.preventDefault();
                this.logout();
            });
        }

        // Fechar modais
        document.querySelectorAll('.modal-close').forEach(btn => {
            btn.addEventListener('click', () => this.closeModal());
        });

        window.addEventListener('click', (e) => {
            if (e.target.classList.contains('modal')) {
                this.closeModal();
            }
        });

        const menuToggle = document.getElementById('menuToggle');
        if (menuToggle) {
            menuToggle.addEventListener('click', () => {
                const sidebar = document.getElementById('sidebar');
                const mainContent = document.getElementById('mainContent');
                if (sidebar) sidebar.classList.toggle('collapsed');
                if (mainContent) mainContent.classList.toggle('expanded');
            });
        }
    }

    setupMobileMenu() {}

    updateDateTime() {
        const datetimeEl = document.getElementById('currentDatetime');
        if (datetimeEl) {
            const now = new Date();
            datetimeEl.textContent = now.toLocaleString('pt-BR', { 
                dateStyle: 'short', 
                timeStyle: 'short' 
            });
        }
    }

    startAutoRefresh() {
        setInterval(() => this.carregarDadosReais(), 30000);
    }

    async carregarDadosReais() {
        try {
            const response = await fetch(`${this.apiBase}/dashboard`, {
                headers: { 
                    'Authorization': `Bearer ${localStorage.getItem('auth_token')}` 
                }
            });
            
            if (!response.ok) throw new Error(`Erro HTTP: ${response.status}`);
            
            const data = await response.json();
            
            if (data.success) {
                this.atualizarEstatisticas(data.data);
                
                // 🔥 ATUALIZAR CONTADOR DE USUÁRIOS ONLINE NO CARD
                const elUsuariosOnline = document.getElementById('usuarios-online');
                if (elUsuariosOnline && data.data.usuariosOnline !== undefined) {
                    elUsuariosOnline.textContent = data.data.usuariosOnline;
                }
                
                console.log('✅ Dados do dashboard atualizados');
            }
        } catch (error) {
            console.error('❌ Erro ao carregar dados reais:', error);
        }
    }

    // ============================================================================
    // MÓDULOS EM IFRAME — HELPER UNIFICADO (RESPONSIVO)
    // ============================================================================

    getIframeConfig(moduloKey) {
        const configs = {
            'enfermaria': {
                titulo: 'Painel da Enfermaria',
                subtitulo: 'Acesso total - Gerencie os atendimentos',
                icone: 'fas fa-hospital-user',
                gradiente: 'gradient-cyan',
                src: '/enfermaria.html?modo=admin_view',
                actions: [
                    { label: 'Recarregar', icone: 'fas fa-sync-alt', metodo: 'recarregarEnfermaria', tipo: 'primary' },
                    { label: 'Nova Aba', icone: 'fas fa-external-link-alt', metodo: 'abrirEnfermariaNovaAba', tipo: 'white' }
                ]
            },
            'psicologia': {
                titulo: 'Painel de Psicologia',
                subtitulo: 'Acesso total - Escutas, crises e acompanhamentos',
                icone: 'fas fa-brain',
                gradiente: 'gradient-teal',
                src: '/psicologia.html',
                actions: [
                    { label: 'Recarregar', icone: 'fas fa-sync-alt', metodo: 'recarregarPsicologia', tipo: 'primary' },
                    { label: 'Nova Aba', icone: 'fas fa-external-link-alt', metodo: 'abrirPsicologiaNovaAba', tipo: 'white' }
                ]
            },
            'supervisao': {
                titulo: 'Painel de Supervisão',
                subtitulo: 'Acesso total - Ocorrências e relatórios',
                icone: 'fas fa-user-shield',
                gradiente: 'gradient-sky',
                src: '/supervisao.html',
                actions: [
                    { label: 'Recarregar', icone: 'fas fa-sync-alt', metodo: 'recarregarSupervisao', tipo: 'primary' },
                    { label: 'Nova Aba', icone: 'fas fa-external-link-alt', metodo: 'abrirSupervisaoNovaAba', tipo: 'white' }
                ]
            },
            'coordenacao-patio': {
                titulo: 'Painel da Coordenação de Pátio',
                subtitulo: 'Acesso total - Refeições e armários',
                icone: 'fas fa-running',
                gradiente: 'gradient-orange',
                src: '/coordenacao-patio.html',
                actions: [
                    { label: 'Recarregar', icone: 'fas fa-sync-alt', metodo: 'recarregarCoordenacaoPatio', tipo: 'primary' },
                    { label: 'Nova Aba', icone: 'fas fa-external-link-alt', metodo: 'abrirCoordenacaoPatioNovaAba', tipo: 'white' }
                ]
            },
            'gestao-geral': {
                titulo: 'Painel de Gestão Geral',
                subtitulo: 'Acesso total - Rodízios e atrasos',
                icone: 'fas fa-user-tie',
                gradiente: 'gradient-navy',
                src: '/gestao-geral.html',
                actions: [
                    { label: 'Recarregar', icone: 'fas fa-sync-alt', metodo: 'recarregarGestaoGeral', tipo: 'primary' },
                    { label: 'Nova Aba', icone: 'fas fa-external-link-alt', metodo: 'abrirGestaoGeralNovaAba', tipo: 'white' }
                ]
            },
            'gestao-adm': {
                titulo: 'Painel de Gestão ADM',
                subtitulo: 'Acesso total - Gestão administrativa',
                icone: 'fas fa-user-tie',
                gradiente: 'gradient-navy',
                src: '/gestao-adm.html',
                actions: [
                    { label: 'Recarregar', icone: 'fas fa-sync-alt', metodo: 'recarregarGestaoAdm', tipo: 'primary' },
                    { label: 'Nova Aba', icone: 'fas fa-external-link-alt', metodo: 'abrirGestaoAdmNovaAba', tipo: 'white' }
                ]
            },
            'assistente-social': {
                titulo: 'Painel do Assistente Social',
                subtitulo: 'Acesso total - Evasão e vulnerabilidades',
                icone: 'fas fa-hands-helping',
                gradiente: 'gradient-purple',
                src: '/assistente-social.html',
                actions: [
                    { label: 'Recarregar', icone: 'fas fa-sync-alt', metodo: 'recarregarAssistenteSocial', tipo: 'primary' },
                    { label: 'Nova Aba', icone: 'fas fa-external-link-alt', metodo: 'abrirAssistenteSocialNovaAba', tipo: 'white' }
                ]
            },
            'setor-pedagogico': {
                titulo: 'Painel do Setor Pedagógico',
                subtitulo: 'Acesso total - AEE e adaptações',
                icone: 'fas fa-chalkboard-user',
                gradiente: 'gradient-purple',
                src: '/setor-pedagogico.html',
                actions: [
                    { label: 'Recarregar', icone: 'fas fa-sync-alt', metodo: 'recarregarSetorPedagogico', tipo: 'primary' },
                    { label: 'Nova Aba', icone: 'fas fa-external-link-alt', metodo: 'abrirSetorPedagogicoNovaAba', tipo: 'white' }
                ]
            },
            'protagonismo': {
                titulo: 'Painel de Protagonismo',
                subtitulo: 'Acesso total - Clubes, tutoria e eleições',
                icone: 'fas fa-star',
                gradiente: 'gradient-orange',
                src: '/protagonismo.html',
                actions: [
                    { label: 'Recarregar', icone: 'fas fa-sync-alt', metodo: 'recarregarProtagonismo', tipo: 'primary' },
                    { label: 'Nova Aba', icone: 'fas fa-external-link-alt', metodo: 'abrirProtagonismoNovaAba', tipo: 'white' },
                    { label: 'Página Pública', icone: 'fas fa-external-link-alt', metodo: 'abrirProtagonismoPublico', tipo: 'danger' }
                ]
            },
            'biblioteca': {
                titulo: 'Painel de Biblioteca',
                subtitulo: 'Acesso total - Registros e frequência',
                icone: 'fas fa-book-reader',
                gradiente: 'gradient-sky',
                src: '/biblioteca.html',
                actions: [
                    { label: 'Recarregar', icone: 'fas fa-sync-alt', metodo: 'recarregarBiblioteca', tipo: 'primary' },
                    { label: 'Nova Aba', icone: 'fas fa-external-link-alt', metodo: 'abrirBibliotecaNovaAba', tipo: 'white' },
                    { label: 'Página Pública', icone: 'fas fa-external-link-alt', metodo: 'abrirBibliotecaPublico', tipo: 'danger' }
                ]
            },
            'secretaria': {
                titulo: 'Painel da Secretaria',
                subtitulo: 'Acesso total - Justificativas de falta',
                icone: 'fas fa-graduation-cap',
                gradiente: 'gradient-emerald',
                src: '/secretaria.html',
                actions: [
                    { label: 'Recarregar', icone: 'fas fa-sync-alt', metodo: 'recarregarSecretaria', tipo: 'primary' },
                    { label: 'Nova Aba', icone: 'fas fa-external-link-alt', metodo: 'abrirSecretariaNovaAba', tipo: 'white' }
                ]
            },
            'recepcao': {
                titulo: 'Painel da Recepção',
                subtitulo: 'Acesso total - Autorizações por QR Code',
                icone: 'fas fa-concierge-bell',
                gradiente: 'gradient-cyan',
                src: '/recepcao.html',
                actions: [
                    { label: 'Recarregar', icone: 'fas fa-sync-alt', metodo: 'recarregarRecepcao', tipo: 'primary' },
                    { label: 'Nova Aba', icone: 'fas fa-external-link-alt', metodo: 'abrirRecepcaoNovaAba', tipo: 'white' }
                ]
            },
            'gestao-professores': {
                titulo: 'Gestão de Professores',
                subtitulo: 'Componentes curriculares e aulas',
                icone: 'fas fa-chalkboard-teacher',
                gradiente: 'gradient-indigo',
                src: '/setor-pedagogico.html?modulo=gestao-professores',
                actions: [
                    { label: 'Recarregar', icone: 'fas fa-sync-alt', metodo: 'recarregarGestaoProfessores', tipo: 'primary' },
                    { label: 'Nova Aba', icone: 'fas fa-external-link-alt', metodo: 'abrirGestaoProfessoresNovaAba', tipo: 'white' }
                ]
            },
            'admin-simples': {
                titulo: 'Admin Simples',
                subtitulo: 'Painel simplificado',
                icone: 'fas fa-user-cog',
                gradiente: 'gradient-indigo',
                src: '/admin-simples.html',
                actions: [
                    { label: 'Recarregar', icone: 'fas fa-sync-alt', metodo: 'recarregarAdminSimples', tipo: 'primary' },
                    { label: 'Nova Aba', icone: 'fas fa-external-link-alt', metodo: 'abrirAdminSimplesNovaAba', tipo: 'white' }
                ]
            }
        };
        return configs[moduloKey] || null;
    }

    renderIframeModule(moduloKey) {
        const cfg = this.getIframeConfig(moduloKey);
        if (!cfg) {
            return `<div style="padding: 40px; text-align: center; color: #dc2626;">
                <i class="fas fa-exclamation-triangle" style="font-size: 32px;"></i>
                <p>Módulo "${moduloKey}" não configurado</p>
            </div>`;
        }

        const iframeId = `iframe-${moduloKey}-frame`;
        const drawerId = `drawer-${moduloKey}`;

        const actionsDesktop = cfg.actions.map(a => `
            <button class="iframe-module-btn btn-${a.tipo}" onclick="admin.${a.metodo}()">
                <i class="${a.icone}"></i>
                <span>${a.label}</span>
            </button>
        `).join('');

        const actionsMobile = cfg.actions.map(a => `
            <button class="iframe-module-drawer-item ${a.tipo === 'danger' ? 'danger' : a.tipo === 'primary' ? 'primary' : ''}" 
                onclick="admin.${a.metodo}(); admin.fecharDrawerIframe('${moduloKey}');">
                <i class="${a.icone}"></i>
                <span>${a.label}</span>
            </button>
        `).join('');

        return `
            <div class="iframe-module-wrapper" data-module="${moduloKey}">
                <div class="iframe-module-header ${cfg.gradiente}">
                    <div class="iframe-module-header-left">
                        <div class="iframe-module-header-icon">
                            <i class="${cfg.icone}"></i>
                        </div>
                        <div class="iframe-module-header-text">
                            <h2>${cfg.titulo}</h2>
                            <p>${cfg.subtitulo}</p>
                        </div>
                    </div>
                    <div class="iframe-module-header-actions">
                        ${actionsDesktop}
                    </div>
                    <button class="iframe-module-menu-btn" 
                        onclick="admin.abrirDrawerIframe('${moduloKey}')" 
                        aria-label="Mais opções">
                        <i class="fas fa-ellipsis-v"></i>
                    </button>
                </div>
                <div class="iframe-module-container">
                    <iframe 
                        id="${iframeId}"
                        class="iframe-module-frame"
                        src="${cfg.src}"
                        title="${cfg.titulo}"
                        allow="camera; microphone; geolocation"
                    ></iframe>
                </div>
                <div class="iframe-module-drawer" id="${drawerId}" onclick="if(event.target === this) admin.fecharDrawerIframe('${moduloKey}')">
                    <div class="iframe-module-drawer-sheet">
                        <div class="iframe-module-drawer-handle"></div>
                        <h3 class="iframe-module-drawer-title">${cfg.titulo}</h3>
                        <p class="iframe-module-drawer-subtitle">Escolha uma ação</p>
                        <div class="iframe-module-drawer-list">
                            ${actionsMobile}
                            <button class="iframe-module-drawer-item" onclick="admin.fecharDrawerIframe('${moduloKey}')">
                                <i class="fas fa-times"></i>
                                <span>Fechar</span>
                            </button>
                        </div>
                    </div>
                </div>
            </div>
        `;
    }

    abrirDrawerIframe(moduloKey) {
        const drawer = document.getElementById(`drawer-${moduloKey}`);
        if (drawer) {
            drawer.classList.add('active');
            document.body.style.overflow = 'hidden';
        }
    }

    fecharDrawerIframe(moduloKey) {
        const drawer = document.getElementById(`drawer-${moduloKey}`);
        if (drawer) {
            drawer.classList.remove('active');
            document.body.style.overflow = '';
        }
    }

    recarregarIframe(moduloKey) {
        const iframe = document.getElementById(`iframe-${moduloKey}-frame`);
        if (iframe) {
            iframe.src = iframe.src;
            if (typeof this.showToast === 'function') {
                this.showToast('🔄 Recarregando...', 'info');
            }
        }
    }

    abrirIframeNovaAba(moduloKey) {
        const cfg = this.getIframeConfig(moduloKey);
        if (cfg && cfg.src) {
            window.open(cfg.src, '_blank');
            if (typeof this.showToast === 'function') {
                this.showToast('✅ Aberto em nova aba', 'success');
            }
        }
    }

    // ============ ATUALIZAR ESTATÍSTICAS (COM TODOS OS PERFIS) ============
    atualizarEstatisticas(stats) {
        const elementos = {
            // Total geral
            'total-usuarios': stats.totalUsuarios,
            'usuarios-online': stats.usuariosOnline,
            
            // Todos os perfis
            'total-alunos': stats.totalAlunos,
            'total-professores': stats.totalProfessores,
            'total-admins': stats.totalAdmins,
            'total-super-admins': stats.totalSuperAdmins,
            'total-setor-pedagogico': stats.totalSetorPedagogico,
            'total-coordenacao-patio': stats.totalCoordenacaoPatio,
            'total-cozinha': stats.totalCozinha,
            'total-gestao-geral': stats.totalGestaoGeral,
            'total-enfermaria': stats.totalEnfermaria,
            'total-supervisao': stats.totalSupervisao,
            'total-psicologia': stats.totalPsicologia,
            'total-assistente-social': stats.totalAssistenteSocial,
            'total-protagonismo': stats.totalProtagonismo,
            'total-biblioteca': stats.totalBiblioteca,
            'total-secretaria': stats.totalSecretaria,
            'total-recepcao': stats.totalRecepcao,
            'total-gestao-adm': stats.totalGestaoAdm,
            
            // Turmas
            'total-turmas': stats.totalTurmas,
            'turmas-ativas': stats.turmasAtivas,
            'alunos-acessibilidade': stats.alunosComAcessibilidade,
            
            // Provas
            'total-provas': stats.totalProvas,
            'provas-ativas': stats.provasPorStatus?.ativa || 0,
            'provas-rascunho': stats.provasPorStatus?.rascunho || 0,
            'provas-concluidas': stats.provasPorStatus?.finalizada || 0,
            
            // Questões
            'total-questoes': stats.totalQuestoes,
            'total-resultados': stats.totalResultados,
            
            // Badges
            'badge-usuarios': stats.totalUsuarios,
            'badge-turmas': stats.totalTurmas,
            'badge-provas': stats.totalProvas,
            'badge-resultados': stats.totalResultados
        };

        for (const [id, valor] of Object.entries(elementos)) {
            const el = document.getElementById(id);
            if (el) el.textContent = valor || 0;
        }

        this.criarGraficos(stats);
    }

    // ============ CRIAR GRÁFICOS (VERSÃO ATUALIZADA) ============
    criarGraficos(stats) {
        // Destruir gráficos antigos
        Object.values(this.graficos).forEach(g => {
            if (g) g.destroy();
        });
        this.graficos = {};

        // ===== GRÁFICO DE USUÁRIOS POR MÊS =====
        const ctxUsuarios = document.getElementById('grafico-usuarios')?.getContext('2d');
        if (ctxUsuarios) {
            const meses = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];
            const dadosUsuarios = Array(12).fill(0).map((_, i) => {
                const mes = stats.usuariosPorMes?.find(m => m.mes === i + 1);
                return mes ? mes.total : 0;
            });

            this.graficos.usuarios = new Chart(ctxUsuarios, {
                type: 'bar',
                data: {
                    labels: meses,
                    datasets: [{
                        label: 'Novos Usuários',
                        data: dadosUsuarios,
                        backgroundColor: '#3b82f6',
                        borderRadius: 6,
                        barThickness: 'flex',
                        maxBarThickness: 40
                    }]
                },
                options: {
                    responsive: true,
                    maintainAspectRatio: false,
                    plugins: {
                        legend: { display: false },
                        tooltip: {
                            backgroundColor: '#1f2937',
                            padding: 12,
                            titleFont: { size: 13, weight: 'bold' },
                            bodyFont: { size: 12 },
                            cornerRadius: 8,
                            displayColors: false,
                            callbacks: {
                                label: function(context) {
                                    return `${context.parsed.y} usuários`;
                                }
                            }
                        }
                    },
                    scales: {
                        y: {
                            beginAtZero: true,
                            grid: { color: '#f3f4f6', drawBorder: false },
                            ticks: { 
                                color: '#9ca3af', 
                                font: { size: 11 },
                                stepSize: Math.max(1, Math.ceil(Math.max(...dadosUsuarios) / 5))
                            }
                        },
                        x: {
                            grid: { display: false },
                            ticks: { 
                                color: '#9ca3af', 
                                font: { size: 11 }
                            }
                        }
                    }
                }
            });
        }

        // ===== GRÁFICO DE PROVAS POR STATUS =====
        const ctxProvas = document.getElementById('grafico-provas')?.getContext('2d');
        if (ctxProvas && stats.provasPorStatus) {
            this.graficos.provas = new Chart(ctxProvas, {
                type: 'doughnut',
                data: {
                    labels: ['Ativas', 'Rascunho', 'Finalizadas'],
                    datasets: [{
                        data: [
                            stats.provasPorStatus.ativa || 0,
                            stats.provasPorStatus.rascunho || 0,
                            stats.provasPorStatus.finalizada || 0
                        ],
                        backgroundColor: ['#10b981', '#f59e0b', '#6b7280'],
                        borderWidth: 0,
                        hoverOffset: 8
                    }]
                },
                options: {
                    responsive: true,
                    maintainAspectRatio: false,
                    cutout: '65%',
                    plugins: {
                        legend: {
                            position: 'bottom',
                            labels: {
                                padding: 16,
                                usePointStyle: true,
                                pointStyle: 'rect',
                                boxWidth: 12,
                                boxHeight: 12,
                                font: { size: 12 },
                                color: '#6b7280'
                            }
                        },
                        tooltip: {
                            backgroundColor: '#1f2937',
                            padding: 12,
                            cornerRadius: 8,
                            callbacks: {
                                label: function(context) {
                                    return `${context.label}: ${context.parsed} provas`;
                                }
                            }
                        }
                    }
                }
            });
        }
    }

    getDadosExemplo() {
        return {
            totalUsuarios: 150,
            totalAlunos: 120,
            totalProfessores: 28,
            totalAdmins: 2,
            totalTurmas: 12,
            totalProvas: 45,
            totalQuestoes: 380,
            totalResultados: 230,
            turmasAtivas: 10,
            alunosComAcessibilidade: 15,
            provasPorStatus: {
                ativa: 25,
                rascunho: 15,
                finalizada: 5
            },
            usuariosPorMes: [
                { mes: 1, total: 12 },
                { mes: 2, total: 18 },
                { mes: 3, total: 15 }
            ]
        };
    }

    async switchSection(section) {
        this.currentSection = section;

        if (window.innerWidth <= 768) {
            this.updateBottomNav(section);
        }

        // Atualizar classe ativa no menu
        document.querySelectorAll('.nav-link[data-section]').forEach(item => {
            item.classList.remove('active');
            if (item.dataset.section === section) {
                item.classList.add('active');
            }
        });

        // Títulos das seções
        const titles = {
            dashboard: 'Dashboard',
            usuarios: 'Gerenciar Usuários',
            turmas: 'Gerenciar Turmas',
            provas: 'Gerenciar Provas',
            'nova-prova': 'Nova Prova',
            questoes: 'Banco de Questões',
            resultados: 'Resultados',
            matriculas: 'Matrículas Autorizadas',
            eixos: 'Gerenciar Eixos',
            cursos: 'Gerenciar Cursos',
            faceid: 'Gerenciar Face ID',
            onesignal: 'Notificações Push (OneSignal)',
            'omr-debug': 'OMR Debug - Imagens Processadas',
            monitoramento: 'Monitoramento do Sistema',
            configuracoes: 'Configurações do Sistema',
            'cozinha-monitoramento': 'Cozinha - Monitoramento',
            'enfermaria-monitoramento': 'Enfermaria - Monitoramento',
            'coordenacao-patio': 'Painel da Coordenação de Pátio',
            'gestao-geral': 'Painel de Gestão Geral',
            'setor-pedagogico': 'Painel do Setor Pedagógico',
            supervisao: 'Painel de Supervisão',
            psicologia: 'Painel de Psicologia',
            'assistente-social': 'Painel do Assistente Social',
            protagonismo: 'Painel de Protagonismo',
            biblioteca: 'Painel de Biblioteca',
            'permissoes-especiais': 'Permissões Especiais',
            'chamados': 'Chamados',
            'qrcode-management': 'Gerenciamento de QR Codes',
            'secretaria': 'Painel da Secretaria',
            'recepcao': 'Painel da Recepção',
            'gestao-adm': 'Gestão ADM',
            'admin-simples': 'Admin Simples',
            'biometrias-sistema': 'Biometrias do Sistema'
        };
        
        const pageTitle = document.getElementById('pageTitle');
        if (pageTitle) pageTitle.textContent = titles[section] || 'Dashboard';

        await this.loadSection(section);
    }

    async loadSection(section) {
        const contentArea = document.getElementById('contentArea');
        if (!contentArea) return;

        if (typeof this.verificarVinculoPlayerId === 'function') {
            setTimeout(() => this.verificarVinculoPlayerId(), 500);
        }

        contentArea.innerHTML = `
            <div class="loading-spinner">
                <div class="spinner"></div>
                <p>Carregando ${section}...</p>
            </div>
        `;

        switch(section) {
            // ==================================================================
            // SEÇÕES INTERNAS (rotas normais do admin)
            // ==================================================================
            case 'dashboard':
                await this.loadDashboard();
                break;
            case 'usuarios':
                await this.loadUsuarios();
                break;
            case 'turmas':
                await this.loadTurmas();
                break;
            case 'provas':
                await this.loadProvas();
                break;
            case 'nova-prova':
                await this.carregarNovaProva();
                break;
            case 'resultados':
                await this.loadResultados();
                break;
            case 'matriculas':
                await this.loadMatriculas();
                break;
            case 'faceid':
                await this.loadFaceID();
                break;
            case 'cursos':
                await this.loadCursos();
                break;
            case 'eixos':
                await this.loadEixos();
                break;
            case 'onesignal':
                await this.loadOneSignal();
                break;
            case 'omr-debug':
                await this.loadOMRDebug();
                break;
            case 'tablets':
                this.renderTabletsSection();
                break;
            case 'qrcode-management':
                await this.loadQRCodeManagement();
                break;
            case 'permissoes-especiais':
                await this.loadPermissoesEspeciais();
                break;
            case 'biometrias-sistema':
                await this.loadBiometria();
                break;
            case 'chamados':
                await window.ChamadosAdmin.carregar();
                break;
            case 'backups':
                await this.loadBackups();
                break;
            case 'monitoramento':
                await this.loadMonitoramento();
                break;
            case 'configuracoes':
                await this.loadConfiguracoes();
                break;

            // ==================================================================
            // MÓDULOS EM IFRAME (todos via helper unificado)
            // ==================================================================
            case 'enfermaria-monitoramento':
                await this.loadEnfermaria();
                break;
            case 'coordenacao-patio':
                await this.loadCoordenacaoPatio();
                break;
            case 'gestao-geral':
                await this.loadGestaoGeral();
                break;
            case 'setor-pedagogico':
                await this.loadSetorPedagogico();
                break;
            case 'supervisao':
                await this.loadSupervisao();
                break;
            case 'psicologia':
                await this.loadPsicologia();
                break;
            case 'assistente-social':
                await this.loadAssistenteSocial();
                break;
            case 'protagonismo':
                await this.loadProtagonismo();
                break;
            case 'biblioteca':
                await this.loadBiblioteca();
                break;
            case 'secretaria':
                await this.loadSecretaria();
                break;
            case 'recepcao':
                await this.loadRecepcao();
                break;
            case 'gestao-adm':
                await this.loadGestaoAdm();
                break;
            case 'gestao-professores':
                await this.loadGestaoProfessores();
                break;
            case 'admin-simples':
                await this.loadAdminSimples();
                break;

            // ==================================================================
            // CASO ESPECIAL: cozinha-monitoramento (não é iframe, é módulo JS)
            // ==================================================================
            case 'cozinha-monitoramento':
                console.log('🍽️ Carregando módulo Cozinha Monitoramento...');

                if (typeof monitoramentoTempoReal === 'undefined' || monitoramentoTempoReal === null) {
                    console.warn('⚠️ monitoramentoTempoReal não encontrado, tentando criar...');
                    if (typeof MonitoramentoTempoReal !== 'undefined') {
                        monitoramentoTempoReal = new MonitoramentoTempoReal();
                        window.monitoramentoTempoReal = monitoramentoTempoReal;
                    } else {
                        contentArea.innerHTML = `
                            <div class="alert alert-danger m-4">
                                <i class="fas fa-exclamation-triangle"></i>
                                <strong>Erro:</strong> Módulo de monitoramento não carregado.
                                <br><small>Verifique se o arquivo admin-cozinha-monitoramento.js foi carregado corretamente.</small>
                                <br><button class="btn btn-sm btn-primary mt-2" onclick="location.reload()">
                                    <i class="fas fa-sync-alt"></i> Recarregar página
                                </button>
                            </div>
                        `;
                        return;
                    }
                }

                await monitoramentoTempoReal.carregar();
                break;

            // ==================================================================
            // FALLBACK
            // ==================================================================
            default:
                contentArea.innerHTML = `<div class="alert alert-warning">Seção "${section}" em desenvolvimento</div>`;
        }
    }

    //TABLES

    renderTabletsSection() {
        const contentArea = document.getElementById('contentArea');
        if (!contentArea) return;
        
        contentArea.innerHTML = `
            <div class="tablets-container" style="padding: 20px;">
                <!-- Cards de Estatísticas -->
                <div class="row g-3 mb-4" style="display: grid; grid-template-columns: repeat(auto-fit, minmax(200px, 1fr)); gap: 15px;">
                    <div style="background: white; padding: 18px; border-radius: 12px; border-left: 4px solid #8b5cf6; box-shadow: 0 2px 8px rgba(0,0,0,0.05);">
                        <div style="display: flex; justify-content: space-between; align-items: center;">
                            <div>
                                <div style="color: #6b7280; font-size: 12px; font-weight: 600; text-transform: uppercase;">Total</div>
                                <div style="font-size: 26px; font-weight: 700; color: #1f2937;" id="statTabletsTotal">0</div>
                            </div>
                            <div style="width: 48px; height: 48px; border-radius: 12px; background: #ede9fe; color: #7c3aed; display: flex; align-items: center; justify-content: center;">
                                <i class="fas fa-tablet-alt fa-2x"></i>
                            </div>
                        </div>
                    </div>
                    <div style="background: white; padding: 18px; border-radius: 12px; border-left: 4px solid #f59e0b; box-shadow: 0 2px 8px rgba(0,0,0,0.05);">
                        <div style="display: flex; justify-content: space-between; align-items: center;">
                            <div>
                                <div style="color: #6b7280; font-size: 12px; font-weight: 600; text-transform: uppercase;">Pendentes</div>
                                <div style="font-size: 26px; font-weight: 700; color: #f59e0b;" id="statTabletsPendentes">0</div>
                            </div>
                            <div style="width: 48px; height: 48px; border-radius: 12px; background: #fef3c7; color: #d97706; display: flex; align-items: center; justify-content: center;">
                                <i class="fas fa-clock fa-2x"></i>
                            </div>
                        </div>
                    </div>
                    <div style="background: white; padding: 18px; border-radius: 12px; border-left: 4px solid #10b981; box-shadow: 0 2px 8px rgba(0,0,0,0.05);">
                        <div style="display: flex; justify-content: space-between; align-items: center;">
                            <div>
                                <div style="color: #6b7280; font-size: 12px; font-weight: 600; text-transform: uppercase;">Entregues</div>
                                <div style="font-size: 26px; font-weight: 700; color: #10b981;" id="statTabletsEntregues">0</div>
                            </div>
                            <div style="width: 48px; height: 48px; border-radius: 12px; background: #d1fae5; color: #059669; display: flex; align-items: center; justify-content: center;">
                                <i class="fas fa-check-circle fa-2x"></i>
                            </div>
                        </div>
                    </div>
                    <div style="background: white; padding: 18px; border-radius: 12px; border-left: 4px solid #7c3aed; box-shadow: 0 2px 8px rgba(0,0,0,0.05);">
                        <div style="display: flex; justify-content: space-between; align-items: center;">
                            <div>
                                <div style="color: #6b7280; font-size: 12px; font-weight: 600; text-transform: uppercase;">Assinados</div>
                                <div style="font-size: 26px; font-weight: 700; color: #7c3aed;" id="statTabletsAssinados">0</div>
                                <div style="font-size: 11px; color: #9ca3af;" id="statTabletsPercentualAssinado">0%</div>
                            </div>
                            <div style="width: 48px; height: 48px; border-radius: 12px; background: #ddd6fe; color: #5b21b6; display: flex; align-items: center; justify-content: center;">
                                <i class="fas fa-signature fa-2x"></i>
                            </div>
                        </div>
                    </div>
                </div>

                <!-- Card Principal -->
                <div style="background: white; border-radius: 12px; overflow: hidden; box-shadow: 0 2px 8px rgba(0,0,0,0.05);">
                    <div style="background: linear-gradient(135deg, #8b5cf6, #7c3aed); color: white; padding: 15px 20px; display: flex; justify-content: space-between; align-items: center;">
                        <h5 style="margin: 0; display: flex; align-items: center; gap: 10px; font-size: 16px;">
                            <i class="fas fa-tablet-alt"></i> Gerenciamento de Tablets
                            <span style="background: white; color: #7c3aed; padding: 2px 10px; border-radius: 12px; font-size: 13px; font-weight: 700;" id="contadorTablets">0</span>
                        </h5>
                        <button onclick="admin.abrirModalNovoTablet()" 
                                style="background: white; color: #7c3aed; border: none; padding: 8px 16px; border-radius: 8px; font-weight: 600; cursor: pointer; font-size: 13px;">
                            <i class="fas fa-plus"></i> Novo Tablet
                        </button>
                    </div>
                    <div style="padding: 20px;">
                        <!-- Filtros -->
                        <div style="display: grid; grid-template-columns: 2fr 1fr 1fr 1fr 1fr auto; gap: 10px; margin-bottom: 15px;">
                            <input type="text" id="filtroTabletBusca" placeholder="🔍 Buscar número, responsável..." 
                                style="padding: 8px 12px; border: 1px solid #e5e7eb; border-radius: 8px; font-size: 13px;">
                            <select id="filtroTabletSetor" style="padding: 8px 12px; border: 1px solid #e5e7eb; border-radius: 8px; font-size: 13px; background: white;">
                                <option value="todos">Todos os setores</option>
                            </select>
                            <select id="filtroTabletStatus" style="padding: 8px 12px; border: 1px solid #e5e7eb; border-radius: 8px; font-size: 13px; background: white;">
                                <option value="todos">Todos os status</option>
                                <option value="pendente">Pendente</option>
                                <option value="entregue">Entregue</option>
                                <option value="devolvido">Devolvido</option>
                                <option value="manutencao">Manutenção</option>
                                <option value="perdido">Perdido</option>
                            </select>
                            <select id="filtroTabletAssinado" style="padding: 8px 12px; border: 1px solid #e5e7eb; border-radius: 8px; font-size: 13px; background: white;">
                                <option value="">Assinatura</option>
                                <option value="sim">Assinados</option>
                                <option value="nao">Sem assinatura</option>
                            </select>
                            <select id="filtroTabletOrdenar" style="padding: 8px 12px; border: 1px solid #e5e7eb; border-radius: 8px; font-size: 13px; background: white;">
                                <option value="recente">Mais recentes</option>
                                <option value="antigo">Mais antigos</option>
                                <option value="numero">Número</option>
                                <option value="responsavel">Responsável</option>
                            </select>
                            <button onclick="admin.limparFiltrosTablets()" 
                                    style="padding: 8px 12px; background: #f3f4f6; border: 1px solid #e5e7eb; border-radius: 8px; cursor: pointer;" title="Limpar filtros">
                                <i class="fas fa-times"></i>
                            </button>
                        </div>
                        <div id="listaTablets"></div>
                        <div style="display: flex; justify-content: flex-end; margin-top: 15px;" id="paginacaoTablets"></div>
                    </div>
                </div>
            </div>
        `;
        
        setTimeout(() => {
            if (typeof window.inicializarModuloTablets === 'function') {
                window.inicializarModuloTablets();
            } else {
                console.error('[Tablets] js/tablets.js não carregado!');
            }
        }, 100);
    }

        // ============================================================================
        // 📱 FUNÇÃO AUXILIAR: ENVIAR PUSH PARA USUÁRIO
        // ============================================================================
        // Coloque esta função dentro da classe AdminPanel
        // ============================================================================

        /**
         * Envia uma notificação push para um usuário específico
         * @param {string} usuarioId - ID do usuário que receberá o push
         * @param {string} titulo - Título da notificação
         * @param {string} mensagem - Corpo da mensagem
         * @param {Object} dados - Dados adicionais (opcional)
         * @returns {Promise<boolean>} - true se enviado com sucesso
         */
        async enviarPushParaUsuario(usuarioId, titulo, mensagem, dados = {}) {
            try {
                const token = localStorage.getItem('auth_token');
                
                if (!token) {
                    console.error('❌ Token não encontrado');
                    return false;
                }
                
                console.log(`📱 Enviando push para usuário ${usuarioId}: ${titulo}`);
                
                const response = await fetch('/api/usuario/enviar-push', {
                    method: 'POST',
                    headers: {
                        'Authorization': `Bearer ${token}`,
                        'Content-Type': 'application/json'
                    },
                    body: JSON.stringify({
                        usuarioId,
                        titulo,
                        mensagem,
                        dados: {
                            ...dados,
                            timestamp: Date.now(),
                            origem: 'admin'
                        }
                    })
                });
                
                const data = await response.json();
                
                if (data.success) {
                    console.log('✅ Push enviado com sucesso! ID:', data.notificationId);
                    return true;
                } else {
                    console.log('⚠️ Push não enviado:', data.error);
                    return false;
                }
            } catch (error) {
                console.error('❌ Erro ao enviar push:', error);
                return false;
            }
        }

        // ============================================================================
        // ⚙️ FUNÇÃO: VERIFICAR CONFIGURAÇÕES DE PUSH
        // ============================================================================

        /**
         * Verifica se o push está ativado nas configurações do sistema
         * @returns {Promise<boolean>} - true se push ativado
         */
        async verificarConfiguracoesPush() {
            try {
                const token = localStorage.getItem('auth_token');
                const response = await fetch('/api/admin/configuracoes', {
                    headers: { 'Authorization': `Bearer ${token}` }
                });
                
                if (!response.ok) {
                    console.warn('⚠️ Não foi possível buscar configurações');
                    return false;
                }
                
                const data = await response.json();
                const pushAtivado = data.configuracoes?.notificacoes?.push === true;
                
                console.log('📊 Push ativado nas configurações:', pushAtivado ? '✅' : '❌');
                return pushAtivado;
            } catch (error) {
                console.error('❌ Erro ao verificar push:', error);
                return false;
            }
        }

        // ============ ENVIAR LEMBRETE (VERSÃO COM PUSH) ============

        async enviarLembrete(resultadoId) {
            try {
                console.log('📧 Enviando lembrete para resultado:', resultadoId);
                
                const token = localStorage.getItem('auth_token');
                
                // ===== 1. VERIFICAR CONFIGURAÇÕES =====
                const configResponse = await fetch('/api/admin/configuracoes', {
                    headers: { 'Authorization': `Bearer ${token}` }
                });
                
                if (!configResponse.ok) {
                    throw new Error('Erro ao buscar configurações');
                }
                
                const configData = await configResponse.json();
                const notificacoesHabilitadas = configData.configuracoes?.notificacoes?.sistema !== false;
                const pushAtivado = configData.configuracoes?.notificacoes?.push === true;
                
                console.log('📋 Configurações de notificação:', {
                    sistema: configData.configuracoes?.notificacoes?.sistema,
                    habilitadas: notificacoesHabilitadas,
                    push: pushAtivado
                });
                
                // Se notificações do sistema estiverem desabilitadas, NÃO ENVIAR
                if (!notificacoesHabilitadas) {
                    this.showToast('⚠️ Notificações do sistema estão desabilitadas nas configurações', 'warning');
                    console.log('🚫 Bloqueado: notificações do sistema desabilitadas');
                    return;
                }
                
                // ===== 2. BUSCAR DADOS DO RESULTADO =====
                let resultado = this.resultadosCompletos?.find(r => r.id === resultadoId);
                
                // Se não encontrar, busca da API
                if (!resultado) {
                    console.log('📡 Resultado não encontrado localmente, buscando da API...');
                    
                    const response = await fetch('/api/admin/todos-resultados', {
                        headers: { 'Authorization': `Bearer ${token}` }
                    });
                    
                    const data = await response.json();
                    resultado = data.resultados?.find(r => r.id === resultadoId);
                    
                    if (!resultado) {
                        this.showToast('❌ Resultado não encontrado', 'error');
                        return;
                    }
                }
                
                const alunoId = resultado.alunoId;
                const alunoNome = resultado.alunoNome;
                const provaTitulo = resultado.provaTitulo;
                const provaId = resultado.provaId;
                
                if (!alunoId) {
                    this.showToast('❌ ID do aluno não encontrado', 'error');
                    return;
                }
                
                // Buscar dados do admin logado
                const adminResponse = await fetch('/api/auth/me', {
                    headers: { 'Authorization': `Bearer ${token}` }
                });
                const adminData = await adminResponse.json();
                const adminNome = adminData.user?.nome || 'Administrador';
                
                // ===== 3. CONFIRMAR ENVIO =====
                const confirmar = await this.confirmar(
                    '📧 Enviar Lembrete',
                    `Deseja enviar um lembrete para o aluno <strong>${alunoNome}</strong> sobre a prova <strong>${provaTitulo}</strong>?`
                );
                
                if (!confirmar) return;
                
                this.showToast('📧 Enviando lembrete...', 'info');
                
                // ===== 4. CRIAR NOTIFICAÇÃO NO SISTEMA =====
                const notificacaoBody = {
                    usuarioId: alunoId,
                    tipo: 'sistema',
                    titulo: '📝 Lembrete de Prova',
                    mensagem: `Professor ${adminNome} enviou um lembrete sobre a prova "${provaTitulo}".`,
                    icone: '📧',
                    cor: '#3b82f6',
                    link: `/aluno.html?prova=${provaId}`,
                    prioridade: 1,
                    dados: {
                        tipo: 'lembrete',
                        provaId: provaId,
                        provaTitulo: provaTitulo,
                        professor: adminNome,
                        resultadoId: resultadoId
                    }
                };
                
                console.log('📤 Enviando notificação:', notificacaoBody);
                
                const notificacaoResponse = await fetch('/api/notificacoes', {
                    method: 'POST',
                    headers: {
                        'Authorization': `Bearer ${token}`,
                        'Content-Type': 'application/json'
                    },
                    body: JSON.stringify(notificacaoBody)
                });
                
                const notificacaoData = await notificacaoResponse.json();
                
                if (!notificacaoData.success) {
                    throw new Error(notificacaoData.error || 'Erro ao criar notificação');
                }
                
                console.log('✅ Notificação criada no sistema. ID:', notificacaoData.notificacao.id);
                
                // ===== 5. ENVIAR PUSH SE ATIVADO =====
                if (pushAtivado) {
                    console.log('📱 Push ativado, enviando para o celular...');
                    
                    // Usar a função auxiliar que criamos
                    const pushEnviado = await this.enviarPushParaUsuario(
                        alunoId,
                        '📝 Lembrete de Prova',
                        `Professor ${adminNome} enviou lembrete: ${provaTitulo}`,
                        {
                            tipo: 'lembrete',
                            provaId: provaId,
                            provaTitulo: provaTitulo,
                            notificacaoId: notificacaoData.notificacao.id,
                            resultadoId: resultadoId
                        }
                    );
                    
                    if (pushEnviado) {
                        console.log('✅ Push enviado com sucesso!');
                    } else {
                        console.log('⚠️ Push não pôde ser enviado (verifique logs)');
                    }
                } else {
                    console.log('📱 Push desativado nas configurações - não enviado');
                }
                
                // ===== 6. MOSTRAR CONFIRMAÇÃO =====
                this.showToast('✅ Lembrete enviado com sucesso!', 'success');
                
                // Mostrar modal de confirmação
                this.mostrarConfirmacaoLembrete(alunoNome, provaTitulo, pushAtivado);
                
            } catch (error) {
                console.error('❌ Erro ao enviar lembrete:', error);
                this.showToast('❌ Erro: ' + error.message, 'error');
            }
        }

        // ============================================================================
        // ✅ FUNÇÃO: MOSTRAR CONFIRMAÇÃO DE LEMBRETE
        // ============================================================================

        mostrarConfirmacaoLembrete(alunoNome, provaTitulo, pushEnviado = false) {
            const modalBody = document.getElementById('modalBody');
            const modalTitle = document.getElementById('modalTitle');
            const modalSaveBtn = document.getElementById('modalSaveBtn');
            
            const pushIcon = pushEnviado ? '📱' : '📋';
            const pushText = pushEnviado ? 'Push enviado para o celular!' : 'Notificação enviada no sistema';
            
            modalBody.innerHTML = `
                <div style="padding: 20px; text-align: center;">
                    <div style="
                        width: 60px;
                        height: 60px;
                        background: #10b981;
                        border-radius: 50%;
                        display: flex;
                        align-items: center;
                        justify-content: center;
                        margin: 0 auto 15px;
                    ">
                        <i class="fas fa-check" style="font-size: 30px; color: white;"></i>
                    </div>
                    <h3 style="margin: 0 0 10px; color: #1f2937;">✅ Lembrete Enviado!</h3>
                    <p style="color: #6b7280; margin-bottom: 5px;"><strong>Aluno:</strong> ${alunoNome}</p>
                    <p style="color: #6b7280;"><strong>Prova:</strong> ${provaTitulo}</p>
                    <div style="
                        margin-top: 15px;
                        padding: 10px;
                        background: ${pushEnviado ? '#d1fae5' : '#f3f4f6'};
                        border-radius: 8px;
                        color: ${pushEnviado ? '#065f46' : '#4b5563'};
                        font-size: 0.9rem;
                        display: flex;
                        align-items: center;
                        justify-content: center;
                        gap: 8px;
                    ">
                        <span style="font-size: 1.2rem;">${pushIcon}</span>
                        <span>${pushText}</span>
                    </div>
                    <p style="color: #9ca3af; font-size: 0.85rem; margin-top: 15px;">
                        <i class="fas fa-bell"></i> O aluno receberá no sistema e no celular (se push ativado).
                    </p>
                </div>
            `;
            
            modalTitle.innerHTML = '<i class="fas fa-envelope"></i> Lembrete Enviado';
            modalSaveBtn.style.display = 'none';
            this.openModal();
            
            // Fechar automaticamente após 2.5 segundos
            setTimeout(() => {
                this.closeModal();
            }, 2500);
        }

        // ============ ABRIR MODAL DE ENVIO DE NOTIFICAÇÃO - TODOS OS PERFIS ============
        async abrirModalEnvioNotificacao() {
            console.log('📢 Abrindo modal de envio de notificação...');
            
            const modalBody = document.getElementById('modalBody');
            const modalTitle = document.getElementById('modalTitle');
            const modalSaveBtn = document.getElementById('modalSaveBtn');
            
            if (!modalBody || !modalTitle || !modalSaveBtn) {
                console.error('❌ Elementos do modal não encontrados');
                return;
            }
            
            // Loading
            modalBody.innerHTML = `
                <div style="text-align: center; padding: 40px;">
                    <div style="width: 40px; height: 40px; border: 4px solid #f3f3f3; border-top: 4px solid #4f46e5; border-radius: 50%; margin: 0 auto 15px; animation: spin 1s linear infinite;"></div>
                    <p style="color: #6b7280;">Carregando usuários...</p>
                </div>
                <style>@keyframes spin { 0% { transform: rotate(0deg); } 100% { transform: rotate(360deg); } }</style>
            `;
            
            modalTitle.innerHTML = '<i class="fas fa-paper-plane"></i> Enviar Notificação';
            modalSaveBtn.style.display = 'none';
            
            this.openModal();
            
            // ===== BUSCAR TODOS OS USUÁRIOS =====
            let todosUsuarios = [];
            try {
                const token = localStorage.getItem('auth_token');
                const response = await fetch('/api/admin/usuarios?limit=2000', {
                    headers: { 'Authorization': `Bearer ${token}` }
                });
                
                const data = await response.json();
                
                if (data.success && data.usuarios) {
                    todosUsuarios = data.usuarios;
                    console.log(`✅ ${todosUsuarios.length} usuários carregados`);
                } else {
                    throw new Error(data.error || 'Erro ao carregar usuários');
                }
            } catch (error) {
                console.error('❌ Erro:', error);
                modalBody.innerHTML = `
                    <div style="text-align: center; padding: 40px; color: #dc3545;">
                        <i class="fas fa-exclamation-triangle" style="font-size: 48px; margin-bottom: 15px;"></i>
                        <h3>Erro ao carregar usuários</h3>
                        <p>${error.message}</p>
                        <button onclick="admin.abrirModalEnvioNotificacao()" class="btn-primary" style="margin-top: 15px; padding: 10px 20px; background: #4f46e5; color: white; border: none; border-radius: 8px; cursor: pointer;">
                            <i class="fas fa-sync-alt"></i> Tentar novamente
                        </button>
                    </div>
                `;
                return;
            }
            
            // ===== CONTAGEM POR TODOS OS PERFIS =====
            const c = {
                todos: todosUsuarios.length,
                aluno: todosUsuarios.filter(u => u.role === 'aluno').length,
                professor: todosUsuarios.filter(u => u.role === 'professor').length,
                admin: todosUsuarios.filter(u => u.role === 'admin' || u.role === 'super_admin').length,
                super_admin: todosUsuarios.filter(u => u.role === 'super_admin').length,
                setor_pedagogico: todosUsuarios.filter(u => u.role === 'setor_pedagogico').length,
                coordenacao_patio: todosUsuarios.filter(u => u.role === 'coordenacao_patio').length,
                cozinha: todosUsuarios.filter(u => u.role === 'cozinha').length,
                gestao_geral: todosUsuarios.filter(u => u.role === 'gestao_geral').length,
                enfermaria: todosUsuarios.filter(u => u.role === 'enfermaria').length,
                supervisao: todosUsuarios.filter(u => u.role === 'supervisao').length,
                psicologia: todosUsuarios.filter(u => u.role === 'psicologia').length,
                'assistente-social': todosUsuarios.filter(u => u.role === 'assistente-social').length,
                protagonismo: todosUsuarios.filter(u => u.role === 'protagonismo').length,
                biblioteca: todosUsuarios.filter(u => u.role === 'biblioteca').length,
                secretaria: todosUsuarios.filter(u => u.role === 'secretaria').length,
                'gestao-adm': todosUsuarios.filter(u => u.role === 'gestao-adm').length,
                recepcao: todosUsuarios.filter(u => u.role === 'recepcao').length
            };
            
            // ===== ARMAZENAR ESTADO =====
            this.usuariosParaNotificacao = todosUsuarios;
            this.usuariosSelecionados = new Set();
            this.tipoDestinatarioAtual = 'todos';
            this.filtroAtualNotificacao = '';
            this.roleFiltroNotificacao = 'todos';
            this.modoSelecaoIndividual = false; // 🔥 NOVO: Modo de seleção individual
            this.usuarioIndividualSelecionado = null; // 🔥 NOVO: Usuário selecionado individualmente
            
            // ===== RENDERIZAR MODAL =====
            modalBody.innerHTML = `
                <div style="padding: 20px; max-width: 800px;">
                    <!-- 🔥 NOVO: MODO DE ENVIO (TODOS OU INDIVIDUAL) -->
                    <div style="margin-bottom: 20px; background: #f8fafc; border-radius: 12px; padding: 5px; display: flex; gap: 5px;">
                        <button type="button" id="modoTodosBtn" onclick="admin.mudarModoNotificacao('todos')" 
                            style="flex: 1; padding: 12px; border: none; border-radius: 10px; cursor: pointer; font-weight: 600; font-size: 14px; transition: all 0.3s; background: #4f46e5; color: white; display: flex; align-items: center; justify-content: center; gap: 8px;">
                            <i class="fas fa-users"></i> Enviar para Muitos
                        </button>
                        <button type="button" id="modoIndividualBtn" onclick="admin.mudarModoNotificacao('individual')" 
                            style="flex: 1; padding: 12px; border: none; border-radius: 10px; cursor: pointer; font-weight: 600; font-size: 14px; transition: all 0.3s; background: transparent; color: #6b7280; display: flex; align-items: center; justify-content: center; gap: 8px;">
                            <i class="fas fa-user"></i> Enviar para Um
                        </button>
                    </div>
                    
                    <!-- 🔥 NOVO: CAMPO DE BUSCA INDIVIDUAL (inicialmente oculto) -->
                    <div id="secaoSelecaoIndividual" style="display: none; margin-bottom: 20px;">
                        <div style="background: linear-gradient(135deg, #4f46e5, #7c3aed); border-radius: 12px; padding: 20px; color: white;">
                            <label style="display: block; margin-bottom: 10px; font-weight: 600; font-size: 0.95rem;">
                                <i class="fas fa-search"></i> Buscar Usuário
                            </label>
                            <div style="position: relative;">
                                <input type="text" id="buscaUsuarioIndividual" 
                                    placeholder="Digite o nome, email ou matrícula do usuário..."
                                    style="width: 100%; padding: 14px 45px 14px 16px; border: none; border-radius: 10px; font-size: 14px; outline: none; box-sizing: border-box;"
                                    oninput="admin.buscarUsuarioIndividual(this.value)"
                                    autocomplete="off">
                                <i class="fas fa-search" style="position: absolute; right: 16px; top: 50%; transform: translateY(-50%); color: #9ca3af; font-size: 16px;"></i>
                            </div>
                            
                            <!-- Lista de resultados da busca -->
                            <div id="resultadosBuscaIndividual" style="display: none; margin-top: 10px; background: white; border-radius: 10px; max-height: 250px; overflow-y: auto; box-shadow: 0 4px 12px rgba(0,0,0,0.15);">
                            </div>
                            
                            <!-- Usuário selecionado -->
                            <div id="usuarioIndividualSelecionado" style="display: none; margin-top: 15px; background: rgba(255,255,255,0.2); border-radius: 10px; padding: 15px;">
                                <div style="display: flex; align-items: center; gap: 12px;">
                                    <div id="avatarUsuarioSelecionado" style="width: 50px; height: 50px; background: white; border-radius: 50%; display: flex; align-items: center; justify-content: center; font-weight: bold; color: #4f46e5; font-size: 18px; flex-shrink: 0;">?</div>
                                    <div style="flex: 1; min-width: 0;">
                                        <div id="nomeUsuarioSelecionado" style="font-weight: 600; font-size: 15px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;"></div>
                                        <div id="emailUsuarioSelecionado" style="font-size: 12px; opacity: 0.9; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;"></div>
                                        <div id="roleUsuarioSelecionado" style="font-size: 11px; opacity: 0.8; margin-top: 2px;"></div>
                                    </div>
                                    <button type="button" onclick="admin.limparSelecaoIndividual()" 
                                        style="background: rgba(255,255,255,0.3); border: none; color: white; width: 32px; height: 32px; border-radius: 50%; cursor: pointer; display: flex; align-items: center; justify-content: center; transition: all 0.2s;"
                                        onmouseover="this.style.background='rgba(255,255,255,0.5)'"
                                        onmouseout="this.style.background='rgba(255,255,255,0.3)'">
                                        <i class="fas fa-times"></i>
                                    </button>
                                </div>
                            </div>
                        </div>
                    </div>
                    
                    <!-- GRID DE PERFIS (mantido para envio em massa) -->
                    <div id="secaoPerfisMassa" style="margin-bottom: 20px;">
                        <label style="display: block; margin-bottom: 10px; font-weight: 600; font-size: 0.9rem; color: #374151;">
                            <i class="fas fa-user-tag" style="margin-right: 5px; color: #4f46e5;"></i> Filtrar por Perfil
                        </label>
                        <div style="display: grid; grid-template-columns: repeat(auto-fill, minmax(180px, 1fr)); gap: 10px;" id="gridPerfisNotificacao">
                            <button type="button" class="perfil-notif-btn active" data-role="todos" onclick="admin.filtrarNotificacaoPorRole('todos')"
                                style="padding: 12px; border: 2px solid #4f46e5; border-radius: 10px; background: #eef2ff; cursor: pointer; text-align: left; transition: all 0.2s;">
                                <div style="font-weight: 700; color: #4f46e5; font-size: 0.9rem;">📋 Todos</div>
                                <div style="font-size: 0.75rem; color: #6b7280; margin-top: 3px;">${c.todos} usuários</div>
                            </button>
                            <button type="button" class="perfil-notif-btn" data-role="aluno" onclick="admin.filtrarNotificacaoPorRole('aluno')"
                                style="padding: 12px; border: 2px solid #e5e7eb; border-radius: 10px; background: white; cursor: pointer; text-align: left; transition: all 0.2s;">
                                <div style="font-weight: 700; color: #1e40af; font-size: 0.9rem;">👨‍🎓 Alunos</div>
                                <div style="font-size: 0.75rem; color: #6b7280; margin-top: 3px;">${c.aluno} usuários</div>
                            </button>
                            <button type="button" class="perfil-notif-btn" data-role="professor" onclick="admin.filtrarNotificacaoPorRole('professor')"
                                style="padding: 12px; border: 2px solid #e5e7eb; border-radius: 10px; background: white; cursor: pointer; text-align: left; transition: all 0.2s;">
                                <div style="font-weight: 700; color: #92400e; font-size: 0.9rem;">👨‍🏫 Professores</div>
                                <div style="font-size: 0.75rem; color: #6b7280; margin-top: 3px;">${c.professor} usuários</div>
                            </button>
                            <button type="button" class="perfil-notif-btn" data-role="admin" onclick="admin.filtrarNotificacaoPorRole('admin')"
                                style="padding: 12px; border: 2px solid #e5e7eb; border-radius: 10px; background: white; cursor: pointer; text-align: left; transition: all 0.2s;">
                                <div style="font-weight: 700; color: #991b1b; font-size: 0.9rem;">👑 Admins</div>
                                <div style="font-size: 0.75rem; color: #6b7280; margin-top: 3px;">${c.admin} usuários</div>
                            </button>
                            <button type="button" class="perfil-notif-btn" data-role="setor_pedagogico" onclick="admin.filtrarNotificacaoPorRole('setor_pedagogico')"
                                style="padding: 12px; border: 2px solid #e5e7eb; border-radius: 10px; background: white; cursor: pointer; text-align: left; transition: all 0.2s;">
                                <div style="font-weight: 700; color: #7c3aed; font-size: 0.9rem;">👩‍🏫 Pedagógico</div>
                                <div style="font-size: 0.75rem; color: #6b7280; margin-top: 3px;">${c.setor_pedagogico} usuários</div>
                            </button>
                            <button type="button" class="perfil-notif-btn" data-role="coordenacao_patio" onclick="admin.filtrarNotificacaoPorRole('coordenacao_patio')"
                                style="padding: 12px; border: 2px solid #e5e7eb; border-radius: 10px; background: white; cursor: pointer; text-align: left; transition: all 0.2s;">
                                <div style="font-weight: 700; color: #d97706; font-size: 0.9rem;">🏃 Coord. Pátio</div>
                                <div style="font-size: 0.75rem; color: #6b7280; margin-top: 3px;">${c.coordenacao_patio} usuários</div>
                            </button>
                            <button type="button" class="perfil-notif-btn" data-role="cozinha" onclick="admin.filtrarNotificacaoPorRole('cozinha')"
                                style="padding: 12px; border: 2px solid #e5e7eb; border-radius: 10px; background: white; cursor: pointer; text-align: left; transition: all 0.2s;">
                                <div style="font-weight: 700; color: #059669; font-size: 0.9rem;">🍽️ Cozinha</div>
                                <div style="font-size: 0.75rem; color: #6b7280; margin-top: 3px;">${c.cozinha} usuários</div>
                            </button>
                            <button type="button" class="perfil-notif-btn" data-role="gestao_geral" onclick="admin.filtrarNotificacaoPorRole('gestao_geral')"
                                style="padding: 12px; border: 2px solid #e5e7eb; border-radius: 10px; background: white; cursor: pointer; text-align: left; transition: all 0.2s;">
                                <div style="font-weight: 700; color: #1e3c72; font-size: 0.9rem;">📊 Gestão Geral</div>
                                <div style="font-size: 0.75rem; color: #6b7280; margin-top: 3px;">${c.gestao_geral} usuários</div>
                            </button>
                            <button type="button" class="perfil-notif-btn" data-role="enfermaria" onclick="admin.filtrarNotificacaoPorRole('enfermaria')"
                                style="padding: 12px; border: 2px solid #e5e7eb; border-radius: 10px; background: white; cursor: pointer; text-align: left; transition: all 0.2s;">
                                <div style="font-weight: 700; color: #0891b2; font-size: 0.9rem;">🏥 Enfermaria</div>
                                <div style="font-size: 0.75rem; color: #6b7280; margin-top: 3px;">${c.enfermaria} usuários</div>
                            </button>
                            <button type="button" class="perfil-notif-btn" data-role="supervisao" onclick="admin.filtrarNotificacaoPorRole('supervisao')"
                                style="padding: 12px; border: 2px solid #e5e7eb; border-radius: 10px; background: white; cursor: pointer; text-align: left; transition: all 0.2s;">
                                <div style="font-weight: 700; color: #1e3a8a; font-size: 0.9rem;">🛡️ Supervisão</div>
                                <div style="font-size: 0.75rem; color: #6b7280; margin-top: 3px;">${c.supervisao} usuários</div>
                            </button>
                            <button type="button" class="perfil-notif-btn" data-role="psicologia" onclick="admin.filtrarNotificacaoPorRole('psicologia')"
                                style="padding: 12px; border: 2px solid #e5e7eb; border-radius: 10px; background: white; cursor: pointer; text-align: left; transition: all 0.2s;">
                                <div style="font-weight: 700; color: #0d9488; font-size: 0.9rem;">🧠 Psicologia</div>
                                <div style="font-size: 0.75rem; color: #6b7280; margin-top: 3px;">${c.psicologia} usuários</div>
                            </button>
                            <button type="button" class="perfil-notif-btn" data-role="assistente-social" onclick="admin.filtrarNotificacaoPorRole('assistente-social')"
                                style="padding: 12px; border: 2px solid #e5e7eb; border-radius: 10px; background: white; cursor: pointer; text-align: left; transition: all 0.2s;">
                                <div style="font-weight: 700; color: #7c3aed; font-size: 0.9rem;">🤝 Assist. Social</div>
                                <div style="font-size: 0.75rem; color: #6b7280; margin-top: 3px;">${c['assistente-social']} usuários</div>
                            </button>
                            <button type="button" class="perfil-notif-btn" data-role="protagonismo" onclick="admin.filtrarNotificacaoPorRole('protagonismo')"
                                style="padding: 12px; border: 2px solid #e5e7eb; border-radius: 10px; background: white; cursor: pointer; text-align: left; transition: all 0.2s;">
                                <div style="font-weight: 700; color: #ea580c; font-size: 0.9rem;">⭐ Protagonismo</div>
                                <div style="font-size: 0.75rem; color: #6b7280; margin-top: 3px;">${c.protagonismo} usuários</div>
                            </button>
                            <button type="button" class="perfil-notif-btn" data-role="biblioteca" onclick="admin.filtrarNotificacaoPorRole('biblioteca')"
                                style="padding: 12px; border: 2px solid #e5e7eb; border-radius: 10px; background: white; cursor: pointer; text-align: left; transition: all 0.2s;">
                                <div style="font-weight: 700; color: #0284c7; font-size: 0.9rem;">📚 Biblioteca</div>
                                <div style="font-size: 0.75rem; color: #6b7280; margin-top: 3px;">${c.biblioteca} usuários</div>
                            </button>
                            <button type="button" class="perfil-notif-btn" data-role="secretaria" onclick="admin.filtrarNotificacaoPorRole('secretaria')"
                                style="padding: 12px; border: 2px solid #e5e7eb; border-radius: 10px; background: white; cursor: pointer; text-align: left; transition: all 0.2s;">
                                <div style="font-weight: 700; color: #10b981; font-size: 0.9rem;">🎓 Secretaria</div>
                                <div style="font-size: 0.75rem; color: #6b7280; margin-top: 3px;">${c.secretaria} usuários</div>
                            </button>

                            <button type="button" class="perfil-notif-btn" data-role="gestao-adm" onclick="admin.filtrarNotificacaoPorRole('gestao-adm')"
                                style="padding: 12px; border: 2px solid #e5e7eb; border-radius: 10px; background: white; cursor: pointer; text-align: left; transition: all 0.2s;">
                                <div style="font-weight: 700; color: #4f46e5; font-size: 0.9rem;">🧑‍💼 Gestão ADM</div>
                                <div style="font-size: 0.75rem; color: #6b7280; margin-top: 3px;">${c['gestao-adm']} usuários</div>
                            </button>

                            <button type="button" class="perfil-notif-btn" data-role="recepcao" onclick="admin.filtrarNotificacaoPorRole('recepcao')"
                                style="padding: 12px; border: 2px solid #e5e7eb; border-radius: 10px; background: white; cursor: pointer; text-align: left; transition: all 0.2s;">
                                <div style="font-weight: 700; color: #0891b2; font-size: 0.9rem;">🛎️ Recepção</div>
                                <div style="font-size: 0.75rem; color: #6b7280; margin-top: 3px;">${c.recepcao} usuários</div>
                            </button>

                            <button type="button" class="perfil-notif-btn" data-role="recepcao" onclick="admin.filtrarNotificacaoPorRole('recepcao')"
                                style="padding: 12px; border: 2px solid #e5e7eb; border-radius: 10px; background: white; cursor: pointer; text-align: left; transition: all 0.2s;">
                                <div style="font-weight: 700; color: #0891b2; font-size: 0.9rem;">🛎️ Recepção</div>
                                <div style="font-size: 0.75rem; color: #6b7280; margin-top: 3px;">${c.recepcao} usuários</div>
                            </button>
                        </div>
                    </div>
                    
                    <!-- INFO DESTINATÁRIOS -->
                    <div id="infoDestinatariosNotificacao" style="background: #eef2ff; border-left: 4px solid #4f46e5; padding: 12px 15px; border-radius: 8px; margin-bottom: 20px; display: flex; align-items: center; gap: 10px;">
                        <i class="fas fa-info-circle" style="font-size: 1.2rem; color: #4f46e5;"></i>
                        <span style="font-size: 0.9rem; color: #1e40af;">
                            <strong>${todosUsuarios.length}</strong> usuário(s) receberão esta notificação
                        </span>
                    </div>
                    
                    <!-- TEMPLATES -->
                    <div style="margin-bottom: 20px; background: #f8fafc; border-radius: 8px; padding: 15px; border: 1px solid #e5e7eb;">
                        <label style="display: block; margin-bottom: 10px; font-weight: 600; font-size: 0.9rem; color: #374151;">
                            <i class="fas fa-magic" style="margin-right: 5px; color: #4f46e5;"></i> Modelos Rápidos
                        </label>
                        <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(140px, 1fr)); gap: 10px;">
                            <button type="button" onclick="admin.aplicarTemplateMensagem('informativo')" style="padding: 10px; border: 2px solid #e5e7eb; border-radius: 8px; background: white; cursor: pointer; font-size: 0.85rem;">📢 Informativo</button>
                            <button type="button" onclick="admin.aplicarTemplateMensagem('lembrete')" style="padding: 10px; border: 2px solid #e5e7eb; border-radius: 8px; background: white; cursor: pointer; font-size: 0.85rem;">⏰ Lembrete</button>
                            <button type="button" onclick="admin.aplicarTemplateMensagem('urgente')" style="padding: 10px; border: 2px solid #e5e7eb; border-radius: 8px; background: white; cursor: pointer; font-size: 0.85rem;">⚠️ Urgente</button>
                            <button type="button" onclick="admin.aplicarTemplateMensagem('manutencao')" style="padding: 10px; border: 2px solid #e5e7eb; border-radius: 8px; background: white; cursor: pointer; font-size: 0.85rem;">🔧 Manutenção</button>
                        </div>
                    </div>
                    
                    <!-- FORMULÁRIO -->
                    <div>
                        <div style="margin-bottom: 15px;">
                            <label style="display: block; margin-bottom: 5px; font-weight: 600; font-size: 0.9rem; color: #374151;">
                                <i class="fas fa-heading" style="margin-right: 5px; color: #4f46e5;"></i> Título
                            </label>
                            <input type="text" id="notificacaoTitulo" placeholder="Ex: Aviso importante" required
                                style="width: 100%; padding: 10px 12px; border: 2px solid #e5e7eb; border-radius: 8px; font-size: 0.9rem; box-sizing: border-box;">
                        </div>
                        
                        <div style="margin-bottom: 15px;">
                            <label style="display: block; margin-bottom: 5px; font-weight: 600; font-size: 0.9rem; color: #374151;">
                                <i class="fas fa-align-left" style="margin-right: 5px; color: #4f46e5;"></i> Mensagem
                            </label>
                            <textarea id="notificacaoMensagem" rows="4" placeholder="Digite sua mensagem..." required
                                style="width: 100%; padding: 10px 12px; border: 2px solid #e5e7eb; border-radius: 8px; font-size: 0.9rem; resize: vertical; min-height: 100px; box-sizing: border-box;"></textarea>
                        </div>
                        
                        <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 15px; margin-bottom: 15px;">
                            <div>
                                <label style="display: block; margin-bottom: 5px; font-weight: 600; font-size: 0.9rem; color: #374151;">
                                    <i class="fas fa-palette" style="margin-right: 5px; color: #4f46e5;"></i> Cor
                                </label>
                                <input type="color" id="notificacaoCor" value="#4f46e5"
                                    style="width: 100%; height: 42px; padding: 4px; border: 2px solid #e5e7eb; border-radius: 8px; background: white; cursor: pointer;">
                            </div>
                            <div>
                                <label style="display: block; margin-bottom: 5px; font-weight: 600; font-size: 0.9rem; color: #374151;">
                                    <i class="fas fa-star" style="margin-right: 5px; color: #4f46e5;"></i> Prioridade
                                </label>
                                <select id="notificacaoPrioridade" style="width: 100%; padding: 10px 12px; border: 2px solid #e5e7eb; border-radius: 8px; font-size: 0.9rem; background: white;">
                                    <option value="1">🔵 Baixa</option>
                                    <option value="3" selected>🟡 Média</option>
                                    <option value="5">🔴 Alta</option>
                                </select>
                            </div>
                        </div>
                        
                        <div style="margin-bottom: 15px;">
                            <div style="display: flex; align-items: center; gap: 8px; cursor: pointer;">
                                <input type="checkbox" id="notificacaoPush" checked style="width: 18px; height: 18px; cursor: pointer; accent-color: #4f46e5;">
                                <label for="notificacaoPush" style="font-weight: 500; color: #374151; cursor: pointer; display: flex; align-items: center; gap: 5px;">
                                    <i class="fas fa-mobile-alt"></i> Enviar também via Push (celular)
                                </label>
                            </div>
                        </div>
                    </div>
                </div>
            `;
            
            modalSaveBtn.innerHTML = '<i class="fas fa-paper-plane"></i> Enviar Notificação';
            modalSaveBtn.onclick = () => this.enviarNotificacaoEmMassa();
            modalSaveBtn.style.display = 'inline-block';
            
            console.log('✅ Modal renderizado com sucesso!');
        }

        // 🔥 NOVO MÉTODO: MUDAR MODO DE NOTIFICAÇÃO (TODOS OU INDIVIDUAL)
        mudarModoNotificacao(modo) {
            this.modoSelecaoIndividual = modo === 'individual';
            
            const btnTodos = document.getElementById('modoTodosBtn');
            const btnIndividual = document.getElementById('modoIndividualBtn');
            const secaoIndividual = document.getElementById('secaoSelecaoIndividual');
            const secaoPerfis = document.getElementById('secaoPerfisMassa');
            const infoDestinatarios = document.getElementById('infoDestinatariosNotificacao');
            
            if (modo === 'individual') {
                // Estilo do botão individual ativo
                btnIndividual.style.background = '#4f46e5';
                btnIndividual.style.color = 'white';
                btnTodos.style.background = 'transparent';
                btnTodos.style.color = '#6b7280';
                
                // Mostrar seção de seleção individual, ocultar perfis
                secaoIndividual.style.display = 'block';
                secaoPerfis.style.display = 'none';
                
                // Atualizar info
                infoDestinatarios.innerHTML = `
                    <i class="fas fa-info-circle" style="font-size: 1.2rem; color: #4f46e5;"></i>
                    <span style="font-size: 0.9rem; color: #1e40af;">
                        Busque e selecione <strong>1 usuário</strong> para enviar a notificação
                    </span>
                `;
                
                // Focar no campo de busca
                setTimeout(() => {
                    document.getElementById('buscaUsuarioIndividual')?.focus();
                }, 100);
                
            } else {
                // Estilo do botão todos ativo
                btnTodos.style.background = '#4f46e5';
                btnTodos.style.color = 'white';
                btnIndividual.style.background = 'transparent';
                btnIndividual.style.color = '#6b7280';
                
                // Mostrar perfis, ocultar seleção individual
                secaoIndividual.style.display = 'none';
                secaoPerfis.style.display = 'block';
                
                // Limpar seleção individual
                this.limparSelecaoIndividual();
                
                // Atualizar info
                const roleFiltro = this.roleFiltroNotificacao || 'todos';
                let count = this.usuariosParaNotificacao?.length || 0;
                
                if (roleFiltro !== 'todos') {
                    if (roleFiltro === 'admin') {
                        count = this.usuariosParaNotificacao?.filter(u => u.role === 'admin' || u.role === 'super_admin').length || 0;
                    } else {
                        count = this.usuariosParaNotificacao?.filter(u => u.role === roleFiltro).length || 0;
                    }
                }
                
                infoDestinatarios.innerHTML = `
                    <i class="fas fa-info-circle" style="font-size: 1.2rem; color: #4f46e5;"></i>
                    <span style="font-size: 0.9rem; color: #1e40af;">
                        <strong>${count}</strong> usuário(s) receberão esta notificação
                    </span>
                `;
            }
        }

        // 🔥 NOVO MÉTODO: OBTER ÍCONE DO ROLE
        getRoleIconNotificacao(role) {
            const icons = {
                'aluno': '👨‍🎓',
                'professor': '👨‍🏫',
                'admin': '👑',
                'super_admin': '⭐',
                'setor_pedagogico': '👩‍🏫',
                'coordenacao_patio': '🏃',
                'cozinha': '🍽️',
                'gestao_geral': '📊',
                'enfermaria': '🏥',
                'supervisao': '🛡️',
                'psicologia': '🧠',
                'assistente-social': '🤝',
                'protagonismo': '⭐',
                'biblioteca': '📚',
                'secretaria': '🎓',
                'gestao-adm': '🧑‍💼',
                'recepcao': '🛎️'
            };
            return icons[role] || '👤';
    }

        // ============ FILTRAR NOTIFICAÇÃO POR ROLE ============
        filtrarNotificacaoPorRole(role) {
            this.roleFiltroNotificacao = role;
            
            // Atualizar visual
            document.querySelectorAll('.perfil-notif-btn').forEach(btn => {
                const btnRole = btn.dataset.role;
                if (btnRole === role) {
                    btn.style.borderColor = '#4f46e5';
                    btn.style.background = '#eef2ff';
                } else {
                    btn.style.borderColor = '#e5e7eb';
                    btn.style.background = 'white';
                }
            });
            
            // Filtrar
            let usuariosFiltrados = this.usuariosParaNotificacao || [];
            
            if (role !== 'todos') {
                if (role === 'admin') {
                    usuariosFiltrados = usuariosFiltrados.filter(u => 
                        u.role === 'admin' || u.role === 'super_admin'
                    );
                } else {
                    usuariosFiltrados = usuariosFiltrados.filter(u => u.role === role);
                }
            }
            
            // Atualizar info
            const roleLabels = {
                'todos': '📋 Todos os usuários',
                'aluno': '👨‍🎓 Alunos',
                'professor': '👨‍🏫 Professores',
                'admin': '👑 Administradores',
                'setor_pedagogico': '👩‍🏫 Setor Pedagógico',
                'coordenacao_patio': '🏃 Coordenação de Pátio',
                'cozinha': '🍽️ Cozinha',
                'gestao_geral': '📊 Gestão Geral',
                'enfermaria': '🏥 Enfermaria',
                'supervisao': '🛡️ Supervisão',
                'psicologia': '🧠 Psicologia',
                'assistente-social': '🤝 Assistente Social',
                'protagonismo': '⭐ Protagonismo',
                'biblioteca': '📚 Biblioteca',
                'secretaria': '🎓 Secretaria',
                'gestao-adm': '🧑‍💼 Gestão ADM',
                'recepcao': '🛎️ Recepção'
            };
            
            const infoEl = document.getElementById('infoDestinatariosNotificacao');
            if (infoEl) {
                infoEl.innerHTML = `
                    <i class="fas fa-info-circle" style="font-size: 1.2rem; color: #4f46e5;"></i>
                    <span style="font-size: 0.9rem; color: #1e40af;">
                        <strong>${roleLabels[role] || role}:</strong> 
                        <strong>${usuariosFiltrados.length}</strong> usuário(s) receberão
                    </span>
                `;
            }
        }

        // ============================================================================
        // 📤 ENVIAR NOTIFICAÇÃO EM MASSA (VERSÃO ATUALIZADA COM MODO INDIVIDUAL)
        // ============================================================================
        // ============================================================================
        // 📤 ENVIAR NOTIFICAÇÃO EM MASSA (VERSÃO ATUALIZADA COM FEEDBACK VISUAL)
        // ============================================================================
        async enviarNotificacaoEmMassa() {
            console.log('📤 Iniciando envio de notificação...');
            
            // ===== 1. DETECTAR QUAL MODAL ESTÁ ABERTO =====
            const isModalEnvioMassa = document.getElementById('massaTitulo') !== null;
            const isModalNotificacao = document.getElementById('notificacaoTitulo') !== null;
            
            console.log('🔍 Modais detectados:', {
                envioMassa: isModalEnvioMassa,
                notificacao: isModalNotificacao
            });
            
            // ===== 2. COLETAR DADOS DO FORMULÁRIO =====
            let titulo, mensagem, cor, prioridade, enviarPush;
            
            if (isModalEnvioMassa) {
                titulo = document.getElementById('massaTitulo')?.value?.trim();
                mensagem = document.getElementById('massaMensagem')?.value?.trim();
                cor = '#e54b4b';
                prioridade = 3;
                enviarPush = document.getElementById('massaIncluirDados')?.checked ?? true;
                
                console.log('📋 Modal: ENVIO EM MASSA');
            } else if (isModalNotificacao) {
                titulo = document.getElementById('notificacaoTitulo')?.value?.trim();
                mensagem = document.getElementById('notificacaoMensagem')?.value?.trim();
                cor = document.getElementById('notificacaoCor')?.value || '#4f46e5';
                prioridade = parseInt(document.getElementById('notificacaoPrioridade')?.value) || 3;
                enviarPush = document.getElementById('notificacaoPush')?.checked || false;
                
                console.log('📋 Modal: ENVIO DE NOTIFICAÇÃO');
            } else {
                this.showToast('❌ Nenhum modal de envio detectado', 'error');
                return;
            }
            
            console.log('📋 Dados coletados:', {
                titulo,
                mensagem: mensagem?.substring(0, 50),
                cor,
                prioridade,
                enviarPush
            });
            
            // ===== 3. VALIDAÇÕES =====
            if (!titulo) {
                this.showToast('❌ Digite um título para a notificação', 'error');
                return;
            }
            
            if (!mensagem) {
                this.showToast('❌ Digite uma mensagem para a notificação', 'error');
                return;
            }
            
            // ===== 4. DETERMINAR DESTINATÁRIOS =====
            let usuariosDestino = [];
            let labelDestinatarios = '';
            let segmentoSelecionado = null;
            
            // 🔥 CASO A: Modal de "Envio em Massa" (aba OneSignal)
            if (isModalEnvioMassa) {
                segmentoSelecionado = document.querySelector('input[name="segmento"]:checked')?.value || 'todos';
                
                console.log(`📱 Segmento selecionado: ${segmentoSelecionado}`);
                
                if (!this.onesignalDispositivos || this.onesignalDispositivos.length === 0) {
                    this.showToast('❌ Nenhum dispositivo carregado. Atualize a lista.', 'error');
                    return;
                }
                
                let dispositivosFiltrados = [...this.onesignalDispositivos];
                
                if (segmentoSelecionado === 'vinculados') {
                    dispositivosFiltrados = dispositivosFiltrados.filter(d => d.status === 'vinculado');
                    labelDestinatarios = `Dispositivos vinculados`;
                } else if (segmentoSelecionado === 'ativos') {
                    const seteDiasAtras = Date.now() - (7 * 24 * 60 * 60 * 1000);
                    dispositivosFiltrados = dispositivosFiltrados.filter(d => {
                        const ultimaAtividade = d.lastActive * 1000;
                        return ultimaAtividade > seteDiasAtras;
                    });
                    labelDestinatarios = `Dispositivos ativos (7 dias)`;
                } else {
                    labelDestinatarios = `Todos os dispositivos`;
                }
                
                // Se tem usuários vinculados nesses dispositivos, converter para usuários
                const usuariosComPlayerId = dispositivosFiltrados
                    .filter(d => d.usuario && d.usuario.id)
                    .map(d => ({
                        id: d.usuario.id,
                        nome: d.usuario.nome,
                        email: d.usuario.email,
                        role: d.usuario.role,
                        playerId: d.playerId
                    }));
                
                // 🔥 Se NÃO tem usuários vinculados, enviar direto para os playerIds
                if (usuariosComPlayerId.length === 0) {
                    console.log('⚠️ Nenhum usuário vinculado. Enviando push direto para playerIds...');
                    
                    const playerIds = dispositivosFiltrados.map(d => d.playerId);
                    
                    const confirmar = await this.confirmar(
                        '📢 Confirmar Envio',
                        `
                            Deseja enviar esta notificação?<br><br>
                            <strong>📋 Destinatários:</strong> ${labelDestinatarios}<br>
                            <strong>📱 Total:</strong> ${playerIds.length} dispositivo(s)<br>
                            <strong>📌 Título:</strong> ${titulo}<br>
                            <strong>💬 Mensagem:</strong> ${mensagem.substring(0, 100)}${mensagem.length > 100 ? '...' : ''}<br><br>
                            <span style="color: #f59e0b;">⚠️ Estes dispositivos NÃO estão vinculados a usuários. 
                            A notificação será enviada apenas via push.</span>
                        `
                    );
                    
                    if (!confirmar) return;
                    
                    this.closeModal();
                    return await this.enviarPushDiretoParaPlayerIds(playerIds, titulo, mensagem, {
                        segmento: segmentoSelecionado,
                        origem: 'envio_massa_direto'
                    });
                }
                
                usuariosDestino = usuariosComPlayerId;
                console.log(`✅ ${usuariosDestino.length} usuários vinculados no segmento "${segmentoSelecionado}"`);
                
            } 
            // 🔥 CASO B: Modal de "Envio de Notificação" (com modo individual/massa)
            else if (isModalNotificacao) {
                if (this.modoSelecaoIndividual) {
                    if (!this.usuarioIndividualSelecionado) {
                        this.showToast('❌ Selecione um usuário para enviar a notificação', 'error');
                        return;
                    }
                    
                    usuariosDestino = [{
                        id: this.usuarioIndividualSelecionado._id,
                        nome: this.usuarioIndividualSelecionado.nome,
                        email: this.usuarioIndividualSelecionado.email,
                        role: this.usuarioIndividualSelecionado.role
                    }];
                    labelDestinatarios = this.usuarioIndividualSelecionado.nome;
                    
                } else {
                    const roleFiltro = this.roleFiltroNotificacao || 'todos';
                    
                    if (!this.usuariosParaNotificacao || this.usuariosParaNotificacao.length === 0) {
                        this.showToast('❌ Nenhum usuário carregado', 'error');
                        return;
                    }
                    
                    if (roleFiltro === 'todos') {
                        usuariosDestino = this.usuariosParaNotificacao.map(u => ({
                            id: u._id,
                            nome: u.nome,
                            email: u.email,
                            role: u.role
                        }));
                        labelDestinatarios = 'Todos os usuários';
                    } 
                    else if (roleFiltro === 'admin') {
                        usuariosDestino = this.usuariosParaNotificacao
                            .filter(u => u.role === 'admin' || u.role === 'super_admin')
                            .map(u => ({ id: u._id, nome: u.nome, email: u.email, role: u.role }));
                        labelDestinatarios = 'Administradores';
                    } 
                    else {
                        usuariosDestino = this.usuariosParaNotificacao
                            .filter(u => u.role === roleFiltro)
                            .map(u => ({ id: u._id, nome: u.nome, email: u.email, role: u.role }));
                        labelDestinatarios = roleFiltro;
                    }
                }
            }
            
            // ===== 5. VERIFICAR SE TEM DESTINATÁRIOS =====
            if (usuariosDestino.length === 0) {
                this.showToast(`❌ Nenhum usuário encontrado para: ${labelDestinatarios}`, 'error');
                return;
            }
            
            console.log(`📤 Enviando para ${usuariosDestino.length} usuários (${labelDestinatarios})`);
            
            // ===== 6. CONFIRMAR ENVIO =====
            const confirmar = await this.confirmar(
                '📢 Confirmar Envio',
                `
                    Deseja enviar esta notificação?<br><br>
                    <strong>📋 Destinatários:</strong> ${labelDestinatarios}<br>
                    <strong>👥 Total:</strong> ${usuariosDestino.length} usuário(s)<br>
                    <strong>📌 Título:</strong> ${titulo}<br>
                    <strong>💬 Mensagem:</strong> ${mensagem.substring(0, 100)}${mensagem.length > 100 ? '...' : ''}<br>
                    ${enviarPush ? '<br>📱 <strong>Push (celular) ativado</strong>' : '<br>💻 <strong>Apenas no sistema</strong>'}
                `
            );
            
            if (!confirmar) return;
            
            // ===== 7. MOSTRAR TELA DE PROGRESSO DENTRO DO MODAL =====
            const modalBody = document.getElementById('modalBody');
            const conteudoOriginal = modalBody ? modalBody.innerHTML : '';
            
            if (modalBody) {
                modalBody.innerHTML = `
                    <div style="padding: 60px 40px; text-align: center;">
                        <div style="
                            width: 90px;
                            height: 90px;
                            background: linear-gradient(135deg, #6366f1, #8b5cf6);
                            border-radius: 50%;
                            display: flex;
                            align-items: center;
                            justify-content: center;
                            margin: 0 auto 25px;
                            animation: pulseEnvio 1.5s ease-in-out infinite;
                            box-shadow: 0 0 0 0 rgba(99, 102, 241, 0.7);
                        ">
                            <i class="fas fa-paper-plane" style="font-size: 40px; color: white;"></i>
                        </div>
                        <h3 style="margin: 0 0 10px; color: #1f2937; font-size: 22px; font-weight: 700;">
                            Enviando Notificações...
                        </h3>
                        <p style="color: #6b7280; margin-bottom: 30px; font-size: 15px;">
                            Aguarde enquanto enviamos para <strong>${usuariosDestino.length}</strong> usuário(s).
                        </p>
                        
                        <div style="
                            background: #f3f4f6;
                            border-radius: 20px;
                            height: 10px;
                            overflow: hidden;
                            max-width: 450px;
                            margin: 0 auto;
                        ">
                            <div id="barraEnvioMassa" style="
                                background: linear-gradient(90deg, #6366f1, #8b5cf6);
                                height: 100%;
                                width: 0%;
                                transition: width 0.4s ease;
                                border-radius: 20px;
                            "></div>
                        </div>
                        
                        <div style="
                            display: flex;
                            justify-content: space-between;
                            max-width: 450px;
                            margin: 15px auto 0;
                            font-size: 13px;
                            color: #6b7280;
                        ">
                            <span id="contadorEnvioMassa">0 de ${usuariosDestino.length}</span>
                            <span id="percentualEnvioMassa">0%</span>
                        </div>
                        
                        <p style="color: #9ca3af; font-size: 13px; margin-top: 20px;">
                            <i class="fas fa-clock"></i> Isso pode levar alguns segundos
                        </p>
                    </div>
                    <style>
                        @keyframes pulseEnvio {
                            0%, 100% { 
                                transform: scale(1); 
                                box-shadow: 0 0 0 0 rgba(99, 102, 241, 0.7); 
                            }
                            50% { 
                                transform: scale(1.05); 
                                box-shadow: 0 0 0 20px rgba(99, 102, 241, 0); 
                            }
                        }
                    </style>
                `;
            }
            
            // Criar barra de progresso também (fora do modal, caso o modal não esteja aberto)
            const progressId = 'progresso-notificacao-' + Date.now();
            if (!modalBody) {
                const progressHTML = `
                    <div id="${progressId}" style="
                        position: fixed;
                        bottom: 20px;
                        right: 20px;
                        background: white;
                        border-radius: 12px;
                        padding: 20px;
                        box-shadow: 0 10px 40px rgba(0,0,0,0.2);
                        z-index: 10000;
                        min-width: 320px;
                        border: 1px solid #e5e7eb;
                    ">
                        <div style="display: flex; align-items: center; gap: 12px; margin-bottom: 15px;">
                            <div style="
                                width: 40px;
                                height: 40px;
                                background: linear-gradient(135deg, #4f46e5, #7c3aed);
                                border-radius: 10px;
                                display: flex;
                                align-items: center;
                                justify-content: center;
                                color: white;
                                font-size: 20px;
                            ">
                                <i class="fas fa-paper-plane"></i>
                            </div>
                            <div>
                                <strong style="display: block; color: #1f2937;">Enviando Notificações</strong>
                                <small style="color: #6b7280;">${labelDestinatarios}</small>
                            </div>
                        </div>
                        
                        <div style="
                            background: #f3f4f6;
                            border-radius: 20px;
                            height: 8px;
                            overflow: hidden;
                            margin-bottom: 10px;
                        ">
                            <div id="${progressId}-bar" style="
                                background: linear-gradient(90deg, #4f46e5, #7c3aed);
                                height: 100%;
                                width: 0%;
                                transition: width 0.3s ease;
                            "></div>
                        </div>
                        
                        <div style="display: flex; justify-content: space-between; font-size: 0.85rem; color: #4b5563;">
                            <span id="${progressId}-text">Iniciando...</span>
                            <span id="${progressId}-percent">0%</span>
                        </div>
                    </div>
                `;
                document.body.insertAdjacentHTML('beforeend', progressHTML);
            }
            
            // ===== 8. ENVIAR NOTIFICAÇÕES =====
            let enviados = 0;
            let erros = 0;
            let pushEnviados = 0;
            const token = localStorage.getItem('auth_token');
            const resultadosDetalhados = [];
            
            for (let i = 0; i < usuariosDestino.length; i++) {
                const usuario = usuariosDestino[i];
                
                try {
                    // 8.1 - CRIAR NOTIFICAÇÃO NO SISTEMA
                    const notificacaoResponse = await fetch('/api/notificacoes', {
                        method: 'POST',
                        headers: {
                            'Authorization': `Bearer ${token}`,
                            'Content-Type': 'application/json'
                        },
                        body: JSON.stringify({
                            usuarioId: usuario.id,
                            tipo: 'sistema',
                            titulo: titulo,
                            mensagem: mensagem,
                            icone: '📢',
                            cor: cor,
                            link: null,
                            prioridade: prioridade,
                            dados: {
                                tipo: 'notificacao_massa',
                                enviadoPor: 'Admin',
                                role: usuario.role,
                                individual: this.modoSelecaoIndividual || false,
                                segmento: segmentoSelecionado,
                                timestamp: Date.now()
                            }
                        })
                    });
                    
                    const notificacaoData = await notificacaoResponse.json();
                    
                    if (notificacaoData.success) {
                        enviados++;
                        resultadosDetalhados.push({
                            nome: usuario.nome,
                            status: 'success',
                            push: false
                        });
                    } else {
                        console.warn(`⚠️ Erro ao notificar ${usuario.nome}:`, notificacaoData.error);
                        erros++;
                        resultadosDetalhados.push({
                            nome: usuario.nome,
                            status: 'error',
                            mensagem: notificacaoData.error
                        });
                    }
                    
                    // 8.2 - ENVIAR PUSH (SE ATIVADO)
                    if (enviarPush && typeof this.enviarPushParaUsuario === 'function') {
                        try {
                            const pushEnviado = await this.enviarPushParaUsuario(
                                usuario.id,
                                titulo,
                                mensagem,
                                {
                                    tipo: 'notificacao_massa',
                                    prioridade: prioridade,
                                    individual: this.modoSelecaoIndividual || false
                                }
                            );
                            
                            if (pushEnviado) {
                                pushEnviados++;
                                // Atualizar último resultado com push
                                const ultimo = resultadosDetalhados[resultadosDetalhados.length - 1];
                                if (ultimo) ultimo.push = true;
                            }
                        } catch (pushError) {
                            console.warn(`⚠️ Erro ao enviar push para ${usuario.nome}:`, pushError);
                        }
                    }
                    
                } catch (error) {
                    console.error(`❌ Erro ao processar ${usuario.nome}:`, error);
                    erros++;
                    resultadosDetalhados.push({
                        nome: usuario.nome,
                        status: 'error',
                        mensagem: error.message
                    });
                }
                
                // 8.3 - ATUALIZAR PROGRESSO
                const percent = Math.round(((i + 1) / usuariosDestino.length) * 100);
                
                // Atualizar barra do modal
                const barraModal = document.getElementById('barraEnvioMassa');
                const contadorModal = document.getElementById('contadorEnvioMassa');
                const percentualModal = document.getElementById('percentualEnvioMassa');
                
                if (barraModal) barraModal.style.width = `${percent}%`;
                if (contadorModal) contadorModal.textContent = `${i + 1} de ${usuariosDestino.length}`;
                if (percentualModal) percentualModal.textContent = `${percent}%`;
                
                // Atualizar barra flutuante (fallback)
                const barElement = document.getElementById(`${progressId}-bar`);
                const textElement = document.getElementById(`${progressId}-text`);
                const percentElement = document.getElementById(`${progressId}-percent`);
                
                if (barElement) barElement.style.width = `${percent}%`;
                if (percentElement) percentElement.textContent = `${percent}%`;
                if (textElement) {
                    textElement.textContent = `${i + 1} de ${usuariosDestino.length}...`;
                }
                
                // Pequeno delay para não sobrecarregar a API
                if (i < usuariosDestino.length - 1) {
                    await new Promise(resolve => setTimeout(resolve, 50));
                }
            }
            
            // ===== 9. FINALIZAR =====
            const progressElement = document.getElementById(progressId);
            const barElement = document.getElementById(`${progressId}-bar`);
            const textElement = document.getElementById(`${progressId}-text`);
            const percentElement = document.getElementById(`${progressId}-percent`);
            
            if (barElement) barElement.style.width = '100%';
            if (percentElement) percentElement.textContent = '100%';
            if (textElement) textElement.textContent = 'Concluído!';
            
            // Remover progresso flutuante
            if (progressElement) {
                const iconeEl = progressElement.querySelector('div[style*="linear-gradient"]');
                if (iconeEl) {
                    iconeEl.innerHTML = '<i class="fas fa-check"></i>';
                    iconeEl.style.background = 'linear-gradient(135deg, #10b981, #059669)';
                }
                
                setTimeout(() => {
                    progressElement.style.transition = 'all 0.3s ease';
                    progressElement.style.opacity = '0';
                    progressElement.style.transform = 'translateY(20px)';
                    setTimeout(() => progressElement.remove(), 300);
                }, 2000);
            }
            
            // ===== 10. MOSTRAR TELA DE SUCESSO DENTRO DO MODAL =====
            console.log(`✅ Envio concluído: ${enviados} enviados, ${erros} erros, ${pushEnviados} push`);
            
            if (modalBody) {
                // Filtrar erros para mostrar (máx 10)
                const errosLista = resultadosDetalhados.filter(r => r.status === 'error').slice(0, 10);
                
                modalBody.innerHTML = `
                    <div style="padding: 40px 30px; text-align: center;">
                        <!-- Ícone de Sucesso -->
                        <div style="
                            width: 100px;
                            height: 100px;
                            background: linear-gradient(135deg, ${erros === 0 ? '#10b981, #059669' : '#f59e0b, #d97706'});
                            border-radius: 50%;
                            display: flex;
                            align-items: center;
                            justify-content: center;
                            margin: 0 auto 25px;
                            animation: successPop 0.5s cubic-bezier(0.68, -0.55, 0.265, 1.55);
                            box-shadow: 0 15px 40px ${erros === 0 ? 'rgba(16, 185, 129, 0.4)' : 'rgba(245, 158, 11, 0.4)'};
                        ">
                            <i class="fas fa-${erros === 0 ? 'check' : 'exclamation'}" style="font-size: 50px; color: white;"></i>
                        </div>
                        
                        <h2 style="margin: 0 0 10px; color: ${erros === 0 ? '#10b981' : '#f59e0b'}; font-size: 26px; font-weight: 800;">
                            ${erros === 0 ? '✅ Enviadas com Sucesso!' : '⚠️ Envio Concluído'}
                        </h2>
                        
                        <p style="color: #6b7280; margin-bottom: 30px; font-size: 15px;">
                            ${erros === 0 
                                ? `Todas as notificações foram entregues` 
                                : `Algumas notificações tiveram problemas`}
                        </p>
                        
                        <!-- Cards de Estatísticas -->
                        <div style="
                            display: grid;
                            grid-template-columns: repeat(3, 1fr);
                            gap: 15px;
                            max-width: 500px;
                            margin: 0 auto 25px;
                        ">
                            <div style="
                                background: linear-gradient(135deg, #d1fae5, #a7f3d0);
                                border: 2px solid #10b981;
                                border-radius: 16px;
                                padding: 20px 10px;
                            ">
                                <div style="font-size: 38px; font-weight: 800; color: #065f46; line-height: 1; margin-bottom: 5px;">
                                    ${enviados}
                                </div>
                                <div style="font-size: 11px; color: #065f46; font-weight: 700; text-transform: uppercase; letter-spacing: 0.5px;">
                                    <i class="fas fa-check-circle"></i> Enviadas
                                </div>
                            </div>
                            
                            <div style="
                                background: ${pushEnviados > 0 ? 'linear-gradient(135deg, #dbeafe, #bfdbfe)' : 'linear-gradient(135deg, #f3f4f6, #e5e7eb)'};
                                border: 2px solid ${pushEnviados > 0 ? '#3b82f6' : '#9ca3af'};
                                border-radius: 16px;
                                padding: 20px 10px;
                            ">
                                <div style="font-size: 38px; font-weight: 800; color: ${pushEnviados > 0 ? '#1e40af' : '#4b5563'}; line-height: 1; margin-bottom: 5px;">
                                    ${pushEnviados}
                                </div>
                                <div style="font-size: 11px; color: ${pushEnviados > 0 ? '#1e40af' : '#4b5563'}; font-weight: 700; text-transform: uppercase; letter-spacing: 0.5px;">
                                    <i class="fas fa-mobile-alt"></i> Push
                                </div>
                            </div>
                            
                            <div style="
                                background: ${erros > 0 ? 'linear-gradient(135deg, #fee2e2, #fecaca)' : 'linear-gradient(135deg, #f3f4f6, #e5e7eb)'};
                                border: 2px solid ${erros > 0 ? '#ef4444' : '#9ca3af'};
                                border-radius: 16px;
                                padding: 20px 10px;
                            ">
                                <div style="font-size: 38px; font-weight: 800; color: ${erros > 0 ? '#991b1b' : '#4b5563'}; line-height: 1; margin-bottom: 5px;">
                                    ${erros}
                                </div>
                                <div style="font-size: 11px; color: ${erros > 0 ? '#991b1b' : '#4b5563'}; font-weight: 700; text-transform: uppercase; letter-spacing: 0.5px;">
                                    <i class="fas fa-exclamation-circle"></i> Erros
                                </div>
                            </div>
                        </div>
                        
                        ${errosLista.length > 0 ? `
                            <div style="
                                background: #fef2f2;
                                border-left: 4px solid #ef4444;
                                border-radius: 12px;
                                padding: 15px;
                                text-align: left;
                                max-width: 500px;
                                margin: 0 auto 25px;
                            ">
                                <div style="
                                    display: flex;
                                    align-items: center;
                                    gap: 8px;
                                    margin-bottom: 10px;
                                    color: #991b1b;
                                    font-weight: 700;
                                    font-size: 14px;
                                ">
                                    <i class="fas fa-exclamation-triangle"></i>
                                    Falhas no envio:
                                </div>
                                ${errosLista.map(e => `
                                    <div style="
                                        font-size: 12px;
                                        color: #7f1d1d;
                                        padding: 4px 0;
                                        border-bottom: 1px solid #fecaca;
                                    ">
                                        • <strong>${e.nome}:</strong> ${e.mensagem || 'Erro desconhecido'}
                                    </div>
                                `).join('')}
                                ${resultadosDetalhados.filter(r => r.status === 'error').length > 10 ? `
                                    <div style="font-size: 11px; color: #991b1b; margin-top: 8px; font-style: italic;">
                                        ... e mais ${resultadosDetalhados.filter(r => r.status === 'error').length - 10} erro(s)
                                    </div>
                                ` : ''}
                            </div>
                        ` : `
                            <div style="
                                background: #f0fdf4;
                                border-left: 4px solid #10b981;
                                border-radius: 12px;
                                padding: 15px;
                                text-align: left;
                                max-width: 500px;
                                margin: 0 auto 25px;
                            ">
                                <div style="display: flex; align-items: start; gap: 10px;">
                                    <i class="fas fa-lightbulb" style="color: #10b981; font-size: 18px; margin-top: 2px;"></i>
                                    <div style="font-size: 13px; color: #065f46;">
                                        <strong>Tudo certo! 🎉</strong><br>
                                        ${enviarPush ? 'As notificações foram enviadas para o sistema e para os celulares dos usuários.' : 'As notificações foram enviadas para o sistema dos usuários.'}
                                    </div>
                                </div>
                            </div>
                        `}
                        
                        <!-- Botões de Ação -->
                        <div style="display: flex; gap: 10px; justify-content: center; flex-wrap: wrap;">
                            <button onclick="admin.closeModal()" style="
                                padding: 12px 30px;
                                background: #6b7280;
                                color: white;
                                border: none;
                                border-radius: 30px;
                                font-weight: 600;
                                cursor: pointer;
                                font-size: 14px;
                                transition: all 0.2s;
                            " onmouseover="this.style.background='#4b5563'" onmouseout="this.style.background='#6b7280'">
                                <i class="fas fa-times"></i> Fechar
                            </button>
                            <button onclick="admin.closeModal(); admin.abrirModalEnvioMassa();" style="
                                padding: 12px 30px;
                                background: linear-gradient(135deg, #6366f1, #8b5cf6);
                                color: white;
                                border: none;
                                border-radius: 30px;
                                font-weight: 600;
                                cursor: pointer;
                                font-size: 14px;
                                box-shadow: 0 4px 12px rgba(99, 102, 241, 0.4);
                                transition: all 0.2s;
                            " onmouseover="this.style.transform='translateY(-2px)'" onmouseout="this.style.transform='translateY(0)'">
                                <i class="fas fa-paper-plane"></i> Enviar Outra
                            </button>
                        </div>
                    </div>
                    <style>
                        @keyframes successPop {
                            0% { transform: scale(0); opacity: 0; }
                            50% { transform: scale(1.15); }
                            100% { transform: scale(1); opacity: 1; }
                        }
                    </style>
                `;
                
                // Esconder botão de salvar
                const modalSaveBtn = document.getElementById('modalSaveBtn');
                if (modalSaveBtn) modalSaveBtn.style.display = 'none';
            }
            
            // ===== 11. TOAST E NOTIFICAÇÃO DE SISTEMA =====
            
            // Toast de sucesso com duração maior
            this.showToast(
                `✅ ${enviados} notificações enviadas!${erros > 0 ? ` (${erros} erros)` : ''}`,
                enviados > 0 ? 'success' : 'error',
                6000
            );
            
            // Notificação de sistema (canto superior direito)
            if (typeof this.mostrarNotificacaoSistema === 'function') {
                this.mostrarNotificacaoSistema(
                    enviados > 0 ? 'success' : 'error',
                    enviados > 0 ? '📢 Envio Concluído!' : '❌ Falha no Envio',
                    `
                        <strong style="font-size: 16px; display: block; margin-bottom: 8px;">
                            ${enviados} notificações enviadas
                        </strong>
                        ${pushEnviados > 0 ? `📱 <strong>${pushEnviados}</strong> push para celular<br>` : ''}
                        ${erros > 0 ? `⚠️ <strong style="color: #dc2626;">${erros}</strong> falhas` : '🎯 Todas enviadas com sucesso!'}
                    `,
                    7000
                );
            }
        }

        /**
         * Envia push diretamente para uma lista de playerIds (sem usuário vinculado).
         * Usa a rota /api/admin/onesignal/enviar-massa
         */
        async enviarPushDiretoParaPlayerIds(playerIds, titulo, mensagem, dados = {}) {
            try {
                console.log(`📤 Enviando push direto para ${playerIds.length} playerIds...`);
                
                this.showToast(`📤 Enviando push para ${playerIds.length} dispositivo(s)...`, 'info');
                
                const token = localStorage.getItem('auth_token');
                const response = await fetch('/api/admin/onesignal/enviar-massa', {
                    method: 'POST',
                    headers: {
                        'Authorization': `Bearer ${token}`,
                        'Content-Type': 'application/json'
                    },
                    body: JSON.stringify({
                        playerIds,
                        titulo,
                        mensagem,
                        dados
                    })
                });
                
                const data = await response.json();
                
                if (data.success) {
                    this.showToast(
                        `✅ Push enviado para ${data.enviados} dispositivo(s)!${data.erros > 0 ? ` (${data.erros} erros)` : ''}`,
                        'success'
                    );
                    
                    if (typeof this.mostrarNotificacaoSistema === 'function') {
                        this.mostrarNotificacaoSistema(
                            'success',
                            '📢 Push Enviado',
                            `<strong>${data.enviados}</strong> dispositivo(s) notificado(s)!<br>
                            ${data.erros > 0 ? `⚠️ <strong>${data.erros}</strong> falhas` : ''}`,
                            6000
                        );
                    }
                } else {
                    throw new Error(data.error || 'Erro ao enviar');
                }
                
            } catch (error) {
                console.error('❌ Erro:', error);
                this.showToast('❌ ' + error.message, 'error');
            }
        }

        // ============================================================================
        // GERENCIAMENTO DE CURSOS E TURMAS (Admin e Super Admin)
        // ============================================================================

        // ============================================================================
        // GERENCIAMENTO DE EIXOS
        // ============================================================================

        async loadEixos() {
            const contentArea = document.getElementById('contentArea');
            
            try {
                const token = localStorage.getItem('auth_token');
                const response = await fetch('/api/admin/eixos', {
                    headers: { 'Authorization': `Bearer ${token}` }
                });
                
                const data = await response.json();
                this.eixos = data.success ? data.eixos : [];
                
                contentArea.innerHTML = this.renderizarEixos();
                
            } catch (error) {
                contentArea.innerHTML = `<p style="color: red;">Erro: ${error.message}</p>`;
            }
        }

        renderizarEixos() {
            return `
                <div class="eixos-container">
                    <div class="page-header">
                        <h1><i class="fas fa-sitemap"></i> Eixos Tecnológicos</h1>
                        <button class="btn-primary" onclick="admin.abrirModalEixo()">
                            <i class="fas fa-plus"></i> Novo Eixo
                        </button>
                    </div>

                    <div class="eixos-grid">
                        ${this.eixos.map(eixo => `
                            <div class="eixo-card" style="border-left: 4px solid ${eixo.cor};">
                                <div class="eixo-header">
                                    <div>
                                        <i class="fas ${eixo.icone}" style="color: ${eixo.cor};"></i>
                                        <h3>${eixo.label}</h3>
                                    </div>
                                    <div class="eixo-actions">
                                        <button onclick="admin.editarEixo('${eixo._id}')">
                                            <i class="fas fa-edit"></i>
                                        </button>
                                        <button onclick="admin.excluirEixo('${eixo._id}')">
                                            <i class="fas fa-trash"></i>
                                        </button>
                                    </div>
                                </div>
                                <p class="eixo-nome">${eixo.nome}</p>
                            </div>
                        `).join('')}
                    </div>
                </div>

                <style>
                    .eixos-container { padding: 24px; }
                    .page-header { display: flex; justify-content: space-between; margin-bottom: 20px; }
                    .eixos-grid {
                        display: grid;
                        grid-template-columns: repeat(auto-fill, minmax(300px, 1fr));
                        gap: 20px;
                    }
                    .eixo-card {
                        background: white;
                        border-radius: 12px;
                        padding: 20px;
                        box-shadow: 0 2px 8px rgba(0,0,0,0.1);
                    }
                    .eixo-header {
                        display: flex;
                        justify-content: space-between;
                        align-items: center;
                        margin-bottom: 10px;
                    }
                    .eixo-header div:first-child {
                        display: flex;
                        align-items: center;
                        gap: 10px;
                    }
                    .eixo-header i { font-size: 24px; }
                    .eixo-header h3 { margin: 0; font-size: 16px; }
                    .eixo-nome { color: #666; font-size: 12px; margin: 0; }
                    .eixo-actions button {
                        background: none;
                        border: none;
                        cursor: pointer;
                        padding: 5px;
                        color: #666;
                    }
                    .eixo-actions button:hover { color: #333; }
                </style>
            `;
        }

        abrirModalEixo(eixoId = null) {
            const eixo = eixoId ? this.eixos.find(e => e._id === eixoId) : null;
            
            const modalBody = document.getElementById('modalBody');
            modalBody.innerHTML = `
                <form id="eixoForm">
                    <div class="form-group">
                        <label>Nome (identificador)</label>
                        <input type="text" id="eixoNome" class="form-control" 
                            value="${eixo?.nome || ''}" 
                            placeholder="Ex: desenvolvimento" required>
                        <small>Usado internamente no sistema</small>
                    </div>
                    
                    <div class="form-group">
                        <label>Label (exibição)</label>
                        <input type="text" id="eixoLabel" class="form-control" 
                            value="${eixo?.label || ''}" 
                            placeholder="Ex: 💻 Desenvolvimento de Sistemas" required>
                    </div>
                    
                    <div class="form-row">
                        <div class="form-group">
                            <label>Cor</label>
                            <input type="color" id="eixoCor" class="form-control" 
                                value="${eixo?.cor || '#667eea'}">
                        </div>
                        
                        <div class="form-group">
                            <label>Ícone</label>
                            <select id="eixoIcone" class="form-control">
                                <option value="fa-graduation-cap" ${eixo?.icone === 'fa-graduation-cap' ? 'selected' : ''}>🎓 Graduação</option>
                                <option value="fa-code" ${eixo?.icone === 'fa-code' ? 'selected' : ''}>💻 Código</option>
                                <option value="fa-network-wired" ${eixo?.icone === 'fa-network-wired' ? 'selected' : ''}>🌐 Rede</option>
                                <option value="fa-utensils" ${eixo?.icone === 'fa-utensils' ? 'selected' : ''}>🍳 Gastronomia</option>
                                <option value="fa-chart-line" ${eixo?.icone === 'fa-chart-line' ? 'selected' : ''}>📊 Gestão</option>
                                <option value="fa-leaf" ${eixo?.icone === 'fa-leaf' ? 'selected' : ''}>🌱 Ambiente</option>
                            </select>
                        </div>
                    </div>
                    
                    <div class="form-group">
                        <label>Descrição</label>
                        <textarea id="eixoDescricao" class="form-control" rows="3">${eixo?.descricao || ''}</textarea>
                    </div>
                </form>
            `;
            
            document.getElementById('modalTitle').innerHTML = eixoId ? 
                '<i class="fas fa-edit"></i> Editar Eixo' : 
                '<i class="fas fa-plus"></i> Novo Eixo';
            
            this.configurarModal({ saveText: eixoId ? '💾 Salvar Alterações' : '➕ Criar Eixo', onSave: () => this.salvarEixo(eixoId) });
            this.openModal();
        }

        // ============ EDITAR EIXO ============
        async editarEixo(eixoId) {
            console.log('✏️ Editando eixo:', eixoId);
            
            const eixo = this.eixos.find(e => e._id === eixoId);
            if (!eixo) {
                this.showToast('❌ Eixo não encontrado', 'error');
                return;
            }
            
            this.abrirModalEixo(eixoId);
        }

        // ============ SALVAR EIXO ============
        async salvarEixo(eixoId = null) {
            try {
                const dados = {
                    nome: document.getElementById('eixoNome').value,
                    label: document.getElementById('eixoLabel').value,
                    cor: document.getElementById('eixoCor').value,
                    icone: document.getElementById('eixoIcone').value,
                    descricao: document.getElementById('eixoDescricao').value
                };
                
                const token = localStorage.getItem('auth_token');
                const url = eixoId ? `/api/admin/eixos/${eixoId}` : '/api/admin/eixos';
                const method = eixoId ? 'PUT' : 'POST';
                
                this.showToast('🔄 Salvando eixo...', 'info');
                
                const response = await fetch(url, {
                    method,
                    headers: {
                        'Authorization': `Bearer ${token}`,
                        'Content-Type': 'application/json'
                    },
                    body: JSON.stringify(dados)
                });
                
                const data = await response.json();
                
                if (data.success) {
                    this.showToast(eixoId ? '✅ Eixo atualizado!' : '✅ Eixo criado!', 'success');
                    this.closeModal();
                    await this.loadEixos(); // Recarregar lista
                } else {
                    throw new Error(data.error || 'Erro ao salvar eixo');
                }
                
            } catch (error) {
                console.error('❌ Erro ao salvar eixo:', error);
                this.showToast('❌ ' + error.message, 'error');
            }
        }

        // ============ EXCLUIR EIXO ============
        async excluirEixo(eixoId) {
            const eixo = this.eixos.find(e => e._id === eixoId);
            if (!eixo) return;
            
            const confirmar = await this.confirmar(
                '🗑️ Excluir Eixo',
                `Tem certeza que deseja excluir o eixo <strong>${eixo.label}</strong>?<br><br>
                Esta ação não pode ser desfeita e afetará os cursos vinculados.`
            );
            
            if (!confirmar) return;
            
            try {
                this.showToast('🔄 Excluindo eixo...', 'info');
                
                const token = localStorage.getItem('auth_token');
                const response = await fetch(`/api/admin/eixos/${eixoId}`, {
                    method: 'DELETE',
                    headers: { 'Authorization': `Bearer ${token}` }
                });
                
                const data = await response.json();
                
                if (data.success) {
                    this.showToast('✅ Eixo excluído!', 'success');
                    await this.loadEixos(); // Recarregar lista
                } else {
                    throw new Error(data.error || 'Erro ao excluir eixo');
                }
                
            } catch (error) {
                console.error('❌ Erro ao excluir eixo:', error);
                this.showToast('❌ ' + error.message, 'error');
            }
        }

        // ============================================================================
        // GERENCIAMENTO DE CURSOS
        // ============================================================================

        // ============ GERENCIAMENTO DE CURSOS ============
        async loadCursos() {
            const contentArea = document.getElementById('contentArea');
            
            try {
                const token = localStorage.getItem('auth_token');
                
                // Carregar eixos primeiro
                const eixosRes = await fetch('/api/admin/eixos', {
                    headers: { 'Authorization': `Bearer ${token}` }
                });
                const eixosData = await eixosRes.json();
                this.eixos = eixosData.success ? eixosData.eixos : [];
                
                // Carregar cursos
                const cursosRes = await fetch('/api/admin/cursos', {
                    headers: { 'Authorization': `Bearer ${token}` }
                });
                const cursosData = await cursosRes.json();
                this.cursos = cursosData.success ? cursosData.cursos : [];
                
                contentArea.innerHTML = this.renderizarCursos();
                
                console.log(`✅ ${this.cursos.length} cursos carregados do banco`);
                
            } catch (error) {
                console.error('❌ Erro ao carregar cursos:', error);
                contentArea.innerHTML = `
                    <div class="error-container">
                        <i class="fas fa-exclamation-triangle"></i>
                        <h3>Erro ao carregar cursos</h3>
                        <p>${error.message}</p>
                        <button class="btn-primary" onclick="admin.loadCursos()">
                            <i class="fas fa-sync-alt"></i> Tentar novamente
                        </button>
                    </div>
                `;
            }
        }

    // ============================================================================
    // 🎓 RENDERIZAR CURSOS (VERSÃO CORRIGIDA)
    // - Botão "Nova Turma" chama abrirModalTurmaCurricular()
    // - Botão ✏️ chama abrirModalTurmaCurricular(cursoId, turmaId)
    // - Botão 🗑️ chama excluirTurmaCurricular(cursoId, turmaId)
    // ============================================================================
    renderizarCursos() {
        if (!this.eixos || this.eixos.length === 0) {
            return `
                <div class="cursos-container">
                    <div class="page-header">
                        <h1><i class="fas fa-graduation-cap"></i> Cursos</h1>
                        <button class="btn-primary" onclick="admin.abrirModalCurso()">
                            <i class="fas fa-plus"></i> Novo Curso
                        </button>
                    </div>
                    <div class="empty-state">
                        <i class="fas fa-sitemap"></i>
                        <h3>Nenhum eixo cadastrado</h3>
                        <p>Cadastre um eixo primeiro</p>
                        <button class="btn-primary" onclick="admin.loadEixos()">
                            <i class="fas fa-sync-alt"></i> Carregar Eixos
                        </button>
                    </div>
                </div>
            `;
        }

        // Criar um mapa de eixos para acesso rápido por ID
        const eixosMap = {};
        this.eixos.forEach(eixo => {
            eixosMap[eixo._id] = eixo;
        });

        return `
            <div class="cursos-container">
                <div class="page-header">
                    <h1><i class="fas fa-graduation-cap"></i> Cursos</h1>
                    <button class="btn-primary" onclick="admin.abrirModalCurso()">
                        <i class="fas fa-plus"></i> Novo Curso
                    </button>
                </div>

                <div class="cursos-list">
                    ${this.cursos.map(curso => {
                        // ===== LÓGICA PARA ENCONTRAR O EIXO =====
                        let eixo = null;
                        
                        if (curso.eixoId && typeof curso.eixoId === 'object' && curso.eixoId._id) {
                            eixo = curso.eixoId;
                        } 
                        else if (curso.eixoId && eixosMap[curso.eixoId]) {
                            eixo = eixosMap[curso.eixoId];
                        }
                        else if (curso.eixoId) {
                            eixo = this.eixos.find(e => e._id === curso.eixoId);
                        }
                        
                        const icone = eixo?.icone || 'fa-graduation-cap';
                        const cor = eixo?.cor || '#667eea';
                        const eixoLabel = eixo?.label || 'Eixo não definido';
                        
                        return `
                            <div class="curso-card" style="border-left: 4px solid ${cor};">
                                <div class="curso-header">
                                    <div class="curso-title">
                                        <i class="fas ${icone}" style="color: ${cor};"></i>
                                        <h3>${curso.nome}</h3>
                                        <span class="eixo-badge" style="background: ${cor}20; color: ${cor}; border: 1px solid ${cor}40;">
                                            <i class="fas ${icone}"></i> ${eixoLabel}
                                        </span>
                                    </div>
                                    <div class="curso-actions">
                                        <button class="btn-icon" onclick="admin.editarCurso('${curso._id}')" title="Editar curso">
                                            <i class="fas fa-edit"></i>
                                        </button>
                                        <button class="btn-icon danger" onclick="admin.excluirCurso('${curso._id}')" title="Excluir curso">
                                            <i class="fas fa-trash"></i>
                                        </button>
                                    </div>
                                </div>
                                
                                <div class="turmas-section">
                                    <div class="turmas-header">
                                        <span class="turmas-title">
                                            <i class="fas fa-users"></i> Turmas (${curso.turmas?.length || 0})
                                        </span>
                                        <!-- 🔥 CORRIGIDO: chama abrirModalTurmaCurricular -->
                                        <button class="btn-add-turma" onclick="admin.abrirModalTurmaCurricular('${curso._id}')">
                                            <i class="fas fa-plus"></i> Nova Turma
                                        </button>
                                    </div>
                                    
                                    <div class="turmas-list">
                                        ${curso.turmas?.map(t => `
                                            <div class="turma-item ${t.ativa ? '' : 'inativa'}">
                                                <span class="turma-codigo">${t.codigo}</span>
                                                <span class="turma-ano">${t.ano}º ano</span>
                                                <span class="turma-vagas">${t.vagas} vagas</span>
                                                <span class="turma-status ${t.ativa ? 'ativa' : 'inativa'}">
                                                    ${t.ativa ? 'Ativa' : 'Inativa'}
                                                </span>
                                                <div class="turma-actions">
                                                    <!-- 🔥 CORRIGIDO: chama abrirModalTurmaCurricular com 2 args -->
                                                    <button class="btn-icon-small" 
                                                            onclick="admin.abrirModalTurmaCurricular('${curso._id}', '${t._id}')" 
                                                            title="Editar turma">
                                                        <i class="fas fa-edit"></i>
                                                    </button>
                                                    <!-- 🔥 CORRIGIDO: chama excluirTurmaCurricular -->
                                                    <button class="btn-icon-small danger" 
                                                            onclick="admin.excluirTurmaCurricular('${curso._id}', '${t._id}')" 
                                                            title="Excluir turma">
                                                        <i class="fas fa-trash"></i>
                                                    </button>
                                                </div>
                                            </div>
                                        `).join('') || '<p class="sem-turmas">Nenhuma turma cadastrada</p>'}
                                    </div>
                                </div>
                                
                                <div class="curso-footer">
                                    <span class="curso-data">
                                        <i class="fas fa-calendar-alt"></i> Criado em: ${new Date(curso.createdAt).toLocaleDateString('pt-BR')}
                                    </span>
                                    <span class="curso-status ${curso.ativo ? 'ativo' : 'inativo'}">
                                        ${curso.ativo ? 'Ativo' : 'Inativo'}
                                    </span>
                                </div>
                            </div>
                        `;
                    }).join('')}
                    
                    ${this.cursos.length === 0 ? `
                        <div class="empty-state">
                            <i class="fas fa-graduation-cap"></i>
                            <h3>Nenhum curso cadastrado</h3>
                            <p>Clique em "Novo Curso" para começar</p>
                        </div>
                    ` : ''}
                </div>
            </div>

            <style>
                .cursos-container { padding: 24px; max-width: 1200px; margin: 0 auto; }
                .page-header { display: flex; justify-content: space-between; align-items: center; margin-bottom: 30px; }
                .page-header h1 { margin: 0; font-size: 24px; color: #1f2937; display: flex; align-items: center; gap: 10px; }
                
                .cursos-list { display: flex; flex-direction: column; gap: 20px; }
                
                .curso-card {
                    background: white;
                    border-radius: 16px;
                    padding: 20px;
                    box-shadow: 0 2px 8px rgba(0,0,0,0.05);
                    border: 1px solid #e5e7eb;
                    transition: all 0.3s;
                }
                .curso-card:hover { box-shadow: 0 4px 12px rgba(0,0,0,0.1); }
                
                .curso-header {
                    display: flex;
                    justify-content: space-between;
                    align-items: center;
                    margin-bottom: 20px;
                    padding-bottom: 15px;
                    border-bottom: 1px solid #e5e7eb;
                }
                
                .curso-title {
                    display: flex;
                    align-items: center;
                    gap: 12px;
                    flex-wrap: wrap;
                }
                
                .curso-title i { font-size: 24px; }
                .curso-title h3 { margin: 0; font-size: 18px; color: #1f2937; }
                
                .eixo-badge {
                    padding: 4px 12px;
                    border-radius: 30px;
                    font-size: 12px;
                    display: flex;
                    align-items: center;
                    gap: 5px;
                }
                
                .curso-actions { display: flex; gap: 8px; }
                
                .turmas-section {
                    background: #f9fafb;
                    border-radius: 12px;
                    padding: 15px;
                    margin-bottom: 15px;
                }
                
                .turmas-header {
                    display: flex;
                    justify-content: space-between;
                    align-items: center;
                    margin-bottom: 15px;
                }
                
                .turmas-title {
                    font-size: 14px;
                    font-weight: 600;
                    color: #4b5563;
                    display: flex;
                    align-items: center;
                    gap: 8px;
                }
                
                .btn-add-turma {
                    background: #10b981;
                    color: white;
                    border: none;
                    padding: 6px 12px;
                    border-radius: 6px;
                    font-size: 12px;
                    cursor: pointer;
                    display: flex;
                    align-items: center;
                    gap: 5px;
                }
                .btn-add-turma:hover { background: #059669; }
                
                .turmas-list {
                    display: flex;
                    flex-direction: column;
                    gap: 8px;
                }
                
                .turma-item {
                    background: white;
                    border-radius: 8px;
                    padding: 12px;
                    display: flex;
                    align-items: center;
                    gap: 15px;
                    border: 1px solid #e5e7eb;
                }
                .turma-item.inativa { opacity: 0.7; background: #f3f4f6; }
                
                .turma-codigo {
                    font-weight: 600;
                    color: #1f2937;
                    min-width: 80px;
                }
                
                .turma-ano {
                    background: #667eea;
                    color: white;
                    padding: 2px 8px;
                    border-radius: 20px;
                    font-size: 11px;
                }
                
                .turma-vagas {
                    color: #6b7280;
                    font-size: 13px;
                }
                
                .turma-status {
                    padding: 2px 8px;
                    border-radius: 20px;
                    font-size: 11px;
                    font-weight: 500;
                }
                .turma-status.ativa { background: #d1fae5; color: #065f46; }
                .turma-status.inativa { background: #fee2e2; color: #991b1b; }
                
                .turma-actions {
                    margin-left: auto;
                    display: flex;
                    gap: 5px;
                }
                
                .btn-icon-small {
                    width: 28px;
                    height: 28px;
                    border: none;
                    background: transparent;
                    color: #6b7280;
                    cursor: pointer;
                    border-radius: 4px;
                }
                .btn-icon-small:hover { background: #f3f4f6; }
                .btn-icon-small.danger:hover { color: #dc3545; }
                
                .sem-turmas {
                    text-align: center;
                    color: #9ca3af;
                    padding: 20px;
                    margin: 0;
                }
                
                .curso-footer {
                    display: flex;
                    justify-content: space-between;
                    align-items: center;
                    font-size: 12px;
                    color: #6b7280;
                }
                
                .curso-data i { margin-right: 5px; }
                
                .curso-status {
                    padding: 4px 12px;
                    border-radius: 30px;
                }
                .curso-status.ativo { background: #d1fae5; color: #065f46; }
                .curso-status.inativo { background: #fee2e2; color: #991b1b; }
                
                .empty-state {
                    text-align: center;
                    padding: 60px;
                    background: white;
                    border-radius: 16px;
                }
                .empty-state i { font-size: 64px; color: #d1d5db; margin-bottom: 15px; }
                .empty-state h3 { color: #374151; margin-bottom: 10px; }
                .empty-state p { color: #6b7280; margin-bottom: 20px; }
                
                .btn-primary {
                    background: linear-gradient(135deg, #667eea, #764ba2);
                    color: white;
                    border: none;
                    padding: 10px 20px;
                    border-radius: 8px;
                    cursor: pointer;
                    font-size: 14px;
                    font-weight: 600;
                    display: flex;
                    align-items: center;
                    gap: 8px;
                }
                .btn-primary:hover { transform: translateY(-2px); box-shadow: 0 4px 12px rgba(102,126,234,0.3); }
                
                .btn-icon {
                    width: 32px; height: 32px;
                    border: none;
                    border-radius: 6px;
                    background: transparent;
                    color: #6c757d;
                    cursor: pointer;
                    display: inline-flex;
                    align-items: center;
                    justify-content: center;
                    transition: all 0.2s;
                }
                .btn-icon:hover { background: #e9ecef; color: #667eea; }
                .btn-icon.danger:hover { color: #dc3545; }
            </style>
        `;
    }

        // ============ EDITAR CURSO ============
        async editarCurso(cursoId) {
            console.log('✏️ Editando curso:', cursoId);
            
            const curso = this.cursos.find(c => c._id === cursoId);
            if (!curso) {
                this.showToast('❌ Curso não encontrado', 'error');
                return;
            }
            
            this.abrirModalCurso(cursoId);
        }



        // ============ EDITAR TURMA (SIMPLIFICADA) ============
        async editarTurma(turmaId, cursoId = null) {
            console.log('✏️ Editando turma - ID:', turmaId, 'Curso ID:', cursoId);
            
            if (!turmaId) {
                this.showToast('❌ ID da turma não fornecido', 'error');
                return;
            }
            
            // Chama a função unificada, que detecta automaticamente o menu
            this.abrirModalTurma(cursoId, turmaId);
        }

        // ============ ABRIR MODAL CURSO ============
        abrirModalCurso(cursoId = null) {
            const curso = cursoId ? this.cursos.find(c => c._id === cursoId) : null;
            
            const modalBody = document.getElementById('modalBody');
            modalBody.innerHTML = `
                <form id="cursoForm" onsubmit="event.preventDefault(); admin.salvarCurso('${cursoId || ''}')">
                    <div class="form-group">
                        <label>Nome do Curso</label>
                        <input type="text" id="cursoNome" class="form-control" 
                            value="${curso?.nome || ''}" 
                            placeholder="Ex: TÉCNICO EM DESENVOLVIMENTO DE SISTEMAS" required>
                    </div>
                    
                    <div class="form-group">
                        <label>Eixo</label>
                        <select id="cursoEixoId" class="form-control" required>
                            <option value="">Selecione um eixo...</option>
                            ${this.eixos.map(e => `
                                <option value="${e._id}" 
                                    ${curso?.eixoId?._id === e._id || curso?.eixoId === e._id ? 'selected' : ''}
                                    style="border-left: 3px solid ${e.cor};">
                                    <i class="fas ${e.icone}"></i> ${e.label}
                                </option>
                            `).join('')}
                        </select>
                    </div>
                    
                    ${curso ? `
                    <div style="background: #f8fafc; border-radius: 10px; padding: 15px; margin-top: 15px;">
                        <div style="display: flex; align-items: center; gap: 10px;">
                            <input type="checkbox" id="cursoAtivo" ${curso.ativo !== false ? 'checked' : ''}>
                            <label for="cursoAtivo" style="font-weight: 600; cursor: pointer;">Curso Ativo</label>
                        </div>
                        <p style="margin: 5px 0 0; font-size: 12px; color: #6b7280;">
                            <i class="fas fa-info-circle"></i> 
                            Se inativado, o curso não aparecerá em novas matrículas
                        </p>
                    </div>
                    ` : ''}
                </form>
            `;
            
            document.getElementById('modalTitle').innerHTML = cursoId ? 
                '<i class="fas fa-edit"></i> Editar Curso' : 
                '<i class="fas fa-plus"></i> Novo Curso';
            
            this.configurarModal({ saveText: cursoId ? '💾 Salvar Alterações' : '➕ Criar Curso', onSave: () => this.salvarCurso(cursoId) });
            
            this.openModal();
        }

        // ============================================================================
        // 📚 ABRIR MODAL DE TURMA CURRICULAR (série/código/vagas do CURSO)
        // NÃO é a mesma coisa que "Turma" (que tem disciplina/professor/alunos)
        // ============================================================================
        async abrirModalTurmaCurricular(cursoId, turmaId = null) {
            console.log('📚 abrirModalTurmaCurricular:', { cursoId, turmaId });
            
            if (!cursoId) {
                this.showToast('❌ ID do curso não fornecido', 'error');
                return;
            }
            
            // 🔥 Buscar dados do curso (para pegar as turmas cadastradas)
            let curso = null;
            let turma = null;
            
            try {
                const token = localStorage.getItem('auth_token');
                const response = await fetch(`/api/admin/cursos`, {
                    headers: { 'Authorization': `Bearer ${token}` }
                });
                const data = await response.json();
                
                if (data.success && data.cursos) {
                    curso = data.cursos.find(c => 
                        c._id?.toString() === cursoId.toString() || 
                        c.id?.toString() === cursoId.toString()
                    );
                    
                    if (curso && turmaId && curso.turmas) {
                        turma = curso.turmas.find(t => 
                            t._id?.toString() === turmaId.toString() || 
                            t.id?.toString() === turmaId.toString()
                        );
                    }
                }
            } catch (error) {
                console.error('❌ Erro ao buscar curso:', error);
                this.showToast('❌ Erro ao carregar dados do curso', 'error');
                return;
            }
            
            if (!curso) {
                this.showToast('❌ Curso não encontrado', 'error');
                return;
            }
            
            if (turmaId && !turma) {
                this.showToast('❌ Turma curricular não encontrada', 'error');
                return;
            }
            
            const modoEdicao = turmaId !== null;
            const modalBody = document.getElementById('modalBody');
            
            modalBody.innerHTML = `
                <form id="turmaCurricularForm" onsubmit="event.preventDefault(); admin.salvarTurmaCurricular('${cursoId}', '${turmaId || ''}')">
                    <!-- HEADER -->
                    <div style="background: linear-gradient(135deg, #3b82f6, #2563eb); margin: -20px -20px 20px -20px; padding: 25px 30px; border-radius: 12px 12px 0 0; color: white;">
                        <div style="display: flex; align-items: center; gap: 15px;">
                            <div style="width: 50px; height: 50px; background: rgba(255,255,255,0.2); border-radius: 12px; display: flex; align-items: center; justify-content: center; font-size: 24px;">
                                <i class="fas fa-layer-group"></i>
                            </div>
                            <div>
                                <h2 style="margin: 0; font-size: 1.5rem; font-weight: 600;">
                                    ${modoEdicao ? '✏️ Editar Turma Curricular' : '➕ Nova Turma Curricular'}
                                </h2>
                                <p style="margin: 5px 0 0; opacity: 0.9; font-size: 0.9rem;">
                                    <i class="fas fa-graduation-cap"></i>
                                    Curso: <strong>${curso.nome}</strong>
                                </p>
                            </div>
                        </div>
                    </div>

                    <!-- Info explicativa -->
                    <div style="background: #eff6ff; border-left: 4px solid #3b82f6; padding: 12px 15px; border-radius: 8px; margin: 0 20px 20px 20px; font-size: 13px; color: #1e40af;">
                        <i class="fas fa-info-circle"></i>
                        <strong>O que é uma Turma Curricular?</strong>
                        É a <strong>série/código do curso</strong> (ex: 101, 201, 301). Ela define o ano (1º, 2º ou 3º) e o número de vagas. Depois, nas "Turmas" do sistema, você vincula professores e alunos a essas séries.
                    </div>

                    <div style="padding: 10px 20px 20px 20px;">
                        <div style="background: #f8fafc; border-radius: 12px; padding: 20px; margin-bottom: 20px; border: 1px solid #e2e8f0;">
                            
                            <!-- Código -->
                            <div class="form-group" style="margin-bottom: 20px;">
                                <label style="display: block; font-weight: 600; color: #334155; margin-bottom: 8px;">
                                    <i class="fas fa-hashtag" style="color: #3b82f6;"></i>
                                    Código da Turma <span style="color: #ef4444;">*</span>
                                </label>
                                <input type="text" id="turmaCurricularCodigo" class="form-control" 
                                    value="${turma?.codigo || ''}" 
                                    placeholder="Ex: 101, 201, 301"
                                    style="width: 100%; padding: 12px 16px; border: 2px solid #e2e8f0; border-radius: 10px; font-size: 14px; box-sizing: border-box; text-transform: uppercase;"
                                    maxlength="10"
                                    required>
                                <small style="color: #6b7280; font-size: 12px;">Use números e letras. Ex: 101 = 1º ano</small>
                            </div>

                            <!-- Ano -->
                            <div class="form-group" style="margin-bottom: 20px;">
                                <label style="display: block; font-weight: 600; color: #334155; margin-bottom: 8px;">
                                    <i class="fas fa-calendar-alt" style="color: #3b82f6;"></i>
                                    Ano <span style="color: #ef4444;">*</span>
                                </label>
                                <select id="turmaCurricularAno" 
                                    style="width: 100%; padding: 12px 16px; border: 2px solid #e2e8f0; border-radius: 10px; font-size: 14px; background: white; box-sizing: border-box;"
                                    required>
                                    <option value="">Selecione o ano...</option>
                                    <option value="1" ${turma?.ano == 1 ? 'selected' : ''}>1º ano</option>
                                    <option value="2" ${turma?.ano == 2 ? 'selected' : ''}>2º ano</option>
                                    <option value="3" ${turma?.ano == 3 ? 'selected' : ''}>3º ano</option>
                                </select>
                            </div>

                            <!-- Vagas -->
                            <div class="form-group" style="margin-bottom: 20px;">
                                <label style="display: block; font-weight: 600; color: #334155; margin-bottom: 8px;">
                                    <i class="fas fa-users" style="color: #3b82f6;"></i>
                                    Número de Vagas <span style="color: #ef4444;">*</span>
                                </label>
                                <input type="number" id="turmaCurricularVagas" class="form-control" 
                                    value="${turma?.vagas || 40}" 
                                    placeholder="Ex: 40"
                                    min="1"
                                    max="200"
                                    style="width: 100%; padding: 12px 16px; border: 2px solid #e2e8f0; border-radius: 10px; font-size: 14px; box-sizing: border-box;"
                                    required>
                                <small style="color: #6b7280; font-size: 12px;">Quantas vagas esta turma oferece</small>
                            </div>

                            <!-- Status -->
                            <div style="background: #f8fafc; border-radius: 12px; padding: 15px; border: 1px solid #e2e8f0;">
                                <div style="display: flex; align-items: center; gap: 12px;">
                                    <input type="checkbox" id="turmaCurricularAtiva" ${turma?.ativa !== false ? 'checked' : ''} 
                                        style="width: 18px; height: 18px; cursor: pointer;">
                                    <label for="turmaCurricularAtiva" style="font-weight: 600; cursor: pointer; color: #1e293b;">
                                        Turma Ativa
                                    </label>
                                </div>
                                <small style="color: #6b7280; font-size: 12px; display: block; margin-top: 5px; margin-left: 30px;">
                                    Desative para impedir novas matrículas nesta turma
                                </small>
                            </div>
                        </div>
                    </div>
                </form>
            `;
            
            // 🔥 CONFIGURAR MODAL
            this.configurarModal({
                title: modoEdicao 
                    ? '<i class="fas fa-edit"></i> Editar Turma Curricular' 
                    : '<i class="fas fa-plus-circle"></i> Nova Turma Curricular',
                saveText: modoEdicao 
                    ? '💾 Salvar Alterações' 
                    : '➕ Adicionar Turma',
                onSave: () => this.salvarTurmaCurricular(cursoId, turmaId)
            });
            
            this.openModal();
            
            setTimeout(() => {
                document.getElementById('turmaCurricularCodigo')?.focus();
            }, 150);
        }

        // ============================================================================
        // 💾 SALVAR TURMA CURRICULAR (criar ou editar)
        // ============================================================================
        async salvarTurmaCurricular(cursoId, turmaId = null) {
            console.log('💾 Salvando turma curricular:', { cursoId, turmaId });
            
            try {
                const codigo = document.getElementById('turmaCurricularCodigo')?.value?.trim()?.toUpperCase();
                const ano = document.getElementById('turmaCurricularAno')?.value;
                const vagas = parseInt(document.getElementById('turmaCurricularVagas')?.value) || 40;
                const ativa = document.getElementById('turmaCurricularAtiva')?.checked !== false;
                
                // Validações
                if (!codigo) {
                    this.showToast('❌ Código da turma é obrigatório', 'error');
                    return;
                }
                if (!ano) {
                    this.showToast('❌ Ano é obrigatório', 'error');
                    return;
                }
                if (vagas < 1) {
                    this.showToast('❌ Número de vagas deve ser maior que 0', 'error');
                    return;
                }
                
                const dados = {
                    codigo,
                    ano: parseInt(ano),
                    vagas,
                    ativa
                };
                
                const token = localStorage.getItem('auth_token');
                const url = turmaId 
                    ? `/api/admin/cursos/${cursoId}/turmas/${turmaId}`
                    : `/api/admin/cursos/${cursoId}/turmas`;
                const method = turmaId ? 'PUT' : 'POST';
                
                console.log('📤 Enviando:', method, url, dados);
                
                this.showToast(turmaId ? '💾 Atualizando...' : '💾 Adicionando...', 'info');
                
                const response = await fetch(url, {
                    method,
                    headers: {
                        'Content-Type': 'application/json',
                        'Authorization': `Bearer ${token}`
                    },
                    body: JSON.stringify(dados)
                });
                
                const data = await response.json();
                console.log('📥 Resposta:', data);
                
                if (data.success) {
                    this.showToast(
                        turmaId ? '✅ Turma curricular atualizada!' : '✅ Turma curricular adicionada!',
                        'success'
                    );
                    this.closeModal();
                    await this.loadCursos();
                } else {
                    throw new Error(data.error || 'Erro ao salvar');
                }
                
            } catch (error) {
                console.error('❌ Erro:', error);
                this.showToast('❌ ' + error.message, 'error');
            }
        }

        // ============================================================================
        // 🗑️ EXCLUIR TURMA CURRICULAR
        // ============================================================================
        async excluirTurmaCurricular(cursoId, turmaId) {
            console.log('🗑️ Excluindo turma curricular:', { cursoId, turmaId });
            
            if (!turmaId) {
                this.showToast('❌ ID da turma não fornecido', 'error');
                return;
            }
            
            // Buscar nome/código da turma para a confirmação
            let codigoTurma = turmaId;
            try {
                const token = localStorage.getItem('auth_token');
                const response = await fetch(`/api/admin/cursos`, {
                    headers: { 'Authorization': `Bearer ${token}` }
                });
                const data = await response.json();
                if (data.success && data.cursos) {
                    const curso = data.cursos.find(c => c._id?.toString() === cursoId.toString());
                    if (curso && curso.turmas) {
                        const turma = curso.turmas.find(t => t._id?.toString() === turmaId.toString());
                        if (turma) codigoTurma = turma.codigo || turmaId;
                    }
                }
            } catch (e) {
                console.warn('Não foi possível buscar o código da turma');
            }
            
            const confirmar = await this.confirmar(
                '🗑️ Excluir Turma Curricular',
                `Tem certeza que deseja excluir a turma <strong>${codigoTurma}</strong> do curso?<br><br>
                <span style="color: #dc3545;">⚠️ Esta ação não pode ser desfeita!</span>`
            );
            
            if (!confirmar) return;
            
            try {
                this.showToast('🗑️ Excluindo...', 'info');
                
                const token = localStorage.getItem('auth_token');
                const response = await fetch(`/api/admin/cursos/${cursoId}/turmas/${turmaId}`, {
                    method: 'DELETE',
                    headers: { 'Authorization': `Bearer ${token}` }
                });
                
                const data = await response.json();
                
                if (data.success) {
                    this.showToast('✅ Turma curricular excluída!', 'success');
                    await this.loadCursos();
                } else {
                    throw new Error(data.error || 'Erro ao excluir');
                }
            } catch (error) {
                console.error('❌ Erro:', error);
                this.showToast('❌ ' + error.message, 'error');
            }
        }

        /**
         * Editar turma de um curso (botão ✏️ no card do curso)
         * Chamado por: onclick="admin.editarTurmaCurricular('cursoId', 'turmaId')"
         */
        async editarTurmaCurricular(cursoId, turmaId) {
            console.log('✏️ editarTurmaCurricular:', { cursoId, turmaId });
            
            if (!turmaId) {
                this.showToast('❌ ID da turma não fornecido', 'error');
                return;
            }
            
            // Abre o modal de turma com cursoId E turmaId
            return this.abrirModalTurma(cursoId, turmaId);
        }

        /**
         * Excluir turma de um curso (botão 🗑️ no card do curso)
         * Chamado por: onclick="admin.excluirTurmaCurricular('cursoId', 'turmaId')"
         */
        async excluirTurmaCurricular(cursoId, turmaId) {
            console.log('🗑️ excluirTurmaCurricular:', { cursoId, turmaId });
            
            if (!turmaId) {
                this.showToast('❌ ID da turma não fornecido', 'error');
                return;
            }
            
            // Buscar a turma para mostrar o nome na confirmação
            let nomeTurma = turmaId;
            try {
                const token = localStorage.getItem('auth_token');
                const response = await fetch(`/api/admin/cursos/${cursoId}`, {
                    headers: { 'Authorization': `Bearer ${token}` }
                });
                const data = await response.json();
                if (data.success && data.curso && data.curso.turmas) {
                    const turma = data.curso.turmas.find(t => 
                        (t._id && t._id.toString() === turmaId.toString()) ||
                        (t.id && t.id.toString() === turmaId.toString())
                    );
                    if (turma) nomeTurma = turma.codigo || turma.nome || turmaId;
                }
            } catch (e) {
                console.warn('⚠️ Não foi possível buscar nome da turma:', e.message);
            }
            
            const confirmar = await this.confirmar(
                '🗑️ Excluir Turma do Curso',
                `Tem certeza que deseja excluir a turma <strong>${nomeTurma}</strong> deste curso?<br><br>
                <span style="color: #dc3545;">⚠️ Esta ação não pode ser desfeita!</span>`
            );
            
            if (!confirmar) return;
            
            try {
                this.showToast('🗑️ Excluindo turma...', 'info');
                
                const token = localStorage.getItem('auth_token');
                const response = await fetch(`/api/admin/cursos/${cursoId}/turmas/${turmaId}`, {
                    method: 'DELETE',
                    headers: { 'Authorization': `Bearer ${token}` }
                });
                
                const data = await response.json();
                
                if (data.success) {
                    this.showToast('✅ Turma excluída com sucesso!', 'success');
                    await this.loadCursos();
                } else {
                    throw new Error(data.error || 'Erro ao excluir turma');
                }
            } catch (error) {
                console.error('❌ Erro ao excluir turma:', error);
                this.showToast('❌ ' + error.message, 'error');
            }
        }

        // ============ SALVAR CURSO ============
        async salvarCurso(cursoId = null) {
            try {
                const dados = {
                    nome: document.getElementById('cursoNome').value,
                    eixoId: document.getElementById('cursoEixoId').value
                };
                
                // Validação
                if (!dados.nome || !dados.eixoId) {
                    this.showToast('❌ Nome do curso e eixo são obrigatórios', 'error');
                    return;
                }
                
                this.showToast('🔄 Salvando curso...', 'info');
                
                const token = localStorage.getItem('auth_token');
                const url = cursoId ? `/api/admin/cursos/${cursoId}` : '/api/admin/cursos';
                const method = cursoId ? 'PUT' : 'POST';
                
                console.log(`📤 Enviando para ${method} ${url}:`, dados);
                
                const response = await fetch(url, {
                    method,
                    headers: {
                        'Authorization': `Bearer ${token}`,
                        'Content-Type': 'application/json'
                    },
                    body: JSON.stringify(dados)
                });
                
                const data = await response.json();
                
                if (data.success) {
                    this.showToast(cursoId ? '✅ Curso atualizado!' : '✅ Curso criado!', 'success');
                    this.closeModal();
                    await this.loadCursos(); // Recarregar lista
                } else {
                    throw new Error(data.error || 'Erro ao salvar curso');
                }
                
            } catch (error) {
                console.error('❌ Erro:', error);
                this.showToast('❌ ' + error.message, 'error');
            }
        }
        async excluirCurso(cursoId) {
            const confirmar = await this.confirmar(
                '🗑️ Excluir Curso',
                'Tem certeza? Todas as turmas serão removidas.'
            );
            
            if (!confirmar) return;
            
            try {
                const token = localStorage.getItem('auth_token');
                const response = await fetch(`/api/admin/cursos/${cursoId}`, {
                    method: 'DELETE',
                    headers: { 'Authorization': `Bearer ${token}` }
                });
                
                const data = await response.json();
                
                if (data.success) {
                    this.showToast('✅ Curso excluído!', 'success');
                    await this.loadCursos();
                } else {
                    throw new Error(data.error);
                }
            } catch (error) {
                this.showToast('❌ ' + error.message, 'error');
            }
        }


    // Helper: escapa HTML
    escapeHtmlAdmin(str) {
        if (str === null || str === undefined) return '';
        return String(str)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    }

    // ============ UTILITÁRIOS ============

    async confirmar(titulo, mensagem) {
        return new Promise((resolve) => {
            document.getElementById('confirmMessage').innerHTML = mensagem;
            document.getElementById('confirmModal').style.display = 'flex';
            
            document.getElementById('confirmBtn').onclick = () => {
                document.getElementById('confirmModal').style.display = 'none';
                resolve(true);
            };
            
            document.querySelectorAll('#confirmModal .modal-close, #confirmModal .btn-cancel').forEach(btn => {
                btn.onclick = () => {
                    document.getElementById('confirmModal').style.display = 'none';
                    resolve(false);
                };
            });
        });
    }

    showToast(mensagem, tipo = 'info', duracao = 3000) {
        const container = document.getElementById('toastContainer');
        if (!container) {
            alert(mensagem);
            return;
        }

        const toast = document.createElement('div');
        toast.className = `toast toast-${tipo}`;
        
        const icones = {
            success: 'fa-check-circle',
            error: 'fa-exclamation-circle',
            info: 'fa-info-circle',
            warning: 'fa-exclamation-triangle'
        };
        
        toast.innerHTML = `
            <i class="fas ${icones[tipo] || 'fa-info-circle'}"></i>
            <span>${mensagem}</span>
        `;
        
        // 🔥 Estilo aprimorado
        toast.style.cssText = `
            position: fixed;
            bottom: 30px;
            right: 30px;
            background: ${tipo === 'success' ? 'linear-gradient(135deg, #10b981, #059669)' : 
                        tipo === 'error' ? 'linear-gradient(135deg, #ef4444, #dc2626)' : 
                        tipo === 'warning' ? 'linear-gradient(135deg, #f59e0b, #d97706)' : 
                        'linear-gradient(135deg, #3b82f6, #2563eb)'};
            color: white;
            padding: 16px 24px;
            border-radius: 12px;
            box-shadow: 0 10px 30px rgba(0,0,0,0.2);
            display: flex;
            align-items: center;
            gap: 12px;
            z-index: 99999;
            font-size: 14px;
            font-weight: 500;
            max-width: 450px;
            animation: toastSlideIn 0.4s cubic-bezier(0.4, 0, 0.2, 1);
            pointer-events: none;
        `;
        
        toast.querySelector('i').style.fontSize = '20px';
        
        // Adicionar animação CSS se ainda não existir
        if (!document.getElementById('toastAnimations')) {
            const style = document.createElement('style');
            style.id = 'toastAnimations';
            style.textContent = `
                @keyframes toastSlideIn {
                    from { 
                        transform: translateX(500px) scale(0.8); 
                        opacity: 0; 
                    }
                    to { 
                        transform: translateX(0) scale(1); 
                        opacity: 1; 
                    }
                }
                @keyframes toastSlideOut {
                    from { 
                        transform: translateX(0) scale(1); 
                        opacity: 1; 
                    }
                    to { 
                        transform: translateX(500px) scale(0.8); 
                        opacity: 0; 
                    }
                }
            `;
            document.head.appendChild(style);
        }
        
        container.appendChild(toast);
        
        setTimeout(() => {
            toast.style.animation = 'toastSlideOut 0.3s cubic-bezier(0.4, 0, 0.2, 1)';
            setTimeout(() => toast.remove(), 300);
        }, duracao);
    }

    // ============================================================
    // 🔥 HELPER CENTRAL: CONFIGURA TÍTULO, BOTÃO E AÇÃO DO MODAL
    // Deve ser chamado SEMPRE antes de openModal()
    // ============================================================
    configurarModal({ title, saveText, onSave, hideSave, wide }) {
        const modalTitle = document.getElementById('modalTitle');
        const modalSaveBtn = document.getElementById('modalSaveBtn');
        const modalContent = document.querySelector('#modal .modal-content');
        
        // Título
        if (modalTitle && title !== undefined) {
            modalTitle.innerHTML = title;
        }
        
        // Botão Salvar (SEMPRE resetar antes)
        if (modalSaveBtn) {
            // Reset total
            modalSaveBtn.onclick = null;
            modalSaveBtn.textContent = saveText || 'Salvar';
            modalSaveBtn.disabled = false;
            modalSaveBtn.className = 'btn-primary';
            
            // Visibilidade
            if (hideSave) {
                modalSaveBtn.style.display = 'none';
            } else {
                modalSaveBtn.style.display = 'inline-block';
                
                // Só define onclick APÓS resetar
                if (onSave && typeof onSave === 'function') {
                    modalSaveBtn.onclick = onSave;
                }
            }
        }
        
        // Largura do modal
        if (modalContent) {
            modalContent.classList.remove('modal-content-wide');
            if (wide) {
                modalContent.classList.add('modal-content-wide');
            }
        }
    }

    // ============================================================
    // 🔥 OPEN MODAL (versão simplificada - use configurarModal antes)
    // ============================================================
    openModal() {
        console.log('📂 Abrindo modal');
        const modal = document.getElementById('modal');
        if (modal) {
            modal.style.display = 'flex';
        }
    }

    // ============================================================
    // 🔥 CLOSE MODAL (reset completo do estado)
    // ============================================================
    closeModal() {
        console.log('🔚 Fechando modal');
        
        const modal = document.getElementById('modal');
        if (modal) {
            modal.style.display = 'none';
        }
        
        // Reset total do botão salvar
        const modalSaveBtn = document.getElementById('modalSaveBtn');
        if (modalSaveBtn) {
            modalSaveBtn.onclick = null;
            modalSaveBtn.textContent = 'Salvar';
            modalSaveBtn.style.display = 'inline-block';
            modalSaveBtn.disabled = false;
            modalSaveBtn.className = 'btn-primary';
        }
        
        // Reset do título
        const modalTitle = document.getElementById('modalTitle');
        if (modalTitle) {
            modalTitle.innerHTML = '';
        }
        
        // Reset do body
        const modalBody = document.getElementById('modalBody');
        if (modalBody) {
            modalBody.innerHTML = '';
        }
        
        // Remover classe wide
        const modalContent = document.querySelector('#modal .modal-content');
        if (modalContent) {
            modalContent.classList.remove('modal-content-wide');
        }
    }


    closeConfirmModal() {
        document.getElementById('confirmModal').style.display = 'none';
    }

    logout() {
        localStorage.removeItem('auth_token');
        localStorage.removeItem('user_data');
        window.location.href = 'login.html';
    }

    abrirModalQuestao() {
        this.showToast('Funcionalidade em desenvolvimento', 'info');
    }

    abrirModalMatricula(matriculaExistente = null) {
        const isEdit = !!matriculaExistente;
        let matriculaData = null;
        
        if (isEdit) {
            matriculaData = this.matriculas.find(m => m.matricula === matriculaExistente);
        }
        
        const modalBody = document.getElementById('modalBody');
        modalBody.innerHTML = `
            <form id="matriculaForm">
                <div class="form-group">
                    <label>Matrícula (6 dígitos)</label>
                    <input type="text" id="matriculaInput" class="form-control" 
                        value="${matriculaData?.matricula || ''}" 
                        maxlength="6" pattern="\\d{6}" 
                        placeholder="Ex: 123456" ${isEdit ? 'readonly' : ''} required>
                    <small style="color: #6c757d;">Apenas números, 6 dígitos</small>
                </div>
                
                <div class="form-group">
                    <label>Nome do Professor</label>
                    <input type="text" id="nomeMatriculaInput" class="form-control" 
                        value="${matriculaData?.nome || ''}" 
                        placeholder="Ex: JOÃO DA SILVA" required>
                </div>
                
                <div class="info-card" style="margin-top: 10px;">
                    <i class="fas fa-info-circle"></i>
                    <div>
                        <strong>Importante:</strong> Esta matrícula será usada no cadastro de professores.
                        O nome deve corresponder ao documento oficial.
                    </div>
                </div>
            </form>
        `;
        
        document.getElementById('modalTitle').innerHTML = isEdit ? 
            '<i class="fas fa-edit"></i> Editar Matrícula' : 
            '<i class="fas fa-plus"></i> Nova Matrícula';
        
        this.configurarModal({ saveText: isEdit ? '💾 Salvar Alterações' : '➕ Criar Matrícula', onSave: () => this.salvarMatricula(isEdit ? matriculaExistente : null) });
        
        this.openModal();
    }

    // Adicione este método em AdminPanel (antes do último } da classe)
    mostrarNotificacaoSistema(tipo, titulo, mensagem, duracao = 5000) {
        const toast = document.createElement('div');
        toast.style.cssText = `
            position: fixed;
            top: 20px;
            right: 20px;
            padding: 15px 20px;
            border-radius: 12px;
            background: ${tipo === 'success' ? '#10b981' : tipo === 'warning' ? '#f59e0b' : tipo === 'error' ? '#ef4444' : '#3b82f6'};
            color: white;
            box-shadow: 0 4px 12px rgba(0,0,0,0.15);
            z-index: 9999;
            display: flex;
            align-items: center;
            gap: 12px;
            max-width: 400px;
            animation: slideIn 0.3s ease;
        `;
        
        toast.innerHTML = `
            <div style="background: rgba(255,255,255,0.2); width: 40px; height: 40px; border-radius: 50%; display: flex; align-items: center; justify-content: center; font-size: 20px;">
                ${tipo === 'success' ? '✅' : tipo === 'warning' ? '⚠️' : tipo === 'error' ? '❌' : 'ℹ️'}
            </div>
            <div style="flex: 1;">
                <strong style="display: block; margin-bottom: 3px;">${titulo}</strong>
                <p style="margin: 0; font-size: 13px; opacity: 0.9;">${mensagem}</p>
            </div>
            <button onclick="this.parentElement.remove()" style="background: none; border: none; color: white; font-size: 18px; cursor: pointer; opacity: 0.7;">&times;</button>
        `;
        
        document.body.appendChild(toast);
        
        setTimeout(() => {
            if (toast.parentNode) {
                toast.style.animation = 'slideOut 0.3s ease';
                setTimeout(() => toast.remove(), 300);
            }
        }, duracao);
        
        // Adicionar animações se não existirem
        if (!document.querySelector('#notificacaoAnimations')) {
            const style = document.createElement('style');
            style.id = 'notificacaoAnimations';
            style.textContent = `
                @keyframes slideIn {
                    from { transform: translateX(100%); opacity: 0; }
                    to { transform: translateX(0); opacity: 1; }
                }
                @keyframes slideOut {
                    from { transform: translateX(0); opacity: 1; }
                    to { transform: translateX(100%); opacity: 0; }
                }
            `;
            document.head.appendChild(style);
        }
    }

    // ============ CARREGAR FOTO DE PERFIL DO ADMIN (CORRIGIDA) ============
    async carregarFotoPerfilAdmin() {
        try {
            const token = localStorage.getItem('auth_token');
            if (!token) return;
            
            console.log('📸 Carregando foto do perfil...');
            
            const response = await fetch('/api/perfil/me', {
                headers: { 'Authorization': `Bearer ${token}` }
            });
            
            const data = await response.json();
            console.log('📦 Resposta do perfil:', data);
            
            // 🔥 USAR LET em vez de CONST para poder reatribuir
            let imgElement = document.getElementById('adminFotoPerfil');
            let iconElement = document.getElementById('adminAvatarIcon');
            
            // Se não existirem, tentar recriar no avatar
            if (!imgElement || !iconElement) {
                console.warn('⚠️ Elementos não encontrados, tentando recriar...');
                const avatarDiv = document.getElementById('adminAvatar');
                if (avatarDiv) {
                    avatarDiv.innerHTML = `
                        <img id="adminFotoPerfil" style="width: 100%; height: 100%; object-fit: cover; position: absolute; top: 0; left: 0; display: none; border-radius: 50%;">
                        <i id="adminAvatarIcon" class="fas fa-user-shield" style="font-size: 24px; color: white; position: relative; z-index: 2;"></i>
                    `;
                    // 🔥 Reatribuir com LET funciona
                    imgElement = document.getElementById('adminFotoPerfil');
                    iconElement = document.getElementById('adminAvatarIcon');
                }
            }
            
            if (imgElement && iconElement) {
                if (data.success && data.perfil && data.perfil.fotoPerfil) {
                    console.log('✅ Foto encontrada! Aplicando...');
                    imgElement.src = data.perfil.fotoPerfil;
                    imgElement.style.display = 'block';
                    iconElement.style.display = 'none';
                    console.log('✅ Foto aplicada com sucesso!');
                } else {
                    console.log('📸 Nenhuma foto cadastrada');
                    iconElement.style.display = 'block';
                    imgElement.style.display = 'none';
                }
            } else {
                console.error('❌ Elementos não encontrados após recriação');
            }
            
        } catch (error) {
            console.error('❌ Erro ao carregar foto:', error);
        }
    }

    async abrirModalRodizioGestao(turma = null) {
        console.log('📝 Abrindo modal de rodízio para:', turma);
        
        try {
            const token = localStorage.getItem('auth_token');
            
            // Buscar rodízio existente se for edição
            let rodizioData = null;
            if (turma) {
                const rodizioResponse = await fetch(`/api/gestao-geral/rodizios/${turma}`, {
                    headers: { 'Authorization': `Bearer ${token}` }
                });
                const rodizioDataRes = await rodizioResponse.json();
                if (rodizioDataRes.success && rodizioDataRes.rodizio) {
                    rodizioData = rodizioDataRes.rodizio;
                }
            }
            
            // Buscar todas as turmas
            // 🔥 CORREÇÃO: Buscar turmas dos ALUNOS em vez da tabela Turma
            console.log('🔍 Buscando turmas cadastradas pelos alunos...');
            const alunosResponse = await fetch('/api/admin/usuarios?role=aluno&limit=500', {
                headers: { 'Authorization': `Bearer ${token}` }
            });
            const alunosData = await alunosResponse.json();
            
            // Extrair turmas únicas dos alunos
            let todasTurmas = [];
            if (alunosData.success && alunosData.usuarios) {
                const turmasSet = new Set();
                alunosData.usuarios.forEach(aluno => {
                    if (aluno.turma && aluno.turma.trim() !== '') {
                        turmasSet.add(aluno.turma);
                    }
                });
                todasTurmas = Array.from(turmasSet).sort();
                console.log(`✅ Encontradas ${todasTurmas.length} turmas nos alunos:`, todasTurmas);
            } else {
                console.warn('⚠️ Nenhum aluno encontrado com turma cadastrada');
            }
            
            // Fallback: se não encontrou turmas nos alunos, tentar da tabela Turma
            if (todasTurmas.length === 0) {
                console.log('🔄 Fallback: Buscando turmas da tabela Turma...');
                const turmasResponse = await fetch('/api/admin/turmas?limit=100', {
                    headers: { 'Authorization': `Bearer ${token}` }
                });
                const turmasData = await turmasResponse.json();
                if (turmasData.success) {
                    todasTurmas = turmasData.turmas.map(t => t.nome);
                }
            }
            
            const modalBody = document.getElementById('modalBody');
            
            // Gerar checkboxes dos dias do mês (1 a 31)
            let diasMesHtml = '';
            for (let i = 1; i <= 31; i++) {
                const isChecked = rodizioData?.diasMes?.includes(i) ? 'checked' : '';
                diasMesHtml += `
                    <div class="dia-mes-item">
                        <input type="checkbox" class="form-check-input" value="${i}" id="diaMes${i}" ${isChecked}>
                        <label class="form-check-label" for="diaMes${i}">${i}</label>
                    </div>
                `;
            }
            
            // Gerar checkboxes das semanas
            const semanas = [
                { id: 1, label: '1ª Semana (Dias 1-7)' },
                { id: 2, label: '2ª Semana (Dias 8-14)' },
                { id: 3, label: '3ª Semana (Dias 15-21)' },
                { id: 4, label: '4ª Semana (Dias 22-28)' },
                { id: 5, label: '5ª Semana (Dias 29-31)' }
            ];
            
            let semanasHtml = '';
            semanas.forEach(semana => {
                const isChecked = rodizioData?.semanasMes?.includes(semana.id) ? 'checked' : '';
                semanasHtml += `
                    <div class="semana-item">
                        <input type="checkbox" class="form-check-input" value="${semana.id}" id="semana${semana.id}" ${isChecked}>
                        <label class="form-check-label" for="semana${semana.id}">${semana.label}</label>
                    </div>
                `;
            });
            
            modalBody.innerHTML = `
                <div class="modal-rodizio">
                    <!-- Cabeçalho do Modal -->
                    <div class="modal-rodizio-header">
                        <div class="header-icon">
                            <i class="fas fa-calendar-alt"></i>
                        </div>
                        <div class="header-title">
                            <h2>${turma ? '✏️ Editar Rodízio' : '➕ Novo Rodízio'}</h2>
                            <p>Configure as regras de acesso ao almoço para a turma</p>
                        </div>
                    </div>

                    <form id="formRodizioGestao" class="modal-rodizio-form">
                        <!-- Informações Básicas -->
                        <div class="form-section">
                            <div class="section-title">
                                <i class="fas fa-info-circle"></i>
                                <span>Informações Básicas</span>
                            </div>
                            
                            <div class="form-row">
                                <div class="form-group full-width">
                                    <label class="form-label">
                                        <i class="fas fa-school"></i>
                                        <span>Turma</span>
                                        <span class="required">*</span>
                                    </label>
                                    <div class="select-wrapper">
                                        <select id="rodizioTurma" class="form-control" ${turma ? 'disabled' : ''} required>
                                            <option value="">Selecione uma turma...</option>
                                            ${todasTurmas.map(t => `<option value="${t}" ${rodizioData?.turma === t ? 'selected' : ''}>${t}</option>`).join('')}
                                        </select>
                                        <i class="fas fa-chevron-down select-arrow"></i>
                                    </div>
                                    ${turma ? `<small class="form-hint"><i class="fas fa-lock"></i> Turma bloqueada para edição</small>` : ''}
                                </div>
                            </div>

                            <div class="form-row">
                                <div class="form-group">
                                    <label class="form-label">
                                        <i class="fas fa-chart-line"></i>
                                        <span>Tipo de Rodízio</span>
                                        <span class="required">*</span>
                                    </label>
                                    <div class="select-wrapper">
                                        <select id="rodizioTipo" class="form-control" onchange="admin.toggleTipoRodizioGestao()">
                                            <option value="semanal" ${rodizioData?.tipoRodizio === 'semanal' ? 'selected' : ''}>
                                                📅 Semanal (dias da semana)
                                            </option>
                                            <option value="mensal" ${rodizioData?.tipoRodizio === 'mensal' ? 'selected' : ''}>
                                                📆 Mensal (dias do mês)
                                            </option>
                                            <option value="ambos" ${rodizioData?.tipoRodizio === 'ambos' ? 'selected' : ''}>
                                                🔄 Ambos
                                            </option>
                                        </select>
                                        <i class="fas fa-chevron-down select-arrow"></i>
                                    </div>
                                </div>
                                
                                <div class="form-group">
                                    <label class="form-label">
                                        <i class="fas fa-toggle-on"></i>
                                        <span>Status</span>
                                    </label>
                                    <div class="status-toggle">
                                        <label class="toggle-switch">
                                            <input type="checkbox" id="rodizioAtivo" ${rodizioData?.ativo !== false ? 'checked' : ''}>
                                            <span class="toggle-slider"></span>
                                        </label>
                                        <span class="toggle-label" id="statusLabel">${rodizioData?.ativo !== false ? 'Ativo' : 'Inativo'}</span>
                                    </div>
                                </div>
                            </div>
                        </div>

                        <!-- Configuração Semanal -->
                        <div id="configSemanal" class="form-section" style="display: ${rodizioData?.tipoRodizio === 'mensal' ? 'none' : 'block'}">
                            <div class="section-title">
                                <i class="fas fa-calendar-week"></i>
                                <span>Dias da Semana Permitidos</span>
                            </div>
                            <div class="dias-semana-grid">
                                <div class="dia-semana-card">
                                    <input type="checkbox" class="dias-checkbox" value="0" id="diaDomingo" ${rodizioData?.diasSemana?.includes(0) ? 'checked' : ''}>
                                    <label for="diaDomingo">
                                        <i class="fas fa-sun"></i>
                                        <span>Domingo</span>
                                    </label>
                                </div>
                                <div class="dia-semana-card">
                                    <input type="checkbox" class="dias-checkbox" value="1" id="diaSegunda" ${rodizioData?.diasSemana?.includes(1) ? 'checked' : ''}>
                                    <label for="diaSegunda">
                                        <i class="fas fa-calendar-day"></i>
                                        <span>Segunda</span>
                                    </label>
                                </div>
                                <div class="dia-semana-card">
                                    <input type="checkbox" class="dias-checkbox" value="2" id="diaTerca" ${rodizioData?.diasSemana?.includes(2) ? 'checked' : ''}>
                                    <label for="diaTerca">
                                        <i class="fas fa-calendar-day"></i>
                                        <span>Terça</span>
                                    </label>
                                </div>
                                <div class="dia-semana-card">
                                    <input type="checkbox" class="dias-checkbox" value="3" id="diaQuarta" ${rodizioData?.diasSemana?.includes(3) ? 'checked' : ''}>
                                    <label for="diaQuarta">
                                        <i class="fas fa-calendar-day"></i>
                                        <span>Quarta</span>
                                    </label>
                                </div>
                                <div class="dia-semana-card">
                                    <input type="checkbox" class="dias-checkbox" value="4" id="diaQuinta" ${rodizioData?.diasSemana?.includes(4) ? 'checked' : ''}>
                                    <label for="diaQuinta">
                                        <i class="fas fa-calendar-day"></i>
                                        <span>Quinta</span>
                                    </label>
                                </div>
                                <div class="dia-semana-card">
                                    <input type="checkbox" class="dias-checkbox" value="5" id="diaSexta" ${rodizioData?.diasSemana?.includes(5) ? 'checked' : ''}>
                                    <label for="diaSexta">
                                        <i class="fas fa-calendar-day"></i>
                                        <span>Sexta</span>
                                    </label>
                                </div>
                                <div class="dia-semana-card">
                                    <input type="checkbox" class="dias-checkbox" value="6" id="diaSabado" ${rodizioData?.diasSemana?.includes(6) ? 'checked' : ''}>
                                    <label for="diaSabado">
                                        <i class="fas fa-calendar-day"></i>
                                        <span>Sábado</span>
                                    </label>
                                </div>
                            </div>
                        </div>

                        <!-- Configuração Mensal - Dias do Mês -->
                        <div id="configMensalDias" class="form-section" style="display: ${rodizioData?.tipoRodizio === 'semanal' ? 'none' : 'block'}">
                            <div class="section-title">
                                <i class="fas fa-calendar-alt"></i>
                                <span>Dias do Mês Permitidos</span>
                            </div>
                            <div class="dias-mes-grid">
                                ${diasMesHtml}
                            </div>
                            <div class="selection-actions">
                                <button type="button" class="btn-selection" onclick="admin.selecionarTodosDiasMes()">
                                    <i class="fas fa-check-double"></i> Selecionar Todos
                                </button>
                                <button type="button" class="btn-selection clear" onclick="admin.desselecionarTodosDiasMes()">
                                    <i class="fas fa-times"></i> Limpar Todos
                                </button>
                            </div>
                        </div>

                        <!-- Configuração Mensal - Semanas do Mês -->
                        <div id="configMensalSemanas" class="form-section" style="display: ${rodizioData?.tipoRodizio === 'semanal' ? 'none' : 'block'}">
                            <div class="section-title">
                                <i class="fas fa-layer-group"></i>
                                <span>Semanas do Mês Permitidas</span>
                            </div>
                            <div class="semanas-mes-grid">
                                ${semanasHtml}
                            </div>
                            <div class="selection-actions">
                                <button type="button" class="btn-selection" onclick="admin.selecionarTodasSemanas()">
                                    <i class="fas fa-check-double"></i> Selecionar Todas
                                </button>
                                <button type="button" class="btn-selection clear" onclick="admin.desselecionarTodasSemanas()">
                                    <i class="fas fa-times"></i> Limpar Todas
                                </button>
                            </div>
                        </div>

                        <!-- Horários -->
                        <div class="form-section">
                            <div class="section-title">
                                <i class="fas fa-clock"></i>
                                <span>Horário de Funcionamento</span>
                            </div>
                            <div class="form-row">
                                <div class="form-group">
                                    <label class="form-label">
                                        <i class="fas fa-play-circle"></i>
                                        <span>Horário de Início</span>
                                    </label>
                                    <input type="time" id="rodizioHorarioInicio" class="form-control" value="${rodizioData?.horarioInicio || '11:00'}">
                                </div>
                                <div class="form-group">
                                    <label class="form-label">
                                        <i class="fas fa-stop-circle"></i>
                                        <span>Horário de Término</span>
                                    </label>
                                    <input type="time" id="rodizioHorarioFim" class="form-control" value="${rodizioData?.horarioFim || '13:00'}">
                                </div>
                            </div>
                        </div>

                        <!-- Descrição -->
                        <div class="form-section">
                            <div class="section-title">
                                <i class="fas fa-align-left"></i>
                                <span>Descrição (opcional)</span>
                            </div>
                            <textarea id="rodizioDescricao" class="form-control" rows="3" placeholder="Informações adicionais sobre o rodízio...">${rodizioData?.descricao || ''}</textarea>
                        </div>

                        <!-- Resumo -->
                        <div class="form-section resumo">
                            <div class="section-title">
                                <i class="fas fa-info-circle"></i>
                                <span>Resumo da Configuração</span>
                            </div>
                            <div class="resumo-content" id="resumoRodizio">
                                <p><i class="fas fa-spinner fa-spin"></i> Aguardando configuração...</p>
                            </div>
                        </div>
                    </form>
                </div>

                <style>
                    .modal-rodizio {
                        max-height: 85vh;
                        overflow-y: auto;
                    }
                    
                    .modal-rodizio-header {
                        background: linear-gradient(135deg, #1e3c72, #2a5298);
                        margin: -20px -20px 0 -20px;
                        padding: 25px 30px;
                        border-radius: 20px 20px 0 0;
                        color: white;
                        display: flex;
                        align-items: center;
                        gap: 20px;
                    }
                    
                    .modal-rodizio-header .header-icon {
                        width: 60px;
                        height: 60px;
                        background: rgba(255,255,255,0.2);
                        border-radius: 16px;
                        display: flex;
                        align-items: center;
                        justify-content: center;
                        font-size: 28px;
                    }
                    
                    .modal-rodizio-header .header-title h2 {
                        margin: 0;
                        font-size: 1.4rem;
                        font-weight: 600;
                    }
                    
                    .modal-rodizio-header .header-title p {
                        margin: 5px 0 0;
                        opacity: 0.9;
                        font-size: 0.85rem;
                    }
                    
                    .modal-rodizio-form {
                        padding: 20px 0;
                    }
                    
                    .form-section {
                        background: #f8fafc;
                        border-radius: 16px;
                        padding: 20px;
                        margin-bottom: 20px;
                        border: 1px solid #e5e7eb;
                    }
                    
                    .section-title {
                        display: flex;
                        align-items: center;
                        gap: 10px;
                        margin-bottom: 20px;
                        padding-bottom: 12px;
                        border-bottom: 2px solid #e5e7eb;
                        font-weight: 600;
                        color: #1e293b;
                    }
                    
                    .section-title i {
                        color: #1e3c72;
                        font-size: 18px;
                    }
                    
                    .form-row {
                        display: grid;
                        grid-template-columns: 1fr 1fr;
                        gap: 20px;
                    }
                    
                    .form-group {
                        margin-bottom: 0;
                    }
                    
                    .form-group.full-width {
                        grid-column: span 2;
                    }
                    
                    .form-label {
                        display: flex;
                        align-items: center;
                        gap: 8px;
                        margin-bottom: 8px;
                        font-weight: 500;
                        font-size: 13px;
                        color: #334155;
                    }
                    
                    .form-label .required {
                        color: #ef4444;
                        margin-left: 4px;
                    }
                    
                    .form-control {
                        width: 100%;
                        padding: 10px 14px;
                        border: 2px solid #e5e7eb;
                        border-radius: 10px;
                        font-size: 14px;
                        transition: all 0.3s;
                    }
                    
                    .form-control:focus {
                        outline: none;
                        border-color: #1e3c72;
                        box-shadow: 0 0 0 3px rgba(30, 60, 114, 0.1);
                    }
                    
                    .select-wrapper {
                        position: relative;
                    }
                    
                    .select-wrapper select {
                        appearance: none;
                        padding-right: 40px;
                    }
                    
                    .select-arrow {
                        position: absolute;
                        right: 15px;
                        top: 50%;
                        transform: translateY(-50%);
                        color: #94a3b8;
                        pointer-events: none;
                    }
                    
                    .form-hint {
                        display: block;
                        margin-top: 6px;
                        font-size: 11px;
                        color: #64748b;
                    }
                    
                    .status-toggle {
                        display: flex;
                        align-items: center;
                        gap: 12px;
                        margin-top: 8px;
                    }
                    
                    .toggle-switch {
                        position: relative;
                        display: inline-block;
                        width: 52px;
                        height: 26px;
                    }
                    
                    .toggle-switch input {
                        opacity: 0;
                        width: 0;
                        height: 0;
                    }
                    
                    .toggle-slider {
                        position: absolute;
                        cursor: pointer;
                        top: 0;
                        left: 0;
                        right: 0;
                        bottom: 0;
                        background-color: #cbd5e1;
                        transition: 0.3s;
                        border-radius: 34px;
                    }
                    
                    .toggle-slider:before {
                        position: absolute;
                        content: "";
                        height: 20px;
                        width: 20px;
                        left: 3px;
                        bottom: 3px;
                        background-color: white;
                        transition: 0.3s;
                        border-radius: 50%;
                    }
                    
                    input:checked + .toggle-slider {
                        background-color: #10b981;
                    }
                    
                    input:checked + .toggle-slider:before {
                        transform: translateX(26px);
                    }
                    
                    .toggle-label {
                        font-size: 13px;
                        font-weight: 500;
                        color: #334155;
                    }
                    
                    .dias-semana-grid {
                        display: grid;
                        grid-template-columns: repeat(7, 1fr);
                        gap: 12px;
                    }
                    
                    .dia-semana-card {
                        text-align: center;
                    }
                    
                    .dia-semana-card input {
                        display: none;
                    }
                    
                    .dia-semana-card label {
                        display: flex;
                        flex-direction: column;
                        align-items: center;
                        gap: 8px;
                        padding: 12px 8px;
                        background: white;
                        border: 2px solid #e5e7eb;
                        border-radius: 12px;
                        cursor: pointer;
                        transition: all 0.3s;
                    }
                    
                    .dia-semana-card label i {
                        font-size: 20px;
                        color: #94a3b8;
                    }
                    
                    .dia-semana-card label span {
                        font-size: 12px;
                        font-weight: 500;
                        color: #475569;
                    }
                    
                    .dia-semana-card input:checked + label {
                        background: #1e3c72;
                        border-color: #1e3c72;
                    }
                    
                    .dia-semana-card input:checked + label i,
                    .dia-semana-card input:checked + label span {
                        color: white;
                    }
                    
                    .dias-mes-grid {
                        display: grid;
                        grid-template-columns: repeat(7, 1fr);
                        gap: 8px;
                        margin-bottom: 15px;
                    }
                    
                    .dia-mes-item {
                        text-align: center;
                    }
                    
                    .dia-mes-item input {
                        display: none;
                    }
                    
                    .dia-mes-item label {
                        display: flex;
                        align-items: center;
                        justify-content: center;
                        padding: 8px;
                        background: white;
                        border: 2px solid #e5e7eb;
                        border-radius: 8px;
                        cursor: pointer;
                        font-size: 13px;
                        font-weight: 500;
                        transition: all 0.3s;
                    }
                    
                    .dia-mes-item input:checked + label {
                        background: #1e3c72;
                        border-color: #1e3c72;
                        color: white;
                    }
                    
                    .semanas-mes-grid {
                        display: grid;
                        grid-template-columns: repeat(2, 1fr);
                        gap: 12px;
                        margin-bottom: 15px;
                    }
                    
                    .semana-item {
                        text-align: left;
                    }
                    
                    .semana-item input {
                        display: none;
                    }
                    
                    .semana-item label {
                        display: flex;
                        align-items: center;
                        gap: 10px;
                        padding: 12px 16px;
                        background: white;
                        border: 2px solid #e5e7eb;
                        border-radius: 10px;
                        cursor: pointer;
                        font-size: 13px;
                        font-weight: 500;
                        transition: all 0.3s;
                    }
                    
                    .semana-item input:checked + label {
                        background: #1e3c72;
                        border-color: #1e3c72;
                        color: white;
                    }
                    
                    .selection-actions {
                        display: flex;
                        gap: 10px;
                        justify-content: flex-end;
                        margin-top: 10px;
                    }
                    
                    .btn-selection {
                        padding: 6px 14px;
                        background: #e2e8f0;
                        border: none;
                        border-radius: 8px;
                        font-size: 12px;
                        font-weight: 500;
                        cursor: pointer;
                        transition: all 0.2s;
                    }
                    
                    .btn-selection:hover {
                        background: #cbd5e1;
                    }
                    
                    .btn-selection.clear:hover {
                        background: #fee2e2;
                        color: #dc2626;
                    }
                    
                    .resumo {
                        background: #f0f9ff;
                        border: 1px solid #bae6fd;
                    }
                    
                    .resumo-content {
                        padding: 12px;
                        background: white;
                        border-radius: 10px;
                        font-size: 13px;
                        color: #334155;
                    }
                    
                    .resumo-content p {
                        margin: 5px 0;
                    }
                    
                    @media (max-width: 768px) {
                        .modal-rodizio-header {
                            flex-direction: column;
                            text-align: center;
                        }
                        
                        .form-row {
                            grid-template-columns: 1fr;
                        }
                        
                        .form-group.full-width {
                            grid-column: span 1;
                        }
                        
                        .dias-semana-grid {
                            grid-template-columns: repeat(4, 1fr);
                        }
                        
                        .dias-mes-grid {
                            grid-template-columns: repeat(4, 1fr);
                        }
                        
                        .semanas-mes-grid {
                            grid-template-columns: 1fr;
                        }
                    }
                </style>
            `;
            
            document.getElementById('modalTitle').innerHTML = turma ? 
                '<i class="fas fa-edit"></i> Editar Rodízio' : 
                '<i class="fas fa-plus"></i> Novo Rodízio';
            this.configurarModal({ saveText: '💾 Salvar Rodízio', onSave: () => this.salvarRodizioGestao(turma) });
            
            // Configurar evento de mudança para atualizar resumo
            setTimeout(() => {
                this.atualizarResumoRodizio();
                document.getElementById('rodizioTipo')?.addEventListener('change', () => this.atualizarResumoRodizio());
                document.querySelectorAll('.dias-checkbox').forEach(cb => {
                    cb.addEventListener('change', () => this.atualizarResumoRodizio());
                });
                document.querySelectorAll('.dias-mes-grid input').forEach(cb => {
                    cb.addEventListener('change', () => this.atualizarResumoRodizio());
                });
                document.querySelectorAll('.semanas-mes-grid input').forEach(cb => {
                    cb.addEventListener('change', () => this.atualizarResumoRodizio());
                });
                document.getElementById('rodizioHorarioInicio')?.addEventListener('change', () => this.atualizarResumoRodizio());
                document.getElementById('rodizioHorarioFim')?.addEventListener('change', () => this.atualizarResumoRodizio());
                document.getElementById('rodizioAtivo')?.addEventListener('change', (e) => {
                    const statusLabel = document.getElementById('statusLabel');
                    if (statusLabel) statusLabel.textContent = e.target.checked ? 'Ativo' : 'Inativo';
                    this.atualizarResumoRodizio();
                });
            }, 100);
            
            this.openModal();
            
        } catch (error) {
            console.error('❌ Erro:', error);
            this.showToast('❌ ' + error.message, 'error');
        }
    }

    // ============ MÉTODOS AUXILIARES ============

    atualizarResumoRodizio() {
        const resumoContent = document.getElementById('resumoRodizio');
        if (!resumoContent) return;
        
        const tipo = document.getElementById('rodizioTipo')?.value || 'semanal';
        const ativo = document.getElementById('rodizioAtivo')?.checked;
        const horarioInicio = document.getElementById('rodizioHorarioInicio')?.value || '11:00';
        const horarioFim = document.getElementById('rodizioHorarioFim')?.value || '13:00';
        
        let diasTexto = '';
        
        if (tipo === 'semanal' || tipo === 'ambos') {
            const diasSelecionados = [];
            const diasMap = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'];
            for (let i = 0; i <= 6; i++) {
                const cb = document.getElementById(`dia${diasMap[i]}`);
                if (cb && cb.checked) diasSelecionados.push(diasMap[i]);
            }
            if (diasSelecionados.length > 0) {
                diasTexto = `<strong>Dias da semana:</strong> ${diasSelecionados.join(', ')}<br>`;
            }
        }
        
        if (tipo === 'mensal' || tipo === 'ambos') {
            const diasMesSelecionados = [];
            for (let i = 1; i <= 31; i++) {
                const cb = document.getElementById(`diaMes${i}`);
                if (cb && cb.checked) diasMesSelecionados.push(i);
            }
            if (diasMesSelecionados.length > 0) {
                diasTexto += `<strong>Dias do mês:</strong> ${diasMesSelecionados.length} dias selecionados<br>`;
            }
            
            const semanasSelecionadas = [];
            for (let i = 1; i <= 5; i++) {
                const cb = document.getElementById(`semana${i}`);
                if (cb && cb.checked) semanasSelecionadas.push(i);
            }
            if (semanasSelecionadas.length > 0) {
                diasTexto += `<strong>Semanas:</strong> ${semanasSelecionadas.map(s => `${s}ª`).join(', ')}<br>`;
            }
        }
        
        resumoContent.innerHTML = `
            <div style="display: flex; flex-direction: column; gap: 8px;">
                <div><i class="fas fa-chart-line"></i> <strong>Tipo:</strong> ${tipo === 'semanal' ? 'Semanal' : tipo === 'mensal' ? 'Mensal' : 'Ambos'}</div>
                <div><i class="fas fa-clock"></i> <strong>Horário:</strong> ${horarioInicio} - ${horarioFim}</div>
                ${diasTexto ? `<div><i class="fas fa-calendar-alt"></i> ${diasTexto}</div>` : ''}
                <div><i class="fas ${ativo ? 'fa-check-circle' : 'fa-pause-circle'}"></i> <strong>Status:</strong> ${ativo ? 'Ativo' : 'Inativo'}</div>
            </div>
        `;
    }

    selecionarTodosDiasMes() {
        for (let i = 1; i <= 31; i++) {
            const cb = document.getElementById(`diaMes${i}`);
            if (cb) cb.checked = true;
        }
        this.atualizarResumoRodizio();
    }

    desselecionarTodosDiasMes() {
        for (let i = 1; i <= 31; i++) {
            const cb = document.getElementById(`diaMes${i}`);
            if (cb) cb.checked = false;
        }
        this.atualizarResumoRodizio();
    }

    selecionarTodasSemanas() {
        for (let i = 1; i <= 5; i++) {
            const cb = document.getElementById(`semana${i}`);
            if (cb) cb.checked = true;
        }
        this.atualizarResumoRodizio();
    }

    desselecionarTodasSemanas() {
        for (let i = 1; i <= 5; i++) {
            const cb = document.getElementById(`semana${i}`);
            if (cb) cb.checked = false;
        }
        this.atualizarResumoRodizio();
    }

    toggleTipoRodizioGestao() {
        const tipo = document.getElementById('rodizioTipo')?.value;
        const configSemanal = document.getElementById('configSemanal');
        const configMensalDias = document.getElementById('configMensalDias');
        const configMensalSemanas = document.getElementById('configMensalSemanas');
        
        if (configSemanal) {
            configSemanal.style.display = (tipo === 'semanal' || tipo === 'ambos') ? 'block' : 'none';
        }
        if (configMensalDias) {
            configMensalDias.style.display = (tipo === 'mensal' || tipo === 'ambos') ? 'block' : 'none';
        }
        if (configMensalSemanas) {
            configMensalSemanas.style.display = (tipo === 'mensal' || tipo === 'ambos') ? 'block' : 'none';
        }
        
        this.atualizarResumoRodizio();
    }

    async salvarRodizioGestao(turmaAntiga = null) {
        try {
            const turma = document.getElementById('rodizioTurma')?.value;
            if (!turma) {
                this.showToast('❌ Selecione uma turma', 'error');
                return;
            }
            
            const tipoRodizio = document.getElementById('rodizioTipo')?.value;
            
            // Coletar dias da semana
            const diasSemana = [];
            if (document.getElementById('diaDomingo')?.checked) diasSemana.push(0);
            if (document.getElementById('diaSegunda')?.checked) diasSemana.push(1);
            if (document.getElementById('diaTerca')?.checked) diasSemana.push(2);
            if (document.getElementById('diaQuarta')?.checked) diasSemana.push(3);
            if (document.getElementById('diaQuinta')?.checked) diasSemana.push(4);
            if (document.getElementById('diaSexta')?.checked) diasSemana.push(5);
            if (document.getElementById('diaSabado')?.checked) diasSemana.push(6);
            
            // Coletar dias do mês
            const diasMes = [];
            for (let i = 1; i <= 31; i++) {
                const cb = document.getElementById(`diaMes${i}`);
                if (cb && cb.checked) diasMes.push(i);
            }
            
            // Coletar semanas
            const semanasMes = [];
            if (document.getElementById('semana1')?.checked) semanasMes.push(1);
            if (document.getElementById('semana2')?.checked) semanasMes.push(2);
            if (document.getElementById('semana3')?.checked) semanasMes.push(3);
            if (document.getElementById('semana4')?.checked) semanasMes.push(4);
            
            const dados = {
                turma,
                tipoRodizio,
                diasSemana,
                diasMes,
                semanasMes,
                horarioInicio: document.getElementById('rodizioHorarioInicio')?.value,
                horarioFim: document.getElementById('rodizioHorarioFim')?.value,
                ativo: document.getElementById('rodizioAtivo')?.checked,
                descricao: document.getElementById('rodizioDescricao')?.value
            };
            
            this.showToast('🔄 Salvando rodízio...', 'info');
            
            const token = localStorage.getItem('auth_token');
            const response = await fetch('/api/gestao-geral/rodizios', {
                method: 'POST',
                headers: {
                    'Authorization': `Bearer ${token}`,
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify(dados)
            });
            
            const data = await response.json();
            
            if (data.success) {
                this.showToast('✅ Rodízio salvo com sucesso!', 'success');
                this.closeModal();
                // Recarregar o módulo de monitoramento
                if (typeof monitoramentoTempoReal !== 'undefined' && monitoramentoTempoReal) {
                    await monitoramentoTempoReal.carregarDados();
                }
            } else {
                throw new Error(data.error || 'Erro ao salvar');
            }
            
        } catch (error) {
            console.error('❌ Erro:', error);
            this.showToast('❌ ' + error.message, 'error');
        }
    }

    async editarRodizioGestao(turma) {
        this.abrirModalRodizioGestao(turma);
    }

    async excluirRodizioGestao(turma) {
        const confirmar = await this.confirmar(
            '🗑️ Excluir Rodízio',
            `Tem certeza que deseja excluir o rodízio da turma <strong>${turma}</strong>?`
        );
        
        if (!confirmar) return;
        
        try {
            this.showToast('🔄 Excluindo rodízio...', 'info');
            
            const token = localStorage.getItem('auth_token');
            const response = await fetch(`/api/gestao-geral/rodizios/${turma}`, {
                method: 'DELETE',
                headers: { 'Authorization': `Bearer ${token}` }
            });
            
            const data = await response.json();
            
            if (data.success) {
                this.showToast('✅ Rodízio excluído!', 'success');
                // Recarregar o módulo de monitoramento
                if (typeof monitoramentoTempoReal !== 'undefined' && monitoramentoTempoReal) {
                    await monitoramentoTempoReal.carregarDados();
                }
            } else {
                throw new Error(data.error || 'Erro ao excluir');
            }
            
        } catch (error) {
            console.error('❌ Erro:', error);
            this.showToast('❌ ' + error.message, 'error');
        }
    }

    // ============ CARREGAR CONFIGURAÇÃO DE ENVIO DE PROVAS DO BANCO ============
    async carregarConfigEnvioProvas() {
        try {
            const token = localStorage.getItem('auth_token');
            
            if (!token) {
                console.warn('⚠️ Token não encontrado');
                return true;
            }
            
            const response = await fetch('/api/admin/configuracoes/provas.habilitarEnvioProva', {
                headers: { 'Authorization': `Bearer ${token}` }
            });
            
            const data = await response.json();
            
            if (data.success && data.configuracao) {
                const habilitarEnvio = data.configuracao.valor === true;
                
                // Atualizar o checkbox se ele existir
                const checkbox = document.getElementById('config_habilitar_envio_prova');
                if (checkbox) {
                    checkbox.checked = habilitarEnvio;
                    console.log('✅ Configuração de envio carregada do banco:', habilitarEnvio);
                }
                
                // Atualizar no objeto de configurações atual
                if (this.configAtual) {
                    if (!this.configAtual.provas) this.configAtual.provas = {};
                    this.configAtual.provas.habilitarEnvioProva = habilitarEnvio;
                }
                
                return habilitarEnvio;
            }
            
            return true; // padrão
        } catch (error) {
            console.error('❌ Erro ao carregar configuração de envio:', error);
            return true; // padrão em caso de erro
        }
    }

    // ============================================
    // FUNÇÕES DE EDIÇÃO E EXCLUSÃO - COZINHA
    // ============================================

    // ============ EDITAR REGISTRO DE REFEIÇÃO ============
    async editarRegistroRefeicao(registroId) {
        try {
            console.log('✏️ Editando registro:', registroId);
            
            const token = localStorage.getItem('auth_token');
            const response = await fetch(`/api/cozinha/registro/${registroId}`, {
                headers: { 'Authorization': `Bearer ${token}` }
            });
            
            const data = await response.json();
            
            if (!data.success) {
                throw new Error(data.error || 'Erro ao carregar registro');
            }
            
            const registro = data.registro;
            
            const modalBody = document.getElementById('modalBody');
            modalBody.innerHTML = `
                <div style="padding: 20px;">
                    <div style="background: #f8fafc; border-radius: 12px; padding: 15px; margin-bottom: 20px;">
                        <div style="display: flex; align-items: center; gap: 12px;">
                            <div style="width: 50px; height: 50px; background: linear-gradient(135deg, #10b981, #059669); border-radius: 12px; display: flex; align-items: center; justify-content: center;">
                                <i class="fas fa-utensils" style="color: white; font-size: 24px;"></i>
                            </div>
                            <div>
                                <h3 style="margin: 0;">${registro.alunoNome}</h3>
                                <p style="margin: 5px 0 0; color: #6b7280;">Turma: ${registro.alunoTurma}</p>
                            </div>
                        </div>
                    </div>
                    
                    <div class="form-group" style="margin-bottom: 15px;">
                        <label style="display: block; margin-bottom: 5px; font-weight: 600;">
                            <i class="fas fa-utensils"></i> Tipo de Refeição
                        </label>
                        <select id="editTipoRefeicao" class="form-control">
                            <option value="manha" ${registro.tipoRefeicao === 'manha' ? 'selected' : ''}>☀️ Lanche da Manhã (8h-10h)</option>
                            <option value="almoco" ${registro.tipoRefeicao === 'almoco' ? 'selected' : ''}>🍽️ Almoço (11h-13h)</option>
                            <option value="tarde" ${registro.tipoRefeicao === 'tarde' ? 'selected' : ''}>🌙 Lanche da Tarde (14h-16h)</option>
                        </select>
                    </div>
                    
                    <div class="form-group" style="margin-bottom: 15px;">
                        <label style="display: block; margin-bottom: 5px; font-weight: 600;">
                            <i class="fas fa-calendar-alt"></i> Data e Horário
                        </label>
                        <input type="datetime-local" id="editHorario" class="form-control" 
                            value="${this.formatarDataHoraInput(registro.horario)}">
                    </div>
                    
                    <div class="form-group" style="margin-bottom: 15px;">
                        <label style="display: block; margin-bottom: 5px; font-weight: 600;">
                            <i class="fas fa-sticky-note"></i> Observação
                        </label>
                        <textarea id="editObservacao" class="form-control" rows="2">${registro.observacao || ''}</textarea>
                    </div>
                    
                    <div class="info-card" style="background: #eef2ff; padding: 12px; border-radius: 8px;">
                        <i class="fas fa-info-circle"></i>
                        <div style="font-size: 13px; margin-left: 10px;">
                            <strong>Registrado por:</strong> ${registro.validadoPorNombre || 'Coordenação'}<br>
                            <strong>Data original:</strong> ${new Date(registro.horario).toLocaleString('pt-BR')}
                        </div>
                    </div>
                </div>
            `;
            
            document.getElementById('modalTitle').innerHTML = '<i class="fas fa-edit"></i> Editar Registro de Refeição';
            this.configurarModal({ saveText: '💾 Salvar Alterações', onSave: () => this.salvarEdicaoRegistro(registroId) });
            this.openModal();
            
        } catch (error) {
            console.error('❌ Erro:', error);
            this.showToast('❌ ' + error.message, 'error');
        }
    }

    // ============ SALVAR EDIÇÃO DO REGISTRO ============
    async salvarEdicaoRegistro(registroId) {
    try {
        const novoTipo = document.getElementById('editTipoRefeicao')?.value;
        const novoHorario = document.getElementById('editHorario')?.value;
        const novaObservacao = document.getElementById('editObservacao')?.value;
        
        if (!novoTipo || !novoHorario) {
        this.showToast('❌ Tipo de refeição e horário são obrigatórios', 'error');
        return;
        }
        
        this.showToast('💾 Salvando alterações...', 'info');
        
        const token = localStorage.getItem('auth_token');
        const response = await fetch(`/api/cozinha/registro/${registroId}`, {
        method: 'PUT',
        headers: {
            'Authorization': `Bearer ${token}`,
            'Content-Type': 'application/json'
        },
        body: JSON.stringify({
            tipoRefeicao: novoTipo,
            horario: novoHorario,
            observacao: novaObservacao
        })
        });
        
        const data = await response.json();
        
        if (data.success) {
        this.showToast('✅ Registro atualizado com sucesso!', 'success');
        this.closeModal();
        
        // 🔥 CORREÇÃO: Usar carregarDadosCompleto em vez de carregarRegistrosCompleto
        if (monitoramentoTempoReal && typeof monitoramentoTempoReal.carregarDadosCompleto === 'function') {
            await monitoramentoTempoReal.carregarDadosCompleto();
        } else {
            // Fallback: recarregar a página
            location.reload();
        }
        } else {
        throw new Error(data.error || 'Erro ao atualizar');
        }
        
    } catch (error) {
        console.error('❌ Erro:', error);
        this.showToast('❌ ' + error.message, 'error');
    }
    }

    // ============ EXCLUIR REGISTRO DE REFEIÇÃO ============
    async excluirRegistroRefeicao(registroId, alunoNome, tipoRefeicao) {
    const tipoTexto = tipoRefeicao === 'manha' ? 'Lanche da Manhã' : 
                        tipoRefeicao === 'almoco' ? 'Almoço' : 'Lanche da Tarde';
    
    const confirmar = await this.confirmar(
        '🗑️ Excluir Registro',
        `Tem certeza que deseja excluir o registro de <strong>${tipoTexto}</strong> do aluno <strong>${alunoNome}</strong>?<br><br>
        <span style="color: #dc3545;">⚠️ Esta ação não pode ser desfeita!</span>`
    );
    
    if (!confirmar) return;
    
    try {
        this.showToast('🗑️ Excluindo registro...', 'info');
        
        const token = localStorage.getItem('auth_token');
        const response = await fetch(`/api/cozinha/registro/${registroId}`, {
        method: 'DELETE',
        headers: { 'Authorization': `Bearer ${token}` }
        });
        
        const data = await response.json();
        
        if (data.success) {
        this.showToast('✅ Registro excluído com sucesso!', 'success');
        
        // 🔥 CORREÇÃO: Usar carregarDadosCompleto em vez de carregarRegistrosCompleto
        if (monitoramentoTempoReal && typeof monitoramentoTempoReal.carregarDadosCompleto === 'function') {
            await monitoramentoTempoReal.carregarDadosCompleto();
        } else {
            // Fallback: recarregar a página
            location.reload();
        }
        } else {
        throw new Error(data.error || 'Erro ao excluir');
        }
        
    } catch (error) {
        console.error('❌ Erro:', error);
        this.showToast('❌ ' + error.message, 'error');
    }
    }

    // ============ VER DETALHES DO REGISTRO ============
    async verDetalhesRegistro(registroId) {
        try {
            const token = localStorage.getItem('auth_token');
            const response = await fetch(`/api/cozinha/registro/${registroId}`, {
                headers: { 'Authorization': `Bearer ${token}` }
            });
            
            const data = await response.json();
            
            if (!data.success) {
                throw new Error(data.error || 'Erro ao carregar detalhes');
            }
            
            const r = data.registro;
            const tipoTexto = r.tipoRefeicao === 'manha' ? 'Lanche da Manhã' : 
                            r.tipoRefeicao === 'almoco' ? 'Almoço' : 'Lanche da Tarde';
            
            const modalBody = document.getElementById('modalBody');
            modalBody.innerHTML = `
                <div style="padding: 20px;">
                    <div style="text-align: center; margin-bottom: 20px;">
                        <div style="width: 80px; height: 80px; background: linear-gradient(135deg, #10b981, #059669); border-radius: 50%; display: flex; align-items: center; justify-content: center; margin: 0 auto;">
                            <i class="fas fa-utensils" style="font-size: 36px; color: white;"></i>
                        </div>
                        <h2 style="margin: 15px 0 5px;">${r.alunoNome}</h2>
                        <p style="color: #6b7280;">Turma: ${r.alunoTurma}</p>
                    </div>
                    
                    <div style="background: #f8fafc; border-radius: 12px; padding: 15px;">
                        <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 15px;">
                            <div>
                                <div style="font-size: 12px; color: #64748b;">Tipo de Refeição</div>
                                <div style="font-size: 18px; font-weight: 600;">${tipoTexto}</div>
                            </div>
                            <div>
                                <div style="font-size: 12px; color: #64748b;">Data e Horário</div>
                                <div>${new Date(r.horario).toLocaleString('pt-BR')}</div>
                            </div>
                            <div>
                                <div style="font-size: 12px; color: #64748b;">Registrado por</div>
                                <div>${r.validadoPorNombre || 'Coordenação'}</div>
                            </div>
                            <div>
                                <div style="font-size: 12px; color: #64748b;">Data do Registro</div>
                                <div>${new Date(r.createdAt).toLocaleString('pt-BR')}</div>
                            </div>
                        </div>
                    </div>
                    
                    ${r.observacao ? `
                        <div style="background: #fef3c7; border-left: 4px solid #f59e0b; padding: 12px; border-radius: 8px; margin-top: 15px;">
                            <div style="font-weight: 600;"><i class="fas fa-sticky-note"></i> Observação:</div>
                            <p style="margin: 5px 0 0;">${r.observacao}</p>
                        </div>
                    ` : ''}
                </div>
            `;
            
            document.getElementById('modalTitle').innerHTML = '<i class="fas fa-info-circle"></i> Detalhes do Registro';
            this.configurarModal({ hideSave: true });
            this.openModal();
            
        } catch (error) {
            console.error('❌ Erro:', error);
            this.showToast('❌ ' + error.message, 'error');
        }
    }

    // ============================================
    // 🗑️ GERENCIAMENTO DE LIMPEZA DE REGISTROS
    // ============================================

    async verificarEstatisticasRegistros() {
    try {
        const token = localStorage.getItem('auth_token');
        const response = await fetch('/api/cozinha-monitoramento/estatisticas-registros', {
        headers: { 'Authorization': `Bearer ${token}` }
        });
        
        const data = await response.json();
        
        if (data.success) {
        console.log('📊 Estatísticas de registros:', data.estatisticas);
        return data.estatisticas;
        }
    } catch (error) {
        console.error('❌ Erro ao verificar estatísticas:', error);
        return null;
    }
    }

    async executarLimpezaRegistros(meses = 1) {
    const confirmar = await this.confirmar(
        '🗑️ Limpeza de Registros Antigos',
        `Tem certeza que deseja remover registros de refeições com mais de <strong>${meses} mês(es)</strong>?<br><br>
        <span style="color: #dc3545;">⚠️ Esta ação não pode ser desfeita!</span><br><br>
        Recomendamos fazer um backup antes de prosseguir.`
    );
    
    if (!confirmar) return;
    
    try {
        this.showToast('🔄 Executando limpeza...', 'info');
        
        const token = localStorage.getItem('auth_token');
        const response = await fetch('/api/cozinha-monitoramento/limpar-registros-antigos', {
        method: 'POST',
        headers: {
            'Authorization': `Bearer ${token}`,
            'Content-Type': 'application/json'
        },
        body: JSON.stringify({ meses })
        });
        
        const data = await response.json();
        
        if (data.success) {
        this.showToast(`✅ ${data.deletados} registros removidos com sucesso!`, 'success');
        
        if (window.monitoramentoTempoReal) {
            await window.monitoramentoTempoReal.carregarDadosCompleto();
        }
        } else {
        throw new Error(data.error || 'Erro na limpeza');
        }
        
    } catch (error) {
        console.error('❌ Erro:', error);
        this.showToast('❌ ' + error.message, 'error');
    }
    }

    abrirModalLimpezaRegistros() {
    const modalBody = document.getElementById('modalBody');
    
    modalBody.innerHTML = `
        <div style="padding: 20px;">
        <div style="text-align: center; margin-bottom: 20px;">
            <div style="width: 70px; height: 70px; background: #fee2e2; border-radius: 50%; display: flex; align-items: center; justify-content: center; margin: 0 auto;">
            <i class="fas fa-trash-alt" style="font-size: 30px; color: #dc2626;"></i>
            </div>
            <h3 style="margin: 15px 0 5px;">Limpeza de Registros Antigos</h3>
            <p style="color: #6b7280;">Remova registros de refeições antigos para otimizar o banco de dados</p>
        </div>
        
        <div id="estatisticasContainer" style="background: #f8fafc; border-radius: 12px; padding: 15px; margin-bottom: 20px;">
            <p style="text-align: center;">Carregando estatísticas...</p>
        </div>
        
        <div class="form-group" style="margin-bottom: 20px;">
            <label style="display: block; margin-bottom: 8px; font-weight: 600;">
            <i class="fas fa-calendar-alt"></i> Período para manter
            </label>
            <select id="periodoLimpeza" style="width: 100%; padding: 10px; border-radius: 8px; border: 1px solid #ddd;">
            <option value="1">Manter apenas 1 mês (recomendado)</option>
            <option value="2">Manter 2 meses</option>
            <option value="3">Manter 3 meses</option>
            <option value="6">Manter 6 meses</option>
            <option value="12">Manter 1 ano</option>
            </select>
            <small style="color: #6c757d;">Registros mais antigos que o período selecionado serão removidos</small>
        </div>
        
        <div style="background: #fef3c7; padding: 12px; border-radius: 8px; margin-bottom: 20px;">
            <i class="fas fa-info-circle"></i>
            <div style="margin-left: 10px;">
            <strong>💡 Dica:</strong> A limpeza é irreversível. Recomendamos fazer um backup antes de prosseguir.
            </div>
        </div>
        
        <div style="display: flex; gap: 10px;">
            <button onclick="admin.closeModal()" style="flex: 1; padding: 12px; background: #6c757d; color: white; border: none; border-radius: 8px; cursor: pointer;">
            Cancelar
            </button>
            <button onclick="admin.confirmarLimpezaRegistros()" style="flex: 1; padding: 12px; background: #dc2626; color: white; border: none; border-radius: 8px; cursor: pointer;">
            <i class="fas fa-trash"></i> Executar Limpeza
            </button>
        </div>
        </div>
    `;
    
    document.getElementById('modalTitle').innerHTML = '<i class="fas fa-trash-alt"></i> Limpeza de Registros';
    this.configurarModal({ hideSave: true });
    this.openModal();
    
    // Carregar estatísticas
    this.carregarEstatisticasLimpeza();
    }

    async confirmarLimpezaRegistros() {
    const periodo = document.getElementById('periodoLimpeza')?.value || 1;
    this.closeModal();
    await this.executarLimpezaRegistros(parseInt(periodo));
    }

    // ============ FORMATAR DATA PARA INPUT ============
    formatarDataHoraInput(dataISO) {
        if (!dataISO) return '';
        const data = new Date(dataISO);
        const ano = data.getFullYear();
        const mes = String(data.getMonth() + 1).padStart(2, '0');
        const dia = String(data.getDate()).padStart(2, '0');
        const horas = String(data.getHours()).padStart(2, '0');
        const minutos = String(data.getMinutes()).padStart(2, '0');
        return `${ano}-${mes}-${dia}T${horas}:${minutos}`;
    }

    // Verificar status da limpeza automática
    async verificarStatusLimpeza() {
    try {
        const token = localStorage.getItem('auth_token');
        const response = await fetch('/api/admin/ultima-limpeza', {
        headers: { 'Authorization': `Bearer ${token}` }
        });
        
        const data = await response.json();
        
        if (data.success) {
        console.log('📊 Status da limpeza automática:', data.estatisticas);
        return data.estatisticas;
        }
    } catch (error) {
        console.error('❌ Erro:', error);
        return null;
    }
    }

    // Mostrar informações no modal de limpeza (atualizado)
    async carregarEstatisticasLimpeza() {
    const container = document.getElementById('estatisticasContainer');
    if (!container) return;
    
    try {
        const stats = await this.verificarEstatisticasRegistros();
        const statusLimpeza = await this.verificarStatusLimpeza();
        
        if (stats) {
        container.innerHTML = `
            <div style="display: grid; grid-template-columns: repeat(2, 1fr); gap: 10px; margin-bottom: 15px;">
            <div style="text-align: center;">
                <div style="font-size: 24px; font-weight: bold; color: #1e293b;">${stats.total}</div>
                <div style="font-size: 12px; color: #64748b;">Total de registros</div>
            </div>
            <div style="text-align: center;">
                <div style="font-size: 24px; font-weight: bold; color: #10b981;">${stats.ultimoMes}</div>
                <div style="font-size: 12px; color: #64748b;">Último mês</div>
            </div>
            <div style="text-align: center;">
                <div style="font-size: 24px; font-weight: bold; color: #f59e0b;">${stats.anteriores}</div>
                <div style="font-size: 12px; color: #64748b;">Mais antigos</div>
            </div>
            <div style="text-align: center;">
                <div style="font-size: 12px; font-weight: bold; color: #6b7280;">
                ${stats.ultimaData ? `Até ${new Date(stats.ultimaData).toLocaleDateString()}` : 'Sem dados'}
                </div>
                <div style="font-size: 11px; color: #94a3b8;">Último registro</div>
            </div>
            </div>
            
            <div style="background: #e0e7ff; border-radius: 8px; padding: 12px; margin-top: 10px;">
            <div style="display: flex; align-items: center; gap: 10px;">
                <i class="fas fa-robot" style="color: #4f46e5;"></i>
                <div style="flex: 1;">
                <strong style="font-size: 13px;">🤖 Limpeza Automática</strong>
                <p style="margin: 5px 0 0; font-size: 11px; color: #3730a3;">
                    Executa todo dia 1º de cada mês às 03:00, mantendo apenas 1 mês de registros.
                </p>
                </div>
            </div>
            </div>
        `;
        }
    } catch (error) {
        container.innerHTML = '<p style="text-align: center; color: #dc2626;">Erro ao carregar estatísticas</p>';
    }
    }

    //ENFERMARIA

    async loadEnfermaria() {
        document.getElementById('contentArea').innerHTML = this.renderIframeModule('enfermaria');
    }

    // ============================================
    // MÉTODO AUXILIAR: RECARREGAR IFRAME DA ENFERMARIA
    // ============================================
    recarregarEnfermaria() { this.recarregarIframe('enfermaria'); }
    abrirEnfermariaNovaAba() { this.abrirIframeNovaAba('enfermaria'); }

    // SUPERVISAO

    async loadSupervisao() {
        document.getElementById('contentArea').innerHTML = this.renderIframeModule('supervisao');
    }

    // ============================================
    // MÉTODO AUXILIAR: RECARREGAR IFRAME DA SUPERVISÃO
    // ============================================
    recarregarSupervisao() { this.recarregarIframe('supervisao'); }
    abrirSupervisaoNovaAba() { this.abrirIframeNovaAba('supervisao'); }

    // PSICOLOGIA

    async loadPsicologia() {
        document.getElementById('contentArea').innerHTML = this.renderIframeModule('psicologia');
    }

     // ============================================
    // MÉTODO AUXILIAR: RECARREGAR IFRAME DA PSICOLOGIA
    // ============================================

    recarregarPsicologia() { this.recarregarIframe('psicologia'); }
    abrirPsicologiaNovaAba() { this.abrirIframeNovaAba('psicologia'); }

    // ============================================
    // MÓDULO: ADMIN SIMPLES (via iframe)
    // ============================================
    async loadAdminSimples() {
        document.getElementById('contentArea').innerHTML = this.renderIframeModule('admin-simples');
    }

    // ============================================
    // MÉTODO AUXILIAR: RECARREGAR IFRAME DO ADMIN SIMPLES
    // ============================================
    recarregarAdminSimples() { this.recarregarIframe('admin-simples'); }
    abrirAdminSimplesNovaAba() { this.abrirIframeNovaAba('admin-simples'); }

    // ASSISTENTE SOCIAL

    async loadAssistenteSocial() {
        document.getElementById('contentArea').innerHTML = this.renderIframeModule('assistente-social');
    }

    // ============================================
    // MÉTODO AUXILIAR: RECARREGAR IFRAME DO ASSISTENTE SOCIAL
    // ============================================
    recarregarAssistenteSocial() { this.recarregarIframe('assistente-social'); }
    abrirAssistenteSocialNovaAba() { this.abrirIframeNovaAba('assistente-social'); }

    // COORDENAÇÃO DE PÁTIO

    async loadCoordenacaoPatio() {
        document.getElementById('contentArea').innerHTML = this.renderIframeModule('coordenacao-patio');
    }

    recarregarCoordenacaoPatio() { this.recarregarIframe('coordenacao-patio'); }
    abrirCoordenacaoPatioNovaAba() { this.abrirIframeNovaAba('coordenacao-patio'); }

    // GESTAO GERAL

    async loadGestaoGeral() {
        document.getElementById('contentArea').innerHTML = this.renderIframeModule('gestao-geral');
    }

    // ============================================
    // MÉTODO AUXILIAR: RECARREGAR IFRAME DA GESTÃO GERAL
    // ============================================
    recarregarGestaoGeral() { this.recarregarIframe('gestao-geral'); }
    abrirGestaoGeralNovaAba() { this.abrirIframeNovaAba('gestao-geral'); }


    // PROTAGONISMO

    async loadProtagonismo() {
        document.getElementById('contentArea').innerHTML = this.renderIframeModule('protagonismo');
    }

    // ============================================
    // MÉTODO AUXILIAR: RECARREGAR IFRAME PROTAGONISMO
    // ============================================

    recarregarProtagonismo() { this.recarregarIframe('protagonismo'); }
    abrirProtagonismoNovaAba() { this.abrirIframeNovaAba('protagonismo'); }
    abrirProtagonismoPublico() {
        window.open('/protagonismo-publico.html' + (window.epQuery || ''), '_blank');
        this.showToast('📱 Página pública aberta em nova aba', 'success');
    }

    // ============================================
    // MÓDULO: BIBLIOTECA
    // ============================================
    async loadBiblioteca() {
        document.getElementById('contentArea').innerHTML = this.renderIframeModule('biblioteca');
    }

    // ============================================
    // MÉTODO AUXILIAR: RECARREGAR IFRAME DA BIBLIOTECA
    // ============================================
    recarregarBiblioteca() { this.recarregarIframe('biblioteca'); }
    abrirBibliotecaNovaAba() { this.abrirIframeNovaAba('biblioteca'); }
    abrirBibliotecaPublico() {
        window.open('/biblioteca-publico.html' + (window.epQuery || ''), '_blank');
        this.showToast('📱 Página pública aberta em nova aba', 'success');
    }

    // ============================================
    // MÓDULO: SECRETARIA
    // ============================================
    async loadSecretaria() {
        document.getElementById('contentArea').innerHTML = this.renderIframeModule('secretaria');
    }

     // ============================================
    // MÉTODO AUXILIAR: RECARREGAR IFRAME DA SECRETARIA
    // ============================================
    recarregarSecretaria() { this.recarregarIframe('secretaria'); }
    abrirSecretariaNovaAba() { this.abrirIframeNovaAba('secretaria'); }

    // ============================================
    // MÓDULO: RECEPÇÃO
    // ============================================
    async loadRecepcao() {
        document.getElementById('contentArea').innerHTML = this.renderIframeModule('recepcao');
    }

    // ============================================
    // MÓDULO: GESTÃO ADM (via iframe)
    // ============================================
    async loadGestaoAdm() {
        document.getElementById('contentArea').innerHTML = this.renderIframeModule('gestao-adm');
    }

    // ============================================
    // MÉTODO AUXILIAR: RECARREGAR IFRAME DA GESTÃO ADM
    // ============================================
    recarregarGestaoAdm() { this.recarregarIframe('gestao-adm'); }
    abrirGestaoAdmNovaAba() { this.abrirIframeNovaAba('gestao-adm'); }

    // ============================================
    // MÉTODO AUXILIAR: RECARREGAR IFRAME DA RECEPÇÃO
    // ============================================
    recarregarRecepcao() { this.recarregarIframe('recepcao'); }
    abrirRecepcaoNovaAba() { this.abrirIframeNovaAba('recepcao'); }

    // ============================================================================
    // 🔥 MÓDULO: GESTÃO DE PROFESSORES (via iframe do Setor Pedagógico)
    // ============================================================================
    async loadGestaoProfessores() {
        document.getElementById('contentArea').innerHTML = this.renderIframeModule('gestao-professores');
    }

    // ============================================
    // MÉTODO AUXILIAR: RECARREGAR IFRAME DA GESTÃO DE PROFESSORES
    // ============================================
    recarregarGestaoProfessores() { this.recarregarIframe('gestao-professores'); }
    abrirGestaoProfessoresNovaAba() { this.abrirIframeNovaAba('gestao-professores'); }

    // ============================================
    // MÉTODO: CARREGAR PAINEL DO SETOR PEDAGÓGICO
    // ============================================
    async loadSetorPedagogico() {
        document.getElementById('contentArea').innerHTML = this.renderIframeModule('setor-pedagogico');
    }

    // ============================================
    // MÉTODO AUXILIAR: RECARREGAR IFRAME DO SETOR PEDAGÓGICO
    // ============================================
    recarregarSetorPedagogico() { this.recarregarIframe('setor-pedagogico'); }
    abrirSetorPedagogicoNovaAba() { this.abrirIframeNovaAba('setor-pedagogico'); }


    // ============================================================================
    // 📱 MÉTODOS DA BOTTOM NAVIGATION E MENU MOBILE
    // ============================================================================

    /**
     * Atualiza o estado ativo da bottom navigation
     */
    updateBottomNav(section) {
        // Remove ativo de todos
        document.querySelectorAll('.bottom-nav-item').forEach(item => {
            item.classList.remove('active');
        });
        
        // Adiciona ativo ao item correspondente
        const activeItem = document.querySelector(`.bottom-nav-item[data-section="${section}"]`);
        if (activeItem) {
            activeItem.classList.add('active');
        }
    }

    /**
     * Abre o menu completo (bottom sheet)
     */
    abrirMenuCompleto() {
        const overlay = document.getElementById('mobileMenuOverlay');
        const sheet = document.getElementById('mobileMenuSheet');
        
        if (!overlay || !sheet) return;
        
        // 🔥 Popular dados do usuário
        const userData = JSON.parse(localStorage.getItem('user_data') || '{}');
        const nomeEl = document.getElementById('mobileMenuNome');
        const emailEl = document.getElementById('mobileMenuEmail');
        const avatarEl = document.getElementById('mobileMenuAvatar');
        const roleEl = document.getElementById('mobileMenuRole');
        
        if (nomeEl) nomeEl.textContent = userData.nome || 'Administrador';
        if (emailEl) emailEl.textContent = userData.email || 'admin@iemasaoluiscentro.net';
        
        // 🔥 Badge de role (Super Admin / Admin)
        if (roleEl) {
            if (userData.role === 'super_admin') {
                roleEl.innerHTML = '<i class="fas fa-crown"></i> Super Admin';
                roleEl.style.background = 'linear-gradient(135deg, #6366f1, #8b5cf6)';
            } else if (userData.role === 'admin') {
                roleEl.innerHTML = '<i class="fas fa-user-shield"></i> Admin';
                roleEl.style.background = 'linear-gradient(135deg, #3b82f6, #2563eb)';
            } else {
                roleEl.style.display = 'none';
            }
        }
        
        // 🔥 Avatar com FOTO DE PERFIL
        if (avatarEl) {
            // Tentar pegar foto do user_data primeiro
            if (userData.fotoPerfil) {
                avatarEl.innerHTML = `<img src="${userData.fotoPerfil}" alt="Avatar">`;
            } else {
                // Se não tiver, buscar da API
                this.carregarFotoNoMenuMobile(avatarEl);
            }
        }
        
        // Construir lista
        this.construirMenuMobile();
        
        // Mostrar
        overlay.classList.add('active');
        sheet.classList.add('active');
        document.body.style.overflow = 'hidden';
    }

    /**
     * 🔥 Busca a foto de perfil e coloca no menu mobile
     */
    async carregarFotoNoMenuMobile(avatarEl) {
        try {
            const token = localStorage.getItem('auth_token');
            const response = await fetch('/api/perfil/me', {
                headers: { 'Authorization': `Bearer ${token}` }
            });
            
            const data = await response.json();
            
            if (data.success && data.perfil && data.perfil.fotoPerfil) {
                avatarEl.innerHTML = `<img src="${data.perfil.fotoPerfil}" alt="Avatar">`;
                
                // Salvar no localStorage para não buscar toda vez
                const userData = JSON.parse(localStorage.getItem('user_data') || '{}');
                userData.fotoPerfil = data.perfil.fotoPerfil;
                localStorage.setItem('user_data', JSON.stringify(userData));
            } else {
                // Se não tiver foto, mostrar iniciais
                const userData = JSON.parse(localStorage.getItem('user_data') || '{}');
                const iniciais = (userData.nome || 'A').split(' ').map(n => n[0]).join('').substring(0, 2).toUpperCase();
                avatarEl.innerHTML = `<span>${iniciais}</span>`;
            }
        } catch (error) {
            console.error('Erro ao carregar foto:', error);
            // Fallback: iniciais
            const userData = JSON.parse(localStorage.getItem('user_data') || '{}');
            const iniciais = (userData.nome || 'A').split(' ').map(n => n[0]).join('').substring(0, 2).toUpperCase();
            avatarEl.innerHTML = `<span>${iniciais}</span>`;
        }
    }

    /**
     * Fecha o menu completo
     */
    fecharMenuCompleto() {
        const overlay = document.getElementById('mobileMenuOverlay');
        const sheet = document.getElementById('mobileMenuSheet');
        
        if (overlay) overlay.classList.remove('active');
        if (sheet) sheet.classList.remove('active');
        document.body.style.overflow = '';
        
        // Limpar busca
        const search = document.getElementById('mobileMenuSearch');
        if (search) search.value = '';
    }


    /**
     * Confirma e executa o reset de acessos (movido para o menu mobile)
     */
    async confirmarResetAcessos() {
        const confirmar = await this.confirmar(
            '⚠️ RESET DE ACESSOS',
            `Você está prestes a <strong>resetar os acessos de TODOS os usuários</strong> (exceto Super Admins).<br><br>
            <span style="color: #f59e0b;">Isso significa que:</span>
            <ul style="text-align: left; margin-top: 10px;">
                <li>✅ Todos receberão uma notificação</li>
                <li>✅ Serão desconectados imediatamente</li>
                <li>✅ Precisarão fazer login novamente</li>
                <li>❌ Esta ação <strong>NÃO PODE SER DESFEITA</strong></li>
            </ul>
            <br>
            <strong>Deseja continuar?</strong>`
        );
        
        if (!confirmar) return;
        
        try {
            this.showToast('🔄 Resetando acessos...', 'info');
            
            const token = localStorage.getItem('auth_token');
            const response = await fetch('/api/admin/reset-access', {
                method: 'POST',
                headers: {
                    'Authorization': `Bearer ${token}`,
                    'Content-Type': 'application/json'
                }
            });
            
            const data = await response.json();
            
            if (data.success) {
                this.showToast(`✅ ${data.totalAfetados} usuários foram desconectados!`, 'success');
                
                // Mostrar detalhes
                if (typeof this.mostrarNotificacaoSistema === 'function') {
                    this.mostrarNotificacaoSistema(
                        'success',
                        '✅ Reset Concluído',
                        `${data.totalAfetados} usuários foram afetados. Todos precisarão fazer login novamente.`,
                        6000
                    );
                }
            } else {
                throw new Error(data.error || 'Erro ao resetar');
            }
        } catch (error) {
            console.error('❌ Erro:', error);
            this.showToast('❌ ' + error.message, 'error');
        }
    }

    construirMenuMobile() {
        const list = document.getElementById('mobileMenuList');
        if (!list) return;

        const sidebarNav = document.querySelector('#sidebar .sidebar-nav');
        if (!sidebarNav) {
            list.innerHTML = '<div style="padding:20px;color:#ef4444;">Erro: sidebar não encontrado.</div>';
            return;
        }

        // Ícones por seção (para o caso de precisarmos mapear)
        // Se você quiser que o ícone venha 100% do desktop, basta pegar
        // o próprio <i class="..."> do sidebar — é o que fazemos abaixo.
        let html = '';

        sidebarNav.querySelectorAll(':scope > li').forEach(li => {

            // ── TÍTULO DE GRUPO (Principal, Acadêmico, Setores, Sistema) ──
            if (li.classList.contains('nav-section-title')) {
                const texto = (li.textContent || '').trim();
                const dot = li.querySelector('.nav-section-dot');
                const cor = dot?.getAttribute('data-color') || '#3b82f6';

                html += `
                    <div class="mobile-menu-category">
                        <span style="display:inline-block;width:8px;height:8px;border-radius:50%;background:${cor};margin-right:8px;vertical-align:middle;"></span>
                        ${texto}
                    </div>
                `;
                return;
            }

            // ── ITEM DE NAVEGAÇÃO ──
            const link = li.querySelector('.nav-link');
            if (!link) return;

            // Ícone: pega a classe completa do <i> do desktop
            const iconEl = link.querySelector('i');
            const iconClass = iconEl ? iconEl.className : 'fas fa-circle';

            // Rótulo: texto do <span>
            const labelEl = link.querySelector('span');
            const label = labelEl ? labelEl.textContent.trim() : (link.textContent || '').trim();

            // Destino:
            //   - se tem data-section → seção interna (switchSection)
            //   - se tem href → link externo (nova aba / navegação)
            const section = link.dataset.section;
            const href = link.getAttribute('href');

            if (section) {
                html += `
                    <button type="button"
                            class="mobile-menu-item"
                            data-section="${section}"
                            onclick="admin.selecionarMenuMobile('${section}', this)">
                        <i class="${iconClass}"></i>
                        <span>${label}</span>
                    </button>
                `;
            } else if (href && href !== '#') {
                const target = link.getAttribute('target') === '_blank' ? ' target="_blank"' : '';
                html += `
                    <a class="mobile-menu-item"
                    href="${href}"${target}
                    onclick="admin.fecharMenuCompleto()">
                        <i class="${iconClass}"></i>
                        <span>${label}</span>
                    </a>
                `;
            }
        });

        list.innerHTML = html;
    }

    selecionarMenuMobile(section, element) {
        this.fecharMenuCompleto();

        setTimeout(() => {
            this.switchSection(section);

            // Os 4 atalhos fixos do bottom nav
            const PRIMARY = ['dashboard', 'usuarios', 'provas', 'turmas'];

            document.querySelectorAll('.bottom-nav-item').forEach(item => item.classList.remove('active'));

            if (PRIMARY.includes(section)) {
                document.querySelector(`.bottom-nav-item[data-section="${section}"]`)?.classList.add('active');
            } else {
                // Se não é um atalho, marca "Menu" como ativo
                document.querySelector('.bottom-nav-item[data-section="menu"]')?.classList.add('active');
            }
        }, 300);
    }

    filtrarMenuMobile(termo) {
        const list = document.getElementById('mobileMenuList');
        if (!list) return;

        const t = (termo || '').toLowerCase().trim();

        if (!t) {
            // Reconstroi tudo do zero (garante sincronia com o desktop)
            this.construirMenuMobile();
            return;
        }

        // Esconde itens que não batem
        list.querySelectorAll('.mobile-menu-item').forEach(item => {
            const txt = (item.textContent || '').toLowerCase();
            item.style.display = txt.includes(t) ? 'flex' : 'none';
        });

        // Esconde categorias que ficaram sem itens visíveis
        list.querySelectorAll('.mobile-menu-category').forEach(cat => {
            let prox = cat.nextElementSibling;
            let temVisivel = false;
            while (prox && !prox.classList.contains('mobile-menu-category')) {
                if (prox.classList.contains('mobile-menu-item') && prox.style.display !== 'none') {
                    temVisivel = true;
                    break;
                }
                prox = prox.nextElementSibling;
            }
            cat.style.display = temVisivel ? 'block' : 'none';
        });
    }

}

// ============================================================================
// TABLETS - INTEGRAÇÃO COM ABA DO ADMIN
// ============================================================================
document.addEventListener('DOMContentLoaded', () => {
    const tabletsTab = document.getElementById('tablets-tab');
    if (tabletsTab) {
        tabletsTab.addEventListener('shown.bs.tab', () => {
            if (typeof window.inicializarModuloTablets === 'function') {
                window.inicializarModuloTablets();
            }
        });
    }
});

// ============================================
// FUNÇÕES DE FORMATAÇÃO GLOBAIS
// ============================================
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

// ============================================
// FUNÇÕES GLOBAIS PARA MODAIS
// ============================================
function closeModal() { 
    if (admin) admin.closeModal(); 
}

function closeConfirmModal() { 
    if (admin) admin.closeConfirmModal(); 
}

// ============================================
// INICIALIZAÇÃO
// ============================================
let admin;
if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => {
        admin = new AdminPanel();
        window.admin = admin;
    });
} else {
    admin = new AdminPanel();
    window.admin = admin;
}

console.log('✅ admin.js carregado com todas as funcionalidades');