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

// frontend/js/secretaria/relatorios.js (extraído de secretaria.js)

// ============================================
// 📄 UTILITÁRIO: GERADOR DE CSV PROFISSIONAL
// ============================================
function gerarBaixarCSV(opts) {
    const {
        titulo = 'Relatório',
        subtitulo = '',
        setor = 'Secretaria',
        colunas = [],
        registros = [],
        filtros = [],
        nomeArquivo = 'relatorio',
        observacoes = '',
        metricas = null
    } = opts || {};

    if (!Array.isArray(colunas) || colunas.length === 0) {
        notificar('⚠️ Nenhuma coluna definida para exportação', 'warning');
        return false;
    }
    if (!Array.isArray(registros) || registros.length === 0) {
        notificar('⚠️ Nenhum registro para exportar', 'warning');
        return false;
    }

    const agora = new Date();
    const dataGeracao = agora.toLocaleString('pt-BR');
    const dataArquivo = getDataLocalISO(agora);

    const esc = (v) => {
        if (v === null || v === undefined) return '""';
        let s = String(v)
            .replace(/\r\n|\r|\n/g, ' ')
            .replace(/"/g, '""')
            .trim();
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
            try {
                v = col.format ? col.format(reg) : reg[col.key];
            } catch (e) {
                console.warn(`Erro coluna ${col.key}:`, e);
                v = '';
            }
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
            if (valor !== null && valor !== undefined && valor !== '') {
                L.push(linhaUnica(`${label}: ${valor}`));
            }
        });
    }

    if (filtros.length > 0) {
        L.push(linhaUnica('Filtros aplicados:'));
        filtros.forEach(f => {
            if (f && f.valor) L.push(linhaUnica(`  • ${f.label}: ${f.valor}`));
        });
    }

    if (observacoes) {
        L.push(linhaUnica(`Observações: ${observacoes}`));
    }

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

// ============================================
// AUTOCOMPLETE RELATÓRIO
// ============================================
function configurarAutocompleteRelatorio() {
    if (!autocompleteState.carregado && !autocompleteState.carregando) carregarAlunosParaAutocomplete();
}

async function carregarAlunosParaAutocomplete() {
    autocompleteState.carregando = true;
    try {
        const turmasResponse = await fetch('/api/secretaria/justificativa/turmas', { headers: { 'Authorization': `Bearer ${token}` } });
        const turmasData = await turmasResponse.json();
        if (!turmasData.success) { autocompleteState.carregando = false; return; }
        const todosAlunos = [];
        for (const turma of turmasData.turmas) {
            try {
                const res = await fetch(`/api/secretaria/justificativa/alunos-por-turma?turma=${encodeURIComponent(turma)}`, { headers: { 'Authorization': `Bearer ${token}` } });
                const data = await res.json();
                if (data.success && data.alunos) {
                    data.alunos.forEach(a => todosAlunos.push({ id: a.id, nome: a.nome, matricula: a.matricula || '', turma: a.turma || turma, curso: a.curso || '' }));
                }
            } catch (e) { /* ignora */ }
        }
        todosAlunos.sort((a, b) => (a.nome || '').localeCompare(b.nome || ''));
        autocompleteState.alunos = todosAlunos;
        autocompleteState.carregado = true;
        autocompleteState.carregando = false;
    } catch (error) { autocompleteState.carregando = false; }
}

