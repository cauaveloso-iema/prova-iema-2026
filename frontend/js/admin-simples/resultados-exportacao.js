// frontend/js/admin-simples/resultados-exportacao.js
// Métodos da classe AdminSimples. São acoplados à classe pelo admin-simples.js,
// por isso este arquivo precisa ser carregado ANTES dele.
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

window.__adminSimplesMixins = window.__adminSimplesMixins || {};
window.__adminSimplesMixins['resultados-exportacao'] = {
    exportarResultadosPDF() {
            if (!this.resultadosFiltrados || this.resultadosFiltrados.length === 0) {
                this.showToast('❌ Nenhum resultado para exportar', 'error');
                return;
            }

            this.showToast('📄 Gerando relatório PDF...', 'info');

            try {
                // Criar uma nova janela para o relatório
                const printWindow = window.AppInventor ? null : window.open('', '_blank');
                
                if (!printWindow && !window.AppInventor) {
                    this.showToast('⚠️ Permita popups para gerar o PDF', 'warning');
                    return;
                }

                // Calcular estatísticas
                const totalResultados = this.resultadosFiltrados.length;
                const aprovados = this.resultadosFiltrados.filter(r => r.nota && r.nota >= 7).length;
                const reprovados = this.resultadosFiltrados.filter(r => r.nota && r.nota < 7).length;
                const pendentes = this.resultadosFiltrados.filter(r => !r.nota).length;
                const mediaGeral = this.resultadosFiltrados.filter(r => r.nota).reduce((acc, r) => acc + r.nota, 0) / (this.resultadosFiltrados.filter(r => r.nota).length || 1);
                
                const dataAtual = new Date().toLocaleDateString('pt-BR', {
                    day: '2-digit',
                    month: '2-digit',
                    year: 'numeric',
                    hour: '2-digit',
                    minute: '2-digit'
                });

                // Criar o conteúdo HTML
                let htmlContent = `
        <!DOCTYPE html>
        <html lang="pt-BR">
        <head>
            <meta charset="UTF-8">
            <title>Relatório de Resultados</title>
            <style>
                body {
                    font-family: 'Inter', -apple-system, BlinkMacSystemFont, sans-serif;
                    margin: 0;
                    padding: 20px;
                    background: #fff;
                    color: #333;
                }
                .header {
                    background: linear-gradient(135deg, #667eea, #764ba2);
                    color: white;
                    padding: 30px;
                    border-radius: 12px;
                    margin-bottom: 30px;
                }
                .header h1 {
                    margin: 0;
                    font-size: 28px;
                }
                .header p {
                    margin: 10px 0 0;
                    opacity: 0.9;
                }
                .stats-grid {
                    display: grid;
                    grid-template-columns: repeat(4, 1fr);
                    gap: 20px;
                    margin-bottom: 30px;
                }
                .stat-card {
                    background: #f8f9fa;
                    padding: 20px;
                    border-radius: 12px;
                    border-left: 4px solid #667eea;
                }
                .stat-card .label {
                    font-size: 14px;
                    color: #6c757d;
                    margin-bottom: 5px;
                }
                .stat-card .value {
                    font-size: 28px;
                    font-weight: 600;
                    color: #333;
                }
                .stat-card .detail {
                    font-size: 12px;
                    color: #6c757d;
                    margin-top: 5px;
                }
                table {
                    width: 100%;
                    border-collapse: collapse;
                    margin-top: 20px;
                    font-size: 12px;
                }
                th {
                    background: #f1f3f5;
                    padding: 12px;
                    text-align: left;
                    font-weight: 600;
                    color: #495057;
                }
                td {
                    padding: 10px 12px;
                    border-bottom: 1px solid #e9ecef;
                }
                .status-aprovado {
                    background: #d4edda;
                    color: #155724;
                    padding: 4px 8px;
                    border-radius: 20px;
                    font-size: 11px;
                    font-weight: 600;
                    display: inline-block;
                }
                .status-reprovado {
                    background: #f8d7da;
                    color: #721c24;
                    padding: 4px 8px;
                    border-radius: 20px;
                    font-size: 11px;
                    font-weight: 600;
                    display: inline-block;
                }
                .status-pendente {
                    background: #fff3cd;
                    color: #856404;
                    padding: 4px 8px;
                    border-radius: 20px;
                    font-size: 11px;
                    font-weight: 600;
                    display: inline-block;
                }
                .footer {
                    margin-top: 30px;
                    text-align: center;
                    color: #6c757d;
                    font-size: 12px;
                    border-top: 1px solid #e9ecef;
                    padding-top: 20px;
                }
                @media print {
                    body { print-color-adjust: exact; -webkit-print-color-adjust: exact; }
                }
            </style>
        </head>
        <body>
            <div class="header">
                <h1>📊 Relatório de Resultados</h1>
                <p>Gerado em: ${dataAtual}</p>
                <p>Total de registros: ${this.resultadosFiltrados.length}</p>
                <p>Filtros aplicados: ${typeof this.rfDescreverFiltros === 'function' ? this.rfEsc(this.rfDescreverFiltros()) : 'Nenhum'}</p>
            </div>

            <div class="stats-grid">
                <div class="stat-card">
                    <div class="label">Total de Resultados</div>
                    <div class="value">${totalResultados}</div>
                </div>
                <div class="stat-card" style="border-left-color: #28a745;">
                    <div class="label">Aprovados</div>
                    <div class="value">${aprovados}</div>
                    <div class="detail">${((aprovados / (totalResultados || 1)) * 100).toFixed(1)}%</div>
                </div>
                <div class="stat-card" style="border-left-color: #dc3545;">
                    <div class="label">Reprovados</div>
                    <div class="value">${reprovados}</div>
                    <div class="detail">${((reprovados / (totalResultados || 1)) * 100).toFixed(1)}%</div>
                </div>
                <div class="stat-card" style="border-left-color: #ffc107;">
                    <div class="label">Média Geral</div>
                    <div class="value">${mediaGeral.toFixed(2)}</div>
                </div>
            </div>

            <table>
                <thead>
                    <tr>
                        <th>Aluno</th>
                        <th>Email</th>
                        <th>Matrícula</th>
                        <th>Turma</th>
                        <th>Prova</th>
                        <th>Data</th>
                        <th>Nota</th>
                        <th>Acertos</th>
                        <th>Status</th>
                    </tr>
                </thead>
                <tbody>
        `;

                // Adicionar linhas da tabela
                this.resultadosFiltrados.slice(0, 100).forEach(r => {
                    const data = r.dataRealizacao ? new Date(r.dataRealizacao).toLocaleDateString('pt-BR') : 'N/A';
                    const statusClass = r.nota ? (r.nota >= 7 ? 'status-aprovado' : 'status-reprovado') : 'status-pendente';
                    const statusText = r.nota ? (r.nota >= 7 ? 'Aprovado' : 'Reprovado') : 'Pendente';
                    
                    htmlContent += `
                    <tr>
                        <td>${r.alunoNome || ''}</td>
                        <td>${r.alunoEmail || ''}</td>
                        <td>${r.alunoMatricula || ''}</td>
                        <td>${r.alunoTurma || ''}</td>
                        <td>${r.provaTitulo || ''}</td>
                        <td>${data}</td>
                        <td style="font-weight: 600; color: ${r.nota ? (r.nota >= 7 ? '#28a745' : '#dc3545') : '#6c757d'};">${r.nota ? r.nota.toFixed(2) : '-'}</td>
                        <td>${r.acertos}/${r.total}</td>
                        <td><span class="${statusClass}">${statusText}</span></td>
                    </tr>
                    `;
                });

                if (this.resultadosFiltrados.length > 100) {
                    htmlContent += `<tr><td colspan="9" style="text-align: center; padding: 15px; color: #6c757d;">Mostrando 100 de ${this.resultadosFiltrados.length} resultados</td></tr>`;
                }

                htmlContent += `
                </tbody>
            </table>

            <div class="footer">
                <p>Relatório gerado automaticamente pelo EducaPleno</p>
            </div>
        </body>
        </html>
        `;

                if (window.AppInventor) {
                    window.baixarPdfApp(htmlContent, 'resultados_' + Date.now() + '.pdf');
                    return;
                }

                // Escrever na nova janela
                printWindow.document.write(htmlContent);
                printWindow.document.close();

                // Aguardar carregamento e chamar print
                setTimeout(() => {
                    printWindow.focus();
                    printWindow.print();
                }, 500);

                this.showToast('📄 Relatório gerado! Verifique a janela de impressão.', 'success');

            } catch (error) {
                console.error('❌ Erro ao gerar PDF:', error);
                this.showToast('❌ Erro ao gerar relatório PDF', 'error');
            }
        },

    exportarResultadosCSV() {
            if (!this.resultadosFiltrados || this.resultadosFiltrados.length === 0) {
                this.showToast('❌ Nenhum resultado para exportar', 'error');
                return;
            }

            try {
                // Mostrar toast de processo
                this.showToast('📥 Gerando arquivo CSV...', 'info');

                // Definir o cabeçalho do CSV
                const headers = [
                    'Aluno',
                    'Email',
                    'Matrícula',
                    'Turma',
                    'Prova',
                    'Professor',
                    'Disciplina',
                    'Data',
                    'Nota',
                    'Acertos',
                    'Total',
                    'Percentual',
                    'Tempo (min)',
                    'Status'
                ];

                // Construir o conteúdo do CSV
                let csvContent = headers.join(',') + '\n';

                this.resultadosFiltrados.forEach(r => {
                    const data = r.dataRealizacao ? new Date(r.dataRealizacao).toLocaleDateString('pt-BR') : 'N/A';
                    const status = r.nota ? (r.nota >= 7 ? 'Aprovado' : 'Reprovado') : 'Pendente';
                    const percentual = r.total > 0 ? Math.round((r.acertos / r.total) * 100) : 0;
                    
                    // Escapar aspas duplas nos campos de texto
                    const alunoNome = (r.alunoNome || '').replace(/"/g, '""');
                    const alunoEmail = (r.alunoEmail || '').replace(/"/g, '""');
                    const alunoMatricula = (r.alunoMatricula || '').replace(/"/g, '""');
                    const alunoTurma = (r.alunoTurma || '').replace(/"/g, '""');
                    const provaTitulo = (r.provaTitulo || '').replace(/"/g, '""');
                    
                    const linha = [
                        `"${alunoNome}"`,
                        `"${alunoEmail}"`,
                        `"${alunoMatricula}"`,
                        `"${alunoTurma}"`,
                        `"${provaTitulo}"`,
                        `"${String(r.professorNome || '').replace(/"/g, '""')}"`,
                        `"${String(r.disciplina || '').replace(/"/g, '""')}"`,
                        `"${data}"`,
                        r.nota || '',
                        r.acertos,
                        r.total,
                        percentual,
                        Math.round(r.tempoGasto / 60) || 0,
                        `"${status}"`
                    ].join(',');
                    
                    csvContent += linha + '\n';
                });

                // Criar o blob com BOM para UTF-8
                const blob = new Blob(['\uFEFF' + csvContent], { type: 'text/csv;charset=utf-8;' });
                
                // Criar URL do blob
                const url = window.URL.createObjectURL(blob);
                
                // Criar link de download
                const link = document.createElement('a');
                link.href = url;
                link.download = `resultados-${new Date().toISOString().slice(0, 10)}.csv`;
                link.style.display = 'none';
                
                // Adicionar ao DOM, clicar e remover
                document.body.appendChild(link);
                link.click();
                document.body.removeChild(link);
                
                // Limpar a URL
                window.URL.revokeObjectURL(url);
                
                this.showToast('✅ Resultados exportados com sucesso!', 'success');
                
            } catch (error) {
                console.error('❌ Erro ao exportar CSV:', error);
                this.showToast('❌ Erro ao exportar resultados', 'error');
            }
        }
};