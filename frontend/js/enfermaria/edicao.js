// frontend/js/enfermaria/edicao.js (extraído de enfermaria.js)

// ============================================
// ✏️ EDITAR ATENDIMENTO
// ============================================
async function editarAtendimento(atendimentoId) {
    if (!atendimentoId) return;
    
    try {
        const response = await fetchComRetry(`/api/enfermaria/atendimento/${atendimentoId}`, { headers: { 'Authorization': `Bearer ${token}` } }, 15000);
        const data = await response.json();
        
        if (!data.success || !data.atendimento) {
            if(typeof window.mostrarToast === 'function') window.mostrarToast('Erro ao carregar atendimento');
            return;
        }
        
        const a = data.atendimento;
        const estaMascarado = a._mascarado === true;
        
        if (estaMascarado) {
            if(typeof window.mostrarToast === 'function') window.mostrarToast('🔒 Este atendimento foi criado por outro profissional. Você não pode editá-lo.');
            return;
        }
        
        const dataEntradaObj = new Date(a.entrada.dataHora);
        const offsetEntrada = dataEntradaObj.getTimezoneOffset() * 60000;
        const dataEntradaLocal = new Date(dataEntradaObj.getTime() - offsetEntrada);
        const dataEntradaValue = dataEntradaLocal.toISOString().slice(0, 16);
        
        let dataSaidaValue = '';
        if (a.saida && a.saida.dataHora) {
            const dataSaidaObj = new Date(a.saida.dataHora);
            const offsetSaida = dataSaidaObj.getTimezoneOffset() * 60000;
            const dataSaidaLocal = new Date(dataSaidaObj.getTime() - offsetSaida);
            dataSaidaValue = dataSaidaLocal.toISOString().slice(0, 16);
        }
        
        const oldModal = safeGet('modalEditarAtendimento');
        if (oldModal) oldModal.remove();
        
        const blocoSaida = a.status === 'finalizado' ? `
            <hr>
            <h6 class="mb-3"><i class="fas fa-sign-out-alt"></i> Dados da Saída</h6>
            
            <div class="mb-3">
                <label class="form-label">
                    <i class="fas fa-calendar-alt me-1"></i> Data/Hora da Saída <span class="text-danger">*</span>
                </label>
                <input type="datetime-local" id="editarDataSaida" class="form-control" value="${dataSaidaValue}" required>
            </div>
            
            <div class="mb-3">
                <label class="form-label">Observações da Saída</label>
                <textarea id="editarObservacoesSaida" class="form-control" rows="3">${escapeHTML(a.saida?.observacoes || '')}</textarea>
            </div>
        ` : '';
        
        const modalHtml = `
            <div class="modal fade" id="modalEditarAtendimento" tabindex="-1">
                <div class="modal-dialog modal-lg modal-dialog-scrollable">
                    <div class="modal-content">
                        <div class="modal-header" style="background: linear-gradient(135deg, #f59e0b, #d97706); color: white;">
                            <h5 class="modal-title"><i class="fas fa-edit"></i> Editar Atendimento</h5>
                            <button type="button" class="btn-close btn-close-white" data-bs-dismiss="modal"></button>
                        </div>
                        <div class="modal-body">
                            <input type="hidden" id="editarAtendimentoId" value="${atendimentoId}">
                            
                            <div style="display: flex; align-items: center; gap: 12px; padding: 12px; background: #fffbeb; border-radius: 10px; margin-bottom: 16px;">
                                <img src="${a.alunoFoto || gerarAvatarSVG(a.alunoNome)}" 
                                     style="width: 50px; height: 50px; border-radius: 50%;"
                                     onerror="this.onerror=null; this.src='${gerarAvatarSVG(a.alunoNome)}'">
                                <div style="flex: 1;">
                                    <strong>${escapeHTML(a.alunoNome)}</strong><br>
                                    <small class="text-muted">${escapeHTML(a.alunoMatricula || '-')} • ${escapeHTML(a.alunoTurma || '-')}</small>
                                </div>
                            </div>
                            
                            <h6 class="mb-3"><i class="fas fa-sign-in-alt"></i> Dados da Entrada</h6>
                            
                            <div class="mb-3">
                                <label class="form-label">Data/Hora da Entrada <span class="text-danger">*</span></label>
                                <input type="datetime-local" id="editarDataEntrada" class="form-control" value="${dataEntradaValue}" required>
                            </div>
                            
                            <div class="mb-3">
                                <label class="form-label">Queixa / Motivo <span class="text-danger">*</span></label>
                                <textarea id="editarQueixa" class="form-control" rows="4">${escapeHTML(a.entrada.queixa || '')}</textarea>
                            </div>
                            
                            <div class="mb-3">
                                <label class="form-label">Observações</label>
                                <textarea id="editarObservacoes" class="form-control" rows="3">${escapeHTML(a.entrada.observacoes || '')}</textarea>
                            </div>
                            
                            ${blocoSaida}
                        </div>
                        <div class="modal-footer">
                            <button type="button" class="btn btn-secondary" data-bs-dismiss="modal">Cancelar</button>
                            <button type="button" class="btn btn-warning" onclick="salvarEdicaoAtendimento()">
                                <i class="fas fa-save"></i> Salvar Alterações
                            </button>
                        </div>
                    </div>
                </div>
            </div>
        `;
        
        document.body.insertAdjacentHTML('beforeend', modalHtml);
        const modal = new bootstrap.Modal(safeGet('modalEditarAtendimento'));
        modal.show();
        
    } catch (error) {
        console.error('Erro ao editar atendimento:', error);
        if(typeof window.mostrarToast === 'function') window.mostrarToast('Erro ao carregar atendimento para edição');
    }
}

