// frontend/js/admin-simples/turmas.js (extraído de admin-simples.js)
// Métodos da classe AdminSimples. São acoplados à classe pelo admin-simples.js,
// por isso este arquivo precisa ser carregado ANTES dele.
'use strict';

window.__adminSimplesMixins = window.__adminSimplesMixins || {};
window.__adminSimplesMixins['turmas'] = {
    // ============================================================================
    // TURMAS
    // ============================================================================
    async carregarTurmas() {
        console.log('📚 CARREGANDO TURMAS...');
        const contentArea = document.getElementById('contentArea');
        if (!contentArea) return;

        contentArea.innerHTML = `
            <div style="text-align:center;padding:60px;background:white;border-radius:12px;">
                <div style="width:50px;height:50px;border:5px solid #f3f3f3;border-top:5px solid #667eea;
                            border-radius:50%;margin:0 auto 20px;animation:spin 1s linear infinite;"></div>
                <p style="color:#6b7280;">Carregando turmas...</p>
            </div>
            <style>@keyframes spin{0%{transform:rotate(0deg);}100%{transform:rotate(360deg);}}</style>`;

        try {
            const token = localStorage.getItem('auth_token');

            const [turmasRes, professoresRes, eixosRes] = await Promise.all([
                fetch('/api/admin/turmas?limit=1000', { headers: { 'Authorization': `Bearer ${token}` } }),
                fetch('/api/admin/usuarios?role=professor&limit=1000&leve=1', { headers: { 'Authorization': `Bearer ${token}` } }),
                fetch('/api/admin/eixos', { headers: { 'Authorization': `Bearer ${token}` } })
            ]);

            const turmasData = await turmasRes.json();
            const professoresData = await professoresRes.json();
            const eixosData = await eixosRes.json();

            if (!turmasData.success) throw new Error(turmasData.error || 'Erro ao carregar turmas');

            const todasTurmas = turmasData.turmas || [];
            this.turmas = todasTurmas;
            this.turmasFiltradas = [...todasTurmas];
            this.paginaAtualTurma = 1;
            this.itensPorPagina = 10;

            this.eixos = (eixosData.success && eixosData.eixos) ? eixosData.eixos : [];

            const todosProfessores = (professoresData.success && professoresData.usuarios)
                ? professoresData.usuarios.map(p => p.nome).sort()
                : [];
            this.todosProfessoresLista = todosProfessores;

            const contagemPorProfessor = {};
            todasTurmas.forEach(t => {
                const prof = t.professor?.nome || 'Sem professor';
                contagemPorProfessor[prof] = (contagemPorProfessor[prof] || 0) + 1;
            });
            this.contagemPorProfessor = contagemPorProfessor;

            const totalTurmas = todasTurmas.length;
            const turmasAtivas = todasTurmas.filter(t => t.ativa === true).length;
            const turmasInativas = todasTurmas.filter(t => t.ativa === false).length;
            const alunosComAcessibilidade = todasTurmas.reduce((acc, t) => acc + (t.alunosComAcessibilidade || 0), 0);

            contentArea.innerHTML = this.renderTurmasHTMLSimples({
                totalTurmas, turmasAtivas, turmasInativas, alunosComAcessibilidade,
                turmas: todasTurmas, professores: todosProfessores,
                contagemPorProfessor, eixos: this.eixos
            });

            this.configurarEventosFiltrosTurmas();
            console.log(`✅ ${todasTurmas.length} turmas carregadas`);
        } catch (error) {
            console.error('❌ Erro ao carregar turmas:', error);
            contentArea.innerHTML = this.renderErroTurmas(error.message);
        }
    },

    getEixoLabel(eixoNome) {
        if (!eixoNome) return 'Não definido';
        if (this.eixos && this.eixos.length > 0) {
            const e = this.eixos.find(x => x.nome === eixoNome || x._id === eixoNome || x.label === eixoNome);
            if (e) {
                const icone = e.icone ? `<i class="fas ${e.icone}"></i> ` : '';
                return `${icone}${e.label || e.nome}`;
            }
        }
        return eixoNome;
    },

    getEixoColor(eixoNome) {
        if (!eixoNome) return '#667eea';
        if (this.eixos && this.eixos.length > 0) {
            const e = this.eixos.find(x => x.nome === eixoNome || x._id === eixoNome || x.label === eixoNome);
            if (e && e.cor) return e.cor;
        }
        return '#667eea';
    },

    getEixoIcon(eixoNome) {
        if (!eixoNome) return 'fa-book';
        if (this.eixos && this.eixos.length > 0) {
            const e = this.eixos.find(x => x.nome === eixoNome || x._id === eixoNome || x.label === eixoNome);
            if (e && e.icone) return e.icone;
        }
        return 'fa-book';
    },

    renderTurmasHTMLSimples({ totalTurmas, turmasAtivas, turmasInativas, alunosComAcessibilidade, turmas, professores = [], contagemPorProfessor = {}, eixos = [] }) {
        const opcoesEixosFiltro = eixos.length > 0
            ? eixos.map(e => `<option value="${e.nome}">${e.label || e.nome}</option>`).join('')
            : '<option value="" disabled>Nenhum eixo cadastrado</option>';

        const opcoesProfessores = professores.map(p => {
            const count = contagemPorProfessor[p] || 0;
            const countText = count > 0 ? ` (${count} ${count === 1 ? 'turma' : 'turmas'})` : '';
            return `<option value="${p}">${p}${countText}</option>`;
        }).join('');

        return `
            <div class="trm-container">
                <div class="trm-header">
                    <div class="trm-header-left">
                        <div class="trm-header-icon"><i class="fas fa-school"></i></div>
                        <div class="trm-header-text">
                            <h1>Gerenciar Turmas</h1>
                            <p>Visualize e gerencie todas as turmas do sistema</p>
                        </div>
                    </div>
                    <div class="trm-header-actions">
                        <button class="trm-btn-header transparent" onclick="adminSimples.atualizarTurmas()" title="Atualizar">
                            <i class="fas fa-sync-alt"></i>
                        </button>
                        <button class="trm-btn-header white" onclick="adminSimples.abrirModalTurma()">
                            <i class="fas fa-plus-circle"></i><span>Nova Turma</span>
                        </button>
                    </div>
                </div>

                <div class="trm-stats-grid">
                    <div class="trm-stat-card" onclick="adminSimples.filtrarTurmasPorStatus('todas')">
                        <div class="trm-stat-icon purple"><i class="fas fa-school"></i></div>
                        <div class="trm-stat-content">
                            <span class="trm-stat-label">Total de Turmas</span>
                            <span class="trm-stat-value">${totalTurmas}</span>
                            <span class="trm-stat-detail">${turmasAtivas} ativas • ${turmasInativas} inativas</span>
                        </div>
                    </div>
                    <div class="trm-stat-card" onclick="adminSimples.filtrarTurmasPorStatus('ativas')">
                        <div class="trm-stat-icon green"><i class="fas fa-check-circle"></i></div>
                        <div class="trm-stat-content">
                            <span class="trm-stat-label">Turmas Ativas</span>
                            <span class="trm-stat-value">${turmasAtivas}</span>
                            <span class="trm-stat-detail">Clique para filtrar</span>
                        </div>
                    </div>
                    <div class="trm-stat-card" onclick="adminSimples.filtrarTurmasPorStatus('inativas')">
                        <div class="trm-stat-icon orange"><i class="fas fa-pause-circle"></i></div>
                        <div class="trm-stat-content">
                            <span class="trm-stat-label">Turmas Inativas</span>
                            <span class="trm-stat-value">${turmasInativas}</span>
                            <span class="trm-stat-detail">Clique para filtrar</span>
                        </div>
                    </div>
                    <div class="trm-stat-card">
                        <div class="trm-stat-icon blue"><i class="fas fa-wheelchair"></i></div>
                        <div class="trm-stat-content">
                            <span class="trm-stat-label">Acessibilidade</span>
                            <span class="trm-stat-value">${alunosComAcessibilidade}</span>
                            <span class="trm-stat-detail">alunos com necessidades</span>
                        </div>
                    </div>
                </div>

                <div class="trm-filters-wrapper">
                    <div class="trm-filters-header">
                        <div class="trm-filters-title">
                            <div class="trm-filters-title-icon"><i class="fas fa-sliders-h"></i></div>
                            <div>
                                <h3>Filtros de Busca</h3>
                                <p>Refine sua busca por professor, eixo ou status</p>
                            </div>
                        </div>
                        <button class="trm-btn-clear-all" onclick="adminSimples.limparFiltrosTurmas()">
                            <i class="fas fa-eraser"></i><span>Limpar Tudo</span>
                        </button>
                    </div>

                    <div class="trm-filters-grid">
                        <div class="trm-filter-card">
                            <div class="trm-filter-label"><i class="fas fa-search"></i><span>Busca Rápida</span></div>
                            <div class="trm-input-wrapper">
                                <i class="fas fa-search trm-input-icon"></i>
                                <input type="text" id="searchTurmas" placeholder="Nome, código, disciplina..."
                                    oninput="adminSimples.filtrarTurmasDebounce(this.value)" autocomplete="off">
                                <button class="trm-input-clear" onclick="adminSimples.limparBuscaTurmas()" id="clearBuscaTurmas" style="display:none;">
                                    <i class="fas fa-times"></i>
                                </button>
                            </div>
                        </div>

                        <div class="trm-filter-card">
                            <div class="trm-filter-label">
                                <i class="fas fa-chalkboard-teacher"></i><span>Professor</span>
                                ${professores.length > 0 ? `<span class="trm-filter-count">${professores.length}</span>` : ''}
                            </div>
                            <div class="trm-select-wrapper">
                                <i class="fas fa-user-tie trm-select-icon"></i>
                                <select id="filterProfessor" onchange="adminSimples.filtrarTurmasPorProfessor()">
                                    <option value="todos">Todos os professores</option>
                                    ${opcoesProfessores}
                                </select>
                                <i class="fas fa-chevron-down trm-select-arrow"></i>
                            </div>
                        </div>

                        <div class="trm-filter-card">
                            <div class="trm-filter-label">
                                <i class="fas fa-sitemap"></i><span>Eixo</span>
                                ${eixos.length > 0 ? `<span class="trm-filter-count">${eixos.length}</span>` : ''}
                            </div>
                            <div class="trm-select-wrapper">
                                <i class="fas fa-book trm-select-icon"></i>
                                <select id="filterEixo" onchange="adminSimples.filtrarTurmas()">
                                    <option value="todos">Todos os eixos</option>
                                    ${opcoesEixosFiltro}
                                </select>
                                <i class="fas fa-chevron-down trm-select-arrow"></i>
                            </div>
                        </div>

                        <div class="trm-filter-card">
                            <div class="trm-filter-label"><i class="fas fa-circle"></i><span>Status</span></div>
                            <div class="trm-status-buttons">
                                <button class="trm-status-btn active" onclick="adminSimples.filtrarTurmasPorStatus('todas')">
                                    <i class="fas fa-list"></i> Todas
                                </button>
                                <button class="trm-status-btn success" onclick="adminSimples.filtrarTurmasPorStatus('ativas')">
                                    <i class="fas fa-check"></i> Ativas
                                </button>
                                <button class="trm-status-btn warning" onclick="adminSimples.filtrarTurmasPorStatus('inativas')">
                                    <i class="fas fa-pause"></i> Inativas
                                </button>
                            </div>
                        </div>
                    </div>

                    <div class="trm-results-bar">
                        <div class="trm-results-info">
                            <i class="fas fa-info-circle"></i>
                            <span>Mostrando <strong>${turmas.length}</strong> ${turmas.length === 1 ? 'turma' : 'turmas'}</span>
                        </div>
                    </div>
                </div>

                <div class="trm-cards-grid" id="turmasCardsGrid">
                    ${this.gerarCardsTurmasSimples(turmas)}
                </div>
            </div>

            <style>
                .trm-container { padding:24px; max-width:1400px; margin:0 auto; font-family:'Inter',-apple-system,sans-serif; }
                .trm-header { background:linear-gradient(135deg,#667eea 0%,#764ba2 100%); border-radius:24px;
                    padding:32px; margin-bottom:24px; display:flex; justify-content:space-between;
                    align-items:center; flex-wrap:wrap; gap:20px;
                    box-shadow:0 12px 32px rgba(102,126,234,0.35); position:relative; overflow:hidden; }
                .trm-header::before { content:''; position:absolute; top:-60px; right:-60px; width:240px;
                    height:240px; background:rgba(255,255,255,0.08); border-radius:50%; }
                .trm-header-left { display:flex; align-items:center; gap:20px; position:relative; z-index:2; }
                .trm-header-icon { width:72px; height:72px; background:rgba(255,255,255,0.18);
                    border-radius:20px; display:flex; align-items:center; justify-content:center;
                    font-size:32px; color:white; backdrop-filter:blur(10px);
                    border:1px solid rgba(255,255,255,0.25); }
                .trm-header-text h1 { color:white; font-size:28px; font-weight:700; margin:0 0 4px; }
                .trm-header-text p { color:rgba(255,255,255,0.9); font-size:14px; margin:0; }
                .trm-header-actions { display:flex; gap:10px; position:relative; z-index:2; }
                .trm-btn-header { padding:12px 24px; border-radius:40px; font-size:14px; font-weight:600;
                    cursor:pointer; display:flex; align-items:center; gap:8px; transition:all 0.3s; border:none; }
                .trm-btn-header.white { background:white; color:#667eea; box-shadow:0 4px 12px rgba(0,0,0,0.1); }
                .trm-btn-header.white:hover { transform:translateY(-2px); }
                .trm-btn-header.transparent { background:rgba(255,255,255,0.15); color:white;
                    border:1px solid rgba(255,255,255,0.3); padding:12px; }
                .trm-stats-grid { display:grid; grid-template-columns:repeat(4,1fr); gap:20px; margin-bottom:24px; }
                .trm-stat-card { background:white; border-radius:18px; padding:22px;
                    box-shadow:0 2px 12px rgba(0,0,0,0.05); display:flex; align-items:center; gap:18px;
                    transition:all 0.3s; border:1px solid rgba(0,0,0,0.04); cursor:pointer; }
                .trm-stat-card:hover { transform:translateY(-4px); box-shadow:0 12px 24px rgba(0,0,0,0.1); }
                .trm-stat-icon { width:56px; height:56px; border-radius:16px; display:flex; align-items:center;
                    justify-content:center; font-size:22px; color:white; flex-shrink:0; }
                .trm-stat-icon.purple { background:linear-gradient(135deg,#667eea,#764ba2); }
                .trm-stat-icon.green { background:linear-gradient(135deg,#10b981,#059669); }
                .trm-stat-icon.orange { background:linear-gradient(135deg,#f59e0b,#d97706); }
                .trm-stat-icon.blue { background:linear-gradient(135deg,#3b82f6,#2563eb); }
                .trm-stat-content { flex:1; min-width:0; }
                .trm-stat-label { display:block; font-size:12px; color:#6b7280; margin-bottom:4px; font-weight:500; }
                .trm-stat-value { display:block; font-size:28px; font-weight:700; color:#111827; line-height:1.1; }
                .trm-stat-detail { font-size:11px; color:#9ca3af; margin-top:4px; display:block; }
                .trm-filters-wrapper { background:white; border-radius:24px; padding:28px; margin-bottom:24px;
                    box-shadow:0 2px 16px rgba(0,0,0,0.06); border:1px solid rgba(0,0,0,0.04); }
                .trm-filters-header { display:flex; justify-content:space-between; align-items:center;
                    margin-bottom:24px; padding-bottom:20px; border-bottom:2px solid #f3f4f6;
                    flex-wrap:wrap; gap:15px; }
                .trm-filters-title { display:flex; align-items:center; gap:14px; }
                .trm-filters-title-icon { width:48px; height:48px; background:linear-gradient(135deg,#667eea,#764ba2);
                    border-radius:14px; display:flex; align-items:center; justify-content:center;
                    color:white; font-size:20px; }
                .trm-filters-title h3 { margin:0; font-size:18px; color:#111827; font-weight:700; }
                .trm-filters-title p { margin:2px 0 0; font-size:13px; color:#6b7280; }
                .trm-btn-clear-all { padding:10px 20px; background:#f3f4f6; border:none; border-radius:12px;
                    font-size:13px; font-weight:600; color:#4b5563; cursor:pointer;
                    display:flex; align-items:center; gap:8px; transition:all 0.3s; }
                .trm-btn-clear-all:hover { background:#fee2e2; color:#dc2626; }
                .trm-filters-grid { display:grid; grid-template-columns:2fr 1.5fr 1fr 1.2fr; gap:18px; }
                .trm-filter-card { background:#f9fafb; border-radius:16px; padding:16px; border:2px solid #f3f4f6; }
                .trm-filter-card:focus-within { border-color:#667eea; box-shadow:0 4px 16px rgba(102,126,234,0.12); background:white; }
                .trm-filter-label { display:flex; align-items:center; gap:8px; font-size:12px; font-weight:700;
                    color:#4b5563; text-transform:uppercase; letter-spacing:0.5px; margin-bottom:10px; }
                .trm-filter-label i { color:#667eea; font-size:13px; }
                .trm-filter-count { margin-left:auto; background:#667eea; color:white; padding:2px 8px;
                    border-radius:20px; font-size:10px; font-weight:700; }
                .trm-input-wrapper, .trm-select-wrapper { position:relative; }
                .trm-input-wrapper input, .trm-select-wrapper select {
                    width:100%; padding:12px 40px 12px 42px; border:2px solid #e5e7eb;
                    border-radius:10px; font-size:14px; background:white; color:#111827; box-sizing:border-box;
                }
                .trm-select-wrapper select { cursor:pointer; appearance:none; }
                .trm-input-icon, .trm-select-icon { position:absolute; left:14px; top:50%;
                    transform:translateY(-50%); color:#9ca3af; font-size:14px; pointer-events:none; }
                .trm-select-arrow { position:absolute; right:14px; top:50%; transform:translateY(-50%);
                    color:#9ca3af; font-size:12px; pointer-events:none; }
                .trm-input-clear { position:absolute; right:10px; top:50%; transform:translateY(-50%);
                    background:#f3f4f6; border:none; color:#6b7280; cursor:pointer; width:26px; height:26px;
                    border-radius:50%; display:flex; align-items:center; justify-content:center; }
                .trm-status-buttons { display:flex; gap:4px; background:white; padding:4px;
                    border-radius:10px; border:2px solid #e5e7eb; }
                .trm-status-btn { flex:1; padding:9px 8px; border:none; background:transparent;
                    border-radius:8px; font-size:12px; font-weight:600; color:#6b7280; cursor:pointer;
                    display:flex; align-items:center; justify-content:center; gap:5px; white-space:nowrap; }
                .trm-status-btn.active { background:linear-gradient(135deg,#667eea,#764ba2); color:white; }
                .trm-status-btn.success.active { background:linear-gradient(135deg,#10b981,#059669); }
                .trm-status-btn.warning.active { background:linear-gradient(135deg,#f59e0b,#d97706); }
                .trm-results-bar { display:flex; justify-content:space-between; align-items:center;
                    padding-top:18px; border-top:2px solid #f3f4f6; flex-wrap:wrap; gap:12px; }
                .trm-results-info { display:flex; align-items:center; gap:10px; font-size:14px; color:#4b5563; }
                .trm-results-info i { color:#667eea; font-size:16px; }
                .trm-results-info strong { color:#111827; font-weight:700; font-size:15px; }
                .trm-cards-grid { display:grid; grid-template-columns:repeat(auto-fill,minmax(350px,1fr));
                    gap:20px; margin-bottom:24px; }
                .trm-turma-card { background:white; border-radius:18px; overflow:hidden;
                    box-shadow:0 2px 12px rgba(0,0,0,0.05); transition:all 0.3s; border:1px solid rgba(0,0,0,0.05); }
                .trm-turma-card:hover { transform:translateY(-4px); box-shadow:0 12px 28px rgba(0,0,0,0.12); }
                .trm-turma-card-header { padding:20px; color:white; position:relative; overflow:hidden; }
                .trm-turma-card-header::before { content:''; position:absolute; top:-30px; right:-30px;
                    width:100px; height:100px; background:rgba(255,255,255,0.1); border-radius:50%; }
                .trm-turma-card-header-content { position:relative; z-index:2; display:flex;
                    justify-content:space-between; align-items:flex-start; }
                .trm-turma-card-title { font-size:18px; font-weight:700; margin:0; flex:1; }
                .trm-turma-status { padding:4px 12px; border-radius:30px; font-size:11px; font-weight:600;
                    background:rgba(255,255,255,0.2); display:inline-flex; align-items:center; gap:5px; }
                .trm-turma-status .dot { width:6px; height:6px; border-radius:50%; display:inline-block; }
                .trm-turma-status .dot.green { background:#10b981; }
                .trm-turma-status .dot.red { background:#ef4444; }
                .trm-turma-codigo { display:inline-block; margin-top:10px; padding:4px 12px;
                    background:rgba(0,0,0,0.15); border-radius:30px; font-size:11px; font-family:monospace; }
                .trm-turma-card-body { padding:20px; }
                .trm-info-row { display:flex; align-items:center; gap:10px; margin-bottom:12px;
                    color:#4b5563; font-size:14px; }
                .trm-info-row i { width:18px; color:#667eea; }
                .trm-info-row strong { color:#111827; font-weight:600; }
                .trm-professor-info { display:flex; align-items:center; gap:12px; padding:12px;
                    background:#f9fafb; border-radius:12px; margin:15px 0; }
                .trm-professor-avatar { width:40px; height:40px; background:linear-gradient(135deg,#667eea,#764ba2);
                    border-radius:50%; display:flex; align-items:center; justify-content:center;
                    color:white; font-weight:700; font-size:14px; flex-shrink:0; }
                .trm-professor-details { flex:1; min-width:0; }
                .trm-professor-nome { font-weight:600; color:#111827; font-size:14px;
                    display:flex; align-items:center; gap:6px; }
                .trm-professor-email { font-size:11px; color:#6b7280; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
                .trm-mini-stats { display:grid; grid-template-columns:repeat(3,1fr); gap:10px; margin:15px 0; }
                .trm-mini-stat { text-align:center; padding:10px 8px; background:#f9fafb; border-radius:10px; }
                .trm-mini-stat .number { display:block; font-size:18px; font-weight:700; color:#111827; }
                .trm-mini-stat .label { font-size:10px; color:#6b7280; margin-top:2px; display:block; }
                .trm-card-footer { display:flex; border-top:1px solid #f3f4f6; }
                .trm-card-action { flex:1; padding:14px; background:none; border:none; cursor:pointer;
                    display:flex; align-items:center; justify-content:center; gap:6px;
                    font-size:12px; color:#6b7280; transition:all 0.2s; border-right:1px solid #f3f4f6; }
                .trm-card-action:last-child { border-right:none; }
                .trm-card-action:hover { background:#f9fafb; color:#667eea; }
                .trm-card-action.danger:hover { color:#dc2626; background:#fef2f2; }
                .trm-card-action.primary:hover { color:#3b82f6; background:#eff6ff; }
                .trm-empty-state { grid-column:1/-1; text-align:center; padding:80px 40px;
                    background:white; border-radius:20px; border:2px dashed #e5e7eb; }
                .trm-empty-state i { font-size:64px; color:#d1d5db; margin-bottom:20px; }
                .trm-empty-state h3 { color:#374151; margin-bottom:10px; font-size:20px; }
                .trm-empty-state p { color:#6b7280; margin-bottom:25px; }
                .trm-btn-create { padding:14px 32px; background:linear-gradient(135deg,#667eea,#764ba2);
                    color:white; border:none; border-radius:40px; font-weight:600; font-size:14px;
                    cursor:pointer; display:inline-flex; align-items:center; gap:10px; }
                @media (max-width:1200px) {
                    .trm-filters-grid { grid-template-columns:1fr 1fr; }
                    .trm-stats-grid { grid-template-columns:repeat(2,1fr); }
                }
                @media (max-width:768px) {
                    .trm-header { flex-direction:column; align-items:flex-start; padding:24px; }
                    .trm-stats-grid { grid-template-columns:1fr; }
                    .trm-filters-grid { grid-template-columns:1fr; }
                    .trm-cards-grid { grid-template-columns:1fr; }
                }
            </style>`;
    },

    gerarCardsTurmasSimples(turmas) {
        if (!turmas || turmas.length === 0) {
            return `
                <div class="trm-empty-state">
                    <i class="fas fa-school"></i>
                    <h3>Nenhuma turma encontrada</h3>
                    <p>Não há turmas cadastradas com os filtros selecionados.</p>
                    <button class="trm-btn-create" onclick="adminSimples.abrirModalTurma()">
                        <i class="fas fa-plus-circle"></i> Criar Nova Turma
                    </button>
                </div>`;
        }

        return turmas.map(turma => {
            const eixoColor = this.getEixoColor(turma.eixo);
            const eixoLabel = this.getEixoLabel(turma.eixo);
            const percentualAlunos = turma.capacidadeMaxima
                ? Math.min(100, Math.round((turma.totalAlunos || 0) / turma.capacidadeMaxima * 100))
                : (turma.totalAlunos || 0) > 0 ? Math.min(100, Math.round((turma.totalAlunos || 0) / 40 * 100)) : 0;

            const professor = turma.professor || {};
            const professorNome = professor.nome || 'Não atribuído';
            const professorEmail = professor.email || '';
            const professorIniciais = professorNome.split(' ').map(n => n[0]).join('').substring(0, 2).toUpperCase();

            const dataCriacao = turma.dataCriacao || turma.createdAt
                ? new Date(turma.dataCriacao || turma.createdAt).toLocaleDateString('pt-BR')
                : 'N/A';

            const turmaId = turma.id || turma._id;

            return `
                <div class="trm-turma-card" data-turma-id="${turmaId}" data-status="${turma.ativa ? 'ativa' : 'inativa'}"
                    style="opacity:${turma.ativa ? 1 : 0.8};">
                    <div class="trm-turma-card-header" style="background:linear-gradient(135deg,${eixoColor},${eixoColor}dd);">
                        <div class="trm-turma-card-header-content">
                            <h3 class="trm-turma-card-title">${turma.nome}</h3>
                            <span class="trm-turma-status">
                                <i class="fas fa-circle dot ${turma.ativa ? 'green' : 'red'}"></i>
                                ${turma.ativa ? 'Ativa' : 'Inativa'}
                            </span>
                        </div>
                        <span class="trm-turma-codigo"><i class="fas fa-hashtag"></i> ${turma.codigo || 'SEM CÓDIGO'}</span>
                    </div>

                    <div class="trm-turma-card-body">
                        <div class="trm-info-row">
                            <i class="fas fa-book"></i>
                            <span><strong>Disciplina:</strong> ${turma.disciplina || 'Não definida'}</span>
                        </div>
                        <div class="trm-info-row">
                            <i class="fas fa-sitemap"></i>
                            <span><strong>Eixo:</strong> ${eixoLabel}</span>
                        </div>
                        <div class="trm-professor-info">
                            <div class="trm-professor-avatar">${professorIniciais || '?'}</div>
                            <div class="trm-professor-details">
                                <div class="trm-professor-nome">
                                    <i class="fas fa-chalkboard-teacher"></i> ${professorNome}
                                </div>
                                ${professorEmail ? `<div class="trm-professor-email">${professorEmail}</div>` : ''}
                            </div>
                        </div>
                        <div class="trm-mini-stats">
                            <div class="trm-mini-stat">
                                <span class="number">${turma.totalAlunos || 0}</span>
                                <span class="label">Alunos</span>
                            </div>
                            <div class="trm-mini-stat">
                                <span class="number">${turma.totalProvas || 0}</span>
                                <span class="label">Provas</span>
                            </div>
                            <div class="trm-mini-stat">
                                <span class="number">${turma.alunosComAcessibilidade || 0}</span>
                                <span class="label">Acessib.</span>
                            </div>
                        </div>
                        <div style="margin:15px 0;">
                            <div style="display:flex;justify-content:space-between;font-size:11px;
                                        color:#6b7280;margin-bottom:5px;">
                                <span>Ocupação</span><span>${percentualAlunos}%</span>
                            </div>
                            <div style="height:6px;background:#e5e7eb;border-radius:3px;overflow:hidden;">
                                <div style="height:100%;background:linear-gradient(90deg,${eixoColor},${eixoColor}dd);
                                            width:${percentualAlunos}%;"></div>
                            </div>
                        </div>
                        <div class="trm-info-row" style="margin-bottom:0;">
                            <i class="fas fa-calendar-alt"></i>
                            <span><strong>Criada em:</strong> ${dataCriacao}</span>
                        </div>
                    </div>

                    <div class="trm-card-footer">
                        <button class="trm-card-action" onclick="adminSimples.verDetalhesTurma('${turmaId}')" title="Ver detalhes">
                            <i class="fas fa-eye"></i>
                        </button>
                        <button class="trm-card-action primary" onclick="adminSimples.editarTurma('${turmaId}')" title="Editar">
                            <i class="fas fa-edit"></i>
                        </button>
                        <button class="trm-card-action" onclick="adminSimples.verAlunosTurma('${turmaId}')"
                            title="Gerenciar alunos" style="color:${eixoColor};">
                            <i class="fas fa-users"></i>
                        </button>
                        <button class="trm-card-action danger" onclick="adminSimples.excluirTurma('${turmaId}')" title="Excluir">
                            <i class="fas fa-trash"></i>
                        </button>
                    </div>
                </div>`;
        }).join('');
    },

    configurarEventosFiltrosTurmas() {
        const searchInput = document.getElementById('searchTurmas');
        if (searchInput) {
            const novoSearch = searchInput.cloneNode(true);
            searchInput.parentNode.replaceChild(novoSearch, searchInput);
            novoSearch.addEventListener('input', (e) => {
                const clearBtn = document.getElementById('clearBuscaTurmas');
                if (clearBtn) clearBtn.style.display = e.target.value ? 'flex' : 'none';
            });
        }
    },

    filtrarTurmasDebounce(valor) {
        clearTimeout(this._debounceBuscaTurmas);
        this._debounceBuscaTurmas = setTimeout(() => {
            this.filtrarTurmasLocal(valor);
        }, 400);
    },

    filtrarTurmasLocal(termoBusca = null) {
        const search = termoBusca !== null
            ? termoBusca.toLowerCase().trim()
            : (document.getElementById('searchTurmas')?.value || '').toLowerCase().trim();
        const professor = document.getElementById('filterProfessor')?.value || 'todos';
        const eixo = document.getElementById('filterEixo')?.value || 'todos';

        let status = 'todas';
        const statusBtnAtivo = document.querySelector('.trm-status-btn.active');
        if (statusBtnAtivo) {
            const txt = statusBtnAtivo.textContent.toLowerCase();
            if (txt.includes('ativa')) status = 'ativas';
            else if (txt.includes('inativa')) status = 'inativas';
        }

        let filtradas = [...this.turmas];

        if (search) {
            filtradas = filtradas.filter(t =>
                (t.nome && t.nome.toLowerCase().includes(search)) ||
                (t.codigo && t.codigo.toLowerCase().includes(search)) ||
                (t.disciplina && t.disciplina.toLowerCase().includes(search)));
        }
        if (professor !== 'todos') filtradas = filtradas.filter(t => t.professor?.nome === professor);
        if (eixo !== 'todos') filtradas = filtradas.filter(t => t.eixo === eixo);
        if (status === 'ativas') filtradas = filtradas.filter(t => t.ativa === true);
        else if (status === 'inativas') filtradas = filtradas.filter(t => t.ativa === false);

        this.turmasFiltradas = filtradas;

        const grid = document.getElementById('turmasCardsGrid');
        if (grid) grid.innerHTML = this.gerarCardsTurmasSimples(filtradas);

        const resultsInfo = document.querySelector('.trm-results-info');
        if (resultsInfo) {
            resultsInfo.innerHTML = `
                <i class="fas fa-info-circle"></i>
                <span>Mostrando <strong>${filtradas.length}</strong> ${filtradas.length === 1 ? 'turma' : 'turmas'}</span>`;
        }
    },

    filtrarTurmas() { this.filtrarTurmasLocal(); },

    filtrarTurmasPorProfessor() { this.filtrarTurmasLocal(); },

    filtrarTurmasPorStatus(status) {
        document.querySelectorAll('.trm-status-btn').forEach(btn => btn.classList.remove('active'));
        const botoes = document.querySelectorAll('.trm-status-btn');
        if (status === 'todas' && botoes[0]) botoes[0].classList.add('active');
        else if (status === 'ativas' && botoes[1]) botoes[1].classList.add('active');
        else if (status === 'inativas' && botoes[2]) botoes[2].classList.add('active');
        this.filtrarTurmasLocal();
    },

    limparBuscaTurmas() {
        const searchInput = document.getElementById('searchTurmas');
        if (searchInput) searchInput.value = '';
        const clearBtn = document.getElementById('clearBuscaTurmas');
        if (clearBtn) clearBtn.style.display = 'none';
        this.filtrarTurmasLocal('');
    },

    limparFiltrosTurmas() {
        const searchInput = document.getElementById('searchTurmas');
        const eixoSelect = document.getElementById('filterEixo');
        const professorSelect = document.getElementById('filterProfessor');
        if (searchInput) searchInput.value = '';
        if (eixoSelect) eixoSelect.value = 'todos';
        if (professorSelect) professorSelect.value = 'todos';
        const clearBtn = document.getElementById('clearBuscaTurmas');
        if (clearBtn) clearBtn.style.display = 'none';
        document.querySelectorAll('.trm-status-btn').forEach(btn => btn.classList.remove('active'));
        const botoes = document.querySelectorAll('.trm-status-btn');
        if (botoes[0]) botoes[0].classList.add('active');
        this.turmasFiltradas = [...this.turmas];
        const grid = document.getElementById('turmasCardsGrid');
        if (grid) grid.innerHTML = this.gerarCardsTurmasSimples(this.turmas);
    },

    async atualizarTurmas() {
        const refreshBtn = document.querySelector('.trm-btn-header.transparent i');
        try {
            if (refreshBtn) refreshBtn.className = 'fas fa-spinner fa-spin';
            this.showToast('🔄 Atualizando turmas...', 'info');
            await this.carregarTurmas();
            this.showToast('✅ Turmas atualizadas!', 'success');
        } catch (error) {
            console.error('Erro:', error);
            this.showToast('❌ Erro ao atualizar', 'error');
        } finally {
            if (refreshBtn) setTimeout(() => refreshBtn.className = 'fas fa-sync-alt', 500);
        }
    },

    renderErroTurmas(mensagem) {
        return `
            <div style="text-align:center;padding:60px;background:white;border-radius:16px;">
                <i class="fas fa-exclamation-triangle" style="font-size:48px;color:#dc3545;margin-bottom:20px;"></i>
                <h3 style="color:#721c24;">Erro ao carregar turmas</h3>
                <p style="color:#6c757d;">${mensagem}</p>
                <button onclick="adminSimples.carregarTurmas()"
                    style="background:#667eea;color:white;border:none;padding:10px 30px;
                           border-radius:8px;cursor:pointer;font-size:14px;margin-top:20px;">
                    <i class="fas fa-sync-alt"></i> Tentar novamente
                </button>
            </div>`;
    },

    novaTurma() { this.abrirModalTurma(); },

    editarTurma(id) {
        console.log('✏️ Editando turma ID:', id);
        const turma = this.turmas.find(t => t.id === id || t._id === id);
        if (!turma) {
            this.showToast('❌ Turma não encontrada', 'error');
            return;
        }
        this.abrirModalTurma(turma);
    },

    async inativarAtivarTurma(turmaId) {
        const turma = this.turmas.find(t => t.id === turmaId || t._id === turmaId);
        if (!turma) { this.showToast('❌ Turma não encontrada', 'error'); return; }

        const novoStatus = !turma.ativa;
        const acao = novoStatus ? 'ativar' : 'inativar';
        const acaoTexto = novoStatus ? 'ativada' : 'inativada';

        const confirmar = await this.confirmar(
            `${novoStatus ? '✅ Ativar' : '⚠️ Inativar'} Turma`,
            `Deseja ${acao} a turma <strong>${turma.nome}</strong>?`,
            `Sim, ${acao}`, 'Cancelar'
        );
        if (!confirmar) return;

        try {
            this.showToast(`🔄 ${acao === 'ativar' ? 'Ativando' : 'Inativando'}...`, 'info');
            const token = localStorage.getItem('auth_token');
            const response = await fetch(`/api/admin/turmas/${turmaId}`, {
                method: 'PUT',
                headers: { 'Authorization': `Bearer ${token}`, 'Content-Type': 'application/json' },
                body: JSON.stringify({ ativa: novoStatus })
            });
            const data = await response.json();
            if (data.success) {
                this.showToast(`✅ Turma ${acaoTexto}!`, 'success');
                turma.ativa = novoStatus;
                await this.carregarTurmas();
                this.carregarDashboard();
            } else {
                throw new Error(data.error || 'Erro');
            }
        } catch (error) {
            console.error('❌ Erro:', error);
            this.showToast('❌ ' + error.message, 'error');
        }
    },

    async excluirTurma(turmaId) {
        const turma = this.turmas.find(t => t.id === turmaId || t._id === turmaId);
        if (!turma) {
            this.showToast('❌ Turma não encontrada', 'error');
            return;
        }

        // 🔥 MODAL DE CONFIRMAÇÃO DUPLA
        const resultado = await this.confirmarExclusaoComTexto(turma);
        if (!resultado) return;

        try {
            this.showToast('🗑️ Excluindo turma...', 'info');

            const response = await fetch(`${this.apiBase}/turmas/${turmaId}`, {
                method: 'DELETE',
                headers: {
                    'Authorization': `Bearer ${localStorage.getItem('auth_token')}`,
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({ confirmacao: resultado })
            });

            const data = await response.json();

            if (data.success) {
                this.showToast('✅ Turma excluída com sucesso!', 'success');
                await this.loadTurmas();
                await this.carregarDadosReais();
            } else {
                throw new Error(data.error || 'Erro ao excluir turma');
            }

        } catch (error) {
            console.error('❌ Erro:', error);
            this.showToast('❌ ' + error.message, 'error');
        }
    },

    // 🔥 NOVO: Modal de confirmação com digitação obrigatória
    async confirmarExclusaoComTexto(turma) {
        const totalAlunos = turma.totalAlunos || 0;
        const totalProvas = turma.totalProvas || 0;

        return new Promise((resolve) => {
            // Cria o modal
            const modalId = 'modal-excluir-turma-' + Date.now();
            const modal = document.createElement('div');
            modal.id = modalId;
            modal.style.cssText = `
                position: fixed; top: 0; left: 0; width: 100%; height: 100%;
                background: rgba(0,0,0,0.7); display: flex; align-items: center;
                justify-content: center; z-index: 999999; padding: 20px;
                box-sizing: border-box; animation: fadeIn 0.2s ease;
            `;

            modal.innerHTML = `
                <div style="
                    background: white; border-radius: 16px; padding: 30px;
                    max-width: 520px; width: 100%; box-shadow: 0 20px 60px rgba(0,0,0,0.3);
                    animation: slideUp 0.3s ease;
                ">
                    <div style="text-align: center; margin-bottom: 20px;">
                        <div style="
                            width: 80px; height: 80px; margin: 0 auto 15px;
                            background: linear-gradient(135deg, #fee2e2, #fecaca);
                            border-radius: 50%; display: flex; align-items: center;
                            justify-content: center; font-size: 40px;
                        ">🗑️</div>
                        <h2 style="margin: 0 0 10px; color: #dc2626; font-size: 22px;">
                            Excluir Turma Permanentemente
                        </h2>
                        <p style="margin: 0; color: #6b7280; font-size: 14px;">
                            Esta ação <strong>não pode ser desfeita</strong>
                        </p>
                    </div>

                    <div style="
                        background: #fef2f2; border: 1px solid #fecaca;
                        border-radius: 10px; padding: 15px; margin-bottom: 20px;
                    ">
                        <p style="margin: 0 0 10px; font-weight: 600; color: #991b1b;">
                            ⚠️ Você está prestes a excluir:
                        </p>
                        <p style="margin: 0 0 8px; color: #7f1d1d;">
                            <strong>Turma:</strong> ${turma.nome} (${turma.codigo})
                        </p>
                        ${totalAlunos > 0 ? `<p style="margin: 0 0 8px; color: #7f1d1d;"><strong>👥 Alunos:</strong> ${totalAlunos} aluno(s) serão desvinculados</p>` : ''}
                        ${totalProvas > 0 ? `<p style="margin: 0 0 8px; color: #7f1d1d;"><strong>📝 Provas:</strong> ${totalProvas} prova(s) serão excluídas</p>` : ''}
                        <p style="margin: 0; color: #7f1d1d;">
                            <strong>📊 Resultados:</strong> Todos os resultados serão removidos
                        </p>
                    </div>

                    <div style="margin-bottom: 20px;">
                        <label style="
                            display: block; margin-bottom: 8px;
                            font-weight: 600; color: #374151; font-size: 14px;
                        ">
                            Para confirmar, digite <span style="color: #dc2626; font-family: monospace;">EXCLUIR TURMA</span>:
                        </label>
                        <input type="text" id="input-confirmacao-exclusao" 
                            placeholder="Digite aqui..."
                            autocomplete="off"
                            style="
                                width: 100%; padding: 12px; border: 2px solid #e5e7eb;
                                border-radius: 8px; font-size: 15px;
                                text-transform: uppercase; font-family: monospace;
                                letter-spacing: 1px; box-sizing: border-box;
                            ">
                        <p id="msg-validacao" style="
                            margin: 8px 0 0; font-size: 13px; color: #6b7280;
                            min-height: 18px;
                        "></p>
                    </div>

                    <div style="display: flex; gap: 10px;">
                        <button id="btn-cancelar-exclusao" style="
                            flex: 1; padding: 14px; background: #f3f4f6;
                            color: #374151; border: none; border-radius: 10px;
                            font-size: 15px; font-weight: 600; cursor: pointer;
                        ">Cancelar</button>
                        <button id="btn-confirmar-exclusao" disabled style="
                            flex: 1; padding: 14px; background: #dc2626;
                            color: white; border: none; border-radius: 10px;
                            font-size: 15px; font-weight: 600; cursor: not-allowed;
                            opacity: 0.5;
                        ">Excluir</button>
                    </div>
                </div>
            `;

            document.body.appendChild(modal);

            // Elementos
            const input = modal.querySelector('#input-confirmacao-exclusao');
            const btnConfirmar = modal.querySelector('#btn-confirmar-exclusao');
            const btnCancelar = modal.querySelector('#btn-cancelar-exclusao');
            const msgValidacao = modal.querySelector('#msg-validacao');

            // Validação em tempo real
            input.addEventListener('input', () => {
                const valor = input.value.trim().toUpperCase();
                const valido = valor === 'EXCLUIR TURMA';

                if (valido) {
                    btnConfirmar.disabled = false;
                    btnConfirmar.style.cursor = 'pointer';
                    btnConfirmar.style.opacity = '1';
                    btnConfirmar.style.background = '#dc2626';
                    msgValidacao.textContent = '✅ Confirmação correta';
                    msgValidacao.style.color = '#16a34a';
                    input.style.borderColor = '#16a34a';
                } else {
                    btnConfirmar.disabled = true;
                    btnConfirmar.style.cursor = 'not-allowed';
                    btnConfirmar.style.opacity = '0.5';
                    msgValidacao.textContent = valor.length > 0 ? '❌ Digite exatamente: EXCLUIR TURMA' : '';
                    msgValidacao.style.color = valor.length > 0 ? '#dc2626' : '#6b7280';
                    input.style.borderColor = valor.length > 0 ? '#dc2626' : '#e5e7eb';
                }
            });

            // Focar no input
            setTimeout(() => input.focus(), 100);

            // Confirmar
            btnConfirmar.addEventListener('click', () => {
                const valor = input.value.trim().toUpperCase();
                if (valor === 'EXCLUIR TURMA') {
                    modal.remove();
                    resolve(valor);
                }
            });

            // Enter no input
            input.addEventListener('keydown', (e) => {
                if (e.key === 'Enter' && !btnConfirmar.disabled) {
                    btnConfirmar.click();
                } else if (e.key === 'Escape') {
                    btnCancelar.click();
                }
            });

            // Cancelar
            btnCancelar.addEventListener('click', () => {
                modal.remove();
                resolve(null);
            });

            // Fechar ao clicar fora
            modal.addEventListener('click', (e) => {
                if (e.target === modal) {
                    modal.remove();
                    resolve(null);
                }
            });
        });
    },

    verDetalhesTurma(turmaId) {
        const turma = this.turmas.find(t => t.id === turmaId || t._id === turmaId);
        if (!turma) { this.showToast('❌ Turma não encontrada', 'error'); return; }

        this.abrirModal(
            '👁️ Detalhes da Turma',
            `<div style="padding:20px;">
                <p><strong>Nome:</strong> ${turma.nome || 'N/A'}</p>
                <p><strong>Disciplina:</strong> ${turma.disciplina || 'N/A'}</p>
                <p><strong>Eixo:</strong> ${this.getEixoLabel(turma.eixo)}</p>
                <p><strong>Código:</strong> ${turma.codigo || 'N/A'}</p>
                <p><strong>Professor:</strong> ${turma.professor?.nome || 'Não atribuído'}</p>
                <p><strong>Alunos:</strong> ${turma.totalAlunos || 0}</p>
                <p><strong>Provas:</strong> ${turma.totalProvas || 0}</p>
                <p><strong>Status:</strong> ${turma.ativa ? 'Ativa' : 'Inativa'}</p>
            </div>`,
            false
        );
    },

    async abrirModalTurma(turmaId = null) {
        console.log('📝 Abrindo modal de turma. ID:', turmaId);

        let turma = null;
        if (turmaId) {
            // Se turmaId for um objeto (chamado por editarTurma), usa direto
            if (typeof turmaId === 'object') {
                turma = turmaId;
            } else {
                try {
                    const token = localStorage.getItem('auth_token');
                    const response = await fetch(`/api/admin/turmas/${turmaId}`, {
                        headers: { 'Authorization': `Bearer ${token}` }
                    });
                    const data = await response.json();
                    if (data.success && data.turma) turma = data.turma;
                    else throw new Error(data.error || 'Turma não encontrada');
                } catch (error) {
                    console.error('❌ Erro ao buscar turma:', error);
                    this.showToast('❌ Erro ao carregar turma', 'error');
                    return;
                }
            }
        }

        let eixosDoBanco = [];
        let professoresDoBanco = [];

        try {
            const token = localStorage.getItem('auth_token');
            const [eixosRes, professoresRes] = await Promise.all([
                fetch('/api/admin/eixos', { headers: { 'Authorization': `Bearer ${token}` } }),
                fetch('/api/admin/usuarios?role=professor&limit=1000&leve=1&status=ativo', { headers: { 'Authorization': `Bearer ${token}` } })
            ]);

            const eixosData = await eixosRes.json();
            const professoresData = await professoresRes.json();

            if (eixosData.success && eixosData.eixos) eixosDoBanco = eixosData.eixos;
            if (professoresData.success && professoresData.usuarios) {
                professoresDoBanco = professoresData.usuarios.sort((a, b) => a.nome.localeCompare(b.nome));
            }
        } catch (error) {
            console.error('❌ Erro ao carregar dados do modal:', error);
        }

        const isEdicao = !!turma;

        const opcoesEixos = eixosDoBanco.length > 0
            ? eixosDoBanco.map(e => {
                const selected = turma?.eixo === e.nome ? 'selected' : '';
                return `<option value="${e.nome}" ${selected}>${e.label || e.nome}</option>`;
            }).join('')
            : '<option value="" disabled>Nenhum eixo cadastrado</option>';

        const opcoesProfessores = professoresDoBanco.length > 0
            ? professoresDoBanco.map(p => {
                const selected = turma?.professor?._id === p._id || turma?.professorId === p._id ? 'selected' : '';
                const email = p.email ? ` - ${p.email}` : '';
                return `<option value="${p._id}" ${selected}>${p.nome}${email}</option>`;
            }).join('')
            : '<option value="" disabled>Nenhum professor cadastrado</option>';

        const nomeAtual = turma?.nome || '';
        const disciplinaAtual = turma?.disciplina || '';
        const codigoAtual = turma?.codigo || '';
        const descricaoAtual = turma?.descricao || '';
        const ativaAtual = turma?.ativa !== false;

        const conteudoHTML = `
            <form id="turmaForm" onsubmit="event.preventDefault();">
                <div style="background:linear-gradient(135deg,#667eea,#764ba2);margin:-20px -20px 20px -20px;
                    padding:25px 30px;border-radius:12px 12px 0 0;color:white;">
                    <div style="display:flex;align-items:center;gap:15px;">
                        <div style="width:50px;height:50px;background:rgba(255,255,255,0.2);
                            border-radius:12px;display:flex;align-items:center;justify-content:center;font-size:24px;">
                            <i class="fas fa-school"></i>
                        </div>
                        <div>
                            <h2 style="margin:0;font-size:1.5rem;font-weight:600;">
                                ${isEdicao ? '✏️ Editar Turma' : '➕ Nova Turma'}
                            </h2>
                            <p style="margin:5px 0 0;opacity:0.9;font-size:0.9rem;">
                                <i class="fas fa-users"></i> Gerencie as informações da turma
                            </p>
                        </div>
                    </div>
                </div>

                <div style="padding:10px 20px 20px;">
                    <div style="background:#f8fafc;border-radius:12px;padding:20px;margin-bottom:20px;
                        border:1px solid #e2e8f0;">
                        <div style="margin-bottom:20px;">
                            <label style="display:flex;align-items:center;gap:8px;font-weight:600;color:#334155;margin-bottom:8px;">
                                <i class="fas fa-tag" style="color:#667eea;"></i> Nome da Turma <span style="color:#ef4444;">*</span>
                            </label>
                            <input type="text" id="turmaNome" value="${nomeAtual}"
                                placeholder="Ex: Turma A - 2024"
                                style="width:100%;padding:12px 16px;border:2px solid #e2e8f0;
                                       border-radius:10px;font-size:14px;" required>
                        </div>

                        <div style="display:grid;grid-template-columns:1fr 1fr;gap:15px;margin-bottom:20px;">
                            <div>
                                <label style="display:flex;align-items:center;gap:8px;font-weight:600;color:#334155;margin-bottom:8px;">
                                    <i class="fas fa-book" style="color:#667eea;"></i> Disciplina <span style="color:#ef4444;">*</span>
                                </label>
                                <input type="text" id="turmaDisciplina" value="${disciplinaAtual}"
                                    placeholder="Ex: Matemática"
                                    style="width:100%;padding:12px 16px;border:2px solid #e2e8f0;
                                           border-radius:10px;font-size:14px;" required>
                            </div>
                            <div>
                                <label style="display:flex;align-items:center;gap:8px;font-weight:600;color:#334155;margin-bottom:8px;">
                                    <i class="fas fa-sitemap" style="color:#667eea;"></i> Eixo <span style="color:#ef4444;">*</span>
                                </label>
                                <select id="turmaEixo"
                                    style="width:100%;padding:12px 16px;border:2px solid #e2e8f0;
                                           border-radius:10px;font-size:14px;background:white;" required>
                                    <option value="">Selecione um eixo...</option>
                                    ${opcoesEixos}
                                </select>
                            </div>
                        </div>

                        <div style="margin-bottom:20px;">
                            <label style="display:flex;align-items:center;gap:8px;font-weight:600;color:#334155;margin-bottom:8px;">
                                <i class="fas fa-hashtag" style="color:#667eea;"></i> Código
                            </label>
                            <input type="text" id="turmaCodigo" value="${codigoAtual}"
                                placeholder="Ex: 101"
                                style="width:100%;padding:12px 16px;border:2px solid #e2e8f0;
                                       border-radius:10px;font-size:14px;">
                        </div>

                        <div style="margin-bottom:20px;">
                            <label style="display:flex;align-items:center;gap:8px;font-weight:600;color:#334155;margin-bottom:8px;">
                                <i class="fas fa-chalkboard-teacher" style="color:#667eea;"></i> Professor
                            </label>
                            <select id="turmaProfessor"
                                style="width:100%;padding:12px 16px;border:2px solid #e2e8f0;
                                       border-radius:10px;font-size:14px;background:white;">
                                <option value="">Selecione um professor...</option>
                                ${opcoesProfessores}
                            </select>
                        </div>

                        <div style="margin-bottom:20px;">
                            <label style="display:flex;align-items:center;gap:8px;font-weight:600;color:#334155;margin-bottom:8px;">
                                <i class="fas fa-align-left" style="color:#667eea;"></i> Descrição
                            </label>
                            <textarea id="turmaDescricao" rows="3"
                                placeholder="Descrição..."
                                style="width:100%;padding:12px 16px;border:2px solid #e2e8f0;
                                       border-radius:10px;font-size:14px;resize:vertical;">${descricaoAtual}</textarea>
                        </div>

                        <div style="background:#f8fafc;border-radius:12px;padding:15px;border:1px solid #e2e8f0;">
                            <div style="display:flex;align-items:center;gap:12px;">
                                <input type="checkbox" id="turmaAtiva" ${ativaAtual ? 'checked' : ''}
                                    style="width:18px;height:18px;cursor:pointer;">
                                <label for="turmaAtiva" style="font-weight:600;cursor:pointer;color:#1e293b;">
                                    Turma Ativa
                                </label>
                            </div>
                        </div>
                    </div>
                </div>
            </form>`;

        const titulo = isEdicao
            ? '<i class="fas fa-edit"></i> Editar Turma'
            : '<i class="fas fa-plus"></i> Nova Turma';

        // 🔥 ABRE COM CALLBACK ISOLADO
        const turmaIdParaSalvar = isEdicao ? (turma._id || turma.id) : null;
        this.abrirModal(titulo, conteudoHTML, true, () => this.salvarTurma(turmaIdParaSalvar));

        setTimeout(() => {
            const btn = document.getElementById('modalSaveBtn');
            if (btn) {
                btn.textContent = isEdicao ? '💾 Salvar Alterações' : '➕ Criar Turma';
            }
            document.getElementById('turmaNome')?.focus();
        }, 50);
    },

    async salvarTurma(turmaId = null) {
        console.log('💾 Salvando turma. ID:', turmaId);

        try {
            const nome = document.getElementById('turmaNome')?.value?.trim();
            const disciplina = document.getElementById('turmaDisciplina')?.value?.trim();
            const eixo = document.getElementById('turmaEixo')?.value;
            const codigo = document.getElementById('turmaCodigo')?.value?.trim();
            const professorId = document.getElementById('turmaProfessor')?.value || null;
            const descricao = document.getElementById('turmaDescricao')?.value?.trim();
            const ativa = document.getElementById('turmaAtiva')?.checked !== false;

            if (!nome) { this.showToast('❌ Nome é obrigatório', 'error'); return; }
            if (!disciplina) { this.showToast('❌ Disciplina é obrigatória', 'error'); return; }
            if (!eixo) { this.showToast('❌ Selecione um eixo', 'error'); return; }

            const dados = { nome, disciplina, eixo, ativa };
            if (codigo) dados.codigo = codigo;
            if (professorId) dados.professorId = professorId;
            if (descricao) dados.descricao = descricao;

            console.log('📤 Dados:', dados);
            this.showToast('💾 Salvando turma...', 'info');

            const token = localStorage.getItem('auth_token');
            const url = turmaId ? `/api/admin/turmas/${turmaId}` : '/api/admin/turmas';
            const method = turmaId ? 'PUT' : 'POST';

            const response = await fetch(url, {
                method,
                headers: {
                    'Authorization': `Bearer ${token}`,
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify(dados)
            });

            const data = await response.json();
            if (!response.ok) throw new Error(data.error || `Erro ${response.status}`);

            if (data.success) {
                this.showToast(turmaId ? '✅ Turma atualizada!' : '✅ Turma criada!', 'success');
                this.fecharModal();
                await this.carregarTurmas();
            } else {
                throw new Error(data.error || 'Erro ao salvar turma');
            }
        } catch (error) {
            console.error('❌ Erro ao salvar turma:', error);
            this.showToast('❌ ' + error.message, 'error');
        }
    },
};