function filtrarAutocompleteRelatorio(termo) {
    const listEl = safeGet('autocompleteAlunoList');
    if (!listEl) return;
    if (!autocompleteState.carregado) {
        listEl.innerHTML = '<div style="padding:15px;text-align:center;color:#6b7280;">Carregando...</div>';
        listEl.style.display = 'block';
        carregarAlunosParaAutocomplete().then(() => { if (autocompleteState.carregado) filtrarAutocompleteRelatorio(termo); });
        return;
    }
    const termoLower = termo.toLowerCase();
    const filtrados = autocompleteState.alunos.filter(a =>
        (a.nome || '').toLowerCase().includes(termoLower) ||
        (a.matricula || '').toLowerCase().includes(termoLower)
    ).slice(0, 10);
    if (filtrados.length === 0) {
        listEl.innerHTML = '<div style="padding:15px;text-align:center;color:#6b7280;">Nenhum aluno encontrado</div>';
        listEl.style.display = 'block';
        return;
    }
    listEl.innerHTML = filtrados.map((aluno, index) => `
        <div class="autocomplete-item" data-index="${index}" style="padding:10px 14px;border-bottom:1px solid #f3f4f6;cursor:pointer;">
            <div style="font-weight:600;font-size:0.9rem;color:#1f2937;">${destacarTermo(aluno.nome, termo)}</div>
            <div style="font-size:0.78rem;color:#6b7280;margin-top:2px;">
                ${escapeHTML(aluno.turma || 'Sem turma')}${aluno.matricula ? ' • ' + escapeHTML(aluno.matricula) : ''}
            </div>
        </div>`).join('');
    listEl.querySelectorAll('.autocomplete-item').forEach((item, i) => {
        item.addEventListener('click', () => {
            const aluno = filtrados[i];
            safeGet('buscaAlunoRelatorio').value = aluno.nome;
            safeGet('filtroAluno').value = aluno.id;
            const infoEl = safeGet('alunoSelecionadoInfo');
            if (infoEl) {
                const mat = aluno.matricula ? ` • ${aluno.matricula}` : '';
                infoEl.innerHTML = `✅ <strong>${escapeHTML(aluno.nome)}</strong>${mat} — Turma ${escapeHTML(aluno.turma || '-')}`;
                infoEl.style.color = '#059669';
            }
            listEl.style.display = 'none';
        });
    });
    listEl.style.display = 'block';
}

function destacarTermo(texto, termo) {
    if (!texto) return '';
    if (!termo) return escapeHTML(texto);
    const regex = new RegExp(`(${escapeRegex(termo)})`, 'gi');
    return escapeHTML(texto).replace(regex, '<mark style="background:#fef08a;padding:0 2px;border-radius:3px;">$1</mark>');
}

// ============================================
// RELATÓRIOS
// ============================================
async function carregarRelatorio() {
    const tipo = safeGet('tipoRelatorio')?.value;
    if (!tipo) { notificar('Selecione o tipo de relatório', 'warning'); return; }
    const dataInicio = safeGet('dataInicio')?.value || '';
    const dataFim = safeGet('dataFim')?.value || '';
    let url = '';
    if (tipo === 'geral') {
        url = `/api/secretaria/justificativa/relatorio/geral?`;
        if (dataInicio) url += `dataInicio=${dataInicio}&`;
        if (dataFim) url += `dataFim=${dataFim}&`;
    } else if (tipo === 'turma') {
        const turma = safeGet('filtroTurma')?.value;
        if (!turma) { notificar('Selecione uma turma', 'warning'); return; }
        url = `/api/secretaria/justificativa/relatorio/turma/${encodeURIComponent(turma)}?`;
        if (dataInicio) url += `dataInicio=${dataInicio}&`;
        if (dataFim) url += `dataFim=${dataFim}&`;
    } else if (tipo === 'aluno') {
        const alunoId = safeGet('filtroAluno')?.value;
        if (!alunoId) { notificar('Selecione um aluno', 'warning'); return; }
        url = `/api/secretaria/justificativa/relatorio/aluno/${alunoId}?`;
        if (dataInicio) url += `dataInicio=${dataInicio}&`;
        if (dataFim) url += `dataFim=${dataFim}&`;
    }
    try {
        const response = await fetch(url, { headers: { 'Authorization': `Bearer ${token}` }, cache: 'no-store' });
        const data = await response.json();
        if (data.success) {
            relatorioAtual = data;
            tipoRelatorioAtual = tipo;
            exibirRelatorio(data, tipo);
            safeGet('btnExportarCSV').disabled = false;
            safeGet('btnExportarPDF').disabled = false;
            if ((data.totalRegistros || 0) === 0) notificar('⚠️ Nenhum registro encontrado', 'warning');
        } else { notificar('Erro: ' + (data.error || ''), 'error'); }
    } catch (error) { notificar('Erro ao gerar relatório', 'error'); }
}

