// frontend/js/supervisao/finalizar-remarcar.js (extraído de supervisao.js)

// ============================================================================
// FINALIZAR / REMARCAR / EXCLUIR
// ============================================================================
function abrirFinalizacao(atendimentoId) {
    if (!atendimentoId) return;
    const modalHtml = `
        <div class="modal fade" id="modalFinalizar" tabindex="-1">
            <div class="modal-dialog"><div class="modal-content">
                <div class="modal-header" style="background: linear-gradient(135deg, #0ea5e9, #0284c7); color: white;">
                    <h5 class="modal-title"><i class="fas fa-check-circle"></i> Finalizar Atendimento</h5>
                    <button type="button" class="btn-close btn-close-white" data-bs-dismiss="modal"></button>
                </div>
                <div class="modal-body"><p>Selecione o resultado:</p>
                    <div class="d-grid gap-2">
                        <button class="btn btn-outline-success text-start" onclick="confirmarFinalizacao('${atendimentoId}', 'resolvido')">
                            <i class="fas fa-check-circle"></i> <strong>Resolvido</strong><br><small class="text-muted">O caso foi resolvido</small>
                        </button>
                        <button class="btn btn-outline-info text-start" onclick="confirmarFinalizacao('${atendimentoId}', 'em_acompanhamento')">
                            <i class="fas fa-clock"></i> <strong>Em Acompanhamento</strong><br><small class="text-muted">Precisa de acompanhamento contínuo</small>
                        </button>
                        <button class="btn btn-outline-warning text-start" onclick="confirmarFinalizacao('${atendimentoId}', 'reincidente')">
                            <i class="fas fa-redo"></i> <strong>Reincidente</strong><br><small class="text-muted">Já teve ocorrências anteriores</small>
                        </button>
                        <button class="btn btn-outline-secondary text-start" onclick="confirmarFinalizacao('${atendimentoId}', 'encaminhado')">
                            <i class="fas fa-share"></i> <strong>Encaminhado</strong><br><small class="text-muted">Encaminhado para outro setor</small>
                        </button>
                        <button class="btn btn-outline-danger text-start" onclick="confirmarFinalizacao('${atendimentoId}', 'pendente')">
                            <i class="fas fa-hourglass-half"></i> <strong>Pendente</strong><br><small class="text-muted">Aguardando ação</small>
                        </button>
                    </div>
                </div>
            </div></div>
        </div>`;
    const old = safeGet('modalFinalizar');
    if (old) old.remove();
    document.body.insertAdjacentHTML('beforeend', modalHtml);
    new bootstrap.Modal(safeGet('modalFinalizar')).show();
}

async function confirmarFinalizacao(atendimentoId, resultado) {
    if (document.activeElement && document.activeElement.blur) document.activeElement.blur();

    const modalEl = safeGet('modalFinalizar');
    const modal = bootstrap.Modal.getInstance(modalEl);

    if (modal) {
        modalEl.addEventListener('hidden.bs.modal', async function handler() {
            modalEl.removeEventListener('hidden.bs.modal', handler);

            if (resultado === 'em_acompanhamento') {
                const querRemarcar = await confirm('✅ Atendimento marcado como "Em Acompanhamento".\n\n🔄 Deseja REMARCAR este atendimento?\n\n• Sim → Abre formulário de remarcação\n• Não → Apenas finaliza');
                if (querRemarcar) {
                    await finalizarAtendimento(atendimentoId, resultado, true);
                    setTimeout(() => abrirRemarcar(atendimentoId), 500);
                    return;
                }
            }
            await finalizarAtendimento(atendimentoId, resultado, false);
        }, { once: true });
        modal.hide();
    } else {
        await finalizarAtendimento(atendimentoId, resultado, false);
    }
}

async function finalizarAtendimento(atendimentoId, resultado, pularAlerta) {
    try {
        const response = await fetch('/api/supervisao/finalizar', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
            body: JSON.stringify({ atendimentoId, resultado, observacoesFinais: '' })
        });
        const data = await response.json();
        if (data.success) {
            if (!pularAlerta) notificar(`✅ ${data.message}`, 'error');
            carregarAtendimentosAtivos();
            carregarDashboard();
            carregarLembretes(true);
        } else notificar('❌ ' + (data.error || 'Erro'));
    } catch (error) { notificar('Erro ao finalizar', 'error'); }
}

