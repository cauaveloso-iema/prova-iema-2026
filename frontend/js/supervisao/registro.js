// frontend/js/supervisao/registro.js (extraído de supervisao.js)

// ============================================================================
// REGISTRAR (MÚLTIPLOS TIPOS)
// ============================================================================
async function registrarOcorrencia() {
    if (await aplicarBloqueioAnoRegistro()) return; // ano letivo somente consulta (vale também para o coletivo)
    const checkColetivo = safeGet('supervisaoAtendimentoColetivo');
    if (checkColetivo?.checked) return registrarOcorrenciaColetivo();

    if (__tiposSelecionados.length === 0) { notificar('Selecione pelo menos um tipo de tarefa', 'error'); return; }
    const descricao = (safeGet('descricao')?.value || '').trim();
    if (!descricao) { notificar('Descreva o ocorrido', 'error'); return; }
    if (!currentAluno || !currentAluno.id) { notificar('Nenhum aluno selecionado', 'error'); return; }

    const precisaAssinatura = !!safeGet('supervisaoNecessitaAssinatura')?.checked;
    const assinaturaBase64 = estadoSessaoAssinatura.supervisao?.assinaturaCapturada || '';

    if (precisaAssinatura && !assinaturaBase64) {
        mostrarToastConcluido('⚠️ Aguardando assinatura! O responsável ainda não assinou o QR Code.', 'warning');
        reabrirModalAssinaturaQR();
        return;
    }

    const participantesPendentes = __participantesAtendimento.filter(p => p.precisaAssinatura && !p.assinaturaCapturada);
    if (participantesPendentes.length > 0) {
        const nomes = participantesPendentes.map(p => p.usuarioNome).join(', ');
        mostrarToastConcluido(`⚠️ Aguardando assinatura de: ${nomes}`, 'warning');
        reabrirModalAssinaturaParticipante(participantesPendentes[0].id);
        return;
    }

    if (window.assinaturaAlunoSup?.falta()) {
        mostrarToastConcluido('⚠️ Falta a assinatura do aluno', 'warning');
        return window.assinaturaAlunoSup.abrir();
    }

    const btn = document.querySelector('#formRegistro .btn-primary-custom');
    if (btn) btn.disabled = true;

    try {
        const participantesEnvio = __participantesAtendimento.map(p => ({
            usuarioId: p.usuarioId, usuarioNome: p.usuarioNome, usuarioMatricula: p.usuarioMatricula,
            usuarioFoto: p.usuarioFoto, tipo: p.tipo, tipoLabel: p.tipoLabel,
            turma: p.usuarioTurma || null, eixo: p.usuarioEixo || null, filtroValor: p.filtroValor,
            precisaAssinatura: p.precisaAssinatura, assinaturaBase64: p.assinaturaCapturada || null, sessaoId: p.sessaoId
        }));

        const response = await fetch('/api/supervisao/registrar', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
            body: JSON.stringify({
                alunoId: currentAluno.id, tiposTarefa: __tiposSelecionados, descricao,
                observacoes: safeGet('observacoes')?.value || '',
                gravidade: safeGet('gravidade')?.value || 'media',
                prioridade: safeGet('prioridade')?.value || 'normal',
                detalhes: coletarDetalhes(), precisaAssinatura: precisaAssinatura,
                assinaturaBase64: assinaturaBase64, participantes: participantesEnvio,
                assinaturaAlunoBase64: window.assinaturaAlunoSup?.obter() || ''
            })
        });
        const data = await response.json();

        if (data.success) {
            // 🆕 Rascunho consumido com sucesso → apaga
            limparRascunho();

            if (assinaturaBase64 && data.atendimento?.id) {
                try {
                    await fetch('/api/supervisao/aplicar-assinatura', {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
                        body: JSON.stringify({ atendimentoId: data.atendimento.id, sessaoId: estadoSessaoAssinatura.supervisao.sessaoId })
                    });
                } catch (e) {}
            }

            const sessaoId = estadoSessaoAssinatura.supervisao.sessaoId;
            if (sessaoId) fetch(`/api/sessoes-assinatura/${sessaoId}`, { method: 'DELETE', headers: { 'Authorization': `Bearer ${token}` } }).catch(() => {});
            pararPollingAssinatura();
            fecharModalAssinaturaQR();
            estadoSessaoAssinatura.supervisao.sessaoId = null;
            estadoSessaoAssinatura.supervisao.assinaturaCapturada = null;

            const bloco = safeGet('supervisaoBlocoAssinaturaInfo');
            if (bloco) bloco.style.display = 'none';

            for (const p of __participantesAtendimento) {
                if (p.sessaoId) fetch(`/api/sessoes-assinatura/${p.sessaoId}`, { method: 'DELETE', headers: { 'Authorization': `Bearer ${token}` } }).catch(() => {});
                if (p.monitoramentoInterval) clearInterval(p.monitoramentoInterval);
            }

            mostrarToastConcluido(`✅ ${data.message}`, 'success');
            finalizarAposSucesso();
        } else {
            notificar('❌ ' + (data.error || 'Erro ao registrar'));
        }
    } catch (error) {
        notificar('Erro: ' + error.message, 'error');
    } finally {
        if (btn) btn.disabled = false;
    }
}

