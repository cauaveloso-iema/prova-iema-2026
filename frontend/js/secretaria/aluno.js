// frontend/js/secretaria/aluno.js (extraído de secretaria.js)

// ============================================
// MODO (AUTO / MANUAL / DATA)
// ============================================
async function setModo(modo) {
    modoAtual = modo;
    const infoEl = safeGet('alunoInfo');
    if (infoEl) infoEl.style.display = 'none';
    currentAluno = null;
    if (safeGet('modoAutomatico')) safeGet('modoAutomatico').style.display = 'none';
    if (safeGet('modoManual')) safeGet('modoManual').style.display = 'none';
    if (safeGet('modoData')) safeGet('modoData').style.display = 'none';
    safeGet('modoAutomaticoBtn')?.classList.remove('active');
    safeGet('modoManualBtn')?.classList.remove('active');
    safeGet('modoDataBtn')?.classList.remove('active');

    if (modo === 'automatico') {
        safeGet('modoAutomaticoBtn')?.classList.add('active');
        safeGet('modoAutomatico').style.display = 'block';
        await iniciarScannerAutomatico();
    } else if (modo === 'manual') {
        safeGet('modoManualBtn')?.classList.add('active');
        safeGet('modoManual').style.display = 'block';
        await pararScannerAutomatico();
        const turmaSelecionada = safeGet('filtroTurmaManual')?.value;
        if (turmaSelecionada) await carregarAlunosPorTurma();
    } else if (modo === 'data') {
        safeGet('modoDataBtn')?.classList.add('active');
        safeGet('modoData').style.display = 'block';
        await pararScannerAutomatico();
        const dataLocal = getDataLocalISO();
        const inputInicio = safeGet('filtroDataInicio');
        if (inputInicio && !inputInicio.value) inputInicio.value = dataLocal;
        popularSelectTurmasData();
        popularSelectCursosData();
    }
}

// ============================================
// BUSCA MANUAL
// ============================================
async function carregarTurmasParaManual() {
    try {
        const response = await fetch('/api/secretaria/justificativa/turmas', { headers: { 'Authorization': `Bearer ${token}` } });
        const data = await response.json();
        if (data.success && Array.isArray(data.turmas)) {
            turmasDisponiveis = data.turmas;
            const select = safeGet('filtroTurmaManual');
            if (select) {
                select.innerHTML = '<option value="">Selecione uma turma...</option>';
                data.turmas.forEach(turma => {
                    select.innerHTML += `<option value="${escapeHTML(turma)}">${escapeHTML(turma)}</option>`;
                });
            }
            const selectRelatorio = safeGet('filtroTurma');
            if (selectRelatorio) {
                selectRelatorio.innerHTML = '<option value="">Selecione...</option>';
                data.turmas.forEach(turma => {
                    selectRelatorio.innerHTML += `<option value="${escapeHTML(turma)}">${escapeHTML(turma)}</option>`;
                });
            }
            popularSelectTurmasData();
        }
    } catch (error) { /* silencioso */ }
}

async function carregarAlunosPorTurma() {
    const turma = safeGet('filtroTurmaManual')?.value;
    const container = safeGet('listaAlunosManual');
    if (!turma) {
        if (container) container.innerHTML = `<div class="empty-state-mini"><i class="fas fa-users"></i><p>Selecione uma turma</p></div>`;
        return;
    }
    if (container) container.innerHTML = `<div class="text-center py-3"><div class="loading-spinner"></div><p>Carregando alunos...</p></div>`;
    try {
        const response = await fetch(`/api/secretaria/justificativa/alunos-por-turma?turma=${encodeURIComponent(turma)}`, { headers: { 'Authorization': `Bearer ${token}` } });
        const data = await response.json();
        if (data.success && Array.isArray(data.alunos)) {
            alunosPorTurma = data.alunos;
            filtrarAlunosManual();
        } else {
            if (container) container.innerHTML = `<div class="empty-state-mini"><i class="fas fa-user-slash"></i><p>Nenhum aluno encontrado</p></div>`;
        }
    } catch (error) {
        if (container) container.innerHTML = `<div class="empty-state-mini"><i class="fas fa-exclamation-triangle"></i><p>Erro ao carregar alunos</p></div>`;
    }
}

