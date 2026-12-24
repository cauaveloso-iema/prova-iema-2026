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

// frontend/js/enfermaria/relatorios.js (extraído de enfermaria.js)

// ============================================
// 📄 GERADOR DE CSV PROFISSIONAL
// ============================================
function gerarBaixarCSV(opts) {
    const {
        titulo = 'Relatório', subtitulo = '', setor = 'Enfermaria',
        colunas = [], registros = [], filtros = [], nomeArquivo = 'relatorio',
        observacoes = '', metricas = null
    } = opts || {};

    if (!Array.isArray(colunas) || colunas.length === 0) {
        if (typeof window.mostrarToast === 'function') window.mostrarToast('⚠️ Nenhuma coluna definida');
        return false;
    }
    if (!Array.isArray(registros) || registros.length === 0) {
        if (typeof window.mostrarToast === 'function') window.mostrarToast('⚠️ Nenhum registro para exportar');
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
        if (typeof window.mostrarToast === 'function') window.mostrarToast('❌ Erro ao gerar CSV');
        return false;
    }
}

// ============================================
// RELATÓRIOS
// ============================================
async function carregarTurmasParaRelatorio() {
    try {
        const response = await fetch('/api/enfermaria/relatorio/geral', {
            headers: { 'Authorization': `Bearer ${token}` }
        });
        const data = await response.json();
        
        if (data.success && data.turmasDisponiveis) {
            const turmaSelect = safeGet('filtroTurma');
            if (turmaSelect) {
                turmaSelect.innerHTML = '<option value="">Selecione uma turma...</option>';
                data.turmasDisponiveis.forEach(turma => {
                    turmaSelect.innerHTML += `<option value="${escapeHTML(turma)}">${escapeHTML(turma)}</option>`;
                });
            }
        }
    } catch (error) {
        console.error('Erro ao carregar turmas:', error);
    }
}

function toggleRelatorioFiltros() {
    const tipo = safeGet('tipoRelatorio')?.value;
    safeGet('filtroTurmaDiv').style.display = tipo === 'turma' ? 'block' : 'none';
    safeGet('filtroAlunoDiv').style.display = tipo === 'aluno' ? 'block' : 'none';
    
    if (tipo === 'aluno') {
        carregarAlunosParaRelatorio();
    }
}

async function carregarAlunosParaRelatorio() {
    try {
        const response = await fetch('/api/coordenacao-patio/alunos', {
            headers: { 'Authorization': `Bearer ${token}` }
        });
        const data = await response.json();
        
        if (data.success && data.alunos) {
            const alunoSelect = safeGet('filtroAluno');
            if (alunoSelect) {
                alunoSelect.innerHTML = '<option value="">Selecione um aluno...</option>';
                data.alunos.forEach(aluno => {
                    alunoSelect.innerHTML += `<option value="${aluno.id}">${escapeHTML(aluno.nome)} (${escapeHTML(aluno.turma || 'Sem turma')})</option>`;
                });
            }
        }
    } catch (error) {
        console.error('Erro:', error);
    }
}

