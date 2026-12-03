// frontend/js/setor-pedagogico/atrasos-dashboard.js (extraído de setor-pedagogico.js)
// Requer js/setor-pedagogico.js carregado antes.
'use strict';

Object.assign(SetorPedagogico.prototype, {

    async carregarDashboardAtrasos() {
        try {
            const mes = document.getElementById('dashboardMesAtraso')?.value || new Date().toISOString().substring(0, 7);

            const response = await fetch(`/api/atraso-professor/dashboard/resumo?mes=${mes}`, {
                headers: { 'Authorization': `Bearer ${this.token}` }
            });
            const data = await response.json();

            if (!data.success) return;

            this.safeSetText('atrasoStatTotalMes', data.resumo.totalMes || 0);
            this.safeSetText('atrasoStatMediaDiaria', data.resumo.mediaDiaria || 0);
            this.safeSetText('atrasoStatProfessores', data.professoresMaisAtrasam?.length || 0);
            this.safeSetText('atrasoStatTotalMinutos', data.resumo.totalFormatado || '0min');

            this.renderizarGraficosAtrasos(data, mes);
            this.renderizarRankingAtrasos(data.professoresMaisAtrasam);
            this.renderizarUltimosAtrasos(data.ultimosAtrasos);

        } catch (error) {
            console.error('Erro no dashboard de atrasos:', error);
        }
    },

    renderizarGraficosAtrasos(data, mes) {
        const MOTIVOS_CORES = {
            'nao_justificado': '#ef4444',
            'problema_transporte': '#f59e0b',
            'problema_pessoal': '#8b5cf6',
            'problema_saude': '#dc2626',
            'transito': '#3b82f6',
            'clima': '#06b6d4',
            'outros': '#64748b'
        };

        const HORARIOS_CORES = [
            '#6366f1', '#7c3aed', '#8b5cf6', '#a855f7', '#d946ef',
            '#ec4899', '#f43f5e', '#f97316', '#f59e0b'
        ];

        const ctxMotivos = document.getElementById('atrasoChartMotivos');
        if (ctxMotivos) {
            if (this.atrasosState.charts?.motivos) {
                try { this.atrasosState.charts.motivos.destroy(); } catch(e){}
            }

            this.atrasosState = this.atrasosState || {};
            this.atrasosState.charts = this.atrasosState.charts || {};

            this.atrasosState.charts.motivos = new Chart(ctxMotivos.getContext('2d'), {
                type: 'doughnut',
                data: {
                    labels: data.porMotivo.map(d => d.label),
                    datasets: [{
                        data: data.porMotivo.map(d => d.count),
                        backgroundColor: data.porMotivo.map(d => MOTIVOS_CORES[d.motivo] || '#64748b'),
                        borderWidth: 2,
                        borderColor: '#ffffff'
                    }]
                },
                options: {
                    responsive: true,
                    maintainAspectRatio: true,
                    cutout: '60%',
                    plugins: {
                        legend: {
                            position: 'bottom',
                            labels: { padding: 12, usePointStyle: true, font: { size: 11 } }
                        }
                    }
                }
            });
        }

        const ctxHorarios = document.getElementById('atrasoChartHorarios');
        if (ctxHorarios) {
            if (this.atrasosState.charts?.horarios) {
                try { this.atrasosState.charts.horarios.destroy(); } catch(e){}
            }

            const horarios = [];
            for (let i = 1; i <= 9; i++) {
                const enc = data.porHorario.find(d => d.horario === i);
                horarios.push(enc ? enc.count : 0);
            }

            this.atrasosState.charts.horarios = new Chart(ctxHorarios.getContext('2d'), {
                type: 'bar',
                data: {
                    labels: ['1º', '2º', '3º', '4º', '5º', '6º', '7º', '8º', '9º'],
                    datasets: [{
                        label: 'Atrasos',
                        data: horarios,
                        backgroundColor: HORARIOS_CORES,
                        borderRadius: 6,
                        maxBarThickness: 40
                    }]
                },
                options: {
                    responsive: true,
                    maintainAspectRatio: true,
                    plugins: { legend: { display: false } },
                    scales: {
                        y: { beginAtZero: true, ticks: { stepSize: 1, precision: 0 } }
                    }
                }
            });
        }

        const ctxDias = document.getElementById('atrasoChartDias');
        if (ctxDias) {
            if (this.atrasosState.charts?.dias) {
                try { this.atrasosState.charts.dias.destroy(); } catch(e){}
            }

            const [ano, mesNum] = mes.split('-').map(Number);
            const ultimoDia = new Date(ano, mesNum, 0).getDate();
            const labels = [];
            const valores = [];

            for (let i = 1; i <= ultimoDia; i++) {
                labels.push(i);
                const diaStr = `${mes}-${String(i).padStart(2, '0')}`;
                const enc = data.atrasosPorDia.find(d => d.data === diaStr);
                valores.push(enc ? enc.count : 0);
            }

            const gradiente = ctxDias.getContext('2d').createLinearGradient(0, 0, 0, 300);
            gradiente.addColorStop(0, 'rgba(220, 38, 38, 0.4)');
            gradiente.addColorStop(1, 'rgba(220, 38, 38, 0.02)');

            this.atrasosState.charts.dias = new Chart(ctxDias.getContext('2d'), {
                type: 'line',
                data: {
                    labels,
                    datasets: [{
                        label: 'Atrasos',
                        data: valores,
                        borderColor: '#dc2626',
                        backgroundColor: gradiente,
                        borderWidth: 3,
                        fill: true,
                        tension: 0.4,
                        pointRadius: valores.map(v => v > 0 ? 5 : 2),
                        pointBackgroundColor: valores.map(v => v > 0 ? '#dc2626' : '#cbd5e1')
                    }]
                },
                options: {
                    responsive: true,
                    maintainAspectRatio: true,
                    plugins: { legend: { display: false } },
                    scales: {
                        y: { beginAtZero: true, ticks: { stepSize: 1, precision: 0 } }
                    }
                }
            });
        }
    },

    renderizarRankingAtrasos(lista) {
        const container = document.getElementById('atrasoRankingProfessores');
        if (!container) return;

        if (!lista || lista.length === 0) {
            container.innerHTML = `
                <div class="empty-state" style="padding: 30px;">
                    <i class="fas fa-trophy" style="font-size: 32px; opacity: 0.5;"></i>
                    <p>Nenhum dado disponível</p>
                </div>
            `;
            return;
        }

        container.innerHTML = lista.map((p, i) => {
            const posClass = i === 0 ? 'gold' : i === 1 ? 'silver' : i === 2 ? 'bronze' : '';
            const medalha = i === 0 ? '🥇' : i === 1 ? '🥈' : i === 2 ? '🥉' : '';

            return `
                <div class="ranking-item">
                    <div class="ranking-position ${posClass}">
                        ${medalha || (i + 1)}
                    </div>
                    <div class="ranking-info">
                        <div class="ranking-nome">${this.escapeHtml(p.nome)}</div>
                        <div class="ranking-detalhes">
                            ${this.escapeHtml(p.eixo || 'Sem eixo')}
                            ${p.totalMinutos ? ` • ${p.totalMinutos} min` : ''}
                        </div>
                    </div>
                    <div class="ranking-count">${p.count}</div>
                </div>
            `;
        }).join('');
    },

    renderizarUltimosAtrasos(lista) {
        const container = document.getElementById('atrasoUltimosRegistros');
        if (!container) return;

        if (!lista || lista.length === 0) {
            container.innerHTML = `
                <div style="text-align: center; padding: 30px; color: #9ca3af;">
                    <i class="fas fa-history" style="font-size: 32px; opacity: 0.5;"></i>
                    <p>Nenhum atraso recente</p>
                </div>
            `;
            return;
        }

        container.innerHTML = `
            <div class="table-responsive">
                <table class="table table-hover">
                    <thead>
                        <tr>
                            <th>Data</th>
                            <th>Horário</th>
                            <th>Professor</th>
                            <th>Minutos</th>
                            <th>Motivo</th>
                        </tr>
                    </thead>
                    <tbody>
                        ${lista.map(a => `
                            <tr>
                                <td>${a.dataFormatada}</td>
                                <td>${a.horario}º</td>
                                <td>${this.escapeHtml(a.professorNome)}</td>
                                <td>${a.minutosAtraso > 0 ? `${a.minutosAtraso} min` : '-'}</td>
                                <td><span class="badge-custom badge-warning">${a.motivoLabel}</span></td>
                            </tr>
                        `).join('')}
                    </tbody>
                </table>
            </div>
        `;
    },

});
