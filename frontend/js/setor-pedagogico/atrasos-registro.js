// frontend/js/setor-pedagogico/atrasos-relatorios.js (extraído de setor-pedagogico.js)
// Requer js/setor-pedagogico.js carregado antes.
'use strict';

// PDF dentro do aplicativo: gera o arquivo e baixa (mesmo caminho do backup)
window.baixarPdfApp = function (html, nome) {
    const deitado = /@page\s*\{[^}]*landscape/i.test(html);
    const largura = deitado ? 1123 : 794;
    const aviso = document.createElement('div');
    aviso.style.cssText = 'position:fixed;left:16px;right:16px;bottom:24px;z-index:2147483647;background:#0f1535;color:#fff;padding:14px;border-radius:10px;text-align:center';
    aviso.textContent = 'Preparando o download...';
    const quadro = document.createElement('iframe');
    quadro.style.cssText = 'position:fixed;left:-10000px;top:0;width:' + largura + 'px;height:1123px;border:0';
    document.body.append(quadro, aviso);
    const fim = (texto) => { aviso.textContent = texto; quadro.remove(); setTimeout(() => aviso.remove(), 6000); };
    const doc = quadro.contentDocument;
    doc.open();
    doc.write(html.replace(/<script[\s\S]*?<\/script>/gi, '').replace('</head>', '<style>.no-print,.btn-print{display:none!important}</style></head>'));
    doc.close();
    const lib = doc.createElement('script');
    lib.src = 'https://cdnjs.cloudflare.com/ajax/libs/html2pdf.js/0.10.1/html2pdf.bundle.min.js';
    lib.onerror = () => fim('Erro: o gerador de PDF não carregou.');
    lib.onload = () => {
        quadro.contentWindow.html2pdf().set({
            margin: 6,
            image: { type: 'jpeg', quality: 0.92 },
            html2canvas: { scale: 1.5, useCORS: true, windowWidth: largura },
            jsPDF: { unit: 'mm', format: 'a4', orientation: deitado ? 'landscape' : 'portrait' },
            pagebreak: { mode: ['css', 'legacy'], avoid: 'tr' }
        }).from(doc.body).outputPdf('blob').then((blob) => {
            const a = document.createElement('a');
            a.href = URL.createObjectURL(new Blob([blob], { type: 'application/pdf' }));
            a.download = nome;
            document.body.appendChild(a);
            a.click();
            a.remove();
            fim('Download enviado: ' + nome);
        }).catch((erro) => fim('Erro ao gerar o PDF: ' + erro.message));
    };
    doc.head.appendChild(lib);
};


