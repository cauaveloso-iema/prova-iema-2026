// frontend/js/psicologia/dashboard.js
// Funções globais extraídas de psicologia.js (continuam acessíveis pelo onclick do HTML).

// ============================================
// DASHBOARD
// ============================================
async function carregarDashboard() {
    try {
        const response = await fetch('/api/psicologia/dashboard', { headers: { 'Authorization': `Bearer ${token}` } });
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
            dashboardCharts.tipos = new Chart(ctxTipos.getContext('2d'), { type: 'bar', data: { labels: data.porTipo.map(t => t.label || ''), datasets: [{ label: 'Ocorrências', data: data.porTipo.map(t => t.count || 0), backgroundColor: ['#14b8a6', '#0d9488', '#0f766e', '#115e59', '#2dd4bf', '#5eead4'], borderRadius: 8 }] }, options: { responsive: true, maintainAspectRatio: true, indexAxis: 'y', plugins: { legend: { display: false } } } });
        }
        const ctxGravidade = safeGet('chartGravidade');
        if (ctxGravidade && data.porGravidade) {
            if (dashboardCharts.gravidade) try { dashboardCharts.gravidade.destroy(); } catch(e){}
            const labels = { baixa: 'Baixa', media: 'Média', alta: 'Alta', critica: 'Crítica' };
            const colors = { baixa: '#10b981', media: '#f59e0b', alta: '#ef4444', critica: '#7f1d1d' };
            dashboardCharts.gravidade = new Chart(ctxGravidade.getContext('2d'), { type: 'doughnut', data: { labels: data.porGravidade.map(g => labels[g.gravidade] || g.gravidade || ''), datasets: [{ data: data.porGravidade.map(g => g.count || 0), backgroundColor: data.porGravidade.map(g => colors[g.gravidade] || '#6b7280') }] }, options: { responsive: true, maintainAspectRatio: true } });
        }
        const ctxAtendimentos = safeGet('chartAtendimentos');
        if (ctxAtendimentos && data.tendencias?.ultimos7Dias) {
            if (dashboardCharts.atendimentos) try { dashboardCharts.atendimentos.destroy(); } catch(e){}
            dashboardCharts.atendimentos = new Chart(ctxAtendimentos.getContext('2d'), { type: 'line', data: { labels: data.tendencias.ultimos7Dias.map(d => d.dia || ''), datasets: [{ label: 'Ocorrências', data: data.tendencias.ultimos7Dias.map(d => d.atendimentos || 0), borderColor: '#14b8a6', backgroundColor: 'rgba(20, 184, 166, 0.1)', fill: true, tension: 0.4 }] }, options: { responsive: true, maintainAspectRatio: true } });
        }
        const ctxTurmas = safeGet('chartTurmas');
        if (ctxTurmas && data.tendencias?.porTurma) {
            if (dashboardCharts.turmas) try { dashboardCharts.turmas.destroy(); } catch(e){}
            dashboardCharts.turmas = new Chart(ctxTurmas.getContext('2d'), { type: 'bar', data: { labels: data.tendencias.porTurma.map(t => t.turma || 'Sem turma'), datasets: [{ label: 'Ocorrências', data: data.tendencias.porTurma.map(t => t.count || 0), backgroundColor: '#5eead4', borderRadius: 8 }] }, options: { responsive: true, maintainAspectRatio: true, plugins: { legend: { display: false } } } });
        }
        const reinc = safeGet('alunosReincidentes');
        if (reinc) {
            const lista = data.tendencias?.alunosReincidentes || [];
            if (lista.length > 0) reinc.innerHTML = `<div class="table-responsive"><table class="table table-sm"><thead><tr><th>Aluno</th><th>Turma</th><th>Ocorrências</th></tr></thead><tbody>${lista.map(a => `<tr><td><strong>${escapeHTML(a.alunoNome || '')}</strong></td><td>${escapeHTML(a.alunoTurma || '-')}</td><td><span class="badge bg-danger">${a.count || 0}</span></td></tr>`).join('')}</tbody></table></div>`;
            else reinc.innerHTML = `<p class="text-muted text-center py-3"><i class="fas fa-check-circle text-success"></i> Nenhum aluno reincidente</p>`;
        }
    } catch (error) {}
}
