// ============================================================================
// MÓDULO FACE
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
    // 🔥 HISTÓRICO DE CONEXÕES DOS USUÁRIOS
    // ============================================================================

    async abrirModalHistoricoConexoes() {
        console.log('📊 Abrindo modal de histórico de conexões...');
        
        try {
            this.showToast('🔄 Carregando histórico...', 'info');
            
            this.historicoFiltros = {
                usuario: '',
                role: 'todos',
                turma: 'todas',
                dataInicio: '',
                dataFim: '',
                periodo: 'todos',
                tipo: 'todos',
                dispositivo: 'todos',
                page: 1,
                limit: 50
            };
            
            const [historicoData, turmasDisponiveis] = await Promise.all([
                this.buscarHistoricoConexoes({ page: 1, limit: 50 }),
                this.buscarTurmasParaHistorico()
            ]);
            
            this.historicoCompleto = historicoData.conexoes || [];
            this.historicoFiltrado = [...this.historicoCompleto];
            this.historicoEstatisticas = historicoData.estatisticas || {};
            this.historicoTurmas = turmasDisponiveis || [];
            this.historicoPaginaAtual = 1;
            this.historicoItensPorPagina = 50;
            this.historicoTotal = historicoData.total || 0;
            
            this.renderizarModalHistoricoConexoes();
            
        } catch (error) {
            console.error('❌ Erro ao abrir histórico:', error);
            this.showToast('❌ ' + error.message, 'error');
        }
    },

    async buscarHistoricoConexoes(params = {}) {
        try {
            const token = localStorage.getItem('auth_token');
            const queryParams = new URLSearchParams();
            
            if (params.usuario) queryParams.append('usuario', params.usuario);
            if (params.role && params.role !== 'todos') queryParams.append('role', params.role);
            if (params.turma && params.turma !== 'todas') queryParams.append('turma', params.turma);
            if (params.dataInicio) queryParams.append('dataInicio', params.dataInicio);
            if (params.dataFim) queryParams.append('dataFim', params.dataFim);
            if (params.periodo && params.periodo !== 'todos') queryParams.append('periodo', params.periodo);
            if (params.tipo && params.tipo !== 'todos') queryParams.append('tipo', params.tipo);
            if (params.dispositivo && params.dispositivo !== 'todos') queryParams.append('dispositivo', params.dispositivo);
            queryParams.append('page', params.page || 1);
            queryParams.append('limit', params.limit || 50);
            
            const response = await fetch(`/api/admin/historico-conexoes?${queryParams.toString()}`, {
                headers: { 'Authorization': `Bearer ${token}` }
            });
            
            if (!response.ok) throw new Error(`HTTP ${response.status}`);
            
            const data = await response.json();
            if (!data.success) throw new Error(data.error || 'Erro ao buscar histórico');
            
            return data;
            
        } catch (error) {
            console.warn('⚠️ API de histórico não disponível, usando fallback:', error.message);
            return this.buscarHistoricoLocal(params);
        }
    },

    async buscarHistoricoLocal(params = {}) {
        const token = localStorage.getItem('auth_token');
        const response = await fetch('/api/admin/usuarios?limit=5000', {
            headers: { 'Authorization': `Bearer ${token}` }
        });
        const data = await response.json();
        const usuarios = data.usuarios || [];
        const conexoes = [];
        
        usuarios.forEach(usuario => {
            if (usuario.lastLogin || usuario.updatedAt) {
                const dataLogin = usuario.lastLogin 
                    ? new Date(usuario.lastLogin) 
                    : new Date(usuario.updatedAt);
                
                conexoes.push({
                    id: `login-${usuario._id}-${dataLogin.getTime()}`,
                    usuarioId: usuario._id,
                    usuarioNome: usuario.nome || 'Sem nome',
                    usuarioEmail: usuario.email || '',
                    usuarioRole: usuario.role || 'desconhecido',
                    usuarioTurma: usuario.turma || null,
                    usuarioMatricula: usuario.matricula || null,
                    usuarioCurso: usuario.curso || null,
                    usuarioFoto: usuario.fotoPerfil || null,
                    tipo: 'login',
                    dispositivo: usuario.onesignalPlayerId ? 'app' : 'web',
                    ip: 'Não registrado',
                    userAgent: 'Não registrado',
                    dataHora: dataLogin.toISOString(),
                    duracao: null,
                    status: 'sucesso'
                });
            }
            
            if (usuario.lastActive && usuario.lastLogin &&
                new Date(usuario.lastActive).getTime() !== new Date(usuario.lastLogin).getTime() &&
                new Date(usuario.lastActive) > new Date(usuario.lastLogin)) {
                
                const duracaoMin = Math.floor(
                    (new Date(usuario.lastActive) - new Date(usuario.lastLogin)) / 60000
                );
                
                conexoes.push({
                    id: `logout-${usuario._id}-${new Date(usuario.lastActive).getTime()}`,
                    usuarioId: usuario._id,
                    usuarioNome: usuario.nome || 'Sem nome',
                    usuarioEmail: usuario.email || '',
                    usuarioRole: usuario.role || 'desconhecido',
                    usuarioTurma: usuario.turma || null,
                    usuarioMatricula: usuario.matricula || null,
                    usuarioCurso: usuario.curso || null,
                    usuarioFoto: usuario.fotoPerfil || null,
                    tipo: 'logout',
                    dispositivo: usuario.onesignalPlayerId ? 'app' : 'web',
                    ip: 'Não registrado',
                    userAgent: 'Não registrado',
                    dataHora: new Date(usuario.lastActive).toISOString(),
                    duracao: duracaoMin,
                    status: 'sucesso'
                });
            }
            
            if (usuario.lastActive) {
                const ultima = new Date(usuario.lastActive).getTime();
                const diffMin = Math.floor((Date.now() - ultima) / 60000);
                
                if (diffMin <= 30 && diffMin > 0) {
                    conexoes.push({
                        id: `sessao-${usuario._id}-${ultima}`,
                        usuarioId: usuario._id,
                        usuarioNome: usuario.nome || 'Sem nome',
                        usuarioEmail: usuario.email || '',
                        usuarioRole: usuario.role || 'desconhecido',
                        usuarioTurma: usuario.turma || null,
                        usuarioMatricula: usuario.matricula || null,
                        usuarioCurso: usuario.curso || null,
                        usuarioFoto: usuario.fotoPerfil || null,
                        tipo: 'sessao_ativa',
                        dispositivo: usuario.onesignalPlayerId ? 'app' : 'web',
                        ip: 'Não registrado',
                        userAgent: 'Não registrado',
                        dataHora: new Date(usuario.lastActive).toISOString(),
                        duracao: diffMin,
                        status: 'ativo'
                    });
                }
            }
        });
        
        conexoes.sort((a, b) => new Date(b.dataHora) - new Date(a.dataHora));
        
        let filtradas = [...conexoes];
        
        if (params.usuario) {
            const termo = params.usuario.toLowerCase();
            filtradas = filtradas.filter(c => 
                c.usuarioNome.toLowerCase().includes(termo) ||
                c.usuarioEmail.toLowerCase().includes(termo) ||
                (c.usuarioMatricula && c.usuarioMatricula.includes(termo))
            );
        }
        if (params.role && params.role !== 'todos') filtradas = filtradas.filter(c => c.usuarioRole === params.role);
        if (params.turma && params.turma !== 'todas') filtradas = filtradas.filter(c => c.usuarioTurma === params.turma);
        if (params.tipo && params.tipo !== 'todos') filtradas = filtradas.filter(c => c.tipo === params.tipo);
        if (params.dispositivo && params.dispositivo !== 'todos') filtradas = filtradas.filter(c => c.dispositivo === params.dispositivo);
        
        if (params.dataInicio) {
            const inicio = new Date(params.dataInicio);
            inicio.setHours(0, 0, 0, 0);
            filtradas = filtradas.filter(c => new Date(c.dataHora) >= inicio);
        }
        if (params.dataFim) {
            const fim = new Date(params.dataFim);
            fim.setHours(23, 59, 59, 999);
            filtradas = filtradas.filter(c => new Date(c.dataHora) <= fim);
        }
        if (params.periodo && params.periodo !== 'todos') {
            const hoje = new Date();
            hoje.setHours(0, 0, 0, 0);
            if (params.periodo === 'hoje') filtradas = filtradas.filter(c => new Date(c.dataHora) >= hoje);
            else if (params.periodo === 'semana') {
                const d = new Date(hoje); d.setDate(d.getDate() - 7);
                filtradas = filtradas.filter(c => new Date(c.dataHora) >= d);
            } else if (params.periodo === 'mes') {
                const d = new Date(hoje); d.setMonth(d.getMonth() - 1);
                filtradas = filtradas.filter(c => new Date(c.dataHora) >= d);
            } else if (params.periodo === 'ano') {
                const d = new Date(hoje); d.setFullYear(d.getFullYear() - 1);
                filtradas = filtradas.filter(c => new Date(c.dataHora) >= d);
            }
        }
        
        const hoje = new Date();
        hoje.setHours(0, 0, 0, 0);
        
        const estatisticas = {
            totalConexoes: conexoes.length,
            conexoesHoje: conexoes.filter(c => new Date(c.dataHora) >= hoje).length,
            totalLogins: conexoes.filter(c => c.tipo === 'login').length,
            totalLogouts: conexoes.filter(c => c.tipo === 'logout').length,
            sessoesAtivas: conexoes.filter(c => c.tipo === 'sessao_ativa').length,
            porDispositivo: {
                web: conexoes.filter(c => c.dispositivo === 'web').length,
                app: conexoes.filter(c => c.dispositivo === 'app').length
            },
            porRole: conexoes.reduce((acc, c) => {
                acc[c.usuarioRole] = (acc[c.usuarioRole] || 0) + 1;
                return acc;
            }, {})
        };
        
        const total = filtradas.length;
        const page = params.page || 1;
        const limit = params.limit || 50;
        const inicio = (page - 1) * limit;
        
        return {
            success: true,
            conexoes: filtradas.slice(inicio, inicio + limit),
            total,
            page,
            limit,
            pages: Math.ceil(total / limit),
            estatisticas
        };
    },

    async buscarTurmasParaHistorico() {
        try {
            const token = localStorage.getItem('auth_token');
            const response = await fetch('/api/admin/usuarios?role=aluno&limit=5000', {
                headers: { 'Authorization': `Bearer ${token}` }
            });
            const data = await response.json();
            
            if (data.success && data.usuarios) {
                const turmas = new Set();
                data.usuarios.forEach(u => {
                    if (u.turma && u.turma.trim() !== '') turmas.add(u.turma);
                });
                return Array.from(turmas).sort();
            }
            return [];
        } catch (error) {
            return [];
        }
    },

    renderizarModalHistoricoConexoes() {
        const modalBody = document.getElementById('modalBody');
        const modalTitle = document.getElementById('modalTitle');
        const modalSaveBtn = document.getElementById('modalSaveBtn');
        
        if (!modalBody) return;
        
        const stats = this.historicoEstatisticas || {};
        
        modalBody.innerHTML = `
            <div class="historico-modal-wrapper">
                
                <div class="historico-modal-header">
                    <div class="historico-header-icon">
                        <i class="fas fa-history"></i>
                    </div>
                    <div class="historico-header-text">
                        <h2>Histórico de Conexões</h2>
                        <p>Acompanhe logins, logouts e sessões de todos os usuários</p>
                    </div>
                </div>
                
                <div class="historico-stats-grid">
                    <div class="historico-stat-card primary">
                        <div class="stat-icon"><i class="fas fa-signal"></i></div>
                        <div class="stat-content">
                            <span class="stat-label">Total</span>
                            <span class="stat-value">${stats.totalConexoes || 0}</span>
                            <span class="stat-detail">${stats.conexoesHoje || 0} hoje</span>
                        </div>
                    </div>
                    <div class="historico-stat-card success">
                        <div class="stat-icon"><i class="fas fa-sign-in-alt"></i></div>
                        <div class="stat-content">
                            <span class="stat-label">Logins</span>
                            <span class="stat-value">${stats.totalLogins || 0}</span>
                            <span class="stat-detail">Acessos</span>
                        </div>
                    </div>
                    <div class="historico-stat-card warning">
                        <div class="stat-icon"><i class="fas fa-sign-out-alt"></i></div>
                        <div class="stat-content">
                            <span class="stat-label">Logouts</span>
                            <span class="stat-value">${stats.totalLogouts || 0}</span>
                            <span class="stat-detail">Saídas</span>
                        </div>
                    </div>
                    <div class="historico-stat-card info">
                        <div class="stat-icon"><i class="fas fa-user-clock"></i></div>
                        <div class="stat-content">
                            <span class="stat-label">Ativas</span>
                            <span class="stat-value">${stats.sessoesAtivas || 0}</span>
                            <span class="stat-detail">Online agora</span>
                        </div>
                    </div>
                    <div class="historico-stat-card purple">
                        <div class="stat-icon"><i class="fas fa-mobile-alt"></i></div>
                        <div class="stat-content">
                            <span class="stat-label">Via App</span>
                            <span class="stat-value">${stats.porDispositivo?.app || 0}</span>
                            <span class="stat-detail">${stats.porDispositivo?.web || 0} web</span>
                        </div>
                    </div>
                </div>
                
                <div class="historico-filters">
                    <div class="historico-filters-header">
                        <div class="historico-filters-title">
                            <i class="fas fa-sliders-h"></i>
                            <span>Filtros</span>
                        </div>
                        <button class="btn-clear-historico" onclick="admin.limparFiltrosHistorico()">
                            <i class="fas fa-eraser"></i> Limpar
                        </button>
                    </div>
                    
                    <div class="historico-filters-grid">
                        <div class="historico-filter-group">
                            <label><i class="fas fa-search"></i> Usuário</label>
                            <div class="input-wrapper">
                                <input type="text" id="historicoFiltroUsuario" 
                                    placeholder="Nome, email ou matrícula..."
                                    oninput="admin.filtrarHistoricoDebounce(this.value)">
                                <i class="fas fa-search input-icon"></i>
                            </div>
                        </div>
                        
                        <div class="historico-filter-group">
                            <label><i class="fas fa-user-tag"></i> Perfil</label>
                            <select id="historicoFiltroRole" onchange="admin.aplicarFiltrosHistorico()">
                                <option value="todos">Todos</option>
                                <option value="aluno">👨‍🎓 Alunos</option>
                                <option value="professor">👨‍🏫 Professores</option>
                                <option value="admin">👑 Admins</option>
                                <option value="super_admin">⭐ Super Admins</option>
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
                                <option value="recepcao">🛎️ Recepção</option>
                            </select>
                        </div>
                        
                        <div class="historico-filter-group">
                            <label><i class="fas fa-school"></i> Turma</label>
                            <select id="historicoFiltroTurma" onchange="admin.aplicarFiltrosHistorico()">
                                <option value="todas">Todas</option>
                                ${(this.historicoTurmas || []).map(t => 
                                    `<option value="${t}">${t}</option>`
                                ).join('')}
                            </select>
                        </div>
                        
                        <div class="historico-filter-group">
                            <label><i class="fas fa-exchange-alt"></i> Tipo</label>
                            <select id="historicoFiltroTipo" onchange="admin.aplicarFiltrosHistorico()">
                                <option value="todos">Todos</option>
                                <option value="login">🟢 Login</option>
                                <option value="logout">🔴 Logout</option>
                                <option value="sessao_ativa">🔵 Ativo</option>
                            </select>
                        </div>
                        
                        <div class="historico-filter-group">
                            <label><i class="fas fa-mobile-alt"></i> Dispositivo</label>
                            <select id="historicoFiltroDispositivo" onchange="admin.aplicarFiltrosHistorico()">
                                <option value="todos">Todos</option>
                                <option value="web">💻 Web</option>
                                <option value="app">📱 App</option>
                            </select>
                        </div>
                        
                        <div class="historico-filter-group">
                            <label><i class="fas fa-calendar-week"></i> Período</label>
                            <select id="historicoFiltroPeriodo" onchange="admin.aplicarFiltrosHistorico()">
                                <option value="todos">Todos</option>
                                <option value="hoje">📅 Hoje</option>
                                <option value="semana">📆 7 dias</option>
                                <option value="mes">🗓️ 30 dias</option>
                                <option value="ano">📅 1 ano</option>
                            </select>
                        </div>
                        
                        <div class="historico-filter-group">
                            <label><i class="fas fa-calendar-alt"></i> De</label>
                            <input type="date" id="historicoFiltroDataInicio" 
                                onchange="admin.aplicarFiltrosHistorico()">
                        </div>
                        
                        <div class="historico-filter-group">
                            <label><i class="fas fa-calendar-check"></i> Até</label>
                            <input type="date" id="historicoFiltroDataFim" 
                                onchange="admin.aplicarFiltrosHistorico()">
                        </div>
                    </div>
                </div>
                
                <div class="historico-table-container">
                    <div class="historico-table-header">
                        <div class="historico-table-title">
                            <i class="fas fa-list"></i>
                            <span>Registros</span>
                        </div>
                        <div class="historico-table-actions">
                            <span class="items-count" id="historicoItensCount">
                                ${this.historicoTotal} registros
                            </span>
                            <button class="btn-export-historico" onclick="admin.exportarHistoricoCSV()">
                                <i class="fas fa-file-csv"></i> CSV
                            </button>
                        </div>
                    </div>
                    
                    <div class="historico-table-responsive">
                        <table class="historico-table">
                            <thead>
                                <tr>
                                    <th>Usuário</th>
                                    <th>Perfil</th>
                                    <th>Turma</th>
                                    <th>Tipo</th>
                                    <th>Dispositivo</th>
                                    <th>Data/Hora</th>
                                    <th>Duração</th>
                                    <th>Status</th>
                                    <th>Ações</th>
                                </tr>
                            </thead>
                            <tbody id="historicoTableBody">
                                ${this.gerarLinhasHistorico(this.historicoFiltrado)}
                            </tbody>
                        </table>
                    </div>
                    
                    <div class="historico-pagination">
                        <div class="pagination-info">
                            Mostrando <strong id="historicoInicio">1</strong> a 
                            <strong id="historicoFim">${Math.min(50, this.historicoFiltrado.length)}</strong> de 
                            <strong id="historicoTotal">${this.historicoFiltrado.length}</strong>
                        </div>
                        <div class="pagination-controls">
                            <button class="btn-page" onclick="admin.historicoPaginaAnterior()" 
                                    id="btnHistoricoAnterior" disabled>
                                <i class="fas fa-chevron-left"></i>
                            </button>
                            <div class="pagination-pages" id="historicoPaginationPages"></div>
                            <button class="btn-page" onclick="admin.historicoProximaPagina()" 
                                    id="btnHistoricoProxima">
                                <i class="fas fa-chevron-right"></i>
                            </button>
                        </div>
                    </div>
                </div>
            </div>
        `;
        
        modalTitle.innerHTML = '<i class="fas fa-history" style="color: #6366f1;"></i> Histórico de Conexões';
        modalSaveBtn.style.display = 'none';
        
        const modalContent = document.querySelector('#modal .modal-content');
        if (modalContent) modalContent.classList.add('modal-content-wide');
        
        this.configurarFechamentoModal();
        this.openModal();
        
        setTimeout(() => this.atualizarPaginacaoHistorico(), 100);
    },

    gerarLinhasHistorico(conexoes) {
        if (!conexoes || conexoes.length === 0) {
            return `
                <tr>
                    <td colspan="9" style="text-align: center; padding: 60px;">
                        <i class="fas fa-history" style="font-size: 48px; color: #d1d5db; margin-bottom: 15px; display: block;"></i>
                        <h3 style="color: #6b7280; margin-bottom: 5px;">Nenhum registro encontrado</h3>
                        <p style="color: #9ca3af;">Ajuste os filtros para ver mais resultados</p>
                    </td>
                </tr>
            `;
        }
        
        const inicio = (this.historicoPaginaAtual - 1) * this.historicoItensPorPagina;
        const paginadas = conexoes.slice(inicio, inicio + this.historicoItensPorPagina);
        
        return paginadas.map(c => {
            const data = new Date(c.dataHora);
            const dataFormatada = data.toLocaleDateString('pt-BR', {
                day: '2-digit', month: '2-digit', year: 'numeric'
            });
            const horaFormatada = data.toLocaleTimeString('pt-BR', {
                hour: '2-digit', minute: '2-digit'
            });
            
            let tipoIcon = 'fa-sign-in-alt';
            let tipoLabel = 'Login';
            let tipoCor = '#10b981';
            let tipoBg = '#d1fae5';
            
            if (c.tipo === 'logout') {
                tipoIcon = 'fa-sign-out-alt';
                tipoLabel = 'Logout';
                tipoCor = '#ef4444';
                tipoBg = '#fee2e2';
            } else if (c.tipo === 'sessao_ativa') {
                tipoIcon = 'fa-user-clock';
                tipoLabel = 'Ativo';
                tipoCor = '#3b82f6';
                tipoBg = '#dbeafe';
            }
            
            const dispIcon = c.dispositivo === 'app' ? 'fa-mobile-alt' : 'fa-desktop';
            const dispLabel = c.dispositivo === 'app' ? 'App' : 'Web';
            
            let duracao = '—';
            if (c.duracao && c.duracao > 0) {
                if (c.duracao < 60) duracao = `${c.duracao}min`;
                else {
                    const h = Math.floor(c.duracao / 60);
                    const m = c.duracao % 60;
                    duracao = m > 0 ? `${h}h ${m}min` : `${h}h`;
                }
            }
            
            const roleInfo = this.getRoleInfo(c.usuarioRole);
            const iniciais = (c.usuarioNome || 'U').split(' ').map(n => n[0]).join('').substring(0, 2).toUpperCase();
            const avatarHtml = c.usuarioFoto
                ? `<img src="${c.usuarioFoto}" style="width: 100%; height: 100%; object-fit: cover; border-radius: 50%;">`
                : `<span>${iniciais}</span>`;
            
            return `
                <tr>
                    <td>
                        <div style="display: flex; align-items: center; gap: 10px;">
                            <div class="hist-avatar" style="background: ${roleInfo.corGradiente};">
                                ${avatarHtml}
                            </div>
                            <div>
                                <div style="font-weight: 600; color: #1f2937; font-size: 13px;">
                                    ${c.usuarioNome || 'Sem nome'}
                                </div>
                                <div style="font-size: 11px; color: #6b7280;">
                                    ${c.usuarioEmail || ''}
                                </div>
                            </div>
                        </div>
                    </td>
                    <td>
                        <span class="role-badge-historico" style="background: ${roleInfo.corBg}; color: ${roleInfo.corTexto};">
                            ${roleInfo.icone} ${roleInfo.label}
                        </span>
                    </td>
                    <td>
                        ${c.usuarioTurma 
                            ? `<span class="turma-badge">${c.usuarioTurma}</span>` 
                            : '<span style="color: #9ca3af;">—</span>'}
                    </td>
                    <td>
                        <span class="tipo-badge-historico" style="background: ${tipoBg}; color: ${tipoCor};">
                            <i class="fas ${tipoIcon}"></i> ${tipoLabel}
                        </span>
                    </td>
                    <td>
                        <span class="dispositivo-badge">
                            <i class="fas ${dispIcon}"></i> ${dispLabel}
                        </span>
                    </td>
                    <td>
                        <div style="font-size: 12px; font-weight: 500;">${dataFormatada}</div>
                        <div style="font-size: 11px; color: #6b7280;">${horaFormatada}</div>
                    </td>
                    <td>
                        <span style="font-size: 12px; color: #4b5563;">${duracao}</span>
                    </td>
                    <td>
                        <span class="status-badge-historico ${c.status === 'ativo' ? 'ativo' : 'sucesso'}">
                            <i class="fas fa-circle" style="font-size: 6px;"></i>
                            ${c.status === 'ativo' ? 'Ativo' : 'Sucesso'}
                        </span>
                    </td>
                    <td>
                        <button class="btn-icon-historico" 
                                onclick="admin.verDetalhesConexao('${c.id}')"
                                title="Ver detalhes">
                            <i class="fas fa-eye"></i>
                        </button>
                    </td>
                </tr>
            `;
        }).join('');
    },

    async aplicarFiltrosHistorico() {
        const usuario = document.getElementById('historicoFiltroUsuario')?.value || '';
        const role = document.getElementById('historicoFiltroRole')?.value || 'todos';
        const turma = document.getElementById('historicoFiltroTurma')?.value || 'todas';
        const tipo = document.getElementById('historicoFiltroTipo')?.value || 'todos';
        const dispositivo = document.getElementById('historicoFiltroDispositivo')?.value || 'todos';
        const periodo = document.getElementById('historicoFiltroPeriodo')?.value || 'todos';
        const dataInicio = document.getElementById('historicoFiltroDataInicio')?.value || '';
        const dataFim = document.getElementById('historicoFiltroDataFim')?.value || '';
        
        this.historicoFiltros = {
            usuario, role, turma, tipo, dispositivo, periodo,
            dataInicio, dataFim, page: 1, limit: this.historicoItensPorPagina
        };
        
        try {
            const resultado = await this.buscarHistoricoConexoes(this.historicoFiltros);
            
            this.historicoFiltrado = resultado.conexoes || [];
            this.historicoTotal = resultado.total || 0;
            this.historicoPaginaAtual = 1;
            
            const tbody = document.getElementById('historicoTableBody');
            if (tbody) tbody.innerHTML = this.gerarLinhasHistorico(this.historicoFiltrado);
            
            const count = document.getElementById('historicoItensCount');
            if (count) count.textContent = `${this.historicoTotal} registros`;
            
            this.atualizarPaginacaoHistorico();
            
        } catch (error) {
            console.error('❌ Erro:', error);
            this.showToast('❌ ' + error.message, 'error');
        }
    },

    filtrarHistoricoDebounce(valor) {
        clearTimeout(this._debounceHistorico);
        this._debounceHistorico = setTimeout(() => {
            this.aplicarFiltrosHistorico();
        }, 500);
    },

    limparFiltrosHistorico() {
        ['historicoFiltroRole', 'historicoFiltroTurma', 'historicoFiltroTipo',
        'historicoFiltroDispositivo', 'historicoFiltroPeriodo'].forEach(id => {
            const el = document.getElementById(id);
            if (el) el.selectedIndex = 0;
        });
        
        ['historicoFiltroUsuario', 'historicoFiltroDataInicio', 'historicoFiltroDataFim'].forEach(id => {
            const el = document.getElementById(id);
            if (el) el.value = '';
        });
        
        this.historicoFiltros = {
            usuario: '', role: 'todos', turma: 'todas',
            tipo: 'todos', dispositivo: 'todos', periodo: 'todos',
            dataInicio: '', dataFim: '', page: 1, limit: this.historicoItensPorPagina
        };
        
        this.aplicarFiltrosHistorico();
        this.showToast('✅ Filtros limpos!', 'success', 1500);
    },

    atualizarPaginacaoHistorico() {
        const total = this.historicoFiltrado.length;
        const totalPaginas = Math.ceil(total / this.historicoItensPorPagina);
        const paginaAtual = this.historicoPaginaAtual;
        
        const inicio = (paginaAtual - 1) * this.historicoItensPorPagina + 1;
        const fim = Math.min(paginaAtual * this.historicoItensPorPagina, total);
        
        const inicioEl = document.getElementById('historicoInicio');
        const fimEl = document.getElementById('historicoFim');
        const totalEl = document.getElementById('historicoTotal');
        const btnAnt = document.getElementById('btnHistoricoAnterior');
        const btnProx = document.getElementById('btnHistoricoProxima');
        const pagesContainer = document.getElementById('historicoPaginationPages');
        
        if (inicioEl) inicioEl.textContent = total > 0 ? inicio : 0;
        if (fimEl) fimEl.textContent = fim;
        if (totalEl) totalEl.textContent = total;
        if (btnAnt) btnAnt.disabled = paginaAtual === 1;
        if (btnProx) btnProx.disabled = paginaAtual >= totalPaginas || totalPaginas === 0;
        
        if (pagesContainer) {
            let html = '';
            const maxBotoes = 5;
            let inicioP = Math.max(1, paginaAtual - 2);
            let fimP = Math.min(totalPaginas, inicioP + maxBotoes - 1);
            
            if (fimP - inicioP < maxBotoes - 1) {
                inicioP = Math.max(1, fimP - maxBotoes + 1);
            }
            
            for (let i = inicioP; i <= fimP; i++) {
                html += `<button class="btn-page ${i === paginaAtual ? 'active' : ''}" 
                                onclick="admin.irParaPaginaHistorico(${i})">${i}</button>`;
            }
            pagesContainer.innerHTML = html;
        }
    },

    irParaPaginaHistorico(pagina) {
        this.historicoPaginaAtual = pagina;
        const tbody = document.getElementById('historicoTableBody');
        if (tbody) tbody.innerHTML = this.gerarLinhasHistorico(this.historicoFiltrado);
        this.atualizarPaginacaoHistorico();
    },

    historicoPaginaAnterior() {
        if (this.historicoPaginaAtual > 1) {
            this.historicoPaginaAtual--;
            this.irParaPaginaHistorico(this.historicoPaginaAtual);
        }
    },

    historicoProximaPagina() {
        const totalPaginas = Math.ceil(this.historicoFiltrado.length / this.historicoItensPorPagina);
        if (this.historicoPaginaAtual < totalPaginas) {
            this.historicoPaginaAtual++;
            this.irParaPaginaHistorico(this.historicoPaginaAtual);
        }
    },

    verDetalhesConexao(conexaoId) {
        const conexao = this.historicoFiltrado.find(c => c.id === conexaoId);
        if (!conexao) {
            this.showToast('❌ Registro não encontrado', 'error');
            return;
        }
        
        const data = new Date(conexao.dataHora);
        const dataCompleta = data.toLocaleString('pt-BR');
        const roleInfo = this.getRoleInfo(conexao.usuarioRole);
        
        const detalheHtml = `
            <div style="padding: 20px;">
                <div style="text-align: center; margin-bottom: 20px;">
                    <div style="width: 80px; height: 80px; border-radius: 50%; background: ${roleInfo.corGradiente}; display: flex; align-items: center; justify-content: center; color: white; font-size: 28px; font-weight: 700; margin: 0 auto 15px;">
                        ${(conexao.usuarioNome || 'U').split(' ').map(n => n[0]).join('').substring(0, 2).toUpperCase()}
                    </div>
                    <h3 style="margin: 0 0 5px;">${conexao.usuarioNome}</h3>
                    <p style="color: #6b7280; margin: 0;">${conexao.usuarioEmail}</p>
                </div>
                
                <div style="background: #f8fafc; border-radius: 12px; padding: 20px;">
                    <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 15px;">
                        <div>
                            <div style="font-size: 11px; color: #64748b; margin-bottom: 3px;">PERFIL</div>
                            <div style="font-weight: 600;">${roleInfo.icone} ${roleInfo.label}</div>
                        </div>
                        <div>
                            <div style="font-size: 11px; color: #64748b; margin-bottom: 3px;">TURMA</div>
                            <div style="font-weight: 600;">${conexao.usuarioTurma || '—'}</div>
                        </div>
                        <div>
                            <div style="font-size: 11px; color: #64748b; margin-bottom: 3px;">MATRÍCULA</div>
                            <div style="font-weight: 600;">${conexao.usuarioMatricula || '—'}</div>
                        </div>
                        <div>
                            <div style="font-size: 11px; color: #64748b; margin-bottom: 3px;">TIPO</div>
                            <div style="font-weight: 600;">${conexao.tipo === 'login' ? '🟢 Login' : conexao.tipo === 'logout' ? '🔴 Logout' : '🔵 Sessão Ativa'}</div>
                        </div>
                        <div>
                            <div style="font-size: 11px; color: #64748b; margin-bottom: 3px;">DATA/HORA</div>
                            <div style="font-weight: 600;">${dataCompleta}</div>
                        </div>
                        <div>
                            <div style="font-size: 11px; color: #64748b; margin-bottom: 3px;">DISPOSITIVO</div>
                            <div style="font-weight: 600;">${conexao.dispositivo === 'app' ? '📱 App' : '💻 Web'}</div>
                        </div>
                        <div>
                            <div style="font-size: 11px; color: #64748b; margin-bottom: 3px;">IP</div>
                            <div style="font-weight: 600; font-family: monospace; font-size: 12px;">${conexao.ip || 'Não registrado'}</div>
                        </div>
                        <div>
                            <div style="font-size: 11px; color: #64748b; margin-bottom: 3px;">DURAÇÃO</div>
                            <div style="font-weight: 600;">${conexao.duracao ? conexao.duracao + 'min' : '—'}</div>
                        </div>
                    </div>
                </div>
                
                <div style="margin-top: 20px; text-align: right;">
                    <button onclick="admin.abrirModalHistoricoConexoes()" style="padding: 10px 20px; background: #6b7280; color: white; border: none; border-radius: 8px; cursor: pointer;">
                        <i class="fas fa-arrow-left"></i> Voltar
                    </button>
                </div>
            </div>
        `;
        
        const modalBody = document.getElementById('modalBody');
        if (modalBody) modalBody.innerHTML = detalheHtml;
    },

    exportarHistoricoCSV() {
        if (!this.historicoFiltrado || this.historicoFiltrado.length === 0) {
            this.showToast('❌ Nenhum registro para exportar', 'error');
            return;
        }
        
        try {
            const headers = [
                'Usuário', 'Email', 'Perfil', 'Turma', 'Matrícula',
                'Tipo', 'Dispositivo', 'Data', 'Hora', 'Duração (min)', 'Status'
            ];
            
            let csv = headers.join(',') + '\n';
            
            this.historicoFiltrado.forEach(c => {
                const data = new Date(c.dataHora);
                const dataFmt = data.toLocaleDateString('pt-BR');
                const horaFmt = data.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
                
                const linha = [
                    `"${(c.usuarioNome || '').replace(/"/g, '""')}"`,
                    `"${(c.usuarioEmail || '').replace(/"/g, '""')}"`,
                    `"${c.usuarioRole || ''}"`,
                    `"${c.usuarioTurma || ''}"`,
                    `"${c.usuarioMatricula || ''}"`,
                    `"${c.tipo || ''}"`,
                    `"${c.dispositivo || ''}"`,
                    `"${dataFmt}"`,
                    `"${horaFmt}"`,
                    c.duracao || 0,
                    `"${c.status || ''}"`
                ].join(',');
                
                csv += linha + '\n';
            });
            
            const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' });
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = `historico-conexoes-${new Date().toISOString().slice(0, 10)}.csv`;
            a.click();
            URL.revokeObjectURL(url);
            
            this.showToast(`✅ ${this.historicoFiltrado.length} registros exportados!`, 'success');
            
        } catch (error) {
            console.error('❌ Erro:', error);
            this.showToast('❌ Erro ao exportar', 'error');
        }
    },


    // ============ ABRIR MODAL DE USUÁRIOS ONLINE (COM FILTROS) ============
    async abrirModalUsuariosOnline() {
        console.log('🟢 Abrindo modal de usuários online...');
        
        try {
            this.showToast('🔄 Carregando usuários online...', 'info');
            
            const token = localStorage.getItem('auth_token');
            const response = await fetch('/api/admin/usuarios-online', {
                headers: { 'Authorization': `Bearer ${token}` }
            });
            
            const data = await response.json();
            
            if (!data.success) {
                throw new Error(data.error || 'Erro ao carregar usuários');
            }
            
            // Guardar no estado
            this._onlineUsuarios = data.usuarios || [];
            this._onlineTotal = data.total || 0;
            this._onlinePerfis = data.porPerfil || {};
            
            const userData = JSON.parse(localStorage.getItem('user_data') || '{}');
            this._onlineMeuId = userData.id || userData._id;
            
            // Sem usuários
            if (this._onlineUsuarios.length === 0) {
                const modalBody = document.getElementById('modalBody');
                modalBody.innerHTML = `
                    <div class="online-empty">
                        <div class="online-empty-icon">
                            <i class="fas fa-user-slash"></i>
                        </div>
                        <h3>Nenhum usuário online</h3>
                        <p>Nenhum usuário esteve ativo nos últimos 30 minutos.</p>
                    </div>
                `;
                
                document.getElementById('modalTitle').innerHTML = '<i class="fas fa-signal"></i> Usuários Online';
                this.configurarModal({ hideSave: true });
                
                const modalContent = document.querySelector('#modal .modal-content');
                if (modalContent) modalContent.classList.add('modal-content-wide');
                
                this.openModal();
                return;
            }
            
            // Extrair turmas e cursos únicos
            const turmasUnicas = [...new Set(
                this._onlineUsuarios.map(u => u.turma).filter(t => t && t.trim() !== '')
            )].sort();
            
            const cursosUnicos = [...new Set(
                this._onlineUsuarios.map(u => u.curso).filter(c => c && c.trim() !== '')
            )].sort();
            
            const modalBody = document.getElementById('modalBody');
            modalBody.innerHTML = `
                <div class="online-modal">
                    
                    <!-- HEADER COM STATS -->
                    <div class="online-header">
                        <div class="online-header-main">
                            <div class="online-header-icon">
                                <i class="fas fa-signal"></i>
                            </div>
                            <div class="online-header-text">
                                <div class="online-header-value" id="onlineTotalHeader">${this._onlineTotal}</div>
                                <div class="online-header-label">Usuários Online</div>
                            </div>
                        </div>
                        
                        <div class="online-header-chips">
                            ${Object.entries(this._onlinePerfis).map(([role, count]) => {
                                const info = this.getRoleInfo(role);
                                return `
                                    <div class="online-chip" style="background: ${info.corBg}; color: ${info.corTexto};">
                                        <span>${info.icone}</span>
                                        <span>${info.label}</span>
                                        <strong>${count}</strong>
                                    </div>
                                `;
                            }).join('')}
                        </div>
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
                            
                            <select id="onlineFiltroTurma" class="online-select" onchange="admin.filtrarUsuariosOnline()" ${turmasUnicas.length === 0 ? 'disabled' : ''}>
                                <option value="todas">🏫 Todas as turmas</option>
                                ${turmasUnicas.map(t => `<option value="${t}">${t}</option>`).join('')}
                            </select>
                            
                            <select id="onlineFiltroCurso" class="online-select" onchange="admin.filtrarUsuariosOnline()" ${cursosUnicos.length === 0 ? 'disabled' : ''}>
                                <option value="todos">📚 Todos os cursos</option>
                                ${cursosUnicos.map(c => `<option value="${c}">${c}</option>`).join('')}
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
                                <i class="fas fa-circle" style="color: #10b981; font-size: 8px;"></i>
                                <strong>${this._onlineTotal}</strong> usuário(s) online
                            </span>
                        </div>
                    </div>
                    
                    <!-- LISTA -->
                    <div class="online-list" id="onlineListaContainer"></div>
                    
                    <!-- FOOTER -->
                    <div class="online-footer">
                        <i class="fas fa-info-circle"></i>
                        <span>Usuários ativos nos últimos <strong>30 minutos</strong> • Atualizado às ${new Date().toLocaleTimeString('pt-BR')}</span>
                    </div>
                </div>
            `;
            
            document.getElementById('modalTitle').innerHTML = '<i class="fas fa-signal" style="color: #10b981;"></i> Usuários Online';
            this.configurarModal({ hideSave: true });
            
            // 🔥 Expandir o modal
            const modalContent = document.querySelector('#modal .modal-content');
            if (modalContent) {
                modalContent.classList.add('modal-content-wide');
            }
            
            this.openModal();
            
            // Renderizar lista inicial
            this.renderizarListaOnlineFiltrada();
            
            // Auto-refresh a cada 30 segundos
            if (this.intervaloUsuariosOnline) {
                clearInterval(this.intervaloUsuariosOnline);
            }
            this.intervaloUsuariosOnline = setInterval(() => {
                const modal = document.getElementById('modal');
                if (modal && modal.style.display === 'flex') {
                    this.atualizarListaUsuariosOnline();
                } else {
                    clearInterval(this.intervaloUsuariosOnline);
                }
            }, 30000);
            
        } catch (error) {
            console.error('❌ Erro ao carregar usuários online:', error);
            this.showToast('❌ ' + error.message, 'error');
        }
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
        if (!container) return;
        
        const usuarios = this._onlineUsuarios || [];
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
            if (u.turma) detalhesArray.push(`<span><i class="fas fa-users"></i> ${u.turma}</span>`);
            if (u.matricula) detalhesArray.push(`<span><i class="fas fa-id-card"></i> ${u.matricula}</span>`);
            if (u.curso) detalhesArray.push(`<span><i class="fas fa-graduation-cap"></i> ${u.curso}</span>`);
            if (u.departamento) detalhesArray.push(`<span><i class="fas fa-building"></i> ${u.departamento}</span>`);
            
            const detalhesHtml = detalhesArray.length > 0
                ? `<div class="online-detalhes">${detalhesArray.join('')}</div>`
                : '';
            
            const avatarHtml = u.fotoPerfil
                ? `<img src="${u.fotoPerfil}" alt="${u.nome}">`
                : `<span>${iniciais}</span>`;
            
            html += `
                <div class="online-card ${ehVoceMesmo ? 'online-card-you' : ''}">
                    <div class="online-avatar" style="background: ${roleInfo.corGradiente};">
                        ${avatarHtml}
                        <span class="online-dot"></span>
                    </div>
                    
                    <div class="online-content">
                        <div class="online-content-header">
                            <div class="online-name">
                                ${u.nome}
                                ${voceBadge}
                            </div>
                            <span class="online-role" style="background: ${roleInfo.corBg}; color: ${roleInfo.corTexto};">
                                ${roleInfo.icone} ${roleInfo.label}
                            </span>
                        </div>
                        
                        <div class="online-email">
                            <i class="fas fa-envelope"></i>
                            ${u.email}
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
        try {
            const token = localStorage.getItem('auth_token');
            const response = await fetch('/api/admin/usuarios-online', {
                headers: { 'Authorization': `Bearer ${token}` }
            });
            
            const data = await response.json();
            
            if (data.success) {
                // Atualizar apenas o contador no dashboard (sem abrir modal)
                const contadorEl = document.getElementById('usuarios-online');
                if (contadorEl) {
                    contadorEl.textContent = data.total || 0;
                }
                
                // Se o modal estiver aberto, atualizar seu conteúdo
                const modal = document.getElementById('modal');
                if (modal && modal.style.display === 'flex') {
                    // Reabrir o modal com dados novos (simples)
                    this.abrirModalUsuariosOnline();
                }
            }
        } catch (error) {
            console.error('Erro ao atualizar lista:', error);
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