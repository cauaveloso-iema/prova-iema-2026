// frontend/js/assistente-social/aluno.js (extraído de assistente-social.js)

// ============================================
// MODOS
// ============================================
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
    ['modoAutomatico', 'modoManual', 'alunoInfo', 'formRegistro'].forEach(id => {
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
    safeGet('formRegistro').style.display = 'none';
    currentAluno = null;
    tipoTarefaSelecionado = null;
    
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
        const turma = safeGet('filtroTurmaManual').value;
        if (turma) await carregarAlunosPorTurma();
        else safeGet('listaAlunosManual').innerHTML = '<div class="text-center py-3">Selecione uma turma</div>';
    }
}

// ============================================
// MODO MANUAL
// ============================================
async function carregarTurmasParaManual() {
    if (await registroBloqueadoPorAno()) return; // ano só de consulta: seletor de turma não é usado
    try {
        if (__turmasCache.dados && (Date.now() - __turmasCache.timestamp < __TURMAS_CACHE_MS)) {
            const select = safeGet('filtroTurmaManual');
            if (select && select.options.length <= 1) {
                select.innerHTML = '<option value="">Selecione uma turma...</option>';
                __turmasCache.dados.forEach(turma => {
                    select.innerHTML += `<option value="${escapeHTML(turma)}">${escapeHTML(turma)}</option>`;
                });
            }
            return;
        }
        const response = await fetch('/api/assistente-social/turmas', {
            headers: { 'Authorization': `Bearer ${token}` }
        });
        const data = await response.json();
        if (data.success && Array.isArray(data.turmas)) {
            turmasDisponiveis = data.turmas;
            __turmasCache = { dados: data.turmas, timestamp: Date.now() };
            const select = safeGet('filtroTurmaManual');
            if (select) {
                select.innerHTML = '<option value="">Selecione uma turma...</option>';
                data.turmas.forEach(t => select.innerHTML += `<option value="${escapeHTML(t)}">${escapeHTML(t)}</option>`);
            }
        }
    } catch (error) {}
}

async function carregarAlunosPorTurma() {
    const turma = safeGet('filtroTurmaManual')?.value;
    if (!turma) {
        safeGet('listaAlunosManual').innerHTML = '<div class="text-center py-3">Selecione uma turma</div>';
        return;
    }
    safeGet('listaAlunosManual').innerHTML = '<div class="text-center py-3"><div class="loading"></div><p>Carregando...</p></div>';
    try {
        const response = await fetch(`/api/assistente-social/alunos-por-turma?turma=${encodeURIComponent(turma)}`, {
            headers: { 'Authorization': `Bearer ${token}` }
        });
        const data = await response.json();
        if (data.success && Array.isArray(data.alunos)) {
            alunosPorTurma = data.alunos;
            filtrarAlunosManual();
        } else {
            safeGet('listaAlunosManual').innerHTML = '<div class="alert alert-warning">Nenhum aluno</div>';
        }
    } catch (error) {
        safeGet('listaAlunosManual').innerHTML = '<div class="alert alert-danger">Erro</div>';
    }
}

function filtrarAlunosManual() {
    if (!Array.isArray(alunosPorTurma)) return;
    const busca = (safeGet('filtroBuscaManual')?.value || '').toLowerCase();
    let filtrados = alunosPorTurma;
    if (busca) filtrados = filtrados.filter(a => (a.nome || '').toLowerCase().includes(busca));
    filtrados.sort((a, b) => (a.nome || '').localeCompare(b.nome || ''));
    const container = safeGet('listaAlunosManual');
    if (filtrados.length === 0) { container.innerHTML = '<div class="text-center text-muted py-3">Nenhum aluno</div>'; return; }
    
    container.innerHTML = '<div class="list-group">' + filtrados.map(a => `
        <div class="list-group-item list-group-item-action d-flex justify-content-between align-items-center" 
             data-aluno-id="${a.id}" data-aluno-nome="${escapeHTML(a.nome)}" style="cursor: pointer;">
            <div><strong>${escapeHTML(a.nome)}</strong><br><small class="text-muted">${escapeHTML(a.matricula || '')} • ${escapeHTML(a.curso || '')}</small></div>
            <i class="fas fa-hand-pointer fa-2x" style="color: #8b5cf6;"></i>
        </div>`).join('') + '</div>';
    
    container.querySelectorAll('.list-group-item').forEach(item => {
        item.addEventListener('click', () => selecionarAluno(item.getAttribute('data-aluno-id'), item.getAttribute('data-aluno-nome'), item));
    });
}