function exibirRelatorio(data, tipo) {
    const container = safeGet('resultadoRelatorio');
    if (!container) return;
    if (tipo === 'geral') {
        container.innerHTML = `<div class="relatorio-resultado">
            <h4><i class="fas fa-chart-bar"></i> Relatório Geral de Justificativas</h4>
            <p class="relatorio-total">Total: <strong>${data.totalRegistros || 0}</strong></p>
            <h5><i class="fas fa-tags"></i> Por Motivo</h5>
            <div class="row">${(data.porMotivo || []).map(m => `<div class="col-md-4 mb-2">
                <div class="stat-card-verde"><strong>${escapeHTML(m.label)}</strong><span>${m.count}</span></div>
            </div>`).join('')}</div>
            <h5><i class="fas fa-users"></i> Por Turma</h5>
            <div class="table-responsive"><table class="table table-sm">
                <thead><tr><th>Turma</th><th>Total</th><th>Alunos</th></tr></thead>
                <tbody>${(data.porTurma || []).map(t => `<tr>
                    <td>${escapeHTML(t.turma)}</td>
                    <td><span class="badge bg-success">${t.total}</span></td>
                    <td>${t.totalAlunos}</td></tr>`).join('')}
                </tbody></table></div>
        </div>`;
    } else if (tipo === 'turma') {
        container.innerHTML = `<div class="relatorio-resultado">
            <h4><i class="fas fa-users"></i> Relatório da Turma: ${escapeHTML(data.turma || '')}</h4>
            <p class="relatorio-total">Total: <strong>${data.estatisticas?.totalRegistros || 0}</strong> | Alunos: <strong>${data.estatisticas?.totalAlunos || 0}</strong></p>
            <h5><i class="fas fa-list"></i> Por Aluno</h5>
            <div class="table-responsive"><table class="table table-sm">
                <thead><tr><th>Aluno</th><th>Matrícula</th><th>Total</th></tr></thead>
                <tbody>${(data.porAluno || []).map(a => `<tr>
                    <td>${escapeHTML(a.alunoNome)}</td>
                    <td>${escapeHTML(a.alunoMatricula || '-')}</td>
                    <td><span class="badge bg-success">${a.total}</span></td></tr>`).join('')}
                </tbody></table></div>
        </div>`;
    } else if (tipo === 'aluno') {
        container.innerHTML = `<div class="relatorio-resultado">
            <h4><i class="fas fa-user-graduate"></i> Relatório: ${escapeHTML(data.aluno?.nome || '')}</h4>
            <p class="relatorio-total">Turma: ${escapeHTML(data.aluno?.turma || '-')} | Total: <strong>${data.estatisticas?.totalRegistros || 0}</strong></p>
            <h5><i class="fas fa-history"></i> Histórico</h5>
            <div class="table-responsive"><table class="table table-sm">
                <thead><tr><th>Data</th><th>Período Falta</th><th>Tipo Prova</th><th>Motivo</th><th>Observações</th></tr></thead>
                <tbody>${(data.registros || []).map(a => {
                    const periodoFalta = getPeriodoFaltaFormatado(a);
                    const tipoProva = getTipoProvaFormatado(a);
                    return `<tr>
                        <td>${a.dataFormatada}</td>
                        <td><strong>${escapeHTML(periodoFalta || '-')}</strong></td>
                        <td>${escapeHTML(tipoProva || '-')}</td>
                        <td>${escapeHTML(a.motivoLabel)}</td>
                        <td>${escapeHTML((a.observacoes || '').substring(0, 100))}</td></tr>`;
                }).join('')}
                </tbody></table></div>
        </div>`;
    }
}

