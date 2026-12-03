// frontend/js/admin-simples/resultados.js (extraído de admin-simples.js)
// Métodos da classe AdminSimples. São acoplados à classe pelo admin-simples.js,
// por isso este arquivo precisa ser carregado ANTES dele.
'use strict';

window.__adminSimplesMixins = window.__adminSimplesMixins || {};
window.__adminSimplesMixins['resultados'] = {
    paginaAnterior(tipo) {
        if (tipo === 'usuarios') {
            if (this.paginaAtualUsuario > 1) {
                this.paginaAtualUsuario--;
                this.atualizarTabelaUsuarios();
            }
        } else if (tipo === 'turmas') {
            if (this.paginaAtualTurma > 1) {
                this.paginaAtualTurma--;
                this.atualizarTabelaTurmas();
            }
        }
    },

    proximaPagina(tipo) {
        if (tipo === 'usuarios') {
            const totalPaginas = Math.ceil(this.usuariosFiltrados.length / this.itensPorPagina);
            if (this.paginaAtualUsuario < totalPaginas) {
                this.paginaAtualUsuario++;
                this.atualizarTabelaUsuarios();
            }
        } else if (tipo === 'turmas') {
            const totalPaginas = Math.ceil(this.turmasFiltradas.length / this.itensPorPagina);
            if (this.paginaAtualTurma < totalPaginas) {
                this.paginaAtualTurma++;
                this.atualizarTabelaTurmas();
            }
        }
    },

    // ============================================================================
    // RESULTADOS
    // ============================================================================
    async carregarResultados() {
        const contentArea = document.getElementById('contentArea');
        if (!contentArea) return;

        contentArea.innerHTML = `
            <div class="loading-spinner">
                <div class="spinner"></div>
                <p>Carregando resultados...</p>
            </div>
            <style>
                .loading-spinner { text-align:center; padding:60px; background:white; border-radius:12px; }
                .spinner { width:40px; height:40px; border:4px solid #f3f3f3; border-top:4px solid #0d6efd;
                    border-radius:50%; margin:0 auto 15px; animation:spin 1s linear infinite; }
                @keyframes spin { 0% { transform:rotate(0deg); } 100% { transform:rotate(360deg); } }
            </style>`;

        try {
            const token = localStorage.getItem('auth_token');
            const response = await fetch('/api/admin/todos-resultados', {
                headers: { 'Authorization': `Bearer ${token}` }
            });
            const data = await response.json();

            if (!data.success) throw new Error(data.error || 'Erro ao carregar resultados');

            if (!data.resultados || data.resultados.length === 0) {
                contentArea.innerHTML = this.renderSemResultados();
                return;
            }

            const resultados = data.resultados.map(r => ({
                id: r.id || r._id,
                alunoId: r.alunoId,
                alunoNome: r.alunoNome || 'Aluno',
                alunoEmail: r.alunoEmail || '',
                alunoMatricula: r.alunoMatricula || '',
                alunoTurma: r.alunoTurma || '',
                provaId: r.provaId,
                provaTitulo: r.provaTitulo || 'Prova',
                dataRealizacao: r.dataRealizacao || r.createdAt,
                notaAutomatica: r.notaAutomatica !== undefined ? r.notaAutomatica : r.nota,
                notaAutomaticaLiberada: r.notaAutomaticaLiberada !== undefined ? r.notaAutomaticaLiberada : r.notaLiberada,
                notaManual: r.notaManual,
                notaManualLiberada: r.notaManualLiberada,
                notaManualObservacao: r.notaManualObservacao,
                notaManualData: r.notaManualData,
                notaManualAtribuidaPor: r.notaManualAtribuidaPor,
                nota: r.notaManual !== null && r.notaManual !== undefined ? r.notaManual : r.nota,
                notaLiberada: r.notaManualLiberada || r.notaLiberada,
                tipoNota: r.tipoNota || (r.notaManual !== null ? 'manual' : 'automatica'),
                acertos: r.acertos || 0,
                total: r.total || 0,
                tempoGasto: r.tempoGasto || 0,
                status: r.status || (r.nota !== null ? (r.nota >= 7 ? 'aprovado' : 'reprovado') : 'pendente'),
                cancelada: r.cancelada || false,
                motivoCancelamento: r.motivoCancelamento,
                resultadoDetalhado: r.resultadoDetalhado || [],
                observacoes: r.observacoes || '',
                createdAt: r.createdAt
            }));

            const aprovados = resultados.filter(r => r.nota && r.nota >= 7 && !r.cancelada).length;
            const reprovados = resultados.filter(r => r.nota && r.nota < 7 && !r.cancelada).length;
            const pendentes = resultados.filter(r => r.nota === null || r.nota === undefined).length;
            const cancelados = resultados.filter(r => r.cancelada).length;
            const notasValidas = resultados.filter(r => r.nota !== null && r.nota !== undefined && !r.cancelada).map(r => r.nota);
            const mediaGeral = notasValidas.length > 0
                ? (notasValidas.reduce((a, b) => a + b, 0) / notasValidas.length).toFixed(2)
                : '0.00';
            const taxaAprovacao = notasValidas.length > 0
                ? ((aprovados / notasValidas.length) * 100).toFixed(1)
                : '0.0';

            const estatisticas = {
                totalResultados: resultados.length,
                totalAlunos: new Set(resultados.map(r => r.alunoId)).size,
                totalProvas: new Set(resultados.map(r => r.provaId)).size,
                aprovados, reprovados, pendentes, cancelados, mediaGeral, taxaAprovacao,
                notasManuais: resultados.filter(r => r.tipoNota === 'manual').length,
                notasAutomaticas: resultados.filter(r => r.tipoNota === 'automatica').length
            };

            this.resultadosCompletos = resultados;
            this.resultadosFiltrados = resultados;
            this.paginaAtual = 1;
            this.itensPorPagina = 15;

            contentArea.innerHTML = this.renderResultadosCompleto(resultados, estatisticas);

            setTimeout(() => {
                const tbody = document.getElementById('tabelaResultadosBody');
                if (tbody) tbody.innerHTML = this.gerarLinhasResultados(resultados);
                this.inicializarGraficosResultados(this.prepararDadosGraficos(resultados));
                this.configurarEventosResultados();
                this.atualizarContadoresCards();
                this.atualizarTabelaPaginada();
            }, 100);
        } catch (error) {
            console.error('❌ Erro:', error);
            contentArea.innerHTML = this.renderErro(error.message);
        }
    },

    prepararDadosGraficos(resultados) {
        const provasMap = new Map();
        resultados.forEach(r => {
            if (!provasMap.has(r.provaTitulo)) provasMap.set(r.provaTitulo, 0);
            provasMap.set(r.provaTitulo, provasMap.get(r.provaTitulo) + 1);
        });
        const provasArray = Array.from(provasMap.entries()).sort((a, b) => b[1] - a[1]).slice(0, 8);

        const ultimos7Dias = [];
        const hoje = new Date();
        for (let i = 6; i >= 0; i--) {
            const data = new Date(hoje);
            data.setDate(data.getDate() - i);
            ultimos7Dias.push(data.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' }));
        }

        const resultadosPorDia = Array(7).fill(0);
        resultados.forEach(r => {
            const dataR = new Date(r.dataRealizacao);
            const diffDias = Math.floor((hoje - dataR) / (1000 * 60 * 60 * 24));
            if (diffDias >= 0 && diffDias < 7) resultadosPorDia[6 - diffDias]++;
        });

        return {
            provas: {
                labels: provasArray.map(p => p[0].length > 20 ? p[0].substring(0, 17) + '...' : p[0]),
                dados: provasArray.map(p => p[1])
            },
            evolucao: { labels: ultimos7Dias, dados: resultadosPorDia }
        };
    },

    renderResultadosCompleto(resultados, estatisticas) {
        return `
            <div class="resultados-container">
                <div class="resultados-header">
                    <div class="header-left">
                        <i class="fas fa-chart-line"></i>
                        <div>
                            <h2>Gestão de Resultados</h2>
                            <p>${resultados.length} ${resultados.length === 1 ? 'resultado' : 'resultados'}</p>
                        </div>
                    </div>
                    <div class="header-actions">
                        <button class="btn-header" onclick="adminSimples.exportarResultadosPDF()" title="PDF">
                            <i class="fas fa-file-pdf"></i> PDF
                        </button>
                        <button class="btn-header" onclick="adminSimples.exportarResultadosCSV()" title="CSV">
                            <i class="fas fa-file-csv"></i> CSV
                        </button>
                        <button class="btn-header" style="background:#10b981;color:white;border:none;"
                            onclick="adminSimples.liberarTodasNotas()" title="Liberar todas">
                            <i class="fas fa-lock-open"></i> Liberar Todas
                        </button>
                        <button class="btn-header refresh" onclick="adminSimples.carregarResultados()" title="Atualizar">
                            <i class="fas fa-sync-alt"></i> Atualizar
                        </button>
                    </div>
                </div>

                <div class="stats-grid">
                    <div class="stat-card primary" onclick="adminSimples.filtrarPorStatusAdmin('todos')">
                        <div class="stat-icon"><i class="fas fa-file-alt"></i></div>
                        <div class="stat-content">
                            <h3>Total</h3>
                            <div class="stat-number">${estatisticas.totalResultados}</div>
                            <div class="stat-details">
                                <span><i class="fas fa-users"></i> ${estatisticas.totalAlunos} alunos</span>
                                <span><i class="fas fa-tasks"></i> ${estatisticas.totalProvas} provas</span>
                            </div>
                        </div>
                    </div>
                    <div class="stat-card success" onclick="adminSimples.filtrarPorStatusAdmin('aprovado')">
                        <div class="stat-icon"><i class="fas fa-check-circle"></i></div>
                        <div class="stat-content">
                            <h3>Aprovados</h3>
                            <div class="stat-number">${estatisticas.aprovados}</div>
                            <div class="stat-details">
                                <span><i class="fas fa-percent"></i> ${estatisticas.taxaAprovacao}%</span>
                            </div>
                        </div>
                    </div>
                    <div class="stat-card danger" onclick="adminSimples.filtrarPorStatusAdmin('reprovado')">
                        <div class="stat-icon"><i class="fas fa-times-circle"></i></div>
                        <div class="stat-content">
                            <h3>Reprovados</h3>
                            <div class="stat-number">${estatisticas.reprovados}</div>
                            <div class="stat-details">
                                <span><i class="fas fa-chart-line"></i> Média: ${estatisticas.mediaGeral}</span>
                            </div>
                        </div>
                    </div>
                    <div class="stat-card warning" onclick="adminSimples.filtrarPorStatusAdmin('pendente')">
                        <div class="stat-icon"><i class="fas fa-clock"></i></div>
                        <div class="stat-content">
                            <h3>Pendentes</h3>
                            <div class="stat-number">${estatisticas.pendentes}</div>
                            <div class="stat-details">
                                <span><i class="fas fa-hourglass-half"></i> aguardando</span>
                            </div>
                        </div>
                    </div>
                    <div class="stat-card" style="background:white;border-radius:16px;padding:20px;
                        box-shadow:0 2px 8px rgba(0,0,0,0.05);display:flex;align-items:center;gap:20px;
                        cursor:pointer;" onclick="adminSimples.filtrarPorStatusAdmin('cancelado')">
                        <div class="stat-icon" style="width:60px;height:60px;border-radius:16px;
                            display:flex;align-items:center;justify-content:center;font-size:24px;color:white;
                            background:linear-gradient(135deg,#dc2626,#b91c1c);">
                            <i class="fas fa-ban"></i>
                        </div>
                        <div class="stat-content">
                            <h3 style="font-size:14px;color:#6c757d;margin-bottom:5px;">Canceladas</h3>
                            <div class="stat-number">${estatisticas.cancelados}</div>
                            <div class="stat-details">
                                <span><i class="fas fa-user-slash"></i> violações</span>
                            </div>
                        </div>
                    </div>
                </div>

                <div class="charts-row">
                    <div class="chart-card">
                        <h3><i class="fas fa-chart-bar"></i> Resultados por Prova</h3>
                        <canvas id="graficoProvas" style="width:100%;height:250px;"></canvas>
                    </div>
                    <div class="chart-card">
                        <h3><i class="fas fa-chart-line"></i> Últimos 7 Dias</h3>
                        <canvas id="graficoEvolucao" style="width:100%;height:250px;"></canvas>
                    </div>
                </div>

                <div class="filters-card">
                    <div class="filters-row" style="display:flex;gap:15px;flex-wrap:wrap;align-items:flex-end;">
                        <div class="filter-group" style="flex:2;">
                            <label style="display:block;font-size:12px;color:#6c757d;margin-bottom:5px;">
                                <i class="fas fa-search"></i> Buscar
                            </label>
                            <input type="text" id="searchResultados" placeholder="Aluno, prova, turma..."
                                class="filter-input"
                                style="width:100%;padding:8px 12px;border:1px solid #dee2e6;
                                       border-radius:8px;font-size:13px;"
                                onkeyup="adminSimples.filtrarTabelaResultados()">
                        </div>
                        <div class="filter-group" style="flex:1;">
                            <label style="display:block;font-size:12px;color:#6c757d;margin-bottom:5px;">
                                <i class="fas fa-filter"></i> Status
                            </label>
                            <select id="filtroStatusAdmin" class="filter-select"
                                style="width:100%;padding:8px 12px;border:1px solid #dee2e6;
                                       border-radius:8px;font-size:13px;"
                                onchange="adminSimples.filtrarTabelaResultados()">
                                <option value="todos">Todos</option>
                                <option value="aprovado">✅ Aprovados</option>
                                <option value="reprovado">❌ Reprovados</option>
                                <option value="pendente">⏳ Pendentes</option>
                                <option value="cancelado">🚫 Cancelados</option>
                            </select>
                        </div>
                        <div class="filter-group" style="flex:1;">
                            <label style="display:block;font-size:12px;color:#6c757d;margin-bottom:5px;">
                                <i class="fas fa-calendar"></i> Período
                            </label>
                            <select id="filtroPeriodo" class="filter-select"
                                style="width:100%;padding:8px 12px;border:1px solid #dee2e6;
                                       border-radius:8px;font-size:13px;"
                                onchange="adminSimples.filtrarTabelaResultados()">
                                <option value="todos">Todos</option>
                                <option value="hoje">Hoje</option>
                                <option value="semana">Esta semana</option>
                                <option value="mes">Este mês</option>
                            </select>
                        </div>
                        <div class="filter-group" style="flex:1;">
                            <label style="display:block;font-size:12px;color:#6c757d;margin-bottom:5px;">
                                <i class="fas fa-sort"></i> Ordenar
                            </label>
                            <select id="filtroOrdenacao" class="filter-select"
                                style="width:100%;padding:8px 12px;border:1px solid #dee2e6;
                                       border-radius:8px;font-size:13px;"
                                onchange="adminSimples.ordenarResultados()">
                                <option value="data_desc">Mais recentes</option>
                                <option value="data_asc">Mais antigos</option>
                                <option value="nome_asc">Aluno (A-Z)</option>
                                <option value="nome_desc">Aluno (Z-A)</option>
                                <option value="nota_desc">Maior nota</option>
                                <option value="nota_asc">Menor nota</option>
                            </select>
                        </div>
                        <button class="btn-clear-filters" onclick="adminSimples.limparFiltrosAdmin()"
                            style="padding:8px 16px;background:#6c757d;color:white;border:none;
                                   border-radius:8px;cursor:pointer;font-size:13px;
                                   display:flex;align-items:center;gap:5px;height:38px;">
                            <i class="fas fa-eraser"></i> Limpar
                        </button>
                    </div>
                </div>

                <div class="table-container" style="background:white;border-radius:16px;padding:20px;
                    box-shadow:0 2px 8px rgba(0,0,0,0.05);">
                    <div class="table-header" style="display:flex;justify-content:space-between;
                        align-items:center;margin-bottom:15px;">
                        <h3 style="margin:0;font-size:16px;color:#495057;">
                            <i class="fas fa-list"></i> Lista de Resultados
                        </h3>
                        <div class="table-info" style="color:#6c757d;font-size:13px;">
                            <span id="resultadosCount">${resultados.length}</span> registros
                        </div>
                    </div>
                    <div class="table-responsive" style="overflow-x:auto;">
                        <table class="data-table" style="width:100%;border-collapse:collapse;">
                            <thead>
                                <tr>
                                    <th style="background:#f8f9fa;padding:12px 16px;text-align:left;
                                        font-size:13px;font-weight:600;color:#495057;
                                        border-bottom:2px solid #dee2e6;">Aluno</th>
                                    <th style="background:#f8f9fa;padding:12px 16px;text-align:left;
                                        font-size:13px;font-weight:600;color:#495057;
                                        border-bottom:2px solid #dee2e6;">Email</th>
                                    <th style="background:#f8f9fa;padding:12px 16px;text-align:left;
                                        font-size:13px;font-weight:600;color:#495057;
                                        border-bottom:2px solid #dee2e6;">Prova</th>
                                    <th style="background:#f8f9fa;padding:12px 16px;text-align:left;
                                        font-size:13px;font-weight:600;color:#495057;
                                        border-bottom:2px solid #dee2e6;">Turma</th>
                                    <th style="background:#f8f9fa;padding:12px 16px;text-align:left;
                                        font-size:13px;font-weight:600;color:#495057;
                                        border-bottom:2px solid #dee2e6;">Data</th>
                                    <th style="background:#f8f9fa;padding:12px 16px;text-align:left;
                                        font-size:13px;font-weight:600;color:#495057;
                                        border-bottom:2px solid #dee2e6;">Nota</th>
                                    <th style="background:#f8f9fa;padding:12px 16px;text-align:left;
                                        font-size:13px;font-weight:600;color:#495057;
                                        border-bottom:2px solid #dee2e6;">Acertos</th>
                                    <th style="background:#f8f9fa;padding:12px 16px;text-align:left;
                                        font-size:13px;font-weight:600;color:#495057;
                                        border-bottom:2px solid #dee2e6;">Tempo</th>
                                    <th style="background:#f8f9fa;padding:12px 16px;text-align:left;
                                        font-size:13px;font-weight:600;color:#495057;
                                        border-bottom:2px solid #dee2e6;">Status</th>
                                    <th style="background:#f8f9fa;padding:12px 16px;text-align:left;
                                        font-size:13px;font-weight:600;color:#495057;
                                        border-bottom:2px solid #dee2e6;width:120px;">Ações</th>
                                </tr>
                            </thead>
                            <tbody id="tabelaResultadosBody"></tbody>
                        </table>
                    </div>
                    <div class="pagination-container" id="paginacao"
                        style="display:flex;justify-content:center;align-items:center;gap:15px;
                               margin-top:20px;padding-top:20px;border-top:1px solid #e9ecef;">
                        <button class="btn-pagination" onclick="adminSimples.paginaAnterior()" id="btnAnterior"
                            disabled
                            style="padding:8px 16px;border:1px solid #dee2e6;background:white;
                                   border-radius:6px;cursor:pointer;display:flex;align-items:center;gap:5px;">
                            <i class="fas fa-chevron-left"></i> Anterior
                        </button>
                        <span class="page-info" id="pageInfo" style="font-size:13px;color:#6c757d;">
                            Página 1 de 1
                        </span>
                        <button class="btn-pagination" onclick="adminSimples.proximaPagina()" id="btnProxima"
                            disabled
                            style="padding:8px 16px;border:1px solid #dee2e6;background:white;
                                   border-radius:6px;cursor:pointer;display:flex;align-items:center;gap:5px;">
                            Próxima <i class="fas fa-chevron-right"></i>
                        </button>
                    </div>
                </div>
            </div>

            <style>
                .resultados-container { padding:20px; max-width:1400px; margin:0 auto;
                    font-family:'Inter',-apple-system,sans-serif; }
                .resultados-header { display:flex; justify-content:space-between; align-items:center;
                    margin-bottom:25px; background:white; padding:20px 25px; border-radius:16px;
                    box-shadow:0 2px 8px rgba(0,0,0,0.05); }
                .header-left { display:flex; align-items:center; gap:15px; }
                .header-left i { font-size:32px; color:#0d6efd; background:#e7f3ff;
                    padding:12px; border-radius:12px; }
                .header-left h2 { margin:0; font-size:20px; color:#212529; }
                .header-left p { margin:5px 0 0; color:#6c757d; font-size:13px; }
                .header-actions { display:flex; gap:10px; }
                .btn-header { padding:8px 16px; border:1px solid #dee2e6; background:white;
                    border-radius:8px; cursor:pointer; display:flex; align-items:center;
                    gap:8px; font-size:13px; transition:all 0.3s; }
                .btn-header:hover { background:#f8f9fa; border-color:#0d6efd; color:#0d6efd; }
                .btn-header.refresh { background:#0d6efd; border-color:#0d6efd; color:white; }
                .stats-grid { display:grid; grid-template-columns:repeat(5,1fr);
                    gap:20px; margin-bottom:25px; }
                .stat-card { background:white; border-radius:16px; padding:20px;
                    box-shadow:0 2px 8px rgba(0,0,0,0.05); display:flex; align-items:center;
                    gap:20px; transition:all 0.3s; cursor:pointer; }
                .stat-card:hover { transform:translateY(-4px); box-shadow:0 8px 16px rgba(0,0,0,0.1); }
                .stat-card.primary .stat-icon { background:linear-gradient(135deg,#0d6efd,#0b5ed7); }
                .stat-card.success .stat-icon { background:linear-gradient(135deg,#198754,#157347); }
                .stat-card.danger .stat-icon { background:linear-gradient(135deg,#dc3545,#bb2d3b); }
                .stat-card.warning .stat-icon { background:linear-gradient(135deg,#ffc107,#ffb300); }
                .stat-icon { width:60px; height:60px; border-radius:16px; display:flex;
                    align-items:center; justify-content:center; font-size:28px; color:white; }
                .stat-content h3 { font-size:14px; color:#6c757d; margin-bottom:5px; }
                .stat-number { font-size:28px; font-weight:700; color:#212529; line-height:1.2; }
                .stat-details { display:flex; gap:12px; margin-top:5px; font-size:12px;
                    color:#6c757d; }
                .charts-row { display:grid; grid-template-columns:repeat(2,1fr);
                    gap:20px; margin-bottom:25px; }
                .chart-card { background:white; border-radius:16px; padding:20px;
                    box-shadow:0 2px 8px rgba(0,0,0,0.05); }
                .chart-card h3 { margin:0 0 15px; font-size:16px; color:#495057;
                    display:flex; align-items:center; gap:8px; }
                .filters-card { background:white; border-radius:16px; padding:20px;
                    margin-bottom:25px; box-shadow:0 2px 8px rgba(0,0,0,0.05); }
                .status-badge { padding:4px 10px; border-radius:30px; font-size:11px;
                    font-weight:600; display:inline-block; }
                .status-aprovado { background:#d4edda; color:#155724; }
                .status-reprovado { background:#f8d7da; color:#721c24; }
                .status-pendente { background:#fff3cd; color:#856404; }
                .status-cancelado { background:#fee2e2; color:#991b1b; }
                .nota-alta { color:#28a745; font-weight:600; }
                .nota-baixa { color:#dc3545; font-weight:600; }
                .action-buttons { display:flex; gap:5px; }
                .btn-icon { width:32px; height:32px; border:none; border-radius:6px;
                    background:transparent; color:#6c757d; cursor:pointer;
                    display:inline-flex; align-items:center; justify-content:center;
                    transition:all 0.2s; }
                .btn-icon:hover { background:#e9ecef; color:#0d6efd; }
                .btn-icon.edit:hover { color:#ffc107; }
                .btn-icon.delete:hover { color:#dc3545; }
                .badge-manual { background:#f59e0b; color:white; padding:2px 6px;
                    border-radius:4px; font-size:10px; margin-left:5px;
                    display:inline-flex; align-items:center; gap:3px; }
                .badge-automatica { background:#10b981; color:white; padding:2px 6px;
                    border-radius:4px; font-size:10px; margin-left:5px;
                    display:inline-flex; align-items:center; gap:3px; }
                @media (max-width:1200px) { .stats-grid { grid-template-columns:repeat(3,1fr); } }
                @media (max-width:768px) {
                    .stats-grid { grid-template-columns:1fr; }
                    .charts-row { grid-template-columns:1fr; }
                    .filters-row { flex-direction:column; }
                    .resultados-header { flex-direction:column; gap:15px; align-items:flex-start; }
                }
            </style>`;
    },

    atualizarContadoresCards() {
        if (!this.resultadosCompletos) return;
        const resultados = this.resultadosCompletos;

        let aprovados = 0, reprovados = 0, pendentes = 0, canceladas = 0;
        resultados.forEach(r => {
            if (r.cancelada === true) canceladas++;
            else if (r.nota === null || r.nota === undefined || r.notaLiberada === false) pendentes++;
            else if (r.nota >= 7) aprovados++;
            else reprovados++;
        });

        const statsNumbers = document.querySelectorAll('.stat-number');
        if (statsNumbers.length >= 5) {
            statsNumbers[0].textContent = resultados.length;
            statsNumbers[1].textContent = aprovados;
            statsNumbers[2].textContent = reprovados;
            statsNumbers[3].textContent = pendentes;
            if (statsNumbers[4]) statsNumbers[4].textContent = canceladas;
        }
    },

    gerarLinhasResultados(resultados) {
        if (!resultados || resultados.length === 0) {
            return `<tr><td colspan="10" style="text-align:center;padding:40px;">
                <i class="fas fa-chart-line" style="font-size:2rem;color:#dee2e6;
                    margin-bottom:10px;display:block;"></i>
                Nenhum resultado encontrado
            </td></tr>`;
        }

        return resultados.map(r => {
            const isCancelada = r.cancelada === true;
            const notaExibida = r.tipoNota === 'manual' ? r.notaManual : r.notaAutomatica;
            const notaLiberada = r.tipoNota === 'manual' ? r.notaManualLiberada : r.notaLiberada;

            let statusClass = '', statusText = '', statusIcon = '';
            if (isCancelada) {
                statusClass = 'status-cancelado'; statusText = 'Cancelada'; statusIcon = '🚫 ';
            } else if (notaExibida === null || notaExibida === undefined || !notaLiberada) {
                statusClass = 'status-pendente'; statusText = 'Aguardando'; statusIcon = '⏳ ';
            } else if (notaExibida >= 7) {
                statusClass = 'status-aprovado'; statusText = 'Aprovado'; statusIcon = '✅ ';
            } else {
                statusClass = 'status-reprovado'; statusText = 'Reprovado'; statusIcon = '❌ ';
            }

            let tipoNotaBadge = '';
            if (r.tipoNota === 'manual') {
                tipoNotaBadge = '<span class="badge-manual"><i class="fas fa-print"></i> Manual</span>';
            } else if (r.tipoNota === 'automatica' && r.notaAutomatica !== null) {
                tipoNotaBadge = '<span class="badge-automatica"><i class="fas fa-laptop-code"></i> Online</span>';
            }

            const notaExibir = (notaLiberada && notaExibida !== null) ? notaExibida.toFixed(2) : '-';
            let notaClass = '';
            if (notaLiberada && notaExibida !== null && !isCancelada) {
                if (notaExibida >= 7) notaClass = 'nota-alta';
                else if (notaExibida > 0) notaClass = 'nota-baixa';
            }

            const precisaLiberar = !isCancelada && notaExibida !== null && !notaLiberada;
            const data = r.dataRealizacao
                ? new Date(r.dataRealizacao).toLocaleDateString('pt-BR')
                : (r.createdAt ? new Date(r.createdAt).toLocaleDateString('pt-BR') : 'N/A');
            const percentual = r.total > 0 ? Math.round((r.acertos / r.total) * 100) : 0;

            return `
                <tr>
                    <td style="padding:12px 16px;border-bottom:1px solid #e9ecef;font-size:13px;">
                        <strong>${r.alunoNome || 'N/A'}</strong>
                        <div style="font-size:11px;color:#6c757d;">${r.alunoMatricula || ''}</div>
                    </td>
                    <td style="padding:12px 16px;border-bottom:1px solid #e9ecef;font-size:13px;color:#6c757d;">
                        ${r.alunoEmail || '-'}
                    </td>
                    <td style="padding:12px 16px;border-bottom:1px solid #e9ecef;font-size:13px;">
                        ${r.provaTitulo || 'N/A'}${tipoNotaBadge}
                    </td>
                    <td style="padding:12px 16px;border-bottom:1px solid #e9ecef;font-size:13px;">
                        ${r.alunoTurma || '-'}
                    </td>
                    <td style="padding:12px 16px;border-bottom:1px solid #e9ecef;font-size:13px;">
                        ${data}
                    </td>
                    <td style="padding:12px 16px;border-bottom:1px solid #e9ecef;font-size:13px;"
                        class="${notaClass}">
                        <strong>${notaExibir}</strong>
                        ${r.tipoNota === 'manual' ? '<span style="font-size:10px;color:#f59e0b;"> (Manual)</span>' : ''}
                    </td>
                    <td style="padding:12px 16px;border-bottom:1px solid #e9ecef;font-size:13px;">
                        ${r.acertos || 0}/${r.total || 0}
                        <span style="color:#6c757d;font-size:11px;">(${percentual}%)</span>
                    </td>
                    <td style="padding:12px 16px;border-bottom:1px solid #e9ecef;font-size:13px;">
                        ${this.formatarTempoResultado(r.tempoGasto, r.cancelada, r.status)}
                    </td>
                    <td style="padding:12px 16px;border-bottom:1px solid #e9ecef;font-size:13px;">
                        <span class="status-badge ${statusClass}">${statusIcon}${statusText}</span>
                    </td>
                    <td style="padding:12px 16px;border-bottom:1px solid #e9ecef;font-size:13px;">
                        <div class="action-buttons">
                            <button class="btn-icon" onclick="adminSimples.verResultadoDetalhado('${r.id}')" title="Detalhes">
                                <i class="fas fa-eye"></i>
                            </button>
                            <button class="btn-icon edit" onclick="adminSimples.editarResultado('${r.id}')" title="Editar">
                                <i class="fas fa-edit"></i>
                            </button>
                            ${precisaLiberar ? `
                                <button class="btn-icon" style="background:#10b981;color:white;"
                                    onclick="adminSimples.liberarNota('${r.id}')" title="Liberar nota">
                                    <i class="fas fa-lock-open"></i>
                                </button>` : ''}
                            ${isCancelada ? `
                                <button class="btn-icon" onclick="adminSimples.verDetalhesCancelamento('${r.id}')"
                                    title="Detalhes do cancelamento" style="color:#f59e0b;">
                                    <i class="fas fa-info-circle"></i>
                                </button>` : `
                                <button class="btn-icon" onclick="adminSimples.enviarLembrete('${r.id}')" title="Lembrete">
                                    <i class="fas fa-bell"></i>
                                </button>`}
                            <button class="btn-icon delete" onclick="adminSimples.excluirResultado('${r.id}')" title="Excluir">
                                <i class="fas fa-trash"></i>
                            </button>
                        </div>
                    </td>
                </tr>`;
        }).join('');
    },

    formatarTempoResultado(tempoGasto, cancelada = false, status = '') {
        if (cancelada || status === 'cancelada') {
            return '<span style="color:#dc2626;"><i class="fas fa-ban"></i> Cancelada</span>';
        }
        if (!tempoGasto || tempoGasto <= 0) {
            return '<span style="color:#6b7280;">—</span>';
        }
        const minutos = Math.round(tempoGasto);
        return `<span style="color:#1f2937;">${minutos} min</span>`;
    },

    atualizarTabelaPaginada() {
        const tbody = document.getElementById('tabelaResultadosBody');
        if (!tbody || !this.resultadosFiltrados) return;

        const inicio = (this.paginaAtual - 1) * this.itensPorPagina;
        const fim = inicio + this.itensPorPagina;
        const paginaResultados = this.resultadosFiltrados.slice(inicio, fim);
        tbody.innerHTML = this.gerarLinhasResultados(paginaResultados);

        const totalPaginas = Math.ceil(this.resultadosFiltrados.length / this.itensPorPagina) || 1;
        const pageInfo = document.getElementById('pageInfo');
        const resultadosCount = document.getElementById('resultadosCount');
        const btnAnterior = document.getElementById('btnAnterior');
        const btnProxima = document.getElementById('btnProxima');

        if (pageInfo) pageInfo.textContent = `Página ${this.paginaAtual} de ${totalPaginas}`;
        if (resultadosCount) resultadosCount.textContent = this.resultadosFiltrados.length;
        if (btnAnterior) btnAnterior.disabled = this.paginaAtual === 1;
        if (btnProxima) btnProxima.disabled = this.paginaAtual === totalPaginas;
    },

    inicializarGraficosResultados(dadosGraficos) {
        if (!window.Chart) { console.warn('Chart.js não encontrado'); return; }

        if (this.graficoProvas) this.graficoProvas.destroy();
        if (this.graficoEvolucao) this.graficoEvolucao.destroy();

        const ctxProvas = document.getElementById('graficoProvas')?.getContext('2d');
        if (ctxProvas && dadosGraficos.provas.labels.length > 0) {
            this.graficoProvas = new Chart(ctxProvas, {
                type: 'bar',
                data: {
                    labels: dadosGraficos.provas.labels,
                    datasets: [{
                        data: dadosGraficos.provas.dados,
                        backgroundColor: '#0d6efd',
                        borderRadius: 5
                    }]
                },
                options: {
                    responsive: true, maintainAspectRatio: false,
                    plugins: { legend: { display: false } },
                    scales: { y: { beginAtZero: true, ticks: { stepSize: 1 } } }
                }
            });
        }

        const ctxEvolucao = document.getElementById('graficoEvolucao')?.getContext('2d');
        if (ctxEvolucao) {
            this.graficoEvolucao = new Chart(ctxEvolucao, {
                type: 'line',
                data: {
                    labels: dadosGraficos.evolucao.labels,
                    datasets: [{
                        data: dadosGraficos.evolucao.dados,
                        borderColor: '#198754',
                        backgroundColor: 'rgba(25,135,84,0.1)',
                        borderWidth: 3, tension: 0.4, fill: true,
                        pointBackgroundColor: '#198754',
                        pointBorderColor: 'white', pointBorderWidth: 2, pointRadius: 4
                    }]
                },
                options: {
                    responsive: true, maintainAspectRatio: false,
                    plugins: { legend: { display: false } },
                    scales: { y: { beginAtZero: true, ticks: { stepSize: 1 } } }
                }
            });
        }
    },

    async liberarNota(resultadoId) {
        try {
            const resultado = this.resultadosCompletos?.find(r => r.id === resultadoId);
            if (!resultado) { this.showToast('❌ Resultado não encontrado', 'error'); return; }

            const confirmar = await this.confirmar(
                '✅ Liberar Nota',
                `Liberar a nota <strong>${resultado.nota}</strong> para <strong>${resultado.alunoNome}</strong>?`
            );
            if (!confirmar) return;

            this.showToast('🔄 Liberando...', 'info');
            const token = localStorage.getItem('auth_token');

            const response = await fetch(`/api/admin/resultados/${resultadoId}`, {
                method: 'PUT',
                headers: {
                    'Authorization': `Bearer ${token}`,
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({
                    nota: resultado.nota,
                    acertos: resultado.acertos,
                    total: resultado.total,
                    tempoGasto: resultado.tempoGasto,
                    observacoes: resultado.observacoes,
                    notaLiberada: true
                })
            });
            const data = await response.json();

            if (data.success) {
                resultado.notaLiberada = true;
                this.showToast('✅ Nota liberada!', 'success');
                this.filtrarTabelaResultados();
                this.atualizarContadoresCards();
            } else {
                throw new Error(data.error || 'Erro');
            }
        } catch (error) {
            console.error('❌ Erro:', error);
            this.showToast('❌ ' + error.message, 'error');
        }
    },

    async liberarTodasNotas() {
        const pendentes = this.resultadosCompletos?.filter(r =>
            !((r.nota === 0 && r.status === 'pendente') || r.cancelada === true || r.motivoCancelamento) &&
            r.nota !== null && r.notaLiberada === false
        );

        if (!pendentes || pendentes.length === 0) {
            this.showToast('ℹ️ Nenhuma nota pendente', 'info');
            return;
        }

        const confirmar = await this.confirmar(
            '📢 Liberar Todas as Notas',
            `Liberar <strong>${pendentes.length} nota(s)</strong> pendente(s)?<br><br>
            Cada aluno receberá uma notificação.`
        );
        if (!confirmar) return;

        this.showToast(`🔄 Liberando ${pendentes.length} notas...`, 'info');
        const token = localStorage.getItem('auth_token');
        let sucessos = 0, erros = 0;

        for (const resultado of pendentes) {
            try {
                const response = await fetch(`/api/admin/resultados/${resultado.id}`, {
                    method: 'PUT',
                    headers: {
                        'Authorization': `Bearer ${token}`,
                        'Content-Type': 'application/json'
                    },
                    body: JSON.stringify({
                        nota: resultado.nota,
                        acertos: resultado.acertos,
                        total: resultado.total,
                        tempoGasto: resultado.tempoGasto,
                        observacoes: resultado.observacoes,
                        notaLiberada: true
                    })
                });
                const data = await response.json();
                if (data.success) {
                    resultado.notaLiberada = true;
                    sucessos++;
                } else erros++;
            } catch (error) {
                console.error('Erro:', error);
                erros++;
            }
        }

        this.showToast(`✅ ${sucessos} liberadas, ${erros} erros`, 'success');
        this.filtrarTabelaResultados();
        this.atualizarContadoresCards();
    },

    filtrarTabelaResultados() {
        if (!this.resultadosCompletos) return;

        const search = document.getElementById('searchResultados')?.value.toLowerCase() || '';
        const status = document.getElementById('filtroStatusAdmin')?.value || 'todos';
        const periodo = document.getElementById('filtroPeriodo')?.value || 'todos';
        const agora = new Date();

        this.resultadosFiltrados = this.resultadosCompletos.filter(r => {
            const matchSearch = search === '' ||
                (r.alunoNome && r.alunoNome.toLowerCase().includes(search)) ||
                (r.alunoEmail && r.alunoEmail.toLowerCase().includes(search)) ||
                (r.provaTitulo && r.provaTitulo.toLowerCase().includes(search)) ||
                (r.alunoTurma && r.alunoTurma.toLowerCase().includes(search)) ||
                (r.alunoMatricula && r.alunoMatricula.toLowerCase().includes(search));

            let matchStatus = true;
            const isCancelada = (r.nota === 0 && r.status === 'pendente') ||
                                r.cancelada === true || r.motivoCancelamento;

            if (status !== 'todos') {
                if (status === 'aprovado') matchStatus = !isCancelada && r.nota && r.nota >= 7 && r.notaLiberada === true;
                else if (status === 'reprovado') matchStatus = !isCancelada && r.nota && r.nota < 7 && r.notaLiberada === true;
                else if (status === 'pendente') matchStatus = !isCancelada && r.nota !== null && r.nota !== undefined && r.notaLiberada === false;
                else if (status === 'cancelado') matchStatus = isCancelada;
            }

            let matchPeriodo = true;
            if (periodo !== 'todos') {
                const dataR = new Date(r.dataRealizacao || r.createdAt);
                if (periodo === 'hoje') matchPeriodo = dataR.toDateString() === agora.toDateString();
                else if (periodo === 'semana') {
                    const umaSemana = new Date(agora - 7 * 24 * 60 * 60 * 1000);
                    matchPeriodo = dataR >= umaSemana;
                } else if (periodo === 'mes') {
                    const umMes = new Date(agora);
                    umMes.setMonth(umMes.getMonth() - 1);
                    matchPeriodo = dataR >= umMes;
                }
            }

            return matchSearch && matchStatus && matchPeriodo;
        });

        this.paginaAtual = 1;
        this.atualizarTabelaPaginada();
        this.atualizarContadoresCards();
    },

    ordenarResultados() {
        if (!this.resultadosFiltrados) return;
        const ordenacao = document.getElementById('filtroOrdenacao')?.value || 'data_desc';

        switch (ordenacao) {
            case 'data_desc': this.resultadosFiltrados.sort((a, b) => new Date(b.dataRealizacao) - new Date(a.dataRealizacao)); break;
            case 'data_asc': this.resultadosFiltrados.sort((a, b) => new Date(a.dataRealizacao) - new Date(b.dataRealizacao)); break;
            case 'nome_asc': this.resultadosFiltrados.sort((a, b) => a.alunoNome.localeCompare(b.alunoNome)); break;
            case 'nome_desc': this.resultadosFiltrados.sort((a, b) => b.alunoNome.localeCompare(a.alunoNome)); break;
            case 'nota_desc': this.resultadosFiltrados.sort((a, b) => (b.nota || 0) - (a.nota || 0)); break;
            case 'nota_asc': this.resultadosFiltrados.sort((a, b) => (a.nota || 0) - (b.nota || 0)); break;
        }
        this.paginaAtual = 1;
        this.atualizarTabelaPaginada();
    },

    filtrarPorStatusAdmin(status) {
        const select = document.getElementById('filtroStatusAdmin');
        if (select) {
            select.value = status;
            this.filtrarTabelaResultados();
        }
    },

    limparFiltrosAdmin() {
        document.getElementById('searchResultados').value = '';
        document.getElementById('filtroStatusAdmin').value = 'todos';
        document.getElementById('filtroPeriodo').value = 'todos';
        document.getElementById('filtroOrdenacao').value = 'data_desc';
        this.filtrarTabelaResultados();
    },

    paginaAnterior() {
        if (this.paginaAtual > 1) { this.paginaAtual--; this.atualizarTabelaPaginada(); }
    },

    proximaPagina() {
        const totalPaginas = Math.ceil(this.resultadosFiltrados.length / this.itensPorPagina);
        if (this.paginaAtual < totalPaginas) { this.paginaAtual++; this.atualizarTabelaPaginada(); }
    },

    configurarEventosResultados() {
        console.log('🔧 Configurando eventos de resultados...');

        const searchInput = document.getElementById('searchResultados');
        if (searchInput) {
            const newSearch = searchInput.cloneNode(true);
            searchInput.parentNode.replaceChild(newSearch, searchInput);
            newSearch.addEventListener('input', () => this.filtrarTabelaResultados());
        }
        ['filtroStatusAdmin', 'filtroPeriodo'].forEach(id => {
            const el = document.getElementById(id);
            if (el) {
                const newEl = el.cloneNode(true);
                el.parentNode.replaceChild(newEl, el);
                newEl.addEventListener('change', () => this.filtrarTabelaResultados());
            }
        });
        const filtroOrdenacao = document.getElementById('filtroOrdenacao');
        if (filtroOrdenacao) {
            const newEl = filtroOrdenacao.cloneNode(true);
            filtroOrdenacao.parentNode.replaceChild(newEl, filtroOrdenacao);
            newEl.addEventListener('change', () => this.ordenarResultados());
        }
    },

    async verResultadoDetalhado(resultadoId) {
        const resultado = this.resultadosCompletos?.find(r => r.id === resultadoId);
        if (!resultado) { this.showToast('❌ Resultado não encontrado', 'error'); return; }
        if (resultado.cancelada === true) {
            this.showToast('ℹ️ Use o ícone de informações', 'info');
            return;
        }

        const dataRealizacao = resultado.dataRealizacao || resultado.createdAt;
        const data = dataRealizacao ? new Date(dataRealizacao).toLocaleString('pt-BR', {
            day: '2-digit', month: '2-digit', year: 'numeric',
            hour: '2-digit', minute: '2-digit'
        }) : 'N/A';

        const percentual = resultado.total > 0
            ? ((resultado.acertos / resultado.total) * 100).toFixed(1)
            : '0.0';

        let statusClass = '', statusText = '', statusColor = '', statusIcon = '';
        if (resultado.nota !== null && resultado.nota !== undefined) {
            if (resultado.nota >= 7) {
                statusClass = 'status-aprovado'; statusText = 'Aprovado';
                statusColor = '#28a745'; statusIcon = '✅ ';
            } else {
                statusClass = 'status-reprovado'; statusText = 'Reprovado';
                statusColor = '#dc3545'; statusIcon = '❌ ';
            }
        } else {
            statusClass = 'status-pendente'; statusText = 'Aguardando';
            statusColor = '#ffc107'; statusIcon = '⏳ ';
        }

        let questoesHtml = '';
        if (resultado.resultadoDetalhado && resultado.resultadoDetalhado.length > 0) {
            questoesHtml = '<div style="margin-top:20px;"><h4>📋 Detalhamento</h4>';
            resultado.resultadoDetalhado.forEach((q, index) => {
                const correto = q.correto === true;
                questoesHtml += `
                    <div style="background:${correto ? '#d4edda' : '#f8d7da'};padding:15px;
                        border-radius:8px;margin-bottom:10px;border-left:4px solid ${correto ? '#28a745' : '#dc3545'};">
                        <div style="display:flex;justify-content:space-between;margin-bottom:5px;">
                            <strong>Questão ${index + 1}</strong>
                            <span style="color:${correto ? '#28a745' : '#dc3545'};">
                                ${correto ? '✓ Correta' : '✗ Incorreta'}
                            </span>
                        </div>
                        <p style="margin:5px 0;font-size:14px;">${q.pergunta || ''}</p>
                        <p style="margin:3px 0;"><strong>Sua resposta:</strong> <span style="color:${correto ? '#28a745' : '#dc3545'};">${q.respostaAluno || '-'}</span></p>
                        <p style="margin:3px 0;"><strong>Correta:</strong> <span style="color:#28a745;">${q.respostaCorreta || '-'}</span></p>
                        ${q.explicacao ? `<p style="margin:8px 0 0;color:#6c757d;font-size:13px;background:#f8f9fa;padding:8px;border-radius:4px;"><i class="fas fa-lightbulb" style="color:#ffc107;"></i> ${q.explicacao}</p>` : ''}
                    </div>`;
            });
            questoesHtml += '</div>';
        }

        const html = `
            <div style="padding:25px;max-height:70vh;overflow-y:auto;">
                <div style="text-align:center;margin-bottom:25px;">
                    <div style="width:100px;height:100px;background:linear-gradient(135deg,#667eea,#764ba2);
                        border-radius:50%;display:flex;align-items:center;justify-content:center;
                        margin:0 auto 15px;">
                        <span style="font-size:40px;color:white;font-weight:bold;">
                            ${resultado.alunoNome ? resultado.alunoNome.charAt(0).toUpperCase() : 'A'}
                        </span>
                    </div>
                    <h2 style="margin:0;color:#1f2937;font-size:24px;">${resultado.alunoNome || 'Aluno'}</h2>
                    <p style="color:#6b7280;margin:5px 0;">
                        <i class="fas fa-envelope"></i> ${resultado.alunoEmail || 'Email não cadastrado'}
                    </p>
                    <p style="color:#6b7280;font-size:13px;margin:5px 0;">
                        <i class="fas fa-id-card"></i> ${resultado.alunoMatricula || 'Sem matrícula'} •
                        <i class="fas fa-school"></i> ${resultado.alunoTurma || 'Sem turma'}
                    </p>
                    <div style="margin-top:10px;">
                        <span style="display:inline-block;padding:6px 15px;border-radius:30px;
                            font-size:13px;font-weight:600;background:${statusClass === 'status-aprovado' ? '#d4edda' :
                            statusClass === 'status-reprovado' ? '#f8d7da' : '#fff3cd'};
                            color:${statusColor};border:1px solid ${statusColor}40;">
                            ${statusIcon}${statusText}
                        </span>
                    </div>
                </div>

                <div style="background:linear-gradient(135deg,#f8fafc,#f1f5f9);border-radius:12px;
                    padding:20px;margin-bottom:20px;border:1px solid #e2e8f0;">
                    <h3 style="margin:0 0 15px;font-size:16px;color:#334155;">
                        <i class="fas fa-file-alt" style="color:#667eea;"></i> Prova
                    </h3>
                    <div style="display:grid;grid-template-columns:repeat(2,1fr);gap:15px;">
                        <div>
                            <div style="font-size:12px;color:#64748b;margin-bottom:4px;">Prova</div>
                            <div style="font-size:16px;font-weight:600;color:#1e293b;">
                                ${resultado.provaTitulo || 'Prova'}
                            </div>
                        </div>
                        <div>
                            <div style="font-size:12px;color:#64748b;margin-bottom:4px;">Data</div>
                            <div style="font-size:14px;color:#334155;">${data}</div>
                        </div>
                    </div>
                </div>

                <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:15px;margin-bottom:20px;">
                    <div style="text-align:center;background:#f8fafc;padding:20px;border-radius:12px;
                        border:1px solid #e2e8f0;">
                        <div style="font-size:32px;font-weight:700;
                            color:${resultado.nota !== null ? (resultado.nota >= 7 ? '#10b981' : '#ef4444') : '#94a3b8'};">
                            ${resultado.nota !== null ? resultado.nota.toFixed(2) : '-'}
                        </div>
                        <div style="font-size:12px;color:#64748b;margin-top:5px;">Nota Final</div>
                    </div>
                    <div style="text-align:center;background:#f8fafc;padding:20px;border-radius:12px;
                        border:1px solid #e2e8f0;">
                        <div style="font-size:32px;font-weight:700;color:#1e293b;">
                            ${resultado.acertos || 0}/${resultado.total || 0}
                        </div>
                        <div style="font-size:12px;color:#64748b;margin-top:5px;">Acertos • ${percentual}%</div>
                    </div>
                    <div style="text-align:center;background:#f8fafc;padding:20px;border-radius:12px;
                        border:1px solid #e2e8f0;">
                        <div style="font-size:32px;font-weight:700;color:#1e293b;">
                            ${resultado.tempoGasto ? Math.round(resultado.tempoGasto / 60) : 0}
                        </div>
                        <div style="font-size:12px;color:#64748b;margin-top:5px;">Tempo (min)</div>
                    </div>
                </div>

                ${resultado.observacoes ? `
                    <div style="background:#fef9c3;border-left:4px solid #f59e0b;border-radius:8px;
                        padding:15px;margin-bottom:20px;">
                        <div style="display:flex;align-items:center;gap:8px;margin-bottom:8px;">
                            <i class="fas fa-pencil-alt" style="color:#f59e0b;"></i>
                            <span style="font-weight:600;color:#92400e;">Observações</span>
                        </div>
                        <p style="margin:0;color:#78350f;font-size:14px;">${resultado.observacoes}</p>
                    </div>` : ''}

                ${questoesHtml}
            </div>`;

        this.abrirModal('<i class="fas fa-eye" style="color:#667eea;"></i> Detalhes do Resultado', html, false);
    },

    async editarResultado(resultadoId) {
        const resultado = this.resultadosCompletos?.find(r => r.id === resultadoId);
        if (!resultado) return;

        const html = `
            <div style="padding:25px;">
                <h3 style="margin:0 0 20px;">Editar - ${resultado.alunoNome}</h3>
                <div style="background:#f8f9fa;padding:15px;border-radius:10px;margin-bottom:20px;">
                    <p><strong>Prova:</strong> ${resultado.provaTitulo}</p>
                    <p><strong>Data:</strong> ${new Date(resultado.dataRealizacao).toLocaleString('pt-BR')}</p>
                </div>
                <div style="margin-bottom:20px;">
                    <label style="display:block;margin-bottom:5px;font-weight:600;">Nota (0-10)</label>
                    <input type="number" id="editNota" min="0" max="10" step="0.1" value="${resultado.nota || 0}"
                        style="width:100%;padding:10px;border:2px solid #dee2e6;border-radius:8px;">
                </div>
                <div style="margin-bottom:20px;">
                    <label style="display:block;margin-bottom:5px;font-weight:600;">Acertos</label>
                    <input type="number" id="editAcertos" min="0" max="${resultado.total || 10}"
                        value="${resultado.acertos}"
                        style="width:100%;padding:10px;border:2px solid #dee2e6;border-radius:8px;">
                </div>
                <div style="margin-bottom:20px;">
                    <label style="display:block;margin-bottom:5px;font-weight:600;">Total de Questões</label>
                    <input type="number" id="editTotal" min="1" value="${resultado.total || 10}"
                        style="width:100%;padding:10px;border:2px solid #dee2e6;border-radius:8px;">
                </div>
                <div style="margin-bottom:20px;">
                    <label style="display:block;margin-bottom:5px;font-weight:600;">Tempo (min)</label>
                    <input type="number" id="editTempo" min="0"
                        value="${Math.round(resultado.tempoGasto / 60) || 0}"
                        style="width:100%;padding:10px;border:2px solid #dee2e6;border-radius:8px;">
                </div>
                <div style="margin-bottom:20px;">
                    <label style="display:block;margin-bottom:5px;font-weight:600;">Observações</label>
                    <textarea id="editObservacoes" rows="3"
                        style="width:100%;padding:10px;border:2px solid #dee2e6;border-radius:8px;">${resultado.observacoes || ''}</textarea>
                </div>
            </div>`;

        this.abrirModal(
            '<i class="fas fa-edit"></i> Editar Resultado',
            html,
            true,
            () => this.salvarEdicaoResultado(resultadoId)
        );
    },

    async salvarEdicaoResultado(resultadoId) {
        try {
            const resultado = this.resultadosCompletos?.find(r => r.id === resultadoId);
            if (!resultado) { this.showToast('❌ Resultado não encontrado', 'error'); return; }

            const isCancelada = (resultado.nota === 0 && resultado.status === 'pendente') ||
                                resultado.cancelada === true || resultado.motivoCancelamento;
            if (isCancelada) { this.showToast('❌ Resultados cancelados não podem ser editados', 'error'); return; }

            const novaNota = parseFloat(document.getElementById('editNota')?.value);
            const novoTotal = parseInt(document.getElementById('editTotal')?.value);
            const novoTempo = parseInt(document.getElementById('editTempo')?.value) * 60;
            const novasObservacoes = document.getElementById('editObservacoes')?.value;
            const novosAcertos = Math.round((novaNota / 10) * novoTotal);

            if (isNaN(novaNota) || novaNota < 0 || novaNota > 10) {
                this.showToast('❌ Nota inválida', 'error');
                return;
            }
            if (isNaN(novoTotal) || novoTotal < 1) {
                this.showToast('❌ Total inválido', 'error');
                return;
            }

            this.showToast('💾 Salvando...', 'info');
            const token = localStorage.getItem('auth_token');

            const response = await fetch(`/api/admin/resultados/${resultadoId}`, {
                method: 'PUT',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${token}`
                },
                body: JSON.stringify({
                    nota: novaNota,
                    acertos: novosAcertos,
                    total: novoTotal,
                    tempoGasto: novoTempo,
                    observacoes: novasObservacoes,
                    notaLiberada: true
                })
            });
            const data = await response.json();
            if (!response.ok) throw new Error(data.error || `Erro ${response.status}`);
            if (!data.success) throw new Error(data.error || 'Erro');

            this.showToast('✅ Resultado atualizado!', 'success');
            this.fecharModal();
            this.filtrarTabelaResultados();
            this.atualizarContadoresCards();
        } catch (error) {
            console.error('❌ Erro:', error);
            this.showToast('❌ ' + error.message, 'error');
        }
    },

    async excluirResultado(resultadoId) {
        const resultado = this.resultadosCompletos?.find(r => r.id === resultadoId);
        if (!resultado) return;

        const confirmar = await this.confirmar(
            '🗑️ Excluir Resultado',
            `Excluir PERMANENTEMENTE o resultado de <strong>${resultado.alunoNome}</strong> na prova <strong>${resultado.provaTitulo}</strong>?<br><br>
            <span style="color:#dc3545;">⚠️ Esta ação não pode ser desfeita!</span>`
        );
        if (!confirmar) return;

        try {
            this.showToast('🔄 Excluindo...', 'info');
            const token = localStorage.getItem('auth_token');
            const response = await fetch(`/api/admin/resultados/${resultadoId}`, {
                method: 'DELETE',
                headers: {
                    'Authorization': `Bearer ${token}`,
                    'Content-Type': 'application/json'
                }
            });
            const data = await response.json();
            if (data.success) {
                await this.carregarResultados();
                this.showToast(data.message || '✅ Registro excluído!', 'success');
            } else {
                throw new Error(data.error || 'Erro');
            }
        } catch (error) {
            console.error('❌ Erro:', error);
            this.showToast('❌ ' + error.message, 'error');
        }
    },

    async enviarLembrete(resultadoId) {
        try {
            const token = localStorage.getItem('auth_token');
            const resultado = this.resultadosCompletos?.find(r => r.id === resultadoId);
            if (!resultado) { this.showToast('❌ Resultado não encontrado', 'error'); return; }

            const confirmar = await this.confirmar(
                '📧 Enviar Lembrete',
                `Enviar lembrete para <strong>${resultado.alunoNome}</strong> sobre <strong>${resultado.provaTitulo}</strong>?`
            );
            if (!confirmar) return;

            this.showToast('📧 Enviando...', 'info');

            const notificacaoResponse = await fetch('/api/notificacoes', {
                method: 'POST',
                headers: {
                    'Authorization': `Bearer ${token}`,
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({
                    usuarioId: resultado.alunoId,
                    tipo: 'sistema',
                    titulo: '📝 Lembrete de Prova',
                    mensagem: `Lembrete sobre a prova "${resultado.provaTitulo}".`,
                    icone: '📧',
                    cor: '#3b82f6',
                    prioridade: 1,
                    dados: { tipo: 'lembrete', provaId: resultado.provaId, resultadoId }
                })
            });
            const notifData = await notificacaoResponse.json();
            if (!notifData.success) throw new Error(notifData.error || 'Erro');

            this.showToast('✅ Lembrete enviado!', 'success');
        } catch (error) {
            console.error('❌ Erro:', error);
            this.showToast('❌ ' + error.message, 'error');
        }
    },

    async verDetalhesCancelamento(resultadoId) {
        try {
            const resultado = this.resultadosCompletos?.find(r => r.id === resultadoId);
            if (!resultado) { this.showToast('❌ Resultado não encontrado', 'error'); return; }

            const isCancelada = (resultado.nota === 0 && resultado.status === 'pendente') ||
                                resultado.cancelada === true || resultado.motivoCancelamento;
            if (!isCancelada) { this.showToast('❌ Este resultado não foi cancelado', 'error'); return; }

            this.showToast('🔄 Carregando...', 'info');

            const motivo = resultado.motivoCancelamento || '';
            const motivoLower = motivo.toLowerCase();
            const palavrasViolacao = ['violação', 'violacao', 'violou', 'multiplas', 'múltiplas',
                'regras', 'trapaça', 'trapaca', 'fraude', 'atalho', 'f5', 'refresh', 'saiu'];
            const isViolacao = palavrasViolacao.some(p => motivoLower.includes(p)) || resultado.flagViolacao === true;

            const tipo = isViolacao ? 'violacao' : 'prazo';
            const config = {
                'violacao': { cor: '#dc2626', corFundo: '#fee2e2', icone: 'user-slash', titulo: 'CANCELADA - VIOLAÇÃO DAS REGRAS' },
                'prazo': { cor: '#f59e0b', corFundo: '#fef3c7', icone: 'clock', titulo: 'CANCELADA - PRAZO EXPIRADO' }
            }[tipo];

            const dataCancelamento = new Date(resultado.dataRealizacao || resultado.createdAt || new Date());
            const dataFormatada = dataCancelamento.toLocaleString('pt-BR');

            const html = `
                <div style="padding:20px;max-height:70vh;overflow-y:auto;">
                    <div style="text-align:center;margin-bottom:20px;">
                        <div style="width:70px;height:70px;background:${config.corFundo};border-radius:50%;
                            display:flex;align-items:center;justify-content:center;margin:0 auto 15px;
                            border:3px solid ${config.cor};">
                            <i class="fas fa-${config.icone}" style="font-size:30px;color:${config.cor};"></i>
                        </div>
                        <h2 style="color:${config.cor};margin:0;font-size:1.5rem;">${config.titulo}</h2>
                    </div>

                    <div style="background:#f8fafc;border-radius:12px;padding:20px;margin-bottom:20px;
                        border:1px solid #e5e7eb;">
                        <div style="display:grid;grid-template-columns:1fr 1fr;gap:15px;">
                            <div>
                                <div style="font-size:12px;color:#6b7280;margin-bottom:4px;">Prova</div>
                                <div style="font-weight:600;color:#1f2937;">${resultado.provaTitulo || 'N/I'}</div>
                            </div>
                            <div>
                                <div style="font-size:12px;color:#6b7280;margin-bottom:4px;">Aluno</div>
                                <div style="font-weight:600;color:#1f2937;">${resultado.alunoNome || 'N/I'}</div>
                            </div>
                            <div>
                                <div style="font-size:12px;color:#6b7280;margin-bottom:4px;">Data</div>
                                <div style="font-weight:600;color:#1f2937;">${dataFormatada}</div>
                            </div>
                            <div>
                                <div style="font-size:12px;color:#6b7280;margin-bottom:4px;">Nota atribuída</div>
                                <div style="font-weight:600;color:${config.cor};">
                                    ${resultado.nota?.toFixed(2) || '0.00'}
                                </div>
                            </div>
                        </div>
                        <div style="margin-top:15px;padding-top:15px;border-top:1px solid #e5e7eb;">
                            <div style="font-size:12px;color:#6b7280;margin-bottom:4px;">Motivo</div>
                            <div style="background:white;padding:12px;border-radius:8px;
                                border:1px solid #e5e7eb;color:#374151;">
                                "${resultado.motivoCancelamento || 'Motivo não especificado'}"
                            </div>
                        </div>
                    </div>

                    <div style="background:#f0f9ff;border-radius:12px;padding:15px;
                        border-left:4px solid #3b82f6;">
                        <div style="display:flex;align-items:center;gap:10px;color:#1e40af;">
                            <i class="fas fa-info-circle"></i>
                            <span style="font-weight:500;">Professor notificado automaticamente</span>
                        </div>
                    </div>
                </div>`;

            this.abrirModal(
                `<i class="fas fa-info-circle" style="color:${config.cor};"></i> Detalhes do Cancelamento`,
                html,
                false
            );
        } catch (error) {
            console.error('❌ Erro:', error);
            this.showToast('❌ Erro ao carregar detalhes', 'error');
        }
    },

    renderSemResultados() {
        return `
            <div style="text-align:center;padding:80px;background:white;border-radius:16px;">
                <i class="fas fa-chart-line" style="font-size:64px;color:#dee2e6;margin-bottom:20px;"></i>
                <h2 style="color:#495057;margin-bottom:10px;">Nenhum resultado</h2>
                <p style="color:#6c757d;margin-bottom:25px;">Ainda não há resultados de provas.</p>
                <button onclick="adminSimples.carregarResultados()"
                    style="background:#0d6efd;color:white;border:none;padding:12px 30px;
                           border-radius:8px;cursor:pointer;font-size:14px;">
                    <i class="fas fa-sync-alt"></i> Atualizar
                </button>
            </div>`;
    },

    renderErro(error) {
        return `
            <div style="text-align:center;padding:80px;background:white;border-radius:16px;">
                <i class="fas fa-exclamation-triangle" style="font-size:64px;color:#dc3545;margin-bottom:20px;"></i>
                <h2 style="color:#721c24;margin-bottom:10px;">Erro ao carregar resultados</h2>
                <p style="color:#6c757d;margin-bottom:25px;">${error}</p>
                <button onclick="adminSimples.carregarResultados()"
                    style="background:#0d6efd;color:white;border:none;padding:12px 30px;
                           border-radius:8px;cursor:pointer;font-size:14px;">
                    <i class="fas fa-sync-alt"></i> Tentar novamente
                </button>
            </div>`;
    },
};