function filtrarAlunosManual() {
    if (!Array.isArray(alunosPorTurma)) return;
    const busca = (safeGet('filtroBuscaManual')?.value || '').toLowerCase();
    let filtrados = alunosPorTurma;
    if (busca) filtrados = filtrados.filter(a => (a.nome || '').toLowerCase().includes(busca));
    filtrados.sort((a, b) => (a.nome || '').localeCompare(b.nome || ''));
    const container = safeGet('listaAlunosManual');
    if (!container) return;
    if (filtrados.length === 0) {
        container.innerHTML = `<div class="empty-state-mini"><i class="fas fa-user-slash"></i><p>Nenhum aluno encontrado</p></div>`;
        return;
    }
    let html = '<div class="lista-alunos-grid">';
    filtrados.forEach(aluno => {
        html += `<div class="aluno-item" data-aluno-id="${aluno.id}" data-aluno-nome="${escapeHTML(aluno.nome)}">
            <div class="aluno-item-avatar"><img src="${aluno.fotoPerfil || gerarAvatarSVG(aluno.nome)}" alt=""></div>
            <div class="aluno-item-info">
                <strong>${escapeHTML(aluno.nome)}</strong>
                <small>${escapeHTML(aluno.matricula || 'Sem matrícula')}${aluno.curso ? ' • ' + escapeHTML(aluno.curso) : ''}</small>
            </div>
            <i class="fas fa-chevron-right aluno-item-arrow"></i></div>`;
    });
    html += '</div>';
    container.innerHTML = html;
    container.querySelectorAll('.aluno-item').forEach(item => {
        item.addEventListener('click', () => {
            const id = item.getAttribute('data-aluno-id');
            const nome = item.getAttribute('data-aluno-nome');
            item.style.background = '#d1fae5';
            item.style.borderColor = '#10b981';
            item.style.pointerEvents = 'none';
            item.innerHTML = `<div class="aluno-item-avatar"><div class="loading-spinner" style="width:22px;height:22px;border-width:3px;"></div></div>
                <div class="aluno-item-info"><strong>${escapeHTML(nome)}</strong><small style="color:#10b981;">Processando...</small></div>`;
            buscarAluno(id);
        });
    });
}

// ============================================
// BUSCAR ALUNO
// ============================================
async function buscarAluno(alunoId) {
    try {
        await pararScannerAutomatico();
        const response = await fetch(`/api/secretaria/justificativa/aluno/${alunoId}`, {
            headers: { 'Authorization': `Bearer ${token}` }, cache: 'no-store'
        });
        const data = await response.json();
        if (data.success && data.aluno) {
            currentAluno = data.aluno;
            exibirAlunoComJustificativas(data);
        } else {
            notificar(data.error || 'Aluno não encontrado', 'error');
            if (modoAtual === 'automatico') reiniciarScannerAutomatico();
            else carregarAlunosPorTurma();
        }
    } catch (error) {
        notificar('Erro ao buscar aluno', 'error');
        if (modoAtual === 'automatico') reiniciarScannerAutomatico();
        else carregarAlunosPorTurma();
    }
}

