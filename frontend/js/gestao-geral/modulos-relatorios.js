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

// frontend/js/gestao-geral/modulos-relatorios.js (extraído de gestao-geral.js)

// ============================================
// RELATÓRIOS DOS MÓDULOS
// ============================================
function toggleRelatorioFiltrosModulo(modulo) {
    const P = getPrefixo(modulo);
    const tipo = safeGet(`${P}TipoRelatorio`)?.value;
    if (!tipo) return;

    const divTurma = safeGet(`${P}FiltroTurmaDiv`);
    const divAluno = safeGet(`${P}FiltroAlunoDiv`);

    if (divTurma) divTurma.style.display = tipo === 'turma' ? 'block' : 'none';
    if (divAluno) divAluno.style.display = tipo === 'aluno' ? 'block' : 'none';

    const btnCSV = safeGet(`btnExportarCSV${P}`);
    const btnPDF = safeGet(`btnExportarPDF${P}`);
    if (btnCSV) btnCSV.disabled = true;
    if (btnPDF) btnPDF.disabled = true;
    relatoriosModulo[modulo] = null;

    if (tipo === 'turma') {
        const sel = safeGet(`${P}FiltroTurma`);
        if (sel && sel.options.length <= 1) carregarTurmasFiltroModulo(modulo);
    }
    if (tipo === 'aluno') {
        inicializarAutocompleteAlunoModulo(modulo);
        setTimeout(() => safeGet(`${P}BuscaAlunoRelatorio`)?.focus(), 100);
        if (!autocompleteModuloState[modulo].carregado) {
            carregarAlunosParaRelatorioModulo(modulo);
        }
    }
}

async function carregarTurmasFiltroModulo(modulo) {
    const P = getPrefixo(modulo);
    const select = safeGet(`${P}FiltroTurma`);
    if (!select || select.options.length > 1) return;

    try {
        const r = await fetch('/api/gestao-geral/autorizacao/turmas', {
            headers: { 'Authorization': `Bearer ${token}` }
        });
        const d = await r.json();
        if (d.success) {
            select.innerHTML = '<option value="">Selecione...</option>';
            d.turmas.forEach(t => {
                select.innerHTML += `<option value="${escapeHTML(t)}">${escapeHTML(t)}</option>`;
            });
        }
    } catch (e) { console.warn(e); }
}

function inicializarAutocompleteAlunoModulo(modulo) {
    const P = getPrefixo(modulo);
    const input = safeGet(`${P}BuscaAlunoRelatorio`);
    const listEl = safeGet(`${P}AutocompleteAlunoList`);
    const hiddenInput = safeGet(`${P}FiltroAluno`);

    if (!input || !listEl || !hiddenInput) return;

    if (input.dataset.autocompleteInit === 'true') {
        if (!autocompleteModuloState[modulo].carregado) {
            carregarAlunosParaRelatorioModulo(modulo);
        }
        return;
    }
    input.dataset.autocompleteInit = 'true';

    input.addEventListener('input', (e) => {
        const termo = e.target.value.trim();
        hiddenInput.value = '';
        const infoEl = safeGet(`${P}AlunoSelecionadoInfo`);
        if (infoEl) infoEl.textContent = '';
        if (termo.length < 1) { listEl.style.display = 'none'; return; }
        filtrarAlunosAutocompleteModulo(modulo, termo);
    });

    input.addEventListener('focus', () => {
        const termo = input.value.trim();
        if (termo.length >= 1) {
            filtrarAlunosAutocompleteModulo(modulo, termo);
        } else if (!autocompleteModuloState[modulo].carregado) {
            carregarAlunosParaRelatorioModulo(modulo);
        }
    });

    input.addEventListener('keydown', (e) => {
        const state = autocompleteModuloState[modulo];
        if (listEl.style.display === 'none') return;
        if (e.key === 'ArrowDown') {
            e.preventDefault();
            state.indice = Math.min(state.indice + 1, state.filtrados.length - 1);
            destacarItemAutocompleteModulo(modulo);
        } else if (e.key === 'ArrowUp') {
            e.preventDefault();
            state.indice = Math.max(state.indice - 1, -1);
            destacarItemAutocompleteModulo(modulo);
        } else if (e.key === 'Enter') {
            e.preventDefault();
            if (state.indice >= 0 && state.filtrados[state.indice]) {
                selecionarAlunoAutocompleteModulo(modulo, state.filtrados[state.indice]);
            }
        } else if (e.key === 'Escape') {
            listEl.style.display = 'none';
        }
    });

    document.addEventListener('click', (e) => {
        if (!input.contains(e.target) && !listEl.contains(e.target)) {
            listEl.style.display = 'none';
        }
    });

    if (!autocompleteModuloState[modulo].carregado) {
        carregarAlunosParaRelatorioModulo(modulo);
    }
}

