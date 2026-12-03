// frontend/js/setor-pedagogico/substituicao-dashboard.js (extraído de setor-pedagogico.js)
// Requer js/setor-pedagogico.js carregado antes.
'use strict';

Object.assign(SetorPedagogico.prototype, {

    async carregarDashboardSubstituicoes() {
        try {
            const mes = document.getElementById('dashboardMesSubstituicao')?.value || new Date().toISOString().substring(0, 7);

            const response = await fetch(`/api/substituicao-professor/dashboard/resumo?mes=${mes}`, {
                headers: { 'Authorization': `Bearer ${this.token}` }
            });
            const data = await response.json();

            if (!data.success) return;

            const setVal = (id, val) => { const el = document.getElementById(id); if (el) el.textContent = val; };
            setVal('spStatTotalMes', data.resumo.totalMes || 0);
            setVal('spStatProfessoresAusentes', data.professoresMaisAusentes.length || 0);
            setVal('spStatProfessoresSubstitutos', data.professoresMaisSubstituiram.length || 0);
            setVal('spStatSubstitutosAusentes', data.resumo.totalSubstitutosAusentes || 0);

            this.renderizarGraficosSubstituicoes(data, mes);
            this.renderizarRankingsSubstituicoes(data);
            this.renderizarUltimasSubstituicoes(data.ultimasSubstituicoes);
        } catch (error) {
            console.error('Erro no dashboard:', error);
        }
    },

    renderizarGraficosSubstituicoes(data, mes) {
        const MOTIVOS_CORES = {
            'falta_professor': '#ef4444',
            'licenca_medica': '#f59e0b',
            'licenca_maternidade_paternidade': '#8b5cf6',
            'capacitacao_formacao': '#3b82f6',
            'reuniao_externa': '#10b981',
            'problema_pessoal': '#f97316',
            'atestado': '#06b6d4',
            'sem_substituto': '#dc2626',
            'outros': '#64748b'
        };

        const HORARIOS_CORES = [
            '#6366f1', '#7c3aed', '#8b5cf6', '#a855f7', '#d946ef',
            '#ec4899', '#f43f5e', '#f97316', '#f59e0b'
        ];

        const TURMAS_CORES = [
            '#0ea5e9', '#06b6d4', '#14b8a6', '#10b981', '#22c55e',
            '#84cc16', '#eab308', '#f59e0b', '#f97316', '#ef4444',
            '#ec4899', '#d946ef', '#a855f7', '#8b5cf6', '#6366f1'
        ];

        const ctxMotivos = document.getElementById('spChartMotivos');
        if (ctxMotivos) {
            if (this.substituicaoState.charts.motivos) {
                try { this.substituicaoState.charts.motivos.destroy(); } catch(e){}
            }

            this.substituicaoState.charts.motivos = new Chart(ctxMotivos.getContext('2d'), {
                type: 'doughnut',
                data: {
                    labels: data.porMotivo.map(d => d.label),
                    datasets: [{
                        data: data.porMotivo.map(d => d.count),
                        backgroundColor: data.porMotivo.map(d => MOTIVOS_CORES[d.motivo] || '#64748b'),
                        borderWidth: 2,
                        borderColor: '#ffffff',
                        hoverOffset: 8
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
                                padding: 12,
                                usePointStyle: true,
                                pointStyle: 'rect',
                                boxWidth: 12,
                                boxHeight: 12,
                                font: { size: 11, family: 'Arial' }
                            }
                        },
                        tooltip: {
                            backgroundColor: '#1f2937',
                            padding: 10,
                            cornerRadius: 8,
                            titleFont: { size: 12, weight: 'bold' },
                            bodyFont: { size: 11 },
                            callbacks: {
                                label: function(context) {
                                    const total = context.dataset.data.reduce((a, b) => a + b, 0);
                                    const pct = total > 0 ? ((context.parsed / total) * 100).toFixed(1) : 0;
                                    return ` ${context.label}: ${context.parsed} (${pct}%)`;
                                }
                            }
                        }
                    }
                }
            });
        }

        const ctxHorarios = document.getElementById('spChartHorarios');
        if (ctxHorarios) {
            if (this.substituicaoState.charts.horarios) {
                try { this.substituicaoState.charts.horarios.destroy(); } catch(e){}
            }

            const horarios = [];
            for (let i = 1; i <= 9; i++) {
                const enc = data.porHorario.find(d => d.horario === i);
                horarios.push(enc ? enc.count : 0);
            }

            const coresBarras = horarios.map((_, i) => HORARIOS_CORES[i] || '#6366f1');

            this.substituicaoState.charts.horarios = new Chart(ctxHorarios.getContext('2d'), {
                type: 'bar',
                data: {
                    labels: ['1º', '2º', '3º', '4º', '5º', '6º', '7º', '8º', '9º'],
                    datasets: [{
                        label: 'Substituições',
                        data: horarios,
                        backgroundColor: coresBarras,
                        borderColor: coresBarras,
                        borderWidth: 1,
                        borderRadius: 6,
                        maxBarThickness: 42,
                        hoverBackgroundColor: coresBarras.map(c => c + 'dd')
                    }]
                },
                options: {
                    responsive: true,
                    maintainAspectRatio: true,
                    plugins: {
                        legend: { display: false },
                        tooltip: {
                            backgroundColor: '#1f2937',
                            padding: 10,
                            cornerRadius: 8,
                            titleFont: { size: 12, weight: 'bold' },
                            bodyFont: { size: 11 },
                            displayColors: false,
                            callbacks: {
                                title: (items) => `${items[0].label} Horário`,
                                label: function(context) {
                                    return `${context.parsed.y} substituição(ões)`;
                                }
                            }
                        }
                    },
                    scales: {
                        y: {
                            beginAtZero: true,
                            ticks: {
                                stepSize: 1,
                                precision: 0,
                                font: { size: 11 }
                            },
                            grid: { color: '#f3f4f6', drawBorder: false }
                        },
                        x: {
                            grid: { display: false },
                            ticks: {
                                font: { size: 11, weight: 'bold' },
                                color: '#374151'
                            }
                        }
                    }
                }
            });
        }

        const ctxDias = document.getElementById('spChartDias');
        if (ctxDias) {
            if (this.substituicaoState.charts.dias) {
                try { this.substituicaoState.charts.dias.destroy(); } catch(e){}
            }

            const [ano, mesNum] = mes.split('-').map(Number);
            const ultimoDia = new Date(ano, mesNum, 0).getDate();
            const labels = [], valores = [];

            for (let i = 1; i <= ultimoDia; i++) {
                labels.push(i);
                const diaStr = `${mes}-${String(i).padStart(2, '0')}`;
                const enc = data.substituicoesPorDia.find(d => d.data === diaStr);
                valores.push(enc ? enc.count : 0);
            }

            const gradiente = ctxDias.getContext('2d').createLinearGradient(0, 0, 0, 300);
            gradiente.addColorStop(0, 'rgba(99, 102, 241, 0.4)');
            gradiente.addColorStop(0.5, 'rgba(139, 92, 246, 0.2)');
            gradiente.addColorStop(1, 'rgba(236, 72, 153, 0.02)');

            this.substituicaoState.charts.dias = new Chart(ctxDias.getContext('2d'), {
                type: 'line',
                data: {
                    labels,
                    datasets: [{
                        label: 'Substituições',
                        data: valores,
                        borderColor: '#6366f1',
                        backgroundColor: gradiente,
                        borderWidth: 3,
                        fill: true,
                        tension: 0.4,
                        pointRadius: valores.map(v => v > 0 ? 5 : 2),
                        pointBackgroundColor: valores.map(v => v > 0 ? '#ef4444' : '#cbd5e1'),
                        pointBorderColor: '#ffffff',
                        pointBorderWidth: 2,
                        pointHoverRadius: 8,
                        pointHoverBackgroundColor: '#dc2626'
                    }]
                },
                options: {
                    responsive: true,
                    maintainAspectRatio: true,
                    plugins: {
                        legend: { display: false },
                        tooltip: {
                            backgroundColor: '#1f2937',
                            padding: 10,
                            cornerRadius: 8,
                            titleFont: { size: 12, weight: 'bold' },
                            bodyFont: { size: 11 },
                            displayColors: false,
                            callbacks: {
                                title: (items) => `📅 Dia ${items[0].label}`,
                                label: function(context) {
                                    const valor = context.parsed.y;
                                    return valor > 0
                                        ? `${valor} substituição(ões)`
                                        : 'Nenhuma substituição';
                                }
                            }
                        }
                    },
                    scales: {
                        y: {
                            beginAtZero: true,
                            ticks: {
                                stepSize: 1,
                                precision: 0,
                                font: { size: 11 }
                            },
                            grid: { color: '#f3f4f6', drawBorder: false }
                        },
                        x: {
                            grid: { display: false },
                            ticks: {
                                font: { size: 10 },
                                maxRotation: 0,
                                autoSkip: true,
                                maxTicksLimit: 15
                            }
                        }
                    }
                }
            });
        }

        const ctxTurmas = document.getElementById('spChartTurmas');
        if (ctxTurmas) {
            if (this.substituicaoState.charts.turmas) {
                try { this.substituicaoState.charts.turmas.destroy(); } catch(e){}
            }

            const coresTurmas = data.porTurma.map((_, i) => TURMAS_CORES[i % TURMAS_CORES.length]);

            this.substituicaoState.charts.turmas = new Chart(ctxTurmas.getContext('2d'), {
                type: 'bar',
                data: {
                    labels: data.porTurma.map(d => d.turma),
                    datasets: [{
                        label: 'Substituições',
                        data: data.porTurma.map(d => d.count),
                        backgroundColor: coresTurmas,
                        borderColor: coresTurmas,
                        borderWidth: 1,
                        borderRadius: 6,
                        maxBarThickness: 28,
                        hoverBackgroundColor: coresTurmas.map(c => c + 'dd')
                    }]
                },
                options: {
                    responsive: true,
                    maintainAspectRatio: true,
                    indexAxis: 'y',
                    plugins: {
                        legend: { display: false },
                        tooltip: {
                            backgroundColor: '#1f2937',
                            padding: 10,
                            cornerRadius: 8,
                            titleFont: { size: 12, weight: 'bold' },
                            bodyFont: { size: 11 },
                            displayColors: false,
                            callbacks: {
                                title: (items) => `🏫 ${items[0].label}`,
                                label: function(context) {
                                    return `${context.parsed.x} substituição(ões)`;
                                }
                            }
                        }
                    },
                    scales: {
                        x: {
                            beginAtZero: true,
                            ticks: {
                                stepSize: 1,
                                precision: 0,
                                font: { size: 11 }
                            },
                            grid: { color: '#f3f4f6', drawBorder: false }
                        },
                        y: {
                            grid: { display: false },
                            ticks: {
                                font: { size: 11, weight: 'bold' },
                                color: '#374151'
                            }
                        }
                    }
                }
            });
        }
    },

    renderizarRankingsSubstituicoes(data) {
        const render = (containerId, dados) => {
            const container = document.getElementById(containerId);
            if (!container) return;

            if (dados.length === 0) {
                container.innerHTML = `
                    <div class="empty-state" style="text-align: center; padding: 30px; color: #9ca3af;">
                        <i class="fas fa-trophy" style="font-size: 32px; margin-bottom: 10px; opacity: 0.5;"></i>
                        <p style="margin: 0;">Nenhum dado disponível</p>
                    </div>
                `;
                return;
            }

            container.innerHTML = dados.map((p, i) => {
                const posClass = i === 0 ? 'gold' : i === 1 ? 'silver' : i === 2 ? 'bronze' : '';
                const medalha = i === 0 ? '🥇' : i === 1 ? '🥈' : i === 2 ? '🥉' : '';

                return `
                    <div class="ranking-item">
                        <div class="ranking-position ${posClass}">
                            ${medalha || (i + 1)}
                        </div>
                        <div class="ranking-info">
                            <div class="ranking-nome">${this.escapeHtml(p.nome)}</div>
                            <div class="ranking-detalhes">${this.escapeHtml(p.eixo || 'Sem eixo')}</div>
                        </div>
                        <div class="ranking-count">${p.count}</div>
                    </div>
                `;
            }).join('');
        };

        render('spRankingAusentes', data.professoresMaisAusentes);
        render('spRankingSubstitutos', data.professoresMaisSubstituiram);
    },

    renderizarUltimasSubstituicoes(lista) {
        const container = document.getElementById('spUltimasSubstituicoes');
        if (!container) return;

        if (!lista || lista.length === 0) {
            container.innerHTML = `
                <div style="text-align: center; padding: 30px; color: #9ca3af;">
                    <i class="fas fa-history" style="font-size: 32px; margin-bottom: 10px; opacity: 0.5;"></i>
                    <p style="margin: 0;">Nenhuma substituição recente</p>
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
                            <th>Ausente</th>
                            <th>Substituto</th>
                            <th>Turma</th>
                        </tr>
                    </thead>
                    <tbody>
                        ${lista.map(s => {
                            const horariosList = (s.horarios && s.horarios.length > 0)
                                ? s.horarios
                                : (s.horario ? [s.horario] : []);

                            const horariosHTML = horariosList.length > 0
                                ? horariosList.map(h => `<span class="badge-custom badge-primary" style="margin-right:3px;">${h}º</span>`).join('')
                                : '<span class="text-muted">-</span>';

                            return `
                                <tr>
                                    <td>
                                        <strong>${new Date(s.data + 'T12:00:00').toLocaleDateString('pt-BR')}</strong>
                                    </td>
                                    <td>${horariosHTML}</td>
                                    <td>${this.escapeHtml(s.professorAusenteNome)}</td>
                                    <td>${this.escapeHtml(s.professorSubstitutoNome)}</td>
                                    <td><span class="badge-custom badge-gray">${this.escapeHtml(s.turma)}</span></td>
                                </tr>
                            `;
                        }).join('')}
                    </tbody>
                </table>
            </div>
        `;
    },

});
