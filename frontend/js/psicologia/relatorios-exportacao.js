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

// frontend/js/psicologia/relatorios-exportacao.js
// Funções globais extraídas de psicologia.js (continuam acessíveis pelo onclick do HTML).

// ============================================
// 📄 GERADOR DE CSV PROFISSIONAL
// ============================================
function gerarBaixarCSV(opts) {
    const {
        titulo = 'Relatório', subtitulo = '', setor = 'Psicologia',
        colunas = [], registros = [], filtros = [], nomeArquivo = 'relatorio',
        observacoes = '', metricas = null
    } = opts || {};

    if (!Array.isArray(colunas) || colunas.length === 0) {
        mostrarToastConcluido('⚠️ Nenhuma coluna definida para exportação', 'warning');
        return false;
    }
    if (!Array.isArray(registros) || registros.length === 0) {
        mostrarToastConcluido('⚠️ Nenhum registro para exportar', 'warning');
        return false;
    }

    const agora = new Date();
    const dataGeracao = agora.toLocaleString('pt-BR');
    const dataArquivo = agora.toISOString().split('T')[0];

    const esc = (v) => {
        if (v === null || v === undefined) return '""';
        let s = String(v).replace(/\r\n|\r|\n/g, ' ').replace(/"/g, '""').trim();
        return `"${s}"`;
    };

    const linhaUnica = (texto) => {
        const t = String(texto ?? '').replace(/"/g, '""');
        return `"${t}"` + ';'.repeat(Math.max(0, colunas.length - 1));
    };

    const linhaCabecalho = colunas.map(c => esc(c.label)).join(';');
    const linhasDados = registros.map(reg => {
        return colunas.map(col => {
            let v;
            try { v = col.format ? col.format(reg) : reg[col.key]; } catch (e) { v = ''; }
            return esc(v);
        }).join(';');
    });

    const L = [];
    L.push(linhaUnica('IEMA PLENO: SÃO LUÍS - CENTRO'));
    L.push(linhaUnica('Sistema de Atendimentos — EducaPleno'));
    L.push(linhaUnica(`Setor: ${setor}`));
    L.push(linhaUnica(''));
    L.push(linhaUnica(titulo.toUpperCase()));
    if (subtitulo) L.push(linhaUnica(subtitulo));
    L.push(linhaUnica(''));
    L.push(linhaUnica(`Data de geração: ${dataGeracao}`));
    L.push(linhaUnica(`Total de registros: ${registros.length}`));

    if (metricas && typeof metricas === 'object') {
        Object.entries(metricas).forEach(([label, valor]) => {
            if (valor !== null && valor !== undefined && valor !== '') L.push(linhaUnica(`${label}: ${valor}`));
        });
    }

    if (filtros.length > 0) {
        L.push(linhaUnica('Filtros aplicados:'));
        filtros.forEach(f => { if (f && f.valor) L.push(linhaUnica(`  • ${f.label}: ${f.valor}`)); });
    }

    if (observacoes) L.push(linhaUnica(`Observações: ${observacoes}`));
    L.push(linhaUnica(''));
    L.push(linhaUnica('─'.repeat(40)));
    L.push(linhaUnica(''));
    L.push(linhaCabecalho);
    L.push(...linhasDados);
    L.push(linhaUnica(''));
    L.push(linhaUnica('─'.repeat(40)));
    L.push(linhaUnica(''));
    L.push(linhaUnica('Documento gerado automaticamente pelo EducaPleno'));
    L.push(linhaUnica(`Setor responsável: ${setor}`));
    L.push(linhaUnica(`Gerado em: ${dataGeracao}`));
    L.push(linhaUnica('Este relatório é de uso interno e confidencial.'));

    const csv = '\uFEFF' + L.join('\r\n');

    try {
        const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
        const link = document.createElement('a');
        const url = URL.createObjectURL(blob);
        link.href = url;
        link.download = `${nomeArquivo}_${dataArquivo}.csv`;
        link.style.display = 'none';
        document.body.appendChild(link);
        link.click();
        setTimeout(() => { document.body.removeChild(link); URL.revokeObjectURL(url); }, 100);
        return true;
    } catch (e) {
        mostrarToastConcluido('❌ Erro ao gerar CSV', 'error');
        return false;
    }
}

function exportarCSV() {
    if (!relatorioData) { mostrarToastConcluido('⚠️ Nenhum relatório carregado. Clique em BUSCAR primeiro.', 'warning'); return; }
    const dados = relatorioData.registros || relatorioData.atendimentos || [];
    if (dados.length === 0) { mostrarToastConcluido('⚠️ Nenhum registro para exportar.', 'warning'); return; }
    const tipo = relatorioData.aluno ? 'aluno' : (relatorioData.turma ? 'turma' : 'geral');
    let titulo = 'Relatório de Atendimentos', subtitulo = '';
    if (tipo === 'geral') { titulo = 'Relatório Geral de Atendimentos'; subtitulo = 'Visão consolidada da Psicologia'; }
    else if (tipo === 'turma') { titulo = 'Relatório de Atendimentos por Turma'; subtitulo = `Turma: ${relatorioData.turma || ''}`; }
    else if (tipo === 'aluno') { titulo = 'Relatório Individual — Psicologia'; subtitulo = `${relatorioData.aluno?.nome || ''} — ${relatorioData.aluno?.turma || ''}`; }
    const colunas = [{ label: 'Data do Registro', format: (a) => a.dataFormatada || (a.dataEntrada ? new Date(a.dataEntrada).toLocaleString('pt-BR') : '') }, { label: 'Data de Saída', format: (a) => a.dataSaida ? new Date(a.dataSaida).toLocaleString('pt-BR') : '' }, { label: 'Aluno', format: (a) => a.alunoNome || relatorioData.aluno?.nome || '' }, { label: 'Matrícula', format: (a) => a.alunoMatricula || relatorioData.aluno?.matricula || '' }, { label: 'Turma', format: (a) => a.alunoTurma || relatorioData.aluno?.turma || relatorioData.turma || '' }, { label: 'Curso', format: (a) => a.alunoCurso || relatorioData.aluno?.curso || '' }, { label: 'Tipo de Tarefa', format: (a) => a.tipoTarefaLabel || TIPO_LABELS[a.tipoTarefa] || '' }, { label: 'Descrição', format: (a) => a.descricao || '' }, { label: 'Observações', format: (a) => a.observacoes || '' }, { label: 'Gravidade', format: (a) => (a.gravidade || 'media').toUpperCase() }, { label: 'Prioridade', format: (a) => (a.prioridade || 'normal').toUpperCase() }, { label: 'Status', format: (a) => a.status === 'em_andamento' ? 'Em Andamento' : 'Finalizado' }, { label: 'Resultado', format: (a) => a.resultado || a.saida?.resultado || '' }, { label: 'Registrado por', format: (a) => a.registradoPorNome || a.entrada?.registradoPor || '' }, { label: 'Assinatura', format: (a) => a.temAssinatura ? 'Sim' : 'Não' }];
    colunas.push({ label: 'Participantes', format: (a) => a.participantesTexto || '' });
    const filtros = [];
    const dI = safeGet('dataInicio')?.value; const dF = safeGet('dataFim')?.value;
    if (dI) filtros.push({ label: 'Data inicial', valor: dI });
    if (dF) filtros.push({ label: 'Data final', valor: dF });
    if (relatorioData.turma) filtros.push({ label: 'Turma', valor: relatorioData.turma });
    if (relatorioData.aluno?.nome) filtros.push({ label: 'Aluno', valor: relatorioData.aluno.nome });
    const metricas = {};
    if (tipo === 'geral') { metricas['Total de atendimentos'] = relatorioData.totalAtendimentos || 0; metricas['Tipos diferentes'] = (relatorioData.porTipo || []).length; metricas['Turmas atendidas'] = (relatorioData.porTurma || []).length; }
    else if (tipo === 'turma') { metricas['Total de atendimentos'] = relatorioData.estatisticas?.totalAtendimentos || 0; metricas['Alunos atendidos'] = relatorioData.estatisticas?.totalAlunosAtendidos || (relatorioData.porAluno || []).length; }
    else if (tipo === 'aluno') { metricas['Total de atendimentos'] = relatorioData.estatisticas?.totalAtendimentos || 0; metricas['Tipos diferentes'] = (relatorioData.estatisticas?.porTipo || []).length; }
    const ok = gerarBaixarCSV({ titulo, subtitulo, setor: 'Psicologia', colunas, registros: dados, filtros, metricas, nomeArquivo: `relatorio-psicologia-${tipo}`, observacoes: `${dados.length} atendimento(s) listado(s)` });
    if (ok) mostrarToastConcluido(`✅ Relatório exportado (${dados.length} registro(s))!`, 'success');
}

// ============================================
// EXPORTAR PDF (relatórios)
// ============================================
function exportarPDF() {
    if (!relatorioData) { mostrarToastConcluido('⚠️ Nenhum relatório carregado. Clique em BUSCAR primeiro.', 'error'); return; }
    const html = gerarHTMLRelatorioPsicologia(relatorioData);
    if (window.AppInventor) { window.baixarPdfApp(html, 'relatorio_psicologia_' + Date.now() + '.pdf'); return; }
    const win = window.open('', '_blank');
    win.document.write(html);
    win.document.close();
    win.onload = () => setTimeout(() => win.print(), 500);
}

function gerarHTMLRelatorioPsicologia(data) {
    const tipo = data.aluno ? 'aluno' : (data.turma ? 'turma' : 'geral');
    const logoIema = '/uploads/logo-iema.png';
    const carimbo = '/icons/assinatura_psicologia.ico';
    const dataGeracao = new Date().toLocaleString('pt-BR');
    let assinaturaDigital = null;
    if (tipo === 'aluno' && Array.isArray(data.atendimentos)) { const comAssinatura = data.atendimentos.find(a => a.temAssinatura && a.assinaturaBase64); if (comAssinatura) assinaturaDigital = comAssinatura.assinaturaBase64; }
    if (!assinaturaDigital) { const lista = data.atendimentos || data.registros || []; const comAssinatura = lista.find(a => a.temAssinatura && a.assinaturaBase64); if (comAssinatura) assinaturaDigital = comAssinatura.assinaturaBase64; }
    let titulo = 'Relatório de Atendimentos - Psicologia', subtitulo = '';
    if (tipo === 'turma') { titulo = 'Relatório de Atendimentos'; subtitulo = `Turma: ${data.turma || ''}`; }
    else if (tipo === 'aluno') { titulo = 'Relatório Individual do Aluno'; subtitulo = `${data.aluno?.nome || ''} — ${data.aluno?.turma || ''}`; }
    else subtitulo = 'Relatório Geral';
    let statsHTML = '';
    if (tipo === 'geral') { statsHTML = `<div class="stats"><div class="stat"><div class="stat-value">${data.totalAtendimentos || 0}</div><div class="stat-label">Total de Atendimentos</div></div><div class="stat"><div class="stat-value">${(data.porTipo || []).length}</div><div class="stat-label">Tipos Diferentes</div></div><div class="stat"><div class="stat-value">${(data.porTurma || []).length}</div><div class="stat-label">Turmas Atendidas</div></div></div>`; }
    else if (tipo === 'turma') { statsHTML = `<div class="stats"><div class="stat"><div class="stat-value">${data.estatisticas?.totalAtendimentos || 0}</div><div class="stat-label">Total de Atendimentos</div></div><div class="stat"><div class="stat-value">${data.estatisticas?.totalAlunosAtendidos || (data.porAluno || []).length}</div><div class="stat-label">Alunos Atendidos</div></div><div class="stat"><div class="stat-value">${(data.porAluno || []).length}</div><div class="stat-label">Alunos com Registro</div></div></div>`; }
    else if (tipo === 'aluno') { statsHTML = `<div class="stats"><div class="stat"><div class="stat-value">${data.estatisticas?.totalAtendimentos || 0}</div><div class="stat-label">Total de Atendimentos</div></div><div class="stat"><div class="stat-value">${(data.estatisticas?.porTipo || []).length}</div><div class="stat-label">Tipos Diferentes</div></div><div class="stat"><div class="stat-value">${Object.keys(data.estatisticas?.porGravidade || {}).length}</div><div class="stat-label">Níveis de Gravidade</div></div></div>`; }
    let tabelaHTML = '';
    if (tipo === 'geral') {
        const porTipo = Array.isArray(data.porTipo) ? data.porTipo : [];
        const porTurma = Array.isArray(data.porTurma) ? data.porTurma : [];
        const atendimentos = Array.isArray(data.atendimentos) ? data.atendimentos : [];
        tabelaHTML = `<div class="section-title">📊 Distribuição por Tipo</div><table><thead><tr><th>Tipo de Tarefa</th><th style="width: 120px; text-align: center;">Quantidade</th></tr></thead><tbody>${porTipo.map(t => `<tr><td><strong>${escapeHTML(t.label || '')}</strong></td><td style="text-align: center;">${t.count || 0}</td></tr>`).join('') || '<tr><td colspan="2" style="text-align:center;">Nenhum dado</td></tr>'}</tbody></table><div class="section-title">🏫 Distribuição por Turma</div><table><thead><tr><th>Turma</th><th style="width: 120px; text-align: center;">Total</th><th style="width: 120px; text-align: center;">Alunos</th></tr></thead><tbody>${porTurma.map(t => `<tr><td><strong>${escapeHTML(t.turma || 'Sem turma')}</strong></td><td style="text-align: center;">${t.total || 0}</td><td style="text-align: center;">${t.totalAlunos || 0}</td></tr>`).join('') || '<tr><td colspan="3" style="text-align:center;">Nenhum dado</td></tr>'}</tbody></table><div class="section-title">📋 Últimos Atendimentos</div><table><thead><tr><th>Data</th><th>Aluno</th><th>Turma</th><th>Tipo</th><th>Gravidade</th><th>Status</th></tr></thead><tbody>${atendimentos.slice(0, 30).map(a => `<tr><td>${a.dataEntrada ? new Date(a.dataEntrada).toLocaleDateString('pt-BR') : '-'}</td><td><strong>${escapeHTML(a.alunoNome || '')}</strong></td><td>${escapeHTML(a.alunoTurma || '')}</td><td>${escapeHTML(a.tipoTarefaLabel || '')}</td><td>${escapeHTML((a.gravidade || 'media').toUpperCase())}</td><td><span class="badge-status ${a.status === 'finalizado' ? 'finalizado' : 'andamento'}">${a.status === 'finalizado' ? '✅ Finalizado' : '⏳ Em Andamento'}</span></td></tr>`).join('') || '<tr><td colspan="6" style="text-align:center;">Nenhum atendimento</td></tr>'}</tbody></table>`;
    } else if (tipo === 'turma') {
        const porAluno = Array.isArray(data.porAluno) ? data.porAluno : [];
        const porTipo = Array.isArray(data.estatisticas?.porTipo) ? data.estatisticas.porTipo : [];
        tabelaHTML = `<div class="section-title">📊 Distribuição por Tipo</div><table><thead><tr><th>Tipo de Tarefa</th><th style="width: 120px; text-align: center;">Quantidade</th></tr></thead><tbody>${porTipo.map(t => `<tr><td><strong>${escapeHTML(t.label || '')}</strong></td><td style="text-align: center;">${t.count || 0}</td></tr>`).join('') || '<tr><td colspan="2" style="text-align:center;">Nenhum dado</td></tr>'}</tbody></table><div class="section-title">👥 Atendimentos por Aluno</div><table><thead><tr><th>Aluno</th><th style="width: 100px; text-align: center;">Total</th><th>Tipos</th></tr></thead><tbody>${porAluno.map(a => `<tr><td><strong>${escapeHTML(a.alunoNome || '')}</strong></td><td style="text-align: center;">${a.total || 0}</td><td>${Object.entries(a.tipos || {}).map(([t, c]) => `${escapeHTML(TIPO_LABELS[t] || t)}: ${c}`).join('<br>')}</td></tr>`).join('') || '<tr><td colspan="3" style="text-align:center;">Nenhum dado</td></tr>'}</tbody></table>`;
    } else if (tipo === 'aluno') {
        const porTipo = Array.isArray(data.estatisticas?.porTipo) ? data.estatisticas.porTipo : [];
        const porGrav = data.estatisticas?.porGravidade || {};
        const atendimentos = Array.isArray(data.atendimentos) ? data.atendimentos : [];
        tabelaHTML = `<div class="section-title">📊 Distribuição por Tipo</div><table><thead><tr><th>Tipo de Tarefa</th><th style="width: 120px; text-align: center;">Quantidade</th></tr></thead><tbody>${porTipo.map(t => `<tr><td><strong>${escapeHTML(t.label || '')}</strong></td><td style="text-align: center;">${t.count || 0}</td></tr>`).join('') || '<tr><td colspan="2" style="text-align:center;">Nenhum dado</td></tr>'}</tbody></table><div class="section-title">⚠️ Distribuição por Gravidade</div><table><thead><tr><th>Gravidade</th><th style="width: 120px; text-align: center;">Quantidade</th></tr></thead><tbody>${Object.entries(porGrav).map(([g, c]) => `<tr><td><strong>${escapeHTML(g.toUpperCase())}</strong></td><td style="text-align: center;">${c}</td></tr>`).join('') || '<tr><td colspan="2" style="text-align:center;">Nenhum dado</td></tr>'}</tbody></table><div class="section-title">📋 Histórico de Atendimentos</div><table><thead><tr><th>Data</th><th>Tipo</th><th>Descrição</th><th>Gravidade</th><th>Status</th></tr></thead><tbody>${atendimentos.map(a => `<tr><td>${a.dataEntrada ? new Date(a.dataEntrada).toLocaleDateString('pt-BR') : '-'}</td><td>${escapeHTML(a.tipoTarefaLabel || '')}</td><td>${escapeHTML((a.descricao || '').substring(0, 80))}${(a.descricao || '').length > 80 ? '...' : ''}</td><td>${escapeHTML((a.gravidade || 'media').toUpperCase())}</td><td><span class="badge-status ${a.status === 'finalizado' ? 'finalizado' : 'andamento'}">${a.status === 'finalizado' ? '✅ Finalizado' : '⏳ Em Andamento'}</span></td></tr>`).join('') || '<tr><td colspan="5" style="text-align:center;">Nenhum atendimento</td></tr>'}</tbody></table>`;
    }
    const comParticipantes = (data.registros || data.atendimentos || []).filter(a => a.participantesTexto);
    if (comParticipantes.length) {
        tabelaHTML += `<div class="section-title">👥 Participantes</div><table><thead><tr><th>Data</th><th>Aluno</th><th>Participantes</th></tr></thead><tbody>${comParticipantes.map(a => `<tr><td>${a.dataEntrada ? new Date(a.dataEntrada).toLocaleDateString('pt-BR') : escapeHTML(a.dataFormatada || '')}</td><td>${escapeHTML(a.alunoNome || data.aluno?.nome || '')}</td><td>${escapeHTML(a.participantesTexto)}</td></tr>`).join('')}</tbody></table>`;
    }
    return `<!DOCTYPE html><html lang="pt-BR"><head><meta charset="UTF-8"><title>${titulo}</title><style>
        @page { size: A4 portrait; margin: 8mm; } * { box-sizing: border-box; margin: 0; padding: 0; } body { font-family: 'Times New Roman', Times, serif; font-size: 9.5pt; line-height: 1.25; color: #000; }
        .header { text-align: center; border-bottom: 1.5px double #000; padding-bottom: 4px; margin-bottom: 6px; } .header img { max-width: 100%; max-height: 14mm; object-fit: contain; display: block; margin: 0 auto 2px; } .header h1 { font-size: 10pt; text-transform: uppercase; font-weight: bold; margin: 2px 0 0; } .header p { font-size: 8pt; margin: 1px 0 0; }
        .titulo { text-align: center; font-size: 11pt; font-weight: bold; background: #ccfbf1; padding: 4px 8px; border: 1.5px solid #000; margin: 6px 0 3px; text-transform: uppercase; letter-spacing: 0.5px; } .subtitulo { text-align: center; font-size: 9pt; margin: 0 0 6px; font-style: italic; }
        .stats { display: flex; gap: 8px; margin: 6px 0 8px; padding: 6px 8px; background: #f0fdfa; border-radius: 5px; border: 1px solid #99f6e4; } .stat { text-align: center; flex: 1; border-right: 1px solid #99f6e4; } .stat:last-child { border-right: none; } .stat-value { font-size: 13pt; font-weight: bold; color: #0d9488; line-height: 1; } .stat-label { font-size: 7.5pt; color: #666; margin-top: 2px; }
        .section-title { font-size: 9pt; font-weight: bold; background: #e8e8e8; padding: 2px 6px; border-left: 3px solid #14b8a6; margin: 6px 0 3px; }
        table { width: 100%; border-collapse: collapse; font-size: 8.5pt; margin-bottom: 6px; } th { background: #14b8a6; color: white; padding: 4px 5px; text-align: left; border: 1px solid #0d9488; font-size: 8pt; } td { padding: 3px 5px; border: 1px solid #ddd; vertical-align: top; } tr:nth-child(even) { background: #f9fafb; }
        .badge-status { display: inline-block; padding: 1px 6px; border-radius: 8px; font-size: 7.5pt; font-weight: bold; } .badge-status.finalizado { background: #d1fae5; color: #065f46; } .badge-status.andamento { background: #fef3c7; color: #92400e; }
        .assinaturas { display: flex; justify-content: center; margin-top: 25px; gap: 30px; } .assinatura { flex: 0 0 60%; text-align: center; } .assinatura-container-relatorio { position: relative; min-height: 18mm; display: flex; align-items: flex-end; justify-content: center; padding-bottom: 0; } .assinatura-container-relatorio::after { content: ''; position: absolute; bottom: 0; left: 0; right: 0; border-bottom: 1px solid #000; } .assinatura-img { max-height: 14mm; max-width: 100%; object-fit: contain; position: relative; z-index: 2; margin-bottom: 1mm; } .carimbo-overlay { position: absolute; bottom: 1mm; left: 50%; transform: translateX(-50%); max-height: 15mm; max-width: 55mm; object-fit: contain; opacity: 0.95; pointer-events: none; z-index: 1; } .assinatura-linha { padding-top: 3px; font-size: 8pt; margin-top: 2px; }
        .footer { text-align: center; margin-top: 8px; padding-top: 3px; border-top: 1px solid #ccc; font-size: 6.5pt; color: #666; } .footer p { margin: 1px 0; } .registro-info { font-size: 7.5pt; color: #666; margin-top: 6px; text-align: center; }
        .btn-print { display: block; margin: 10px auto; padding: 8px 20px; background: #14b8a6; color: white; border: none; border-radius: 6px; font-weight: bold; cursor: pointer; font-size: 12px; font-family: Arial, sans-serif; } .btn-print:hover { background: #0d9488; }
        @media print { .no-print { display: none !important; } body { padding: 0; } }
    </style></head><body>
        <button class="btn-print no-print" onclick="window.print()">🖨️ Imprimir</button>
        <div class="header"><img src="${logoIema}" alt="IEMA" onerror="this.style.display='none'"><h1>IEMA Pleno: São Luís - Centro</h1><p>Sistema de Atendimentos — Psicologia</p></div>
        <div class="titulo">🧠 ${titulo}</div>${subtitulo ? `<div class="subtitulo">${escapeHTML(subtitulo)}</div>` : ''}
        ${statsHTML} ${tabelaHTML}
        <div class="assinaturas"><div class="assinatura"><div class="assinatura-container-relatorio">${assinaturaDigital ? `<img class="assinatura-img" src="${assinaturaDigital}" alt="Assinatura">` : ''}<img class="carimbo-overlay" src="${carimbo}" alt="Carimbo" onerror="this.style.display='none'"></div><div class="assinatura-linha">Assinatura do Responsável / Psicologia</div></div></div>
        <div class="registro-info">Relatório gerado em <strong>${dataGeracao}</strong></div>
        <div class="footer"><p>Documento gerado automaticamente pelo EducaPleno</p><p>Setor: Psicologia</p></div>
    </body></html>`;
}