async function carregarAlunosParaRelatorioModulo(modulo) {
    const state = autocompleteModuloState[modulo];
    if (state.carregado && state.alunos.length > 0) return;
    if (state.carregando) return;

    state.carregando = true;

    const P = getPrefixo(modulo);
    const inputBusca = safeGet(`${P}BuscaAlunoRelatorio`);
    if (inputBusca && !inputBusca.dataset.carregado) {
        inputBusca.placeholder = 'Carregando alunos...';
    }

    try {
        const turmasRes = await fetch('/api/gestao-geral/autorizacao/turmas', {
            headers: { 'Authorization': `Bearer ${token}` }
        });
        const turmasData = await turmasRes.json();
        if (!turmasData.success) {
            state.carregando = false;
            return;
        }

        const todosAlunos = [];
        for (const turma of turmasData.turmas) {
            try {
                const res = await fetch(
                    `/api/gestao-geral/autorizacao/alunos-por-turma?turma=${encodeURIComponent(turma)}`,
                    { headers: { 'Authorization': `Bearer ${token}` } }
                );
                const data = await res.json();
                if (data.success && data.alunos) {
                    data.alunos.forEach(a => todosAlunos.push({
                        id: a.id,
                        nome: a.nome,
                        matricula: a.matricula || '',
                        turma: a.turma || turma,
                        curso: a.curso || ''
                    }));
                }
            } catch (e) { console.warn('Erro turma:', turma, e); }
        }

        todosAlunos.sort((a, b) => (a.nome || '').localeCompare(b.nome || ''));
        state.alunos = todosAlunos;
        state.carregado = true;

        if (inputBusca) {
            inputBusca.placeholder = 'Digite o nome do aluno...';
            inputBusca.dataset.carregado = 'true';
        }
        console.log(`✅ ${todosAlunos.length} alunos carregados para ${modulo}`);
    } catch (error) {
        console.error(`Erro ao carregar alunos (${modulo}):`, error);
    } finally {
        state.carregando = false;
    }
}

function filtrarAlunosAutocompleteModulo(modulo, termo) {
    const P = getPrefixo(modulo);
    const listEl = safeGet(`${P}AutocompleteAlunoList`);
    const state = autocompleteModuloState[modulo];
    if (!listEl) return;

    if (!state.carregado) {
        listEl.innerHTML = `<div class="autocomplete-aluno-loading">Carregando...</div>`;
        listEl.style.display = 'block';
        carregarAlunosParaRelatorioModulo(modulo).then(() => {
            if (state.carregado) filtrarAlunosAutocompleteModulo(modulo, termo);
        });
        return;
    }

    const termoLower = termo.toLowerCase();
    state.filtrados = state.alunos.filter(a =>
        (a.nome || '').toLowerCase().includes(termoLower) ||
        (a.matricula || '').toLowerCase().includes(termoLower)
    ).slice(0, 10);

    state.indice = -1;

    if (state.filtrados.length === 0) {
        listEl.innerHTML = `<div class="autocomplete-aluno-empty">Nenhum aluno encontrado</div>`;
        listEl.style.display = 'block';
        return;
    }

    listEl.innerHTML = state.filtrados.map((aluno, index) => {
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
            e.preventDefault();
            e.stopPropagation();
            const index = parseInt(item.getAttribute('data-index'));
            if (state.filtrados[index]) {
                selecionarAlunoAutocompleteModulo(modulo, state.filtrados[index]);
            }
        });
        item.addEventListener('mouseenter', () => {
            state.indice = parseInt(item.getAttribute('data-index'));
            destacarItemAutocompleteModulo(modulo);
        });
    });

    listEl.style.display = 'block';
}

function destacarItemAutocompleteModulo(modulo) {
    const P = getPrefixo(modulo);
    const listEl = safeGet(`${P}AutocompleteAlunoList`);
    const state = autocompleteModuloState[modulo];
    if (!listEl) return;

    listEl.querySelectorAll('.autocomplete-aluno-item').forEach((item, i) => {
        if (i === state.indice) {
            item.classList.add('selected');
            item.scrollIntoView({ block: 'nearest' });
        } else {
            item.classList.remove('selected');
        }
    });
}

function selecionarAlunoAutocompleteModulo(modulo, aluno) {
    if (!aluno) return;
    const P = getPrefixo(modulo);
    const input = safeGet(`${P}BuscaAlunoRelatorio`);
    const hiddenInput = safeGet(`${P}FiltroAluno`);
    const listEl = safeGet(`${P}AutocompleteAlunoList`);
    const infoEl = safeGet(`${P}AlunoSelecionadoInfo`);

    if (input) input.value = aluno.nome;
    if (hiddenInput) hiddenInput.value = aluno.id;
    if (listEl) listEl.style.display = 'none';
    if (infoEl) {
        const mat = aluno.matricula ? ` • ${aluno.matricula}` : '';
        infoEl.innerHTML = `✅ <strong>${escapeHTML(aluno.nome)}</strong>${mat} — Turma ${escapeHTML(aluno.turma || '-')}`;
        infoEl.style.color = '#1e3c72';
    }
}

