// frontend/js/psicologia/relatorios.js
// Funções globais extraídas de psicologia.js (continuam acessíveis pelo onclick do HTML).

// ============================================
// RELATÓRIOS
// ============================================
async function carregarTurmasParaRelatorio() {
    try {
        const response = await fetch('/api/psicologia/turmas', { headers: { 'Authorization': `Bearer ${token}` } });
        if (!response.ok) return;
        const data = await response.json();
        const select = safeGet('filtroTurma');
        if (!select) return;
        if (data.success && Array.isArray(data.turmas)) {
            const valorAtual = select.value;
            select.innerHTML = '<option value="">Selecione...</option>';
            data.turmas.forEach(t => { const option = document.createElement('option'); option.value = t; option.textContent = t; select.appendChild(option); });
            if (valorAtual && data.turmas.includes(valorAtual)) select.value = valorAtual;
        }
    } catch (error) {}
}

function toggleRelatorioFiltros() {
    const tipo = safeGet('tipoRelatorio')?.value;
    const filtroTurmaDiv = safeGet('filtroTurmaDiv');
    const filtroAlunoDiv = safeGet('filtroAlunoDiv');
    if (filtroTurmaDiv) filtroTurmaDiv.style.display = tipo === 'turma' ? 'block' : 'none';
    if (filtroAlunoDiv) filtroAlunoDiv.style.display = tipo === 'aluno' ? 'block' : 'none';
    const btnCSV = safeGet('btnExportarCSVPsicologia');
    const btnPDF = safeGet('btnExportarPDFPsicologia');
    if (btnCSV) btnCSV.disabled = true;
    if (btnPDF) btnPDF.disabled = true;
    relatorioData = null;
    if (tipo === 'turma') { const selectTurma = safeGet('filtroTurma'); if (selectTurma && selectTurma.options.length <= 1) carregarTurmasParaRelatorio(); }
    if (tipo === 'aluno') { inicializarAutocompleteAluno(); setTimeout(() => safeGet('buscaAlunoRelatorio')?.focus(), 100); if (!__alunosCarregados) carregarAlunosParaRelatorio(); }
}

function inicializarAutocompleteAluno() {
    const input = safeGet('buscaAlunoRelatorio');
    const listEl = safeGet('autocompleteAlunoList');
    const hiddenInput = safeGet('filtroAluno');
    if (!input || !listEl || !hiddenInput) return;
    if (input.dataset.autocompleteInit === 'true') return;
    input.dataset.autocompleteInit = 'true';
    input.addEventListener('input', (e) => { const termo = e.target.value.trim(); hiddenInput.value = ''; const infoEl = safeGet('alunoSelecionadoInfo'); if (infoEl) infoEl.textContent = ''; if (termo.length < 1) { listEl.style.display = 'none'; return; } filtrarAlunosAutocomplete(termo); });
    input.addEventListener('focus', () => { const termo = input.value.trim(); if (termo.length >= 1) filtrarAlunosAutocomplete(termo); });
    input.addEventListener('keydown', (e) => { if (listEl.style.display === 'none') return; if (e.key === 'ArrowDown') { e.preventDefault(); __indiceSelecionado = Math.min(__indiceSelecionado + 1, __alunosFiltrados.length - 1); destacarItemAutocomplete(); } else if (e.key === 'ArrowUp') { e.preventDefault(); __indiceSelecionado = Math.max(__indiceSelecionado - 1, -1); destacarItemAutocomplete(); } else if (e.key === 'Enter') { e.preventDefault(); if (__indiceSelecionado >= 0 && __alunosFiltrados[__indiceSelecionado]) selecionarAlunoAutocomplete(__alunosFiltrados[__indiceSelecionado]); } else if (e.key === 'Escape') listEl.style.display = 'none'; });
    document.addEventListener('click', (e) => { const listEl = safeGet('autocompleteAlunoList'); const input = safeGet('buscaAlunoRelatorio'); if (!listEl || !input) return; if (listEl.style.display === 'none') return; if (listEl.contains(e.target) || input.contains(e.target)) return; listEl.style.display = 'none'; });
}