function abrirRemarcar(atendimentoId) {
    if (!atendimentoId) return;
    fecharNotificacoes();
    const hoje = new Date();
    const amanha = new Date(hoje);
    amanha.setDate(amanha.getDate() + 1);
    const dataMin = amanha.toISOString().split('T')[0];
    const modalHtml = `
        <div class="modal fade" id="modalRemarcar" tabindex="-1">
            <div class="modal-dialog"><div class="modal-content">
                <div class="modal-header" style="background: linear-gradient(135deg, #f59e0b, #d97706); color: white;">
                    <h5 class="modal-title"><i class="fas fa-calendar-plus"></i> Remarcar Atendimento</h5>
                    <button type="button" class="btn-close btn-close-white" data-bs-dismiss="modal"></button>
                </div>
                <div class="modal-body">
                    <input type="hidden" id="remarcarAtendimentoId" value="${atendimentoId}">
                    <div class="mb-3"><label class="form-label">Nova Data <span class="text-danger">*</span></label><input type="date" id="remarcarData" class="form-control" min="${dataMin}" value="${dataMin}"></div>
                    <div class="mb-3"><label class="form-label">Horário <span class="text-danger">*</span></label><input type="time" id="remarcarHorario" class="form-control" value="08:00"></div>
                    <div class="mb-3"><label class="form-label">Motivo <span class="text-danger">*</span></label>
                        <select id="remarcarMotivo" class="form-select">
                            <option value="">Selecione...</option>
                            <option value="Aluno ausente">Aluno ausente</option>
                            <option value="Aluno não compareceu">Aluno não compareceu</option>
                            <option value="Profissional indisponível">Profissional indisponível</option>
                            <option value="Necessita mais tempo">Necessita mais tempo</option>
                            <option value="Aguardando documento">Aguardando documento</option>
                            <option value="Aguardando responsável">Aguardando responsável</option>
                            <option value="Outros">Outros</option>
                        </select>
                    </div>
                    <div class="mb-3"><label class="form-label">Observações</label><textarea id="remarcarObservacoes" class="form-control" rows="2"></textarea></div>
                </div>
                <div class="modal-footer">
                    <button type="button" class="btn btn-secondary" data-bs-dismiss="modal">Cancelar</button>
                    <button type="button" class="btn btn-warning" onclick="confirmarRemarcacao()"><i class="fas fa-calendar-check"></i> Remarcar</button>
                </div>
            </div></div>
        </div>`;
    const old = safeGet('modalRemarcar');
    if (old) old.remove();
    document.body.insertAdjacentHTML('beforeend', modalHtml);
    new bootstrap.Modal(safeGet('modalRemarcar')).show();
}

async function confirmarRemarcacao() {
    const atendimentoId = safeGet('remarcarAtendimentoId')?.value;
    const dataRemarcacao = safeGet('remarcarData')?.value;
    const horarioRemarcacao = safeGet('remarcarHorario')?.value;
    const motivoRemarcacao = safeGet('remarcarMotivo')?.value;
    const observacoesRemarcacao = safeGet('remarcarObservacoes')?.value || '';
    if (!dataRemarcacao || !horarioRemarcacao || !motivoRemarcacao) {
        notificar('Preencha todos os campos', 'error');
        return;
    }
    try {
        const response = await fetch('/api/supervisao/remarcar', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
            body: JSON.stringify({ atendimentoId, dataRemarcacao, horarioRemarcacao, motivoRemarcacao, observacoesRemarcacao })
        });
        const ct = response.headers.get('content-type') || '';
        if (!ct.includes('application/json')) { notificar('⚠️ Funcionalidade indisponível no servidor', 'error'); return; }
        const data = await response.json();
        if (data.success) {
            notificar(`✅ ${data.message}`, 'error');
            const modal = bootstrap.Modal.getInstance(safeGet('modalRemarcar'));
            if (modal) modal.hide();
            carregarAtendimentosAtivos();
            carregarLembretes(true);
        } else notificar('❌ ' + (data.error || 'Erro'));
    } catch (error) { notificar('Erro ao remarcar', 'error'); }
}

