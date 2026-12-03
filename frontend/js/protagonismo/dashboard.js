// frontend/js/protagonismo/dashboard.js (extraído de protagonismo.js)

// ============================================
// CURSOS E TURMAS
// ============================================
async function carregarCursosTurmas() {
    try {
        const response = await fetch('/api/protagonismo/cursos', {
            headers: { 'Authorization': `Bearer ${token}` }
        });
        const data = await response.json();
        
        if (data.success) {
            cursosList = data.cursos;
        }
        
        const response2 = await fetch('/api/protagonismo/turmas', {
            headers: { 'Authorization': `Bearer ${token}` }
        });
        const data2 = await response2.json();
        
        if (data2.success) {
            turmasList = data2.turmas;
        }
    } catch (error) {
        console.error('Erro ao carregar cursos/turmas:', error);
    }
}

function preencherSelectsAuxiliares() {
    const tutorCursoSelect = safeGet('tutorCurso');
    if (tutorCursoSelect) {
        tutorCursoSelect.innerHTML = '<option value="">Selecione o curso...</option>';
        cursosList.forEach(c => {
            tutorCursoSelect.innerHTML += `<option value="${escapeHTML(c)}">${escapeHTML(c)}</option>`;
        });
    }
    
    const selects = [
        'tutorTurma', 
        'candidatoTurma', 
        'filtroTurmaTutores', 
        'filtroTurmaCandidatos',
        'filtroTurmaInscricoes'
    ];
    
    selects.forEach(id => {
        const select = safeGet(id);
        if (select) {
            const isFilter = id.startsWith('filtro');
            select.innerHTML = `<option value="">${isFilter ? 'Todas as turmas' : 'Selecione a turma...'}</option>`;
            turmasList.forEach(t => {
                select.innerHTML += `<option value="${escapeHTML(t)}">${escapeHTML(t)}</option>`;
            });
        }
    });
}

// ============================================
// ESTATÍSTICAS (DASHBOARD)
// ============================================
async function carregarEstatisticas() {
    try {
        const response = await fetch('/api/protagonismo/estatisticas', {
            headers: { 'Authorization': `Bearer ${token}` }
        });
        const data = await response.json();
        
        if (data.success) {
            const e = data.estatisticas;
            safeSetText('totalClubes', e.totalClubes || 0);
            safeSetText('totalInscricoes', e.totalInscricoes || 0);
            safeSetText('totalTutores', e.totalTutores || 0);
            safeSetText('totalCandidatos', e.totalCandidatos || 0);
            safeSetText('totalVotos', e.totalVotos || 0);
            safeSetText('totalAniversarios', e.totalAniversarios || 0);
            safeSetText('totalAcolhedores', e.totalAcolhedores || 0); // 🆕

            atualizarBadgeStatus('statusInscricoes', e.inscricoesAbertas);
            atualizarBadgeStatus('statusEleicao', e.eleicaoLiderAberta);
            atualizarBadgeStatus('statusTutoria', e.tutoriaVisivel !== false);
            atualizarBadgeStatus('statusAcolhimento', e.acolhimentoAberto === true); // 🆕

            renderizarGraficoTopClubes(data.topClubes || []);
        }
    } catch (error) {
        console.error('Erro ao carregar estatísticas:', error);
    }
}

function atualizarBadgeStatus(id, ativo) {
    const el = safeGet(id);
    if (!el) return;
    
    if (ativo) {
        el.textContent = 'Ativo';
        el.className = 'status-badge active';
    } else {
        el.textContent = 'Inativo';
        el.className = 'status-badge inactive';
    }
}

function renderizarGraficoTopClubes(topClubes) {
    const canvas = safeGet('chartTopClubes');
    if (!canvas) return;
    
    // ✅ CORREÇÃO: usar variável com nome diferente do ID
    if (chartTopClubesInstance) {
        try { chartTopClubesInstance.destroy(); } catch(e) {}
    }
    
    if (typeof Chart === 'undefined') {
        console.warn('Chart.js não carregado');
        return;
    }
    
    const labels = topClubes.map(c => c.clubeNome || 'Sem nome');
    const values = topClubes.map(c => c.total || 0);
    
    chartTopClubesInstance = new Chart(canvas.getContext('2d'), {
        type: 'bar',
        data: {
            labels: labels,
            datasets: [{
                label: 'Inscrições',
                data: values,
                backgroundColor: [
                    '#f97316', '#ea580c', '#fb923c', '#fdba74', '#fed7aa'
                ],
                borderRadius: 8
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: true,
            plugins: { legend: { display: false } },
            scales: { y: { beginAtZero: true } }
        }
    });
}