Object.assign(SetorPedagogico.prototype, {

    async gerarRelatorioAtrasos() {
        const container = document.getElementById('resultadoRelatorioAtrasos');
        if (!container) return;

        container.innerHTML = '<div class="text-center py-5"><div class="loading"></div><p>Gerando relatório...</p></div>';

        try {
            const params = new URLSearchParams();
            const mes = document.getElementById('relatorioMesAtraso')?.value;
            const dataInicio = document.getElementById('relatorioDataInicioAtraso')?.value;
            const dataFim = document.getElementById('relatorioDataFimAtraso')?.value;
            const professorId = document.getElementById('relatorioProfessorAtraso')?.value;
            const motivo = document.getElementById('relatorioMotivoAtraso')?.value;

            if (mes) params.append('mes', mes);
            if (dataInicio) params.append('dataInicio', dataInicio);
            if (dataFim) params.append('dataFim', dataFim);
            if (professorId) params.append('professorId', professorId);
            if (motivo) params.append('motivo', motivo);

            const response = await fetch(`/api/atraso-professor/relatorio/gerar?${params.toString()}`, {
                headers: { 'Authorization': `Bearer ${this.token}` }
            });
            const data = await response.json();

            if (!data.success) throw new Error(data.error);

            this.atrasosState = this.atrasosState || {};
            this.atrasosState.relatorioAtual = data;

            const btnCSV = document.getElementById('btnExportarCSVAtraso');
            if (btnCSV) btnCSV.disabled = false;
            const btnPDF = document.getElementById('btnImprimirRelatorioAtraso');
            if (btnPDF) btnPDF.disabled = false;

            let html = `
                <div class="card">
                    <div class="card-body">
                        <h6><i class="fas fa-chart-bar me-2"></i> Resultado do Relatório</h6>

                        <div class="row mt-3">
                            <div class="col-md-4 mb-3">
                                <div class="metric-card">
                                    <div class="metric-value">${data.total}</div>
                                    <div class="metric-label">Total de Atrasos</div>
                                </div>
                            </div>
                            <div class="col-md-4 mb-3">
                                <div class="metric-card">
                                    <div class="metric-value">${data.totalFormatado}</div>
                                    <div class="metric-label">Tempo Total</div>
                                </div>
                            </div>
                            <div class="col-md-4 mb-3">
                                <div class="metric-card">
                                    <div class="metric-value">${Object.keys(data.estatisticas.porProfessor).length}</div>
                                    <div class="metric-label">Professores</div>
                                </div>
                            </div>
                        </div>
            `;

            if (Object.keys(data.estatisticas.porMotivo).length > 0) {
                html += `<h6 style="margin-top:20px;">Por Motivo</h6><div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:10px;">`;
                Object.entries(data.estatisticas.porMotivo).forEach(([k, v]) => {
                    html += `<span class="badge-custom badge-gray" style="padding:8px 14px;">${k}: <strong>${v}</strong></span>`;
                });
                html += `</div>`;
            }

            if (data.atrasos.length > 0) {
                html += `
                    <h6 style="margin-top:20px;">Detalhamento</h6>
                    <div class="table-responsive" style="margin-top:10px;">
                        <table class="table table-hover">
                            <thead>
                                <tr>
                                    <th>Data</th>
                                    <th>Horário</th>
                                    <th>Professor</th>
                                    <th>Turma</th>
                                    <th>Minutos</th>
                                    <th>Motivo</th>
                                </tr>
                            </thead>
                            <tbody>
                                ${data.atrasos.map(a => `
                                    <tr>
                                        <td>${a.dataFormatada}</td>
                                        <td>${a.horario}º</td>
                                        <td>${this.escapeHtml(a.professorNome)}</td>
                                        <td>${this.escapeHtml(a.turma || '-')}</td>
                                        <td>${a.minutosAtraso > 0 ? `${a.minutosAtraso} min` : '-'}</td>
                                        <td>${this.escapeHtml(a.motivoLabel)}</td>
                                    </tr>
                                `).join('')}
                            </tbody>
                        </table>
                    </div>
                `;
            }

            html += `</div></div>`;
            container.innerHTML = html;

        } catch (error) {
            console.error(error);
            container.innerHTML = `<div class="empty-state"><i class="fas fa-exclamation-triangle"></i><h4>Erro</h4><p>${error.message}</p></div>`;
        }
    },

    exportarCSVAtrasos() {
        const data = this.atrasosState?.relatorioAtual;
        if (!data || !data.atrasos || data.atrasos.length === 0) {
            this.showToast('⚠️ Gere um relatório primeiro', 'warning');
            return;
        }

        const registros = data.atrasos;

        // ---------- Colunas ----------
        const colunas = [
            {
                label: 'Data',
                format: (a) => a.dataFormatada
                    || (a.data ? new Date(a.data + 'T12:00:00').toLocaleDateString('pt-BR') : '')
            },
            {
                label: 'Dia da Semana',
                format: (a) => a.diaSemana || ''
            },
            {
                label: 'Horário',
                format: (a) => a.horario ? `${a.horario}º Horário` : ''
            },
            {
                label: 'Horário de Chegada',
                format: (a) => a.horarioChegada || ''
            },
            {
                label: 'Professor',
                format: (a) => a.professorNome || ''
            },
            {
                label: 'Matrícula',
                format: (a) => a.professorMatricula || ''
            },
            {
                label: 'Email',
                format: (a) => a.professorEmail || ''
            },
            {
                label: 'Eixo',
                format: (a) => a.professorEixo || ''
            },
            {
                label: 'Turma',
                format: (a) => a.turma || ''
            },
            {
                label: 'Minutos de Atraso',
                format: (a) => (a.minutosAtraso && a.minutosAtraso > 0)
                    ? `${a.minutosAtraso} min`
                    : '0'
            },
            {
                label: 'Motivo',
                format: (a) => a.motivoLabel || ''
            },
            {
                label: 'Detalhes do Motivo',
                format: (a) => a.motivoDetalhes || ''
            },
            {
                label: 'Observações',
                format: (a) => a.observacoes || ''
            },
            {
                label: 'Registrado por',
                format: (a) => a.registradoPorNome || ''
            },
            {
                label: 'Data de Registro',
                format: (a) => a.registradoEm
                    ? new Date(a.registradoEm).toLocaleString('pt-BR')
                    : ''
            }
        ];

        // ---------- Filtros aplicados ----------
        const filtros = [];
        const mes = document.getElementById('relatorioMesAtraso')?.value;
        const dI = document.getElementById('relatorioDataInicioAtraso')?.value;
        const dF = document.getElementById('relatorioDataFimAtraso')?.value;
        const professorId = document.getElementById('relatorioProfessorAtraso')?.value;
        const motivo = document.getElementById('relatorioMotivoAtraso')?.value;

        if (mes) filtros.push({ label: 'Mês', valor: mes });
        if (dI) filtros.push({ label: 'Data inicial', valor: dI });
        if (dF) filtros.push({ label: 'Data final', valor: dF });
        if (professorId) {
            const prof = this.atrasosState?.professores?.find(p => p.id === professorId);
            filtros.push({ label: 'Professor', valor: prof?.nome || professorId });
        }
        if (motivo) filtros.push({ label: 'Motivo', valor: motivo });

        // ---------- Métricas ----------
        const totalMinutos = registros.reduce((acc, a) => acc + (a.minutosAtraso || 0), 0);
        const totalFormatado = totalMinutos < 60
            ? `${totalMinutos}min`
            : `${Math.floor(totalMinutos / 60)}h ${totalMinutos % 60}min`;

        const ok = this.gerarBaixarCSV({
            titulo: 'Relatório de Atrasos de Professores',
            subtitulo: 'Registros de atrasos do corpo docente',
            setor: 'Setor Pedagógico',
            colunas,
            registros,
            filtros,
            metricas: {
                'Total de atrasos': registros.length,
                'Tempo total': totalFormatado,
                'Professores envolvidos': new Set(registros.map(a => a.professorId).filter(Boolean)).size,
                'Turmas envolvidas': new Set(registros.map(a => a.turma).filter(Boolean)).size
            },
            nomeArquivo: 'relatorio-atrasos-professores',
            observacoes: `${registros.length} atraso(s) registrado(s)`
        });

        if (ok) {
            this.showToast(`✅ CSV exportado (${registros.length} atraso(s))!`, 'success');
        }
    },

    imprimirRelatorioAtrasos() {
        const data = this.atrasosState?.relatorioAtual;
        if (!data || data.atrasos.length === 0) {
            this.showToast('Gere um relatório primeiro', 'warning');
            return;
        }

        const html = `
            <!DOCTYPE html>
            <html lang="pt-BR">
            <head>
                <meta charset="UTF-8">
                <title>Relatório de Atrasos</title>
                <style>
                    @page { size: A4 landscape; margin: 10mm; }
                    * { box-sizing: border-box; margin: 0; padding: 0; }
                    body { font-family: Arial, sans-serif; font-size: 10pt; }
                    .header { text-align: center; margin-bottom: 20px; padding-bottom: 10px; border-bottom: 2px solid #1e3c72; }
                    .header h1 { font-size: 16pt; color: #1e3c72; }
                    .header h2 { font-size: 12pt; font-weight: normal; margin-top: 5px; }
                    .stats { display: flex; gap: 20px; margin-bottom: 20px; padding: 15px; background: #f0f4ff; border-radius: 8px; }
                    .stat { text-align: center; flex: 1; }
                    .stat-value { font-size: 24pt; font-weight: bold; color: #1e3c72; }
                    .stat-label { font-size: 9pt; color: #666; }
                    table { width: 100%; border-collapse: collapse; font-size: 9pt; }
                    th { background: #1e3c72; color: white; padding: 8px; text-align: left; }
                    td { padding: 6px 8px; border-bottom: 1px solid #ddd; }
                    tr:nth-child(even) { background: #f9fafb; }
                    .footer { margin-top: 20px; text-align: center; font-size: 8pt; color: #666; }
                    .btn-print { display: block; margin: 20px auto; padding: 12px 30px; background: #1e3c72; color: white; border: none; border-radius: 8px; font-weight: bold; cursor: pointer; }
                    @media print { .no-print { display: none; } }
                </style>
            </head>
            <body>
                <button class="btn-print no-print" onclick="window.print()">🖨️ Imprimir</button>
                <div class="header">
                    <h1>IEMA Pleno: São Luís - Centro</h1>
                    <h2>Relatório de Atrasos de Professores</h2>
                    <p style="font-size: 9pt; margin-top: 5px;">Gerado em ${new Date().toLocaleString('pt-BR')}</p>
                </div>
                <div class="stats">
                    <div class="stat"><div class="stat-value">${data.total}</div><div class="stat-label">Total de Atrasos</div></div>
                    <div class="stat"><div class="stat-value">${data.totalFormatado}</div><div class="stat-label">Tempo Total</div></div>
                    <div class="stat"><div class="stat-value">${Object.keys(data.estatisticas.porProfessor).length}</div><div class="stat-label">Professores</div></div>
                </div>
                <table>
                    <thead>
                        <tr>
                            <th>Data</th>
                            <th>Dia</th>
                            <th>Horário</th>
                            <th>Professor</th>
                            <th>Turma</th>
                            <th>Minutos</th>
                            <th>Motivo</th>
                        </tr>
                    </thead>
                    <tbody>
                        ${data.atrasos.map(a => `
                            <tr>
                                <td>${a.dataFormatada}</td>
                                <td>${a.diaSemana || '-'}</td>
                                <td>${a.horario}º</td>
                                <td>${this.escapeHtml(a.professorNome)}</td>
                                <td>${this.escapeHtml(a.turma || '-')}</td>
                                <td>${a.minutosAtraso > 0 ? `${a.minutosAtraso} min` : '-'}</td>
                                <td>${this.escapeHtml(a.motivoLabel)}</td>
                            </tr>
                        `).join('')}
                    </tbody>
                </table>
                <div class="footer">
                    <p>EducaPleno - Setor Pedagógico</p>
                </div>
            </body>
            </html>
        `;

        if (window.AppInventor) { window.baixarPdfApp(html, 'relatorio_atrasos_' + Date.now() + '.pdf'); return; }
        const win = window.open('', '_blank');
        win.document.write(html);
        win.document.close();
        win.onload = () => setTimeout(() => win.print(), 500);
    },

});

