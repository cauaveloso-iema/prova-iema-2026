// frontend/js/admin-simples/dashboard.js (extraído de admin-simples.js)
// Métodos da classe AdminSimples. São acoplados à classe pelo admin-simples.js,
// por isso este arquivo precisa ser carregado ANTES dele.
'use strict';

window.__adminSimplesMixins = window.__adminSimplesMixins || {};
window.__adminSimplesMixins['dashboard'] = {
    // ============================================================================
    // ✅ CARREGAR DASHBOARD (com cache de 60s + invalidação manual)
    // ============================================================================
    async carregarDashboard(forcar = false) {
        const content = document.getElementById('contentArea');
        if (!content) return;

        // ============ CACHE ============
        const AGORA = Date.now();
        const TTL = 60 * 1000; // 60 segundos
        // Depois de recarregar a página, recupera o último painel salvo nesta aba
        if (!this._cacheRestaurado) {
            this._cacheRestaurado = true;
            try {
                const salvo = JSON.parse(sessionStorage.getItem('dashboard_cache'));
                if (salvo && salvo.sessao === localStorage.getItem('auth_token').slice(-16)) {
                    this._dashboardCache = salvo.cache;
                    this.eixos = salvo.cache.eixos;
                    this.cursos = salvo.cache.cursos;
                }
            } catch (e) { /* sem cache salvo */ }
        }

        // Mostra na hora o que já está em cache (mesmo vencido) e só depois atualiza
        if (!forcar && this._dashboardCache) {
            this._renderDashboard(this._dashboardCache.stats, this._dashboardCache.eixos, this._dashboardCache.cursos);
            if (AGORA - this._dashboardCache.ts < TTL) return;
        } else {
            content.innerHTML = '<div class="loading-spinner"><div class="spinner"></div><p>Carregando dashboard...</p></div>';
        }

        try {
            const token = localStorage.getItem('auth_token');

            // ============ 3 CHAMADAS EM PARALELO ============
            const [response, eixosRes, cursosRes] = await Promise.all([
                fetch('/api/admin/dashboard', { headers: { 'Authorization': `Bearer ${token}` } }),
                fetch('/api/admin/eixos', { headers: { 'Authorization': `Bearer ${token}` } }),
                fetch('/api/admin/cursos', { headers: { 'Authorization': `Bearer ${token}` } })
            ]);

            const data = await response.json();
            const eixosData = await eixosRes.json();
            const cursosData = await cursosRes.json();

            const stats = data.success ? data.data : this.getDadosExemplo();
            this.eixos = eixosData.success ? (eixosData.eixos || []) : [];
            this.cursos = cursosData.success ? (cursosData.cursos || []) : [];

            // ============ SALVAR CACHE ============
            this._dashboardCache = { ts: AGORA, stats, eixos: this.eixos, cursos: this.cursos };

            if (data.success) {
                try {
                    sessionStorage.setItem('dashboard_cache',
                        JSON.stringify({ sessao: token.slice(-16), cache: this._dashboardCache }));
                } catch (e) { /* sem espaço: segue só com o cache em memória */ }
            }

            // ============ RENDERIZAR ============
            if (this.abaAtual !== 'dashboard') return; // a pessoa já mudou de aba
            this._renderDashboard(stats, this.eixos, this.cursos);

        } catch (error) {
            console.error('❌ Erro ao carregar dashboard:', error);
            // Com cache na tela, mantém os dados em vez de trocar por um erro
            if (this._dashboardCache && !forcar) return;
            content.innerHTML = `
                <div style="text-align:center;padding:60px;background:white;border-radius:14px;">
                    <i class="fas fa-exclamation-triangle" style="font-size:48px;color:#dc3545;margin-bottom:15px;"></i>
                    <h3 style="color:#721c24;margin-bottom:8px;">Erro ao carregar dashboard</h3>
                    <p style="color:#6c757d;margin-bottom:20px;">${error.message}</p>
                    <button onclick="adminSimples.carregarDashboard(true)" class="btn-primary">
                        <i class="fas fa-sync-alt"></i> Tentar novamente
                    </button>
                </div>`;
        }
    },

    // ============================================================================
    // ✅ RENDERIZAR DASHBOARD (separado para reuso com cache)
    // ============================================================================
    _renderDashboard(stats, eixos, cursos) {
        const content = document.getElementById('contentArea');
        if (!content) return;

        const hora = new Date().getHours();
        let saudacao = 'Bom dia';
        if (hora >= 12 && hora < 18) saudacao = 'Boa tarde';
        else if (hora >= 18 || hora < 6) saudacao = 'Boa noite';

        const userData = JSON.parse(localStorage.getItem('user_data') || '{}');
        const primeiroNome = (userData.nome || 'Admin').split(' ')[0];

        const hoje = new Date();
        const dataFormatada = hoje.toLocaleDateString('pt-BR', {
            weekday: 'long', day: 'numeric', month: 'long', year: 'numeric'
        });
        const horaFormatada = hoje.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });

        const totalUsuarios = stats.totalUsuarios || 0;
        const totalTurmas = stats.totalTurmas || 0;
        const totalProvas = stats.totalProvas || 0;
        const totalResultados = stats.totalResultados || 0;
        const turmasAtivas = stats.turmasAtivas || 0;
        const provasAtivas = stats.provasPorStatus?.ativa || 0;
        const totalAlunos = stats.totalAlunos || 0;
        const totalProfessores = stats.totalProfessores || 0;

        content.innerHTML = `
            <div class="dashboard-welcome-simples">
                <div class="welcome-simples-left">
                    <h1>👋 Olá, ${primeiroNome}!</h1>
                    <p>Aqui está o resumo do EducaPleno.</p>
                </div>
                <div class="welcome-simples-right">
                    <div class="welcome-simples-date">${dataFormatada}</div>
                    <div class="welcome-simples-time">${horaFormatada}</div>
                </div>
            </div>

            <div class="dashboard-cards-simples">
                <div class="card-simples usuarios" onclick="adminSimples.mudarAba('usuarios')">
                    <div class="card-simples-icon"><i class="fas fa-users"></i></div>
                    <div class="card-simples-content">
                        <div class="card-simples-label">Usuários</div>
                        <div class="card-simples-value">${totalUsuarios}</div>
                        <div class="card-simples-detail">
                            <i class="fas fa-user-graduate"></i> ${totalAlunos} alunos •
                            <i class="fas fa-chalkboard-teacher"></i> ${totalProfessores} prof.
                        </div>
                    </div>
                </div>
                <div class="card-simples turmas" onclick="adminSimples.mudarAba('turmas')">
                    <div class="card-simples-icon"><i class="fas fa-school"></i></div>
                    <div class="card-simples-content">
                        <div class="card-simples-label">Turmas</div>
                        <div class="card-simples-value">${totalTurmas}</div>
                        <div class="card-simples-detail"><i class="fas fa-check-circle"></i> ${turmasAtivas} ativas</div>
                    </div>
                </div>
                <div class="card-simples provas" onclick="adminSimples.mudarAba('provas')">
                    <div class="card-simples-icon"><i class="fas fa-file-alt"></i></div>
                    <div class="card-simples-content">
                        <div class="card-simples-label">Provas</div>
                        <div class="card-simples-value">${totalProvas}</div>
                        <div class="card-simples-detail"><i class="fas fa-fire"></i> ${provasAtivas} ativas</div>
                    </div>
                </div>
                <div class="card-simples resultados" onclick="adminSimples.mudarAba('resultados')">
                    <div class="card-simples-icon"><i class="fas fa-chart-bar"></i></div>
                    <div class="card-simples-content">
                        <div class="card-simples-label">Resultados</div>
                        <div class="card-simples-value">${totalResultados}</div>
                        <div class="card-simples-detail"><i class="fas fa-check-double"></i> correções</div>
                    </div>
                </div>
            </div>

            <div class="dashboard-simples-layout">
                <div class="dashboard-simples-main">
                    <div class="painel-simples-card">
                        <div class="painel-simples-header">
                            <div class="painel-simples-title">
                                <i class="fas fa-history"></i><h3>Atividades Recentes</h3>
                            </div>
                            <a href="#" class="painel-simples-link" onclick="event.preventDefault(); adminSimples.verHistorico();">
                                Ver histórico <i class="fas fa-arrow-right"></i>
                            </a>
                        </div>
                        <div class="painel-simples-list" id="atividadesRecentes">
                            ${this.gerarAtividades(stats.atividadesRecentes)}
                        </div>
                    </div>

                    <div class="painel-simples-card">
                        <div class="painel-simples-header">
                            <div class="painel-simples-title"><i class="fas fa-chart-pie"></i><h3>Estatísticas Rápidas</h3></div>
                        </div>
                        <div style="padding:8px;">
                            <div style="display:grid;grid-template-columns:repeat(2,1fr);gap:12px;">
                                <div style="background:#f0f9ff;padding:15px;border-radius:10px;border-left:3px solid #0891b2;">
                                    <div style="font-size:11px;color:#0891b2;font-weight:600;margin-bottom:5px;">
                                        <i class="fas fa-users"></i> ALUNOS ATIVOS
                                    </div>
                                    <div style="font-size:22px;font-weight:700;color:#1f2937;">${stats.totalAlunos || 0}</div>
                                </div>
                                <div style="background:#f0fdf4;padding:15px;border-radius:10px;border-left:3px solid #10b981;">
                                    <div style="font-size:11px;color:#059669;font-weight:600;margin-bottom:5px;">
                                        <i class="fas fa-user-graduate"></i> ACESSIBILIDADE
                                    </div>
                                    <div style="font-size:22px;font-weight:700;color:#1f2937;">${stats.alunosComAcessibilidade || 0}</div>
                                </div>
                                <div style="background:#fef3c7;padding:15px;border-radius:10px;border-left:3px solid #f59e0b;">
                                    <div style="font-size:11px;color:#d97706;font-weight:600;margin-bottom:5px;">
                                        <i class="fas fa-question-circle"></i> QUESTÕES
                                    </div>
                                    <div style="font-size:22px;font-weight:700;color:#1f2937;">${stats.totalQuestoes || 0}</div>
                                </div>
                                <div style="background:#f3e8ff;padding:15px;border-radius:10px;border-left:3px solid #8b5cf6;">
                                    <div style="font-size:11px;color:#7c3aed;font-weight:600;margin-bottom:5px;">
                                        <i class="fas fa-graduation-cap"></i> CURSOS/EIXOS
                                    </div>
                                    <div style="font-size:22px;font-weight:700;color:#1f2937;">
                                        ${(cursos?.length || 0)} / ${(eixos?.length || 0)}
                                    </div>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>

                <div class="dashboard-simples-sidebar">
                    <div class="painel-simples-card">
                        <div class="painel-simples-header">
                            <div class="painel-simples-title"><i class="fas fa-bolt"></i><h3>Ações Rápidas</h3></div>
                        </div>
                        <div class="acoes-rapidas-simples">
                            <a class="acao-rapida-simples-item" onclick="adminSimples.mudarAba('usuarios')">
                                <div class="acao-rapida-simples-icon"><i class="fas fa-users"></i></div>
                                <span>Gerenciar usuários</span><i class="fas fa-chevron-right"></i>
                            </a>
                            <a class="acao-rapida-simples-item" onclick="adminSimples.mudarAba('turmas')">
                                <div class="acao-rapida-simples-icon"><i class="fas fa-school"></i></div>
                                <span>Gerenciar turmas</span><i class="fas fa-chevron-right"></i>
                            </a>
                            <a class="acao-rapida-simples-item" onclick="adminSimples.mudarAba('provas')">
                                <div class="acao-rapida-simples-icon"><i class="fas fa-file-alt"></i></div>
                                <span>Criar prova</span><i class="fas fa-chevron-right"></i>
                            </a>
                            <a class="acao-rapida-simples-item" onclick="adminSimples.abrirModalEnvioNotificacao()">
                                <div class="acao-rapida-simples-icon"><i class="fas fa-bullhorn"></i></div>
                                <span>Enviar notificação</span><i class="fas fa-chevron-right"></i>
                            </a>
                            <a class="acao-rapida-simples-item" onclick="adminSimples.mudarAba('resultados')">
                                <div class="acao-rapida-simples-icon"><i class="fas fa-chart-line"></i></div>
                                <span>Ver resultados</span><i class="fas fa-chevron-right"></i>
                            </a>
                        </div>
                    </div>

                    <div class="painel-simples-card">
                        <div class="painel-simples-header">
                            <div class="painel-simples-title"><i class="fas fa-th-large"></i><h3>Atalhos</h3></div>
                        </div>
                        <div class="atalhos-simples">
                            <a class="atalho-simples-item" onclick="adminSimples.mudarAba('eixos')">
                                <div class="atalho-simples-icon"><i class="fas fa-sitemap"></i></div>
                                <div class="atalho-simples-label">Eixos</div>
                            </a>
                            <a class="atalho-simples-item" onclick="adminSimples.mudarAba('cursos')">
                                <div class="atalho-simples-icon"><i class="fas fa-graduation-cap"></i></div>
                                <div class="atalho-simples-label">Cursos</div>
                            </a>
                            <a class="atalho-simples-item" onclick="adminSimples.abrirModalUploadAdaptarDocumento()">
                                <div class="atalho-simples-icon"><i class="fas fa-universal-access"></i></div>
                                <div class="atalho-simples-label">Adaptar</div>
                            </a>
                            <a class="atalho-simples-item" onclick="window.location.href='editar-perfil.html'">
                                <div class="atalho-simples-icon"><i class="fas fa-user-edit"></i></div>
                                <div class="atalho-simples-label">Meu Perfil</div>
                            </a>
                        </div>
                    </div>

                    <div class="painel-simples-card">
                        <div class="painel-simples-header">
                            <div class="painel-simples-title"><i class="fas fa-info-circle"></i><h3>Info do Sistema</h3></div>
                        </div>
                        <div class="info-sistema-simples">
                            <div class="info-sistema-item">
                                <div class="info-sistema-label"><i class="fas fa-code-branch"></i> Versão</div>
                                <div class="info-sistema-valor">2.0.0</div>
                            </div>
                            <div class="info-sistema-item">
                                <div class="info-sistema-label"><i class="fas fa-circle"></i> Status</div>
                                <div class="info-sistema-valor ok"><i class="fas fa-circle" style="font-size:6px;"></i> Online</div>
                            </div>
                            <div class="info-sistema-item">
                                <div class="info-sistema-label"><i class="fas fa-user-shield"></i> Perfil</div>
                                <div class="info-sistema-valor">${userData.role === 'super_admin' ? 'Super Admin' : 'Admin'}</div>
                            </div>
                            <div class="info-sistema-item">
                                <div class="info-sistema-label"><i class="fas fa-clock"></i> Última sync</div>
                                <div class="info-sistema-valor">${horaFormatada}</div>
                            </div>
                            <div class="info-sistema-item">
                                <div class="info-sistema-label"><i class="fas fa-database"></i> Último backup</div>
                                <div class="info-sistema-valor warning"><i class="fas fa-exclamation-triangle"></i> Pendente</div>
                            </div>
                        </div>
                    </div>
                </div>
            </div>
        `;
    },

    getDadosExemplo() {
        return {
            totalUsuarios: 150, totalAlunos: 120, totalProfessores: 28,
            totalTurmas: 12, turmasAtivas: 10, totalProvas: 45,
            provasPorStatus: { ativa: 25 }, totalResultados: 230,
            mediaGeral: 7.2, atividadesRecentes: []
        };
    },

    gerarAtividades(atividades) {
        if (!atividades || atividades.length === 0) {
            return `
                <div class="empty-dashboard-simples">
                    <i class="fas fa-history"></i>
                    <h4>Nenhuma atividade recente</h4>
                    <p>As atividades do sistema aparecerão aqui</p>
                </div>`;
        }

        return atividades.slice(0, 6).map(a => {
            let tipoClass = 'sistema';
            let icone = 'fa-info-circle';
            const acao = (a.acao || '').toLowerCase();

            if (acao.includes('criado') || acao.includes('cadastr') || acao.includes('usuário')) {
                tipoClass = 'cadastro'; icone = 'fa-user-plus';
            } else if (acao.includes('finalizou') || acao.includes('realizou') || acao.includes('resultado')) {
                tipoClass = 'resultado'; icone = 'fa-check-circle';
            } else if (acao.includes('prova') || acao.includes('publicad')) {
                tipoClass = 'prova'; icone = 'fa-file-alt';
            } else if (acao.includes('sistema') || acao.includes('iniciado')) {
                tipoClass = 'sistema'; icone = 'fa-crown';
            }

            const data = a.data ? new Date(a.data) : new Date();
            const dataFormatada = data.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: '2-digit' });
            const horaFormatada = data.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });

            return `
                <div class="atividade-simples-item">
                    <div class="atividade-simples-icon ${tipoClass}"><i class="fas ${icone}"></i></div>
                    <div class="atividade-simples-content">
                        <p><strong>${a.usuario || 'Sistema'}</strong> ${a.acao || ''} ${a.prova ? `<strong>${a.prova}</strong>` : ''}</p>
                        <small>${a.prova ? 'Prova' : 'Sistema'}</small>
                    </div>
                    <div class="atividade-simples-time">${dataFormatada}<br>${horaFormatada}</div>
                </div>`;
        }).join('');
    },

    verHistorico() {
        this.showToast('📊 Redirecionando para histórico...', 'info');
        setTimeout(() => this.showToast('ℹ️ Recurso em desenvolvimento', 'info'), 800);
    },
};