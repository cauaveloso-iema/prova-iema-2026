// frontend/js/enfermaria/aluno.js (extraído de enfermaria.js)

// ============================================
// 📅 ANO LETIVO: anos diferentes do vigente são SOMENTE CONSULTA
// Registrar atendimento (QR Code ou modo manual) só no ano vigente.
// ============================================
async function registroBloqueadoPorAno() {
    try { if (window.AnoLetivo && window.AnoLetivo.pronto) await window.AnoLetivo.pronto; } catch (e) {}
    const al = window.AnoLetivo;
    if (!al || !al.habilitado) return null;               // recurso desligado: sem restrição
    const selecionado = al.ano;
    const vigente = al.config && al.config.anoVigente;
    if (!selecionado || !vigente || selecionado === vigente) return null;
    return { selecionado, vigente };
}

function voltarParaAnoVigente(vigente) {
    const seletor = document.getElementById('anoLetivoSelect');
    if (seletor) {
        seletor.value = String(vigente);
        seletor.dispatchEvent(new Event('change')); // o seletor grava o ano e recarrega a página
    } else {
        try { sessionStorage.setItem('ano_letivo_selecionado', String(vigente)); } catch (e) {}
        window.location.reload();
    }
}

// Retorna true quando o registro está bloqueado (e já mostra o aviso na tela)
async function aplicarBloqueioAnoRegistro() {
    const info = await registroBloqueadoPorAno();
    if (!info) return false;

    // Esconde tudo que serve para registrar atendimento
    ['modoAutomatico', 'modoManual', 'alunoInfo', 'formEntrada', 'formSaida'].forEach(id => {
        const el = safeGet(id);
        if (el) el.style.display = 'none';
    });
    const botoesModo = safeGet('modoAutomaticoBtn')?.closest('.card') || safeGet('modoAutomaticoBtn')?.parentElement;
    if (botoesModo) botoesModo.style.display = 'none';

    // Para a câmera, se estiver ligada
    try { await pararScannerAutomatico(); } catch (e) {}

    const aba = safeGet('atendimento');
    if (aba && !safeGet('avisoAnoSomenteConsulta')) {
        const aviso = document.createElement('div');
        aviso.id = 'avisoAnoSomenteConsulta';
        aviso.className = 'alert alert-warning';
        aviso.style.cssText = 'border-radius: 14px; border-left: 5px solid #f59e0b; padding: 20px;';
        aviso.innerHTML = `
            <h5 class="alert-heading mb-2">
                <i class="fas fa-calendar-times me-2"></i> Ano letivo ${info.selecionado}: somente consulta
            </h5>
            <p class="mb-2">
                Você está visualizando o ano letivo <strong>${info.selecionado}</strong>, mas o ano letivo vigente é
                <strong>${info.vigente}</strong>. Por isso o registro de novos atendimentos
                (<strong>QR Code</strong> e <strong>seleção manual de turma e aluno</strong>) está desativado.
            </p>
            <p class="mb-3">
                Os atendimentos de ${info.selecionado} continuam disponíveis para consulta nas outras abas
                (Dashboard, Relatórios, etc.).
            </p>
            <p class="mb-3">
                <strong>Para registrar um atendimento:</strong> volte para o ano ${info.vigente}, no seletor de ano ao lado do seu perfil.
            </p>
            <button type="button" class="btn btn-warning" id="btnVoltarAnoVigente">
                <i class="fas fa-undo me-1"></i> Voltar para ${info.vigente} e registrar atendimento
            </button>`;
        aba.insertBefore(aviso, aba.firstChild);
        safeGet('btnVoltarAnoVigente')?.addEventListener('click', () => voltarParaAnoVigente(info.vigente));
    }
    return true;
}

async function setModo(modo) {
    if (await aplicarBloqueioAnoRegistro()) return;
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
    if (await registroBloqueadoPorAno()) return; // ano só de consulta: seletor de turma não é usado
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
    // Vale para QR Code e para clique no modo manual
    if (await aplicarBloqueioAnoRegistro()) {
        if (typeof window.mostrarToast === 'function') window.mostrarToast('📅 Ano letivo somente para consulta. Volte para o ano vigente para registrar atendimentos.');
        return;
    }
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
    rolarAteFormulario();
}

// Desce até o formulário (entrada ou saída). Espera um instante porque
// ele só é exibido depois dos dados do aluno.
function rolarAteFormulario() {
    setTimeout(() => {
        const alvo = ['formSaida', 'formEntrada'].map(id => safeGet(id)).find(el => el && el.style.display !== 'none')
            || safeGet('alunoInfo');
        if (!alvo) return;
        alvo.style.scrollMarginTop = '80px'; // folga para o cabeçalho não cobrir o início
        alvo.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 150);
}