async function carregarAlunosParaRelatorio() {
    if (__alunosCarregados && __alunosParaRelatorio.length > 0) return;
    const inputBusca = safeGet('buscaAlunoRelatorio');
    if (inputBusca) { inputBusca.placeholder = 'Carregando alunos...'; inputBusca.disabled = true; }
    try {
        const turmasRes = await fetch('/api/psicologia/turmas', { headers: { 'Authorization': `Bearer ${token}` } });
        const turmasData = await turmasRes.json();
        if (!turmasData.success || !Array.isArray(turmasData.turmas)) return;
        const todosAlunos = [];
        for (const turma of turmasData.turmas) {
            try { const res = await fetch(`/api/psicologia/alunos-por-turma?turma=${encodeURIComponent(turma)}`, { headers: { 'Authorization': `Bearer ${token}` } }); const data = await res.json(); if (data.success && Array.isArray(data.alunos)) data.alunos.forEach(aluno => todosAlunos.push({ id: aluno.id, nome: aluno.nome, matricula: aluno.matricula || '', turma: aluno.turma || turma, curso: aluno.curso || '' })); } catch (e) {}
        }
        todosAlunos.sort((a, b) => (a.nome || '').localeCompare(b.nome || ''));
        __alunosParaRelatorio = todosAlunos;
        __alunosCarregados = true;
        if (inputBusca) { inputBusca.placeholder = 'Digite o nome do aluno...'; inputBusca.disabled = false; }
    } catch (error) { if (inputBusca) { inputBusca.placeholder = 'Erro ao carregar alunos'; inputBusca.disabled = false; } }
}

function filtrarAlunosAutocomplete(termo) {
    const listEl = safeGet('autocompleteAlunoList');
    if (!listEl) return;
    if (!__alunosCarregados) { listEl.innerHTML = `<div class="autocomplete-aluno-loading">Carregando...</div>`; listEl.style.display = 'block'; carregarAlunosParaRelatorio().then(() => { if (__alunosCarregados) filtrarAlunosAutocomplete(termo); }); return; }
    const termoLower = termo.toLowerCase();
    __alunosFiltrados = __alunosParaRelatorio.filter(a => (a.nome || '').toLowerCase().includes(termoLower) || (a.matricula || '').toLowerCase().includes(termoLower)).slice(0, 10);
    __indiceSelecionado = -1;
    if (__alunosFiltrados.length === 0) { listEl.innerHTML = `<div class="autocomplete-aluno-empty">Nenhum aluno encontrado</div>`; listEl.style.display = 'block'; return; }
    listEl.innerHTML = __alunosFiltrados.map((aluno, index) => { const nomeDestacado = destacarTermo(aluno.nome, termo); const matricula = aluno.matricula ? `<span class="aluno-matricula">${escapeHTML(aluno.matricula)}</span>` : ''; return `<div class="autocomplete-aluno-item" data-index="${index}"><div class="aluno-nome">${nomeDestacado}</div><div class="aluno-info"><span class="aluno-turma">${escapeHTML(aluno.turma || 'Sem turma')}</span>${matricula}</div></div>`; }).join('');
    listEl.querySelectorAll('.autocomplete-aluno-item').forEach(item => { item.addEventListener('click', (e) => { e.preventDefault(); e.stopPropagation(); const index = parseInt(item.getAttribute('data-index')); if (__alunosFiltrados[index]) selecionarAlunoAutocomplete(__alunosFiltrados[index]); }); item.addEventListener('mouseenter', () => { __indiceSelecionado = parseInt(item.getAttribute('data-index')); destacarItemAutocomplete(); }); });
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
    listEl.querySelectorAll('.autocomplete-aluno-item').forEach((item, i) => { if (i === __indiceSelecionado) { item.classList.add('selected'); item.scrollIntoView({ block: 'nearest' }); } else item.classList.remove('selected'); });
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
    if (infoEl) { const mat = aluno.matricula ? ` • ${aluno.matricula}` : ''; infoEl.innerHTML = `✅ <strong>${escapeHTML(aluno.nome)}</strong>${mat} — Turma ${escapeHTML(aluno.turma || '-')}`; infoEl.style.color = '#0d9488'; }
}

