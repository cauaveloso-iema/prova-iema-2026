// ============================================================================
// MÓDULO BIOMETRIA
// Arquivo: frontend/js/admin/biometria-admin.js
// Mostra credenciais de dois tipos:
//   🌐 Navegador (passkey WebAuthn)   📱 App (biometria nativa Kodular)
// ============================================================================

(function () {
    'use strict';

    const BIOMETRIAadminModule = {

    async loadBiometria() {
        const contentArea = document.getElementById('contentArea');
        if (!contentArea) return;

        this.bioEstado = {
            pagina: 1,
            limite: 20,
            busca: '',
            role: 'todos',
            ativo: 'todos',
            tipo: 'todos',
            lista: [],
            estatisticas: { total: 0, ativas: 0, revogadas: 0, usuariosComPasskey: 0 },
            opcoes: { roles: [] },
            paginacao: { pagina: 1, limite: 20, total: 0, totalPaginas: 1 }
        };

        contentArea.innerHTML = `
            <div class="loading-spinner">
                <div class="spinner"></div>
                <p>Carregando biometrias do sistema...</p>
            </div>
        `;

        try {
            await this._carregarDadosBiometria();
            contentArea.innerHTML = this._renderBiometriaUI();
            this._bindEventosBiometria();
        } catch (error) {
            console.error('❌ Erro ao carregar biometrias:', error);
            contentArea.innerHTML = `
                <div class="alert alert-danger m-4">
                    <i class="fas fa-exclamation-triangle"></i>
                    <strong>Erro:</strong> ${this.escapeHtmlAdmin(error.message)}
                    <br>
                    <button class="btn btn-sm btn-primary mt-2" onclick="admin.loadBiometria()">
                        <i class="fas fa-sync-alt"></i> Tentar novamente
                    </button>
                </div>
            `;
        }
    },

    async _carregarDadosBiometria() {
        const token = localStorage.getItem('auth_token');
        const s = this.bioEstado;

        const params = new URLSearchParams();
        params.append('pagina', s.pagina);
        params.append('limite', s.limite);
        if (s.busca) params.append('busca', s.busca);
        if (s.role && s.role !== 'todos') params.append('role', s.role);
        if (s.ativo && s.ativo !== 'todos') params.append('ativo', s.ativo);
        if (s.tipo && s.tipo !== 'todos') params.append('tipo', s.tipo);

        const response = await fetch(`/api/biometria/admin?${params.toString()}`, {
            headers: { 'Authorization': `Bearer ${token}` }
        });

        if (!response.ok) throw new Error(`HTTP ${response.status}`);

        const data = await response.json();
        if (!data.success) throw new Error(data.error || 'Erro ao carregar biometrias');

        s.lista = data.biometrias || [];
        s.estatisticas = data.estatisticas || s.estatisticas;
        s.opcoes = data.opcoes || s.opcoes;
        s.paginacao = data.paginacao || s.paginacao;
    },

    // Texto do tipo de credencial (usado na tabela e no modal)
    _rotuloTipoBio(tipo) {
        return tipo === 'app'
            ? '📱 App (biometria nativa)'
            : '🌐 Navegador (passkey)';
    },

    _renderBiometriaUI() {
        const s = this.bioEstado;
        const stats = s.estatisticas;

        const rolesOptions = [
            '<option value="todos">Todos os perfis</option>',
            ...(s.opcoes.roles || []).map(r => {
                const sel = s.role === r ? 'selected' : '';
                return `<option value="${this.escapeHtmlAdmin(r)}" ${sel}>${this.escapeHtmlAdmin(this.getRoleLabelVincular(r))}</option>`;
            })
        ].join('');

        return `
            <div class="bio-container">
                <!-- HEADER -->
                <div class="bio-header">
                    <div class="bio-header-left">
                        <div class="bio-header-icon">
                            <i class="fas fa-fingerprint"></i>
                        </div>
                        <div class="bio-header-text">
                            <h1>Biometrias do Sistema</h1>
                            <p>Passkeys do navegador (WebAuthn) e biometria nativa do aplicativo</p>
                        </div>
                    </div>
                    <div class="bio-header-actions">
                        <button class="bio-btn bio-btn-ghost" onclick="admin.recarregarBiometria()" title="Recarregar">
                            <i class="fas fa-sync-alt"></i> Recarregar
                        </button>
                    </div>
                </div>

                <!-- CARDS DE ESTATÍSTICA -->
                <div class="bio-stats-grid">
                    <div class="bio-stat-card" onclick="admin.filtrarBiometriaPorStatus('todos')">
                        <div class="bio-stat-icon bio-stat-icon--indigo">
                            <i class="fas fa-fingerprint"></i>
                        </div>
                        <div class="bio-stat-content">
                            <span class="bio-stat-value">${stats.total}</span>
                            <span class="bio-stat-label">Total de credenciais</span>
                        </div>
                    </div>

                    <div class="bio-stat-card" onclick="admin.filtrarBiometriaPorStatus('sim')">
                        <div class="bio-stat-icon bio-stat-icon--green">
                            <i class="fas fa-check-circle"></i>
                        </div>
                        <div class="bio-stat-content">
                            <span class="bio-stat-value">${stats.ativas}</span>
                            <span class="bio-stat-label">Ativas</span>
                        </div>
                    </div>

                    <div class="bio-stat-card" onclick="admin.filtrarBiometriaPorStatus('nao')">
                        <div class="bio-stat-icon bio-stat-icon--red">
                            <i class="fas fa-ban"></i>
                        </div>
                        <div class="bio-stat-content">
                            <span class="bio-stat-value">${stats.revogadas}</span>
                            <span class="bio-stat-label">Revogadas</span>
                        </div>
                    </div>

                    <div class="bio-stat-card">
                        <div class="bio-stat-icon bio-stat-icon--amber">
                            <i class="fas fa-users"></i>
                        </div>
                        <div class="bio-stat-content">
                            <span class="bio-stat-value">${stats.usuariosComPasskey}</span>
                            <span class="bio-stat-label">Usuários com biometria</span>
                        </div>
                    </div>
                </div>

                <!-- FILTROS -->
                <div class="bio-filters-card">
                    <div class="bio-filters-header">
                        <div class="bio-filters-title">
                            <i class="fas fa-sliders-h"></i>
                            <h3>Filtros</h3>
                        </div>
                        <span class="bio-filters-badge" id="bioResultadosBadge">
                            ${s.paginacao.total} resultado(s)
                        </span>
                    </div>

                    <div class="bio-filters-grid">
                        <div class="bio-filter-group">
                            <label><i class="fas fa-search"></i> Buscar</label>
                            <div class="bio-input-wrapper">
                                <input type="text" id="bioSearch" placeholder="Nome, device label ou credential ID..." value="${this.escapeHtmlAdmin(s.busca)}">
                                <i class="fas fa-search bio-input-icon"></i>
                            </div>
                        </div>

                        <div class="bio-filter-group">
                            <label><i class="fas fa-user-tag"></i> Perfil</label>
                            <select id="bioFilterRole" class="bio-filter-select">
                                ${rolesOptions}
                            </select>
                        </div>

                        <div class="bio-filter-group">
                            <label><i class="fas fa-layer-group"></i> Tipo</label>
                            <select id="bioFilterTipo" class="bio-filter-select">
                                <option value="todos"    ${s.tipo === 'todos'    ? 'selected' : ''}>Todos</option>
                                <option value="webauthn" ${s.tipo === 'webauthn' ? 'selected' : ''}>🌐 Navegador (passkey)</option>
                                <option value="app"      ${s.tipo === 'app'      ? 'selected' : ''}>📱 App (nativa)</option>
                            </select>
                        </div>

                        <div class="bio-filter-group">
                            <label><i class="fas fa-toggle-on"></i> Status</label>
                            <select id="bioFilterStatus" class="bio-filter-select">
                                <option value="todos" ${s.ativo === 'todos' ? 'selected' : ''}>Todos</option>
                                <option value="sim"   ${s.ativo === 'sim'   ? 'selected' : ''}>Ativas</option>
                                <option value="nao"   ${s.ativo === 'nao'   ? 'selected' : ''}>Revogadas</option>
                            </select>
                        </div>

                        <div class="bio-filter-actions">
                            <button class="bio-btn bio-btn-primary" onclick="admin.aplicarFiltrosBiometria()">
                                <i class="fas fa-filter"></i> Filtrar
                            </button>
                            <button class="bio-btn bio-btn-ghost" onclick="admin.limparFiltrosBiometria()">
                                <i class="fas fa-eraser"></i> Limpar
                            </button>
                        </div>
                    </div>
                </div>

                <!-- TABELA -->
                <div class="bio-table-card">
                    <div class="bio-table-header">
                        <div class="bio-table-title">
                            <i class="fas fa-list"></i>
                            <h3>Credenciais cadastradas</h3>
                        </div>
                        <div class="bio-table-info">
                            <span class="bio-items-per-page">
                                <label>Mostrar:</label>
                                <select onchange="admin.mudarItensPorPaginaBiometria(this.value)">
                                    <option value="10" ${s.limite === 10 ? 'selected' : ''}>10</option>
                                    <option value="20" ${s.limite === 20 ? 'selected' : ''}>20</option>
                                    <option value="50" ${s.limite === 50 ? 'selected' : ''}>50</option>
                                    <option value="100" ${s.limite === 100 ? 'selected' : ''}>100</option>
                                </select>
                            </span>
                            <span class="bio-items-counter">
                                ${s.paginacao.total} registro(s)
                            </span>
                        </div>
                    </div>

                    <div class="bio-table-responsive" tabindex="0">
                        <table class="bio-data-table">
                            <thead>
                                <tr>
                                    <th>Usuário</th>
                                    <th>Perfil</th>
                                    <th>Dispositivo / Tipo</th>
                                    <th>Credential ID</th>
                                    <th>Criado em</th>
                                    <th>Último uso</th>
                                    <th>Status</th>
                                    <th>Ações</th>
                                </tr>
                            </thead>
                            <tbody id="bioTableBody">
                                ${this._renderLinhasBiometria()}
                            </tbody>
                        </table>
                    </div>

                    <!-- PAGINAÇÃO -->
                    <div class="bio-pagination">
                        <div class="bio-pagination-info">
                            Página ${s.paginacao.pagina} de ${s.paginacao.totalPaginas}
                        </div>
                        <div class="bio-pagination-controls">
                            <button class="bio-btn-page" onclick="admin.irParaPaginaBiometria(${s.paginacao.pagina - 1})"
                                ${s.paginacao.pagina <= 1 ? 'disabled' : ''}>‹</button>
                            ${this._renderBotoesPaginaBio()}
                            <button class="bio-btn-page" onclick="admin.irParaPaginaBiometria(${s.paginacao.pagina + 1})"
                                ${s.paginacao.pagina >= s.paginacao.totalPaginas ? 'disabled' : ''}>›</button>
                        </div>
                    </div>
                </div>
            </div>
        `;
    },

    _renderLinhasBiometria() {
        const s = this.bioEstado;
        if (!s.lista || s.lista.length === 0) {
            return `
                <tr>
                    <td colspan="8" class="bio-empty-cell">
                        <i class="fas fa-fingerprint bio-empty-icon"></i>
                        <h3 class="bio-empty-title">Nenhuma biometria encontrada</h3>
                        <p class="bio-empty-text">
                            ${s.busca || s.role !== 'todos' || s.ativo !== 'todos' || s.tipo !== 'todos'
                                ? 'Nenhum resultado para os filtros aplicados.'
                                : 'Ainda não há biometrias cadastradas no sistema.'}
                        </p>
                    </td>
                </tr>
            `;
        }

        const formatarData = (dt) => {
            if (!dt) return '—';
            return new Date(dt).toLocaleString('pt-BR', {
                day: '2-digit', month: '2-digit', year: 'numeric',
                hour: '2-digit', minute: '2-digit'
            });
        };

        const iconeDispositivo = (b) => {
            if (b.tipo === 'app') return 'fa-mobile-alt';
            const label = b.deviceLabel;
            if (!label) return 'fa-mobile-alt';
            if (/iphone|ipad/i.test(label)) return 'fa-mobile-alt';
            if (/mac/i.test(label)) return 'fa-laptop';
            if (/android/i.test(label)) return 'fa-mobile-alt';
            if (/windows/i.test(label)) return 'fa-desktop';
            return 'fa-mobile-alt';
        };

        return s.lista.map(b => {
            const inicial = (b.userNome || '?').charAt(0).toUpperCase();
            const ativa = b.ativo !== false;
            const nomeEsc = this.escapeHtmlAdmin(b.userNome);

            // Foto de perfil (quando existir). Se falhar ao carregar, volta para a inicial.
            const fotoBruta = b.fotoPerfil || b.userFoto || b.userFotoPerfil || b.user?.fotoPerfil || '';
            const fotoUrl = fotoBruta && /^(\/|https?:\/\/|data:image\/)/.test(fotoBruta) ? fotoBruta : '';
            const avatarHtml = fotoUrl
                ? `<img src="${this.escapeHtmlAdmin(fotoUrl)}" alt="${nomeEsc}" data-inicial="${this.escapeHtmlAdmin(inicial)}"
                        style="width:100%;height:100%;object-fit:cover;border-radius:50%;display:block;"
                        onerror="this.parentNode.textContent=this.dataset.inicial;">`
                : this.escapeHtmlAdmin(inicial);

            return `
                <tr>
                    <td data-label="Usuário">
                        <div class="bio-user-cell">
                            <div class="bio-user-avatar" style="overflow:hidden;">${avatarHtml}</div>
                            <div class="bio-user-info">
                                <strong>${nomeEsc}</strong>
                                <small title="${this.escapeHtmlAdmin(String(b.userId))}">
                                    ${this.escapeHtmlAdmin(String(b.userId).substring(0, 12))}...
                                </small>
                            </div>
                        </div>
                    </td>
                    <td data-label="Perfil">
                        <span class="bio-role-badge">${this.escapeHtmlAdmin(this.getRoleLabelVincular(b.userRole))}</span>
                    </td>
                    <td data-label="Dispositivo / Tipo">
                        <div class="bio-device-label">
                            <i class="fas ${iconeDispositivo(b)}"></i>
                            ${this.escapeHtmlAdmin(b.deviceLabel || '—')}
                        </div>
                        <span class="bio-role-badge">${this._rotuloTipoBio(b.tipo)}</span>
                    </td>
                    <td data-label="Credential ID">
                        <span class="bio-cred-id" title="${this.escapeHtmlAdmin(b.credentialId)}">
                            ${this.escapeHtmlAdmin(String(b.credentialId).substring(0, 24))}...
                        </span>
                    </td>
                    <td data-label="Criado em">${formatarData(b.createdAt)}</td>
                    <td data-label="Último uso">${formatarData(b.ultimoUsoEm)}</td>
                    <td data-label="Status">
                        <span class="bio-status-badge ${ativa ? 'ativa' : 'revogada'}">
                            ${ativa ? '✅ Ativa' : '❌ Revogada'}
                        </span>
                    </td>
                    <td data-label="Ações">
                        <div class="bio-actions">
                            <button class="bio-icon-btn" title="Ver detalhes"
                                data-action="ver" data-id="${this.escapeHtmlAdmin(b._id)}">
                                <i class="fas fa-eye"></i>
                            </button>
                            ${ativa
                                ? `<button class="bio-icon-btn danger" title="Revogar"
                                    data-action="revogar" data-id="${this.escapeHtmlAdmin(b._id)}" data-nome="${nomeEsc}">
                                    <i class="fas fa-ban"></i>
                                </button>`
                                : `<button class="bio-icon-btn success" title="Reativar"
                                    data-action="reativar" data-id="${this.escapeHtmlAdmin(b._id)}">
                                    <i class="fas fa-check"></i>
                                </button>`
                            }
                            <button class="bio-icon-btn danger" title="Excluir permanentemente"
                                data-action="excluir" data-id="${this.escapeHtmlAdmin(b._id)}" data-nome="${nomeEsc}">
                                <i class="fas fa-trash"></i>
                            </button>
                        </div>
                    </td>
                </tr>
            `;
        }).join('');
    },

    _renderBotoesPaginaBio() {
        const s = this.bioEstado;
        const { pagina, totalPaginas } = s.paginacao;
        const maxBotoes = 5;
        let inicio = Math.max(1, pagina - Math.floor(maxBotoes / 2));
        let fim = Math.min(totalPaginas, inicio + maxBotoes - 1);
        if (fim - inicio < maxBotoes - 1) inicio = Math.max(1, fim - maxBotoes + 1);

        let html = '';
        for (let i = inicio; i <= fim; i++) {
            html += `<button class="bio-btn-page ${i === pagina ? 'active' : ''}"
                        onclick="admin.irParaPaginaBiometria(${i})">${i}</button>`;
        }
        return html;
    },

    _bindEventosBiometria() {
        const search = document.getElementById('bioSearch');
        if (search) {
            search.addEventListener('keydown', (e) => {
                if (e.key === 'Enter') {
                    e.preventDefault();
                    this.aplicarFiltrosBiometria();
                }
            });
        }

        // Delegação de eventos na tabela (evita quebra de HTML com aspas em nomes)
        const tbody = document.getElementById('bioTableBody');
        if (tbody && !tbody.dataset.bound) {
            tbody.dataset.bound = '1';
            tbody.addEventListener('click', (e) => {
                const btn = e.target.closest('button[data-action]');
                if (!btn) return;
                const { action, id, nome } = btn.dataset;
                if (action === 'ver') this.verDetalhesBiometria(id);
                else if (action === 'revogar') this.revogarBiometria(id, nome);
                else if (action === 'reativar') this.reativarBiometria(id);
                else if (action === 'excluir') this.excluirBiometria(id, nome);
            });
        }
    },

    // ============================================================================
    // AÇÕES DO MÓDULO BIOMETRIAS
    // ============================================================================

    aplicarFiltrosBiometria() {
        const s = this.bioEstado;
        s.busca = document.getElementById('bioSearch')?.value?.trim() || '';
        s.role = document.getElementById('bioFilterRole')?.value || 'todos';
        s.tipo = document.getElementById('bioFilterTipo')?.value || 'todos';
        s.ativo = document.getElementById('bioFilterStatus')?.value || 'todos';
        s.pagina = 1;
        this._atualizarTabelaBiometria();
    },

    limparFiltrosBiometria() {
        const s = this.bioEstado;
        s.busca = '';
        s.role = 'todos';
        s.tipo = 'todos';
        s.ativo = 'todos';
        s.pagina = 1;
        const set = (id, v) => { const el = document.getElementById(id); if (el) el.value = v; };
        set('bioSearch', '');
        set('bioFilterRole', 'todos');
        set('bioFilterTipo', 'todos');
        set('bioFilterStatus', 'todos');
        this._atualizarTabelaBiometria();
    },

    filtrarBiometriaPorStatus(status) {
        const select = document.getElementById('bioFilterStatus');
        if (select) select.value = status;
        this.aplicarFiltrosBiometria();
    },

    mudarItensPorPaginaBiometria(qtd) {
        this.bioEstado.limite = parseInt(qtd, 10) || 20;
        this.bioEstado.pagina = 1;
        this._atualizarTabelaBiometria();
    },

    irParaPaginaBiometria(pagina) {
        const s = this.bioEstado;
        if (pagina < 1 || pagina > s.paginacao.totalPaginas) return;
        s.pagina = pagina;
        this._atualizarTabelaBiometria();
    },

    recarregarBiometria() {
        this.loadBiometria();
    },

    async _atualizarTabelaBiometria() {
        try {
            await this._carregarDadosBiometria();
            const tbody = document.getElementById('bioTableBody');
            if (tbody) tbody.innerHTML = this._renderLinhasBiometria();

            const s = this.bioEstado;
            const badge = document.getElementById('bioResultadosBadge');
            if (badge) badge.textContent = `${s.paginacao.total} resultado(s)`;

            const paginacaoInfo = document.querySelector('.bio-pagination-info');
            if (paginacaoInfo) {
                paginacaoInfo.textContent = `Página ${s.paginacao.pagina} de ${s.paginacao.totalPaginas}`;
            }

            const controls = document.querySelector('.bio-pagination-controls');
            if (controls) {
                const btnPrev = `<button class="bio-btn-page" onclick="admin.irParaPaginaBiometria(${s.paginacao.pagina - 1})"
                    ${s.paginacao.pagina <= 1 ? 'disabled' : ''}>‹</button>`;
                const btnNext = `<button class="bio-btn-page" onclick="admin.irParaPaginaBiometria(${s.paginacao.pagina + 1})"
                    ${s.paginacao.pagina >= s.paginacao.totalPaginas ? 'disabled' : ''}>›</button>`;
                controls.innerHTML = btnPrev + this._renderBotoesPaginaBio() + btnNext;
            }

            const counter = document.querySelector('.bio-items-counter');
            if (counter) counter.textContent = `${s.paginacao.total} registro(s)`;

            const statEls = document.querySelectorAll('.bio-stat-value');
            if (statEls.length >= 4) {
                statEls[0].textContent = s.estatisticas.total;
                statEls[1].textContent = s.estatisticas.ativas;
                statEls[2].textContent = s.estatisticas.revogadas;
                statEls[3].textContent = s.estatisticas.usuariosComPasskey;
            }
        } catch (error) {
            console.error('❌ Erro ao atualizar tabela:', error);
            this.showToast('❌ ' + error.message, 'error');
        }
    },

    async verDetalhesBiometria(id) {
        const item = this.bioEstado.lista.find(b => String(b._id) === String(id));
        if (!item) return;

        const modalBody = document.getElementById('modalBody');
        if (!modalBody) return;

        const fmt = (dt) => dt ? new Date(dt).toLocaleString('pt-BR') : '—';
        const ehApp = item.tipo === 'app';

        modalBody.innerHTML = `
            <div class="bio-detail-wrap">
                <div class="bio-detail-hero">
                    <div class="bio-detail-hero-icon">
                        <i class="fas fa-fingerprint"></i>
                    </div>
                    <div>
                        <h2 class="bio-detail-hero-title">Detalhes da Biometria</h2>
                        <p class="bio-detail-hero-sub">${this.escapeHtmlAdmin(item.userNome)}</p>
                    </div>
                </div>

                <div class="bio-detail-body">
                    <div class="bio-detail-card">
                        <h3 class="bio-detail-card-title"><i class="fas fa-user"></i> Usuário</h3>
                        <div class="bio-detail-grid">
                            <div class="bio-detail-field">
                                <div class="bio-detail-label">Nome</div>
                                <div class="bio-detail-value">${this.escapeHtmlAdmin(item.userNome)}</div>
                            </div>
                            <div class="bio-detail-field">
                                <div class="bio-detail-label">Perfil</div>
                                <div class="bio-detail-value">${this.escapeHtmlAdmin(this.getRoleLabelVincular(item.userRole))}</div>
                            </div>
                            <div class="bio-detail-field bio-detail-field--full">
                                <div class="bio-detail-label">User ID</div>
                                <div class="bio-detail-code">${this.escapeHtmlAdmin(String(item.userId))}</div>
                            </div>
                        </div>
                    </div>

                    <div class="bio-detail-card">
                        <h3 class="bio-detail-card-title"><i class="fas fa-mobile-alt"></i> Dispositivo</h3>
                        <div class="bio-detail-grid">
                            <div class="bio-detail-field">
                                <div class="bio-detail-label">Tipo</div>
                                <div class="bio-detail-value">${this.escapeHtmlAdmin(this._rotuloTipoBio(item.tipo))}</div>
                            </div>
                            <div class="bio-detail-field">
                                <div class="bio-detail-label">Label</div>
                                <div class="bio-detail-value">${this.escapeHtmlAdmin(item.deviceLabel || '—')}</div>
                            </div>
                            <div class="bio-detail-field">
                                <div class="bio-detail-label">Transports</div>
                                <div class="bio-detail-value">${this.escapeHtmlAdmin((item.transports || []).join(', ') || '—')}</div>
                            </div>
                            <div class="bio-detail-field">
                                <div class="bio-detail-label">Counter</div>
                                <div class="bio-detail-value">${ehApp ? '—' : (item.counter || 0)}</div>
                            </div>
                            <div class="bio-detail-field">
                                <div class="bio-detail-label">AAGUID</div>
                                <div class="bio-detail-code bio-detail-code--sm">${this.escapeHtmlAdmin(item.aaguid || '—')}</div>
                            </div>
                        </div>
                    </div>

                    <div class="bio-detail-card">
                        <h3 class="bio-detail-card-title"><i class="fas fa-key"></i> Credencial</h3>
                        <div class="bio-detail-label">Credential ID</div>
                        <div class="bio-detail-code">${this.escapeHtmlAdmin(item.credentialId)}</div>
                        ${ehApp ? '<p style="margin-top:8px;font-size:12px;opacity:.75;">Biometria nativa do app: não possui chave pública (atalho de conveniência).</p>' : ''}
                    </div>

                    <div class="bio-detail-card">
                        <h3 class="bio-detail-card-title"><i class="fas fa-history"></i> Histórico</h3>
                        <div class="bio-detail-grid">
                            <div class="bio-detail-field">
                                <div class="bio-detail-label">Criado em</div>
                                <div class="bio-detail-value">${fmt(item.createdAt)}</div>
                            </div>
                            <div class="bio-detail-field">
                                <div class="bio-detail-label">Último uso</div>
                                <div class="bio-detail-value">${fmt(item.ultimoUsoEm)}</div>
                            </div>
                            <div class="bio-detail-field">
                                <div class="bio-detail-label">IP de cadastro</div>
                                <div class="bio-detail-code bio-detail-code--sm">${this.escapeHtmlAdmin(item.ip || '—')}</div>
                            </div>
                            <div class="bio-detail-field">
                                <div class="bio-detail-label">Status</div>
                                <div>
                                    <span class="bio-status-badge ${item.ativo ? 'ativa' : 'revogada'}">
                                        ${item.ativo ? '✅ Ativa' : '❌ Revogada'}
                                    </span>
                                </div>
                            </div>
                        </div>
                    </div>

                    <div class="bio-detail-alert">
                        <strong><i class="fas fa-info-circle"></i> User-Agent:</strong>
                        <div class="bio-detail-alert-code">${this.escapeHtmlAdmin(item.userAgent || '—')}</div>
                    </div>
                </div>
            </div>
        `;

        document.getElementById('modalTitle').innerHTML = '<i class="fas fa-fingerprint"></i> Detalhes da Biometria';
        this.configurarModal({
            title: '<i class="fas fa-fingerprint"></i> Detalhes da Biometria',
            saveText: null,
            onSave: null
        });
        this.openModal();
    },

    async revogarBiometria(id, nomeUsuario) {
        const ok = await this.confirmar(
            '🔒 Revogar Biometria',
            `Deseja revogar a biometria de <strong>${this.escapeHtmlAdmin(nomeUsuario)}</strong>?<br><br>
            O usuário voltará a usar apenas SMS/QR/backup nesse ambiente no próximo login.`
        );
        if (!ok) return;

        try {
            const token = localStorage.getItem('auth_token');
            const resp = await fetch(`/api/biometria/admin/${id}/revogar`, {
                method: 'PUT',
                headers: { 'Authorization': `Bearer ${token}` }
            });
            const data = await resp.json();
            if (!data.success) throw new Error(data.error || 'Erro ao revogar');

            this.showToast('✅ Biometria revogada!', 'success');
            await this._atualizarTabelaBiometria();
        } catch (e) {
            console.error('❌', e);
            this.showToast('❌ ' + e.message, 'error');
        }
    },

    async reativarBiometria(id) {
        try {
            const token = localStorage.getItem('auth_token');
            const resp = await fetch(`/api/biometria/admin/${id}/reativar`, {
                method: 'PUT',
                headers: { 'Authorization': `Bearer ${token}` }
            });
            const data = await resp.json();
            if (!data.success) throw new Error(data.error || 'Erro ao reativar');

            this.showToast('✅ Biometria reativada!', 'success');
            await this._atualizarTabelaBiometria();
        } catch (e) {
            console.error('❌', e);
            this.showToast('❌ ' + e.message, 'error');
        }
    },

    async excluirBiometria(id, nomeUsuario) {
        const ok = await this.confirmar(
            '🗑️ Excluir Biometria',
            `<strong class="bio-danger-text">ATENÇÃO!</strong><br><br>
            Excluir permanentemente a biometria de <strong>${this.escapeHtmlAdmin(nomeUsuario)}</strong>?<br><br>
            Esta ação não pode ser desfeita. O usuário poderá cadastrar nova biometria depois.`
        );
        if (!ok) return;

        try {
            const token = localStorage.getItem('auth_token');
            const resp = await fetch(`/api/biometria/admin/${id}`, {
                method: 'DELETE',
                headers: { 'Authorization': `Bearer ${token}` }
            });
            const data = await resp.json();
            if (!data.success) throw new Error(data.error || 'Erro ao excluir');

            this.showToast('✅ Biometria excluída!', 'success');
            await this._atualizarTabelaBiometria();
        } catch (e) {
            console.error('❌', e);
            this.showToast('❌ ' + e.message, 'error');
        }
    }
};

    // ========== ANEXAR AO ADMIN ==========
    (function anexarAoAdmin() {
        function tentarAnexar() {
            if (typeof window.admin !== 'undefined' && window.admin !== null) {
                Object.assign(window.admin, BIOMETRIAadminModule);
                console.log('✅ Módulo Biometria anexado ao admin. loadBiometria:', typeof window.admin.loadBiometria);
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