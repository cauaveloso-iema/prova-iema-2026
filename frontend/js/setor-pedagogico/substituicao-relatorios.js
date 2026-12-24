// frontend/js/setor-pedagogico/substituicao-relatorios.js (extraído de setor-pedagogico.js)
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

    async gerarRelatorioSubstituicoes() {
        const container = document.getElementById('resultadoRelatorioSubstituicoes');
        if (!container) return;

        container.innerHTML = '<div class="text-center py-5"><div class="loading"></div><p>Gerando relatório...</p></div>';

        try {
            const params = new URLSearchParams();
            const mes = document.getElementById('relatorioMesSubstituicao')?.value;
            const dataInicio = document.getElementById('relatorioDataInicioSubstituicao')?.value;
            const dataFim = document.getElementById('relatorioDataFimSubstituicao')?.value;
            const turma = document.getElementById('relatorioTurmaSubstituicao')?.value;
            const motivo = document.getElementById('relatorioMotivoSubstituicao')?.value;
            const substitutoAusente = document.getElementById('relatorioSubstitutoAusenteSubstituicao')?.value;

            if (mes) params.append('mes', mes);
            if (dataInicio) params.append('dataInicio', dataInicio);
            if (dataFim) params.append('dataFim', dataFim);
            if (turma) params.append('turma', turma);
            if (motivo) params.append('motivo', motivo);
            if (substitutoAusente !== undefined && substitutoAusente !== '') params.append('substitutoAusente', substitutoAusente);

            const response = await fetch(`/api/substituicao-professor/relatorio/gerar?${params.toString()}`, {
                headers: { 'Authorization': `Bearer ${this.token}` }
            });
            const data = await response.json();

            if (!data.success) throw new Error(data.error);

            this.substituicaoState.relatorioAtual = data;

            const btnCSV = document.getElementById('btnExportarCSVSubstituicao');
            if (btnCSV) btnCSV.disabled = false;
            const btnPDF = document.getElementById('btnImprimirRelatorioSubstituicao');
            if (btnPDF) btnPDF.disabled = false;

            let html = `
                <div class="card">
                    <div class="card-body">
                        <h6><i class="fas fa-chart-bar me-2"></i> Resultado do Relatório</h6>
                        <div class="metric-card" style="margin: 15px 0;">
                            <div class="metric-value">${data.total}</div>
                            <div class="metric-label">Total de Substituições</div>
                        </div>
            `;

            if (Object.keys(data.estatisticas.porMotivo).length > 0) {
                html += `<h6 style="margin-top:20px;">Por Motivo</h6><div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:10px;">`;
                Object.entries(data.estatisticas.porMotivo).forEach(([k, v]) => {
                    html += `<span class="badge-custom badge-gray" style="padding:8px 14px;">${k}: <strong>${v}</strong></span>`;
                });
                html += `</div>`;
            }

            if (Object.keys(data.estatisticas.porTurma).length > 0) {
                html += `<h6 style="margin-top:20px;">Por Turma</h6><div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:10px;">`;
                Object.entries(data.estatisticas.porTurma).forEach(([k, v]) => {
                    html += `<span class="badge-custom badge-primary" style="padding:8px 14px;">${k}: <strong>${v}</strong></span>`;
                });
                html += `</div>`;
            }

            if (data.substituicoes.length > 0) {
                html += `
                    <h6 style="margin-top:20px;">Detalhamento</h6>
                    <div class="table-responsive" style="margin-top:10px;">
                        <table class="table table-hover">
                            <thead>
                                <tr>
                                    <th>Data</th><th>Horário</th><th>Ausente</th>
                                    <th>Substituto</th><th>Turma</th><th>Motivo</th>
                                </tr>
                            </thead>
                            <tbody>
                                ${data.substituicoes.map(s => `
                                    <tr ${s.substitutoAusente ? 'style="background: #fef2f2;"' : ''}>
                                        <td>${s.dataFormatada}</td>
                                        <td>${(s.horarios && s.horarios.length > 0 ? s.horarios : (s.horario ? [s.horario] : [])).map(h => `${h}º`).join(', ') || '-'}</td>
                                        <td>${this.escapeHtml(s.professorAusenteNome)}</td>
                                        <td>
                                            ${this.escapeHtml(s.professorSubstitutoNome)}
                                            ${s.substitutoAusente ? '<br><span class="badge bg-danger" style="font-size:10px;">Substituto Ausente</span>' : ''}
                                        </td>
                                        <td>${this.escapeHtml(s.turma)}</td>
                                        <td>${this.escapeHtml(s.motivoLabel)}</td>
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

    exportarCSVSubstituicoes() {
        const data = this.substituicaoState.relatorioAtual;
        if (!data || !data.substituicoes || data.substituicoes.length === 0) {
            this.showToast('⚠️ Gere um relatório primeiro', 'warning');
            return;
        }

        const registros = data.substituicoes;

        // ---------- Colunas ----------
        const colunas = [
            {
                label: 'Data',
                format: (s) => s.dataFormatada
                    || (s.data ? new Date(s.data + 'T12:00:00').toLocaleDateString('pt-BR') : '')
            },
            {
                label: 'Dia da Semana',
                format: (s) => s.diaSemana || ''
            },
            {
                label: 'Horário(s)',
                format: (s) => {
                    const h = s.horarios && s.horarios.length > 0
                        ? s.horarios
                        : (s.horario ? [s.horario] : []);
                    return h.length > 0 ? h.map(n => `${n}º`).join(', ') : '';
                }
            },
            {
                label: 'Professor Ausente',
                format: (s) => s.professorAusenteNome || ''
            },
            {
                label: 'Email Ausente',
                format: (s) => s.professorAusenteEmail || ''
            },
            {
                label: 'Eixo Ausente',
                format: (s) => s.professorAusenteEixo || ''
            },
            {
                label: 'Professor Substituto',
                format: (s) => s.professorSubstitutoNome || ''
            },
            {
                label: 'Email Substituto',
                format: (s) => s.professorSubstitutoEmail || ''
            },
            {
                label: 'Eixo Substituto',
                format: (s) => s.professorSubstitutoEixo || ''
            },
            {
                label: 'Substituto Ausente?',
                format: (s) => s.substitutoAusente ? 'Sim' : 'Não'
            },
            {
                label: 'Motivo da Ausência do Substituto',
                format: (s) => s.substitutoAusenteMotivo || ''
            },
            {
                label: 'Turma',
                format: (s) => s.turma || ''
            },
            {
                label: 'Motivo',
                format: (s) => s.motivoLabel || ''
            },
            {
                label: 'Detalhes do Motivo',
                format: (s) => s.motivoDetalhes || ''
            },
            {
                label: 'Observações',
                format: (s) => s.observacoes || ''
            },
            {
                label: 'Registrado por',
                format: (s) => s.registradoPorNome || ''
            },
            {
                label: 'Data de Registro',
                format: (s) => s.registradoEm
                    ? new Date(s.registradoEm).toLocaleString('pt-BR')
                    : ''
            }
        ];

        // ---------- Filtros aplicados ----------
        const filtros = [];
        const mes = document.getElementById('relatorioMesSubstituicao')?.value;
        const dI = document.getElementById('relatorioDataInicioSubstituicao')?.value;
        const dF = document.getElementById('relatorioDataFimSubstituicao')?.value;
        const turma = document.getElementById('relatorioTurmaSubstituicao')?.value;
        const motivo = document.getElementById('relatorioMotivoSubstituicao')?.value;
        const subAusente = document.getElementById('relatorioSubstitutoAusenteSubstituicao')?.value;

        if (mes) filtros.push({ label: 'Mês', valor: mes });
        if (dI) filtros.push({ label: 'Data inicial', valor: dI });
        if (dF) filtros.push({ label: 'Data final', valor: dF });
        if (turma) filtros.push({ label: 'Turma', valor: turma });
        if (motivo) filtros.push({ label: 'Motivo', valor: motivo });
        if (subAusente === 'true') filtros.push({ label: 'Substituto Ausente', valor: 'Sim' });
        if (subAusente === 'false') filtros.push({ label: 'Substituto Ausente', valor: 'Não' });

        // ---------- Métricas ----------
        const totalComSubstituto = registros.filter(s => !s.substitutoAusente).length;
        const totalSemSubstituto = registros.filter(s => s.substitutoAusente).length;

        const ok = this.gerarBaixarCSV({
            titulo: 'Relatório de Substituições',
            subtitulo: 'Registros de substituição de professores',
            setor: 'Setor Pedagógico',
            colunas,
            registros,
            filtros,
            metricas: {
                'Total de substituições': registros.length,
                'Com substituto presente': totalComSubstituto,
                'Com substituto ausente': totalSemSubstituto,
                'Turmas envolvidas': new Set(registros.map(s => s.turma).filter(Boolean)).size
            },
            nomeArquivo: 'relatorio-substituicoes',
            observacoes: `${registros.length} substituição(ões)`
        });

        if (ok) {
            this.showToast(`✅ CSV exportado (${registros.length} substituição(ões))!`, 'success');
        }
    },

    imprimirRelatorioSubstituicoes() {
        const data = this.substituicaoState.relatorioAtual;
        if (!data || data.substituicoes.length === 0) {
            this.showToast('Gere um relatório primeiro', 'warning');
            return;
        }

        const html = `
            <!DOCTYPE html>
            <html lang="pt-BR">
            <head>
                <meta charset="UTF-8">
                <title>Relatório de Substituições</title>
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
                    .badge-ausente { background: #fee2e2; color: #dc2626; padding: 2px 6px; border-radius: 4px; font-size: 8pt; font-weight: bold; }
                    .footer { margin-top: 20px; text-align: center; font-size: 8pt; color: #666; }
                    .btn-print { display: block; margin: 20px auto; padding: 12px 30px; background: #1e3c72; color: white; border: none; border-radius: 8px; font-weight: bold; cursor: pointer; }
                    @media print { .no-print { display: none; } }
                </style>
            </head>
            <body>
                <button class="btn-print no-print" onclick="window.print()">🖨️ Imprimir</button>
                <div class="header">
                    <h1>IEMA Pleno: São Luís - Centro</h1>
                    <h2>Relatório de Substituições de Professores</h2>
                    <p style="font-size: 9pt; margin-top: 5px;">Gerado em ${new Date().toLocaleString('pt-BR')}</p>
                </div>
                <div class="stats">
                    <div class="stat"><div class="stat-value">${data.total}</div><div class="stat-label">Total</div></div>
                    <div class="stat"><div class="stat-value">${Object.keys(data.estatisticas.porTurma).length}</div><div class="stat-label">Turmas</div></div>
                    <div class="stat"><div class="stat-value">${Object.keys(data.estatisticas.porProfessor).length}</div><div class="stat-label">Professores</div></div>
                </div>
                <table>
                    <thead>
                        <tr>
                            <th>Data</th><th>Horário</th><th>Professor Ausente</th>
                            <th>Professor Substituto</th><th>Turma</th><th>Motivo</th>
                        </tr>
                    </thead>
                    <tbody>
                        ${data.substituicoes.map(s => `
                            <tr>
                                <td>${s.dataFormatada}</td>
                                <td>${(s.horarios && s.horarios.length > 0 ? s.horarios : (s.horario ? [s.horario] : [])).map(h => `${h}º`).join(', ') || '-'}</td>
                                <td>${this.escapeHtml(s.professorAusenteNome)}</td>
                                <td>
                                    ${this.escapeHtml(s.professorSubstitutoNome)}
                                    ${s.substitutoAusente ? '<br><span class="badge-ausente">⚠️ Substituto Ausente</span>' : ''}
                                </td>
                                <td>${this.escapeHtml(s.turma)}</td>
                                <td>${this.escapeHtml(s.motivoLabel)}</td>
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

        if (window.AppInventor) { window.baixarPdfApp(html, 'relatorio_substituicoes_' + Date.now() + '.pdf'); return; }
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
        gerarRelatorioSubstituicoes: { campos: true, espera: 1500, desativa: '[onclick*="exportarCSVSubstituicoes("], [onclick*="imprimirRelatorioSubstituicoes("]' },
        exportarCSVSubstituicoes: { espera: 1500 },
        imprimirRelatorioSubstituicoes: { espera: 3000 },
    };
    Object.entries(regras).forEach(([nome, regra]) => {
        if (typeof SetorPedagogico.prototype[nome] === 'function') SetorPedagogico.prototype[nome] = travar(nome, SetorPedagogico.prototype[nome], regra);
    });
})();