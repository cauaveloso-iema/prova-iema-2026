// frontend/js/supervisao/filtros.js (extraído de supervisao.js)

// ============================================================================
// FILTROS DA ABA EM ANDAMENTO
// ============================================================================
function configurarFiltrosAndamento() {
    const ids = ['filtroAndamentoBusca', 'filtroAndamentoTurma', 'filtroAndamentoTipo',
                 'filtroAndamentoOrdenar', 'filtroAndamentoPrioridade', 'filtroAndamentoGravidade',
                 'filtroAndamentoRemarcado', 'filtroAndamentoAssinatura'];
    ids.forEach(id => {
        const el = safeGet(id);
        if (!el) return;
        if (el.tagName === 'INPUT') {
            let t;
            el.addEventListener('input', () => { clearTimeout(t); t = setTimeout(aplicarFiltrosAndamento, 250); });
        } else {
            el.addEventListener('change', aplicarFiltrosAndamento);
        }
    });
}

function toggleFiltrosAvancados() {
    const div = safeGet('filtrosAvancados');
    const btn = safeGet('btnToggleAvancado');
    if (!div || !btn) return;
    const aberto = div.style.display !== 'none';
    if (aberto) {
        div.style.display = 'none';
        btn.innerHTML = '<i class="fas fa-chevron-down"></i> Mais filtros';
    } else {
        div.style.display = 'block';
        btn.innerHTML = '<i class="fas fa-chevron-up"></i> Menos filtros';
    }
}

function obterFiltrosAndamento() {
    return {
        busca: (safeGet('filtroAndamentoBusca')?.value || '').trim().toLowerCase(),
        turma: safeGet('filtroAndamentoTurma')?.value || '',
        tipo: safeGet('filtroAndamentoTipo')?.value || '',
        ordenar: safeGet('filtroAndamentoOrdenar')?.value || 'recente',
        prioridade: safeGet('filtroAndamentoPrioridade')?.value || '',
        gravidade: safeGet('filtroAndamentoGravidade')?.value || '',
        remarcado: safeGet('filtroAndamentoRemarcado')?.value || '',
        assinatura: safeGet('filtroAndamentoAssinatura')?.value || ''
    };
}

function filtrosEstaoAtivos() {
    const f = obterFiltrosAndamento();
    return f.busca || f.turma || f.tipo || f.prioridade || f.gravidade || f.remarcado || f.assinatura;
}

function aplicarFiltrosAndamento() {
    const f = obterFiltrosAndamento();
    let filtrados = [...__atendimentosAtivosBrutos];

    if (f.busca) {
        filtrados = filtrados.filter(a =>
            (a.alunoNome || '').toLowerCase().includes(f.busca) ||
            (a.alunoMatricula || '').toLowerCase().includes(f.busca)
        );
    }
    if (f.turma) filtrados = filtrados.filter(a => a.alunoTurma === f.turma);
    if (f.tipo) filtrados = filtrados.filter(a => {
        const tipos = a.tiposTarefa || [a.tipoTarefa];
        return tipos.includes(f.tipo);
    });
    if (f.prioridade) filtrados = filtrados.filter(a => a.prioridade === f.prioridade);
    if (f.gravidade) filtrados = filtrados.filter(a => a.gravidade === f.gravidade);
    if (f.remarcado === 'sim') filtrados = filtrados.filter(a => a.temRemarcacaoPendente);
    else if (f.remarcado === 'nao') filtrados = filtrados.filter(a => !a.temRemarcacaoPendente);
    if (f.assinatura === 'sim') filtrados = filtrados.filter(a => a.temAssinatura);
    else if (f.assinatura === 'nao') filtrados = filtrados.filter(a => !a.temAssinatura);

    const prioridadeOrdem = { urgente: 4, alta: 3, normal: 2, baixa: 1 };
    const gravidadeOrdem = { critica: 4, alta: 3, media: 2, baixa: 1 };

    filtrados.sort((a, b) => {
        switch (f.ordenar) {
            case 'antigo': return new Date(a.dataHoraEntrada) - new Date(b.dataHoraEntrada);
            case 'prioridade': return (prioridadeOrdem[b.prioridade] || 0) - (prioridadeOrdem[a.prioridade] || 0);
            case 'gravidade': return (gravidadeOrdem[b.gravidade] || 0) - (gravidadeOrdem[a.gravidade] || 0);
            case 'nome': return (a.alunoNome || '').localeCompare(b.alunoNome || '');
            default: return new Date(b.dataHoraEntrada) - new Date(a.dataHoraEntrada);
        }
    });

    __atendimentosAtivosFiltrados = filtrados;
    atualizarContadorResultados(filtrados.length, __atendimentosAtivosBrutos.length);
    atualizarChipsFiltrosAtivos();
    renderizarListaAtendimentosAtivos(filtrados);
    atualizarBotaoLimparFiltros();
}

function atualizarContadorResultados(total, totalBruto) {
    const el = safeGet('contadorResultados');
    if (!el) return;
    if (filtrosEstaoAtivos()) el.textContent = `${total} de ${totalBruto}`;
    else el.textContent = `${totalBruto}`;
    el.className = 'contador-resultados' + (total === 0 ? ' zero' : '');
}

function atualizarBotaoLimparFiltros() {
    const btn = safeGet('btnLimparFiltros');
    if (btn) btn.disabled = !filtrosEstaoAtivos();
}

