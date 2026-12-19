// frontend/js/enfermaria/aluno.js (extraído de enfermaria.js)

async function setModo(modo) {
    modoAtual = modo;
    safeGet('alunoInfo').style.display = 'none';
    safeGet('formEntrada').style.display = 'none';
    safeGet('formSaida').style.display = 'none';
    currentAluno = null;
    if (modo === 'automatico') {
        safeGet('modoAutomaticoBtn').classList.add('active');
        safeGet('modoManualBtn').classList.remove('active');
        safeGet('modoAutomatico').style.display = 'block';
        safeGet('modoManual').style.display = 'none';
        await iniciarScannerAutomatico();
    } else {
        safeGet('modoManualBtn').classList.add('active');
        safeGet('modoAutomaticoBtn').classList.remove('active');
        safeGet('modoAutomatico').style.display = 'none';
        safeGet('modoManual').style.display = 'block';
        await pararScannerAutomatico();
        const turmaSelecionada = safeGet('filtroTurmaManual').value;
        if (turmaSelecionada) await carregarAlunosPorTurma();
        else safeGet('listaAlunosManual').innerHTML = '<div class="text-center py-3">Selecione uma turma para ver os alunos</div>';
    }
}

// ============================================
// TURMAS: só turmas que têm ALUNOS ATIVOS
// (turma cadastrada mas sem aluno ativo não aparece em nenhum filtro)
// Fonte única para: modo manual, atendimentos recentes e relatórios.
// ============================================
let __turmasPromise = null;

async function obterTurmasComAlunosAtivos(forcar = false) {
    if (!forcar && __turmasCache.dados && (Date.now() - __turmasCache.timestamp < __TURMAS_CACHE_MS)) {
        return __turmasCache.dados;
    }
    if (__turmasPromise) return __turmasPromise;

    __turmasPromise = (async () => {
        const headers = { 'Authorization': `Bearer ${token}` };
        try {
            const response = await fetch('/api/enfermaria/turmas', { headers });
            const data = await response.json();
            if (!data.success || !Array.isArray(data.turmas)) throw new Error('Lista de turmas indisponível');

            const candidatas = [...new Set(data.turmas.filter(Boolean))];

            // Confere cada turma: precisa ter pelo menos 1 aluno ativo (em lotes, para não sobrecarregar)
            const comAlunos = [];
            const TAMANHO_LOTE = 6;
            for (let i = 0; i < candidatas.length; i += TAMANHO_LOTE) {
                const lote = candidatas.slice(i, i + TAMANHO_LOTE);
                const resultados = await Promise.all(lote.map(async (turma) => {
                    try {
                        const r = await fetch(`/api/enfermaria/alunos-por-turma?turma=${encodeURIComponent(turma)}`, { headers });
                        const d = await r.json();
                        if (!d.success || !Array.isArray(d.alunos)) return null;
                        return d.alunos.some(a => a && a.ativo !== false) ? turma : null;
                    } catch (e) {
                        return turma; // falha de rede pontual: não esconde a turma
                    }
                }));
                resultados.forEach(t => { if (t) comAlunos.push(t); });
            }

            comAlunos.sort((a, b) => a.localeCompare(b, 'pt-BR', { numeric: true }));
            turmasDisponiveis = comAlunos;
            __turmasCache = { dados: comAlunos, timestamp: Date.now() };
            return comAlunos;
        } catch (error) {
            console.error('Erro ao carregar turmas:', error);
            return __turmasCache.dados || [];
        } finally {
            __turmasPromise = null;
        }
    })();

    return __turmasPromise;
}

function preencherSelectTurmas(selectId, textoPadrao, turmas) {
    const select = safeGet(selectId);
    if (!select) return;
    const valorAtual = select.value;
    select.innerHTML = `<option value="">${textoPadrao}</option>` +
        turmas.map(t => `<option value="${escapeHTML(t)}">${escapeHTML(t)}</option>`).join('');
    if (valorAtual && turmas.includes(valorAtual)) select.value = valorAtual;
}

async function carregarTurmasParaManual() {
    const turmas = await obterTurmasComAlunosAtivos();
    preencherSelectTurmas('filtroTurmaManual', 'Selecione uma turma...', turmas);
}

async function carregarAlunosPorTurma() {
    const turma = safeGet('filtroTurmaManual')?.value;
    if (!turma) { safeGet('listaAlunosManual').innerHTML = '<div class="text-center py-3">Selecione uma turma</div>'; return; }
    
    safeGet('listaAlunosManual').innerHTML = '<div class="text-center py-3"><div class="loading"></div><p>Carregando...</p></div>';
    try {
        const response = await fetch(`/api/enfermaria/alunos-por-turma?turma=${encodeURIComponent(turma)}`, { headers: { 'Authorization': `Bearer ${token}` } });
        const data = await response.json();
        if (data.success && Array.isArray(data.alunos)) { alunosPorTurma = data.alunos; filtrarAlunosManual(); }
        else safeGet('listaAlunosManual').innerHTML = '<div class="mostrarToast mostrarToast-warning">Nenhum aluno encontrado</div>';
    } catch (error) { safeGet('listaAlunosManual').innerHTML = '<div class="mostrarToast mostrarToast-danger">Erro ao carregar</div>'; }
}

