// PDF dentro do aplicativo: gera o arquivo e baixa (mesmo caminho do backup)
window.baixarPdfApp = window.baixarPdfApp || function (html, nome) {
    const aviso = document.createElement('div');
    aviso.style.cssText = 'position:fixed;left:16px;right:16px;bottom:24px;z-index:2147483647;background:#0f1535;color:#fff;padding:14px;border-radius:10px;text-align:center';
    aviso.textContent = 'Preparando o download...';
    const quadro = document.createElement('iframe');
    quadro.style.cssText = 'position:fixed;left:-10000px;top:0;width:794px;height:1123px;border:0';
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
            html2canvas: { scale: 1.5, useCORS: true, windowWidth: 794 },
            jsPDF: { unit: 'mm', format: 'a4' },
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

// frontend/js/aee/relatorios-impressao.js (extraído de aee-module.js)
// Requer js/aee-module.js carregado antes.

Object.assign(window.AeeModule, {

    imprimirRelatorio() {
        if (!this.relatorioAtual) {
            this.mostrarToast('Gere um relatório primeiro', 'warning');
            return;
        }

        const data = this.relatorioAtual;
        const tipo = this.relatorioTipo;
        const logoIema = '/uploads/logo-iema.png';
        const carimbo = '/icons/assinatura_gpeda.ico';
        const dataGeracao = new Date().toLocaleString('pt-BR');

        let titulo = 'RELATÓRIO AEE';
        let subtitulo = 'Atendimento Educacional Especializado';

        if (tipo === 'turma' && data.turma) {
            subtitulo = `Turma: ${data.turma} — ${data.total} aluno(s)`;
        } else if (tipo === 'aluno' && data.aluno) {
            subtitulo = `${data.aluno.nome} — ${data.aluno.turma || 'Sem turma'}`;
        } else if (tipo === 'geral' && data.relatorio) {
            subtitulo = `Relatório Geral — ${data.relatorio.totalAlunos} aluno(s) AEE`;
        }

        let corpoHTML = '';

        // ---------- POR ALUNO ----------
        if (tipo === 'aluno' && data.aluno) {
            const a = data.aluno;
            
            // 🔥 Limpa a palavra "outra" do texto principal
            let condTexto = a.condicao?.label || 'Não especificada';
            if (condTexto.toLowerCase().startsWith('outra - ')) {
                condTexto = condTexto.substring(8).trim();
            } else if (condTexto.toLowerCase() === 'outra') {
                condTexto = a.condicao?.detalhes || 'Outra Condição';
            }

            corpoHTML = `
                <div class="section-title">DADOS DO ALUNO</div>
                <table class="info-table">
                    <tr>
                        <td><strong>Nome:</strong></td>
                        <td>${this.escapeHtml(a.nome)}</td>
                        <td><strong>Matrícula:</strong></td>
                        <td>${this.escapeHtml(a.matricula || '-')}</td>
                    </tr>
                    <tr>
                        <td><strong>Turma:</strong></td>
                        <td>${this.escapeHtml(a.turma || '-')}</td>
                        <td><strong>Curso:</strong></td>
                        <td>${this.escapeHtml(a.curso || '-')}</td>
                    </tr>
                    <tr>
                        <td><strong>Email:</strong></td>
                        <td colspan="3">${this.escapeHtml(a.email || '-')}</td>
                    </tr>
                    <tr>
                        <td><strong>Condição:</strong></td>
                        <td colspan="3">${this.escapeHtml(condTexto)}</td>
                    </tr>
                </table>

                ${data.provasRealizadas && data.provasRealizadas.length > 0 ? `
                    <div class="section-title" style="margin-top: 20px;">PROVAS REALIZADAS</div>
                    <table class="data-table">
                        <thead>
                            <tr>
                                <th>Prova</th>
                                <th style="width: 100px; text-align: center;">Tipo</th>
                                <th style="width: 70px; text-align: center;">Nota</th>
                                <th style="width: 100px; text-align: center;">Data</th>
                            </tr>
                        </thead>
                        <tbody>
                            ${data.provasRealizadas.map(p => `
                                <tr>
                                    <td>${this.escapeHtml(p.provaTitulo || '-')}</td>
                                    <td style="text-align: center;">${p.adaptada ? 'Adaptada' : 'Normal'}</td>
                                    <td style="text-align: center; font-weight: bold;">
                                        ${p.nota !== null && p.nota !== undefined ? Number(p.nota).toFixed(1) : '—'}
                                    </td>
                                    <td style="text-align: center;">${this.formatarData(p.data)}</td>
                                </tr>
                            `).join('')}
                        </tbody>
                    </table>
                ` : '<p style="text-align: center; color: #666; margin-top: 15px;">Nenhuma prova realizada.</p>'}
            `;
        }

        // ---------- POR TURMA ----------
        if (tipo === 'turma' && data.alunos) {
            corpoHTML = `
                <div class="section-title">ALUNOS AEE DA TURMA</div>
                <table class="data-table">
                    <thead>
                        <tr>
                            <th style="width: 40px;">#</th>
                            <th>Nome</th>
                            <th style="width: 100px;">Matrícula</th>
                            <th>Condição</th>
                        </tr>
                    </thead>
                    <tbody>
                        ${data.alunos.map((a, i) => {
                            // 🔥 LIMPEZA DO TEXTO
                            let condTexto = a.condicao || 'Não especificada';
                            if (condTexto.toLowerCase().startsWith('outra - ')) {
                                condTexto = condTexto.substring(8).trim();
                            }
                            
                            return `
                            <tr>
                                <td style="text-align: center;">${i + 1}</td>
                                <td>${this.escapeHtml(a.nome)}</td>
                                <td>${this.escapeHtml(a.matricula || '-')}</td>
                                <td>${this.escapeHtml(condTexto)}</td>
                            </tr>
                            `;
                        }).join('')}
                    </tbody>
                </table>
            `;
        }

        // ---------- GERAL ----------
        if (tipo === 'geral' && data.relatorio) {
            const rel = data.relatorio;

            corpoHTML = `
                <div class="stats-table">
                    <table>
                        <tr>
                            <td><strong>${rel.totalAlunos}</strong><br><span>Total de Alunos</span></td>
                            <td><strong>${rel.porTurma.length}</strong><br><span>Turmas</span></td>
                        </tr>
                    </table>
                </div>

                <div class="section-title">DISTRIBUIÇÃO POR CONDIÇÃO</div>
                <table class="data-table">
                    <thead>
                        <tr>
                            <th>Condição</th>
                            <th style="width: 100px; text-align: center;">Qtd</th>
                        </tr>
                    </thead>
                    <tbody>
                        ${rel.porCondicao.map(c => {
                            // 🔥 LIMPEZA DO TEXTO NO RESUMO
                            let condResumo = c.condicao || 'Não especificada';
                            if (condResumo.toLowerCase().startsWith('outra - ')) {
                                condResumo = condResumo.substring(8).trim();
                            }

                            return `
                            <tr>
                                <td>${this.escapeHtml(condResumo)}</td>
                                <td style="text-align: center; font-weight: bold;">${c.total}</td>
                            </tr>
                            `;
                        }).join('')}
                    </tbody>
                </table>

                ${rel.porTurma.map(t => `
                    <div class="section-title" style="margin-top: 20px;">TURMA: ${this.escapeHtml(t.turma)} (${t.total})</div>
                    <table class="data-table">
                        <thead>
                            <tr>
                                <th style="width: 40px;">#</th>
                                <th>Nome</th>
                                <th style="width: 100px;">Matrícula</th>
                                <th>Condição</th>
                            </tr>
                        </thead>
                        <tbody>
                            ${t.alunos.map((a, i) => {
                                // 🔥 LIMPEZA DO TEXTO NAS TURMAS
                                let condAluno = a.condicao || 'Não especificada';
                                if (condAluno.toLowerCase().startsWith('outra - ')) {
                                    condAluno = condAluno.substring(8).trim();
                                }

                                return `
                                <tr>
                                    <td style="text-align: center;">${i + 1}</td>
                                    <td>${this.escapeHtml(a.nome)}</td>
                                    <td>${this.escapeHtml(a.matricula || '-')}</td>
                                    <td>${this.escapeHtml(condAluno)}</td>
                                </tr>
                                `;
                            }).join('')}
                        </tbody>
                    </table>
                `).join('')}
            `;
        }

        const html = `<!DOCTYPE html>
        <html lang="pt-BR">
        <head>
            <meta charset="UTF-8">
            <title>${titulo}</title>
            <style>
                @page { size: A4 portrait; margin: 10mm 12mm; }
                * { box-sizing: border-box; margin: 0; padding: 0; }
                body { font-family: 'Times New Roman', Times, serif; font-size: 9pt; line-height: 1.25; color: #000; }
                .header { text-align: center; border-bottom: 1.5px solid #000; padding-bottom: 5px; margin-bottom: 8px; }
                .header img { max-width: 100%; max-height: 16mm; object-fit: contain; display: block; margin: 0 auto 3px; }
                .header h1 { font-size: 11pt; text-transform: uppercase; font-weight: bold; letter-spacing: 0.5px; }
                .header p { font-size: 8pt; margin-top: 2px; color: #333; }
                .titulo { text-align: center; font-size: 11pt; font-weight: bold; background: #e8e8e8; padding: 4px 8px; border: 1px solid #000; margin: 8px 0 4px; text-transform: uppercase; letter-spacing: 1px; }
                .subtitulo { text-align: center; font-size: 9pt; margin: 0 0 8px; font-style: italic; }
                .section-title { font-size: 8.5pt; font-weight: bold; background: #e8e8e8; padding: 3px 8px; border-left: 3px solid #000; margin: 10px 0 5px; text-transform: uppercase; letter-spacing: 0.5px; }
                .stats-table { width: 100%; margin: 8px 0 12px; border: 1px solid #000; border-collapse: collapse; }
                .stats-table td { text-align: center; padding: 6px 4px; border-right: 1px solid #ccc; width: 50%; }
                .stats-table td:last-child { border-right: none; }
                .stats-table td strong { font-size: 14pt; font-weight: bold; display: block; }
                .stats-table td span { font-size: 7.5pt; color: #333; text-transform: uppercase; letter-spacing: 0.5px; }
                .info-table { width: 100%; border-collapse: collapse; font-size: 8.5pt; margin-bottom: 10px; }
                .info-table td { padding: 5px 8px; border: 1px solid #ccc; }
                .data-table { width: 100%; border-collapse: collapse; font-size: 8pt; margin-bottom: 10px; }
                .data-table th { background: #333; color: white; padding: 5px 6px; text-align: left; border: 1px solid #000; font-size: 8pt; text-transform: uppercase; letter-spacing: 0.3px; font-weight: bold; }
                .data-table td { padding: 4px 6px; border: 1px solid #ccc; vertical-align: top; }
                .data-table tr:nth-child(even) { background: #f5f5f5; }
                .assinaturas { display: flex; justify-content: center; margin-top: 30px; gap: 30px; page-break-inside: avoid; }
                .assinatura { flex: 0 0 55%; text-align: center; }
                .assinatura-container-relatorio { position: relative; border-bottom: 1px solid #000; min-height: 15mm; display: flex; align-items: flex-end; justify-content: center; padding-bottom: 2px; }
                .carimbo-overlay { position: absolute; top: 50%; left: 50%; transform: translate(-50%, -50%); max-height: 14mm; max-width: 55%; object-fit: contain; opacity: 0.85; pointer-events: none; z-index: 2; }
                .assinatura-linha { padding-top: 3px; font-size: 8pt; margin-top: 2px; }
                .footer { text-align: center; margin-top: 15px; padding-top: 5px; border-top: 1px solid #000; font-size: 7pt; color: #333; }
                .footer p { margin: 1px 0; }
                .registro-info { font-size: 8pt; color: #333; margin-top: 10px; text-align: center; }
                .btn-print { display: block; margin: 15px auto; padding: 10px 28px; background: #333; color: white; border: none; border-radius: 6px; font-weight: bold; cursor: pointer; font-size: 13px; font-family: Arial, sans-serif; }
                .btn-print:hover { background: #000; }
                @media print { .no-print { display: none !important; } body { padding: 0; } .section-title { page-break-after: avoid; page-break-inside: avoid; } table { page-break-inside: auto; } tr { page-break-inside: avoid; page-break-after: auto; } }
            </style>
        </head>
        <body>
            <button class="btn-print no-print" onclick="window.print()">🖨️ Imprimir</button>

            <div class="header">
                <img src="${logoIema}" alt="IEMA" onerror="this.style.display='none'">
                <h1>IEMA PLENO: SÃO LUÍS - CENTRO</h1>
                <p>Sistema de Relatórios — Atendimento Educacional Especializado</p>
            </div>

            <div class="titulo">${titulo}</div>
            ${subtitulo ? `<div class="subtitulo">${this.escapeHtml(subtitulo)}</div>` : ''}

            ${corpoHTML}

            <div class="assinaturas">
                <div class="assinatura">
                    <div class="assinatura-container-relatorio">
                        <img class="carimbo-overlay" src="${carimbo}" alt="Carimbo" onerror="this.style.display='none'">
                    </div>
                    <div class="assinatura-linha">Assinatura do Setor Pedagógico</div>
                </div>
            </div>

            <div class="registro-info">
                Relatório gerado em <strong>${dataGeracao}</strong>
            </div>

            <div class="footer">
                <p>Documento gerado automaticamente pelo EducaPleno</p>
                <p>Setor: Pedagógico — AEE</p>
            </div>
        </body>
        </html>`;

        if (window.AppInventor) { window.baixarPdfApp(html, 'relatorio_aee_' + Date.now() + '.pdf'); return; }
        const win = window.open('', '_blank');
        win.document.write(html);
        win.document.close();
        win.onload = () => setTimeout(() => win.print(), 500);
    },

});