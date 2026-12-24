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

// frontend/js/supervisao/relatorios.js (extraído de supervisao.js)

// ============================================
// 📄 GERADOR DE CSV PROFISSIONAL
// ============================================
function gerarBaixarCSV(opts) {
    const {
        titulo = 'Relatório',
        subtitulo = '',
        setor = 'Supervisão',
        colunas = [],
        registros = [],
        filtros = [],
        nomeArquivo = 'relatorio',
        observacoes = '',
        metricas = null
    } = opts || {};

    if (!Array.isArray(colunas) || colunas.length === 0) {
        notificar('⚠️ Nenhuma coluna definida para exportação', 'error');
        return false;
    }
    if (!Array.isArray(registros) || registros.length === 0) {
        notificar('⚠️ Nenhum registro para exportar', 'error');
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
            try { v = col.format ? col.format(reg) : reg[col.key]; }
            catch (e) { v = ''; }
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

// ============================================================================
// RELATÓRIOS
// ============================================================================
async function carregarTurmasParaRelatorio() {
    try {
        if (__turmasCache.dados && (Date.now() - __turmasCache.timestamp < __TURMAS_CACHE_MS)) {
            const select = safeGet('filtroTurma');
            if (select && select.options.length <= 1) {
                select.innerHTML = '<option value="">Selecione...</option>';
                __turmasCache.dados.forEach(t => {
                    const o = document.createElement('option');
                    o.value = t; o.textContent = t;
                    select.appendChild(o);
                });
            }
            return;
        }

        const response = await fetch('/api/supervisao/turmas', { headers: { 'Authorization': `Bearer ${token}` } });
        if (!response.ok) return;
        const data = await response.json();
        const select = safeGet('filtroTurma');
        if (!select) return;
        if (data.success && Array.isArray(data.turmas)) {
            __turmasCache = { dados: data.turmas, timestamp: Date.now() };
            const valorAtual = select.value;
            select.innerHTML = '<option value="">Selecione...</option>';
            data.turmas.forEach(t => {
                const o = document.createElement('option');
                o.value = t; o.textContent = t;
                select.appendChild(o);
            });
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

    const btnCSV = safeGet('btnExportarCSVSupervisao');
    const btnPDF = safeGet('btnExportarPDFSupervisao');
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
    input.addEventListener('focus', () => {
        const t = input.value.trim();
        if (t.length >= 1) filtrarAlunosAutocomplete(t);
    });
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

// 🚀 VERSÃO PARALELA (5 turmas por vez — elimina N+1)
async function carregarAlunosParaRelatorio() {
    if (__alunosCarregados && __alunosParaRelatorio.length > 0) return;
    if (__carregandoAlunosRelatorio) return;
    __carregandoAlunosRelatorio = true;

    const inputBusca = safeGet('buscaAlunoRelatorio');
    if (inputBusca) { inputBusca.placeholder = 'Carregando...'; inputBusca.disabled = true; }

    try {
        const turmasRes = await fetch('/api/supervisao/turmas', { headers: { 'Authorization': `Bearer ${token}` } });
        const turmasData = await turmasRes.json();
        if (!turmasData.success || !Array.isArray(turmasData.turmas)) return;

        const resultados = await __promisePool(turmasData.turmas, async (turma) => {
            try {
                const res = await fetch(`/api/supervisao/alunos-por-turma?turma=${encodeURIComponent(turma)}`, {
                    headers: { 'Authorization': `Bearer ${token}` }
                });
                const data = await res.json();
                const lista = data.alunos || data.usuarios || [];
                if (data.success && Array.isArray(lista)) {
                    return lista.map(a => ({
                        id: a.id, nome: a.nome, matricula: a.matricula || '',
                        turma: a.turma || turma, curso: a.curso || ''
                    }));
                }
                return [];
            } catch (e) { return []; }
        }, 5);

        const todos = resultados.filter(Boolean).flat();
        todos.sort((a, b) => (a.nome || '').localeCompare(b.nome || ''));
        __alunosParaRelatorio = todos;
        __alunosCarregados = true;
    } catch (error) {
        console.error('Erro ao carregar alunos:', error);
    } finally {
        __carregandoAlunosRelatorio = false;
        if (inputBusca) { inputBusca.placeholder = 'Digite o nome...'; inputBusca.disabled = false; }
    }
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
    __alunosFiltrados = __alunosParaRelatorio.filter(a =>
        (a.nome || '').toLowerCase().includes(t) ||
        (a.matricula || '').toLowerCase().includes(t)
    ).slice(0, 10);
    __indiceSelecionado = -1;
    if (__alunosFiltrados.length === 0) {
        listEl.innerHTML = `<div class="autocomplete-aluno-empty">Nenhum aluno</div>`;
        listEl.style.display = 'block';
        return;
    }
    listEl.innerHTML = __alunosFiltrados.map((a, i) => `
        <div class="autocomplete-aluno-item" data-index="${i}">
            <div class="aluno-nome">${destacarTermo(a.nome, termo)}</div>
            <div class="aluno-info">
                <span class="aluno-turma">${escapeHTML(a.turma || 'Sem turma')}</span>
                ${a.matricula ? `<span class="aluno-matricula">${escapeHTML(a.matricula)}</span>` : ''}
            </div>
        </div>`).join('');
    listEl.querySelectorAll('.autocomplete-aluno-item').forEach(item => {
        item.addEventListener('click', (e) => {
            e.preventDefault(); e.stopPropagation();
            const i = parseInt(item.getAttribute('data-index'));
            if (__alunosFiltrados[i]) selecionarAlunoAutocomplete(__alunosFiltrados[i]);
        });
        item.addEventListener('mouseenter', () => {
            __indiceSelecionado = parseInt(item.getAttribute('data-index'));
            destacarItemAutocomplete();
        });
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
        info.style.color = '#0284c7';
    }
}

async function carregarRelatorio() {
    const tipo = safeGet('tipoRelatorio')?.value;
    const dI = safeGet('dataInicio')?.value || '';
    const dF = safeGet('dataFim')?.value || '';
    let url = '';

    try {
        if (tipo === 'geral') {
            url = `/api/supervisao/relatorio/geral?`;
            if (dI) url += `dataInicio=${dI}&`;
            if (dF) url += `dataFim=${dF}&`;
        } else if (tipo === 'turma') {
            const turma = safeGet('filtroTurma')?.value;
            if (!turma) { notificar('Selecione uma turma', 'error'); return; }
            url = `/api/supervisao/relatorio/turma/${encodeURIComponent(turma)}?`;
            if (dI) url += `dataInicio=${dI}&`;
            if (dF) url += `dataFim=${dF}&`;
        } else if (tipo === 'aluno') {
            const alunoId = safeGet('filtroAluno')?.value;
            if (!alunoId) { notificar('Selecione um aluno', 'error'); return; }
            url = `/api/supervisao/relatorio/aluno/${alunoId}?`;
            if (dI) url += `dataInicio=${dI}&`;
            if (dF) url += `dataFim=${dF}&`;
        }
        const response = await fetch(url, { headers: { 'Authorization': `Bearer ${token}` } });
        const data = await response.json();
        if (data.success) {
            relatorioData = data;
            exibirRelatorio(data, tipo);
            habilitarBotoesRelatorio();
        } else notificar('Erro: ' + (data.error || ''));
    } catch (error) {
        notificar('Erro ao carregar relatório', 'error');
    }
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
                    <p>Total: <strong>${data.totalAtendimentos || 0}</strong></p>
                    <h6 class="mt-4">Por Tipo</h6>
                    <div class="row">${porTipo.map(t => `<div class="col-md-4 mb-2"><div class="p-2" style="background:#e0f2fe;border-radius:8px;"><strong>${escapeHTML(t.label || '')}</strong>: ${t.count || 0}</div></div>`).join('')}</div>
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
                    <div class="row">${porTipo.map(t => `<div class="col-md-4 mb-2"><div class="p-2" style="background:#e0f2fe;border-radius:8px;"><strong>${escapeHTML(t.label || '')}</strong>: ${t.count || 0}</div></div>`).join('')}</div>
                    <h6 class="mt-4">Por Aluno</h6>
                    <div class="table-responsive"><table class="table table-sm">
                        <thead><tr><th>Aluno</th><th>Total</th><th>Tipos</th></tr></thead>
                        <tbody>${porAluno.map(a => `<tr><td>${escapeHTML(a.alunoNome || '')}</td><td><span class="badge" style="background:#0ea5e9;">${a.total || 0}</span></td><td>${Object.entries(a.tipos || {}).map(([t, c]) => `${escapeHTML(TIPO_LABELS[t] || t)}: ${c}`).join(', ')}</td></tr>`).join('')}</tbody>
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
                        <div class="col-md-6"><h6>Por Tipo</h6>${porTipo.map(t => `<div class="d-flex justify-content-between mb-1"><span>${escapeHTML(t.label || '')}</span><span class="badge" style="background:#0ea5e9;">${t.count || 0}</span></div>`).join('')}</div>
                        <div class="col-md-6"><h6>Por Gravidade</h6>${Object.entries(porGrav).map(([g, c]) => `<div class="d-flex justify-content-between mb-1"><span>${escapeHTML(g)}</span><span class="badge bg-secondary">${c}</span></div>`).join('')}</div>
                    </div>
                    <h6 class="mt-4">Histórico</h6>
                    <div class="table-responsive"><table class="table table-sm">
                        <thead><tr><th>Data</th><th>Tipo</th><th>Descrição</th><th>Status</th><th></th></tr></thead>
                        <tbody>${atendimentos.map(a => `<tr><td>${a.dataEntrada ? new Date(a.dataEntrada).toLocaleString('pt-BR') : '-'}</td><td>${escapeHTML(a.tipoTarefaLabel || '')}</td><td>${escapeHTML((a.descricao || '').substring(0, 80))}</td><td>${a.status === 'em_andamento' ? 'Em andamento' : escapeHTML(a.resultado || 'Finalizado')}</td><td><button class="btn btn-sm btn-info" onclick="verAtendimento('${a.id}')"><i class="fas fa-eye"></i></button></td></tr>`).join('')}</tbody>
                    </table></div>
                </div></div>`;
        }
    } catch (error) {
        container.innerHTML = `<div class="notificar notificar-danger">Erro ao exibir</div>`;
    }
}

function habilitarBotoesRelatorio() {
    const btnCSV = safeGet('btnExportarCSVSupervisao');
    const btnPDF = safeGet('btnExportarPDFSupervisao');
    if (btnCSV) btnCSV.disabled = false;
    if (btnPDF) btnPDF.disabled = false;
}

function exportarCSV() {
    if (!relatorioData) {
        notificar('⚠️ Nenhum relatório carregado.\n\nClique em BUSCAR primeiro.', 'error');
        return;
    }
    const dados = relatorioData.registros || relatorioData.atendimentos || [];
    if (dados.length === 0) {
        notificar('⚠️ Nenhum registro para exportar.\n\nVerifique os filtros de data.', 'error');
        return;
    }

    const tipo = relatorioData.aluno ? 'aluno' : (relatorioData.turma ? 'turma' : 'geral');
    let titulo = 'Relatório de Ocorrências';
    let subtitulo = '';
    if (tipo === 'geral') { titulo = 'Relatório Geral de Ocorrências'; subtitulo = 'Visão consolidada da Supervisão'; }
    else if (tipo === 'turma') { titulo = 'Relatório de Ocorrências por Turma'; subtitulo = `Turma: ${relatorioData.turma || ''}`; }
    else if (tipo === 'aluno') { titulo = 'Relatório Individual — Supervisão'; subtitulo = `${relatorioData.aluno?.nome || ''} — ${relatorioData.aluno?.turma || ''}`; }

    const colunas = [
        { label: 'Data do Registro', format: (a) => a.dataFormatada || (a.dataEntrada ? new Date(a.dataEntrada).toLocaleString('pt-BR') : '') },
        { label: 'Data de Saída', format: (a) => a.dataSaida ? new Date(a.dataSaida).toLocaleString('pt-BR') : '' },
        { label: 'Aluno', format: (a) => a.alunoNome || relatorioData.aluno?.nome || '' },
        { label: 'Matrícula', format: (a) => a.alunoMatricula || relatorioData.aluno?.matricula || '' },
        { label: 'Turma', format: (a) => a.alunoTurma || relatorioData.aluno?.turma || relatorioData.turma || '' },
        { label: 'Curso', format: (a) => a.alunoCurso || relatorioData.aluno?.curso || '' },
        { label: 'Tipo de Ocorrência', format: (a) => a.tipoTarefaLabel || TIPO_LABELS[a.tipoTarefa] || '' },
        { label: 'Descrição', format: (a) => a.descricao || '' },
        { label: 'Observações', format: (a) => a.observacoes || '' },
        { label: 'Gravidade', format: (a) => (a.gravidade || 'media').toUpperCase() },
        { label: 'Prioridade', format: (a) => (a.prioridade || 'normal').toUpperCase() },
        { label: 'Status', format: (a) => a.status === 'em_andamento' ? 'Em Andamento' : 'Finalizado' },
        { label: 'Resultado', format: (a) => a.resultado || a.saida?.resultado || '' },
        { label: 'Participantes', format: (a) => {
            const parts = a.participantes || a.entrada?.participantes || [];
            if (!Array.isArray(parts) || parts.length === 0) return '';
            return parts.map(p => `${p.usuarioNome} (${p.tipoLabel})`).join(' | ');
        } },
        { label: 'Registrado por', format: (a) => a.registradoPorNome || a.entrada?.registradoPor || '' },
        { label: 'Assinatura Responsável', format: (a) => a.temAssinatura ? 'Sim' : 'Não' }
    ];

    const filtros = [];
    const dI = safeGet('dataInicio')?.value;
    const dF = safeGet('dataFim')?.value;
    if (dI) filtros.push({ label: 'Data inicial', valor: dI });
    if (dF) filtros.push({ label: 'Data final', valor: dF });
    if (relatorioData.turma) filtros.push({ label: 'Turma', valor: relatorioData.turma });
    if (relatorioData.aluno?.nome) filtros.push({ label: 'Aluno', valor: relatorioData.aluno.nome });

    const metricas = {};
    if (tipo === 'geral') {
        metricas['Total de ocorrências'] = relatorioData.totalAtendimentos || 0;
        metricas['Tipos diferentes'] = (relatorioData.porTipo || []).length;
        metricas['Turmas envolvidas'] = (relatorioData.porTurma || []).length;
    } else if (tipo === 'turma') {
        metricas['Total de ocorrências'] = relatorioData.estatisticas?.totalAtendimentos || 0;
        metricas['Alunos envolvidos'] = relatorioData.estatisticas?.totalAlunosAtendidos || (relatorioData.porAluno || []).length;
    } else if (tipo === 'aluno') {
        metricas['Total de ocorrências'] = relatorioData.estatisticas?.totalAtendimentos || 0;
        metricas['Tipos diferentes'] = (relatorioData.estatisticas?.porTipo || []).length;
    }

    const ok = gerarBaixarCSV({
        titulo, subtitulo, setor: 'Supervisão', colunas, registros: dados, filtros, metricas,
        nomeArquivo: `relatorio-supervisao-${tipo}`,
        observacoes: `${dados.length} ocorrência(s) listada(s)`
    });

    if (ok) notificar(`✅ Relatório exportado (${dados.length} registro(s))!`, 'success');
}

function exportarPDF() {
    if (!relatorioData) { notificar('⚠️ Nenhum relatório carregado', 'error'); return; }
    const html = gerarHTMLRelatorioSupervisao(relatorioData);
    if (window.AppInventor) { window.baixarPdfApp(html, 'relatorio_supervisao_' + Date.now() + '.pdf'); return; }
    const win = window.open('', '_blank');
    win.document.write(html);
    win.document.close();
    win.onload = () => setTimeout(() => win.print(), 500);
}

function gerarHTMLRelatorioSupervisao(data) {
    const tipo = data.aluno ? 'aluno' : (data.turma ? 'turma' : 'geral');
    const logoIema = '/uploads/logo-iema.png';
    const carimbo = '/icons/assinatura_supervisao.ico';
    const dataGeracao = new Date().toLocaleString('pt-BR');

    let assinaturaDigital = null;
    const lista = data.atendimentos || data.registros || [];
    const comAssinatura = lista.find(a => a.temAssinatura && a.assinaturaBase64);
    if (comAssinatura) assinaturaDigital = comAssinatura.assinaturaBase64;

    let titulo = 'Relatório de Atendimentos - Supervisão';
    let subtitulo = '';
    if (tipo === 'turma') subtitulo = `Turma: ${data.turma || ''}`;
    else if (tipo === 'aluno') { titulo = 'Relatório Individual'; subtitulo = `${data.aluno?.nome || ''} — ${data.aluno?.turma || ''}`; }
    else subtitulo = 'Relatório Geral';

    const statsHTML = `
        <div class="stats">
            <div class="stat"><div class="stat-value">${data.totalAtendimentos || data.estatisticas?.totalAtendimentos || 0}</div><div class="stat-label">Total</div></div>
            <div class="stat"><div class="stat-value">${(data.porTipo || data.estatisticas?.porTipo || []).length}</div><div class="stat-label">Tipos</div></div>
            <div class="stat"><div class="stat-value">${(data.porTurma || data.porAluno || []).length}</div><div class="stat-label">${tipo === 'aluno' ? 'Registros' : 'Turmas'}</div></div>
        </div>`;

    const porTipo = data.porTipo || data.estatisticas?.porTipo || [];
    const porTurma = data.porTurma || [];
    const porAluno = data.porAluno || [];
    const atendimentos = data.atendimentos || data.registros || [];

    let tabelaHTML = '';
    if (tipo === 'geral') {
        tabelaHTML = `
            <div class="section-title">📊 Por Tipo</div>
            <table><thead><tr><th>Tipo</th><th style="width:120px;text-align:center;">Qtd</th></tr></thead>
            <tbody>${porTipo.map(t => `<tr><td>${escapeHTML(t.label || t.tipo || '')}</td><td style="text-align:center;">${t.count || 0}</td></tr>`).join('')}</tbody></table>
            <div class="section-title">🏫 Por Turma</div>
            <table><thead><tr><th>Turma</th><th style="width:100px;text-align:center;">Total</th><th style="width:100px;text-align:center;">Alunos</th></tr></thead>
            <tbody>${porTurma.map(t => `<tr><td>${escapeHTML(t.turma || '')}</td><td style="text-align:center;">${t.total || 0}</td><td style="text-align:center;">${t.totalAlunos || 0}</td></tr>`).join('')}</tbody></table>
            <div class="section-title">📋 Últimos</div>
            <table><thead><tr><th>Data</th><th>Aluno</th><th>Turma</th><th>Tipo</th><th>Status</th></tr></thead>
            <tbody>${atendimentos.slice(0, 30).map(a => `<tr><td>${a.dataEntrada ? new Date(a.dataEntrada).toLocaleDateString('pt-BR') : (a.dataFormatada || '-')}</td><td>${escapeHTML(a.alunoNome || '')}</td><td>${escapeHTML(a.alunoTurma || '')}</td><td>${escapeHTML(a.tipoTarefaLabel || '')}</td><td>${a.status === 'finalizado' ? '✅ Finalizado' : '⏳ Em Andamento'}</td></tr>`).join('')}</tbody></table>`;
    } else if (tipo === 'turma') {
        tabelaHTML = `
            <div class="section-title">📊 Por Tipo</div>
            <table><thead><tr><th>Tipo</th><th style="width:120px;text-align:center;">Qtd</th></tr></thead>
            <tbody>${porTipo.map(t => `<tr><td>${escapeHTML(t.label || t.tipo || '')}</td><td style="text-align:center;">${t.count || 0}</td></tr>`).join('')}</tbody></table>
            <div class="section-title">👥 Por Aluno</div>
            <table><thead><tr><th>Aluno</th><th style="width:100px;text-align:center;">Total</th></tr></thead>
            <tbody>${porAluno.map(a => `<tr><td>${escapeHTML(a.alunoNome || '')}</td><td style="text-align:center;">${a.total || 0}</td></tr>`).join('')}</tbody></table>`;
    } else if (tipo === 'aluno') {
        tabelaHTML = `
            <div class="section-title">📋 Histórico</div>
            <table><thead><tr><th>Data</th><th>Tipo</th><th>Descrição</th><th>Status</th></tr></thead>
            <tbody>${atendimentos.map(a => `<tr><td>${a.dataEntrada ? new Date(a.dataEntrada).toLocaleDateString('pt-BR') : '-'}</td><td>${escapeHTML(a.tipoTarefaLabel || '')}</td><td>${escapeHTML((a.descricao || '').substring(0, 80))}</td><td>${a.status === 'finalizado' ? 'Finalizado' : 'Em andamento'}</td></tr>`).join('')}</tbody></table>`;
    }

    return `<!DOCTYPE html>
    <html lang="pt-BR"><head><meta charset="UTF-8"><title>${titulo}</title>
    <style>
        @page { size: A4 portrait; margin: 8mm; }
        * { box-sizing: border-box; margin: 0; padding: 0; }
        body { font-family: 'Times New Roman', Times, serif; font-size: 9.5pt; line-height: 1.25; color: #000; }
        .header { text-align: center; border-bottom: 1.5px double #000; padding-bottom: 4px; margin-bottom: 6px; }
        .header img { max-width: 100%; max-height: 14mm; object-fit: contain; display: block; margin: 0 auto 2px; }
        .header h1 { font-size: 10pt; text-transform: uppercase; font-weight: bold; margin: 2px 0 0; }
        .header p { font-size: 8pt; margin: 1px 0 0; }
        .titulo { text-align: center; font-size: 11pt; font-weight: bold; background: #e0f2fe; padding: 4px 8px; border: 1.5px solid #000; margin: 6px 0 3px; text-transform: uppercase; }
        .subtitulo { text-align: center; font-size: 9pt; margin: 0 0 6px; font-style: italic; }
        .stats { display: flex; gap: 8px; margin: 6px 0 8px; padding: 6px 8px; background: #f0f9ff; border-radius: 5px; border: 1px solid #bae6fd; }
        .stat { text-align: center; flex: 1; border-right: 1px solid #bae6fd; }
        .stat:last-child { border-right: none; }
        .stat-value { font-size: 13pt; font-weight: bold; color: #0284c7; line-height: 1; }
        .stat-label { font-size: 7.5pt; color: #666; margin-top: 2px; }
        .section-title { font-size: 9pt; font-weight: bold; background: #e8e8e8; padding: 2px 6px; border-left: 3px solid #0ea5e9; margin: 6px 0 3px; }
        table { width: 100%; border-collapse: collapse; font-size: 8.5pt; margin-bottom: 6px; }
        th { background: #0ea5e9; color: white; padding: 4px 5px; text-align: left; border: 1px solid #0284c7; }
        td { padding: 3px 5px; border: 1px solid #ddd; vertical-align: top; }
        tr:nth-child(even) { background: #f9fafb; }
        .assinaturas { display: flex; justify-content: center; margin-top: 25px; gap: 30px; }
        .assinatura { flex: 0 0 60%; text-align: center; }
        .assinatura-container-relatorio { position: relative; min-height: 18mm; display: flex; align-items: flex-end; justify-content: center; }
        .assinatura-container-relatorio::after { content: ''; position: absolute; bottom: 0; left: 0; right: 0; border-bottom: 1px solid #000; }
        .assinatura-img { max-height: 14mm; max-width: 100%; object-fit: contain; position: relative; z-index: 2; margin-bottom: 1mm; }
        .carimbo-overlay { position: absolute; bottom: 1mm; left: 50%; transform: translateX(-50%); max-height: 15mm; max-width: 55mm; object-fit: contain; opacity: 0.95; z-index: 1; }
        .assinatura-linha { padding-top: 3px; font-size: 8pt; margin-top: 2px; }
        .footer { text-align: center; margin-top: 8px; padding-top: 3px; border-top: 1px solid #ccc; font-size: 6.5pt; color: #666; }
        .registro-info { font-size: 7.5pt; color: #666; margin-top: 6px; text-align: center; }
        .btn-print { display: block; margin: 10px auto; padding: 8px 20px; background: #0ea5e9; color: white; border: none; border-radius: 6px; font-weight: bold; cursor: pointer; }
        @media print { .no-print { display: none !important; } }
    </style></head><body>
        <button class="btn-print no-print" onclick="window.print()">🖨️ Imprimir</button>
        <div class="header"><img src="${logoIema}" alt="IEMA" onerror="this.style.display='none'"><h1>IEMA Pleno: São Luís - Centro</h1><p>Sistema de Atendimentos — Supervisão</p></div>
        <div class="titulo">🛡️ ${titulo}</div>
        ${subtitulo ? `<div class="subtitulo">${escapeHTML(subtitulo)}</div>` : ''}
        ${statsHTML}${tabelaHTML}
        <div class="assinaturas"><div class="assinatura"><div class="assinatura-container-relatorio">
            ${assinaturaDigital ? `<img class="assinatura-img" src="${assinaturaDigital}" alt="Assinatura">` : ''}
            <img class="carimbo-overlay" src="${carimbo}" alt="Carimbo" onerror="this.style.display='none'">
        </div><div class="assinatura-linha">Assinatura do Responsável / Supervisão</div></div></div>
        <div class="registro-info">Relatório gerado em <strong>${dataGeracao}</strong></div>
        <div class="footer"><p>EducaPleno — Supervisão</p></div>
    </body></html>`;
}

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

    carregarRelatorio = travar('carregarRelatorio', carregarRelatorio, { campos: true, espera: 1500, desativa: '[onclick*="exportarCSV("], [onclick*="exportarPDF("]' });
    exportarCSV = travar('exportarCSV', exportarCSV, { espera: 1500 });
    exportarPDF = travar('exportarPDF', exportarPDF, { espera: 3000 });
})();

window.toggleRelatorioFiltros = toggleRelatorioFiltros;

window.carregarRelatorio = carregarRelatorio;

window.exportarCSV = exportarCSV;

window.exportarPDF = exportarPDF;

window.selecionarAlunoAutocomplete = selecionarAlunoAutocomplete;

window.habilitarBotoesRelatorio = habilitarBotoesRelatorio;