async function carregarRelatorioModulo(modulo) {
    const cfg = getCfg(modulo);
    const P = getPrefixo(modulo);

    const tipo = safeGet(`${P}TipoRelatorio`)?.value || 'geral';
    const dataInicio = safeGet(`${P}DataInicio`)?.value || '';
    const dataFim = safeGet(`${P}DataFim`)?.value || '';
    const tipoProvaPerdida = safeGet(`${P}FiltroTipoProva`)?.value || '';
    const periodoProvaFiltro = safeGet(`${P}FiltroPeriodoProva`)?.value || '';

    let url = '';
    if (tipo === 'geral') {
        url = `/api/gestao-geral/autorizacao/relatorio/geral?tipo=${cfg.tipo}&`;
        if (dataInicio) url += `dataInicio=${dataInicio}&`;
        if (dataFim) url += `dataFim=${dataFim}&`;
        if (tipoProvaPerdida && tipoProvaPerdida !== 'todos') url += `tipoProvaPerdida=${encodeURIComponent(tipoProvaPerdida)}&`;
        if (periodoProvaFiltro && periodoProvaFiltro !== 'todos') url += `periodoProva=${encodeURIComponent(periodoProvaFiltro)}&`;
    } else if (tipo === 'turma') {
        const turma = safeGet(`${P}FiltroTurma`)?.value;
        if (!turma) { notificar('Selecione uma turma', 'warning'); return; }
        url = `/api/gestao-geral/autorizacao/relatorio/turma/${encodeURIComponent(turma)}?tipo=${cfg.tipo}&`;
        if (dataInicio) url += `dataInicio=${dataInicio}&`;
        if (dataFim) url += `dataFim=${dataFim}&`;
        if (tipoProvaPerdida && tipoProvaPerdida !== 'todos') url += `tipoProvaPerdida=${encodeURIComponent(tipoProvaPerdida)}&`;
        if (periodoProvaFiltro && periodoProvaFiltro !== 'todos') url += `periodoProva=${encodeURIComponent(periodoProvaFiltro)}&`;
    } else if (tipo === 'aluno') {
        const alunoId = safeGet(`${P}FiltroAluno`)?.value;
        if (!alunoId) { notificar('Selecione um aluno', 'warning'); return; }
        url = `/api/gestao-geral/autorizacao/relatorio/aluno/${alunoId}?tipo=${cfg.tipo}&`;
        if (dataInicio) url += `dataInicio=${dataInicio}&`;
        if (dataFim) url += `dataFim=${dataFim}&`;
        if (tipoProvaPerdida && tipoProvaPerdida !== 'todos') url += `tipoProvaPerdida=${encodeURIComponent(tipoProvaPerdida)}&`;
        if (periodoProvaFiltro && periodoProvaFiltro !== 'todos') url += `periodoProva=${encodeURIComponent(periodoProvaFiltro)}&`;
    }

    try {
        const response = await fetch(url, { headers: { 'Authorization': `Bearer ${token}` } });
        const data = await response.json();
        
        if (data.success) {
            relatoriosModulo[modulo] = data;
            exibirRelatorioModulo(modulo, data, tipo);
            
            const btnCSV = safeGet(`btnExportarCSV${P}`);
            const btnPDF = safeGet(`btnExportarPDF${P}`);
            if (btnCSV) btnCSV.disabled = false;
            if (btnPDF) btnPDF.disabled = false;
            
            const total = data.totalRegistros || data.estatisticas?.totalRegistros || 0;
            if (total === 0) {
                notificar(`⚠️ Nenhum registro de ${cfg.nomeAmigavel} encontrado. Verifique as datas e filtros.`, 'warning');
            }
        } else {
            notificar('Erro ao carregar relatório: ' + (data.error || ''), 'error');
        }
    } catch (error) {
        console.error('Erro:', error);
        notificar('Erro ao carregar relatório', 'error');
    }
}

function exportarPDFModulo(modulo) {
    const data = relatoriosModulo[modulo];
    if (!data) {
        notificar('⚠️ Gere um relatório primeiro', 'warning');
        return;
    }
    const cfg = getCfg(modulo);
    const html = gerarHTMLRelatorioModulo(modulo, data, cfg);
    if (window.AppInventor) { window.baixarPdfApp(html, `relatorio_${cfg.tipo}_${Date.now()}.pdf`); return; }
    const win = window.open('', '_blank');
    win.document.write(html);
    win.document.close();
    win.onload = () => setTimeout(() => win.print(), 500);
}