async function salvarEdicaoAtendimento() {
    const atendimentoId = safeGet('editarAtendimentoId')?.value;
    const queixa = safeGet('editarQueixa')?.value.trim();
    const observacoes = safeGet('editarObservacoes')?.value || '';
    const dataEntradaInput = safeGet('editarDataEntrada')?.value;
    
    const dataSaidaInput = safeGet('editarDataSaida')?.value || null;
    const observacoesSaida = safeGet('editarObservacoesSaida')?.value || null;
    
    if (!queixa) {
        if(typeof window.mostrarToast === 'function') window.mostrarToast('A queixa é obrigatória');
        return;
    }
    
    if (!dataEntradaInput) {
        if(typeof window.mostrarToast === 'function') window.mostrarToast('A data de entrada é obrigatória');
        return;
    }
    
    const dataEntrada = new Date(dataEntradaInput);
    
    if (dataEntrada > new Date()) {
        if(typeof window.mostrarToast === 'function') window.mostrarToast('⚠️ A data de entrada não pode ser no futuro');
        return;
    }
    
    let dataSaidaISO = null;
    if (dataSaidaInput) {
        const dataSaida = new Date(dataSaidaInput);
        if (dataSaida > new Date()) {
            if(typeof window.mostrarToast === 'function') window.mostrarToast('⚠️ A data de saída não pode ser no futuro');
            return;
        }
        if (dataSaida < dataEntrada) {
            if(typeof window.mostrarToast === 'function') window.mostrarToast('⚠️ A data de saída não pode ser anterior à data de entrada');
            return;
        }
        dataSaidaISO = dataSaida.toISOString();
    }
    
    try {
        const body = {
            queixa,
            observacoes,
            dataEntrada: dataEntrada.toISOString()
        };
        
        if (dataSaidaISO) body.dataSaida = dataSaidaISO;
        if (observacoesSaida !== null) body.observacoesSaida = observacoesSaida;
        
        const response = await fetch(`/api/enfermaria/atendimento/${atendimentoId}`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
            body: JSON.stringify(body)
        });
        
        const data = await response.json();
        
        if (data.success) {
            if(typeof window.mostrarToast === 'function') window.mostrarToast('✅ Atendimento atualizado com sucesso!');
            const modal = bootstrap.Modal.getInstance(safeGet('modalEditarAtendimento'));
            if (modal) modal.hide();
            setTimeout(() => safeGet('modalEditarAtendimento')?.remove(), 300);
            
            carregarAtendimentosAtivos();
            carregarAtendimentosRecentes(1, true);
            carregarDashboard();
        } else {
            if(typeof window.mostrarToast === 'function') window.mostrarToast('❌ ' + (data.error || 'Erro ao salvar'));
        }
    } catch (error) {
        console.error('Erro:', error);
        if(typeof window.mostrarToast === 'function') window.mostrarToast('Erro ao salvar alterações');
    }
}
