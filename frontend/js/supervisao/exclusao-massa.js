// frontend/js/supervisao/exclusao-massa.js (extraído de supervisao.js)

// ============================================================================
// EXCLUSÃO EM MASSA
// ============================================================================
function abrirExclusaoEmMassa() {
    const modalHtml = `
        <div class="modal fade" id="modalExclusaoMassa" tabindex="-1">
            <div class="modal-dialog"><div class="modal-content">
                <div class="modal-header bg-danger text-white">
                    <h5 class="modal-title"><i class="fas fa-exclamation-triangle"></i> Exclusão em Massa</h5>
                    <button type="button" class="btn-close btn-close-white" data-bs-dismiss="modal"></button>
                </div>
                <div class="modal-body">
                    <div class="alert alert-danger">
                        <strong>⚠️ ATENÇÃO!</strong><br>
                        Esta ação é <strong>IRREVERSÍVEL</strong>. Todos os atendimentos que corresponderem aos filtros serão <strong>PERMANENTEMENTE EXCLUÍDOS</strong>.
                    </div>
                    <div class="mb-3">
                        <label class="form-label">Excluir atendimentos finalizados antes de:</label>
                        <input type="date" id="massaDataCorte" class="form-control" value="${new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString().split('T')[0]}">
                        <small class="text-muted">Todos os atendimentos finalizados antes desta data serão excluídos</small>
                    </div>
                    <div class="mb-3">
                        <label class="form-label">Digite "CONFIRMAR" para prosseguir:</label>
                        <input type="text" id="massaConfirmacao" class="form-control" placeholder="Digite CONFIRMAR" autocomplete="off">
                    </div>
                </div>
                <div class="modal-footer">
                    <button type="button" class="btn btn-secondary" data-bs-dismiss="modal">Cancelar</button>
                    <button type="button" class="btn btn-danger" onclick="confirmarExclusaoMassa()">
                        <i class="fas fa-trash-alt"></i> Excluir Definitivamente
                    </button>
                </div>
            </div></div>
        </div>`;
    const old = safeGet('modalExclusaoMassa');
    if (old) old.remove();
    document.body.insertAdjacentHTML('beforeend', modalHtml);
    new bootstrap.Modal(safeGet('modalExclusaoMassa')).show();
}

async function confirmarExclusaoMassa() {
    const dataCorte = safeGet('massaDataCorte')?.value;
    const confirmacao = (safeGet('massaConfirmacao')?.value || '').trim().toUpperCase();

    if (confirmacao !== 'CONFIRMAR') {
        notificar('⚠️ Digite "CONFIRMAR" para prosseguir', 'error');
        return;
    }
    if (!dataCorte) { notificar('⚠️ Selecione uma data de corte', 'error'); return; }

    const modal = bootstrap.Modal.getInstance(safeGet('modalExclusaoMassa'));
    if (modal) modal.hide();

    try {
        const response = await fetch('/api/supervisao/atendimentos/exclusao-massa', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
            body: JSON.stringify({ dataCorte, status: 'finalizado', confirmacao: 'CONFIRMAR' })
        });
        const data = await response.json();
        if (data.success) {
            notificar(`✅ ${data.excluidos || 0} atendimentos excluídos!`, 'success');
            carregarAtendimentosConcluidos(1);
            carregarDashboard();
        } else {
            notificar('❌ ' + (data.error || 'Erro'), 'error');
        }
    } catch (error) {
        notificar('Erro ao excluir em massa', 'error');
    }
}

window.abrirExclusaoEmMassa = abrirExclusaoEmMassa;

window.confirmarExclusaoMassa = confirmarExclusaoMassa;
