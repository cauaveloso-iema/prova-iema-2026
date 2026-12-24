// frontend/js/gestao-geral/atrasos-relatorios.js (extraído de gestao-geral.js)

async function carregarTurmasParaRelatorio() {
    try {
        const response = await fetch('/api/gestao-geral/atraso/turmas', {
            headers: { 'Authorization': `Bearer ${token}` }
        });
        const data = await response.json();
        const select = safeGet('filtroTurma');
        if (!select) return;
        if (data.success && Array.isArray(data.turmas)) {
            select.innerHTML = '<option value="">Selecione...</option>';
            data.turmas.forEach(t => {
                select.innerHTML += `<option value="${escapeHTML(t)}">${escapeHTML(t)}</option>`;
            });
        }
    } catch (error) { console.error('Erro:', error); }
}

function toggleRelatorioFiltros() {
    const tipo = safeGet('tipoRelatorio')?.value;
    safeGet('filtroTurmaDiv').style.display = tipo === 'turma' ? 'block' : 'none';
    safeGet('filtroAlunoDiv').style.display = tipo === 'aluno' ? 'block' : 'none';
    
    const btnCSV = safeGet('btnExportarCSVAtrasos');
    const btnPDF = safeGet('btnExportarPDFAtrasos');
    if (btnCSV) btnCSV.disabled = true;
    if (btnPDF) btnPDF.disabled = true;
    relatorioData = null;
    
    if (tipo === 'turma') {
        const selectTurma = safeGet('filtroTurma');
        if (selectTurma && selectTurma.options.length <= 1) carregarTurmasParaRelatorio();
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
    const hiddenInput = safeGet('filtroAluno');
    if (!input || !listEl || !hiddenInput) return;
    if (input.dataset.autocompleteInit === 'true') return;
    input.dataset.autocompleteInit = 'true';
    
    input.addEventListener('input', (e) => {
        const termo = e.target.value.trim();
        hiddenInput.value = '';
        const infoEl = safeGet('alunoSelecionadoInfo');
        if (infoEl) infoEl.textContent = '';
        if (termo.length < 1) { listEl.style.display = 'none'; return; }
        filtrarAlunosAutocomplete(termo);
    });
    input.addEventListener('focus', () => {
        const termo = input.value.trim();
        if (termo.length >= 1) filtrarAlunosAutocomplete(termo);
    });
    input.addEventListener('keydown', (e) => {
        if (listEl.style.display === 'none') return;
        if (e.key === 'ArrowDown') { e.preventDefault(); __indiceSelecionado = Math.min(__indiceSelecionado + 1, __alunosFiltrados.length - 1); destacarItemAutocomplete(); }
        else if (e.key === 'ArrowUp') { e.preventDefault(); __indiceSelecionado = Math.max(__indiceSelecionado - 1, -1); destacarItemAutocomplete(); }
        else if (e.key === 'Enter') { e.preventDefault(); if (__indiceSelecionado >= 0 && __alunosFiltrados[__indiceSelecionado]) selecionarAlunoAutocomplete(__alunosFiltrados[__indiceSelecionado]); }
        else if (e.key === 'Escape') listEl.style.display = 'none';
    });
    document.addEventListener('click', (e) => {
        if (!input.contains(e.target) && !listEl.contains(e.target)) listEl.style.display = 'none';
    });
}

async function carregarAlunosParaRelatorio() {
    if (__alunosCarregados && __alunosParaRelatorio.length > 0) return;
    const inputBusca = safeGet('buscaAlunoRelatorio');
    if (inputBusca) { inputBusca.placeholder = 'Carregando...'; inputBusca.disabled = true; }
    
    try {
        const turmasRes = await fetch('/api/gestao-geral/atraso/turmas', { headers: { 'Authorization': `Bearer ${token}` } });
        const turmasData = await turmasRes.json();
        if (!turmasData.success) return;
        
        const todosAlunos = [];
        for (const turma of turmasData.turmas) {
            try {
                const res = await fetch(`/api/gestao-geral/atraso/alunos-por-turma?turma=${encodeURIComponent(turma)}`, { headers: { 'Authorization': `Bearer ${token}` } });
                const data = await res.json();
                if (data.success && data.alunos) {
                    data.alunos.forEach(a => todosAlunos.push({
                        id: a.id, nome: a.nome, matricula: a.matricula || '',
                        turma: a.turma || turma, curso: a.curso || ''
                    }));
                }
            } catch (e) { console.warn(e); }
        }
        todosAlunos.sort((a, b) => (a.nome || '').localeCompare(b.nome || ''));
        __alunosParaRelatorio = todosAlunos;
        __alunosCarregados = true;
        if (inputBusca) { inputBusca.placeholder = 'Digite o nome do aluno...'; inputBusca.disabled = false; }
    } catch (error) { console.error('Erro:', error); }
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
    const termoLower = termo.toLowerCase();
    __alunosFiltrados = __alunosParaRelatorio.filter(a => 
        (a.nome || '').toLowerCase().includes(termoLower) || (a.matricula || '').toLowerCase().includes(termoLower)
    ).slice(0, 10);
    __indiceSelecionado = -1;
    if (__alunosFiltrados.length === 0) {
        listEl.innerHTML = `<div class="autocomplete-aluno-empty">Nenhum aluno encontrado</div>`;
        listEl.style.display = 'block';
        return;
    }
    listEl.innerHTML = __alunosFiltrados.map((aluno, index) => {
        const nomeDestacado = destacarTermo(aluno.nome, termo);
        const matricula = aluno.matricula ? `<span class="aluno-matricula">${escapeHTML(aluno.matricula)}</span>` : '';
        return `
            <div class="autocomplete-aluno-item" data-index="${index}">
                <div class="aluno-nome">${nomeDestacado}</div>
                <div class="aluno-info">
                    <span class="aluno-turma">${escapeHTML(aluno.turma || 'Sem turma')}</span>
                    ${matricula}
                </div>
            </div>`;
    }).join('');
    listEl.querySelectorAll('.autocomplete-aluno-item').forEach(item => {
        item.addEventListener('click', (e) => {
            e.preventDefault(); e.stopPropagation();
            const index = parseInt(item.getAttribute('data-index'));
            if (__alunosFiltrados[index]) selecionarAlunoAutocomplete(__alunosFiltrados[index]);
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
    const regex = new RegExp(`(${escapeRegex(termo)})`, 'gi');
    return escapeHTML(texto).replace(regex, '<mark>$1</mark>');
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
    const hiddenInput = safeGet('filtroAluno');
    const listEl = safeGet('autocompleteAlunoList');
    const infoEl = safeGet('alunoSelecionadoInfo');
    if (input) input.value = aluno.nome;
    if (hiddenInput) hiddenInput.value = aluno.id;
    if (listEl) listEl.style.display = 'none';
    if (infoEl) {
        const mat = aluno.matricula ? ` • ${aluno.matricula}` : '';
        infoEl.innerHTML = `✅ <strong>${escapeHTML(aluno.nome)}</strong>${mat} — Turma ${escapeHTML(aluno.turma || '-')}`;
        infoEl.style.color = '#1e3c72';
    }
}

async function carregarRelatorio() {
    const tipo = safeGet('tipoRelatorio')?.value;
    const dataInicio = safeGet('dataInicio')?.value || '';
    const dataFim = safeGet('dataFim')?.value || '';
    let url = '';
    
    if (tipo === 'geral') {
        url = `/api/gestao-geral/atraso/relatorio/geral?`;
        if (dataInicio) url += `dataInicio=${dataInicio}&`;
        if (dataFim) url += `dataFim=${dataFim}&`;
    } else if (tipo === 'turma') {
        const turma = safeGet('filtroTurma')?.value;
        if (!turma) { notificar('Selecione uma turma', 'warning'); return; }
        url = `/api/gestao-geral/atraso/relatorio/turma/${encodeURIComponent(turma)}?`;
        if (dataInicio) url += `dataInicio=${dataInicio}&`;
        if (dataFim) url += `dataFim=${dataFim}&`;
    } else if (tipo === 'aluno') {
        const alunoId = safeGet('filtroAluno')?.value;
        if (!alunoId) { notificar('Selecione um aluno', 'warning'); return; }
        url = `/api/gestao-geral/atraso/relatorio/aluno/${alunoId}?`;
        if (dataInicio) url += `dataInicio=${dataInicio}&`;
        if (dataFim) url += `dataFim=${dataFim}&`;
    }
    
    try {
        const response = await fetch(url, { headers: { 'Authorization': `Bearer ${token}` } });
        const data = await response.json();
        
        if (data.success) {
            relatorioData = data;
            exibirRelatorio(data, tipo);
            
            const btnCSV = safeGet('btnExportarCSVAtrasos');
            const btnPDF = safeGet('btnExportarPDFAtrasos');
            if (btnCSV) btnCSV.disabled = false;
            if (btnPDF) btnPDF.disabled = false;
            
            const total = data.totalAtrasos || data.estatisticas?.totalAtrasos || 0;
            if (total === 0) {
                notificar('⚠️ Nenhum registro encontrado. Verifique as datas e filtros.', 'warning');
            }
        } else {
            notificar('Erro ao carregar relatório: ' + (data.error || ''), 'error');
        }
    } catch (error) {
        console.error('Erro:', error);
        notificar('Erro ao carregar relatório', 'error');
    }
}

function exibirRelatorio(data, tipo) {
    const container = safeGet('resultadoRelatorio');
    if (!container) return;
    
    if (tipo === 'geral') {
        container.innerHTML = `
            <div class="card"><div class="card-body">
                <h5><i class="fas fa-chart-bar"></i> Relatório Geral</h5>
                <p>Total: <strong>${data.totalAtrasos || 0}</strong></p>
                <h6 class="mt-4">Por Motivo</h6>
                <div class="row">${(data.porMotivo || []).map(m => `
                    <div class="col-md-4 mb-2">
                        <div class="p-2" style="background:#dbeafe;border-radius:8px;">
                            <strong>${escapeHTML(m.label)}</strong>: ${m.count}
                        </div>
                    </div>`).join('')}</div>
                <h6 class="mt-4">Por Turma</h6>
                <div class="table-responsive">
                    <table class="table table-sm">
                        <thead><tr><th>Turma</th><th>Total</th><th>Alunos</th></tr></thead>
                        <tbody>${(data.porTurma || []).map(t => `
                            <tr><td>${escapeHTML(t.turma)}</td><td>${t.total}</td><td>${t.totalAlunos}</td></tr>`).join('')}
                        </tbody>
                    </table>
                </div>
            </div></div>`;
    } else if (tipo === 'turma') {
        container.innerHTML = `
            <div class="card"><div class="card-body">
                <h5>Relatório da Turma: ${escapeHTML(data.turma || '')}</h5>
                <p>Total: <strong>${data.estatisticas?.totalAtrasos || 0}</strong></p>
                <h6 class="mt-4">Por Aluno</h6>
                <div class="table-responsive">
                    <table class="table table-sm">
                        <thead><tr><th>Aluno</th><th>Total</th></tr></thead>
                        <tbody>${(data.porAluno || []).map(a => `
                            <tr><td>${escapeHTML(a.alunoNome)}</td><td><span class="badge bg-primary">${a.total}</span></td></tr>`).join('')}
                        </tbody>
                    </table>
                </div>
            </div></div>`;
    } else if (tipo === 'aluno') {
        container.innerHTML = `
            <div class="card"><div class="card-body">
                <h5>Relatório: ${escapeHTML(data.aluno?.nome || '')}</h5>
                <p>Turma: ${escapeHTML(data.aluno?.turma || 'N/A')}</p>
                <p>Total: <strong>${data.estatisticas?.totalAtrasos || 0}</strong></p>
                <h6 class="mt-4">Histórico</h6>
                <div class="table-responsive">
                    <table class="table table-sm">
                        <thead><tr><th>Data</th><th>Motivo</th><th>Descrição</th></tr></thead>
                        <tbody>${(data.atrasos || []).map(a => `
                            <tr>
                                <td>${new Date(a.dataHora).toLocaleString('pt-BR')}</td>
                                <td>${escapeHTML(a.motivoLabel)}</td>
                                <td>${escapeHTML((a.descricao || '').substring(0, 100))}</td>
                            </tr>`).join('')}
                        </tbody>
                    </table>
                </div>
            </div></div>`;
    }
}

function exportarCSV() {
    if (!relatorioData) {
        notificar('⚠️ Nenhum relatório carregado.\n\nClique em BUSCAR primeiro.', 'warning');
        return;
    }

    const registros = relatorioData.atrasos || relatorioData.registros || [];
    if (registros.length === 0) {
        notificar('⚠️ Nenhum registro para exportar.\n\nVerifique os filtros de data.', 'warning');
        return;
    }

    const tipo = relatorioData.aluno ? 'aluno' : (relatorioData.turma ? 'turma' : 'geral');
    let titulo = 'Relatório de Atrasos';
    let subtitulo = '';

    if (tipo === 'turma') {
        titulo = 'Relatório de Atrasos por Turma';
        subtitulo = `Turma: ${relatorioData.turma || ''}`;
    } else if (tipo === 'aluno') {
        titulo = 'Relatório Individual de Atrasos';
        subtitulo = `${relatorioData.aluno?.nome || ''} — ${relatorioData.aluno?.turma || ''}`;
    } else {
        titulo = 'Relatório Geral de Atrasos';
        subtitulo = 'Visão consolidada de todos os registros';
    }

    const filtros = [];
    const dataIni = safeGet('dataInicio')?.value;
    const dataFimEl = safeGet('dataFim')?.value;
    if (dataIni) filtros.push({ label: 'Data inicial', valor: dataIni });
    if (dataFimEl) filtros.push({ label: 'Data final', valor: dataFimEl });
    if (relatorioData.turma) filtros.push({ label: 'Turma', valor: relatorioData.turma });
    if (relatorioData.aluno?.nome) filtros.push({ label: 'Aluno', valor: relatorioData.aluno.nome });

    const colunas = [
        {
            label: 'Data/Hora do Atraso',
            format: (a) => a.dataHora
                ? new Date(a.dataHora).toLocaleString('pt-BR')
                : ''
        },
        {
            label: 'Data de Cadastro',
            format: (a) => a.createdAt
                ? new Date(a.createdAt).toLocaleString('pt-BR')
                : ''
        },
        {
            label: 'Aluno',
            format: (a) => a.alunoNome || relatorioData.aluno?.nome || ''
        },
        {
            label: 'Matrícula',
            format: (a) => a.alunoMatricula || relatorioData.aluno?.matricula || ''
        },
        {
            label: 'Turma',
            format: (a) => a.alunoTurma || relatorioData.aluno?.turma || relatorioData.turma || ''
        },
        {
            label: 'Curso',
            format: (a) => a.alunoCurso || relatorioData.aluno?.curso || ''
        },
        {
            label: 'Motivo',
            format: (a) => a.motivoLabel || a.motivo || ''
        },
        {
            label: 'Descrição',
            format: (a) => a.descricao || ''
        },
        {
            label: 'Observações',
            format: (a) => a.observacoes || ''
        },
        {
            label: 'Registrado por',
            format: (a) => a.registradoPor || ''
        },
        {
            label: 'Assinatura',
            format: (a) => a.temAssinatura
                ? `Sim${a.assinadaPorNome ? ` (${a.assinadaPorNome})` : ''}`
                : 'Não'
        }
    ];

    const ok = gerarBaixarCSV({
        titulo,
        subtitulo,
        setor: 'Gestão Geral',
        colunas,
        registros,
        filtros,
        nomeArquivo: `relatorio-atrasos-${tipo}`,
        observacoes: `${registros.length} atraso(s) listado(s)`
    });

    if (ok) {
        notificar(`✅ Relatório exportado (${registros.length} registro(s))!`, 'success');
    }
}

// ============================================
// 🖨️ EXPORTAR PDF - ATRASOS
// ============================================
function exportarPDFAtrasos() {
    if (!relatorioData) {
        notificar('⚠️ Gere um relatório primeiro', 'warning');
        return;
    }
    const html = gerarHTMLRelatorioAtrasos(relatorioData);
    abrirImpressao(html);
}

function gerarHTMLRelatorioAtrasos(data) {
    const tipo = data.aluno ? 'aluno' : (data.turma ? 'turma' : 'geral');
    const logo = '/uploads/logo-iema.png';
    const carimbo = '/icons/assinatura_gestao.ico';
    const dataGeracao = new Date().toLocaleString('pt-BR');
    
    let assinaturaDigital = null;
    const lista = data.atrasos || data.registros || [];
    const comAssinatura = lista.find(a => a.temAssinatura && a.assinaturaBase64);
    if (comAssinatura) assinaturaDigital = comAssinatura.assinaturaBase64;
    
    let titulo = 'Relatório de Atrasos - Gestão Geral';
    let subtitulo = '';
    if (tipo === 'turma') { subtitulo = `Turma: ${data.turma || ''}`; }
    else if (tipo === 'aluno') {
        titulo = 'Relatório Individual de Atrasos';
        subtitulo = `${data.aluno?.nome || ''} — ${data.aluno?.turma || ''}`;
    } else { subtitulo = 'Relatório Geral'; }
    
    let statsHTML = '';
    if (tipo === 'geral') {
        statsHTML = `
            <div class="stats">
                <div class="stat"><div class="stat-value">${data.totalAtrasos || 0}</div><div class="stat-label">Total de Atrasos</div></div>
                <div class="stat"><div class="stat-value">${(data.porMotivo || []).length}</div><div class="stat-label">Motivos Diferentes</div></div>
                <div class="stat"><div class="stat-value">${(data.porTurma || []).length}</div><div class="stat-label">Turmas com Registro</div></div>
            </div>`;
    } else if (tipo === 'turma') {
        statsHTML = `
            <div class="stats">
                <div class="stat"><div class="stat-value">${data.estatisticas?.totalAtrasos || 0}</div><div class="stat-label">Total de Atrasos</div></div>
                <div class="stat"><div class="stat-value">${(data.porAluno || []).length}</div><div class="stat-label">Alunos com Registro</div></div>
            </div>`;
    } else {
        statsHTML = `
            <div class="stats">
                <div class="stat"><div class="stat-value">${data.estatisticas?.totalAtrasos || 0}</div><div class="stat-label">Total de Atrasos</div></div>
            </div>`;
    }
    
    let tabelaHTML = '';
    if (tipo === 'geral') {
        tabelaHTML = `
            <div class="section-title">📊 Distribuição por Motivo</div>
            <table>
                <thead><tr><th>Motivo</th><th style="width:120px;text-align:center;">Quantidade</th></tr></thead>
                <tbody>${(data.porMotivo || []).map(m => `<tr><td><strong>${escapeHTML(m.label || '')}</strong></td><td style="text-align:center;">${m.count || 0}</td></tr>`).join('') || '<tr><td colspan="2" style="text-align:center;">Nenhum dado</td></tr>'}</tbody>
            </table>
            <div class="section-title">🏫 Distribuição por Turma</div>
            <table>
                <thead><tr><th>Turma</th><th style="width:120px;text-align:center;">Total</th><th style="width:120px;text-align:center;">Alunos</th></tr></thead>
                <tbody>${(data.porTurma || []).map(t => `<tr><td><strong>${escapeHTML(t.turma || '')}</strong></td><td style="text-align:center;">${t.total || 0}</td><td style="text-align:center;">${t.totalAlunos || 0}</td></tr>`).join('') || '<tr><td colspan="3" style="text-align:center;">Nenhum dado</td></tr>'}</tbody>
            </table>`;
    } else if (tipo === 'turma') {
        tabelaHTML = `
            <div class="section-title">👥 Atrasos por Aluno</div>
            <table>
                <thead><tr><th>Aluno</th><th style="width:120px;text-align:center;">Total</th></tr></thead>
                <tbody>${(data.porAluno || []).map(a => `<tr><td><strong>${escapeHTML(a.alunoNome || '')}</strong></td><td style="text-align:center;">${a.total || 0}</td></tr>`).join('') || '<tr><td colspan="2" style="text-align:center;">Nenhum dado</td></tr>'}</tbody>
            </table>`;
    } else {
        tabelaHTML = `
            <div class="section-title">📋 Histórico de Atrasos</div>
            <table>
                <thead><tr><th>Data</th><th>Motivo</th><th>Descrição</th></tr></thead>
                <tbody>${(data.atrasos || []).map(a => `<tr><td>${new Date(a.dataHora).toLocaleDateString('pt-BR')}</td><td>${escapeHTML(a.motivoLabel || '')}</td><td>${escapeHTML((a.descricao || '').substring(0, 80))}</td></tr>`).join('') || '<tr><td colspan="3" style="text-align:center;">Nenhum atraso</td></tr>'}</tbody>
            </table>`;
    }
    
    return montarHTMLRelatorio({ titulo, subtitulo, statsHTML, tabelaHTML, assinaturaDigital, logo, carimbo, dataGeracao, nomeSetor: 'Gestão Geral' });
}

window.toggleRelatorioFiltros = toggleRelatorioFiltros;

window.carregarRelatorio = carregarRelatorio;

window.exportarCSV = exportarCSV;

window.selecionarAlunoAutocomplete = selecionarAlunoAutocomplete;

window.exportarPDFAtrasos = exportarPDFAtrasos;

// ============================================
// BLOQUEIO DOS BOTÕES (evita cliques e requisições repetidas)
// ============================================
(function () {
    const emAndamento = {};

    // chamada repetida não faz nova requisição: recebe a mesma promessa da que está em andamento
    function travar(nome, original, { esperaMinima = 0, chave = () => nome, exportar = () => [], temDados } = {}) {
        return function (...args) {
            const id = chave(...args);
            if (emAndamento[id]) return emAndamento[id];

            const botao = window.event?.target?.closest?.('button');
            const ids = exportar(...args);
            const usarBotao = botao && (ids.includes(botao.id) || (botao.getAttribute('onclick') || '').includes(nome + '('));
            const conteudo = usarBotao ? botao.innerHTML : '';
            if (usarBotao) {
                botao.disabled = true;
                botao.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Aguarde...';
            }

            // durante a busca, CSV e PDF ficam desativados
            const botoesExportar = temDados ? ids.map(i => document.getElementById(i)).filter(Boolean) : [];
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
                    botoesExportar.forEach(b => { b.disabled = !temDados(...args); });
                });
            emAndamento[id] = promessa;
            return promessa;
        };
    }

    const exportar = () => ['btnExportarCSVAtrasos', 'btnExportarPDFAtrasos'];

    window.carregarRelatorio = carregarRelatorio = travar('carregarRelatorio', carregarRelatorio,
        { esperaMinima: 1500, exportar, temDados: () => !!relatorioData });
    window.exportarCSV = exportarCSV = travar('exportarCSV', exportarCSV, { esperaMinima: 1500 });
    window.exportarPDFAtrasos = exportarPDFAtrasos = travar('exportarPDFAtrasos', exportarPDFAtrasos, { esperaMinima: 3000 });
    carregarTurmasParaRelatorio = travar('carregarTurmasParaRelatorio', carregarTurmasParaRelatorio);
    carregarAlunosParaRelatorio = travar('carregarAlunosParaRelatorio', carregarAlunosParaRelatorio);
})();