function gerarHTMLRelatorioModulo(modulo, data, cfg) {
    const tipo = data.aluno ? 'aluno' : (data.turma ? 'turma' : 'geral');
    const logoIema = '/uploads/logo-iema.png';
    const carimbo = '/icons/assinatura_gestao.ico';
    const dataGeracao = new Date().toLocaleString('pt-BR');
    
    let assinaturaDigital = null;
    const listaRegistros = data.registros || data.autorizacoes || data.atendimentos || [];
    const comAssinatura = listaRegistros.find(a => a.temAssinatura && a.assinaturaBase64);
    if (comAssinatura) assinaturaDigital = comAssinatura.assinaturaBase64;
    
    const mostrarPeriodoFalta = cfg.tipo === 'justificativa' || cfg.tipo === 'segunda_chamada';
    const mostrarTipoProva = cfg.tipo === 'segunda_chamada';
    const mostraUniforme = cfg.tipo === 'uniforme';
    const mostraEntradaSaida = cfg.tipo === 'autorizacao';  // 🆕
    
    let titulo = `Relatório de ${cfg.nomeAmigavel} - Gestão Geral`;
    let subtitulo = '';
    if (tipo === 'turma') {
        subtitulo = `Turma: ${data.turma || ''}`;
    } else if (tipo === 'aluno') {
        titulo = `Relatório Individual - ${cfg.nomeAmigavel}`;
        subtitulo = `${data.aluno?.nome || ''} — ${data.aluno?.turma || ''}`;
    } else {
        subtitulo = 'Relatório Geral';
    }
    
    let statsHTML = '';
    if (tipo === 'geral') {
        statsHTML = `
            <div class="stats">
                <div class="stat"><div class="stat-value">${data.totalRegistros || 0}</div><div class="stat-label">Total de Registros</div></div>
                <div class="stat"><div class="stat-value">${(data.porMotivo || []).length}</div><div class="stat-label">Motivos Diferentes</div></div>
                <div class="stat"><div class="stat-value">${(data.porTurma || []).length}</div><div class="stat-label">Turmas Envolvidas</div></div>
            </div>`;
    } else if (tipo === 'turma') {
        statsHTML = `
            <div class="stats">
                <div class="stat"><div class="stat-value">${data.estatisticas?.totalRegistros || 0}</div><div class="stat-label">Total de Registros</div></div>
                <div class="stat"><div class="stat-value">${data.estatisticas?.totalAlunos || (data.porAluno || []).length}</div><div class="stat-label">Alunos Atendidos</div></div>
            </div>`;
    } else if (tipo === 'aluno') {
        statsHTML = `
            <div class="stats">
                <div class="stat"><div class="stat-value">${data.estatisticas?.totalRegistros || 0}</div><div class="stat-label">Total de Registros</div></div>
                <div class="stat"><div class="stat-value">${(data.porMotivo || []).length}</div><div class="stat-label">Motivos Diferentes</div></div>
            </div>`;
    }
    
    // 🆕 Helper para formatar entrada/saída
    const fmtEntrada = (a) => {
        const d = a.dataEntradaFormatada || (a.dataEntrada ? new Date(a.dataEntrada).toLocaleDateString('pt-BR') : '');
        const h = a.horarioEntrada || '';
        if (d && h) return `${d} às ${h}`;
        return d || h || '-';
    };
    const fmtSaida = (a) => {
        const d = a.dataSaidaFormatada || (a.dataSaida ? new Date(a.dataSaida).toLocaleDateString('pt-BR') : '');
        const h = a.horarioSaida || '';
        if (d && h) return `${d} às ${h}`;
        return d || h || '-';
    };
    
    let tabelaHTML = '';
    
    if (tipo === 'geral') {
        const porMotivo = Array.isArray(data.porMotivo) ? data.porMotivo : [];
        const porTurma = Array.isArray(data.porTurma) ? data.porTurma : [];
        const registros = data.registros || data.autorizacoes || [];
        
        tabelaHTML = `
            <div class="section-title">📊 Distribuição por Motivo</div>
            <table>
                <thead><tr><th>Motivo</th><th style="width:120px;text-align:center;">Quantidade</th></tr></thead>
                <tbody>${porMotivo.map(m => `<tr><td><strong>${escapeHTML(m.label || '')}</strong></td><td style="text-align:center;">${m.count || 0}</td></tr>`).join('') || '<tr><td colspan="2" style="text-align:center;">Nenhum dado</td></tr>'}</tbody>
            </table>
            
            ${mostrarTipoProva && (data.porTipoProva || []).length > 0 ? `
                <div class="section-title">📝 Distribuição por Tipo de Prova Perdida</div>
                <table>
                    <thead><tr><th>Tipo de Prova</th><th style="width:120px;text-align:center;">Quantidade</th></tr></thead>
                    <tbody>${(data.porTipoProva || []).map(t => `<tr><td><strong>${escapeHTML(t.tipoProva || t.label || '')}</strong></td><td style="text-align:center;">${t.count || 0}</td></tr>`).join('')}</tbody>
                </table>
            ` : ''}
            
            ${mostrarTipoProva && (data.porPeriodoProva || []).length > 0 ? `
                <div class="section-title">📚 Distribuição por Período da Prova</div>
                <table>
                    <thead><tr><th>Período</th><th style="width:120px;text-align:center;">Quantidade</th></tr></thead>
                    <tbody>${(data.porPeriodoProva || []).map(p => `<tr><td><strong>${escapeHTML(p.periodoProva || p.label || '')}</strong></td><td style="text-align:center;">${p.count || 0}</td></tr>`).join('')}</tbody>
                </table>
            ` : ''}
            
            <div class="section-title">🏫 Distribuição por Turma</div>
            <table>
                <thead><tr><th>Turma</th><th style="width:120px;text-align:center;">Total</th><th style="width:120px;text-align:center;">Alunos</th></tr></thead>
                <tbody>${porTurma.map(t => `<tr><td><strong>${escapeHTML(t.turma || '')}</strong></td><td style="text-align:center;">${t.total || 0}</td><td style="text-align:center;">${t.totalAlunos || 0}</td></tr>`).join('') || '<tr><td colspan="3" style="text-align:center;">Nenhum dado</td></tr>'}</tbody>
            </table>
            
            ${registros.length > 0 ? `
                <div class="section-title">📋 Últimos Registros</div>
                <table>
                    <thead>
                        <tr>
                            <th>Data do Registro</th>
                            ${mostraEntradaSaida ? '<th>Entrada</th><th>Saída</th>' : ''}
                            ${mostrarPeriodoFalta ? '<th>Período da Falta</th>' : ''}
                            ${mostraUniforme ? '<th>Período do Uniforme</th>' : ''}
                            ${mostrarTipoProva ? '<th>Tipo de Prova</th>' : ''}
                            ${mostrarTipoProva ? '<th>Período</th>' : ''}
                            <th>Aluno</th>
                            <th>Turma</th>
                            <th>Motivo</th>
                        </tr>
                    </thead>
                    <tbody>${registros.slice(0, 30).map(a => `
                        <tr>
                            <td>${a.dataFormatada || '-'}</td>
                            ${mostraEntradaSaida ? `<td>${fmtEntrada(a)}</td><td>${fmtSaida(a)}</td>` : ''}
                            ${mostrarPeriodoFalta ? `<td><strong>${a.periodoFaltaFormatado || '-'}</strong></td>` : ''}
                            ${mostraUniforme ? `<td><strong>${a.uniformePeriodoFormatado || '-'}</strong></td>` : ''}
                            ${mostrarTipoProva ? `<td>${escapeHTML(a.tipoProvaPerdidaFormatado || a.tipoProvaPerdida || '-')}</td>` : ''}
                            ${mostrarTipoProva ? `<td>${escapeHTML(a.periodoProvaFormatado || a.periodoProva || '-')}</td>` : ''}
                            <td><strong>${escapeHTML(a.alunoNome || '')}</strong></td>
                            <td>${escapeHTML(a.alunoTurma || '')}</td>
                            <td>${escapeHTML(a.motivoLabel || '')}</td>
                        </tr>`).join('')}
                    </tbody>
                </table>
            ` : ''}`;
    }
    else if (tipo === 'turma') {
        const porAluno = Array.isArray(data.porAluno) ? data.porAluno : [];
        const registros = data.registros || data.autorizacoes || [];
        
        tabelaHTML = `
            <div class="section-title">👥 Registros por Aluno</div>
            <table>
                <thead><tr><th>Aluno</th><th>Matrícula</th><th style="width:100px;text-align:center;">Total</th></tr></thead>
                <tbody>${porAluno.map(a => `<tr><td><strong>${escapeHTML(a.alunoNome || '')}</strong></td><td>${escapeHTML(a.alunoMatricula || '-')}</td><td style="text-align:center;">${a.total || 0}</td></tr>`).join('') || '<tr><td colspan="3" style="text-align:center;">Nenhum dado</td></tr>'}</tbody>
            </table>
            
            ${registros.length > 0 ? `
                <div class="section-title">📋 Últimos Registros</div>
                <table>
                    <thead>
                        <tr>
                            <th>Data do Registro</th>
                            ${mostraEntradaSaida ? '<th>Entrada</th><th>Saída</th>' : ''}
                            ${mostrarPeriodoFalta ? '<th>Período da Falta</th>' : ''}
                            ${mostraUniforme ? '<th>Período do Uniforme</th>' : ''}
                            ${mostrarTipoProva ? '<th>Tipo de Prova</th>' : ''}
                            ${mostrarTipoProva ? '<th>Período</th>' : ''}
                            <th>Aluno</th>
                            <th>Motivo</th>
                        </tr>
                    </thead>
                    <tbody>${registros.slice(0, 30).map(a => `
                        <tr>
                            <td>${a.dataFormatada || '-'}</td>
                            ${mostraEntradaSaida ? `<td>${fmtEntrada(a)}</td><td>${fmtSaida(a)}</td>` : ''}
                            ${mostrarPeriodoFalta ? `<td><strong>${a.periodoFaltaFormatado || '-'}</strong></td>` : ''}
                            ${mostraUniforme ? `<td><strong>${a.uniformePeriodoFormatado || '-'}</strong></td>` : ''}
                            ${mostrarTipoProva ? `<td>${escapeHTML(a.tipoProvaPerdidaFormatado || a.tipoProvaPerdida || '-')}</td>` : ''}
                            ${mostrarTipoProva ? `<td>${escapeHTML(a.periodoProvaFormatado || a.periodoProva || '-')}</td>` : ''}
                            <td><strong>${escapeHTML(a.alunoNome || '')}</strong></td>
                            <td>${escapeHTML(a.motivoLabel || '')}</td>
                        </tr>`).join('')}
                    </tbody>
                </table>
            ` : ''}`;
    }
    else if (tipo === 'aluno') {
        const registros = data.registros || data.autorizacoes || [];
        
        tabelaHTML = `
            <div class="section-title">📋 Histórico de Registros</div>
            <table>
                <thead>
                    <tr>
                        <th>Data do Registro</th>
                        ${mostraEntradaSaida ? '<th>Entrada</th><th>Saída</th>' : ''}
                        ${mostrarPeriodoFalta ? '<th>Período da Falta</th>' : ''}
                        ${mostraUniforme ? '<th>Período do Uniforme</th>' : ''}
                        ${mostrarTipoProva ? '<th>Tipo de Prova</th>' : ''}
                        ${mostrarTipoProva ? '<th>Período</th>' : ''}
                        <th>Motivo</th>
                        <th>Observações</th>
                    </tr>
                </thead>
                <tbody>${registros.map(a => `
                    <tr>
                        <td>${a.dataFormatada || '-'}</td>
                        ${mostraEntradaSaida ? `<td>${fmtEntrada(a)}</td><td>${fmtSaida(a)}</td>` : ''}
                        ${mostrarPeriodoFalta ? `<td><strong>${a.periodoFaltaFormatado || '-'}</strong></td>` : ''}
                        ${mostraUniforme ? `<td><strong>${a.uniformePeriodoFormatado || '-'}</strong></td>` : ''}
                        ${mostrarTipoProva ? `<td>${escapeHTML(a.tipoProvaPerdidaFormatado || a.tipoProvaPerdida || '-')}</td>` : ''}
                        ${mostrarTipoProva ? `<td>${escapeHTML(a.periodoProvaFormatado || a.periodoProva || '-')}</td>` : ''}
                        <td>${escapeHTML(a.motivoLabel || '')}</td>
                        <td>${escapeHTML((a.observacoes || '').substring(0, 80))}${(a.observacoes || '').length > 80 ? '...' : ''}</td>
                    </tr>`).join('') || '<tr><td colspan="4" style="text-align:center;">Nenhum registro</td></tr>'}
                </tbody>
            </table>`;
    }
    
    return montarHTMLRelatorio({ 
        titulo, subtitulo, statsHTML, tabelaHTML, 
        assinaturaDigital, logo: logoIema, carimbo, 
        dataGeracao, nomeSetor: 'Gestão Geral' 
    });
}

