// frontend/js/supervisao/coletivo.js (extraído de supervisao.js)

// ============================================================================
// 🆕 ATENDIMENTO COLETIVO
// ============================================================================
function toggleAtendimentoColetivo() {
    const check = safeGet('supervisaoAtendimentoColetivo');
    const telaCaptura = safeGet('telaCapturaColetivo');
    const formRegistro = safeGet('formRegistro');
    const alunoInfo = safeGet('alunoInfo');

    if (!check) return;

    const btnConcluir = document.querySelector('#telaCapturaColetivo .btn-success, #telaCapturaColetivo .btn-outline-primary');
    if (btnConcluir) {
        btnConcluir.innerHTML = '<i class="fas fa-check-circle"></i> Concluir Leitura';
        btnConcluir.classList.remove('btn-outline-primary');
        btnConcluir.classList.add('btn-success');
        btnConcluir.onclick = concluirCapturaColetivo;
    }

    if (check.checked) {
        if (formRegistro) formRegistro.style.display = 'none';
        if (alunoInfo) alunoInfo.style.display = 'none';
        currentAluno = null;

        if (telaCaptura) telaCaptura.style.display = 'block';

        __alunosColetivo = [];
        renderizarAlunosColetivo();

        const aviso = safeGet('avisoColetivoVazio');
        if (aviso) aviso.style.display = 'block';

        const tituloManual = safeGet('tituloModoManual');
        const subtituloManual = safeGet('subtituloModoManual');
        if (tituloManual) tituloManual.innerHTML = '<i class="fas fa-user-plus me-2"></i> Adicionar Alunos Manualmente';
        if (subtituloManual) subtituloManual.innerHTML = '<i class="fas fa-info-circle"></i> Clique no botão "Add" ao lado do aluno para incluí-lo na lista de captura.';

    } else {
        if (telaCaptura) telaCaptura.style.display = 'none';
        if (formRegistro) formRegistro.style.display = 'none';
        __alunosColetivo = [];
        renderizarAlunosColetivo();

        const tituloManual = safeGet('tituloModoManual');
        const subtituloManual = safeGet('subtituloModoManual');
        if (tituloManual) tituloManual.innerHTML = '<i class="fas fa-users me-2"></i> Selecionar Aluno por Turma';
        if (subtituloManual) subtituloManual.innerHTML = '<i class="fas fa-info-circle"></i> Selecione uma turma e clique no aluno para atendê-lo diretamente.';
    }
}

function concluirCapturaColetivo() {
    if (__alunosColetivo.length === 0) {
        notificar('⚠️ Adicione ou escaneie pelo menos um aluno antes de concluir.', 'warning');
        return;
    }

    const telaCaptura = safeGet('telaCapturaColetivo');
    if (telaCaptura) telaCaptura.style.display = 'block';

    const formRegistro = safeGet('formRegistro');
    if (formRegistro) formRegistro.style.display = 'block';

    const btnConcluir = document.querySelector('#telaCapturaColetivo .btn-success');
    if (btnConcluir) {
        btnConcluir.innerHTML = '<i class="fas fa-edit"></i> Editar Seleção';
        btnConcluir.classList.remove('btn-success');
        btnConcluir.classList.add('btn-outline-primary');
        btnConcluir.onclick = reabrirCapturaColetivo;
    }

    const aviso = safeGet('avisoColetivoVazio');
    if (aviso) aviso.style.display = 'none';

    if (formRegistro) {
        setTimeout(() => formRegistro.scrollIntoView({ behavior: 'smooth', block: 'start' }), 300);
    }

    notificar(`✅ ${__alunosColetivo.length} aluno(s) prontos para o atendimento.`, 'success');
}

