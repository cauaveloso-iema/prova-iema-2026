// frontend/js/gestao-geral/modulos-dashboard.js (extraído de gestao-geral.js)

// ============================================
// DASHBOARD DOS MÓDULOS
// ============================================
// ============================================
// DASHBOARD DOS MÓDULOS (COM SUPORTE AO UNIFORME)
// ============================================
async function carregarDashboardModulo(modulo) {
    const cfg = getCfg(modulo);
    const P = getPrefixo(modulo);

    console.log(`📊 Carregando dashboard de ${modulo}...`);

    try {
        const r = await fetch(`/api/gestao-geral/autorizacao/dashboard?tipo=${cfg.tipo}`, {
            headers: { 'Authorization': `Bearer ${token}` }
        });
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        const data = await r.json();
        if (!data.success) {
            console.error('Erro no dashboard:', data.error);
            return;
        }

        safeSetText(`${P}TotalHoje`, data.metricas?.hoje ?? 0);
        safeSetText(`${P}TotalSemana`, data.metricas?.semana ?? 0);
        safeSetText(`${P}TotalMes`, data.metricas?.mes ?? 0);
        safeSetText(`${P}TotalGeral`, data.metricas?.total ?? 0);

        // 🆕 Para UNIFORME: métricas extras
        if (modulo === 'uniforme') {
            const comAssinatura = data.metricas?.comAssinatura ?? 0;
            const totalGeral = data.metricas?.total ?? 0;
            const semAssinatura = Math.max(0, totalGeral - comAssinatura);
            const percentual = totalGeral > 0 ? Math.round((comAssinatura / totalGeral) * 100) : 0;

            safeSetText('UniformeTotalComAssinatura', comAssinatura);
            safeSetText('UniformeTotalSemAssinatura', semAssinatura);
            safeSetText('UniformePercentualAssinatura', `${percentual}%`);
        }

        // Gráfico de motivos
        const ctxMotivos = safeGet(`${P}ChartMotivos`);
        if (ctxMotivos && data.porMotivo) {
            if (dashboardChartsModulo[modulo].motivos) {
                try { dashboardChartsModulo[modulo].motivos.destroy(); } catch(e){}
            }
            dashboardChartsModulo[modulo].motivos = new Chart(ctxMotivos.getContext('2d'), {
                type: 'doughnut',
                data: {
                    labels: data.porMotivo.map(m => m.label),
                    datasets: [{
                        data: data.porMotivo.map(m => m.count),
                        backgroundColor: ['#1e3c72', '#2a5298', '#3b82f6', '#60a5fa', '#93c5fd', '#bfdbfe', '#dbeafe']
                    }]
                },
                options: { responsive: true, maintainAspectRatio: true }
            });
        }

        // Gráfico de registros por dia (7 dias)
        const ctxAtrasos = safeGet(`${P}ChartAtrasos`);
        if (ctxAtrasos && data.tendencias?.ultimos7Dias) {
            if (dashboardChartsModulo[modulo].atrasos) {
                try { dashboardChartsModulo[modulo].atrasos.destroy(); } catch(e){}
            }
            dashboardChartsModulo[modulo].atrasos = new Chart(ctxAtrasos.getContext('2d'), {
                type: 'line',
                data: {
                    labels: data.tendencias.ultimos7Dias.map(d => d.dia),
                    datasets: [{
                        label: 'Registros',
                        data: data.tendencias.ultimos7Dias.map(d => d.atrasos),
                        borderColor: '#1e3c72',
                        backgroundColor: 'rgba(30, 60, 114, 0.1)',
                        fill: true,
                        tension: 0.4
                    }]
                },
                options: { responsive: true, maintainAspectRatio: true }
            });
        }

        // Gráfico por turma
        const ctxTurmas = safeGet(`${P}ChartTurmas`);
        if (ctxTurmas && data.tendencias?.porTurma) {
            if (dashboardChartsModulo[modulo].turmas) {
                try { dashboardChartsModulo[modulo].turmas.destroy(); } catch(e){}
            }
            dashboardChartsModulo[modulo].turmas = new Chart(ctxTurmas.getContext('2d'), {
                type: 'bar',
                data: {
                    labels: data.tendencias.porTurma.map(t => t.turma),
                    datasets: [{
                        label: 'Registros',
                        data: data.tendencias.porTurma.map(t => t.count),
                        backgroundColor: '#2a5298',
                        borderRadius: 8
                    }]
                },
                options: {
                    responsive: true,
                    maintainAspectRatio: true,
                    plugins: { legend: { display: false } }
                }
            });
        }

        // 🆕 Gráfico de distribuição por período do uniforme
        if (modulo === 'uniforme') {
            const ctxPeriodo = safeGet('UniformeChartPeriodo');
            if (ctxPeriodo && data.porPeriodoUniforme) {
                if (dashboardChartsModulo[modulo].periodo) {
                    try { dashboardChartsModulo[modulo].periodo.destroy(); } catch(e){}
                }
                if (data.porPeriodoUniforme.length === 0) {
                    const parent = ctxPeriodo.parentElement;
                    if (parent) {
                        parent.innerHTML = `<h6 class="card-title"><i class="fas fa-calendar-alt"></i> Distribuição por Período (Mês/Ano)</h6>
                            <p class="text-muted text-center py-4"><i class="fas fa-info-circle"></i> Nenhum período registrado</p>`;
                    }
                } else {
                    dashboardChartsModulo[modulo].periodo = new Chart(ctxPeriodo.getContext('2d'), {
                        type: 'bar',
                        data: {
                            labels: data.porPeriodoUniforme.map(p => p.label),
                            datasets: [{
                                label: 'Autorizações',
                                data: data.porPeriodoUniforme.map(p => p.count),
                                backgroundColor: '#3b82f6',
                                borderRadius: 8
                            }]
                        },
                        options: {
                            responsive: true,
                            maintainAspectRatio: true,
                            plugins: { legend: { display: false } },
                            scales: {
                                y: { beginAtZero: true, ticks: { stepSize: 1 } }
                            }
                        }
                    });
                }
            }
        }

        // Reincidentes
        const reinc = safeGet(`${P}AlunosReincidentes`);
        if (reinc) {
            const lista = data.tendencias?.alunosReincidentes || [];
            if (lista.length > 0) {
                reinc.innerHTML = `
                    <div class="table-responsive">
                        <table class="table table-sm">
                            <thead><tr><th>Aluno</th><th>Turma</th><th>Registros</th></tr></thead>
                            <tbody>${lista.map(a => `
                                <tr>
                                    <td><strong>${escapeHTML(a.alunoNome || '')}</strong></td>
                                    <td>${escapeHTML(a.alunoTurma || '-')}</td>
                                    <td><span class="badge bg-danger">${a.count || 0}</span></td>
                                </tr>`).join('')}
                            </tbody>
                        </table>
                    </div>`;
            } else {
                reinc.innerHTML = `<p class="text-muted text-center py-3">
                    <i class="fas fa-check-circle text-success"></i> Nenhum aluno reincidente
                </p>`;
            }
        }

        console.log(`✅ Dashboard ${modulo} carregado`);
    } catch (error) {
        console.error(`Erro no dashboard ${cfg.nomeAmigavel}:`, error);
    }
}

window.carregarDashboardModulo = carregarDashboardModulo;