async function carregarRelatorio() {
    const tipo = safeGet('tipoRelatorio')?.value;
    const dataInicio = safeGet('dataInicio')?.value || '';
    const dataFim = safeGet('dataFim')?.value || '';
    
    let url = '';
    
    if (tipo === 'geral') {
        url = `/api/enfermaria/relatorio/geral?`;
        if (dataInicio) url += `dataInicio=${dataInicio}&`;
        if (dataFim) url += `dataFim=${dataFim}&`;
    } else if (tipo === 'turma') {
        const turma = safeGet('filtroTurma')?.value;
        if (!turma) { if(typeof window.mostrarToast === 'function') window.mostrarToast('Selecione uma turma'); return; }
        url = `/api/enfermaria/relatorio/turma/${encodeURIComponent(turma)}?`;
        if (dataInicio) url += `dataInicio=${dataInicio}&`;
        if (dataFim) url += `dataFim=${dataFim}&`;
    } else if (tipo === 'aluno') {
        const alunoId = safeGet('filtroAluno')?.value;
        if (!alunoId) { if(typeof window.mostrarToast === 'function') window.mostrarToast('Selecione um aluno'); return; }
        url = `/api/enfermaria/relatorio/aluno/${alunoId}?`;
        if (dataInicio) url += `dataInicio=${dataInicio}&`;
        if (dataFim) url += `dataFim=${dataFim}&`;
    }
    
    try {
        const response = await fetch(url, {
            headers: { 'Authorization': `Bearer ${token}` }
        });
        const data = await response.json();
        
        if (data.success) {
            relatorioData = data;
            exibirRelatorio(data, tipo);
        } else {
            if(typeof window.mostrarToast === 'function') window.mostrarToast('Erro ao carregar relatório');
        }
    } catch (error) {
        console.error('Erro:', error);
        if(typeof window.mostrarToast === 'function') window.mostrarToast('Erro ao carregar relatório');
    }
}

function exibirRelatorio(data, tipo) {
    const container = safeGet('resultadoRelatorio');
    if (!container) return;
    
    const btnCSV = safeGet('btnExportarCSVPsicologia');
    const btnPDF = safeGet('btnExportarPDFPsicologia');
    if (btnCSV) btnCSV.disabled = false;
    if (btnPDF) btnPDF.disabled = false;
    
    if (tipo === 'geral') {
        container.innerHTML = `
            <div class="card">
                <div class="card-body">
                    <h5>Relatório Geral</h5>
                    <p>Total de atendimentos: <strong>${data.totalAtendimentos || 0}</strong></p>
                    <hr>
                    <h6>Atendimentos por Turma</h6>
                    ${(data.porTurma || []).map(t => `
                        <div class="mb-3">
                            <strong>${escapeHTML(t.turma || '')}</strong>
                            <ul>
                                <li>Total: ${t.total || 0} atendimentos</li>
                                <li>Alunos atendidos: ${t.totalAlunos || 0}</li>
                            </ul>
                        </div>
                    `).join('')}
                    <hr>
                    <h6>Últimos Atendimentos</h6>
                    <div class="table-responsive">
                        <table class="table table-sm">
                            <thead><tr><th>Aluno</th><th>Turma</th><th>Data</th><th>Status</th></tr></thead>
                            <tbody>
                                ${(data.ultimosAtendimentos || []).map(a => `
                                    <tr>
                                        <td>${escapeHTML(a.alunoNome || '')}</td>
                                        <td>${escapeHTML(a.alunoTurma || '')}</td>
                                        <td>${new Date(a.dataEntrada).toLocaleString('pt-BR')}</td>
                                        <td>${a.status === 'em_atendimento' ? 'Em atendimento' : 'Finalizado'}</td>
                                    </tr>
                                `).join('')}
                            </tbody>
                        </table>
                    </div>
                </div>
            </div>
        `;
    } else if (tipo === 'turma') {
        container.innerHTML = `
            <div class="card">
                <div class="card-body">
                    <h5>Relatório da Turma: ${escapeHTML(data.turma || '')}</h5>
                    <p>Total de atendimentos: <strong>${data.estatisticas?.totalAtendimentos || 0}</strong></p>
                    <p>Alunos atendidos: <strong>${data.estatisticas?.totalAlunosAtendidos || 0}</strong></p>
                    <hr>
                    <h6>Desfechos</h6>
                    <ul>
                        ${Object.entries(data.estatisticas?.desfechos || {}).map(([k, v]) => `<li>${escapeHTML(k)}: ${v}</li>`).join('')}
                    </ul>
                    <hr>
                    <h6>Atendimentos por Aluno</h6>
                    <div class="table-responsive">
                        <table class="table table-sm">
                            <thead><tr><th>Aluno</th><th>Total</th><th>Desfechos</th></tr></thead>
                            <tbody>
                                ${(data.porAluno || []).map(a => `
                                    <tr>
                                        <td>${escapeHTML(a.alunoNome || '')}</td>
                                        <td>${a.total || 0}</td>
                                        <td>${Object.entries(a.desfechos || {}).map(([k, v]) => `${escapeHTML(k)}: ${v}`).join(', ')}</td>
                                    </tr>
                                `).join('')}
                            </tbody>
                        </table>
                    </div>
                </div>
            </div>
        `;
    } else if (tipo === 'aluno') {
        container.innerHTML = `
            <div class="card">
                <div class="card-body">
                    <h5>Relatório do Aluno: ${escapeHTML(data.aluno?.nome || '')}</h5>
                    <p>Matrícula: ${escapeHTML(data.aluno?.matricula || 'N/A')} | Turma: ${escapeHTML(data.aluno?.turma || 'N/A')}</p>
                    <p>Total de atendimentos: <strong>${data.estatisticas?.totalAtendimentos || 0}</strong></p>
                    <hr>
                    <h6>Histórico de Atendimentos</h6>
                    <div class="table-responsive">
                        <table class="table table-sm">
                            <thead><tr><th>Data</th><th>Queixa</th><th>Desfecho</th></tr></thead>
                            <tbody>
                                ${(data.atendimentos || []).map(a => `
                                    <tr>
                                        <td>${new Date(a.dataEntrada).toLocaleString('pt-BR')}</td>
                                        <td>${escapeHTML((a.queixa || '').substring(0, 100))}${(a.queixa || '').length > 100 ? '...' : ''}</td>
                                        <td>${escapeHTML(a.desfechoTexto || '')}</td>
                                    </tr>
                                `).join('')}
                            </tbody>
                        </table>
                    </div>
                </div>
            </div>
        `;
    }
}