function exibirAlunoComJustificativas(data) {
    const aluno = data.aluno;
    const container = safeGet('alunoInfo');
    if (!container) return;
    const hoje = new Date();
    const trintaDiasAtras = new Date();
    trintaDiasAtras.setDate(hoje.getDate() - 30);
    safeGet('consultaDataInicio').value = getDataLocalISO(trintaDiasAtras);
    safeGet('consultaDataFim').value = getDataLocalISO(hoje);
    motivoConsulta = 'todos';
    safeGet('consultaMotivo').value = 'todos';
    container.querySelectorAll('.tipo-card').forEach(c => c.classList.remove('selected'));
    container.querySelector('.tipo-card[data-tipo="todos"]')?.classList.add('selected');
    const fotoEl = safeGet('alunoFoto');
    if (fotoEl) {
        fotoEl.onerror = null;
        fotoEl.src = aluno.fotoPerfil || gerarAvatarSVG(aluno.nome);
        fotoEl.onerror = function () { this.onerror = null; this.src = gerarAvatarSVG(aluno.nome); };
    }
    safeSetText('alunoNome', aluno.nome || '-');
    safeSetText('alunoMatricula', aluno.matricula || 'Não informada');
    safeSetText('alunoTurma', aluno.turma || 'Não informada');
    safeSetText('alunoCurso', aluno.curso || 'Não informado');
    const tagCurso = safeGet('tagCurso');
    if (tagCurso) tagCurso.style.display = aluno.curso ? 'inline-flex' : 'none';
    const statusDiv = safeGet('statusAluno');
    if (statusDiv && data.estatisticas) {
        statusDiv.innerHTML = `<div class="aluno-stats-mini">
            <div class="stat-mini-item"><i class="fas fa-file-alt"></i>
                <div><div class="stat-mini-value">${data.estatisticas.totalJustificativas || 0}</div>
                <div class="stat-mini-label">Total de Justificativas</div></div></div>
            <div class="stat-mini-item"><i class="fas fa-calendar-check"></i>
                <div><div class="stat-mini-value">${data.estatisticas.justificativasUltimos30 || 0}</div>
                <div class="stat-mini-label">Últimos 30 dias</div></div></div>
        </div>`;
    } else if (statusDiv) { statusDiv.innerHTML = ''; }
    container.style.display = 'block';
    container.scrollIntoView({ behavior: 'smooth', block: 'start' });
    buscarJustificativasDoAluno();
}

function selecionarMotivoConsulta(motivo) {
    motivoConsulta = motivo;
    safeGet('consultaMotivo').value = motivo;
    const container = safeGet('alunoInfo');
    if (!container) return;
    container.querySelectorAll('.tipo-card').forEach(c => c.classList.remove('selected'));
    container.querySelector(`.tipo-card[data-tipo="${motivo}"]`)?.classList.add('selected');
}