function reabrirCapturaColetivo() {
    const btn = document.querySelector('#telaCapturaColetivo .btn-outline-primary');
    if (btn) {
        btn.innerHTML = '<i class="fas fa-check-circle"></i> Concluir Leitura';
        btn.classList.remove('btn-outline-primary');
        btn.classList.add('btn-success');
        btn.onclick = concluirCapturaColetivo;
    }
    const formRegistro = safeGet('formRegistro');
    if (formRegistro) formRegistro.style.display = 'none';

    const telaCaptura = safeGet('telaCapturaColetivo');
    if (telaCaptura) telaCaptura.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

window.concluirCapturaColetivo = concluirCapturaColetivo;

function adicionarAlunoColetivo(id, nome, turma, matricula, foto) {
    if (__alunosColetivo.some(a => String(a.id) === String(id))) {
        notificar('⚠️ Este aluno já foi adicionado', 'warning');
        return;
    }
    __alunosColetivo.push({ id: String(id), nome, matricula, turma, fotoPerfil: foto });
    renderizarAlunosColetivo();
    filtrarAlunosManual();

    const aviso = safeGet('avisoColetivoVazio');
    if (aviso) aviso.style.display = __alunosColetivo.length > 0 ? 'none' : 'block';

    notificar(`✅ ${nome} adicionado!`, 'success');
}

function renderizarAlunosColetivo() {
    const container = safeGet('listaAlunosColetivo');
    const contador = safeGet('contadorAlunosColetivo');
    if (contador) contador.textContent = __alunosColetivo.length;
    window.desenharAssinaturasColetivo?.(); // caixinha de assinatura de cada aluno
    if (!container) return;

    if (__alunosColetivo.length === 0) {
        container.innerHTML = `<div style="width: 100%; text-align: center; padding: 15px; color: #94a3b8; font-size: 13px; border: 1px dashed #cbd5e0; border-radius: 10px;">
            <i class="fas fa-user-plus" style="font-size: 24px; display: block; margin-bottom: 5px; color: #cbd5e1;"></i>
            Nenhum aluno selecionado ainda
        </div>`;
        return;
    }

    container.innerHTML = __alunosColetivo.map(a => `
        <div class="aluno-coletivo-chip" style="display: inline-flex; align-items: center; gap: 8px; background: white; border: 1px solid #bae6fd; border-radius: 20px; padding: 6px 10px 6px 6px; font-size: 13px; color: #075985; box-shadow: 0 1px 3px rgba(0,0,0,0.05);">
            <img src="${a.fotoPerfil || gerarAvatarSVG(a.nome)}" style="width: 26px; height: 26px; border-radius: 50%; object-fit: cover;" onerror="this.onerror=null; this.src='${gerarAvatarSVG(a.nome)}'">
            <div style="display: flex; flex-direction: column; line-height: 1.2;">
                <span style="font-weight: 600; font-size: 12px;">${escapeHTML(a.nome)}</span>
                <span style="font-size: 10px; color: #64748b;">${escapeHTML(a.turma || '-')}</span>
            </div>
            <button type="button" onclick="removerAlunoColetivo('${escapeHTML(a.id)}')" style="background: #fee2e2; border: none; width: 20px; height: 20px; border-radius: 50%; color: #dc2626; cursor: pointer; display: flex; align-items: center; justify-content: center; font-size: 10px; margin-left: 4px;">
                <i class="fas fa-times"></i>
            </button>
        </div>
    `).join('');
}

function removerAlunoColetivo(alunoId) {
    __alunosColetivo = __alunosColetivo.filter(a => String(a.id) !== String(alunoId));
    renderizarAlunosColetivo();
    filtrarAlunosManual();

    const aviso = safeGet('avisoColetivoVazio');
    if (aviso) aviso.style.display = __alunosColetivo.length === 0 ? 'block' : 'none';
}

async function registrarOcorrenciaColetivo() {
    if (__alunosColetivo.length === 0) { notificar('Adicione pelo menos um aluno', 'error'); return; }
    if (__tiposSelecionados.length === 0) { notificar('Selecione pelo menos um tipo de tarefa', 'error'); return; }
    const descricao = (safeGet('descricao')?.value || '').trim();
    if (!descricao) { notificar('Descreva o ocorrido', 'error'); return; }

    const semParticipante = __participantesAtendimento.find(p => p.precisaAssinatura && !p.assinaturaCapturada);
    if (semParticipante) {
        notificar(`⚠️ Aguardando assinatura de ${semParticipante.usuarioNome}`, 'warning');
        return reabrirModalAssinaturaParticipante(semParticipante.id);
    }

    const semAssinatura = window.assinaturaColetivo?.pendente();
    if (semAssinatura) {
        notificar(`⚠️ Aguardando a assinatura de ${semAssinatura.nome}`, 'warning');
        return window.assinaturaColetivo.abrir(semAssinatura.id);
    }

    const btn = document.querySelector('#formRegistro .btn-primary-custom');
    if (btn) btn.disabled = true;

    try {
        const participantesEnvio = __participantesAtendimento.map(p => ({
            usuarioId: p.usuarioId, usuarioNome: p.usuarioNome,
            usuarioMatricula: p.usuarioMatricula, usuarioFoto: p.usuarioFoto,
            tipo: p.tipo, tipoLabel: p.tipoLabel,
            turma: p.usuarioTurma || null, eixo: p.usuarioEixo || null,
            filtroValor: p.filtroValor, precisaAssinatura: p.precisaAssinatura,
            assinaturaBase64: p.assinaturaCapturada || null, sessaoId: p.sessaoId
        }));

        const comum = {
            tiposTarefa: __tiposSelecionados,
            descricao,
            observacoes: safeGet('observacoes')?.value || '',
            gravidade: safeGet('gravidade')?.value || 'media',
            prioridade: safeGet('prioridade')?.value || 'normal',
            detalhes: coletarDetalhes(),
            precisaAssinatura: false,
            participantes: participantesEnvio
        };

        // um registro por aluno, cada um só com a própria assinatura
        const falhas = [];
        let total = 0;
        for (const aluno of [...__alunosColetivo]) {
            try {
                const response = await fetch('/api/supervisao/registrar', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
                    body: JSON.stringify({ ...comum, alunoId: aluno.id, assinaturaAlunoBase64: window.assinaturaColetivo?.obter(aluno.id) || '' })
                });
                const data = await response.json();
                if (!data.success) throw new Error(data.error || 'Erro ao registrar');
                total++;
                removerAlunoColetivo(aluno.id); // quem falhar continua na lista para tentar de novo
            } catch (e) {
                falhas.push(`${aluno.nome}: ${e.message}`);
            }
        }

        if (falhas.length) {
            mostrarToastConcluido(`⚠️ ${total} registrado(s). Falhou: ${falhas.join('; ')}`, 'error', 9000);
        } else {
            limparRascunho();
            mostrarToastConcluido(`✅ ${total} atendimento(s) registrado(s)`, 'success');
            limparTela();
        }
        carregarAtendimentosAtivos();
        carregarDashboard();
        carregarLembretes(true);
    } catch (error) {
        notificar('Erro ao registrar coletivo', 'error');
    } finally {
        if (btn) btn.disabled = false;
    }
}

window.registrarOcorrenciaColetivo = registrarOcorrenciaColetivo;

window.toggleAtendimentoColetivo = toggleAtendimentoColetivo;

window.adicionarAlunoColetivo = adicionarAlunoColetivo;

window.removerAlunoColetivo = removerAlunoColetivo;

window.reabrirCapturaColetivo = reabrirCapturaColetivo;