async function selecionarAluno(alunoId, alunoNome, itemEl) {
    if (itemEl) {
        itemEl.style.background = '#f5f3ff'; itemEl.style.borderColor = '#8b5cf6'; itemEl.style.pointerEvents = 'none';
        itemEl.innerHTML = `<div><strong>${escapeHTML(alunoNome)}</strong><br><small style="color: #7c3aed;">Processando...</small></div><i class="fas fa-spinner fa-spin fa-2x" style="color: #7c3aed;"></i>`;
    }
    try { await buscarAluno(alunoId); } catch (error) {}
}

async function buscarAluno(alunoId) {
    // Vale para QR Code e para clique no modo manual
    if (await aplicarBloqueioAnoRegistro()) {
        mostrarToastConcluido('📅 Ano letivo somente para consulta. Volte para o ano vigente para registrar atendimentos.', 'error');
        return;
    }
    try {
        await pararScannerAutomatico();
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), 15000);
        const response = await fetch(`/api/assistente-social/aluno/${alunoId}`, {
            headers: { 'Authorization': `Bearer ${token}` }, signal: controller.signal
        });
        clearTimeout(timeoutId);
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        const data = await response.json();
        if (data.success && data.aluno) {
            currentAluno = data.aluno;
            exibirAluno(data);
            mostrarFormRegistro();
        } else {
            mostrarToastConcluido(data.error || 'Aluno não encontrado', 'error');
            if (modoAtual === 'automatico') reiniciarScannerAutomatico(); else carregarAlunosPorTurma();
        }
    } catch (error) {
        mostrarToastConcluido(error.name === 'AbortError' ? 'Tempo esgotado' : 'Erro ao buscar aluno', 'error');
        if (modoAtual === 'automatico') reiniciarScannerAutomatico(); else carregarAlunosPorTurma();
    }
}

function exibirAluno(data) {
    if (!data || !data.aluno) return;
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
        if (data.atendimentosAtivos && data.atendimentosAtivos.length > 0) {
            statusDiv.innerHTML = `
                <div class="alert alert-warning">
                    <i class="fas fa-clock"></i> <strong>${data.atendimentosAtivos.length} atendimento(s) em andamento</strong>
                    ${data.atendimentosAtivos.map(a => `
                        <div class="mt-2 p-2" style="background: white; border-radius: 8px;">
                            <strong>${escapeHTML(a.tipoTarefaLabel || '')}</strong>: ${escapeHTML((a.descricao || '').substring(0, 100))}
                            <br><small class="text-muted"><i class="fas fa-clock"></i> ${a.dataHoraEntrada ? new Date(a.dataHoraEntrada).toLocaleString('pt-BR') : ''}</small>
                        </div>`).join('')}
                </div>`;
        } else {
            statusDiv.innerHTML = `<div class="alert alert-info"><i class="fas fa-info-circle"></i> Nenhum atendimento em andamento</div>`;
        }
    }
    
    const histDiv = safeGet('historicoRecente');
    if (histDiv) {
        if (data.historicoRecente && data.historicoRecente.length > 0) {
            histDiv.innerHTML = `
                <h6 class="text-muted mt-3 mb-2"><i class="fas fa-history"></i> Histórico Recente</h6>
                ${data.historicoRecente.map(h => `
                    <div class="p-2 mb-2" style="background: #f8fafc; border-radius: 8px; font-size: 13px;">
                        <strong>${escapeHTML(h.tipoTarefaLabel || '')}</strong>: ${escapeHTML((h.descricao || '').substring(0, 80))}
                        <br><small class="text-muted">${h.dataHora ? new Date(h.dataHora).toLocaleDateString('pt-BR') : ''} ${h.resultado ? `• ${escapeHTML(h.resultado)}` : ''}</small>
                    </div>`).join('')}`;
        } else histDiv.innerHTML = '';
    }
    safeGet('alunoInfo').style.display = 'block';
    // desce até o formulário de registro (e não só até o nome do aluno)
    setTimeout(() => (safeGet('formRegistro') || safeGet('alunoInfo'))?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 150);
}