function atualizarChipsFiltrosAtivos() {
    const container = safeGet('chipsFiltrosAtivos');
    if (!container) return;

    const f = obterFiltrosAndamento();
    const chips = [];

    if (f.busca) chips.push(`<span class="chip-filtro"><i class="fas fa-search"></i> "${escapeHTML(f.busca)}" <i class="fas fa-times" onclick="limparFiltroIndividual('busca')"></i></span>`);
    if (f.turma) chips.push(`<span class="chip-filtro"><i class="fas fa-graduation-cap"></i> ${escapeHTML(f.turma)} <i class="fas fa-times" onclick="limparFiltroIndividual('turma')"></i></span>`);
    if (f.tipo) chips.push(`<span class="chip-filtro"><i class="fas fa-clipboard-list"></i> ${escapeHTML(TIPO_LABELS[f.tipo] || f.tipo)} <i class="fas fa-times" onclick="limparFiltroIndividual('tipo')"></i></span>`);
    if (f.prioridade) chips.push(`<span class="chip-filtro"><i class="fas fa-bolt"></i> ${escapeHTML(f.prioridade)} <i class="fas fa-times" onclick="limparFiltroIndividual('prioridade')"></i></span>`);
    if (f.gravidade) chips.push(`<span class="chip-filtro"><i class="fas fa-exclamation-triangle"></i> ${escapeHTML(f.gravidade)} <i class="fas fa-times" onclick="limparFiltroIndividual('gravidade')"></i></span>`);
    if (f.remarcado === 'sim') chips.push(`<span class="chip-filtro"><i class="fas fa-calendar-plus"></i> Remarcados <i class="fas fa-times" onclick="limparFiltroIndividual('remarcado')"></i></span>`);
    if (f.remarcado === 'nao') chips.push(`<span class="chip-filtro"><i class="fas fa-calendar-times"></i> Sem remarcação <i class="fas fa-times" onclick="limparFiltroIndividual('remarcado')"></i></span>`);
    if (f.assinatura === 'sim') chips.push(`<span class="chip-filtro"><i class="fas fa-signature"></i> Com assinatura <i class="fas fa-times" onclick="limparFiltroIndividual('assinatura')"></i></span>`);
    if (f.assinatura === 'nao') chips.push(`<span class="chip-filtro"><i class="fas fa-signature"></i> Sem assinatura <i class="fas fa-times" onclick="limparFiltroIndividual('assinatura')"></i></span>`);

    container.innerHTML = chips.join('');
}

function limparFiltroIndividual(campo) {
    const mapa = {
        busca: 'filtroAndamentoBusca', turma: 'filtroAndamentoTurma', tipo: 'filtroAndamentoTipo',
        prioridade: 'filtroAndamentoPrioridade', gravidade: 'filtroAndamentoGravidade',
        remarcado: 'filtroAndamentoRemarcado', assinatura: 'filtroAndamentoAssinatura'
    };
    const el = safeGet(mapa[campo]);
    if (el) el.value = '';
    aplicarFiltrosAndamento();
}

function limparFiltrosAndamento() {
    ['filtroAndamentoBusca', 'filtroAndamentoTurma', 'filtroAndamentoTipo',
     'filtroAndamentoOrdenar', 'filtroAndamentoPrioridade', 'filtroAndamentoGravidade',
     'filtroAndamentoRemarcado', 'filtroAndamentoAssinatura'].forEach(id => {
        const el = safeGet(id);
        if (el) el.value = id === 'filtroAndamentoOrdenar' ? 'recente' : '';
    });
    aplicarFiltrosAndamento();
}

function popularFiltroTurmasAndamento() {
    const select = safeGet('filtroAndamentoTurma');
    if (!select) return;
    const valorAtual = select.value;
    const turmas = [...new Set(__atendimentosAtivosBrutos.map(a => a.alunoTurma).filter(Boolean))].sort();
    select.innerHTML = '<option value="">Todas as turmas</option>';
    turmas.forEach(t => {
        select.innerHTML += `<option value="${escapeHTML(t)}">${escapeHTML(t)}</option>`;
    });
    if (valorAtual && turmas.includes(valorAtual)) select.value = valorAtual;
}

function configurarFiltrosConcluidos() {
    ['filtroConcluidosBusca', 'filtroConcluidosTurma', 'filtroConcluidosTipo', 'filtroConcluidosResultado'].forEach(id => {
        const el = safeGet(id);
        if (!el) return;
        if (el.tagName === 'INPUT') {
            let t;
            el.addEventListener('input', () => { clearTimeout(t); t = setTimeout(() => carregarAtendimentosConcluidos(1), 300); });
        } else {
            el.addEventListener('change', () => carregarAtendimentosConcluidos(1));
        }
    });
}

function limparFiltrosConcluidos() {
    const busca = safeGet('filtroConcluidosBusca');
    const turma = safeGet('filtroConcluidosTurma');
    if (turma) turma.value = '';
    const tipo = safeGet('filtroConcluidosTipo');
    const resultado = safeGet('filtroConcluidosResultado');
    if (busca) busca.value = '';
    if (tipo) tipo.value = '';
    if (resultado) resultado.value = '';
    carregarAtendimentosConcluidos(1);
}

window.toggleFiltrosAvancados = toggleFiltrosAvancados;

window.limparFiltrosAndamento = limparFiltrosAndamento;

window.limparFiltroIndividual = limparFiltroIndividual;

window.limparFiltrosConcluidos = limparFiltrosConcluidos;