function exibirRelatorioModulo(modulo, data, tipo) {
    const P = getPrefixo(modulo);
    const cfg = getCfg(modulo);
    const container = safeGet(`${P}ResultadoRelatorio`);
    if (!container) return;
    
    const mostrarPeriodoFalta = cfg.tipo === 'justificativa' || cfg.tipo === 'segunda_chamada';
    const mostrarTipoProva = cfg.tipo === 'segunda_chamada';
    const mostraUniforme = cfg.tipo === 'uniforme';

    if (tipo === 'geral') {
        container.innerHTML = `
            <div class="card"><div class="card-body">
                <h5><i class="fas fa-chart-bar"></i> Relatório Geral</h5>
                <p>Total: <strong>${data.totalRegistros || 0}</strong>${data.comAssinatura !== undefined ? ` | Com assinatura: <strong>${data.comAssinatura}</strong>` : ''}</p>
                
                <h6 class="mt-4">Por Motivo</h6>
                <div class="row">${(data.porMotivo || []).map(m => `
                    <div class="col-md-4 mb-2">
                        <div class="p-2" style="background:#dbeafe;border-radius:8px;">
                            <strong>${escapeHTML(m.label)}</strong>: ${m.count}
                        </div>
                    </div>`).join('')}</div>
                
                ${mostrarTipoProva && (data.porTipoProva || []).length > 0 ? `
                    <h6 class="mt-4">Por Tipo de Prova Perdida</h6>
                    <div class="row">${(data.porTipoProva || []).map(t => `
                        <div class="col-md-4 mb-2">
                            <div class="p-2" style="background:#fef3c7;border-radius:8px;">
                                <strong>${escapeHTML(t.tipoProva || t.label)}</strong>: ${t.count}
                            </div>
                        </div>`).join('')}</div>
                ` : ''}
                
                ${mostrarTipoProva && (data.porPeriodoProva || []).length > 0 ? `
                    <h6 class="mt-4">Por Período da Prova</h6>
                    <div class="row">${(data.porPeriodoProva || []).map(p => `
                        <div class="col-md-3 mb-2">
                            <div class="p-2" style="background:#eef2ff;border-radius:8px;">
                                <strong>${escapeHTML(p.periodoProva || p.label)}</strong>: ${p.count}
                            </div>
                        </div>`).join('')}</div>
                ` : ''}
                
                ${mostraUniforme && (data.porPeriodoUniforme || []).length > 0 ? `
                    <h6 class="mt-4">Distribuição por Período do Uniforme (Mês/Ano)</h6>
                    <div class="row">${(data.porPeriodoUniforme || []).map(p => `
                        <div class="col-md-3 mb-2">
                            <div class="p-2" style="background:#eef2ff;border-radius:8px;">
                                <strong>${escapeHTML(p.periodo || p.label)}</strong>: ${p.count}
                            </div>
                        </div>`).join('')}</div>
                ` : ''}
                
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
                <p>Total: <strong>${data.estatisticas?.totalRegistros || 0}</strong></p>
                <p>Alunos: <strong>${data.estatisticas?.totalAlunos || 0}</strong></p>
                
                <h6 class="mt-4">Por Aluno</h6>
                <div class="table-responsive">
                    <table class="table table-sm">
                        <thead><tr><th>Aluno</th><th>Matrícula</th><th>Total</th></tr></thead>
                        <tbody>${(data.porAluno || []).map(a => `
                            <tr>
                                <td>${escapeHTML(a.alunoNome)}</td>
                                <td>${escapeHTML(a.alunoMatricula || '-')}</td>
                                <td><span class="badge bg-primary">${a.total}</span></td>
                            </tr>`).join('')}
                        </tbody>
                    </table>
                </div>
                
                <h6 class="mt-4">Por Motivo</h6>
                <div class="row">${(data.porMotivo || []).map(m => `
                    <div class="col-md-4 mb-2">
                        <div class="p-2" style="background:#dbeafe;border-radius:8px;">
                            <strong>${escapeHTML(m.label)}</strong>: ${m.count}
                        </div>
                    </div>`).join('')}</div>
            </div></div>`;
    } else if (tipo === 'aluno') {
        container.innerHTML = `
            <div class="card"><div class="card-body">
                <h5>Relatório: ${escapeHTML(data.aluno?.nome || '')}</h5>
                <p>Turma: ${escapeHTML(data.aluno?.turma || 'N/A')} | Matrícula: ${escapeHTML(data.aluno?.matricula || 'N/A')}</p>
                <p>Total: <strong>${data.estatisticas?.totalRegistros || 0}</strong></p>
                
                <h6 class="mt-4">Por Motivo</h6>
                <div class="row">${(data.porMotivo || []).map(m => `
                    <div class="col-md-4 mb-2">
                        <div class="p-2" style="background:#dbeafe;border-radius:8px;">
                            <strong>${escapeHTML(m.label)}</strong>: ${m.count}
                        </div>
                    </div>`).join('')}</div>
                
                <h6 class="mt-4">Histórico</h6>
                <div class="table-responsive">
                    <table class="table table-sm">
                        <thead>
                            <tr>
                                <th>Data Registro</th>
                                ${mostrarPeriodoFalta ? '<th>Período da Falta</th>' : ''}
                                ${mostraUniforme ? '<th>Período do Uniforme</th>' : ''}
                                ${mostrarTipoProva ? '<th>Tipo de Prova</th>' : ''}
                                ${mostrarTipoProva ? '<th>Período</th>' : ''}
                                <th>Motivo</th>
                                <th>Observações</th>
                            </tr>
                        </thead>
                        <tbody>${(data.registros || []).map(a => `
                            <tr>
                                <td>${a.dataFormatada}</td>
                                ${mostrarPeriodoFalta ? `<td><strong>${a.periodoFaltaFormatado || '-'}</strong></td>` : ''}
                                ${mostraUniforme ? `<td><strong>${a.uniformePeriodoFormatado || '-'}</strong></td>` : ''}
                                ${mostrarTipoProva ? `<td>${escapeHTML(a.tipoProvaPerdidaFormatado || a.tipoProvaPerdida || '-')}</td>` : ''}
                                ${mostrarTipoProva ? `<td>${escapeHTML(a.periodoProvaFormatado || a.periodoProva || '-')}</td>` : ''}
                                <td>${escapeHTML(a.motivoLabel)}</td>
                                <td>${escapeHTML((a.observacoes || '').substring(0, 100))}</td>
                            </tr>`).join('')}
                        </tbody>
                    </table>
                </div>
            </div></div>`;
    }
}