function abrirFinalizacaoRemarcacao(remarcacaoId) {
    if (!remarcacaoId) return;
    fecharNotificacoes();
    const modalHtml = `
        <div class="modal fade" id="modalFinalizarRemarcacao" tabindex="-1">
            <div class="modal-dialog"><div class="modal-content">
                <div class="modal-header" style="background: linear-gradient(135deg, #0ea5e9, #0284c7); color: white;">
                    <h5 class="modal-title"><i class="fas fa-check-circle"></i> Finalizar Remarcação</h5>
                    <button type="button" class="btn-close btn-close-white" data-bs-dismiss="modal"></button>
                </div>
                <div class="modal-body"><p>O atendimento remarcado foi realizado?</p>
                    <div class="d-grid gap-2">
                        <button class="btn btn-outline-success text-start" onclick="confirmarFinalizacaoRemarcacao('${remarcacaoId}', 'realizado')"><i class="fas fa-check-circle"></i> <strong>Sim, foi realizado</strong></button>
                        <button class="btn btn-outline-warning text-start" onclick="abrirRemarcarPorRemarcacao('${remarcacaoId}')"><i class="fas fa-calendar-plus"></i> <strong>Não, precisa remarcar novamente</strong></button>
                        <button class="btn btn-outline-secondary text-start" onclick="confirmarFinalizacaoRemarcacao('${remarcacaoId}', 'cancelado')"><i class="fas fa-times-circle"></i> <strong>Cancelar</strong></button>
                    </div>
                </div>
            </div></div>
        </div>`;
    const old = safeGet('modalFinalizarRemarcacao');
    if (old) old.remove();
    document.body.insertAdjacentHTML('beforeend', modalHtml);
    new bootstrap.Modal(safeGet('modalFinalizarRemarcacao')).show();
}

async function confirmarFinalizacaoRemarcacao(remarcacaoId, acao) {
    const modal = bootstrap.Modal.getInstance(safeGet('modalFinalizarRemarcacao'));
    if (modal) modal.hide();

    if (acao === 'cancelado') {
        const confirmar = await confirm('Tem certeza que deseja CANCELAR?');
        if (!confirmar) return;
    }

    try {
        const response = await fetch('/api/supervisao/remarcacoes/finalizar', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
            body: JSON.stringify({ remarcacaoId, acao })
        });
        const data = await response.json();
        if (data.success) {
            mostrarToastConcluido(`✅ ${data.message}`, 'success');
            carregarAtendimentosAtivos();
            carregarLembretes(true);
        } else {
            mostrarToastConcluido('❌ ' + (data.error || 'Erro'), 'error');
        }
    } catch (error) {
        mostrarToastConcluido('Erro ao finalizar remarcação', 'error');
    }
}

function abrirRemarcarPorRemarcacao(remarcacaoId) {
    const modal = bootstrap.Modal.getInstance(safeGet('modalFinalizarRemarcacao'));
    if (modal) modal.hide();
    fetch(`/api/supervisao/remarcacoes/${remarcacaoId}`, { headers: { 'Authorization': `Bearer ${token}` } })
        .then(r => r.json())
        .then(data => {
            if (data.success && data.remarcacao?.atendimentoId) abrirRemarcar(data.remarcacao.atendimentoId);
            else notificar('Erro ao carregar dados', 'error');
        })
        .catch(() => notificar('Erro ao carregar dados'));
}

async function excluirAtendimento(atendimentoId) {
    if (!atendimentoId) return;

    const confirmar1 = await confirm('⚠️ Tem certeza que deseja EXCLUIR este atendimento?\n\nEsta ação não pode ser desfeita!');
    if (!confirmar1) return;

    const confirmar2 = await confirm('⚠️ ÚLTIMA CONFIRMAÇÃO!\n\nTodos os dados serão perdidos permanentemente.');
    if (!confirmar2) return;

    try {
        const response = await fetch(`/api/supervisao/atendimento/${atendimentoId}`, {
            method: 'DELETE',
            headers: { 'Authorization': `Bearer ${token}` }
        });
        const data = await response.json();
        if (data.success) {
            mostrarToastConcluido('✅ Atendimento excluído!', 'success');
            carregarAtendimentosAtivos();
            carregarDashboard();
            carregarLembretes(true);
            carregarAtendimentosConcluidos(__concluidosPaginaAtual);
        } else {
            if (data.code === 'ADMIN_NAO_CRIADOR') {
                mostrarNotificacaoInterna('🔒 Acesso restrito\n\n' + data.error, 'warning');
            } else {
                mostrarToastConcluido('❌ ' + (data.error || 'Erro'), 'error');
            }
        }
    } catch (error) {
        mostrarToastConcluido('Erro ao excluir', 'error');
    }
}

window.abrirFinalizacao = abrirFinalizacao;

window.confirmarFinalizacao = confirmarFinalizacao;

window.abrirRemarcar = abrirRemarcar;

window.confirmarRemarcacao = confirmarRemarcacao;

window.abrirFinalizacaoRemarcacao = abrirFinalizacaoRemarcacao;

window.confirmarFinalizacaoRemarcacao = confirmarFinalizacaoRemarcacao;

window.abrirRemarcarPorRemarcacao = abrirRemarcarPorRemarcacao;

window.excluirAtendimento = excluirAtendimento;