async function carregarRelatorio() {
    const tipo = safeGet('tipoRelatorio')?.value;
    const dataInicio = safeGet('dataInicio')?.value || '';
    const dataFim = safeGet('dataFim')?.value || '';
    let url = '';
    try {
        if (tipo === 'geral') { url = `/api/psicologia/relatorio/geral?`; if (dataInicio) url += `dataInicio=${dataInicio}&`; if (dataFim) url += `dataFim=${dataFim}&`; }
        else if (tipo === 'turma') { const turma = safeGet('filtroTurma')?.value; if (!turma) { mostrarToastConcluido('Selecione uma turma', 'error'); return; } url = `/api/psicologia/relatorio/turma/${encodeURIComponent(turma)}?`; if (dataInicio) url += `dataInicio=${dataInicio}&`; if (dataFim) url += `dataFim=${dataFim}&`; }
        else if (tipo === 'aluno') { const alunoId = safeGet('filtroAluno')?.value; if (!alunoId) { mostrarToastConcluido('Selecione um aluno na lista', 'error'); return; } url = `/api/psicologia/relatorio/aluno/${alunoId}?`; if (dataInicio) url += `dataInicio=${dataInicio}&`; if (dataFim) url += `dataFim=${dataFim}&`; }
        const response = await fetch(url, { headers: { 'Authorization': `Bearer ${token}` } });
        const data = await response.json();
        if (data.success) { relatorioData = data; exibirRelatorio(data, tipo); habilitarBotoesRelatorio(); }
        else mostrarToastConcluido('Erro: ' + (data.error || ''));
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
            container.innerHTML = `<div class="card"><div class="card-body"><h5><i class="fas fa-chart-bar"></i> Relatório Geral</h5><p>Total: <strong>${data.totalAtendimentos || 0}</strong></p><h6 class="mt-4">Por Tipo</h6><div class="row">${porTipo.map(t => `<div class="col-md-4 mb-2"><div class="p-2" style="background:#ccfbf1;border-radius:8px;"><strong>${escapeHTML(t.label || '')}</strong>: ${t.count || 0}</div></div>`).join('')}</div><h6 class="mt-4">Por Turma</h6><div class="table-responsive"><table class="table table-sm"><thead><tr><th>Turma</th><th>Total</th><th>Alunos</th></tr></thead><tbody>${porTurma.map(t => `<tr><td>${escapeHTML(t.turma || '-')}</td><td>${t.total || 0}</td><td>${t.totalAlunos || 0}</td></tr>`).join('')}</tbody></table></div><h6 class="mt-4">Últimos</h6><div class="table-responsive"><table class="table table-sm"><thead><tr><th>Aluno</th><th>Tipo</th><th>Data</th><th>Status</th></tr></thead><tbody>${atendimentos.slice(0, 20).map(a => `<tr><td>${escapeHTML(a.alunoNome || '')}</td><td>${escapeHTML(a.tipoTarefaLabel || '')}</td><td>${a.dataEntrada ? new Date(a.dataEntrada).toLocaleString('pt-BR') : '-'}</td><td>${a.status === 'em_andamento' ? 'Em andamento' : 'Finalizado'}</td></tr>`).join('')}</tbody></table></div></div></div>`;
        } else if (tipo === 'turma') {
            const porTipo = Array.isArray(data.estatisticas?.porTipo) ? data.estatisticas.porTipo : [];
            const porAluno = Array.isArray(data.porAluno) ? data.porAluno : [];
            container.innerHTML = `<div class="card"><div class="card-body"><h5>Turma: ${escapeHTML(data.turma || '')}</h5><p>Total: <strong>${data.estatisticas?.totalAtendimentos || 0}</strong></p><h6 class="mt-4">Por Tipo</h6><div class="row">${porTipo.map(t => `<div class="col-md-4 mb-2"><div class="p-2" style="background:#ccfbf1;border-radius:8px;"><strong>${escapeHTML(t.label || '')}</strong>: ${t.count || 0}</div></div>`).join('')}</div><h6 class="mt-4">Por Aluno</h6><div class="table-responsive"><table class="table table-sm"><thead><tr><th>Aluno</th><th>Total</th><th>Tipos</th></tr></thead><tbody>${porAluno.map(a => `<tr><td>${escapeHTML(a.alunoNome || '')}</td><td><span class="badge bg-primary">${a.total || 0}</span></td><td>${Object.entries(a.tipos || {}).map(([t, c]) => `${escapeHTML(TIPO_LABELS[t] || t)}: ${c}`).join(', ')}</td></tr>`).join('')}</tbody></table></div></div></div>`;
        } else if (tipo === 'aluno') {
            const porTipo = Array.isArray(data.estatisticas?.porTipo) ? data.estatisticas.porTipo : [];
            const porGravidade = data.estatisticas?.porGravidade || {};
            const atendimentos = Array.isArray(data.atendimentos) ? data.atendimentos : [];
            container.innerHTML = `<div class="card"><div class="card-body"><h5>Relatório: ${escapeHTML(data.aluno?.nome || '')}</h5><p>Matrícula: ${escapeHTML(data.aluno?.matricula || 'N/A')} | Turma: ${escapeHTML(data.aluno?.turma || 'N/A')}</p><p>Total: <strong>${data.estatisticas?.totalAtendimentos || 0}</strong></p><div class="row mt-3"><div class="col-md-6"><h6>Por Tipo</h6>${porTipo.map(t => `<div class="d-flex justify-content-between mb-1"><span>${escapeHTML(t.label || '')}</span><span class="badge bg-primary">${t.count || 0}</span></div>`).join('')}</div><div class="col-md-6"><h6>Por Gravidade</h6>${Object.entries(porGravidade).map(([g, c]) => `<div class="d-flex justify-content-between mb-1"><span>${escapeHTML(g)}</span><span class="badge bg-secondary">${c}</span></div>`).join('')}</div></div><h6 class="mt-4">Histórico</h6><div class="table-responsive"><table class="table table-sm"><thead><tr><th>Data</th><th>Tipo</th><th>Descrição</th><th>Status</th><th></th></tr></thead><tbody>${atendimentos.map(a => `<tr><td>${a.dataEntrada ? new Date(a.dataEntrada).toLocaleString('pt-BR') : '-'}</td><td>${escapeHTML(a.tipoTarefaLabel || '')}</td><td>${escapeHTML((a.descricao || '').substring(0, 80))}</td><td>${a.status === 'em_andamento' ? 'Em andamento' : escapeHTML(a.resultado || 'Finalizado')}</td><td><button class="btn btn-sm btn-info" onclick="verAtendimento('${a.id}')"><i class="fas fa-eye"></i></button></td></tr>`).join('')}</tbody></table></div></div></div>`;
        }
    } catch (error) { container.innerHTML = `<div class="notificar notificar-danger">Erro ao exibir</div>`; }
}

function habilitarBotoesRelatorio() {
    const btnCSV = safeGet('btnExportarCSVPsicologia');
    const btnPDF = safeGet('btnExportarPDFPsicologia');
    if (btnCSV) btnCSV.disabled = false;
    if (btnPDF) btnPDF.disabled = false;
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

    carregarRelatorio = travar('carregarRelatorio', carregarRelatorio, { esperaMinima: 1500, exportar: ['btnExportarCSVPsicologia', 'btnExportarPDFPsicologia'], temDados: () => !!relatorioData });
    carregarTurmasParaRelatorio = travar('carregarTurmasParaRelatorio', carregarTurmasParaRelatorio);
    carregarAlunosParaRelatorio = travar('carregarAlunosParaRelatorio', carregarAlunosParaRelatorio);
})();