function exportarCSV() {
    if (!relatorioAtual) {
        notificar('⚠️ Nenhum relatório carregado.\n\nClique em BUSCAR primeiro.', 'warning');
        return;
    }

    const registros = relatorioAtual.registros || [];
    if (registros.length === 0) {
        notificar('⚠️ Nenhum registro para exportar.\n\nVerifique os filtros de data.', 'warning');
        return;
    }

    const tipo = tipoRelatorioAtual || 'geral';

    let titulo = 'Relatório de Justificativas';
    let subtitulo = '';

    if (tipo === 'geral') {
        titulo = 'Relatório Geral de Justificativas';
        subtitulo = 'Visão consolidada de justificativas de falta';
    } else if (tipo === 'turma') {
        titulo = 'Relatório de Justificativas por Turma';
        subtitulo = `Turma: ${relatorioAtual.turma || ''}`;
    } else if (tipo === 'aluno') {
        titulo = 'Relatório Individual — Justificativas';
        subtitulo = `${relatorioAtual.aluno?.nome || ''} — ${relatorioAtual.aluno?.turma || ''}`;
    }

    const colunas = [
        {
            label: 'Data do Registro',
            format: (a) => a.dataFormatada
                || (a.data ? new Date(a.data).toLocaleDateString('pt-BR') : '')
        },
        {
            label: 'Período da Falta',
            format: (a) => getPeriodoFaltaFormatado(a) || ''
        },
        {
            label: 'Tipo de Prova Perdida',
            format: (a) => getTipoProvaFormatado(a) || ''
        },
        {
            label: 'Aluno',
            format: (a) => a.alunoNome || relatorioAtual.aluno?.nome || ''
        },
        {
            label: 'Matrícula',
            format: (a) => a.alunoMatricula || relatorioAtual.aluno?.matricula || ''
        },
        {
            label: 'Turma',
            format: (a) => a.alunoTurma || relatorioAtual.aluno?.turma || relatorioAtual.turma || ''
        },
        {
            label: 'Curso',
            format: (a) => a.alunoCurso || relatorioAtual.aluno?.curso || ''
        },
        {
            label: 'Motivo',
            format: (a) => a.motivoLabel || getMotivoLabel(a.motivo) || ''
        },
        {
            label: 'Observações',
            format: (a) => a.observacoes || ''
        },
        {
            label: 'Responsável',
            format: (a) => a.responsavelNome || ''
        },
        {
            label: 'CPF Responsável',
            format: (a) => a.responsavelCPF || ''
        },
        {
            label: 'Telefone Responsável',
            format: (a) => a.responsavelTelefone || ''
        },
        {
            label: 'Registrado por',
            format: (a) => a.registradoPorNome || a.registradoPor || ''
        },
        {
            label: 'Visto Secretaria',
            format: (a) => a.vistoSecretaria ? `Sim${a.vistoSecretariaPorNome ? ` (${a.vistoSecretariaPorNome})` : ''}` : 'Não'
        }
    ];

    const filtros = [];
    const di = safeGet('dataInicio')?.value;
    const df = safeGet('dataFim')?.value;
    if (di) filtros.push({ label: 'Data inicial', valor: di });
    if (df) filtros.push({ label: 'Data final', valor: df });
    if (relatorioAtual.turma) filtros.push({ label: 'Turma', valor: relatorioAtual.turma });
    if (relatorioAtual.aluno?.nome) filtros.push({ label: 'Aluno', valor: relatorioAtual.aluno.nome });

    const metricas = {};
    if (tipo === 'geral') {
        metricas['Total de justificativas'] = relatorioAtual.totalRegistros || 0;
        metricas['Turmas com registro'] = (relatorioAtual.porTurma || []).length;
    } else if (tipo === 'turma') {
        metricas['Total de justificativas'] = relatorioAtual.estatisticas?.totalRegistros || 0;
        metricas['Alunos com justificativa'] = relatorioAtual.estatisticas?.totalAlunos || 0;
    } else if (tipo === 'aluno') {
        metricas['Total de justificativas'] = relatorioAtual.estatisticas?.totalRegistros || 0;
    }

    const ok = gerarBaixarCSV({
        titulo,
        subtitulo,
        setor: 'Secretaria',
        colunas,
        registros,
        filtros,
        metricas,
        nomeArquivo: `relatorio-justificativas-${tipo}`,
        observacoes: `${registros.length} justificativa(s) listada(s)`
    });

    if (ok) {
        notificar(`✅ Relatório exportado (${registros.length} registro(s))!`, 'success');
    }
}

function exportarPDF() {
    if (!relatorioAtual) { notificar('⚠️ Gere um relatório primeiro', 'warning'); return; }
    const html = gerarHTMLRelatorio(relatorioAtual, tipoRelatorioAtual);
    if (window.AppInventor) { window.baixarPdfApp(html, 'relatorio_secretaria_' + Date.now() + '.pdf'); return; }
    const win = window.open('', '_blank');
    win.document.write(html);
    win.document.close();
    win.onload = () => setTimeout(() => win.print(), 500);
}

