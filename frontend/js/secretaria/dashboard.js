// frontend/js/secretaria/dashboard.js (extraído de secretaria.js)

// ============================================
// 📊 DASHBOARD DA SECRETARIA
// ============================================

/**
 * Busca as métricas do dashboard e preenche os 4 cards + gráfico.
 * Chamada quando a aba Dashboard é ativada e no carregamento inicial.
 */
async function carregarDashboard() {
    // Loading visual nos cards
    ['SecretariaTotalGeral', 'SecretariaTotalHoje', 'SecretariaTotalSemana', 'SecretariaTotalMes']
        .forEach(id => safeSetText(id, '...'));

    try {
        const response = await fetch('/api/secretaria/dashboard', {
            headers: { 'Authorization': `Bearer ${token}` },
            cache: 'no-store'
        });

        const contentType = response.headers.get('content-type') || '';
        if (!response.ok || !contentType.includes('application/json')) {
            throw new Error('Resposta inválida do servidor');
        }

        const data = await response.json();
        if (!data.success) {
            throw new Error(data.error || 'Erro ao carregar dashboard');
        }

        const m = data.metricas || {};

        // Preenche os 4 cards (com fallback para 0)
        safeSetText('SecretariaTotalGeral', m.total ?? 0);
        safeSetText('SecretariaTotalHoje', m.hoje ?? 0);
        safeSetText('SecretariaTotalSemana', m.semana ?? 0);
        safeSetText('SecretariaTotalMes', m.mes ?? 0);

        // Desenha o gráfico de motivos
        renderizarGraficoMotivos(data.porMotivo || []);

    } catch (error) {
        console.error('[carregarDashboard]', error);
        ['SecretariaTotalGeral', 'SecretariaTotalHoje', 'SecretariaTotalSemana', 'SecretariaTotalMes']
            .forEach(id => safeSetText(id, '0'));

        // Mostra mensagem amigável no gráfico
        const canvas = safeGet('SecretariaChartMotivos');
        if (canvas) {
            const parent = canvas.parentElement;
            if (parent) {
                parent.innerHTML = `<div style="text-align:center;padding:40px 20px;color:#9ca3af;">
                    <i class="fas fa-exclamation-triangle" style="font-size:2rem;margin-bottom:10px;color:#f59e0b;"></i>
                    <p style="margin:0;font-size:0.9rem;">Não foi possível carregar o gráfico.<br>Tente novamente em instantes.</p>
                </div>`;
            }
        }
        notificar('Erro ao carregar dashboard', 'error', 3000);
    }
}

/**
 * Desenha (ou redesenha) o gráfico doughnut de motivos.
 */
function renderizarGraficoMotivos(porMotivo) {
    const canvas = safeGet('SecretariaChartMotivos');
    if (!canvas) return;

    // Se o canvas foi substituído por mensagem de erro, restaura
    if (canvas.tagName !== 'CANVAS') {
        const parent = canvas.parentElement;
        if (parent) {
            parent.innerHTML = '<canvas id="SecretariaChartMotivos"></canvas>';
        }
        return renderizarGraficoMotivos(porMotivo);
    }

    // Se o Chart.js não está carregado, avisa
    if (typeof Chart === 'undefined') {
        console.warn('[renderizarGraficoMotivos] Chart.js não carregado');
        return;
    }

    // Destrói instância anterior para evitar memory leak
    if (charts.motivos) {
        try { charts.motivos.destroy(); } catch (e) { /* ignora */ }
        charts.motivos = null;
    }

    const labels = porMotivo.map(m => m.label || getMotivoLabel(m.motivo) || 'Sem motivo');
    const valores = porMotivo.map(m => m.count || 0);
    const total = valores.reduce((a, b) => a + b, 0);

    // Paleta verde/dourada da Secretaria
    const paleta = [
        '#10b981', '#059669', '#34d399', '#6ee7b7',
        '#f59e0b', '#d97706', '#fbbf24', '#fcd34d',
        '#3b82f6', '#8b5cf6', '#ef4444', '#6b7280'
    ];

    if (total === 0) {
        // Sem dados: mostra gráfico vazio com mensagem
        charts.motivos = new Chart(canvas, {
            type: 'doughnut',
            data: {
                labels: ['Sem registros'],
                datasets: [{ data: [1], backgroundColor: ['#e5e7eb'], borderWidth: 0 }]
            },
            options: {
                responsive: true,
                maintainAspectRatio: true,
                cutout: '65%',
                plugins: {
                    legend: { display: false },
                    tooltip: { enabled: false }
                }
            },
            plugins: [{
                id: 'textoVazio',
                afterDraw(chart) {
                    const { ctx, chartArea } = chart;
                    if (!chartArea) return;
                    ctx.save();
                    ctx.font = '600 14px system-ui, -apple-system, sans-serif';
                    ctx.fillStyle = '#9ca3af';
                    ctx.textAlign = 'center';
                    ctx.textBaseline = 'middle';
                    const cx = (chartArea.left + chartArea.right) / 2;
                    const cy = (chartArea.top + chartArea.bottom) / 2;
                    ctx.fillText('Nenhum registro', cx, cy);
                    ctx.restore();
                }
            }]
        });
        return;
    }

    charts.motivos = new Chart(canvas, {
        type: 'doughnut',
        data: {
            labels,
            datasets: [{
                data: valores,
                backgroundColor: paleta.slice(0, valores.length),
                borderColor: '#fff',
                borderWidth: 2,
                hoverOffset: 6
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: true,
            cutout: '60%',
            plugins: {
                legend: {
                    position: 'bottom',
                    labels: {
                        padding: 14,
                        font: { size: 12, family: 'system-ui, -apple-system, sans-serif' },
                        usePointStyle: true,
                        pointStyle: 'circle'
                    }
                },
                tooltip: {
                    backgroundColor: 'rgba(17, 24, 39, 0.95)',
                    padding: 12,
                    titleFont: { size: 13, weight: '600' },
                    bodyFont: { size: 13 },
                    callbacks: {
                        label: (ctx) => {
                            const valor = ctx.parsed;
                            const pct = ((valor / total) * 100).toFixed(1);
                            return ` ${ctx.label}: ${valor} (${pct}%)`;
                        }
                    }
                }
            }
        }
    });
}
