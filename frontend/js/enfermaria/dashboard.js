// frontend/js/enfermaria/dashboard.js (extraído de enfermaria.js)

// ============================================
// DASHBOARD
// ============================================
async function carregarDashboard() {
    try {
        const response = await fetch('/api/enfermaria/dashboard', {
            headers: { 'Authorization': `Bearer ${token}` }
        });
        const data = await response.json();
        
        if (data.success) {
            safeSetText('totalHoje', data.metricas.hoje);
            safeSetText('totalSemana', data.metricas.semana);
            safeSetText('totalMes', data.metricas.mes);
            safeSetText('totalGeral', data.metricas.total);
            
            const ctxAtendimentos = safeGet('chartAtendimentos');
            if (ctxAtendimentos && data.tendencias?.ultimos7Dias) {
                if (dashboardCharts.atendimentos) try { dashboardCharts.atendimentos.destroy(); } catch(e){}
                dashboardCharts.atendimentos = new Chart(ctxAtendimentos.getContext('2d'), {
                    type: 'bar',
                    data: {
                        labels: data.tendencias.ultimos7Dias.map(d => d.dia),
                        datasets: [{
                            label: 'Atendimentos',
                            data: data.tendencias.ultimos7Dias.map(d => d.atendimentos),
                            backgroundColor: '#10b981',
                            borderRadius: 8
                        }]
                    },
                    options: { responsive: true, maintainAspectRatio: true }
                });
            }
            
            const ctxDesfechos = safeGet('chartDesfechos');
            if (ctxDesfechos && data.desfechos) {
                if (dashboardCharts.desfechos) try { dashboardCharts.desfechos.destroy(); } catch(e){}
                dashboardCharts.desfechos = new Chart(ctxDesfechos.getContext('2d'), {
                    type: 'pie',
                    data: {
                        labels: data.desfechos.map(d => d.label),
                        datasets: [{
                            data: data.desfechos.map(d => d.count),
                            backgroundColor: ['#10b981', '#f59e0b', '#ef4444', '#8b5cf6', '#6b7280']
                        }]
                    },
                    options: { responsive: true, maintainAspectRatio: true }
                });
            }
            
            const ctxTurmas = safeGet('chartTurmas');
            if (ctxTurmas && data.tendencias?.porTurma) {
                if (dashboardCharts.turmas) try { dashboardCharts.turmas.destroy(); } catch(e){}
                dashboardCharts.turmas = new Chart(ctxTurmas.getContext('2d'), {
                    type: 'bar',
                    data: {
                        labels: data.tendencias.porTurma.map(t => t.turma),
                        datasets: [{
                            label: 'Atendimentos',
                            data: data.tendencias.porTurma.map(t => t.count),
                            backgroundColor: '#8b5cf6',
                            borderRadius: 8
                        }]
                    },
                    options: { responsive: true, maintainAspectRatio: true, indexAxis: 'y' }
                });
            }
            
            const ctxHorario = safeGet('chartHorario');
            if (ctxHorario && data.tendencias?.distribuicaoHoraria) {
                if (dashboardCharts.horario) try { dashboardCharts.horario.destroy(); } catch(e){}
                const horas = Array.from({length: 24}, (_, i) => `${i}:00`);
                dashboardCharts.horario = new Chart(ctxHorario.getContext('2d'), {
                    type: 'line',
                    data: {
                        labels: horas,
                        datasets: [{
                            label: 'Atendimentos',
                            data: data.tendencias.distribuicaoHoraria,
                            borderColor: '#10b981',
                            backgroundColor: 'rgba(16, 185, 129, 0.1)',
                            fill: true,
                            tension: 0.4
                        }]
                    },
                    options: { responsive: true, maintainAspectRatio: true }
                });
            }
            
            const queixasContainer = safeGet('queixasComuns');
            if (queixasContainer && data.tendencias?.queixasComuns) {
                if (data.tendencias.queixasComuns.length > 0) {
                    queixasContainer.innerHTML = `
                        <div class="list-group">
                            ${data.tendencias.queixasComuns.map(q => `
                                <div class="list-group-item d-flex justify-content-between align-items-center">
                                    <span><i class="fas fa-comment-medical text-primary me-2"></i> ${escapeHTML(q.queixa)}</span>
                                    <span class="badge bg-primary rounded-pill">${q.count} vezes</span>
                                </div>
                            `).join('')}
                        </div>
                    `;
                } else {
                    queixasContainer.innerHTML = '<div class="text-center text-muted py-3">Nenhuma queixa registrada</div>';
                }
            }
        }
    } catch (error) {
        console.error('Erro ao carregar dashboard:', error);
    }
}