function exportarCSV() {
    if (!relatorioData) {
        if(typeof window.mostrarToast === 'function') window.mostrarToast('⚠️ Nenhum relatório carregado.\n\nClique em BUSCAR primeiro.', 'warning');
        return;
    }

    const tipo = relatorioData.aluno ? 'aluno' : (relatorioData.turma ? 'turma' : 'geral');

    let titulo = 'Relatório de Atendimentos';
    let subtitulo = '';
    let registros = [];
    let colunas = [];

    if (tipo === 'geral') {
        titulo = 'Relatório Geral de Atendimentos';
        subtitulo = 'Visão consolidada da enfermaria';
        registros = relatorioData.ultimosAtendimentos || [];

        colunas = [
            { label: 'Data de Entrada', format: (a) => a.dataEntrada ? new Date(a.dataEntrada).toLocaleString('pt-BR') : '' },
            { label: 'Data de Saída', format: (a) => a.dataSaida ? new Date(a.dataSaida).toLocaleString('pt-BR') : '' },
            { label: 'Aluno', format: (a) => a.alunoNome || '' },
            { label: 'Matrícula', format: (a) => a.alunoMatricula || '' },
            { label: 'Turma', format: (a) => a.alunoTurma || '' },
            { label: 'Queixa', format: (a) => a.queixa || '' },
            { label: 'Desfecho', format: (a) => a.desfechoTexto || (a.status === 'finalizado' ? 'Finalizado' : 'Em atendimento') },
            { label: 'Status', format: (a) => a.status === 'finalizado' ? 'Finalizado' : 'Em Atendimento' },
            { label: 'Registrado por', format: (a) => a.registradoPorNome || a.registradoPor || '' }
        ];
    } else if (tipo === 'turma') {
        titulo = 'Relatório de Atendimentos por Turma';
        subtitulo = `Turma: ${relatorioData.turma || ''}`;
        registros = relatorioData.atendimentos || relatorioData.ultimosAtendimentos || [];

        colunas = [
            { label: 'Data de Entrada', format: (a) => a.dataEntrada ? new Date(a.dataEntrada).toLocaleString('pt-BR') : '' },
            { label: 'Data de Saída', format: (a) => a.dataSaida ? new Date(a.dataSaida).toLocaleString('pt-BR') : '' },
            { label: 'Aluno', format: (a) => a.alunoNome || '' },
            { label: 'Matrícula', format: (a) => a.alunoMatricula || '' },
            { label: 'Queixa', format: (a) => a.queixa || '' },
            { label: 'Observações', format: (a) => a.observacoesEntrada || a.observacoes || '' },
            { label: 'Desfecho', format: (a) => a.desfechoTexto || (a.status === 'finalizado' ? 'Finalizado' : 'Em atendimento') },
            { label: 'Registrado por', format: (a) => a.registradoPorNome || a.registradoPor || '' }
        ];
    } else if (tipo === 'aluno') {
        titulo = 'Relatório Individual — Enfermaria';
        subtitulo = `${relatorioData.aluno?.nome || ''} — ${relatorioData.aluno?.turma || ''}`;
        registros = relatorioData.atendimentos || [];

        colunas = [
            { label: 'Data de Entrada', format: (a) => a.dataEntrada ? new Date(a.dataEntrada).toLocaleString('pt-BR') : '' },
            { label: 'Data de Saída', format: (a) => a.dataSaida ? new Date(a.dataSaida).toLocaleString('pt-BR') : '' },
            { label: 'Queixa', format: (a) => a.queixa || '' },
            { label: 'Observações', format: (a) => a.observacoesEntrada || a.observacoes || '' },
            { label: 'Desfecho', format: (a) => a.desfechoTexto || (a.status === 'finalizado' ? 'Finalizado' : 'Em atendimento') },
            { label: 'Registrado por', format: (a) => a.registradoPor || a.registradoPorNome || '' }
        ];
    }

    if (registros.length === 0) {
        if(typeof window.mostrarToast === 'function') window.mostrarToast('⚠️ Nenhum registro para exportar.\n\nVerifique os filtros de data.', 'warning');
        return;
    }

    const filtros = [];
    const dataIni = safeGet('dataInicio')?.value;
    const dataFimEl = safeGet('dataFim')?.value;
    if (dataIni) filtros.push({ label: 'Data inicial', valor: dataIni });
    if (dataFimEl) filtros.push({ label: 'Data final', valor: dataFimEl });
    if (relatorioData.turma) filtros.push({ label: 'Turma', valor: relatorioData.turma });
    if (relatorioData.aluno?.nome) filtros.push({ label: 'Aluno', valor: relatorioData.aluno.nome });

    const metricas = {};
    if (tipo === 'geral') {
        metricas['Total de atendimentos'] = relatorioData.totalAtendimentos || 0;
        metricas['Turmas com registro'] = (relatorioData.porTurma || []).length;
    } else if (tipo === 'turma') {
        metricas['Total de atendimentos'] = relatorioData.estatisticas?.totalAtendimentos || 0;
        metricas['Alunos atendidos'] = relatorioData.estatisticas?.totalAlunosAtendidos || 0;
    } else if (tipo === 'aluno') {
        metricas['Total de atendimentos'] = relatorioData.estatisticas?.totalAtendimentos || 0;
    }

    const ok = gerarBaixarCSV({
        titulo,
        subtitulo,
        setor: 'Enfermaria',
        colunas,
        registros,
        filtros,
        metricas,
        nomeArquivo: `relatorio-enfermaria-${tipo}`,
        observacoes: `${registros.length} atendimento(s) listado(s)`
    });

    if (ok) {
        if(typeof window.mostrarToast === 'function') window.mostrarToast(`✅ Relatório exportado (${registros.length} registro(s))!`);
    }
}