function exportarCSVModulo(modulo) {
    const data = relatoriosModulo[modulo];
    const cfg = getCfg(modulo);

    if (!data) {
        notificar('⚠️ Nenhum relatório carregado.\n\nClique em BUSCAR primeiro.', 'warning');
        return;
    }

    const registros = data.registros || data.autorizacoes || data.atendimentos || [];
    if (registros.length === 0) {
        notificar('⚠️ Nenhum registro para exportar.\n\nVerifique os filtros de data.', 'warning');
        return;
    }

    const P = getPrefixo(modulo);
    const mostrarPeriodoFalta = cfg.tipo === 'justificativa' || cfg.tipo === 'segunda_chamada';
    const mostrarTipoProva = cfg.tipo === 'segunda_chamada';
    const mostraUniforme = cfg.tipo === 'uniforme';
    const mostraEntradaSaida = cfg.tipo === 'autorizacao';  // 🆕

    const tipo = data.aluno ? 'aluno' : (data.turma ? 'turma' : 'geral');
    let titulo = `Relatório de ${cfg.nomeAmigavel}`;
    let subtitulo = '';

    if (tipo === 'turma') {
        titulo = `Relatório de ${cfg.nomeAmigavel} por Turma`;
        subtitulo = `Turma: ${data.turma || ''}`;
    } else if (tipo === 'aluno') {
        titulo = `Relatório Individual — ${cfg.nomeAmigavel}`;
        subtitulo = `${data.aluno?.nome || ''} — ${data.aluno?.turma || ''}`;
    } else {
        titulo = `Relatório Geral de ${cfg.nomeAmigavel}`;
        subtitulo = 'Visão consolidada de todos os registros';
    }

    const filtros = [];
    const di = safeGet(`${P}DataInicio`)?.value;
    const df = safeGet(`${P}DataFim`)?.value;
    const tipoProvaFiltro = safeGet(`${P}FiltroTipoProva`)?.value;
    const periodoProvaFiltro = safeGet(`${P}FiltroPeriodoProva`)?.value;

    if (di) filtros.push({ label: 'Data inicial', valor: di });
    if (df) filtros.push({ label: 'Data final', valor: df });
    if (data.turma) filtros.push({ label: 'Turma', valor: data.turma });
    if (data.aluno?.nome) filtros.push({ label: 'Aluno', valor: data.aluno.nome });
    if (tipoProvaFiltro && tipoProvaFiltro !== 'todos') {
        filtros.push({ label: 'Tipo de Prova', valor: tipoProvaFiltro });
    }
    if (periodoProvaFiltro && periodoProvaFiltro !== 'todos') {
        filtros.push({ label: 'Período da Prova', valor: periodoProvaFiltro });
    }

    const colunas = [
        {
            label: 'Data do Registro',
            format: (a) => a.dataFormatada
                || (a.data ? new Date(a.data).toLocaleDateString('pt-BR') : '')
        },
        {
            label: 'Data de Cadastro',
            format: (a) => a.createdAt
                ? new Date(a.createdAt).toLocaleString('pt-BR')
                : ''
        }
    ];

    // 🆕 ENTRADA / SAÍDA (Autorização)
    if (mostraEntradaSaida) {
        colunas.push(
            {
                label: 'Data de Entrada',
                format: (a) => a.dataEntradaFormatada 
                    || (a.dataEntrada ? new Date(a.dataEntrada).toLocaleDateString('pt-BR') : '')
            },
            { label: 'Horário de Entrada', format: (a) => a.horarioEntrada || '' },
            {
                label: 'Data de Saída',
                format: (a) => a.dataSaidaFormatada 
                    || (a.dataSaida ? new Date(a.dataSaida).toLocaleDateString('pt-BR') : '')
            },
            { label: 'Horário de Saída', format: (a) => a.horarioSaida || '' }
        );
    }

    if (mostrarPeriodoFalta) {
        colunas.push({
            label: 'Período da Falta',
            format: (a) => a.periodoFaltaFormatado || ''
        });
    }

    if (mostraUniforme) {
        colunas.push({
            label: 'Período do Uniforme',
            format: (a) => a.uniformePeriodoFormatado || ''
        });
    }

    if (mostrarTipoProva) {
        colunas.push(
            {
                label: 'Tipo de Prova Perdida',
                format: (a) => a.tipoProvaPerdidaFormatado || a.tipoProvaPerdida || ''
            },
            {
                label: 'Período da Prova',
                format: (a) => a.periodoProvaFormatado || a.periodoProva || ''
            }
        );
    }

    colunas.push(
        { label: 'Aluno', format: (a) => a.alunoNome || '' },
        { label: 'Matrícula', format: (a) => a.alunoMatricula || '' },
        { label: 'Turma', format: (a) => a.alunoTurma || data.turma || '' },
        { label: 'Motivo', format: (a) => a.motivoLabel || '' },
        {
            label: 'Detalhe do Motivo',
            format: (a) => {
                if (a.motivo === 'necessita_ausentar_retornar'
                    && a.horarioAusencia && a.horarioRetorno) {
                    return `Ausência: ${a.horarioAusencia} | Retorno: ${a.horarioRetorno}`;
                }
                return a.motivoOutros || '';
            }
        },
        { label: 'Responsável', format: (a) => a.responsavelNome || '' },
        { label: 'CPF', format: (a) => a.responsavelCPF || '' },
        { label: 'Telefone', format: (a) => a.responsavelTelefone || '' },
        { label: 'Observações', format: (a) => a.observacoes || '' },
        {
            label: 'Registrado por',
            format: (a) => a.registradoPorNome || a.registradoPor || ''
        },
        {
            label: 'Assinatura',
            format: (a) => a.temAssinatura
                ? `Sim${a.assinadaPorNome ? ` (${a.assinadaPorNome})` : ''}`
                : 'Não'
        }
    );

    const ok = gerarBaixarCSV({
        titulo,
        subtitulo,
        setor: 'Gestão Geral',
        colunas,
        registros,
        filtros,
        nomeArquivo: `relatorio-${cfg.tipo}-${tipo}`,
        observacoes: `${registros.length} registro(s) de ${cfg.nomeAmigavel.toLowerCase()}`
    });

    if (ok) {
        notificar(`✅ Relatório exportado (${registros.length} registro(s))!`, 'success');
    }
}

