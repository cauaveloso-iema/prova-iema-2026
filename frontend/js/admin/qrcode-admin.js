// ============================================================================
// MÓDULO QR CODE ADMIN
// Arquivo: frontend/js/admin/qrcode-admin.js
// ============================================================================

(function () {
    'use strict';

    // imagem transparente enquanto o QR Code carrega
    const QR_VAZIO = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';
    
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
                const data = await this._qrApi('/qrcodes/resumo');
                this._qrImagens = new Map();
                
                this.todosUsuarios = data.usuarios || [];
                
                this.qrCodesUsuarios = this.todosUsuarios
                    .filter(u => u.temQRCode)
                    .map(u => ({
                        _id: u._id,
                        nome: u.nome,
                        email: u.email,
                        role: u.role,
                        matricula: u.matricula,
                        turma: u.turma,
                        curso: u.curso,
                        periodo: u.periodo,
                        qrCodeDataUrl: '',
                        qrCodeGeradoEm: u.qrCodeUsuarioGeradoEm,
                        ativo: u.ativo,
                        precisaAcessibilidade: u.precisaAcessibilidade,
                        telefone: u.telefone,
                        dataNascimento: u.dataNascimento
                    }));
                
                this.usuariosSemQR = this.todosUsuarios.filter(u => !u.temQRCode);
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
                    margem: 6
                };
                try {
                    Object.assign(this.configCartao, JSON.parse(localStorage.getItem('configCartao') || '{}'));
                } catch (e) { /* configuração inválida: usa o padrão */ }
                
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

        // ============ API E IMAGENS SOB DEMANDA ============
        async _qrApi(caminho, opcoes = {}) {
            const response = await fetch(`/api/admin${caminho}`, {
                ...opcoes,
                headers: {
                    'Authorization': `Bearer ${localStorage.getItem('auth_token')}`,
                    'Content-Type': 'application/json'
                }
            });
            const data = await response.json().catch(() => ({}));
            if (!response.ok || !data.success) throw new Error(data.error || `Erro ${response.status}`);
            return data;
        },

        // busca só as imagens que ainda faltam, em lotes de 100
        async _carregarImagensQR(lista) {
            const faltando = lista.filter(u => !u.qrCodeDataUrl);
            for (let i = 0; i < faltando.length; i += 100) {
                const lote = faltando.slice(i, i + 100);
                const { imagens } = await this._qrApi('/qrcodes/imagens', {
                    method: 'POST', body: JSON.stringify({ ids: lote.map(u => u._id) })
                });
                lote.forEach(u => { u.qrCodeDataUrl = imagens[u._id] || ''; });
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
                            <button class="btn-header" style="background: #8b5cf6; color: white;" onclick="admin.abrirModalTodosPerfisQR()">
                                <i class="fas fa-print"></i> Imprimir por Perfil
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
                                <span class="stat-value" style="color: white;">${new Set(this.qrCodesUsuarios.map(u => u.role)).size}</span>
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
                                    <option value="recepcao">🛎️ Recepção</option>
                                    <option value="gestao-adm">🧑‍💼 Gestão ADM</option>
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
                    <div id="qrContentCompact" class="qrcode-compact" style="display: ${this.viewAtualQR === 'compact' ? 'block' : 'none'}"><div class="table-professional"><div class="table-responsive"><table class="data-table"><thead><tr><th>Usuário</th><th>Perfil</th><th>Matrícula</th><th>Turma</th><th>Gerado em</th><th>Ações</th></tr></thead><tbody id="tabelaQRCompact"></tbody></table></div></div></div>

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
                            <p style="font-size: 12px; color: #6b7280; margin: 0;">ZIP com os cartões em imagem PNG</p>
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
            const lista = this.qrCodesFiltrados;
            if (!lista.length) { this.showToast('❌ Nenhum QR Code para exportar', 'error'); return; }
            const noApp = !!window.AppInventor;
            const janela = noApp ? null : window.open('', '_blank');
            if (!noApp && !janela) { this.showToast('❌ Permita pop-ups para este site.', 'error'); return; }

            const folhas = [];
            for (let i = 0; i < lista.length; i += 20) {
                const itens = lista.slice(i, i + 20).map(u => `
                    <div class="item">
                        <img src="${u.qrCodeDataUrl}" alt="QR Code">
                        <b>${this.escapeHtml(u.nome)}</b>
                        <span>${this.escapeHtml(u.matricula || u.email || '')}</span>
                    </div>`).join('');
                folhas.push(`<section class="folha">${itens}</section>`);
            }
            const html = `<!DOCTYPE html><html lang="pt-BR"><head><meta charset="UTF-8"><title>QR Codes - EducaPleno</title>
<style>
    @page { size: A4; margin: 0; }
    * { box-sizing: border-box; }
    body { margin: 0; font-family: Arial, sans-serif; }
    .barra { padding: 12px; text-align: center; }
    .folha { width: 210mm; height: 296.5mm; margin: 0 auto; padding: 8mm; display: grid; grid-template-columns: repeat(4, 1fr); grid-template-rows: repeat(5, 1fr); gap: 3mm; overflow: hidden; break-after: page; }
    .folha:last-of-type { break-after: auto; }
    .item { border: 1px solid #ddd; border-radius: 2mm; display: flex; flex-direction: column; align-items: center; justify-content: center; text-align: center; padding: 2mm; overflow: hidden; }
    .item img { width: 36mm; height: 36mm; }
    .item b { font-size: 8pt; margin-top: 1mm; }
    .item span { font-size: 7pt; color: #555; }
    @media print { .barra { display: none; } }
</style></head><body>
<div class="barra"><button onclick="window.print()">Imprimir / Salvar PDF</button></div>
${folhas.join('')}
</body></html>`;
            if (noApp) { await this._baixarFolhasPDF(html, 'qrcodes', 'portrait'); return; }
            janela.document.write(html);
            janela.document.close();
            janela.focus();
        },

        // ============ IMPRESSÃO EM FOLHAS A4 (usada por todos os modos) ============
        _medidaCartaoMM() {
            const c = this.configCartao || {};
            if (c.tamanho === 'padrao') return { largura: 105, altura: 74 };
            const largura = Number(c.largura), altura = Number(c.altura);
            if (c.tamanho === 'personalizado' && largura > 0 && altura > 0) return { largura, altura };
            return { largura: 85, altura: 54 };
        },

        // escolhe retrato ou paisagem, o que couber mais cartões, e distribui o espaçamento
        _calcularFolha(largura, altura) {
            const MARGEM = Math.min(30, Math.max(5, Number(this.configCartao?.margem) || 6)), VAO_MIN = 3, VAO_MAX = 8;
            const opcoes = [[210, 297, 'portrait'], [297, 210, 'landscape']].map(([pw, ph, orientacao]) => {
                const util = { w: pw - 2 * MARGEM, h: ph - 2 * MARGEM };
                const reducao = Math.min(1, util.w / largura, util.h / altura); // cartão maior que a folha
                const w = largura * reducao, h = altura * reducao;
                const colunas = Math.max(1, Math.floor((util.w + VAO_MIN) / (w + VAO_MIN) + 1e-6));
                const linhas = Math.max(1, Math.floor((util.h + VAO_MIN) / (h + VAO_MIN) + 1e-6));
                const vaoX = colunas > 1 ? Math.min(VAO_MAX, (util.w - colunas * w) / (colunas - 1)) : 0;
                const vaoY = linhas > 1 ? Math.min(VAO_MAX, (util.h - linhas * h) / (linhas - 1)) : 0;
                const topo = (ph - linhas * h - (linhas - 1) * vaoY) / 2;
                return { pw, ph, orientacao, w, h, reducao, colunas, linhas, vaoX, vaoY, topo, porPagina: colunas * linhas };
            });
            // prioriza o tamanho real; depois a quantidade por folha
            opcoes.sort((a, b) => (b.reducao - a.reducao) || (b.porPagina - a.porPagina));
            return opcoes[0];
        },

        // desenho do cartão respeitando as opções de logo e rodapé
        _desenharCartao(usuario) {
            const html = this.gerarCartaoHorizontal(usuario, { ...this.configCartao, tamanho: 'credito' });
            const doc = new DOMParser().parseFromString(html, 'text/html');
            const cartao = doc.querySelector('.student-card');
            if (this.configCartao?.mostrarLogo === false) cartao.querySelector('.brand-icon')?.remove();
            if (this.configCartao?.mostrarRodape === false) cartao.querySelector('.card-footer')?.remove();
            if ((usuario.nome || '').length > 34) cartao.querySelector('.student-name').style.fontSize = '8px';
            const estilos = doc.querySelector('style').textContent.replace(/@page\s*\{[^}]*\}/g, '');
            return { estilos, cartao };
        },

        _imprimirCartoes(lista, titulo = 'Cartões QR Code', grupos = [lista]) {
            if (!lista.length) { this.showToast('❌ Nenhum cartão para imprimir', 'error'); return; }
            const noApp = !!window.AppInventor;
            const janela = noApp ? null : window.open('', '_blank');
            if (!noApp && !janela) { this.showToast('❌ O navegador bloqueou a janela. Permita pop-ups para este site.', 'error'); return; }

            const medida = this._medidaCartaoMM();
            const folha = this._calcularFolha(medida.largura, medida.altura);
            const PX = 96 / 25.4;                       // pixels por milímetro
            const escala = Math.min(folha.w / 85, folha.h / 54); // o desenho base é 85x54 mm

            let estilos = '';
            const paginas = [];
            for (const grupo of grupos) {
                const cartoes = grupo.map((usuario) => {
                    const desenho = this._desenharCartao(usuario);
                    estilos = estilos || desenho.estilos;
                    return `<div class="celula">${desenho.cartao.outerHTML}</div>`;
                });
                for (let i = 0; i < cartoes.length; i += folha.porPagina) {
                    paginas.push(`<section class="folha"><div class="grade">${cartoes.slice(i, i + folha.porPagina).join('')}</div></section>`);
                }
            }

            const html = `<!DOCTYPE html>
<html lang="pt-BR"><head><meta charset="UTF-8"><title>${this.escapeHtml(titulo)}</title>
<style>${estilos}</style>
<style>
    @page { size: A4 ${folha.orientacao}; margin: 0; }
    * { box-sizing: border-box; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
    html, body { display: block; min-height: 0; height: auto; margin: 0; padding: 0; background: #6b7280; }
    .barra { position: sticky; top: 0; z-index: 2; display: flex; flex-wrap: wrap; gap: 12px; justify-content: space-between; align-items: center; padding: 12px 20px; background: #4c1d95; color: #fff; font: 14px 'Segoe UI', Arial, sans-serif; }
    .barra button { padding: 9px 20px; border: 0; border-radius: 8px; background: #10b981; color: #fff; font-weight: 600; cursor: pointer; }
    .folha { width: ${folha.pw}mm; height: ${folha.ph - 0.5}mm; margin: 12px auto; padding-top: ${folha.topo}mm; background: #fff; overflow: hidden; }
    .grade { display: grid; grid-template-columns: repeat(${folha.colunas}, ${folha.w}mm); grid-auto-rows: ${folha.h}mm; gap: ${folha.vaoY}mm ${folha.vaoX}mm; justify-content: center; }
    .celula { width: ${folha.w}mm; height: ${folha.h}mm; overflow: hidden; break-inside: avoid; }
    .celula > .student-card { width: ${folha.w * PX / escala}px; height: ${folha.h * PX / escala}px; margin: 0; transform: scale(${escala}); transform-origin: top left; }
    @media print {
        html, body { background: #fff; }
        .barra { display: none; }
        .folha { margin: 0; break-after: page; page-break-after: always; }
        .folha:last-of-type { break-after: auto; page-break-after: auto; }
    }
</style></head><body>
<div class="barra">
    <span>${lista.length} cartões • ${folha.porPagina} por folha (${folha.colunas} × ${folha.linhas}) • ${paginas.length} folha(s) • A4 ${folha.orientacao === 'portrait' ? 'retrato' : 'paisagem'}. Imprima com escala 100%.</span>
    <button onclick="window.print()">Imprimir / Salvar PDF</button>
</div>
${paginas.join('')}
</body></html>`;
            if (noApp) { this._baixarFolhasPDF(html, 'cartoes-qrcode', folha.orientacao); return; }
            janela.document.write(html);
            janela.document.close();
            janela.focus();
        },

        // ============ PDF DENTRO DO APLICATIVO (Kodular): uma ".folha" por página ============
        async _baixarFolhasPDF(html, prefixo, orientacao) {
            if (this._gerandoPDF) return;
            this._gerandoPDF = true;
            const [pw, ph] = orientacao === 'landscape' ? [297, 210] : [210, 297];
            const quadro = document.createElement('iframe');
            quadro.style.cssText = `position:fixed; left:-10000px; top:0; width:${Math.ceil(pw * 96 / 25.4)}px; height:1123px; border:0;`;
            try {
                await this._carregarScript('html2canvas', 'https://cdnjs.cloudflare.com/ajax/libs/html2canvas/1.4.1/html2canvas.min.js');
                await this._carregarScript('jspdf', 'https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js');
                document.body.appendChild(quadro);
                const doc = quadro.contentDocument;
                doc.open();
                doc.write(html.replace('</head>', '<style>.barra{display:none!important}html,body{background:#fff!important}.folha{margin:0!important}</style></head>'));
                doc.close();
                await Promise.all([...doc.images].map(img => img.decode().catch(() => {})));

                const pdf = new window.jspdf.jsPDF({ unit: 'mm', format: 'a4', orientation: orientacao });
                const folhas = doc.querySelectorAll('.folha');
                for (let i = 0; i < folhas.length; i++) {
                    if (i % 3 === 0) this.showToast(`📄 Gerando PDF: folha ${i + 1} de ${folhas.length}...`, 'info');
                    const canvas = await window.html2canvas(folhas[i], { scale: 2, backgroundColor: '#ffffff', logging: false });
                    if (i > 0) pdf.addPage();
                    pdf.addImage(canvas.toDataURL('image/jpeg', 0.92), 'JPEG', 0, 0, pw, ph - 0.5);
                }

                const url = URL.createObjectURL(pdf.output('blob'));
                const a = document.createElement('a');
                a.href = url;
                a.download = `${prefixo}-${new Date().toISOString().slice(0, 10)}.pdf`;
                document.body.appendChild(a);
                a.click();
                a.remove();
                setTimeout(() => URL.revokeObjectURL(url), 5000);
                this.showToast('✅ Download do PDF enviado', 'success');
            } catch (error) {
                console.error('❌ Erro no PDF:', error);
                this.showToast('❌ ' + error.message, 'error');
            } finally {
                quadro.remove();
                this._gerandoPDF = false;
            }
        },

        async gerarPDFCartoes() {
            this.closeModal();
            this._imprimirCartoes(this.qrCodesFiltrados);
        },

        // ============ EXPORTAR ZIP COM CARTÕES COMO IMAGENS JPG/PNG ============
        _carregarScript(global, url) {
            if (window[global]) return Promise.resolve();
            return new Promise((resolve, reject) => {
                const s = document.createElement('script');
                s.src = url;
                s.onload = resolve;
                s.onerror = () => reject(new Error(`Não foi possível carregar ${global}`));
                document.head.appendChild(s);
            });
        },

        _nomeArquivo(usuario) {
            const nome = String(usuario.nome || 'usuario').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-zA-Z0-9]+/g, '_');
            return `${nome}-${usuario.matricula || usuario._id}`;
        },

        async exportarZIPCartoes() {
            this.closeModal();
            const lista = this.qrCodesFiltrados;
            if (!lista.length) { this.showToast('❌ Nenhum cartão para exportar', 'error'); return; }

            // quadro isolado: o CSS do cartão não altera a tela do sistema
            const quadro = document.createElement('iframe');
            quadro.style.cssText = 'position:fixed; left:-10000px; top:0; width:1000px; height:800px; border:0;';
            try {
                await this._carregarScript('JSZip', 'https://cdnjs.cloudflare.com/ajax/libs/jszip/3.10.1/jszip.min.js');
                await this._carregarScript('html2canvas', 'https://cdnjs.cloudflare.com/ajax/libs/html2canvas/1.4.1/html2canvas.min.js');
                document.body.appendChild(quadro);
                const doc = quadro.contentDocument;
                const medida = this._medidaCartaoMM();
                const escala = Math.min(medida.largura / 85, medida.altura / 54);
                const px = 96 / 25.4;
                const zip = new window.JSZip();

                for (let i = 0; i < lista.length; i++) {
                    if (i % 20 === 0) this.showToast(`📦 Gerando imagens: ${i} de ${lista.length}...`, 'info');
                    const { estilos, cartao } = this._desenharCartao(lista[i]);
                    cartao.style.cssText = `width:${medida.largura * px / escala}px; height:${medida.altura * px / escala}px; margin:0;`;
                    doc.open();
                    doc.write(`<style>${estilos}</style><style>body{display:block;min-height:0}</style>${cartao.outerHTML}`);
                    doc.close();
                    await Promise.all([...doc.images].map(img => img.decode().catch(() => {})));
                    const canvas = await window.html2canvas(doc.querySelector('.student-card'), { scale: 4 * escala, backgroundColor: '#ffffff', logging: false });
                    const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/png'));
                    zip.file(`cartao-${this._nomeArquivo(lista[i])}.png`, blob);
                }
                this._baixarBlob(await zip.generateAsync({ type: 'blob' }), 'cartoes');
                this.showToast(`✅ ${lista.length} cartões exportados`, 'success');
            } catch (error) {
                console.error('❌ Erro no ZIP:', error);
                this.showToast('❌ ' + error.message, 'error');
            } finally {
                quadro.remove();
            }
        },

        _baixarBlob(blob, prefixo) {
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = `${prefixo}-${new Date().toISOString().slice(0, 10)}.zip`;
            a.click();
            setTimeout(() => URL.revokeObjectURL(url), 5000);
        },

        // ============ EXPORTAR ZIP APENAS QR CODES (JÁ ESTÁ CORRETO - PNG) ============
        async exportarZIPApenasQRCodes() {
            this.closeModal();
            const lista = this.qrCodesFiltrados.filter(u => u.qrCodeDataUrl);
            if (!lista.length) { this.showToast('❌ Nenhum QR Code para exportar', 'error'); return; }
            try {
                await this._carregarScript('JSZip', 'https://cdnjs.cloudflare.com/ajax/libs/jszip/3.10.1/jszip.min.js');
                const zip = new window.JSZip();
                lista.forEach(u => zip.file(`qrcode-${this._nomeArquivo(u)}.png`, u.qrCodeDataUrl.split(',').pop(), { base64: true }));
                this._baixarBlob(await zip.generateAsync({ type: 'blob' }), 'qrcodes');
                this.showToast(`✅ ${lista.length} QR Codes exportados`, 'success');
            } catch (error) {
                this.showToast('❌ ' + error.message, 'error');
            }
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
                        <input type="number" id="configMargem" class="form-control" value="${this.configCartao.margem || 6}" min="5" max="30">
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
            this.configCartao.margem = parseInt(document.getElementById('configMargem')?.value) || 6;
            this.configCartao.mostrarLogo = document.getElementById('configMostrarLogo')?.checked !== false;
            this.configCartao.mostrarRodape = document.getElementById('configMostrarRodape')?.checked !== false;
            localStorage.setItem('configCartao', JSON.stringify(this.configCartao));
            this.showToast('✅ Configurações salvas!', 'success');
            this.closeModal();
        },

        // ============ BAIXAR QR CODE EM CARTÃO (INDIVIDUAL) ============
        async baixarQRCodeCartao(usuarioId) {
            const usuario = this.qrCodesUsuarios.find(u => u._id === usuarioId);
            if (!usuario) { this.showToast('❌ QR Code não encontrado', 'error'); return; }
            this._imprimirCartoes([usuario], `Cartão - ${usuario.nome}`);
        },

        // ============ BAIXAR CARTÕES POR TURMA ============
        async baixarCartoesPorTurma(turma) {
            this.closeModal();
            const alunos = this.qrCodesFiltrados.filter(u => u.turma === turma && u.role === 'aluno');
            this._imprimirCartoes(alunos, `Cartões - Turma ${turma}`);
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
            this.abrirModalTodosPerfisQR();
        },

        _perfisComQR() {
            const contagem = new Map();
            this.qrCodesUsuarios.forEach(u => contagem.set(u.role, (contagem.get(u.role) || 0) + 1));
            return [...contagem].sort((a, b) => this.getRoleLabelQR(a[0]).localeCompare(this.getRoleLabelQR(b[0])));
        },

        abrirModalTodosPerfisQR() {
            const perfis = this._perfisComQR();
            if (!perfis.length) { this.showToast('❌ Nenhum QR Code cadastrado', 'error'); return; }
            const linhas = perfis.map(([role, total]) => `
                <div style="display:flex; align-items:center; gap:10px; padding:10px 0; border-bottom:1px solid #e5e7eb;">
                    <label style="flex:1; display:flex; gap:8px; align-items:center; margin:0;">
                        <input type="checkbox" class="qr-perfil" value="${this.escapeHtml(role)}" checked>
                        <strong>${this.escapeHtml(this.getRoleLabelQR(role))}</strong> (${total})
                    </label>
                    <button type="button" class="btn-secondary" onclick="admin.verPerfilQR('${this.escapeHtml(role)}')">Ver</button>
                    <button type="button" class="btn-primary" onclick="admin.imprimirPerfisQR(['${this.escapeHtml(role)}'])">Imprimir</button>
                </div>`).join('');
            document.getElementById('modalBody').innerHTML = `
                <div style="padding:20px;">
                    <p>Imprima um perfil ou marque vários. Cada perfil começa em uma folha nova.</p>
                    ${linhas}
                    <div style="display:flex; gap:10px; margin-top:16px;">
                        <button type="button" class="btn-secondary" style="flex:1; padding:10px;" onclick="admin.closeModal()">Cancelar</button>
                        <button type="button" class="btn-primary" style="flex:1; padding:10px;" onclick="admin.imprimirPerfisMarcadosQR()">Imprimir marcados</button>
                    </div>
                </div>`;
            document.getElementById('modalTitle').innerHTML = '<i class="fas fa-layer-group"></i> Imprimir por Perfil';
            this.configurarModal({ hideSave: true });
            this.openModal();
        },

        verPerfilQR(role) {
            this.closeModal();
            this.filtrarQRPorRole(role === 'super_admin' ? 'admin' : role);
        },

        imprimirPerfisMarcadosQR() {
            const roles = [...document.querySelectorAll('.qr-perfil:checked')].map(c => c.value);
            if (!roles.length) { this.showToast('❌ Marque ao menos um perfil', 'error'); return; }
            this.imprimirPerfisQR(roles);
        },

        imprimirPerfisQR(roles) {
            this.closeModal();
            const grupos = roles.map(role => this.qrCodesUsuarios.filter(u => u.role === role)).filter(g => g.length);
            const titulo = roles.length === 1 ? `Cartões - ${this.getRoleLabelQR(roles[0])}` : 'Cartões por perfil';
            this._imprimirCartoes(grupos.flat(), titulo, grupos);
        },

        // ============ BAIXAR APENAS OS FILTRADOS (MÚLTIPLOS POR PÁGINA) ============
        async baixarFiltradosCartao() {
            this.closeModal();
            this._imprimirCartoes(this.qrCodesFiltrados, 'Cartões filtrados');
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
                'cozinha': 'Cozinha', 'gestao_geral': 'Gestão Geral', 'enfermaria': 'Enfermaria', 'biblioteca': 'Biblioteca', 'secretaria': 'Secretaria', 'recepcao': 'Recepção', 'gestao-adm': 'Gestão ADM', 'supervisao': 'Supervisão', 'psicologia': 'Psicologia', 'assistente-social': 'Assistente Social', 'protagonismo': 'Protagonismo'        };
            return labels[role] || role;
        },


        // ============ FILTROS ============
        aplicarFiltrosQR() {
            const semAcento = t => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
            const search = semAcento(document.getElementById('buscaQR')?.value).trim();
            const role = document.getElementById('filtroRoleQR')?.value || 'todos';
            const turma = document.getElementById('filtroTurmaQR')?.value || 'todas';
            const status = document.getElementById('filtroStatusQR')?.value || 'todos';
            const acessibilidade = document.getElementById('filtroAcessibilidadeQR')?.value || 'todos';
            
            this.qrCodesFiltrados = this.qrCodesUsuarios.filter(usuario => {
                const matchSearch = search === '' || [usuario.nome, usuario.email, usuario.matricula].some(v => semAcento(v).includes(search));
                const matchRole = role === 'todos' || usuario.role === role || (role === 'admin' && usuario.role === 'super_admin');
                const matchTurma = turma === 'todas' || usuario.turma === turma;
                const matchStatus = status === 'todos' || (status === 'ativo' && usuario.ativo !== false) || (status === 'inativo' && usuario.ativo === false);
                const matchAcessibilidade = acessibilidade === 'todos' || (acessibilidade === 'sim' && usuario.precisaAcessibilidade === true) || (acessibilidade === 'nao' && usuario.precisaAcessibilidade !== true);
                return matchSearch && matchRole && matchTurma && matchStatus && matchAcessibilidade;
            });
            this.ordenarQRCodes();
            const badge = document.getElementById('resultadosBadgeQR');
            if (badge) badge.textContent = `${this.qrCodesFiltrados.length} resultados`;
        },

        filtrarQRPorRole(role) { const select = document.getElementById('filtroRoleQR'); if (select) select.value = role; this.aplicarFiltrosQR(); },
        filtrarQRPorTurma() { this.aplicarFiltrosQR(); },
        filtrarQRPorStatus(status) {
            const select = document.getElementById('filtroStatusQR');
            if (select && status) select.value = status;
            this.aplicarFiltrosQR();
        },
        filtrarQRPorAcessibilidade() { this.aplicarFiltrosQR(); },

        limparBuscaQR() { const search = document.getElementById('buscaQR'); if (search) search.value = ''; this.aplicarFiltrosQR(); },

        limparFiltrosQR() {
            ['filtroRoleQR', 'filtroTurmaQR', 'filtroStatusQR', 'filtroAcessibilidadeQR'].forEach(id => {
                const select = document.getElementById(id);
                if (select) select.value = 'todos';
            });
            const busca = document.getElementById('buscaQR');
            if (busca) busca.value = '';
            this.aplicarFiltrosQR();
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
            if (btnProxima) btnProxima.disabled = this.paginaAtualQR >= totalPaginas;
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
                                <div class="qrcode-preview"><img src="${usuario.qrCodeDataUrl || QR_VAZIO}" alt="QR Code"></div>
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
                                    <button class="card-action-btn btn-delete-qr" onclick="admin.excluirQRCodeUsuario('${usuario._id}')"><i class="fas fa-trash"></i></button>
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
                                    <img src="${usuario.qrCodeDataUrl || QR_VAZIO}" style="width: 60px; height: 60px; border-radius: 8px; border: 1px solid #e5e7eb;">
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
                                    <button class="btn-icon danger" onclick="admin.excluirQRCodeUsuario('${usuario._id}')" title="Excluir"><i class="fas fa-trash"></i></button>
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
                                        <button class="btn-icon danger" onclick="admin.excluirQRCodeUsuario('${usuario._id}')" title="Excluir"><i class="fas fa-trash"></i></button>
                                    </div>
                                </td>
                            </tr>
                        `;
                    });
                    compactContainer.innerHTML = compactHtml;
                }
            }
            
            this.atualizarPaginacaoQR();

            // completa as imagens da página visível e redesenha
            const semImagem = paginaItens.filter(u => !u.qrCodeDataUrl && !u._qrPedido);
            if (semImagem.length) {
                semImagem.forEach(u => { u._qrPedido = true; });
                this._carregarImagensQR(semImagem)
                    .then(() => this.renderizarQRCodeManagement())
                    .catch(e => {
                        semImagem.forEach(u => { u._qrPedido = false; });
                        this.showToast('❌ ' + e.message, 'error');
                    });
            }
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
            
            if (this._gerandoQR) return;
            this._gerandoQR = true;

            const ids = this.usuariosSemQR.map(u => u._id);
            let sucessos = 0;
            let falhas = 0;
            try {
                for (let i = 0; i < ids.length; i += 25) {
                    this.showToast(`🔄 Gerando QR Codes: ${i} de ${ids.length}...`, 'info');
                    const r = await this._qrApi('/qrcodes/gerar-pendentes', {
                        method: 'POST',
                        body: JSON.stringify({ ids: ids.slice(i, i + 25), baseUrl: window.location.origin })
                    });
                    sucessos += r.gerados;
                    falhas += r.falhas.length;
                }
                this.showToast(`✅ ${sucessos} QR Codes salvos, ${falhas} falhas`, falhas ? 'error' : 'success');
            } catch (error) {
                this.showToast(`❌ Parou após ${sucessos} QR Codes: ${error.message}`, 'error');
            } finally {
                this._gerandoQR = false;
            }
            // relê do banco: a tela mostra só o que foi realmente gravado
            await this.loadQRCodeManagement();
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

        async excluirQRCodeUsuario(usuarioId) {
            const usuario = this.qrCodesUsuarios.find(u => u._id === usuarioId);
            if (!usuario) return;
            const nome = this.escapeHtml(usuario.nome);
            const confirmar = await this.confirmar('Excluir QR Code', `Tem certeza que deseja excluir o QR Code de <strong>${nome}</strong>?`);
            if (!confirmar) return;
            try {
                await this._qrApi(`/qrcodes/${usuarioId}`, { method: 'DELETE' });
                this.showToast(`✅ QR Code de ${usuario.nome} excluído!`, 'success');
                await this.loadQRCodeManagement();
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
    // Antes de imprimir/exportar/visualizar, carrega as imagens que faltam
    const comImagens = (nome, selecionar) => {
        const original = QRCodeAdminModule[nome];
        QRCodeAdminModule[nome] = async function (arg) {
            const lista = selecionar.call(this, arg);
            if (lista.some(u => !u.qrCodeDataUrl)) {
                try {
                    this.showToast('⏳ Carregando QR Codes...', 'info');
                    await this._carregarImagensQR(lista);
                } catch (error) {
                    this.showToast('❌ ' + error.message, 'error');
                    return;
                }
                // novo clique para o navegador não bloquear a janela de impressão
                if (lista.length > 1 && !await this.confirmar('QR Codes prontos', `${lista.length} QR Codes carregados. Continuar?`)) return;
            }
            return original.call(this, arg);
        };
    };
    ['gerarPDFApenasQRCodes', 'gerarPDFCartoes', 'exportarZIPCartoes', 'exportarZIPApenasQRCodes',
        'baixarFiltradosCartao']
        .forEach(nome => comImagens(nome, function () { return this.qrCodesFiltrados; }));
    comImagens('imprimirPerfisQR', function (roles) { return this.qrCodesUsuarios.filter(u => roles.includes(u.role)); });
    comImagens('baixarCartoesPorTurma', function (turma) {
        return this.qrCodesFiltrados.filter(u => u.turma === turma && u.role === 'aluno');
    });
    ['baixarQRCodeUsuario', 'baixarQRCodeCartao', 'visualizarQRCodeModal']
        .forEach(nome => comImagens(nome, function (id) { return this.qrCodesUsuarios.filter(u => u._id === id); }));

        // Mescla os métodos no objeto admin já existente
    if (typeof window.admin !== 'undefined') {
        Object.assign(window.admin, QRCodeAdminModule);
        console.log('✅ Módulo QRCodeAdmin acoplado ao admin');
    } else {
        window.admin = QRCodeAdminModule;
        console.warn('⚠️ admin não existia; criado só com métodos de QR Code');
    }

})();