function exportarPDF() {
    if (!relatorioData) { 
        if(typeof window.mostrarToast === 'function') window.mostrarToast('⚠️ Gere um relatório primeiro', 'warning'); 
        return; 
    }
    
    const html = gerarHTMLRelatorioEnfermaria(relatorioData);
    
    if (window.AppInventor) { window.baixarPdfApp(html, 'relatorio_enfermaria_' + Date.now() + '.pdf'); return; }
    const win = window.open('', '_blank');
    win.document.write(html);
    win.document.close();
    win.onload = () => setTimeout(() => win.print(), 500);
}

function gerarHTMLRelatorioEnfermaria(data) {
    const tipo = data.aluno ? 'aluno' : (data.turma ? 'turma' : 'geral');
    const logoIema = '/uploads/logo-iema.png';
    const carimboEnfermaria = '/icons/assinatura_enfermaria.ico';
    const carimboGestao = '/icons/assinatura_gestao.ico';
    const dataGeracao = new Date().toLocaleString('pt-BR');
    
    let titulo = 'Relatório de Atendimentos - Enfermaria';
    let subtitulo = '';
    if (tipo === 'turma') {
        titulo = 'Relatório de Atendimentos';
        subtitulo = `Turma: ${data.turma || ''}`;
    } else if (tipo === 'aluno') {
        titulo = 'Relatório Individual do Aluno';
        subtitulo = `${data.aluno?.nome || ''} — ${data.aluno?.turma || ''}`;
    } else {
        subtitulo = 'Relatório Geral';
    }
    
    let statsHTML = '';
    if (tipo === 'geral') {
        statsHTML = `
            <div class="stats">
                <div class="stat">
                    <div class="stat-value">${data.totalAtendimentos || 0}</div>
                    <div class="stat-label">Total de Atendimentos</div>
                </div>
                <div class="stat">
                    <div class="stat-value">${(data.porTurma || []).length}</div>
                    <div class="stat-label">Turmas com Registro</div>
                </div>
                <div class="stat">
                    <div class="stat-value">${(data.ultimosAtendimentos || []).length}</div>
                    <div class="stat-label">Últimos Registros</div>
                </div>
            </div>
        `;
    } else if (tipo === 'turma') {
        statsHTML = `
            <div class="stats">
                <div class="stat">
                    <div class="stat-value">${data.estatisticas?.totalAtendimentos || 0}</div>
                    <div class="stat-label">Total de Atendimentos</div>
                </div>
                <div class="stat">
                    <div class="stat-value">${data.estatisticas?.totalAlunosAtendidos || 0}</div>
                    <div class="stat-label">Alunos Atendidos</div>
                </div>
                <div class="stat">
                    <div class="stat-value">${(data.porAluno || []).length}</div>
                    <div class="stat-label">Alunos com Registro</div>
                </div>
            </div>
        `;
    } else if (tipo === 'aluno') {
        statsHTML = `
            <div class="stats">
                <div class="stat">
                    <div class="stat-value">${data.estatisticas?.totalAtendimentos || 0}</div>
                    <div class="stat-label">Total de Atendimentos</div>
                </div>
                <div class="stat">
                    <div class="stat-value">${Object.keys(data.estatisticas?.desfechos || {}).length}</div>
                    <div class="stat-label">Tipos de Desfecho</div>
                </div>
            </div>
        `;
    }
    
    let tabelaHTML = '';
    
    if (tipo === 'geral') {
        tabelaHTML = `
            <div class="section-title">📊 Resumo por Turma</div>
            <table>
                <thead>
                    <tr>
                        <th>Turma</th>
                        <th style="width:140px;text-align:center;">Total de Atendimentos</th>
                        <th style="width:120px;text-align:center;">Alunos Atendidos</th>
                    </tr>
                </thead>
                <tbody>
                    ${(data.porTurma || []).map(t => `
                        <tr>
                            <td><strong>${escapeHTML(t.turma || 'Sem turma')}</strong></td>
                            <td style="text-align:center;">${t.total || 0}</td>
                            <td style="text-align:center;">${t.totalAlunos || 0}</td>
                        </tr>
                    `).join('') || '<tr><td colspan="3" style="text-align:center;">Nenhum dado disponível</td></tr>'}
                </tbody>
            </table>
            
            <div class="section-title">📋 Últimos Atendimentos</div>
            <table>
                <thead>
                    <tr>
                        <th>Data</th>
                        <th>Aluno</th>
                        <th>Turma</th>
                        <th>Queixa</th>
                        <th style="width:110px;text-align:center;">Status</th>
                    </tr>
                </thead>
                <tbody>
                    ${(data.ultimosAtendimentos || []).map(a => `
                        <tr>
                            <td>${new Date(a.dataEntrada).toLocaleString('pt-BR')}</td>
                            <td><strong>${escapeHTML(a.alunoNome || '')}</strong></td>
                            <td>${escapeHTML(a.alunoTurma || '')}</td>
                            <td>${escapeHTML((a.queixa || '').substring(0, 80))}${(a.queixa || '').length > 80 ? '...' : ''}</td>
                            <td style="text-align:center;">
                                <span class="badge-status ${a.status === 'finalizado' ? 'aprovada' : 'pendente'}">
                                    ${a.status === 'finalizado' ? '✅ Finalizado' : '⏳ Em Atend.'}
                                </span>
                            </td>
                        </tr>
                    `).join('') || '<tr><td colspan="5" style="text-align:center;">Nenhum atendimento registrado</td></tr>'}
                </tbody>
            </table>
        `;
    } else if (tipo === 'turma') {
        tabelaHTML = `
            <div class="section-title">👥 Atendimentos por Aluno</div>
            <table>
                <thead>
                    <tr>
                        <th>Aluno</th>
                        <th>Matrícula</th>
                        <th style="width:80px;text-align:center;">Total</th>
                        <th>Desfechos</th>
                    </tr>
                </thead>
                <tbody>
                    ${(data.porAluno || []).map(a => `
                        <tr>
                            <td><strong>${escapeHTML(a.alunoNome || '')}</strong></td>
                            <td>${escapeHTML(a.alunoMatricula || '-')}</td>
                            <td style="text-align:center;">${a.total || 0}</td>
                            <td>${Object.entries(a.desfechos || {}).map(([k, v]) => `${escapeHTML(k)}: ${v}`).join('<br>')}</td>
                        </tr>
                    `).join('') || '<tr><td colspan="4" style="text-align:center;">Nenhum dado</td></tr>'}
                </tbody>
            </table>
            
            ${(data.ultimosAtendimentos && data.ultimosAtendimentos.length > 0) ? `
                <div class="section-title">📋 Últimos Atendimentos</div>
                <table>
                    <thead>
                        <tr>
                            <th>Data</th>
                            <th>Aluno</th>
                            <th>Queixa</th>
                            <th>Desfecho</th>
                        </tr>
                    </thead>
                    <tbody>
                        ${data.ultimosAtendimentos.map(a => `
                            <tr>
                                <td>${new Date(a.dataEntrada).toLocaleString('pt-BR')}</td>
                                <td><strong>${escapeHTML(a.alunoNome || '')}</strong></td>
                                <td>${escapeHTML((a.queixa || '').substring(0, 100))}</td>
                                <td>${escapeHTML(a.desfecho || 'Em andamento')}</td>
                            </tr>
                        `).join('')}
                    </tbody>
                </table>
            ` : ''}
        `;
    } else if (tipo === 'aluno') {
        tabelaHTML = `
            <div class="section-title">📋 Histórico de Atendimentos</div>
            <table>
                <thead>
                    <tr>
                        <th>Data</th>
                        <th>Queixa</th>
                        <th>Observações</th>
                        <th>Desfecho</th>
                        <th>Registrado por</th>
                    </tr>
                </thead>
                <tbody>
                    ${(data.atendimentos || []).map(a => `
                        <tr>
                            <td>${new Date(a.dataEntrada).toLocaleString('pt-BR')}</td>
                            <td>${escapeHTML((a.queixa || '').substring(0, 80))}${(a.queixa || '').length > 80 ? '...' : ''}</td>
                            <td>${escapeHTML((a.observacoesEntrada || '').substring(0, 60))}</td>
                            <td><strong>${escapeHTML(a.desfechoTexto || 'Em atendimento')}</strong></td>
                            <td>${escapeHTML(a.registradoPor || '-')}</td>
                        </tr>
                    `).join('') || '<tr><td colspan="5" style="text-align:center;">Nenhum atendimento</td></tr>'}
                </tbody>
            </table>
        `;
    }
    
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
            
            .titulo {
                text-align: center; font-size: 11pt; font-weight: bold;
                background: #d1fae5; padding: 4px 8px; border: 1.5px solid #000;
                margin: 6px 0 3px; text-transform: uppercase; letter-spacing: 0.5px;
            }
            .subtitulo { text-align: center; font-size: 9pt; margin: 0 0 6px; font-style: italic; }
            
            .stats {
                display: flex; gap: 8px; margin: 6px 0 8px; padding: 6px 8px;
                background: #f0fdf4; border-radius: 5px; border: 1px solid #86efac;
            }
            .stat { text-align: center; flex: 1; border-right: 1px solid #86efac; }
            .stat:last-child { border-right: none; }
            .stat-value { font-size: 13pt; font-weight: bold; color: #059669; line-height: 1; }
            .stat-label { font-size: 7.5pt; color: #666; margin-top: 2px; }
            
            .section-title {
                font-size: 9pt; font-weight: bold; background: #e8e8e8;
                padding: 2px 6px; border-left: 3px solid #059669; margin: 6px 0 3px;
            }
            
            table { width: 100%; border-collapse: collapse; font-size: 8.5pt; margin-bottom: 6px; }
            th { background: #059669; color: white; padding: 4px 5px; text-align: left; border: 1px solid #047857; font-size: 8pt; }
            td { padding: 3px 5px; border: 1px solid #ddd; vertical-align: top; }
            tr:nth-child(even) { background: #f9fafb; }
            
            .badge-status {
                display: inline-block; padding: 1px 6px; border-radius: 8px;
                font-size: 7.5pt; font-weight: bold;
            }
            .badge-status.aprovada { background: #d1fae5; color: #065f46; }
            .badge-status.pendente { background: #fef3c7; color: #92400e; }
            
            .assinaturas { display: flex; justify-content: space-around; margin-top: 25px; gap: 30px; }
            .assinatura { flex: 1; text-align: center; position: relative; max-width: 45%; }
            
            .assinatura-container {
                position: relative;
                min-height: 18mm;
                display: flex;
                align-items: flex-end;
                justify-content: center;
                padding-bottom: 0;
            }
            
            .assinatura-container::after {
                content: '';
                position: absolute;
                bottom: 0;
                left: 0;
                right: 0;
                border-bottom: 1px solid #000;
            }
            
            .carimbo-overlay {
                max-height: 15mm;
                max-width: 55mm;
                object-fit: contain;
                opacity: 0.95;
                position: relative;
                z-index: 1;
                margin-bottom: 1mm;
            }
            
            .assinatura-linha { padding-top: 3px; font-size: 8pt; margin-top: 2px; }
            
            .footer { text-align: center; margin-top: 8px; padding-top: 3px; border-top: 1px solid #ccc; font-size: 6.5pt; color: #666; }
            .footer p { margin: 1px 0; }
            .registro-info { font-size: 7.5pt; color: #666; margin-top: 6px; text-align: center; }
            
            .btn-print {
                display: block; margin: 10px auto; padding: 8px 20px;
                background: #059669; color: white; border: none; border-radius: 6px;
                font-weight: bold; cursor: pointer; font-size: 12px; font-family: Arial, sans-serif;
            }
            .btn-print:hover { background: #047857; }
            
            @media print { .no-print { display: none !important; } body { padding: 0; } }
        </style>
    </head>
    <body>
        <button class="btn-print no-print" onclick="window.print()">🖨️ Imprimir</button>
        
        <div class="header">
            <img src="${logoIema}" alt="IEMA" onerror="this.style.display='none'">
            <h1>IEMA Pleno: São Luís - Centro</h1>
            <p>Sistema de Atendimentos — Enfermaria</p>
        </div>
        
        <div class="titulo">🏥 ${titulo}</div>
        ${subtitulo ? `<div class="subtitulo">${escapeHTML(subtitulo)}</div>` : ''}
        
        ${statsHTML}
        ${tabelaHTML}
        
        <div class="assinaturas">
            <div class="assinatura">
                <div class="assinatura-container">
                    <img class="carimbo-overlay" src="${carimboEnfermaria}" alt="Enfermaria" onerror="this.style.display='none'">
                </div>
                <div class="assinatura-linha">Enfermaria</div>
            </div>
            <div class="assinatura">
                <div class="assinatura-container">
                    <img class="carimbo-overlay" src="${carimboGestao}" alt="Gestão" onerror="this.style.display='none'">
                </div>
                <div class="assinatura-linha">Coordenação / Gestão</div>
            </div>
        </div>
        
        <div class="registro-info">
            Relatório gerado em <strong>${dataGeracao}</strong>
        </div>
        
        <div class="footer">
            <p>Documento gerado automaticamente pelo EducaPleno</p>
            <p>Setor: Enfermaria</p>
        </div>
    </body>
    </html>`;
}

// ============================================
// BLOQUEIO DOS BOTÕES (evita cliques e requisições repetidas)
// ============================================
(function () {
    const ocupado = {};
    const idsExportar = ['btnExportarCSVPsicologia', 'btnExportarPDFPsicologia'];

    function travar(nome, original, esperaMinima = 0) {
        return async function (...args) {
            if (ocupado[nome]) return;
            ocupado[nome] = true;

            const botao = window.event?.target?.closest?.('button');
            const usarBotao = botao && (idsExportar.includes(botao.id) || (botao.getAttribute('onclick') || '').includes(nome + '('));
            const conteudo = usarBotao ? botao.innerHTML : '';
            if (usarBotao) {
                botao.disabled = true;
                botao.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Aguarde...';
            }

            const exportar = idsExportar.map(id => document.getElementById(id)).filter(Boolean);
            if (nome === 'carregarRelatorio') exportar.forEach(b => { b.disabled = true; });

            try {
                // chama a ação na hora, para o navegador não bloquear a janela de impressão
                const resultado = original.apply(this, args);
                await Promise.all([resultado, new Promise(resolve => setTimeout(resolve, esperaMinima))]);
            } finally {
                ocupado[nome] = false;
                if (usarBotao) {
                    botao.innerHTML = conteudo;
                    botao.disabled = false;
                }
                exportar.forEach(b => {
                    const acao = b.id === 'btnExportarCSVPsicologia' ? 'exportarCSV' : 'exportarPDF';
                    b.disabled = !relatorioData || !!ocupado.carregarRelatorio || !!ocupado[acao];
                });
            }
        };
    }

    carregarRelatorio = travar('carregarRelatorio', carregarRelatorio, 1500);
    exportarCSV = travar('exportarCSV', exportarCSV, 1500);
    exportarPDF = travar('exportarPDF', exportarPDF, 3000);
    carregarTurmasParaRelatorio = travar('carregarTurmasParaRelatorio', carregarTurmasParaRelatorio);
    carregarAlunosParaRelatorio = travar('carregarAlunosParaRelatorio', carregarAlunosParaRelatorio);
})();