// Escapa texto antes de colocar no HTML (nomes digitados por usuários)
window.escHtml = window.escHtml || (v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])));

// ============================================================================
// MÓDULO USUARIOS ADMIN
// Arquivo: frontend/js/admin/usuarios-admin.js
// ============================================================================

(function () {
    'use strict';
    
    const UsuariosAdminModule = {

    // ============ USUÁRIOS ============

    // ============================================================================
    // ✅ Helper: invalida cache de estatísticas e de turmas do filtro
    // Use depois de criar/editar/excluir/inativar usuário
    // ============================================================================
    invalidarCacheUsuarios() {
        this._statsCache = null;
        this.invalidarCacheTurmasFiltro();
        console.log('🔄 Cache de estatísticas invalidado');
    },

    // Força o filtro de turmas a ser recalculado na próxima carga da lista
    invalidarCacheTurmasFiltro() {
        this._turmasCache = null;
        this._turmasCacheTs = 0;
    },

    // ============================================================================
    // ✅ LOAD USUÁRIOS (paginado no servidor + união de turmas + cache de stats)
    // ============================================================================
    async loadUsuarios() {
        const contentArea = document.getElementById('contentArea');
        if (!contentArea) return;

        // Spinner só na primeira carga (evita piscar em cada filtro)
        if (!this.usuarios || this.usuarios.length === 0) {
            contentArea.innerHTML = `
                <div style="text-align: center; padding: 60px; background: white; border-radius: 12px;">
                    <div style="width: 50px; height: 50px; border: 5px solid #f3f3f3; border-top: 5px solid #1e3a8a; border-radius: 50%; margin: 0 auto 20px; animation: spin 1s linear infinite;"></div>
                    <p style="color: #6b7280;">Carregando usuários...</p>
                </div>
                <style>@keyframes spin { 0% { transform: rotate(0deg); } 100% { transform: rotate(360deg); } }</style>
            `;
        }

        try {
            const token = localStorage.getItem('auth_token');
            const userData = JSON.parse(localStorage.getItem('user_data') || '{}');
            const isAdminNormal = userData.role === 'admin';

            // ============ GARANTIR this.filtros ============
            if (!this.filtros) this.filtros = {};
            if (!this.filtros.usuarios) {
                this.filtros.usuarios = { role: 'todos', search: '', status: 'todos', turma: 'todas', page: 1, limit: 10 };
            }
            const filtros = this.filtros.usuarios;
            const { role, search, status, turma, page, limit } = filtros;

            // ============ 1) PÁGINA DE USUÁRIOS ============
            let url = `${this.apiBase}/usuarios?page=${page}&limit=${limit}`;
            if (search && search.trim() !== '')   url += `&search=${encodeURIComponent(search.trim())}`;
            if (role && role !== 'todos')         url += `&role=${role}`;
            if (status && status !== 'todos')     url += `&status=${status}`;
            if (turma && turma !== 'todas' && turma !== '') url += `&turma=${encodeURIComponent(turma)}`;

            // ============ 2) TURMAS + 3) DASHBOARD (só 1x → cache) ============
            const TTL_TURMAS_MS = 60000;
            const cacheTurmasValido = Array.isArray(this._turmasCache) &&
                (Date.now() - (this._turmasCacheTs || 0) < TTL_TURMAS_MS);
            // Busca as turmas em paralelo com a lista (rota leve, só os nomes)
            const turmasPromise = cacheTurmasValido ? null :
                fetch(`${this.apiBase}/usuarios/filtro-turmas`, { headers: { 'Authorization': `Bearer ${token}` } })
                    .then(r => r.json())
                    .catch(e => ({ success: false, error: e.message }));

            const precisaStats = !this._statsCache;

            const promises = [
                fetch(url, { headers: { 'Authorization': `Bearer ${token}`, 'Content-Type': 'application/json' } })
            ];
            if (precisaStats) {
                promises.push(fetch(`${this.apiBase}/dashboard`, { headers: { 'Authorization': `Bearer ${token}` } }));
            }

            const results = await Promise.all(promises);
            let idx = 0;
            const responseUsuarios = results[idx++];
            const responseStats = precisaStats ? results[idx++] : null;

            if (!responseUsuarios.ok) throw new Error(`Erro HTTP: ${responseUsuarios.status}`);
            const data = await responseUsuarios.json();
            if (!data.success) throw new Error(data.error || 'Erro ao carregar usuários');

            // ============ TURMAS DO FILTRO: com pelo menos 1 aluno ativo ============
            if (turmasPromise) {
                const t = await turmasPromise;
                if (t.success) {
                    const porChave = new Map(); // sem diferenciar maiúsc./espaços
                    t.turmas.forEach(v => {
                        const nome = String(v).trim();
                        if (nome && !porChave.has(nome.toLowerCase())) porChave.set(nome.toLowerCase(), nome);
                    });
                    this._turmasCache = [...porChave.values()]
                        .sort((x, y) => x.localeCompare(y, 'pt-BR', { numeric: true }));
                    this._turmasCacheTs = Date.now();
                } else {
                    console.warn('⚠️ Não foi possível montar o filtro de turmas:', t.error);
                }
            }
            const todasTurmas = Array.isArray(this._turmasCache) ? this._turmasCache : [];

            // ============ ESTATÍSTICAS (cache via /dashboard) ============
            if (responseStats) {
                const statsData = await responseStats.json().catch(() => ({ success: false }));
                if (statsData.success) {
                    const d = statsData.data;
                    this._statsCache = {
                        total: d.totalUsuarios || 0,
                        ativos: (d.totalUsuarios || 0) - (d.totalInativos || 0),
                        inativos: d.totalInativos || 0,
                        acessibilidade: d.alunosComAcessibilidade || 0,
                        contagemPorRole: {
                            aluno: d.totalAlunos || 0,
                            professor: d.totalProfessores || 0,
                            admin: d.totalAdmins || 0,
                            super_admin: d.totalSuperAdmins || 0,
                            setor_pedagogico: d.totalSetorPedagogico || 0,
                            coordenacao_patio: d.totalCoordenacaoPatio || 0,
                            cozinha: d.totalCozinha || 0,
                            gestao_geral: d.totalGestaoGeral || 0,
                            enfermaria: d.totalEnfermaria || 0,
                            supervisao: d.totalSupervisao || 0,
                            psicologia: d.totalPsicologia || 0,
                            'assistente-social': d.totalAssistenteSocial || 0,
                            protagonismo: d.totalProtagonismo || 0,
                            biblioteca: d.totalBiblioteca || 0,
                            secretaria: d.totalSecretaria || 0,
                            'gestao-adm': d.totalGestaoAdm || 0,
                            recepcao: d.totalRecepcao || 0
                        }
                    };
                    console.log(`✅ [Cache] Estatísticas carregadas`);
                }
            }

            const estatisticas = this._statsCache || {
                total: 0, ativos: 0, inativos: 0, acessibilidade: 0,
                contagemPorRole: {}
            };

            // ============ FILTRAR super_admin (se admin normal) ============
            let usuarios = data.usuarios || [];
            if (isAdminNormal) {
                usuarios = usuarios.filter(u => u.role !== 'super_admin');
            }

            // ============ ARMAZENAR ============
            this.usuarios = usuarios;
            this.todosUsuariosStats = usuarios; // compatibilidade
            this.todasTurmasUsuarios = todasTurmas;

            // ============ RENDERIZAR ============
            contentArea.innerHTML = this.renderUsuariosProfissional({
                role,
                search,
                page: data.pagination?.page || page,
                limit,
                status,
                turma,
                usuarios: this.usuarios,
                pagination: data.pagination,
                total: data.pagination?.total || estatisticas.total,
                todasTurmas: todasTurmas,
                estatisticas
            });

            this.configurarEventosFiltrosUsuarios();

            console.log(`✅ Usuários carregados: ${this.usuarios.length} de ${data.pagination?.total || 0} (página ${data.pagination?.page || page})`);

        } catch (error) {
            console.error('❌ Erro ao carregar usuários:', error);
            contentArea.innerHTML = this.renderErroUsuarios(error.message);
        }
    },

    // ============================================================================
    // ✅ RENDER USUÁRIOS (sem dados inline — tudo via parâmetros)
    // ============================================================================
    renderUsuariosProfissional({ role, search, page, limit, status, turma, usuarios, pagination, total, todasTurmas, estatisticas }) {

        // ============ TURMAS (do endpoint /api/admin/turmas via cache) ============
        // Só turmas ativas do banco com usuários (sem fallback para textos de turma soltos nos usuários)
        const turmasUnicas = Array.isArray(todasTurmas) ? todasTurmas : [];

        // ============ CONTAGEM GLOBAL (do /dashboard via cache) ============
        const contagem = estatisticas?.contagemPorRole || {
            aluno: 0, professor: 0, admin: 0, super_admin: 0,
            setor_pedagogico: 0, coordenacao_patio: 0, cozinha: 0,
            gestao_geral: 0, enfermaria: 0, supervisao: 0, psicologia: 0,
            'assistente-social': 0, protagonismo: 0, biblioteca: 0,
            secretaria: 0, 'gestao-adm': 0, recepcao: 0
        };

        // ============ ESTATÍSTICAS GLOBAIS ============
        const statTotal = estatisticas?.total || 0;
        const statAtivos = estatisticas?.ativos || 0;
        const statInativos = estatisticas?.inativos || 0;
        const statAcessibilidade = estatisticas?.acessibilidade || 0;

        // ============ OPTIONS DE TURMA ============
        const opcoesTurmasHTML = turmasUnicas.map(t => {
            const valor = String(t).replace(/"/g, '&quot;');
            const selected = (turma === t) ? 'selected' : '';
            return `<option value="${valor}" ${selected}>${t}</option>`;
        }).join('');

        // ============ OPTIONS DE PERFIL ============
        const opcoesRole = [
            { value: 'todos',              label: 'Todos' },
            { value: 'aluno',              label: '👨‍🎓 Alunos' },
            { value: 'professor',          label: '👨‍🏫 Professores' },
            { value: 'setor_pedagogico',   label: '👩‍🏫 Setor Pedagógico' },
            { value: 'coordenacao_patio',  label: '🏃 Coordenação de Pátio' },
            { value: 'cozinha',            label: '🍽️ Cozinha' },
            { value: 'gestao_geral',       label: '📊 Gestão Geral' },
            { value: 'enfermaria',         label: '🏥 Enfermaria' },
            { value: 'supervisao',         label: '🛡️ Supervisão' },
            { value: 'psicologia',         label: '🧠 Psicologia' },
            { value: 'assistente-social',  label: '🤝 Assistente Social' },
            { value: 'protagonismo',       label: '⭐ Protagonismo' },
            { value: 'biblioteca',         label: '📚 Biblioteca' },
            { value: 'secretaria',         label: '🎓 Secretaria' },
            { value: 'admin',              label: '👑 Admin' },
            { value: 'super_admin',        label: '⭐ Super Admin' },
            { value: 'gestao-adm',         label: '🧑‍💼 Gestão ADM' },
            { value: 'recepcao',           label: '🛎️ Recepção' }
        ].map(o => `<option value="${o.value}" ${role === o.value ? 'selected' : ''}>${o.label}</option>`).join('');

        // ============ OPTIONS DE STATUS ============
        const opcoesStatus = [
            { value: 'todos',   label: 'Todos' },
            { value: 'ativo',   label: '✅ Ativos' },
            { value: 'inativo', label: '⏸️ Inativos' },
            { value: 'pendente', label: '🕒 Aguardando aprovação' }
        ].map(o => `<option value="${o.value}" ${status === o.value ? 'selected' : ''}>${o.label}</option>`).join('');

        // ============ HTML ============
        return `
            <div class="usuarios-container">
                <!-- HEADER -->
                <div class="usuarios-header">
                    <div class="header-left">
                        <div class="header-icon"><i class="fas fa-users-cog"></i></div>
                        <div class="header-text">
                            <h1>Gerenciar Usuários</h1>
                            <p>Gerencie todos os usuários do sistema</p>
                        </div>
                    </div>

                    <div class="header-actions">
                        <button class="btn-header btn-refresh" onclick="admin.atualizarUsuarios()" title="Atualizar">
                            <i class="fas fa-sync-alt"></i>
                        </button>
                        <button class="btn-header" onclick="admin.abrirModalGerenciarTurmas()" title="Gerenciar Turmas" style="background: #f59e0b; color: white;">
                            <i class="fas fa-school"></i><span>Gerenciar Turmas</span>
                        </button>
                        <button class="btn-header" onclick="admin.abrirModalUploadUsuarios()" title="Upload de Alunos" style="background: #10b981; color: white;">
                            <i class="fas fa-file-excel"></i><span>Upload Alunos</span>
                        </button>
                        <button class="btn-header" onclick="admin.abrirModalUploadProfessores()" title="Upload de Professores" style="background: #3b82f6; color: white;">
                            <i class="fas fa-chalkboard-teacher"></i><span>Upload Professores</span>
                        </button>
                        <button class="btn-header btn-primary" onclick="admin.abrirModalUsuario()">
                            <i class="fas fa-plus-circle"></i><span>Novo Usuário</span>
                        </button>
                    </div>
                </div>

                <!-- CARDS DE ESTATÍSTICAS -->
                <div class="perfis-grid">
                    <div class="stat-card primary" onclick="admin.filtrarUsuariosPorRole('todos')">
                        <div class="stat-icon"><i class="fas fa-users"></i></div>
                        <div class="stat-content">
                            <span class="stat-label">Total de Usuários</span>
                            <span class="stat-value">${statTotal}</span>
                            <span class="stat-detail">${statAtivos} ativos • ${statInativos} inativos</span>
                        </div>
                    </div>

                    <div class="stat-card" onclick="admin.filtrarUsuariosPorRole('aluno')">
                        <div class="stat-icon" style="background: linear-gradient(135deg, #10b981, #059669);"><i class="fas fa-user-graduate"></i></div>
                        <div class="stat-content">
                            <span class="stat-label">Alunos</span>
                            <span class="stat-value">${contagem.aluno || 0}</span>
                            <span class="stat-detail">${statAcessibilidade} com acessib.</span>
                        </div>
                    </div>

                    <div class="stat-card" onclick="admin.filtrarUsuariosPorRole('professor')">
                        <div class="stat-icon" style="background: linear-gradient(135deg, #f59e0b, #d97706);"><i class="fas fa-chalkboard-teacher"></i></div>
                        <div class="stat-content">
                            <span class="stat-label">Professores</span>
                            <span class="stat-value">${contagem.professor || 0}</span>
                            <span class="stat-detail">Com matrícula</span>
                        </div>
                    </div>

                    <div class="stat-card" onclick="admin.filtrarUsuariosPorRole('admin')">
                        <div class="stat-icon" style="background: linear-gradient(135deg, #1e3a8a, #1e40af);"><i class="fas fa-user-tie"></i></div>
                        <div class="stat-content">
                            <span class="stat-label">Admins</span>
                            <span class="stat-value">${(contagem.admin || 0) + (contagem.super_admin || 0)}</span>
                            <span class="stat-detail">Administradores</span>
                        </div>
                    </div>

                    <div class="stat-card success" onclick="admin.filtrarUsuariosPorRole('ativo')">
                        <div class="stat-icon"><i class="fas fa-check-circle"></i></div>
                        <div class="stat-content">
                            <span class="stat-label">Ativos</span>
                            <span class="stat-value">${statAtivos}</span>
                            <span class="stat-detail">Podem acessar</span>
                        </div>
                    </div>

                    <div class="stat-card" onclick="admin.abrirModalTodosPerfis()" style="background: linear-gradient(135deg, #6366f1, #8b5cf6); color: white; border: none;">
                        <div class="stat-icon" style="background: rgba(255,255,255,0.2);"><i class="fas fa-layer-group"></i></div>
                        <div class="stat-content">
                            <span class="stat-label" style="color: rgba(255,255,255,0.9);">Todos os Perfis</span>
                            <span class="stat-value" style="color: white;">${Object.keys(contagem).filter(k => (contagem[k] || 0) > 0).length}</span>
                            <span class="stat-detail" style="color: rgba(255,255,255,0.85);">Clique para ver →</span>
                        </div>
                    </div>
                </div>

                <!-- FILTROS -->
                <div class="filters-card">
                    <div class="filters-header">
                        <div class="filters-title">
                            <i class="fas fa-sliders-h"></i><h3>Filtros</h3>
                        </div>
                        <span class="filters-badge" id="resultadosBadge">${total} ${total === 1 ? 'usuário' : 'usuários'}</span>
                    </div>

                    <div class="filters-grid">
                        <div class="filter-group">
                            <label><i class="fas fa-search"></i> Buscar</label>
                            <div class="input-wrapper">
                                <input type="text" id="searchUsuarios" placeholder="Nome, email, CPF ou matrícula..." value="${search || ''}" autocomplete="off">
                                <i class="fas fa-search input-icon"></i>
                                ${search ? `<button class="input-clear" onclick="document.getElementById('searchUsuarios').value=''; admin.aplicarFiltrosUsuarios()"><i class="fas fa-times"></i></button>` : ''}
                            </div>
                        </div>

                        <div class="filter-group">
                            <label><i class="fas fa-user-tag"></i> Perfil</label>
                            <select id="filterRole" class="filter-select">${opcoesRole}</select>
                        </div>

                        <div class="filter-group">
                            <label><i class="fas fa-circle"></i> Status</label>
                            <select id="filterStatus" class="filter-select">${opcoesStatus}</select>
                        </div>

                        <div class="filter-group">
                            <label>
                                <i class="fas fa-school"></i> Turma
                                ${turmasUnicas.length > 0 ? `<span style="background: #1e3a8a; color: white; padding: 1px 6px; border-radius: 10px; font-size: 10px; margin-left: 4px;">${turmasUnicas.length}</span>` : ''}
                            </label>
                            <select id="filterTurma" class="filter-select">
                                <option value="todas" ${turma === 'todas' ? 'selected' : ''}>Todas as turmas (${turmasUnicas.length})</option>
                                ${opcoesTurmasHTML}
                            </select>
                        </div>

                        <div class="filter-actions">
                            <button class="btn-filter" onclick="admin.aplicarFiltrosUsuarios()">
                                <i class="fas fa-filter"></i> Filtrar
                            </button>
                            <button class="btn-filter btn-clear" onclick="admin.limparFiltrosUsuarios()">
                                <i class="fas fa-eraser"></i> Limpar
                            </button>
                        </div>
                    </div>
                </div>

                <!-- TABELA -->
                <div class="table-professional">
                    <div class="table-header">
                        <div class="table-title">
                            <i class="fas fa-list"></i><h3>Lista de Usuários</h3>
                        </div>
                        <div class="table-info">
                            <span class="items-counter" id="itemsCounter">${(usuarios || []).length} ${(usuarios || []).length === 1 ? 'registro' : 'registros'}</span>
                        </div>
                    </div>

                    <div class="table-responsive">
                        <table class="data-table">
                            <thead>
                                <tr>
                                    <th>Nome</th>
                                    <th>Email</th>
                                    <th>Perfil</th>
                                    <th>Matrícula</th>
                                    <th>CPF</th>
                                    <th>Telefone</th>
                                    <th>Status</th>
                                    <th>Data</th>
                                    <th>Ações</th>
                                </tr>
                            </thead>
                            <tbody id="tabelaUsuariosBody">
                                ${this.gerarLinhasUsuarios(usuarios || [])}
                            </tbody>
                        </table>
                    </div>

                    ${pagination && pagination.pages > 1 ? this.gerarPaginacaoProfissional(pagination, 'usuarios') : ''}
                </div>
            </div>
        `;
    },

    // ============================================
    // 📤 UPLOAD DE ALUNOS - Nome, CPF, Turma, Curso, EIXO
    // ============================================

    abrirModalUploadUsuarios() {
        const modalBody = document.getElementById('modalBody');
        
        modalBody.innerHTML = `
            <div class="upload-usuarios-container" style="max-width: 800px; margin: 0 auto;">
                <div style="text-align: center; margin-bottom: 25px;">
                    <div style="width: 70px; height: 70px; background: linear-gradient(135deg, #10b981, #059669); border-radius: 50%; display: flex; align-items: center; justify-content: center; margin: 0 auto;">
                        <i class="fas fa-file-excel" style="font-size: 32px; color: white;"></i>
                    </div>
                    <h2 style="margin: 15px 0 5px;">Upload de Alunos</h2>
                    <p style="color: #6b7280;">Envie uma planilha Excel para cadastrar múltiplos alunos</p>
                    <p style="color: #10b981; font-size: 13px;"><i class="fas fa-magic"></i> Colunas: Nome, CPF, Turma, Curso, EIXO</p>
                    <p style="color: #f59e0b; font-size: 12px;"><i class="fas fa-check-double"></i> Alunos já cadastrados (por CPF) serão ignorados</p>
                </div>

                <div style="background: #e6f7ff; border-radius: 16px; padding: 20px; margin-bottom: 20px;">
                    <div style="display: flex; align-items: center; gap: 15px; flex-wrap: wrap;">
                        <div style="width: 50px; height: 50px; background: #0d6efd; border-radius: 12px; display: flex; align-items: center; justify-content: center;">
                            <i class="fas fa-download" style="font-size: 24px; color: white;"></i>
                        </div>
                        <div style="flex: 1;">
                            <h4 style="margin: 0;">📥 Baixar Modelo de Planilha</h4>
                            <p style="margin: 5px 0 0; font-size: 13px; color: #6b7280;">Colunas: Nome, CPF, Turma, Curso, EIXO</p>
                        </div>
                        <button class="btn-primary" onclick="admin.baixarModeloExcelAlunos()" style="background: #0d6efd; padding: 10px 20px; white-space: nowrap;">
                            <i class="fas fa-download"></i> Baixar Modelo
                        </button>
                    </div>
                </div>

                <!-- NOVO BOTÃO: Vincular Emails Institucionais por Turma -->
                <div style="background: linear-gradient(135deg, #667eea15, #764ba215); border-radius: 16px; padding: 20px; margin-bottom: 20px; border: 2px solid #667eea30;">
                    <div style="display: flex; align-items: center; gap: 15px; flex-wrap: wrap;">
                        <div style="width: 50px; height: 50px; background: linear-gradient(135deg, #667eea, #764ba2); border-radius: 12px; display: flex; align-items: center; justify-content: center;">
                            <i class="fas fa-envelope" style="font-size: 24px; color: white;"></i>
                        </div>
                        <div style="flex: 1;">
                            <h4 style="margin: 0;">📧 Vincular Emails Institucionais</h4>
                            <p style="margin: 5px 0 0; font-size: 13px; color: #6b7280;">Envie uma planilha com Nome e Email para vincular aos alunos da turma selecionada</p>
                            <p style="margin: 5px 0 0; font-size: 12px; color: #667eea;"><i class="fas fa-info-circle"></i> O sistema lerá automaticamente as colunas: Member Name (Nome) e Member Email (Email)</p>
                        </div>
                        <button class="btn-primary" onclick="admin.abrirModalVincularEmailsPorTurma()" style="background: linear-gradient(135deg, #667eea, #764ba2); padding: 10px 20px; white-space: nowrap;">
                            <i class="fas fa-link"></i> Vincular Emails
                        </button>
                    </div>
                </div>

                <div id="previewPlanilha" style="display: none; background: #f8fafc; border-radius: 16px; padding: 20px; margin-bottom: 20px;">
                    <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 15px;">
                        <h4 style="margin: 0;"><i class="fas fa-table"></i> Colunas Detectadas</h4>
                        <span id="colunasDetectadasCount" style="background: #10b981; color: white; padding: 2px 8px; border-radius: 20px; font-size: 12px;">0</span>
                    </div>
                    <div id="colunasDetectadas" style="display: flex; flex-wrap: wrap; gap: 8px; margin-bottom: 15px;"></div>
                    <div id="previewDados" style="max-height: 200px; overflow-y: auto; border: 1px solid #e5e7eb; border-radius: 8px; padding: 10px; background: white; font-size: 12px;"></div>
                </div>

                <div style="background: #f8fafc; border-radius: 16px; padding: 20px; margin-bottom: 20px;">
                    <div id="uploadArea" 
                        style="border: 2px dashed #cbd5e0; border-radius: 16px; padding: 40px; text-align: center; cursor: pointer; transition: all 0.3s;"
                        onclick="document.getElementById('excelInput').click()"
                        ondrop="admin.handleDropExcel(event)"
                        ondragover="admin.handleDragOverExcel(event)"
                        ondragleave="admin.handleDragLeaveExcel(event)">
                        <i class="fas fa-cloud-upload-alt" style="font-size: 48px; color: #10b981; margin-bottom: 15px;"></i>
                        <h4 style="margin: 0 0 5px;">Arraste ou clique para enviar</h4>
                        <p style="margin: 0; color: #6b7280;">Arquivos Excel (.xlsx, .xls) - Máximo 10MB</p>
                    </div>
                    <input type="file" id="excelInput" style="display: none;" accept=".xlsx,.xls" onchange="admin.handleFileSelectExcel(event)">
                    
                    <div id="previewArquivo" style="display: none; margin-top: 20px; padding: 15px; background: #e5e7eb; border-radius: 12px;">
                        <div style="display: flex; align-items: center; gap: 15px;">
                            <i class="fas fa-file-excel" style="font-size: 40px; color: #10b981;"></i>
                            <div style="flex: 1;">
                                <div><strong id="nomeArquivoExcel">-</strong></div>
                                <div><small id="tamanhoArquivoExcel">-</small></div>
                            </div>
                            <button onclick="admin.removerArquivoExcel()" style="background: #fee2e2; border: none; width: 32px; height: 32px; border-radius: 50%; cursor: pointer; color: #dc2626;">
                                <i class="fas fa-times"></i>
                            </button>
                        </div>
                    </div>
                </div>

                <div style="background: #f8fafc; border-radius: 16px; padding: 20px; margin-bottom: 20px;">
                    <h4 style="margin: 0 0 15px;"><i class="fas fa-cog"></i> Configurações</h4>
                    
                    <div class="form-group" style="margin-bottom: 15px;">
                        <label style="display: flex; align-items: center; gap: 10px; cursor: pointer;">
                            <input type="checkbox" id="opcaoAtivarUsuarios" checked>
                            <span>✅ Ativar usuários automaticamente</span>
                        </label>
                    </div>
                    
                    <div class="form-group" style="margin-bottom: 15px;">
                        <label style="display: flex; align-items: center; gap: 10px; cursor: pointer;">
                            <input type="checkbox" id="opcaoForcarTrocaSenha" checked>
                            <span>🔐 Forçar troca de senha no primeiro acesso</span>
                        </label>
                    </div>
                    
                    <div class="form-group">
                        <label style="display: flex; align-items: center; gap: 10px; cursor: pointer;">
                            <input type="checkbox" id="opcaoNotificarCadastro">
                            <span>📧 Enviar e-mail de boas-vindas</span>
                        </label>
                    </div>
                </div>

                <div style="background: #fef3c7; border-radius: 16px; padding: 15px; margin-bottom: 20px;">
                    <div style="display: flex; gap: 10px;">
                        <i class="fas fa-info-circle" style="color: #f59e0b;"></i>
                        <div style="font-size: 13px; color: #92400e;">
                            <strong>📋 Dados Gerados Automaticamente:</strong>
                            <ul style="margin: 5px 0 0 20px;">
                                <li>Email: <strong>CPF@iemasaoluiscentro.net</strong></li>
                                <li>Senha: <strong>123456</strong></li>
                                <li>Telefone: <strong>99999999999</strong></li>
                                <li>QR Code: <strong>Gerado automaticamente</strong></li>
                            </ul>
                        </div>
                    </div>
                </div>

                <div id="progressoUpload" style="display: none; margin-bottom: 20px;">
                    <div style="display: flex; justify-content: space-between; margin-bottom: 5px;">
                        <span><i class="fas fa-spinner fa-spin"></i> Processando...</span>
                        <span id="progressoPercentual">0%</span>
                    </div>
                    <div style="height: 8px; background: #e5e7eb; border-radius: 4px; overflow: hidden;">
                        <div id="progressoBarra" style="height: 100%; background: linear-gradient(90deg, #10b981, #059669); width: 0%; transition: width 0.3s;"></div>
                    </div>
                </div>

                <div style="display: flex; gap: 12px;">
                    <button onclick="admin.closeModal()" style="flex: 1; padding: 12px; background: #6b7280; color: white; border: none; border-radius: 12px; cursor: pointer; font-weight: 600;">
                        Cancelar
                    </button>
                    <button id="btnProcessarUpload" onclick="admin.processarUploadExcelAlunos()" style="flex: 1; padding: 12px; background: linear-gradient(135deg, #10b981, #059669); color: white; border: none; border-radius: 12px; cursor: pointer; font-weight: 600;" disabled>
                        <i class="fas fa-upload"></i> Cadastrar Alunos
                    </button>
                </div>
            </div>

            <style>
                .upload-usuarios-container {
                    max-height: 80vh;
                    overflow-y: auto;
                    padding: 5px;
                }
                #uploadArea.drag-over {
                    border-color: #10b981 !important;
                    background: #ecfdf5 !important;
                }
                .coluna-tag {
                    background: #e5e7eb;
                    padding: 4px 12px;
                    border-radius: 20px;
                    font-size: 12px;
                    display: inline-flex;
                    align-items: center;
                    gap: 5px;
                }
                .coluna-tag.detectada {
                    background: #10b981;
                    color: white;
                }
            </style>
        `;
        
        document.getElementById('modalTitle').innerHTML = '<i class="fas fa-upload"></i> Upload de Alunos';
        this.configurarModal({ hideSave: true });
        
        this.arquivoExcel = null;
        this.dadosExcel = null;
        this.openModal();
    },

    // ============ BAIXAR MODELO EXCEL ============
    baixarModeloExcelAlunos() {
        const dados = [
            {
                'Nome': 'MARIA DA SILVA',
                'CPF': '12345678901',
                'Turma': '101',
                'Curso': 'TÉCNICO EM INFORMÁTICA',
                'EIXO': 'INFORMAÇÃO E COMUNICAÇÃO'
            },
            {
                'Nome': 'JOAO PEREIRA',
                'CPF': '98765432109',
                'Turma': '102',
                'Curso': 'TÉCNICO EM EVENTOS',
                'EIXO': 'TURISMO, HOSPITALIDADE E LAZER'
            }
        ];
        
        const wsData = [
            ['Nome', 'CPF', 'Turma', 'Curso', 'EIXO'],
            ...dados.map(d => [d.Nome, d.CPF, d.Turma, d.Curso, d.EIXO])
        ];
        
        const wb = XLSX.utils.book_new();
        const ws = XLSX.utils.aoa_to_sheet(wsData);
        ws['!cols'] = [{wch:35}, {wch:15}, {wch:10}, {wch:35}, {wch:35}];
        XLSX.utils.book_append_sheet(wb, ws, 'Alunos');
        
        const instrucoesData = [
            ['INSTRUÇÕES PARA PREENCHIMENTO'],
            [''],
            ['Colunas Obrigatórias:'],
            ['Nome - Nome completo do aluno'],
            ['CPF - CPF do aluno (apenas números, 11 dígitos)'],
            ['Turma - Código da turma (ex: 101, 102)'],
            ['Curso - Nome do curso'],
            ['EIXO - Eixo tecnológico do curso'],
            [''],
            ['Dados Gerados Automaticamente:'],
            ['- Email: CPF@iemasaoluiscentro.net'],
            ['- Senha: 123456'],
            ['- Telefone: 99999999999'],
            ['- QR Code: Gerado e salvo no sistema']
        ];
        
        const wsInstrucoes = XLSX.utils.aoa_to_sheet(instrucoesData);
        wsInstrucoes['!cols'] = [{wch:60}];
        XLSX.utils.book_append_sheet(wb, wsInstrucoes, 'Instruções');
        
        XLSX.writeFile(wb, 'modelo_cadastro_alunos.xlsx');
        this.showToast('✅ Modelo baixado!', 'success');
    },

    // ============ ABRIR MODAL VINCULAR EMAILS POR TURMA ============
    abrirModalVincularEmailsPorTurma() {
        const modalBody = document.getElementById('modalBody');
        
        modalBody.innerHTML = `
            <div class="vincular-emails-container" style="max-width: 800px; margin: 0 auto;">
                <div style="text-align: center; margin-bottom: 25px;">
                    <div style="width: 70px; height: 70px; background: linear-gradient(135deg, #667eea, #764ba2); border-radius: 50%; display: flex; align-items: center; justify-content: center; margin: 0 auto;">
                        <i class="fas fa-envelope" style="font-size: 32px; color: white;"></i>
                    </div>
                    <h2 style="margin: 15px 0 5px;">Vincular Emails Institucionais</h2>
                    <p style="color: #6b7280;">Selecione uma turma e envie uma planilha com os emails dos alunos</p>
                    <p style="color: #10b981; font-size: 13px;"><i class="fas fa-magic"></i> O sistema lerá automaticamente as colunas: Member Name (Nome) e Member Email (Email)</p>
                </div>

                <!-- Seleção de Turma -->
                <div style="background: #f8fafc; border-radius: 16px; padding: 20px; margin-bottom: 20px;">
                    <label style="display: block; margin-bottom: 8px; font-weight: 600;">
                        <i class="fas fa-users"></i> Selecione a Turma
                    </label>
                    <div class="select-wrapper" style="position: relative;">
                        <select id="selectTurmaVincular" class="form-control" style="width: 100%; padding: 12px; border-radius: 10px; border: 2px solid #e5e7eb; background: white;" onchange="admin.carregarAlunosParaVincular()">
                            <option value="">-- Selecione uma turma --</option>
                        </select>
                        <i class="fas fa-chevron-down" style="position: absolute; right: 15px; top: 50%; transform: translateY(-50%); color: #9ca3af; pointer-events: none;"></i>
                    </div>
                </div>

                <!-- Lista de Alunos da Turma -->
                <div id="listaAlunosVincular" style="display: none; background: white; border-radius: 16px; border: 1px solid #e5e7eb; overflow: hidden; margin-bottom: 20px;">
                    <div style="background: #f8fafc; padding: 15px 20px; border-bottom: 1px solid #e5e7eb;">
                        <div style="display: flex; align-items: center; gap: 12px;">
                            <i class="fas fa-list" style="color: #667eea;"></i>
                            <h4 style="margin: 0; font-size: 16px; font-weight: 600;">Alunos da Turma</h4>
                            <span id="totalAlunosTurmaVincular" style="background: #e5e7eb; padding: 2px 10px; border-radius: 30px; font-size: 12px;">0 alunos</span>
                        </div>
                    </div>
                    <div id="alunosListContainerVincular" style="max-height: 200px; overflow-y: auto;">
                        <div style="text-align: center; padding: 40px; color: #9ca3af;">
                            <i class="fas fa-spinner fa-spin"></i> Selecione uma turma...
                        </div>
                    </div>
                </div>

                <!-- Download do Modelo -->
                <div style="background: #e6f7ff; border-radius: 16px; padding: 20px; margin-bottom: 20px;">
                    <div style="display: flex; align-items: center; gap: 15px; flex-wrap: wrap;">
                        <div style="width: 50px; height: 50px; background: #0d6efd; border-radius: 12px; display: flex; align-items: center; justify-content: center;">
                            <i class="fas fa-download" style="font-size: 24px; color: white;"></i>
                        </div>
                        <div style="flex: 1;">
                            <h4 style="margin: 0;">📥 Baixar Modelo de Emails</h4>
                            <p style="margin: 5px 0 0; font-size: 13px; color: #6b7280;">O modelo segue o padrão: Coluna A = Nome, Coluna B = Email</p>
                            <p style="margin: 5px 0 0; font-size: 12px; color: #667eea;">Formato: Member Name, Member Email, Member Role, Member Type</p>
                        </div>
                        <button class="btn-primary" onclick="admin.baixarModeloExcelEmailsPorTurma()" style="background: #0d6efd; padding: 10px 20px; white-space: nowrap;">
                            <i class="fas fa-download"></i> Baixar Modelo
                        </button>
                    </div>
                </div>

                <!-- Upload da Planilha de Emails -->
                <div style="background: #f8fafc; border-radius: 16px; padding: 20px; margin-bottom: 20px;">
                    <div id="uploadAreaEmails" 
                        style="border: 2px dashed #cbd5e0; border-radius: 16px; padding: 40px; text-align: center; cursor: pointer; transition: all 0.3s;"
                        onclick="document.getElementById('excelInputEmails').click()"
                        ondrop="admin.handleDropExcelEmails(event)"
                        ondragover="admin.handleDragOverExcelEmails(event)"
                        ondragleave="admin.handleDragLeaveExcelEmails(event)">
                        <i class="fas fa-cloud-upload-alt" style="font-size: 48px; color: #667eea; margin-bottom: 15px;"></i>
                        <h4 style="margin: 0 0 5px;">Arraste ou clique para enviar</h4>
                        <p style="margin: 0; color: #6b7280;">Arquivo Excel - O sistema lerá automaticamente as colunas A e B</p>
                        <p style="margin: 5px 0 0; font-size: 12px; color: #667eea;">Aceita arquivos com as colunas: Member Name, Member Email, Member Role, Member Type</p>
                    </div>
                    <input type="file" id="excelInputEmails" style="display: none;" accept=".xlsx,.xls" onchange="admin.handleFileSelectExcelEmails(event)">
                    
                    <div id="previewArquivoEmails" style="display: none; margin-top: 20px; padding: 15px; background: #e5e7eb; border-radius: 12px;">
                        <div style="display: flex; align-items: center; gap: 15px;">
                            <i class="fas fa-file-excel" style="font-size: 40px; color: #667eea;"></i>
                            <div style="flex: 1;">
                                <div><strong id="nomeArquivoExcelEmails">-</strong></div>
                                <div><small id="tamanhoArquivoExcelEmails">-</small></div>
                            </div>
                            <button onclick="admin.removerArquivoExcelEmails()" style="background: #fee2e2; border: none; width: 32px; height: 32px; border-radius: 50%; cursor: pointer; color: #dc2626;">
                                <i class="fas fa-times"></i>
                            </button>
                        </div>
                    </div>
                </div>

                <!-- Preview da Planilha -->
                <div id="previewPlanilhaEmails" style="display: none; background: #f8fafc; border-radius: 16px; padding: 20px; margin-bottom: 20px;">
                    <h4 style="margin: 0 0 15px;"><i class="fas fa-table"></i> Preview da Planilha</h4>
                    <div id="previewDadosEmails" style="max-height: 200px; overflow-y: auto; border: 1px solid #e5e7eb; border-radius: 8px; padding: 10px; background: white; font-size: 12px;"></div>
                </div>

                <!-- Informações -->
                <div style="background: #fef3c7; border-radius: 16px; padding: 15px; margin-bottom: 20px;">
                    <div style="display: flex; gap: 10px;">
                        <i class="fas fa-info-circle" style="color: #f59e0b;"></i>
                        <div style="font-size: 13px; color: #92400e;">
                            <strong>📋 Como funciona:</strong>
                            <ul style="margin: 5px 0 0 20px;">
                                <li>Selecione uma turma para ver a lista de alunos</li>
                                <li>Envie uma planilha Excel (formato: Member Name, Member Email)</li>
                                <li>O sistema vai encontrar cada aluno pelo nome na turma selecionada</li>
                                <li>O email institucional será vinculado ao aluno encontrado</li>
                                <li>Alunos não encontrados serão reportados no relatório</li>
                            </ul>
                        </div>
                    </div>
                </div>

                <div id="progressoVincular" style="display: none; margin-bottom: 20px;">
                    <div style="display: flex; justify-content: space-between; margin-bottom: 5px;">
                        <span><i class="fas fa-spinner fa-spin"></i> Processando...</span>
                        <span id="progressoPercentualVincular">0%</span>
                    </div>
                    <div style="height: 8px; background: #e5e7eb; border-radius: 4px; overflow: hidden;">
                        <div id="progressoBarraVincular" style="height: 100%; background: linear-gradient(90deg, #667eea, #764ba2); width: 0%; transition: width 0.3s;"></div>
                    </div>
                </div>

                <div style="display: flex; gap: 12px;">
                    <button onclick="admin.abrirModalUploadUsuarios()" style="flex: 1; padding: 12px; background: #6b7280; color: white; border: none; border-radius: 12px; cursor: pointer; font-weight: 600;">
                        Voltar
                    </button>
                    <button id="btnVincularEmails" onclick="admin.processarVincularEmailsPorTurma()" style="flex: 1; padding: 12px; background: linear-gradient(135deg, #667eea, #764ba2); color: white; border: none; border-radius: 12px; cursor: pointer; font-weight: 600;" disabled>
                        <i class="fas fa-link"></i> Vincular Emails
                    </button>
                </div>
            </div>

            <style>
                .vincular-emails-container {
                    max-height: 80vh;
                    overflow-y: auto;
                    padding: 5px;
                }
                #uploadAreaEmails.drag-over {
                    border-color: #667eea !important;
                    background: #eff6ff !important;
                }
                .aluno-item-vincular {
                    display: flex;
                    align-items: center;
                    padding: 10px 15px;
                    border-bottom: 1px solid #e5e7eb;
                }
                .aluno-avatar-vincular {
                    width: 32px;
                    height: 32px;
                    border-radius: 50%;
                    background: linear-gradient(135deg, #667eea, #764ba2);
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    color: white;
                    font-weight: bold;
                    font-size: 12px;
                    margin-right: 12px;
                }
                .aluno-info-vincular {
                    flex: 1;
                }
                .aluno-nome-vincular {
                    font-weight: 600;
                    font-size: 13px;
                }
                .aluno-email-vincular {
                    font-size: 11px;
                    color: #6b7280;
                }
            </style>
        `;
        
        document.getElementById('modalTitle').innerHTML = '<i class="fas fa-envelope"></i> Vincular Emails por Turma';
        this.configurarModal({ hideSave: true });
        
        this.arquivoExcelEmails = null;
        this.dadosExcelEmails = null;
        this.alunosDaTurmaParaVincular = [];
        
        // Carregar turmas para o select
        this.carregarTurmasParaVincular();
        
        this.openModal();
    },

    // ============ CARREGAR TURMAS PARA VINCULAR ============
    async carregarTurmasParaVincular() {
        try {
            const token = localStorage.getItem('auth_token');
            
            const response = await fetch('/api/admin/usuarios?role=aluno&limit=2000&leve=1', {
                headers: { 'Authorization': `Bearer ${token}` }
            });
            
            const data = await response.json();
            
            if (data.success && data.usuarios) {
                const turmasSet = new Set();
                data.usuarios.forEach(aluno => {
                    if (aluno.turma && aluno.turma.trim() !== '') {
                        turmasSet.add(aluno.turma);
                    }
                });
                
                const turmas = Array.from(turmasSet).sort();
                
                const select = document.getElementById('selectTurmaVincular');
                if (select) {
                    let options = '<option value="">-- Selecione uma turma --</option>';
                    turmas.forEach(turma => {
                        options += `<option value="${turma}">${turma}</option>`;
                    });
                    select.innerHTML = options;
                }
            }
            
        } catch (error) {
            console.error('❌ Erro ao carregar turmas:', error);
            this.showToast('❌ Erro ao carregar turmas', 'error');
        }
    },

    // ============ CARREGAR ALUNOS PARA VINCULAR ============
    async carregarAlunosParaVincular() {
        const turma = document.getElementById('selectTurmaVincular')?.value;
        
        if (!turma) {
            document.getElementById('listaAlunosVincular').style.display = 'none';
            this.alunosDaTurmaParaVincular = [];
            return;
        }
        
        try {
            const token = localStorage.getItem('auth_token');
            
            const response = await fetch('/api/admin/usuarios?role=aluno&limit=2000&leve=1', {
                headers: { 'Authorization': `Bearer ${token}` }
            });
            
            const data = await response.json();
            
            if (data.success && data.usuarios) {
                this.alunosDaTurmaParaVincular = data.usuarios.filter(aluno => aluno.turma === turma);
                
                const container = document.getElementById('alunosListContainerVincular');
                const totalSpan = document.getElementById('totalAlunosTurmaVincular');
                
                if (totalSpan) {
                    totalSpan.textContent = `${this.alunosDaTurmaParaVincular.length} alunos`;
                }
                
                if (container) {
                    if (this.alunosDaTurmaParaVincular.length === 0) {
                        container.innerHTML = `
                            <div style="text-align: center; padding: 40px; color: #9ca3af;">
                                <i class="fas fa-users-slash"></i>
                                <p>Nenhum aluno encontrado nesta turma</p>
                            </div>
                        `;
                    } else {
                        let html = '';
                        this.alunosDaTurmaParaVincular.forEach(aluno => {
                            const iniciais = (aluno.nome || 'A').split(' ').map(n => n[0]).join('').substring(0, 2).toUpperCase();
                            html += `
                                <div class="aluno-item-vincular">
                                    <div class="aluno-avatar-vincular">${iniciais}</div>
                                    <div class="aluno-info-vincular">
                                        <div class="aluno-nome-vincular">${window.escHtml(aluno.nome)}</div>
                                        <div class="aluno-email-vincular">
                                            <i class="fas fa-envelope"></i> ${aluno.email || 'Sem email'}
                                        </div>
                                    </div>
                                </div>
                            `;
                        });
                        container.innerHTML = html;
                    }
                }
                
                document.getElementById('listaAlunosVincular').style.display = 'block';
            }
            
        } catch (error) {
            console.error('❌ Erro ao carregar alunos:', error);
            this.showToast('❌ Erro ao carregar alunos', 'error');
        }
    },

    // ============ BAIXAR MODELO EXCEL DE EMAILS POR TURMA ============
    baixarModeloExcelEmailsPorTurma() {
        const turma = document.getElementById('selectTurmaVincular')?.value;
        
        if (!turma || this.alunosDaTurmaParaVincular.length === 0) {
            this.showToast('❌ Selecione uma turma com alunos primeiro', 'error');
            return;
        }
        
        const dados = [
            ['Member Name', 'Member Email', 'Member Role', 'Member Type'],
            ...this.alunosDaTurmaParaVincular.map(aluno => [aluno.nome, '', 'MEMBER', 'USER'])
        ];
        
        const wb = XLSX.utils.book_new();
        const ws = XLSX.utils.aoa_to_sheet(dados);
        ws['!cols'] = [{wch:40}, {wch:45}, {wch:12}, {wch:10}];
        XLSX.utils.book_append_sheet(wb, ws, 'Members');
        
        const instrucoesData = [
            ['INSTRUÇÕES PARA VINCULAR EMAILS'],
            [''],
            ['Colunas:'],
            ['Member Name - Nome do aluno (NÃO ALTERAR)'],
            ['Member Email - Preencha com o email institucional do aluno'],
            ['Member Role - Mantenha como MEMBER'],
            ['Member Type - Mantenha como USER'],
            [''],
            ['O sistema irá vincular cada email ao aluno correspondente pelo nome.'],
            [''],
            ['Turma selecionada:', turma],
            [`Total de alunos: ${this.alunosDaTurmaParaVincular.length}`]
        ];
        
        const wsInstrucoes = XLSX.utils.aoa_to_sheet(instrucoesData);
        wsInstrucoes['!cols'] = [{wch:60}];
        XLSX.utils.book_append_sheet(wb, wsInstrucoes, 'Instruções');
        
        XLSX.writeFile(wb, `modelo_emails_${turma.replace(/\s/g, '_')}.xlsx`);
        this.showToast('✅ Modelo baixado!', 'success');
    },

    // ============ HANDLE FILE SELECT EMAILS ============
    async handleFileSelectExcelEmails(event) {
        const files = event.target.files;
        if (files.length > 0) {
            await this.processarArquivoExcelEmails(files[0]);
        }
    },

    // ============ HANDLE DROP EMAILS ============
    async handleDropExcelEmails(event) {
        event.preventDefault();
        const area = event.currentTarget;
        area.classList.remove('drag-over');
        
        const files = event.dataTransfer.files;
        if (files.length > 0) {
            await this.processarArquivoExcelEmails(files[0]);
        }
    },

    handleDragOverExcelEmails(event) {
        event.preventDefault();
        event.currentTarget.classList.add('drag-over');
    },

    handleDragLeaveExcelEmails(event) {
        event.preventDefault();
        event.currentTarget.classList.remove('drag-over');
    },

    // ============ PROCESSAR ARQUIVO EXCEL EMAILS ============
    async processarArquivoExcelEmails(file) {
        const extensoes = ['xlsx', 'xls'];
        const ext = file.name.split('.').pop().toLowerCase();
        
        if (!extensoes.includes(ext)) {
            this.showToast('❌ Tipo de arquivo não suportado. Use .xlsx ou .xls', 'error');
            return;
        }
        
        if (file.size > 10 * 1024 * 1024) {
            this.showToast('❌ Arquivo muito grande. Máximo 10MB.', 'error');
            return;
        }
        
        this.arquivoExcelEmails = file;
        
        if (typeof XLSX === 'undefined') {
            this.showToast('🔄 Carregando biblioteca...', 'info');
            await this.carregarBibliotecaXLSX();
        }
        
        try {
            const data = await file.arrayBuffer();
            const workbook = XLSX.read(data);
            const primeiraSheet = workbook.Sheets[workbook.SheetNames[0]];
            const jsonData = XLSX.utils.sheet_to_json(primeiraSheet);
            
            // Mapear os dados para extrair Nome e Email
            this.dadosExcelEmails = jsonData.map(row => ({
                nome: row['Member Name'] || row['Nome'] || row['name'] || Object.values(row)[0] || '',
                email: row['Member Email'] || row['Email'] || row['email'] || Object.values(row)[1] || ''
            })).filter(item => item.nome && item.email);
            
            document.getElementById('previewArquivoEmails').style.display = 'block';
            document.getElementById('nomeArquivoExcelEmails').textContent = file.name;
            document.getElementById('tamanhoArquivoExcelEmails').textContent = `${(file.size / 1024).toFixed(2)} KB`;
            
            this.mostrarPreviewDadosEmails(this.dadosExcelEmails);
            document.getElementById('previewPlanilhaEmails').style.display = 'block';
            
            const btnVincular = document.getElementById('btnVincularEmails');
            if (btnVincular) btnVincular.disabled = false;
            
            this.showToast(`✅ Arquivo carregado! ${this.dadosExcelEmails.length} registros encontrados.`, 'success');
            
        } catch (error) {
            console.error('❌ Erro ao ler arquivo:', error);
            this.showToast('❌ Erro ao ler arquivo: ' + error.message, 'error');
        }
    },

    // ============ MOSTRAR PREVIEW DADOS EMAILS ============
    mostrarPreviewDadosEmails(dados) {
        const container = document.getElementById('previewDadosEmails');
        if (!container || !dados || dados.length === 0) return;
        
        const qtdPreview = Math.min(5, dados.length);
        const previewData = dados.slice(0, qtdPreview);
        
        let html = '<table style="width: 100%; border-collapse: collapse;">';
        html += '<thead><tr style="background: #f1f5f9;">';
        html += '<th style="padding: 8px; text-align: left;">Nome do Aluno</th>';
        html += '<th style="padding: 8px; text-align: left;">Email Institucional</th>';
        html += '<tr></thead><tbody>';
        
        previewData.forEach(item => {
            html += '<tr>';
            html += `<td style="padding: 6px; border-bottom: 1px solid #f0f0f0;">${window.escHtml(item.nome)}</td>`;
            html += `<td style="padding: 6px; border-bottom: 1px solid #f0f0f0;">${item.email}</td>`;
            html += '</tr>';
        });
        
        html += '</tbody></table>';
        
        if (dados.length > 5) {
            html += `<p style="margin-top: 8px; font-size: 11px; color: #6b7280; text-align: center;">+ ${dados.length - 5} registros...</p>`;
        }
        
        container.innerHTML = html;
    },

    // ============ PROCESSAR VINCULAR EMAILS POR TURMA ============
    async processarVincularEmailsPorTurma() {
        const turma = document.getElementById('selectTurmaVincular')?.value;
        
        if (!turma) {
            this.showToast('❌ Selecione uma turma', 'error');
            return;
        }
        
        if (!this.dadosExcelEmails || this.dadosExcelEmails.length === 0) {
            this.showToast('❌ Nenhum arquivo de emails carregado', 'error');
            return;
        }
        
        if (this.alunosDaTurmaParaVincular.length === 0) {
            this.showToast('❌ Nenhum aluno encontrado na turma selecionada', 'error');
            return;
        }
        
        const progressoDiv = document.getElementById('progressoVincular');
        const progressoBarra = document.getElementById('progressoBarraVincular');
        const progressoPercentual = document.getElementById('progressoPercentualVincular');
        
        progressoDiv.style.display = 'block';
        progressoBarra.style.width = '5%';
        progressoPercentual.textContent = '5%';
        
        try {
            // Criar um mapa de alunos por nome (normalizado para comparação)
            const alunosMap = new Map();
            this.alunosDaTurmaParaVincular.forEach(aluno => {
                const nomeNormalizado = this.normalizarNome(aluno.nome);
                alunosMap.set(nomeNormalizado, aluno);
            });
            
            const resultados = [];
            let sucessos = 0;
            let naoEncontrados = 0;
            let erros = 0;
            
            for (let i = 0; i < this.dadosExcelEmails.length; i++) {
                const item = this.dadosExcelEmails[i];
                const resultado = await this.vincularEmailPorNome(item, alunosMap, i + 1);
                resultados.push(resultado);
                
                if (resultado.success) sucessos++;
                else if (resultado.naoEncontrado) naoEncontrados++;
                else erros++;
                
                const percentual = 5 + ((i + 1) / this.dadosExcelEmails.length) * 90;
                progressoBarra.style.width = `${percentual}%`;
                progressoPercentual.textContent = `${i + 1} de ${this.dadosExcelEmails.length} (${Math.round(percentual)}%)`;
            }
            
            progressoBarra.style.width = '100%';
            progressoPercentual.textContent = '100%';
            
            this.mostrarResultadoVincularEmailsPorTurma(sucessos, naoEncontrados, erros, resultados, turma);
            
            if (sucessos > 0) {
                await this.loadUsuarios();
                await this.carregarDadosReais();
                await this.carregarAlunosParaVincular();
            }
            
        } catch (error) {
            console.error('❌ Erro:', error);
            this.showToast('❌ Erro ao processar: ' + error.message, 'error');
            progressoDiv.style.display = 'none';
        }
    },

    // ============ NORMALIZAR NOME PARA COMPARAÇÃO ============
    normalizarNome(nome) {
        return nome
            .toLowerCase()
            .normalize('NFD')
            .replace(/[\u0300-\u036f]/g, '')
            .replace(/[^\w\s]/g, '')
            .trim();
    },

    // ============ VINCULAR EMAIL POR NOME ============
    async vincularEmailPorNome(item, alunosMap, linhaNumero) {
        try {
            const nomePlanilha = item.nome;
            const emailPlanilha = item.email;
            
            if (!nomePlanilha) {
                return { success: false, linha: linhaNumero, erro: 'Nome vazio na planilha' };
            }
            
            if (!emailPlanilha) {
                return { success: false, linha: linhaNumero, erro: 'Email vazio na planilha', nome: nomePlanilha };
            }
            
            if (!this.validarEmail(emailPlanilha)) {
                return { success: false, linha: linhaNumero, erro: `Email inválido: ${emailPlanilha}`, nome: nomePlanilha };
            }
            
            const nomeNormalizadoPlanilha = this.normalizarNome(nomePlanilha);
            
            let alunoEncontrado = null;
            
            for (const [chave, aluno] of alunosMap.entries()) {
                if (chave === nomeNormalizadoPlanilha || 
                    chave.includes(nomeNormalizadoPlanilha) || 
                    nomeNormalizadoPlanilha.includes(chave)) {
                    alunoEncontrado = aluno;
                    break;
                }
            }
            
            if (!alunoEncontrado) {
                return { 
                    success: false, 
                    linha: linhaNumero, 
                    naoEncontrado: true, 
                    erro: `Aluno não encontrado na turma: ${nomePlanilha}`,
                    nome: nomePlanilha 
                };
            }
            
            const token = localStorage.getItem('auth_token');
            const response = await fetch(`/api/admin/usuarios/${alunoEncontrado._id}`, {
                method: 'PUT',
                headers: {
                    'Authorization': `Bearer ${token}`,
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({
                    email: emailPlanilha
                })
            });
            
            const data = await response.json();
            
            if (!data.success) {
                throw new Error(data.error || 'Erro ao atualizar email');
            }
            
            return {
                success: true,
                linha: linhaNumero,
                nome: alunoEncontrado.nome,
                email: emailPlanilha,
                mensagem: 'Email vinculado com sucesso!'
            };
            
        } catch (error) {
            console.error('❌ Erro ao vincular email:', error);
            return {
                success: false,
                linha: linhaNumero,
                erro: error.message,
                nome: item.nome || '-'
            };
        }
    },

    // ============ MOSTRAR RESULTADO VINCULAR EMAILS POR TURMA ============
    mostrarResultadoVincularEmailsPorTurma(sucessos, naoEncontrados, erros, resultados, turma) {
        const modalBody = document.getElementById('modalBody');
        
        let sucessosHtml = '';
        if (sucessos > 0) {
            const sucessosLista = resultados.filter(r => r.success === true);
            sucessosHtml = `
                <div style="margin-top: 20px;">
                    <div style="background: #d1fae5; border-radius: 12px; padding: 15px;">
                        <h4 style="margin: 0 0 10px; color: #065f46;"><i class="fas fa-check-circle"></i> Emails Vinculados (${sucessos})</h4>
                        <div style="max-height: 150px; overflow-y: auto; font-size: 13px;">
                            ${sucessosLista.map(s => `
                                <div style="padding: 6px; border-bottom: 1px solid #a7f3d0;">
                                    <strong>${window.escHtml(s.nome)}</strong> → ${s.email}
                                </div>
                            `).join('')}
                        </div>
                    </div>
                </div>
            `;
        }
        
        let naoEncontradosHtml = '';
        if (naoEncontrados > 0) {
            const naoEncontradosLista = resultados.filter(r => r.naoEncontrado === true);
            naoEncontradosHtml = `
                <div style="margin-top: 20px;">
                    <div style="background: #fef3c7; border-radius: 12px; padding: 15px;">
                        <h4 style="margin: 0 0 10px; color: #92400e;"><i class="fas fa-exclamation-triangle"></i> Alunos não encontrados (${naoEncontrados})</h4>
                        <div style="max-height: 150px; overflow-y: auto; font-size: 13px;">
                            ${naoEncontradosLista.map(e => `
                                <div style="padding: 6px; border-bottom: 1px solid #fde68a;">
                                    <strong>Linha ${e.linha}:</strong> ${window.escHtml(e.nome)} - ${e.erro}
                                </div>
                            `).join('')}
                        </div>
                    </div>
                </div>
            `;
        }
        
        let errosHtml = '';
        if (erros > 0) {
            const errosLista = resultados.filter(r => !r.success && !r.naoEncontrado);
            errosHtml = `
                <div style="margin-top: 20px;">
                    <div style="background: #fee2e2; border-radius: 12px; padding: 15px;">
                        <h4 style="margin: 0 0 10px; color: #dc2626;"><i class="fas fa-exclamation-circle"></i> Erros (${erros})</h4>
                        <div style="max-height: 150px; overflow-y: auto; font-size: 13px;">
                            ${errosLista.map(e => `
                                <div style="padding: 6px; border-bottom: 1px solid #fecaca;">
                                    <strong>Linha ${e.linha}:</strong> ${window.escHtml(e.nome || '-')} - ${e.erro}
                                </div>
                            `).join('')}
                        </div>
                    </div>
                </div>
            `;
        }
        
        modalBody.innerHTML = `
            <div style="padding: 20px; text-align: center;">
                <div style="width: 80px; height: 80px; background: ${sucessos > 0 ? '#10b981' : '#6b7280'}; border-radius: 50%; display: flex; align-items: center; justify-content: center; margin: 0 auto 20px;">
                    <i class="fas ${sucessos > 0 ? 'fa-check' : 'fa-info'}" style="font-size: 40px; color: white;"></i>
                </div>
                
                <h2 style="margin: 0 0 10px;">Processamento Concluído!</h2>
                <p style="color: #6b7280;">Turma: <strong>${turma}</strong></p>
                
                <div style="display: grid; grid-template-columns: repeat(3, 1fr); gap: 15px; margin: 20px 0;">
                    <div style="background: #d1fae5; border-radius: 12px; padding: 15px;">
                        <div style="font-size: 32px; font-weight: bold; color: #065f46;">${sucessos}</div>
                        <div style="color: #065f46;">Emails vinculados</div>
                    </div>
                    <div style="background: #fef3c7; border-radius: 12px; padding: 15px;">
                        <div style="font-size: 32px; font-weight: bold; color: #92400e;">${naoEncontrados}</div>
                        <div style="color: #92400e;">Não encontrados</div>
                    </div>
                    <div style="background: #fee2e2; border-radius: 12px; padding: 15px;">
                        <div style="font-size: 32px; font-weight: bold; color: #991b1b;">${erros}</div>
                        <div style="color: #991b1b;">Erros</div>
                    </div>
                </div>
                
                ${sucessosHtml}
                ${naoEncontradosHtml}
                ${errosHtml}
                
                <div style="margin-top: 20px; display: flex; gap: 10px;">
                    <button onclick="admin.abrirModalVincularEmailsPorTurma()" style="flex: 1; padding: 12px; background: #6b7280; color: white; border: none; border-radius: 12px; cursor: pointer; font-weight: 600;">
                        Voltar
                    </button>
                    ${(erros > 0 || naoEncontrados > 0) ? `
                        <button onclick="admin.baixarRelatorioVincularEmailsPorTurma(${JSON.stringify(resultados).replace(/"/g, '&quot;')}, '${turma}')" style="flex: 1; padding: 12px; background: #dc2626; color: white; border: none; border-radius: 12px; cursor: pointer; font-weight: 600;">
                            <i class="fas fa-download"></i> Baixar Relatório
                        </button>
                    ` : ''}
                </div>
            </div>
        `;
        
        document.getElementById('modalTitle').innerHTML = '<i class="fas fa-chart-bar"></i> Resultado da Vinculação';
        this.openModal();
    },

    // ============ BAIXAR RELATÓRIO VINCULAR EMAILS POR TURMA ============
    baixarRelatorioVincularEmailsPorTurma(resultados, turma) {
        if (!resultados || resultados.length === 0) return;
        
        const wsData = [['Linha', 'Nome na Planilha', 'Email Vinculado', 'Status', 'Mensagem']];
        
        resultados.forEach(r => {
            let status = '';
            let mensagem = '';
            
            if (r.success) {
                status = '✅ VINCULADO';
                mensagem = r.mensagem;
            } else if (r.naoEncontrado) {
                status = '⚠️ NÃO ENCONTRADO';
                mensagem = r.erro;
            } else {
                status = '❌ ERRO';
                mensagem = r.erro;
            }
            
            wsData.push([
                r.linha, 
                r.nome || '-', 
                r.email || '-', 
                status, 
                mensagem
            ]);
        });
        
        const wb = XLSX.utils.book_new();
        const ws = XLSX.utils.aoa_to_sheet(wsData);
        ws['!cols'] = [{wch:8}, {wch:40}, {wch:40}, {wch:18}, {wch:50}];
        XLSX.utils.book_append_sheet(wb, ws, 'Relatório');
        
        XLSX.writeFile(wb, `relatorio_vincular_emails_${turma.replace(/\s/g, '_')}_${new Date().toISOString().slice(0,19).replace(/:/g, '-')}.xlsx`);
        this.showToast('📥 Relatório baixado!', 'success');
    },

    // ============ REMOVER ARQUIVO EMAILS ============
    removerArquivoExcelEmails() {
        this.arquivoExcelEmails = null;
        this.dadosExcelEmails = null;
        document.getElementById('previewArquivoEmails').style.display = 'none';
        document.getElementById('previewPlanilhaEmails').style.display = 'none';
        document.getElementById('excelInputEmails').value = '';
        
        const btnVincular = document.getElementById('btnVincularEmails');
        if (btnVincular) {
            btnVincular.disabled = true;
        }
    },

    // ============ HANDLE FILE SELECT ============
    async handleFileSelectExcel(event) {
        const files = event.target.files;
        if (files.length > 0) {
            await this.processarArquivoExcelAlunos(files[0]);
        }
    },

    // ============ HANDLE DROP ============
    async handleDropExcel(event) {
        event.preventDefault();
        const area = event.currentTarget;
        area.classList.remove('drag-over');
        
        const files = event.dataTransfer.files;
        if (files.length > 0) {
            await this.processarArquivoExcelAlunos(files[0]);
        }
    },

    handleDragOverExcel(event) {
        event.preventDefault();
        event.currentTarget.classList.add('drag-over');
    },

    handleDragLeaveExcel(event) {
        event.preventDefault();
        event.currentTarget.classList.remove('drag-over');
    },

    // ============ PROCESSAR ARQUIVO EXCEL ============
    async processarArquivoExcelAlunos(file) {
        const extensoes = ['xlsx', 'xls'];
        const ext = file.name.split('.').pop().toLowerCase();
        
        if (!extensoes.includes(ext)) {
            this.showToast('❌ Tipo de arquivo não suportado. Use .xlsx ou .xls', 'error');
            return;
        }
        
        if (file.size > 10 * 1024 * 1024) {
            this.showToast('❌ Arquivo muito grande. Máximo 10MB.', 'error');
            return;
        }
        
        this.arquivoExcel = file;
        
        if (typeof XLSX === 'undefined') {
            this.showToast('🔄 Carregando biblioteca...', 'info');
            await this.carregarBibliotecaXLSX();
        }
        
        try {
            const data = await file.arrayBuffer();
            const workbook = XLSX.read(data);
            const primeiraSheet = workbook.Sheets[workbook.SheetNames[0]];
            const jsonData = XLSX.utils.sheet_to_json(primeiraSheet);
            
            this.dadosExcel = jsonData;
            
            document.getElementById('previewArquivo').style.display = 'block';
            document.getElementById('nomeArquivoExcel').textContent = file.name;
            document.getElementById('tamanhoArquivoExcel').textContent = `${(file.size / 1024).toFixed(2)} KB`;
            
            this.detectarColunasAlunos(jsonData);
            this.mostrarPreviewDadosAlunos(jsonData);
            document.getElementById('previewPlanilha').style.display = 'block';
            
            const btnProcessar = document.getElementById('btnProcessarUpload');
            if (btnProcessar) btnProcessar.disabled = false;
            
            this.showToast(`✅ Arquivo carregado! ${jsonData.length} alunos encontrados.`, 'success');
            
        } catch (error) {
            console.error('❌ Erro ao ler arquivo:', error);
            this.showToast('❌ Erro ao ler arquivo: ' + error.message, 'error');
        }
    },

    // ============ DETECTAR COLUNAS ============
    detectarColunasAlunos(jsonData) {
        if (!jsonData || jsonData.length === 0) return;
        
        const colunas = Object.keys(jsonData[0]);
        
        const mapeamento = {
            nome: ['nome', 'Nome', 'NOME', 'name', 'NAME', 'aluno', 'Aluno'],
            cpf: ['cpf', 'CPF', 'Cpf', 'cpf_aluno', 'CPF_ALUNO'],
            turma: ['turma', 'Turma', 'TURMA', 'class', 'sala', 'Sala'],
            curso: ['curso', 'Curso', 'CURSO', 'course', 'disciplina'],
            eixo: ['eixo', 'EIXO', 'Eixo', 'area', 'Area', 'AREA']
        };
        
        const colunasDetectadas = {};
        
        for (const [campo, possibilidades] of Object.entries(mapeamento)) {
            for (const coluna of colunas) {
                const colunaLower = coluna.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
                if (possibilidades.some(p => p.toLowerCase() === colunaLower || colunaLower.includes(p.toLowerCase()))) {
                    colunasDetectadas[campo] = coluna;
                    break;
                }
            }
        }
        
        this.colunasDetectadas = colunasDetectadas;
        
        const container = document.getElementById('colunasDetectadas');
        const countSpan = document.getElementById('colunasDetectadasCount');
        
        if (container) {
            let html = '';
            let detectadas = 0;
            
            for (const [campo, coluna] of Object.entries(colunasDetectadas)) {
                detectadas++;
                const nomeCampo = this.getNomeCampoAluno(campo);
                html += `<span class="coluna-tag detectada"><i class="fas fa-check"></i> ${coluna} → ${nomeCampo}</span>`;
            }
            
            for (const coluna of colunas) {
                const foiDetectada = Object.values(colunasDetectadas).includes(coluna);
                if (!foiDetectada) {
                    html += `<span class="coluna-tag"><i class="fas fa-question"></i> ${coluna} (não identificada)</span>`;
                }
            }
            
            container.innerHTML = html;
            if (countSpan) countSpan.textContent = detectadas;
        }
    },

    // ============ MOSTRAR PREVIEW ============
    mostrarPreviewDadosAlunos(jsonData) {
        const container = document.getElementById('previewDados');
        if (!container || !jsonData || jsonData.length === 0) return;
        
        const qtdPreview = Math.min(5, jsonData.length);
        const previewData = jsonData.slice(0, qtdPreview);
        
        let html = '<table style="width: 100%; border-collapse: collapse;">';
        html += '<thead><tr style="background: #f1f5f9;">';
        const colunas = Object.keys(jsonData[0]);
        colunas.forEach(col => {
            html += `<th style="padding: 8px; text-align: left; font-size: 11px; border-bottom: 1px solid #e5e7eb;">${col}</th>`;
        });
        html += '</tr></thead><tbody>';
        
        previewData.forEach(linha => {
            html += '<tr>';
            colunas.forEach(col => {
                let valor = linha[col] || '';
                if (valor.length > 30) valor = valor.substring(0, 27) + '...';
                html += `<td style="padding: 6px; font-size: 11px; border-bottom: 1px solid #f0f0f0;">${valor}</td>`;
            });
            html += '</tr>';
        });
        
        html += '</tbody></table>';
        
        if (jsonData.length > 5) {
            html += `<p style="margin-top: 8px; font-size: 11px; color: #6b7280; text-align: center;">+ ${jsonData.length - 5} registros...</p>`;
        }
        
        container.innerHTML = html;
    },

    // ============ VERIFICAR SE ALUNO JÁ EXISTE ============
    async verificarAlunoExistente(cpf) {
        try {
            const token = localStorage.getItem('auth_token');
            
            const response = await fetch(`/api/admin/usuarios?search=${cpf}&role=aluno&limit=5`, {
                headers: { 'Authorization': `Bearer ${token}` }
            });
            const data = await response.json();
            
            if (data.success && data.usuarios) {
                const encontrado = data.usuarios.find(u => u.cpf === cpf);
                if (encontrado) {
                    return { existe: true, motivo: `CPF ${cpf} já cadastrado`, usuario: encontrado };
                }
            }
            
            return { existe: false };
            
        } catch (error) {
            console.error('❌ Erro ao verificar existência:', error);
            return { existe: false };
        }
    },

    // ============ GERAR QR CODE PARA O ALUNO ============
    async gerarQRCodeAluno(usuarioId, usuarioNome) {
        try {
            const token = localStorage.getItem('auth_token');
            
            const IS_LOCALHOST = window.location.hostname === 'localhost' || 
                                window.location.hostname === '127.0.0.1';
            const BASE_URL = IS_LOCALHOST ? 'http://localhost:3000' : window.location.origin;
            
            const usuarioUrl = `${BASE_URL}/corrigir-prova.html?aluno=${usuarioId}`;
            
            const response = await fetch(`/api/qrcode/gerar`, {
                method: 'POST',
                headers: {
                    'Authorization': `Bearer ${token}`,
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({
                    url: usuarioUrl,
                    userId: usuarioId,
                    saveToUser: true
                })
            });
            
            const data = await response.json();
            
            if (data.success) {
                console.log(`✅ QR Code gerado para ${usuarioNome}`);
                return { success: true, qrCode: data.qrCode };
            } else {
                console.warn(`⚠️ Erro ao gerar QR Code para ${usuarioNome}:`, data.error);
                return { success: false, error: data.error };
            }
            
        } catch (error) {
            console.error(`❌ Erro ao gerar QR Code para ${usuarioNome}:`, error);
            return { success: false, error: error.message };
        }
    },

    // ============ PROCESSAR UPLOAD ============
    async processarUploadExcelAlunos() {
        if (!this.dadosExcel || this.dadosExcel.length === 0) {
            this.showToast('❌ Nenhum dado para processar', 'error');
            return;
        }
        
        if (typeof XLSX === 'undefined') {
            this.showToast('🔄 Carregando biblioteca...', 'info');
            await this.carregarBibliotecaXLSX();
        }
        
        const opcoes = {
            ativarUsuarios: document.getElementById('opcaoAtivarUsuarios')?.checked || false,
            forcarTrocaSenha: document.getElementById('opcaoForcarTrocaSenha')?.checked || false,
            notificarCadastro: document.getElementById('opcaoNotificarCadastro')?.checked || false
        };
        
        const progressoDiv = document.getElementById('progressoUpload');
        const progressoBarra = document.getElementById('progressoBarra');
        const progressoPercentual = document.getElementById('progressoPercentual');
        
        progressoDiv.style.display = 'block';
        progressoBarra.style.width = '5%';
        progressoPercentual.textContent = '5%';
        
        try {
            const resultados = [];
            let sucessos = 0;
            let jaExistentes = 0;
            let erros = 0;
            
            for (let i = 0; i < this.dadosExcel.length; i++) {
                const linha = this.dadosExcel[i];
                const resultado = await this.cadastrarAlunoDaPlanilha(linha, opcoes, i + 1);
                resultados.push(resultado);
                
                if (resultado.success) sucessos++;
                else if (resultado.jaExiste) jaExistentes++;
                else erros++;
                
                const percentual = 5 + ((i + 1) / this.dadosExcel.length) * 90;
                progressoBarra.style.width = `${percentual}%`;
                progressoPercentual.textContent = `${i + 1} de ${this.dadosExcel.length} (${Math.round(percentual)}%)`;
            }
            
            progressoBarra.style.width = '100%';
            progressoPercentual.textContent = '100%';
            
            this.mostrarResultadoUploadAlunos(sucessos, jaExistentes, erros, resultados);
            
            if (sucessos > 0) {
                this.invalidarCacheTurmasFiltro();
                await this.loadUsuarios();
                await this.carregarDadosReais();
            }
            
        } catch (error) {
            console.error('❌ Erro:', error);
            this.showToast('❌ Erro ao processar: ' + error.message, 'error');
            progressoDiv.style.display = 'none';
        }
    },

    // ============ CADASTRAR ALUNO DA PLANILHA ============
    async cadastrarAlunoDaPlanilha(linha, opcoes, linhaNumero) {
        try {
            const getValor = (campo) => {
                const coluna = this.colunasDetectadas?.[campo];
                if (!coluna) return null;
                let valor = linha[coluna];
                if (typeof valor === 'string') valor = valor.trim();
                if (valor === '' || valor === undefined) return null;
                return valor;
            };
            
            const nome = getValor('nome');
            let cpf = getValor('cpf');
            const turma = getValor('turma');
            const curso = getValor('curso');
            const eixo = getValor('eixo');
            
            if (!nome) {
                return { success: false, linha: linhaNumero, erro: 'Nome não encontrado', nome: '-', cpf: '-' };
            }
            if (!cpf) {
                return { success: false, linha: linhaNumero, erro: 'CPF não encontrado', nome: nome, cpf: '-' };
            }
            if (!turma) {
                return { success: false, linha: linhaNumero, erro: 'Turma não encontrada', nome: nome, cpf: cpf };
            }
            if (!curso) {
                return { success: false, linha: linhaNumero, erro: 'Curso não encontrado', nome: nome, cpf: cpf };
            }
            
            cpf = cpf.toString().replace(/\D/g, '');
            if (cpf.length !== 11) {
                return { success: false, linha: linhaNumero, erro: `CPF inválido - deve ter 11 dígitos: ${cpf}`, nome: nome, cpf: cpf };
            }
            
            if (!this.validarCPF(cpf)) {
                return { success: false, linha: linhaNumero, erro: `CPF inválido - dígitos verificadores incorretos: ${cpf}`, nome: nome, cpf: cpf };
            }
            
            const verificar = await this.verificarAlunoExistente(cpf);
            
            if (verificar.existe) {
                return {
                    success: false,
                    linha: linhaNumero,
                    jaExiste: true,
                    motivo: verificar.motivo,
                    nome: nome,
                    cpf: cpf,
                    turma: turma,
                    curso: curso
                };
            }
            
            const email = `${cpf}@iemasaoluiscentro.net`;
            const telefone = '99999999999';
            const senha = '123456';
            
            const userData = {
                nome: nome.toUpperCase(),
                email: email,
                cpf: cpf,
                telefone: telefone,
                role: 'aluno',
                ativo: opcoes.ativarUsuarios,
                forcePasswordChange: opcoes.forcarTrocaSenha,
                password: senha,
                curso: curso,
                turma: turma,
                precisaAcessibilidade: false
            };
            
            const token = localStorage.getItem('auth_token');
            const response = await fetch('/api/admin/usuarios', {
                method: 'POST',
                headers: {
                    'Authorization': `Bearer ${token}`,
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify(userData)
            });
            
            const data = await response.json();
            
            if (!data.success) {
                throw new Error(data.error || 'Erro ao criar usuário');
            }
            
            const qrResult = await this.gerarQRCodeAluno(data.user.id, nome);
            
            if (opcoes.notificarCadastro && data.user) {
                await this.enviarEmailBoasVindasAluno(email, nome, senha);
            }
            
            return {
                success: true,
                linha: linhaNumero,
                usuario: data.user,
                nome: nome,
                cpf: cpf,
                turma: turma,
                curso: curso,
                eixo: eixo,
                email: email,
                telefone: telefone,
                senha: senha,
                qrCodeGerado: qrResult.success,
                mensagem: 'Aluno cadastrado com sucesso!'
            };
            
        } catch (error) {
            console.error('❌ Erro no cadastro:', error);
            return {
                success: false,
                linha: linhaNumero,
                erro: error.message,
                nome: linha['Nome'] || linha['nome'] || '-',
                cpf: linha['CPF'] || linha['cpf'] || '-',
                turma: linha['Turma'] || linha['turma'] || '-',
                curso: linha['Curso'] || linha['curso'] || '-'
            };
        }
    },

    // ============ VALIDAR CPF ============
    validarCPF(cpf) {
        cpf = cpf.replace(/[^\d]+/g, '');
        if (cpf.length !== 11) return false;
        if (/^(\d)\1+$/.test(cpf)) return false;
        
        let soma = 0;
        let resto;
        
        for (let i = 1; i <= 9; i++) {
            soma += parseInt(cpf.substring(i - 1, i)) * (11 - i);
        }
        resto = (soma * 10) % 11;
        if ((resto === 10) || (resto === 11)) resto = 0;
        if (resto !== parseInt(cpf.substring(9, 10))) return false;
        
        soma = 0;
        for (let i = 1; i <= 10; i++) {
            soma += parseInt(cpf.substring(i - 1, i)) * (12 - i);
        }
        resto = (soma * 10) % 11;
        if ((resto === 10) || (resto === 11)) resto = 0;
        if (resto !== parseInt(cpf.substring(10, 11))) return false;
        
        return true;
    },

    // ============ MOSTRAR RESULTADO UPLOAD ============
    mostrarResultadoUploadAlunos(sucessos, jaExistentes, erros, resultados) {
        const modalBody = document.getElementById('modalBody');
        
        let jaExistentesHtml = '';
        if (jaExistentes > 0) {
            const existentesLista = resultados.filter(r => r.jaExiste === true);
            jaExistentesHtml = `
                <div style="margin-top: 20px;">
                    <div style="background: #fef3c7; border-radius: 12px; padding: 15px;">
                        <h4 style="margin: 0 0 10px; color: #92400e;"><i class="fas fa-exclamation-triangle"></i> Alunos já cadastrados (${jaExistentes})</h4>
                        <div style="max-height: 150px; overflow-y: auto; font-size: 13px;">
                            ${existentesLista.map(e => `
                                <div style="padding: 6px; border-bottom: 1px solid #fde68a;">
                                    <strong>Linha ${e.linha}:</strong> ${window.escHtml(e.nome)} - ${e.motivo || e.erro}
                                </div>
                            `).join('')}
                        </div>
                    </div>
                </div>
            `;
        }
        
        let errosHtml = '';
        if (erros > 0) {
            const errosLista = resultados.filter(r => !r.success && !r.jaExiste);
            errosHtml = `
                <div style="margin-top: 20px;">
                    <div style="background: #fee2e2; border-radius: 12px; padding: 15px;">
                        <h4 style="margin: 0 0 10px; color: #dc2626;"><i class="fas fa-exclamation-circle"></i> Erros (${erros})</h4>
                        <div style="max-height: 150px; overflow-y: auto; font-size: 13px;">
                            ${errosLista.map(e => `
                                <div style="padding: 6px; border-bottom: 1px solid #fecaca;">
                                    <strong>Linha ${e.linha}:</strong> ${window.escHtml(e.nome || '-')} - ${e.erro}
                                </div>
                            `).join('')}
                        </div>
                    </div>
                </div>
            `;
        }
        
        modalBody.innerHTML = `
            <div style="padding: 20px; text-align: center;">
                <div style="width: 80px; height: 80px; background: ${sucessos > 0 ? '#10b981' : '#6b7280'}; border-radius: 50%; display: flex; align-items: center; justify-content: center; margin: 0 auto 20px;">
                    <i class="fas ${sucessos > 0 ? 'fa-check' : 'fa-info'}" style="font-size: 40px; color: white;"></i>
                </div>
                
                <h2 style="margin: 0 0 10px;">Processamento Concluído!</h2>
                
                <div style="display: grid; grid-template-columns: repeat(3, 1fr); gap: 15px; margin: 20px 0;">
                    <div style="background: #d1fae5; border-radius: 12px; padding: 15px;">
                        <div style="font-size: 32px; font-weight: bold; color: #065f46;">${sucessos}</div>
                        <div style="color: #065f46;">Alunos cadastrados</div>
                    </div>
                    <div style="background: #fef3c7; border-radius: 12px; padding: 15px;">
                        <div style="font-size: 32px; font-weight: bold; color: #92400e;">${jaExistentes}</div>
                        <div style="color: #92400e;">Já existiam</div>
                    </div>
                    <div style="background: #fee2e2; border-radius: 12px; padding: 15px;">
                        <div style="font-size: 32px; font-weight: bold; color: #991b1b;">${erros}</div>
                        <div style="color: #991b1b;">Erros</div>
                    </div>
                </div>
                
                ${jaExistentesHtml}
                ${errosHtml}
                
                <div style="margin-top: 20px; display: flex; gap: 10px;">
                    <button onclick="admin.closeModal()" style="flex: 1; padding: 12px; background: #6b7280; color: white; border: none; border-radius: 12px; cursor: pointer; font-weight: 600;">
                        Fechar
                    </button>
                    ${(erros > 0 || jaExistentes > 0) ? `
                        <button onclick="admin.baixarRelatorioCompletoAlunos(${JSON.stringify(resultados).replace(/"/g, '&quot;')})" style="flex: 1; padding: 12px; background: #dc2626; color: white; border: none; border-radius: 12px; cursor: pointer; font-weight: 600;">
                            <i class="fas fa-download"></i> Baixar Relatório
                        </button>
                    ` : ''}
                </div>
            </div>
        `;
        
        document.getElementById('modalTitle').innerHTML = '<i class="fas fa-chart-bar"></i> Resultado do Upload';
        this.openModal();
    },

    // ============ BAIXAR RELATÓRIO COMPLETO ============
    baixarRelatorioCompletoAlunos(resultados) {
        if (!resultados || resultados.length === 0) return;
        
        const wsData = [['Linha', 'Nome', 'CPF', 'Turma', 'Curso', 'EIXO', 'Email', 'Senha', 'Telefone', 'QR Code', 'Status', 'Mensagem']];
        
        resultados.forEach(r => {
            let status = '';
            let mensagem = '';
            let qrCodeStatus = '';
            
            if (r.success) {
                status = '✅ CADASTRADO';
                mensagem = r.mensagem;
                qrCodeStatus = r.qrCodeGerado ? '✅ Gerado' : '❌ Falha';
            } else if (r.jaExiste) {
                status = '⚠️ JÁ EXISTE';
                mensagem = r.motivo || r.erro;
                qrCodeStatus = '-';
            } else {
                status = '❌ ERRO';
                mensagem = r.erro;
                qrCodeStatus = '-';
            }
            
            wsData.push([
                r.linha, 
                r.nome || '-', 
                r.cpf || '-', 
                r.turma || '-', 
                r.curso || '-',
                r.eixo || '-',
                r.email || '-',
                r.senha || '-',
                r.telefone || '-',
                qrCodeStatus,
                status, 
                mensagem
            ]);
        });
        
        const wb = XLSX.utils.book_new();
        const ws = XLSX.utils.aoa_to_sheet(wsData);
        ws['!cols'] = [{wch:8}, {wch:35}, {wch:15}, {wch:10}, {wch:35}, {wch:30}, {wch:35}, {wch:12}, {wch:15}, {wch:12}, {wch:18}, {wch:50}];
        XLSX.utils.book_append_sheet(wb, ws, 'Relatório');
        
        XLSX.writeFile(wb, `relatorio_upload_${new Date().toISOString().slice(0,19).replace(/:/g, '-')}.xlsx`);
        this.showToast('📥 Relatório baixado!', 'success');
    },

    // ============ GET NOME DO CAMPO ============
    getNomeCampoAluno(campo) {
        const nomes = {
            nome: 'Nome',
            cpf: 'CPF',
            turma: 'Turma',
            curso: 'Curso',
            eixo: 'EIXO'
        };
        return nomes[campo] || campo;
    },

    // ============ ENVIAR EMAIL BOAS VINDAS ============
    async enviarEmailBoasVindasAluno(email, nome, senha) {
        try {
            const token = localStorage.getItem('auth_token');
            
            const mensagemHtml = `
                <!DOCTYPE html>
                <html>
                <head>
                    <meta charset="UTF-8">
                    <style>
                        body { font-family: Arial, sans-serif; line-height: 1.6; color: #333; }
                        .container { max-width: 600px; margin: 0 auto; padding: 20px; }
                        .header { background: linear-gradient(135deg, #10b981, #059669); color: white; padding: 30px; text-align: center; border-radius: 10px 10px 0 0; }
                        .content { background: #f9f9f9; padding: 30px; border-radius: 0 0 10px 10px; }
                        .footer { text-align: center; padding: 20px; color: #666; font-size: 12px; }
                        .btn { display: inline-block; padding: 12px 24px; background: #667eea; color: white; text-decoration: none; border-radius: 5px; margin: 15px 0; }
                        .credenciais { background: #f0f4ff; padding: 15px; border-radius: 8px; margin: 15px 0; }
                    </style>
                </head>
                <body>
                    <div class="container">
                        <div class="header">
                            <h1>🎉 Bem-vindo ao EducaPleno!</h1>
                        </div>
                        <div class="content">
                            <h2>Olá, ${nome}!</h2>
                            <p>Seu cadastro foi realizado com sucesso no EducaPleno.</p>
                            
                            <div class="credenciais">
                                <h3>🔐 Suas credenciais de acesso:</h3>
                                <p><strong>Email:</strong> ${email}</p>
                                <p><strong>Senha:</strong> ${senha}</p>
                                <p><strong>Telefone cadastrado:</strong> (99) 99999-9999</p>
                            </div>
                            
                            <p><strong>⚠️ Importante:</strong> Recomendamos atualizar seus dados no primeiro acesso.</p>
                            
                            <p><a href="${window.location.origin}" class="btn">Acessar o Sistema</a></p>
                            
                            <p>Em caso de dúvidas, entre em contato com a administração.</p>
                        </div>
                        <div class="footer">
                            <p>EducaPleno</p>
                        </div>
                    </div>
                </body>
                </html>
            `;
            
            await fetch('/api/admin/testar-email-enviar', {
                method: 'POST',
                headers: {
                    'Authorization': `Bearer ${token}`,
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({
                    destinatario: email,
                    assunto: '🎉 Bem-vindo ao EducaPleno',
                    mensagem: mensagemHtml
                })
            });
            
            console.log(`✅ Email de boas-vindas enviado para ${email}`);
            
        } catch (error) {
            console.error('❌ Erro ao enviar email:', error);
        }
    },

    // ============ CARREGAR BIBLIOTECA XLSX ============
    async carregarBibliotecaXLSX() {
        return new Promise((resolve, reject) => {
            if (typeof XLSX !== 'undefined') {
                resolve(true);
                return;
            }
            
            const script = document.createElement('script');
            script.src = 'https://cdn.sheetjs.com/xlsx-0.20.2/package/dist/xlsx.full.min.js';
            script.onload = () => {
                console.log('✅ Biblioteca XLSX carregada!');
                resolve(true);
            };
            script.onerror = () => {
                console.error('❌ Erro ao carregar XLSX');
                reject(new Error('Não foi possível carregar a biblioteca XLSX'));
            };
            document.head.appendChild(script);
        });
    },

    // ============ REMOVER ARQUIVO ============
    removerArquivoExcel() {
        this.arquivoExcel = null;
        this.dadosExcel = null;
        document.getElementById('previewArquivo').style.display = 'none';
        document.getElementById('previewPlanilha').style.display = 'none';
        document.getElementById('excelInput').value = '';
        
        const btnProcessar = document.getElementById('btnProcessarUpload');
        if (btnProcessar) {
            btnProcessar.disabled = true;
        }
    },

    // ============================================
    // 📤 UPLOAD DE PROFESSORES - COM TABS (DADOS + EMAILS)
    // ============================================

    abrirModalUploadProfessores() {
        const modalBody = document.getElementById('modalBody');
        
        modalBody.innerHTML = `
            <div class="upload-professores-container" style="max-width: 850px; margin: 0 auto;">
                <!-- Header -->
                <div style="text-align: center; margin-bottom: 25px;">
                    <div style="width: 70px; height: 70px; background: linear-gradient(135deg, #3b82f6, #2563eb); border-radius: 50%; display: flex; align-items: center; justify-content: center; margin: 0 auto;">
                        <i class="fas fa-chalkboard-teacher" style="font-size: 32px; color: white;"></i>
                    </div>
                    <h2 style="margin: 15px 0 5px;">Gerenciar Professores</h2>
                    <p style="color: #6b7280;">Atualize dados ou vincule emails institucionais</p>
                </div>

                <!-- ABAS -->
                <div class="tabs-professores" style="display: flex; gap: 10px; margin-bottom: 25px; background: #f3f4f6; padding: 6px; border-radius: 14px;">
                    <button id="tabDadosProfessor" onclick="admin.mudarTabProfessor('dados')" style="
                        flex: 1; padding: 14px; border: none; border-radius: 10px; cursor: pointer; font-weight: 600; font-size: 14px;
                        background: #3b82f6; color: white; transition: all 0.3s;
                        display: flex; align-items: center; justify-content: center; gap: 8px;
                    ">
                        <i class="fas fa-user-edit"></i> Upload de Dados (Nome + CPF)
                    </button>
                    <button id="tabEmailsProfessor" onclick="admin.mudarTabProfessor('emails')" style="
                        flex: 1; padding: 14px; border: none; border-radius: 10px; cursor: pointer; font-weight: 600; font-size: 14px;
                        background: transparent; color: #6b7280; transition: all 0.3s;
                        display: flex; align-items: center; justify-content: center; gap: 8px;
                    ">
                        <i class="fas fa-envelope"></i> Vincular Emails
                    </button>
                </div>

                <!-- ============================================ -->
                <!-- CONTEÚDO DA ABA: DADOS (Nome + CPF) -->
                <!-- ============================================ -->
                <div id="conteudoTabDadosProfessor">
                    <!-- Download do Modelo -->
                    <div style="background: #e6f7ff; border-radius: 16px; padding: 20px; margin-bottom: 20px;">
                        <div style="display: flex; align-items: center; gap: 15px; flex-wrap: wrap;">
                            <div style="width: 50px; height: 50px; background: #0d6efd; border-radius: 12px; display: flex; align-items: center; justify-content: center;">
                                <i class="fas fa-download" style="font-size: 24px; color: white;"></i>
                            </div>
                            <div style="flex: 1;">
                                <h4 style="margin: 0;">📥 Baixar Modelo de Planilha</h4>
                                <p style="margin: 5px 0 0; font-size: 13px; color: #6b7280;">Colunas: Nº, NOME, CPF</p>
                            </div>
                            <button class="btn-primary" onclick="admin.baixarModeloExcelProfessores()" style="background: #0d6efd; padding: 10px 20px; white-space: nowrap;">
                                <i class="fas fa-download"></i> Baixar Modelo
                            </button>
                        </div>
                    </div>

                    <!-- Preview Planilha -->
                    <div id="previewPlanilhaProfessores" style="display: none; background: #f8fafc; border-radius: 16px; padding: 20px; margin-bottom: 20px;">
                        <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 15px;">
                            <h4 style="margin: 0;"><i class="fas fa-table"></i> Colunas Detectadas</h4>
                            <span id="colunasDetectadasCountProfessores" style="background: #10b981; color: white; padding: 2px 8px; border-radius: 20px; font-size: 12px;">0</span>
                        </div>
                        <div id="colunasDetectadasProfessores" style="display: flex; flex-wrap: wrap; gap: 8px; margin-bottom: 15px;"></div>
                        <div id="previewDadosProfessores" style="max-height: 200px; overflow-y: auto; border: 1px solid #e5e7eb; border-radius: 8px; padding: 10px; background: white; font-size: 12px;"></div>
                    </div>

                    <!-- Upload -->
                    <div style="background: #f8fafc; border-radius: 16px; padding: 20px; margin-bottom: 20px;">
                        <div id="uploadAreaProfessores" 
                            style="border: 2px dashed #cbd5e0; border-radius: 16px; padding: 40px; text-align: center; cursor: pointer; transition: all 0.3s;"
                            onclick="document.getElementById('excelInputProfessores').click()"
                            ondrop="admin.handleDropExcelProfessores(event)"
                            ondragover="admin.handleDragOverExcelProfessores(event)"
                            ondragleave="admin.handleDragLeaveExcelProfessores(event)">
                            <i class="fas fa-cloud-upload-alt" style="font-size: 48px; color: #3b82f6; margin-bottom: 15px;"></i>
                            <h4 style="margin: 0 0 5px;">Arraste ou clique para enviar</h4>
                            <p style="margin: 0; color: #6b7280;">Arquivos Excel (.xlsx, .xls) - Máximo 10MB</p>
                        </div>
                        <input type="file" id="excelInputProfessores" style="display: none;" accept=".xlsx,.xls" onchange="admin.handleFileSelectExcelProfessores(event)">
                        
                        <div id="previewArquivoProfessores" style="display: none; margin-top: 20px; padding: 15px; background: #e5e7eb; border-radius: 12px;">
                            <div style="display: flex; align-items: center; gap: 15px;">
                                <i class="fas fa-file-excel" style="font-size: 40px; color: #3b82f6;"></i>
                                <div style="flex: 1;">
                                    <div><strong id="nomeArquivoExcelProfessores">-</strong></div>
                                    <div><small id="tamanhoArquivoExcelProfessores">-</small></div>
                                </div>
                                <button onclick="admin.removerArquivoExcelProfessores()" style="background: #fee2e2; border: none; width: 32px; height: 32px; border-radius: 50%; cursor: pointer; color: #dc2626;">
                                    <i class="fas fa-times"></i>
                                </button>
                            </div>
                        </div>
                    </div>

                    <!-- Info -->
                    <div style="background: #fef3c7; border-radius: 16px; padding: 15px; margin-bottom: 20px;">
                        <div style="display: flex; gap: 10px;">
                            <i class="fas fa-info-circle" style="color: #f59e0b;"></i>
                            <div style="font-size: 13px; color: #92400e;">
                                <strong>📋 Como funciona:</strong>
                                <ul style="margin: 5px 0 0 20px;">
                                    <li>O professor deve existir no sistema</li>
                                    <li>O sistema buscará pelo <strong>NOME</strong> e atualizará o <strong>CPF</strong></li>
                                    <li>Professores não encontrados serão reportados</li>
                                </ul>
                            </div>
                        </div>
                    </div>

                    <!-- Progresso -->
                    <div id="progressoUploadProfessores" style="display: none; margin-bottom: 20px;">
                        <div style="display: flex; justify-content: space-between; margin-bottom: 5px;">
                            <span><i class="fas fa-spinner fa-spin"></i> Processando...</span>
                            <span id="progressoPercentualProfessores">0%</span>
                        </div>
                        <div style="height: 8px; background: #e5e7eb; border-radius: 4px; overflow: hidden;">
                            <div id="progressoBarraProfessores" style="height: 100%; background: linear-gradient(90deg, #3b82f6, #2563eb); width: 0%; transition: width 0.3s;"></div>
                        </div>
                    </div>

                    <!-- Botão -->
                    <button id="btnProcessarUploadProfessores" onclick="admin.processarUploadExcelProfessores()" style="width: 100%; padding: 14px; background: linear-gradient(135deg, #3b82f6, #2563eb); color: white; border: none; border-radius: 12px; cursor: pointer; font-weight: 600; font-size: 15px;" disabled>
                        <i class="fas fa-upload"></i> Atualizar Professores
                    </button>
                </div>

                <!-- ============================================ -->
                <!-- CONTEÚDO DA ABA: EMAILS (Nome + Email) -->
                <!-- ============================================ -->
                <div id="conteudoTabEmailsProfessor" style="display: none;">
                    <!-- Download Modelo Emails -->
                    <div style="background: #f3e8ff; border-radius: 16px; padding: 20px; margin-bottom: 20px;">
                        <div style="display: flex; align-items: center; gap: 15px; flex-wrap: wrap;">
                            <div style="width: 50px; height: 50px; background: #8b5cf6; border-radius: 12px; display: flex; align-items: center; justify-content: center;">
                                <i class="fas fa-download" style="font-size: 24px; color: white;"></i>
                            </div>
                            <div style="flex: 1;">
                                <h4 style="margin: 0;">📥 Baixar Modelo de Emails</h4>
                                <p style="margin: 5px 0 0; font-size: 13px; color: #6b7280;">Colunas: Member Name, Member Email</p>
                            </div>
                            <button class="btn-primary" onclick="admin.baixarModeloExcelEmailsProfessores()" style="background: #8b5cf6; padding: 10px 20px; white-space: nowrap;">
                                <i class="fas fa-download"></i> Baixar Modelo
                            </button>
                        </div>
                    </div>

                    <!-- Upload Emails -->
                    <div style="background: #f8fafc; border-radius: 16px; padding: 20px; margin-bottom: 20px;">
                        <div id="uploadAreaEmailsProfessores" 
                            style="border: 2px dashed #cbd5e0; border-radius: 16px; padding: 40px; text-align: center; cursor: pointer; transition: all 0.3s;"
                            onclick="document.getElementById('excelInputEmailsProfessores').click()"
                            ondrop="admin.handleDropExcelEmailsProfessores(event)"
                            ondragover="admin.handleDragOverExcelEmailsProfessores(event)"
                            ondragleave="admin.handleDragLeaveExcelEmailsProfessores(event)">
                            <i class="fas fa-cloud-upload-alt" style="font-size: 48px; color: #8b5cf6; margin-bottom: 15px;"></i>
                            <h4 style="margin: 0 0 5px;">Arraste ou clique para enviar</h4>
                            <p style="margin: 0; color: #6b7280;">Colunas: Member Name, Member Email</p>
                        </div>
                        <input type="file" id="excelInputEmailsProfessores" style="display: none;" accept=".xlsx,.xls" onchange="admin.handleFileSelectExcelEmailsProfessores(event)">
                        
                        <div id="previewArquivoEmailsProfessores" style="display: none; margin-top: 20px; padding: 15px; background: #e5e7eb; border-radius: 12px;">
                            <div style="display: flex; align-items: center; gap: 15px;">
                                <i class="fas fa-file-excel" style="font-size: 40px; color: #8b5cf6;"></i>
                                <div style="flex: 1;">
                                    <div><strong id="nomeArquivoExcelEmailsProfessores">-</strong></div>
                                    <div><small id="tamanhoArquivoExcelEmailsProfessores">-</small></div>
                                </div>
                                <button onclick="admin.removerArquivoExcelEmailsProfessores()" style="background: #fee2e2; border: none; width: 32px; height: 32px; border-radius: 50%; cursor: pointer; color: #dc2626;">
                                    <i class="fas fa-times"></i>
                                </button>
                            </div>
                        </div>
                    </div>

                    <!-- Preview Planilha Emails -->
                    <div id="previewPlanilhaEmailsProfessores" style="display: none; background: #f8fafc; border-radius: 16px; padding: 20px; margin-bottom: 20px;">
                        <h4 style="margin: 0 0 15px;"><i class="fas fa-table"></i> Preview da Planilha</h4>
                        <div id="previewDadosEmailsProfessores" style="max-height: 200px; overflow-y: auto; border: 1px solid #e5e7eb; border-radius: 8px; padding: 10px; background: white; font-size: 12px;"></div>
                    </div>

                    <!-- Info Emails -->
                    <div style="background: #e0e7ff; border-radius: 16px; padding: 15px; margin-bottom: 20px;">
                        <div style="display: flex; gap: 10px;">
                            <i class="fas fa-info-circle" style="color: #4f46e5;"></i>
                            <div style="font-size: 13px; color: #3730a3;">
                                <strong>📋 Como funciona:</strong>
                                <ul style="margin: 5px 0 0 20px;">
                                    <li>Envie uma planilha com as colunas: <strong>Member Name</strong> e <strong>Member Email</strong></li>
                                    <li>O sistema buscará cada professor pelo <strong>NOME</strong></li>
                                    <li>O email será vinculado ao professor encontrado</li>
                                </ul>
                            </div>
                        </div>
                    </div>

                    <!-- Progresso Emails -->
                    <div id="progressoVincularEmailsProfessores" style="display: none; margin-bottom: 20px;">
                        <div style="display: flex; justify-content: space-between; margin-bottom: 5px;">
                            <span><i class="fas fa-spinner fa-spin"></i> Processando...</span>
                            <span id="progressoPercentualVincularEmailsProfessores">0%</span>
                        </div>
                        <div style="height: 8px; background: #e5e7eb; border-radius: 4px; overflow: hidden;">
                            <div id="progressoBarraVincularEmailsProfessores" style="height: 100%; background: linear-gradient(90deg, #8b5cf6, #7c3aed); width: 0%; transition: width 0.3s;"></div>
                        </div>
                    </div>

                    <!-- Botão -->
                    <button id="btnVincularEmailsProfessores" onclick="admin.processarVincularEmailsProfessores()" style="width: 100%; padding: 14px; background: linear-gradient(135deg, #8b5cf6, #7c3aed); color: white; border: none; border-radius: 12px; cursor: pointer; font-weight: 600; font-size: 15px;" disabled>
                        <i class="fas fa-link"></i> Vincular Emails
                    </button>
                </div>

                <!-- Botão Fechar -->
                <div style="margin-top: 20px;">
                    <button onclick="admin.closeModal()" style="width: 100%; padding: 12px; background: #6b7280; color: white; border: none; border-radius: 12px; cursor: pointer; font-weight: 600;">
                        Fechar
                    </button>
                </div>
            </div>

            <style>
                .upload-professores-container {
                    max-height: 85vh;
                    overflow-y: auto;
                    padding: 5px;
                }
                #uploadAreaProfessores.drag-over {
                    border-color: #3b82f6 !important;
                    background: #eff6ff !important;
                }
                #uploadAreaEmailsProfessores.drag-over {
                    border-color: #8b5cf6 !important;
                    background: #f3e8ff !important;
                }
            </style>
        `;
        
        document.getElementById('modalTitle').innerHTML = '<i class="fas fa-chalkboard-teacher"></i> Gerenciar Professores';
        this.configurarModal({ hideSave: true });
        
        this.arquivoExcelProfessores = null;
        this.dadosExcelProfessores = null;
        this.arquivoExcelEmailsProfessores = null;
        this.dadosExcelEmailsProfessores = null;
        this.openModal();
    },

    // ============ MUDAR ABA DO MODAL DE PROFESSORES ============
    mudarTabProfessor(tab) {
        const tabDados = document.getElementById('tabDadosProfessor');
        const tabEmails = document.getElementById('tabEmailsProfessor');
        const conteudoDados = document.getElementById('conteudoTabDadosProfessor');
        const conteudoEmails = document.getElementById('conteudoTabEmailsProfessor');
        
        if (tab === 'dados') {
            tabDados.style.background = '#3b82f6';
            tabDados.style.color = 'white';
            tabEmails.style.background = 'transparent';
            tabEmails.style.color = '#6b7280';
            conteudoDados.style.display = 'block';
            conteudoEmails.style.display = 'none';
        } else {
            tabDados.style.background = 'transparent';
            tabDados.style.color = '#6b7280';
            tabEmails.style.background = '#8b5cf6';
            tabEmails.style.color = 'white';
            conteudoDados.style.display = 'none';
            conteudoEmails.style.display = 'block';
        }
    },

    // ============ BAIXAR MODELO EXCEL PROFESSORES ============
    baixarModeloExcelProfessores() {
        const wsData = [
            ['Nº', 'NOME', 'CPF'],
            [1, 'ADRIANA DINIZ AZEVEDO', '665.991.303-30'],
            [2, 'ADRIANNE DE CÁSSIA DE ASSUNÇÃO VELOZO', '040.976.593-75'],
            [3, 'ALAN JHONES DA SILVA SANTOS', '979.423.593-87']
        ];
        
        const wb = XLSX.utils.book_new();
        const ws = XLSX.utils.aoa_to_sheet(wsData);
        ws['!cols'] = [{wch:8}, {wch:45}, {wch:18}];
        XLSX.utils.book_append_sheet(wb, ws, 'SERVIDORES');
        
        const instrucoesData = [
            ['INSTRUÇÕES PARA ATUALIZAÇÃO DE PROFESSORES'],
            [''],
            ['Colunas:'],
            ['Nº - Número sequencial (não é usado pelo sistema)'],
            ['NOME - Nome completo do professor (DEVE SER IDÊNTICO ao cadastro atual)'],
            ['CPF - CPF do professor (com ou sem pontuação)'],
            [''],
            ['IMPORTANTE:'],
            ['- O professor JÁ DEVE existir no sistema'],
            ['- O sistema buscará pelo NOME para encontrar o professor'],
            ['- Apenas o CPF será atualizado'],
            ['- Professores não encontrados serão reportados']
        ];
        
        const wsInstrucoes = XLSX.utils.aoa_to_sheet(instrucoesData);
        wsInstrucoes['!cols'] = [{wch:70}];
        XLSX.utils.book_append_sheet(wb, wsInstrucoes, 'Instruções');
        
        XLSX.writeFile(wb, 'modelo_atualizacao_professores.xlsx');
        this.showToast('✅ Modelo baixado!', 'success');
    },

    // ============ HANDLE FILE SELECT PROFESSORES ============
    async handleFileSelectExcelProfessores(event) {
        const files = event.target.files;
        if (files.length > 0) {
            await this.processarArquivoExcelProfessores(files[0]);
        }
    },

    // ============ HANDLE DROP PROFESSORES ============
    async handleDropExcelProfessores(event) {
        event.preventDefault();
        const area = event.currentTarget;
        area.classList.remove('drag-over');
        
        const files = event.dataTransfer.files;
        if (files.length > 0) {
            await this.processarArquivoExcelProfessores(files[0]);
        }
    },

    handleDragOverExcelProfessores(event) {
        event.preventDefault();
        event.currentTarget.classList.add('drag-over');
    },

    handleDragLeaveExcelProfessores(event) {
        event.preventDefault();
        event.currentTarget.classList.remove('drag-over');
    },

    // ============ PROCESSAR ARQUIVO EXCEL PROFESSORES ============
    async processarArquivoExcelProfessores(file) {
        const extensoes = ['xlsx', 'xls'];
        const ext = file.name.split('.').pop().toLowerCase();
        
        if (!extensoes.includes(ext)) {
            this.showToast('❌ Tipo de arquivo não suportado. Use .xlsx ou .xls', 'error');
            return;
        }
        
        if (file.size > 10 * 1024 * 1024) {
            this.showToast('❌ Arquivo muito grande. Máximo 10MB.', 'error');
            return;
        }
        
        this.arquivoExcelProfessores = file;
        
        if (typeof XLSX === 'undefined') {
            this.showToast('🔄 Carregando biblioteca...', 'info');
            await this.carregarBibliotecaXLSX();
        }
        
        try {
            const data = await file.arrayBuffer();
            const workbook = XLSX.read(data);
            const primeiraSheet = workbook.Sheets[workbook.SheetNames[0]];
            const jsonData = XLSX.utils.sheet_to_json(primeiraSheet);
            
            this.dadosExcelProfessores = jsonData;
            
            document.getElementById('previewArquivoProfessores').style.display = 'block';
            document.getElementById('nomeArquivoExcelProfessores').textContent = file.name;
            document.getElementById('tamanhoArquivoExcelProfessores').textContent = `${(file.size / 1024).toFixed(2)} KB`;
            
            this.detectarColunasProfessores(jsonData);
            this.mostrarPreviewDadosProfessores(jsonData);
            document.getElementById('previewPlanilhaProfessores').style.display = 'block';
            
            const btnProcessar = document.getElementById('btnProcessarUploadProfessores');
            if (btnProcessar) btnProcessar.disabled = false;
            
            this.showToast(`✅ Arquivo carregado! ${jsonData.length} professores encontrados.`, 'success');
            
        } catch (error) {
            console.error('❌ Erro ao ler arquivo:', error);
            this.showToast('❌ Erro ao ler arquivo: ' + error.message, 'error');
        }
    },

    // ============ DETECTAR COLUNAS PROFESSORES ============
    detectarColunasProfessores(jsonData) {
        if (!jsonData || jsonData.length === 0) return;
        
        const colunas = Object.keys(jsonData[0]);
        
        const mapeamento = {
            nome: ['nome', 'Nome', 'NOME', 'name', 'NAME', 'professor', 'Professor', 'servidor', 'Servidor'],
            cpf: ['cpf', 'CPF', 'Cpf', 'cpf_professor', 'CPF_PROFESSOR']
        };
        
        const colunasDetectadas = {};
        
        for (const [campo, possibilidades] of Object.entries(mapeamento)) {
            for (const coluna of colunas) {
                const colunaLower = coluna.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();
                if (possibilidades.some(p => p.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '') === colunaLower)) {
                    colunasDetectadas[campo] = coluna;
                    break;
                }
            }
        }
        
        this.colunasDetectadasProfessores = colunasDetectadas;
        
        const container = document.getElementById('colunasDetectadasProfessores');
        const countSpan = document.getElementById('colunasDetectadasCountProfessores');
        
        if (container) {
            let html = '';
            let detectadas = 0;
            
            for (const [campo, coluna] of Object.entries(colunasDetectadas)) {
                detectadas++;
                const nomeCampo = campo === 'nome' ? 'Nome' : 'CPF';
                html += `<span style="background: #3b82f6; color: white; padding: 4px 12px; border-radius: 20px; font-size: 12px; display: inline-flex; align-items: center; gap: 5px;"><i class="fas fa-check"></i> ${coluna} → ${nomeCampo}</span>`;
            }
            
            for (const coluna of colunas) {
                const foiDetectada = Object.values(colunasDetectadas).includes(coluna);
                if (!foiDetectada) {
                    html += `<span style="background: #e5e7eb; padding: 4px 12px; border-radius: 20px; font-size: 12px; display: inline-flex; align-items: center; gap: 5px;"><i class="fas fa-question"></i> ${coluna}</span>`;
                }
            }
            
            container.innerHTML = html;
            if (countSpan) countSpan.textContent = detectadas;
        }
    },

    // ============ MOSTRAR PREVIEW DADOS PROFESSORES ============
    mostrarPreviewDadosProfessores(jsonData) {
        const container = document.getElementById('previewDadosProfessores');
        if (!container || !jsonData || jsonData.length === 0) return;
        
        const qtdPreview = Math.min(5, jsonData.length);
        const previewData = jsonData.slice(0, qtdPreview);
        
        let html = '<table style="width: 100%; border-collapse: collapse;">';
        html += '<thead><tr style="background: #f1f5f9;">';
        const colunas = Object.keys(jsonData[0]);
        colunas.forEach(col => {
            html += `<th style="padding: 8px; text-align: left; font-size: 11px; border-bottom: 1px solid #e5e7eb;">${col}</th>`;
        });
        html += '</tr></thead><tbody>';
        
        previewData.forEach(linha => {
            html += '<tr>';
            colunas.forEach(col => {
                let valor = linha[col] || '';
                if (typeof valor === 'string' && valor.length > 30) valor = valor.substring(0, 27) + '...';
                html += `<td style="padding: 6px; font-size: 11px; border-bottom: 1px solid #f0f0f0;">${valor}</td>`;
            });
            html += '</tr>';
        });
        
        html += '</tbody></table>';
        
        if (jsonData.length > 5) {
            html += `<p style="margin-top: 8px; font-size: 11px; color: #6b7280; text-align: center;">+ ${jsonData.length - 5} registros...</p>`;
        }
        
        container.innerHTML = html;
    },

    // ============ PROCESSAR UPLOAD PROFESSORES ============
    async processarUploadExcelProfessores() {
        if (!this.dadosExcelProfessores || this.dadosExcelProfessores.length === 0) {
            this.showToast('❌ Nenhum dado para processar', 'error');
            return;
        }
        
        if (typeof XLSX === 'undefined') {
            this.showToast('🔄 Carregando biblioteca...', 'info');
            await this.carregarBibliotecaXLSX();
        }
        
        const progressoDiv = document.getElementById('progressoUploadProfessores');
        const progressoBarra = document.getElementById('progressoBarraProfessores');
        const progressoPercentual = document.getElementById('progressoPercentualProfessores');
        
        progressoDiv.style.display = 'block';
        progressoBarra.style.width = '5%';
        progressoPercentual.textContent = '5%';
        
        try {
            // 🔥 BUSCAR TODOS OS PROFESSORES UMA VEZ (otimização)
            const token = localStorage.getItem('auth_token');
            const response = await fetch(`/api/admin/usuarios?role=professor&limit=1000`, {
                headers: { 'Authorization': `Bearer ${token}` }
            });
            
            const data = await response.json();
            
            if (!data.success || !data.usuarios) {
                throw new Error('Erro ao buscar professores do sistema');
            }
            
            const professoresExistentes = data.usuarios;
            console.log(`📚 ${professoresExistentes.length} professores encontrados no sistema`);
            
            // 🔥 LIMPAR CACHE DE MATRÍCULAS AUTORIZADAS (será recarregado na 1ª busca)
            this.matriculasAutorizadas = null;
            
            const resultados = [];
            let sucessos = 0;
            let criados = 0;            // 🔥 NOVO
            let naoEncontrados = 0;
            let erros = 0;
            let jaAtualizados = 0;
            
            for (let i = 0; i < this.dadosExcelProfessores.length; i++) {
                const linha = this.dadosExcelProfessores[i];
                const resultado = await this.atualizarProfessorDaPlanilha(linha, professoresExistentes, i + 1);
                resultados.push(resultado);
                
                if (resultado.success) {
                    if (resultado.criado) criados++;             // 🔥 NOVO
                    else if (resultado.jaAtualizado) jaAtualizados++;
                    else sucessos++;
                }
                else if (resultado.naoEncontrado) naoEncontrados++;
                else erros++;
                
                const percentual = 5 + ((i + 1) / this.dadosExcelProfessores.length) * 90;
                progressoBarra.style.width = `${percentual}%`;
                progressoPercentual.textContent = `${i + 1} de ${this.dadosExcelProfessores.length} (${Math.round(percentual)}%)`;
            }
            
            progressoBarra.style.width = '100%';
            progressoPercentual.textContent = '100%';
            
            // 🔥 PASSAR O CONTADOR DE CRIADOS
            this.mostrarResultadoUploadProfessores(sucessos, naoEncontrados, erros, jaAtualizados, criados, resultados);
            
            if (sucessos > 0 || criados > 0) {                    // 🔥 Atualizar se criou também
                await this.loadUsuarios();
                await this.carregarDadosReais();
            }
            
        } catch (error) {
            console.error('❌ Erro:', error);
            this.showToast('❌ Erro ao processar: ' + error.message, 'error');
            progressoDiv.style.display = 'none';
        }
    },

    // ============ ATUALIZAR/CRIAR PROFESSOR DA PLANILHA ============
    async atualizarProfessorDaPlanilha(linha, professoresExistentes, linhaNumero) {
        try {
            const getValor = (campo) => {
                const coluna = this.colunasDetectadasProfessores?.[campo];
                if (!coluna) return null;
                let valor = linha[coluna];
                if (typeof valor === 'string') valor = valor.trim();
                if (valor === '' || valor === undefined) return null;
                return valor;
            };
            
            const nome = getValor('nome');
            let cpf = getValor('cpf');
            
            // ===== VALIDAÇÕES =====
            if (!nome) {
                return { success: false, linha: linhaNumero, erro: 'Nome não encontrado', nome: '-', cpf: '-' };
            }
            if (!cpf) {
                return { success: false, linha: linhaNumero, erro: 'CPF não encontrado', nome: nome, cpf: '-' };
            }
            
            cpf = cpf.toString().replace(/\D/g, '');
            if (cpf.length !== 11) {
                return { success: false, linha: linhaNumero, erro: `CPF inválido - deve ter 11 dígitos: ${cpf}`, nome: nome, cpf: cpf };
            }
            
            if (!this.validarCPF(cpf)) {
                return { success: false, linha: linhaNumero, erro: `CPF inválido - dígitos verificadores incorretos`, nome: nome, cpf: cpf };
            }
            
            // ===== NORMALIZAR NOME =====
            const normalizarNome = (str) => {
                if (!str) return '';
                return str
                    .toString()
                    .toUpperCase()
                    .normalize('NFD')
                    .replace(/[\u0300-\u036f]/g, '')   // Remove acentos
                    .replace(/[?]/g, '')                // Remove ?
                    .replace(/[^\w\s]/g, ' ')           // Remove pontuação
                    .replace(/\s+/g, ' ')               // Espaços únicos
                    .trim();
            };
            
            const nomeNormalizado = normalizarNome(nome);
            const nomeSemEspacos = nomeNormalizado.replace(/\s+/g, '');
            
            console.log(`\n🔍 [Linha ${linhaNumero}] "${nome}"`);
            console.log(`   Normalizado: "${nomeNormalizado}"`);
            
            // ============================================
            // 🔥 FUNÇÃO DE COMPARAÇÃO INTELIGENTE
            // ============================================
            const nomeBate = (nomeA, nomeB) => {
                const a = normalizarNome(nomeA);
                const b = normalizarNome(nomeB);
                
                // 1. Igual exato
                if (a === b) return { match: true, tipo: 'exato' };
                
                // 2. Sem espaços
                if (a.replace(/\s+/g, '') === b.replace(/\s+/g, '')) {
                    return { match: true, tipo: 'sem_espacos' };
                }
                
                // 3. 🔥 Um é PREFIXO do outro (para nomes truncados)
                // Ex: "ADRIANNE DE C" é prefixo de "ADRIANNE DE CASSIA"
                const aLimpo = a.replace(/\s+/g, ' ').trim();
                const bLimpo = b.replace(/\s+/g, ' ').trim();
                
                if (aLimpo.length >= 8 && bLimpo.startsWith(aLimpo)) {
                    return { match: true, tipo: 'banco_prefixo_excel' };
                }
                if (bLimpo.length >= 8 && aLimpo.startsWith(bLimpo)) {
                    return { match: true, tipo: 'excel_prefixo_banco' };
                }
                
                // 4. 🔥 Comparar primeiras 2 palavras
                const palavrasA = aLimpo.split(' ').filter(p => p.length >= 2);
                const palavrasB = bLimpo.split(' ').filter(p => p.length >= 2);
                
                if (palavrasA.length >= 2 && palavrasB.length >= 2) {
                    const primeirasA = palavrasA.slice(0, 2).join(' ');
                    const primeirasB = palavrasB.slice(0, 2).join(' ');
                    
                    if (primeirasA === primeirasB) {
                        return { match: true, tipo: 'primeiras_2_palavras' };
                    }
                    
                    // 🔥 Primeira palavra + primeira sílaba da segunda
                    // Ex: "ADRIANNE DE" vs "ADRIANNE DE CASSIA"
                    const primeirasA3 = palavrasA.slice(0, 3).join(' ');
                    const primeirasB3 = palavrasB.slice(0, 3).join(' ');
                    
                    if (primeirasA3 === primeirasB3) {
                        return { match: true, tipo: 'primeiras_3_palavras' };
                    }
                    
                    // 🔥 Comparar se as 2 primeiras palavras de um são prefixo do outro
                    const p2A = palavrasA.slice(0, 2).join(' ');
                    const p2B = palavrasB.slice(0, 2).join(' ');
                    
                    if (p2A.length >= 8 && p2B.startsWith(p2A)) {
                        return { match: true, tipo: 'prefixo_2_palavras' };
                    }
                    if (p2B.length >= 8 && p2A.startsWith(p2B)) {
                        return { match: true, tipo: 'prefixo_2_palavras' };
                    }
                }
                
                return { match: false };
            };
            
            // ============================================
            // PASSO 1: BUSCAR PROFESSOR EXISTENTE
            // ============================================
            let professor = null;
            let tipoMatchProfessor = '';
            
            for (const p of professoresExistentes) {
                const resultado = nomeBate(nome, p.nome);
                if (resultado.match) {
                    professor = p;
                    tipoMatchProfessor = resultado.tipo;
                    break;
                }
            }
            
            // ============================================
            // SE ENCONTROU → ATUALIZAR CPF
            // ============================================
            if (professor) {
                console.log(`   ✅ Professor encontrado (${tipoMatchProfessor}): "${professor.nome}"`);
                
                if (professor.cpf && professor.cpf === cpf) {
                    return { 
                        success: true, 
                        linha: linhaNumero,
                        professor: professor,
                        nome: nome, 
                        cpf: cpf,
                        jaAtualizado: true,
                        mensagem: 'CPF já estava cadastrado'
                    };
                }
                
                const cpfEmUso = professoresExistentes.find(u => 
                    u.cpf === cpf && u._id !== professor._id
                );
                
                if (cpfEmUso) {
                    return { 
                        success: false, 
                        linha: linhaNumero, 
                        erro: `CPF ${cpf} já cadastrado para ${cpfEmUso.nome}`,
                        nome: nome, 
                        cpf: cpf 
                    };
                }
                
                const token = localStorage.getItem('auth_token');
                const updateResponse = await fetch(`/api/admin/usuarios/${professor._id}`, {
                    method: 'PUT',
                    headers: {
                        'Authorization': `Bearer ${token}`,
                        'Content-Type': 'application/json'
                    },
                    body: JSON.stringify({ cpf: cpf })
                });
                
                const updateData = await updateResponse.json();
                
                if (!updateData.success) {
                    throw new Error(updateData.error || 'Erro ao atualizar');
                }
                
                console.log(`   ✅ CPF ${cpf} atualizado`);
                
                const idx = professoresExistentes.findIndex(p => p._id === professor._id);
                if (idx !== -1) professoresExistentes[idx].cpf = cpf;
                
                return {
                    success: true,
                    linha: linhaNumero,
                    professor: {
                        id: professor._id,
                        nome: professor.nome,
                        email: professor.email,
                        matricula: professor.matricula
                    },
                    nome: nome,
                    cpf: cpf,
                    mensagem: `CPF atualizado (${tipoMatchProfessor})`
                };
            }
            
            // ============================================
            // PASSO 2: NÃO ENCONTROU → BUSCAR EM MATRÍCULAS AUTORIZADAS
            // ============================================
            console.log(`   🔎 Buscando em matrículas autorizadas...`);
            
            if (!this.matriculasAutorizadas || this.matriculasAutorizadas.length === 0) {
                try {
                    const token = localStorage.getItem('auth_token');
                    const matResponse = await fetch(`/api/admin/matriculas-autorizadas`, {
                        headers: { 'Authorization': `Bearer ${token}` }
                    });
                    const matData = await matResponse.json();
                    
                    if (matData.success && matData.matriculas) {
                        this.matriculasAutorizadas = matData.matriculas;
                    } else {
                        this.matriculasAutorizadas = [];
                    }
                } catch (e) {
                    console.error('   ❌ Erro ao buscar matrículas:', e);
                    this.matriculasAutorizadas = [];
                }
            }
            
            console.log(`   📋 ${this.matriculasAutorizadas.length} matrículas disponíveis`);
            
            // 🔥 BUSCA INTELIGENTE NA LISTA DE MATRÍCULAS
            let matriculaEncontrada = null;
            let tipoMatchMatricula = '';
            
            for (const mat of this.matriculasAutorizadas) {
                const resultado = nomeBate(nome, mat.nome);
                if (resultado.match) {
                    matriculaEncontrada = mat;
                    tipoMatchMatricula = resultado.tipo;
                    break;
                }
            }
            
            // Se NÃO encontrou
            if (!matriculaEncontrada) {
                console.log(`   ❌ Não corresponde a nenhuma matrícula autorizada`);
                
                // Debug: mostrar primeiras 10
                console.log(`   📋 Primeiras 10 matrículas:`);
                this.matriculasAutorizadas.slice(0, 10).forEach(m => {
                    console.log(`      • "${m.nome}" (mat: ${m.matricula})`);
                });
                
                return { 
                    success: false, 
                    linha: linhaNumero, 
                    naoEncontrado: true,
                    erro: `Nome "${nome}" não corresponde a nenhuma matrícula autorizada`,
                    nome: nome, 
                    cpf: cpf 
                };
            }
            
            console.log(`   ✅ Matrícula encontrada (${tipoMatchMatricula}): ${matriculaEncontrada.matricula} - "${matriculaEncontrada.nome}"`);
            
            // Verificar se matrícula já foi usada
            const matriculaJaUsada = professoresExistentes.find(p => 
                p.matricula === matriculaEncontrada.matricula
            );
            
            if (matriculaJaUsada) {
                return {
                    success: false,
                    linha: linhaNumero,
                    erro: `Matrícula ${matriculaEncontrada.matricula} já usada por "${matriculaJaUsada.nome}"`,
                    nome: nome,
                    cpf: cpf
                };
            }
            
            // Verificar se CPF já está em uso
            const cpfJaUsado = professoresExistentes.find(u => u.cpf === cpf);
            
            if (cpfJaUsado) {
                return {
                    success: false,
                    linha: linhaNumero,
                    erro: `CPF ${cpf} já cadastrado para "${cpfJaUsado.nome}"`,
                    nome: nome,
                    cpf: cpf
                };
            }
            
            // ============================================
            // CRIAR PROFESSOR
            // ============================================
            console.log(`   🆕 Criando professor com matrícula ${matriculaEncontrada.matricula}`);
            
            const token = localStorage.getItem('auth_token');
            const email = `${cpf}@iemasaoluiscentro.net`;
            
            const createResponse = await fetch(`/api/admin/usuarios`, {
                method: 'POST',
                headers: {
                    'Authorization': `Bearer ${token}`,
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({
                    nome: nome.toUpperCase(),
                    email: email,
                    cpf: cpf,
                    telefone: '99999999999',
                    password: '123456',
                    role: 'professor',
                    ativo: true,
                    forcePasswordChange: true,
                    matricula: matriculaEncontrada.matricula
                })
            });
            
            const createData = await createResponse.json();
            
            if (!createData.success) {
                throw new Error(createData.error || 'Erro ao criar professor');
            }
            
            console.log(`   ✅ PROFESSOR CRIADO: "${nome}" com matrícula ${matriculaEncontrada.matricula}`);
            
            professoresExistentes.push({
                _id: createData.user.id,
                nome: createData.user.nome,
                email: createData.user.email,
                matricula: matriculaEncontrada.matricula,
                cpf: cpf,
                role: 'professor'
            });
            
            return {
                success: true,
                criado: true,
                linha: linhaNumero,
                professor: {
                    id: createData.user.id,
                    nome: createData.user.nome,
                    email: createData.user.email,
                    matricula: matriculaEncontrada.matricula
                },
                nome: nome,
                cpf: cpf,
                matricula: matriculaEncontrada.matricula,
                mensagem: `Professor criado (${tipoMatchMatricula})`
            };
            
        } catch (error) {
            console.error('❌ Erro ao processar professor:', error);
            return {
                success: false,
                linha: linhaNumero,
                erro: error.message,
                nome: linha['NOME'] || linha['Nome'] || linha['nome'] || '-',
                cpf: linha['CPF'] || linha['cpf'] || '-'
            };
        }
    },

    // ============ MOSTRAR RESULTADO UPLOAD PROFESSORES ============
    mostrarResultadoUploadProfessores(sucessos, naoEncontrados, erros, jaAtualizados, criados, resultados) {
        const modalBody = document.getElementById('modalBody');
        
        let naoEncontradosHtml = '';
        if (naoEncontrados > 0) {
            const naoEncontradosLista = resultados.filter(r => r.naoEncontrado === true);
            naoEncontradosHtml = `
                <div style="margin-top: 20px;">
                    <div style="background: #fef3c7; border-radius: 12px; padding: 15px;">
                        <h4 style="margin: 0 0 10px; color: #92400e;"><i class="fas fa-exclamation-triangle"></i> Não encontrados (${naoEncontrados})</h4>
                        <div style="max-height: 150px; overflow-y: auto; font-size: 13px;">
                            ${naoEncontradosLista.map(e => `
                                <div style="padding: 6px; border-bottom: 1px solid #fde68a;">
                                    <strong>Linha ${e.linha}:</strong> ${window.escHtml(e.nome)}
                                </div>
                            `).join('')}
                        </div>
                        <p style="margin: 10px 0 0; font-size: 12px; color: #92400e;">
                            <i class="fas fa-info-circle"></i> 
                            Estes nomes não estão cadastrados em <strong>Matrículas Autorizadas</strong>.
                        </p>
                    </div>
                </div>
            `;
        }
        
        let errosHtml = '';
        if (erros > 0) {
            const errosLista = resultados.filter(r => !r.success && !r.naoEncontrado);
            errosHtml = `
                <div style="margin-top: 20px;">
                    <div style="background: #fee2e2; border-radius: 12px; padding: 15px;">
                        <h4 style="margin: 0 0 10px; color: #dc2626;"><i class="fas fa-exclamation-circle"></i> Erros (${erros})</h4>
                        <div style="max-height: 150px; overflow-y: auto; font-size: 13px;">
                            ${errosLista.map(e => `
                                <div style="padding: 6px; border-bottom: 1px solid #fecaca;">
                                    <strong>Linha ${e.linha}:</strong> ${window.escHtml(e.nome || '-')} - ${e.erro}
                                </div>
                            `).join('')}
                        </div>
                    </div>
                </div>
            `;
        }
        
        modalBody.innerHTML = `
            <div style="padding: 20px; text-align: center;">
                <div style="width: 80px; height: 80px; background: ${(sucessos > 0 || criados > 0) ? '#3b82f6' : '#6b7280'}; border-radius: 50%; display: flex; align-items: center; justify-content: center; margin: 0 auto 20px;">
                    <i class="fas ${(sucessos > 0 || criados > 0) ? 'fa-check' : 'fa-info'}" style="font-size: 40px; color: white;"></i>
                </div>
                
                <h2 style="margin: 0 0 10px;">Processamento Concluído!</h2>
                
                <div style="display: grid; grid-template-columns: repeat(4, 1fr); gap: 12px; margin: 20px 0;">
                    <div style="background: #d1fae5; border-radius: 12px; padding: 15px;">
                        <div style="font-size: 28px; font-weight: bold; color: #065f46;">${criados}</div>
                        <div style="color: #065f46; font-size: 11px;">Criados</div>
                    </div>
                    <div style="background: #dbeafe; border-radius: 12px; padding: 15px;">
                        <div style="font-size: 28px; font-weight: bold; color: #1e40af;">${sucessos}</div>
                        <div style="color: #1e40af; font-size: 11px;">Atualizados</div>
                    </div>
                    <div style="background: #fef3c7; border-radius: 12px; padding: 15px;">
                        <div style="font-size: 28px; font-weight: bold; color: #92400e;">${naoEncontrados}</div>
                        <div style="color: #92400e; font-size: 11px;">Não encontrados</div>
                    </div>
                    <div style="background: #fee2e2; border-radius: 12px; padding: 15px;">
                        <div style="font-size: 28px; font-weight: bold; color: #991b1b;">${erros}</div>
                        <div style="color: #991b1b; font-size: 11px;">Erros</div>
                    </div>
                </div>
                
                ${naoEncontradosHtml}
                ${errosHtml}
                
                <div style="margin-top: 20px; display: flex; gap: 10px;">
                    <button onclick="admin.closeModal()" style="flex: 1; padding: 12px; background: #6b7280; color: white; border: none; border-radius: 12px; cursor: pointer; font-weight: 600;">
                        Fechar
                    </button>
                    ${(erros > 0 || naoEncontrados > 0) ? `
                        <button onclick="admin.baixarRelatorioProfessores(${JSON.stringify(resultados).replace(/"/g, '&quot;')})" style="flex: 1; padding: 12px; background: #3b82f6; color: white; border: none; border-radius: 12px; cursor: pointer; font-weight: 600;">
                            <i class="fas fa-download"></i> Baixar Relatório
                        </button>
                    ` : ''}
                </div>
            </div>
        `;
        
        document.getElementById('modalTitle').innerHTML = '<i class="fas fa-chart-bar"></i> Resultado do Upload';
        this.openModal();
    },

    // ============ BAIXAR RELATÓRIO PROFESSORES ============
    baixarRelatorioProfessores(resultados) {
        if (!resultados || resultados.length === 0) return;
        
        const wsData = [['Linha', 'Nome', 'CPF', 'Status', 'Mensagem']];
        
        resultados.forEach(r => {
            let status = '';
            let mensagem = '';
            
            if (r.success && r.jaAtualizado) {
                status = '✅ JÁ ATUALIZADO';
                mensagem = 'CPF já estava correto';
            } else if (r.success) {
                status = '✅ ATUALIZADO';
                mensagem = r.mensagem || 'CPF atualizado';
            } else if (r.naoEncontrado) {
                status = '⚠️ NÃO ENCONTRADO';
                mensagem = r.erro;
            } else {
                status = '❌ ERRO';
                mensagem = r.erro;
            }
            
            wsData.push([
                r.linha,
                r.nome || '-',
                r.cpf || '-',
                status,
                mensagem
            ]);
        });
        
        const wb = XLSX.utils.book_new();
        const ws = XLSX.utils.aoa_to_sheet(wsData);
        ws['!cols'] = [{wch:8}, {wch:45}, {wch:18}, {wch:20}, {wch:50}];
        XLSX.utils.book_append_sheet(wb, ws, 'Relatório');
        
        XLSX.writeFile(wb, `relatorio_professores_${new Date().toISOString().slice(0,19).replace(/:/g, '-')}.xlsx`);
        this.showToast('📥 Relatório baixado!', 'success');
    },

    // ============ REMOVER ARQUIVO EXCEL PROFESSORES ============
    removerArquivoExcelProfessores() {
        this.arquivoExcelProfessores = null;
        this.dadosExcelProfessores = null;
        document.getElementById('previewArquivoProfessores').style.display = 'none';
        document.getElementById('previewPlanilhaProfessores').style.display = 'none';
        document.getElementById('excelInputProfessores').value = '';
        
        const btnProcessar = document.getElementById('btnProcessarUploadProfessores');
        if (btnProcessar) {
            btnProcessar.disabled = true;
        }
    },

    // ============================================
    // 📧 VINCULAR EMAILS DE PROFESSORES (SEM TURMA)
    // ============================================

    abrirModalVincularEmailsProfessores() {
        const modalBody = document.getElementById('modalBody');
        
        modalBody.innerHTML = `
            <div class="vincular-emails-professores-container" style="max-width: 800px; margin: 0 auto;">
                <div style="text-align: center; margin-bottom: 25px;">
                    <div style="width: 70px; height: 70px; background: linear-gradient(135deg, #8b5cf6, #7c3aed); border-radius: 50%; display: flex; align-items: center; justify-content: center; margin: 0 auto;">
                        <i class="fas fa-envelope" style="font-size: 32px; color: white;"></i>
                    </div>
                    <h2 style="margin: 15px 0 5px;">Vincular Emails Institucionais</h2>
                    <p style="color: #6b7280;">Vincule emails institucionais aos professores cadastrados</p>
                    <p style="color: #10b981; font-size: 13px;"><i class="fas fa-magic"></i> Colunas: Nome, Email</p>
                </div>

                <!-- Download do Modelo -->
                <div style="background: #e6f7ff; border-radius: 16px; padding: 20px; margin-bottom: 20px;">
                    <div style="display: flex; align-items: center; gap: 15px; flex-wrap: wrap;">
                        <div style="width: 50px; height: 50px; background: #0d6efd; border-radius: 12px; display: flex; align-items: center; justify-content: center;">
                            <i class="fas fa-download" style="font-size: 24px; color: white;"></i>
                        </div>
                        <div style="flex: 1;">
                            <h4 style="margin: 0;">📥 Baixar Modelo de Emails</h4>
                            <p style="margin: 5px 0 0; font-size: 13px; color: #6b7280;">Colunas: Member Name, Member Email</p>
                        </div>
                        <button class="btn-primary" onclick="admin.baixarModeloExcelEmailsProfessores()" style="background: #0d6efd; padding: 10px 20px; white-space: nowrap;">
                            <i class="fas fa-download"></i> Baixar Modelo
                        </button>
                    </div>
                </div>

                <!-- Upload -->
                <div style="background: #f8fafc; border-radius: 16px; padding: 20px; margin-bottom: 20px;">
                    <div id="uploadAreaEmailsProfessores" 
                        style="border: 2px dashed #cbd5e0; border-radius: 16px; padding: 40px; text-align: center; cursor: pointer; transition: all 0.3s;"
                        onclick="document.getElementById('excelInputEmailsProfessores').click()"
                        ondrop="admin.handleDropExcelEmailsProfessores(event)"
                        ondragover="admin.handleDragOverExcelEmailsProfessores(event)"
                        ondragleave="admin.handleDragLeaveExcelEmailsProfessores(event)">
                        <i class="fas fa-cloud-upload-alt" style="font-size: 48px; color: #8b5cf6; margin-bottom: 15px;"></i>
                        <h4 style="margin: 0 0 5px;">Arraste ou clique para enviar</h4>
                        <p style="margin: 0; color: #6b7280;">Aceita arquivos com: Member Name, Member Email</p>
                    </div>
                    <input type="file" id="excelInputEmailsProfessores" style="display: none;" accept=".xlsx,.xls" onchange="admin.handleFileSelectExcelEmailsProfessores(event)">
                    
                    <div id="previewArquivoEmailsProfessores" style="display: none; margin-top: 20px; padding: 15px; background: #e5e7eb; border-radius: 12px;">
                        <div style="display: flex; align-items: center; gap: 15px;">
                            <i class="fas fa-file-excel" style="font-size: 40px; color: #8b5cf6;"></i>
                            <div style="flex: 1;">
                                <div><strong id="nomeArquivoExcelEmailsProfessores">-</strong></div>
                                <div><small id="tamanhoArquivoExcelEmailsProfessores">-</small></div>
                            </div>
                            <button onclick="admin.removerArquivoExcelEmailsProfessores()" style="background: #fee2e2; border: none; width: 32px; height: 32px; border-radius: 50%; cursor: pointer; color: #dc2626;">
                                <i class="fas fa-times"></i>
                            </button>
                        </div>
                    </div>
                </div>

                <!-- Preview da Planilha -->
                <div id="previewPlanilhaEmailsProfessores" style="display: none; background: #f8fafc; border-radius: 16px; padding: 20px; margin-bottom: 20px;">
                    <h4 style="margin: 0 0 15px;"><i class="fas fa-table"></i> Preview da Planilha</h4>
                    <div id="previewDadosEmailsProfessores" style="max-height: 200px; overflow-y: auto; border: 1px solid #e5e7eb; border-radius: 8px; padding: 10px; background: white; font-size: 12px;"></div>
                </div>

                <!-- Informações -->
                <div style="background: #fef3c7; border-radius: 16px; padding: 15px; margin-bottom: 20px;">
                    <div style="display: flex; gap: 10px;">
                        <i class="fas fa-info-circle" style="color: #f59e0b; font-size: 18px;"></i>
                        <div style="font-size: 13px; color: #92400e;">
                            <strong>📋 Como funciona:</strong>
                            <ul style="margin: 5px 0 0 20px;">
                                <li>O professor deve existir no sistema ou ter matrícula autorizada</li>
                                <li>O sistema buscará pelo <strong>NOME</strong> e atualizará o <strong>CPF</strong></li>
                                <li>Se o professor não existir mas tiver matrícula autorizada, ele será <strong>criado automaticamente</strong></li>
                                <li>Professores não encontrados serão reportados</li>
                            </ul>
                        </div>
                    </div>
                </div>

                <!-- 🔥 CARD DE CREDENCIAIS GERADAS -->
                <div style="background: linear-gradient(135deg, #dbeafe, #eff6ff); border-radius: 16px; padding: 18px; margin-bottom: 20px; border: 2px solid #3b82f6;">
                    <div style="display: flex; align-items: center; gap: 12px; margin-bottom: 12px;">
                        <div style="width: 40px; height: 40px; background: #3b82f6; border-radius: 10px; display: flex; align-items: center; justify-content: center;">
                            <i class="fas fa-key" style="color: white; font-size: 18px;"></i>
                        </div>
                        <div>
                            <strong style="color: #1e40af; font-size: 15px; display: block;">Credenciais Geradas Automaticamente</h4>
                            <small style="color: #3b82f6; font-size: 12px;">Ao criar um novo professor, estes dados são definidos</small>
                        </div>
                    </div>
                    
                    <div style="background: white; border-radius: 12px; padding: 15px; display: grid; grid-template-columns: 1fr 1fr; gap: 12px;">
                        <div>
                            <div style="font-size: 11px; color: #6b7280; margin-bottom: 4px; text-transform: uppercase; font-weight: 600;">
                                <i class="fas fa-envelope"></i> Email
                            </div>
                            <div style="font-family: monospace; font-size: 13px; color: #1e40af; font-weight: 600; background: #eff6ff; padding: 6px 10px; border-radius: 6px;">
                                CPF@iemasaoluiscentro.net
                            </div>
                        </div>
                        <div>
                            <div style="font-size: 11px; color: #6b7280; margin-bottom: 4px; text-transform: uppercase; font-weight: 600;">
                                <i class="fas fa-lock"></i> Senha Padrão
                            </div>
                            <div style="font-family: monospace; font-size: 16px; color: #1e40af; font-weight: 700; background: #eff6ff; padding: 6px 10px; border-radius: 6px; letter-spacing: 3px;">
                                123456
                            </div>
                        </div>
                        <div>
                            <div style="font-size: 11px; color: #6b7280; margin-bottom: 4px; text-transform: uppercase; font-weight: 600;">
                                <i class="fas fa-phone"></i> Telefone
                            </div>
                            <div style="font-family: monospace; font-size: 13px; color: #1e40af; font-weight: 600; background: #eff6ff; padding: 6px 10px; border-radius: 6px;">
                                99999999999
                            </div>
                        </div>
                        <div>
                            <div style="font-size: 11px; color: #6b7280; margin-bottom: 4px; text-transform: uppercase; font-weight: 600;">
                                <i class="fas fa-hashtag"></i> Matrícula
                            </div>
                            <div style="font-family: monospace; font-size: 13px; color: #1e40af; font-weight: 600; background: #eff6ff; padding: 6px 10px; border-radius: 6px;">
                                Autorizada
                            </div>
                        </div>
                    </div>

                    <div style="margin-top: 12px; padding: 10px 12px; background: #fef3c7; border-radius: 8px; display: flex; align-items: flex-start; gap: 10px; border-left: 4px solid #f59e0b;">
                        <i class="fas fa-exclamation-triangle" style="color: #f59e0b; font-size: 16px; margin-top: 2px;"></i>
                        <div style="font-size: 12px; color: #92400e; line-height: 1.5;">
                            <strong>⚠️ Troca de Senha Obrigatória</strong><br>
                            No <strong>primeiro login</strong>, o professor será redirecionado para criar uma nova senha pessoal. Só depois conseguirá acessar o sistema.
                        </div>
                    </div>

                    <div style="margin-top: 10px; padding: 10px 12px; background: #ecfdf5; border-radius: 8px; display: flex; align-items: flex-start; gap: 10px; border-left: 4px solid #10b981;">
                        <i class="fas fa-lightbulb" style="color: #10b981; font-size: 16px; margin-top: 2px;"></i>
                        <div style="font-size: 12px; color: #065f46; line-height: 1.5;">
                            <strong>💡 Dica:</strong> Compartilhe o link de acesso e a senha padrão com os professores:<br>
                            <code style="background: white; padding: 2px 6px; border-radius: 4px; font-size: 11px;">/login.html</code>
                            &nbsp;→&nbsp;
                            <code style="background: white; padding: 2px 6px; border-radius: 4px; font-size: 11px;">123456</code>
                        </div>
                    </div>
                </div>

                <!-- Progresso -->
                <div id="progressoVincularEmailsProfessores" style="display: none; margin-bottom: 20px;">
                    <div style="display: flex; justify-content: space-between; margin-bottom: 5px;">
                        <span><i class="fas fa-spinner fa-spin"></i> Processando...</span>
                        <span id="progressoPercentualVincularEmailsProfessores">0%</span>
                    </div>
                    <div style="height: 8px; background: #e5e7eb; border-radius: 4px; overflow: hidden;">
                        <div id="progressoBarraVincularEmailsProfessores" style="height: 100%; background: linear-gradient(90deg, #8b5cf6, #7c3aed); width: 0%; transition: width 0.3s;"></div>
                    </div>
                </div>

                <!-- Botões -->
                <div style="display: flex; gap: 12px;">
                    <button onclick="admin.closeModal()" style="flex: 1; padding: 12px; background: #6b7280; color: white; border: none; border-radius: 12px; cursor: pointer; font-weight: 600;">
                        Cancelar
                    </button>
                    <button id="btnVincularEmailsProfessores" onclick="admin.processarVincularEmailsProfessores()" style="flex: 1; padding: 12px; background: linear-gradient(135deg, #8b5cf6, #7c3aed); color: white; border: none; border-radius: 12px; cursor: pointer; font-weight: 600;" disabled>
                        <i class="fas fa-link"></i> Vincular Emails
                    </button>
                </div>
            </div>

            <style>
                .vincular-emails-professores-container {
                    max-height: 80vh;
                    overflow-y: auto;
                    padding: 5px;
                }
                #uploadAreaEmailsProfessores.drag-over {
                    border-color: #8b5cf6 !important;
                    background: #f3e8ff !important;
                }
            </style>
        `;
        
        document.getElementById('modalTitle').innerHTML = '<i class="fas fa-envelope"></i> Vincular Emails - Professores';
        this.configurarModal({ hideSave: true });
        
        this.arquivoExcelEmailsProfessores = null;
        this.dadosExcelEmailsProfessores = null;
        this.openModal();
    },

    // ============ BAIXAR MODELO EXCEL DE EMAILS ============
    baixarModeloExcelEmailsProfessores() {
        const dados = [
            ['Member Name', 'Member Email', 'Member Role', 'Member Type'],
            ['ADRIANA DINIZ AZEVEDO', 'adriana.azevedo@iemasaoluiscentro.net', 'MEMBER', 'USER'],
            ['ADRIANNE DE CÁSSIA DE ASSUNÇÃO VELOZO', 'adrianne.velozo@iemasaoluiscentro.net', 'MEMBER', 'USER'],
            ['ALAN JHONES DA SILVA SANTOS', 'alan.santos@iemasaoluiscentro.net', 'MEMBER', 'USER']
        ];
        
        const wb = XLSX.utils.book_new();
        const ws = XLSX.utils.aoa_to_sheet(dados);
        ws['!cols'] = [{wch:45}, {wch:50}, {wch:12}, {wch:10}];
        XLSX.utils.book_append_sheet(wb, ws, 'Members');
        
        const instrucoesData = [
            ['INSTRUÇÕES PARA VINCULAR EMAILS AOS PROFESSORES'],
            [''],
            ['Colunas:'],
            ['Member Name - Nome do professor (DEVE SER IDÊNTICO ao cadastro)'],
            ['Member Email - Email institucional a ser vinculado'],
            ['Member Role - Mantenha como MEMBER'],
            ['Member Type - Mantenha como USER'],
            [''],
            ['O sistema irá vincular cada email ao professor correspondente pelo nome.'],
            ['Professores não encontrados serão reportados.']
        ];
        
        const wsInstrucoes = XLSX.utils.aoa_to_sheet(instrucoesData);
        wsInstrucoes['!cols'] = [{wch:70}];
        XLSX.utils.book_append_sheet(wb, wsInstrucoes, 'Instruções');
        
        XLSX.writeFile(wb, 'modelo_emails_professores.xlsx');
        this.showToast('✅ Modelo baixado!', 'success');
    },

    // ============ HANDLERS ============
    async handleFileSelectExcelEmailsProfessores(event) {
        const files = event.target.files;
        if (files.length > 0) {
            await this.processarArquivoExcelEmailsProfessores(files[0]);
        }
    },

    async handleDropExcelEmailsProfessores(event) {
        event.preventDefault();
        event.currentTarget.classList.remove('drag-over');
        const files = event.dataTransfer.files;
        if (files.length > 0) {
            await this.processarArquivoExcelEmailsProfessores(files[0]);
        }
    },

    handleDragOverExcelEmailsProfessores(event) {
        event.preventDefault();
        event.currentTarget.classList.add('drag-over');
    },

    handleDragLeaveExcelEmailsProfessores(event) {
        event.preventDefault();
        event.currentTarget.classList.remove('drag-over');
    },

    // ============ PROCESSAR ARQUIVO EXCEL DE EMAILS ============
    async processarArquivoExcelEmailsProfessores(file) {
        const extensoes = ['xlsx', 'xls'];
        const ext = file.name.split('.').pop().toLowerCase();
        
        if (!extensoes.includes(ext)) {
            this.showToast('❌ Tipo de arquivo não suportado. Use .xlsx ou .xls', 'error');
            return;
        }
        
        if (file.size > 10 * 1024 * 1024) {
            this.showToast('❌ Arquivo muito grande. Máximo 10MB.', 'error');
            return;
        }
        
        this.arquivoExcelEmailsProfessores = file;
        
        if (typeof XLSX === 'undefined') {
            this.showToast('🔄 Carregando biblioteca...', 'info');
            await this.carregarBibliotecaXLSX();
        }
        
        try {
            const data = await file.arrayBuffer();
            const workbook = XLSX.read(data);
            const primeiraSheet = workbook.Sheets[workbook.SheetNames[0]];
            const jsonData = XLSX.utils.sheet_to_json(primeiraSheet);
            
            // Mapear os dados para extrair Nome e Email
            this.dadosExcelEmailsProfessores = jsonData.map(row => ({
                nome: row['Member Name'] || row['Nome'] || row['nome'] || row['name'] || Object.values(row)[0] || '',
                email: row['Member Email'] || row['Email'] || row['email'] || Object.values(row)[1] || ''
            })).filter(item => item.nome && item.email);
            
            document.getElementById('previewArquivoEmailsProfessores').style.display = 'block';
            document.getElementById('nomeArquivoExcelEmailsProfessores').textContent = file.name;
            document.getElementById('tamanhoArquivoExcelEmailsProfessores').textContent = `${(file.size / 1024).toFixed(2)} KB`;
            
            this.mostrarPreviewDadosEmailsProfessores(this.dadosExcelEmailsProfessores);
            document.getElementById('previewPlanilhaEmailsProfessores').style.display = 'block';
            
            const btnVincular = document.getElementById('btnVincularEmailsProfessores');
            if (btnVincular) btnVincular.disabled = false;
            
            this.showToast(`✅ Arquivo carregado! ${this.dadosExcelEmailsProfessores.length} registros encontrados.`, 'success');
            
        } catch (error) {
            console.error('❌ Erro ao ler arquivo:', error);
            this.showToast('❌ Erro ao ler arquivo: ' + error.message, 'error');
        }
    },

    // ============ MOSTRAR PREVIEW DADOS EMAILS ============
    mostrarPreviewDadosEmailsProfessores(dados) {
        const container = document.getElementById('previewDadosEmailsProfessores');
        if (!container || !dados || dados.length === 0) return;
        
        const qtdPreview = Math.min(5, dados.length);
        const previewData = dados.slice(0, qtdPreview);
        
        let html = '<table style="width: 100%; border-collapse: collapse;">';
        html += '<thead><tr style="background: #f1f5f9;">';
        html += '<th style="padding: 8px; text-align: left;">Nome do Professor</th>';
        html += '<th style="padding: 8px; text-align: left;">Email Institucional</th>';
        html += '</tr></thead><tbody>';
        
        previewData.forEach(item => {
            html += '<tr>';
            html += `<td style="padding: 6px; border-bottom: 1px solid #f0f0f0;">${window.escHtml(item.nome)}</td>`;
            html += `<td style="padding: 6px; border-bottom: 1px solid #f0f0f0;">${item.email}</td>`;
            html += '</tr>';
        });
        
        html += '</tbody></table>';
        
        if (dados.length > 5) {
            html += `<p style="margin-top: 8px; font-size: 11px; color: #6b7280; text-align: center;">+ ${dados.length - 5} registros...</p>`;
        }
        
        container.innerHTML = html;
    },

    // ============ PROCESSAR VÍNCULO DE EMAILS ============
    async processarVincularEmailsProfessores() {
        if (!this.dadosExcelEmailsProfessores || this.dadosExcelEmailsProfessores.length === 0) {
            this.showToast('❌ Nenhum arquivo de emails carregado', 'error');
            return;
        }
        
        const progressoDiv = document.getElementById('progressoVincularEmailsProfessores');
        const progressoBarra = document.getElementById('progressoBarraVincularEmailsProfessores');
        const progressoPercentual = document.getElementById('progressoPercentualVincularEmailsProfessores');
        
        progressoDiv.style.display = 'block';
        progressoBarra.style.width = '5%';
        progressoPercentual.textContent = '5%';
        
        try {
            // Buscar todos os professores
            const token = localStorage.getItem('auth_token');
            const response = await fetch(`/api/admin/usuarios?role=professor&limit=1000`, {
                headers: { 'Authorization': `Bearer ${token}` }
            });
            
            const data = await response.json();
            
            if (!data.success || !data.usuarios) {
                throw new Error('Erro ao buscar professores do sistema');
            }
            
            const professoresExistentes = data.usuarios;
            console.log(`📚 ${professoresExistentes.length} professores encontrados no sistema`);
            
            const resultados = [];
            let sucessos = 0;
            let naoEncontrados = 0;
            let erros = 0;
            
            for (let i = 0; i < this.dadosExcelEmailsProfessores.length; i++) {
                const item = this.dadosExcelEmailsProfessores[i];
                const resultado = await this.vincularEmailProfessor(item, professoresExistentes, i + 1);
                resultados.push(resultado);
                
                if (resultado.success) sucessos++;
                else if (resultado.naoEncontrado) naoEncontrados++;
                else erros++;
                
                const percentual = 5 + ((i + 1) / this.dadosExcelEmailsProfessores.length) * 90;
                progressoBarra.style.width = `${percentual}%`;
                progressoPercentual.textContent = `${i + 1} de ${this.dadosExcelEmailsProfessores.length} (${Math.round(percentual)}%)`;
            }
            
            progressoBarra.style.width = '100%';
            progressoPercentual.textContent = '100%';
            
            this.mostrarResultadoVincularEmailsProfessores(sucessos, naoEncontrados, erros, resultados);
            
            if (sucessos > 0) {
                await this.loadUsuarios();
                await this.carregarDadosReais();
            }
            
        } catch (error) {
            console.error('❌ Erro:', error);
            this.showToast('❌ Erro ao processar: ' + error.message, 'error');
            progressoDiv.style.display = 'none';
        }
    },

    // ============ VINCULAR EMAIL A UM PROFESSOR ============
    async vincularEmailProfessor(item, professoresExistentes, linhaNumero) {
        try {
            const nomePlanilha = item.nome;
            const emailPlanilha = item.email;
            
            if (!nomePlanilha) {
                return { success: false, linha: linhaNumero, erro: 'Nome vazio na planilha' };
            }
            
            if (!emailPlanilha) {
                return { success: false, linha: linhaNumero, erro: 'Email vazio na planilha', nome: nomePlanilha };
            }
            
            if (!this.validarEmail(emailPlanilha)) {
                return { success: false, linha: linhaNumero, erro: `Email inválido: ${emailPlanilha}`, nome: nomePlanilha };
            }
            
            // Normalizar nome para comparação
            const normalizarNome = (str) => {
                return str
                    .toString()
                    .toLowerCase()
                    .normalize('NFD')
                    .replace(/[\u0300-\u036f]/g, '')
                    .replace(/\s+/g, ' ')
                    .trim();
            };
            
            const nomeNormalizadoPlanilha = normalizarNome(nomePlanilha);
            
            // Buscar professor pelo nome
            let professor = professoresExistentes.find(u => 
                normalizarNome(u.nome) === nomeNormalizadoPlanilha
            );
            
            // Tentar com nome sem espaços duplicados
            if (!professor) {
                const nomeSemEspacos = nomeNormalizadoPlanilha.replace(/\s+/g, '');
                professor = professoresExistentes.find(u => {
                    const nomeUserSemEspacos = normalizarNome(u.nome).replace(/\s+/g, '');
                    return nomeUserSemEspacos === nomeSemEspacos;
                });
            }
            
            if (!professor) {
                return { 
                    success: false, 
                    linha: linhaNumero, 
                    naoEncontrado: true, 
                    erro: `Professor "${nomePlanilha}" não encontrado`,
                    nome: nomePlanilha 
                };
            }
            
            // Verificar se o email já está sendo usado por outro usuário
            const emailEmUso = professoresExistentes.find(u => 
                u.email && u.email.toLowerCase() === emailPlanilha.toLowerCase() && 
                u._id !== professor._id
            );
            
            if (emailEmUso) {
                return { 
                    success: false, 
                    linha: linhaNumero, 
                    erro: `Email ${emailPlanilha} já está em uso por ${emailEmUso.nome}`,
                    nome: nomePlanilha 
                };
            }
            
            // Verificar se o email já é o mesmo
            if (professor.email && professor.email.toLowerCase() === emailPlanilha.toLowerCase()) {
                return {
                    success: true,
                    linha: linhaNumero,
                    jaAtualizado: true,
                    nome: professor.nome,
                    email: emailPlanilha,
                    mensagem: 'Email já estava vinculado'
                };
            }
            
            // 🔥 ATUALIZAR EMAIL DO PROFESSOR
            const token = localStorage.getItem('auth_token');
            const updateResponse = await fetch(`/api/admin/usuarios/${professor._id}`, {
                method: 'PUT',
                headers: {
                    'Authorization': `Bearer ${token}`,
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({ email: emailPlanilha })
            });
            
            const updateData = await updateResponse.json();
            
            if (!updateData.success) {
                throw new Error(updateData.error || 'Erro ao atualizar email');
            }
            
            console.log(`✅ Email ${emailPlanilha} vinculado a ${professor.nome}`);
            
            // Atualizar no array local
            const idx = professoresExistentes.findIndex(p => p._id === professor._id);
            if (idx !== -1) {
                professoresExistentes[idx].email = emailPlanilha;
            }
            
            return {
                success: true,
                linha: linhaNumero,
                professor: {
                    id: professor._id,
                    nome: professor.nome,
                    matricula: professor.matricula
                },
                nome: professor.nome,
                email: emailPlanilha,
                mensagem: 'Email vinculado com sucesso!'
            };
            
        } catch (error) {
            console.error('❌ Erro ao vincular email:', error);
            return {
                success: false,
                linha: linhaNumero,
                erro: error.message,
                nome: item.nome || '-'
            };
        }
    },

    // ============ VALIDAR EMAIL ============
    validarEmail(email) {
        const regex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
        return regex.test(email);
    },

    // ============ MOSTRAR RESULTADO VINCULAR EMAILS ============
    mostrarResultadoVincularEmailsProfessores(sucessos, naoEncontrados, erros, resultados) {
        const modalBody = document.getElementById('modalBody');
        
        let naoEncontradosHtml = '';
        if (naoEncontrados > 0) {
            const naoEncontradosLista = resultados.filter(r => r.naoEncontrado === true);
            naoEncontradosHtml = `
                <div style="margin-top: 20px;">
                    <div style="background: #fef3c7; border-radius: 12px; padding: 15px;">
                        <h4 style="margin: 0 0 10px; color: #92400e;"><i class="fas fa-exclamation-triangle"></i> Professores não encontrados (${naoEncontrados})</h4>
                        <div style="max-height: 150px; overflow-y: auto; font-size: 13px;">
                            ${naoEncontradosLista.map(e => `
                                <div style="padding: 6px; border-bottom: 1px solid #fde68a;">
                                    <strong>Linha ${e.linha}:</strong> ${window.escHtml(e.nome)}
                                </div>
                            `).join('')}
                        </div>
                    </div>
                </div>
            `;
        }
        
        let errosHtml = '';
        if (erros > 0) {
            const errosLista = resultados.filter(r => !r.success && !r.naoEncontrado);
            errosHtml = `
                <div style="margin-top: 20px;">
                    <div style="background: #fee2e2; border-radius: 12px; padding: 15px;">
                        <h4 style="margin: 0 0 10px; color: #dc2626;"><i class="fas fa-exclamation-circle"></i> Erros (${erros})</h4>
                        <div style="max-height: 150px; overflow-y: auto; font-size: 13px;">
                            ${errosLista.map(e => `
                                <div style="padding: 6px; border-bottom: 1px solid #fecaca;">
                                    <strong>Linha ${e.linha}:</strong> ${window.escHtml(e.nome || '-')} - ${e.erro}
                                </div>
                            `).join('')}
                        </div>
                    </div>
                </div>
            `;
        }
        
        modalBody.innerHTML = `
            <div style="padding: 20px; text-align: center;">
                <div style="width: 80px; height: 80px; background: ${sucessos > 0 ? '#8b5cf6' : '#6b7280'}; border-radius: 50%; display: flex; align-items: center; justify-content: center; margin: 0 auto 20px;">
                    <i class="fas ${sucessos > 0 ? 'fa-envelope' : 'fa-info'}" style="font-size: 40px; color: white;"></i>
                </div>
                
                <h2 style="margin: 0 0 10px;">Vinculação Concluída!</h2>
                
                <div style="display: grid; grid-template-columns: repeat(3, 1fr); gap: 15px; margin: 20px 0;">
                    <div style="background: #ede9fe; border-radius: 12px; padding: 15px;">
                        <div style="font-size: 32px; font-weight: bold; color: #6d28d9;">${sucessos}</div>
                        <div style="color: #6d28d9; font-size: 12px;">Vinculados</div>
                    </div>
                    <div style="background: #fef3c7; border-radius: 12px; padding: 15px;">
                        <div style="font-size: 32px; font-weight: bold; color: #92400e;">${naoEncontrados}</div>
                        <div style="color: #92400e; font-size: 12px;">Não encontrados</div>
                    </div>
                    <div style="background: #fee2e2; border-radius: 12px; padding: 15px;">
                        <div style="font-size: 32px; font-weight: bold; color: #991b1b;">${erros}</div>
                        <div style="color: #991b1b; font-size: 12px;">Erros</div>
                    </div>
                </div>
                
                ${naoEncontradosHtml}
                ${errosHtml}
                
                <div style="margin-top: 20px; display: flex; gap: 10px;">
                    <button onclick="admin.closeModal()" style="flex: 1; padding: 12px; background: #6b7280; color: white; border: none; border-radius: 12px; cursor: pointer; font-weight: 600;">
                        Fechar
                    </button>
                    ${(erros > 0 || naoEncontrados > 0) ? `
                        <button onclick="admin.baixarRelatorioEmailsProfessores(${JSON.stringify(resultados).replace(/"/g, '&quot;')})" style="flex: 1; padding: 12px; background: #8b5cf6; color: white; border: none; border-radius: 12px; cursor: pointer; font-weight: 600;">
                            <i class="fas fa-download"></i> Baixar Relatório
                        </button>
                    ` : ''}
                </div>
            </div>
        `;
        
        document.getElementById('modalTitle').innerHTML = '<i class="fas fa-chart-bar"></i> Resultado da Vinculação';
        this.openModal();
    },

    // ============ BAIXAR RELATÓRIO EMAILS PROFESSORES ============
    baixarRelatorioEmailsProfessores(resultados) {
        if (!resultados || resultados.length === 0) return;
        
        const wsData = [['Linha', 'Nome', 'Email', 'Status', 'Mensagem']];
        
        resultados.forEach(r => {
            let status = '';
            let mensagem = '';
            
            if (r.success && r.jaAtualizado) {
                status = '✅ JÁ VINCULADO';
                mensagem = 'Email já estava vinculado';
            } else if (r.success) {
                status = '✅ VINCULADO';
                mensagem = r.mensagem || 'Email vinculado';
            } else if (r.naoEncontrado) {
                status = '⚠️ NÃO ENCONTRADO';
                mensagem = r.erro;
            } else {
                status = '❌ ERRO';
                mensagem = r.erro;
            }
            
            wsData.push([
                r.linha,
                r.nome || '-',
                r.email || '-',
                status,
                mensagem
            ]);
        });
        
        const wb = XLSX.utils.book_new();
        const ws = XLSX.utils.aoa_to_sheet(wsData);
        ws['!cols'] = [{wch:8}, {wch:45}, {wch:50}, {wch:20}, {wch:50}];
        XLSX.utils.book_append_sheet(wb, ws, 'Relatório');
        
        XLSX.writeFile(wb, `relatorio_emails_professores_${new Date().toISOString().slice(0,19).replace(/:/g, '-')}.xlsx`);
        this.showToast('📥 Relatório baixado!', 'success');
    },

    // ============ REMOVER ARQUIVO EMAILS ============
    removerArquivoExcelEmailsProfessores() {
        this.arquivoExcelEmailsProfessores = null;
        this.dadosExcelEmailsProfessores = null;
        document.getElementById('previewArquivoEmailsProfessores').style.display = 'none';
        document.getElementById('previewPlanilhaEmailsProfessores').style.display = 'none';
        document.getElementById('excelInputEmailsProfessores').value = '';
        
        const btnVincular = document.getElementById('btnVincularEmailsProfessores');
        if (btnVincular) {
            btnVincular.disabled = true;
        }
    },

    // ============================================
    // 🏫 GERENCIAR TURMAS - INATIVAR/EXCLUIR ALUNOS
    // ============================================

    abrirModalGerenciarTurmas() {
        const modalBody = document.getElementById('modalBody');
        
        modalBody.innerHTML = `
            <div class="gerenciar-turmas-container" style="max-width: 750px; margin: 0 auto;">
                <!-- Cabeçalho -->
                <div style="text-align: center; margin-bottom: 25px;">
                    <div style="width: 70px; height: 70px; background: linear-gradient(135deg, #f59e0b, #d97706); border-radius: 50%; display: flex; align-items: center; justify-content: center; margin: 0 auto;">
                        <i class="fas fa-school" style="font-size: 32px; color: white;"></i>
                    </div>
                    <h2 style="margin: 15px 0 5px;">Gerenciar Turmas</h2>
                    <p style="color: #6b7280;">Selecione uma turma para inativar, excluir ou mover alunos para outra turma</p>
                </div>

                <!-- Seleção de Turma -->
                <div style="background: #f8fafc; border-radius: 16px; padding: 20px; margin-bottom: 20px;">
                    <label style="display: block; margin-bottom: 8px; font-weight: 600;">
                        <i class="fas fa-users"></i> Selecione a Turma
                    </label>
                    <div class="select-wrapper" style="position: relative;">
                        <select id="selectTurmaGerenciar" class="form-control" style="width: 100%; padding: 12px; border-radius: 10px; border: 2px solid #e5e7eb; background: white;" onchange="admin.carregarAlunosPorTurma()">
                            <option value="">-- Carregando turmas... --</option>
                        </select>
                        <i class="fas fa-chevron-down" style="position: absolute; right: 15px; top: 50%; transform: translateY(-50%); color: #9ca3af; pointer-events: none;"></i>
                    </div>
                </div>

                <!-- Estatísticas da Turma -->
                <div id="estatisticasTurma" style="display: none; background: #f0fdf4; border-radius: 16px; padding: 20px; margin-bottom: 20px;">
                    <div style="display: grid; grid-template-columns: repeat(3, 1fr); gap: 15px;">
                        <div style="text-align: center;">
                            <div style="font-size: 28px; font-weight: bold; color: #10b981;" id="totalAlunosTurma">0</div>
                            <div style="font-size: 12px; color: #6b7280;">Total de Alunos</div>
                        </div>
                        <div style="text-align: center;">
                            <div style="font-size: 28px; font-weight: bold; color: #f59e0b;" id="alunosAtivosTurma">0</div>
                            <div style="font-size: 12px; color: #6b7280;">Ativos</div>
                        </div>
                        <div style="text-align: center;">
                            <div style="font-size: 28px; font-weight: bold; color: #ef4444;" id="alunosInativosTurma">0</div>
                            <div style="font-size: 12px; color: #6b7280;">Inativos</div>
                        </div>
                    </div>
                </div>

                <!-- Lista de Alunos -->
                <div id="listaAlunosTurma" style="display: none; background: white; border-radius: 16px; border: 1px solid #e5e7eb; overflow: hidden; margin-bottom: 20px;">
                    <!-- Cabeçalho da lista com controles -->
                    <div style="background: #f8fafc; padding: 15px 20px; border-bottom: 1px solid #e5e7eb; display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 10px;">
                        <div style="display: flex; align-items: center; gap: 12px;">
                            <i class="fas fa-list" style="color: #f59e0b;"></i>
                            <h4 style="margin: 0; font-size: 16px; font-weight: 600;">Alunos da Turma</h4>
                            <span id="selecionadosCount" style="background: #e5e7eb; padding: 2px 10px; border-radius: 30px; font-size: 12px; font-weight: 500;">0 selecionado(s)</span>
                        </div>
                        <div style="display: flex; gap: 8px;">
                            <button onclick="admin.selecionarTodosAlunosGerenciar()" style="background: #e5e7eb; border: none; padding: 6px 16px; border-radius: 8px; cursor: pointer; font-size: 12px; font-weight: 500; display: flex; align-items: center; gap: 5px; transition: all 0.2s;" onmouseover="this.style.background='#d1d5db'" onmouseout="this.style.background='#e5e7eb'">
                                <i class="fas fa-check-double"></i> Todos
                            </button>
                            <button onclick="admin.desselecionarTodosAlunosGerenciar()" style="background: #e5e7eb; border: none; padding: 6px 16px; border-radius: 8px; cursor: pointer; font-size: 12px; font-weight: 500; display: flex; align-items: center; gap: 5px; transition: all 0.2s;" onmouseover="this.style.background='#d1d5db'" onmouseout="this.style.background='#e5e7eb'">
                                <i class="fas fa-times"></i> Nenhum
                            </button>
                        </div>
                    </div>
                    
                    <!-- Lista de alunos -->
                    <div id="alunosListContainer" style="max-height: 350px; overflow-y: auto;">
                        <div style="text-align: center; padding: 40px; color: #9ca3af;">
                            <i class="fas fa-spinner fa-spin"></i> Carregando alunos...
                        </div>
                    </div>
                </div>

                <!-- NOVA SEÇÃO: Mover/Editar Turma dos Alunos -->
                <div id="secaoMoverAlunos" style="display: none; background: linear-gradient(135deg, #667eea15, #764ba215); border-radius: 16px; padding: 20px; margin-bottom: 20px; border: 2px solid #667eea30;">
                    <div style="display: flex; align-items: center; gap: 12px; margin-bottom: 15px;">
                        <i class="fas fa-exchange-alt" style="color: #667eea; font-size: 24px;"></i>
                        <h3 style="margin: 0; font-size: 18px;">Editar Turma / Mover Alunos</h3>
                    </div>
                    
                    <div style="display: grid; gap: 15px;">
                        <!-- Opção de mover selecionados ou toda turma -->
                        <div style="display: flex; gap: 15px; margin-bottom: 10px; flex-wrap: wrap;">
                            <label style="display: flex; align-items: center; gap: 8px; cursor: pointer;">
                                <input type="radio" name="moverOpcao" value="selecionados" checked onchange="admin.atualizarUIMoverAlunos()">
                                <span>Mover alunos selecionados</span>
                            </label>
                            <label style="display: flex; align-items: center; gap: 8px; cursor: pointer;">
                                <input type="radio" name="moverOpcao" value="todos" onchange="admin.atualizarUIMoverAlunos()">
                                <span>Mover TODOS os alunos da turma</span>
                            </label>
                        </div>
                        
                        <!-- Select para nova turma -->
                        <div>
                            <label style="display: block; margin-bottom: 8px; font-weight: 600;">
                                <i class="fas fa-arrow-right"></i> Mover para a Turma:
                            </label>
                            <div class="select-wrapper" style="position: relative;">
                                <select id="selectNovaTurma" onchange="admin.alternarCamposNovaTurma()" class="form-control" style="width: 100%; padding: 12px; border-radius: 10px; border: 2px solid #e5e7eb; background: white;">
                                    <option value="">-- Selecione a turma de destino --</option>
                                </select>
                                <i class="fas fa-chevron-down" style="position: absolute; right: 15px; top: 50%; transform: translateY(-50%); color: #9ca3af; pointer-events: none;"></i>
                            </div>
                            <div id="camposNovaTurma" style="display: none; margin-top: 12px;">
                                <label for="novaTurmaInput">Código da nova turma *</label>
                                <input type="text" id="novaTurmaInput" maxlength="3" inputmode="numeric" placeholder="Ex: 205 (2º ano, turma 05)" style="width: 100%; box-sizing: border-box; padding: 12px; border-radius: 10px; border: 2px solid #e5e7eb; background: white; color: #111827; margin: 6px 0 12px;">
                                <label for="novaTurmaCurso">Curso</label>
                                <select id="novaTurmaCurso" style="width: 100%; box-sizing: border-box; padding: 12px; border-radius: 10px; border: 2px solid #e5e7eb; background: white; color: #111827; margin: 6px 0 12px;"></select>
                            </div>
                        </div>
                        
                        <!-- Botão de mover -->
                        <button id="btnMoverAlunos" onclick="admin.moverAlunosParaTurma()" style="padding: 14px; background: linear-gradient(135deg, #667eea, #764ba2); color: white; border: none; border-radius: 12px; cursor: pointer; font-weight: 600; display: flex; align-items: center; justify-content: center; gap: 8px; transition: all 0.2s;" onmouseover="this.style.opacity='0.9'" onmouseout="this.style.opacity='1'">
                            <i class="fas fa-exchange-alt"></i> Mover Alunos
                        </button>
                    </div>
                </div>

                <!-- Progressão de Ano Rápida -->
                <div id="secaoProgressaoAno" style="display: none; background: linear-gradient(135deg, #10b98115, #05966915); border-radius: 16px; padding: 20px; margin-bottom: 20px; border: 2px solid #10b98130;">
                    <div style="display: flex; align-items: center; gap: 12px; margin-bottom: 15px;">
                        <i class="fas fa-calendar-alt" style="color: #10b981; font-size: 24px;"></i>
                        <h3 style="margin: 0; font-size: 18px;">Progressão de Ano Letivo</h3>
                    </div>
                    
                    <div style="display: grid; gap: 15px;">
                        <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 10px;">
                            <button onclick="admin.progredirAno('1° Ano', '2° Ano')" style="padding: 12px; background: #10b981; color: white; border: none; border-radius: 10px; cursor: pointer; font-weight: 600; display: flex; align-items: center; justify-content: center; gap: 8px;" onmouseover="this.style.background='#059669'" onmouseout="this.style.background='#10b981'">
                                <i class="fas fa-arrow-right"></i> 1° Ano → 2° Ano
                            </button>
                            <button onclick="admin.progredirAno('2° Ano', '3° Ano')" style="padding: 12px; background: #10b981; color: white; border: none; border-radius: 10px; cursor: pointer; font-weight: 600; display: flex; align-items: center; justify-content: center; gap: 8px;" onmouseover="this.style.background='#059669'" onmouseout="this.style.background='#10b981'">
                                <i class="fas fa-arrow-right"></i> 2° Ano → 3° Ano
                            </button>
                        </div>
                        <div style="font-size: 12px; color: #6b7280; text-align: center;">
                            <i class="fas fa-info-circle"></i> Move TODOS os alunos da turma selecionada para a nova turma
                        </div>
                    </div>
                </div>

                <!-- Ações em Massa (para alunos selecionados) -->
                <div id="acoesMassa" style="display: none; gap: 12px; margin-bottom: 20px;">
                    <button id="btnInativarSelecionados" onclick="admin.inativarAlunosSelecionados()" style="flex: 1; padding: 14px; background: #f59e0b; color: white; border: none; border-radius: 12px; cursor: pointer; font-weight: 600; display: flex; align-items: center; justify-content: center; gap: 8px; transition: all 0.2s;" onmouseover="this.style.background='#d97706'" onmouseout="this.style.background='#f59e0b'">
                        <i class="fas fa-pause-circle"></i> Inativar Selecionados
                    </button>
                    <button id="btnExcluirSelecionados" onclick="admin.excluirAlunosSelecionados()" style="flex: 1; padding: 14px; background: #ef4444; color: white; border: none; border-radius: 12px; cursor: pointer; font-weight: 600; display: flex; align-items: center; justify-content: center; gap: 8px; transition: all 0.2s;" onmouseover="this.style.background='#dc2626'" onmouseout="this.style.background='#ef4444'">
                        <i class="fas fa-trash-alt"></i> Excluir Selecionados
                    </button>
                </div>

                <!-- Ações por Turma Completa -->
                <div id="acoesTurmaCompleta" style="display: none; gap: 12px; margin-bottom: 20px;">
                    <button onclick="admin.inativarTurmaCompleta()" style="flex: 1; padding: 14px; background: #f59e0b; color: white; border: none; border-radius: 12px; cursor: pointer; font-weight: 600; display: flex; align-items: center; justify-content: center; gap: 8px; transition: all 0.2s;" onmouseover="this.style.background='#d97706'" onmouseout="this.style.background='#f59e0b'">
                        <i class="fas fa-pause-circle"></i> Inativar Toda Turma
                    </button>
                    <button onclick="admin.excluirTurmaCompleta()" style="flex: 1; padding: 14px; background: #ef4444; color: white; border: none; border-radius: 12px; cursor: pointer; font-weight: 600; display: flex; align-items: center; justify-content: center; gap: 8px; transition: all 0.2s;" onmouseover="this.style.background='#dc2626'" onmouseout="this.style.background='#ef4444'">
                        <i class="fas fa-trash-alt"></i> Excluir Toda Turma
                    </button>
                </div>

                <!-- Informações -->
                <div style="background: #fef3c7; border-radius: 16px; padding: 15px;">
                    <div style="display: flex; gap: 10px;">
                        <i class="fas fa-info-circle" style="color: #f59e0b; font-size: 18px;"></i>
                        <div style="font-size: 13px; color: #92400e;">
                            <strong>📋 Importante:</strong>
                            <ul style="margin: 5px 0 0 20px;">
                                <li><strong>Inativar</strong> - O aluno não poderá mais acessar o sistema, mas seus dados permanecem salvos.</li>
                                <li><strong>Excluir</strong> - Remove permanentemente o aluno (apenas se não tiver provas realizadas).</li>
                                <li><strong>Mover/Editar Turma</strong> - Altera a turma do aluno mantendo todos os dados e histórico.</li>
                                <li><strong>Progressão de Ano</strong> - Função rápida para avançar os alunos de ano (1°→2° ou 2°→3°).</li>
                                <li><strong>Recomendação:</strong> Utilize "Inativar" para alunos que concluíram os estudos.</li>
                                <li>Alunos com provas realizadas NÃO podem ser excluídos.</li>
                            </ul>
                        </div>
                    </div>
                </div>
            </div>

            <style>
                .gerenciar-turmas-container {
                    max-height: 80vh;
                    overflow-y: auto;
                    padding: 5px;
                }
                .aluno-item {
                    display: flex;
                    align-items: center;
                    padding: 12px 16px;
                    border-bottom: 1px solid #e5e7eb;
                    cursor: pointer;
                    transition: all 0.2s;
                }
                .aluno-item:hover {
                    background: #f9fafb;
                }
                .aluno-item.selecionado {
                    background: #eff6ff;
                    border-left: 3px solid #3b82f6;
                }
                .aluno-avatar {
                    width: 40px;
                    height: 40px;
                    border-radius: 50%;
                    background: linear-gradient(135deg, #667eea, #764ba2);
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    color: white;
                    font-weight: bold;
                    font-size: 14px;
                    margin-right: 12px;
                    flex-shrink: 0;
                }
                .aluno-info {
                    flex: 1;
                }
                .aluno-nome {
                    font-weight: 600;
                    color: #1f2937;
                    font-size: 14px;
                }
                .aluno-detalhes {
                    font-size: 11px;
                    color: #6b7280;
                    margin-top: 2px;
                }
                .aluno-status {
                    width: 10px;
                    height: 10px;
                    border-radius: 50%;
                    margin-left: 10px;
                    flex-shrink: 0;
                }
                .status-ativo {
                    background: #10b981;
                    box-shadow: 0 0 0 2px #d1fae5;
                }
                .status-inativo {
                    background: #ef4444;
                    box-shadow: 0 0 0 2px #fee2e2;
                }
                .checkbox-aluno {
                    width: 18px;
                    height: 18px;
                    margin-right: 15px;
                    cursor: pointer;
                    accent-color: #3b82f6;
                    flex-shrink: 0;
                }
                .select-wrapper select {
                    appearance: none;
                    cursor: pointer;
                }
                .select-wrapper select:focus {
                    outline: none;
                    border-color: #f59e0b;
                    box-shadow: 0 0 0 3px rgba(245, 158, 11, 0.1);
                }
            </style>
        `;
        
        document.getElementById('modalTitle').innerHTML = '<i class="fas fa-school"></i> Gerenciar Turmas';
        this.configurarModal({ hideSave: true });
        
        // Carregar turmas
        this.carregarTurmasParaGerenciar();
        
        this.openModal();
    },

    // ============ CARREGAR TURMAS PARA GERENCIAR (CORRIGIDO) ============
    async carregarTurmasParaGerenciar() {
        try {
            const token = localStorage.getItem('auth_token');
            
            // Buscar todos os alunos
            const response = await fetch('/api/admin/usuarios?role=aluno&limit=2000&leve=1', {
                headers: { 'Authorization': `Bearer ${token}` }
            });
            
            const data = await response.json();
            
            if (data.success && data.usuarios) {
                // Extrair turmas únicas dos alunos
                const turmasSet = new Set();
                data.usuarios.forEach(aluno => {
                    if (aluno.turma && aluno.turma.trim() !== '') {
                        turmasSet.add(aluno.turma);
                    }
                });
                
                const turmas = Array.from(turmasSet).sort();
                
                const select = document.getElementById('selectTurmaGerenciar');
                const selectDestino = document.getElementById('selectNovaTurma');
                
                if (select) {
                    if (turmas.length === 0) {
                        select.innerHTML = '<option value="">Nenhuma turma encontrada</option>';
                    } else {
                        let options = '<option value="">Selecione uma turma...</option>';
                        turmas.forEach(turma => {
                            options += `<option value="${turma}">${turma}</option>`;
                        });
                        select.innerHTML = options;
                    }
                }
                
                // Popular o select de turma de destino com as mesmas opções + opção de criar nova
                if (selectDestino) {
                    let options = '<option value="">-- Selecione a turma de destino --</option>';
                    turmas.forEach(turma => {
                        options += `<option value="${turma}">${turma}</option>`;
                    });
                    options += '<option value="__NOVA_TURMA__">➕ Criar nova turma...</option>';
                    selectDestino.innerHTML = options;
                    this.alternarCamposNovaTurma();
                }
                
                this.turmasDisponiveis = turmas;
                console.log(`✅ ${turmas.length} turmas carregadas:`, turmas);
            }
            
        } catch (error) {
            console.error('❌ Erro ao carregar turmas:', error);
            this.showToast('❌ Erro ao carregar turmas', 'error');
            
            const select = document.getElementById('selectTurmaGerenciar');
            if (select) {
                select.innerHTML = '<option value="">Erro ao carregar turmas</option>';
            }
        }
    },

    // ============ CARREGAR ALUNOS POR TURMA (CORRIGIDO) ============
    async carregarAlunosPorTurma() {
        const turma = document.getElementById('selectTurmaGerenciar')?.value;
        
        if (!turma) {
            document.getElementById('listaAlunosTurma').style.display = 'none';
            document.getElementById('estatisticasTurma').style.display = 'none';
            document.getElementById('acoesMassa').style.display = 'none';
            document.getElementById('acoesTurmaCompleta').style.display = 'none';
            document.getElementById('secaoMoverAlunos').style.display = 'none';
            document.getElementById('secaoProgressaoAno').style.display = 'none';
            return;
        }
        
        this.showToast(`🔄 Carregando alunos da turma ${turma}...`, 'info');
        
        try {
            const token = localStorage.getItem('auth_token');
            
            // Buscar TODOS os alunos e depois filtrar por turma
            const response = await fetch('/api/admin/usuarios?role=aluno&limit=2000&leve=1', {
                headers: { 'Authorization': `Bearer ${token}` }
            });
            
            const data = await response.json();
            
            if (data.success && data.usuarios) {
                // Filtrar alunos da turma específica
                this.alunosDaTurma = data.usuarios.filter(aluno => aluno.turma === turma);
                this.alunosSelecionados = new Set();
                
                if (this.alunosDaTurma.length === 0) {
                    this.showToast(`⚠️ Nenhum aluno encontrado na turma ${turma}`, 'warning');
                }
                
                this.renderizarListaAlunos();
                this.atualizarEstatisticasTurma();
                this.atualizarUIMoverAlunos();
                
                document.getElementById('listaAlunosTurma').style.display = 'block';
                document.getElementById('estatisticasTurma').style.display = 'block';
                document.getElementById('acoesMassa').style.display = 'flex';
                document.getElementById('acoesTurmaCompleta').style.display = 'flex';
                document.getElementById('secaoMoverAlunos').style.display = 'block';
                document.getElementById('secaoProgressaoAno').style.display = 'block';
                
                console.log(`✅ ${this.alunosDaTurma.length} alunos carregados da turma ${turma}`);
            } else {
                throw new Error('Erro ao carregar alunos');
            }
            
        } catch (error) {
            console.error('❌ Erro:', error);
            this.showToast('❌ Erro ao carregar alunos: ' + error.message, 'error');
            
            // Mostrar erro na lista
            const container = document.getElementById('alunosListContainer');
            if (container) {
                container.innerHTML = `
                    <div style="text-align: center; padding: 40px; color: #dc2626;">
                        <i class="fas fa-exclamation-triangle" style="font-size: 32px; margin-bottom: 10px; display: block;"></i>
                        <p>Erro ao carregar alunos: ${error.message}</p>
                        <button onclick="admin.carregarAlunosPorTurma()" style="margin-top: 10px; padding: 8px 16px; background: #f59e0b; color: white; border: none; border-radius: 8px; cursor: pointer;">
                            <i class="fas fa-sync-alt"></i> Tentar novamente
                        </button>
                    </div>
                `;
            }
        }
    },

    // ============ RENDERIZAR LISTA DE ALUNOS ============
    renderizarListaAlunos() {
        const container = document.getElementById('alunosListContainer');
        if (!container) return;
        
        if (!this.alunosDaTurma || this.alunosDaTurma.length === 0) {
            container.innerHTML = `
                <div style="text-align: center; padding: 40px; color: #9ca3af;">
                    <i class="fas fa-users-slash" style="font-size: 32px; margin-bottom: 10px; display: block;"></i>
                    <p>Nenhum aluno encontrado nesta turma</p>
                </div>
            `;
            return;
        }
        
        let html = '';
        this.alunosDaTurma.forEach(aluno => {
            const iniciais = (aluno.nome || 'A').split(' ').map(n => n[0]).join('').substring(0, 2).toUpperCase();
            const selecionado = this.alunosSelecionados.has(aluno._id);
            const statusClass = aluno.ativo ? 'status-ativo' : 'status-inativo';
            const statusText = aluno.ativo ? 'Ativo' : 'Inativo';
            
            html += `
                <div class="aluno-item ${selecionado ? 'selecionado' : ''}" data-id="${aluno._id}" onclick="admin.toggleSelecionarAluno('${aluno._id}')">
                    <input type="checkbox" class="checkbox-aluno" ${selecionado ? 'checked' : ''} onclick="event.stopPropagation(); admin.toggleSelecionarAluno('${aluno._id}')">
                    <div class="aluno-avatar">${iniciais}</div>
                    <div class="aluno-info">
                        <div class="aluno-nome">${window.escHtml(aluno.nome)}</div>
                        <div class="aluno-detalhes">
                            <i class="fas fa-id-card"></i> ${aluno.matricula || 'Sem matrícula'} &nbsp;|&nbsp;
                            <i class="fas fa-envelope"></i> ${aluno.email || 'Sem email'}
                        </div>
                    </div>
                    <div class="aluno-status ${statusClass}" title="${statusText}"></div>
                </div>
            `;
        });
        
        container.innerHTML = html;
        
        // Atualizar contador de selecionados
        const selecionadosCount = document.getElementById('selecionadosCount');
        if (selecionadosCount) {
            const totalSelecionados = this.alunosSelecionados.size;
            selecionadosCount.innerHTML = `${totalSelecionados} ${totalSelecionados === 1 ? 'selecionado' : 'selecionados'}`;
        }
        
        this.atualizarUIMoverAlunos();
    },

    // ============ ATUALIZAR ESTATÍSTICAS DA TURMA ============
    atualizarEstatisticasTurma() {
        if (!this.alunosDaTurma) return;
        
        const total = this.alunosDaTurma.length;
        const ativos = this.alunosDaTurma.filter(a => a.ativo === true).length;
        const inativos = total - ativos;
        
        const totalEl = document.getElementById('totalAlunosTurma');
        const ativosEl = document.getElementById('alunosAtivosTurma');
        const inativosEl = document.getElementById('alunosInativosTurma');
        
        if (totalEl) totalEl.textContent = total;
        if (ativosEl) ativosEl.textContent = ativos;
        if (inativosEl) inativosEl.textContent = inativos;
    },

    // ============ TOGGLE SELECIONAR ALUNO ============
    toggleSelecionarAluno(alunoId) {
        if (this.alunosSelecionados.has(alunoId)) {
            this.alunosSelecionados.delete(alunoId);
        } else {
            this.alunosSelecionados.add(alunoId);
        }
        this.renderizarListaAlunos();
    },

    // ============ SELECIONAR TODOS OS ALUNOS ============
    selecionarTodosAlunosGerenciar() {
        if (!this.alunosDaTurma) return;
        this.alunosSelecionados.clear();
        this.alunosDaTurma.forEach(aluno => {
            this.alunosSelecionados.add(aluno._id);
        });
        this.renderizarListaAlunos();
    },

    // ============ DESSELECIONAR TODOS OS ALUNOS ============
    desselecionarTodosAlunosGerenciar() {
        this.alunosSelecionados.clear();
        this.renderizarListaAlunos();
    },

    // ============ INATIVAR ALUNOS SELECIONADOS ============
    async inativarAlunosSelecionados() {
        if (this.alunosSelecionados.size === 0) {
            this.showToast('❌ Nenhum aluno selecionado', 'error');
            return;
        }
        
        const nomes = this.alunosDaTurma
            .filter(a => this.alunosSelecionados.has(a._id))
            .map(a => a.nome)
            .join(', ');
        
        const confirmar = await this.confirmar(
            '⏸️ Inativar Alunos',
            `Tem certeza que deseja INATIVAR ${this.alunosSelecionados.size} aluno(s)?<br><br>
            <strong>Alunos:</strong> ${nomes}<br><br>
            <span style="color: #f59e0b;">⚠️ Alunos inativados não poderão mais acessar o sistema.</span><br>
            <span style="color: #10b981;">✅ Seus dados permanecerão salvos.</span>`
        );
        
        if (!confirmar) return;
        
        this.showToast(`🔄 Inativando ${this.alunosSelecionados.size} aluno(s)...`, 'info');
        
        let sucessos = 0;
        let erros = 0;
        
        const progresso = this.criarProgresso('Inativando alunos', this.alunosSelecionados.size);

        for (const alunoId of this.alunosSelecionados) {
            progresso.atualizar(this.alunosDaTurma.find(a => a._id === alunoId)?.nome, sucessos, 0);
            try {
                const token = localStorage.getItem('auth_token');
                const response = await fetch(`/api/admin/usuarios/${alunoId}/toggle-status`, {
                    method: 'PUT',
                    headers: {
                        'Authorization': `Bearer ${token}`,
                        'Content-Type': 'application/json'
                    },
                    body: JSON.stringify({ ativo: false })
                });
                
                const data = await response.json();
                
                if (data.success) {
                    // Atualizar localmente
                    const aluno = this.alunosDaTurma.find(a => a._id === alunoId);
                    if (aluno) aluno.ativo = false;
                    sucessos++;
                } else {
                    erros++;
                }
            } catch (error) {
                console.error(`Erro ao inativar aluno:`, error);
                erros++;
            }
        }
        await progresso.fechar(sucessos, 0);
        
        this.atualizarEstatisticasTurma();
        this.renderizarListaAlunos();
        this.alunosSelecionados.clear();
        
        this.showToast(`✅ ${sucessos} alunos inativados, ${erros} erros`, sucessos > 0 ? 'success' : 'error');
        
        if (sucessos > 0) {
            this.invalidarCacheTurmasFiltro();
            await this.loadUsuarios();
            await this.carregarDadosReais();
        }
    },

    // ============ EXCLUIR ALUNOS SELECIONADOS ============
    async excluirAlunosSelecionados() {
        if (this.alunosSelecionados.size === 0) {
            this.showToast('❌ Nenhum aluno selecionado', 'error');
            return;
        }
        
        const nomes = this.alunosDaTurma
            .filter(a => this.alunosSelecionados.has(a._id))
            .map(a => a.nome)
            .join(', ');
        
        const confirmar = await this.confirmar(
            '🗑️ EXCLUIR Alunos',
            `<strong style="color: #dc3545;">ATENÇÃO!</strong><br><br>
            Você está prestes a EXCLUIR PERMANENTEMENTE ${this.alunosSelecionados.size} aluno(s).<br><br>
            <strong>Alunos:</strong> ${nomes}<br><br>
            <span style="color: #dc3545;">⚠️ Esta ação NÃO PODE SER DESFEITA!</span><br>
            <span style="color: #f59e0b;">⚠️ Alunos com provas realizadas NÃO podem ser excluídos.</span><br><br>
            Recomendamos <strong>INATIVAR</strong> em vez de excluir.`
        );
        
        if (!confirmar) return;
        
        this.showToast(`🗑️ Verificando e excluindo ${this.alunosSelecionados.size} aluno(s)...`, 'info');
        
        let sucessos = 0;
        let erros = 0;
        let pulados = 0;
        
        const progresso = this.criarProgresso('Excluindo alunos', this.alunosSelecionados.size);

        for (const alunoId of this.alunosSelecionados) {
            progresso.atualizar(this.alunosDaTurma.find(a => a._id === alunoId)?.nome, sucessos, pulados);
            try {
                const token = localStorage.getItem('auth_token');
                
                // Verificar se pode excluir
                const checkResponse = await fetch(`/api/admin/usuarios/${alunoId}`, {
                    headers: { 'Authorization': `Bearer ${token}` }
                });
                const checkData = await checkResponse.json();
                
                if (checkData.user && (checkData.user.temResultados || checkData.user.temProvas)) {
                    pulados++;
                    console.log(`⚠️ Aluno ${checkData.user.nome} tem provas, não pode ser excluído`);
                    continue;
                }
                
                const response = await fetch(`/api/admin/usuarios/${alunoId}`, {
                    method: 'DELETE',
                    headers: { 'Authorization': `Bearer ${token}` }
                });
                
                const data = await response.json();
                
                if (data.success) {
                    sucessos++;
                } else {
                    erros++;
                }
            } catch (error) {
                console.error(`Erro ao excluir aluno:`, error);
                erros++;
            }
        }
        await progresso.fechar(sucessos, pulados);
        
        // Recarregar a lista de alunos da turma
        await this.carregarAlunosPorTurma();
        this.alunosSelecionados.clear();
        
        let mensagem = `✅ ${sucessos} alunos excluídos`;
        if (pulados > 0) mensagem += `, ${pulados} pulados (possuem provas)`;
        if (erros > 0) mensagem += `, ${erros} erros`;
        
        this.showToast(mensagem, sucessos > 0 ? 'success' : 'error');
        
        if (sucessos > 0) {
            this.invalidarCacheTurmasFiltro();
            await this.loadUsuarios();
            await this.carregarDadosReais();
        }
    },

    // ============ INATIVAR TURMA COMPLETA ============
    async inativarTurmaCompleta() {
        const turma = document.getElementById('selectTurmaGerenciar')?.value;
        if (!turma) return;
        
        const totalAlunos = this.alunosDaTurma?.length || 0;
        
        if (totalAlunos === 0) {
            this.showToast('❌ Nenhum aluno na turma', 'error');
            return;
        }
        
        const confirmar = await this.confirmar(
            '⏸️ Inativar Turma Completa',
            `Tem certeza que deseja INATIVAR TODOS os ${totalAlunos} alunos da turma <strong>${turma}</strong>?<br><br>
            <span style="color: #f59e0b;">⚠️ Alunos inativados não poderão mais acessar o sistema.</span><br>
            <span style="color: #10b981;">✅ Seus dados permanecerão salvos.</span>`
        );
        
        if (!confirmar) return;
        
        this.showToast(`🔄 Inativando todos os alunos da turma ${turma}...`, 'info');
        
        let sucessos = 0;
        
        const progresso = this.criarProgresso('Inativando turma', this.alunosDaTurma.length);

        for (const aluno of this.alunosDaTurma) {
            progresso.atualizar(aluno.nome, sucessos, 0);
            try {
                const token = localStorage.getItem('auth_token');
                const response = await fetch(`/api/admin/usuarios/${aluno._id}/toggle-status`, {
                    method: 'PUT',
                    headers: {
                        'Authorization': `Bearer ${token}`,
                        'Content-Type': 'application/json'
                    },
                    body: JSON.stringify({ ativo: false })
                });
                
                const data = await response.json();
                if (data.success) {
                    aluno.ativo = false;
                    sucessos++;
                }
            } catch (error) {
                console.error(`Erro ao inativar ${aluno.nome}:`, error);
            }
        }
        await progresso.fechar(sucessos, 0);
        
        this.atualizarEstatisticasTurma();
        this.renderizarListaAlunos();
        
        this.showToast(`✅ ${sucessos} alunos inativados da turma ${turma}`, 'success');
        
        if (sucessos > 0) {
            this.invalidarCacheTurmasFiltro();
            await this.loadUsuarios();
            await this.carregarDadosReais();
        }
    },

    // ============ EXCLUIR TURMA COMPLETA ============
    async excluirTurmaCompleta() {
        const turma = document.getElementById('selectTurmaGerenciar')?.value;
        if (!turma) return;
        
        const totalAlunos = this.alunosDaTurma?.length || 0;
        
        if (totalAlunos === 0) {
            this.showToast('❌ Nenhum aluno na turma', 'error');
            return;
        }
        
        const confirmar = await this.confirmar(
            '🗑️ EXCLUIR Turma Completa',
            `<strong style="color: #dc3545;">ATENÇÃO!</strong><br><br>
            Você está prestes a EXCLUIR PERMANENTEMENTE TODOS os ${totalAlunos} alunos da turma <strong>${turma}</strong>.<br><br>
            <span style="color: #dc3545;">⚠️ Esta ação NÃO PODE SER DESFEITA!</span><br>
            <span style="color: #f59e0b;">⚠️ Alunos com provas realizadas NÃO podem ser excluídos.</span><br><br>
            <strong>Recomendamos INATIVAR a turma em vez de excluir.</strong>`
        );
        
        if (!confirmar) return;
        
        this.showToast(`🗑️ Verificando e excluindo alunos da turma ${turma}...`, 'info');
        
        let sucessos = 0;
        let pulados = 0;
        
        const progresso = this.criarProgresso('Excluindo turma', this.alunosDaTurma.length);

        for (const aluno of this.alunosDaTurma) {
            progresso.atualizar(aluno.nome, sucessos, pulados);
            try {
                const token = localStorage.getItem('auth_token');
                
                // Verificar se pode excluir
                const checkResponse = await fetch(`/api/admin/usuarios/${aluno._id}`, {
                    headers: { 'Authorization': `Bearer ${token}` }
                });
                const checkData = await checkResponse.json();
                
                if (checkData.user && (checkData.user.temResultados || checkData.user.temProvas)) {
                    pulados++;
                    continue;
                }
                
                const response = await fetch(`/api/admin/usuarios/${aluno._id}`, {
                    method: 'DELETE',
                    headers: { 'Authorization': `Bearer ${token}` }
                });
                
                const data = await response.json();
                if (data.success) sucessos++;
            } catch (error) {
                console.error(`Erro ao excluir ${aluno.nome}:`, error);
            }
        }
        await progresso.fechar(sucessos, pulados);
        
        // Recarregar a lista
        await this.carregarAlunosPorTurma();
        
        let mensagem = `✅ ${sucessos} alunos excluídos da turma ${turma}`;
        if (pulados > 0) mensagem += `, ${pulados} pulados (possuem provas)`;
        
        this.showToast(mensagem, sucessos > 0 ? 'success' : 'error');
        
        if (sucessos > 0) {
            this.invalidarCacheTurmasFiltro();
            await this.loadUsuarios();
            await this.carregarDadosReais();
        }
    },

    // ============ NOVAS FUNÇÕES: EDITAR TURMA / MOVER ALUNOS ============

    // Atualizar interface de mover alunos
    // Janela de progresso ao vivo para ações em massa
    criarProgresso(titulo, total) {
        const tela = document.createElement('div');
        tela.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,0.6);display:flex;align-items:center;justify-content:center;z-index:20000;';
        tela.innerHTML = `
            <div style="background:#fff;color:#111827;border-radius:20px;padding:28px;max-width:420px;width:90%;text-align:center;">
                <h3 style="margin:0 0 12px;">${titulo}</h3>
                <div data-contador style="font-size:28px;font-weight:700;"></div>
                <div style="height:10px;background:#e5e7eb;border-radius:10px;overflow:hidden;margin:12px 0;">
                    <div data-barra style="height:100%;width:0;background:#10b981;transition:width .3s;"></div>
                </div>
                <div data-nome style="font-size:13px;color:#6b7280;min-height:18px;"></div>
                <div data-resumo style="font-size:14px;margin-top:10px;"></div>
                <div style="font-size:12px;color:#f59e0b;margin-top:10px;">Não feche nem atualize a página</div>
            </div>`;
        document.body.appendChild(tela);
        
        const avisarSaida = (e) => { e.preventDefault(); e.returnValue = ''; };
        window.addEventListener('beforeunload', avisarSaida);
        
        let iniciados = 0;
        const desenhar = (feitos, nome, sucessos, pulados) => {
            tela.querySelector('[data-contador]').textContent = `${feitos} de ${total}`;
            tela.querySelector('[data-barra]').style.width = `${total ? (feitos / total) * 100 : 0}%`;
            tela.querySelector('[data-nome]').textContent = nome;
            tela.querySelector('[data-resumo]').textContent =
                `✅ ${sucessos} concluídos  ⚠️ ${pulados} pulados  ❌ ${feitos - sucessos - pulados} falhas`;
        };
        
        return {
            // chamado antes de processar cada aluno
            atualizar: (nome, sucessos, pulados) => {
                desenhar(iniciados, nome ? `Agora: ${nome}` : '', sucessos, pulados);
                iniciados++;
            },
            fechar: async (sucessos, pulados) => {
                desenhar(total, 'Finalizado', sucessos, pulados);
                await new Promise(r => setTimeout(r, 1500));
                window.removeEventListener('beforeunload', avisarSaida);
                tela.remove();
            }
        };
    },

    atualizarUIMoverAlunos() {
        const opcao = document.querySelector('input[name="moverOpcao"]:checked')?.value;
        const btnMover = document.getElementById('btnMoverAlunos');
        
        if (opcao === 'selecionados') {
            const selecionados = this.alunosSelecionados?.size || 0;
            if (btnMover) {
                btnMover.innerHTML = `<i class="fas fa-exchange-alt"></i> Mover ${selecionados} aluno(s) selecionado(s)`;
            }
        } else {
            const total = this.alunosDaTurma?.length || 0;
            if (btnMover) {
                btnMover.innerHTML = `<i class="fas fa-exchange-alt"></i> Mover TODOS os ${total} alunos da turma`;
            }
        }
    },

    // Mover alunos para outra turma
    async moverAlunosParaTurma() {
        const turmaOrigem = document.getElementById('selectTurmaGerenciar')?.value;
        const novaTurma = document.getElementById('selectNovaTurma')?.value;
        const opcao = document.querySelector('input[name="moverOpcao"]:checked')?.value;
        
        if (!turmaOrigem) {
            this.showToast('❌ Selecione uma turma de origem', 'error');
            return;
        }
        
        if (!novaTurma) {
            this.showToast('❌ Selecione uma turma de destino', 'error');
            return;
        }
        
        // Verificar se é para criar nova turma
        let turmaDestino = novaTurma;
        let cursoDestino = '';
        if (novaTurma === '__NOVA_TURMA__') {
            turmaDestino = document.getElementById('novaTurmaInput').value.trim();
            cursoDestino = document.getElementById('novaTurmaCurso').value;
            
            if (!/^[123]\d{2}$/.test(turmaDestino)) {
                this.showToast('❌ Código da turma: 3 números, começando por 1, 2 ou 3', 'error');
                return;
            }
            if ((this.turmasDisponiveis || []).includes(turmaDestino)) {
                this.showToast(`❌ A turma ${turmaDestino} já existe. Escolha-a na lista`, 'error');
                return;
            }
        }
        
        if (turmaDestino === turmaOrigem) {
            this.showToast('❌ A turma de destino não pode ser a mesma', 'error');
            return;
        }
        
        // Determinar quais alunos mover
        let alunosParaMover = [];
        if (opcao === 'selecionados') {
            if (this.alunosSelecionados.size === 0) {
                this.showToast('❌ Nenhum aluno selecionado', 'error');
                return;
            }
            alunosParaMover = this.alunosDaTurma.filter(a => this.alunosSelecionados.has(a._id));
        } else {
            alunosParaMover = [...this.alunosDaTurma];
        }
        
        if (alunosParaMover.length === 0) {
            this.showToast('❌ Nenhum aluno para mover', 'error');
            return;
        }
        
        const confirmar = await this.confirmar(
            '🔄 Mover Alunos',
            `Confirmar movimentação de ${alunosParaMover.length} aluno(s)<br><br>
            <strong>De:</strong> ${turmaOrigem}<br>
            <strong>Para:</strong> ${turmaDestino}<br>
            ${cursoDestino ? `<strong>Curso:</strong> ${cursoDestino}<br>` : ''}<br>
            <span style="color: #f59e0b;">⚠️ Os alunos manterão todos os dados e histórico.</span>`
        );
        
        if (!confirmar) return;
        
        this.showToast(`🔄 Movendo ${alunosParaMover.length} aluno(s)...`, 'info');
        
        let sucessos = 0;
        let erros = 0;
        
        const progresso = this.criarProgresso('Movendo alunos', alunosParaMover.length);

        for (const aluno of alunosParaMover) {
            progresso.atualizar(aluno.nome, sucessos, 0);
            try {
                const token = localStorage.getItem('auth_token');
                const response = await fetch(`/api/admin/usuarios/${aluno._id}`, {
                    method: 'PUT',
                    headers: {
                        'Authorization': `Bearer ${token}`,
                        'Content-Type': 'application/json'
                    },
                    body: JSON.stringify({ turma: turmaDestino, ...(cursoDestino && { curso: cursoDestino }) })
                });
                
                const data = await response.json();
                
                if (data.success) {
                    aluno.turma = turmaDestino;
                    sucessos++;
                } else {
                    erros++;
                    console.error(`Erro ao mover ${aluno.nome}:`, data.message);
                }
            } catch (error) {
                console.error(`Erro ao mover ${aluno.nome}:`, error);
                erros++;
            }
        }
        await progresso.fechar(sucessos, 0);
        
        // Recarregar tudo
        await this.carregarTurmasParaGerenciar();
        await this.carregarAlunosPorTurma();
        this.alunosSelecionados.clear();
        
        this.showToast(`✅ ${sucessos} alunos movidos para ${turmaDestino}${erros > 0 ? `, ${erros} erros` : ''}`, sucessos > 0 ? 'success' : 'error');
        
        if (sucessos > 0) {
            this.invalidarCacheTurmasFiltro();
            await this.loadUsuarios();
            await this.carregarDadosReais();
        }
    },

    // Progressão rápida de ano
    async progredirAno(turmaOrigem, turmaDestino) {
        const turmaAtual = document.getElementById('selectTurmaGerenciar')?.value;
        
        if (!turmaAtual) {
            this.showToast('❌ Selecione uma turma primeiro', 'error');
            return;
        }
        
        // Ano de origem e destino vindos do botão ('2° Ano' -> 2)
        const anoOrigem = parseInt(turmaOrigem, 10);
        const anoDestino = parseInt(turmaDestino, 10);
        
        // Ano da turma selecionada: aceita "201", "2° Ano A", "2º B"...
        const anoAtual = Number(turmaAtual.match(/^\s*([123])(?=\d{2}(?!\d)|\D)/)?.[1]);
        
        if (anoAtual !== anoOrigem) {
            this.showToast(`❌ Esta ação só funciona para turmas do ${turmaOrigem}. A turma selecionada é "${turmaAtual}"`, 'error');
            return;
        }
        
        // Troca só o dígito do ano: 201 -> 301
        turmaDestino = turmaAtual.replace(/[123]/, anoDestino);
        
        // Com alunos marcados, só eles progridem; os desmarcados ficam retidos. Sem marcação, vai a turma toda.
        const todos = this.alunosDaTurma || [];
        const marcados = todos.filter(a => this.alunosSelecionados.has(a._id));
        const alunosParaProgredir = marcados.length > 0 ? marcados : [...todos];
        const retidos = todos.length - alunosParaProgredir.length;
        const totalAlunos = alunosParaProgredir.length;
        
        if (totalAlunos === 0) {
            this.showToast('❌ Nenhum aluno nesta turma', 'error');
            return;
        }
        
        // Verificar se a turma de destino já tem alunos (para não misturar turmas)
        let alunosNoDestino = 0;
        try {
            const resposta = await fetch('/api/admin/usuarios?role=aluno&limit=2000&leve=1', {
                headers: { 'Authorization': `Bearer ${localStorage.getItem('auth_token')}` }
            });
            const dados = await resposta.json();
            if (!dados.success) throw new Error('Resposta sem sucesso');
            alunosNoDestino = dados.usuarios.filter(a => a.turma === turmaDestino).length;
        } catch (error) {
            console.error('Erro ao verificar turma de destino:', error);
            this.showToast('❌ Não foi possível verificar a turma de destino', 'error');
            return;
        }
        
        const avisoDestino = alunosNoDestino > 0
            ? `<br><br><strong style="color: #ef4444;">⚠️ A turma ${turmaDestino} já tem ${alunosNoDestino} aluno(s). Eles serão misturados com os que vão chegar.</strong>`
            : '';
        
        // Avisa para ajustar o Ano Letivo (sem isso, os atendimentos continuam no ano anterior)
        let avisoAno = '';
        try {
            const resposta = await fetch('/api/admin/configuracoes/ano-letivo', {
                headers: { 'Authorization': `Bearer ${localStorage.getItem('auth_token')}` }
            });
            const dados = await resposta.json();
            const cfg = dados.success ? dados.configuracao : null;
            if (cfg?.habilitado) {
                avisoAno = `<br><br><strong style="color: #b45309;">📅 Ano Letivo: vigente ${cfg.anoVigente}, turmas do cadastro de ${cfg.anoBaseTurmas}.</strong><br>
                Depois de mover TODAS as turmas, vá em Configurações > Ano Letivo e coloque o ano novo nos dois campos.`;
            }
        } catch (error) {
            console.warn('Não foi possível consultar o ano letivo:', error);
        }
        
        const avisoRetidos = retidos > 0
            ? `<br><br><strong style="color: #b45309;">⏸️ ${retidos} aluno(s) desmarcado(s) ficam na ${turmaAtual} (retidos).</strong>`
            : `<br><br>Nenhum aluno ficará retido. Para reter alguém, cancele, clique em "Selecionar todos" e desmarque quem fica.`;
        
        const confirmar = await this.confirmar(
            '🎓 Progressão de Ano',
            `Confirmar progressão de ano letivo?<br><br>
            <strong>${totalAlunos} alunos</strong> serão movidos de<br>
            <strong style="color: #10b981;">${turmaAtual}</strong> para <strong style="color: #3b82f6;">${turmaDestino}</strong><br><br>
            <span style="color: #f59e0b;">📅 O histórico continua guardado no ano letivo em que foi registrado e não passa para o ano novo.</span><br>
            <span style="color: #10b981;">✅ Os alunos podem ser movidos novamente depois.</span>${avisoRetidos}${avisoDestino}${avisoAno}`
        );
        
        if (!confirmar) return;
        
        // Mover todos os alunos para a nova turma
        let sucessos = 0;
        
        const progresso = this.criarProgresso('Progredindo de ano', totalAlunos);

        for (const aluno of alunosParaProgredir) {
            progresso.atualizar(aluno.nome, sucessos, 0);
            try {
                const token = localStorage.getItem('auth_token');
                const response = await fetch(`/api/admin/usuarios/${aluno._id}`, {
                    method: 'PUT',
                    headers: {
                        'Authorization': `Bearer ${token}`,
                        'Content-Type': 'application/json'
                    },
                    body: JSON.stringify({ turma: turmaDestino })
                });
                
                const data = await response.json();
                if (data.success) {
                    aluno.turma = turmaDestino;
                    sucessos++;
                }
            } catch (error) {
                console.error(`Erro ao mover ${aluno.nome}:`, error);
            }
        }
        await progresso.fechar(sucessos, 0);
        
        // Recarregar turmas e dados
        await this.carregarTurmasParaGerenciar();
        
        // Selecionar automaticamente a nova turma
        const selectTurma = document.getElementById('selectTurmaGerenciar');
        if (selectTurma) {
            selectTurma.value = turmaDestino;
            await this.carregarAlunosPorTurma();
        }
        
        this.showToast(`✅ ${sucessos} alunos progrediram de ${turmaOrigem} para ${turmaDestino}! 🎉`, 'success');
        
        this.invalidarCacheTurmasFiltro();
        await this.loadUsuarios();
        await this.carregarDadosReais();
    },

    // Mostra os campos da nova turma quando "Criar nova turma" é escolhido
    async alternarCamposNovaTurma() {
        const campos = document.getElementById('camposNovaTurma');
        if (!campos) return;
        
        const criar = document.getElementById('selectNovaTurma')?.value === '__NOVA_TURMA__';
        campos.style.display = criar ? 'block' : 'none';
        document.getElementById('novaTurmaInput').value = '';
        if (!criar) return;
        
        const select = document.getElementById('novaTurmaCurso');
        select.innerHTML = '<option value="">Manter o curso atual dos alunos</option>';
        document.getElementById('novaTurmaInput').focus();
        
        try {
            const response = await fetch('/api/admin/cursos', {
                headers: { 'Authorization': `Bearer ${localStorage.getItem('auth_token')}` }
            });
            const data = await response.json();
            (data.cursos || []).filter(c => c.ativo !== false)
                .sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'))
                .forEach(c => select.add(new Option(c.nome, c.nome)));
        } catch (error) {
            console.error('❌ Erro ao buscar cursos:', error);
            this.showToast('❌ Não foi possível carregar os cursos', 'error');
        }
    },

    // ============ MÉTODOS AUXILIARES PARA USUÁRIOS ============
    // ============================================================================
    // ✅ CONFIGURAR EVENTOS DOS FILTROS (busca com debounce + select)
    // ============================================================================
    configurarEventosFiltrosUsuarios() {
        console.log('🔧 Configurando eventos dos filtros...');

        // 🔍 Busca com debounce (só dispara depois de 400ms sem digitar)
        const searchInput = document.getElementById('searchUsuarios');
        if (searchInput) {
            const novoSearch = searchInput.cloneNode(true);
            searchInput.parentNode.replaceChild(novoSearch, searchInput);

            let timeout;
            novoSearch.addEventListener('input', (e) => {
                const valor = e.target.value;

                // Mostrar/ocultar botão de limpar
                const clearBtn = novoSearch.parentElement.querySelector('.input-clear');
                if (clearBtn) clearBtn.style.display = valor ? 'flex' : 'none';

                this.filtros.usuarios.search = valor;

                clearTimeout(timeout);
                timeout = setTimeout(() => {
                    this.filtros.usuarios.page = 1;
                    this.loadUsuarios();
                }, 400);
            });

            novoSearch.addEventListener('keydown', (e) => {
                if (e.key === 'Enter') {
                    e.preventDefault();
                    clearTimeout(timeout);
                    this.filtros.usuarios.page = 1;
                    this.loadUsuarios();
                }
            });
        }

        // 👤 Select de Perfil
        const roleSelect = document.getElementById('filterRole');
        if (roleSelect) {
            const novoRoleSelect = roleSelect.cloneNode(true);
            roleSelect.parentNode.replaceChild(novoRoleSelect, roleSelect);

            novoRoleSelect.addEventListener('change', (e) => {
                this.filtros.usuarios.role = e.target.value;
                this.filtros.usuarios.page = 1;
                this.loadUsuarios();
            });
        }

        // 🔘 Select de Status
        const statusSelect = document.getElementById('filterStatus');
        if (statusSelect) {
            const novoStatusSelect = statusSelect.cloneNode(true);
            statusSelect.parentNode.replaceChild(novoStatusSelect, statusSelect);

            novoStatusSelect.addEventListener('change', (e) => {
                this.filtros.usuarios.status = e.target.value;
                this.filtros.usuarios.page = 1;
                this.loadUsuarios();
            });
        }

        // 🏫 Select de Turma
        const turmaSelect = document.getElementById('filterTurma');
        if (turmaSelect) {
            const novoTurmaSelect = turmaSelect.cloneNode(true);
            turmaSelect.parentNode.replaceChild(novoTurmaSelect, turmaSelect);

            novoTurmaSelect.addEventListener('change', (e) => {
                this.filtros.usuarios.turma = e.target.value;
                this.filtros.usuarios.page = 1;
                this.loadUsuarios();
            });
        }
    },

    // ============ ABRIR MODAL COM TODOS OS PERFIS ============
    abrirModalTodosPerfis() {
        // ============ CONTAGEM GLOBAL (fonte única de verdade) ============
        const contagem = this._statsCache?.contagemPorRole || {};
        const totalGeral = Object.values(contagem).reduce((a, b) => a + b, 0);

        console.log('📊 Contagem global de perfis:', contagem, '| Total:', totalGeral);

        // Se o cache estiver vazio, avisa e recarrega em background
        if (totalGeral === 0) {
            console.warn('⚠️ Estatísticas globais vazias. Recarregando /dashboard...');
            this._statsCache = null;

            fetch(`${this.apiBase}/dashboard`, {
                headers: { 'Authorization': `Bearer ${localStorage.getItem('auth_token')}` }
            })
            .then(r => r.json())
            .then(data => {
                if (!data.success) return;
                const d = data.data;
                this._statsCache = {
                    contagemPorRole: {
                        aluno: d.totalAlunos || 0,
                        professor: d.totalProfessores || 0,
                        admin: d.totalAdmins || 0,
                        super_admin: d.totalSuperAdmins || 0,
                        setor_pedagogico: d.totalSetorPedagogico || 0,
                        coordenacao_patio: d.totalCoordenacaoPatio || 0,
                        cozinha: d.totalCozinha || 0,
                        gestao_geral: d.totalGestaoGeral || 0,
                        enfermaria: d.totalEnfermaria || 0,
                        supervisao: d.totalSupervisao || 0,
                        psicologia: d.totalPsicologia || 0,
                        'assistente-social': d.totalAssistenteSocial || 0,
                        protagonismo: d.totalProtagonismo || 0,
                        biblioteca: d.totalBiblioteca || 0,
                        secretaria: d.totalSecretaria || 0,
                        'gestao-adm': d.totalGestaoAdm || 0,
                        recepcao: d.totalRecepcao || 0
                    }
                };
                // Reabre o modal com dados corretos
                this.abrirModalTodosPerfis();
            })
            .catch(err => console.error('❌ Erro ao recarregar stats:', err));

            this.showToast('🔄 Carregando estatísticas...', 'info');
            return;
        }

        // ============ CONFIGURAÇÃO DOS PERFIS (apenas metadados visuais) ============
        const perfis = [
            { role: 'aluno',             label: 'Alunos',           icon: '👨‍🎓', cor: '#10b981', bg: '#d1fae5' },
            { role: 'professor',         label: 'Professores',      icon: '👨‍🏫', cor: '#f59e0b', bg: '#fef3c7' },
            { role: 'admin',             label: 'Administradores',  icon: '👑', cor: '#3b82f6', bg: '#dbeafe' },
            { role: 'super_admin',       label: 'Super Admin',      icon: '⭐', cor: '#8b5cf6', bg: '#ede9fe' },
            { role: 'setor_pedagogico',  label: 'Setor Pedagógico', icon: '👩‍🏫', cor: '#a855f7', bg: '#f3e8ff' },
            { role: 'coordenacao_patio', label: 'Coord. Pátio',     icon: '🏃', cor: '#f97316', bg: '#ffedd5' },
            { role: 'cozinha',           label: 'Cozinha',          icon: '🍽️', cor: '#10b981', bg: '#d1fae5' },
            { role: 'gestao_geral',      label: 'Gestão Geral',     icon: '📊', cor: '#1e40af', bg: '#dbeafe' },
            { role: 'enfermaria',        label: 'Enfermaria',       icon: '🏥', cor: '#0891b2', bg: '#cffafe' },
            { role: 'supervisao',        label: 'Supervisão',       icon: '🛡️', cor: '#1e3a8a', bg: '#dbeafe' },
            { role: 'psicologia',        label: 'Psicologia',       icon: '🧠', cor: '#0d9488', bg: '#ccfbf1' },
            { role: 'assistente-social', label: 'Assist. Social',   icon: '🤝', cor: '#7c3aed', bg: '#ede9fe' },
            { role: 'protagonismo',      label: 'Protagonismo',     icon: '⭐', cor: '#ea580c', bg: '#ffedd5' },
            { role: 'biblioteca',        label: 'Biblioteca',       icon: '📚', cor: '#0284c7', bg: '#e0f2fe' },
            { role: 'secretaria',        label: 'Secretaria',       icon: '🎓', cor: '#065f46', bg: '#d1fae5' },
            { role: 'gestao-adm',        label: 'Gestão ADM',       icon: '🧑‍💼', cor: '#4f46e5', bg: '#e0e7ff' },
            { role: 'recepcao',          label: 'Recepção',         icon: '🛎️', cor: '#0891b2', bg: '#cffafe' }
        ];

        // ============ HTML DINÂMICO ============
        const cardsHTML = perfis.map(p => {
            const count = contagem[p.role] || 0;
            const labelContagem = `${count} ${count === 1 ? 'usuário' : 'usuários'}`;

            return `
                <div onclick="admin.closeModal(); admin.filtrarUsuariosPorRole('${p.role}');"
                    style="
                        display: flex;
                        align-items: center;
                        gap: 14px;
                        padding: 16px;
                        background: #f9fafb;
                        border-radius: 12px;
                        border-left: 4px solid ${p.cor};
                        cursor: pointer;
                        transition: all 0.2s;
                    "
                    onmouseover="this.style.transform='translateX(4px)'; this.style.background='#f3f4f6'; this.style.boxShadow='0 4px 12px rgba(0,0,0,0.08)';"
                    onmouseout="this.style.transform='translateX(0)'; this.style.background='#f9fafb'; this.style.boxShadow='none';">

                    <div style="
                        width: 48px;
                        height: 48px;
                        background: ${p.bg};
                        border-radius: 12px;
                        display: flex;
                        align-items: center;
                        justify-content: center;
                        font-size: 22px;
                        flex-shrink: 0;
                    ">${p.icon}</div>

                    <div style="flex: 1; min-width: 0;">
                        <div style="font-weight: 600; color: #1f2937; font-size: 14px;">${p.label}</div>
                        <div style="font-size: 11px; color: #6b7280; margin-top: 2px;">${labelContagem}</div>
                    </div>

                    <i class="fas fa-chevron-right" style="color: #d1d5db; font-size: 12px;"></i>
                </div>
            `;
        }).join('');

        const infoHTML = `
            <div style="background: #eef2ff; border-left: 4px solid #4f46e5; border-radius: 10px; padding: 12px 15px; margin-bottom: 20px;">
                <div style="display: flex; align-items: center; gap: 10px;">
                    <i class="fas fa-info-circle" style="color: #4f46e5; font-size: 18px;"></i>
                    <div style="font-size: 13px; color: #1e40af;">
                        <strong>Total geral:</strong> ${totalGeral} usuários •
                        Clique em um perfil para filtrar a tabela
                    </div>
                </div>
            </div>
        `;

        // ============ MONTAR NO MODAL ============
        const modalBody = document.getElementById('modalBody');
        modalBody.innerHTML = `
            <div style="padding: 10px;">
                ${infoHTML}
                <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 240px), 1fr)); gap: 12px;">
                    ${cardsHTML}
                </div>
            </div>
        `;

        document.getElementById('modalTitle').innerHTML = '<i class="fas fa-layer-group"></i> Todos os Perfis';
        this.configurarModal({ hideSave: true });
        this.openModal();
    },

    // ============ FILTRAR TABELA DE USUÁRIOS LOCALMENTE (BUSCA EM TODOS) ============
    filtrarTabelaUsuariosLocal() {
        console.log('🔍 Filtrando tabela localmente (busca em TODOS os usuários)...');
        
        if (!this.usuarios || this.usuarios.length === 0) {
            console.log('⚠️ Nenhum usuário carregado para filtrar');
            return;
        }
        
        // 🔥 GUARDAR O FOCO E POSIÇÃO DO CURSOR ANTES DE RENDERIZAR
        const searchInput = document.getElementById('searchUsuarios');
        const tinhaFoco = searchInput && document.activeElement === searchInput;
        const cursorPos = searchInput ? searchInput.selectionStart : 0;
        
        const { search, role, status, turma } = this.filtros.usuarios;
        
        // 🔥 USAR A LISTA GLOBAL (TODOS OS USUÁRIOS) - não apenas os 10 da página
        const todosUsuarios = this.todosUsuariosStats && this.todosUsuariosStats.length > 0
            ? this.todosUsuariosStats
            : this.usuarios;
        
        // ==========================================
        // 🔥 FUNÇÃO AUXILIAR DE FILTRAGEM
        // ==========================================
        const aplicarFiltros = (lista) => {
            let filtrados = [...lista];
            
            // Filtro de busca (nome, email, cpf, matrícula)
            if (search && search.trim() !== '') {
                const termo = search.toLowerCase().trim();
                const cpfTermo = termo.replace(/\D/g, '');
                
                filtrados = filtrados.filter(u => {
                    const nome = (u.nome || '').toLowerCase();
                    const email = (u.email || '').toLowerCase();
                    const cpf = (u.cpf || '').replace(/\D/g, '');
                    const matricula = (u.matricula || '').toLowerCase();
                    
                    return nome.includes(termo) || 
                        email.includes(termo) || 
                        matricula.includes(termo) ||
                        (cpfTermo && cpf.includes(cpfTermo));
                });
            }
            
            // Filtro de perfil (role)
            if (role && role !== 'todos') {
                if (role === 'admin') {
                    filtrados = filtrados.filter(u => u.role === 'admin' || u.role === 'super_admin');
                } else if (role === 'ativo') {
                    filtrados = filtrados.filter(u => u.ativo === true);
                } else if (role === 'inativo') {
                    filtrados = filtrados.filter(u => u.ativo === false);
                } else {
                    filtrados = filtrados.filter(u => u.role === role);
                }
            }
            
            // Filtro de status
            if (status && status !== 'todos') {
                if (status === 'ativo') {
                    filtrados = filtrados.filter(u => u.ativo === true);
                } else if (status === 'inativo') {
                    filtrados = filtrados.filter(u => u.ativo === false);
                }
            }
            
            // Filtro de turma
            if (turma && turma !== 'todas' && turma !== '') {
                filtrados = filtrados.filter(u => u.turma === turma);
            }
            
            // Ordenar por nome
            filtrados.sort((a, b) => (a.nome || '').localeCompare(b.nome || ''));
            
            return filtrados;
        };
        
        // ==========================================
        // 🔥 1. FILTRAR A LISTA GLOBAL (para cards)
        // ==========================================
        const usuariosGlobaisFiltrados = aplicarFiltros(todosUsuarios);
        
        // 🔥 Atualizar os cards com base nos dados globais filtrados
        this.atualizarCardsUsuariosFiltrados(usuariosGlobaisFiltrados);
        
        // ==========================================
        // 🔥 2. FILTRAR A PÁGINA ATUAL (para tabela) - CORREÇÃO PRINCIPAL
        // ==========================================
        // SE TIVER BUSCA ATIVA, mostrar TODOS os resultados (não apenas 10)
        // SE NÃO TIVER BUSCA, mostrar apenas a página atual
        let usuariosParaTabela;
        
        const temFiltroAtivo = (search && search.trim() !== '') || 
                            (role && role !== 'todos') || 
                            (status && status !== 'todos') ||
                            (turma && turma !== 'todas' && turma !== '');
        
        if (temFiltroAtivo) {
            // 🔥 COM FILTRO: mostra TODOS os resultados encontrados na lista global
            usuariosParaTabela = usuariosGlobaisFiltrados;
            console.log(`🔍 Busca ativa: mostrando ${usuariosParaTabela.length} resultados (de ${todosUsuarios.length} totais)`);
        } else {
            // 🔥 SEM FILTRO: mostra apenas a página atual (10 usuários)
            usuariosParaTabela = aplicarFiltros(this.usuarios);
            console.log(`📄 Sem filtro: mostrando ${usuariosParaTabela.length} da página`);
        }
        
        // Atualizar tabela
        const tbody = document.getElementById('tabelaUsuariosBody');
        if (tbody) {
            tbody.innerHTML = this.gerarLinhasUsuarios(usuariosParaTabela);
        }
        
        // Atualizar contador
        const itemsCounter = document.getElementById('itemsCounter');
        if (itemsCounter) {
            const total = usuariosParaTabela.length;
            itemsCounter.textContent = `${total} ${total === 1 ? 'registro' : 'registros'}`;
        }
        
        // Atualizar badge de resultados
        const resultadosBadge = document.getElementById('resultadosBadge');
        if (resultadosBadge) {
            const total = usuariosGlobaisFiltrados.length;
            resultadosBadge.textContent = `${total} ${total === 1 ? 'usuário' : 'usuários'}`;
        }
        
        // 🔥 ESCONDER/MOSTRAR PAGINAÇÃO
        // Se tiver busca ativa, esconder a paginação (já que mostra tudo)
        const paginacao = document.querySelector('.pagination-professional');
        if (paginacao) {
            if (temFiltroAtivo) {
                paginacao.style.display = 'none';
            } else {
                paginacao.style.display = 'flex';
            }
        }
        
        // 🔥 RESTAURAR O FOCO E POSIÇÃO DO CURSOR
        if (tinhaFoco && searchInput) {
            setTimeout(() => {
                searchInput.focus();
                searchInput.setSelectionRange(cursorPos, cursorPos);
            }, 0);
        }
    },

    // ============ ATUALIZAR CARDS DE USUÁRIOS COM DADOS FILTRADOS ============
    atualizarCardsUsuariosFiltrados(usuarios) {
        const total = usuarios.length;
        const ativos = usuarios.filter(u => u.ativo === true).length;
        const inativos = usuarios.filter(u => u.ativo === false).length;
        const comAcessibilidade = usuarios.filter(u => u.precisaAcessibilidade === true).length;
        
        // 🔥 Contagem por role
        const contagem = {
            aluno: usuarios.filter(u => u.role === 'aluno').length,
            professor: usuarios.filter(u => u.role === 'professor').length,
            admin: usuarios.filter(u => u.role === 'admin' || u.role === 'super_admin').length,
            setor_pedagogico: usuarios.filter(u => u.role === 'setor_pedagogico').length,
            coordenacao_patio: usuarios.filter(u => u.role === 'coordenacao_patio').length,
            cozinha: usuarios.filter(u => u.role === 'cozinha').length,
            gestao_geral: usuarios.filter(u => u.role === 'gestao_geral').length,
            enfermaria: usuarios.filter(u => u.role === 'enfermaria').length,
            supervisao: usuarios.filter(u => u.role === 'supervisao').length,
            psicologia: usuarios.filter(u => u.role === 'psicologia').length,
            'assistente-social': usuarios.filter(u => u.role === 'assistente-social').length,
            protagonismo: usuarios.filter(u => u.role === 'protagonismo').length,
            biblioteca: usuarios.filter(u => u.role === 'biblioteca').length,
            secretaria: usuarios.filter(u => u.role === 'secretaria').length,
            'gestao-adm': usuarios.filter(u => u.role === 'gestao-adm').length,
            recepcao: usuarios.filter(u => u.role === 'recepcao').length  
        };
        
        // Atualizar os cards por ID
        const updates = {
            'totalUsuariosCard': total,
            'ativosCard': ativos,
            'inativosCard': inativos,
            'alunosCard': contagem.aluno,
            'professoresCard': contagem.professor,
            'adminsCard': contagem.admin,
            'pedagogicoCard': contagem.setor_pedagogico,
            'patioCard': contagem.coordenacao_patio,
            'cozinhaCard': contagem.cozinha,
            'gestaoGeralCard': contagem.gestao_geral,
            'enfermariaCard': contagem.enfermaria,
            'supervisaoCard': contagem.supervisao,
            'psicologiaCard': contagem.psicologia,
            'assistenteSocialCard': contagem['assistente-social'],
            'protagonismoCard': contagem.protagonismo,
            'bibliotecaCard': contagem.biblioteca,
            'secretariaCard': contagem.secretaria,
            'gestao-admCard': contagem['gestao-adm'],
            'recepcaoCard': contagem.recepcao
        };
        
        for (const [id, valor] of Object.entries(updates)) {
            const el = document.getElementById(id);
            if (el) el.textContent = valor;
        }
        
        // Atualizar detalhes do card "Total de Usuários"
        const totalCard = document.getElementById('totalUsuariosCard');
        if (totalCard && totalCard.parentElement) {
            const detailEl = totalCard.parentElement.querySelector('.stat-detail');
            if (detailEl) {
                detailEl.textContent = `${ativos} ativos • ${inativos} inativos`;
            }
        }
        
        // Atualizar detalhes do card "Alunos"
        const alunosCard = document.getElementById('alunosCard');
        if (alunosCard && alunosCard.parentElement) {
            const detailEl = alunosCard.parentElement.querySelector('.stat-detail');
            if (detailEl) {
                detailEl.textContent = `${comAcessibilidade} com acessib.`;
            }
        }
    },

    // ============ APLICAR FILTROS ============
    aplicarFiltrosUsuarios() {
        console.log('🔍 Aplicando filtros...');

        this.filtros.usuarios.search = document.getElementById('searchUsuarios')?.value || '';
        this.filtros.usuarios.role   = document.getElementById('filterRole')?.value || 'todos';
        this.filtros.usuarios.status = document.getElementById('filterStatus')?.value || 'todos';
        this.filtros.usuarios.turma  = document.getElementById('filterTurma')?.value || 'todas';
        this.filtros.usuarios.page   = 1;

        console.log('📋 Filtros aplicados:', this.filtros.usuarios);
        this.loadUsuarios();
    },

    // ============ LIMPAR FILTROS ============
    limparFiltrosUsuarios() {
        console.log('🧹 Limpando todos os filtros...');

        this.filtros.usuarios = {
            role: 'todos',
            status: 'todos',
            turma: 'todas',
            search: '',
            page: 1,
            limit: 10
        };

        const searchInput = document.getElementById('searchUsuarios');
        const roleSelect  = document.getElementById('filterRole');
        const statusSelect = document.getElementById('filterStatus');
        const turmaSelect  = document.getElementById('filterTurma');

        if (searchInput)  searchInput.value = '';
        if (roleSelect)   roleSelect.value = 'todos';
        if (statusSelect) statusSelect.value = 'todos';
        if (turmaSelect)  turmaSelect.value = 'todas';

        const clearBtn = document.querySelector('.input-clear');
        if (clearBtn) clearBtn.style.display = 'none';

        this.loadUsuarios();
    },

    // ============ FILTRAR POR TURMA ============
    filtrarPorTurma() {
        console.log('🔍 Filtrando por turma...');
        
        const turma = document.getElementById('filterTurma')?.value || 'todas';
        this.filtros.usuarios.turma = turma;
        this.filtros.usuarios.page = 1;
        
        // 🔥 RECARREGAR DO SERVIDOR
        this.loadUsuarios();
    },

    // ============ FILTRAR USUÁRIOS POR ROLE (RECARREGA DO SERVIDOR) ============
    filtrarUsuariosPorRole(role) {
        console.log(`🔍 Filtrando usuários por role: ${role}`);

        if (role === 'ativo' || role === 'inativo') {
            // É filtro de STATUS, não de role
            this.filtros.usuarios.status = role;
            this.filtros.usuarios.role = 'todos';

            const statusSelect = document.getElementById('filterStatus');
            const roleSelect = document.getElementById('filterRole');
            if (statusSelect) statusSelect.value = role;
            if (roleSelect) roleSelect.value = 'todos';
        } else {
            this.filtros.usuarios.role = role;
            const roleSelect = document.getElementById('filterRole');
            if (roleSelect) roleSelect.value = role;
        }

        this.filtros.usuarios.page = 1;
        this.loadUsuarios();
    },

    // ============ FILTRAR POR STATUS ============
    filtrarPorStatusUsuario() {
        console.log('🔍 Filtrando por status...');
        
        const status = document.getElementById('filterStatus')?.value || 'todos';
        this.filtros.usuarios.status = status;
        this.filtros.usuarios.page = 1;
        
        // 🔥 RECARREGAR DO SERVIDOR
        this.loadUsuarios();
    },

    // Atualizar usuários
    async atualizarUsuarios() {
        const refreshBtn = document.querySelector('.usuarios-header .btn-refresh i');
        
        try {
            if (refreshBtn) {
                refreshBtn.className = 'fas fa-spinner fa-spin';
            }
            
            this.showToast('🔄 Atualizando usuários...', 'info');
            await this.loadUsuarios();
            this.showToast('✅ Usuários atualizados!', 'success');
            
        } catch (error) {
            console.error('Erro:', error);
            this.showToast('❌ Erro ao atualizar', 'error');
        } finally {
            if (refreshBtn) {
                setTimeout(() => {
                    refreshBtn.className = 'fas fa-sync-alt';
                }, 500);
            }
        }
    },

    // Renderizar erro
    renderErroUsuarios(mensagem) {
        return `
            <div style="text-align: center; padding: 60px; background: white; border-radius: 16px;">
                <i class="fas fa-exclamation-triangle" style="font-size: 48px; color: #dc3545; margin-bottom: 20px;"></i>
                <h3 style="color: #721c24; margin-bottom: 10px;">Erro ao carregar usuários</h3>
                <p style="color: #6c757d; margin-bottom: 20px;">${mensagem}</p>
                <button onclick="admin.loadUsuarios()" style="
                    background: #1e3a8a;
                    color: white;
                    border: none;
                    padding: 10px 30px;
                    border-radius: 8px;
                    cursor: pointer;
                    font-size: 14px;
                ">
                    <i class="fas fa-sync-alt"></i> Tentar novamente
                </button>
            </div>
        `;
    },

    // ============================================================================
    // ✅ GERA LINHAS DA TABELA DE USUÁRIOS (COM FOTO DE PERFIL AO LADO DO NOME)
    // ============================================================================
    gerarLinhasUsuarios(usuarios) {
        if (!usuarios || usuarios.length === 0) {
            return `<tr><td colspan="10" style="text-align: center; padding: 40px;">Nenhum usuário encontrado</td></tr>`;
        }

        // Helper para gerar o Avatar (Foto ou Iniciais)
        const gerarAvatar = (user) => {
            const nome = (user.nome || 'Usuário').trim();
            const foto = user.fotoPerfil || null;

            // Pega as iniciais (ex: "Adrianne Velozo" -> "AV")
            const partes = nome.split(/\s+/).filter(Boolean);
            const iniciais = partes.length >= 2
                ? (partes[0][0] + partes[partes.length - 1][0]).toUpperCase()
                : nome.substring(0, 2).toUpperCase() || '?';

            // Cores para o fallback (caso não tenha foto)
            const paletaCores = ['#1e3a8a', '#10b981', '#f59e0b', '#8b5cf6', '#ec4899', '#06b6d4', '#ef4444', '#6366f1'];
            let hash = 0;
            for (let i = 0; i < nome.length; i++) {
                hash = nome.charCodeAt(i) + ((hash << 5) - hash);
            }
            const cor = paletaCores[Math.abs(hash) % paletaCores.length];

            // Se tiver foto, mostra a foto
            if (foto) {
                return `
                    <div style="width: 38px; height: 38px; border-radius: 50%; overflow: hidden; flex-shrink: 0; border: 2px solid #e5e7eb; background: #f3f4f6;">
                        <img src="${foto}" alt="${nome}" style="width: 100%; height: 100%; object-fit: cover; display: block;" onerror="this.onerror=null; this.parentElement.outerHTML='<div style=\\'width:38px;height:38px;border-radius:50%;display:flex;align-items:center;justify-content:center;background:${cor};color:#fff;font-weight:600;font-size:13px;flex-shrink:0;border:2px solid #e5e7eb;\\'>${iniciais}</div>';">
                    </div>
                `;
            }

            // Se não tiver foto, mostra as iniciais
            return `
                <div style="width: 38px; height: 38px; border-radius: 50%; display: flex; align-items: center; justify-content: center; background: ${cor}; color: #fff; font-weight: 600; font-size: 13px; flex-shrink: 0; border: 2px solid #e5e7eb;">
                    ${iniciais}
                </div>
            `;
        };

        return usuarios.map(user => {
            let roleBadge = `<span class="role-badge">${user.role}</span>`;
            if (user.role === 'aluno') roleBadge = '<span class="role-badge aluno"><i class="fas fa-user-graduate"></i> Aluno</span>';
            if (user.role === 'professor') roleBadge = '<span class="role-badge professor"><i class="fas fa-chalkboard-teacher"></i> Professor</span>';
            if (user.role === 'admin' || user.role === 'super_admin') roleBadge = '<span class="role-badge admin"><i class="fas fa-user-shield"></i> Admin</span>';
            if (user.role === 'setor_pedagogico') roleBadge = '<span class="role-badge setor_pedagogico"><i class="fas fa-chalkboard-user"></i> Pedagógico</span>';
            if (user.role === 'coordenacao_patio') roleBadge = '<span class="role-badge coordenacao_patio"><i class="fas fa-utensils"></i> Pátio</span>';
            
            const pendente = user.statusCadastro === 'aguardando_aprovacao';
            const statusBadge = pendente
                ? '<span class="status-badge inactive" style="background:#fef3c7;color:#92400e;"><i class="fas fa-clock"></i> Aguardando aprovação</span>'
                : user.statusCadastro === 'aguardando_email'
                ? '<span class="status-badge inactive"><i class="fas fa-envelope"></i> E-mail não confirmado</span>'
                : user.ativo 
                ? '<span class="status-badge active"><i class="fas fa-check-circle"></i> Ativo</span>'
                : '<span class="status-badge inactive"><i class="fas fa-ban"></i> Inativo</span>';
                
            let cpfFormatado = user.cpf ? user.cpf.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, '$1.$2.$3-$4') : '-';
            let dataCadastro = user.createdAt ? new Date(user.createdAt).toLocaleDateString('pt-BR') : '-';

            return `
                <tr data-user-id="${user._id}">
                    <td class="col-nome">
                        <!-- 🔥 AQUI ESTÁ A ÚNICA MUDANÇA: A div flex envolvendo o avatar e o nome -->
                        <div style="display: flex; align-items: center; gap: 12px;">
                            ${gerarAvatar(user)}
                            <div style="display: flex; flex-direction: column; justify-content: center;">
                                <strong>${window.escHtml(user.nome || 'N/A')}</strong>
                                ${user.role === 'aluno' && user.turma ? `<div style="font-size: 11px; color: #6b7280; margin-top: 4px;">Turma: ${user.turma}</div>` : ''}
                            </div>
                        </div>
                    </td>
                    <td class="col-email">${user.email || '-'}</td>
                    <td class="col-role">${roleBadge}</td>
                    <td class="col-matricula">${user.matricula || '-'}</td>
                    <td class="col-cpf">${cpfFormatado}</td>
                    <td class="col-telefone">${user.telefone || '-'}</td>
                    <td class="col-status">${statusBadge}</td>
                    <td class="col-data">${dataCadastro}</td>
                    <td class="col-acoes">
                        <div class="action-buttons">
                            ${pendente ? `
                            <button class="btn-icon success" onclick="admin.decidirCadastro('${user._id}', true)" title="Aprovar cadastro">
                                <i class="fas fa-check"></i>
                            </button>
                            <button class="btn-icon danger" onclick="admin.decidirCadastro('${user._id}', false)" title="Recusar cadastro">
                                <i class="fas fa-times"></i>
                            </button>` : ''}
                            <button class="btn-icon" onclick="admin.visualizarPerfilUsuario('${user._id}')" title="Visualizar Perfil">
                                <i class="fas fa-eye"></i>
                            </button>
                            <button class="btn-icon" onclick="admin.editarUsuario('${user._id}')" title="Editar">
                                <i class="fas fa-edit"></i>
                            </button>
                            <button class="btn-icon" onclick="admin.visualizarQRCodeUsuario('${user._id}')" title="Ver QR Code">
                                <i class="fas fa-qrcode"></i>
                            </button>
                            <button class="btn-icon ${user.ativo ? 'warning' : 'success'}" onclick="admin.toggleStatusUsuario('${user._id}', ${user.ativo})" title="Status">
                                <i class="fas ${user.ativo ? 'fa-pause-circle' : 'fa-play-circle'}"></i>
                            </button>
                            <button class="btn-icon" onclick="admin.resetarSenha('${user._id}')" title="Resetar Senha">
                                <i class="fas fa-key"></i>
                            </button>
                            <button class="btn-icon danger" onclick="admin.excluirUsuario('${user._id}')" title="Excluir">
                                <i class="fas fa-trash"></i>
                            </button>
                        </div>
                    </td>
                </tr>
            `;
        }).join('');
    },

    // ============ ABRIR MODAL COM TODOS OS PERFIS (QR CODES) ============
    abrirModalTodosPerfisQR() {
        // Contar todos os perfis dos QR Codes
        const usuarios = this.qrCodesUsuarios || [];
        
        const contagem = {
            aluno: usuarios.filter(u => u.role === 'aluno').length,
            professor: usuarios.filter(u => u.role === 'professor').length,
            admin: usuarios.filter(u => u.role === 'admin' || u.role === 'super_admin').length,
            setor_pedagogico: usuarios.filter(u => u.role === 'setor_pedagogico').length,
            coordenacao_patio: usuarios.filter(u => u.role === 'coordenacao_patio').length,
            cozinha: usuarios.filter(u => u.role === 'cozinha').length,
            gestao_geral: usuarios.filter(u => u.role === 'gestao_geral').length,
            enfermaria: usuarios.filter(u => u.role === 'enfermaria').length,
            supervisao: usuarios.filter(u => u.role === 'supervisao').length,
            psicologia: usuarios.filter(u => u.role === 'psicologia').length,
            'assistente-social': usuarios.filter(u => u.role === 'assistente-social').length,
            protagonismo: usuarios.filter(u => u.role === 'protagonismo').length,
            biblioteca: usuarios.filter(u => u.role === 'biblioteca').length,
            secretaria: usuarios.filter(u => u.role === 'secretaria').length,
            'gestao-adm': usuarios.filter(u => u.role === 'gestao-adm').length,
            recepcao: usuarios.filter(u => u.role === 'recepcao').length  
        };
        
        const perfis = [
            { role: 'aluno', label: 'Alunos', icon: '👨‍🎓', cor: '#10b981', bg: '#d1fae5' },
            { role: 'professor', label: 'Professores', icon: '👨‍🏫', cor: '#f59e0b', bg: '#fef3c7' },
            { role: 'admin', label: 'Administradores', icon: '👑', cor: '#3b82f6', bg: '#dbeafe' },
            { role: 'setor_pedagogico', label: 'Setor Pedagógico', icon: '👩‍🏫', cor: '#a855f7', bg: '#f3e8ff' },
            { role: 'coordenacao_patio', label: 'Coord. Pátio', icon: '🏃', cor: '#f97316', bg: '#ffedd5' },
            { role: 'cozinha', label: 'Cozinha', icon: '🍽️', cor: '#10b981', bg: '#d1fae5' },
            { role: 'gestao_geral', label: 'Gestão Geral', icon: '📊', cor: '#1e40af', bg: '#dbeafe' },
            { role: 'enfermaria', label: 'Enfermaria', icon: '🏥', cor: '#0891b2', bg: '#cffafe' },
            { role: 'supervisao', label: 'Supervisão', icon: '🛡️', cor: '#1e3a8a', bg: '#dbeafe' },
            { role: 'psicologia', label: 'Psicologia', icon: '🧠', cor: '#0d9488', bg: '#ccfbf1' },
            { role: 'assistente-social', label: 'Assist. Social', icon: '🤝', cor: '#7c3aed', bg: '#ede9fe' },
            { role: 'protagonismo', label: 'Protagonismo', icon: '⭐', cor: '#ea580c', bg: '#ffedd5' },
            { role: 'biblioteca', label: 'Biblioteca', icon: '📚', cor: '#0284c7', bg: '#e0f2fe' },
            { role: 'secretaria', label: 'Secretaria', icon: '🎓', cor: '#065f46', bg: '#d1fae5' },
            { role: 'gestao-adm', label: 'Gestão ADM', icon: '🧑‍💼', cor: '#4f46e5', bg: '#e0e7ff' },
            { role: 'recepcao', label: 'Recepção', icon: '🛎️', cor: '#0891b2', bg: '#cffafe' }
        ];
        
        const modalBody = document.getElementById('modalBody');
        modalBody.innerHTML = `
            <div style="padding: 10px;">
                <p style="color: #6b7280; font-size: 13px; margin-bottom: 20px; text-align: center;">
                    <i class="fas fa-info-circle"></i> Clique em um perfil para filtrar os QR Codes
                </p>
                
                <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 240px), 1fr)); gap: 12px;">
                    ${perfis.map(p => `
                        <div onclick="admin.closeModal(); admin.filtrarQRPorRole('${p.role}');"
                            style="
                                display: flex;
                                align-items: center;
                                gap: 14px;
                                padding: 16px;
                                background: #f9fafb;
                                border-radius: 12px;
                                border-left: 4px solid ${p.cor};
                                cursor: pointer;
                                transition: all 0.2s;
                            "
                            onmouseover="this.style.transform='translateX(4px)'; this.style.background='#f3f4f6'; this.style.boxShadow='0 4px 12px rgba(0,0,0,0.08)';"
                            onmouseout="this.style.transform='translateX(0)'; this.style.background='#f9fafb'; this.style.boxShadow='none';">
                            
                            <div style="
                                width: 48px;
                                height: 48px;
                                background: ${p.bg};
                                border-radius: 12px;
                                display: flex;
                                align-items: center;
                                justify-content: center;
                                font-size: 22px;
                                flex-shrink: 0;
                            ">${p.icon}</div>
                            
                            <div style="flex: 1; min-width: 0;">
                                <div style="font-weight: 600; color: #1f2937; font-size: 14px;">${p.label}</div>
                                <div style="font-size: 11px; color: #6b7280; margin-top: 2px;">
                                    ${contagem[p.role] || 0} ${contagem[p.role] === 1 ? 'QR Code' : 'QR Codes'}
                                </div>
                            </div>
                            
                            <i class="fas fa-chevron-right" style="color: #d1d5db; font-size: 12px;"></i>
                        </div>
                    `).join('')}
                </div>
            </div>
        `;
        
        document.getElementById('modalTitle').innerHTML = '<i class="fas fa-layer-group"></i> Todos os Perfis - QR Codes';
        this.configurarModal({ hideSave: true });
        this.openModal();
    },

    // ============ FILTRAR QR CODES POR STATUS ============
    filtrarQRPorStatus(status) {
        const select = document.getElementById('filtroStatusQR');
        if (select) {
            select.value = status || 'todos';
        }
        this.aplicarFiltrosQR();
    },

    // ============================================
    // 📱 VISUALIZAR QR CODE DO USUÁRIO - CORRIGIDO
    // ============================================
    async visualizarQRCodeUsuario(usuarioId) {
        try {
            console.log('📱 Buscando QR Code do usuário:', usuarioId);
            this.showToast('🔄 Carregando QR Code...', 'info');
            
            // 🔥 PRIMEIRO: Tentar encontrar o usuário na lista já carregada (this.usuarios)
            let usuario = this.usuarios?.find(u => u._id === usuarioId || u.id === usuarioId);
            
            // Se não encontrou na lista, buscar da API
            if (!usuario) {
                const token = localStorage.getItem('auth_token');
                const response = await fetch(`/api/admin/usuarios/${usuarioId}`, {
                    headers: { 'Authorization': `Bearer ${token}` }
                });
                
                const data = await response.json();
                if (data.success && data.user) {
                    usuario = data.user;
                }
            }
            
            if (!usuario) {
                this.showToast('❌ Usuário não encontrado', 'error');
                return;
            }
            
            // 🔥 AGORA O QR CODE ESTÁ DISPONÍVEL NO OBJETO!
            const qrCodeDataUrl = usuario.qrCodeUsuario || null;
            const qrCodeGeradoEm = usuario.qrCodeUsuarioGeradoEm || null;
            
            console.log('📦 QR Code encontrado:', {
                existe: !!qrCodeDataUrl,
                tamanho: qrCodeDataUrl ? qrCodeDataUrl.length : 0,
                geradoEm: qrCodeGeradoEm
            });
            
            const modalBody = document.getElementById('modalBody');
            
            let qrCodeHtml = '';
            if (qrCodeDataUrl) {
                qrCodeHtml = `
                    <div style="text-align: center; padding: 20px;">
                        <img src="${qrCodeDataUrl}" alt="QR Code do Usuário" 
                            style="width: 220px; height: 220px; margin: 0 auto; border: 3px solid #e5e7eb; border-radius: 20px; padding: 15px; background: white; box-shadow: 0 8px 20px rgba(0,0,0,0.15);">
                        <div style="margin-top: 15px;">
                            <p style="font-size: 0.85rem; color: #10b981;">
                                <i class="fas fa-check-circle"></i> QR Code ${qrCodeGeradoEm ? `gerado em ${new Date(qrCodeGeradoEm).toLocaleDateString('pt-BR')} às ${new Date(qrCodeGeradoEm).toLocaleTimeString('pt-BR')}` : 'disponível'}
                            </p>
                            <p style="font-size: 0.8rem; color: #6b7280;">
                                <i class="fas fa-user"></i> <strong>${window.escHtml(usuario.nome)}</strong>
                            </p>
                            <p style="font-size: 0.75rem; color: #8b5cf6;">
                                <i class="fas fa-arrow-right"></i> <strong>Destino:</strong> ${this.getRoleLabel(usuario.role)}
                            </p>
                        </div>
                    </div>
                `;
            } else {
                qrCodeHtml = `
                    <div style="text-align: center; padding: 40px;">
                        <i class="fas fa-qrcode" style="font-size: 64px; color: #d1d5db; margin-bottom: 15px;"></i>
                        <h3 style="color: #6b7280;">QR Code não disponível</h3>
                        <p style="color: #9ca3af;">O usuário ainda não possui um QR Code gerado.</p>
                        <div style="margin-top: 15px; padding: 12px; background: #fef3c7; border-radius: 8px;">
                            <i class="fas fa-info-circle" style="color: #f59e0b;"></i>
                            <span style="font-size: 0.85rem; color: #92400e;">O QR Code é gerado automaticamente no cadastro do usuário.</span>
                        </div>
                        <button onclick="admin.gerarQRCodeParaUsuario('${usuarioId}')" 
                            style="margin-top: 20px; padding: 12px 24px; background: #8b5cf6; color: white; border: none; border-radius: 8px; cursor: pointer; display: inline-flex; align-items: center; gap: 8px;">
                            <i class="fas fa-sync-alt"></i> Gerar QR Code
                        </button>
                    </div>
                `;
            }
            
            modalBody.innerHTML = `
                <div style="padding: 20px; max-height: 70vh; overflow-y: auto;">
                    <!-- Cabeçalho -->
                    <div style="text-align: center; margin-bottom: 20px;">
                        <div style="
                            width: 80px;
                            height: 80px;
                            background: linear-gradient(135deg, #8b5cf6, #7c3aed);
                            border-radius: 50%;
                            display: flex;
                            align-items: center;
                            justify-content: center;
                            margin: 0 auto 15px;
                            border: 3px solid white;
                            box-shadow: 0 4px 15px rgba(139, 92, 246, 0.3);
                        ">
                            <i class="fas fa-qrcode" style="font-size: 36px; color: white;"></i>
                        </div>
                        <h2 style="margin: 0; color: #1f2937; font-size: 1.5rem;">QR Code de Identificação</h2>
                        <p style="color: #6b7280; margin: 5px 0;">
                            <strong>${window.escHtml(usuario.nome)}</strong> • ${usuario.email}
                        </p>
                    </div>

                    <!-- Informações do usuário -->
                    <div style="background: #f8fafc; border-radius: 12px; padding: 15px; margin-bottom: 20px; border: 1px solid #e2e8f0;">
                        <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 10px;">
                            <div>
                                <div style="font-size: 0.7rem; color: #64748b;">Perfil</div>
                                <div style="font-weight: 600;">${this.getRoleLabel(usuario.role)}</div>
                            </div>
                            <div>
                                <div style="font-size: 0.7rem; color: #64748b;">Matrícula</div>
                                <div style="font-weight: 600;">${usuario.matricula || 'Não informada'}</div>
                            </div>
                            <div>
                                <div style="font-size: 0.7rem; color: #64748b;">Status</div>
                                <div><span class="status-badge ${usuario.ativo ? 'active' : 'inactive'}">${usuario.ativo ? 'Ativo' : 'Inativo'}</span></div>
                            </div>
                            <div>
                                <div style="font-size: 0.7rem; color: #64748b;">Curso/Turma</div>
                                <div style="font-weight: 600;">${usuario.curso || '—'} • ${usuario.turma || '—'}</div>
                            </div>
                            <div>
                                <div style="font-size: 0.7rem; color: #64748b;">Destino</div>
                                <div style="font-weight: 600; color: #8b5cf6;">${this.getRoleLabel(usuario.role)}</div>
                            </div>
                            <div>
                                <div style="font-size: 0.7rem; color: #64748b;">Data Cadastro</div>
                                <div style="font-weight: 600;">${usuario.createdAt ? new Date(usuario.createdAt).toLocaleDateString('pt-BR') : '—'}</div>
                            </div>
                        </div>
                    </div>
                    
                    <!-- QR Code -->
                    ${qrCodeHtml}
                    
                    <!-- Botões de ação -->
                    <div style="display: flex; gap: 10px; margin-top: 20px;">
                        ${qrCodeDataUrl ? `
                            <button onclick="admin.baixarQRCodeImagem('${qrCodeDataUrl}', '${window.escHtml(String(usuario.nome || '').replace(/['\\]/g, ''))}')" 
                                style="flex: 1; padding: 12px; background: #8b5cf6; color: white; border: none; border-radius: 8px; cursor: pointer; display: flex; align-items: center; justify-content: center; gap: 8px;">
                                <i class="fas fa-download"></i> Baixar QR Code
                            </button>
                        ` : ''}
                        <button onclick="admin.closeModal()" 
                            style="flex: 1; padding: 12px; background: #6b7280; color: white; border: none; border-radius: 8px; cursor: pointer;">
                            Fechar
                        </button>
                    </div>
                    
                    <div style="margin-top: 15px; text-align: center; font-size: 0.7rem; color: #94a3b8;">
                        <i class="fas fa-info-circle"></i> 
                        Este QR Code é único e identifica o usuário no sistema
                    </div>
                </div>
            `;
            
            document.getElementById('modalTitle').innerHTML = '<i class="fas fa-qrcode" style="color: #8b5cf6;"></i> QR Code do Usuário';
            this.configurarModal({ hideSave: true });
            
            this.openModal();
            
        } catch (error) {
            console.error('❌ Erro:', error);
            this.showToast('❌ ' + error.message, 'error');
        }
    },

    getRoleLabel(role) {
        const labels = {
            'aluno': 'Aluno',
            'professor': 'Professor',
            'admin': 'Administrador',
            'super_admin': 'Super Administrador',
            'setor_pedagogico': 'Setor Pedagógico',
            'coordenacao_patio': 'Coordenação de Pátio',
            'cozinha': 'Cozinha',
            'gestao_geral': 'Gestão Geral',
            'enfermaria': 'Enfermaria',
            'supervisao': 'Supervisão',
            'psicologia': 'Psicologia',
            'assistente-social': 'Assistente Social',
            'protagonismo': 'Protagonismo',
            'biblioteca': 'Biblioteca',
            'secretaria': 'Secretaria',
            'gestao-adm': 'Gestão ADM',
            'recepcao': 'Recepção'
        };
        return labels[role] || role || 'Desconhecido';
    },

    // ============================================
    // 📥 BAIXAR QR CODE COMO IMAGEM
    // ============================================
    baixarQRCodeImagem(qrCodeDataUrl, nomeUsuario) {
        try {
            const link = document.createElement('a');
            link.download = `qrcode-${nomeUsuario.replace(/\s/g, '-')}-${Date.now()}.png`;
            link.href = qrCodeDataUrl;
            link.click();
            
            this.showToast('✅ QR Code baixado!', 'success');
        } catch (error) {
            console.error('❌ Erro ao baixar QR Code:', error);
            this.showToast('❌ Erro ao baixar QR Code', 'error');
        }
    },

    // ============ VISUALIZAR PERFIL COMPLETO DO USUÁRIO (VERSÃO CORRIGIDA COM FOTO) ============
    async visualizarPerfilUsuario(usuarioId) {
        try {
            console.log('👁️ Visualizando perfil do usuário:', usuarioId);
            
            const token = localStorage.getItem('auth_token');
            
            // Buscar dados completos do usuário
            const response = await fetch(`/api/admin/usuarios/${usuarioId}`, {
                headers: { 'Authorization': `Bearer ${token}` }
            });
            
            if (!response.ok) {
                throw new Error(`Erro ${response.status}: ${response.statusText}`);
            }
            
            const data = await response.json();
            
            if (!data.success) {
                throw new Error(data.error || 'Erro ao carregar perfil');
            }
            
            const user = data.user;
            
            console.log('📸 Dados do usuário recebidos:', {
                id: user._id,
                nome: user.nome,
                role: user.role,
                perfilAlimentar: user.perfilAlimentar,
                refeicoesQueParticipa: user.refeicoesQueParticipa,
                fotoPerfil: user.fotoPerfil ? 'EXISTE' : 'NÃO'
            });
            
            // Formatar data de cadastro
            const dataCadastro = user.createdAt ? 
                new Date(user.createdAt).toLocaleString('pt-BR', {
                    day: '2-digit',
                    month: '2-digit',
                    year: 'numeric',
                    hour: '2-digit',
                    minute: '2-digit'
                }) : 'Não informada';
            
            // Formatar última atualização
            const ultimaAtualizacao = user.ultimaAtualizacaoPerfil ? 
                new Date(user.ultimaAtualizacaoPerfil).toLocaleString('pt-BR', {
                    day: '2-digit',
                    month: '2-digit',
                    year: 'numeric',
                    hour: '2-digit',
                    minute: '2-digit'
                }) : 'Nunca';
            
            // Formatar CPF
            const cpfFormatado = user.cpf ? 
                user.cpf.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, '$1.$2.$3-$4') : 'Não informado';
            
            // Formatar telefone
            const telefoneFormatado = user.telefone ? 
                user.telefone.replace(/(\d{2})(\d{5})(\d{4})/, '($1) $2-$3') : 'Não informado';
            
            // Iniciais para avatar (fallback)
            const iniciais = (user.nome || 'U').split(' ').map(n => n[0]).join('').substring(0,2).toUpperCase();
            
            // Data de nascimento
            const dataNascimento = user.dataNascimento ? 
                new Date(user.dataNascimento).toLocaleDateString('pt-BR') : 'Não informada';
            
            let roleIcon = '';
            let roleColor = '';
            let roleBg = '';

            switch(user.role) {
                case 'aluno':
                    roleIcon = '👨‍🎓';
                    roleColor = '#10b981';
                    roleBg = '#d1fae5';
                    break;
                case 'professor':
                    roleIcon = '👨‍🏫';
                    roleColor = '#f59e0b';
                    roleBg = '#fef3c7';
                    break;
                case 'admin':
                    roleIcon = '👨‍💼';
                    roleColor = '#3b82f6';
                    roleBg = '#dbeafe';
                    break;
                case 'super_admin':
                    roleIcon = '👑';
                    roleColor = '#8b5cf6';
                    roleBg = '#ede9fe';
                    break;
                case 'setor_pedagogico':
                    roleIcon = '👩‍🏫';
                    roleColor = '#a855f7';
                    roleBg = '#f3e8ff';
                    break;
                case 'coordenacao_patio':
                    roleIcon = '🏃';
                    roleColor = '#f59e0b';
                    roleBg = '#fef3c7';
                    break;
                case 'cozinha':
                    roleIcon = '🍽️';
                    roleColor = '#10b981';
                    roleBg = '#d1fae5';
                    break;
                case 'gestao_geral':
                    roleIcon = '📊';
                    roleColor = '#1e3c72';
                    roleBg = '#e0f2fe';
                    break;
                case 'enfermaria':
                    roleIcon = '🏥';
                    roleColor = '#0891b2';
                    roleBg = '#cffafe';
                    break;
                case 'supervisao':
                    roleIcon = '🛡️';
                    roleColor = '#1e3a8a';
                    roleBg = '#dbeafe';
                    break;
                case 'psicologia':
                    roleIcon = '🧠';
                    roleColor = '#0d9488';
                    roleBg = '#ccfbf1';
                    break;
                case 'assistente-social':
                    roleIcon = '🤝';
                    roleColor = '#7c3aed';
                    roleBg = '#ede9fe';
                    break;
                case 'protagonismo':
                    roleIcon = '⭐';
                    roleColor = '#ea580c';
                    roleBg = '#ffedd5';
                    break;
                case 'biblioteca':
                    roleIcon = '📚';
                    roleColor = '#0ea5e9';
                    roleBg = '#e0f2fe';
                    break;
                case 'secretaria':                    
                    roleIcon = '🎓';                  
                    roleColor = '#10b981';            
                    roleBg = '#d1fae5';              
                    break;
                case 'recepcao':
                    roleIcon = '🛎️';
                    roleColor = '#0891b2';
                    roleBg = '#cffafe';
                    break;                            
                default:
                    roleIcon = '👤';
                    roleColor = '#6b7280';
                    roleBg = '#f3f4f6';
            }
            
            const modalBody = document.getElementById('modalBody');
            
            // Avatar HTML
            const avatarHtml = user.fotoPerfil ? 
                `<img src="${user.fotoPerfil}" style="width: 100%; height: 100%; object-fit: cover; border-radius: 50%;">` :
                `<span style="font-size: 48px; font-weight: bold; color: ${roleColor};">${iniciais}</span>`;
            
            // 🔥 PERFIL ALIMENTAR HTML
            let perfilAlimentarHtml = '';
            if (user.role === 'aluno' && (user.perfilAlimentar || user.refeicoesQueParticipa)) {
                let perfilText = '';
                let perfilColor = '';
                
                if (user.perfilAlimentar === 'sempre') {
                    perfilText = '✅ Sempre participa';
                    perfilColor = '#10b981';
                } else if (user.perfilAlimentar === 'as_vezes') {
                    perfilText = '⚠️ Participa às vezes';
                    perfilColor = '#f59e0b';
                } else if (user.perfilAlimentar === 'nunca') {
                    perfilText = '❌ Nunca participa';
                    perfilColor = '#ef4444';
                } else {
                    perfilText = '❓ Não informado';
                    perfilColor = '#6b7280';
                }
                
                let refeicoesHtml = '';
                if (user.refeicoesQueParticipa && user.refeicoesQueParticipa.length > 0) {
                    const refeicoesMap = {
                        'manha': '☀️ Manhã (8h-10h)',
                        'almoco': '🍽️ Almoço (11h-13h)',
                        'tarde': '🌙 Tarde (14h-16h)'
                    };
                    refeicoesHtml = `
                        <div style="margin-top: 10px;">
                            <div style="font-size: 0.7rem; color: #64748b; margin-bottom: 4px;">Refeições que participa:</div>
                            <div style="display: flex; gap: 8px; flex-wrap: wrap;">
                                ${user.refeicoesQueParticipa.map(r => `<span class="badge-refeicao" style="background: #e0e7ff; color: #4f46e5; padding: 3px 10px; border-radius: 20px; font-size: 0.7rem;">${refeicoesMap[r] || r}</span>`).join('')}
                            </div>
                        </div>
                    `;
                }
                
                perfilAlimentarHtml = `
                    <div style="background: #f8fafc; border-radius: 16px; padding: 20px; margin-bottom: 20px; border: 1px solid #e2e8f0;">
                        <h3 style="margin: 0 0 15px 0; font-size: 16px; color: #374151; display: flex; align-items: center; gap: 8px;">
                            <i class="fas fa-utensils" style="color: ${perfilColor};"></i>
                            Perfil Alimentar
                        </h3>
                        <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 15px;">
                            <div>
                                <div style="font-size: 0.7rem; color: #64748b; margin-bottom: 4px;">Preferência</div>
                                <div style="font-weight: 600; color: ${perfilColor};">${perfilText}</div>
                            </div>
                        </div>
                        ${refeicoesHtml}
                    </div>
                `;
            }
            
            modalBody.innerHTML = `
                <div class="perfil-view" style="padding: 0; max-height: 85vh; overflow-y: auto;">
                    <!-- HEADER COM AVATAR -->
                    <div style="background: linear-gradient(135deg, ${roleColor}, ${roleColor}cc); padding: 30px; color: white; text-align: center;" class="perfil-view-hero">
                        <div class="perfil-view-avatar" style="
                            width: 100px;
                            height: 100px;
                            background: white;
                            border-radius: 50%;
                            display: flex;
                            align-items: center;
                            justify-content: center;
                            margin: 0 auto 15px;
                            border: 4px solid white;
                            box-shadow: 0 8px 20px rgba(0,0,0,0.2);
                            overflow: hidden;
                        ">
                            ${avatarHtml}
                        </div>
                        <h2 style="margin: 0 0 5px; font-size: 24px;">${window.escHtml(user.nome || 'Usuário')}</h2>
                        <div style="display: inline-flex; align-items: center; gap: 8px; background: rgba(255,255,255,0.2); padding: 6px 16px; border-radius: 30px; margin-top: 8px;">
                            <span style="font-size: 18px;">${roleIcon}</span>
                            <span style="font-weight: 600;">${this.getRoleLabel(user.role)}</span>
                        </div>
                        <div style="margin-top: 10px;">
                            <span class="status-badge ${user.ativo ? 'active' : 'inactive'}" style="background: rgba(255,255,255,0.2); color: white; border: none;">
                                <i class="fas ${user.ativo ? 'fa-check-circle' : 'fa-ban'}"></i>
                                ${user.ativo ? 'Ativo' : 'Inativo'}
                            </span>
                            ${user.precisaAcessibilidade ? `
                                <span class="status-badge" style="background: #ffc107; color: #1e293b; margin-left: 8px;">
                                    <i class="fas fa-wheelchair"></i> Acessibilidade
                                </span>
                            ` : ''}
                        </div>
                    </div>
                    
                    <div class="perfil-view-corpo" style="padding: 25px;">
                        <!-- SEÇÃO 1: INFORMAÇÕES PESSOAIS -->
                        <div style="background: #f8fafc; border-radius: 16px; padding: 20px; margin-bottom: 20px; border: 1px solid #e2e8f0;">
                            <h3 style="margin: 0 0 15px; font-size: 1rem; color: #1e293b; display: flex; align-items: center; gap: 8px;">
                                <i class="fas fa-user" style="color: ${roleColor};"></i>
                                Informações Pessoais
                            </h3>
                            <div class="perfil-view-grid" style="display: grid; grid-template-columns: repeat(2, 1fr); gap: 15px;">
                                <div>
                                    <div style="font-size: 0.7rem; color: #64748b; margin-bottom: 2px;">Nome Completo</div>
                                    <div style="font-weight: 600; color: #0f172a;">${window.escHtml(user.nome || '—')}</div>
                                </div>
                                <div>
                                    <div style="font-size: 0.7rem; color: #64748b; margin-bottom: 2px;">Email</div>
                                    <div style="font-weight: 600; color: #0f172a;">${user.email || '—'}</div>
                                </div>
                                <div>
                                    <div style="font-size: 0.7rem; color: #64748b; margin-bottom: 2px;">CPF</div>
                                    <div>${cpfFormatado}</div>
                                </div>
                                <div>
                                    <div style="font-size: 0.7rem; color: #64748b; margin-bottom: 2px;">Telefone</div>
                                    <div>${telefoneFormatado}</div>
                                </div>
                                <div>
                                    <div style="font-size: 0.7rem; color: #64748b; margin-bottom: 2px;">Data de Nascimento</div>
                                    <div>${dataNascimento}</div>
                                </div>
                                <div>
                                    <div style="font-size: 0.7rem; color: #64748b; margin-bottom: 2px;">Gênero</div>
                                    <div>${user.genero ? (user.genero === 'masculino' ? 'Masculino' : user.genero === 'feminino' ? 'Feminino' : 'Outro') : '—'}</div>
                                </div>
                            </div>
                        </div>
                        
                        <!-- PERFIL ALIMENTAR (APENAS PARA ALUNOS) -->
                        ${perfilAlimentarHtml}
                        
                        <!-- SEÇÃO 2: ENDEREÇO -->
                        ${user.endereco || user.cidade || user.estado ? `
                        <div style="background: #f8fafc; border-radius: 16px; padding: 20px; margin-bottom: 20px; border: 1px solid #e2e8f0;">
                            <h3 style="margin: 0 0 15px; font-size: 1rem; color: #1e293b; display: flex; align-items: center; gap: 8px;">
                                <i class="fas fa-map-marker-alt" style="color: ${roleColor};"></i>
                                Endereço
                            </h3>
                            <div class="perfil-view-grid" style="display: grid; grid-template-columns: repeat(2, 1fr); gap: 15px;">
                                <div>
                                    <div style="font-size: 0.7rem; color: #64748b; margin-bottom: 2px;">Endereço</div>
                                    <div>${user.endereco || '—'}</div>
                                </div>
                                <div>
                                    <div style="font-size: 0.7rem; color: #64748b; margin-bottom: 2px;">Cidade</div>
                                    <div>${user.cidade || '—'}</div>
                                </div>
                                <div>
                                    <div style="font-size: 0.7rem; color: #64748b; margin-bottom: 2px;">Estado</div>
                                    <div>${user.estado || '—'}</div>
                                </div>
                                <div>
                                    <div style="font-size: 0.7rem; color: #64748b; margin-bottom: 2px;">CEP</div>
                                    <div>${user.cep || '—'}</div>
                                </div>
                            </div>
                        </div>
                        ` : ''}
                        
                        <!-- SEÇÃO 3: DADOS ACADÊMICOS/PROFISSIONAIS -->
                        <div style="background: #f8fafc; border-radius: 16px; padding: 20px; margin-bottom: 20px; border: 1px solid #e2e8f0;">
                            <h3 style="margin: 0 0 15px; font-size: 1rem; color: #1e293b; display: flex; align-items: center; gap: 8px;">
                                <i class="fas ${user.role === 'aluno' ? 'fa-graduation-cap' : 
                                        user.role === 'professor' ? 'fa-chalkboard-teacher' : 
                                        user.role === 'setor_pedagogico' ? 'fa-chalkboard-user' : 
                                        user.role === 'coordenacao_patio' ? 'fa-utensils' :
                                        user.role === 'cozinha' ? 'fa-kitchen-set' : 
                                        user.role === 'secretaria' ? 'fa-graduation-cap' :
                                        user.role === 'recepcao' ? 'fas fa-concierge-bell':
                                        'fa-user-tie'}" 
                                style="color: ${roleColor};"></i>
                                ${user.role === 'aluno' ? 'Dados Acadêmicos' : 
                                user.role === 'professor' ? 'Dados Profissionais' : 
                                user.role === 'setor_pedagogico' ? 'Dados do Setor Pedagógico' : 
                                user.role === 'coordenacao_patio' ? 'Dados da Coordenação' :
                                user.role === 'cozinha' ? 'Dados da Cozinha' : 
                                user.role === 'secretaria' ? 'Dados da Secretaria' :
                                user.rolde === 'recepcao' ? 'Dados da Recepção' :
                                'Dados Administrativos'}
                            </h3>
                            <div class="perfil-view-grid" style="display: grid; grid-template-columns: repeat(2, 1fr); gap: 15px;">
                                ${user.role === 'aluno' ? `
                                    <div>
                                        <div style="font-size: 0.7rem; color: #64748b; margin-bottom: 2px;">Curso</div>
                                        <div style="font-weight: 600; color: #0f172a;">${user.curso || '—'}</div>
                                    </div>
                                    <div>
                                        <div style="font-size: 0.7rem; color: #64748b; margin-bottom: 2px;">Turma</div>
                                        <div>${user.turma || '—'}</div>
                                    </div>
                                    <div>
                                        <div style="font-size: 0.7rem; color: #64748b; margin-bottom: 2px;">Ano</div>
                                        <div>${(() => {
                                            // Ano vem do cadastro (user.ano); se faltar, deduz do 1º dígito da turma (102 -> 1º Ano)
                                            const m = String(user.ano || '').match(/[1-3]/) || String(user.turma || '').match(/^[1-3]/);
                                            return m ? m[0] + 'º Ano' : '—';
                                        })()}</div>
                                    </div>
                                    <div>
                                        <div style="font-size: 0.7rem; color: #64748b; margin-bottom: 2px;">Matrícula</div>
                                        <div style="font-family: monospace;">${user.matricula || '—'}</div>
                                    </div>
                                ` : user.role === 'professor' ? `
                                    <div>
                                        <div style="font-size: 0.7rem; color: #64748b; margin-bottom: 2px;">Eixo</div>
                                        <div style="font-weight: 600; color: #0f172a;">${this.getEixoLabel(user.eixo)}</div>
                                    </div>
                                    <div>
                                        <div style="font-size: 0.7rem; color: #64748b; margin-bottom: 2px;">Departamento</div>
                                        <div>${user.departamento || '—'}</div>
                                    </div>
                                    <div>
                                        <div style="font-size: 0.7rem; color: #64748b; margin-bottom: 2px;">Titulação</div>
                                        <div>${user.titulacao || '—'}</div>
                                    </div>
                                    <div>
                                        <div style="font-size: 0.7rem; color: #64748b; margin-bottom: 2px;">Matrícula</div>
                                        <div style="font-family: monospace;">${user.matricula || '—'}</div>
                                    </div>
                                ` : user.role === 'setor_pedagogico' ? `
                                    <div>
                                        <div style="font-size: 0.7rem; color: #64748b; margin-bottom: 2px;">Departamento</div>
                                        <div style="font-weight: 600; color: #0f172a;">${user.departamento || '—'}</div>
                                    </div>
                                    <div>
                                        <div style="font-size: 0.7rem; color: #64748b; margin-bottom: 2px;">Matrícula</div>
                                        <div style="font-family: monospace;">${user.matricula || '—'}</div>
                                    </div>
                                    <div style="grid-column: span 2;">
                                        <div style="font-size: 0.7rem; color: #64748b; margin-bottom: 2px;">Atribuições</div>
                                        <div style="background: #f1f5f9; padding: 12px; border-radius: 8px; margin-top: 4px;">
                                            ${user.atribuicoes || '—'}
                                        </div>
                                    </div>
                                ` : user.role === 'secretaria' ? `
                                    <div>
                                        <div style="font-size: 0.7rem; color: #64748b; margin-bottom: 2px;">Departamento</div>
                                        <div style="font-weight: 600; color: #0f172a;">${user.departamento || '—'}</div>
                                    </div>
                                    <div>
                                        <div style="font-size: 0.7rem; color: #64748b; margin-bottom: 2px;">Matrícula</div>
                                        <div style="font-family: monospace;">${user.matricula || '—'}</div>
                                    </div>
                                    <div style="grid-column: span 2;">
                                        <div style="font-size: 0.7rem; color: #64748b; margin-bottom: 2px;">Nível de Acesso</div>
                                        <div style="background: #d1fae5; color: #065f46; padding: 10px 14px; border-radius: 8px; font-weight: 600; display: inline-block;">
                                            🎓 Secretaria
                                        </div>
                                    </div>
                                    ` : user.role === 'recepcao' ? `
                                    <div>
                                        <div style="font-size: 0.7rem; color: #64748b; margin-bottom: 2px;">Departamento</div>
                                        <div style="font-weight: 600; color: #0f172a;">${user.departamento || '—'}</div>
                                    </div>
                                    <div>
                                        <div style="font-size: 0.7rem; color: #64748b; margin-bottom: 2px;">Matrícula</div>
                                        <div style="font-family: monospace;">${user.matricula || '—'}</div>
                                    </div>
                                    <div style="grid-column: span 2;">
                                        <div style="font-size: 0.7rem; color: #64748b; margin-bottom: 2px;">Nível de Acesso</div>
                                        <div style="background: #cffafe; color: #0891b2; padding: 10px 14px; border-radius: 8px; font-weight: 600; display: inline-block;">
                                            🛎️ Recepção
                                        </div>
                                    </div>
                                ` : `
                                    ${user.role === 'biblioteca' ? `
                                        <div>
                                            <div style="font-size: 0.7rem; color: #64748b; margin-bottom: 2px;">Departamento</div>
                                            <div style="font-weight: 600; color: #0f172a;">${user.departamento || '—'}</div>
                                        </div>
                                        <div>
                                            <div style="font-size: 0.7rem; color: #64748b; margin-bottom: 2px;">Matrícula</div>
                                            <div style="font-family: monospace;">${user.matricula || '—'}</div>
                                        </div>
                                    ` : ''}
                                    <div>
                                        <div style="font-size: 0.7rem; color: #64748b; margin-bottom: 2px;">Departamento</div>
                                        <div style="font-weight: 600; color: #0f172a;">${user.departamento || '—'}</div>
                                    </div>
                                    <div>
                                        <div style="font-size: 0.7rem; color: #64748b; margin-bottom: 2px;">Nível</div>
                                        <div>${user.role === 'super_admin' ? 'Super Administrador' : 
                                            user.role === 'coordenacao_patio' ? 'Coordenação de Pátio' :
                                            user.role === 'cozinha' ? 'Cozinha' : 'Administrador'}</div>
                                    </div>
                                `}
                            </div>
                        </div>
                        
                        <!-- SEÇÃO 4: FOTO DE PERFIL -->
                        ${user.fotoPerfil ? `
                        <div style="background: #f8fafc; border-radius: 16px; padding: 20px; margin-bottom: 20px; border: 1px solid #e2e8f0;">
                            <h3 style="margin: 0 0 15px; font-size: 1rem; color: #1e293b; display: flex; align-items: center; gap: 8px;">
                                <i class="fas fa-image" style="color: ${roleColor};"></i>
                                Foto de Perfil
                            </h3>
                            <div style="text-align: center;">
                                <img src="${user.fotoPerfil}" style="max-width: 250px; max-height: 250px; border-radius: 12px; object-fit: cover; box-shadow: 0 4px 12px rgba(0,0,0,0.1);">
                                <div style="margin-top: 8px; font-size: 0.7rem; color: #64748b;">
                                    <i class="fas fa-calendar-alt"></i> Atualizada em: ${ultimaAtualizacao}
                                </div>
                            </div>
                        </div>
                        ` : ''}
                        
                        <!-- SEÇÃO 5: SISTEMA E SEGURANÇA -->
                        <div style="background: #f8fafc; border-radius: 16px; padding: 20px; border: 1px solid #e2e8f0;">
                            <h3 style="margin: 0 0 15px; font-size: 1rem; color: #1e293b; display: flex; align-items: center; gap: 8px;">
                                <i class="fas fa-shield-alt" style="color: ${roleColor};"></i>
                                Sistema & Segurança
                            </h3>
                            <div class="perfil-view-grid" style="display: grid; grid-template-columns: repeat(2, 1fr); gap: 15px;">
                                <div>
                                    <div style="font-size: 0.7rem; color: #64748b; margin-bottom: 2px;">Data de Cadastro</div>
                                    <div>${dataCadastro}</div>
                                </div>
                                <div>
                                    <div style="font-size: 0.7rem; color: #64748b; margin-bottom: 2px;">Última Atualização</div>
                                    <div>${ultimaAtualizacao}</div>
                                </div>
                                <div>
                                    <div style="font-size: 0.7rem; color: #64748b; margin-bottom: 2px;">2FA (Autenticação)</div>
                                    <div>${user.twoFactorEnabled ? '<span style="color: #10b981;"><i class="fas fa-check-circle"></i> Ativado</span>' : '<span style="color: #6b7280;"><i class="fas fa-times-circle"></i> Desativado</span>'}</div>
                                </div>
                                <div>
                                    <div style="font-size: 0.7rem; color: #64748b; margin-bottom: 2px;">Telefone Verificado</div>
                                    <div>${user.telefoneVerificado ? '<span style="color: #10b981;">✅ Sim</span>' : '<span style="color: #6b7280;">❌ Não</span>'}</div>
                                </div>
                                ${user.precisaAcessibilidade ? `
                                    <div>
                                        <div style="font-size: 0.7rem; color: #64748b; margin-bottom: 2px;">Condição de Acessibilidade</div>
                                        <div>${user.condicaoAcessibilidade || 'Não especificada'} ${user.outraCondicao ? `- ${user.outraCondicao}` : ''}</div>
                                    </div>
                                ` : ''}
                                ${user.atribuicoes ? `
                                    <div style="grid-column: span 2;">
                                        <div style="font-size: 0.7rem; color: #64748b; margin-bottom: 2px;">Atribuições Pedagógicas</div>
                                        <div style="background: #f1f5f9; padding: 8px; border-radius: 6px; font-size: 0.8rem;">${user.atribuicoes}</div>
                                    </div>
                                ` : ''}
                            </div>
                        </div>
                        
                        ${window.Usuario2FA ? window.Usuario2FA.secao(user) : ''}

                        <!-- FOOTER COM ID -->
                        <div style="margin-top: 20px; text-align: right; font-size: 0.7rem; color: #94a3b8;">
                            <i class="fas fa-fingerprint"></i> ID: ${user._id}
                        </div>
                    </div>
                </div>
            `;
            
            document.getElementById('modalTitle').innerHTML = `<i class="fas fa-user-circle" style="color: ${roleColor};"></i> Perfil de ${window.escHtml(user.nome || 'Usuário')}`;
            this.configurarModal({ hideSave: true });
            
            this.openModal();
            
        } catch (error) {
            console.error('❌ Erro ao visualizar perfil:', error);
            this.showToast('❌ Erro ao carregar perfil: ' + error.message, 'error');
        }
    },

    gerarPaginacao(pagination, tipo) {
        if (!pagination || pagination.pages <= 1) return '';
        
        return `
            <div class="pagination">
                <button class="btn-pagination" 
                        ${pagination.page === 1 ? 'disabled' : ''}
                        onclick="admin.mudarPagina('${tipo}', ${pagination.page - 1})">
                    <i class="fas fa-chevron-left"></i> Anterior
                </button>
                <span>Página ${pagination.page} de ${pagination.pages}</span>
                <button class="btn-pagination"
                        ${pagination.page === pagination.pages ? 'disabled' : ''}
                        onclick="admin.mudarPagina('${tipo}', ${pagination.page + 1})">
                    Próxima <i class="fas fa-chevron-right"></i>
                </button>
            </div>
        `;
    },

    // ============ EDITAR USUÁRIO (VERSÃO CORRIGIDA - BUSCA DADOS ATUALIZADOS) ============
    async editarUsuario(usuarioId) {
        console.log('✏️ Admin editando usuário:', usuarioId);
        
        try {
            this.showToast('🔄 Carregando dados do usuário...', 'info');
            
            const token = localStorage.getItem('auth_token');
            
            // 🔥 BUSCAR DADOS ATUALIZADOS DIRETAMENTE DO BANCO
            const response = await fetch(`/api/admin/usuarios/${usuarioId}`, {
                headers: { 'Authorization': `Bearer ${token}` }
            });
            
            const data = await response.json();
            
            if (!data.success) {
                throw new Error(data.error || 'Erro ao carregar usuário');
            }
            
            const usuario = data.user;
            
            console.log('📋 Dados atualizados do usuário:', usuario);
            
            // Abrir modal com os dados atualizados
            this.abrirModalUsuario(usuarioId);
            
        } catch (error) {
            console.error('❌ Erro ao editar usuário:', error);
            this.showToast('❌ ' + error.message, 'error');
        }
    },

    mudarPagina(tipo, page) {
        if (page < 1) return;
        this.filtros[tipo].page = page;
        this.loadSection(tipo);
    },

    handleGlobalSearch(value) {
        if (this.currentSection === 'usuarios') {
            this.filtros.usuarios.search = value;
            this.filtros.usuarios.page = 1;
            this.loadUsuarios();
        } else if (this.currentSection === 'turmas') {
            this.filtros.turmas.search = value;
            this.filtros.turmas.page = 1;
            this.loadTurmas();
        } else if (this.currentSection === 'provas') {
            this.filtros.provas.search = value;
            this.filtros.provas.page = 1;
            this.loadProvas();
        }
    },

    // ============ MODAL USUÁRIO ============

    // ============ ABRIR MODAL USUÁRIO (CURSOS + EIXOS + FOTO) ============
    async abrirModalUsuario(usuarioId = null) {
        // 🔥 Reset de estado de foto
        this._fotoParaUpload = null;
        this._removerFoto = false;

        // Cursos e eixos são pedidos junto com o usuário, sem esperar um pelo outro
        const buscarLista = (url) => fetch(url, {
            headers: { 'Authorization': `Bearer ${localStorage.getItem('auth_token')}` }
        }).then(r => r.json()).catch(error => {
            console.error(`❌ Erro ao buscar ${url}:`, error);
            return {};
        });
        const listas = Promise.all([buscarLista('/api/admin/cursos'), buscarLista('/api/admin/eixos')]);

        let usuario = null;

        if (usuarioId) {
            try {
                const token = localStorage.getItem('auth_token');
                const response = await fetch(`/api/admin/usuarios/${usuarioId}`, {
                    headers: { 'Authorization': `Bearer ${token}` }
                });
                const data = await response.json();
                if (data.success) {
                    usuario = data.user;
                } else {
                    throw new Error(data.error || 'Erro ao carregar usuário');
                }
            } catch (error) {
                this.showToast('❌ Erro ao carregar dados do usuário', 'error');
                return;
            }
        }

        const [dadosCursos, dadosEixos] = await listas;
        const cursosDoBanco = (dadosCursos.success && dadosCursos.cursos) || [];
        let eixosDoBanco = (dadosEixos.success && dadosEixos.eixos) || [];

        if (eixosDoBanco.length === 0) {
            eixosDoBanco = [
                { nome: 'natureza', label: '🌿 Ciências da Natureza', icone: 'fa-leaf', cor: '#10b981' },
                { nome: 'humanas', label: '📜 Ciências Humanas', icone: 'fa-book', cor: '#8b5cf6' },
                { nome: 'linguagens', label: '📚 Linguagens', icone: 'fa-language', cor: '#f59e0b' },
                { nome: 'desenvolvimento', label: '💻 Desenvolvimento de Sistemas', icone: 'fa-code', cor: '#3b82f6' },
                { nome: 'gestao', label: '📊 Gestão e Negócios', icone: 'fa-chart-line', cor: '#ec4899' },
                { nome: 'turismo', label: '✈️ Turismo e Hospitalidade', icone: 'fa-plane', cor: '#06b6d4' },
                { nome: 'ambiente', label: '🌱 Meio Ambiente', icone: 'fa-seedling', cor: '#10b981' }
            ];
        }

        const nome = usuario?.nome || '';
        const email = usuario?.email || '';
        const role = usuario?.role || 'aluno';
        const ativo = usuario?.ativo !== false;
        const id = usuario?._id || usuario?.id || '';
        const cpf = usuario?.cpf || '';
        const telefone = usuario?.telefone || '';
        const matricula = usuario?.matricula || '';
        const cursoSelecionado = usuario?.curso || '';
        const turma = usuario?.turma || '';
        const eixo = usuario?.eixo || '';
        const departamento = usuario?.departamento || '';
        const titulacao = usuario?.titulacao || '';
        const precisaAcessibilidade = usuario?.precisaAcessibilidade || false;
        const condicaoAcessibilidade = usuario?.condicaoAcessibilidade || '';
        const atribuicoes = usuario?.atribuicoes || '';
        const perfilAlimentar = usuario?.perfilAlimentar || 'nao_informado';
        const refeicoesQueParticipa = usuario?.refeicoesParticipa || [];

        // 🔥 FOTO
        const fotoAtual = usuario?.fotoPerfil || null;

        const escapeStr = (str) => String(str || '').replace(/"/g, '&quot;').replace(/'/g, '&#039;');

        const gerarOpcoesCursos = () => {
            if (!cursosDoBanco || cursosDoBanco.length === 0) {
                return '<option value="">Nenhum curso disponível</option>';
            }
            let options = '<option value="">Selecione um curso...</option>';
            const cursosOrdenados = [...cursosDoBanco].sort((a, b) => a.nome.localeCompare(b.nome));
            cursosOrdenados.forEach(curso => {
                if (curso.ativo === false) return;
                const selected = cursoSelecionado === curso.nome ? 'selected' : '';
                options += `<option value="${escapeStr(curso.nome)}" ${selected}>${curso.nome}</option>`;
            });
            return options;
        };

        const gerarOpcoesEixos = () => {
            if (!eixosDoBanco || eixosDoBanco.length === 0) {
                return '<option value="">Nenhum eixo cadastrado</option>';
            }
            let options = '<option value="">Selecione um eixo...</option>';
            const eixosOrdenados = [...eixosDoBanco].sort((a, b) =>
                (a.label || a.nome).localeCompare(b.label || b.nome)
            );
            eixosOrdenados.forEach(item => {
                if (item.ativo === false) return;
                const valor = item.nome;
                const label = item.label || item.nome;
                const icone = item.icone ? `<i class="fas ${item.icone}"></i> ` : '';
                const selected = eixo === valor ? 'selected' : '';
                options += `<option value="${escapeStr(valor)}" ${selected}>${icone}${label}</option>`;
            });
            return options;
        };

        const modalBody = document.getElementById('modalBody');

        modalBody.innerHTML = `
            <form id="userForm" style="padding: 20px;">
                <!-- 🔥 FOTO DE PERFIL -->
                <div class="form-group" style="text-align: center; margin-bottom: 20px;">
                    <label style="display: block; margin-bottom: 10px; font-weight: 600;">
                        <i class="fas fa-camera"></i> Foto de Perfil
                    </label>
                    <div style="display: flex; flex-direction: column; align-items: center; gap: 10px;">
                        <div id="fotoPreviewContainer" style="width: 110px; height: 110px;">
                            ${fotoAtual ? `
                                <img id="fotoPreview" src="${fotoAtual}" alt="Foto atual"
                                    style="width: 110px; height: 110px; border-radius: 50%; object-fit: cover; border: 3px solid #1e3a8a; box-shadow: 0 4px 12px rgba(0,0,0,0.1);">
                            ` : `
                                <div id="fotoPreview" style="width: 110px; height: 110px; border-radius: 50%; background: #e5e7eb; display: flex; align-items: center; justify-content: center; border: 3px dashed #9ca3af; color: #6b7280;">
                                    <i class="fas fa-user" style="font-size: 40px;"></i>
                                </div>
                            `}
                        </div>
                        <input type="file" id="userFotoInput" accept="image/png,image/jpeg,image/jpg,image/webp" style="display: none;">
                        <div style="display: flex; gap: 8px;">
                            <button type="button"
                                    onclick="document.getElementById('userFotoInput').click()"
                                    style="padding: 6px 14px; border-radius: 8px; border: 1px solid #d1d5db; background: white; cursor: pointer; font-size: 13px;">
                                <i class="fas fa-upload"></i> ${fotoAtual ? 'Trocar foto' : 'Escolher foto'}
                            </button>
                            ${fotoAtual ? `
                                <button type="button" id="btnRemoverFoto"
                                        style="padding: 6px 14px; border-radius: 8px; border: 1px solid #fca5a5; background: #fef2f2; color: #dc2626; cursor: pointer; font-size: 13px;">
                                    <i class="fas fa-trash"></i> Remover
                                </button>
                            ` : ''}
                        </div>
                        <small style="color: #6b7280; font-size: 11px;">JPG, PNG ou WEBP · Máx. 5MB</small>
                    </div>
                </div>

                <div class="form-group">
                    <label><i class="fas fa-user"></i> Nome Completo</label>
                    <input type="text" id="userNome" class="form-control" value="${escapeStr(nome)}" required>
                </div>

                <div class="form-group">
                    <label><i class="fas fa-envelope"></i> Email</label>
                    <input type="email" id="userEmail" class="form-control" value="${escapeStr(email)}" required>
                </div>

                <div class="form-row">
                    <div class="form-group">
                        <label><i class="fas fa-user-tag"></i> Perfil</label>
                        <select id="userRole" class="form-control" onchange="admin.toggleCamposRole()">
                            <option value="aluno" ${role === 'aluno' ? 'selected' : ''}>Aluno</option>
                            <option value="professor" ${role === 'professor' ? 'selected' : ''}>Professor</option>
                            <option value="admin" ${role === 'admin' ? 'selected' : ''}>Admin</option>
                            <option value="super_admin" ${role === 'super_admin' ? 'selected' : ''}>Super Admin</option>
                            <option value="setor_pedagogico" ${role === 'setor_pedagogico' ? 'selected' : ''}>Setor Pedagógico</option>
                            <option value="coordenacao_patio" ${role === 'coordenacao_patio' ? 'selected' : ''}>Coordenação de Pátio</option>
                            <option value="cozinha" ${role === 'cozinha' ? 'selected' : ''}>Cozinha</option>
                            <option value="gestao_geral" ${role === 'gestao_geral' ? 'selected' : ''}>Gestão Geral</option>
                            <option value="enfermaria" ${role === 'enfermaria' ? 'selected' : ''}>Enfermaria</option>
                            <option value="supervisao" ${role === 'supervisao' ? 'selected' : ''}>Supervisão</option>
                            <option value="psicologia" ${role === 'psicologia' ? 'selected' : ''}>Psicologia</option>
                            <option value="assistente-social" ${role === 'assistente-social' ? 'selected' : ''}>Assistente Social</option>
                            <option value="protagonismo" ${role === 'protagonismo' ? 'selected' : ''}>Protagonismo</option>
                            <option value="biblioteca" ${role === 'biblioteca' ? 'selected' : ''}>Biblioteca</option>
                            <option value="secretaria" ${role === 'secretaria' ? 'selected' : ''}>Secretaria</option>
                            <option value="gestao-adm" ${role === 'gestao-adm' ? 'selected' : ''}>Gestão ADM</option>
                            <option value="recepcao" ${role === 'recepcao' ? 'selected' : ''}>Recepção</option>
                        </select>
                    </div>

                    <div class="form-group">
                        <label><i class="fas fa-circle"></i> Status</label>
                        <select id="userStatus" class="form-control">
                            <option value="true" ${ativo ? 'selected' : ''}>Ativo</option>
                            <option value="false" ${!ativo ? 'selected' : ''}>Inativo</option>
                        </select>
                    </div>
                </div>

                <div class="form-row">
                    <div class="form-group">
                        <label><i class="fas fa-id-card"></i> CPF</label>
                        <input type="text" id="userCPF" class="form-control" value="${cpf}" oninput="formatarCPF(this)" maxlength="14" required>
                    </div>
                    <div class="form-group">
                        <label><i class="fas fa-phone"></i> Telefone</label>
                        <input type="text" id="userTelefone" class="form-control" value="${telefone}" oninput="formatarTelefone(this)" maxlength="15" required>
                    </div>
                </div>

                <div class="form-group">
                    <label><i class="fas fa-hashtag"></i> Matrícula</label>
                    <input type="text" id="userMatricula" class="form-control" value="${escapeStr(matricula)}" maxlength="6" placeholder="6 dígitos">
                </div>

                <!-- ALUNO -->
                <div id="alunoFields" class="role-specific" style="${role === 'aluno' ? 'display: block;' : 'display: none;'}">
                    <div class="form-row">
                        <div class="form-group">
                            <label><i class="fas fa-graduation-cap"></i> Curso</label>
                            <select id="userCurso" class="form-control">
                                ${gerarOpcoesCursos()}
                            </select>
                            ${cursosDoBanco.length === 0 ? '<small style="color: #ef4444;">⚠️ Nenhum curso encontrado no banco. Contate o administrador.</small>' : ''}
                        </div>
                        <div class="form-group">
                            <label><i class="fas fa-users"></i> Turma</label>
                            <input type="text" id="userTurma" class="form-control" value="${escapeStr(turma)}" placeholder="Ex: 101, 102">
                        </div>
                    </div>

                    <div style="margin-top: 15px; padding: 15px; background: #f8fafc; border-radius: 12px; border: 1px solid #e2e8f0;">
                        <h4 style="margin: 0 0 10px 0; font-size: 0.9rem; color: #334155;">
                            <i class="fas fa-utensils"></i> Preferências Alimentares
                        </h4>
                        <div class="form-group">
                            <label>Participa das refeições?</label>
                            <select id="userPerfilAlimentar" class="form-control">
                                <option value="sempre" ${perfilAlimentar === 'sempre' ? 'selected' : ''}>✅ Sim, sempre participo</option>
                                <option value="as_vezes" ${perfilAlimentar === 'as_vezes' ? 'selected' : ''}>⚠️ Participo às vezes</option>
                                <option value="nunca" ${perfilAlimentar === 'nunca' ? 'selected' : ''}>❌ Não, nunca participo</option>
                                <option value="nao_informado" ${perfilAlimentar === 'nao_informado' ? 'selected' : ''}>❓ Prefiro não informar</option>
                            </select>
                        </div>

                        <div id="refeicoesDiv" style="${perfilAlimentar === 'sempre' || perfilAlimentar === 'as_vezes' ? 'display: block;' : 'display: none;'}">
                            <label>Quais refeições participa?</label>
                            <div style="display: flex; gap: 15px; margin-top: 8px;">
                                <label>
                                    <input type="checkbox" value="manha" ${refeicoesQueParticipa.includes('manha') ? 'checked' : ''}> ☀️ Manhã (8h-10h)
                                </label>
                                <label>
                                    <input type="checkbox" value="almoco" ${refeicoesQueParticipa.includes('almoco') ? 'checked' : ''}> 🍽️ Almoço (11h-13h)
                                </label>
                                <label>
                                    <input type="checkbox" value="tarde" ${refeicoesQueParticipa.includes('tarde') ? 'checked' : ''}> 🌙 Tarde (14h-16h)
                                </label>
                            </div>
                        </div>
                    </div>

                    <div class="checkbox-group" style="margin: 10px 0;">
                        <input type="checkbox" id="userAcessibilidade" ${precisaAcessibilidade ? 'checked' : ''}>
                        <label for="userAcessibilidade"><i class="fas fa-wheelchair"></i> Necessita de acessibilidade</label>
                    </div>

                    <div id="campoDescricaoAcessibilidade" style="display: ${precisaAcessibilidade ? 'block' : 'none'}; margin: 12px 0 0 0; background: #f5f3ff; border: 1px solid #ddd6fe; border-radius: 10px; padding: 15px;">
                        <label for="userCondicaoAcessibilidade" style="font-weight: 600; font-size: 13px; color: #5b21b6; display: block; margin-bottom: 8px;">
                            <i class="fas fa-pen"></i> Descreva a acessibilidade
                        </label>
                        <textarea id="userCondicaoAcessibilidade"
                                rows="3"
                                maxlength="500"
                                placeholder="Ex: Baixa visão, intérprete de Libras, cadeirante, TDAH, autismo, dislexia..."
                                style="width: 100%; padding: 10px 12px; border: 1px solid #c4b5fd; border-radius: 8px; font-size: 14px; resize: vertical; font-family: inherit; box-sizing: border-box;">${escapeStr(condicaoAcessibilidade)}</textarea>
                        <small style="color: #7c3aed; font-size: 11px; display: block; margin-top: 6px;">
                            <i class="fas fa-info-circle"></i> Esta informação ajuda professores e equipe pedagógica a adaptar atividades.
                        </small>
                    </div>
                </div>

                <!-- PROFESSOR -->
                <div id="professorFields" class="role-specific" style="${role === 'professor' ? 'display: block;' : 'display: none;'}">
                    <div class="form-row">
                        <div class="form-group">
                            <label><i class="fas fa-sitemap"></i> Eixo</label>
                            <select id="userEixo" class="form-control">
                                ${gerarOpcoesEixos()}
                            </select>
                            ${eixosDoBanco.length === 0 ? `
                                <small style="color: #ef4444; font-size: 11px;">
                                    <i class="fas fa-exclamation-triangle"></i> Nenhum eixo cadastrado.
                                    <a href="#" onclick="admin.closeModal(); admin.loadEixos(); return false;" style="color: #3b82f6;">
                                        Cadastrar eixos
                                    </a>
                                </small>
                            ` : ''}
                        </div>
                        <div class="form-group">
                            <label><i class="fas fa-building"></i> Departamento</label>
                            <input type="text" id="userDepartamento" class="form-control" value="${escapeStr(departamento)}">
                        </div>
                    </div>
                    <div class="form-group">
                        <label><i class="fas fa-award"></i> Titulação</label>
                        <input type="text" id="userTitulacao" class="form-control" value="${escapeStr(titulacao)}">
                    </div>
                </div>

                <!-- SETOR PEDAGÓGICO -->
                <div id="setorPedagogicoFields" class="role-specific" style="${role === 'setor_pedagogico' ? 'display: block;' : 'display: none;'}">
                    <div class="form-row">
                        <div class="form-group">
                            <label><i class="fas fa-building"></i> Departamento</label>
                            <input type="text" id="userDepartamento" class="form-control" value="${escapeStr(departamento)}">
                        </div>
                        <div class="form-group">
                            <label><i class="fas fa-id-card"></i> Matrícula</label>
                            <input type="text" id="userMatricula" class="form-control" value="${escapeStr(matricula)}" maxlength="6" placeholder="6 dígitos">
                        </div>
                    </div>
                    <div class="form-group">
                        <label><i class="fas fa-tasks"></i> Atribuições</label>
                        <textarea id="userAtribuicoes" class="form-control" rows="2" placeholder="Ex: Acompanhamento AEE, Sala de Recursos...">${escapeStr(atribuicoes)}</textarea>
                    </div>
                </div>

                <!-- GESTÃO GERAL -->
                <div id="gestaoGeralFields" class="role-specific" style="${role === 'gestao_geral' ? 'display: block;' : 'display: none;'}">
                    <div class="form-group">
                        <label><i class="fas fa-building"></i> Departamento</label>
                        <input type="text" id="departamentoUsuario" class="form-control" value="${escapeStr(usuario?.departamento || '')}">
                    </div>
                    <div class="form-group">
                        <label><i class="fas fa-id-card"></i> Matrícula</label>
                        <input type="text" id="matriculaUsuario" class="form-control" value="${escapeStr(usuario?.matricula || '')}" maxlength="6" placeholder="6 dígitos">
                    </div>
                    <div class="info-card" style="background: #e0f2fe; margin-top: 10px;">
                        <i class="fas fa-info-circle"></i>
                        <span>A Gestão Geral controla o rodízio de refeições por turma.</span>
                    </div>
                </div>

                <!-- SUPERVISÃO -->
                <div id="supervisaoFields" class="role-specific" style="${role === 'supervisao' ? 'display: block;' : 'display: none;'}">
                    <div class="form-row">
                        <div class="form-group">
                            <label><i class="fas fa-building"></i> Departamento</label>
                            <input type="text" id="userDepartamento" class="form-control" value="${escapeStr(departamento)}">
                        </div>
                        <div class="form-group">
                            <label><i class="fas fa-id-card"></i> Matrícula</label>
                            <input type="text" id="userMatricula" class="form-control" value="${escapeStr(matricula)}" maxlength="6" placeholder="6 dígitos">
                        </div>
                    </div>
                    <div class="info-card" style="background: #e0f2fe; margin-top: 10px;">
                        <i class="fas fa-info-circle"></i>
                        <span>Supervisão gerencia ocorrências, advertências, suspensões e encaminhamentos de alunos.</span>
                    </div>
                </div>

                <!-- PSICOLOGIA -->
                <div id="psicologiaFields" class="role-specific" style="${role === 'psicologia' ? 'display: block;' : 'display: none;'}">
                    <div class="form-row">
                        <div class="form-group">
                            <label><i class="fas fa-building"></i> Departamento</label>
                            <input type="text" id="userDepartamento" class="form-control" value="${escapeStr(departamento)}">
                        </div>
                        <div class="form-group">
                            <label><i class="fas fa-id-card"></i> Matrícula</label>
                            <input type="text" id="userMatricula" class="form-control" value="${escapeStr(matricula)}" maxlength="6" placeholder="6 dígitos">
                        </div>
                    </div>
                    <div class="form-group">
                        <label><i class="fas fa-brain"></i> Especialidade</label>
                        <input type="text" id="userEspecialidade" class="form-control"
                            value="${escapeStr(usuario?.especialidade || '')}"
                            placeholder="Ex: Psicologia Clínica, Psicopedagogia...">
                    </div>
                    <div class="form-group">
                        <label><i class="fas fa-id-badge"></i> CRP</label>
                        <input type="text" id="userCrp" class="form-control"
                            value="${escapeStr(usuario?.crp || '')}"
                            placeholder="Ex: CRP 06/123456">
                    </div>
                    <div class="info-card" style="background: #ccfbf1; margin-top: 10px;">
                        <i class="fas fa-info-circle"></i>
                        <span>Psicologia gerencia escutas, manejo de crises emocionais e ações socioemocionais.</span>
                    </div>
                </div>

                <!-- ASSISTENTE SOCIAL -->
                <div id="assistenteSocialFields" class="role-specific" style="${role === 'assistente-social' ? 'display: block;' : 'display: none;'}">
                    <div class="form-row">
                        <div class="form-group">
                            <label><i class="fas fa-building"></i> Departamento</label>
                            <input type="text" id="userDepartamento" class="form-control" value="${escapeStr(departamento)}">
                        </div>
                        <div class="form-group">
                            <label><i class="fas fa-id-card"></i> Matrícula</label>
                            <input type="text" id="userMatricula" class="form-control" value="${escapeStr(matricula)}" maxlength="6" placeholder="6 dígitos">
                        </div>
                    </div>
                    <div class="form-group">
                        <label><i class="fas fa-id-badge"></i> CRESS</label>
                        <input type="text" id="userCress" class="form-control"
                            value="${escapeStr(usuario?.cress || '')}"
                            placeholder="Ex: CRESS 12345">
                    </div>
                    <div class="info-card" style="background: #ede9fe; margin-top: 10px;">
                        <i class="fas fa-info-circle"></i>
                        <span>Assistente Social gerencia evasão escolar, vulnerabilidades e encaminhamentos.</span>
                    </div>
                </div>

                <!-- PROTAGONISMO -->
                <div id="protagonismoFields" class="role-specific" style="${role === 'protagonismo' ? 'display: block;' : 'display: none;'}">
                    <div class="form-row">
                        <div class="form-group">
                            <label><i class="fas fa-building"></i> Departamento</label>
                            <input type="text" id="userDepartamento" class="form-control" value="${escapeStr(departamento)}">
                        </div>
                        <div class="form-group">
                            <label><i class="fas fa-id-card"></i> Matrícula</label>
                            <input type="text" id="userMatricula" class="form-control" value="${escapeStr(matricula)}" maxlength="6" placeholder="6 dígitos">
                        </div>
                    </div>
                    <div class="info-card" style="background: #ffedd5; margin-top: 10px;">
                        <i class="fas fa-info-circle"></i>
                        <span>Protagonismo gerencia clubes, tutoria, candidatos e eleições de líderes.</span>
                    </div>
                </div>

                <!-- BIBLIOTECA -->
                <div id="bibliotecaFields" class="role-specific" style="${role === 'biblioteca' ? 'display: block;' : 'display: none;'}">
                    <div class="form-row">
                        <div class="form-group">
                            <label><i class="fas fa-building"></i> Departamento</label>
                            <input type="text" id="userDepartamento" class="form-control" value="${escapeStr(departamento)}">
                        </div>
                        <div class="form-group">
                            <label><i class="fas fa-id-card"></i> Matrícula</label>
                            <input type="text" id="userMatricula" class="form-control" value="${escapeStr(matricula)}" maxlength="6" placeholder="6 dígitos">
                        </div>
                    </div>
                    <div class="info-card" style="background: #e0f2fe; margin-top: 10px;">
                        <i class="fas fa-info-circle"></i>
                        <span>Biblioteca gerencia registros de frequência, atividades e empréstimos de livros.</span>
                    </div>
                </div>

                <!-- SECRETARIA -->
                <div id="secretariaFields" class="role-specific" style="${role === 'secretaria' ? 'display: block;' : 'display: none;'}">
                    <div class="form-group">
                        <label><i class="fas fa-building"></i> Departamento</label>
                        <input type="text" id="userDepartamento" class="form-control" value="${escapeStr(departamento)}">
                    </div>
                    <div class="form-group">
                        <label><i class="fas fa-id-card"></i> Matrícula</label>
                        <input type="text" id="userMatricula" class="form-control" value="${escapeStr(matricula)}" maxlength="6" placeholder="6 dígitos">
                    </div>
                    <div class="info-card" style="background: #d1fae5; margin-top: 10px;">
                        <i class="fas fa-info-circle"></i>
                        <span>Secretaria consulta as justificativas de falta cadastradas pela Gestão Geral.</span>
                    </div>
                </div>

                <!-- RECEPÇÃO -->
                <div id="recepcaoFields" class="role-specific" style="${role === 'recepcao' ? 'display: block;' : 'display: none;'}">
                    <div class="form-row">
                        <div class="form-group">
                            <label><i class="fas fa-building"></i> Departamento</label>
                            <input type="text" id="userDepartamento" class="form-control" value="${escapeStr(departamento)}">
                        </div>
                        <div class="form-group">
                            <label><i class="fas fa-id-card"></i> Matrícula</label>
                            <input type="text" id="userMatricula" class="form-control" value="${escapeStr(matricula)}" maxlength="6" placeholder="6 dígitos">
                        </div>
                    </div>
                    <div class="info-card" style="background: #cffafe; margin-top: 10px;">
                        <i class="fas fa-info-circle"></i>
                        <span>A Recepção verifica/busca as autorizações de alunos por QR Code ou manualmente, com filtro por data.</span>
                    </div>
                </div>

                <!-- GESTÃO ADM -->
                <div id="gestaoAdmFields" class="role-specific" style="${role === 'gestao-adm' ? 'display: block;' : 'display: none;'}">
                    <div class="form-row">
                        <div class="form-group">
                            <label><i class="fas fa-building"></i> Departamento</label>
                            <input type="text" id="userDepartamento" class="form-control" value="${escapeStr(departamento)}">
                        </div>
                        <div class="form-group">
                            <label><i class="fas fa-id-card"></i> Matrícula</label>
                            <input type="text" id="userMatricula" class="form-control" value="${escapeStr(matricula)}" maxlength="6" placeholder="6 dígitos">
                        </div>
                    </div>
                    <div class="info-card" style="background: #e0e7ff; margin-top: 10px;">
                        <i class="fas fa-info-circle"></i>
                        <span>Gestão ADM gerencia funcionalidades administrativas específicas.</span>
                    </div>
                </div>

                <!-- COORDENAÇÃO DE PÁTIO -->
                <div id="coordenacaoPatioFields" class="role-specific" style="${role === 'coordenacao_patio' ? 'display: block;' : 'display: none;'}">
                    <div class="form-group">
                        <label><i class="fas fa-building"></i> Departamento</label>
                        <input type="text" id="userDepartamento" class="form-control" value="${escapeStr(departamento)}">
                    </div>
                    <div class="form-group">
                        <label><i class="fas fa-id-card"></i> Matrícula</label>
                        <input type="text" id="userMatricula" class="form-control" value="${escapeStr(matricula)}" maxlength="6" placeholder="6 dígitos">
                    </div>
                </div>

                <!-- ENFERMARIA -->
                <div id="enfermariaFields" class="role-specific" style="${role === 'enfermaria' ? 'display: block;' : 'display: none;'}">
                    <div class="form-row">
                        <div class="form-group">
                            <label><i class="fas fa-building"></i> Departamento</label>
                            <input type="text" id="userDepartamento" class="form-control" value="${escapeStr(departamento)}">
                        </div>
                        <div class="form-group">
                            <label><i class="fas fa-id-card"></i> Matrícula</label>
                            <input type="text" id="userMatricula" class="form-control" value="${escapeStr(matricula)}" maxlength="6" placeholder="6 dígitos">
                        </div>
                    </div>
                    <div class="form-group">
                        <label><i class="fas fa-stethoscope"></i> Especialidade</label>
                        <input type="text" id="userEspecialidade" class="form-control" value="${escapeStr(usuario?.especialidade || '')}" placeholder="Ex: Enfermagem Geral, Técnico de Enfermagem...">
                    </div>
                    <div class="form-group">
                        <label><i class="fas fa-id-badge"></i> COREN</label>
                        <input type="text" id="userCoren" class="form-control" value="${escapeStr(usuario?.coren || '')}" placeholder="Ex: COREN/MA 123456">
                    </div>
                    <div class="info-card" style="background: #e0f2fe; margin-top: 10px;">
                        <i class="fas fa-info-circle"></i>
                        <span>A Enfermaria gerencia atendimentos de alunos, registrando queixas e desfechos.</span>
                    </div>
                </div>

                <!-- COZINHA -->
                <div id="cozinhaFields" class="role-specific" style="${role === 'cozinha' ? 'display: block;' : 'display: none;'}">
                    <div class="form-group">
                        <label><i class="fas fa-building"></i> Departamento</label>
                        <input type="text" id="userDepartamento" class="form-control" value="${escapeStr(departamento)}">
                    </div>
                    <div class="form-group">
                        <label><i class="fas fa-id-card"></i> Matrícula</label>
                        <input type="text" id="userMatricula" class="form-control" value="${escapeStr(matricula)}" maxlength="6" placeholder="6 dígitos">
                    </div>
                </div>

                ${!id ? `
                <div class="form-group">
                    <label><i class="fas fa-key"></i> Senha Temporária</label>
                    <div style="display: flex; gap: 10px;">
                        <input type="text" id="userPassword" class="form-control" value="${this.gerarSenha()}" required>
                        <button type="button" class="btn-icon" onclick="admin.gerarNovaSenha()" title="Gerar nova senha">
                            <i class="fas fa-sync-alt"></i>
                        </button>
                    </div>
                    <small style="color: #6c757d;">O usuário usará esta senha para fazer login</small>
                </div>
                ` : ''}

                <div class="info-card" style="background: #eef2ff; padding: 10px; border-radius: 8px; margin-top: 10px;">
                    <i class="fas fa-info-circle"></i>
                    <span>Email institucional (@iemasaoluiscentro.net) é obrigatório</span>
                </div>
            </form>
        `;

        document.getElementById('modalTitle').innerHTML = usuario ?
            '<i class="fas fa-edit"></i> Editar Usuário' :
            '<i class="fas fa-user-plus"></i> Novo Usuário';

        setTimeout(() => {
            const modalSaveBtn = document.getElementById('modalSaveBtn');
            if (modalSaveBtn) {
                modalSaveBtn.onclick = () => this.salvarUsuario(id);
                modalSaveBtn.style.display = 'inline-block';
            }

            const roleSelect = document.getElementById('userRole');
            if (roleSelect) {
                roleSelect.addEventListener('change', () => this.toggleCamposRole());
            }

            const perfilSelect = document.getElementById('userPerfilAlimentar');
            if (perfilSelect) {
                perfilSelect.addEventListener('change', () => {
                    const refeicoesDiv = document.getElementById('refeicoesDiv');
                    if (refeicoesDiv) {
                        refeicoesDiv.style.display = (perfilSelect.value === 'sempre' || perfilSelect.value === 'as_vezes') ? 'block' : 'none';
                    }
                });
            }

            // 🔥 LISTENER DO CHECKBOX DE ACESSIBILIDADE
            const chkAcess = document.getElementById('userAcessibilidade');
            const campoDesc = document.getElementById('campoDescricaoAcessibilidade');
            const txtDesc = document.getElementById('userCondicaoAcessibilidade');

            if (chkAcess && campoDesc) {
                campoDesc.style.display = chkAcess.checked ? 'block' : 'none';
                chkAcess.addEventListener('change', function() {
                    campoDesc.style.display = this.checked ? 'block' : 'none';
                    if (!this.checked && txtDesc) {
                        txtDesc.value = '';
                    } else if (this.checked && txtDesc) {
                        setTimeout(() => txtDesc.focus(), 150);
                    }
                });
            }

            // 🔥 LISTENER DE UPLOAD DE FOTO
            const fotoInput = document.getElementById('userFotoInput');
            const fotoPreviewContainer = document.getElementById('fotoPreviewContainer');

            if (fotoInput && fotoPreviewContainer) {
                fotoInput.addEventListener('change', function(e) {
                    const file = e.target.files[0];
                    if (!file) return;

                    const tiposPermitidos = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp'];
                    if (!tiposPermitidos.includes(file.type)) {
                        admin.showToast('❌ Formato inválido. Use JPG, PNG ou WEBP.', 'error');
                        fotoInput.value = '';
                        return;
                    }
                    if (file.size > 5 * 1024 * 1024) {
                        admin.showToast('❌ Imagem muito grande. Máximo 5MB.', 'error');
                        fotoInput.value = '';
                        return;
                    }

                    const reader = new FileReader();
                    reader.onload = (ev) => {
                        fotoPreviewContainer.innerHTML = `
                            <img id="fotoPreview" src="${ev.target.result}" alt="Preview"
                                style="width: 110px; height: 110px; border-radius: 50%; object-fit: cover; border: 3px solid #10b981; box-shadow: 0 4px 12px rgba(0,0,0,0.1);">
                        `;
                    };
                    reader.readAsDataURL(file);

                    admin._fotoParaUpload = file;
                    admin._removerFoto = false;
                });
            }

            // 🔥 BOTÃO REMOVER FOTO
            const btnRemover = document.getElementById('btnRemoverFoto');
            if (btnRemover) {
                btnRemover.addEventListener('click', function() {
                    fotoPreviewContainer.innerHTML = `
                        <div id="fotoPreview" style="width: 110px; height: 110px; border-radius: 50%; background: #e5e7eb; display: flex; align-items: center; justify-content: center; border: 3px dashed #9ca3af; color: #6b7280;">
                            <i class="fas fa-user" style="font-size: 40px;"></i>
                        </div>
                    `;
                    if (fotoInput) fotoInput.value = '';
                    admin._fotoParaUpload = null;
                    admin._removerFoto = true;
                    admin.showToast('🗑️ Foto marcada para remoção (salve para confirmar)', 'info');
                });
            }
        }, 100);

        this.openModal();
    },

    async buscarUsuarioParaEdicao(usuarioId) {
        try {
            console.log('🔍 Buscando usuário da API:', usuarioId);
            
            const token = localStorage.getItem('auth_token');
            const response = await fetch(`${this.apiBase}/usuarios/${usuarioId}`, {
                headers: { 'Authorization': `Bearer ${token}` }
            });
            
            const data = await response.json();
            
            if (data.success && data.user) {
                // Adicionar à lista local
                if (!this.usuarios) this.usuarios = [];
                const index = this.usuarios.findIndex(u => u._id === usuarioId);
                if (index === -1) {
                    this.usuarios.push(data.user);
                } else {
                    this.usuarios[index] = data.user;
                }
                
                // Abrir modal com os dados
                this.abrirModalUsuario(usuarioId);
            } else {
                this.showToast('❌ Usuário não encontrado', 'error');
            }
        } catch (error) {
            console.error('❌ Erro ao buscar usuário:', error);
            this.showToast('❌ Erro ao carregar dados do usuário', 'error');
        }
    },


    // ============ TOGGLE CAMPOS POR ROLE ============
    toggleCamposRole() {
        const role = document.getElementById('userRole')?.value;
        
        // Todos os campos específicos por role
        const alunoFields = document.getElementById('alunoFields');
        const professorFields = document.getElementById('professorFields');
        const setorPedagogicoFields = document.getElementById('setorPedagogicoFields');
        const coordenacaoPatioFields = document.getElementById('coordenacaoPatioFields');
        const cozinhaFields = document.getElementById('cozinhaFields');
        const gestaoGeralFields = document.getElementById('gestaoGeralFields');
        const enfermariaFields = document.getElementById('enfermariaFields');
        const supervisaoFields = document.getElementById('supervisaoFields');
        const psicologiaFields = document.getElementById('psicologiaFields');
        const assistenteSocialFields = document.getElementById('assistenteSocialFields');
        const protagonismoFields = document.getElementById('protagonismoFields');
        const bibliotecaFields = document.getElementById('bibliotecaFields');
        const secretariaFields = document.getElementById('secretariaFields');
        const gestaoAdmFields = document.getElementById('gestaoAdmFields');
        const recepcaoFields = document.getElementById('recepcaoFields'); // 🔥 NOVO
        
        // Ocultar/mostrar todos
        if (alunoFields) alunoFields.style.display = role === 'aluno' ? 'block' : 'none';
        if (professorFields) professorFields.style.display = role === 'professor' ? 'block' : 'none';
        if (setorPedagogicoFields) setorPedagogicoFields.style.display = role === 'setor_pedagogico' ? 'block' : 'none';
        if (coordenacaoPatioFields) coordenacaoPatioFields.style.display = role === 'coordenacao_patio' ? 'block' : 'none';
        if (cozinhaFields) cozinhaFields.style.display = role === 'cozinha' ? 'block' : 'none';
        if (gestaoGeralFields) gestaoGeralFields.style.display = role === 'gestao_geral' ? 'block' : 'none';
        if (enfermariaFields) enfermariaFields.style.display = role === 'enfermaria' ? 'block' : 'none';
        if (supervisaoFields) supervisaoFields.style.display = role === 'supervisao' ? 'block' : 'none';
        if (psicologiaFields) psicologiaFields.style.display = role === 'psicologia' ? 'block' : 'none';
        if (assistenteSocialFields) assistenteSocialFields.style.display = role === 'assistente-social' ? 'block' : 'none';
        if (protagonismoFields) protagonismoFields.style.display = role === 'protagonismo' ? 'block' : 'none';
        if (bibliotecaFields) bibliotecaFields.style.display = role === 'biblioteca' ? 'block' : 'none';
        if (secretariaFields) secretariaFields.style.display = role === 'secretaria' ? 'block' : 'none';
        if (gestaoAdmFields) gestaoAdmFields.style.display = role === 'gestao-adm' ? 'block' : 'none';
        if (recepcaoFields) recepcaoFields.style.display = role === 'recepcao' ? 'block' : 'none'; // 🔥 NOVO
    },

    gerarSenha() {
        const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#$%';
        let senha = '';
        for (let i = 0; i < 10; i++) {
            senha += chars.charAt(Math.floor(Math.random() * chars.length));
        }
        return senha;
    },

    gerarNovaSenha() {
        document.getElementById('userPassword').value = this.gerarSenha();
    },

    // ============ APROVAR/RECUSAR CADASTRO DE PROFESSOR ============
    async decidirCadastro(usuarioId, aprovar) {
        const usuario = this.usuarios.find(u => u._id === usuarioId || u.id === usuarioId);
        const ok = await this.confirmar(
            aprovar ? '✅ Aprovar cadastro' : '❌ Recusar cadastro',
            `<strong>${window.escHtml(usuario?.nome || '')}</strong><br>${usuario?.email || ''}<br><br>` +
            (aprovar ? 'Essa pessoa terá acesso como <strong>professor</strong>.' : 'O acesso será negado.')
        );
        if (!ok) return;
        try {
            const r = await fetch(`${this.apiBase}/usuarios/${usuarioId}/cadastro`, {
                method: 'PUT',
                headers: {
                    'Authorization': `Bearer ${localStorage.getItem('auth_token')}`,
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({ aprovar })
            });
            const d = await r.json();
            if (!d.success) throw new Error(d.error);
            this.showToast('✅ ' + d.message, 'success');
            await this.loadUsuarios();
            window.atualizarContadorPendentes?.();
        } catch (e) {
            this.showToast('❌ ' + e.message, 'error');
        }
    },

    // ============ ATIVAR/INATIVAR USUÁRIO ============
    async toggleStatusUsuario(usuarioId, ativoAtual) {
        console.log(`🔄 Toggle status do usuário ${usuarioId}. Ativo atual: ${ativoAtual}`);
        
        const usuario = this.usuarios.find(u => u._id === usuarioId || u.id === usuarioId);
        if (!usuario) {
            this.showToast('❌ Usuário não encontrado', 'error');
            return;
        }
        
        const novoStatus = !ativoAtual;
        const acao = novoStatus ? 'ativar' : 'inativar';
        
        // Confirmação
        const confirmar = await this.confirmar(
            `${novoStatus ? '✅' : '⏸️'} ${novoStatus ? 'Ativar' : 'Inativar'} Usuário`,
            `<strong>${window.escHtml(usuario.nome)}</strong><br><br>
            Tem certeza que deseja <strong>${acao}</strong> este usuário?<br><br>
            ${!novoStatus ? 
                '⚠️ O usuário não poderá mais acessar o sistema até ser reativado.' : 
                '✅ O usuário voltará a ter acesso ao sistema.'}`
        );
        
        if (!confirmar) return;
        
        try {
            this.showToast(`🔄 ${acao === 'ativar' ? 'Ativando' : 'Inativando'} usuário...`, 'info');
            
            const response = await fetch(`${this.apiBase}/usuarios/${usuarioId}/toggle-status`, {
                method: 'PUT',
                headers: {
                    'Authorization': `Bearer ${localStorage.getItem('auth_token')}`,
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({ ativo: novoStatus })
            });
            
            const data = await response.json();
            
            if (data.success) {
                this.showToast(`✅ Usuário ${acao}do com sucesso!`, 'success');
                
                // Atualizar localmente
                usuario.ativo = novoStatus;
                
                // Recarregar a lista para atualizar a interface
                this.invalidarCacheUsuarios();
                this.loadUsuarios();
                
            } else {
                throw new Error(data.error || `Erro ao ${acao} usuário`);
            }
            
        } catch (error) {
            console.error('❌ Erro:', error);
            this.showToast('❌ ' + error.message, 'error');
        }
    },

    // ============ SALVAR USUÁRIO ============
    async salvarUsuario(id = null) {
        try {
            console.log('💾 Salvando usuário. ID:', id);

            const role = document.getElementById('userRole').value;

            const dados = {
                nome: document.getElementById('userNome').value,
                email: document.getElementById('userEmail').value,
                cpf: document.getElementById('userCPF').value.replace(/\D/g, ''),
                telefone: document.getElementById('userTelefone').value.replace(/\D/g, ''),
                role: role,
                matricula: document.getElementById('userMatricula').value || undefined,
                ativo: document.getElementById('userStatus').value === 'true'
            };

            // ============ CAMPOS POR ROLE (mantidos 100% iguais) ============
            if (role === 'aluno') {
                dados.curso = document.getElementById('userCurso').value;
                dados.turma = document.getElementById('userTurma').value;

                // 🔥 ACESSIBILIDADE — USA condicaoAcessibilidade (campo real do banco)
                const chkAcess = document.getElementById('userAcessibilidade');
                const txtCond = document.getElementById('userCondicaoAcessibilidade');

                dados.precisaAcessibilidade = chkAcess ? chkAcess.checked : false;
                dados.condicaoAcessibilidade = (chkAcess && chkAcess.checked && txtCond)
                    ? (txtCond.value || '').trim()
                    : '';

            } else if (role === 'professor') {
                dados.eixo = document.getElementById('userEixo').value;
                dados.departamento = document.getElementById('userDepartamento').value || undefined;
                dados.titulacao = document.getElementById('userTitulacao').value || undefined;
            } else if (role === 'setor_pedagogico') {
                dados.departamento = document.getElementById('userDepartamento')?.value || undefined;
                dados.atribuicoes = document.getElementById('userAtribuicoes')?.value || undefined;
                dados.matricula = document.getElementById('userMatricula')?.value || undefined;
            } else if (role === 'coordenador_patio') {
                dados.departamento = document.getElementById('userDepartamento')?.value || undefined;
                dados.atribuicoes = document.getElementById('userAtribuicoes')?.value || undefined;
                dados.matricula = document.getElementById('userMatricula')?.value || undefined;

            } else if (role === 'admin') {
                dados.departamento = document.getElementById('userDepartamento')?.value || undefined;
                dados.atribuicoes = document.getElementById('userAtribuicoes')?.value || undefined;
                dados.matricula = document.getElementById('userMatricula')?.value || undefined;

            } else if (role === 'cozinha') {
                dados.departamento = document.getElementById('userDepartamento')?.value || undefined;
                dados.atribuicoes = document.getElementById('userAtribuicoes')?.value || undefined;
                dados.matricula = document.getElementById('userMatricula')?.value || undefined;

            } else if (role === 'enfermaria') {
                dados.departamento = document.getElementById('userDepartamento')?.value || undefined;
                dados.especialidade = document.getElementById('userEspecialidade')?.value || undefined;
                dados.coren = document.getElementById('userCoren')?.value || undefined;
                dados.matricula = document.getElementById('userMatricula')?.value || undefined;

            } else if (role === 'supervisao') {
                dados.departamento = document.getElementById('userDepartamento')?.value || undefined;
                dados.matricula = document.getElementById('userMatricula')?.value || undefined;

            } else if (role === 'psicologia') {
                dados.departamento = document.getElementById('userDepartamento')?.value || undefined;
                dados.especialidade = document.getElementById('userEspecialidade')?.value || undefined;
                dados.crp = document.getElementById('userCrp')?.value || undefined;
                dados.matricula = document.getElementById('userMatricula')?.value || undefined;

            } else if (role === 'assistente-social') {
                dados.departamento = document.getElementById('userDepartamento')?.value || undefined;
                dados.cress = document.getElementById('userCress')?.value || undefined;
                dados.matricula = document.getElementById('userMatricula')?.value || undefined;

            } else if (role === 'protagonismo') {
                dados.departamento = document.getElementById('userDepartamento')?.value || undefined;
                dados.matricula = document.getElementById('userMatricula')?.value || undefined;

            } else if (role === 'biblioteca') {
                dados.departamento = document.getElementById('userDepartamento')?.value || undefined;
                dados.matricula = document.getElementById('userMatricula')?.value || undefined;

            } else if (role === 'secretaria') {
                dados.departamento = document.getElementById('userDepartamento')?.value || undefined;
                dados.matricula = document.getElementById('userMatricula')?.value || undefined;

            } else if (role === 'recepcao') {
                dados.departamento = document.getElementById('userDepartamento')?.value || undefined;
                dados.matricula = document.getElementById('userMatricula')?.value || undefined;

            } else if (role === 'gestao-adm') {
                dados.departamento = document.getElementById('userDepartamento')?.value || undefined;
                dados.matricula = document.getElementById('userMatricula')?.value || undefined;

            } else if (role === 'gestao_geral') {
                dados.departamento = document.getElementById('userDepartamento')?.value || undefined;
                dados.atribuicoes = document.getElementById('userAtribuicoes')?.value || undefined;
                dados.matricula = document.getElementById('userMatricula')?.value || undefined;
            }

            // Se for criação (sem ID), adicionar senha
            if (!id) {
                dados.password = document.getElementById('userPassword').value;
                dados.forcePasswordChange = true;
            }

            // ============================================================
            // 🔥 NOVO: DETECTA SE PRECISA ENVIAR FOTO
            // ============================================================
            const temNovaFoto = this._fotoParaUpload instanceof File;
            const removerFoto = this._removerFoto === true;
            const precisaFormData = temNovaFoto || removerFoto;

            console.log('📤 Dados a serem enviados:', dados);
            console.log('📸 Foto:', temNovaFoto ? 'NOVA' : (removerFoto ? 'REMOVER' : 'NENHUMA'));

            const url = id ? `${this.apiBase}/usuarios/${id}` : `${this.apiBase}/usuarios`;
            const method = id ? 'PUT' : 'POST';
            const token = localStorage.getItem('auth_token');

            // ============ DESABILITA BOTÃO DURANTE SALVAMENTO ============
            const btnSalvar = document.getElementById('modalSaveBtn');
            const textoOriginalBtn = btnSalvar?.innerHTML;
            if (btnSalvar) {
                btnSalvar.disabled = true;
                btnSalvar.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Salvando...';
            }

            let response;

            if (precisaFormData) {
                // 🔥 COM FOTO → envia via FormData (multipart/form-data)
                const formData = new FormData();

                // Adiciona todos os campos (arrays tratados com [])
                Object.keys(dados).forEach(k => {
                    const valor = dados[k];
                    if (Array.isArray(valor)) {
                        valor.forEach(v => formData.append(`${k}[]`, v));
                    } else if (valor !== undefined && valor !== null) {
                        formData.append(k, valor);
                    }
                });

                if (temNovaFoto) {
                    formData.append('foto', this._fotoParaUpload);
                }
                if (removerFoto) {
                    formData.append('removerFoto', 'true');
                }

                response = await fetch(url, {
                    method,
                    headers: {
                        // ⚠️ NÃO envia Content-Type — o browser define com boundary do multipart
                        'Authorization': `Bearer ${token}`
                    },
                    body: formData
                });
            } else {
                // 🔥 SEM FOTO → JSON puro (comportamento original preservado)
                response = await fetch(url, {
                    method,
                    headers: {
                        'Content-Type': 'application/json',
                        'Authorization': `Bearer ${token}`
                    },
                    body: JSON.stringify(dados)
                });
            }

            const data = await response.json();

            if (data.success) {
                // Limpa estado de foto
                this._fotoParaUpload = null;
                this._removerFoto = false;

                this.showToast(id ? 'Usuário atualizado com sucesso!' : 'Usuário criado com sucesso!', 'success');
                this.closeModal();
                this.invalidarCacheUsuarios();
                this.loadUsuarios();
                this.carregarDadosReais();
            } else {
                throw new Error(data.error || 'Erro ao salvar usuário');
            }

        } catch (error) {
            console.error('❌ Erro ao salvar usuário:', error);
            this.showToast('Erro: ' + error.message, 'error');

            // 🔥 REABILITA BOTÃO EM CASO DE ERRO
            const btnSalvar = document.getElementById('modalSaveBtn');
            if (btnSalvar) {
                btnSalvar.disabled = false;
                btnSalvar.innerHTML = '<i class="fas fa-save"></i> Salvar';
            }
        }
    },
    

    // ============ RESETAR SENHA ============
    async resetarSenha(usuarioId) {
        console.log('🔑 Resetando senha do usuário:', usuarioId);
        
        const usuario = this.usuarios.find(u => u._id === usuarioId || u.id === usuarioId);
        if (!usuario) {
            this.showToast('❌ Usuário não encontrado', 'error');
            return;
        }

        const novaSenha = this.gerarSenha();

        const confirmar = await this.confirmar(
            `Resetar senha de ${window.escHtml(usuario.nome)}?`,
            `A nova senha será: <strong>${novaSenha}</strong><br><br>O usuário deverá alterar no próximo login.`
        );

        if (!confirmar) return;

        try {
            this.showToast('Processando...', 'info');

            const response = await fetch(`${this.apiBase}/usuarios/${usuarioId}/reset-password`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${localStorage.getItem('auth_token')}`
                },
                body: JSON.stringify({ novaSenha })
            });

            const data = await response.json();

            if (data.success) {
                this.showToast(`✅ Senha resetada! Nova senha: ${novaSenha}`, 'success');
            } else {
                throw new Error(data.error || 'Erro ao resetar senha');
            }

        } catch (error) {
            console.error('❌ Erro ao resetar senha:', error);
            this.showToast('Erro: ' + error.message, 'error');
        }
    },

    // ============ EXCLUIR USUÁRIO ============
    async excluirUsuario(usuarioId) {
        console.log('🗑️ Excluindo usuário:', usuarioId);
        
        const usuario = this.usuarios.find(u => u._id === usuarioId || u.id === usuarioId);
        if (!usuario) {
            this.showToast('❌ Usuário não encontrado', 'error');
            return;
        }

        const confirmar = await this.confirmar(
            `Excluir usuário ${window.escHtml(usuario.nome)}?`,
            `Esta ação não pode ser desfeita. Todos os dados do usuário serão removidos permanentemente.`
        );

        if (!confirmar) return;

        try {
            this.showToast('Excluindo usuário...', 'info');

            const response = await fetch(`${this.apiBase}/usuarios/${usuarioId}`, {
                method: 'DELETE',
                headers: { 'Authorization': `Bearer ${localStorage.getItem('auth_token')}` }
            });

            const data = await response.json();

            if (data.success) {
                this.showToast('✅ Usuário excluído com sucesso!', 'success');
                this.invalidarCacheUsuarios();
                this.loadUsuarios(); // Recarregar a lista
                this.carregarDadosReais(); // Atualizar dashboard
            } else {
                throw new Error(data.error || 'Erro ao excluir usuário');
            }

        } catch (error) {
            console.error('❌ Erro ao excluir usuário:', error);
            this.showToast('Erro: ' + error.message, 'error');
        }
    },

        // ============ GERAR PAGINAÇÃO PROFISSIONAL ============
    gerarPaginacaoProfissional(pagination, tipo) {
        if (!pagination || pagination.pages <= 1) return '';

        const { page, pages, total, limit } = pagination;
        const inicio = ((page - 1) * limit) + 1;
        const fim = Math.min(page * limit, total);

        // Gerar botões de página
        let botoesPagina = '';
        const maxBotoes = 5;
        let paginaInicial = Math.max(1, page - Math.floor(maxBotoes / 2));
        let paginaFinal = Math.min(pages, paginaInicial + maxBotoes - 1);

        // Ajustar se estiver no final
        if (paginaFinal - paginaInicial < maxBotoes - 1) {
            paginaInicial = Math.max(1, paginaFinal - maxBotoes + 1);
        }

        // Botão primeira página
        if (paginaInicial > 1) {
            botoesPagina += `
                <button class="btn-page" onclick="admin.mudarPagina('${tipo}', 1)" title="Primeira página">
                    <i class="fas fa-angle-double-left"></i>
                </button>
            `;
        }

        // Botão página anterior
        if (page > 1) {
            botoesPagina += `
                <button class="btn-page" onclick="admin.mudarPagina('${tipo}', ${page - 1})" title="Página anterior">
                    <i class="fas fa-chevron-left"></i>
                </button>
            `;
        }

        // Botões das páginas
        for (let i = paginaInicial; i <= paginaFinal; i++) {
            botoesPagina += `
                <button class="btn-page ${i === page ? 'active' : ''}" 
                        onclick="admin.mudarPagina('${tipo}', ${i})"
                        ${i === page ? 'disabled' : ''}>
                    ${i}
                </button>
            `;
        }

        // Botão próxima página
        if (page < pages) {
            botoesPagina += `
                <button class="btn-page" onclick="admin.mudarPagina('${tipo}', ${page + 1})" title="Próxima página">
                    <i class="fas fa-chevron-right"></i>
                </button>
            `;
        }

        // Botão última página
        if (paginaFinal < pages) {
            botoesPagina += `
                <button class="btn-page" onclick="admin.mudarPagina('${tipo}', ${pages})" title="Última página">
                    <i class="fas fa-angle-double-right"></i>
                </button>
            `;
        }

        return `
            <div class="pagination-professional">
                <div class="pagination-info">
                    <span>Mostrando <strong>${inicio}</strong> a <strong>${fim}</strong> de <strong>${total}</strong> registros</span>
                </div>
                <div class="pagination-controls">
                    ${botoesPagina}
                </div>
                <div class="pagination-jump">
                    <label>Ir para:</label>
                    <input type="number" 
                           min="1" 
                           max="${pages}" 
                           value="${page}"
                           onchange="admin.mudarPagina('${tipo}', Math.min(Math.max(1, parseInt(this.value) || 1), ${pages}))"
                           class="page-input">
                    <span>de ${pages}</span>
                </div>
            </div>
        `;
    },
            // 🔥 NOVO MÉTODO: BUSCAR USUÁRIO INDIVIDUAL
        buscarUsuarioIndividual(termo) {
            const container = document.getElementById('resultadosBuscaIndividual');
            if (!container) return;
            
            if (!termo || termo.length < 2) {
                container.style.display = 'none';
                return;
            }
            
            const termoLower = termo.toLowerCase();
            const resultados = (this.usuariosParaNotificacao || []).filter(u => 
                (u.nome && u.nome.toLowerCase().includes(termoLower)) ||
                (u.email && u.email.toLowerCase().includes(termoLower)) ||
                (u.matricula && u.matricula.includes(termo))
            ).slice(0, 10); // Limitar a 10 resultados
            
            if (resultados.length === 0) {
                container.innerHTML = `
                    <div style="padding: 20px; text-align: center; color: #6b7280;">
                        <i class="fas fa-search" style="font-size: 24px; margin-bottom: 10px; display: block; opacity: 0.5;"></i>
                        Nenhum usuário encontrado
                    </div>
                `;
                container.style.display = 'block';
                return;
            }
            
            let html = '';
            resultados.forEach(usuario => {
                const iniciais = (usuario.nome || 'U').split(' ').map(n => n[0]).join('').substring(0, 2).toUpperCase();
                const roleLabel = this.getRoleLabelVincular(usuario.role);
                const roleIcon = this.getRoleIconNotificacao(usuario.role);
                
                html += `
                    <div onclick="admin.selecionarUsuarioIndividual('${usuario._id}')" 
                        style="padding: 12px 15px; display: flex; align-items: center; gap: 12px; cursor: pointer; border-bottom: 1px solid #f3f4f6; transition: all 0.2s;"
                        onmouseover="this.style.background='#f3f4f6'"
                        onmouseout="this.style.background='white'">
                        <div style="width: 42px; height: 42px; background: linear-gradient(135deg, #4f46e5, #7c3aed); border-radius: 50%; display: flex; align-items: center; justify-content: center; color: white; font-weight: 600; font-size: 14px; flex-shrink: 0;">
                            ${iniciais}
                        </div>
                        <div style="flex: 1; min-width: 0;">
                            <div style="font-weight: 600; color: #1f2937; font-size: 14px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;">
                                ${window.escHtml(usuario.nome || 'Sem nome')}
                            </div>
                            <div style="font-size: 12px; color: #6b7280; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;">
                                ${usuario.email || 'Sem email'}
                            </div>
                        </div>
                        <span style="background: #e0e7ff; color: #4f46e5; padding: 3px 10px; border-radius: 20px; font-size: 10px; font-weight: 600; white-space: nowrap;">
                            ${roleIcon} ${roleLabel}
                        </span>
                    </div>
                `;
            });
            
            container.innerHTML = html;
            container.style.display = 'block';
        },

        // 🔥 NOVO MÉTODO: SELECIONAR USUÁRIO INDIVIDUAL
        selecionarUsuarioIndividual(usuarioId) {
            const usuario = this.usuariosParaNotificacao?.find(u => u._id === usuarioId);
            if (!usuario) {
                this.showToast('❌ Usuário não encontrado', 'error');
                return;
            }
            
            this.usuarioIndividualSelecionado = usuario;
            
            // Ocultar resultados da busca
            const resultadosContainer = document.getElementById('resultadosBuscaIndividual');
            if (resultadosContainer) resultadosContainer.style.display = 'none';
            
            // Limpar campo de busca
            const buscaInput = document.getElementById('buscaUsuarioIndividual');
            if (buscaInput) buscaInput.value = '';
            
            // Mostrar usuário selecionado
            const selecionadoDiv = document.getElementById('usuarioIndividualSelecionado');
            if (selecionadoDiv) selecionadoDiv.style.display = 'block';
            
            // Preencher dados do usuário
            const iniciais = (usuario.nome || 'U').split(' ').map(n => n[0]).join('').substring(0, 2).toUpperCase();
            const roleLabel = this.getRoleLabelVincular(usuario.role);
            const roleIcon = this.getRoleIconNotificacao(usuario.role);
            
            const avatarEl = document.getElementById('avatarUsuarioSelecionado');
            if (avatarEl) avatarEl.textContent = iniciais;
            
            const nomeEl = document.getElementById('nomeUsuarioSelecionado');
            if (nomeEl) nomeEl.textContent = usuario.nome || 'Sem nome';
            
            const emailEl = document.getElementById('emailUsuarioSelecionado');
            if (emailEl) emailEl.textContent = usuario.email || 'Sem email';
            
            const roleEl = document.getElementById('roleUsuarioSelecionado');
            if (roleEl) roleEl.textContent = `${roleIcon} ${roleLabel}`;
            
            // Atualizar info de destinatários
            const infoDestinatarios = document.getElementById('infoDestinatariosNotificacao');
            if (infoDestinatarios) {
                infoDestinatarios.innerHTML = `
                    <i class="fas fa-check-circle" style="font-size: 1.2rem; color: #10b981;"></i>
                    <span style="font-size: 0.9rem; color: #065f46;">
                        <strong>1 usuário selecionado:</strong> ${window.escHtml(usuario.nome)}
                    </span>
                `;
            }
            
            console.log('✅ Usuário individual selecionado:', usuario.nome);
        },

        // 🔥 NOVO MÉTODO: LIMPAR SELEÇÃO INDIVIDUAL
        limparSelecaoIndividual() {
            this.usuarioIndividualSelecionado = null;
            
            const selecionadoDiv = document.getElementById('usuarioIndividualSelecionado');
            if (selecionadoDiv) selecionadoDiv.style.display = 'none';
            
            const resultadosContainer = document.getElementById('resultadosBuscaIndividual');
            if (resultadosContainer) resultadosContainer.style.display = 'none';
            
            // Restaurar info padrão
            const infoDestinatarios = document.getElementById('infoDestinatariosNotificacao');
            if (infoDestinatarios) {
                infoDestinatarios.innerHTML = `
                    <i class="fas fa-info-circle" style="font-size: 1.2rem; color: #4f46e5;"></i>
                    <span style="font-size: 0.9rem; color: #1e40af;">
                        Busque e selecione <strong>1 usuário</strong> para enviar a notificação
                    </span>
                `;
            }
        }
};

    // ========== ANEXAR AO ADMIN ==========
    (function anexarAoAdmin() {
        function tentarAnexar() {
            if (typeof window.admin !== 'undefined' && window.admin !== null) {
                Object.assign(window.admin, UsuariosAdminModule);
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

// ============================================================================
// CONTADOR DE CADASTROS DE PROFESSOR AGUARDANDO APROVAÇÃO
// ============================================================================
window.atualizarContadorPendentes = async function () {
    const token = localStorage.getItem('auth_token');
    if (!token || document.hidden) return;
    try {
        const r = await fetch('/api/admin/usuarios?status=pendente&limit=1&leve=1', {
            headers: { 'Authorization': `Bearer ${token}` }
        });
        if (!r.ok) return;
        const d = await r.json();
        const total = d.pagination?.total || 0;

        document.querySelectorAll('.nav-link[data-section="usuarios"], .bottom-nav-item[data-section="usuarios"]').forEach(item => {
            let selo = item.querySelector('.selo-pendentes');
            if (!selo) {
                selo = document.createElement('b');
                selo.className = 'selo-pendentes';
                selo.style.cssText = 'margin-left:auto;background:#ef4444;color:#fff;border-radius:999px;min-width:18px;padding:0 5px;font-size:11px;line-height:18px;text-align:center';
                item.appendChild(selo);
            }
            selo.textContent = total > 99 ? '99+' : total;
            selo.title = `${total} cadastro(s) aguardando aprovação`;
            selo.style.display = total ? 'inline-block' : 'none';
        });
        mostrarAvisoPendentes(total);
    } catch (e) {
        console.warn('Contador de pendentes indisponível:', e.message);
    }
};
// Aviso na tela: "Há X cadastros para verificar"
function mostrarAvisoPendentes(total) {
    document.title = (total ? `(${total}) ` : '') + document.title.replace(/^\(\d+\) /, '');

    let aviso = document.getElementById('avisoPendentes');
    // "Depois" esconde o aviso até chegar um cadastro novo
    let adiado = Number(sessionStorage.getItem('pendentes_adiados') || 0);
    if (total < adiado) {
        adiado = total;
        sessionStorage.setItem('pendentes_adiados', total);
    }
    if (total <= adiado) {
        aviso?.remove();
        return;
    }

    if (!aviso) {
        aviso = document.createElement('div');
        aviso.id = 'avisoPendentes';
        aviso.setAttribute('role', 'alert');
        aviso.style.cssText = 'position:fixed;right:16px;bottom:calc(84px + env(safe-area-inset-bottom, 0px));z-index:9000;width:min(340px, calc(100vw - 32px));background:#fff;color:#1e293b;border:1px solid #fde68a;border-left:5px solid #f59e0b;border-radius:12px;padding:14px 16px;box-shadow:0 12px 32px rgba(15,23,42,.22)';
        aviso.innerHTML = `
            <div style="display:flex;gap:12px;align-items:flex-start">
                <i class="fas fa-user-clock" style="font-size:22px;color:#d97706;margin-top:2px"></i>
                <div><strong class="texto"></strong><div style="font-size:13px;color:#64748b;margin-top:2px">Aguardando sua aprovação.</div></div>
            </div>
            <div style="display:flex;gap:8px;justify-content:flex-end;margin-top:12px">
                <button type="button" class="depois" style="border:0;background:#f1f5f9;color:#334155;border-radius:8px;padding:8px 14px;font-weight:600;cursor:pointer">Depois</button>
                <button type="button" class="verificar" style="border:0;background:#1e3a8a;color:#fff;border-radius:8px;padding:8px 14px;font-weight:600;cursor:pointer">Verificar agora</button>
            </div>`;
        document.body.appendChild(aviso);
    }

    aviso.querySelector('.texto').textContent = total === 1
        ? 'Há 1 cadastro de professor para verificar'
        : `Há ${total} cadastros de professor para verificar`;
    aviso.querySelector('.depois').onclick = () => {
        sessionStorage.setItem('pendentes_adiados', total);
        aviso.remove();
    };
    aviso.querySelector('.verificar').onclick = () => {
        aviso.remove();
        abrirCadastrosPendentes();
    };
}

// Abre a tela de Usuários já filtrada em "Aguardando aprovação"
function abrirCadastrosPendentes() {
    const admin = window.admin;
    if (!admin) return;
    admin.filtros = admin.filtros || {};
    admin.filtros.usuarios = { role: 'todos', search: '', status: 'pendente', turma: 'todas', page: 1, limit: 10 };
    const link = document.querySelector('.nav-link[data-section="usuarios"], .bottom-nav-item[data-section="usuarios"]');
    if (link && admin.currentSection !== 'usuarios') link.click();
    else admin.loadUsuarios();
}

// Funciona também se este arquivo for carregado depois da página pronta
(function iniciarContadorPendentes() {
    const iniciar = () => {
        window.atualizarContadorPendentes();
        setInterval(window.atualizarContadorPendentes, 60000);
        document.addEventListener('visibilitychange', () => window.atualizarContadorPendentes());
    };
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', iniciar);
    else iniciar();
})();