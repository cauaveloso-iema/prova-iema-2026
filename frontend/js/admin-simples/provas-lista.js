// frontend/js/admin-simples/provas-lista.js
// Métodos da classe AdminSimples. São acoplados à classe pelo admin-simples.js,
// por isso este arquivo precisa ser carregado ANTES dele.
'use strict';

window.__adminSimplesMixins = window.__adminSimplesMixins || {};
window.__adminSimplesMixins['provas-lista'] = {
    obterFiltrosProvas() {
        if (!this.filtrosProvas) {
            this.filtrosProvas = {
                search: '', professor: '', turma: '',
                status: 'todas', tipo: 'todas',
                questoesMin: '', questoesMax: '',
                dataInicio: '', dataFim: '',
                page: 1, limit: 20
            };
        }
        return this.filtrosProvas;
    },

    async carregarOpcoesFiltrosProvas(force = false) {
        if (this._provasOpcoes && !force) return this._provasOpcoes;

        try {
            const token = localStorage.getItem('auth_token');
            const headers = { 'Authorization': `Bearer ${token}` };

            const [rProf, rTurma] = await Promise.all([
                fetch('/api/admin/professores-lista', { headers }),
                fetch('/api/admin/turmas', { headers })
            ]);

            const dProf = rProf.ok ? await rProf.json() : {};
            const dTurma = rTurma.ok ? await rTurma.json() : {};

            const professores = (dProf.professores || [])
                .sort((a, b) => (a.nome || '').localeCompare(b.nome || '', 'pt-BR'));

            const turmas = (dTurma.turmas || [])
                .sort((a, b) => (a.nome || '').localeCompare(b.nome || '', 'pt-BR'));

            this._provasOpcoes = { professores, turmas };
            return this._provasOpcoes;

        } catch (error) {
            console.error('❌ Erro ao carregar opções de filtros:', error);
            return { professores: [], turmas: [] };
        }
    },

    async carregarProvas(silent = false) {
        console.log('📚 CARREGANDO PROVAS...');
        const contentArea = document.getElementById('contentArea');
        const jaRenderizado = !!document.getElementById('tabelaProvas');
        const modoSilencioso = silent && jaRenderizado;

        // Cancela requisição anterior (evita resposta antiga sobrescrever a nova)
        if (this._provasAbort) this._provasAbort.abort();
        const controller = new AbortController();
        this._provasAbort = controller;

        if (modoSilencioso) {
            // Indicador leve: NÃO recria a tela nem os filtros
            const tbody = document.getElementById('tabelaProvas');
            if (tbody) tbody.style.opacity = '0.5';
            const badge = document.getElementById('resultadosBadge');
            if (badge) badge.textContent = 'Buscando...';
        } else if (contentArea && this.abaAtual === 'provas') {
            contentArea.innerHTML = `
                <div style="text-align:center;padding:60px;background:white;border-radius:12px;">
                    <div style="width:50px;height:50px;border:5px solid #f3f3f3;border-top:5px solid #1e3a8a;
                                border-radius:50%;margin:0 auto 20px;animation:spin 1s linear infinite;"></div>
                    <p style="color:#6b7280;">Carregando provas...</p>
                </div>
                <style>@keyframes spin{0%{transform:rotate(0deg);}100%{transform:rotate(360deg);}}</style>`;
        }

        try {
            const f = this.obterFiltrosProvas();
            const params = new URLSearchParams();
            params.set('page', f.page);
            params.set('limit', f.limit);

            const add = (chave, valor, ignorar = []) => {
                const v = (valor ?? '').toString().trim();
                if (v !== '' && !ignorar.includes(v)) params.set(chave, v);
            };

            add('search', f.search);
            add('professor', f.professor);   // ID (vem do select)
            add('turma', f.turma);           // ID (vem do select)
            add('tipo', f.tipo, ['todas']);
            add('questoesMin', f.questoesMin);
            add('questoesMax', f.questoesMax);
            add('dataInicio', f.dataInicio);
            add('dataFim', f.dataFim);

            // No backend, "expirada" se chama "concluida"
            if (f.status && f.status !== 'todas') {
                params.set('status', f.status === 'expirada' ? 'concluida' : f.status);
            }

            const token = localStorage.getItem('auth_token');

            const [response, opcoes] = await Promise.all([
                fetch(`/api/admin/provas?${params.toString()}`, {
                    headers: { 'Authorization': `Bearer ${token}` },
                    signal: controller.signal
                }),
                this.carregarOpcoesFiltrosProvas()
            ]);

            if (!response.ok) throw new Error(`Erro HTTP: ${response.status}`);

            const data = await response.json();
            if (!data.success) throw new Error(data.error || 'Erro ao carregar provas');

            this.provas = data.provas || [];
            this.professoresLista = opcoes.professores || [];

            console.log(`✅ ${this.provas.length} provas carregadas`);

            const dadosTela = {
                filtros: f,
                opcoes,
                provas: this.provas,
                pagination: data.pagination || { total: this.provas.length, page: 1, pages: 1, limit: f.limit },
                stats: data.stats || {},
                total: data.pagination?.total ?? this.provas.length
            };

            if (this.abaAtual !== 'provas' || !contentArea) return;

            if (modoSilencioso) {
                this.atualizarResultadosProvas(dadosTela);
            } else {
                this.renderizarPaginaProvas(dadosTela);
                this.configurarEventosFiltrosProvas();
            }

        } catch (error) {
            if (error.name === 'AbortError') return; // substituída por uma requisição mais nova

            console.error('❌ Erro ao carregar provas:', error);

            if (modoSilencioso) {
                const tbody = document.getElementById('tabelaProvas');
                if (tbody) tbody.style.opacity = '1';
                this.showToast('❌ Erro ao buscar provas: ' + error.message, 'error');
                return;
            }

            this.provas = [];

            if (this.abaAtual === 'provas' && contentArea) {
                contentArea.innerHTML = `
                    <div style="text-align:center;padding:60px;background:white;border-radius:16px;">
                        <i class="fas fa-exclamation-triangle" style="font-size:48px;color:#dc3545;margin-bottom:20px;"></i>
                        <h3 style="color:#721c24;margin-bottom:10px;">Erro ao carregar provas</h3>
                        <p style="color:#6c757d;margin-bottom:20px;">${error.message}</p>
                        <button onclick="adminSimples.carregarProvas()"
                            style="background:#1e3a8a;color:white;border:none;padding:10px 30px;
                                   border-radius:8px;cursor:pointer;">
                            <i class="fas fa-sync-alt"></i> Tentar novamente
                        </button>
                    </div>`;
            }
        }
    },

    atualizarResultadosProvas({ provas, pagination, stats, total }) {
        const set = (id, valor) => {
            const el = document.getElementById(id);
            if (el) el.textContent = valor;
        };

        const tbody = document.getElementById('tabelaProvas');
        if (tbody) {
            tbody.innerHTML = this.gerarLinhasProvas(provas);
            tbody.style.opacity = '1';
        }

        set('totalProvasCard', stats.total ?? 0);
        set('ativasCard', stats.ativas ?? 0);
        set('rascunhosCard', stats.rascunhos ?? 0);
        set('canceladasCard', stats.canceladas ?? 0);

        set('resultadosBadge', `${total} ${total === 1 ? 'prova' : 'provas'}`);
        set('itemsCounter', `${total} registros`);

        const pag = document.getElementById('paginacaoProvas');
        if (pag) pag.innerHTML = this.gerarPaginacaoProvas(pagination);
    },

    renderizarPaginaProvas(dados) {
        const contentArea = document.getElementById('contentArea');
        if (!contentArea) return;

        // Permite chamar sem argumentos (ex.: por outro trecho do código)
        if (!dados) {
            dados = {
                filtros: this.obterFiltrosProvas(),
                opcoes: this._provasOpcoes || { professores: [], turmas: [] },
                provas: this.provas || [],
                pagination: { total: (this.provas || []).length, page: 1, pages: 1, limit: 20 },
                stats: {},
                total: (this.provas || []).length
            };
        }

        const { filtros, opcoes, provas, pagination, stats, total } = dados;
        const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
        const sel = (a, b) => (a === b ? 'selected' : '');

        contentArea.innerHTML = `
            <div class="provas-container">
                <div class="provas-header">
                    <div class="header-left">
                        <div class="header-icon"><i class="fas fa-file-alt"></i></div>
                        <div class="header-text">
                            <h1>Gerenciar Provas</h1>
                            <p>Gerencie todas as provas do sistema</p>
                        </div>
                    </div>
                    <div class="header-actions">
                        <button class="btn-header btn-refresh" onclick="adminSimples.atualizarProvas()"
                            style="background:rgba(255,255,255,0.15);color:white;border:1px solid rgba(255,255,255,0.3);
                                   padding:12px;border-radius:40px;cursor:pointer;">
                            <i class="fas fa-sync-alt"></i>
                        </button>
                        <button class="btn-header btn-primary" onclick="adminSimples.mostrarFormCriarProva()"
                            style="background:white;color:#1e3a8a;padding:12px 24px;border-radius:40px;
                                   border:none;font-weight:600;cursor:pointer;display:flex;align-items:center;gap:8px;">
                            <i class="fas fa-magic"></i><span>Nova Prova com IA</span>
                        </button>
                        <button class="btn-header"
                            style="background:#8b5cf6;color:white;border:none;padding:12px 24px;
                                   border-radius:40px;font-weight:600;cursor:pointer;display:flex;
                                   align-items:center;gap:8px;"
                            onclick="adminSimples.abrirModalUploadAdaptarDocumento()"
                            title="Adaptar documento">
                            <i class="fas fa-universal-access"></i><span>Adaptar Documento</span>
                        </button>
                    </div>
                </div>

                <!-- CARDS (vêm do banco e respeitam os filtros) -->
                <div class="stats-grid">
                    <div class="stat-card primary" onclick="adminSimples.filtrarProvasPorStatus('todas')">
                        <div class="stat-icon" style="background:linear-gradient(135deg,#1e3a8a,#1e40af);">
                            <i class="fas fa-file-alt"></i>
                        </div>
                        <div class="stat-content">
                            <span class="stat-label">Total de Provas</span>
                            <span class="stat-value" id="totalProvasCard">${stats.total ?? 0}</span>
                        </div>
                    </div>
                    <div class="stat-card success" onclick="adminSimples.filtrarProvasPorStatus('ativa')">
                        <div class="stat-icon" style="background:linear-gradient(135deg,#10b981,#059669);">
                            <i class="fas fa-check-circle"></i>
                        </div>
                        <div class="stat-content">
                            <span class="stat-label">Ativas</span>
                            <span class="stat-value" id="ativasCard">${stats.ativas ?? 0}</span>
                        </div>
                    </div>
                    <div class="stat-card warning" onclick="adminSimples.filtrarProvasPorStatus('rascunho')">
                        <div class="stat-icon" style="background:linear-gradient(135deg,#f59e0b,#d97706);">
                            <i class="fas fa-clock"></i>
                        </div>
                        <div class="stat-content">
                            <span class="stat-label">Rascunhos</span>
                            <span class="stat-value" id="rascunhosCard">${stats.rascunhos ?? 0}</span>
                        </div>
                    </div>
                    <div class="stat-card danger" onclick="adminSimples.filtrarProvasPorStatus('cancelada')">
                        <div class="stat-icon" style="background:linear-gradient(135deg,#ef4444,#dc2626);">
                            <i class="fas fa-ban"></i>
                        </div>
                        <div class="stat-content">
                            <span class="stat-label">Canceladas</span>
                            <span class="stat-value" id="canceladasCard">${stats.canceladas ?? 0}</span>
                        </div>
                    </div>
                </div>

                <!-- FILTROS -->
                <div class="filters-card">
                    <div class="filters-header">
                        <div class="filters-title">
                            <i class="fas fa-sliders-h"></i><h3>Filtros</h3>
                        </div>
                        <span class="filters-badge" id="resultadosBadge">
                            ${total} ${total === 1 ? 'prova' : 'provas'}
                        </span>
                    </div>
                    <div class="filters-grid">
                        <div class="filter-group span-2">
                            <label><i class="fas fa-search"></i> Buscar</label>
                            <input type="text" id="searchProvas" class="fp-input" autocomplete="off"
                                placeholder="Título, conteúdo, professor ou turma..."
                                value="${esc(filtros.search)}">
                        </div>

                        <div class="filter-group">
                            <label><i class="fas fa-chalkboard-teacher"></i> Professor</label>
                            <select id="filtroProfessorProva" class="fp-input">
                                <option value="">Todos os professores</option>
                                ${(opcoes?.professores || []).map(p => `
                                    <option value="${esc(p.id)}" ${sel(filtros.professor, String(p.id))}>${esc(p.nome)}</option>
                                `).join('')}
                            </select>
                        </div>

                        <div class="filter-group">
                            <label><i class="fas fa-users"></i> Turma</label>
                            <select id="filtroTurmaProva" class="fp-input">
                                <option value="">Todas as turmas</option>
                                ${(opcoes?.turmas || []).map(t => `
                                    <option value="${esc(t.id)}" ${sel(filtros.turma, String(t.id))}>${esc(t.nome)}${t.disciplina ? ' — ' + esc(t.disciplina) : ''}</option>
                                `).join('')}
                            </select>
                        </div>

                        <div class="filter-group">
                            <label><i class="fas fa-circle"></i> Status</label>
                            <select id="filtroStatusProva" class="fp-input">
                                <option value="todas" ${sel(filtros.status, 'todas')}>Todas</option>
                                <option value="rascunho" ${sel(filtros.status, 'rascunho')}>📝 Rascunhos</option>
                                <option value="ativa" ${sel(filtros.status, 'ativa')}>✅ Ativas</option>
                                <option value="expirada" ${sel(filtros.status, 'expirada')}>⏰ Expiradas</option>
                                <option value="cancelada" ${sel(filtros.status, 'cancelada')}>🚫 Canceladas</option>
                            </select>
                        </div>

                        <div class="filter-group">
                            <label><i class="fas fa-tag"></i> Tipo de prova</label>
                            <select id="filtroTipoProva" class="fp-input">
                                <option value="todas" ${sel(filtros.tipo, 'todas')}>Todos</option>
                                <option value="simples" ${sel(filtros.tipo, 'simples')}>📄 Simples</option>
                                <option value="enem" ${sel(filtros.tipo, 'enem')}>🎯 ENEM</option>
                                <option value="adaptada" ${sel(filtros.tipo, 'adaptada')}>♿ Adaptada</option>
                            </select>
                        </div>

                        <div class="filter-group">
                            <label><i class="fas fa-list-ol"></i> Questões (mín – máx)</label>
                            <div style="display:flex;gap:8px;">
                                <input type="number" min="0" id="filtroQuestoesMin" class="fp-input"
                                    placeholder="Mín" value="${esc(filtros.questoesMin)}">
                                <input type="number" min="0" id="filtroQuestoesMax" class="fp-input"
                                    placeholder="Máx" value="${esc(filtros.questoesMax)}">
                            </div>
                        </div>

                        <div class="filter-group span-2">
                            <label><i class="fas fa-calendar-alt"></i> Data de criação (de – até)</label>
                            <div style="display:flex;gap:8px;">
                                <input type="date" id="filtroDataInicioProva" class="fp-input" value="${esc(filtros.dataInicio)}">
                                <input type="date" id="filtroDataFimProva" class="fp-input" value="${esc(filtros.dataFim)}">
                            </div>
                        </div>

                        <div class="filter-actions span-all">
                            <button onclick="adminSimples.limparFiltrosProvas()"
                                style="padding:10px 20px;border:none;border-radius:12px;font-size:13px;
                                       font-weight:600;cursor:pointer;background:#6b7280;color:white;">
                                <i class="fas fa-eraser"></i> Limpar filtros
                            </button>
                        </div>
                    </div>
                </div>

                <div id="formCriarProvaContainer" style="display:none;margin-bottom:30px;"></div>

                <div class="table-professional">
                    <div class="table-header">
                        <div class="table-title">
                            <i class="fas fa-list"></i><h3>Lista de Provas</h3>
                        </div>
                        <div class="table-info">
                            <span id="itemsCounter">${total} registros</span>
                        </div>
                    </div>
                    <div style="overflow-x:auto;">
                        <table style="width:100%;border-collapse:collapse;">
                            <thead>
                                <tr style="background:#f9fafb;">
                                    <th class="sortable" onclick="adminSimples.ordenarProvasPor('titulo')" style="padding:15px 20px;text-align:left;font-size:13px;font-weight:600;color:#4b5563;border-bottom:2px solid #e5e7eb;cursor:pointer;">Título <i class="fas fa-sort" id="sort-titulo"></i></th>
                                    <th class="sortable" onclick="adminSimples.ordenarProvasPor('professor')" style="padding:15px 20px;text-align:left;font-size:13px;font-weight:600;color:#4b5563;border-bottom:2px solid #e5e7eb;cursor:pointer;">Professor <i class="fas fa-sort" id="sort-professor"></i></th>
                                    <th class="sortable" onclick="adminSimples.ordenarProvasPor('turma')" style="padding:15px 20px;text-align:left;font-size:13px;font-weight:600;color:#4b5563;border-bottom:2px solid #e5e7eb;cursor:pointer;">Turma <i class="fas fa-sort" id="sort-turma"></i></th>
                                    <th style="padding:15px 20px;text-align:left;font-size:13px;font-weight:600;color:#4b5563;border-bottom:2px solid #e5e7eb;">Tipo</th>
                                    <th style="padding:15px 20px;text-align:left;font-size:13px;font-weight:600;color:#4b5563;border-bottom:2px solid #e5e7eb;">Status</th>
                                    <th class="sortable" onclick="adminSimples.ordenarProvasPor('questoes')" style="padding:15px 20px;text-align:left;font-size:13px;font-weight:600;color:#4b5563;border-bottom:2px solid #e5e7eb;cursor:pointer;">Questões <i class="fas fa-sort" id="sort-questoes"></i></th>
                                    <th style="padding:15px 20px;text-align:left;font-size:13px;font-weight:600;color:#4b5563;border-bottom:2px solid #e5e7eb;">Ações</th>
                                </tr>
                            </thead>
                            <tbody id="tabelaProvas" style="transition:opacity .15s;">
                                ${this.gerarLinhasProvas(provas)}
                            </tbody>
                        </table>
                    </div>
                    <div id="paginacaoProvas">${this.gerarPaginacaoProvas(pagination)}</div>
                </div>
            </div>

            <style>
                .provas-container { padding:24px; max-width:1400px; margin:0 auto; }
                .provas-header { background:linear-gradient(135deg,#1e3a8a 0%,#1e40af 100%);
                    border-radius:20px; padding:30px; margin-bottom:30px; display:flex;
                    justify-content:space-between; align-items:center; flex-wrap:wrap; gap:20px;
                    box-shadow:0 10px 30px rgba(30,58,138,0.3); color:white; }
                .header-left { display:flex; align-items:center; gap:20px; }
                .header-icon { width:70px; height:70px; background:rgba(255,255,255,0.15);
                    border-radius:20px; display:flex; align-items:center; justify-content:center;
                    font-size:32px; backdrop-filter:blur(10px); border:1px solid rgba(255,255,255,0.2); }
                .header-text h1 { color:white; font-size:28px; font-weight:600; margin:0 0 5px; }
                .header-text p { color:rgba(255,255,255,0.9); font-size:14px; margin:0; }
                .header-actions { display:flex; gap:10px; flex-wrap:wrap; }
                .stats-grid { display:grid; grid-template-columns:repeat(4,1fr); gap:20px; margin-bottom:30px; }
                .stat-card { background:white; border-radius:16px; padding:20px;
                    box-shadow:0 2px 8px rgba(0,0,0,0.05); display:flex; align-items:center;
                    gap:20px; cursor:pointer; transition:all 0.3s; border:1px solid rgba(0,0,0,0.05); }
                .stat-card:hover { transform:translateY(-4px); box-shadow:0 8px 16px rgba(0,0,0,0.1); }
                .stat-icon { width:60px; height:60px; border-radius:16px; display:flex;
                    align-items:center; justify-content:center; font-size:24px; color:white; }
                .stat-content { flex:1; }
                .stat-label { display:block; font-size:12px; color:#6b7280; margin-bottom:4px; }
                .stat-value { display:block; font-size:28px; font-weight:700; color:#1f2937; line-height:1.2; }
                .filters-card { background:white; border-radius:16px; padding:20px;
                    margin-bottom:30px; box-shadow:0 2px 8px rgba(0,0,0,0.05); }
                .filters-header { display:flex; justify-content:space-between; align-items:center;
                    margin-bottom:20px; padding-bottom:15px; border-bottom:2px solid #f0f0f0; }
                .filters-title { display:flex; align-items:center; gap:10px; }
                .filters-title i { font-size:18px; color:#1e3a8a; background:#e0e7ff;
                    padding:8px; border-radius:10px; }
                .filters-title h3 { margin:0; font-size:16px; color:#374151; }
                .filters-badge { background:#1e3a8a; color:white; padding:4px 12px;
                    border-radius:30px; font-size:12px; font-weight:600; }
                .filters-grid { display:grid; grid-template-columns:repeat(4,1fr); gap:15px; }
                .filters-grid .span-2 { grid-column:span 2; }
                .filters-grid .span-all { grid-column:1 / -1; }
                .filter-group { display:flex; flex-direction:column; gap:5px; min-width:0; }
                .filter-group label { font-size:12px; font-weight:600; color:#4b5563;
                    display:flex; align-items:center; gap:5px; }
                .fp-input { width:100%; padding:10px 15px; border:2px solid #e5e7eb; border-radius:12px;
                    font-size:14px; background:white; box-sizing:border-box; min-width:0; }
                .fp-input:focus { outline:none; border-color:#1e3a8a; box-shadow:0 0 0 4px rgba(30,58,138,0.1); }
                .filter-actions { display:flex; gap:10px; align-items:flex-end; justify-content:flex-end; }
                .table-professional { background:white; border-radius:16px;
                    box-shadow:0 2px 8px rgba(0,0,0,0.05); overflow:hidden;
                    border:1px solid rgba(0,0,0,0.05); }
                .table-header { padding:16px 20px; background:#f9fafb; border-bottom:1px solid #e5e7eb;
                    display:flex; justify-content:space-between; align-items:center; }
                .table-title { display:flex; align-items:center; gap:10px; }
                .table-title i { color:#1e3a8a; font-size:16px; }
                .table-title h3 { margin:0; font-size:15px; color:#374151; }
                .table-info { font-size:13px; color:#6b7280; font-weight:500; }
                .status-badge { display:inline-block; padding:4px 10px; border-radius:30px;
                    font-size:11px; font-weight:600; }
                .status-badge.active { background:#d1fae5; color:#065f46; }
                .status-badge.pending { background:#fef3c7; color:#92400e; }
                .status-badge.inactive { background:#fee2e2; color:#991b1b; }
                .status-badge.primary { background:#e0e7ff; color:#1e40af; }
                .status-badge.info { background:#cff4fc; color:#055160; }
                .status-badge.warning { background:#fff3cd; color:#856404; }
                .empty-state { text-align:center; padding:60px 20px; color:#6b7280; }
                .empty-state i { font-size:64px; color:#d1d5db; margin-bottom:15px; display:block; }
                .btn-icon { width:32px; height:32px; border:none; border-radius:6px;
                    cursor:pointer; display:inline-flex; align-items:center;
                    justify-content:center; color:white; margin:0 2px; transition:all 0.2s; }
                .btn-icon:hover { transform:scale(1.1); }
                .pag-provas { padding:16px 20px; border-top:1px solid #e5e7eb; display:flex;
                    justify-content:space-between; align-items:center; flex-wrap:wrap; gap:12px; }
                .pag-provas-info { font-size:13px; color:#6b7280; }
                .pag-provas-btns { display:flex; gap:6px; align-items:center; }
                .pag-provas-btns button { min-width:36px; height:36px; border:1px solid #e5e7eb;
                    background:white; border-radius:10px; cursor:pointer; font-size:13px; color:#4b5563; }
                .pag-provas-btns button:hover:not(:disabled) { border-color:#1e3a8a; color:#1e3a8a; }
                .pag-provas-btns button.active { background:#1e3a8a; border-color:#1e3a8a; color:white; }
                .pag-provas-btns button:disabled { cursor:default; opacity:.6; }
                @media (max-width:1024px) {
                    .stats-grid { grid-template-columns:repeat(2,1fr); }
                    .filters-grid { grid-template-columns:repeat(2,1fr); }
                }
                @media (max-width:768px) {
                    .stats-grid { grid-template-columns:1fr; }
                    .filters-grid { grid-template-columns:1fr; }
                    .filters-grid .span-2 { grid-column:auto; }
                    .provas-header { flex-direction:column; align-items:flex-start; }
                }
            </style>`;
    },

    gerarPaginacaoProvas(pagination) {
        if (!pagination || !pagination.pages || pagination.pages <= 1) return '';

        const { page, pages, total, limit } = pagination;
        const inicio = ((page - 1) * limit) + 1;
        const fim = Math.min(page * limit, total);

        const maxBotoes = 5;
        let ini = Math.max(1, page - Math.floor(maxBotoes / 2));
        let end = Math.min(pages, ini + maxBotoes - 1);
        ini = Math.max(1, end - maxBotoes + 1);

        let botoes = '';
        if (page > 1) {
            botoes += `<button onclick="adminSimples.mudarPaginaProvas(${page - 1})" title="Anterior"><i class="fas fa-chevron-left"></i></button>`;
        }
        for (let i = ini; i <= end; i++) {
            botoes += `<button class="${i === page ? 'active' : ''}" ${i === page ? 'disabled' : ''}
                        onclick="adminSimples.mudarPaginaProvas(${i})">${i}</button>`;
        }
        if (page < pages) {
            botoes += `<button onclick="adminSimples.mudarPaginaProvas(${page + 1})" title="Próxima"><i class="fas fa-chevron-right"></i></button>`;
        }

        return `
            <div class="pag-provas">
                <div class="pag-provas-info">Mostrando <strong>${inicio}</strong> a <strong>${fim}</strong> de <strong>${total}</strong></div>
                <div class="pag-provas-btns">${botoes}</div>
            </div>`;
    },

    mudarPaginaProvas(pagina) {
        this.obterFiltrosProvas().page = pagina;
        this.carregarProvas(true);
        document.querySelector('.table-professional')
            ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    },

    configurarEventosFiltrosProvas() {
        // Texto/número: busca enquanto digita (debounce), sem recarregar a tela
        ['searchProvas', 'filtroQuestoesMin', 'filtroQuestoesMax'].forEach(id => {
            const el = document.getElementById(id);
            if (!el) return;

            el.addEventListener('input', () => {
                clearTimeout(this._provasTimer);
                this._provasTimer = setTimeout(() => this.aplicarFiltrosProvas(true), 400);
            });

            el.addEventListener('keydown', (e) => {
                if (e.key === 'Enter') {
                    clearTimeout(this._provasTimer);
                    this.aplicarFiltrosProvas(true);
                }
            });
        });

        // Selects e datas: aplica na hora
        ['filtroProfessorProva', 'filtroTurmaProva', 'filtroStatusProva', 'filtroTipoProva',
         'filtroDataInicioProva', 'filtroDataFimProva'].forEach(id => {
            const el = document.getElementById(id);
            if (el) el.addEventListener('change', () => this.aplicarFiltrosProvas(true));
        });
    },

    aplicarFiltrosProvas(silent = true) {
        const val = (id, padrao = '') => document.getElementById(id)?.value ?? padrao;

        this.filtrosProvas = {
            ...this.obterFiltrosProvas(),
            search: val('searchProvas').trim(),
            professor: val('filtroProfessorProva'),
            turma: val('filtroTurmaProva'),
            status: val('filtroStatusProva', 'todas'),
            tipo: val('filtroTipoProva', 'todas'),
            questoesMin: val('filtroQuestoesMin'),
            questoesMax: val('filtroQuestoesMax'),
            dataInicio: val('filtroDataInicioProva'),
            dataFim: val('filtroDataFimProva'),
            page: 1
        };

        this.carregarProvas(silent);
    },

    filtrarProvasLista() {
        this.aplicarFiltrosProvas(true);
    },

    filtrarProvasPorStatus(status) {
        const select = document.getElementById('filtroStatusProva');
        if (select) select.value = status;
        this.aplicarFiltrosProvas(true);
    },

    limparFiltrosProvas() {
        clearTimeout(this._provasTimer);

        this.filtrosProvas = {
            search: '', professor: '', turma: '',
            status: 'todas', tipo: 'todas',
            questoesMin: '', questoesMax: '',
            dataInicio: '', dataFim: '',
            page: 1, limit: this.obterFiltrosProvas().limit || 20
        };

        const set = (id, v) => { const el = document.getElementById(id); if (el) el.value = v; };
        set('searchProvas', '');
        set('filtroProfessorProva', '');
        set('filtroTurmaProva', '');
        set('filtroStatusProva', 'todas');
        set('filtroTipoProva', 'todas');
        set('filtroQuestoesMin', '');
        set('filtroQuestoesMax', '');
        set('filtroDataInicioProva', '');
        set('filtroDataFimProva', '');

        this.carregarProvas(true);
    },

    async atualizarProvas() {
        this.showToast('🔄 Atualizando provas...', 'info');
        this._provasOpcoes = null; // recarrega também professores e turmas
        await this.carregarProvas(true);
        this.showToast('✅ Provas atualizadas!', 'success');
    },

    extrairProfessores(provas) {
        const professores = new Map();
        (provas || []).forEach(p => {
            if (p.professor) {
                if (typeof p.professor === 'object') {
                    const id = p.professor.id || p.professor._id;
                    const nome = p.professor.nome;
                    if (id && nome) professores.set(id, { id, nome });
                } else if (typeof p.professor === 'string' && p.professor !== '-') {
                    professores.set(p.professor, { id: p.professor, nome: p.professor });
                }
            }
        });
        return Array.from(professores.values());
    },

    obterNomeProfessor(prova) {
        if (prova.professor) {
            if (typeof prova.professor === 'object') {
                return prova.professor.nome || prova.professor.name || 'Não informado';
            }
            return prova.professor;
        }
        return 'Não informado';
    },

    gerarLinhasProvas(provas) {
        if (!provas || provas.length === 0) {
            return '<tr><td colspan="7" class="empty-state"><i class="fas fa-file-alt"></i>Nenhuma prova encontrada</td></tr>';
        }

        const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

        return provas.map(p => {
            let statusClass = '';
            let statusText = '';

            if (p.cancelada) {
                statusClass = 'inactive'; statusText = 'Cancelada';
            } else if (!p.publicada) {
                statusClass = 'pending'; statusText = 'Rascunho';
            } else if (p.dataLimite && new Date(p.dataLimite) < new Date()) {
                statusClass = 'inactive'; statusText = 'Expirada';
            } else {
                statusClass = 'active'; statusText = 'Ativa';
            }

            let tipoClass = 'primary';
            let tipo = 'Simples';
            if (p.tipoProva === 'enem') { tipoClass = 'info'; tipo = 'ENEM'; }
            else if (p.adaptada === true) { tipoClass = 'warning'; tipo = 'Adaptada'; }

            const provaId = p.id || p._id;
            const nomeTurma = (p.turma && typeof p.turma === 'object') ? (p.turma.nome || '-') : (p.turma || '-');

            return `
                <tr>
                    <td style="padding:12px 16px;border-bottom:1px solid #e9ecef;font-size:13px;">
                        <strong>${esc(p.titulo || 'Sem título')}</strong>
                        <br><small style="color:#666;">${esc((p.conteudo || '').substring(0, 50))}</small>
                    </td>
                    <td style="padding:12px 16px;border-bottom:1px solid #e9ecef;font-size:13px;">
                        ${esc(this.obterNomeProfessor(p))}
                    </td>
                    <td style="padding:12px 16px;border-bottom:1px solid #e9ecef;font-size:13px;">
                        ${esc(nomeTurma)}
                    </td>
                    <td style="padding:12px 16px;border-bottom:1px solid #e9ecef;font-size:13px;">
                        <span class="status-badge ${tipoClass}">${tipo}</span>
                    </td>
                    <td style="padding:12px 16px;border-bottom:1px solid #e9ecef;font-size:13px;">
                        <span class="status-badge ${statusClass}">${statusText}</span>
                    </td>
                    <td style="padding:12px 16px;border-bottom:1px solid #e9ecef;font-size:13px;">
                        ${p.quantidadeQuestoes || 0}
                    </td>
                    <td style="padding:12px 16px;border-bottom:1px solid #e9ecef;font-size:13px;">
                        <div style="display:flex;gap:5px;flex-wrap:wrap;">
                            <button class="btn-icon" style="background:#3498db;"
                                onclick="adminSimples.verDetalhesProva('${provaId}')" title="Ver detalhes">
                                <i class="fas fa-eye"></i>
                            </button>
                            <button class="btn-icon" style="background:#9b59b6;"
                                onclick="adminSimples.visualizarQuestoes('${provaId}')" title="Ver questões">
                                <i class="fas fa-question-circle"></i>
                            </button>
                            ${p.publicada ? `
                            <button class="btn-icon" style="background:#27ae60;"
                                onclick="adminSimples.verResultadosProva('${provaId}')" title="Ver resultados">
                                <i class="fas fa-chart-bar"></i>
                            </button>` : ''}
                            ${!p.publicada && !p.cancelada ? `
                            <button class="btn-icon" style="background:#f39c12;"
                                onclick="adminSimples.publicarProva('${provaId}')" title="Publicar">
                                <i class="fas fa-paper-plane"></i>
                            </button>` : ''}
                            ${p.publicada ? `
                            <button class="btn-icon" style="background:#16a085;"
                                onclick="adminSimples.abrirModalLiberarNotas('${provaId}', '${esc(p.titulo || '').replace(/\\/g, '\\\\').replace(/'/g, "\\'").replace(/"/g, '&quot;')}')" title="Notas (liberar, revogar, corrigir)">
                                <i class="fas fa-award"></i>
                            </button>` : ''}
                            <button class="btn-icon" style="background:#f1c40f;"
                                onclick="adminSimples.editarProvaSimples('${provaId}')" title="Editar">
                                <i class="fas fa-edit"></i>
                            </button>
                            <button class="btn-icon" style="background:#8b5cf6;"
                                onclick="adminSimples.corrigirProvaComQRCode('${provaId}')" title="Corrigir (QR Code)">
                                <i class="fas fa-qrcode"></i>
                            </button>
                            ${p.publicada && !p.cancelada && p.dataLimite && new Date(p.dataLimite) > new Date() ? `
                            <button class="btn-icon" style="background:#e67e22;"
                                onclick="adminSimples.adiarProva('${provaId}')" title="Adiar data">
                                <i class="fas fa-calendar-plus"></i>
                            </button>` : ''}
                            <button class="btn-icon" style="background:#e67e22;"
                                onclick="adminSimples.baixarImprimirProva('${provaId}')" title="Imprimir">
                                <i class="fas fa-print"></i>
                            </button>
                            <button class="btn-icon" style="background:#e74c3c;"
                                onclick="adminSimples.excluirProva('${provaId}')" title="Excluir">
                                <i class="fas fa-trash"></i>
                            </button>
                        </div>
                    </td>
                </tr>`;
        }).join('');
    },

    corrigirProvaComQRCode(provaId) {
        console.log('📱 Corrigindo prova via QR Code:', provaId);
        const token = localStorage.getItem('auth_token');
        if (!token) {
            this.showToast('❌ Você precisa estar logado', 'error');
            return;
        }
        const url = `/corrigir-prova?prova=${provaId}&token=${encodeURIComponent(token)}`;
        window.open(url, '_blank');
        this.showToast('📱 Abrindo página de correção...', 'info');
    },

    atualizarContadoresProvas() {
        const totalEl = document.getElementById('totalProvasCount');
        const ativasEl = document.getElementById('ativasCount');
        const rascunhosEl = document.getElementById('rascunhosCount');

        if (totalEl) totalEl.textContent = this.provas.length;
        if (ativasEl) {
            ativasEl.textContent = this.provas.filter(p =>
                p.publicada && !p.cancelada && (!p.dataLimite || new Date(p.dataLimite) > new Date())
            ).length;
        }
        if (rascunhosEl) {
            rascunhosEl.textContent = this.provas.filter(p => !p.publicada && !p.cancelada).length;
        }
    }
};