// ============================================
// BLOQUEIO DOS BOTÕES (evita cliques e requisições repetidas)
// ============================================
(function () {
    const emAndamento = {};
    const valoresDosCampos = () => Array.from(document.querySelectorAll('input, select, textarea'))
        .map(c => c.type === 'checkbox' || c.type === 'radio' ? c.checked : c.value).join('|');

    // espera: tempo mínimo travado | campos: mudar um filtro permite chamar de novo
    // soClique: atualizações feitas pelo próprio sistema (depois de salvar ou excluir) não são bloqueadas
    // semIcone: a função já cuida do próprio botão | desativa: botões travados junto
    function travar(nome, original, { espera = 0, campos, soClique, semIcone, desativa } = {}) {
        return function (...args) {
            const evento = window.event;
            if (soClique && evento?.type !== 'click') return original.apply(this, args);

            const id = nome + JSON.stringify(args) + (campos ? valoresDosCampos() : '');
            if (emAndamento[id]) return emAndamento[id];

            const alvo = evento?.target?.closest?.('button, a');
            const botao = alvo && (alvo.getAttribute('onclick') || '').includes(nome + '(') ? alvo : null;
            const conteudo = botao && !semIcone ? botao.innerHTML : '';
            if (botao) {
                botao.style.pointerEvents = 'none';
                if (!semIcone) {
                    botao.innerHTML = botao.textContent.trim()
                        ? '<i class="fas fa-spinner fa-spin"></i> Aguarde...'
                        : '<i class="fas fa-spinner fa-spin"></i>';
                }
            }

            const travados = desativa ? Array.from(document.querySelectorAll(desativa)).filter(e => !e.disabled) : [];
            if (evento?.target?.type === 'checkbox' && !evento.target.disabled) travados.push(evento.target);
            travados.forEach(e => { e.disabled = true; });

            let resultado;
            try {
                // chama a ação na hora, para o navegador não bloquear a janela de impressão
                resultado = original.apply(this, args);
            } catch (erro) {
                resultado = Promise.reject(erro);
            }

            const promessa = Promise.all([resultado, new Promise(resolve => setTimeout(resolve, espera))])
                .then(([valor]) => valor)
                .finally(() => {
                    delete emAndamento[id];
                    if (botao) {
                        botao.style.pointerEvents = '';
                        if (!semIcone) botao.innerHTML = conteudo;
                    }
                    travados.forEach(e => { e.disabled = false; });
                });
            emAndamento[id] = promessa;
            return promessa;
        };
    }

    const regras = {
        gerarRelatorioAtrasos: { campos: true, espera: 1500, desativa: '[onclick*="exportarCSVAtrasos("], [onclick*="imprimirRelatorioAtrasos("]' },
        exportarCSVAtrasos: { espera: 1500 },
        imprimirRelatorioAtrasos: { espera: 3000 },
    };
    Object.entries(regras).forEach(([nome, regra]) => {
        if (typeof SetorPedagogico.prototype[nome] === 'function') SetorPedagogico.prototype[nome] = travar(nome, SetorPedagogico.prototype[nome], regra);
    });
})();