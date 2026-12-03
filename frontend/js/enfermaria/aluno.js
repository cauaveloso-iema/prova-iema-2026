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

async function carregarTurmasParaManual() {
    try {
        if (__turmasCache.dados && (Date.now() - __turmasCache.timestamp < __TURMAS_CACHE_MS)) {
            const select = safeGet('filtroTurmaManual');
            if (select && select.options.length <= 1) {
                select.innerHTML = '<option value="">Selecione uma turma...</option>';
                __turmasCache.dados.forEach(turma => { select.innerHTML += `<option value="${escapeHTML(turma)}">${escapeHTML(turma)}</option>`; });
            }
            return;
        }
        const response = await fetch('/api/enfermaria/turmas', { headers: { 'Authorization': `Bearer ${token}` } });
        const data = await response.json();
        if (data.success && Array.isArray(data.turmas)) {
            turmasDisponiveis = data.turmas;
            __turmasCache = { dados: data.turmas, timestamp: Date.now() };
            const select = safeGet('filtroTurmaManual');
            if (select) {
                select.innerHTML = '<option value="">Selecione uma turma...</option>';
                data.turmas.forEach(turma => { select.innerHTML += `<option value="${escapeHTML(turma)}">${escapeHTML(turma)}</option>`; });
            }
        }
    } catch (error) {}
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
