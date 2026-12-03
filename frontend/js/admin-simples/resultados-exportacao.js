// frontend/js/admin-simples/resultados-exportacao.js (extraído de admin-simples.js)
// Métodos da classe AdminSimples. São acoplados à classe pelo admin-simples.js,
// por isso este arquivo precisa ser carregado ANTES dele.
'use strict';

window.__adminSimplesMixins = window.__adminSimplesMixins || {};
window.__adminSimplesMixins['resultados-exportacao'] = {
    // ============================================================================
    // EXPORTAÇÕES
    // ============================================================================
    exportarResultadosPDF() {
        if (!this.resultadosFiltrados || this.resultadosFiltrados.length === 0) {
            this.showToast('❌ Nenhum resultado para exportar', 'error');
            return;
        }

        this.showToast('📄 Gerando PDF...', 'info');

        try {
            const printWindow = window.open('', '_blank');
            if (!printWindow) {
                this.showToast('⚠️ Permita popups', 'warning');
                return;
            }

            const total = this.resultadosFiltrados.length;
            const aprovados = this.resultadosFiltrados.filter(r => r.nota && r.nota >= 7).length;
            const reprovados = this.resultadosFiltrados.filter(r => r.nota && r.nota < 7).length;
            const notas = this.resultadosFiltrados.filter(r => r.nota);
            const media = notas.length > 0
                ? (notas.reduce((a, r) => a + r.nota, 0) / notas.length).toFixed(2)
                : '0.00';

            const dataAtual = new Date().toLocaleString('pt-BR');

            let html = `<!DOCTYPE html><html lang="pt-BR"><head><meta charset="UTF-8">
                <title>Relatório de Resultados</title>
                <style>
                    body { font-family:'Inter',sans-serif; margin:0; padding:20px; background:#fff; color:#333; }
                    .header { background:linear-gradient(135deg,#667eea,#764ba2); color:white;
                        padding:30px; border-radius:12px; margin-bottom:30px; }
                    .header h1 { margin:0; font-size:28px; }
                    .header p { margin:10px 0 0; opacity:0.9; }
                    .stats-grid { display:grid; grid-template-columns:repeat(4,1fr); gap:20px; margin-bottom:30px; }
                    .stat-card { background:#f8f9fa; padding:20px; border-radius:12px;
                        border-left:4px solid #667eea; }
                    .stat-card .label { font-size:14px; color:#6c757d; margin-bottom:5px; }
                    .stat-card .value { font-size:28px; font-weight:600; color:#333; }
                    table { width:100%; border-collapse:collapse; margin-top:20px; font-size:12px; }
                    th { background:#f1f3f5; padding:12px; text-align:left; font-weight:600; }
                    td { padding:10px 12px; border-bottom:1px solid #e9ecef; }
                    .status-aprovado { background:#d4edda; color:#155724; padding:4px 8px;
                        border-radius:20px; font-size:11px; }
                    .status-reprovado { background:#f8d7da; color:#721c24; padding:4px 8px;
                        border-radius:20px; font-size:11px; }
                    .status-pendente { background:#fff3cd; color:#856404; padding:4px 8px;
                        border-radius:20px; font-size:11px; }
                    .footer { margin-top:30px; text-align:center; color:#6c757d;
                        font-size:12px; border-top:1px solid #e9ecef; padding-top:20px; }
                    @media print { body { print-color-adjust:exact; -webkit-print-color-adjust:exact; } }
                </style></head><body>
                <div class="header">
                    <h1>📊 Relatório de Resultados</h1>
                    <p>Gerado em: ${dataAtual}</p>
                    <p>Total: ${this.resultadosFiltrados.length}</p>
                </div>
                <div class="stats-grid">
                    <div class="stat-card"><div class="label">Total</div><div class="value">${total}</div></div>
                    <div class="stat-card" style="border-left-color:#28a745;">
                        <div class="label">Aprovados</div><div class="value">${aprovados}</div>
                    </div>
                    <div class="stat-card" style="border-left-color:#dc3545;">
                        <div class="label">Reprovados</div><div class="value">${reprovados}</div>
                    </div>
                    <div class="stat-card" style="border-left-color:#ffc107;">
                        <div class="label">Média</div><div class="value">${media}</div>
                    </div>
                </div>
                <table><thead><tr>
                    <th>Aluno</th><th>Email</th><th>Matrícula</th><th>Turma</th>
                    <th>Prova</th><th>Data</th><th>Nota</th><th>Acertos</th><th>Status</th>
                </tr></thead><tbody>`;

            this.resultadosFiltrados.slice(0, 100).forEach(r => {
                const data = r.dataRealizacao ? new Date(r.dataRealizacao).toLocaleDateString('pt-BR') : 'N/A';
                const statusClass = r.nota ? (r.nota >= 7 ? 'status-aprovado' : 'status-reprovado') : 'status-pendente';
                const statusText = r.nota ? (r.nota >= 7 ? 'Aprovado' : 'Reprovado') : 'Pendente';
                html += `<tr>
                    <td>${r.alunoNome || ''}</td><td>${r.alunoEmail || ''}</td>
                    <td>${r.alunoMatricula || ''}</td><td>${r.alunoTurma || ''}</td>
                    <td>${r.provaTitulo || ''}</td><td>${data}</td>
                    <td style="font-weight:600;color:${r.nota ? (r.nota >= 7 ? '#28a745' : '#dc3545') : '#6c757d'};">
                        ${r.nota ? r.nota.toFixed(2) : '-'}
                    </td>
                    <td>${r.acertos}/${r.total}</td>
                    <td><span class="${statusClass}">${statusText}</span></td>
                </tr>`;
            });

            if (this.resultadosFiltrados.length > 100) {
                html += `<tr><td colspan="9" style="text-align:center;padding:15px;color:#6c757d;">
                    Mostrando 100 de ${this.resultadosFiltrados.length}
                </td></tr>`;
            }

            html += `</tbody></table>
                <div class="footer"><p>Relatório gerado pelo EducaPleno</p></div>
            </body></html>`;

            printWindow.document.write(html);
            printWindow.document.close();
            setTimeout(() => { printWindow.focus(); printWindow.print(); }, 500);
            this.showToast('📄 Relatório gerado!', 'success');
        } catch (error) {
            console.error('❌ Erro:', error);
            this.showToast('❌ Erro ao gerar PDF', 'error');
        }
    },

    exportarResultadosCSV() {
        if (!this.resultadosFiltrados || this.resultadosFiltrados.length === 0) {
            this.showToast('❌ Nenhum resultado', 'error');
            return;
        }

        try {
            this.showToast('📥 Gerando CSV...', 'info');

            const headers = ['Aluno', 'Email', 'Matrícula', 'Turma', 'Prova', 'Data',
                'Nota', 'Acertos', 'Total', 'Percentual', 'Tempo (min)', 'Status'];
            let csv = headers.join(',') + '\n';

            this.resultadosFiltrados.forEach(r => {
                const data = r.dataRealizacao ? new Date(r.dataRealizacao).toLocaleDateString('pt-BR') : 'N/A';
                const status = r.nota ? (r.nota >= 7 ? 'Aprovado' : 'Reprovado') : 'Pendente';
                const percentual = r.total > 0 ? Math.round((r.acertos / r.total) * 100) : 0;

                const linha = [
                    `"${(r.alunoNome || '').replace(/"/g, '""')}"`,
                    `"${(r.alunoEmail || '').replace(/"/g, '""')}"`,
                    `"${(r.alunoMatricula || '').replace(/"/g, '""')}"`,
                    `"${(r.alunoTurma || '').replace(/"/g, '""')}"`,
                    `"${(r.provaTitulo || '').replace(/"/g, '""')}"`,
                    `"${data}"`, r.nota || '', r.acertos, r.total, percentual,
                    Math.round(r.tempoGasto / 60) || 0, `"${status}"`
                ].join(',');
                csv += linha + '\n';
            });

            const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' });
            const url = window.URL.createObjectURL(blob);
            const link = document.createElement('a');
            link.href = url;
            link.download = `resultados-${new Date().toISOString().slice(0, 10)}.csv`;
            link.style.display = 'none';
            document.body.appendChild(link);
            link.click();
            document.body.removeChild(link);
            window.URL.revokeObjectURL(url);

            this.showToast('✅ CSV exportado!', 'success');
        } catch (error) {
            console.error('❌ Erro:', error);
            this.showToast('❌ Erro ao exportar', 'error');
        }
    },
};
