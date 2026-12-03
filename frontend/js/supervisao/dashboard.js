// frontend/js/supervisao/dashboard.js (extraído de supervisao.js)

// ============================================================================
// DASHBOARD
// ============================================================================
async function carregarDashboard() {
    try {
        const response = await __fetchComAbort('dashboard', '/api/supervisao/dashboard', {
            headers: { 'Authorization': `Bearer ${token}` }
        });
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        const data = await response.json();
        if (!data.success) return;

        safeSetText('totalHoje', data.metricas?.hoje || 0);
        safeSetText('totalEmAndamento', data.metricas?.emAndamento || 0);
        safeSetText('totalFinalizadosHoje', data.metricas?.finalizadosHoje || 0);
        safeSetText('totalGeral', data.metricas?.total || 0);

        const ctxTipos = safeGet('chartTipos');
        if (ctxTipos && data.porTipo) {
            if (dashboardCharts.tipos) try { dashboardCharts.tipos.destroy(); } catch(e){}
            dashboardCharts.tipos = new Chart(ctxTipos.getContext('2d'), {
                type: 'bar',
                data: {
                    labels: data.porTipo.map(t => t.label || ''),
                    datasets: [{ label: 'Ocorrências', data: data.porTipo.map(t => t.count || 0),
                        backgroundColor: ['#0ea5e9', '#0284c7', '#38bdf8', '#7dd3fc', '#bae6fd', '#e0f2fe', '#f0f9ff', '#f5f9ff'],
                        borderRadius: 8 }]
                },
                options: { responsive: true, maintainAspectRatio: true, indexAxis: 'y', plugins: { legend: { display: false } } }
            });
        }

        const ctxGrav = safeGet('chartGravidade');
        if (ctxGrav && data.porGravidade) {
            if (dashboardCharts.gravidade) try { dashboardCharts.gravidade.destroy(); } catch(e){}
            const lbl = { baixa: 'Baixa', media: 'Média', alta: 'Alta', critica: 'Crítica' };
            const cor = { baixa: '#10b981', media: '#f59e0b', alta: '#ef4444', critica: '#7f1d1d' };
            dashboardCharts.gravidade = new Chart(ctxGrav.getContext('2d'), {
                type: 'doughnut',
                data: { labels: data.porGravidade.map(g => lbl[g.gravidade] || g.gravidade),
                    datasets: [{ data: data.porGravidade.map(g => g.count || 0), backgroundColor: data.porGravidade.map(g => cor[g.gravidade] || '#6b7280') }] },
                options: { responsive: true, maintainAspectRatio: true }
            });
        }

        const ctxAt = safeGet('chartAtendimentos');
        if (ctxAt && data.tendencias?.ultimos7Dias) {
            if (dashboardCharts.atendimentos) try { dashboardCharts.atendimentos.destroy(); } catch(e){}
            dashboardCharts.atendimentos = new Chart(ctxAt.getContext('2d'), {
                type: 'line',
                data: { labels: data.tendencias.ultimos7Dias.map(d => d.dia || ''),
                    datasets: [{ label: 'Ocorrências', data: data.tendencias.ultimos7Dias.map(d => d.atendimentos || 0),
                        borderColor: '#0ea5e9', backgroundColor: 'rgba(14, 165, 233, 0.1)', fill: true, tension: 0.4 }] },
                options: { responsive: true, maintainAspectRatio: true }
            });
        }

        const ctxTurmas = safeGet('chartTurmas');
        if (ctxTurmas && data.tendencias?.porTurma) {
            if (dashboardCharts.turmas) try { dashboardCharts.turmas.destroy(); } catch(e){}
            dashboardCharts.turmas = new Chart(ctxTurmas.getContext('2d'), {
                type: 'bar',
                data: { labels: data.tendencias.porTurma.map(t => t.turma || 'Sem turma'),
                    datasets: [{ label: 'Ocorrências', data: data.tendencias.porTurma.map(t => t.count || 0),
                        backgroundColor: '#38bdf8', borderRadius: 8 }] },
                options: { responsive: true, maintainAspectRatio: true, plugins: { legend: { display: false } } }
            });
        }

        const reinc = safeGet('alunosReincidentes');
        if (reinc) {
            const lista = data.tendencias?.alunosReincidentes || [];
            if (lista.length > 0) {
                reinc.innerHTML = `<div class="table-responsive"><table class="table table-sm">
                    <thead><tr><th>Aluno</th><th>Turma</th><th>Ocorrências</th></tr></thead>
                    <tbody>${lista.map(a => `<tr><td><strong>${escapeHTML(a.alunoNome || '')}</strong></td><td>${escapeHTML(a.alunoTurma || '-')}</td><td><span class="badge bg-danger">${a.count || 0}</span></td></tr>`).join('')}</tbody>
                </table></div>`;
            } else {
                reinc.innerHTML = `<p class="text-muted text-center py-3"><i class="fas fa-check-circle text-success"></i> Nenhum aluno reincidente</p>`;
            }
        }
    } catch (error) {
        if (error.name !== 'AbortError') console.error('Erro no dashboard:', error);
    }
}
