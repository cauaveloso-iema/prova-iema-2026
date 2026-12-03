// frontend/js/gestao-geral/exportacao.js (extraído de gestao-geral.js)

// ============================================
// 📄 GERADOR DE CSV PROFISSIONAL (RELATÓRIO)
// ============================================
/**
 * Gera CSV profissional com cabeçalho, metadados e rodapé.
 *
 * @param {Object} opts
 * @param {string} opts.titulo        - Título do relatório (ex: "Relatório de Atrasos")
 * @param {string} [opts.subtitulo]   - Subtítulo (ex: "Turma: 3º Ano A")
 * @param {string} [opts.setor]       - Setor responsável (ex: "Gestão Geral")
 * @param {Array}  opts.colunas       - [{ label, key, format? }]
 * @param {Array}  opts.registros     - Dados
 * @param {Array<{label:string, valor:string}>} [opts.filtros] - Filtros aplicados
 * @param {string} opts.nomeArquivo   - Nome do arquivo (sem extensão)
 * @param {string} [opts.observacoes] - Observações extras no rodapé
 */
function gerarBaixarCSV(opts) {
    const {
        titulo = 'Relatório',
        subtitulo = '',
        setor = 'Gestão Geral',
        colunas = [],
        registros = [],
        filtros = [],
        nomeArquivo = 'relatorio',
        observacoes = ''
    } = opts || {};

    if (!Array.isArray(colunas) || colunas.length === 0) {
        notificar('⚠️ Nenhuma coluna definida', 'warning');
        return false;
    }
    if (!Array.isArray(registros) || registros.length === 0) {
        notificar('⚠️ Nenhum registro para exportar', 'warning');
        return false;
    }

    // ---------- Helpers ----------
    const agora = new Date();
    const dataGeracao = agora.toLocaleString('pt-BR');
    const dataArquivo = getDataLocalISO(agora);

    // Escapa valor para célula CSV
    const esc = (v) => {
        if (v === null || v === undefined) return '""';
        let s = String(v)
            .replace(/\r\n|\r|\n/g, ' ')   // remove quebras internas
            .replace(/"/g, '""')           // escapa aspas
            .trim();
        return `"${s}"`;
    };

    // Linha com apenas 1 célula (mesclada visualmente)
    const linhaUnica = (texto) => `"${String(texto).replace(/"/g, '""')}"` +
        ';'.repeat(Math.max(0, colunas.length - 1));

    // Linha de cabeçalho da tabela
    const linhaCabecalho = colunas.map(c => esc(c.label)).join(';');

    // Linhas de dados
    const linhasDados = registros.map(reg => {
        return colunas.map(col => {
            let v;
            try {
                v = col.format ? col.format(reg) : reg[col.key];
            } catch (e) {
                console.warn(`Erro coluna ${col.key}:`, e);
                v = '';
            }
            return esc(v);
        }).join(';');
    });

    // ---------- Montagem do CSV ----------
    const L = []; // linhas
    const totalCols = colunas.length;
    const separador = ';'.repeat(totalCols - 1);

    // 🏛️ CABEÇALHO INSTITUCIONAL
    L.push(linhaUnica('IEMA PLENO: SÃO LUÍS - CENTRO'));
    L.push(linhaUnica('Sistema de Atendimentos — EducaPleno'));
    L.push(linhaUnica(`Setor: ${setor}`));
    L.push(linhaUnica('')); // linha em branco

    // 📋 TÍTULO
    L.push(linhaUnica(titulo.toUpperCase()));
    if (subtitulo) L.push(linhaUnica(subtitulo));
    L.push(linhaUnica('')); // linha em branco

    // 📊 METADADOS
    L.push(linhaUnica(`Data de geração: ${dataGeracao}`));
    L.push(linhaUnica(`Total de registros: ${registros.length}`));

    if (filtros.length > 0) {
        L.push(linhaUnica('Filtros aplicados:'));
        filtros.forEach(f => {
            if (f && f.valor) L.push(linhaUnica(`  • ${f.label}: ${f.valor}`));
        });
    }

    if (observacoes) {
        L.push(linhaUnica(`Observações: ${observacoes}`));
    }

    L.push(linhaUnica('')); // linha em branco
    L.push(linhaUnica('─'.repeat(40))); // divisor visual
    L.push(linhaUnica('')); // linha em branco

    // 📋 TABELA
    L.push(linhaCabecalho);
    L.push(...linhasDados);

    L.push(linhaUnica('')); // linha em branco
    L.push(linhaUnica('─'.repeat(40)));
    L.push(linhaUnica('')); // linha em branco

    // 🖋️ RODAPÉ
    L.push(linhaUnica('Documento gerado automaticamente pelo EducaPleno'));
    L.push(linhaUnica(`Setor responsável: ${setor}`));
    L.push(linhaUnica(`Gerado em: ${dataGeracao}`));
    L.push(linhaUnica('Este relatório é de uso interno e confidencial.'));

    // ---------- CSV FINAL ----------
    const csv = '\uFEFF' + L.join('\r\n');

    // ---------- Download ----------
    try {
        const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
        const link = document.createElement('a');
        const url = URL.createObjectURL(blob);
        link.href = url;
        link.download = `${nomeArquivo}_${dataArquivo}.csv`;
        link.style.display = 'none';
        document.body.appendChild(link);
        link.click();
        setTimeout(() => {
            document.body.removeChild(link);
            URL.revokeObjectURL(url);
        }, 100);
        return true;
    } catch (e) {
        console.error('Erro ao gerar CSV:', e);
        notificar('❌ Erro ao gerar CSV', 'error');
        return false;
    }
}

function montarHTMLRelatorio({ titulo, subtitulo, statsHTML, tabelaHTML, assinaturaDigital, logo, carimbo, dataGeracao, nomeSetor }) {
    return `<!DOCTYPE html>
    <html lang="pt-BR">
    <head>
        <meta charset="UTF-8">
        <title>${titulo}</title>
        <style>
            @page { size: A4 portrait; margin: 8mm; }
            * { box-sizing: border-box; margin: 0; padding: 0; }
            body { font-family: 'Times New Roman', Times, serif; font-size: 9.5pt; line-height: 1.25; color: #000; }
            
            .header { text-align: center; border-bottom: 1.5px double #000; padding-bottom: 4px; margin-bottom: 6px; }
            .header img { max-width: 100%; max-height: 14mm; object-fit: contain; display: block; margin: 0 auto 2px; }
            .header h1 { font-size: 10pt; text-transform: uppercase; font-weight: bold; margin: 2px 0 0; }
            .header p { font-size: 8pt; margin: 1px 0 0; }
            
            .titulo { text-align: center; font-size: 11pt; font-weight: bold; background: #dbeafe; padding: 4px 8px; border: 1.5px solid #000; margin: 6px 0 3px; text-transform: uppercase; letter-spacing: 0.5px; }
            .subtitulo { text-align: center; font-size: 9pt; margin: 0 0 6px; font-style: italic; }
            
            .stats { display: flex; gap: 8px; margin: 6px 0 8px; padding: 6px 8px; background: #eef2ff; border-radius: 5px; border: 1px solid #c7d2fe; }
            .stat { text-align: center; flex: 1; border-right: 1px solid #c7d2fe; }
            .stat:last-child { border-right: none; }
            .stat-value { font-size: 13pt; font-weight: bold; color: #1e3c72; line-height: 1; }
            .stat-label { font-size: 7.5pt; color: #666; margin-top: 2px; }
            
            .section-title { font-size: 9pt; font-weight: bold; background: #e8e8e8; padding: 2px 6px; border-left: 3px solid #1e3c72; margin: 6px 0 3px; }
            
            table { width: 100%; border-collapse: collapse; font-size: 8.5pt; margin-bottom: 6px; }
            th { background: #1e3c72; color: white; padding: 4px 5px; text-align: left; border: 1px solid #152a52; font-size: 8pt; }
            td { padding: 3px 5px; border: 1px solid #ddd; vertical-align: top; }
            tr:nth-child(even) { background: #f9fafb; }
            
            .assinaturas { display: flex; justify-content: center; margin-top: 25px; gap: 30px; }
            .assinatura { flex: 0 0 60%; text-align: center; }
            
            .assinatura-container-relatorio { position: relative; min-height: 18mm; display: flex; align-items: flex-end; justify-content: center; padding-bottom: 0; }
            .assinatura-container-relatorio::after { content: ''; position: absolute; bottom: 0; left: 0; right: 0; border-bottom: 1px solid #000; }
            .assinatura-img { max-height: 14mm; max-width: 100%; object-fit: contain; position: relative; z-index: 2; margin-bottom: 1mm; }
            .carimbo-overlay { position: absolute; bottom: 1mm; left: 50%; transform: translateX(-50%); max-height: 15mm; max-width: 55mm; object-fit: contain; opacity: 0.95; pointer-events: none; z-index: 1; }
            
            .assinatura-linha { padding-top: 3px; font-size: 8pt; margin-top: 2px; }
            
            .footer { text-align: center; margin-top: 8px; padding-top: 3px; border-top: 1px solid #ccc; font-size: 6.5pt; color: #666; }
            .footer p { margin: 1px 0; }
            .registro-info { font-size: 7.5pt; color: #666; margin-top: 6px; text-align: center; }
            
            .btn-print { display: block; margin: 10px auto; padding: 8px 20px; background: #1e3c72; color: white; border: none; border-radius: 6px; font-weight: bold; cursor: pointer; font-size: 12px; font-family: Arial, sans-serif; }
            .btn-print:hover { background: #2a5298; }
            
            @media print { .no-print { display: none !important; } body { padding: 0; } }
        </style>
    </head>
    <body>
        <button class="btn-print no-print" onclick="window.print()">🖨️ Imprimir</button>
        <div class="header">
            <img src="${logo}" alt="IEMA" onerror="this.style.display='none'">
            <h1>IEMA Pleno: São Luís - Centro</h1>
            <p>Sistema de Atendimentos — ${nomeSetor}</p>
        </div>
        <div class="titulo">📋 ${titulo}</div>
        ${subtitulo ? `<div class="subtitulo">${escapeHTML(subtitulo)}</div>` : ''}
        ${statsHTML}
        ${tabelaHTML}
        <div class="assinaturas">
            <div class="assinatura">
                <div class="assinatura-container-relatorio">
                    ${assinaturaDigital ? `<img class="assinatura-img" src="${assinaturaDigital}" alt="Assinatura">` : ''}
                    <img class="carimbo-overlay" src="${carimbo}" alt="Carimbo" onerror="this.style.display='none'">
                </div>
                <div class="assinatura-linha">Assinatura do Responsável / ${nomeSetor}</div>
            </div>
        </div>
        <div class="registro-info">Relatório gerado em <strong>${dataGeracao}</strong></div>
        <div class="footer">
            <p>Documento gerado automaticamente pelo EducaPleno</p>
            <p>Setor: ${nomeSetor}</p>
        </div>
    </body>
    </html>`;
}