function finalizarAposSucesso() {
    limparTela();
    if (modoAtual === 'automatico') reiniciarScannerAutomatico();
    else carregarAlunosPorTurma();
    carregarAtendimentosAtivos();
    carregarDashboard();
    carregarLembretes(true);
}

function limparTela() {
    safeGet('alunoInfo').style.display = 'none';
    safeGet('formRegistro').style.display = 'none';
    currentAluno = null;
    currentAtendimento = null;
    __tiposSelecionados = [];
    tipoTarefaSelecionado = null;

    const checkColetivo = safeGet('supervisaoAtendimentoColetivo');
    if (checkColetivo) checkColetivo.checked = false;

    const telaCaptura = safeGet('telaCapturaColetivo');
    if (telaCaptura) telaCaptura.style.display = 'none';

    const btnConcluir = document.querySelector('#telaCapturaColetivo .btn-success, #telaCapturaColetivo .btn-outline-primary');
    if (btnConcluir) {
        btnConcluir.innerHTML = '<i class="fas fa-check-circle"></i> Concluir Leitura';
        btnConcluir.classList.remove('btn-outline-primary');
        btnConcluir.classList.add('btn-success');
        btnConcluir.onclick = concluirCapturaColetivo;
    }

    __alunosColetivo = [];
    renderizarAlunosColetivo();

    const avisoColetivo = safeGet('avisoColetivoVazio');
    if (avisoColetivo) avisoColetivo.style.display = 'block';

    const sessaoId = estadoSessaoAssinatura.supervisao.sessaoId;
    if (sessaoId) {
        fetch(`/api/sessoes-assinatura/${sessaoId}`, {
            method: 'DELETE',
            headers: { 'Authorization': `Bearer ${token}` }
        }).catch(() => {});
    }
    pararPollingAssinatura();
    estadoSessaoAssinatura.supervisao.sessaoId = null;
    estadoSessaoAssinatura.supervisao.assinaturaCapturada = null;
    estadoSessaoAssinatura.supervisao.qrCodeDataUrl = null;

    const checkAssinatura = safeGet('supervisaoNecessitaAssinatura');
    if (checkAssinatura) checkAssinatura.checked = false;

    const blocoAssinatura = safeGet('supervisaoBlocoAssinaturaInfo');
    if (blocoAssinatura) {
        blocoAssinatura.style.display = 'none';
        blocoAssinatura.innerHTML = '';
    }

    const modalAssinaturaQR = safeGet('modalAssinaturaQR');
    if (modalAssinaturaQR) {
        const modal = bootstrap.Modal.getInstance(modalAssinaturaQR);
        if (modal) modal.hide();
        setTimeout(() => modalAssinaturaQR.remove(), 300);
    }

    limparParticipantesCompleto();
    window.assinaturaAlunoSup?.limpar();

    const tituloManual = safeGet('tituloModoManual');
    const subtituloManual = safeGet('subtituloModoManual');
    if (tituloManual) tituloManual.innerHTML = '<i class="fas fa-users me-2"></i> Selecionar Aluno por Turma';
    if (subtituloManual) subtituloManual.innerHTML = '<i class="fas fa-info-circle"></i> Selecione uma turma e clique no aluno para atendê-lo diretamente.';

    // esvazia o formulário: senão o salvamento ao sair/atualizar a página recria o rascunho
    safeGet('descricao').value = '';
    safeGet('observacoes').value = '';
    safeGet('gravidade').value = 'media';
    safeGet('prioridade').value = 'normal';
    safeGet('camposEspecificos').innerHTML = '';

    // 🆕 Cancela o rascunho ao sair do formulário
    limparRascunho();
}

window.registrarOcorrencia = registrarOcorrencia;

window.limparTela = limparTela;