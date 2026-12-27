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

// frontend/js/assistente-social/relatorios.js (extraído de assistente-social.js)

// ============================================
// 📄 GERADOR DE CSV PROFISSIONAL
// ============================================
function gerarBaixarCSV(opts) {
    const {
        titulo = 'Relatório',
        subtitulo = '',
        setor = 'Assistente Social',
        colunas = [],
        registros = [],
        filtros = [],
        nomeArquivo = 'relatorio',
        observacoes = '',
        metricas = null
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

// ============================================
// RELATÓRIOS
// ============================================
async function carregarTurmasParaRelatorio() {
    try {
        const response = await fetch('/api/assistente-social/turmas', { headers: { 'Authorization': `Bearer ${token}` } });
        if (!response.ok) return;
        const data = await response.json();
        const select = safeGet('filtroTurma');
        if (!select) return;
        if (data.success && Array.isArray(data.turmas)) {
            const valorAtual = select.value;
            select.innerHTML = '<option value="">Selecione...</option>';
            data.turmas.forEach(t => { const o = document.createElement('option'); o.value = t; o.textContent = t; select.appendChild(o); });
            if (valorAtual && data.turmas.includes(valorAtual)) select.value = valorAtual;
        }
    } catch (error) {}
}

function toggleRelatorioFiltros() {
    const tipo = safeGet('tipoRelatorio')?.value;
    const divT = safeGet('filtroTurmaDiv');
    const divA = safeGet('filtroAlunoDiv');
    if (divT) divT.style.display = tipo === 'turma' ? 'block' : 'none';
    if (divA) divA.style.display = tipo === 'aluno' ? 'block' : 'none';
    
    const btnCSV = safeGet('btnExportarCSVAS');
    const btnPDF = safeGet('btnExportarPDFAS');
    if (btnCSV) btnCSV.disabled = true;
    if (btnPDF) btnPDF.disabled = true;
    relatorioData = null;
    
    if (tipo === 'turma') {
        const s = safeGet('filtroTurma');
        if (s && s.options.length <= 1) carregarTurmasParaRelatorio();
    }
    if (tipo === 'aluno') {
        inicializarAutocompleteAluno();
        setTimeout(() => safeGet('buscaAlunoRelatorio')?.focus(), 100);
        if (!__alunosCarregados) carregarAlunosParaRelatorio();
    }
}

function inicializarAutocompleteAluno() {
    const input = safeGet('buscaAlunoRelatorio');
    const listEl = safeGet('autocompleteAlunoList');
    const hidden = safeGet('filtroAluno');
    if (!input || !listEl || !hidden || input.dataset.autocompleteInit === 'true') return;
    input.dataset.autocompleteInit = 'true';
    
    input.addEventListener('input', (e) => {
        const termo = e.target.value.trim();
        hidden.value = '';
        const info = safeGet('alunoSelecionadoInfo');
        if (info) info.textContent = '';
        if (termo.length < 1) { listEl.style.display = 'none'; return; }
        filtrarAlunosAutocomplete(termo);
    });
    input.addEventListener('focus', () => { const t = input.value.trim(); if (t.length >= 1) filtrarAlunosAutocomplete(t); });
    input.addEventListener('keydown', (e) => {
        if (listEl.style.display === 'none') return;
        if (e.key === 'ArrowDown') { e.preventDefault(); __indiceSelecionado = Math.min(__indiceSelecionado + 1, __alunosFiltrados.length - 1); destacarItemAutocomplete(); }
        else if (e.key === 'ArrowUp') { e.preventDefault(); __indiceSelecionado = Math.max(__indiceSelecionado - 1, -1); destacarItemAutocomplete(); }
        else if (e.key === 'Enter') { e.preventDefault(); if (__indiceSelecionado >= 0 && __alunosFiltrados[__indiceSelecionado]) selecionarAlunoAutocomplete(__alunosFiltrados[__indiceSelecionado]); }
        else if (e.key === 'Escape') listEl.style.display = 'none';
    });
    document.addEventListener('click', (e) => {
        if (!listEl.contains(e.target) && !input.contains(e.target)) listEl.style.display = 'none';
    });
}

let __buscaDeAlunos = null;

async function carregarAlunosParaRelatorio() {
    if (__alunosCarregados && __alunosParaRelatorio.length > 0) return;
    if (__buscaDeAlunos) return __buscaDeAlunos; // já está carregando: aguarda a mesma busca

    const inputBusca = safeGet('buscaAlunoRelatorio');
    if (inputBusca) { inputBusca.placeholder = 'Carregando...'; inputBusca.disabled = true; }
    const headers = { 'Authorization': `Bearer ${token}` };

    __buscaDeAlunos = (async () => {
        try {
            const turmasRes = await fetch('/api/assistente-social/turmas', { headers });
            const turmasData = await turmasRes.json();
            if (!turmasData.success || !Array.isArray(turmasData.turmas)) return;

            const todos = [];
            // 5 turmas por vez
            for (let i = 0; i < turmasData.turmas.length; i += 5) {
                await Promise.all(turmasData.turmas.slice(i, i + 5).map(async (turma) => {
                    try {
                        const res = await fetch(`/api/assistente-social/alunos-por-turma?turma=${encodeURIComponent(turma)}`, { headers });
                        const data = await res.json();
                        if (data.success && Array.isArray(data.alunos)) {
                            data.alunos.forEach(a => todos.push({ id: a.id, nome: a.nome, matricula: a.matricula || '', turma: a.turma || turma, curso: a.curso || '' }));
                        }
                    } catch (e) {}
                }));
            }
            todos.sort((a, b) => (a.nome || '').localeCompare(b.nome || ''));
            __alunosParaRelatorio = todos;
            __alunosCarregados = true;
        } catch (error) {
            console.error('Erro ao carregar alunos:', error);
        } finally {
            __buscaDeAlunos = null;
            if (inputBusca) { inputBusca.placeholder = 'Digite o nome...'; inputBusca.disabled = false; }
        }
    })();
    return __buscaDeAlunos;
}

function filtrarAlunosAutocomplete(termo) {
    const listEl = safeGet('autocompleteAlunoList');
    if (!listEl) return;
    if (!__alunosCarregados) {
        listEl.innerHTML = `<div class="autocomplete-aluno-loading">Carregando...</div>`;
        listEl.style.display = 'block';
        carregarAlunosParaRelatorio().then(() => { if (__alunosCarregados) filtrarAlunosAutocomplete(termo); });
        return;
    }
    const t = termo.toLowerCase();
    __alunosFiltrados = __alunosParaRelatorio.filter(a => (a.nome || '').toLowerCase().includes(t) || (a.matricula || '').toLowerCase().includes(t)).slice(0, 10);
    __indiceSelecionado = -1;
    if (__alunosFiltrados.length === 0) { listEl.innerHTML = `<div class="autocomplete-aluno-empty">Nenhum aluno</div>`; listEl.style.display = 'block'; return; }
    listEl.innerHTML = __alunosFiltrados.map((a, i) => `
        <div class="autocomplete-aluno-item" data-index="${i}">
            <div class="aluno-nome">${destacarTermo(a.nome, termo)}</div>
            <div class="aluno-info"><span class="aluno-turma">${escapeHTML(a.turma || 'Sem turma')}</span>${a.matricula ? `<span class="aluno-matricula">${escapeHTML(a.matricula)}</span>` : ''}</div>
        </div>`).join('');
    listEl.querySelectorAll('.autocomplete-aluno-item').forEach(item => {
        item.addEventListener('click', (e) => {
            e.preventDefault(); e.stopPropagation();
            const i = parseInt(item.getAttribute('data-index'));
            if (__alunosFiltrados[i]) selecionarAlunoAutocomplete(__alunosFiltrados[i]);
        });
        item.addEventListener('mouseenter', () => { __indiceSelecionado = parseInt(item.getAttribute('data-index')); destacarItemAutocomplete(); });
    });
    listEl.style.display = 'block';
}

function destacarTermo(texto, termo) {
    if (!texto) return '';
    if (!termo) return escapeHTML(texto);
    return escapeHTML(texto).replace(new RegExp(`(${escapeRegex(termo)})`, 'gi'), '<mark>$1</mark>');
}

function destacarItemAutocomplete() {
    const listEl = safeGet('autocompleteAlunoList');
    if (!listEl) return;
    listEl.querySelectorAll('.autocomplete-aluno-item').forEach((item, i) => {
        if (i === __indiceSelecionado) { item.classList.add('selected'); item.scrollIntoView({ block: 'nearest' }); }
        else item.classList.remove('selected');
    });
}

function selecionarAlunoAutocomplete(aluno) {
    if (!aluno) return;
    const input = safeGet('buscaAlunoRelatorio');
    const hidden = safeGet('filtroAluno');
    const listEl = safeGet('autocompleteAlunoList');
    const info = safeGet('alunoSelecionadoInfo');
    if (input) input.value = aluno.nome;
    if (hidden) hidden.value = aluno.id;
    if (listEl) listEl.style.display = 'none';
    if (info) {
        const m = aluno.matricula ? ` • ${aluno.matricula}` : '';
        info.innerHTML = `✅ <strong>${escapeHTML(aluno.nome)}</strong>${m} — Turma ${escapeHTML(aluno.turma || '-')}`;
        info.style.color = '#7c3aed';
    }
}

async function carregarRelatorio() {
    const tipo = safeGet('tipoRelatorio')?.value;
    const dI = safeGet('dataInicio')?.value || '';
    const dF = safeGet('dataFim')?.value || '';
    let url = '';
    
    try {
        if (tipo === 'geral') {
            url = `/api/assistente-social/relatorio/geral?`;
            if (dI) url += `dataInicio=${dI}&`;
            if (dF) url += `dataFim=${dF}&`;
        } else if (tipo === 'turma') {
            const turma = safeGet('filtroTurma')?.value;
            if (!turma) { mostrarToastConcluido('Selecione uma turma', 'error'); return; }
            url = `/api/assistente-social/relatorio/turma/${encodeURIComponent(turma)}?`;
            if (dI) url += `dataInicio=${dI}&`;
            if (dF) url += `dataFim=${dF}&`;
        } else if (tipo === 'aluno') {
            const alunoId = safeGet('filtroAluno')?.value;
            if (!alunoId) { mostrarToastConcluido('Selecione um aluno', 'error'); return; }
            url = `/api/assistente-social/relatorio/aluno/${alunoId}?`;
            if (dI) url += `dataInicio=${dI}&`;
            if (dF) url += `dataFim=${dF}&`;
        }
        
        const response = await fetch(url, { headers: { 'Authorization': `Bearer ${token}` } });
        const data = await response.json();
        
        if (data.success) {
            relatorioData = data;
            exibirRelatorio(data, tipo);
            
            const btnCSV = safeGet('btnExportarCSVAS');
            const btnPDF = safeGet('btnExportarPDFAS');
            if (btnCSV) btnCSV.disabled = false;
            if (btnPDF) btnPDF.disabled = false;
            
            const total = data.totalAtendimentos || data.estatisticas?.totalAtendimentos || 0;
            if (total === 0) mostrarToastConcluido('⚠️ Nenhum registro encontrado.', 'warning');
        } else {
            mostrarToastConcluido('Erro: ' + (data.error || ''), 'error');
        }
    } catch (error) { mostrarToastConcluido('Erro ao carregar relatório', 'error'); }
}

function exibirRelatorio(data, tipo) {
    const container = safeGet('resultadoRelatorio');
    if (!container) return;
    try {
        if (tipo === 'geral') {
            const porTipo = Array.isArray(data.porTipo) ? data.porTipo : [];
            const porTurma = Array.isArray(data.porTurma) ? data.porTurma : [];
            const atendimentos = Array.isArray(data.atendimentos) ? data.atendimentos : [];
            container.innerHTML = `
                <div class="card"><div class="card-body">
                    <h5><i class="fas fa-chart-bar"></i> Relatório Geral</h5>
                    <p>Total: <strong>${data.totalAtendimentos || 0}</strong> | Com assinatura: <strong>${data.comAssinatura || 0}</strong></p>
                    <h6 class="mt-4">Por Tipo</h6>
                    <div class="row">${porTipo.map(t => `<div class="col-md-4 mb-2"><div class="p-2" style="background:#ede9fe;border-radius:8px;"><strong>${escapeHTML(t.label || '')}</strong>: ${t.count || 0}</div></div>`).join('')}</div>
                    <h6 class="mt-4">Por Turma</h6>
                    <div class="table-responsive"><table class="table table-sm">
                        <thead><tr><th>Turma</th><th>Total</th><th>Alunos</th></tr></thead>
                        <tbody>${porTurma.map(t => `<tr><td>${escapeHTML(t.turma || '-')}</td><td>${t.total || 0}</td><td>${t.totalAlunos || 0}</td></tr>`).join('')}</tbody>
                    </table></div>
                    <h6 class="mt-4">Últimos</h6>
                    <div class="table-responsive"><table class="table table-sm">
                        <thead><tr><th>Aluno</th><th>Tipo</th><th>Data</th><th>Status</th></tr></thead>
                        <tbody>${atendimentos.slice(0, 20).map(a => `<tr><td>${escapeHTML(a.alunoNome || '')}</td><td>${escapeHTML(a.tipoTarefaLabel || '')}</td><td>${a.dataEntrada ? new Date(a.dataEntrada).toLocaleString('pt-BR') : '-'}</td><td>${a.status === 'em_andamento' ? 'Em andamento' : 'Finalizado'}</td></tr>`).join('')}</tbody>
                    </table></div>
                </div></div>`;
        } else if (tipo === 'turma') {
            const porTipo = Array.isArray(data.estatisticas?.porTipo) ? data.estatisticas.porTipo : [];
            const porAluno = Array.isArray(data.porAluno) ? data.porAluno : [];
            container.innerHTML = `
                <div class="card"><div class="card-body">
                    <h5>Turma: ${escapeHTML(data.turma || '')}</h5>
                    <p>Total: <strong>${data.estatisticas?.totalAtendimentos || 0}</strong></p>
                    <h6 class="mt-4">Por Tipo</h6>
                    <div class="row">${porTipo.map(t => `<div class="col-md-4 mb-2"><div class="p-2" style="background:#ede9fe;border-radius:8px;"><strong>${escapeHTML(t.label || '')}</strong>: ${t.count || 0}</div></div>`).join('')}</div>
                    <h6 class="mt-4">Por Aluno</h6>
                    <div class="table-responsive"><table class="table table-sm">
                        <thead><tr><th>Aluno</th><th>Total</th><th>Tipos</th></tr></thead>
                        <tbody>${porAluno.map(a => `<tr><td>${escapeHTML(a.alunoNome || '')}</td><td><span class="badge" style="background:#8b5cf6;">${a.total || 0}</span></td><td>${Object.entries(a.tipos || {}).map(([t, c]) => `${escapeHTML(TIPO_LABELS[t] || t)}: ${c}`).join(', ')}</td></tr>`).join('')}</tbody>
                    </table></div>
                </div></div>`;
        } else if (tipo === 'aluno') {
            const porTipo = Array.isArray(data.estatisticas?.porTipo) ? data.estatisticas.porTipo : [];
            const porGrav = data.estatisticas?.porGravidade || {};
            const atendimentos = Array.isArray(data.atendimentos) ? data.atendimentos : [];
            container.innerHTML = `
                <div class="card"><div class="card-body">
                    <h5>${escapeHTML(data.aluno?.nome || '')}</h5>
                    <p>Matrícula: ${escapeHTML(data.aluno?.matricula || 'N/A')} | Turma: ${escapeHTML(data.aluno?.turma || 'N/A')}</p>
                    <p>Total: <strong>${data.estatisticas?.totalAtendimentos || 0}</strong></p>
                    <div class="row mt-3">
                        <div class="col-md-6"><h6>Por Tipo</h6>${porTipo.map(t => `<div class="d-flex justify-content-between mb-1"><span>${escapeHTML(t.label || '')}</span><span class="badge" style="background:#8b5cf6;">${t.count || 0}</span></div>`).join('')}</div>
                        <div class="col-md-6"><h6>Por Gravidade</h6>${Object.entries(porGrav).map(([g, c]) => `<div class="d-flex justify-content-between mb-1"><span>${escapeHTML(g)}</span><span class="badge bg-secondary">${c}</span></div>`).join('')}</div>
                    </div>
                    <h6 class="mt-4">Histórico</h6>
                    <div class="table-responsive"><table class="table table-sm">
                        <thead><tr><th>Data</th><th>Tipo</th><th>Descrição</th><th>Status</th><th></th></tr></thead>
                        <tbody>${atendimentos.map(a => `<tr><td>${a.dataEntrada ? new Date(a.dataEntrada).toLocaleString('pt-BR') : '-'}</td><td>${escapeHTML(a.tipoTarefaLabel || '')}</td><td>${escapeHTML((a.descricao || '').substring(0, 80))}</td><td>${a.status === 'em_andamento' ? 'Em andamento' : escapeHTML(a.resultado || 'Finalizado')}</td><td><button class="btn btn-sm btn-info" onclick="verAtendimento('${a.id}')"><i class="fas fa-eye"></i></button></td></tr>`).join('')}</tbody>
                    </table></div>
                </div></div>`;
        }
    } catch (error) { container.innerHTML = `<div class="alert alert-danger">Erro ao exibir</div>`; }
}

function exportarCSV() {
    if (!relatorioData) { mostrarToastConcluido('⚠️ Nenhum relatório carregado.', 'warning'); return; }
    const dados = relatorioData.registros || relatorioData.atendimentos || [];
    if (dados.length === 0) { mostrarToastConcluido('⚠️ Nenhum registro para exportar.', 'warning'); return; }
    
    const tipo = relatorioData.aluno ? 'aluno' : (relatorioData.turma ? 'turma' : 'geral');
    let titulo = 'Relatório de Atendimentos', subtitulo = '';
    if (tipo === 'geral') { titulo = 'Relatório Geral de Atendimentos'; subtitulo = 'Visão consolidada do Assistente Social'; }
    else if (tipo === 'turma') { titulo = 'Relatório de Atendimentos por Turma'; subtitulo = `Turma: ${relatorioData.turma || ''}`; }
    else if (tipo === 'aluno') { titulo = 'Relatório Individual — Assistente Social'; subtitulo = `${relatorioData.aluno?.nome || ''} — ${relatorioData.aluno?.turma || ''}`; }
    
    const colunas = [
        { label: 'Data do Registro', format: (a) => a.dataFormatada || (a.dataEntrada ? new Date(a.dataEntrada).toLocaleString('pt-BR') : '') },
        { label: 'Data de Saída', format: (a) => a.dataSaida ? new Date(a.dataSaida).toLocaleString('pt-BR') : '' },
        { label: 'Aluno', format: (a) => a.alunoNome || relatorioData.aluno?.nome || '' },
        { label: 'Matrícula', format: (a) => a.alunoMatricula || relatorioData.aluno?.matricula || '' },
        { label: 'Turma', format: (a) => a.alunoTurma || relatorioData.aluno?.turma || relatorioData.turma || '' },
        { label: 'Curso', format: (a) => a.alunoCurso || relatorioData.aluno?.curso || '' },
        { label: 'Tipo de Tarefa', format: (a) => a.tipoTarefaLabel || TIPO_LABELS[a.tipoTarefa] || '' },
        { label: 'Descrição', format: (a) => a.descricao || '' },
        { label: 'Observações', format: (a) => a.observacoes || '' },
        { label: 'Gravidade', format: (a) => (a.gravidade || 'media').toUpperCase() },
        { label: 'Prioridade', format: (a) => (a.prioridade || 'normal').toUpperCase() },
        { label: 'Status', format: (a) => a.status === 'em_andamento' ? 'Em Andamento' : 'Finalizado' },
        { label: 'Resultado', format: (a) => a.resultado || a.saida?.resultado || '' },
        { label: 'Registrado por', format: (a) => a.registradoPorNome || a.entrada?.registradoPor || '' },
        { label: 'Assinatura', format: (a) => a.temAssinatura ? 'Sim' : 'Não' }
    ];
    
    const filtros = [];
    const dI = safeGet('dataInicio')?.value;
    const dF = safeGet('dataFim')?.value;
    if (dI) filtros.push({ label: 'Data inicial', valor: dI });
    if (dF) filtros.push({ label: 'Data final', valor: dF });
    if (relatorioData.turma) filtros.push({ label: 'Turma', valor: relatorioData.turma });
    if (relatorioData.aluno?.nome) filtros.push({ label: 'Aluno', valor: relatorioData.aluno.nome });
    
    const metricas = {};
    if (tipo === 'geral') { metricas['Total de atendimentos'] = relatorioData.totalAtendimentos || 0; metricas['Com assinatura'] = relatorioData.comAssinatura || 0; metricas['Turmas atendidas'] = (relatorioData.porTurma || []).length; }
    else if (tipo === 'turma') { metricas['Total de atendimentos'] = relatorioData.estatisticas?.totalAtendimentos || 0; metricas['Alunos atendidos'] = relatorioData.estatisticas?.totalAlunosAtendidos || (relatorioData.porAluno || []).length; }
    else if (tipo === 'aluno') { metricas['Total de atendimentos'] = relatorioData.estatisticas?.totalAtendimentos || 0; metricas['Tipos diferentes'] = (relatorioData.estatisticas?.porTipo || []).length; }
    
    const ok = gerarBaixarCSV({
        titulo, subtitulo, setor: 'Assistente Social', colunas, registros: dados, filtros, metricas,
        nomeArquivo: `relatorio-assistente-social-${tipo}`, observacoes: `${dados.length} atendimento(s) listado(s)`
    });
    
    if (ok) mostrarToastConcluido(`✅ Relatório exportado (${dados.length} registro(s))!`, 'success');
}

function exportarPDF() {
    if (!relatorioData) { mostrarToastConcluido('⚠️ Gere um relatório primeiro.', 'warning'); return; }
    const html = gerarHTMLRelatorioAS(relatorioData);
    if (window.AppInventor) { window.baixarPdfApp(html, 'relatorio_assistente_social_' + Date.now() + '.pdf'); return; }
    const win = window.open('', '_blank');
    win.document.write(html);
    win.document.close();
    win.onload = () => setTimeout(() => win.print(), 500);
}

function habilitarBotoesRelatorioAS() {
    const btnCSV = safeGet('btnExportarCSVAS');
    const btnPDF = safeGet('btnExportarPDFAS');
    if (btnCSV) btnCSV.disabled = false;
    if (btnPDF) btnPDF.disabled = false;
}

function gerarHTMLRelatorioAS(data) {
    const tipo = data.aluno ? 'aluno' : (data.turma ? 'turma' : 'geral');
    const logoIema = '/uploads/logo-iema.png';
    const carimbo = '/icons/assinatura_assistente_social.ico';
    const dataGeracao = new Date().toLocaleString('pt-BR');
    
    
    let titulo = 'Relatório de Atendimentos - Assistente Social';
    let subtitulo = '';
    if (tipo === 'turma') { titulo = 'Relatório de Atendimentos'; subtitulo = `Turma: ${data.turma || ''}`; }
    else if (tipo === 'aluno') { titulo = 'Relatório Individual do Aluno'; subtitulo = `${data.aluno?.nome || ''} — ${data.aluno?.turma || ''}`; }
    else subtitulo = 'Relatório Geral';
    
    let statsHTML = '';
    if (tipo === 'geral') {
        statsHTML = `<div class="stats"><div class="stat"><div class="stat-value">${data.totalAtendimentos || 0}</div><div class="stat-label">Total de Atendimentos</div></div><div class="stat"><div class="stat-value">${(data.porTipo || []).length}</div><div class="stat-label">Tipos Diferentes</div></div><div class="stat"><div class="stat-value">${(data.porTurma || []).length}</div><div class="stat-label">Turmas Atendidas</div></div></div>`;
    } else if (tipo === 'turma') {
        statsHTML = `<div class="stats"><div class="stat"><div class="stat-value">${data.estatisticas?.totalAtendimentos || 0}</div><div class="stat-label">Total de Atendimentos</div></div><div class="stat"><div class="stat-value">${data.estatisticas?.totalAlunosAtendidos || (data.porAluno || []).length}</div><div class="stat-label">Alunos Atendidos</div></div></div>`;
    } else {
        statsHTML = `<div class="stats"><div class="stat"><div class="stat-value">${data.estatisticas?.totalAtendimentos || 0}</div><div class="stat-label">Total de Atendimentos</div></div><div class="stat"><div class="stat-value">${(data.estatisticas?.porTipo || []).length}</div><div class="stat-label">Tipos Diferentes</div></div></div>`;
    }
    
    let tabelaHTML = '';
    if (tipo === 'geral') {
        const porTipo = Array.isArray(data.porTipo) ? data.porTipo : [];
        const porTurma = Array.isArray(data.porTurma) ? data.porTurma : [];
        const atendimentos = Array.isArray(data.atendimentos) ? data.atendimentos : [];
        tabelaHTML = `<div class="section-title">📊 Distribuição por Tipo</div><table><thead><tr><th>Tipo de Tarefa</th><th style="width:120px;text-align:center;">Quantidade</th></tr></thead><tbody>${porTipo.map(t => `<tr><td><strong>${escapeHTML(t.label || '')}</strong></td><td style="text-align:center;">${t.count || 0}</td></tr>`).join('')}</tbody></table><div class="section-title">🏫 Distribuição por Turma</div><table><thead><tr><th>Turma</th><th style="width:120px;text-align:center;">Total</th><th style="width:120px;text-align:center;">Alunos</th></tr></thead><tbody>${porTurma.map(t => `<tr><td><strong>${escapeHTML(t.turma || 'Sem turma')}</strong></td><td style="text-align:center;">${t.total || 0}</td><td style="text-align:center;">${t.totalAlunos || 0}</td></tr>`).join('')}</tbody></table><div class="section-title">📋 Últimos Atendimentos</div><table><thead><tr><th>Data</th><th>Aluno</th><th>Turma</th><th>Tipo</th><th>Status</th></tr></thead><tbody>${atendimentos.slice(0, 30).map(a => `<tr><td>${a.dataEntrada ? new Date(a.dataEntrada).toLocaleDateString('pt-BR') : '-'}</td><td><strong>${escapeHTML(a.alunoNome || '')}</strong></td><td>${escapeHTML(a.alunoTurma || '')}</td><td>${escapeHTML(a.tipoTarefaLabel || '')}</td><td><span class="badge-status ${a.status === 'finalizado' ? 'finalizado' : 'andamento'}">${a.status === 'finalizado' ? '✅ Finalizado' : '⏳ Em Andamento'}</span></td></tr>`).join('')}</tbody></table>`;
    } else if (tipo === 'turma') {
        const porAluno = Array.isArray(data.porAluno) ? data.porAluno : [];
        tabelaHTML = `<div class="section-title">👥 Atendimentos por Aluno</div><table><thead><tr><th>Aluno</th><th style="width:100px;text-align:center;">Total</th><th>Tipos</th></tr></thead><tbody>${porAluno.map(a => `<tr><td><strong>${escapeHTML(a.alunoNome || '')}</strong></td><td style="text-align:center;">${a.total || 0}</td><td>${Object.entries(a.tipos || {}).map(([t, c]) => `${escapeHTML(TIPO_LABELS[t] || t)}: ${c}`).join('<br>')}</td></tr>`).join('')}</tbody></table>`;
    } else {
        const porTipo = Array.isArray(data.estatisticas?.porTipo) ? data.estatisticas.porTipo : [];
        const atendimentos = Array.isArray(data.atendimentos) ? data.atendimentos : [];
        tabelaHTML = `<div class="section-title">📊 Distribuição por Tipo</div><table><thead><tr><th>Tipo de Tarefa</th><th style="width:120px;text-align:center;">Quantidade</th></tr></thead><tbody>${porTipo.map(t => `<tr><td><strong>${escapeHTML(t.label || '')}</strong></td><td style="text-align:center;">${t.count || 0}</td></tr>`).join('')}</tbody></table><div class="section-title">📋 Histórico</div><table><thead><tr><th>Data</th><th>Tipo</th><th>Descrição</th><th>Status</th></tr></thead><tbody>${atendimentos.map(a => `<tr><td>${a.dataEntrada ? new Date(a.dataEntrada).toLocaleDateString('pt-BR') : '-'}</td><td>${escapeHTML(a.tipoTarefaLabel || '')}</td><td>${escapeHTML((a.descricao || '').substring(0, 80))}</td><td><span class="badge-status ${a.status === 'finalizado' ? 'finalizado' : 'andamento'}">${a.status === 'finalizado' ? '✅ Finalizado' : '⏳ Em Andamento'}</span></td></tr>`).join('')}</tbody></table>`;
    }
    
    return `<!DOCTYPE html><html lang="pt-BR"><head><meta charset="UTF-8"><title>${titulo}</title><style>
        @page { size: A4 portrait; margin: 8mm; } * { box-sizing: border-box; margin: 0; padding: 0; } body { font-family: 'Times New Roman', Times, serif; font-size: 9.5pt; line-height: 1.25; color: #000; }
        .header { text-align: center; border-bottom: 1.5px double #000; padding-bottom: 4px; margin-bottom: 6px; } .header img { max-width: 100%; max-height: 14mm; object-fit: contain; display: block; margin: 0 auto 2px; } .header h1 { font-size: 10pt; text-transform: uppercase; font-weight: bold; margin: 2px 0 0; } .header p { font-size: 8pt; margin: 1px 0 0; }
        .titulo { text-align: center; font-size: 11pt; font-weight: bold; background: #ede9fe; padding: 4px 8px; border: 1.5px solid #000; margin: 6px 0 3px; text-transform: uppercase; letter-spacing: 0.5px; } .subtitulo { text-align: center; font-size: 9pt; margin: 0 0 6px; font-style: italic; }
        .stats { display: flex; gap: 8px; margin: 6px 0 8px; padding: 6px 8px; background: #f5f3ff; border-radius: 5px; border: 1px solid #ddd6fe; } .stat { text-align: center; flex: 1; border-right: 1px solid #ddd6fe; } .stat:last-child { border-right: none; } .stat-value { font-size: 13pt; font-weight: bold; color: #7c3aed; line-height: 1; } .stat-label { font-size: 7.5pt; color: #666; margin-top: 2px; }
        .section-title { font-size: 9pt; font-weight: bold; background: #e8e8e8; padding: 2px 6px; border-left: 3px solid #8b5cf6; margin: 6px 0 3px; }
        table { width: 100%; border-collapse: collapse; font-size: 8.5pt; margin-bottom: 6px; } th { background: #8b5cf6; color: white; padding: 4px 5px; text-align: left; border: 1px solid #7c3aed; font-size: 8pt; } td { padding: 3px 5px; border: 1px solid #ddd; vertical-align: top; } tr:nth-child(even) { background: #f9fafb; }
        .badge-status { display: inline-block; padding: 1px 6px; border-radius: 8px; font-size: 7.5pt; font-weight: bold; } .badge-status.finalizado { background: #d1fae5; color: #065f46; } .badge-status.andamento { background: #fef3c7; color: #92400e; }
        .assinaturas { display: flex; justify-content: center; margin-top: 25px; gap: 30px; } .assinatura { flex: 0 0 60%; text-align: center; } .assinatura-container-relatorio { position: relative; min-height: 18mm; display: flex; align-items: flex-end; justify-content: center; padding-bottom: 0; } .assinatura-container-relatorio::after { content: ''; position: absolute; bottom: 0; left: 0; right: 0; border-bottom: 1px solid #000; } .assinatura-img { max-height: 14mm; max-width: 100%; object-fit: contain; position: relative; z-index: 2; margin-bottom: 1mm; } .carimbo-overlay { position: absolute; bottom: 1mm; left: 50%; transform: translateX(-50%); max-height: 15mm; max-width: 55mm; object-fit: contain; opacity: 0.95; pointer-events: none; z-index: 1; } .assinatura-linha { padding-top: 3px; font-size: 8pt; margin-top: 2px; }
        .footer { text-align: center; margin-top: 8px; padding-top: 3px; border-top: 1px solid #ccc; font-size: 6.5pt; color: #666; } .footer p { margin: 1px 0; } .registro-info { font-size: 7.5pt; color: #666; margin-top: 6px; text-align: center; }
        .btn-print { display: block; margin: 10px auto; padding: 8px 20px; background: #8b5cf6; color: white; border: none; border-radius: 6px; font-weight: bold; cursor: pointer; font-size: 12px; font-family: Arial, sans-serif; } .btn-print:hover { background: #7c3aed; }
        @media print { .no-print { display: none !important; } body { padding: 0; } }
    </style></head><body>
        <button class="btn-print no-print" onclick="window.print()">🖨️ Imprimir</button>
        <div class="header"><img src="${logoIema}" alt="IEMA" onerror="this.style.display='none'"><h1>IEMA Pleno: São Luís - Centro</h1><p>Sistema de Atendimentos — Assistente Social</p></div>
        <div class="titulo">🤝 ${titulo}</div>${subtitulo ? `<div class="subtitulo">${escapeHTML(subtitulo)}</div>` : ''}
        ${statsHTML}${tabelaHTML}
        <div class="assinaturas"><div class="assinatura"><div class="assinatura-container-relatorio"><img class="carimbo-overlay" src="${carimbo}" alt="Carimbo" onerror="this.style.display='none'"></div><div class="assinatura-linha">Assinatura do Responsável / Assistente Social</div></div></div>
        <div class="registro-info">Relatório gerado em <strong>${dataGeracao}</strong></div>
        <div class="footer"><p>Documento gerado automaticamente pelo EducaPleno</p><p>Setor: Assistente Social</p></div>
    </body></html>`;
}

// ============================================
// BLOQUEIO DOS BOTÕES (evita cliques e requisições repetidas)
// ============================================
(function () {
    const ocupado = {};
    const idsExportar = ['btnExportarCSVAS', 'btnExportarPDFAS'];

    function travar(nome, original, esperaMinima) {
        return async function (...args) {
            if (ocupado[nome]) return;
            ocupado[nome] = true;

            const botao = window.event?.target?.closest?.('button');
            const usarBotao = botao && (idsExportar.includes(botao.id) || (botao.getAttribute('onclick') || '').includes(nome));
            const conteudo = usarBotao ? botao.innerHTML : '';
            if (usarBotao) {
                botao.disabled = true;
                botao.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Aguarde...';
            }

            const exportar = idsExportar.map(id => document.getElementById(id)).filter(Boolean);
            const buscando = nome === 'carregarRelatorio';
            if (buscando) exportar.forEach(b => { b.disabled = true; });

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
                    const acao = b.id === 'btnExportarCSVAS' ? 'exportarCSV' : 'exportarPDF';
                    b.disabled = !relatorioData || !!ocupado.carregarRelatorio || !!ocupado[acao];
                });
            }
        };
    }

    carregarRelatorio = travar('carregarRelatorio', carregarRelatorio, 1500);
    exportarCSV = travar('exportarCSV', exportarCSV, 1500);
    exportarPDF = travar('exportarPDF', exportarPDF, 3000);
})();