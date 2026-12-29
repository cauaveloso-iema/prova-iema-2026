// ============================================================================
// MÓDULO DASHBOARD
// Arquivo: frontend/js/admin/dashboard-admin.js
// ============================================================================  

(function () {
    'use strict';

    const DASHBOARDadminModule = {  

    // ============ DASHBOARD ============


    // ============ GERAR ATIVIDADES RECENTES (VERSÃO MELHORADA) ============
    gerarAtividadesRecentes(atividades = []) {
        if (!atividades || atividades.length === 0) {
            return `
                <div class="activity-item">
                    <div class="activity-icon admin">
                        <i class="fas fa-crown"></i>
                    </div>
                    <div class="activity-content">
                        <p><strong>Sistema</strong> iniciado</p>
                        <small>${new Date().toLocaleString('pt-BR')}</small>
                    </div>
                    <span class="activity-badge sistema">Sistema</span>
                </div>
            `;
        }

        return atividades.map(ativ => {
            // Determinar tipo e ícone
            let tipoClass = 'usuario';
            let icone = 'fa-user-plus';
            let badgeClass = 'usuarios';
            let badgeText = 'Usuários';

            const tipo = (ativ.tipo || '').toLowerCase();
            const acao = (ativ.acao || '').toLowerCase();

            if (tipo === 'resultado' || acao.includes('finalizou') || acao.includes('realizou')) {
                tipoClass = 'resultado';
                icone = 'fa-check-circle';
                badgeClass = 'provas';
                badgeText = 'Provas';
            } else if (tipo === 'prova' || acao.includes('prova') || acao.includes('publicada')) {
                tipoClass = 'prova';
                icone = 'fa-file-alt';
                badgeClass = 'provas';
                badgeText = 'Provas';
            } else if (acao.includes('senha') || acao.includes('permissão') || acao.includes('permissao') || acao.includes('acesso')) {
                tipoClass = 'admin';
                icone = 'fa-key';
                badgeClass = 'seguranca';
                badgeText = 'Segurança';
            } else if (acao.includes('sistema') || acao.includes('iniciado')) {
                tipoClass = 'admin';
                icone = 'fa-crown';
                badgeClass = 'sistema';
                badgeText = 'Sistema';
            } else if (acao.includes('usuário') || acao.includes('usuario') || acao.includes('criado')) {
                tipoClass = 'usuario';
                icone = 'fa-user-plus';
                badgeClass = 'usuarios';
                badgeText = 'Usuários';
            }

            // Formatar data
            const data = ativ.data ? new Date(ativ.data) : new Date();
            const dataFormatada = data.toLocaleDateString('pt-BR', { 
                day: '2-digit', 
                month: '2-digit', 
                year: '2-digit' 
            });
            const horaFormatada = data.toLocaleTimeString('pt-BR', { 
                hour: '2-digit', 
                minute: '2-digit' 
            });

            return `
                <div class="activity-item">
                    <div class="activity-icon ${tipoClass}">
                        <i class="fas ${icone}"></i>
                    </div>
                    <div class="activity-content">
                        <p><strong>${ativ.acao || 'Ação'}</strong></p>
                        <small>${ativ.usuario || 'Sistema'}${ativ.prova ? ` - ${ativ.prova}` : ''}</small>
                    </div>
                    <div style="text-align:right; display:flex; flex-direction:column; align-items:flex-end; gap:4px;">
                        <span class="activity-time">${dataFormatada}, ${horaFormatada}</span>
                        <span class="activity-badge ${badgeClass}">${badgeText}</span>
                    </div>
                </div>
            `;
        }).join('');
    },

    // ============ LOAD DASHBOARD ============
    async loadDashboard() {
        const contentArea = document.getElementById('contentArea');
        
        try {
            const response = await fetch(`${this.apiBase}/dashboard`, {
                headers: { 
                    'Authorization': `Bearer ${localStorage.getItem('auth_token')}` 
                }
            });
            
            const data = await response.json();
            const stats = data.success ? data.data : this.getDadosExemplo();

            // Saudação dinâmica
            const hora = new Date().getHours();
            let saudacao = 'Bom dia';
            if (hora >= 12 && hora < 18) saudacao = 'Boa tarde';
            else if (hora >= 18 || hora < 6) saudacao = 'Boa noite';
            
            const userData = JSON.parse(localStorage.getItem('user_data') || '{}');
            const primeiroNome = (userData.nome || 'Admin').split(' ')[0];

            const hoje = new Date();
            const dataFormatada = hoje.toLocaleDateString('pt-BR', { 
                weekday: 'long', 
                day: 'numeric', 
                month: 'long', 
                year: 'numeric' 
            });
            const horaFormatada = hoje.toLocaleTimeString('pt-BR', { 
                hour: '2-digit', 
                minute: '2-digit' 
            });

            // MONTAR LISTA DE TODOS OS PERFIS
            const todosPerfis = [
                { id: 'total-alunos', label: 'Alunos', valor: stats.totalAlunos, icone: '👨‍🎓', cor: '#10b981' },
                { id: 'total-professores', label: 'Professores', valor: stats.totalProfessores, icone: '👨‍🏫', cor: '#f59e0b' },
                { id: 'total-admins', label: 'Admins', valor: stats.totalAdmins, icone: '👑', cor: '#8b5cf6' },
                { id: 'total-setor-pedagogico', label: 'Setor Pedagógico', valor: stats.totalSetorPedagogico, icone: '👩‍🏫', cor: '#a855f7' },
                { id: 'total-coordenacao-patio', label: 'Coord. Pátio', valor: stats.totalCoordenacaoPatio, icone: '🏃', cor: '#f97316' },
                { id: 'total-cozinha', label: 'Cozinha', valor: stats.totalCozinha, icone: '🍽️', cor: '#059669' },
                { id: 'total-gestao-geral', label: 'Gestão Geral', valor: stats.totalGestaoGeral, icone: '📊', cor: '#1e40af' },
                { id: 'total-enfermaria', label: 'Enfermaria', valor: stats.totalEnfermaria, icone: '🏥', cor: '#0891b2' },
                { id: 'total-supervisao', label: 'Supervisão', valor: stats.totalSupervisao, icone: '🛡️', cor: '#1e3a8a' },
                { id: 'total-psicologia', label: 'Psicologia', valor: stats.totalPsicologia, icone: '🧠', cor: '#0d9488' },
                { id: 'total-assistente-social', label: 'Assistente Social', valor: stats.totalAssistenteSocial, icone: '🤝', cor: '#7c3aed' },
                { id: 'total-protagonismo', label: 'Protagonismo', valor: stats.totalProtagonismo, icone: '⭐', cor: '#ea580c' },
                { id: 'total-biblioteca', label: 'Biblioteca', valor: stats.totalBiblioteca, icone: '📚', cor: '#0ea5e9' },
                { id: 'total-secretaria', label: 'Secretaria', valor: stats.totalSecretaria, icone: '🎓', cor: '#10b981' },
                { id: 'total-gestao-adm', label: 'Gestão ADM', valor: stats.totalGestaoAdm, icone: '🧑‍💼', cor: '#4f46e5' },
                { id: 'total-recepcao', label: 'Recepção', valor: stats.totalRecepcao, icone: '🛎️', cor: '#0891b2' },
            ];

            contentArea.innerHTML = `
                <!-- HEADER DE SAUDAÇÃO -->
                <div class="dashboard-welcome">
                    <div class="welcome-left">
                        <h1>${saudacao}, ${primeiroNome}! 👋</h1>
                        <p>Aqui está um resumo do EducaPleno.</p>
                    </div>
                    <div class="welcome-right">
                        <div class="welcome-date">${dataFormatada}</div>
                        <div class="welcome-time"><strong>${horaFormatada}</strong></div>
                    </div>
                </div>

                <!-- LAYOUT EM 2 COLUNAS -->
                <div class="dashboard-layout">
                    
                    <!-- COLUNA PRINCIPAL -->
                    <div class="dashboard-main">
                        
                        <!-- CARD DE USUÁRIOS COM TODOS OS PERFIS -->
                        <div class="dash-card-full">
                            <div class="dash-card-full-header">
                                <div class="dash-card-full-title">
                                    <div class="dash-card-icon blue">
                                        <i class="fas fa-users"></i>
                                    </div>
                                    <div>
                                        <h3>Total de Usuários</h3>
                                        <p>Distribuição por perfil no sistema</p>
                                    </div>
                                </div>
                                <div class="dash-card-full-value">
                                    <span id="total-usuarios">${stats.totalUsuarios || 0}</span>
                                    <small>usuários no total</small>
                                </div>
                            </div>
                            
                            <!-- GRID DE PERFIS -->
                            <div class="perfis-grid">
                                ${todosPerfis.map(perfil => `
                                    <div class="perfil-item" style="border-left-color: ${perfil.cor};">
                                        <div class="perfil-icon">${perfil.icone}</div>
                                        <div class="perfil-info">
                                            <div class="perfil-label">${perfil.label}</div>
                                            <div class="perfil-value" id="${perfil.id}">${perfil.valor || 0}</div>
                                        </div>
                                    </div>
                                `).join('')}
                            </div>
                        </div>

                        <!-- CARDS EM LINHA -->
                        <div class="dashboard-stats-row">
                            <div class="dash-card dash-card-online" onclick="admin.abrirModalUsuariosOnline()" style="cursor: pointer;" title="Clique para ver quem está online">
                                <div class="dash-card-icon online-pulse">
                                    <i class="fas fa-signal"></i>
                                </div>
                                <div class="dash-card-content">
                                    <div class="dash-card-label">Usuários Online</div>
                                    <div class="dash-card-value" id="usuarios-online">${stats.usuariosOnline || 0}</div>
                                    <div class="dash-card-details">
                                        <span><i class="fas fa-circle" style="font-size:6px;"></i> Ativos agora</span>
                                        <span><i class="fas fa-mobile-alt"></i> <strong id="usuarios-online-app">${stats.usuariosOnlineApp || 0}</strong> no app</span>
                                    </div>
                                </div>
                            </div>

                            <div class="dash-card dash-card-historico" onclick="admin.abrirModalHistoricoConexoes()" style="cursor: pointer;" title="Clique para ver o histórico de conexões">
                                <div class="dash-card-icon history-pulse">
                                    <i class="fas fa-history"></i>
                                </div>
                                <div class="dash-card-content">
                                    <div class="dash-card-label">Histórico de Conexões</div>
                                    <div class="dash-card-value" id="total-conexoes-hoje">${stats.totalConexoesHoje || 0}</div>
                                    <div class="dash-card-details">
                                        <span><i class="fas fa-calendar-day"></i> conexões hoje</span>
                                        <span><i class="fas fa-chart-line"></i> <strong>${stats.mediaConexoesDiarias || 0}</strong> média/dia</span>
                                    </div>
                                </div>
                            </div>

                            <div class="dash-card dash-card-turmas">
                                <div class="dash-card-icon green">
                                    <i class="fas fa-school"></i>
                                </div>
                                <div class="dash-card-content">
                                    <div class="dash-card-label">Turmas</div>
                                    <div class="dash-card-value" id="total-turmas">${stats.totalTurmas || 0}</div>
                                    <div class="dash-card-details">
                                        <span><i class="fas fa-check-circle"></i> <strong id="turmas-ativas">${stats.turmasAtivas || 0}</strong> ativas</span>
                                        <span><i class="fas fa-wheelchair"></i> <strong id="alunos-acessibilidade">${stats.alunosComAcessibilidade || 0}</strong> acessib.</span>
                                    </div>
                                </div>
                            </div>

                            <div class="dash-card dash-card-provas">
                                <div class="dash-card-icon orange">
                                    <i class="fas fa-file-alt"></i>
                                </div>
                                <div class="dash-card-content">
                                    <div class="dash-card-label">Provas</div>
                                    <div class="dash-card-value" id="total-provas">${stats.totalProvas || 0}</div>
                                    <div class="dash-card-details">
                                        <span><i class="fas fa-check-circle"></i> <strong id="provas-ativas">${stats.provasPorStatus?.ativa || 0}</strong> ativas</span>
                                        <span><i class="fas fa-clock"></i> <strong id="provas-rascunho">${stats.provasPorStatus?.rascunho || 0}</strong> rascunhos</span>
                                    </div>
                                </div>
                            </div>

                            <div class="dash-card dash-card-questoes">
                                <div class="dash-card-icon cyan">
                                    <i class="fas fa-question-circle"></i>
                                </div>
                                <div class="dash-card-content">
                                    <div class="dash-card-label">Questões</div>
                                    <div class="dash-card-value" id="total-questoes">${stats.totalQuestoes || 0}</div>
                                    <div class="dash-card-details">
                                        <span><i class="fas fa-chart-bar"></i> <strong id="total-resultados">${stats.totalResultados || 0}</strong> resultados</span>
                                    </div>
                                </div>
                            </div>
                        </div>

                        <!-- GRÁFICOS -->
                        <div class="dashboard-charts-row">
                            <div class="dash-chart-card">
                                <div class="dash-chart-header">
                                    <div class="dash-chart-title">
                                        <i class="fas fa-chart-bar"></i>
                                        <h3>Novos Usuários por Mês</h3>
                                    </div>
                                    <select class="dash-chart-filter" id="filtroAnoUsuarios">
                                        <option value="2026">2026</option>
                                        <option value="2025">2025</option>
                                    </select>
                                </div>
                                <div class="dash-chart-body">
                                    <canvas id="grafico-usuarios"></canvas>
                                </div>
                            </div>

                            <div class="dash-chart-card">
                                <div class="dash-chart-header">
                                    <div class="dash-chart-title">
                                        <i class="fas fa-chart-pie"></i>
                                        <h3>Status das Provas</h3>
                                    </div>
                                    <select class="dash-chart-filter" id="filtroTipoProvas">
                                        <option value="todos">Todos os tipos</option>
                                        <option value="ativas">Ativas</option>
                                        <option value="rascunhos">Rascunhos</option>
                                    </select>
                                </div>
                                <div class="dash-chart-body">
                                    ${stats.totalProvas === 0 ? `
                                        <div class="dash-empty-state">
                                            <div class="dash-empty-icon">
                                                <i class="fas fa-file-alt"></i>
                                            </div>
                                            <h4>Nenhuma prova cadastrada</h4>
                                            <p>Crie sua primeira prova para acompanhar os resultados aqui.</p>
                                            <button class="btn-create-first-prova" onclick="admin.switchSection('nova-prova')">
                                                <i class="fas fa-plus"></i> Criar Prova
                                            </button>
                                        </div>
                                    ` : `
                                        <canvas id="grafico-provas"></canvas>
                                    `}
                                </div>
                            </div>
                        </div>

                        <!-- ATIVIDADES RECENTES -->
                        <div class="dash-activity-card">
                            <div class="dash-activity-header">
                                <div class="dash-activity-title">
                                    <i class="fas fa-history"></i>
                                    <h3>Atividades Recentes</h3>
                                </div>
                                <a href="#" class="dash-activity-link" onclick="event.preventDefault(); admin.verHistoricoCompleto();">
                                    Ver todo o histórico <i class="fas fa-arrow-right"></i>
                                </a>
                            </div>
                            <div class="dash-activity-list" id="atividades-recentes">
                                ${this.gerarAtividadesRecentes(stats.atividadesRecentes)}
                            </div>
                        </div>
                    </div>

                    <!-- COLUNA LATERAL -->
                    <div class="dashboard-sidebar">
                        <!-- SEGURANÇA DA CONTA -->
                        <div class="dash-sidebar-card">
                            <div class="dash-sidebar-header">
                                <div class="dash-sidebar-title">
                                    <i class="fas fa-shield-alt"></i>
                                    <h3>Segurança da Conta</h3>
                                </div>
                                <i class="fas fa-chevron-right" style="color:#9ca3af; font-size:12px;"></i>
                            </div>
                            <div class="dash-sidebar-body">
                                <div class="security-item">
                                    <div class="security-item-left">
                                        <i class="fas fa-lock" style="color:#10b981;"></i>
                                        <span>Senha</span>
                                    </div>
                                    <span class="security-status ok">
                                        <i class="fas fa-circle" style="font-size:6px;"></i> Protegida
                                    </span>
                                </div>
                                <div class="security-item">
                                    <div class="security-item-left">
                                        <i class="fas fa-shield-alt" style="color:#10b981;"></i>
                                        <span>Autenticação em 2 etapas</span>
                                    </div>
                                    <span class="security-status ok">
                                        <i class="fas fa-circle" style="font-size:6px;"></i> Ativada
                                    </span>
                                </div>
                                <div class="security-item">
                                    <div class="security-item-left">
                                        <i class="fas fa-clock" style="color:#6b7280;"></i>
                                        <span>Último acesso</span>
                                    </div>
                                    <span class="security-status neutral">${horaFormatada}</span>
                                </div>
                            </div>
                            <div class="dash-sidebar-footer">
                                <button class="btn-manage-security" onclick="admin.switchSection('configuracoes')">
                                    <i class="fas fa-cog"></i> Gerenciar segurança
                                </button>
                            </div>
                        </div>

                        <!-- AÇÕES RÁPIDAS -->
                        <div class="dash-sidebar-card">
                            <div class="dash-sidebar-header">
                                <div class="dash-sidebar-title">
                                    <i class="fas fa-bolt"></i>
                                    <h3>Ações Rápidas</h3>
                                </div>
                                <i class="fas fa-chevron-right" style="color:#9ca3af; font-size:12px;"></i>
                            </div>
                            <div class="dash-sidebar-body quick-actions">
                                <a class="quick-action-item" onclick="admin.switchSection('usuarios')">
                                    <div class="quick-action-icon"><i class="fas fa-users-cog"></i></div>
                                    <span>Gerenciar usuários</span>
                                    <i class="fas fa-chevron-right"></i>
                                </a>
                                <a class="quick-action-item" onclick="admin.switchSection('nova-prova')">
                                    <div class="quick-action-icon"><i class="fas fa-file-alt"></i></div>
                                    <span>Criar prova</span>
                                    <i class="fas fa-chevron-right"></i>
                                </a>
                                <a class="quick-action-item" onclick="admin.abrirModalEnvioNotificacao()">
                                    <div class="quick-action-icon"><i class="fas fa-bullhorn"></i></div>
                                    <span>Enviar notificação</span>
                                    <i class="fas fa-chevron-right"></i>
                                </a>
                                <a class="quick-action-item" onclick="admin.switchSection('resultados')">
                                    <div class="quick-action-icon"><i class="fas fa-chart-line"></i></div>
                                    <span>Ver relatórios</span>
                                    <i class="fas fa-chevron-right"></i>
                                </a>
                            </div>
                        </div>
                    </div>
                </div>
            `;

            // Criar gráficos
            setTimeout(() => {
                this.criarGraficos(stats);
            }, 100);

        } catch (error) {
            console.error('❌ Erro ao carregar dashboard:', error);
            contentArea.innerHTML = `
                <div class="error-container">
                    <i class="fas fa-exclamation-triangle"></i>
                    <h3>Erro ao carregar dados</h3>
                    <p>${error.message}</p>
                    <button class="btn-primary" onclick="admin.loadDashboard()">
                        <i class="fas fa-sync-alt"></i> Tentar novamente
                    </button>
                </div>
            `;
        }
    },

    // ============ ABRIR MODAL DE USUÁRIOS COM APP ============
    async abrirModalUsuariosApp() {
        console.log('📱 Abrindo modal de usuários do app...');
        
        try {
            this.showToast('🔄 Carregando usuários do app...', 'info');
            
            const token = localStorage.getItem('auth_token');
            const response = await fetch('/api/admin/usuarios-app', {
                headers: { 'Authorization': `Bearer ${token}` }
            });
            
            const data = await response.json();
            
            if (!data.success) {
                throw new Error(data.error || 'Erro ao carregar usuários do app');
            }
            
            const usuarios = data.usuarios || [];
            const total = data.total || 0;
            const onlineAgora = data.onlineAgora || 0;
            
            // Se não há ninguém
            if (usuarios.length === 0) {
                const modalBody = document.getElementById('modalBody');
                modalBody.innerHTML = `
                    <div style="padding: 40px 20px; text-align: center;">
                        <div style="width: 80px; height: 80px; background: #f3f4f6; border-radius: 50%; display: flex; align-items: center; justify-content: center; margin: 0 auto 20px;">
                            <i class="fas fa-mobile-alt" style="font-size: 36px; color: #9ca3af;"></i>
                        </div>
                        <h3 style="margin: 0 0 8px; color: #1f2937; font-size: 18px;">Nenhum usuário com app</h3>
                        <p style="color: #6b7280; margin: 0; font-size: 14px;">
                            Nenhum usuário baixou/instalou o aplicativo ainda.
                        </p>
                    </div>
                `;
                
                document.getElementById('modalTitle').innerHTML = '<i class="fas fa-mobile-alt"></i> Usuários no App';
                this.configurarModal({ hideSave: true });
                this.openModal();
                return;
            }
            
            // Montar HTML dos cards
            let usuariosHtml = '';
            usuarios.forEach(u => {
                const iniciais = (u.nome || 'U').split(' ').map(n => n[0]).join('').substring(0, 2).toUpperCase();
                const roleInfo = this.getRoleInfo(u.role);
                
                let tempoTexto = 'Nunca acessou';
                if (u.ultimoAcesso) {
                    const diffMin = Math.floor((Date.now() - new Date(u.ultimoAcesso).getTime()) / 60000);
                    if (diffMin < 1) tempoTexto = 'Agora';
                    else if (diffMin < 60) tempoTexto = `há ${diffMin} min`;
                    else if (diffMin < 1440) tempoTexto = `há ${Math.floor(diffMin / 60)}h`;
                    else tempoTexto = `há ${Math.floor(diffMin / 1440)}d`;
                }
                
                const avatarHtml = u.fotoPerfil
                    ? `<img src="${u.fotoPerfil}" style="width: 100%; height: 100%; object-fit: cover;">`
                    : `<span style="font-size: 16px; color: white; font-weight: 700;">${iniciais}</span>`;
                
                usuariosHtml += `
                    <div class="usuario-online-card">
                        <div class="usuario-online-avatar" style="background: ${roleInfo.corGradiente}; position: relative;">
                            ${avatarHtml}
                            ${u.estaOnline ? '<span class="online-indicator"></span>' : ''}
                        </div>
                        <div class="usuario-online-content">
                            <div class="usuario-online-nome">
                                ${u.nome}
                                <span class="role-badge-online" style="background: ${roleInfo.corBg}; color: ${roleInfo.corTexto};">
                                    ${roleInfo.icone} ${roleInfo.label}
                                </span>
                            </div>
                            <div class="usuario-online-email">
                                <i class="fas fa-envelope"></i> ${u.email}
                            </div>
                            <div class="usuario-online-detalhes">
                                ${u.matricula ? `<span><i class="fas fa-id-card"></i> ${u.matricula}</span>` : ''}
                                ${u.turma ? `<span><i class="fas fa-users"></i> ${u.turma}</span>` : ''}
                                ${u.curso ? `<span><i class="fas fa-graduation-cap"></i> ${u.curso}</span>` : ''}
                            </div>
                            <div class="usuario-online-footer">
                                <span class="usuario-online-tempo">
                                    <i class="fas fa-clock"></i> ${tempoTexto}
                                </span>
                                <span style="background: ${u.estaOnline ? '#d1fae5' : '#f3f4f6'}; color: ${u.estaOnline ? '#065f46' : '#6b7280'}; padding: 2px 8px; border-radius: 20px; font-size: 10px; display: inline-flex; align-items: center; gap: 3px;">
                                    <i class="fas fa-mobile-alt"></i> ${u.estaOnline ? 'Online no App' : 'App instalado'}
                                </span>
                            </div>
                        </div>
                    </div>
                `;
            });
            
            const modalBody = document.getElementById('modalBody');
            modalBody.innerHTML = `
                <div style="padding: 0; max-height: 75vh; overflow-y: auto;">
                    <div class="usuarios-online-header" style="background: linear-gradient(135deg, #6366f1 0%, #8b5cf6 100%);">
                        <div class="usuarios-online-stat">
                            <div class="stat-icon-wrapper online-pulse-icon">
                                <i class="fas fa-mobile-alt"></i>
                            </div>
                            <div>
                                <div class="stat-valor">${total}</div>
                                <div class="stat-label">Usuários com App</div>
                            </div>
                        </div>
                        
                        <div class="usuarios-online-perfis">
                            <div class="perfil-chip" style="background: rgba(255,255,255,0.2); color: white;">
                                <i class="fas fa-circle" style="color: #10b981; font-size: 8px;"></i> <strong>${onlineAgora}</strong> online agora
                            </div>
                        </div>
                    </div>
                    
                    <div class="usuarios-online-lista">
                        ${usuariosHtml}
                    </div>
                    
                    <div style="padding: 12px 20px; background: #f9fafb; border-top: 1px solid #e5e7eb; text-align: center; color: #6b7280; font-size: 11px;">
                        <i class="fas fa-info-circle"></i> 
                        Considera-se "online no app" quem acessou nos últimos 15 minutos • 
                        Atualizado em ${new Date().toLocaleTimeString('pt-BR')}
                    </div>
                </div>
            `;
            
            document.getElementById('modalTitle').innerHTML = '<i class="fas fa-mobile-alt" style="color: #8b5cf6;"></i> Usuários no App';
            this.configurarModal({ hideSave: true });
            this.openModal();
            
        } catch (error) {
            console.error('❌ Erro:', error);
            this.showToast('❌ ' + error.message, 'error');
        }
    },

    // ============================================================================
    // 🔥 HISTÓRICO DE CONEXÕES DOS USUÁRIOS (OTIMIZADO)
    // Paginação/filtros no servidor, skeleton de carregamento, debounce,
    // cancelamento de requisições antigas e visual renovado.
    // ============================================================================

    _hcEstilos() {
        if (document.getElementById('hc-estilos')) return;
        const st = document.createElement('style');
        st.id = 'hc-estilos';
        st.textContent = `
        .hc-wrap{display:flex;flex-direction:column;gap:16px;font-size:14px;color:#1f2937}
        .hc-head{display:flex;align-items:center;gap:14px}
        .hc-head-ico{width:46px;height:46px;border-radius:14px;background:linear-gradient(135deg,#6366f1,#8b5cf6);color:#fff;display:flex;align-items:center;justify-content:center;font-size:20px;flex-shrink:0}
        .hc-head h2{margin:0;font-size:20px;font-weight:700}
        .hc-head p{margin:2px 0 0;color:#6b7280;font-size:13px}
        .hc-stats{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:12px}
        .hc-stat{background:#fff;border:1px solid #e5e7eb;border-radius:14px;padding:14px 16px;display:flex;align-items:center;gap:12px}
        .hc-stat i{width:38px;height:38px;border-radius:10px;display:flex;align-items:center;justify-content:center;font-size:16px}
        .hc-stat b{display:block;font-size:22px;line-height:1.1;font-variant-numeric:tabular-nums}
        .hc-stat span{font-size:12px;color:#6b7280}
        .hc-filtros{background:#f9fafb;border:1px solid #e5e7eb;border-radius:14px;padding:14px;display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:10px;align-items:end}
        .hc-filtros label{display:block;font-size:11px;font-weight:600;color:#6b7280;margin-bottom:4px;text-transform:uppercase;letter-spacing:.03em}
        .hc-filtros input,.hc-filtros select{width:100%;padding:8px 10px;border:1px solid #d1d5db;border-radius:8px;font-size:13px;background:#fff;box-sizing:border-box}
        .hc-filtros input:focus,.hc-filtros select:focus{outline:2px solid #c7d2fe;border-color:#6366f1}
        .hc-busca{grid-column:span 2}
        .hc-btn{padding:8px 14px;border-radius:8px;border:1px solid #d1d5db;background:#fff;cursor:pointer;font-size:13px;font-weight:600;color:#374151}
        .hc-btn:hover{background:#f3f4f6}
        .hc-btn.pri{background:#6366f1;border-color:#6366f1;color:#fff}
        .hc-btn.pri:hover{background:#4f46e5}
        .hc-tabela-box{position:relative;border:1px solid #e5e7eb;border-radius:14px;overflow:auto;max-height:52vh;background:#fff}
        .hc-tabela{width:100%;border-collapse:collapse;min-width:820px}
        .hc-tabela th{position:sticky;top:0;background:#f9fafb;text-align:left;padding:10px 12px;font-size:11px;text-transform:uppercase;letter-spacing:.04em;color:#6b7280;border-bottom:1px solid #e5e7eb;z-index:1}
        .hc-tabela td{padding:10px 12px;border-bottom:1px solid #f3f4f6;vertical-align:middle}
        .hc-tabela tbody tr:hover{background:#f9fafb}
        .hc-user{display:flex;align-items:center;gap:10px;min-width:0}
        .hc-av{width:34px;height:34px;border-radius:50%;background:#e0e7ff;color:#4338ca;font-weight:700;font-size:12px;display:flex;align-items:center;justify-content:center;overflow:hidden;flex-shrink:0}
        .hc-av img{width:100%;height:100%;object-fit:cover}
        .hc-nome{font-weight:600;max-width:200px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
        .hc-email{font-size:12px;color:#6b7280;max-width:200px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
        .hc-pill{display:inline-flex;align-items:center;gap:5px;padding:3px 9px;border-radius:999px;font-size:12px;font-weight:600;white-space:nowrap}
        .hc-dot{width:7px;height:7px;border-radius:50%;background:currentColor}
        .hc-data b{display:block;font-variant-numeric:tabular-nums}
        .hc-data span{font-size:12px;color:#6b7280}
        .hc-vazio{text-align:center;padding:56px 16px;color:#6b7280}
        .hc-vazio i{font-size:42px;color:#d1d5db;display:block;margin-bottom:12px}
        .hc-erro{text-align:center;padding:40px 16px;color:#b91c1c}
        .hc-sk td div{height:14px;border-radius:6px;background:linear-gradient(90deg,#f3f4f6 25%,#e5e7eb 37%,#f3f4f6 63%);background-size:400% 100%;animation:hc-sk 1.2s ease infinite}
        @keyframes hc-sk{0%{background-position:100% 50%}100%{background-position:0 50%}}
        .hc-loading-bar{position:absolute;left:0;top:0;height:3px;width:100%;background:linear-gradient(90deg,transparent,#6366f1,transparent);background-size:50% 100%;background-repeat:no-repeat;animation:hc-bar 1s linear infinite;z-index:2}
        @keyframes hc-bar{0%{background-position:-50% 0}100%{background-position:150% 0}}
        .hc-tabela-box.hc-busy tbody{opacity:.55;transition:opacity .15s}
        .hc-pag{display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap}
        .hc-pag-info{color:#6b7280;font-size:13px}
        .hc-pag-ctl{display:flex;align-items:center;gap:6px}
        .hc-pg{min-width:34px;height:34px;padding:0 8px;border:1px solid #e5e7eb;background:#fff;border-radius:8px;cursor:pointer;font-weight:600;font-size:13px}
        .hc-pg:hover:not(:disabled){background:#eef2ff}
        .hc-pg.on{background:#6366f1;border-color:#6366f1;color:#fff}
        .hc-pg:disabled{opacity:.4;cursor:default}
        .hc-det{display:grid;grid-template-columns:1fr 1fr;gap:10px 18px}
        .hc-det div span{display:block;font-size:11px;color:#6b7280;text-transform:uppercase;letter-spacing:.04em}
        .hc-det div b{font-weight:600;word-break:break-word}
        @media(max-width:640px){.hc-busca{grid-column:span 1}.hc-det{grid-template-columns:1fr}}
        `;
        document.head.appendChild(st);
    },

    _hcEsc(v) {
        return String(v == null ? '' : v)
            .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
    },

    _hcFmtDuracao(min) {
        if (min == null) return '—';
        if (min < 1) return '< 1 min';
        if (min < 60) return `${min} min`;
        const h = Math.floor(min / 60), m = min % 60;
        return m ? `${h}h ${m}min` : `${h}h`;
    },

    _hcTipoInfo(c) {
        if (c.tipo === 'sessao_ativa') return { icone: 'fa-circle', label: 'Sessão ativa', bg: '#d1fae5', cor: '#065f46' };
        if (c.tipo === 'logout') return { icone: 'fa-sign-out-alt', label: c.logoutExplicito ? 'Logout' : 'Sessão encerrada', bg: '#fee2e2', cor: '#991b1b' };
        return { icone: 'fa-sign-in-alt', label: 'Login', bg: '#dbeafe', cor: '#1e40af' };
    },

    async abrirModalHistoricoConexoes() {
        this._hcEstilos();

        this.historicoFiltros = {
            usuario: '', role: 'todos', turma: 'todas',
            dataInicio: '', dataFim: '', periodo: 'todos',
            tipo: 'todos', dispositivo: 'todos'
        };
        this.historicoPaginaAtual = 1;
        this.historicoItensPorPagina = 50;
        this.historicoTotal = 0;
        this.historicoPaginas = 1;
        this.historicoFiltrado = [];
        this.historicoEstatisticas = {};
        this.historicoTurmas = [];

        // O modal abre NA HORA (com skeleton); os dados chegam em seguida.
        this.renderizarModalHistoricoConexoes();

        // Turmas e primeira página carregam em paralelo e sem bloquear a tela
        this.buscarTurmasParaHistorico().then(turmas => {
            this.historicoTurmas = turmas || [];
            const sel = document.getElementById('hcTurma');
            if (!sel) return;
            sel.innerHTML = '<option value="todas">Todas as turmas</option>' +
                this.historicoTurmas.map(t => `<option value="${this._hcEsc(t)}">${this._hcEsc(t)}</option>`).join('');
            sel.value = this.historicoFiltros.turma;
        });

        this.carregarHistorico();
    },

    async buscarTurmasParaHistorico() {
        try {
            const token = localStorage.getItem('auth_token');
            const r = await fetch('/api/admin/historico-conexoes/filtros', {
                headers: { 'Authorization': `Bearer ${token}` }
            });
            if (!r.ok) throw new Error(`HTTP ${r.status}`);
            const d = await r.json();
            return d.turmas || [];
        } catch (e) {
            console.warn('⚠️ Não foi possível carregar turmas:', e.message);
            return [];
        }
    },

    async buscarHistoricoConexoes(params = {}) {
        const token = localStorage.getItem('auth_token');
        const q = new URLSearchParams();
        ['usuario', 'dataInicio', 'dataFim'].forEach(k => { if (params[k]) q.append(k, params[k]); });
        if (params.role && params.role !== 'todos') q.append('role', params.role);
        if (params.turma && params.turma !== 'todas') q.append('turma', params.turma);
        if (params.periodo && params.periodo !== 'todos') q.append('periodo', params.periodo);
        if (params.tipo && params.tipo !== 'todos') q.append('tipo', params.tipo);
        if (params.dispositivo && params.dispositivo !== 'todos') q.append('dispositivo', params.dispositivo);
        q.append('page', params.page || 1);
        q.append('limit', params.limit || 50);
        if (params.export) q.append('export', '1');

        const r = await fetch(`/api/admin/historico-conexoes?${q.toString()}`, {
            headers: { 'Authorization': `Bearer ${token}` },
            signal: params.signal
        });
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        const d = await r.json();
        if (!d.success) throw new Error(d.error || 'Erro ao buscar histórico');
        return d;
    },

    // Carrega a página atual do servidor (cancela qualquer requisição anterior em andamento)
    async carregarHistorico() {
        if (this._hcAbort) this._hcAbort.abort();
        const ctrl = new AbortController();
        this._hcAbort = ctrl;

        const box = document.getElementById('hcTabelaBox');
        const body = document.getElementById('hcTbody');
        if (!body) return;

        const primeira = !this.historicoFiltrado.length;
        if (primeira) body.innerHTML = this._hcSkeleton(8);
        if (box) {
            box.classList.add('hc-busy');
            if (!box.querySelector('.hc-loading-bar')) {
                const b = document.createElement('div');
                b.className = 'hc-loading-bar';
                box.prepend(b);
            }
        }

        try {
            const data = await this.buscarHistoricoConexoes({
                ...this.historicoFiltros,
                page: this.historicoPaginaAtual,
                limit: this.historicoItensPorPagina,
                signal: ctrl.signal
            });
            if (ctrl.signal.aborted) return;

            this.historicoFiltrado = data.conexoes || [];
            this.historicoTotal = data.total || 0;
            this.historicoPaginas = data.pages || 1;
            this.historicoEstatisticas = data.estatisticas || {};

            const body2 = document.getElementById('hcTbody');
            if (!body2) return;
            body2.innerHTML = this.gerarLinhasHistorico(this.historicoFiltrado);
            this._hcAtualizarStats();
            this.atualizarPaginacaoHistorico();
            if (box) box.scrollTop = 0;
        } catch (e) {
            if (e.name === 'AbortError') return;
            console.error('❌ Erro ao carregar histórico:', e);
            const b = document.getElementById('hcTbody');
            if (b) b.innerHTML = `<tr><td colspan="8"><div class="hc-erro"><i class="fas fa-exclamation-triangle" style="font-size:32px;display:block;margin-bottom:10px"></i>Não foi possível carregar o histórico.<br><small>${this._hcEsc(e.message)}</small><br><br><button class="hc-btn pri" onclick="admin.carregarHistorico()">Tentar novamente</button></div></td></tr>`;
        } finally {
            if (this._hcAbort === ctrl) {
                const bx = document.getElementById('hcTabelaBox');
                if (bx) {
                    bx.classList.remove('hc-busy');
                    bx.querySelector('.hc-loading-bar')?.remove();
                }
            }
        }
    },

    _hcSkeleton(n = 8) {
        const linha = `<tr class="hc-sk"><td><div style="width:70%"></div></td><td><div style="width:50%"></div></td><td><div style="width:60%"></div></td><td><div style="width:40%"></div></td><td><div style="width:60%"></div></td><td><div style="width:45%"></div></td><td><div style="width:50%"></div></td><td><div style="width:30px"></div></td></tr>`;
        return linha.repeat(n);
    },

    renderizarModalHistoricoConexoes() {
        const modalBody = document.getElementById('modalBody');
        const modalTitle = document.getElementById('modalTitle');
        const modalSaveBtn = document.getElementById('modalSaveBtn');
        if (!modalBody) return;

        const f = this.historicoFiltros;
        const opt = (v, l, sel) => `<option value="${v}" ${sel === v ? 'selected' : ''}>${l}</option>`;

        modalBody.innerHTML = `
        <div class="hc-wrap">
            <div class="hc-head">
                <div class="hc-head-ico"><i class="fas fa-history"></i></div>
                <div>
                    <h2>Histórico de Conexões</h2>
                    <p>Logins, logouts e sessões dos usuários</p>
                </div>
            </div>

            <div class="hc-stats" id="hcStats"></div>

            <div class="hc-filtros">
                <div class="hc-busca">
                    <label>Buscar usuário</label>
                    <input type="text" id="hcUsuario" placeholder="Nome, e-mail ou matrícula" autocomplete="off"
                           oninput="admin.filtrarHistoricoDebounce(this.value)">
                </div>
                <div>
                    <label>Perfil</label>
                    <select id="hcRole" onchange="admin.aplicarFiltrosHistorico()">
                        ${opt('todos', 'Todos', f.role)}${opt('aluno', 'Alunos', f.role)}${opt('professor', 'Professores', f.role)}${opt('admin', 'Admins', f.role)}
                    </select>
                </div>
                <div>
                    <label>Turma</label>
                    <select id="hcTurma" onchange="admin.aplicarFiltrosHistorico()"><option value="todas">Todas as turmas</option></select>
                </div>
                <div>
                    <label>Período</label>
                    <select id="hcPeriodo" onchange="admin.aplicarFiltrosHistorico()">
                        ${opt('todos', 'Todo o período', f.periodo)}${opt('hoje', 'Hoje', f.periodo)}${opt('semana', 'Últimos 7 dias', f.periodo)}${opt('mes', 'Últimos 30 dias', f.periodo)}${opt('ano', 'Último ano', f.periodo)}
                    </select>
                </div>
                <div>
                    <label>Tipo</label>
                    <select id="hcTipo" onchange="admin.aplicarFiltrosHistorico()">
                        ${opt('todos', 'Todos', f.tipo)}${opt('login', 'Login', f.tipo)}${opt('logout', 'Logout', f.tipo)}${opt('sessao_ativa', 'Sessão ativa', f.tipo)}
                    </select>
                </div>
                <div>
                    <label>Dispositivo</label>
                    <select id="hcDisp" onchange="admin.aplicarFiltrosHistorico()">
                        ${opt('todos', 'Todos', f.dispositivo)}${opt('web', 'Web', f.dispositivo)}${opt('app', 'App', f.dispositivo)}
                    </select>
                </div>
                <div>
                    <label>De</label>
                    <input type="date" id="hcDe" onchange="admin.aplicarFiltrosHistorico()">
                </div>
                <div>
                    <label>Até</label>
                    <input type="date" id="hcAte" onchange="admin.aplicarFiltrosHistorico()">
                </div>
                <div style="display:flex;gap:8px">
                    <button class="hc-btn" onclick="admin.limparFiltrosHistorico()"><i class="fas fa-eraser"></i> Limpar</button>
                    <button class="hc-btn pri" onclick="admin.exportarHistoricoCSV()"><i class="fas fa-file-csv"></i> CSV</button>
                </div>
            </div>

            <div class="hc-tabela-box" id="hcTabelaBox">
                <table class="hc-tabela">
                    <thead>
                        <tr>
                            <th>Usuário</th><th>Perfil</th><th>Turma</th><th>Evento</th>
                            <th>Data / Hora</th><th>Duração</th><th>Dispositivo</th><th></th>
                        </tr>
                    </thead>
                    <tbody id="hcTbody">${this._hcSkeleton(8)}</tbody>
                </table>
            </div>

            <div class="hc-pag">
                <div class="hc-pag-info" id="hcPagInfo">Carregando…</div>
                <div class="hc-pag-ctl" id="hcPagCtl"></div>
            </div>
        </div>`;

        this._hcAtualizarStats();

        modalTitle.innerHTML = '<i class="fas fa-history" style="color:#6366f1;"></i> Histórico de Conexões';
        modalSaveBtn.style.display = 'none';
        const modalContent = document.querySelector('#modal .modal-content');
        if (modalContent) modalContent.classList.add('modal-content-wide');

        if (typeof this.configurarFechamentoModal === "function") this.configurarFechamentoModal();
        this.openModal();
    },

    _hcAtualizarStats() {
        const el = document.getElementById('hcStats');
        if (!el) return;
        const s = this.historicoEstatisticas || {};
        const nf = n => (n == null ? '—' : Number(n).toLocaleString('pt-BR'));
        const card = (ico, bg, cor, val, lbl) =>
            `<div class="hc-stat"><i class="fas ${ico}" style="background:${bg};color:${cor}"></i><div><b>${nf(val)}</b><span>${lbl}</span></div></div>`;
        el.innerHTML =
            card('fa-list', '#e0e7ff', '#4338ca', s.totalConexoes, 'Registros') +
            card('fa-calendar-day', '#dbeafe', '#1e40af', s.conexoesHoje, 'Hoje') +
            card('fa-sign-in-alt', '#d1fae5', '#065f46', s.totalLogins, 'Logins') +
            card('fa-sign-out-alt', '#fee2e2', '#991b1b', s.totalLogouts, 'Logouts') +
            card('fa-signal', '#fef3c7', '#92400e', s.sessoesAtivas, 'Online agora');
    },

    gerarLinhasHistorico(conexoes) {
        if (!conexoes || conexoes.length === 0) {
            return `<tr><td colspan="8"><div class="hc-vazio"><i class="fas fa-history"></i><b>Nenhum registro encontrado</b><br><small>Ajuste os filtros para ver mais resultados</small></div></td></tr>`;
        }
        const e = v => this._hcEsc(v);
        return conexoes.map(c => {
            const d = new Date(c.dataHora);
            const dia = d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' });
            const hora = d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
            const role = this.getRoleInfo(c.usuarioRole);
            const t = this._hcTipoInfo(c);
            const ini = (c.usuarioNome || 'U').split(' ').filter(Boolean).map(n => n[0]).join('').substring(0, 2).toUpperCase();
            const av = c.usuarioFoto ? `<img src="${e(c.usuarioFoto)}" loading="lazy" alt="">` : e(ini);
            const disp = c.dispositivo === 'app'
                ? '<i class="fas fa-mobile-alt"></i> App' : '<i class="fas fa-desktop"></i> Web';
            return `
            <tr>
                <td><div class="hc-user"><div class="hc-av">${av}</div>
                    <div style="min-width:0"><div class="hc-nome">${e(c.usuarioNome)}</div><div class="hc-email">${e(c.usuarioEmail)}</div></div></div></td>
                <td><span class="hc-pill" style="background:${role.corBg};color:${role.corTexto}">${role.icone} ${e(role.label)}</span></td>
                <td>${c.usuarioTurma ? e(c.usuarioTurma) : '<span style="color:#9ca3af">—</span>'}</td>
                <td><span class="hc-pill" style="background:${t.bg};color:${t.cor}">${c.tipo === 'sessao_ativa' ? '<span class="hc-dot"></span>' : `<i class="fas ${t.icone}"></i>`} ${t.label}</span></td>
                <td class="hc-data"><b>${dia}</b><span>${hora}</span></td>
                <td>${this._hcFmtDuracao(c.duracao)}</td>
                <td>${disp}</td>
                <td><button class="hc-btn" style="padding:5px 9px" title="Detalhes" onclick="admin.verDetalhesConexao('${e(c.id)}')"><i class="fas fa-eye"></i></button></td>
            </tr>`;
        }).join('');
    },

    // ---- filtros ----
    aplicarFiltrosHistorico() {
        const v = id => document.getElementById(id)?.value;
        this.historicoFiltros = {
            usuario: (v('hcUsuario') || '').trim(),
            role: v('hcRole') || 'todos',
            turma: v('hcTurma') || 'todas',
            periodo: v('hcPeriodo') || 'todos',
            tipo: v('hcTipo') || 'todos',
            dispositivo: v('hcDisp') || 'todos',
            dataInicio: v('hcDe') || '',
            dataFim: v('hcAte') || ''
        };
        // datas manuais têm prioridade sobre o período rápido
        if (this.historicoFiltros.dataInicio || this.historicoFiltros.dataFim) {
            this.historicoFiltros.periodo = 'todos';
            const p = document.getElementById('hcPeriodo');
            if (p) p.value = 'todos';
        }
        this.historicoPaginaAtual = 1;
        this.carregarHistorico();
    },

    filtrarHistoricoDebounce(valor) {
        clearTimeout(this._hcTimer);
        this._hcTimer = setTimeout(() => this.aplicarFiltrosHistorico(), 350);
    },

    limparFiltrosHistorico() {
        ['hcUsuario', 'hcDe', 'hcAte'].forEach(id => { const el = document.getElementById(id); if (el) el.value = ''; });
        const set = (id, val) => { const el = document.getElementById(id); if (el) el.value = val; };
        set('hcRole', 'todos'); set('hcTurma', 'todas'); set('hcPeriodo', 'todos');
        set('hcTipo', 'todos'); set('hcDisp', 'todos');
        this.aplicarFiltrosHistorico();
    },

    // ---- paginação ----
    atualizarPaginacaoHistorico() {
        const info = document.getElementById('hcPagInfo');
        const ctl = document.getElementById('hcPagCtl');
        if (!info || !ctl) return;

        const total = this.historicoTotal || 0;
        const pag = this.historicoPaginaAtual;
        const pags = this.historicoPaginas || 1;
        const ini = total === 0 ? 0 : (pag - 1) * this.historicoItensPorPagina + 1;
        const fim = Math.min(pag * this.historicoItensPorPagina, total);
        info.innerHTML = `Mostrando <b>${ini.toLocaleString('pt-BR')}</b>–<b>${fim.toLocaleString('pt-BR')}</b> de <b>${total.toLocaleString('pt-BR')}</b>`;

        const nums = new Set([1, pags, pag - 1, pag, pag + 1]);
        const lista = [...nums].filter(n => n >= 1 && n <= pags).sort((a, b) => a - b);
        let html = `<button class="hc-pg" ${pag <= 1 ? 'disabled' : ''} onclick="admin.historicoPaginaAnterior()"><i class="fas fa-chevron-left"></i></button>`;
        let ant = 0;
        lista.forEach(n => {
            if (n - ant > 1) html += '<span style="color:#9ca3af">…</span>';
            html += `<button class="hc-pg ${n === pag ? 'on' : ''}" onclick="admin.irParaPaginaHistorico(${n})">${n}</button>`;
            ant = n;
        });
        html += `<button class="hc-pg" ${pag >= pags ? 'disabled' : ''} onclick="admin.historicoProximaPagina()"><i class="fas fa-chevron-right"></i></button>`;
        ctl.innerHTML = html;
    },

    irParaPaginaHistorico(p) {
        const pags = this.historicoPaginas || 1;
        if (p < 1 || p > pags || p === this.historicoPaginaAtual) return;
        this.historicoPaginaAtual = p;
        this.carregarHistorico();
    },
    historicoPaginaAnterior() { this.irParaPaginaHistorico(this.historicoPaginaAtual - 1); },
    historicoProximaPagina() { this.irParaPaginaHistorico(this.historicoPaginaAtual + 1); },

    // ---- detalhes ----
    verDetalhesConexao(conexaoId) {
        const c = (this.historicoFiltrado || []).find(x => x.id === conexaoId);
        if (!c) { this.showToast('❌ Registro não encontrado', 'error'); return; }

        const e = v => this._hcEsc(v);
        const role = this.getRoleInfo(c.usuarioRole);
        const t = this._hcTipoInfo(c);
        const item = (l, v) => `<div><span>${l}</span><b>${v}</b></div>`;

        const ov = document.createElement('div');
        ov.style.cssText = 'position:fixed;inset:0;background:rgba(17,24,39,.55);z-index:100000;display:flex;align-items:center;justify-content:center;padding:16px';
        const fechar = () => { ov.remove(); document.removeEventListener('keydown', esc); };
        const esc = ev => { if (ev.key === 'Escape') fechar(); };
        document.addEventListener('keydown', esc);
        ov.addEventListener('click', ev => { if (ev.target === ov) fechar(); });

        ov.innerHTML = `
        <div style="background:#fff;border-radius:16px;max-width:520px;width:100%;max-height:90vh;overflow:auto;padding:22px;box-shadow:0 20px 50px rgba(0,0,0,.25)">
            <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:16px">
                <h3 style="margin:0;font-size:18px">Detalhes da conexão</h3>
                <button class="hc-btn" id="hcFecharDet" style="padding:4px 10px">✕</button>
            </div>
            <div class="hc-det">
                ${item('Usuário', e(c.usuarioNome))}
                ${item('E-mail', e(c.usuarioEmail) || '—')}
                ${item('Perfil', `${role.icone} ${e(role.label)}`)}
                ${item('Turma', e(c.usuarioTurma) || '—')}
                ${item('Matrícula', e(c.usuarioMatricula) || '—')}
                ${item('Evento', t.label)}
                ${item('Data e hora', new Date(c.dataHora).toLocaleString('pt-BR'))}
                ${item('Duração', this._hcFmtDuracao(c.duracao))}
                ${item('Dispositivo', c.dispositivo === 'app' ? 'App' : 'Web')}
                ${item('Status', c.online ? '🟢 Online' : '⚪ Offline')}
            </div>
        </div>`;
        document.body.appendChild(ov);
        ov.querySelector('#hcFecharDet').onclick = fechar;
    },

    // ---- exportação (busca no servidor, até 5000 linhas, respeitando os filtros) ----
    async exportarHistoricoCSV() {
        try {
            this.showToast('🔄 Gerando CSV...', 'info');
            const data = await this.buscarHistoricoConexoes({
                ...this.historicoFiltros, page: 1, limit: 5000, export: true
            });
            const linhas = data.conexoes || [];
            if (!linhas.length) { this.showToast('❌ Nenhum registro para exportar', 'error'); return; }

            const headers = ['Usuário', 'Email', 'Perfil', 'Turma', 'Matrícula', 'Evento', 'Dispositivo', 'Data', 'Hora', 'Duração (min)', 'Status'];
            const cel = v => {
                let s = String(v == null ? '' : v);
                if (/^[=+\-@]/.test(s)) s = "'" + s; // evita injeção de fórmula no Excel
                return `"${s.replace(/"/g, '""')}"`;
            };
            const rows = linhas.map(c => {
                const d = new Date(c.dataHora);
                return [
                    c.usuarioNome, c.usuarioEmail, c.usuarioRole, c.usuarioTurma || '', c.usuarioMatricula || '',
                    this._hcTipoInfo(c).label, c.dispositivo,
                    d.toLocaleDateString('pt-BR'), d.toLocaleTimeString('pt-BR'),
                    c.duracao == null ? '' : c.duracao, c.online ? 'Online' : 'Offline'
                ].map(cel).join(';');
            });
            const csv = '﻿' + [headers.map(cel).join(';'), ...rows].join('\n');
            const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8;' }));
            const a = document.createElement('a');
            a.href = url;
            a.download = `historico-conexoes-${new Date().toISOString().slice(0, 10)}.csv`;
            document.body.appendChild(a); a.click(); a.remove();
            URL.revokeObjectURL(url);

            const extra = data.total > linhas.length ? ` (limite de ${linhas.length} de ${data.total})` : '';
            this.showToast(`✅ ${linhas.length} registros exportados${extra}`, 'success');
        } catch (err) {
            console.error('❌ Erro ao exportar:', err);
            this.showToast('❌ Erro ao exportar', 'error');
        }
    },

    // ============ ABRIR MODAL DE USUÁRIOS ONLINE (COM FILTROS) ============
    async abrirModalUsuariosOnline() {
        if (this.intervaloUsuariosOnline) clearInterval(this.intervaloUsuariosOnline);

        const userData = JSON.parse(localStorage.getItem('user_data') || '{}');
        this._onlineMeuId = userData.id || userData._id;
        this._onlineUsuarios = null;
        this._onlineFotos = new Map();

        // Abre na hora; os dados chegam em seguida
        document.getElementById('modalBody').innerHTML = `
                <div class="online-modal">
                    
                    <!-- HEADER COM STATS -->
                    <div class="online-header">
                        <div class="online-header-main">
                            <div class="online-header-icon">
                                <i class="fas fa-signal"></i>
                            </div>
                            <div class="online-header-text">
                                <div class="online-header-value" id="onlineTotalHeader">…</div>
                                <div class="online-header-label">Usuários Online</div>
                            </div>
                        </div>
                        
                        <div class="online-header-chips" id="onlineChips"></div>
                    </div>

                    <!-- FILTROS -->
                    <div class="online-filters">
                        <div class="online-filters-row">
                            <div class="online-search">
                                <i class="fas fa-search"></i>
                                <input type="text" id="onlineSearch" 
                                    placeholder="Buscar por nome, email ou matrícula..."
                                    oninput="admin.filtrarUsuariosOnline()">
                            </div>
                            
                            <select id="onlineFiltroPerfil" class="online-select" onchange="admin.filtrarUsuariosOnline()">
                                <option value="todos">👥 Todos os perfis</option>
                                <option value="aluno">👨‍🎓 Alunos</option>
                                <option value="professor">👨‍🏫 Professores</option>
                                <option value="admin">👑 Admin</option>
                                <option value="super_admin">⭐ Super Admin</option>
                                <option value="setor_pedagogico">👩‍🏫 Pedagógico</option>
                                <option value="coordenacao_patio">🏃 Pátio</option>
                                <option value="cozinha">🍽️ Cozinha</option>
                                <option value="gestao_geral">📊 Gestão</option>
                                <option value="enfermaria">🏥 Enfermaria</option>
                                <option value="supervisao">🛡️ Supervisão</option>
                                <option value="psicologia">🧠 Psicologia</option>
                                <option value="assistente-social">🤝 Assist. Social</option>
                                <option value="protagonismo">⭐ Protagonismo</option>
                                <option value="biblioteca">📚 Biblioteca</option>
                                <option value="secretaria">🎓 Secretaria</option>
                                <option value="gestao-adm">🧑‍💼 Gestão ADM</option>
                                <option value="recepcao">🛎️ Recepcao</option>
                            </select>
                            
                            <select id="onlineFiltroTurma" class="online-select" onchange="admin.filtrarUsuariosOnline()" disabled>
                                <option value="todas">🏫 Todas as turmas</option>
                            </select>
                            
                            <select id="onlineFiltroCurso" class="online-select" onchange="admin.filtrarUsuariosOnline()" disabled>
                                <option value="todos">📚 Todos os cursos</option>
                            </select>
                            
                            <select id="onlineFiltroPush" class="online-select" onchange="admin.filtrarUsuariosOnline()">
                                <option value="todos">📱 Todos</option>
                                <option value="com">✅ Com Push</option>
                                <option value="sem">❌ Sem Push</option>
                            </select>
                            
                            <button class="online-clear-btn" onclick="admin.limparFiltrosOnline()" title="Limpar filtros">
                                <i class="fas fa-eraser"></i>
                            </button>
                        </div>
                        
                        <div class="online-filters-info">
                            <span id="onlineContador" class="online-counter">
                                Carregando...
                            </span>
                        </div>
                    </div>
                    
                    <!-- LISTA -->
                    <div class="online-list" id="onlineListaContainer">
                        <div style="text-align:center;padding:40px;color:#6b7280;">
                            <i class="fas fa-spinner fa-spin" style="font-size:28px;"></i>
                            <p>Carregando usuários online...</p>
                        </div>
                    </div>
                    
                    <!-- FOOTER -->
                    <div class="online-footer">
                        <i class="fas fa-info-circle"></i>
                        <span>Usuários ativos nos últimos <strong>30 minutos</strong> • <span id="onlineAtualizado">Atualizando...</span></span>
                    </div>
                </div>
            `;
        document.getElementById('modalTitle').innerHTML = '<i class="fas fa-signal" style="color: #10b981;"></i> Usuários Online';
        this.configurarModal({ hideSave: true });
        document.querySelector('#modal .modal-content')?.classList.add('modal-content-wide');
        this.openModal();

        const lista = document.getElementById('onlineListaContainer');
        const intervalo = setInterval(() => {
            const modal = document.getElementById('modal');
            // para se o modal foi fechado ou passou a mostrar outra coisa
            if (!lista.isConnected || modal?.style.display !== 'flex') return clearInterval(intervalo);
            if (!document.hidden) this.atualizarListaUsuariosOnline();
        }, 30000);
        this.intervaloUsuariosOnline = intervalo;

        await this.atualizarListaUsuariosOnline();
    },

    // ============ FILTRAR USUÁRIOS ONLINE ============
    filtrarUsuariosOnline() {
        this.renderizarListaOnlineFiltrada();
    },


    // ============ LIMPAR FILTROS ============
    limparFiltrosOnline() {
        const ids = ['onlineSearch', 'onlineFiltroPerfil', 'onlineFiltroTurma', 'onlineFiltroCurso', 'onlineFiltroPush'];
        ids.forEach(id => {
            const el = document.getElementById(id);
            if (!el) return;
            if (el.tagName === 'SELECT') {
                el.value = el.querySelector('option').value;
            } else {
                el.value = '';
            }
        });
        this.renderizarListaOnlineFiltrada();
    },


    // ============ RENDERIZAR LISTA FILTRADA ============
    renderizarListaOnlineFiltrada() {
        const container = document.getElementById('onlineListaContainer');
        if (!container || !this._onlineUsuarios) return;
        
        const usuarios = this._onlineUsuarios;
        const esc = v => this._hcEsc(v);
        const meuId = this._onlineMeuId;
        
        const busca = (document.getElementById('onlineSearch')?.value || '').toLowerCase().trim();
        const filtroPerfil = document.getElementById('onlineFiltroPerfil')?.value || 'todos';
        const filtroTurma = document.getElementById('onlineFiltroTurma')?.value || 'todas';
        const filtroCurso = document.getElementById('onlineFiltroCurso')?.value || 'todos';
        const filtroPush = document.getElementById('onlineFiltroPush')?.value || 'todos';
        
        // Filtrar
        const filtrados = usuarios.filter(u => {
            if (busca) {
                const nome = (u.nome || '').toLowerCase();
                const email = (u.email || '').toLowerCase();
                const matricula = (u.matricula || '').toLowerCase();
                if (!nome.includes(busca) && !email.includes(busca) && !matricula.includes(busca)) {
                    return false;
                }
            }
            
            if (filtroPerfil !== 'todos') {
                if (filtroPerfil === 'admin') {
                    if (u.role !== 'admin' && u.role !== 'super_admin') return false;
                } else {
                    if (u.role !== filtroPerfil) return false;
                }
            }
            
            if (filtroTurma !== 'todas' && (u.turma || '') !== filtroTurma) return false;
            if (filtroCurso !== 'todos' && (u.curso || '') !== filtroCurso) return false;
            if (filtroPush === 'com' && !u.temPush) return false;
            if (filtroPush === 'sem' && u.temPush) return false;
            
            return true;
        });
        
        // Contador
        const contador = document.getElementById('onlineContador');
        if (contador) {
            if (filtrados.length === usuarios.length) {
                contador.innerHTML = `
                    <i class="fas fa-circle" style="color: #10b981; font-size: 8px;"></i>
                    <strong>${usuarios.length}</strong> usuário(s) online
                `;
            } else {
                contador.innerHTML = `
                    <i class="fas fa-filter" style="color: #4f46e5; font-size: 10px;"></i>
                    Mostrando <strong>${filtrados.length}</strong> de ${usuarios.length}
                `;
            }
        }
        
        if (usuarios.length === 0) {
            container.innerHTML = `
                <div class="online-empty-filter">
                    <i class="fas fa-user-slash"></i>
                    <h4>Nenhum usuário online</h4>
                    <p>Nenhum usuário esteve ativo nos últimos 30 minutos.</p>
                </div>
            `;
            return;
        }

        // Sem resultados
        if (filtrados.length === 0) {
            container.innerHTML = `
                <div class="online-empty-filter">
                    <i class="fas fa-search"></i>
                    <h4>Nenhum usuário encontrado</h4>
                    <p>Tente ajustar os filtros aplicados.</p>
                </div>
            `;
            return;
        }
        
        // Helper: formatar tempo
        const formatarTempoOnline = (minutos) => {
            if (!minutos || minutos < 1) return 'Agora';
            if (minutos === 1) return 'há 1 minuto';
            if (minutos < 60) return `há ${minutos} minutos`;
            
            const horas = Math.floor(minutos / 60);
            const minsRestantes = minutos % 60;
            
            if (horas === 1) return minsRestantes > 0 ? `há 1h e ${minsRestantes}min` : 'há 1 hora';
            if (horas < 24) return minsRestantes > 0 ? `há ${horas}h e ${minsRestantes}min` : `há ${horas} horas`;
            
            const dias = Math.floor(horas / 24);
            const horasRestantes = horas % 24;
            
            if (dias === 1) return horasRestantes > 0 ? `há 1 dia e ${horasRestantes}h` : 'há 1 dia';
            return horasRestantes > 0 ? `há ${dias} dias` : `há ${dias} dias`;
        };
        
        // Montar cards
        let html = '';
        filtrados.forEach(u => {
            const uId = u.id || u._id;
            const ehVoceMesmo = uId === meuId;
            
            const iniciais = (u.nome || 'U').split(' ').map(n => n[0]).join('').substring(0, 2).toUpperCase();
            const roleInfo = this.getRoleInfo(u.role);
            const tempoTexto = formatarTempoOnline(u.tempoOnline);
            
            const pushBadge = u.temPush
                ? '<span class="online-badge online-badge-push"><i class="fas fa-mobile-alt"></i> Push</span>'
                : '<span class="online-badge online-badge-no-push"><i class="fas fa-times-circle"></i> Sem Push</span>';
            
            const voceBadge = ehVoceMesmo
                ? '<span class="online-badge online-badge-you"><i class="fas fa-star"></i> VOCÊ</span>'
                : '';
            
            // Detalhes (turma, matrícula, curso)
            let detalhesArray = [];
            if (u.turma) detalhesArray.push(`<span><i class="fas fa-users"></i> ${esc(u.turma)}</span>`);
            if (u.matricula) detalhesArray.push(`<span><i class="fas fa-id-card"></i> ${esc(u.matricula)}</span>`);
            if (u.curso) detalhesArray.push(`<span><i class="fas fa-graduation-cap"></i> ${esc(u.curso)}</span>`);
            if (u.departamento) detalhesArray.push(`<span><i class="fas fa-building"></i> ${esc(u.departamento)}</span>`);
            
            const detalhesHtml = detalhesArray.length > 0
                ? `<div class="online-detalhes">${detalhesArray.join('')}</div>`
                : '';
            
            const foto = u.fotoPerfil || this._onlineFotos?.get(String(uId));
            const avatarHtml = foto
                ? `<img src="${esc(foto)}" alt="${esc(u.nome)}">`
                : `<span>${esc(iniciais)}</span>`;
            
            html += `
                <div class="online-card ${ehVoceMesmo ? 'online-card-you' : ''}">
                    <div class="online-avatar" style="background: ${roleInfo.corGradiente};">
                        ${avatarHtml}
                        <span class="online-dot"></span>
                    </div>
                    
                    <div class="online-content">
                        <div class="online-content-header">
                            <div class="online-name">
                                ${esc(u.nome)}
                                ${voceBadge}
                            </div>
                            <span class="online-role" style="background: ${roleInfo.corBg}; color: ${roleInfo.corTexto};">
                                ${roleInfo.icone} ${esc(roleInfo.label)}
                            </span>
                        </div>
                        
                        <div class="online-email">
                            <i class="fas fa-envelope"></i>
                            ${esc(u.email)}
                        </div>
                        
                        ${detalhesHtml}
                    </div>
                    
                    <div class="online-footer-info">
                        <div class="online-tempo">
                            <i class="fas fa-clock"></i>
                            <span>${tempoTexto}</span>
                        </div>
                        ${pushBadge}
                    </div>
                </div>
            `;
        });
        
        container.innerHTML = html;
    },

    // ============ ATUALIZAR LISTA DE USUÁRIOS ONLINE ============
    async atualizarListaUsuariosOnline() {
        const lista = document.getElementById('onlineListaContainer');
        if (!lista) return;

        try {
            const response = await fetch('/api/admin/usuarios-online?fotos=0', {
                headers: { 'Authorization': `Bearer ${localStorage.getItem('auth_token')}` }
            });
            const data = await response.json();
            if (!data.success) throw new Error(data.error || 'Erro ao carregar usuários');
            if (!lista.isConnected) return; // o modal foi fechado enquanto carregava

            this._onlineUsuarios = data.usuarios || [];
            const total = data.total || 0;

            const contadorDashboard = document.getElementById('usuarios-online');
            if (contadorDashboard) contadorDashboard.textContent = total;

            document.getElementById('onlineTotalHeader').textContent = total;
            document.getElementById('onlineChips').innerHTML = Object.entries(data.porPerfil || {}).map(([role, count]) => {
                const info = this.getRoleInfo(role);
                return `
                    <div class="online-chip" style="background: ${info.corBg}; color: ${info.corTexto};">
                        <span>${info.icone}</span>
                        <span>${this._hcEsc(info.label)}</span>
                        <strong>${count}</strong>
                    </div>`;
            }).join('');

            this._preencherFiltroOnline('onlineFiltroTurma', 'todas', '🏫 Todas as turmas', 'turma');
            this._preencherFiltroOnline('onlineFiltroCurso', 'todos', '📚 Todos os cursos', 'curso');
            document.getElementById('onlineAtualizado').textContent = `Atualizado às ${new Date().toLocaleTimeString('pt-BR')}`;

            const rolagem = lista.scrollTop;
            this.renderizarListaOnlineFiltrada();
            lista.scrollTop = rolagem;

            await this._buscarFotosOnline(lista);
        } catch (error) {
            console.error('Erro ao atualizar usuários online:', error);
            if (!lista.isConnected) return;
            const aviso = document.getElementById('onlineAtualizado');
            if (aviso) aviso.textContent = 'Falha ao atualizar';
            // se já há uma lista na tela, ela é mantida
            if (!this._onlineUsuarios) {
                lista.innerHTML = `
                    <div class="online-empty-filter">
                        <i class="fas fa-exclamation-triangle"></i>
                        <h4>Não foi possível carregar</h4>
                        <p>${this._hcEsc(error.message)}</p>
                        <button class="online-clear-btn" onclick="admin.atualizarListaUsuariosOnline()" title="Tentar novamente">
                            <i class="fas fa-sync-alt"></i>
                        </button>
                    </div>`;
            }
        }
    },

    // Recria as opções de um filtro sem perder o que está selecionado
    _preencherFiltroOnline(id, valorTodos, rotuloTodos, campo) {
        const select = document.getElementById(id);
        if (!select) return;
        const atual = select.value;
        const opcoes = new Set(this._onlineUsuarios.map(u => u[campo]).filter(v => v && v.trim() !== ''));
        if (atual !== valorTodos) opcoes.add(atual);
        select.innerHTML = `<option value="${valorTodos}">${rotuloTodos}</option>` +
            [...opcoes].sort().map(v => `<option value="${this._hcEsc(v)}">${this._hcEsc(v)}</option>`).join('');
        select.value = atual;
        select.disabled = opcoes.size === 0;
    },

    // Cada foto é pedida uma única vez enquanto o modal está aberto
    async _buscarFotosOnline(lista) {
        const ids = this._onlineUsuarios.map(u => String(u.id || u._id)).filter(id => !this._onlineFotos.has(id));
        if (!ids.length) return;
        try {
            const response = await fetch('/api/admin/usuarios-online/fotos', {
                method: 'POST',
                headers: {
                    'Authorization': `Bearer ${localStorage.getItem('auth_token')}`,
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({ ids })
            });
            const data = await response.json();
            if (!data.success || !lista.isConnected) return;
            ids.forEach(id => this._onlineFotos.set(id, data.fotos[id] || null));
            const rolagem = lista.scrollTop;
            this.renderizarListaOnlineFiltrada();
            lista.scrollTop = rolagem;
        } catch (error) {
            console.warn('⚠️ Não foi possível carregar as fotos:', error.message);
        }
    },

    // ============ HELPER: INFO DO ROLE ============
    getRoleInfo(role) {
        const roles = {
            'aluno': { 
                icone: '👨‍🎓', 
                label: 'Aluno', 
                corBg: '#d1fae5', 
                corTexto: '#065f46',
                corGradiente: 'linear-gradient(135deg, #10b981, #059669)'
            },
            'professor': { 
                icone: '👨‍🏫', 
                label: 'Professor', 
                corBg: '#fef3c7', 
                corTexto: '#92400e',
                corGradiente: 'linear-gradient(135deg, #f59e0b, #d97706)'
            },
            'admin': { 
                icone: '👑', 
                label: 'Admin', 
                corBg: '#dbeafe', 
                corTexto: '#1e40af',
                corGradiente: 'linear-gradient(135deg, #3b82f6, #2563eb)'
            },
            'super_admin': { 
                icone: '⭐', 
                label: 'Super Admin', 
                corBg: '#ede9fe', 
                corTexto: '#6d28d9',
                corGradiente: 'linear-gradient(135deg, #8b5cf6, #6d28d9)'
            },
            'setor_pedagogico': { 
                icone: '👩‍🏫', 
                label: 'Setor Pedagógico', 
                corBg: '#f3e8ff', 
                corTexto: '#7c3aed',
                corGradiente: 'linear-gradient(135deg, #a855f7, #7c3aed)'
            },
            'coordenacao_patio': { 
                icone: '🏃', 
                label: 'Coord. Pátio', 
                corBg: '#fef3c7', 
                corTexto: '#d97706',
                corGradiente: 'linear-gradient(135deg, #f59e0b, #d97706)'
            },
            'cozinha': { 
                icone: '🍽️', 
                label: 'Cozinha', 
                corBg: '#d1fae5', 
                corTexto: '#059669',
                corGradiente: 'linear-gradient(135deg, #10b981, #059669)'
            },
            'gestao_geral': { 
                icone: '📊', 
                label: 'Gestão Geral', 
                corBg: '#e0f2fe', 
                corTexto: '#1e40af',
                corGradiente: 'linear-gradient(135deg, #1e3c72, #2a5298)'
            },
            'enfermaria': { 
                icone: '🏥', 
                label: 'Enfermaria', 
                corBg: '#cffafe', 
                corTexto: '#0891b2',
                corGradiente: 'linear-gradient(135deg, #0891b2, #06b6d4)'
            },
            'supervisao': { 
                icone: '🛡️', 
                label: 'Supervisão', 
                corBg: '#dbeafe', 
                corTexto: '#1e3a8a',
                corGradiente: 'linear-gradient(135deg, #1e3a8a, #1e40af)'
            },
            'psicologia': { 
                icone: '🧠', 
                label: 'Psicologia', 
                corBg: '#ccfbf1', 
                corTexto: '#0d9488',
                corGradiente: 'linear-gradient(135deg, #14b8a6, #0d9488)'
            },
            'assistente-social': { 
                icone: '🤝', 
                label: 'Assistente Social', 
                corBg: '#ede9fe', 
                corTexto: '#7c3aed',
                corGradiente: 'linear-gradient(135deg, #8b5cf6, #7c3aed)'
            },
            'protagonismo': { 
                icone: '⭐', 
                label: 'Protagonismo', 
                corBg: '#ffedd5', 
                corTexto: '#ea580c',
                corGradiente: 'linear-gradient(135deg, #f97316, #ea580c)'
            },
            'biblioteca': { 
                icone: '📚', 
                label: 'Biblioteca', 
                corBg: '#e0f2fe', 
                corTexto: '#0284c7',
                corGradiente: 'linear-gradient(135deg, #0ea5e9, #0284c7)'
            },
            'secretaria': { 
                icone: '🎓', 
                label: 'Secretaria', 
                corBg: '#d1fae5', 
                corTexto: '#065f46',
                corGradiente: 'linear-gradient(135deg, #10b981, #059669)'
            },

            'gestao-adm': { 
                icone: '🧑‍💼', 
                label: 'Gestão ADM', 
                corBg: '#e0e7ff', 
                corTexto: '#4f46e5',
                corGradiente: 'linear-gradient(135deg, #4f46e5, #4338ca)'
            },

            'recepcao': { 
                icone: '🛎️', 
                label: 'Recepção', 
                corBg: '#cffafe', 
                corTexto: '#0891b2',
                corGradiente: 'linear-gradient(135deg, #0891b2, #06b6d4)'
            }
        };
        
        return roles[role] || { 
            icone: '👤', 
            label: role || 'Desconhecido', 
            corBg: '#f3f4f6', 
            corTexto: '#6b7280',
            corGradiente: 'linear-gradient(135deg, #6b7280, #4b5563)'
        };
    },

    // ============ VER HISTÓRICO COMPLETO ============
    verHistoricoCompleto() {
        this.showToast('📊 Carregando histórico completo...', 'info');
        this.switchSection('monitoramento');
    }
};

    // ========== ANEXAR AO ADMIN ==========
    (function anexarAoAdmin() {
        function tentarAnexar() {
            if (typeof window.admin !== 'undefined' && window.admin !== null) {
                Object.assign(window.admin, DASHBOARDadminModule);
                console.log('✅ BackupAdmin anexado ao admin. loadBackups:', typeof window.admin.loadBackups);
                return true;
            }
            return false;
        }
        if (tentarAnexar()) return;
        let tentativas = 0;
        const interval = setInterval(() => {
            tentativas++;
            if (tentarAnexar() || tentativas > 20) clearInterval(interval);
        }, 100);
    })();
})();