function gerarHTMLRelatorio(data, tipo) {
    const logo = '/uploads/logo-iema.png';
    const carimbo = '/icons/assinatura_secretaria.ico';
    const dataGeracao = new Date().toLocaleString('pt-BR');
    let titulo = 'Relatório de Justificativas - Secretaria';
    let subtitulo = '';
    let tabelaHTML = '';
    if (tipo === 'geral') {
        subtitulo = 'Relatório Geral';
        tabelaHTML = `<div class="section-title">📊 Distribuição por Motivo</div>
            <table><thead><tr><th>Motivo</th><th style="width:120px;text-align:center;">Quantidade</th></tr></thead>
            <tbody>${(data.porMotivo || []).map(m => `<tr><td><strong>${escapeHTML(m.label)}</strong></td>
                <td style="text-align:center;">${m.count}</td></tr>`).join('') || '<tr><td colspan="2" style="text-align:center;">Nenhum dado</td></tr>'}
            </tbody></table>
            <div class="section-title">🏫 Distribuição por Turma</div>
            <table><thead><tr><th>Turma</th><th style="width:120px;text-align:center;">Total</th><th style="width:120px;text-align:center;">Alunos</th></tr></thead>
            <tbody>${(data.porTurma || []).map(t => `<tr>
                <td><strong>${escapeHTML(t.turma)}</strong></td>
                <td style="text-align:center;">${t.total}</td>
                <td style="text-align:center;">${t.totalAlunos}</td></tr>`).join('') || '<tr><td colspan="3" style="text-align:center;">Nenhum dado</td></tr>'}
            </tbody></table>`;
    } else if (tipo === 'turma') {
        subtitulo = `Turma: ${data.turma || ''}`;
        tabelaHTML = `<div class="section-title">👥 Registros por Aluno</div>
            <table><thead><tr><th>Aluno</th><th>Matrícula</th><th style="width:100px;text-align:center;">Total</th></tr></thead>
            <tbody>${(data.porAluno || []).map(a => `<tr>
                <td><strong>${escapeHTML(a.alunoNome || '')}</strong></td>
                <td>${escapeHTML(a.alunoMatricula || '-')}</td>
                <td style="text-align:center;">${a.total}</td></tr>`).join('') || '<tr><td colspan="3" style="text-align:center;">Nenhum dado</td></tr>'}
            </tbody></table>`;
    } else if (tipo === 'aluno') {
        titulo = 'Relatório Individual - Justificativas';
        subtitulo = `${data.aluno?.nome || ''} — ${data.aluno?.turma || ''}`;
        tabelaHTML = `<div class="section-title">📋 Histórico de Justificativas</div>
            <table><thead><tr><th>Data</th><th>Período Falta</th><th>Tipo Prova</th><th>Motivo</th><th>Observações</th></tr></thead>
            <tbody>${(data.registros || []).map(a => {
                const periodoFalta = getPeriodoFaltaFormatado(a);
                const tipoProva = getTipoProvaFormatado(a);
                return `<tr>
                    <td>${a.dataFormatada || '-'}</td>
                    <td><strong>${escapeHTML(periodoFalta || '-')}</strong></td>
                    <td>${escapeHTML(tipoProva || '-')}</td>
                    <td>${escapeHTML(a.motivoLabel || '')}</td>
                    <td>${escapeHTML((a.observacoes || '').substring(0, 80))}</td></tr>`;
            }).join('') || '<tr><td colspan="5" style="text-align:center;">Nenhum registro</td></tr>'}
            </tbody></table>`;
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
            .titulo { text-align: center; font-size: 11pt; font-weight: bold; background: #d1fae5; padding: 4px 8px; border: 1.5px solid #000; margin: 6px 0 3px; text-transform: uppercase; }
            .subtitulo { text-align: center; font-size: 9pt; margin: 0 0 6px; font-style: italic; }
            .section-title { font-size: 9pt; font-weight: bold; background: #e8e8e8; padding: 2px 6px; border-left: 3px solid #10b981; margin: 6px 0 3px; }
            table { width: 100%; border-collapse: collapse; font-size: 8.5pt; margin-bottom: 6px; }
            th { background: #10b981; color: white; padding: 4px 5px; text-align: left; border: 1px solid #059669; font-size: 8pt; }
            td { padding: 3px 5px; border: 1px solid #ddd; vertical-align: top; }
            tr:nth-child(even) { background: #f9fafb; }
            .assinaturas { display: flex; justify-content: center; margin-top: 25px; gap: 30px; }
            .assinatura { flex: 0 0 60%; text-align: center; }
            .assinatura-container-relatorio { position: relative; min-height: 18mm; display: flex; align-items: flex-end; justify-content: center; padding-bottom: 0; }
            .assinatura-container-relatorio::after { content: ''; position: absolute; bottom: 0; left: 0; right: 0; border-bottom: 1px solid #000; }
            .carimbo-overlay { position: absolute; bottom: 1mm; left: 50%; transform: translateX(-50%); max-height: 15mm; max-width: 55mm; object-fit: contain; opacity: 0.95; pointer-events: none; z-index: 1; }
            .assinatura-linha { padding-top: 3px; font-size: 8pt; margin-top: 2px; }
            .footer { text-align: center; margin-top: 8px; padding-top: 3px; border-top: 1px solid #ccc; font-size: 6.5pt; color: #666; }
            .footer p { margin: 1px 0; }
            .registro-info { font-size: 7.5pt; color: #666; margin-top: 6px; text-align: center; }
            .btn-print { display: block; margin: 10px auto; padding: 8px 20px; background: #10b981; color: white; border: none; border-radius: 6px; font-weight: bold; cursor: pointer; font-size: 12px; font-family: Arial, sans-serif; }
            @media print { .no-print { display: none !important; } body { padding: 0; } }
        </style>
    </head>
    <body>
        <button class="btn-print no-print" onclick="window.print()">🖨️ Imprimir</button>
        <div class="header">
            <img src="${logo}" alt="IEMA" onerror="this.style.display='none'">
            <h1>IEMA Pleno: São Luís - Centro</h1>
            <p>Sistema de Atendimentos — Secretaria</p>
        </div>
        <div class="titulo">📋 ${titulo}</div>
        ${subtitulo ? `<div class="subtitulo">${escapeHTML(subtitulo)}</div>` : ''}
        ${tabelaHTML}
        <div class="assinaturas">
            <div class="assinatura">
                <div class="assinatura-container-relatorio">
                    <img class="carimbo-overlay" src="${carimbo}" alt="Carimbo" onerror="this.style.display='none'">
                </div>
                <div class="assinatura-linha">Secretaria</div>
            </div>
        </div>
        <div class="registro-info">Relatório gerado em <strong>${dataGeracao}</strong></div>
        <div class="footer">
            <p>Documento gerado automaticamente pelo EducaPleno</p>
            <p>Setor: Secretaria</p>
        </div>
    </body>
    </html>`;
}

// ============================================
// BLOQUEIO DOS BOTÕES (evita cliques e requisições repetidas)
// ============================================
(function () {
    const emAndamento = {};
    const ultimoPedido = {};

    // chamada repetida não faz nova requisição: recebe a mesma promessa da que está em andamento
    function travar(nome, original, { esperaMinima = 0, chave = () => nome, exportar = [], temDados } = {}) {
        return function (...args) {
            const id = chave(...args);
            if (emAndamento[id]) return emAndamento[id];

            const botao = window.event?.target?.closest?.('button');
            const usarBotao = botao && (botao.getAttribute('onclick') || '').includes(nome + '(');
            const conteudo = usarBotao ? botao.innerHTML : '';
            if (usarBotao) {
                botao.disabled = true;
                // botões só com ícone continuam do mesmo tamanho
                botao.innerHTML = botao.textContent.trim()
                    ? '<i class="fas fa-spinner fa-spin"></i> Aguarde...'
                    : '<i class="fas fa-spinner fa-spin"></i>';
            }

            // durante a busca, CSV e PDF ficam desativados
            const botoesExportar = exportar.map(i => document.getElementById(i)).filter(Boolean);
            botoesExportar.forEach(b => { b.disabled = true; });

            let resultado;
            try {
                // chama a ação na hora, para o navegador não bloquear a janela de impressão
                resultado = original.apply(this, args);
            } catch (erro) {
                resultado = Promise.reject(erro);
            }

            const promessa = Promise.all([resultado, new Promise(resolve => setTimeout(resolve, esperaMinima))])
                .then(([valor]) => valor)
                .finally(() => {
                    delete emAndamento[id];
                    if (usarBotao) {
                        botao.innerHTML = conteudo;
                        botao.disabled = false;
                    }
                    botoesExportar.forEach(b => { b.disabled = !temDados(); });
                });
            emAndamento[id] = promessa;
            return promessa;
        };
    }

    carregarRelatorio = travar('carregarRelatorio', carregarRelatorio, { esperaMinima: 1500, exportar: ['btnExportarCSV', 'btnExportarPDF'], temDados: () => !!relatorioAtual });
    exportarCSV = travar('exportarCSV', exportarCSV, { esperaMinima: 1500 });
    exportarPDF = travar('exportarPDF', exportarPDF, { esperaMinima: 3000 });
    // a lista de alunos já tem a própria trava (autocompleteState.carregando)
})();