function filtrarAlunosManual() {
    if (!Array.isArray(alunosPorTurma)) return;
    const busca = (safeGet('filtroBuscaManual')?.value || '').toLowerCase();
    let filtrados = alunosPorTurma;
    if (busca) filtrados = filtrados.filter(a => (a.nome || '').toLowerCase().includes(busca));
    filtrados.sort((a, b) => (a.nome || '').localeCompare(b.nome || ''));
    const container = safeGet('listaAlunosManual');
    if (filtrados.length === 0) { container.innerHTML = '<div class="text-center text-muted py-3">Nenhum aluno</div>'; return; }
    container.innerHTML = '<div class="list-group">' + filtrados.map(aluno => `
        <div class="list-group-item list-group-item-action d-flex justify-content-between align-items-center" data-aluno-id="${aluno.id}" data-aluno-nome="${escapeHTML(aluno.nome)}" style="cursor: pointer;">
            <div><strong>${escapeHTML(aluno.nome)}</strong><br><small class="text-muted">${escapeHTML(aluno.matricula || '')} • ${escapeHTML(aluno.curso || '')}</small></div>
            <i class="fas fa-hand-pointer fa-2x text-primary"></i>
        </div>`).join('') + '</div>';
    
    container.querySelectorAll('.list-group-item').forEach(item => {
        item.addEventListener('click', () => selecionarAluno(item.getAttribute('data-aluno-id'), item.getAttribute('data-aluno-nome'), item));
    });
}

async function selecionarAluno(alunoId, alunoNome, itemEl) {
    if (itemEl) {
        itemEl.style.background = '#d1fae5';
        itemEl.style.borderColor = '#10b981';
        itemEl.innerHTML = `<div><strong>${escapeHTML(alunoNome)}</strong><br><small class="text-success">Processando...</small></div><i class="fas fa-spinner fa-spin fa-2x text-success"></i>`;
    }
    await buscarAluno(alunoId);
}

async function buscarAluno(alunoId) {
    try {
        await pararScannerAutomatico();
        const response = await fetchComRetry(`/api/enfermaria/aluno/${alunoId}`, { headers: { 'Authorization': `Bearer ${token}` } }, 15000);
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        const data = await response.json();
        if (data.success && data.aluno) {
            currentAluno = data.aluno;
            exibirAluno(data);
            if (data.emAtendimento && data.atendimentoAtivo) { currentAtendimento = data.atendimentoAtivo; mostrarFormSaida(); }
            else { currentAtendimento = null; mostrarFormEntrada(); }
        } else {
            if(typeof window.mostrarToast === 'function') window.mostrarToast(data.error || 'Aluno não encontrado');
            if (modoAtual === 'automatico') reiniciarScannerAutomatico();
            else carregarAlunosPorTurma();
        }
    } catch (error) {
        if(typeof window.mostrarToast === 'function') window.mostrarToast('Erro ao buscar aluno');
        if (modoAtual === 'automatico') reiniciarScannerAutomatico();
        else carregarAlunosPorTurma();
    }
}

function exibirAluno(data) {
    const aluno = data.aluno;
    const fotoEl = safeGet('alunoFoto');
    if (fotoEl) {
        fotoEl.onerror = null;
        fotoEl.src = aluno.fotoPerfil || gerarAvatarSVG(aluno.nome);
        fotoEl.onerror = function() { this.onerror = null; this.src = gerarAvatarSVG(aluno.nome); };
    }
    safeSetText('alunoNome', aluno.nome || '-');
    safeSetText('alunoMatricula', aluno.matricula || 'Não informada');
    safeSetText('alunoTurma', aluno.turma || 'Não informada');
    safeSetText('alunoCurso', aluno.curso || 'Não informado');
    
    const statusDiv = safeGet('statusAtendimento');
    if (statusDiv) {
        if (data.emAtendimento && data.atendimentoAtivo) {
            statusDiv.innerHTML = `<div class="mostrarToast mostrarToast-warning"><i class="fas fa-clock"></i> Aluno em atendimento desde ${new Date(data.atendimentoAtivo.dataHoraEntrada).toLocaleString('pt-BR')}<br><strong>Queixa:</strong> ${escapeHTML(data.atendimentoAtivo.queixa)}</div>`;
        } else {
            statusDiv.innerHTML = `<div class="mostrarToast mostrarToast-info"><i class="fas fa-info-circle"></i> Aluno não está em atendimento no momento.</div>`;
        }
    }
    safeGet('alunoInfo').style.display = 'block';
    safeGet('alunoInfo').scrollIntoView({ behavior: 'smooth' });
}