window.carregarRelatorioModulo = carregarRelatorioModulo;

window.exportarCSVModulo = exportarCSVModulo;

window.toggleRelatorioFiltrosModulo = toggleRelatorioFiltrosModulo;

window.selecionarAlunoAutocompleteModulo = selecionarAlunoAutocompleteModulo;

window.exportarPDFModulo = exportarPDFModulo;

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

    // cada módulo tem a sua trava: buscar em um não bloqueia os outros
    const porModulo = (nome) => (modulo) => `${nome}-${modulo}`;
    const exportar = (modulo) => [`btnExportarCSV${getPrefixo(modulo)}`, `btnExportarPDF${getPrefixo(modulo)}`];

    window.carregarRelatorioModulo = carregarRelatorioModulo = travar('carregarRelatorioModulo', carregarRelatorioModulo,
        { esperaMinima: 1500, chave: porModulo('buscar'), exportar, temDados: (modulo) => !!relatoriosModulo[modulo] });
    window.exportarCSVModulo = exportarCSVModulo = travar('exportarCSVModulo', exportarCSVModulo,
        { esperaMinima: 1500, chave: porModulo('csv') });
    window.exportarPDFModulo = exportarPDFModulo = travar('exportarPDFModulo', exportarPDFModulo,
        { esperaMinima: 3000, chave: porModulo('pdf') });
    carregarTurmasFiltroModulo = travar('carregarTurmasFiltroModulo', carregarTurmasFiltroModulo,
        { chave: porModulo('turmas') });
    // a lista de alunos já tem a própria trava (state.carregando)
})();