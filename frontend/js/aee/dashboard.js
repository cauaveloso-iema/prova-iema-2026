// frontend/js/aee/dashboard.js (extraído de aee-module.js)
// Requer js/aee-module.js carregado antes.

Object.assign(window.AeeModule, {

    async carregarDashboard() {
        const pane = this.safeGet('aeePaneDashboard');
        if (!pane) return;

        pane.innerHTML = `
            <div class="text-center py-5">
                <div class="aee-loading"></div>
                <p class="mt-3 text-muted">Carregando dashboard...</p>
            </div>
        `;

        try {
            const response = await fetch('/api/aee/dashboard', {
                headers: { 'Authorization': `Bearer ${this.getToken()}` }
            });
            const data = await response.json();

            if (!data.success) throw new Error(data.error || 'Erro ao carregar');

            const d = data.dashboard;

            if (d.filtrosDisponiveis) {
                this.filtrosDisponiveis.condicoes = d.filtrosDisponiveis.condicoes || [];
                this.filtrosDisponiveis.turmas = d.filtrosDisponiveis.turmas || [];
                this.filtrosDisponiveis.cursos = d.filtrosDisponiveis.cursos || [];
            }

            // Limpa a lista de distribuição para exibição correta
            const listaCondicoes = d.distribuicaoCondicoes.map(c => {
                let labelLimpa = c.label || 'Não especificada';
                if (labelLimpa.toLowerCase().startsWith('outra - ')) {
                    labelLimpa = labelLimpa.substring(8).trim();
                } else if (labelLimpa.toLowerCase() === 'outra') {
                    labelLimpa = 'Outra Condição';
                }
                return { ...c, labelLimpa };
            });

            pane.innerHTML = `
                <div class="aee-stats-grid">
                    <div class="aee-stat-card" style="background: linear-gradient(135deg, #6366f1, #8b5cf6);">
                        <div class="aee-stat-icon"><i class="fas fa-users"></i></div>
                        <div class="aee-stat-value">${d.totalAlunosComAcessibilidade}</div>
                        <div class="aee-stat-label">Alunos AEE</div>
                        <div class="aee-stat-sub">de ${d.totalAlunos} alunos</div>
                    </div>
                    <div class="aee-stat-card" style="background: linear-gradient(135deg, #ec4899, #db2777);">
                        <div class="aee-stat-icon"><i class="fas fa-file-alt"></i></div>
                        <div class="aee-stat-value">${d.totalProvasAdaptadas}</div>
                        <div class="aee-stat-label">Provas Adaptadas</div>
                        <div class="aee-stat-sub">publicadas</div>
                    </div>
                </div>

                <div class="aee-card">
                    <div class="aee-card-header">
                        <h3><i class="fas fa-percentage"></i> Taxa de Acessibilidade</h3>
                    </div>
                    <div class="aee-card-body">
                        <div class="aee-taxa-container">
                            <div class="aee-taxa-valor">${d.taxaAcessibilidade}%</div>
                            <div class="aee-taxa-barra">
                                <div class="aee-taxa-progresso" style="width: ${d.taxaAcessibilidade}%"></div>
                            </div>
                            <p class="aee-taxa-desc">
                                ${d.totalAlunosComAcessibilidade} de ${d.totalAlunos} alunos possuem necessidades educacionais específicas
                            </p>
                        </div>
                    </div>
                </div>

                <div class="aee-grid-2">
                    <!-- 🔥 CARD DE DISTRIBUIÇÃO COM SCROLL INTERNO -->
                    <div class="aee-card" style="display: flex; flex-direction: column; max-height: 480px;">
                        <div class="aee-card-header">
                            <h3><i class="fas fa-heart"></i> Distribuição por Condição</h3>
                        </div>
                        <div class="aee-card-body" style="padding: 15px; flex: 1; display: flex; flex-direction: column; overflow: hidden;">
                            ${d.distribuicaoCondicoes.length > 0 ? `
                                <div class="aee-chart-container" style="height: 220px; flex-shrink: 0; margin-bottom: 15px;">
                                    <canvas id="aeeChartCondicoes"></canvas>
                                </div>
                                
                                <!-- LISTA COM SCROLL FINO -->
                                <div style="flex: 1; overflow-y: auto; padding-right: 5px; scrollbar-width: thin; scrollbar-color: #cbd5e1 #f1f5f9;">
                                    ${listaCondicoes.map(c => `
                                        <div style="display: flex; justify-content: space-between; align-items: center; padding: 8px 10px; border-bottom: 1px solid #f1f5f9;">
                                            <div style="display: flex; align-items: center; gap: 8px; max-width: 80%;">
                                                <i class="fas fa-heart" style="color: #6366f1; font-size: 12px;"></i>
                                                <span style="font-size: 13px; color: #475569; font-weight: 500; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;" title="${this.escapeHtml(c.labelLimpa)}">
                                                    ${this.escapeHtml(c.labelLimpa)}
                                                </span>
                                            </div>
                                            <span style="background: #e0e7ff; color: #4338ca; padding: 2px 8px; border-radius: 12px; font-size: 12px; font-weight: 700;">
                                                ${c.count}
                                            </span>
                                        </div>
                                    `).join('')}
                                </div>
                            ` : '<div class="aee-empty">Nenhum dado disponível</div>'}
                        </div>
                    </div>

                    <div class="aee-card">
                        <div class="aee-card-header">
                            <h3><i class="fas fa-school"></i> Top Turmas</h3>
                        </div>
                        <div class="aee-card-body">
                            ${d.distribuicaoTurmas.length > 0 ? `
                                <div class="aee-chart-container" style="height: 300px;">
                                    <canvas id="aeeChartTurmas"></canvas>
                                </div>
                            ` : '<div class="aee-empty">Nenhum dado disponível</div>'}
                        </div>
                    </div>
                </div>

                <div class="aee-card" style="margin-top: 20px;">
                    <div class="aee-card-header">
                        <h3><i class="fas fa-user-plus"></i> Alunos Recentes</h3>
                        <button class="aee-btn aee-btn-outline" onclick="AeeModule.trocarTab('alunos')">
                            Ver todos <i class="fas fa-arrow-right"></i>
                        </button>
                    </div>
                    <div class="aee-card-body">
                        ${d.alunosRecentes.length > 0 ? `
                            <div class="aee-recentes-list">
                                ${d.alunosRecentes.map(a => {
                                    let condLabel = a.condicaoLabel || a.condicao || 'Acessibilidade';
                                    if (condLabel.toLowerCase().startsWith('outra - ')) {
                                        condLabel = condLabel.substring(8).trim();
                                    } else if (condLabel.toLowerCase() === 'outra') {
                                        condLabel = 'Outra Condição';
                                    }
                                    return `
                                    <div class="aee-recente-item" onclick="AeeModule.verDetalhesAluno('${a.id}')" style="border-bottom: 1px solid #f1f5f9; padding-bottom: 10px; margin-bottom: 10px; cursor: pointer;">
                                        <div class="aee-recente-avatar" style="background: #6366f120; color: #6366f1;">
                                            <i class="fas fa-user"></i>
                                        </div>
                                        <div class="aee-recente-info">
                                            <strong style="color: #1e293b; font-size: 15px;">${this.escapeHtml(a.nome)}</strong>
                                            <span style="color: #64748b; font-size: 13px; display: block; margin-top: 2px;">
                                                <i class="fas fa-graduation-cap"></i> ${this.escapeHtml(a.turma || 'Sem turma')} 
                                                • <i class="fas fa-heart" style="color: #ec4899;"></i> ${this.escapeHtml(condLabel)}
                                            </span>
                                        </div>
                                        <i class="fas fa-chevron-right" style="color: #cbd5e1;"></i>
                                    </div>
                                    `;
                                }).join('')}
                            </div>
                        ` : '<div class="aee-empty">Nenhum aluno recente</div>'}
                    </div>
                </div>
            `;

            setTimeout(() => this.renderizarGraficos(d), 100);

            const badge = this.safeGet('aeeBadgeAlunos');
            if (badge) badge.textContent = d.totalAlunosComAcessibilidade;

        } catch (error) {
            console.error('❌ Erro no dashboard AEE:', error);
            pane.innerHTML = `
                <div class="aee-error">
                    <i class="fas fa-exclamation-triangle"></i>
                    <h3>Erro ao carregar dashboard</h3>
                    <p>${error.message}</p>
                    <button class="aee-btn aee-btn-primary" onclick="AeeModule.carregarDashboard()">
                        <i class="fas fa-sync-alt"></i> Tentar novamente
                    </button>
                </div>
            `;
        }
    },

    renderizarGraficos(d) {
        const coresDinamicas = ['#6366f1', '#8b5cf6', '#ec4899', '#f59e0b', '#10b981', '#06b6d4', '#ef4444', '#f97316', '#14b8a6', '#a855f7'];

        // 🔥 Gráfico 1: CONDIÇÕES (Barras Horizontais)
        const ctxCond = this.safeGet('aeeChartCondicoes');
        if (ctxCond && d.distribuicaoCondicoes.length > 0) {
            if (this.charts.condicoes) {
                try { this.charts.condicoes.destroy(); } catch (e) {}
            }

            // Pega as Top 10 condições para não entupir o gráfico
            const topCondicoes = d.distribuicaoCondicoes.slice(0, 10);

            // Função para cortar textos muito longos no gráfico
            const truncar = (texto, limite = 35) => {
                if (!texto) return 'Não especificada';
                return texto.length > limite ? texto.substring(0, limite) + '...' : texto;
            };

            this.charts.condicoes = new Chart(ctxCond.getContext('2d'), {
                type: 'bar',
                data: {
                    labels: topCondicoes.map(c => truncar(c.label)),
                    datasets: [{
                        label: 'Alunos',
                        data: topCondicoes.map(c => c.count),
                        backgroundColor: topCondicoes.map((_, i) => coresDinamicas[i % coresDinamicas.length]),
                        borderRadius: 6,
                        maxBarThickness: 20
                    }]
                },
                options: {
                    responsive: true,
                    maintainAspectRatio: false,
                    indexAxis: 'y', // 🔥 Deixa as barras deitadas
                    plugins: { 
                        legend: { display: false },
                        tooltip: {
                            callbacks: {
                                title: function(context) {
                                    // Mostra o texto completo no tooltip ao passar o mouse
                                    return topCondicoes[context[0].dataIndex].label;
                                }
                            }
                        }
                    },
                    scales: {
                        x: { beginAtZero: true, ticks: { stepSize: 1, precision: 0, font: { size: 11 } }, grid: { color: '#f3f4f6', drawBorder: false } },
                        y: { grid: { display: false }, ticks: { font: { size: 11, weight: '500' }, color: '#475569' } }
                    }
                }
            });
        }

        // 🔥 Gráfico 2: TURMAS (Barras Horizontais)
        const ctxTurmas = this.safeGet('aeeChartTurmas');
        if (ctxTurmas && d.distribuicaoTurmas.length > 0) {
            if (this.charts.turmas) {
                try { this.charts.turmas.destroy(); } catch (e) {}
            }

            const topTurmas = d.distribuicaoTurmas.slice(0, 10);

            this.charts.turmas = new Chart(ctxTurmas.getContext('2d'), {
                type: 'bar',
                data: {
                    labels: topTurmas.map(t => t.turma),
                    datasets: [{
                        label: 'Alunos',
                        data: topTurmas.map(t => t.count),
                        backgroundColor: topTurmas.map((_, i) => coresDinamicas[i % coresDinamicas.length]),
                        borderRadius: 6,
                        maxBarThickness: 20
                    }]
                },
                options: {
                    responsive: true,
                    maintainAspectRatio: false,
                    indexAxis: 'y',
                    plugins: { legend: { display: false } },
                    scales: {
                        x: { beginAtZero: true, ticks: { stepSize: 1, precision: 0, font: { size: 11 } }, grid: { color: '#f3f4f6', drawBorder: false } },
                        y: { grid: { display: false }, ticks: { font: { size: 11, weight: '500' }, color: '#475569' } }
                    }
                }
            });
        }
    },

});