async function buscarJustificativasDoAluno() {
    if (!currentAluno) { notificar('Nenhum aluno selecionado', 'warning'); return; }
    const container = safeGet('listaJustificativasAluno');
    if (!container) return;
    const dataInicio = safeGet('consultaDataInicio')?.value || '';
    const dataFim = safeGet('consultaDataFim')?.value || '';
    const motivo = safeGet('consultaMotivo')?.value || 'todos';
    container.innerHTML = `<div class="text-center py-3"><div class="loading-spinner"></div><p>Buscando justificativas...</p></div>`;
    try {
        const params = new URLSearchParams();
        if (dataInicio) params.append('dataInicio', dataInicio);
        if (dataFim) params.append('dataFim', dataFim);
        if (motivo && motivo !== 'todos') params.append('motivo', motivo);
        const response = await fetch(`/api/secretaria/justificativa/por-aluno/${currentAluno.id}?${params.toString()}`, {
            headers: { 'Authorization': `Bearer ${token}` }, cache: 'no-store'
        });
        const data = await response.json();
        if (!data.success) { container.innerHTML = `<div class="alert alert-danger">Erro ao buscar justificativas</div>`; return; }
        const countEl = safeGet('countJustificativas');
        if (countEl) countEl.textContent = data.total || 0;
        const acoesAluno = safeGet('acoesAluno');
        if (acoesAluno) acoesAluno.style.display = data.total > 0 ? 'flex' : 'none';
        if (!data.registros || data.registros.length === 0) {
            container.innerHTML = `<div class="empty-relatorio" style="padding: 40px 20px;">
                <i class="fas fa-inbox"></i><h5>Nenhuma justificativa encontrada</h5>
                <p>Não há registros para este aluno no período selecionado.</p></div>`;
            return;
        }
        container.innerHTML = `
            <div class="justificativas-lista">
                ${data.registros.map(j => {
                    const periodoFalta = getPeriodoFaltaFormatado(j);
                    const tipoProva = getTipoProvaFormatado(j);
                    const dataFormatada = j.dataFormatada || (j.data ? new Date(j.data).toLocaleDateString('pt-BR') : '-');
                    return `<div class="justificativa-item" data-id="${j.id}">
                        <div class="justificativa-header-item">
                            <span class="badge-motivo-item">${escapeHTML(j.motivoLabel)}</span>
                            <span class="justificativa-data-item"><i class="fas fa-calendar"></i> ${dataFormatada}</span></div>
                        ${periodoFalta ? `<div class="justificativa-resp-item" style="background: #dbeafe; padding: 6px 10px; border-radius: 6px; margin-top: 6px;">
                            <i class="fas fa-calendar-times" style="color: #1e3c72;"></i>
                            <span><strong>Período da Falta:</strong> ${escapeHTML(periodoFalta)}</span></div>` : ''}
                        ${tipoProva ? `<div class="justificativa-resp-item" style="background: #fef3c7; padding: 6px 10px; border-radius: 6px; margin-top: 6px;">
                            <i class="fas fa-file-alt" style="color: #92400e;"></i>
                            <span><strong>Tipo de Prova:</strong> ${escapeHTML(tipoProva)}</span></div>` : ''}
                        ${j.observacoes ? `<div class="justificativa-obs-item">
                            <i class="fas fa-comment"></i>
                            <span>${escapeHTML(j.observacoes.substring(0, 150))}${j.observacoes.length > 150 ? '...' : ''}</span></div>` : ''}
                        ${j.responsavelNome ? `<div class="justificativa-resp-item">
                            <i class="fas fa-user-shield"></i>
                            <span><strong>${escapeHTML(j.responsavelNome)}</strong></span></div>` : ''}
                        <div class="justificativa-footer-item">
                            <div class="footer-left-check">
                                <label class="check-visto-wrapper" title="${j.vistoSecretaria ? 'Visto por ' + escapeHTML(j.vistoSecretariaPorNome || '') : 'Marcar como visto'}">
                                    <input type="checkbox" class="check-visto-justificativa" data-id="${j.id}"
                                           ${j.vistoSecretaria ? 'checked' : ''}
                                           onchange="toggleVistoJustificativa('${j.id}', this.checked)">
                                    <span class="check-visto-label">
                                        <i class="fas fa-check-circle"></i>
                                        ${j.vistoSecretaria ? 'Visto' : 'Marcar como visto'}
                                    </span>
                                </label>
                            </div>
                            <span class="badge-assinatura-item ${j.temAssinatura ? 'assinado' : 'pendente'}">
                                <i class="fas fa-signature"></i>
                                ${j.temAssinatura ? 'Assinado' : 'Sem assinatura'}
                            </span>
                            <div class="justificativa-actions-item">
                                <button class="btn-action-item btn-view-item" onclick="verJustificativa('${j.id}')" title="Visualizar">
                                    <i class="fas fa-eye"></i></button>
                                <button class="btn-action-item btn-print-item" onclick="imprimirJustificativa('${j.id}')" title="Imprimir">
                                    <i class="fas fa-print"></i></button>
                            </div>
                        </div>
                    </div>`;
                }).join('')}
            </div>`;
    } catch (error) {
        container.innerHTML = `<div class="alert alert-danger">Erro ao buscar justificativas</div>`;
    }
}

function limparAlunoSelecionado() {
    currentAluno = null;
    motivoConsulta = 'todos';
    const info = safeGet('alunoInfo');
    if (info) info.style.display = 'none';
    if (modoAtual === 'automatico') {
        reiniciarScannerAutomatico();
    } else if (modoAtual === 'manual') {
        const selectTurma = safeGet('filtroTurmaManual');
        const inputBusca = safeGet('filtroBuscaManual');
        if (selectTurma) selectTurma.value = '';
        if (inputBusca) inputBusca.value = '';
        const lista = safeGet('listaAlunosManual');
        if (lista) lista.innerHTML = `<div class="empty-state-mini"><i class="fas fa-users"></i><p>Selecione uma turma para ver os alunos</p></div>`;
    }
}
