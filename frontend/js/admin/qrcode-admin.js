// ============================================================================
// MÓDULO QR CODE ADMIN
// Arquivo: frontend/js/admin/qrcode-admin.js
// ============================================================================

(function () {
    'use strict';
    
    const QRCodeAdminModule = {

        // ============================================================================
        // MÓDULO COMPLETO DE GERENCIAMENTO DE QR CODES - ADMIN
        // COM CARTÃO HORIZONTAL E MODAIS PARA PDF E ZIP
        // ============================================================================

        // ============ CARREGAR GERENCIAMENTO DE QR CODES ============
        async loadQRCodeManagement() {
            const contentArea = document.getElementById('contentArea');
            
            contentArea.innerHTML = `
                <div style="text-align: center; padding: 60px; background: white; border-radius: 12px;">
                    <div style="width: 50px; height: 50px; border: 5px solid #f3f3f3; border-top: 5px solid #8b5cf6; border-radius: 50%; margin: 0 auto 20px; animation: spin 1s linear infinite;"></div>
                    <p style="color: #6b7280;">Carregando QR Codes do sistema...</p>
                </div>
                <style>@keyframes spin { 0% { transform: rotate(0deg); } 100% { transform: rotate(360deg); } }</style>
            `;

            try {
                const token = localStorage.getItem('auth_token');
                
                const response = await fetch('/api/admin/usuarios?limit=1000', {
                    headers: { 'Authorization': `Bearer ${token}` }
                });
                
                const data = await response.json();
                
                if (!data.success) {
                    throw new Error(data.error || 'Erro ao carregar usuários');
                }
                
                this.todosUsuarios = data.usuarios || [];
                
                this.qrCodesUsuarios = this.todosUsuarios
                    .filter(u => u.qrCodeUsuario)
                    .map(u => ({
                        _id: u._id,
                        nome: u.nome,
                        email: u.email,
                        role: u.role,
                        matricula: u.matricula,
                        turma: u.turma,
                        curso: u.curso,
                        periodo: u.periodo,
                        qrCodeDataUrl: u.qrCodeUsuario,
                        qrCodeGeradoEm: u.qrCodeUsuarioGeradoEm,
                        ativo: u.ativo,
                        precisaAcessibilidade: u.precisaAcessibilidade,
                        telefone: u.telefone,
                        dataNascimento: u.dataNascimento
                    }));
                
                this.usuariosSemQR = this.todosUsuarios.filter(u => !u.qrCodeUsuario);
                this.qrCodesFiltrados = [...this.qrCodesUsuarios];
                this.paginaAtualQR = 1;
                this.itensPorPaginaQR = 20;
                this.viewAtualQR = 'grid';
                this.filtrosQR = {
                    role: 'todos',
                    status: 'todos',
                    turma: 'todas',
                    search: '',
                    ordenacao: 'nome_asc',
                    acessibilidade: 'todos'
                };
                
                this.turmasDisponiveis = [...new Set(this.qrCodesUsuarios.map(u => u.turma).filter(t => t))];
                
                this.configCartao = {
                    tamanho: 'credito',
                    largura: 85,
                    altura: 54,
                    escala: 1,
                    mostrarLogo: true,
                    mostrarRodape: true,
                    margem: 10
                };
                
                contentArea.innerHTML = this.renderQRCodeManagement();
                
                setTimeout(() => {
                    this.renderizarQRCodeManagement();
                    this.configurarEventosQRManagement();
                }, 100);
                
                console.log(`✅ ${this.qrCodesUsuarios.length} QR Codes carregados`);
                
            } catch (error) {
                console.error('❌ Erro:', error);
                contentArea.innerHTML = this.renderQRCodeError(error.message);
            }
        },

        // ============ RENDERIZAR INTERFACE COMPLETA ============
        renderQRCodeManagement() {
            const total = this.qrCodesUsuarios.length;
            const porRole = this.calcularEstatisticasQR();
            
            return `
                <div class="qrcode-container">
                    <div class="qrcode-header">
                        <div class="header-left">
                            <div class="header-icon"><i class="fas fa-qrcode"></i></div>
                            <div class="header-text">
                                <h1>Gerenciamento de QR Codes</h1>
                                <p>Gerencie todos os QR Codes do sistema - Cartões horizontais para impressão</p>
                            </div>
                        </div>
                        
                        <div class="header-actions">
                            <button class="btn-header btn-refresh" onclick="admin.atualizarQRCodeManagement()" title="Atualizar">
                                <i class="fas fa-sync-alt"></i>
                            </button>
                            <button class="btn-header" style="background: #f59e0b; color: white;" onclick="admin.gerarQRCodesPendentes()">
                                <i class="fas fa-magic"></i> Pendentes (${this.usuariosSemQR.length})
                            </button>
                            <button class="btn-header" style="background: #10b981; color: white;" onclick="admin.abrirMenuDownloadTurmas()">
                                <i class="fas fa-school"></i> Por Turma
                            </button>
                            <button class="btn-header" style="background: #8b5cf6; color: white;" onclick="admin.baixarTodosQRCodesCartao()">
                                <i class="fas fa-print"></i> Imprimir Todos
                            </button>
                            <button class="btn-header" style="background: #3b82f6; color: white;" onclick="admin.baixarFiltradosCartao()">
                                <i class="fas fa-filter"></i> Imprimir Filtrados
                            </button>
                            <button class="btn-header" style="background: #ef4444; color: white;" onclick="admin.abrirModalGerarPDF()">
                                <i class="fas fa-file-pdf"></i> Gerar PDF
                            </button>
                            <button class="btn-header" style="background: #6b7280; color: white;" onclick="admin.abrirModalExportarZIP()">
                                <i class="fas fa-archive"></i> Exportar ZIP
                            </button>
                            <button class="btn-header" style="background: #8b5cf6; color: white;" onclick="admin.abrirConfigCartao()">
                                <i class="fas fa-cog"></i> Configurar
                            </button>
                        </div>
                    </div>

                    <!-- CARDS DE ESTATÍSTICAS - MESMO PADRÃO DOS USUÁRIOS -->
                    <div class="stats-grid">
                        <!-- Total -->
                        <div class="stat-card primary" onclick="admin.filtrarQRPorRole('todos')">
                            <div class="stat-icon">
                                <i class="fas fa-qrcode"></i>
                            </div>
                            <div class="stat-content">
                                <span class="stat-label">Total de QR Codes</span>
                                <span class="stat-value" id="statTotalQR">${total}</span>
                                <span class="stat-detail">${this.qrCodesUsuarios.filter(u => u.ativo !== false).length} ativos</span>
                            </div>
                        </div>

                        <!-- Alunos -->
                        <div class="stat-card" onclick="admin.filtrarQRPorRole('aluno')" style="background: white; border-radius: 16px; padding: 20px; box-shadow: 0 2px 8px rgba(0,0,0,0.05); display: flex; align-items: center; gap: 20px; cursor: pointer; border: 1px solid rgba(0,0,0,0.04);">
                            <div class="stat-icon" style="width: 60px; height: 60px; border-radius: 16px; display: flex; align-items: center; justify-content: center; font-size: 24px; color: white; background: linear-gradient(135deg, #10b981, #059669);">
                                <i class="fas fa-user-graduate"></i>
                            </div>
                            <div class="stat-content">
                                <span class="stat-label">Alunos</span>
                                <span class="stat-value" id="statAlunosQR">${porRole.alunos}</span>
                                <span class="stat-detail">Com QR Code</span>
                            </div>
                        </div>

                        <!-- Professores -->
                        <div class="stat-card" onclick="admin.filtrarQRPorRole('professor')" style="background: white; border-radius: 16px; padding: 20px; box-shadow: 0 2px 8px rgba(0,0,0,0.05); display: flex; align-items: center; gap: 20px; cursor: pointer; border: 1px solid rgba(0,0,0,0.04);">
                            <div class="stat-icon" style="width: 60px; height: 60px; border-radius: 16px; display: flex; align-items: center; justify-content: center; font-size: 24px; color: white; background: linear-gradient(135deg, #f59e0b, #d97706);">
                                <i class="fas fa-chalkboard-teacher"></i>
                            </div>
                            <div class="stat-content">
                                <span class="stat-label">Professores</span>
                                <span class="stat-value" id="statProfessoresQR">${porRole.professores}</span>
                                <span class="stat-detail">Com QR Code</span>
                            </div>
                        </div>

                        <!-- Admins -->
                        <div class="stat-card" onclick="admin.filtrarQRPorRole('admin')" style="background: white; border-radius: 16px; padding: 20px; box-shadow: 0 2px 8px rgba(0,0,0,0.05); display: flex; align-items: center; gap: 20px; cursor: pointer; border: 1px solid rgba(0,0,0,0.04);">
                            <div class="stat-icon" style="width: 60px; height: 60px; border-radius: 16px; display: flex; align-items: center; justify-content: center; font-size: 24px; color: white; background: linear-gradient(135deg, #3b82f6, #2563eb);">
                                <i class="fas fa-user-shield"></i>
                            </div>
                            <div class="stat-content">
                                <span class="stat-label">Admins</span>
                                <span class="stat-value" id="statAdminsQR">${porRole.admins}</span>
                                <span class="stat-detail">Administradores</span>
                            </div>
                        </div>

                        <!-- Ativos -->
                        <div class="stat-card success" onclick="admin.filtrarQRPorStatus('ativo')">
                            <div class="stat-icon">
                                <i class="fas fa-check-circle"></i>
                            </div>
                            <div class="stat-content">
                                <span class="stat-label">Ativos</span>
                                <span class="stat-value">${this.qrCodesUsuarios.filter(u => u.ativo !== false).length}</span>
                                <span class="stat-detail">Podem acessar</span>
                            </div>
                        </div>

                        <!-- 🔥 BOTÃO "VER TODOS OS PERFIS" -->
                        <div class="stat-card" onclick="admin.abrirModalTodosPerfisQR()" style="background: linear-gradient(135deg, #8b5cf6, #7c3aed); border-radius: 16px; padding: 20px; box-shadow: 0 4px 12px rgba(139,92,246,0.3); display: flex; align-items: center; gap: 20px; cursor: pointer; border: none; color: white;">
                            <div class="stat-icon" style="width: 60px; height: 60px; border-radius: 16px; display: flex; align-items: center; justify-content: center; font-size: 24px; color: white; background: rgba(255,255,255,0.2);">
                                <i class="fas fa-layer-group"></i>
                            </div>
                            <div class="stat-content">
                                <span class="stat-label" style="color: rgba(255,255,255,0.9);">Todos os Perfis</span>
                                <span class="stat-value" style="color: white;">14</span>
                                <span class="stat-detail" style="color: rgba(255,255,255,0.85);">Clique para ver todos →</span>
                            </div>
                        </div>
                    </div>

                    <div class="filters-card">
                        <div class="filters-header">
                            <div class="filters-title"><i class="fas fa-sliders-h"></i><h3>Filtros Avançados</h3></div>
                            <span class="filters-badge" id="resultadosBadgeQR">${this.qrCodesFiltrados.length} resultados</span>
                        </div>
                        
                        <div class="filters-grid">
                            <div class="filter-group">
                                <label><i class="fas fa-search"></i> Buscar</label>
                                <div class="input-wrapper">
                                    <input type="text" id="buscaQR" placeholder="Nome, email, matrícula..." autocomplete="off">
                                    <i class="fas fa-search input-icon"></i>
                                    <button class="input-clear" onclick="admin.limparBuscaQR()" style="display: none;" id="clearBuscaQR"><i class="fas fa-times"></i></button>
                                </div>
                            </div>
                            
                            <div class="filter-group">
                                <label><i class="fas fa-user-tag"></i> Perfil</label>
                                <select id="filtroRoleQR" class="filter-select" onchange="admin.filtrarQRPorRole(this.value)">
                                    <option value="todos">👥 Todos os perfis</option>
                                    <option value="aluno">👨‍🎓 Alunos</option>
                                    <option value="professor">👨‍🏫 Professores</option>
                                    <option value="setor_pedagogico">👩‍🏫 Setor Pedagógico</option>
                                    <option value="coordenacao_patio">🏃 Coordenação de Pátio</option>
                                    <option value="cozinha">🍽️ Cozinha</option>
                                    <option value="gestao_geral">📊 Gestão Geral</option>
                                    <option value="enfermaria">🏥 Enfermaria</option>
                                    <option value="supervisao">🛡️ Supervisão</option>
                                    <option value="psicologia">🧠 Psicologia</option>
                                    <option value="assistente-social">🤝 Assistente Social</option>
                                    <option value="protagonismo">⭐ Protagonismo</option>
                                    <option value="biblioteca">📚 Biblioteca</option>
                                    <option value="secretaria">🎓 Secretaria</option>
                                    <option value="recepcao">🛎️ Recepção'</option>
                                    <option value="gestao-adm">🧑‍💼 Gestão ADM'</option>
                                    <option value="admin">👑 Administradores</option>
                                </select>
                            </div>
                            
                            <div class="filter-group">
                                <label><i class="fas fa-school"></i> Turma</label>
                                <select id="filtroTurmaQR" class="filter-select" onchange="admin.filtrarQRPorTurma()">
                                    <option value="todas">Todas as turmas</option>
                                    ${this.turmasDisponiveis.map(t => `<option value="${t}">${t}</option>`).join('')}
                                </select>
                            </div>
                            
                            <div class="filter-group">
                                <label><i class="fas fa-circle"></i> Status</label>
                                <select id="filtroStatusQR" class="filter-select" onchange="admin.filtrarQRPorStatus()">
                                    <option value="todos">Todos</option>
                                    <option value="ativo">🟢 Ativos</option>
                                    <option value="inativo">🔴 Inativos</option>
                                </select>
                            </div>
                            
                            <div class="filter-group">
                                <label><i class="fas fa-wheelchair"></i> Acessibilidade</label>
                                <select id="filtroAcessibilidadeQR" class="filter-select" onchange="admin.filtrarQRPorAcessibilidade()">
                                    <option value="todos">Todos</option>
                                    <option value="sim">✅ Com Acessibilidade</option>
                                    <option value="nao">❌ Sem Acessibilidade</option>
                                </select>
                            </div>
                            
                            <div class="filter-group">
                                <label><i class="fas fa-sort"></i> Ordenar</label>
                                <select id="ordenacaoQR" class="filter-select" onchange="admin.ordenarQRCodes()">
                                    <option value="nome_asc">Nome (A-Z)</option>
                                    <option value="nome_desc">Nome (Z-A)</option>
                                    <option value="role_asc">Perfil (A-Z)</option>
                                    <option value="turma_asc">Turma (A-Z)</option>
                                    <option value="data_desc">Mais recentes</option>
                                </select>
                            </div>
                            
                            <div class="filter-actions">
                                <button class="btn-filter" onclick="admin.aplicarFiltrosQR()"><i class="fas fa-filter"></i> Filtrar</button>
                                <button class="btn-filter btn-clear" onclick="admin.limparFiltrosQR()"><i class="fas fa-eraser"></i> Limpar</button>
                            </div>
                        </div>
                    </div>

                    <div class="view-tabs">
                        <button class="view-btn ${this.viewAtualQR === 'grid' ? 'active' : ''}" onclick="admin.mudarViewQR('grid')"><i class="fas fa-th"></i> Cards</button>
                        <button class="view-btn ${this.viewAtualQR === 'list' ? 'active' : ''}" onclick="admin.mudarViewQR('list')"><i class="fas fa-list"></i> Lista</button>
                        <button class="view-btn ${this.viewAtualQR === 'compact' ? 'active' : ''}" onclick="admin.mudarViewQR('compact')"><i class="fas fa-table"></i> Tabela</button>
                    </div>

                    <div id="qrContentGrid" class="qrcode-grid" style="display: ${this.viewAtualQR === 'grid' ? 'grid' : 'none'}"><div class="loading-grid"><i class="fas fa-spinner fa-spin"></i><span>Carregando...</span></div></div>
                    <div id="qrContentList" class="qrcode-list" style="display: ${this.viewAtualQR === 'list' ? 'block' : 'none'}"></div>
                    <div id="qrContentCompact" class="qrcode-compact" style="display: ${this.viewAtualQR === 'compact' ? 'block' : 'none'}"><div class="table-professional"><div class="table-responsive"><table class="data-table"><thead><tr><th>Usuário</th><th>Perfil</th><th>Matrícula</th><th>Turma</th><th>Ações</th></tr></thead><tbody id="tabelaQRCompact"></tbody></table></div></div></div>

                    <div class="pagination-qr" id="paginacaoQR">
                        <button class="btn-page" onclick="admin.paginaAnteriorQR()" id="btnAnteriorQR" disabled><i class="fas fa-chevron-left"></i> Anterior</button>
                        <span class="page-info" id="pageInfoQR">Página 1 de 1</span>
                        <button class="btn-page" onclick="admin.proximaPaginaQR()" id="btnProximaQR" disabled>Próxima <i class="fas fa-chevron-right"></i></button>
                    </div>
                </div>

                ${this.getQRCodeManagementCSS()}
            `;
        },

        // ============ CSS DO MÓDULO ============
        getQRCodeManagementCSS() {
            return `
                <style>
                    .qrcode-container { padding: 24px; max-width: 1400px; margin: 0 auto; }
                    .qrcode-header { background: linear-gradient(135deg, #8b5cf6 0%, #7c3aed 100%); border-radius: 20px; padding: 30px; margin-bottom: 30px; display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 20px; }
                    .header-left { display: flex; align-items: center; gap: 20px; }
                    .header-icon { width: 70px; height: 70px; background: rgba(255,255,255,0.15); border-radius: 20px; display: flex; align-items: center; justify-content: center; font-size: 32px; color: white; }
                    .header-text h1 { color: white; font-size: 28px; font-weight: 600; margin: 0; }
                    .header-text p { color: rgba(255,255,255,0.9); font-size: 14px; margin: 5px 0 0; }
                    .btn-header { padding: 12px 24px; border-radius: 40px; font-size: 14px; font-weight: 600; cursor: pointer; display: flex; align-items: center; gap: 8px; transition: all 0.3s; border: none; }
                    .btn-header.btn-refresh { background: rgba(255,255,255,0.15); color: white; }
                    .stats-grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 20px; margin-bottom: 30px; }
                    .stat-card { background: white; border-radius: 16px; padding: 20px; display: flex; align-items: center; gap: 20px; cursor: pointer; transition: all 0.3s; box-shadow: 0 2px 8px rgba(0,0,0,0.05); }
                    .stat-card:hover { transform: translateY(-4px); box-shadow: 0 8px 16px rgba(0,0,0,0.1); }
                    .stat-card.primary .stat-icon { background: linear-gradient(135deg, #8b5cf6, #7c3aed); }
                    .stat-card.success .stat-icon { background: linear-gradient(135deg, #10b981, #059669); }
                    .stat-card.warning .stat-icon { background: linear-gradient(135deg, #f59e0b, #d97706); }
                    .stat-card.info .stat-icon { background: linear-gradient(135deg, #3b82f6, #2563eb); }
                    .stat-icon { width: 60px; height: 60px; border-radius: 16px; display: flex; align-items: center; justify-content: center; font-size: 24px; color: white; }
                    .stat-content { flex: 1; }
                    .stat-label { display: block; font-size: 12px; color: #6b7280; margin-bottom: 4px; }
                    .stat-value { display: block; font-size: 28px; font-weight: 700; color: #1f2937; }
                    .filters-card { background: white; border-radius: 16px; padding: 20px; margin-bottom: 30px; box-shadow: 0 2px 8px rgba(0,0,0,0.05); }
                    .filters-header { display: flex; justify-content: space-between; align-items: center; margin-bottom: 20px; padding-bottom: 15px; border-bottom: 2px solid #f0f0f0; }
                    .filters-title { display: flex; align-items: center; gap: 10px; }
                    .filters-title i { font-size: 18px; color: #8b5cf6; background: #f3e8ff; padding: 8px; border-radius: 10px; }
                    .filters-title h3 { margin: 0; font-size: 16px; color: #374151; }
                    .filters-badge { background: #8b5cf6; color: white; padding: 4px 12px; border-radius: 30px; font-size: 12px; font-weight: 600; }
                    .filters-grid { display: grid; grid-template-columns: 2fr 1fr 1fr 1fr 1fr 1fr auto; gap: 15px; }
                    .filter-group { display: flex; flex-direction: column; gap: 5px; }
                    .filter-group label { font-size: 12px; font-weight: 600; color: #4b5563; }
                    .input-wrapper { position: relative; }
                    .input-wrapper input { width: 100%; padding: 10px 35px 10px 40px; border: 2px solid #e5e7eb; border-radius: 12px; font-size: 14px; }
                    .input-icon { position: absolute; left: 15px; top: 50%; transform: translateY(-50%); color: #9ca3af; }
                    .input-clear { position: absolute; right: 10px; top: 50%; transform: translateY(-50%); background: none; border: none; color: #9ca3af; cursor: pointer; }
                    .filter-select { width: 100%; padding: 10px 15px; border: 2px solid #e5e7eb; border-radius: 12px; font-size: 14px; background: white; cursor: pointer; }
                    .filter-actions { display: flex; gap: 10px; align-items: flex-end; }
                    .btn-filter { padding: 10px 20px; border: none; border-radius: 12px; font-size: 13px; font-weight: 600; cursor: pointer; background: #8b5cf6; color: white; }
                    .btn-filter.btn-clear { background: #6b7280; }
                    .view-tabs { display: flex; gap: 10px; margin-bottom: 20px; background: white; padding: 10px; border-radius: 12px; }
                    .view-btn { padding: 8px 20px; border: none; background: none; border-radius: 8px; cursor: pointer; font-size: 13px; font-weight: 500; color: #6b7280; display: flex; align-items: center; gap: 5px; }
                    .view-btn.active { background: #8b5cf6; color: white; }
                    .qrcode-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(340px, 1fr)); gap: 20px; min-height: 400px; }
                    .qrcode-card { background: white; border-radius: 16px; overflow: hidden; border: 1px solid #e5e7eb; transition: all 0.3s; position: relative; }
                    .qrcode-card:hover { transform: translateY(-4px); box-shadow: 0 12px 24px rgba(0,0,0,0.1); }
                    .card-badge { position: absolute; top: 12px; right: 12px; padding: 4px 10px; border-radius: 20px; font-size: 10px; font-weight: 600; }
                    .badge-aluno { background: #d1fae5; color: #065f46; }
                    .badge-professor { background: #fef3c7; color: #92400e; }
                    .badge-admin { background: #dbeafe; color: #1e40af; }
                    .qrcode-preview { background: #f8fafc; padding: 25px; text-align: center; border-bottom: 1px solid #e5e7eb; }
                    .qrcode-preview img { width: 150px; height: 150px; margin: 0 auto; border: 2px solid #e5e7eb; border-radius: 16px; padding: 10px; background: white; }
                    .qrcode-info { padding: 16px; }
                    .usuario-nome { font-weight: 600; color: #1f2937; margin-bottom: 8px; font-size: 16px; display: flex; align-items: center; justify-content: space-between; }
                    .usuario-detalhes { font-size: 12px; color: #6b7280; margin-bottom: 4px; display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
                    .card-actions { display: flex; gap: 8px; padding: 12px 16px; background: #f9fafb; border-top: 1px solid #e5e7eb; flex-wrap: wrap; }
                    .card-action-btn { flex: 1; padding: 8px; border: none; border-radius: 8px; cursor: pointer; font-size: 12px; font-weight: 500; display: flex; align-items: center; justify-content: center; gap: 5px; transition: all 0.2s; }
                    .btn-view-qr { background: #e5e7eb; color: #4b5563; }
                    .btn-download-qr { background: #8b5cf6; color: white; }
                    .btn-cartao-qr { background: #10b981; color: white; }
                    .btn-delete-qr { background: #ef4444; color: white; }
                    .pagination-qr { display: flex; justify-content: center; align-items: center; gap: 20px; margin-top: 30px; padding-top: 20px; border-top: 1px solid #e5e7eb; }
                    .btn-page { padding: 8px 20px; border: 1px solid #e5e7eb; background: white; border-radius: 8px; cursor: pointer; font-size: 13px; font-weight: 500; color: #4b5563; }
                    .btn-page:disabled { opacity: 0.5; cursor: not-allowed; }
                    .loading-grid { grid-column: 1 / -1; text-align: center; padding: 60px; color: #6b7280; }
                    .loading-grid i { font-size: 48px; margin-bottom: 15px; display: block; }
                    @media (max-width: 1024px) { .stats-grid { grid-template-columns: repeat(2, 1fr); } .filters-grid { grid-template-columns: 1fr; } }
                    @media (max-width: 768px) { .stats-grid { grid-template-columns: 1fr; } .qrcode-grid { grid-template-columns: 1fr; } }
                </style>
            `;
        },

        // ============ GERAR CARTÃO QR CODE HORIZONTAL (COM LOGO DO CHAPÉU) ============
        gerarCartaoHorizontal(usuario, config = null) {
            const configFinal = config || this.configCartao || { tamanho: 'credito', mostrarLogo: true, mostrarRodape: true, margem: 6 };
            
            let larguraMM = 85, alturaMM = 54, escala = 3.78;
            let margemMM = configFinal.margem || 6;
            
            if (configFinal.tamanho === 'padrao') {
                larguraMM = 85;
                alturaMM = 54;
                escala = 3.78;
            } else if (configFinal.tamanho === 'personalizado' && configFinal.largura && configFinal.altura) {
                larguraMM = configFinal.largura;
                alturaMM = configFinal.altura;
                escala = 3.78;
            }
            
            const larguraComMargemPX = Math.round((larguraMM + margemMM * 2) * escala);
            const alturaComMargemPX = Math.round((alturaMM + margemMM * 2) * escala);
            const larguraCartaoPX = Math.round(larguraMM * escala);
            const alturaCartaoPX = Math.round(alturaMM * escala);
            
            const nome = usuario.nome || 'Usuário';
            const role = usuario.role || 'aluno';
            const matricula = usuario.matricula || 'Não informada';
            const turma = usuario.turma || '';
            const curso = usuario.curso || '';
            const periodo = usuario.periodo || '';
            const dataAtual = new Date();
            const dataEmissao = dataAtual.toLocaleDateString('pt-BR');
            const precisaAcessibilidade = usuario.precisaAcessibilidade === true;
            
            let cursoExibicao = curso || 'Não informado';
            if (role === 'aluno' && !curso && periodo) {
                cursoExibicao = `${periodo}º Período`;
            }
            
            const isAluno = role === 'aluno';
            const temCursoTurma = isAluno && cursoExibicao && turma;
            
            let roleIcon = '';
            let roleLabel = '';
            switch(role) {
                case 'aluno': 
                    roleIcon = '👨‍🎓'; 
                    roleLabel = 'ALUNO';
                    break;
                case 'professor': 
                    roleIcon = '👨‍🏫'; 
                    roleLabel = 'PROFESSOR';
                    break;
                case 'admin': 
                    roleIcon = '👑'; 
                    roleLabel = 'ADMIN';
                    break;
                case 'super_admin': 
                    roleIcon = '👑'; 
                    roleLabel = 'SUPER ADMIN';
                    break;
                default: 
                    roleIcon = '👤'; 
                    roleLabel = role.toUpperCase();
            }
            
            return `
                <!DOCTYPE html>
                <html lang="pt-BR">
                <head>
                    <meta charset="UTF-8">
                    <meta name="viewport" content="width=device-width, initial-scale=1.0">
                    <title>Cartão QR Code - ${nome}</title>
                    <style>
                        @media print {
                            @page {
                                size: ${larguraMM + margemMM * 2}mm ${alturaMM + margemMM * 2}mm;
                                margin: 0mm;
                            }
                            body { margin: 0; padding: 0; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
                            .no-print { display: none; }
                            .student-card { page-break-inside: avoid; break-inside: avoid; box-shadow: none; border: 1px solid #ddd; }
                        }
                        * { box-sizing: border-box; margin: 0; padding: 0; }
                        
                        body {
                            background: white;
                            display: flex;
                            justify-content: center;
                            align-items: center;
                            min-height: 100vh;
                            padding: 0;
                            margin: 0;
                            font-family: 'Segoe UI', Arial, sans-serif;
                        }
                        
                        .cartao-container {
                            width: ${larguraComMargemPX}px;
                            height: ${alturaComMargemPX}px;
                            display: flex;
                            justify-content: center;
                            align-items: center;
                            background: white;
                        }
                        
                        .student-card {
                            width: ${larguraCartaoPX}px;
                            height: ${alturaCartaoPX}px;
                            margin: 0 auto;
                            padding: 4px 8px 3px 8px;
                            background: linear-gradient(135deg, #ffffff 0%, #f8f9ff 100%);
                            border: 1px solid #d9def3;
                            border-radius: 10px;
                            box-shadow: 0 4px 12px rgba(35, 55, 120, 0.08);
                            overflow: hidden;
                            position: relative;
                            display: flex;
                            flex-direction: column;
                        }
                        
                        .student-card::before {
                            content: "";
                            position: absolute;
                            top: 0;
                            left: 0;
                            width: 100%;
                            height: 3px;
                            background: linear-gradient(90deg, #3949db, #6a5cff, #3949db);
                        }
                        
                        .card-header {
                            display: flex;
                            align-items: center;
                            justify-content: space-between;
                            padding-top: 1px;
                            margin-bottom: 0px;
                        }
                        
                        .brand {
                            display: flex;
                            align-items: center;
                            gap: 4px;
                        }
                        
                        .brand-icon {
                            width: 18px;
                            height: 18px;
                            display: flex;
                            align-items: center;
                            justify-content: center;
                            font-size: 9px;
                            border-radius: 5px;
                            background: linear-gradient(135deg, #263b86, #4a59d9);
                            flex-shrink: 0;
                            color: white;
                        }
                        
                        .brand-icon img {
                            width: 12px;
                            height: 12px;
                            object-fit: contain;
                        }
                        
                        .brand h2 {
                            margin: 0;
                            color: #1f3268;
                            font-size: 8px;
                            font-weight: 800;
                            line-height: 1.1;
                        }
                        
                        .brand span {
                            display: block;
                            color: #6d748c;
                            font-size: 5.5px;
                            font-weight: 500;
                            line-height: 1.1;
                        }
                        
                        .instituicao {
                            text-align: right;
                            line-height: 1.2;
                            flex-shrink: 0;
                        }
                        
                        .instituicao .nome {
                            color: #1f3268;
                            font-size: 6px;
                            font-weight: 700;
                            text-transform: uppercase;
                            letter-spacing: 0.5px;
                        }
                        
                        .instituicao .local {
                            color: #6d748c;
                            font-size: 4.5px;
                            font-weight: 500;
                            display: block;
                        }
                        
                        .card-title {
                            display: flex;
                            align-items: center;
                            justify-content: center;
                            gap: 3px;
                            margin: 0px 0;
                        }
                        
                        .card-title span {
                            height: 1px;
                            flex: 1;
                            max-width: 40px;
                            background: #bfc7ec;
                        }
                        
                        .card-title h3 {
                            margin: 0;
                            color: #4d5ab3;
                            font-size: 5.5px;
                            letter-spacing: 1px;
                            white-space: nowrap;
                            font-weight: 700;
                            text-transform: uppercase;
                        }
                        
                        .student-name {
                            text-align: center;
                            color: #182d67;
                            font-size: 10px;
                            font-weight: 900;
                            letter-spacing: 0.2px;
                            text-transform: uppercase;
                            margin: 0px 0 1px 0;
                            line-height: 1.1;
                        }
                        
                        .student-name .acessibilidade-badge {
                            display: inline-block;
                            background: #dbeafe;
                            color: #1e40af;
                            padding: 0px 3px;
                            border-radius: 5px;
                            font-size: 4px;
                            font-weight: 600;
                            margin-left: 2px;
                            vertical-align: middle;
                            text-transform: none;
                        }
                        
                        .qr-container {
                            display: flex;
                            flex-direction: column;
                            align-items: center;
                            justify-content: center;
                            flex: 1;
                            margin: 0px 0;
                        }
                        
                        .qr-box {
                            padding: 2px;
                            background: white;
                            border: 1.5px solid #c9d0f2;
                            border-radius: 6px;
                            box-shadow: 0 2px 6px rgba(50, 65, 130, 0.05);
                        }
                        
                        .qr-box img {
                            display: block;
                            width: 110px;
                            height: 110px;
                            max-width: 100%;
                            border-radius: 2px;
                        }
                        
                        .qr-container p {
                            margin-top: 0px;
                            color: #6c748d;
                            font-size: 4.5px;
                            font-weight: 500;
                        }
                        
                        .student-info {
                            display: flex;
                            align-items: stretch;
                            justify-content: space-between;
                            margin-top: 1px;
                            padding: 2px 4px;
                            background: white;
                            border: 1px solid #dce1f2;
                            border-radius: 5px;
                            box-shadow: 0 2px 6px rgba(30, 45, 100, 0.03);
                        }
                        
                        .info-item {
                            flex: 1;
                            display: flex;
                            flex-direction: column;
                            align-items: center;
                            justify-content: center;
                            text-align: center;
                        }
                        
                        .info-item span {
                            color: #73798c;
                            font-size: 3.5px;
                            font-weight: 700;
                            letter-spacing: 0.3px;
                            text-transform: uppercase;
                        }
                        
                        .info-item strong {
                            margin-top: 0px;
                            color: #1d3169;
                            font-size: 5.5px;
                            font-weight: 800;
                        }
                        
                        .info-divider {
                            width: 1px;
                            margin: 1px 2px;
                            background: #d8dced;
                        }
                        
                        .card-footer {
                            display: flex;
                            justify-content: space-between;
                            align-items: center;
                            margin-top: 1px;
                            padding-top: 1px;
                            border-top: 1px solid #e5e7eb;
                            font-size: 4px;
                            color: #94a3b8;
                        }
                        
                        .card-footer .role-badge {
                            display: flex;
                            align-items: center;
                            gap: 2px;
                            font-weight: 600;
                            color: #4d5ab3;
                            font-size: 4px;
                        }
                        
                        .card-footer .status-texto {
                            font-weight: 600;
                            color: #10b981;
                            font-size: 4px;
                        }
                        
                        .btn-print {
                            display: block;
                            width: ${larguraCartaoPX}px;
                            margin: 5px auto 0;
                            padding: 3px;
                            background: #3949db;
                            color: white;
                            border: none;
                            border-radius: 4px;
                            font-size: 7px;
                            font-weight: 600;
                            cursor: pointer;
                        }
                        
                        @media print {
                            body { padding: 0; margin: 0; background: white; }
                            .btn-print { display: none; }
                            .student-card { box-shadow: none; border: 1px solid #ddd; }
                        }
                    </style>
                </head>
                <body>
                    <div>
                        <div class="cartao-container">
                            <div class="student-card">
                                <div class="card-header">
                                    <div class="brand">
                                        <div class="brand-icon">
                                            <img src="/icons/favicon.ico" alt="Logo" onerror="this.src='data:image/svg+xml,%3Csvg xmlns=\\'http://www.w3.org/2000/svg\\' viewBox=\\'0 0 100 100\\'%3E%3Ctext x=\\'50\\' y=\\'55\\' text-anchor=\\'middle\\' font-size=\\'40\\' fill=\\'white\\'%3E🎓%3C/text%3E%3C/svg%3E'">
                                        </div>
                                        <div>
                                            <h2>EDUCAPLENO</h2>
                                            <span>2026</span>
                                        </div>
                                    </div>
                                    <div class="instituicao">
                                        <div class="nome">IEMA PLENO</div>
                                        <span class="local">SÃO LUÍS - CENTRO</span>
                                    </div>
                                </div>
                                
                                <div class="card-title">
                                    <span></span>
                                    <h3>CARTÃO DE IDENTIFICAÇÃO</h3>
                                    <span></span>
                                </div>
                                
                                <div class="student-name">
                                    ${this.escapeHtml(nome)}
                                    ${precisaAcessibilidade ? '<span class="acessibilidade-badge">♿</span>' : ''}
                                </div>
                                
                                <div class="qr-container">
                                    <div class="qr-box">
                                        <img src="${usuario.qrCodeDataUrl}" alt="QR Code de ${nome}">
                                    </div>
                                    <p>Escaneie para verificar</p>
                                </div>
                                
                                <div class="student-info">
                                    ${temCursoTurma ? `
                                    <div class="info-item">
                                        <span>CURSO</span>
                                        <strong>${cursoExibicao}</strong>
                                    </div>
                                    <div class="info-divider"></div>
                                    <div class="info-item">
                                        <span>TURMA</span>
                                        <strong>${turma}</strong>
                                    </div>
                                    <div class="info-divider"></div>
                                    <div class="info-item">
                                        <span>DATA DE EMISSÃO</span>
                                        <strong>${dataEmissao}</strong>
                                    </div>
                                    ` : `
                                    <div class="info-item">
                                        <span>MATRÍCULA</span>
                                        <strong>${matricula}</strong>
                                    </div>
                                    <div class="info-divider"></div>
                                    <div class="info-item">
                                        <span>DATA DE EMISSÃO</span>
                                        <strong>${dataEmissao}</strong>
                                    </div>
                                    <div class="info-divider"></div>
                                    <div class="info-item">
                                        <span>PERFIL</span>
                                        <strong>${roleLabel}</strong>
                                    </div>
                                    `}
                                </div>
                                
                                <div class="card-footer">
                                    <span class="role-badge">${roleIcon} ${roleLabel}</span>
                                    <span class="status-texto">● Válido</span>
                                </div>
                            </div>
                        </div>
                        <button class="btn-print no-print" onclick="window.print()"><i class="fas fa-print"></i> Imprimir Cartão</button>
                    </div>
                </body>
                </html>
            `;
        },

        // ============ MODAL PARA GERAR PDF ============
        async abrirModalGerarPDF() {
            if (this.qrCodesFiltrados.length === 0) {
                this.showToast('❌ Nenhum QR Code para exportar', 'error');
                return;
            }
            
            const modalBody = document.getElementById('modalBody');
            modalBody.innerHTML = `
                <div style="padding: 20px; text-align: center;">
                    <div style="margin-bottom: 20px;">
                        <div style="width: 60px; height: 60px; background: linear-gradient(135deg, #ef4444, #dc2626); border-radius: 50%; display: flex; align-items: center; justify-content: center; margin: 0 auto 15px;">
                            <i class="fas fa-file-pdf" style="font-size: 28px; color: white;"></i>
                        </div>
                        <h3 style="margin: 0 0 10px;">Gerar PDF</h3>
                        <p style="color: #6b7280;">Selecione o formato do PDF para <strong>${this.qrCodesFiltrados.length}</strong> item(ns)</p>
                    </div>
                    
                    <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 15px; margin-bottom: 20px;">
                        <div onclick="admin.gerarPDFApenasQRCodes()" style="
                            background: #f3e8ff;
                            border: 2px solid #8b5cf6;
                            border-radius: 16px;
                            padding: 20px;
                            cursor: pointer;
                            transition: all 0.3s;
                            text-align: center;
                        " onmouseover="this.style.transform='translateY(-4px)'; this.style.boxShadow='0 8px 16px rgba(139,92,246,0.2)';" onmouseout="this.style.transform='translateY(0)'; this.style.boxShadow='none';">
                            <i class="fas fa-qrcode" style="font-size: 48px; color: #8b5cf6; margin-bottom: 10px;"></i>
                            <h4 style="margin: 0 0 5px;">Apenas QR Code</h4>
                            <p style="font-size: 12px; color: #6b7280; margin: 0;">PDF apenas com os QR Codes</p>
                        </div>
                        
                        <div onclick="admin.gerarPDFCartoes()" style="
                            background: #ecfdf5;
                            border: 2px solid #10b981;
                            border-radius: 16px;
                            padding: 20px;
                            cursor: pointer;
                            transition: all 0.3s;
                            text-align: center;
                        " onmouseover="this.style.transform='translateY(-4px)'; this.style.boxShadow='0 8px 16px rgba(16,185,129,0.2)';" onmouseout="this.style.transform='translateY(0)'; this.style.boxShadow='none';">
                            <i class="fas fa-id-card" style="font-size: 48px; color: #10b981; margin-bottom: 10px;"></i>
                            <h4 style="margin: 0 0 5px;">Cartão Completo</h4>
                            <p style="font-size: 12px; color: #6b7280; margin: 0;">PDF com cartões de identificação</p>
                        </div>
                    </div>
                    
                    <button onclick="admin.closeModal()" style="padding: 10px 20px; background: #6b7280; color: white; border: none; border-radius: 8px; cursor: pointer; font-size: 13px;">Cancelar</button>
                </div>
            `;
            
            document.getElementById('modalTitle').innerHTML = '<i class="fas fa-file-pdf"></i> Gerar PDF';
            this.configurarModal({ hideSave: true });
            this.openModal();
        },

        // ============ MODAL PARA EXPORTAR ZIP ============
        async abrirModalExportarZIP() {
            if (this.qrCodesFiltrados.length === 0) {
                this.showToast('❌ Nenhum QR Code para exportar', 'error');
                return;
            }
            
            const modalBody = document.getElementById('modalBody');
            modalBody.innerHTML = `
                <div style="padding: 20px; text-align: center;">
                    <div style="margin-bottom: 20px;">
                        <div style="width: 60px; height: 60px; background: linear-gradient(135deg, #6b7280, #4b5563); border-radius: 50%; display: flex; align-items: center; justify-content: center; margin: 0 auto 15px;">
                            <i class="fas fa-archive" style="font-size: 28px; color: white;"></i>
                        </div>
                        <h3 style="margin: 0 0 10px;">Exportar ZIP</h3>
                        <p style="color: #6b7280;">Selecione o formato do ZIP para <strong>${this.qrCodesFiltrados.length}</strong> item(ns)</p>
                    </div>
                    
                    <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 15px; margin-bottom: 20px;">
                        <div onclick="admin.exportarZIPApenasQRCodes()" style="
                            background: #f3e8ff;
                            border: 2px solid #8b5cf6;
                            border-radius: 16px;
                            padding: 20px;
                            cursor: pointer;
                            transition: all 0.3s;
                            text-align: center;
                        " onmouseover="this.style.transform='translateY(-4px)'; this.style.boxShadow='0 8px 16px rgba(139,92,246,0.2)';" onmouseout="this.style.transform='translateY(0)'; this.style.boxShadow='none';">
                            <i class="fas fa-qrcode" style="font-size: 48px; color: #8b5cf6; margin-bottom: 10px;"></i>
                            <h4 style="margin: 0 0 5px;">Apenas QR Code</h4>
                            <p style="font-size: 12px; color: #6b7280; margin: 0;">ZIP apenas com as imagens PNG dos QR Codes</p>
                        </div>
                        
                        <div onclick="admin.exportarZIPCartoes()" style="
                            background: #ecfdf5;
                            border: 2px solid #10b981;
                            border-radius: 16px;
                            padding: 20px;
                            cursor: pointer;
                            transition: all 0.3s;
                            text-align: center;
                        " onmouseover="this.style.transform='translateY(-4px)'; this.style.boxShadow='0 8px 16px rgba(16,185,129,0.2)';" onmouseout="this.style.transform='translateY(0)'; this.style.boxShadow='none';">
                            <i class="fas fa-id-card" style="font-size: 48px; color: #10b981; margin-bottom: 10px;"></i>
                            <h4 style="margin: 0 0 5px;">Cartão Completo</h4>
                            <p style="font-size: 12px; color: #6b7280; margin: 0;">ZIP com os cartões em HTML</p>
                        </div>
                    </div>
                    
                    <button onclick="admin.closeModal()" style="padding: 10px 20px; background: #6b7280; color: white; border: none; border-radius: 8px; cursor: pointer; font-size: 13px;">Cancelar</button>
                </div>
            `;
            
            document.getElementById('modalTitle').innerHTML = '<i class="fas fa-archive"></i> Exportar ZIP';
            this.configurarModal({ hideSave: true });
            this.openModal();
        },

        // ============ GERAR PDF APENAS QR CODES ============
        async gerarPDFApenasQRCodes() {
            this.closeModal();
            
            if (this.qrCodesFiltrados.length === 0) {
                this.showToast('❌ Nenhum QR Code para exportar', 'error');
                return;
            }
            
            this.showToast(`📄 Gerando PDF com ${this.qrCodesFiltrados.length} QR Codes...`, 'info');
            
            let htmlCompleto = `<!DOCTYPE html>
            <html>
            <head>
                <meta charset="UTF-8">
                <title>QR Codes - EducaPleno</title>
                <style>
                    @media print {
                        @page { size: landscape; margin: 0.5cm; }
                        body { margin: 0; padding: 0; }
                        .page-break { page-break-after: always; break-after: page; }
                    }
                    body { font-family: Arial, sans-serif; padding: 20px; background: white; }
                    .qrcode-grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 20px; }
                    .qrcode-item { text-align: center; padding: 15px; border: 1px solid #e5e7eb; border-radius: 8px; }
                    .qrcode-item img { width: 150px; height: 150px; margin: 0 auto; }
                    .qrcode-item h4 { margin: 10px 0 5px; font-size: 14px; }
                    .qrcode-item p { margin: 0; font-size: 11px; color: #6b7280; }
                </style>
            </head>
            <body>
                <div class="qrcode-grid">
            `;
            
            for (let i = 0; i < this.qrCodesFiltrados.length; i++) {
                const usuario = this.qrCodesFiltrados[i];
                htmlCompleto += `
                    <div class="qrcode-item">
                        <img src="${usuario.qrCodeDataUrl}" alt="QR Code">
                        <h4>${this.escapeHtml(usuario.nome)}</h4>
                        <p>${usuario.matricula || 'Sem matrícula'}</p>
                        <p>${usuario.email || ''}</p>
                    </div>
                `;
                if ((i + 1) % 8 === 0 && i < this.qrCodesFiltrados.length - 1) {
                    htmlCompleto += `</div><div class="page-break"></div><div class="qrcode-grid">`;
                }
            }
            
            htmlCompleto += `</div></body></html>`;
            
            const printWindow = window.open('', '_blank');
            printWindow.document.write(htmlCompleto);
            printWindow.document.close();
            printWindow.onload = function() { setTimeout(() => { printWindow.print(); printWindow.onafterprint = function() { printWindow.close(); }; }, 500); };
            
            this.showToast(`✅ ${this.qrCodesFiltrados.length} QR Codes prontos para PDF!`, 'success');
        },

        // ============ GERAR PDF COM CARTÕES (MESMA LÓGICA DA IMPRESSÃO) ============
        async gerarPDFCartoes() {
            this.closeModal();
            
            if (this.qrCodesFiltrados.length === 0) {
                this.showToast('❌ Nenhum cartão para exportar', 'error');
                return;
            }
            
            this.showToast(`📄 Gerando ${this.qrCodesFiltrados.length} cartões em PDF...`, 'info');
            
            const configCartao = this.configCartao || { tamanho: 'credito', margem: 10 };
            
            let larguraCartaoMM = 85;
            let alturaCartaoMM = 54;
            
            if (configCartao.tamanho === 'padrao') {
                larguraCartaoMM = 105;
                alturaCartaoMM = 74;
            } else if (configCartao.tamanho === 'personalizado' && configCartao.largura && configCartao.altura) {
                larguraCartaoMM = configCartao.largura;
                alturaCartaoMM = configCartao.altura;
            }
            
            const larguraPaginaMM = 210;
            const alturaPaginaMM = 297;
            const margemMM = 3; // Reduzido de 10 para 3
            const espacamentoMM = 0; // Reduzido de 5 para 0
            
            // FORÇAR 2 colunas e 4 linhas
            const cartoesPorLinha = 2;
            const cartoesPorColuna = 4;
            const cartoesPorPagina = cartoesPorLinha * cartoesPorColuna;
            const totalPaginas = Math.ceil(this.qrCodesFiltrados.length / cartoesPorPagina);
            
            console.log(`📐 Configuração do PDF (igual à impressão):`);
            console.log(`   Tamanho do cartão: ${larguraCartaoMM}mm x ${alturaCartaoMM}mm`);
            console.log(`   Cartões por linha: ${cartoesPorLinha}`);
            console.log(`   Cartões por coluna: ${cartoesPorColuna}`);
            console.log(`   Cartões por página: ${cartoesPorPagina}`);
            console.log(`   Total de páginas: ${totalPaginas}`);
            
            const printWindow = window.open('', '_blank');
            
            let cssEstilos = '';
            if (this.qrCodesFiltrados.length > 0) {
                const primeiroUsuario = this.qrCodesFiltrados[0];
                const cartaoHtmlCompleto = this.gerarCartaoHorizontal(primeiroUsuario, this.configCartao);
                const styleMatch = cartaoHtmlCompleto.match(/<style>([\s\S]*?)<\/style>/);
                if (styleMatch) {
                    cssEstilos = styleMatch[1];
                }
            }
            
            printWindow.document.write(`
                <!DOCTYPE html>
                <html>
                <head>
                    <meta charset="UTF-8">
                    <title>Cartões QR Code - EducaPleno</title>
                    <style>
                        /* Estilos dos cartões */
                        ${cssEstilos}
                        
                        /* Estilos para impressão e PDF */
                        @media print {
                            @page {
                                size: A4;
                                margin: ${margemMM}mm;
                            }
                            body {
                                margin: 0;
                                padding: 0;
                                -webkit-print-color-adjust: exact;
                                print-color-adjust: exact;
                            }
                            .page-break {
                                page-break-after: always;
                                break-after: page;
                            }
                            .btn-print, .no-print {
                                display: none !important;
                            }
                            .cartoes-grid {
                                display: grid;
                                grid-template-columns: repeat(${cartoesPorLinha}, 1fr);
                                gap: ${espacamentoMM}mm;
                                page-break-inside: avoid;
                            }
                            .cartao-container {
                                margin: 0;
                                padding: 0;
                                break-inside: avoid;
                                page-break-inside: avoid;
                            }
                            .cartao {
                                border: 1px solid #ddd;
                                box-shadow: none;
                            }
                        }
                        
                        /* Estilos para tela */
                        body {
                            font-family: 'Segoe UI', Arial, sans-serif;
                            background: #e0e0e0;
                            margin: 0;
                            padding: 20px;
                        }
                        .info-header {
                            background: linear-gradient(135deg, #8b5cf6, #7c3aed);
                            color: white;
                            padding: 15px 20px;
                            border-radius: 12px;
                            margin-bottom: 20px;
                            display: flex;
                            justify-content: space-between;
                            align-items: center;
                            flex-wrap: wrap;
                            gap: 10px;
                        }
                        .info-header h2 {
                            margin: 0;
                            font-size: 18px;
                        }
                        .info-header p {
                            margin: 5px 0 0;
                            font-size: 13px;
                            opacity: 0.9;
                        }
                        .btn-pdf {
                            display: inline-block;
                            padding: 10px 24px;
                            background: #10b981;
                            color: white;
                            border: none;
                            border-radius: 8px;
                            font-size: 14px;
                            font-weight: 600;
                            cursor: pointer;
                        }
                        .btn-pdf:hover {
                            background: #059669;
                        }
                        .config-info {
                            background: #f3f4f6;
                            padding: 10px 15px;
                            border-radius: 8px;
                            margin-bottom: 20px;
                            font-size: 13px;
                            color: #4b5563;
                            text-align: center;
                        }
                        .cartoes-grid {
                            display: grid;
                            grid-template-columns: repeat(${cartoesPorLinha}, 1fr);
                            gap: ${espacamentoMM}mm;
                            justify-content: center;
                            background: white;
                            padding: ${margemMM}mm;
                            margin-bottom: 20px;
                            border-radius: 8px;
                        }
                        .cartao-container {
                            margin: 0;
                            padding: 0;
                            break-inside: avoid;
                            page-break-inside: avoid;
                        }
                        .footer-info {
                            text-align: center;
                            margin-top: 20px;
                            padding: 10px;
                            font-size: 12px;
                            color: #6b7280;
                            border-top: 1px solid #e5e7eb;
                        }
                        @media print {
                            body {
                                background: white;
                                padding: 0;
                            }
                            .info-header, .config-info, .btn-pdf, .footer-info {
                                display: none;
                            }
                            .cartoes-grid {
                                padding: 0;
                                margin: 0;
                                border-radius: 0;
                            }
                        }
                    </style>
                </head>
                <body>
                    <div class="info-header no-print">
                        <div>
                            <h2>📄 Cartões QR Code - EducaPleno</h2>
                            <p>${this.qrCodesFiltrados.length} cartões | ${cartoesPorLinha}×${cartoesPorColuna} por página | ${totalPaginas} página(s)</p>
                        </div>
                        <div>
                            <button class="btn-pdf" onclick="window.print()">
                                🖨️ Salvar como PDF / Imprimir
                            </button>
                        </div>
                    </div>
                    <div class="config-info no-print">
                        📐 Configuração: Cartão ${larguraCartaoMM}×${alturaCartaoMM}mm | 
                        ${cartoesPorLinha} cartões por linha × ${cartoesPorColuna} cartões por coluna = ${cartoesPorPagina} cartões por página
                    </div>
            `);
            
            // Gerar páginas
            for (let pagina = 0; pagina < totalPaginas; pagina++) {
                const inicio = pagina * cartoesPorPagina;
                const fim = Math.min(inicio + cartoesPorPagina, this.qrCodesFiltrados.length);
                const cartoesPagina = this.qrCodesFiltrados.slice(inicio, fim);
                
                printWindow.document.write(`
                    <div class="cartoes-grid">
                `);
                
                for (const usuario of cartoesPagina) {
                    const cartaoHtmlCompleto = this.gerarCartaoHorizontal(usuario, this.configCartao);
                    const tempDiv = printWindow.document.createElement('div');
                    tempDiv.innerHTML = cartaoHtmlCompleto;
                    let cartaoElement = tempDiv.querySelector('.cartao-container');
                    
                    if (cartaoElement) {
                        printWindow.document.write(cartaoElement.outerHTML);
                    } else {
                        printWindow.document.write(`
                            <div class="cartao-container">
                                <div class="cartao" style="border:1px solid #ddd; border-radius:12px; padding:10px; display:flex;">
                                    <div style="flex:2;">
                                        <strong>${this.escapeHtml(usuario.nome)}</strong><br>
                                        <small>${usuario.matricula || '-'}</small>
                                    </div>
                                    <div style="flex:1;">
                                        <img src="${usuario.qrCodeDataUrl}" style="width:100%; max-width:80px;">
                                    </div>
                                </div>
                            </div>
                        `);
                    }
                }
                
                // Adicionar espaços vazios para completar a página
                const cartoesFaltando = cartoesPorPagina - cartoesPagina.length;
                for (let i = 0; i < cartoesFaltando; i++) {
                    printWindow.document.write(`
                        <div class="cartao-container" style="visibility: hidden;">
                            <div class="cartao" style="border: 1px dashed #ccc; background: transparent; min-height: ${alturaCartaoMM}mm;"></div>
                        </div>
                    `);
                }
                
                printWindow.document.write(`</div>`);
                
                if (pagina < totalPaginas - 1) {
                    printWindow.document.write(`<div class="page-break"></div>`);
                }
            }
            
            printWindow.document.write(`
                    <div class="footer-info no-print">
                        <p>Documento gerado em ${new Date().toLocaleString('pt-BR')} - EducaPleno</p>
                        <p>Para salvar como PDF, clique no botão acima e escolha "Salvar como PDF" na janela de impressão.</p>
                    </div>
                </body>
                </html>
            `);
            
            printWindow.document.close();
            
            setTimeout(() => {
                printWindow.focus();
            }, 500);
            
            this.showToast(`✅ ${this.qrCodesFiltrados.length} cartões organizados em ${totalPaginas} página(s)!`, 'success');
        },

        // ============ EXPORTAR ZIP COM CARTÕES COMO IMAGENS JPG/PNG ============
        async exportarZIPCartoes() {
            this.closeModal();
            
            if (this.qrCodesFiltrados.length === 0) {
                this.showToast('❌ Nenhum cartão para exportar', 'error');
                return;
            }
            
            if (typeof JSZip === 'undefined') {
                this.showToast('❌ Biblioteca JSZip não carregada. Recarregue a página.', 'error');
                return;
            }
            
            this.showToast(`📦 Preparando ${this.qrCodesFiltrados.length} cartões como imagens...`, 'info');
            
            const zip = new JSZip();
            let count = 0;
            let erros = 0;
            
            for (const usuario of this.qrCodesFiltrados) {
                try {
                    // Criar um elemento canvas para converter o cartão em imagem
                    const cartaoHtml = this.gerarCartaoHorizontal(usuario, this.configCartao);
                    
                    // Criar um iframe/div temporário para renderizar o cartão
                    const tempDiv = document.createElement('div');
                    tempDiv.style.position = 'absolute';
                    tempDiv.style.top = '-9999px';
                    tempDiv.style.left = '-9999px';
                    tempDiv.innerHTML = cartaoHtml;
                    document.body.appendChild(tempDiv);
                    
                    // Aguardar a renderização
                    await new Promise(resolve => setTimeout(resolve, 100));
                    
                    // Encontrar o cartão dentro do tempDiv
                    const cartaoElement = tempDiv.querySelector('.cartao-container');
                    
                    if (cartaoElement) {
                        // Usar html2canvas para converter em imagem
                        if (typeof html2canvas === 'undefined') {
                            this.showToast('❌ Biblioteca html2canvas não carregada. Recarregue a página.', 'error');
                            document.body.removeChild(tempDiv);
                            return;
                        }
                        
                        const canvas = await html2canvas(cartaoElement, {
                            scale: 2,
                            backgroundColor: '#ffffff',
                            logging: false,
                            useCORS: true
                        });
                        
                        // Converter canvas para blob (PNG)
                        const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/png'));
                        
                        if (blob) {
                            const nomeLimpo = usuario.nome.replace(/[^a-zA-Z0-9]/g, '_');
                            const nomeArquivo = `cartao-${nomeLimpo}-${usuario.matricula || usuario._id}.png`;
                            zip.file(nomeArquivo, blob);
                            count++;
                        } else {
                            erros++;
                        }
                    } else {
                        erros++;
                    }
                    
                    // Remover o elemento temporário
                    document.body.removeChild(tempDiv);
                    
                } catch (error) {
                    console.error(`Erro ao processar ${usuario.nome}:`, error);
                    erros++;
                }
            }
            
            if (count === 0) {
                this.showToast('❌ Nenhum arquivo válido para exportar', 'error');
                return;
            }
            
            const content = await zip.generateAsync({ type: 'blob' });
            const url = URL.createObjectURL(content);
            const a = document.createElement('a');
            a.href = url;
            a.download = `cartoes-${new Date().toISOString().slice(0, 19).replace(/:/g, '-')}.zip`;
            a.click();
            URL.revokeObjectURL(url);
            
            this.showToast(`✅ ${count} cartões exportados como imagens! (${erros} erros)`, 'success');
        },

        // ============ EXPORTAR ZIP APENAS QR CODES (JÁ ESTÁ CORRETO - PNG) ============
        async exportarZIPApenasQRCodes() {
            this.closeModal();
            
            if (this.qrCodesFiltrados.length === 0) {
                this.showToast('❌ Nenhum QR Code para exportar', 'error');
                return;
            }
            
            if (typeof JSZip === 'undefined') {
                this.showToast('❌ Biblioteca JSZip não carregada. Recarregue a página.', 'error');
                return;
            }
            
            this.showToast(`📦 Preparando ${this.qrCodesFiltrados.length} QR Codes...`, 'info');
            
            const zip = new JSZip();
            let count = 0;
            
            for (const usuario of this.qrCodesFiltrados) {
                try {
                    let base64Data = usuario.qrCodeDataUrl;
                    if (base64Data.includes(',')) base64Data = base64Data.split(',')[1];
                    if (base64Data) {
                        const nomeLimpo = usuario.nome.replace(/[^a-zA-Z0-9]/g, '_');
                        zip.file(`qrcode-${nomeLimpo}-${usuario.matricula || usuario._id}.png`, base64Data, { base64: true });
                        count++;
                    }
                } catch (error) { console.error(error); }
            }
            
            if (count === 0) { this.showToast('❌ Nenhum arquivo válido', 'error'); return; }
            
            const content = await zip.generateAsync({ type: 'blob' });
            const url = URL.createObjectURL(content);
            const a = document.createElement('a');
            a.href = url;
            a.download = `qrcodes-${new Date().toISOString().slice(0, 19).replace(/:/g, '-')}.zip`;
            a.click();
            URL.revokeObjectURL(url);
            
            this.showToast(`✅ ${count} QR Codes exportados!`, 'success');
        },

        // ============ ABRIR CONFIGURAÇÃO DO CARTÃO ============
        abrirConfigCartao() {
            const modalBody = document.getElementById('modalBody');
            modalBody.innerHTML = `
                <div style="padding: 20px;">
                    <h3 style="margin: 0 0 15px;">Configurações do Cartão</h3>
                    <div class="form-group" style="margin-bottom: 15px;">
                        <label style="display: block; margin-bottom: 5px;">Tamanho do Cartão</label>
                        <select id="configTamanhoCartao" class="form-control" style="width: 100%; padding: 10px; border-radius: 8px;">
                            <option value="credito" ${this.configCartao.tamanho === 'credito' ? 'selected' : ''}>💳 Cartão de Crédito (85x54mm)</option>
                            <option value="padrao" ${this.configCartao.tamanho === 'padrao' ? 'selected' : ''}>📇 Padrão (105x74mm)</option>
                            <option value="personalizado" ${this.configCartao.tamanho === 'personalizado' ? 'selected' : ''}>⚙️ Personalizado</option>
                        </select>
                    </div>
                    <div id="configPersonalizado" style="display: ${this.configCartao.tamanho === 'personalizado' ? 'block' : 'none'}; margin-bottom: 15px;">
                        <div class="form-row" style="display: flex; gap: 10px;">
                            <div style="flex: 1;"><label>Largura (mm)</label><input type="number" id="configLargura" class="form-control" value="${this.configCartao.largura || 85}" min="50" max="150"></div>
                            <div style="flex: 1;"><label>Altura (mm)</label><input type="number" id="configAltura" class="form-control" value="${this.configCartao.altura || 54}" min="30" max="100"></div>
                        </div>
                    </div>
                    <div class="form-group" style="margin-bottom: 15px;">
                        <label style="display: block; margin-bottom: 5px;">Margem de Impressão (mm)</label>
                        <input type="number" id="configMargem" class="form-control" value="${this.configCartao.margem || 10}" min="5" max="30">
                        <small style="color: #6b7280;">Adiciona espaço nas bordas para evitar corte na impressão</small>
                    </div>
                    <div class="checkbox-group" style="margin-bottom: 10px;">
                        <input type="checkbox" id="configMostrarLogo" ${this.configCartao.mostrarLogo !== false ? 'checked' : ''}>
                        <label>Mostrar logo do sistema no cartão</label>
                    </div>
                    <div class="checkbox-group" style="margin-bottom: 15px;">
                        <input type="checkbox" id="configMostrarRodape" ${this.configCartao.mostrarRodape !== false ? 'checked' : ''}>
                        <label>Mostrar rodapé com informações do sistema</label>
                    </div>
                    <div style="background: #f0fdf4; padding: 12px; border-radius: 8px; margin-top: 15px;">
                        <i class="fas fa-info-circle"></i>
                        <span>Os cartões são gerados no formato horizontal (paisagem) e se ajustam automaticamente ao tamanho selecionado.</span>
                    </div>
                    <div style="display: flex; gap: 10px; margin-top: 20px;">
                        <button onclick="admin.closeModal()" class="btn-secondary" style="flex: 1; padding: 10px; background: #6b7280; color: white; border: none; border-radius: 8px; cursor: pointer;">Cancelar</button>
                        <button onclick="admin.salvarConfigCartao()" class="btn-primary" style="flex: 1; padding: 10px; background: #10b981; color: white; border: none; border-radius: 8px; cursor: pointer;">Salvar</button>
                    </div>
                </div>
            `;
            document.getElementById('modalTitle').innerHTML = '<i class="fas fa-cog"></i> Configurações do Cartão';
            this.configurarModal({ hideSave: true });
            this.openModal();
            
            const tamanhoSelect = document.getElementById('configTamanhoCartao');
            if (tamanhoSelect) {
                tamanhoSelect.addEventListener('change', function() {
                    document.getElementById('configPersonalizado').style.display = this.value === 'personalizado' ? 'block' : 'none';
                });
            }
        },

        // ============ SALVAR CONFIGURAÇÃO DO CARTÃO ============
        salvarConfigCartao() {
            const tamanho = document.getElementById('configTamanhoCartao')?.value;
            this.configCartao.tamanho = tamanho;
            if (tamanho === 'personalizado') {
                this.configCartao.largura = parseInt(document.getElementById('configLargura')?.value) || 85;
                this.configCartao.altura = parseInt(document.getElementById('configAltura')?.value) || 54;
            }
            this.configCartao.margem = parseInt(document.getElementById('configMargem')?.value) || 10;
            this.configCartao.mostrarLogo = document.getElementById('configMostrarLogo')?.checked !== false;
            this.configCartao.mostrarRodape = document.getElementById('configMostrarRodape')?.checked !== false;
            localStorage.setItem('configCartao', JSON.stringify(this.configCartao));
            this.showToast('✅ Configurações salvas!', 'success');
            this.closeModal();
        },

        // ============ BAIXAR QR CODE EM CARTÃO (INDIVIDUAL) ============
        async baixarQRCodeCartao(usuarioId) {
            try {
                const usuario = this.qrCodesUsuarios.find(u => u._id === usuarioId) || this.qrCodesFiltrados.find(u => u._id === usuarioId);
                if (!usuario || !usuario.qrCodeDataUrl) {
                    this.showToast('❌ QR Code não encontrado', 'error');
                    return;
                }
                this.showToast('🖨️ Gerando cartão...', 'info');
                let usuarioCompleto = usuario;
                try {
                    const token = localStorage.getItem('auth_token');
                    const response = await fetch(`/api/admin/usuarios/${usuarioId}`, { headers: { 'Authorization': `Bearer ${token}` } });
                    const data = await response.json();
                    if (data.success && data.user) usuarioCompleto = { ...usuarioCompleto, ...data.user };
                } catch (e) {}
                const cartaoHtml = this.gerarCartaoHorizontal(usuarioCompleto, this.configCartao);
                const printWindow = window.open('', '_blank');
                printWindow.document.write(cartaoHtml);
                printWindow.document.close();
                printWindow.onload = function() { setTimeout(() => { printWindow.print(); printWindow.onafterprint = function() { printWindow.close(); }; }, 500); };
                this.showToast(`✅ Cartão de ${usuario.nome} gerado!`, 'success');
            } catch (error) {
                console.error('❌ Erro:', error);
                this.showToast('❌ ' + error.message, 'error');
            }
        },

        // ============ BAIXAR CARTÕES POR TURMA ============
        async baixarCartoesPorTurma(turma) {
            this.closeModal();
            
            const alunosDaTurma = this.qrCodesFiltrados.filter(u => u.turma === turma && u.role === 'aluno');
            
            if (alunosDaTurma.length === 0) {
                this.showToast(`❌ Nenhum aluno encontrado na turma ${turma}`, 'error');
                return;
            }
            
            this.showToast(`🖨️ Gerando ${alunosDaTurma.length} cartões para a turma ${turma}...`, 'info');
            
            const configCartao = this.configCartao || { tamanho: 'credito', margem: 10 };
            
            let larguraCartaoMM = 85;
            let alturaCartaoMM = 54;
            
            if (configCartao.tamanho === 'padrao') {
                larguraCartaoMM = 105;
                alturaCartaoMM = 74;
            } else if (configCartao.tamanho === 'personalizado' && configCartao.largura && configCartao.altura) {
                larguraCartaoMM = configCartao.largura;
                alturaCartaoMM = configCartao.altura;
            }
            
            const larguraFolhaMM = 210;
            const alturaFolhaMM = 297;
            const margemMM = 3; // Reduzido de 10 para 3
            const espacamentoMM = 0; // Reduzido de 5 para 0
            
            // FORÇAR 2 colunas e 4 linhas
            const cartoesPorLinha = 2;
            const cartoesPorColuna = 4;
            const cartoesPorPagina = cartoesPorLinha * cartoesPorColuna;
            
            const printWindow = window.open('', '_blank');
            
            let cssEstilos = '';
            if (alunosDaTurma.length > 0) {
                const primeiroAluno = alunosDaTurma[0];
                const cartaoHtmlCompleto = this.gerarCartaoHorizontal(primeiroAluno, this.configCartao);
                const styleMatch = cartaoHtmlCompleto.match(/<style>([\s\S]*?)<\/style>/);
                if (styleMatch) {
                    cssEstilos = styleMatch[1];
                }
            }
            
            printWindow.document.write(`
                <!DOCTYPE html>
                <html>
                <head>
                    <meta charset="UTF-8">
                    <title>Cartões QR Code - Turma ${turma}</title>
                    <style>
                        ${cssEstilos}
                        
                        @media print {
                            @page {
                                size: A4;
                                margin: ${margemMM}mm;
                            }
                            body { margin: 0; padding: 0; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
                            .page-break { page-break-before: always; break-before: page; }
                            .btn-print, .no-print { display: none !important; }
                            .cartoes-grid {
                                display: grid;
                                grid-template-columns: repeat(${cartoesPorLinha}, 1fr);
                                gap: ${espacamentoMM}mm;
                            }
                            .cartao-container { margin: 0; padding: 0; break-inside: avoid; }
                            .cartao { border: 1px solid #ddd; box-shadow: none; }
                        }
                        
                        body {
                            font-family: 'Segoe UI', Arial, sans-serif;
                            background: #e0e0e0;
                            margin: 0;
                            padding: 20px;
                        }
                        .cartoes-grid {
                            display: grid;
                            grid-template-columns: repeat(${cartoesPorLinha}, minmax(${larguraCartaoMM}mm, auto));
                            gap: ${espacamentoMM}mm;
                            justify-content: center;
                            background: white;
                            padding: ${margemMM}mm;
                        }
                        .cartao-container { margin: 0; padding: 0; break-inside: avoid; }
                        .btn-print {
                            display: block;
                            margin: 20px auto;
                            padding: 12px 30px;
                            background: #4f46e5;
                            color: white;
                            border: none;
                            border-radius: 8px;
                            font-size: 16px;
                            font-weight: 600;
                            cursor: pointer;
                        }
                        .info-impressao {
                            text-align: center;
                            padding: 10px;
                            background: #f3f4f6;
                            margin-bottom: 20px;
                            border-radius: 8px;
                            font-size: 14px;
                            color: #4b5563;
                        }
                        @media print {
                            body { background: white; padding: 0; }
                            .info-impressao, .btn-print { display: none; }
                            .cartoes-grid { padding: 0; margin: 0; }
                        }
                    </style>
                </head>
                <body>
                    <div class="info-impressao no-print">
                        📐 Turma: ${turma} | ${alunosDaTurma.length} alunos | ${cartoesPorLinha}×${cartoesPorColuna} cartões por página
                    </div>
                    <button class="btn-print no-print" onclick="window.print()">🖨️ Imprimir Cartões da Turma ${turma}</button>
                    <div class="cartoes-grid" id="cartoesGrid">
                `);
            
            printWindow.document.close();
            
            for (const aluno of alunosDaTurma) {
                const cartaoHtmlCompleto = this.gerarCartaoHorizontal(aluno, this.configCartao);
                const tempDiv = printWindow.document.createElement('div');
                tempDiv.innerHTML = cartaoHtmlCompleto;
                const cartaoElement = tempDiv.querySelector('.cartao-container');
                if (cartaoElement) {
                    printWindow.document.querySelector('#cartoesGrid').appendChild(cartaoElement.cloneNode(true));
                }
            }
            
            const grid = printWindow.document.querySelector('#cartoesGrid');
            const items = Array.from(grid.children);
            
            // Remover quebras existentes
            const existingBreaks = grid.querySelectorAll('.page-break');
            existingBreaks.forEach(break_ => break_.remove());
            
            // Adicionar quebras a cada 8 cartões
            for (let i = cartoesPorPagina; i < items.length; i += cartoesPorPagina) {
                const pageBreak = printWindow.document.createElement('div');
                pageBreak.className = 'page-break';
                pageBreak.style.pageBreakBefore = 'always';
                pageBreak.style.breakBefore = 'page';
                pageBreak.style.width = '100%';
                pageBreak.style.height = '0';
                pageBreak.style.margin = '0';
                pageBreak.style.padding = '0';
                grid.insertBefore(pageBreak, items[i]);
            }
            
            // Adicionar espaços vazios na última página
            const totalCartoes = alunosDaTurma.length;
            const cartoesUltimaPagina = totalCartoes % cartoesPorPagina;
            if (cartoesUltimaPagina > 0 && cartoesUltimaPagina < cartoesPorPagina) {
                const espacosVazios = cartoesPorPagina - cartoesUltimaPagina;
                for (let i = 0; i < espacosVazios; i++) {
                    const emptyDiv = printWindow.document.createElement('div');
                    emptyDiv.className = 'cartao-container';
                    emptyDiv.style.visibility = 'hidden';
                    emptyDiv.style.height = 'auto';
                    emptyDiv.innerHTML = `<div class="cartao" style="border:1px dashed #ccc; background:transparent; min-height: ${alturaCartaoMM}mm;"></div>`;
                    grid.appendChild(emptyDiv);
                }
            }
            
            setTimeout(() => printWindow.focus(), 500);
            this.showToast(`✅ ${alunosDaTurma.length} cartões gerados para ${turma}!`, 'success');
        },

        // ============ ABRIR MENU DE DOWNLOAD POR TURMAS ============
        abrirMenuDownloadTurmas() {
            const turmas = [...new Set(this.qrCodesFiltrados.map(u => u.turma).filter(t => t))];
            if (turmas.length === 0) {
                this.showToast('❌ Nenhuma turma encontrada', 'error');
                return;
            }
            const modalBody = document.getElementById('modalBody');
            modalBody.innerHTML = `
                <div style="padding: 20px;">
                    <h3>📚 Selecionar Turma para Impressão</h3>
                    <p>Selecione uma turma para gerar os cartões de todos os alunos:</p>
                    <select id="selectTurmaCartao" class="form-control" style="width: 100%; padding: 10px; margin: 15px 0;">
                        <option value="">Selecione uma turma...</option>
                        ${turmas.map(t => `<option value="${t}">${t} (${this.qrCodesFiltrados.filter(u => u.turma === t && u.role === 'aluno').length} alunos)</option>`).join('')}
                    </select>
                    <div style="display: flex; gap: 10px;">
                        <button onclick="admin.closeModal()" class="btn-secondary" style="flex:1; padding:10px;">Cancelar</button>
                        <button onclick="admin.gerarCartoesPorTurmaSelecionada()" class="btn-primary" style="flex:1; padding:10px;">Gerar</button>
                    </div>
                </div>
            `;
            document.getElementById('modalTitle').innerHTML = '<i class="fas fa-school"></i> Imprimir Cartões por Turma';
            this.configurarModal({ hideSave: true });
            this.openModal();
        },

        async gerarCartoesPorTurmaSelecionada() {
            const turma = document.getElementById('selectTurmaCartao')?.value;
            if (!turma) { this.showToast('❌ Selecione uma turma', 'error'); return; }
            this.closeModal();
            await this.baixarCartoesPorTurma(turma);
        },

        // ============ BAIXAR TODOS OS QR CODES EM CARTÃO (MÚLTIPLOS POR PÁGINA) ============
        async baixarTodosQRCodesCartao() {
            this.closeModal();
            
            if (this.qrCodesFiltrados.length === 0) {
                this.showToast('❌ Nenhum cartão para exportar', 'error');
                return;
            }
            
            this.showToast(`🖨️ Gerando ${this.qrCodesFiltrados.length} cartões...`, 'info');
            
            // Configurações de layout
            const configCartao = this.configCartao || { tamanho: 'credito', margem: 10 };
            
            // Definir tamanho dos cartões em mm
            let larguraCartaoMM = 85;
            let alturaCartaoMM = 54;
            
            if (configCartao.tamanho === 'padrao') {
                larguraCartaoMM = 105;
                alturaCartaoMM = 74;
            } else if (configCartao.tamanho === 'personalizado' && configCartao.largura && configCartao.altura) {
                larguraCartaoMM = configCartao.largura;
                alturaCartaoMM = configCartao.altura;
            }
            
            // Configurações da folha A4 em mm (210mm x 297mm)
            const larguraFolhaMM = 210;
            const alturaFolhaMM = 297;
            const margemMM = 3; // ALTERADO: era 10, agora 3mm
            const espacamentoMM = 0; // ALTERADO: era 5, agora 1mm
            
            // Calcular quantos cartões cabem por linha e coluna
            const larguraDisponivel = larguraFolhaMM - (margemMM * 2);
            const alturaDisponivel = alturaFolhaMM - (margemMM * 2);
            
            // FORÇAR 2 colunas e 4 linhas = 8 cartões por página
            const cartoesPorLinha = 2;
            const cartoesPorColuna = 4;
            const cartoesPorPagina = cartoesPorLinha * cartoesPorColuna;
            
            console.log(`📐 Configuração de impressão:`);
            console.log(`   Tamanho do cartão: ${larguraCartaoMM}mm x ${alturaCartaoMM}mm`);
            console.log(`   Margem da folha: ${margemMM}mm`);
            console.log(`   Espaçamento entre cartões: ${espacamentoMM}mm`);
            console.log(`   Cartões por linha: ${cartoesPorLinha}`);
            console.log(`   Cartões por coluna: ${cartoesPorColuna}`);
            console.log(`   Cartões por página: ${cartoesPorPagina}`);
            
            const printWindow = window.open('', '_blank');
            
            // Obter CSS do primeiro cartão
            let cssEstilos = '';
            if (this.qrCodesFiltrados.length > 0) {
                const primeiroUsuario = this.qrCodesFiltrados[0];
                const cartaoHtmlCompleto = this.gerarCartaoHorizontal(primeiroUsuario, this.configCartao);
                const styleMatch = cartaoHtmlCompleto.match(/<style>([\s\S]*?)<\/style>/);
                if (styleMatch) {
                    cssEstilos = styleMatch[1];
                }
            }
            
            // Gerar HTML com layout de grade
            printWindow.document.write(`
                <!DOCTYPE html>
                <html>
                <head>
                    <meta charset="UTF-8">
                    <title>Cartões QR Code - EducaPleno</title>
                    <style>
                        /* Estilos dos cartões */
                        ${cssEstilos}
                        
                        /* Estilos para impressão em grade */
                        @media print {
                            @page {
                                size: A4;
                                margin: ${margemMM}mm;
                            }
                            body {
                                margin: 0;
                                padding: 0;
                                -webkit-print-color-adjust: exact;
                                print-color-adjust: exact;
                            }
                            .page-break {
                                page-break-before: always;
                                break-before: page;
                            }
                            .btn-print, .no-print {
                                display: none !important;
                            }
                            .cartoes-grid {
                                display: grid;
                                grid-template-columns: repeat(${cartoesPorLinha}, 1fr);
                                gap: ${espacamentoMM}mm;
                                page-break-inside: avoid;
                            }
                            .cartao-container {
                                margin: 0;
                                padding: 0;
                                break-inside: avoid;
                                page-break-inside: avoid;
                            }
                            .cartao {
                                border: 1px solid #ddd;
                                box-shadow: none;
                            }
                        }
                        
                        /* Estilos para tela */
                        body {
                            font-family: 'Segoe UI', Arial, sans-serif;
                            background: #e0e0e0;
                            margin: 0;
                            padding: 20px;
                        }
                        .cartoes-grid {
                            display: grid;
                            grid-template-columns: repeat(${cartoesPorLinha}, minmax(${larguraCartaoMM}mm, auto));
                            gap: ${espacamentoMM}mm;
                            justify-content: center;
                            background: white;
                            padding: ${margemMM}mm;
                        }
                        .cartao-container {
                            margin: 0;
                            padding: 0;
                            break-inside: avoid;
                            page-break-inside: avoid;
                        }
                        .btn-print {
                            display: block;
                            margin: 20px auto;
                            padding: 12px 30px;
                            background: #4f46e5;
                            color: white;
                            border: none;
                            border-radius: 8px;
                            font-size: 16px;
                            font-weight: 600;
                            cursor: pointer;
                            text-align: center;
                        }
                        .btn-print:hover {
                            background: #4338ca;
                        }
                        .info-impressao {
                            text-align: center;
                            padding: 10px;
                            background: #f3f4f6;
                            margin-bottom: 20px;
                            border-radius: 8px;
                            font-size: 14px;
                            color: #4b5563;
                        }
                        @media print {
                            body {
                                background: white;
                                padding: 0;
                            }
                            .info-impressao, .btn-print {
                                display: none;
                            }
                            .cartoes-grid {
                                padding: 0;
                                margin: 0;
                            }
                        }
                    </style>
                </head>
                <body>
                    <div class="info-impressao no-print">
                        📐 Configuração: ${cartoesPorLinha} cartões por linha × ${cartoesPorColuna} cartões por coluna = ${cartoesPorPagina} cartões por página
                        | Tamanho do cartão: ${larguraCartaoMM}mm × ${alturaCartaoMM}mm
                        | Margem: ${margemMM}mm | Espaço: ${espacamentoMM}mm
                    </div>
                    <button class="btn-print no-print" onclick="window.print()">
                        <i class="fas fa-print"></i> Imprimir Todos os Cartões
                    </button>
                    <div class="cartoes-grid" id="cartoesGrid">
                `);
            
            printWindow.document.close();
            
            // Adicionar cada cartão à grade
            for (let i = 0; i < this.qrCodesFiltrados.length; i++) {
                const usuario = this.qrCodesFiltrados[i];
                const cartaoHtmlCompleto = this.gerarCartaoHorizontal(usuario, this.configCartao);
                
                const tempDiv = printWindow.document.createElement('div');
                tempDiv.innerHTML = cartaoHtmlCompleto;
                
                let cartaoElement = tempDiv.querySelector('.cartao-container');
                
                if (cartaoElement) {
                    const clone = cartaoElement.cloneNode(true);
                    printWindow.document.querySelector('#cartoesGrid').appendChild(clone);
                } else {
                    // Fallback
                    const fallbackDiv = printWindow.document.createElement('div');
                    fallbackDiv.className = 'cartao-container';
                    fallbackDiv.style.cssText = `width: ${larguraCartaoMM}mm; margin: 0;`;
                    fallbackDiv.innerHTML = `
                        <div class="cartao" style="width: 100%; height: auto; border: 1px solid #ddd; border-radius: 12px; padding: 10px; display: flex;">
                            <div style="flex:2;">
                                <strong>${this.escapeHtml(usuario.nome)}</strong><br>
                                <small>${usuario.matricula || 'Sem matrícula'}</small>
                            </div>
                            <div style="flex:1;">
                                <img src="${usuario.qrCodeDataUrl}" style="width: 100%; max-width: 80px;">
                            </div>
                        </div>
                    `;
                    printWindow.document.querySelector('#cartoesGrid').appendChild(fallbackDiv);
                }
            }
            
            // CORREÇÃO AQUI: Adicionar quebras de página a cada 8 cartões (não entre eles)
            const grid = printWindow.document.querySelector('#cartoesGrid');
            const items = Array.from(grid.children);
            
            // Remover quebras existentes se houver
            const existingBreaks = grid.querySelectorAll('.page-break');
            existingBreaks.forEach(break_ => break_.remove());
            
            // Adicionar quebras a cada 8 cartões
            for (let i = cartoesPorPagina; i < items.length; i += cartoesPorPagina) {
                const pageBreak = printWindow.document.createElement('div');
                pageBreak.className = 'page-break';
                pageBreak.style.pageBreakBefore = 'always';
                pageBreak.style.breakBefore = 'page';
                pageBreak.style.width = '100%';
                pageBreak.style.height = '0';
                pageBreak.style.margin = '0';
                pageBreak.style.padding = '0';
                // Inserir ANTES do cartão que começa a nova página
                grid.insertBefore(pageBreak, items[i]);
            }
            
            // Adicionar espaços vazios APENAS na última página se necessário
            const totalCartoes = this.qrCodesFiltrados.length;
            const cartoesUltimaPagina = totalCartoes % cartoesPorPagina;
            
            if (cartoesUltimaPagina > 0 && cartoesUltimaPagina < cartoesPorPagina) {
                const espacosVazios = cartoesPorPagina - cartoesUltimaPagina;
                for (let i = 0; i < espacosVazios; i++) {
                    const emptyDiv = printWindow.document.createElement('div');
                    emptyDiv.className = 'cartao-container';
                    emptyDiv.style.visibility = 'hidden';
                    emptyDiv.style.height = 'auto';
                    emptyDiv.innerHTML = `<div class="cartao" style="border: 1px dashed #ccc; background: transparent; min-height: 100px;"></div>`;
                    grid.appendChild(emptyDiv);
                }
            }
            
            setTimeout(() => {
                printWindow.focus();
            }, 500);
            
            this.showToast(`✅ ${this.qrCodesFiltrados.length} cartões organizados em grade!`, 'success');
        },

        // ============ BAIXAR APENAS OS FILTRADOS (MÚLTIPLOS POR PÁGINA) ============
        async baixarFiltradosCartao() {
            this.closeModal();
            
            if (this.qrCodesFiltrados.length === 0) {
                this.showToast('❌ Nenhum resultado nos filtros atuais', 'error');
                return;
            }
            
            this.showToast(`🖨️ Gerando ${this.qrCodesFiltrados.length} cartões filtrados...`, 'info');
            
            // Configurações de layout
            const configCartao = this.configCartao || { tamanho: 'credito', margem: 10 };
            
            let larguraCartaoMM = 85;
            let alturaCartaoMM = 54;
            
            if (configCartao.tamanho === 'padrao') {
                larguraCartaoMM = 105;
                alturaCartaoMM = 74;
            } else if (configCartao.tamanho === 'personalizado' && configCartao.largura && configCartao.altura) {
                larguraCartaoMM = configCartao.largura;
                alturaCartaoMM = configCartao.altura;
            }
            
            const larguraFolhaMM = 210;
            const alturaFolhaMM = 297;
            const margemMM = 3; // Reduzido de 10 para 3
            const espacamentoMM = 0; // Reduzido de 5 para 0
            
            // FORÇAR 2 colunas e 4 linhas
            const cartoesPorLinha = 2;
            const cartoesPorColuna = 4;
            const cartoesPorPagina = cartoesPorLinha * cartoesPorColuna;
            
            const printWindow = window.open('', '_blank');
            
            let cssEstilos = '';
            if (this.qrCodesFiltrados.length > 0) {
                const primeiroUsuario = this.qrCodesFiltrados[0];
                const cartaoHtmlCompleto = this.gerarCartaoHorizontal(primeiroUsuario, this.configCartao);
                const styleMatch = cartaoHtmlCompleto.match(/<style>([\s\S]*?)<\/style>/);
                if (styleMatch) {
                    cssEstilos = styleMatch[1];
                }
            }
            
            printWindow.document.write(`
                <!DOCTYPE html>
                <html>
                <head>
                    <meta charset="UTF-8">
                    <title>Cartões QR Code - Filtrados</title>
                    <style>
                        ${cssEstilos}
                        
                        @media print {
                            @page {
                                size: A4;
                                margin: ${margemMM}mm;
                            }
                            body { margin: 0; padding: 0; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
                            .page-break { page-break-before: always; break-before: page; }
                            .btn-print, .no-print { display: none !important; }
                            .cartoes-grid {
                                display: grid;
                                grid-template-columns: repeat(${cartoesPorLinha}, 1fr);
                                gap: ${espacamentoMM}mm;
                            }
                            .cartao-container { margin: 0; padding: 0; break-inside: avoid; }
                            .cartao { border: 1px solid #ddd; box-shadow: none; }
                        }
                        
                        body {
                            font-family: 'Segoe UI', Arial, sans-serif;
                            background: #e0e0e0;
                            margin: 0;
                            padding: 20px;
                        }
                        .cartoes-grid {
                            display: grid;
                            grid-template-columns: repeat(${cartoesPorLinha}, minmax(${larguraCartaoMM}mm, auto));
                            gap: ${espacamentoMM}mm;
                            justify-content: center;
                            background: white;
                            padding: ${margemMM}mm;
                        }
                        .cartao-container { margin: 0; padding: 0; break-inside: avoid; }
                        .btn-print {
                            display: block;
                            margin: 20px auto;
                            padding: 12px 30px;
                            background: #4f46e5;
                            color: white;
                            border: none;
                            border-radius: 8px;
                            font-size: 16px;
                            font-weight: 600;
                            cursor: pointer;
                        }
                        .info-impressao {
                            text-align: center;
                            padding: 10px;
                            background: #f3f4f6;
                            margin-bottom: 20px;
                            border-radius: 8px;
                            font-size: 14px;
                            color: #4b5563;
                        }
                        @media print {
                            body { background: white; padding: 0; }
                            .info-impressao, .btn-print { display: none; }
                            .cartoes-grid { padding: 0; margin: 0; }
                        }
                    </style>
                </head>
                <body>
                    <div class="info-impressao no-print">
                        📐 Configuração: ${cartoesPorLinha} cartões por linha × ${cartoesPorColuna} cartões por coluna = ${cartoesPorPagina} cartões por página
                        | Filtrados: ${this.qrCodesFiltrados.length} cartões
                    </div>
                    <button class="btn-print no-print" onclick="window.print()">🖨️ Imprimir Cartões Filtrados</button>
                    <div class="cartoes-grid" id="cartoesGrid">
                `);
            
            printWindow.document.close();
            
            for (let i = 0; i < this.qrCodesFiltrados.length; i++) {
                const usuario = this.qrCodesFiltrados[i];
                const cartaoHtmlCompleto = this.gerarCartaoHorizontal(usuario, this.configCartao);
                
                const tempDiv = printWindow.document.createElement('div');
                tempDiv.innerHTML = cartaoHtmlCompleto;
                
                let cartaoElement = tempDiv.querySelector('.cartao-container');
                
                if (cartaoElement) {
                    const clone = cartaoElement.cloneNode(true);
                    printWindow.document.querySelector('#cartoesGrid').appendChild(clone);
                } else {
                    const fallbackDiv = printWindow.document.createElement('div');
                    fallbackDiv.className = 'cartao-container';
                    fallbackDiv.innerHTML = `
                        <div class="cartao" style="border:1px solid #ddd; border-radius:12px; padding:10px; display:flex;">
                            <div style="flex:2;"><strong>${this.escapeHtml(usuario.nome)}</strong><br><small>${usuario.matricula || '-'}</small></div>
                            <div style="flex:1;"><img src="${usuario.qrCodeDataUrl}" style="width:100%; max-width:80px;"></div>
                        </div>
                    `;
                    printWindow.document.querySelector('#cartoesGrid').appendChild(fallbackDiv);
                }
            }
            
            // Completar última página
            const grid = printWindow.document.querySelector('#cartoesGrid');
            const items = Array.from(grid.children);
            
            // Remover quebras existentes
            const existingBreaks = grid.querySelectorAll('.page-break');
            existingBreaks.forEach(break_ => break_.remove());
            
            // Adicionar quebras a cada 8 cartões
            for (let i = cartoesPorPagina; i < items.length; i += cartoesPorPagina) {
                const pageBreak = printWindow.document.createElement('div');
                pageBreak.className = 'page-break';
                pageBreak.style.pageBreakBefore = 'always';
                pageBreak.style.breakBefore = 'page';
                pageBreak.style.width = '100%';
                pageBreak.style.height = '0';
                pageBreak.style.margin = '0';
                pageBreak.style.padding = '0';
                grid.insertBefore(pageBreak, items[i]);
            }
            
            // Adicionar espaços vazios na última página
            const totalCartoes = this.qrCodesFiltrados.length;
            const cartoesUltimaPagina = totalCartoes % cartoesPorPagina;
            if (cartoesUltimaPagina > 0 && cartoesUltimaPagina < cartoesPorPagina) {
                const espacosVazios = cartoesPorPagina - cartoesUltimaPagina;
                for (let i = 0; i < espacosVazios; i++) {
                    const emptyDiv = printWindow.document.createElement('div');
                    emptyDiv.className = 'cartao-container';
                    emptyDiv.style.visibility = 'hidden';
                    emptyDiv.style.height = 'auto';
                    emptyDiv.innerHTML = `<div class="cartao" style="border:1px dashed #ccc; background:transparent; min-height: ${alturaCartaoMM}mm;"></div>`;
                    grid.appendChild(emptyDiv);
                }
            }
            
            setTimeout(() => printWindow.focus(), 500);
            
            this.showToast(`✅ ${this.qrCodesFiltrados.length} cartões organizados em grade!`, 'success');
        },

        // ============ MÉTODOS AUXILIARES ============
        calcularEstatisticasQR() {
            let alunos = 0, professores = 0, admins = 0, outros = 0;
            this.qrCodesUsuarios.forEach(u => {
                if (u.role === 'aluno') alunos++;
                else if (u.role === 'professor') professores++;
                else if (u.role === 'admin' || u.role === 'super_admin') admins++;
                else outros++;
            });
            return { alunos, professores, admins, outros };
        },

        getRoleLabelQR(role) {
            const labels = {
                'aluno': 'Aluno', 'professor': 'Professor', 'admin': 'Admin', 'super_admin': 'Super Admin',
                'setor_pedagogico': 'Setor Pedagógico', 'coordenacao_patio': 'Coord. Pátio',
                'cozinha': 'Cozinha', 'gestao_geral': 'Gestão Geral', 'enfermaria': 'Enfermaria', 'biblioteca': 'Biblioteca', 'secretaria': 'Secretaria', 'recepcao': 'Recepção', 'gestao-adm': 'Gestão ADM'        };
            return labels[role] || role;
        },


        // ============ FILTROS ============
        aplicarFiltrosQR() {
            const search = document.getElementById('buscaQR')?.value.toLowerCase() || '';
            const role = document.getElementById('filtroRoleQR')?.value || 'todos';
            const turma = document.getElementById('filtroTurmaQR')?.value || 'todas';
            const status = document.getElementById('filtroStatusQR')?.value || 'todos';
            const acessibilidade = document.getElementById('filtroAcessibilidadeQR')?.value || 'todos';
            
            this.qrCodesFiltrados = this.qrCodesUsuarios.filter(usuario => {
                const matchSearch = search === '' || usuario.nome.toLowerCase().includes(search) || (usuario.email && usuario.email.toLowerCase().includes(search)) || (usuario.matricula && usuario.matricula.toLowerCase().includes(search));
                const matchRole = role === 'todos' || usuario.role === role;
                const matchTurma = turma === 'todas' || usuario.turma === turma;
                const matchStatus = status === 'todos' || (status === 'ativo' && usuario.ativo === true) || (status === 'inativo' && usuario.ativo === false);
                const matchAcessibilidade = acessibilidade === 'todos' || (acessibilidade === 'sim' && usuario.precisaAcessibilidade === true) || (acessibilidade === 'nao' && usuario.precisaAcessibilidade !== true);
                return matchSearch && matchRole && matchTurma && matchStatus && matchAcessibilidade;
            });
            this.paginaAtualQR = 1;
            this.renderizarQRCodeManagement();
            const badge = document.getElementById('resultadosBadgeQR');
            if (badge) badge.textContent = `${this.qrCodesFiltrados.length} resultados`;
        },

        filtrarQRPorRole(role) { const select = document.getElementById('filtroRoleQR'); if (select) select.value = role; this.aplicarFiltrosQR(); },
        filtrarQRPorTurma() { this.aplicarFiltrosQR(); },
        filtrarQRPorAcessibilidade() { this.aplicarFiltrosQR(); },

        limparBuscaQR() { const search = document.getElementById('buscaQR'); if (search) search.value = ''; this.aplicarFiltrosQR(); },

        limparFiltrosQR() {
            ['filtroRoleQR', 'filtroTurmaQR', 'filtroStatusQR', 'filtroAcessibilidadeQR'].forEach(id => {
                const select = document.getElementById(id);
                if (select) select.value = 'todos';
            });
            const busca = document.getElementById('buscaQR');
            if (busca) busca.value = '';
            this.qrCodesFiltrados = [...this.qrCodesUsuarios];
            this.paginaAtualQR = 1;
            this.renderizarQRCodeManagement();
        },

        ordenarQRCodes() {
            const ordenacao = document.getElementById('ordenacaoQR')?.value || 'nome_asc';
            this.qrCodesFiltrados.sort((a, b) => {
                switch(ordenacao) {
                    case 'nome_asc': return a.nome.localeCompare(b.nome);
                    case 'nome_desc': return b.nome.localeCompare(a.nome);
                    case 'role_asc': return (a.role || '').localeCompare(b.role || '');
                    case 'turma_asc': return (a.turma || '').localeCompare(b.turma || '');
                    case 'data_desc':
                        const dataA = a.qrCodeGeradoEm ? new Date(a.qrCodeGeradoEm) : new Date(0);
                        const dataB = b.qrCodeGeradoEm ? new Date(b.qrCodeGeradoEm) : new Date(0);
                        return dataB - dataA;
                    default: return 0;
                }
            });
            this.paginaAtualQR = 1;
            this.renderizarQRCodeManagement();
        },

        // ============ MUDAR VISUALIZAÇÃO ============
        mudarViewQR(view) {
            this.viewAtualQR = view;
            
            const grid = document.getElementById('qrContentGrid');
            const list = document.getElementById('qrContentList');
            const compact = document.getElementById('qrContentCompact');
            const btns = document.querySelectorAll('.view-btn');
            
            // Esconder todos
            if (grid) grid.style.display = 'none';
            if (list) list.style.display = 'none';
            if (compact) compact.style.display = 'none';
            
            // Remover active de todos os botões
            btns.forEach(btn => btn.classList.remove('active'));
            
            // Mostrar a view selecionada e ativar o botão correspondente
            if (view === 'grid') {
                if (grid) grid.style.display = 'grid';
                if (btns[0]) btns[0].classList.add('active');
            } else if (view === 'list') {
                if (list) list.style.display = 'block';
                if (btns[1]) btns[1].classList.add('active');
            } else if (view === 'compact') {
                if (compact) compact.style.display = 'block';
                if (btns[2]) btns[2].classList.add('active');
            }
        },

        // ============ ATUALIZAR PAGINAÇÃO ============
        atualizarPaginacaoQR() {
            const total = this.qrCodesFiltrados.length;
            const totalPaginas = Math.ceil(total / this.itensPorPaginaQR);
            const btnAnterior = document.getElementById('btnAnteriorQR');
            const btnProxima = document.getElementById('btnProximaQR');
            const pageInfo = document.getElementById('pageInfoQR');
            
            if (btnAnterior) btnAnterior.disabled = this.paginaAtualQR === 1;
            if (btnProxima) btnProxima.disabled = this.paginaAtualQR === totalPaginas;
            if (pageInfo) pageInfo.textContent = `Página ${this.paginaAtualQR} de ${totalPaginas || 1}`;
        },

        paginaAnteriorQR() { if (this.paginaAtualQR > 1) { this.paginaAtualQR--; this.renderizarQRCodeManagement(); } },
        proximaPaginaQR() { const totalPaginas = Math.ceil(this.qrCodesFiltrados.length / this.itensPorPaginaQR); if (this.paginaAtualQR < totalPaginas) { this.paginaAtualQR++; this.renderizarQRCodeManagement(); } },

        // ============ RENDERIZAR TABELA ============
        renderizarQRCodeManagement() {
            const inicio = (this.paginaAtualQR - 1) * this.itensPorPaginaQR;
            const fim = inicio + this.itensPorPaginaQR;
            const paginaItens = this.qrCodesFiltrados.slice(inicio, fim);
            
            // ========== 1. GRID (CARDS) ==========
            const gridContainer = document.getElementById('qrContentGrid');
            if (gridContainer) {
                if (paginaItens.length === 0) {
                    gridContainer.innerHTML = `<div class="loading-grid"><i class="fas fa-qrcode"></i><span>Nenhum QR Code encontrado</span></div>`;
                } else {
                    let gridHtml = '';
                    paginaItens.forEach(usuario => {
                        const roleClass = usuario.role === 'aluno' ? 'badge-aluno' : (usuario.role === 'professor' ? 'badge-professor' : 'badge-admin');
                        const dataGeracao = usuario.qrCodeGeradoEm ? new Date(usuario.qrCodeGeradoEm).toLocaleDateString('pt-BR') : 'Não informada';
                        
                        gridHtml += `
                            <div class="qrcode-card">
                                <div class="card-badge ${roleClass}">${this.getRoleLabelQR(usuario.role)}</div>
                                <div class="qrcode-preview"><img src="${usuario.qrCodeDataUrl}" alt="QR Code"></div>
                                <div class="qrcode-info">
                                    <div class="usuario-nome">${this.escapeHtml(usuario.nome)}</div>
                                    <div class="usuario-detalhes"><i class="fas fa-envelope"></i> ${usuario.email || 'Sem email'}</div>
                                    <div class="usuario-detalhes"><i class="fas fa-id-card"></i> ${usuario.matricula || 'Sem matrícula'}</div>
                                    <div class="usuario-detalhes"><i class="fas fa-calendar-alt"></i> ${dataGeracao}</div>
                                </div>
                                <div class="card-actions">
                                    <button class="card-action-btn btn-view-qr" onclick="admin.visualizarQRCodeModal('${usuario._id}')"><i class="fas fa-eye"></i> Ver</button>
                                    <button class="card-action-btn btn-download-qr" onclick="admin.baixarQRCodeUsuario('${usuario._id}')"><i class="fas fa-download"></i> QR</button>
                                    <button class="card-action-btn btn-cartao-qr" onclick="admin.baixarQRCodeCartao('${usuario._id}')"><i class="fas fa-id-card"></i> Cartão</button>
                                    <button class="card-action-btn btn-delete-qr" onclick="admin.excluirQRCodeUsuario('${usuario._id}', '${this.escapeHtml(usuario.nome)}')"><i class="fas fa-trash"></i></button>
                                </div>
                            </div>
                        `;
                    });
                    gridContainer.innerHTML = gridHtml;
                }
            }
            
            // ========== 2. LISTA ==========
            const listContainer = document.getElementById('qrContentList');
            if (listContainer) {
                if (paginaItens.length === 0) {
                    listContainer.innerHTML = `<div class="loading-grid"><i class="fas fa-qrcode"></i><span>Nenhum QR Code encontrado</span></div>`;
                } else {
                    let listHtml = '';
                    paginaItens.forEach(usuario => {
                        const dataGeracao = usuario.qrCodeGeradoEm ? new Date(usuario.qrCodeGeradoEm).toLocaleDateString('pt-BR') : 'Não informada';
                        const roleClass = usuario.role === 'aluno' ? 'badge-aluno' : (usuario.role === 'professor' ? 'badge-professor' : 'badge-admin');
                        
                        listHtml += `
                            <div class="list-item-qr">
                                <div class="qrcode-preview-list">
                                    <img src="${usuario.qrCodeDataUrl}" style="width: 60px; height: 60px; border-radius: 8px; border: 1px solid #e5e7eb;">
                                </div>
                                <div class="list-item-info">
                                    <div><strong>${this.escapeHtml(usuario.nome)}</strong> <span class="role-badge ${roleClass}" style="padding: 2px 8px; border-radius: 12px; font-size: 10px;">${this.getRoleLabelQR(usuario.role)}</span></div>
                                    <div style="font-size: 12px; color: #6b7280;">${usuario.email || 'Sem email'} • Mat: ${usuario.matricula || '-'}</div>
                                    <div style="font-size: 11px; color: #9ca3af;"><i class="fas fa-calendar-alt"></i> ${dataGeracao}</div>
                                </div>
                                <div class="list-item-actions">
                                    <button class="btn-icon" onclick="admin.visualizarQRCodeModal('${usuario._id}')" title="Ver QR Code"><i class="fas fa-eye"></i></button>
                                    <button class="btn-icon" onclick="admin.baixarQRCodeUsuario('${usuario._id}')" title="Baixar QR Code"><i class="fas fa-download"></i></button>
                                    <button class="btn-icon" onclick="admin.baixarQRCodeCartao('${usuario._id}')" title="Baixar Cartão"><i class="fas fa-id-card"></i></button>
                                    <button class="btn-icon danger" onclick="admin.excluirQRCodeUsuario('${usuario._id}', '${this.escapeHtml(usuario.nome)}')" title="Excluir"><i class="fas fa-trash"></i></button>
                                </div>
                            </div>
                        `;
                    });
                    listContainer.innerHTML = listHtml;
                }
            }
            
            // ========== 3. TABELA COMPACTA ==========
            const compactContainer = document.getElementById('tabelaQRCompact');
            if (compactContainer) {
                if (paginaItens.length === 0) {
                    compactContainer.innerHTML = `
                        <tr><td colspan="6" style="text-align: center; padding: 40px;">Nenhum QR Code encontrado</td></tr>
                    `;
                } else {
                    let compactHtml = '';
                    paginaItens.forEach(usuario => {
                        const dataGeracao = usuario.qrCodeGeradoEm ? new Date(usuario.qrCodeGeradoEm).toLocaleDateString('pt-BR') : 'Não informada';
                        const roleClass = usuario.role === 'aluno' ? 'badge-aluno' : (usuario.role === 'professor' ? 'badge-professor' : 'badge-admin');
                        const roleLabel = this.getRoleLabelQR(usuario.role);
                        
                        compactHtml += `
                            <tr>
                                <td><strong>${this.escapeHtml(usuario.nome)}</strong><br><small style="color: #6b7280;">${usuario.email || '-'}</small></td>
                                <td><span class="role-badge ${roleClass}" style="padding: 2px 8px; border-radius: 12px; font-size: 10px;">${roleLabel}</span></td>
                                <td>${usuario.matricula || '-'}</td>
                                <td>${usuario.turma || '-'}</td>
                                <td>${dataGeracao}</td>
                                <td>
                                    <div class="action-buttons" style="display: flex; gap: 5px;">
                                        <button class="btn-icon" onclick="admin.visualizarQRCodeModal('${usuario._id}')" title="Ver"><i class="fas fa-eye"></i></button>
                                        <button class="btn-icon" onclick="admin.baixarQRCodeUsuario('${usuario._id}')" title="Baixar QR"><i class="fas fa-download"></i></button>
                                        <button class="btn-icon" onclick="admin.baixarQRCodeCartao('${usuario._id}')" title="Cartão"><i class="fas fa-id-card"></i></button>
                                        <button class="btn-icon danger" onclick="admin.excluirQRCodeUsuario('${usuario._id}', '${this.escapeHtml(usuario.nome)}')" title="Excluir"><i class="fas fa-trash"></i></button>
                                    </div>
                                </td>
                            </tr>
                        `;
                    });
                    compactContainer.innerHTML = compactHtml;
                }
            }
            
            this.atualizarPaginacaoQR();
        },

        // ============ OUTRAS FUNÇÕES ============
        async gerarQRCodesPendentes() {
            if (this.usuariosSemQR.length === 0) {
                this.showToast('ℹ️ Todos os usuários já possuem QR Code', 'info');
                return;
            }
            
            const confirmar = await this.confirmar(
                '🎯 Gerar QR Codes Pendentes',
                `Deseja gerar QR Codes para <strong>${this.usuariosSemQR.length}</strong> usuário(s)?<br><br>
                O sistema irá gerar e salvar os QR Codes no banco de dados.`
            );
            
            if (!confirmar) return;
            
            this.showToast(`🔄 Gerando QR Codes para ${this.usuariosSemQR.length} usuários...`, 'info');
            
            let sucessos = 0;
            let erros = 0;
            
            for (const usuario of this.usuariosSemQR) {
                try {
                    const token = localStorage.getItem('auth_token');
                    
                    // Detectar ambiente
                    const IS_LOCALHOST = window.location.hostname === 'localhost' || 
                                        window.location.hostname === '127.0.0.1';
                    const BASE_URL = IS_LOCALHOST ? 'http://localhost:3000' : window.location.origin;
                    
                    // 🔥 CONSTRUIR A URL BASEADA NO PERFIL
                    let usuarioUrl;
                    switch(usuario.role) {
                        case 'aluno':
                            usuarioUrl = `${BASE_URL}/corrigir-prova.html?aluno=${usuario._id}`;
                            break;
                        case 'professor':
                            usuarioUrl = `${BASE_URL}/identificar-professor.html?id=${usuario._id}&tipo=professor`;
                            break;
                        case 'admin':
                        case 'super_admin':
                            usuarioUrl = `${BASE_URL}/identificar-admin.html?id=${usuario._id}&tipo=admin`;
                            break;
                        case 'setor_pedagogico':
                            usuarioUrl = `${BASE_URL}/identificar-setor.html?id=${usuario._id}&tipo=setor`;
                            break;
                        default:
                            usuarioUrl = `${BASE_URL}/identificar-usuario.html?id=${usuario._id}&tipo=usuario`;
                    }
                    
                    console.log(`📱 Gerando QR Code para ${usuario.nome}: ${usuarioUrl}`);
                    
                    // 🔥 CHAMAR A ROTA EXISTENTE COM saveToUser=true
                    const response = await fetch(`/api/qrcode/gerar`, { 
                        method: 'POST', 
                        headers: { 
                            'Authorization': `Bearer ${token}`,
                            'Content-Type': 'application/json'
                        },
                        body: JSON.stringify({ 
                            url: usuarioUrl,
                            userId: usuario._id,
                            saveToUser: true  // 🔥 DIZ PARA SALVAR NO BANCO
                        })
                    });
                    
                    const data = await response.json();
                    
                    if (data.success) {
                        // Adicionar à lista local
                        this.qrCodesUsuarios.push({
                            _id: usuario._id,
                            nome: usuario.nome,
                            email: usuario.email,
                            role: usuario.role,
                            matricula: usuario.matricula,
                            turma: usuario.turma,
                            qrCodeDataUrl: data.qrCode,
                            qrCodeGeradoEm: new Date().toISOString(),
                            ativo: usuario.ativo,
                            precisaAcessibilidade: usuario.precisaAcessibilidade
                        });
                        sucessos++;
                        console.log(`✅ QR Code gerado e SALVO para ${usuario.nome}`);
                    } else {
                        console.error(`❌ Erro ao gerar QR para ${usuario.nome}:`, data.error);
                        erros++;
                    }
                } catch (error) {
                    console.error(`❌ Erro ao gerar QR para ${usuario.nome}:`, error);
                    erros++;
                }
                
                await new Promise(resolve => setTimeout(resolve, 100));
            }
            
            this.usuariosSemQR = this.usuariosSemQR.filter(u => !this.qrCodesUsuarios.some(q => q._id === u._id));
            this.qrCodesFiltrados = [...this.qrCodesUsuarios];
            this.renderizarQRCodeManagement();
            
            this.showToast(`✅ ${sucessos} QR Codes gerados, ${erros} erros`, sucessos > 0 ? 'success' : 'error');
        },

        baixarQRCodeUsuario(usuarioId) {
            const usuario = this.qrCodesUsuarios.find(u => u._id === usuarioId);
            if (!usuario) { this.showToast('❌ QR Code não encontrado', 'error'); return; }
            const link = document.createElement('a');
            link.download = `qrcode-${usuario.nome.replace(/\s/g, '_')}.png`;
            link.href = usuario.qrCodeDataUrl;
            link.click();
            this.showToast(`✅ QR Code de ${usuario.nome} baixado!`, 'success');
        },

        async excluirQRCodeUsuario(usuarioId, usuarioNome) {
            const confirmar = await this.confirmar('Excluir QR Code', `Tem certeza que deseja excluir o QR Code de <strong>${usuarioNome}</strong>?`);
            if (!confirmar) return;
            try {
                const token = localStorage.getItem('auth_token');
                await fetch(`/api/admin/usuarios/${usuarioId}/qrcode`, { method: 'DELETE', headers: { 'Authorization': `Bearer ${token}` } });
                const index = this.qrCodesUsuarios.findIndex(u => u._id === usuarioId);
                if (index !== -1) this.qrCodesUsuarios.splice(index, 1);
                this.qrCodesFiltrados = [...this.qrCodesUsuarios];
                this.renderizarQRCodeManagement();
                this.showToast(`✅ QR Code de ${usuarioNome} excluído!`, 'success');
            } catch (error) { this.showToast('❌ ' + error.message, 'error'); }
        },

        async visualizarQRCodeModal(usuarioId) {
            const usuario = this.qrCodesUsuarios.find(u => u._id === usuarioId);
            if (!usuario) { this.showToast('❌ Usuário não encontrado', 'error'); return; }
            const modalBody = document.getElementById('modalBody');
            modalBody.innerHTML = `
                <div style="padding: 20px; text-align: center;">
                    <div style="width: 200px; margin: 0 auto;"><img src="${usuario.qrCodeDataUrl}" style="width: 100%;"></div>
                    <h3>${this.escapeHtml(usuario.nome)}</h3>
                    <p>${usuario.email || 'Sem email'} • ${usuario.matricula || 'Sem matrícula'}</p>
                    <div style="display: flex; gap: 10px; justify-content: center;">
                        <button onclick="admin.baixarQRCodeUsuario('${usuario._id}')" class="btn-primary">Baixar QR</button>
                        <button onclick="admin.baixarQRCodeCartao('${usuario._id}')" class="btn-primary">Baixar Cartão</button>
                    </div>
                </div>
            `;
            document.getElementById('modalTitle').innerHTML = '<i class="fas fa-qrcode"></i> QR Code';
            this.configurarModal({ hideSave: true });
            this.openModal();
        },

        async atualizarQRCodeManagement() {
            const btn = document.querySelector('.qrcode-header .btn-refresh i');
            if (btn) btn.className = 'fas fa-spinner fa-spin';
            await this.loadQRCodeManagement();
            if (btn) setTimeout(() => btn.className = 'fas fa-sync-alt', 500);
        },

        configurarEventosQRManagement() {
            const busca = document.getElementById('buscaQR');
            if (busca) {
                let timeout;
                busca.addEventListener('input', () => { clearTimeout(timeout); timeout = setTimeout(() => this.aplicarFiltrosQR(), 300); });
            }
        },

        renderQRCodeError(mensagem) {
            return `<div style="text-align: center; padding: 60px;"><i class="fas fa-exclamation-triangle" style="font-size: 48px; color: #dc3545;"></i><h2>Erro</h2><p>${mensagem}</p><button onclick="admin.loadQRCodeManagement()" class="btn-primary">Tentar novamente</button></div>`;
        }
    };
        // Mescla os métodos no objeto admin já existente
    if (typeof window.admin !== 'undefined') {
        Object.assign(window.admin, QRCodeAdminModule);
        console.log('✅ Módulo QRCodeAdmin acoplado ao admin');
    } else {
        window.admin = QRCodeAdminModule;
        console.warn('⚠️ admin não existia; criado só com métodos de QR Code');
    }

})();