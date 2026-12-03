// ============================================================================
// MÓDULO TURMAS ADMIN
// Arquivo: frontend/js/admin/turmas-admin.js
// ============================================================================

(function () {
    'use strict';
    
    const TurmasAdminModule = {
    
    // ============================================================================
    // ============ TURMAS (VERSÃO UNIFICADA E CORRIGIDA) ============
    // ============================================================================

    // ============================================================================
    // 📥 CARREGAR TURMAS
    // ============================================================================
    async loadTurmas() {
        const contentArea = document.getElementById('contentArea');
        
        try {
            const { search, eixo, professor, status, page, limit } = this.filtros.turmas;
            
            contentArea.innerHTML = `
                <div style="text-align: center; padding: 60px;">
                    <div style="width: 50px; height: 50px; border: 5px solid #f3f3f3; border-top: 5px solid #667eea; border-radius: 50%; margin: 0 auto 20px; animation: spin 1s linear infinite;"></div>
                    <p style="color: #6b7280;">Carregando turmas...</p>
                </div>
                <style>@keyframes spin { 0% { transform: rotate(0deg); } 100% { transform: rotate(360deg); } }</style>
            `;

            const token = localStorage.getItem('auth_token');
            
            // 🔥 BUSCAR TURMAS, PROFESSORES, EIXOS E ALUNOS EM PARALELO
            const [turmasRes, professoresRes, eixosRes, alunosRes] = await Promise.all([
                fetch(`${this.apiBase}/turmas?search=${encodeURIComponent(search || '')}&eixo=${eixo}&limit=1000`, {
                    headers: { 'Authorization': `Bearer ${token}` }
                }),
                fetch(`${this.apiBase}/usuarios?role=professor&limit=1000`, {
                    headers: { 'Authorization': `Bearer ${token}` }
                }),
                fetch('/api/admin/eixos', {
                    headers: { 'Authorization': `Bearer ${token}` }
                }),
                fetch(`${this.apiBase}/usuarios?role=aluno&limit=5000`, {
                    headers: { 'Authorization': `Bearer ${token}` }
                })
            ]);
            
            const turmasData = await turmasRes.json();
            const professoresData = await professoresRes.json();
            const eixosData = await eixosRes.json();
            const alunosData = await alunosRes.json();

            if (!turmasData.success) throw new Error(turmasData.error || 'Erro ao carregar turmas');

            let todasTurmas = turmasData.turmas || [];
            
            // 🔥 CALCULAR TOTAL DE ALUNOS POR TURMA (fallback — o backend já retorna, mas garante)
            const todosAlunos = alunosData.success ? (alunosData.usuarios || []) : [];
            const contagemPorTurma = {};
            const acessibilidadePorTurma = {};
            
            todosAlunos.forEach(aluno => {
                if (aluno.turma && String(aluno.turma).trim() !== '') {
                    const nomeTurma = String(aluno.turma).trim();
                    contagemPorTurma[nomeTurma] = (contagemPorTurma[nomeTurma] || 0) + 1;
                    if (aluno.precisaAcessibilidade === true) {
                        acessibilidadePorTurma[nomeTurma] = (acessibilidadePorTurma[nomeTurma] || 0) + 1;
                    }
                }
            });
            
            // Enriquecer turmas com contagens calculadas
            todasTurmas = todasTurmas.map(turma => {
                const nomeTurma = String(turma.nome || '').trim();
                return {
                    ...turma,
                    totalAlunos: turma.totalAlunos || contagemPorTurma[nomeTurma] || 0,
                    alunosComAcessibilidade: turma.alunosComAcessibilidade || acessibilidadePorTurma[nomeTurma] || 0
                };
            });
            
            this.turmas = todasTurmas;
            
            // 🔥 EIXOS DO BANCO (guardar globalmente para getEixoLabel)
            this.eixos = (eixosData.success && eixosData.eixos) ? eixosData.eixos : [];
            console.log(`✅ ${this.eixos.length} eixos carregados do banco`);
            
            // 🔥 LISTA COMPLETA DE PROFESSORES
            const todosProfessores = (professoresData.success && professoresData.usuarios) 
                ? professoresData.usuarios.map(p => p.nome).sort()
                : [];
            
            // 🔥 CONTAGEM DE TURMAS POR PROFESSOR
            const contagemPorProfessor = {};
            todasTurmas.forEach(t => {
                const prof = t.professor?.nome || 'Sem professor';
                contagemPorProfessor[prof] = (contagemPorProfessor[prof] || 0) + 1;
            });

            // 🔥 APLICAR FILTROS LOCAIS
            let turmasFiltradas = [...todasTurmas];
            
            if (professor && professor !== 'todos') {
                turmasFiltradas = turmasFiltradas.filter(t => t.professor?.nome === professor);
            }
            
            if (status && status !== 'todas') {
                turmasFiltradas = turmasFiltradas.filter(t => 
                    status === 'ativas' ? t.ativa === true : t.ativa === false
                );
            }

            // Estatísticas
            const totalTurmas = turmasFiltradas.length;
            const turmasAtivas = turmasFiltradas.filter(t => t.ativa === true).length;
            const turmasInativas = turmasFiltradas.filter(t => t.ativa === false).length;
            const totalAlunos = turmasFiltradas.reduce((acc, t) => acc + (t.totalAlunos || 0), 0);
            const totalProvas = turmasFiltradas.reduce((acc, t) => acc + (t.totalProvas || 0), 0);
            const alunosComAcessibilidade = turmasFiltradas.reduce((acc, t) => acc + (t.alunosComAcessibilidade || 0), 0);

            // Paginação local
            const inicio = (page - 1) * limit;
            const fim = inicio + limit;
            const turmasPaginadas = turmasFiltradas.slice(inicio, fim);
            const totalPaginas = Math.ceil(turmasFiltradas.length / limit);

            contentArea.innerHTML = this.renderTurmasHTML({
                search, eixo, page, limit,
                totalTurmas, turmasAtivas, turmasInativas, totalAlunos, totalProvas, 
                alunosComAcessibilidade,
                pagination: {
                    page: page,
                    limit: limit,
                    total: turmasFiltradas.length,
                    pages: totalPaginas
                },
                turmas: turmasPaginadas,
                todosProfessores: todosProfessores,
                contagemPorProfessor: contagemPorProfessor,
                eixos: this.eixos
            });

            console.log(`✅ ${turmasFiltradas.length} turmas | ${todosProfessores.length} professores | ${this.eixos.length} eixos`);

        } catch (error) {
            console.error('❌ Erro ao carregar turmas:', error);
            contentArea.innerHTML = this.renderErroPadrao(error.message);
        }
    },

    // ============================================================================
    // 🔧 HELPERS: EIXO LABEL / COLOR (BUSCAM DO BANCO)
    // ============================================================================
    getEixoLabel(eixoNome) {
        if (!eixoNome) return 'Não definido';
        
        // 🔥 Buscar na lista de eixos do banco
        if (this.eixos && this.eixos.length > 0) {
            const eixo = this.eixos.find(e => 
                e.nome === eixoNome || 
                e._id === eixoNome ||
                e.label === eixoNome
            );
            
            if (eixo) {
                const icone = eixo.icone ? `<i class="fas ${eixo.icone}"></i> ` : '';
                return `${icone}${eixo.label || eixo.nome}`;
            }
        }
        
        // Fallback: retornar como está
        return eixoNome;
    },

    getEixoColor(eixoNome) {
        if (!eixoNome) return '#667eea';
        
        // 🔥 Buscar na lista de eixos do banco
        if (this.eixos && this.eixos.length > 0) {
            const eixo = this.eixos.find(e => 
                e.nome === eixoNome || 
                e._id === eixoNome ||
                e.label === eixoNome
            );
            
            if (eixo && eixo.cor) return eixo.cor;
        }
        
        return '#667eea';
    },

    // ============================================================================
    // 🎨 RENDERIZAR HTML DAS TURMAS
    // ============================================================================
    renderTurmasHTML({ search, eixo, totalTurmas, turmasAtivas, turmasInativas, totalAlunos, totalProvas, alunosComAcessibilidade, pagination, turmas, todosProfessores = [], contagemPorProfessor = {}, eixos = [] }) {
        
        // 🔥 USAR A LISTA COMPLETA DE PROFESSORES
        const professores = todosProfessores && todosProfessores.length > 0 
            ? todosProfessores 
            : [...new Set(turmas.map(t => t.professor?.nome).filter(Boolean))].sort();
        
        // 🔥 OPÇÕES DE EIXOS DINÂMICAS (do banco)
        const opcoesEixosFiltro = eixos.length > 0
            ? eixos.map(e => `
                <option value="${e.nome}" ${eixo === e.nome ? 'selected' : ''}>
                    ${e.label || e.nome}
                </option>
            `).join('')
            : '<option value="" disabled>Nenhum eixo cadastrado</option>';
        
        // Filtros ativos
        const filtrosAtivos = [];
        if (search && search.trim()) filtrosAtivos.push({ tipo: 'search', label: 'Busca', valor: search });
        if (this.filtros.turmas.professor && this.filtros.turmas.professor !== 'todos') filtrosAtivos.push({ tipo: 'professor', label: 'Professor', valor: this.filtros.turmas.professor });
        if (eixo && eixo !== 'todos') filtrosAtivos.push({ tipo: 'eixo', label: 'Eixo', valor: eixo });
        if (this.filtros.turmas.status && this.filtros.turmas.status !== 'todas') filtrosAtivos.push({ tipo: 'status', label: 'Status', valor: this.filtros.turmas.status });

        return `
            <style>
                .trm-container { padding: 24px; max-width: 1400px; margin: 0 auto; font-family: 'Inter', -apple-system, sans-serif; }
                .trm-header {
                    background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
                    border-radius: 24px;
                    padding: 32px;
                    margin-bottom: 24px;
                    display: flex;
                    justify-content: space-between;
                    align-items: center;
                    flex-wrap: wrap;
                    gap: 20px;
                    box-shadow: 0 12px 32px rgba(102, 126, 234, 0.35);
                    position: relative;
                    overflow: hidden;
                }
                .trm-header::before {
                    content: '';
                    position: absolute;
                    top: -60px; right: -60px;
                    width: 240px; height: 240px;
                    background: rgba(255,255,255,0.08);
                    border-radius: 50%;
                }
                .trm-header-left { display: flex; align-items: center; gap: 20px; position: relative; z-index: 2; }
                .trm-header-icon {
                    width: 72px; height: 72px;
                    background: rgba(255,255,255,0.18);
                    border-radius: 20px;
                    display: flex; align-items: center; justify-content: center;
                    font-size: 32px; color: white;
                    backdrop-filter: blur(10px);
                    border: 1px solid rgba(255,255,255,0.25);
                }
                .trm-header-text h1 { color: white; font-size: 28px; font-weight: 700; margin: 0 0 4px; }
                .trm-header-text p { color: rgba(255,255,255,0.9); font-size: 14px; margin: 0; }
                .trm-header-actions { display: flex; gap: 10px; position: relative; z-index: 2; }
                .trm-btn-header {
                    padding: 12px 24px;
                    border-radius: 40px;
                    font-size: 14px;
                    font-weight: 600;
                    cursor: pointer;
                    display: flex; align-items: center; gap: 8px;
                    transition: all 0.3s;
                    border: none;
                }
                .trm-btn-header.white { background: white; color: #667eea; box-shadow: 0 4px 12px rgba(0,0,0,0.1); }
                .trm-btn-header.white:hover { transform: translateY(-2px); box-shadow: 0 8px 20px rgba(0,0,0,0.15); }
                .trm-btn-header.transparent {
                    background: rgba(255,255,255,0.15);
                    color: white;
                    border: 1px solid rgba(255,255,255,0.3);
                    padding: 12px;
                }
                .trm-btn-header.transparent:hover { background: rgba(255,255,255,0.25); }
                .trm-stats-grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 20px; margin-bottom: 24px; }
                .trm-stat-card {
                    background: white;
                    border-radius: 18px;
                    padding: 22px;
                    box-shadow: 0 2px 12px rgba(0,0,0,0.05);
                    display: flex;
                    align-items: center;
                    gap: 18px;
                    transition: all 0.3s;
                    border: 1px solid rgba(0,0,0,0.04);
                    cursor: pointer;
                }
                .trm-stat-card:hover { transform: translateY(-4px); box-shadow: 0 12px 24px rgba(0,0,0,0.1); }
                .trm-stat-icon {
                    width: 56px; height: 56px;
                    border-radius: 16px;
                    display: flex; align-items: center; justify-content: center;
                    font-size: 22px; color: white;
                    flex-shrink: 0;
                }
                .trm-stat-icon.purple { background: linear-gradient(135deg, #667eea, #764ba2); }
                .trm-stat-icon.green { background: linear-gradient(135deg, #10b981, #059669); }
                .trm-stat-icon.orange { background: linear-gradient(135deg, #f59e0b, #d97706); }
                .trm-stat-icon.blue { background: linear-gradient(135deg, #3b82f6, #2563eb); }
                .trm-stat-content { flex: 1; min-width: 0; }
                .trm-stat-label { display: block; font-size: 12px; color: #6b7280; margin-bottom: 4px; font-weight: 500; }
                .trm-stat-value { display: block; font-size: 28px; font-weight: 700; color: #111827; line-height: 1.1; }
                .trm-stat-detail { font-size: 11px; color: #9ca3af; margin-top: 4px; display: block; }
                .trm-filters-wrapper {
                    background: white;
                    border-radius: 24px;
                    padding: 28px;
                    margin-bottom: 24px;
                    box-shadow: 0 2px 16px rgba(0,0,0,0.06);
                    border: 1px solid rgba(0,0,0,0.04);
                }
                .trm-filters-header {
                    display: flex;
                    justify-content: space-between;
                    align-items: center;
                    margin-bottom: 24px;
                    padding-bottom: 20px;
                    border-bottom: 2px solid #f3f4f6;
                    flex-wrap: wrap;
                    gap: 15px;
                }
                .trm-filters-title { display: flex; align-items: center; gap: 14px; }
                .trm-filters-title-icon {
                    width: 48px; height: 48px;
                    background: linear-gradient(135deg, #667eea, #764ba2);
                    border-radius: 14px;
                    display: flex; align-items: center; justify-content: center;
                    color: white; font-size: 20px;
                    box-shadow: 0 4px 12px rgba(102,126,234,0.3);
                }
                .trm-filters-title h3 { margin: 0; font-size: 18px; color: #111827; font-weight: 700; }
                .trm-filters-title p { margin: 2px 0 0; font-size: 13px; color: #6b7280; }
                .trm-btn-clear-all {
                    padding: 10px 20px;
                    background: #f3f4f6;
                    border: none;
                    border-radius: 12px;
                    font-size: 13px;
                    font-weight: 600;
                    color: #4b5563;
                    cursor: pointer;
                    display: flex; align-items: center; gap: 8px;
                    transition: all 0.3s;
                }
                .trm-btn-clear-all:hover { background: #fee2e2; color: #dc2626; transform: translateY(-2px); }
                .trm-filters-grid { display: grid; grid-template-columns: 2fr 1.5fr 1fr 1.2fr; gap: 18px; margin-bottom: 20px; }
                .trm-filter-card {
                    background: #f9fafb;
                    border-radius: 16px;
                    padding: 16px;
                    border: 2px solid #f3f4f6;
                    transition: all 0.3s;
                }
                .trm-filter-card:focus-within { border-color: #667eea; box-shadow: 0 4px 16px rgba(102,126,234,0.12); background: white; }
                .trm-filter-label {
                    display: flex;
                    align-items: center;
                    gap: 8px;
                    font-size: 12px;
                    font-weight: 700;
                    color: #4b5563;
                    text-transform: uppercase;
                    letter-spacing: 0.5px;
                    margin-bottom: 10px;
                }
                .trm-filter-label i { color: #667eea; font-size: 13px; }
                .trm-filter-count {
                    margin-left: auto;
                    background: #667eea;
                    color: white;
                    padding: 2px 8px;
                    border-radius: 20px;
                    font-size: 10px;
                    font-weight: 700;
                }
                .trm-input-wrapper { position: relative; }
                .trm-input-wrapper input {
                    width: 100%;
                    padding: 12px 40px 12px 42px;
                    border: 2px solid #e5e7eb;
                    border-radius: 10px;
                    font-size: 14px;
                    background: white;
                    transition: all 0.3s;
                    font-family: inherit;
                    color: #111827;
                    box-sizing: border-box;
                }
                .trm-input-wrapper input:focus { outline: none; border-color: #667eea; box-shadow: 0 0 0 4px rgba(102,126,234,0.1); }
                .trm-input-icon {
                    position: absolute;
                    left: 14px; top: 50%;
                    transform: translateY(-50%);
                    color: #9ca3af;
                    font-size: 14px;
                    pointer-events: none;
                }
                .trm-input-clear {
                    position: absolute;
                    right: 10px; top: 50%;
                    transform: translateY(-50%);
                    background: #f3f4f6;
                    border: none;
                    color: #6b7280;
                    cursor: pointer;
                    width: 26px; height: 26px;
                    border-radius: 50%;
                    display: flex; align-items: center; justify-content: center;
                    transition: all 0.2s;
                }
                .trm-input-clear:hover { background: #fee2e2; color: #dc2626; }
                .trm-select-wrapper { position: relative; }
                .trm-select-wrapper select {
                    width: 100%;
                    padding: 12px 40px 12px 42px;
                    border: 2px solid #e5e7eb;
                    border-radius: 10px;
                    font-size: 14px;
                    background: white;
                    cursor: pointer;
                    appearance: none;
                    font-family: inherit;
                    transition: all 0.3s;
                    color: #111827;
                    box-sizing: border-box;
                }
                .trm-select-wrapper select:focus { outline: none; border-color: #667eea; box-shadow: 0 0 0 4px rgba(102,126,234,0.1); }
                .trm-select-icon {
                    position: absolute;
                    left: 14px; top: 50%;
                    transform: translateY(-50%);
                    color: #9ca3af;
                    font-size: 14px;
                    pointer-events: none;
                }
                .trm-select-arrow {
                    position: absolute;
                    right: 14px; top: 50%;
                    transform: translateY(-50%);
                    color: #9ca3af;
                    font-size: 12px;
                    pointer-events: none;
                }
                .trm-status-buttons {
                    display: flex;
                    gap: 4px;
                    background: white;
                    padding: 4px;
                    border-radius: 10px;
                    border: 2px solid #e5e7eb;
                }
                .trm-status-btn {
                    flex: 1;
                    padding: 9px 8px;
                    border: none;
                    background: transparent;
                    border-radius: 8px;
                    font-size: 12px;
                    font-weight: 600;
                    color: #6b7280;
                    cursor: pointer;
                    transition: all 0.2s;
                    display: flex; align-items: center; justify-content: center;
                    gap: 5px;
                    white-space: nowrap;
                }
                .trm-status-btn:hover { background: #f3f4f6; color: #111827; }
                .trm-status-btn.active { background: linear-gradient(135deg, #667eea, #764ba2); color: white; box-shadow: 0 2px 8px rgba(102,126,234,0.3); }
                .trm-status-btn.success.active { background: linear-gradient(135deg, #10b981, #059669); }
                .trm-status-btn.warning.active { background: linear-gradient(135deg, #f59e0b, #d97706); }
                .trm-results-bar {
                    display: flex;
                    justify-content: space-between;
                    align-items: center;
                    padding-top: 18px;
                    border-top: 2px solid #f3f4f6;
                    flex-wrap: wrap;
                    gap: 12px;
                }
                .trm-results-info { display: flex; align-items: center; gap: 10px; font-size: 14px; color: #4b5563; }
                .trm-results-info i { color: #667eea; font-size: 16px; }
                .trm-results-info strong { color: #111827; font-weight: 700; font-size: 15px; }
                .trm-results-total { color: #9ca3af; font-size: 13px; }
                .trm-btn-export {
                    padding: 10px 20px;
                    background: linear-gradient(135deg, #10b981, #059669);
                    color: white;
                    border: none;
                    border-radius: 10px;
                    font-size: 13px;
                    font-weight: 600;
                    cursor: pointer;
                    display: flex; align-items: center; gap: 8px;
                    transition: all 0.3s;
                    box-shadow: 0 4px 12px rgba(16,185,129,0.3);
                }
                .trm-btn-export:hover { transform: translateY(-2px); box-shadow: 0 8px 20px rgba(16,185,129,0.4); }
                .trm-cards-grid {
                    display: grid;
                    grid-template-columns: repeat(auto-fill, minmax(350px, 1fr));
                    gap: 20px;
                    margin-bottom: 24px;
                }
                .trm-empty-state {
                    grid-column: 1 / -1;
                    text-align: center;
                    padding: 80px 40px;
                    background: white;
                    border-radius: 20px;
                    border: 2px dashed #e5e7eb;
                }
                .trm-empty-state i { font-size: 64px; color: #d1d5db; margin-bottom: 20px; }
                .trm-empty-state h3 { color: #374151; margin-bottom: 10px; font-size: 20px; }
                .trm-empty-state p { color: #6b7280; margin-bottom: 25px; }
                .trm-btn-create {
                    padding: 14px 32px;
                    background: linear-gradient(135deg, #667eea, #764ba2);
                    color: white;
                    border: none;
                    border-radius: 40px;
                    font-weight: 600;
                    font-size: 14px;
                    cursor: pointer;
                    display: inline-flex;
                    align-items: center;
                    gap: 10px;
                    transition: all 0.3s;
                    box-shadow: 0 8px 20px rgba(102,126,234,0.35);
                }
                .trm-btn-create:hover { transform: translateY(-2px); box-shadow: 0 12px 28px rgba(102,126,234,0.45); }
                .trm-pagination {
                    display: flex;
                    justify-content: space-between;
                    align-items: center;
                    padding: 20px 24px;
                    background: white;
                    border-radius: 16px;
                    box-shadow: 0 2px 12px rgba(0,0,0,0.05);
                    flex-wrap: wrap;
                    gap: 15px;
                }
                .trm-pagination-info { font-size: 13px; color: #6b7280; }
                .trm-pagination-controls { display: flex; gap: 8px; }
                .trm-page-btn {
                    min-width: 40px; height: 40px;
                    border: 1px solid #e5e7eb;
                    background: white;
                    border-radius: 10px;
                    cursor: pointer;
                    display: flex; align-items: center; justify-content: center;
                    color: #4b5563;
                    font-size: 13px;
                    font-weight: 500;
                    transition: all 0.2s;
                }
                .trm-page-btn:hover:not(:disabled) { background: #f3f4f6; border-color: #667eea; color: #667eea; }
                .trm-page-btn.active { background: #667eea; border-color: #667eea; color: white; }
                .trm-page-btn:disabled { opacity: 0.4; cursor: not-allowed; }
                @media (max-width: 1200px) {
                    .trm-filters-grid { grid-template-columns: 1fr 1fr; }
                    .trm-stats-grid { grid-template-columns: repeat(2, 1fr); }
                }
                @media (max-width: 768px) {
                    .trm-header { flex-direction: column; align-items: flex-start; padding: 24px; }
                    .trm-header-actions { width: 100%; }
                    .trm-btn-header { flex: 1; justify-content: center; }
                    .trm-stats-grid { grid-template-columns: 1fr; }
                    .trm-filters-grid { grid-template-columns: 1fr; }
                    .trm-filters-header { flex-direction: column; align-items: flex-start; }
                    .trm-btn-clear-all { width: 100%; justify-content: center; }
                    .trm-cards-grid { grid-template-columns: 1fr; }
                    .trm-results-bar { flex-direction: column; align-items: stretch; }
                    .trm-btn-export { width: 100%; justify-content: center; }
                    .trm-pagination { flex-direction: column; align-items: stretch; }
                    .trm-pagination-controls { justify-content: center; }
                }
            </style>

            <div class="trm-container turmas-container">
                <!-- HEADER -->
                <div class="trm-header">
                    <div class="trm-header-left">
                        <div class="trm-header-icon">
                            <i class="fas fa-school"></i>
                        </div>
                        <div class="trm-header-text">
                            <h1>Gerenciar Turmas</h1>
                            <p>Visualize e gerencie todas as turmas do sistema</p>
                        </div>
                    </div>
                    <div class="trm-header-actions">
                        <button class="trm-btn-header transparent" onclick="admin.atualizarTurmas()" title="Atualizar">
                            <i class="fas fa-sync-alt"></i>
                        </button>
                        <button class="trm-btn-header white" onclick="admin.abrirModalTurma()">
                            <i class="fas fa-plus-circle"></i>
                            <span>Nova Turma</span>
                        </button>
                    </div>
                </div>

                <!-- STATS -->
                <div class="trm-stats-grid">
                    <div class="trm-stat-card" onclick="admin.filtrarPorStatus('todas')">
                        <div class="trm-stat-icon purple"><i class="fas fa-school"></i></div>
                        <div class="trm-stat-content">
                            <span class="trm-stat-label">Total de Turmas</span>
                            <span class="trm-stat-value">${totalTurmas}</span>
                            <span class="trm-stat-detail">${turmasAtivas} ativas • ${turmasInativas} inativas</span>
                        </div>
                    </div>
                    <div class="trm-stat-card" onclick="admin.filtrarPorStatus('ativas')">
                        <div class="trm-stat-icon green"><i class="fas fa-check-circle"></i></div>
                        <div class="trm-stat-content">
                            <span class="trm-stat-label">Turmas Ativas</span>
                            <span class="trm-stat-value">${turmasAtivas}</span>
                            <span class="trm-stat-detail">Clique para filtrar</span>
                        </div>
                    </div>
                    <div class="trm-stat-card" onclick="admin.filtrarPorStatus('inativas')">
                        <div class="trm-stat-icon orange"><i class="fas fa-pause-circle"></i></div>
                        <div class="trm-stat-content">
                            <span class="trm-stat-label">Turmas Inativas</span>
                            <span class="trm-stat-value">${turmasInativas}</span>
                            <span class="trm-stat-detail">Clique para filtrar</span>
                        </div>
                    </div>
                    <div class="trm-stat-card" onclick="admin.filtrarPorAcessibilidade()">
                        <div class="trm-stat-icon blue"><i class="fas fa-wheelchair"></i></div>
                        <div class="trm-stat-content">
                            <span class="trm-stat-label">Acessibilidade</span>
                            <span class="trm-stat-value">${alunosComAcessibilidade}</span>
                            <span class="trm-stat-detail">alunos com necessidades</span>
                        </div>
                    </div>
                </div>

                <!-- FILTROS -->
                <div class="trm-filters-wrapper">
                    <div class="trm-filters-header">
                        <div class="trm-filters-title">
                            <div class="trm-filters-title-icon">
                                <i class="fas fa-sliders-h"></i>
                            </div>
                            <div>
                                <h3>Filtros de Busca</h3>
                                <p>Refine sua busca por professor, eixo ou status</p>
                            </div>
                        </div>
                        <button class="trm-btn-clear-all" onclick="admin.limparFiltrosTurmas()">
                            <i class="fas fa-eraser"></i>
                            <span>Limpar Tudo</span>
                        </button>
                    </div>

                    <div class="trm-filters-grid">
                        <!-- BUSCA -->
                        <div class="trm-filter-card">
                            <div class="trm-filter-label">
                                <i class="fas fa-search"></i>
                                <span>Busca Rápida</span>
                            </div>
                            <div class="trm-input-wrapper">
                                <i class="fas fa-search trm-input-icon"></i>
                                <input type="text" 
                                    id="searchTurmas" 
                                    placeholder="Nome, código, disciplina..." 
                                    value="${search || ''}"
                                    oninput="admin.filtrarTurmasDebounce(this.value)"
                                    autocomplete="off">
                                ${search ? `
                                    <button class="trm-input-clear" onclick="admin.limparBuscaTurmas()">
                                        <i class="fas fa-times"></i>
                                    </button>
                                ` : ''}
                            </div>
                        </div>

                        <!-- PROFESSOR -->
                        <div class="trm-filter-card">
                            <div class="trm-filter-label">
                                <i class="fas fa-chalkboard-teacher"></i>
                                <span>Professor</span>
                                ${professores.length > 0 ? `<span class="trm-filter-count">${professores.length}</span>` : ''}
                            </div>
                            <div class="trm-select-wrapper">
                                <i class="fas fa-user-tie trm-select-icon"></i>
                                <select id="filterProfessor" onchange="admin.filtrarPorProfessor()">
                                    <option value="todos">Todos os professores</option>
                                    ${professores.map(p => {
                                        const count = contagemPorProfessor[p] || 0;
                                        const selected = this.filtros.turmas.professor === p ? 'selected' : '';
                                        const countText = count > 0 ? ` (${count} ${count === 1 ? 'turma' : 'turmas'})` : '';
                                        return `<option value="${p}" ${selected}>${p}${countText}</option>`;
                                    }).join('')}
                                </select>
                                <i class="fas fa-chevron-down trm-select-arrow"></i>
                            </div>
                        </div>

                        <!-- EIXO (DO BANCO) -->
                        <div class="trm-filter-card">
                            <div class="trm-filter-label">
                                <i class="fas fa-sitemap"></i>
                                <span>Eixo</span>
                                ${eixos.length > 0 ? `<span class="trm-filter-count">${eixos.length}</span>` : ''}
                            </div>
                            <div class="trm-select-wrapper">
                                <i class="fas fa-book trm-select-icon"></i>
                                <select id="filterEixo" onchange="admin.filtrarTurmas()">
                                    <option value="todos">Todos os eixos</option>
                                    ${opcoesEixosFiltro}
                                </select>
                                <i class="fas fa-chevron-down trm-select-arrow"></i>
                            </div>
                        </div>

                        <!-- STATUS -->
                        <div class="trm-filter-card">
                            <div class="trm-filter-label">
                                <i class="fas fa-circle"></i>
                                <span>Status</span>
                            </div>
                            <div class="trm-status-buttons">
                                <button class="trm-status-btn ${!this.filtros.turmas.status || this.filtros.turmas.status === 'todas' ? 'active' : ''}" 
                                    onclick="admin.filtrarPorStatus('todas')">
                                    <i class="fas fa-list"></i> Todas
                                </button>
                                <button class="trm-status-btn success ${this.filtros.turmas.status === 'ativas' ? 'active' : ''}" 
                                    onclick="admin.filtrarPorStatus('ativas')">
                                    <i class="fas fa-check"></i> Ativas
                                </button>
                                <button class="trm-status-btn warning ${this.filtros.turmas.status === 'inativas' ? 'active' : ''}" 
                                    onclick="admin.filtrarPorStatus('inativas')">
                                    <i class="fas fa-pause"></i> Inativas
                                </button>
                            </div>
                        </div>
                    </div>

                    <!-- RESULTADOS -->
                    <div class="trm-results-bar">
                        <div class="trm-results-info">
                            <i class="fas fa-info-circle"></i>
                            <span>Mostrando <strong>${turmas.length}</strong> ${turmas.length === 1 ? 'turma' : 'turmas'}</span>
                            ${pagination && pagination.total ? `<span class="trm-results-total">de <strong>${pagination.total}</strong> no total</span>` : ''}
                        </div>
                        <button class="trm-btn-export" onclick="admin.exportarTurmasCSV()">
                            <i class="fas fa-download"></i>
                            <span>Exportar CSV</span>
                        </button>
                    </div>
                </div>

                <!-- CARDS DE TURMAS -->
                <div class="trm-cards-grid" id="turmasCardsGrid">
                    ${this.gerarCardsTurmasProfissional(turmas)}
                </div>

                <!-- PAGINAÇÃO -->
                ${pagination && pagination.pages > 1 ? `
                    <div class="trm-pagination">
                        <div class="trm-pagination-info">
                            Página ${pagination.page} de ${pagination.pages} • ${pagination.total} turmas no total
                        </div>
                        <div class="trm-pagination-controls">
                            <button class="trm-page-btn" ${pagination.page === 1 ? 'disabled' : ''} 
                                onclick="admin.mudarPagina('turmas', ${pagination.page - 1})">
                                <i class="fas fa-chevron-left"></i>
                            </button>
                            ${Array.from({ length: Math.min(5, pagination.pages) }, (_, i) => {
                                let pageNum;
                                if (pagination.pages <= 5) pageNum = i + 1;
                                else if (pagination.page <= 3) pageNum = i + 1;
                                else if (pagination.page >= pagination.pages - 2) pageNum = pagination.pages - 4 + i;
                                else pageNum = pagination.page - 2 + i;
                                return `
                                    <button class="trm-page-btn ${pageNum === pagination.page ? 'active' : ''}" 
                                        onclick="admin.mudarPagina('turmas', ${pageNum})">
                                        ${pageNum}
                                    </button>
                                `;
                            }).join('')}
                            <button class="trm-page-btn" ${pagination.page === pagination.pages ? 'disabled' : ''} 
                                onclick="admin.mudarPagina('turmas', ${pagination.page + 1})">
                                <i class="fas fa-chevron-right"></i>
                            </button>
                        </div>
                    </div>
                ` : ''}
            </div>
        `;
    },

    // ============================================================================
    // 🎴 GERAR CARDS DAS TURMAS
    // ============================================================================
    gerarCardsTurmasProfissional(turmas) {
        if (!turmas || turmas.length === 0) {
            return `
                <div class="trm-empty-state">
                    <i class="fas fa-school"></i>
                    <h3>Nenhuma turma encontrada</h3>
                    <p>Não há turmas cadastradas com os filtros selecionados.</p>
                    <button class="trm-btn-create" onclick="admin.abrirModalTurma()">
                        <i class="fas fa-plus-circle"></i>
                        Criar Nova Turma
                    </button>
                </div>
            `;
        }

        return turmas.map(turma => {
            // 🔥 COR DO EIXO VEM DO BANCO
            const eixoColor = this.getEixoColor(turma.eixo);
            const percentualAlunos = turma.capacidadeMaxima ? 
                Math.min(100, Math.round((turma.totalAlunos || 0) / turma.capacidadeMaxima * 100)) : 
                (turma.totalAlunos || 0) > 0 ? Math.min(100, Math.round((turma.totalAlunos || 0) / 40 * 100)) : 0;
            
            const professor = turma.professor || {};
            const professorNome = professor.nome || 'Não atribuído';
            const professorEmail = professor.email || '';
            const professorIniciais = professorNome.split(' ').map(n => n[0]).join('').substring(0,2).toUpperCase();
            
            const dataCriacao = turma.dataCriacao || turma.createdAt ? 
                new Date(turma.dataCriacao || turma.createdAt).toLocaleDateString('pt-BR') : 'N/A';
            
            return `
                <div class="trm-turma-card" data-turma-id="${turma.id || turma._id}" data-status="${turma.ativa ? 'ativa' : 'inativa'}">
                    <div style="background: linear-gradient(135deg, ${eixoColor}, ${eixoColor}dd); padding: 20px; color: white; position: relative; overflow: hidden;">
                        <div style="position: absolute; top: -30px; right: -30px; width: 100px; height: 100px; background: rgba(255,255,255,0.1); border-radius: 50%;"></div>
                        <div style="position: relative; z-index: 2; display: flex; justify-content: space-between; align-items: flex-start;">
                            <h3 style="margin: 0; font-size: 18px; font-weight: 700; flex: 1;">${turma.nome}</h3>
                            <span style="padding: 4px 12px; border-radius: 30px; font-size: 11px; font-weight: 600; background: rgba(255,255,255,0.2); backdrop-filter: blur(5px); display: inline-flex; align-items: center; gap: 5px;">
                                <i class="fas fa-circle" style="font-size: 8px; color: ${turma.ativa ? '#10b981' : '#ef4444'};"></i>
                                ${turma.ativa ? 'Ativa' : 'Inativa'}
                            </span>
                        </div>
                        <span style="display: inline-block; margin-top: 10px; padding: 4px 12px; background: rgba(0,0,0,0.15); border-radius: 30px; font-size: 11px; font-family: monospace;">
                            <i class="fas fa-hashtag"></i> ${turma.codigo || 'SEM CÓDIGO'}
                        </span>
                    </div>
                    
                    <div style="padding: 20px;">
                        <div style="display: flex; align-items: center; gap: 10px; margin-bottom: 12px; color: #4b5563; font-size: 14px;">
                            <i class="fas fa-book" style="width: 20px; color: #667eea;"></i>
                            <span><strong>Disciplina:</strong> ${turma.disciplina || 'Não definida'}</span>
                        </div>
                        
                        <div style="display: flex; align-items: center; gap: 10px; margin-bottom: 12px; color: #4b5563; font-size: 14px;">
                            <i class="fas fa-sitemap" style="width: 20px; color: #667eea;"></i>
                            <span><strong>Eixo:</strong> ${this.getEixoLabel(turma.eixo)}</span>
                        </div>
                        
                        <div style="display: flex; align-items: center; gap: 10px; padding: 10px; background: #f9fafb; border-radius: 10px; margin: 15px 0;">
                            <div style="width: 36px; height: 36px; background: linear-gradient(135deg, #667eea, #764ba2); border-radius: 50%; display: flex; align-items: center; justify-content: center; color: white; font-weight: 600; font-size: 14px; flex-shrink: 0;">
                                ${professorIniciais || '?'}
                            </div>
                            <div style="flex: 1; min-width: 0;">
                                <div style="font-weight: 600; color: #1f2937; font-size: 14px;">
                                    <i class="fas fa-chalkboard-teacher"></i> ${professorNome}
                                </div>
                                ${professorEmail ? `<div style="font-size: 11px; color: #6b7280; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;">${professorEmail}</div>` : ''}
                            </div>
                        </div>
                        
                        <div style="display: grid; grid-template-columns: repeat(3, 1fr); gap: 10px; margin: 15px 0;">
                            <div style="text-align: center; padding: 8px; background: #f9fafb; border-radius: 10px;">
                                <span style="display: block; font-size: 18px; font-weight: 700; color: #1f2937;">${turma.totalAlunos || 0}</span>
                                <span style="font-size: 10px; color: #6b7280;">Alunos</span>
                            </div>
                            <div style="text-align: center; padding: 8px; background: #f9fafb; border-radius: 10px;">
                                <span style="display: block; font-size: 18px; font-weight: 700; color: #1f2937;">${turma.totalProvas || 0}</span>
                                <span style="font-size: 10px; color: #6b7280;">Provas</span>
                            </div>
                            <div style="text-align: center; padding: 8px; background: #f9fafb; border-radius: 10px;">
                                <span style="display: block; font-size: 18px; font-weight: 700; color: #1f2937;">${turma.alunosComAcessibilidade || 0}</span>
                                <span style="font-size: 10px; color: #6b7280;">Acessib.</span>
                            </div>
                        </div>
                        
                        <div style="margin: 15px 0;">
                            <div style="display: flex; justify-content: space-between; font-size: 11px; color: #6b7280; margin-bottom: 5px;">
                                <span>Ocupação</span>
                                <span>${percentualAlunos}%</span>
                            </div>
                            <div style="height: 6px; background: #e5e7eb; border-radius: 3px; overflow: hidden;">
                                <div style="height: 100%; background: linear-gradient(90deg, #667eea, #764ba2); border-radius: 3px; width: ${percentualAlunos}%;"></div>
                            </div>
                        </div>
                        
                        <div style="display: flex; align-items: center; gap: 10px; color: #4b5563; font-size: 14px;">
                            <i class="fas fa-calendar-alt" style="width: 20px; color: #667eea;"></i>
                            <span><strong>Criada em:</strong> ${dataCriacao}</span>
                        </div>
                    </div>
                    
                    <!-- BOTÕES DE AÇÃO -->
                    <div style="display: flex; border-top: 1px solid #e5e7eb;">
                        <button onclick="admin.verTurma('${turma.id || turma._id}')" style="flex: 1; padding: 12px; background: none; border: none; cursor: pointer; display: flex; align-items: center; justify-content: center; font-size: 12px; color: #6b7280;" title="Ver detalhes">
                            <i class="fas fa-eye"></i>
                        </button>
                        <button onclick="admin.editarTurma('${turma.id || turma._id}')" style="flex: 1; padding: 12px; background: none; border: none; cursor: pointer; display: flex; align-items: center; justify-content: center; font-size: 12px; color: #6b7280;" title="Editar">
                            <i class="fas fa-edit"></i>
                        </button>
                        <button onclick="admin.gerenciarAlunosTurma('${turma.id || turma._id}')" style="flex: 1; padding: 12px; background: none; border: none; cursor: pointer; display: flex; align-items: center; justify-content: center; font-size: 12px; color: #667eea;" title="Gerenciar alunos">
                            <i class="fas fa-users"></i>
                        </button>
                        <button onclick="admin.excluirTurma('${turma.id || turma._id}')" style="flex: 1; padding: 12px; background: none; border: none; cursor: pointer; display: flex; align-items: center; justify-content: center; font-size: 12px; color: #6b7280;" title="Excluir">
                            <i class="fas fa-trash"></i>
                        </button>
                    </div>
                </div>
            `;
        }).join('');
    },

    // ============================================================================
    // 👥 GERENCIAR ALUNOS DA TURMA
    // ============================================================================
    async gerenciarAlunosTurma(turmaId) {
        console.log('👥 Gerenciando alunos da turma:', turmaId);

        const turma = this.turmas.find(t => (t.id === turmaId || t._id === turmaId));
        if (!turma) {
            this.showToast('❌ Turma não encontrada', 'error');
            return;
        }

        try {
            this.showToast('🔄 Carregando alunos...', 'info');

            const token = localStorage.getItem('auth_token');

            const response = await fetch(`${this.apiBase}/usuarios?role=aluno&limit=2000`, {
                headers: { 'Authorization': `Bearer ${token}` }
            });

            const data = await response.json();

            if (!data.success) {
                throw new Error(data.error || 'Erro ao carregar alunos');
            }

            const todosAlunos = data.usuarios || [];

            const alunosMatriculados = todosAlunos.filter(a => a.turma === turma.nome);
            const alunosDisponiveis = todosAlunos.filter(a => a.turma !== turma.nome);

            this._todosAlunosVerTurma = todosAlunos;
            this._turmaAtualVerAlunos = turma;

            this.mostrarModalGerenciarAlunos(turma, alunosMatriculados, alunosDisponiveis);
            this.showToast('✅ Alunos carregados!', 'success', 1500);

        } catch (error) {
            console.error('❌ Erro:', error);
            this.showToast('❌ ' + error.message, 'error');
        }
    },

    mostrarModalGerenciarAlunos(turma, alunosMatriculados, alunosDisponiveis) {
        const modalBody = document.getElementById('modalBody');
        const modalTitle = document.getElementById('modalTitle');
        const modalSaveBtn = document.getElementById('modalSaveBtn');
        
        modalTitle.innerHTML = `<i class="fas fa-users"></i> Alunos - ${turma.nome}`;
        
        modalBody.innerHTML = `
            <div style="padding: 0; max-height: 80vh; overflow-y: auto;">
                <!-- HEADER -->
                <div style="background: linear-gradient(135deg, #667eea, #764ba2); padding: 20px; color: white; position: sticky; top: 0; z-index: 10;">
                    <div style="display: flex; justify-content: space-between; align-items: center;">
                        <div>
                            <h3 style="margin: 0; font-size: 1.2rem;">${turma.nome}</h3>
                            <p style="margin: 5px 0 0; opacity: 0.9;">${turma.disciplina || ''}</p>
                        </div>
                        <div style="text-align: right;">
                            <span style="background: rgba(255,255,255,0.2); padding: 4px 12px; border-radius: 30px; font-size: 0.85rem;">
                                <i class="fas fa-users"></i> ${alunosMatriculados.length} matriculados
                            </span>
                            <div style="margin-top: 5px;">
                                <span style="background: ${turma.ativa ? '#10b981' : '#ef4444'}; color: white; padding: 2px 8px; border-radius: 20px; font-size: 0.7rem;">
                                    ${turma.ativa ? 'Ativa' : 'Inativa'}
                                </span>
                            </div>
                        </div>
                    </div>
                </div>
                
                <!-- TABS -->
                <div style="display: flex; gap: 10px; padding: 15px 15px 0; border-bottom: 2px solid #e2e8f0;">
                    <button class="tab-aluno active" onclick="admin.mudarTabAluno('matriculados')" id="tab-matriculados" 
                        style="padding: 8px 16px; background: none; border: none; border-bottom: 3px solid #667eea; font-weight: 600; color: #667eea; cursor: pointer;">
                        <i class="fas fa-check-circle"></i> Matriculados <span style="background: #667eea; color: white; padding: 2px 6px; border-radius: 20px; margin-left: 5px; font-size: 11px;">${alunosMatriculados.length}</span>
                    </button>
                    <button class="tab-aluno" onclick="admin.mudarTabAluno('disponiveis')" id="tab-disponiveis" 
                        style="padding: 8px 16px; background: none; border: none; border-bottom: 3px solid transparent; font-weight: 600; color: #6c757d; cursor: pointer;">
                        <i class="fas fa-user-plus"></i> Disponíveis <span style="background: #e2e8f0; color: #4b5563; padding: 2px 6px; border-radius: 20px; margin-left: 5px; font-size: 11px;">${alunosDisponiveis.length}</span>
                    </button>
                </div>
                
                <!-- CONTEÚDO -->
                <div id="conteudo-matriculados" class="tab-conteudo-aluno" style="display: block; padding: 15px;">
                    ${this.gerarListaAlunosMatriculados(alunosMatriculados, turma.nome)}
                </div>
                
                <div id="conteudo-disponiveis" class="tab-conteudo-aluno" style="display: none; padding: 15px;">
                    ${this.gerarListaAlunosDisponiveisComFiltro(alunosDisponiveis, turma.nome)}
                </div>
            </div>
        `;
        
        modalSaveBtn.style.display = 'none';
        
        this.turmaAtual = turma;
        this.alunosMatriculados = alunosMatriculados;
        this.alunosDisponiveis = alunosDisponiveis;
        
        this.openModal();
    },

    mudarTabAluno(tab) {
        document.querySelectorAll('.tab-aluno').forEach(btn => {
            btn.classList.remove('active');
            btn.style.borderBottomColor = 'transparent';
            btn.style.color = '#6c757d';
        });
        
        if (tab === 'matriculados') {
            document.getElementById('tab-matriculados').classList.add('active');
            document.getElementById('tab-matriculados').style.borderBottomColor = '#667eea';
            document.getElementById('tab-matriculados').style.color = '#667eea';
            document.getElementById('conteudo-matriculados').style.display = 'block';
            document.getElementById('conteudo-disponiveis').style.display = 'none';
        } else {
            document.getElementById('tab-disponiveis').classList.add('active');
            document.getElementById('tab-disponiveis').style.borderBottomColor = '#667eea';
            document.getElementById('tab-disponiveis').style.color = '#667eea';
            document.getElementById('conteudo-matriculados').style.display = 'none';
            document.getElementById('conteudo-disponiveis').style.display = 'block';
        }
    },

    // ============================================================================
    // 📋 LISTA ALUNOS MATRICULADOS
    // ============================================================================
    gerarListaAlunosMatriculados(alunos, turmaNome) {
        if (!alunos || alunos.length === 0) {
            return `
                <div style="text-align: center; padding: 40px; background: #f8fafc; border-radius: 12px;">
                    <i class="fas fa-user-graduate" style="font-size: 48px; color: #cbd5e0; margin-bottom: 15px;"></i>
                    <h4 style="color: #64748b; margin-bottom: 5px;">Nenhum aluno matriculado</h4>
                    <p style="color: #94a3b8; font-size: 14px;">Mude para a aba "Disponíveis" para adicionar alunos</p>
                </div>
            `;
        }

        return alunos.map(aluno => {
            const iniciais = (aluno.nome || 'A').split(' ').map(n => n[0]).join('').substring(0, 2).toUpperCase();
            const temAcessibilidade = aluno.precisaAcessibilidade === true;
            const ativo = aluno.ativo !== false;

            return `
                <div style="background: white; border: 1px solid #e2e8f0; border-radius: 10px; padding: 12px; margin-bottom: 10px; display: flex; align-items: center; gap: 12px;">
                    <div style="width: 45px; height: 45px; background: linear-gradient(135deg, #667eea, #764ba2); border-radius: 50%; display: flex; align-items: center; justify-content: center; color: white; font-weight: 600; font-size: 16px; flex-shrink: 0;">
                        ${iniciais}
                    </div>
                    
                    <div style="flex: 1;">
                        <div style="display: flex; align-items: center; gap: 8px; flex-wrap: wrap;">
                            <strong style="font-size: 15px; color: #1e293b;">${aluno.nome}</strong>
                            ${temAcessibilidade ? '<span style="background: #e6f7ff; color: #0066cc; padding: 2px 8px; border-radius: 30px; font-size: 10px;"><i class="fas fa-wheelchair"></i> Acessibilidade</span>' : ''}
                            ${!ativo ? '<span style="background: #fee2e2; color: #991b1b; padding: 2px 8px; border-radius: 30px; font-size: 10px;">Inativo</span>' : ''}
                        </div>
                        <div style="display: flex; gap: 15px; margin-top: 4px; font-size: 12px; color: #64748b;">
                            <span><i class="fas fa-envelope"></i> ${aluno.email || 'Sem email'}</span>
                            <span><i class="fas fa-id-card"></i> ${aluno.matricula || 'Sem matrícula'}</span>
                        </div>
                    </div>
                    
                    <div style="display: flex; gap: 5px;">
                        <button onclick="admin.verDetalhesAluno('${aluno._id}')" title="Ver detalhes" style="width: 34px; height: 34px; border: 1px solid #e2e8f0; border-radius: 8px; background: white; cursor: pointer;">
                            <i class="fas fa-eye" style="color: #64748b;"></i>
                        </button>
                        <button onclick="admin.removerAlunoDaTurma('${turmaNome}', '${aluno._id}', '${aluno.nome.replace(/'/g, "\\'")}')" title="Remover da turma" style="width: 34px; height: 34px; border: 1px solid #fee2e2; border-radius: 8px; background: #fff5f5; cursor: pointer;">
                            <i class="fas fa-user-minus" style="color: #dc2626;"></i>
                        </button>
                    </div>
                </div>
            `;
        }).join('');
    },

    // ============================================================================
    // 📋 LISTA ALUNOS DISPONÍVEIS (COM FILTRO POR TURMA)
    // ============================================================================
    gerarListaAlunosDisponiveisComFiltro(alunos, turmaNome) {
        // Extrair turmas únicas dos alunos disponíveis
        const turmasUnicas = [...new Set(
            (this._todosAlunosVerTurma || [])
                .map(a => a.turma)
                .filter(t => t && t.trim() !== '')
        )].sort();

        return `
            <!-- BARRA DE FILTROS -->
            <div style="background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 12px; padding: 15px; margin-bottom: 15px;">
                <div style="display: grid; grid-template-columns: 2fr 1fr; gap: 10px; margin-bottom: 10px;">
                    <div style="position: relative;">
                        <i class="fas fa-search" style="position: absolute; left: 12px; top: 50%; transform: translateY(-50%); color: #94a3b8;"></i>
                        <input type="text" id="buscaDisponivel" 
                            placeholder="Buscar por nome, email ou matrícula..."
                            style="width: 100%; padding: 10px 10px 10px 38px; border: 2px solid #e2e8f0; border-radius: 10px; font-size: 14px; outline: none; box-sizing: border-box;"
                            oninput="admin.filtrarAlunosDisponiveis()">
                    </div>
                    
                    <div style="position: relative;">
                        <i class="fas fa-school" style="position: absolute; left: 12px; top: 50%; transform: translateY(-50%); color: #94a3b8; pointer-events: none;"></i>
                        <select id="filtroTurmaDisponivel"
                            style="width: 100%; padding: 10px 10px 10px 38px; border: 2px solid #e2e8f0; border-radius: 10px; font-size: 14px; outline: none; background: white; cursor: pointer; appearance: none; box-sizing: border-box;"
                            onchange="admin.filtrarAlunosDisponiveis()">
                            <option value="todas">🌐 Todas as turmas</option>
                            <option value="sem_turma">⚠️ Sem turma</option>
                            ${turmasUnicas.map(t => `<option value="${t}">${t}</option>`).join('')}
                        </select>
                    </div>
                </div>
                
                <div style="display: flex; justify-content: space-between; align-items: center; font-size: 13px; color: #64748b;">
                    <span id="contadorDisponiveis">
                        <strong>${alunos.length}</strong> aluno(s) disponível(is)
                    </span>
                    <button onclick="admin.limparFiltrosDisponiveis()" 
                        style="background: none; border: none; color: #667eea; cursor: pointer; font-size: 12px; font-weight: 600; display: flex; align-items: center; gap: 5px;">
                        <i class="fas fa-eraser"></i> Limpar filtros
                    </button>
                </div>
            </div>
            
            <!-- LISTA -->
            <div id="listaDisponiveisContainer">
                ${this.gerarCardsAlunosDisponiveis(alunos, turmaNome)}
            </div>
        `;
    },

    gerarCardsAlunosDisponiveis(alunos, turmaNome) {
        if (!alunos || alunos.length === 0) {
            return `
                <div style="text-align: center; padding: 40px; background: #f8fafc; border-radius: 12px;">
                    <i class="fas fa-user-check" style="font-size: 48px; color: #cbd5e0; margin-bottom: 15px;"></i>
                    <h4 style="color: #64748b; margin-bottom: 5px;">Nenhum aluno disponível</h4>
                    <p style="color: #94a3b8; font-size: 14px;">Ajuste os filtros ou todos os alunos já estão nesta turma</p>
                </div>
            `;
        }

        return alunos.map(aluno => {
            const iniciais = (aluno.nome || 'A').split(' ').map(n => n[0]).join('').substring(0, 2).toUpperCase();
            const turmaAtual = aluno.turma || 'Sem turma';
            const temAcessibilidade = aluno.precisaAcessibilidade === true;
            const ativo = aluno.ativo !== false;

            return `
                <div style="background: white; border: 1px solid #e2e8f0; border-radius: 10px; padding: 12px; margin-bottom: 10px; display: flex; align-items: center; gap: 12px; transition: all 0.2s;"
                    onmouseover="this.style.borderColor='#10b981'; this.style.boxShadow='0 4px 12px rgba(16,185,129,0.1)'"
                    onmouseout="this.style.borderColor='#e2e8f0'; this.style.boxShadow='none'">
                    
                    <div style="width: 45px; height: 45px; background: linear-gradient(135deg, #94a3b8, #64748b); border-radius: 50%; display: flex; align-items: center; justify-content: center; color: white; font-weight: 600; font-size: 16px; flex-shrink: 0;">
                        ${iniciais}
                    </div>
                    
                    <div style="flex: 1;">
                        <div style="display: flex; align-items: center; gap: 8px; flex-wrap: wrap;">
                            <strong style="font-size: 15px; color: #1e293b;">${aluno.nome}</strong>
                            ${temAcessibilidade ? '<span style="background: #e6f7ff; color: #0066cc; padding: 2px 8px; border-radius: 30px; font-size: 10px;"><i class="fas fa-wheelchair"></i> Acessibilidade</span>' : ''}
                            ${!ativo ? '<span style="background: #fee2e2; color: #991b1b; padding: 2px 8px; border-radius: 30px; font-size: 10px;">Inativo</span>' : ''}
                        </div>
                        <div style="display: flex; gap: 15px; margin-top: 4px; font-size: 12px; color: #64748b; flex-wrap: wrap;">
                            <span><i class="fas fa-envelope"></i> ${aluno.email || 'Sem email'}</span>
                            <span><i class="fas fa-id-card"></i> ${aluno.matricula || 'Sem matrícula'}</span>
                            <span style="background: ${turmaAtual === 'Sem turma' ? '#fef3c7' : '#e0e7ff'}; color: ${turmaAtual === 'Sem turma' ? '#92400e' : '#3730a3'}; padding: 1px 8px; border-radius: 20px; font-size: 11px; font-weight: 500;">
                                <i class="fas fa-school"></i> ${turmaAtual}
                            </span>
                        </div>
                    </div>
                    
                    <button onclick="admin.adicionarAlunoNaTurma('${turmaNome}', '${aluno._id}', '${aluno.nome.replace(/'/g, "\\'")}')" 
                        style="background: #10b981; border: none; color: white; padding: 8px 16px; border-radius: 8px; cursor: pointer; font-size: 13px; display: flex; align-items: center; gap: 5px; white-space: nowrap;">
                        <i class="fas fa-user-plus"></i> Adicionar
                    </button>
                </div>
            `;
        }).join('');
    },

    filtrarAlunosDisponiveis() {
        const busca = (document.getElementById('buscaDisponivel')?.value || '').toLowerCase().trim();
        const filtroTurma = document.getElementById('filtroTurmaDisponivel')?.value || 'todas';
        const turmaAtual = this.turmaAtual?.nome;

        let alunos = (this._todosAlunosVerTurma || []).filter(a => a.turma !== turmaAtual);

        if (filtroTurma === 'sem_turma') {
            alunos = alunos.filter(a => !a.turma || a.turma.trim() === '');
        } else if (filtroTurma !== 'todas') {
            alunos = alunos.filter(a => a.turma === filtroTurma);
        }

        if (busca) {
            alunos = alunos.filter(a =>
                (a.nome && a.nome.toLowerCase().includes(busca)) ||
                (a.email && a.email.toLowerCase().includes(busca)) ||
                (a.matricula && a.matricula.toLowerCase().includes(busca))
            );
        }

        const container = document.getElementById('listaDisponiveisContainer');
        if (container) {
            container.innerHTML = this.gerarCardsAlunosDisponiveis(alunos, turmaAtual);
        }

        const contador = document.getElementById('contadorDisponiveis');
        if (contador) {
            contador.innerHTML = `<strong>${alunos.length}</strong> aluno(s) encontrado(s)`;
        }
    },

    limparFiltrosDisponiveis() {
        const busca = document.getElementById('buscaDisponivel');
        const filtroTurma = document.getElementById('filtroTurmaDisponivel');
        if (busca) busca.value = '';
        if (filtroTurma) filtroTurma.value = 'todas';
        this.filtrarAlunosDisponiveis();
    },

    // ============================================================================
    // ➕ ADICIONAR ALUNO À TURMA (via PUT /usuarios/:id — sem CastError)
    // ============================================================================
    async adicionarAlunoNaTurma(turmaNome, alunoId, alunoNome) {
        if (!turmaNome || !alunoId) {
            this.showToast('❌ Dados inválidos', 'error');
            return;
        }

        const confirmar = await this.confirmar(
            '➕ Adicionar Aluno',
            `Deseja adicionar <strong>${alunoNome}</strong> à turma <strong>${turmaNome}</strong>?`
        );

        if (!confirmar) return;

        try {
            this.showToast('🔄 Adicionando aluno...', 'info');

            const token = localStorage.getItem('auth_token');
            const response = await fetch(`${this.apiBase}/usuarios/${alunoId}`, {
                method: 'PUT',
                headers: {
                    'Authorization': `Bearer ${token}`,
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({ turma: turmaNome })
            });

            const data = await response.json();

            if (!data.success) {
                throw new Error(data.error || 'Erro ao adicionar');
            }

            this.showToast(`✅ ${alunoNome} adicionado à turma!`, 'success');

            // 🔥 RECARREGAR O MODAL COMPLETO (busca tudo de novo)
            const turmaId = this.turmaAtual?.id || this.turmaAtual?._id;
            if (turmaId) {
                await this.gerenciarAlunosTurma(turmaId);
            }

        } catch (error) {
            console.error('❌ Erro:', error);
            this.showToast('❌ ' + error.message, 'error');
        }
    },

    // ============================================================================
    // 🗑️ REMOVER ALUNO DA TURMA (via PUT /usuarios/:id)
    // ============================================================================
    async removerAlunoDaTurma(turmaNome, alunoId, alunoNome) {
        if (!turmaNome || !alunoId) {
            this.showToast('❌ Dados inválidos', 'error');
            return;
        }

        const confirmar = await this.confirmar(
            '🗑️ Remover Aluno',
            `Tem certeza que deseja remover <strong>${alunoNome}</strong> da turma <strong>${turmaNome}</strong>?`
        );

        if (!confirmar) return;

        try {
            this.showToast('🔄 Removendo aluno...', 'info');

            const token = localStorage.getItem('auth_token');
            const response = await fetch(`${this.apiBase}/usuarios/${alunoId}`, {
                method: 'PUT',
                headers: {
                    'Authorization': `Bearer ${token}`,
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({ turma: '' })
            });

            const data = await response.json();

            if (!data.success) {
                throw new Error(data.error || 'Erro ao remover');
            }

            this.showToast(`✅ ${alunoNome} removido da turma!`, 'success');

            const turmaId = this.turmaAtual?.id || this.turmaAtual?._id;
            if (turmaId) {
                await this.gerenciarAlunosTurma(turmaId);
            }

        } catch (error) {
            console.error('❌ Erro:', error);
            this.showToast('❌ ' + error.message, 'error');
        }
    },

    // ============================================================================
    // 👁️ VER DETALHES DO ALUNO
    // ============================================================================
    async verDetalhesAluno(alunoId) {
        if (!alunoId) {
            this.showToast('❌ ID do aluno inválido', 'error');
            return;
        }
        
        try {
            this.showToast('🔄 Carregando detalhes...', 'info');
            
            const token = localStorage.getItem('auth_token');
            const response = await fetch(`${this.apiBase}/usuarios/${alunoId}`, {
                headers: { 
                    'Authorization': `Bearer ${token}`,
                    'Accept': 'application/json'
                }
            });
            
            if (!response.ok) {
                throw new Error(`Erro ${response.status}: ${response.statusText}`);
            }
            
            const data = await response.json();
            
            if (!data.success) {
                throw new Error(data.error || 'Erro ao carregar detalhes');
            }
            
            const aluno = data.user || data.usuario;
            if (!aluno) throw new Error('Dados do aluno não encontrados');
            
            this.mostrarModalDetalhesAluno(aluno);
            
        } catch (error) {
            console.error('❌ Erro:', error);
            this.showToast('❌ ' + error.message, 'error');
        }
    },

    mostrarModalDetalhesAluno(aluno) {
        const modalBody = document.getElementById('modalBody');
        const modalTitle = document.getElementById('modalTitle');
        const modalSaveBtn = document.getElementById('modalSaveBtn');
        
        modalTitle.innerHTML = '<i class="fas fa-user-graduate"></i> Detalhes do Aluno';
        
        const iniciais = (aluno.nome || 'A').split(' ').map(n => n[0]).join('').substring(0,2).toUpperCase();
        const telefoneFormatado = aluno.telefone ? 
            aluno.telefone.replace(/(\d{2})(\d{5})(\d{4})/, '($1) $2-$3') : 'Não informado';
        const cpfFormatado = aluno.cpf ? 
            aluno.cpf.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, '$1.$2.$3-$4') : 'Não informado';
        
        modalBody.innerHTML = `
            <div style="padding: 20px; max-height: 70vh; overflow-y: auto;">
                <div style="text-align: center; margin-bottom: 20px;">
                    <div style="width: 100px; height: 100px; background: linear-gradient(135deg, #667eea, #764ba2); border-radius: 50%; display: flex; align-items: center; justify-content: center; margin: 0 auto 15px; border: 3px solid white; box-shadow: 0 4px 10px rgba(0,0,0,0.1);">
                        <span style="font-size: 36px; color: white; font-weight: bold;">${iniciais}</span>
                    </div>
                    <h2 style="margin: 0; color: #1f2937; font-size: 24px;">${aluno.nome}</h2>
                    <p style="color: #6b7280; margin: 5px 0;">${aluno.email}</p>
                </div>
                
                <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 15px; margin-bottom: 20px;">
                    <div style="background: #f3f4f6; padding: 15px; border-radius: 12px;">
                        <div style="font-size: 12px; color: #6b7280; margin-bottom: 5px;"><i class="fas fa-id-card"></i> Matrícula</div>
                        <div style="font-weight: 600; font-size: 16px;">${aluno.matricula || 'Não informada'}</div>
                    </div>
                    <div style="background: #f3f4f6; padding: 15px; border-radius: 12px;">
                        <div style="font-size: 12px; color: #6b7280; margin-bottom: 5px;"><i class="fas fa-id-card"></i> CPF</div>
                        <div style="font-weight: 600; font-size: 16px;">${cpfFormatado}</div>
                    </div>
                    <div style="background: #f3f4f6; padding: 15px; border-radius: 12px;">
                        <div style="font-size: 12px; color: #6b7280; margin-bottom: 5px;"><i class="fas fa-phone"></i> Telefone</div>
                        <div style="font-weight: 600; font-size: 16px;">${telefoneFormatado}</div>
                    </div>
                    <div style="background: #f3f4f6; padding: 15px; border-radius: 12px;">
                        <div style="font-size: 12px; color: #6b7280; margin-bottom: 5px;"><i class="fas fa-graduation-cap"></i> Curso</div>
                        <div style="font-weight: 600; font-size: 16px;">${aluno.curso || 'Não informado'}</div>
                    </div>
                    <div style="background: #f3f4f6; padding: 15px; border-radius: 12px;">
                        <div style="font-size: 12px; color: #6b7280; margin-bottom: 5px;"><i class="fas fa-school"></i> Turma</div>
                        <div style="font-weight: 600; font-size: 16px;">${aluno.turma || 'Não informada'}</div>
                    </div>
                    <div style="background: #f3f4f6; padding: 15px; border-radius: 12px;">
                        <div style="font-size: 12px; color: #6b7280; margin-bottom: 5px;"><i class="fas fa-wheelchair"></i> Acessibilidade</div>
                        <div style="font-weight: 600; font-size: 16px;">
                            ${aluno.precisaAcessibilidade ? '<span style="color: #10b981;">✅ Sim</span>' : '<span style="color: #6b7280;">❌ Não</span>'}
                        </div>
                        ${aluno.precisaAcessibilidade && aluno.condicaoAcessibilidade ? `
                            <div style="font-size: 12px; color: #6b7280; margin-top: 5px;">
                                Condição: ${aluno.condicaoAcessibilidade}
                            </div>
                        ` : ''}
                    </div>
                </div>
            </div>
        `;
        
        modalSaveBtn.style.display = 'none';
        this.openModal();
    },

    // ============================================================================
    // 🔄 ATUALIZAR TURMAS
    // ============================================================================
    async atualizarTurmas() {
        const refreshBtn = document.querySelector('.trm-btn-header.transparent i');
        
        try {
            if (refreshBtn) refreshBtn.className = 'fas fa-spinner fa-spin';
            
            this.showToast('🔄 Atualizando turmas...', 'info');
            await this.loadTurmas();
            await this.carregarDadosReais();
            this.showToast('✅ Turmas atualizadas com sucesso!', 'success');
            
        } catch (error) {
            console.error('Erro ao atualizar:', error);
            this.showToast('❌ Erro ao atualizar turmas', 'error');
        } finally {
            if (refreshBtn) {
                setTimeout(() => refreshBtn.className = 'fas fa-sync-alt', 500);
            }
        }
    },

    // ============================================================================
    // 📝 ABRIR MODAL DE TURMA (UNIFICADO)
    // Aceita 1 ou 2 argumentos:
    //   - abrirModalTurma() → abre para criar nova turma (sem curso)
    //   - abrirModalTurma(turmaId) → abre para editar turma existente
    //   - abrirModalTurma(cursoId, null) → abre para criar turma em um curso
    //   - abrirModalTurma(cursoId, turmaId) → abre para editar turma de um curso
    // ============================================================================
    async abrirModalTurma(arg1 = null, arg2 = null) {
        console.log('📝 Abrindo modal turma. Args:', { arg1, arg2 });
        
        // 🔥 DETECTAR: 1 arg ou 2 args?
        let cursoId = null;
        let turmaId = null;
        
        if (arg2 !== null) {
            // Chamada com 2 argumentos: (cursoId, turmaId)
            cursoId = arg1;
            turmaId = arg2;
        } else if (arg1 !== null) {
            // Chamada com 1 argumento: pode ser turmaId OU cursoId
            const ehTurma = this.turmas?.find(t => 
                (t.id === arg1 || t._id === arg1)
            );
            if (ehTurma) {
                turmaId = arg1;
            } else {
                cursoId = arg1;
            }
        }
        
        console.log('📌 Interpretado:', { cursoId, turmaId });
        
        let turma = null;
        
        // Buscar turma se for edição (procura em this.turmas E nos cursos)
        if (turmaId) {
            turma = this.turmas.find(t => (t.id === turmaId || t._id === turmaId));
            
            // Se não achou em this.turmas, procurar dentro do curso
            if (!turma && cursoId) {
                try {
                    const token = localStorage.getItem('auth_token');
                    const response = await fetch(`/api/admin/cursos/${cursoId}`, {
                        headers: { 'Authorization': `Bearer ${token}` }
                    });
                    const data = await response.json();
                    if (data.success && data.curso && data.curso.turmas) {
                        const turmaNoCurso = data.curso.turmas.find(t => 
                            (t._id && t._id.toString() === turmaId.toString()) ||
                            (t.id && t.id.toString() === turmaId.toString())
                        );
                        if (turmaNoCurso) {
                            turma = turmaNoCurso;
                        }
                    }
                } catch (e) {
                    console.warn('⚠️ Erro ao buscar turma no curso:', e.message);
                }
            }
            
            if (!turma) {
                this.showToast('❌ Turma não encontrada', 'error');
                return;
            }
        }
        
        // Buscar eixos
        let eixos = [];
        try {
            const token = localStorage.getItem('auth_token');
            const response = await fetch('/api/admin/eixos', {
                headers: { 'Authorization': `Bearer ${token}` }
            });
            const data = await response.json();
            if (data.success) eixos = data.eixos || [];
        } catch (e) {
            console.error('Erro ao buscar eixos:', e);
        }
        
        const opcoesEixos = eixos.length > 0
            ? eixos.map(e => `
                <option value="${e.nome}" ${turma?.eixo === e.nome ? 'selected' : ''}>
                    ${e.label || e.nome}
                </option>
            `).join('')
            : '<option value="">Nenhum eixo cadastrado</option>';
        
        const modalBody = document.getElementById('modalBody');
        
        // Verificar se é edição (tem turmaId) ou criação (só cursoId ou nada)
        const modoEdicao = turmaId !== null;
        const modoCriarNoCurso = cursoId !== null && turmaId === null;
        
        modalBody.innerHTML = `
            <form id="turmaForm" onsubmit="event.preventDefault(); admin.salvarTurma('${turmaId || ''}', '${cursoId || ''}')">
                <!-- HEADER -->
                <div style="background: linear-gradient(135deg, #667eea, #764ba2); margin: -20px -20px 20px -20px; padding: 25px 30px; border-radius: 12px 12px 0 0; color: white;">
                    <div style="display: flex; align-items: center; gap: 15px;">
                        <div style="width: 50px; height: 50px; background: rgba(255,255,255,0.2); border-radius: 12px; display: flex; align-items: center; justify-content: center; font-size: 24px;">
                            <i class="fas fa-school"></i>
                        </div>
                        <div>
                            <h2 style="margin: 0; font-size: 1.5rem; font-weight: 600;">
                                ${modoEdicao ? '✏️ Editar Turma' : '➕ Nova Turma'}
                            </h2>
                            <p style="margin: 5px 0 0; opacity: 0.9; font-size: 0.9rem;">
                                <i class="fas fa-users"></i> 
                                ${modoEdicao 
                                    ? 'Atualize as informações da turma' 
                                    : (modoCriarNoCurso 
                                        ? 'Preencha os dados da nova turma deste curso' 
                                        : 'Preencha os dados da nova turma')}
                            </p>
                        </div>
                    </div>
                </div>

                <div style="padding: 10px 20px 20px 20px;">
                    <div style="background: #f8fafc; border-radius: 12px; padding: 20px; margin-bottom: 20px; border: 1px solid #e2e8f0;">
                        
                        <div class="form-group" style="margin-bottom: 20px;">
                            <label style="display: block; font-weight: 600; color: #334155; margin-bottom: 8px;">
                                <i class="fas fa-tag" style="color: #667eea;"></i>
                                Nome da Turma <span style="color: #ef4444;">*</span>
                            </label>
                            <input type="text" id="turmaNome" class="form-control" 
                                value="${turma?.nome || ''}" 
                                placeholder="Ex: Turma A - 2024"
                                style="width: 100%; padding: 12px 16px; border: 2px solid #e2e8f0; border-radius: 10px; font-size: 14px; box-sizing: border-box;"
                                required>
                        </div>

                        <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 15px; margin-bottom: 20px;">
                            <div>
                                <label style="display: block; font-weight: 600; color: #334155; margin-bottom: 8px;">
                                    <i class="fas fa-book" style="color: #667eea;"></i> Disciplina <span style="color: #ef4444;">*</span>
                                </label>
                                <input type="text" id="turmaDisciplina" 
                                    value="${turma?.disciplina || ''}" 
                                    placeholder="Ex: Matemática"
                                    style="width: 100%; padding: 12px 16px; border: 2px solid #e2e8f0; border-radius: 10px; font-size: 14px; box-sizing: border-box;"
                                    required>
                            </div>
                            <div>
                                <label style="display: block; font-weight: 600; color: #334155; margin-bottom: 8px;">
                                    <i class="fas fa-sitemap" style="color: #667eea;"></i> Eixo <span style="color: #ef4444;">*</span>
                                </label>
                                <select id="turmaEixo" 
                                    style="width: 100%; padding: 12px 16px; border: 2px solid #e2e8f0; border-radius: 10px; font-size: 14px; background: white; box-sizing: border-box;"
                                    required>
                                    <option value="">Selecione um eixo...</option>
                                    ${opcoesEixos}
                                </select>
                                ${eixos.length === 0 ? `
                                    <div style="margin-top: 5px; font-size: 11px; color: #dc2626;">
                                        <i class="fas fa-exclamation-triangle"></i> Nenhum eixo cadastrado.
                                    </div>
                                ` : ''}
                            </div>
                        </div>

                        <div style="margin-bottom: 20px;">
                            <label style="display: block; font-weight: 600; color: #334155; margin-bottom: 8px;">
                                <i class="fas fa-chalkboard-teacher" style="color: #667eea;"></i> Professor Responsável
                            </label>
                            <select id="turmaProfessor" 
                                style="width: 100%; padding: 12px 16px; border: 2px solid #e2e8f0; border-radius: 10px; font-size: 14px; background: white; box-sizing: border-box;">
                                <option value="">Carregando professores...</option>
                            </select>
                        </div>

                        <div style="margin-bottom: 20px;">
                            <label style="display: block; font-weight: 600; color: #334155; margin-bottom: 8px;">
                                <i class="fas fa-align-left" style="color: #667eea;"></i> Descrição
                            </label>
                            <textarea id="turmaDescricao" rows="3"
                                placeholder="Descreva informações adicionais..."
                                style="width: 100%; padding: 12px 16px; border: 2px solid #e2e8f0; border-radius: 10px; font-size: 14px; resize: vertical; box-sizing: border-box;">${turma?.descricao || ''}</textarea>
                        </div>

                        <div style="background: #f8fafc; border-radius: 12px; padding: 15px; border: 1px solid #e2e8f0;">
                            <div style="display: flex; align-items: center; gap: 12px;">
                                <input type="checkbox" id="turmaAtiva" ${turma?.ativa !== false ? 'checked' : ''} 
                                    style="width: 18px; height: 18px; cursor: pointer;">
                                <label for="turmaAtiva" style="font-weight: 600; cursor: pointer; color: #1e293b;">Turma Ativa</label>
                            </div>
                        </div>
                    </div>
                </div>
            </form>
        `;
        
        // 🔥 CONFIGURAR MODAL (aqui é onde o cursoId É PASSADO para salvarTurma)
        this.configurarModal({
            title: modoEdicao 
                ? '<i class="fas fa-edit"></i> Editar Turma' 
                : '<i class="fas fa-plus-circle"></i> Nova Turma',
            saveText: modoEdicao 
                ? '💾 Salvar Alterações' 
                : '➕ Criar Turma',
            onSave: () => this.salvarTurma(turmaId, cursoId)   // ← 🔥 AGORA PASSA cursoId!
        });
        
        this.openModal();
        
        // Carregar professores
        setTimeout(() => {
            this.carregarProfessoresNoModalTurma(turma);
            document.getElementById('turmaNome')?.focus();
        }, 150);
    },

    async carregarProfessoresNoModalTurma(turma = null) {
        try {
            const select = document.getElementById('turmaProfessor');
            if (!select) return;
            
            const token = localStorage.getItem('auth_token');
            const response = await fetch(`${this.apiBase}/usuarios?role=professor&limit=1000&status=ativo`, {
                headers: { 'Authorization': `Bearer ${token}` }
            });
            
            const data = await response.json();
            if (!data.success) throw new Error('Erro ao carregar professores');
            
            const professores = data.usuarios || [];
            
            let options = '<option value="">Selecione um professor...</option>';
            if (professores.length === 0) {
                options += '<option value="" disabled>Nenhum professor disponível</option>';
            } else {
                const ordenados = [...professores].sort((a, b) => a.nome.localeCompare(b.nome));
                ordenados.forEach(p => {
                    const selected = turma?.professor?.id === p._id ? 'selected' : '';
                    options += `<option value="${p._id}" ${selected}>${p.nome}${p.email ? ` - ${p.email}` : ''}</option>`;
                });
            }
            
            select.innerHTML = options;
            
        } catch (error) {
            console.error('❌ Erro:', error);
            const select = document.getElementById('turmaProfessor');
            if (select) select.innerHTML = '<option value="">Erro ao carregar</option>';
        }
    },

    // ============================================================================
    // 💾 SALVAR TURMA (CRIAR OU ATUALIZAR)
    // Aceita cursoId opcional para vincular a um curso específico
    // ============================================================================
    async salvarTurma(turmaId = null, cursoId = null) {
        console.log('💾 Salvando turma:', { turmaId, cursoId });
        
        try {
            // Coletar dados do formulário
            const dados = {
                nome: document.getElementById('turmaNome')?.value?.trim(),
                disciplina: document.getElementById('turmaDisciplina')?.value?.trim(),
                eixo: document.getElementById('turmaEixo')?.value,
                professorId: document.getElementById('turmaProfessor')?.value || null,
                descricao: document.getElementById('turmaDescricao')?.value || undefined,
                ativa: document.getElementById('turmaAtiva')?.checked !== false
            };
            
            // 🔥 VINCULAR AO CURSO (se cursoId foi passado)
            if (cursoId && cursoId.trim() !== '') {
                dados.cursoId = cursoId;
                console.log('📚 Vinculando turma ao curso:', cursoId);
            }
            
            // Validação
            if (!dados.nome || !dados.disciplina || !dados.eixo) {
                this.showToast('❌ Nome, disciplina e eixo são obrigatórios', 'error');
                return;
            }
            
            const token = localStorage.getItem('auth_token');
            const url = turmaId 
                ? `${this.apiBase}/turmas/${turmaId}` 
                : `${this.apiBase}/turmas`;
            const method = turmaId ? 'PUT' : 'POST';
            
            console.log('📤 Enviando para', method, url);
            console.log('📦 Dados:', dados);
            
            this.showToast(turmaId ? '💾 Atualizando turma...' : '💾 Criando turma...', 'info');
            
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
                    turmaId ? '✅ Turma atualizada!' : '✅ Turma criada!', 
                    'success'
                );
                this.closeModal();
                
                // 🔥 Se foi criada dentro de um curso, recarregar CURSOS
                if (cursoId && !turmaId) {
                    console.log('🔄 Recarregando cursos...');
                    await this.loadCursos();
                } else {
                    // Caso contrário, recarregar TURMAS
                    await this.loadTurmas();
                }
                
                await this.carregarDadosReais();
            } else {
                throw new Error(data.error || 'Erro ao salvar turma');
            }
            
        } catch (error) {
            console.error('❌ Erro ao salvar turma:', error);
            this.showToast('❌ ' + error.message, 'error');
        }
    },

    // ============================================================================
    // 🗑️ EXCLUIR TURMA
    // ============================================================================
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

    // ============================================================================
    // 👁️ VER DETALHES DA TURMA
    // ============================================================================
    async verTurma(turmaId) {
        const turma = this.turmas.find(t => (t.id === turmaId || t._id === turmaId));
        if (!turma) {
            this.showToast('❌ Turma não encontrada', 'error');
            return;
        }
        
        let turmaCompleta = turma;
        try {
            const response = await fetch(`${this.apiBase}/turmas/${turmaId}`, {
                headers: { 
                    'Authorization': `Bearer ${localStorage.getItem('auth_token')}`,
                    'Accept': 'application/json'
                }
            });
            
            if (response.ok) {
                const data = await response.json();
                if (data.success && data.turma) turmaCompleta = data.turma;
            }
        } catch (e) {
            console.log('⚠️ Usando dados locais:', e.message);
        }
        
        let dataCriacao = 'Não informada';
        if (turmaCompleta.createdAt || turmaCompleta.dataCriacao) {
            const data = new Date(turmaCompleta.createdAt || turmaCompleta.dataCriacao);
            if (!isNaN(data.getTime())) {
                dataCriacao = data.toLocaleDateString('pt-BR');
            }
        }
        
        const professor = turmaCompleta.professor || {};
        
        const modalBody = document.getElementById('modalBody');
        modalBody.innerHTML = `
            <div style="padding: 20px; max-height: 70vh; overflow-y: auto;">
                <h3 style="margin: 0 0 20px; display: flex; align-items: center; gap: 10px;">
                    <i class="fas fa-school" style="color: #667eea;"></i>
                    ${turmaCompleta.nome}
                </h3>
                
                <div style="background: #f9fafb; border-radius: 12px; padding: 20px; margin-bottom: 20px;">
                    <div style="display: grid; grid-template-columns: repeat(2, 1fr); gap: 15px;">
                        <div>
                            <div style="font-size: 12px; color: #6b7280;">Disciplina</div>
                            <div style="font-size: 16px; font-weight: 600;">${turmaCompleta.disciplina || 'Não definida'}</div>
                        </div>
                        <div>
                            <div style="font-size: 12px; color: #6b7280;">Eixo</div>
                            <div style="font-size: 16px; font-weight: 600;">${this.getEixoLabel(turmaCompleta.eixo)}</div>
                        </div>
                        <div>
                            <div style="font-size: 12px; color: #6b7280;">Código</div>
                            <div style="font-size: 16px; font-family: monospace;">${turmaCompleta.codigo || 'N/A'}</div>
                        </div>
                        <div>
                            <div style="font-size: 12px; color: #6b7280;">Status</div>
                            <div><span style="padding: 4px 12px; border-radius: 30px; font-size: 12px; font-weight: 600; background: ${turmaCompleta.ativa ? '#d1fae5' : '#fee2e2'}; color: ${turmaCompleta.ativa ? '#065f46' : '#991b1b'};">${turmaCompleta.ativa ? 'Ativa' : 'Inativa'}</span></div>
                        </div>
                        <div>
                            <div style="font-size: 12px; color: #6b7280;">Data de Criação</div>
                            <div style="font-size: 14px;">${dataCriacao}</div>
                        </div>
                        <div>
                            <div style="font-size: 12px; color: #6b7280;">Professor</div>
                            <div style="font-size: 14px; font-weight: 600;">${professor.nome || 'Não atribuído'}</div>
                        </div>
                    </div>
                </div>
                
                <div style="display: grid; grid-template-columns: repeat(3, 1fr); gap: 15px; margin-bottom: 25px;">
                    <div style="background: #f9fafb; border-radius: 12px; padding: 15px; text-align: center;">
                        <div style="font-size: 28px; font-weight: 700; color: #667eea;">${turmaCompleta.totalAlunos || 0}</div>
                        <div style="font-size: 12px; color: #6b7280;">Alunos</div>
                    </div>
                    <div style="background: #f9fafb; border-radius: 12px; padding: 15px; text-align: center;">
                        <div style="font-size: 28px; font-weight: 700; color: #10b981;">${turmaCompleta.totalProvas || 0}</div>
                        <div style="font-size: 12px; color: #6b7280;">Provas</div>
                    </div>
                    <div style="background: #f9fafb; border-radius: 12px; padding: 15px; text-align: center;">
                        <div style="font-size: 28px; font-weight: 700; color: #f59e0b;">${turmaCompleta.alunosComAcessibilidade || 0}</div>
                        <div style="font-size: 12px; color: #6b7280;">Acessibilidade</div>
                    </div>
                </div>
            </div>
        `;
        
        document.getElementById('modalTitle').innerHTML = '<i class="fas fa-eye"></i> Detalhes da Turma';
        this.configurarModal({ hideSave: true });
        this.openModal();
    },

    // ============================================================================
    // 🔍 FILTROS
    // ============================================================================
    removerFiltro(tipo) {
        if (tipo === 'search') this.filtros.turmas.search = '';
        else if (tipo === 'professor') this.filtros.turmas.professor = 'todos';
        else if (tipo === 'eixo') this.filtros.turmas.eixo = 'todos';
        else if (tipo === 'status') this.filtros.turmas.status = 'todas';
        this.filtros.turmas.page = 1;
        this.loadTurmas();
    },

    filtrarPorProfessor() {
        const professor = document.getElementById('filterProfessor')?.value || 'todos';
        this.filtros.turmas.professor = professor;
        this.filtros.turmas.page = 1;
        this.loadTurmas();
    },

    filtrarTurmas() {
        const eixo = document.getElementById('filterEixo')?.value || 'todos';
        this.filtros.turmas.eixo = eixo;
        this.filtros.turmas.page = 1;
        this.loadTurmas();
    },

    filtrarTurmasDebounce(valor) {
        clearTimeout(this._debounceBuscaTurmas);
        this._debounceBuscaTurmas = setTimeout(() => {
            this.filtros.turmas.search = valor;
            this.filtros.turmas.page = 1;
            this.loadTurmas();
        }, 500);
    },

    limparBuscaTurmas() {
        this.filtros.turmas.search = '';
        this.filtros.turmas.page = 1;
        this.loadTurmas();
    },

    filtrarPorStatus(status) {
        this.filtros.turmas.status = status || 'todas';
        this.filtros.turmas.page = 1;
        this.loadTurmas();
    },

    limparFiltrosTurmas() {
        this.filtros.turmas = { 
            search: '', 
            eixo: 'todos', 
            professor: 'todos',
            status: 'todas', 
            page: 1, 
            limit: 10 
        };
        this.loadTurmas();
    },

    filtrarPorAcessibilidade() {
        const turmasComAcessibilidade = this.turmas.filter(t => (t.alunosComAcessibilidade || 0) > 0);
        if (turmasComAcessibilidade.length > 0) {
            this.mostrarNotificacaoSistema(
                'info',
                '👆 Turmas com Acessibilidade',
                `${turmasComAcessibilidade.length} turmas possuem alunos que necessitam de acessibilidade.`,
                5000
            );
        } else {
            this.showToast('ℹ️ Nenhuma turma com alunos de acessibilidade', 'info');
        }
    },

    // ============================================================================
    // 📥 EXPORTAR TURMAS CSV
    // ============================================================================
    exportarTurmasCSV() {
        if (!this.turmas || this.turmas.length === 0) {
            this.showToast('❌ Nenhuma turma para exportar', 'error');
            return;
        }

        try {
            const headers = ['Nome', 'Código', 'Disciplina', 'Eixo', 'Professor', 'Email Professor', 'Status', 'Total Alunos', 'Total Provas', 'Alunos com Acessibilidade', 'Data Criação'];
            let csvContent = headers.join(',') + '\n';

            this.turmas.forEach(t => {
                const professor = t.professor || {};
                const linha = [
                    `"${t.nome || ''}"`,
                    `"${t.codigo || ''}"`,
                    `"${t.disciplina || ''}"`,
                    `"${this.getEixoLabel(t.eixo) || ''}"`,
                    `"${professor.nome || 'Não atribuído'}"`,
                    `"${professor.email || ''}"`,
                    `"${t.ativa ? 'Ativa' : 'Inativa'}"`,
                    t.totalAlunos || 0,
                    t.totalProvas || 0,
                    t.alunosComAcessibilidade || 0,
                    `"${t.createdAt ? new Date(t.createdAt).toLocaleDateString('pt-BR') : ''}"`
                ].join(',');
                csvContent += linha + '\n';
            });

            const blob = new Blob(['\uFEFF' + csvContent], { type: 'text/csv;charset=utf-8;' });
            const url = window.URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = `turmas-${new Date().toISOString().slice(0,10)}.csv`;
            a.click();
            window.URL.revokeObjectURL(url);
            this.showToast('✅ Turmas exportadas com sucesso!', 'success');
            
        } catch (error) {
            console.error('❌ Erro ao exportar:', error);
            this.showToast('❌ Erro ao exportar turmas', 'error');
        }
    },

    // ============================================================================
    // 🧭 RENDERIZAR ERRO PADRÃO
    // ============================================================================
    renderErroPadrao(mensagem) {
        return `
            <div style="text-align: center; padding: 60px; background: white; border-radius: 16px;">
                <i class="fas fa-exclamation-triangle" style="font-size: 48px; color: #dc3545; margin-bottom: 20px;"></i>
                <h3 style="color: #721c24;">Erro ao carregar turmas</h3>
                <p style="color: #6c757d;">${mensagem}</p>
                <button onclick="admin.loadTurmas()" style="background: #667eea; color: white; border: none; padding: 10px 30px; border-radius: 8px; cursor: pointer; font-size: 14px; margin-top: 20px;">
                    <i class="fas fa-sync-alt"></i> Tentar novamente
                </button>
            </div>
        `;
    },

    renderErroTurmas(mensagem) {
        return this.renderErroPadrao(mensagem);
    }
};

    // ========== ANEXAR AO ADMIN ==========
    (function anexarAoAdmin() {
        function tentarAnexar() {
            if (typeof window.admin !== 'undefined' && window.admin !== null) {
                Object.assign(window.admin, TurmasAdminModule);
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