// frontend/js/enfermaria/detalhe.js (extraído de enfermaria.js)

// ============================================
// 👁️ VER ATENDIMENTO (MODAL)
// ============================================
async function verAtendimento(atendimentoId) {
    if (!atendimentoId) return;
    
    try {
        const response = await fetch(`/api/enfermaria/atendimento/${atendimentoId}`, {
            headers: { 'Authorization': `Bearer ${token}` }
        });
        const data = await response.json();
        
        if (!data.success || !data.atendimento) {
            if(typeof window.mostrarToast === 'function') window.mostrarToast('Erro ao carregar atendimento');
            return;
        }
        
        const a = data.atendimento;
        const estaMascarado = a._mascarado === true;
        
        let avisoMascarado = '';
        if (estaMascarado) {
            avisoMascarado = `
                <div style="background: #fef3c7; border-left: 4px solid #f59e0b; padding: 14px 16px; border-radius: 10px; margin-bottom: 16px;">
                    <div style="display: flex; align-items: center; gap: 12px;">
                        <i class="fas fa-lock" style="color: #d97706; font-size: 22px;"></i>
                        <div>
                            <strong style="color: #92400e; font-size: 15px;">Conteúdo Protegido</strong>
                            <p style="margin: 4px 0 0; font-size: 13px; color: #92400e; line-height: 1.4;">
                                Este atendimento foi registrado por <strong>${escapeHTML(a.entrada?.registradoPorNome || 'outro profissional')}</strong>.
                                Por questões de privacidade, apenas o profissional responsável pode visualizar ou editar o conteúdo.
                            </p>
                        </div>
                    </div>
                </div>
            `;
        }
        
        const oldModal = safeGet('modalVerAtendimento');
        if (oldModal) oldModal.remove();
        
        const modalHtml = `
            <div class="modal fade" id="modalVerAtendimento" tabindex="-1">
                <div class="modal-dialog modal-lg modal-dialog-scrollable">
                    <div class="modal-content">
                        <div class="modal-header" style="background: linear-gradient(135deg, #0891b2, #06b6d4); color: white;">
                            <h5 class="modal-title"><i class="fas fa-eye"></i> Detalhes do Atendimento</h5>
                            <button type="button" class="btn-close btn-close-white" data-bs-dismiss="modal"></button>
                        </div>
                        <div class="modal-body detalhe-atendimento">
                            ${avisoMascarado}
                            
                            <div style="display: flex; align-items: center; gap: 12px; padding: 12px; background: #f0fdf4; border-radius: 10px; margin-bottom: 16px;">
                                <img src="${a.alunoFoto || gerarAvatarSVG(a.alunoNome)}" 
                                     style="width: 50px; height: 50px; border-radius: 50%;"
                                     onerror="this.onerror=null; this.src='${gerarAvatarSVG(a.alunoNome)}'">
                                <div style="flex: 1;">
                                    <h5 style="margin: 0; color: #065f46;">${escapeHTML(a.alunoNome)}</h5>
                                    <small style="color: #6b7280;">
                                        <i class="fas fa-id-card"></i> ${escapeHTML(a.alunoMatricula || '-')} • 
                                        <i class="fas fa-graduation-cap"></i> ${escapeHTML(a.alunoTurma || '-')}
                                    </small>
                                </div>
                                <span class="badge" style="background: ${a.status === 'finalizado' ? '#10b981' : '#f59e0b'}; font-size: 12px;">
                                    ${a.status === 'finalizado' ? '✅ Finalizado' : '⏳ Em Atendimento'}
                                </span>
                            </div>
                            
                            <div class="section-title">📌 Informações da Entrada</div>
                            <div class="info-row">
                                <div class="info-label">Data de Entrada:</div>
                                <div class="info-value">${escapeHTML(a.entrada?.dataHoraFormatada || '-')}</div>
                            </div>
                            <div class="info-row">
                                <div class="info-label">Registrado por:</div>
                                <div class="info-value">${escapeHTML(a.entrada?.registradoPorNome || '-')}</div>
                            </div>
                            
                            <div class="section-title">📝 Queixa</div>
                            <div style="background: ${estaMascarado ? '#fef3c7' : '#f9fafb'}; padding: 12px; border-radius: 8px; font-size: 14px; color: ${estaMascarado ? '#92400e' : '#374151'}; line-height: 1.5; font-style: ${estaMascarado ? 'italic' : 'normal'};">
                                ${escapeHTML(a.entrada?.queixa || '-').replace(/\n/g, '<br>')}
                            </div>
                            
                            ${a.entrada?.observacoes ? `
                                <div class="section-title">💬 Observações</div>
                                <div style="background: ${estaMascarado ? '#fef3c7' : '#f9fafb'}; padding: 12px; border-radius: 8px; font-size: 13px; color: ${estaMascarado ? '#92400e' : '#4b5563'}; font-style: ${estaMascarado ? 'italic' : 'normal'};">
                                    ${escapeHTML(a.entrada.observacoes).replace(/\n/g, '<br>')}
                                </div>
                            ` : ''}
                            
                            ${a.saida ? `
                                <div class="section-title">🎯 Resultado / Saída</div>
                                <div class="info-row">
                                    <div class="info-label">Desfecho:</div>
                                    <div class="info-value"><strong>${escapeHTML(a.saida.desfechoTexto || '-')}</strong></div>
                                </div>
                                <div class="info-row">
                                    <div class="info-label">Data da Saída:</div>
                                    <div class="info-value">${escapeHTML(a.saida.dataHoraFormatada || '-')}</div>
                                </div>
                                <div class="info-row">
                                    <div class="info-label">Registrado por:</div>
                                    <div class="info-value">${escapeHTML(a.saida.registradoPorNome || '-')}</div>
                                </div>
                                ${a.saida.observacoes ? `
                                    <div class="info-row">
                                        <div class="info-label">Observações finais:</div>
                                        <div class="info-value" style="${estaMascarado ? 'color: #92400e; font-style: italic;' : ''}">
                                            ${escapeHTML(a.saida.observacoes)}
                                        </div>
                                    </div>
                                ` : ''}
                            ` : ''}
                        </div>
                        <div class="modal-footer">
                            <button type="button" class="btn btn-secondary" data-bs-dismiss="modal">
                                <i class="fas fa-times"></i> Fechar
                            </button>
                            
                            ${!estaMascarado ? `
                                ${a.status === 'em_atendimento' ? `
                                    <button type="button" class="btn btn-warning" onclick="fecharVerAtendimento(); editarAtendimento('${a.id}')">
                                        <i class="fas fa-edit"></i> Editar
                                    </button>
                                    <button type="button" class="btn btn-success" onclick="fecharVerAtendimento(); finalizarAtendimentoAtivo('${a.alunoId}')">
                                        <i class="fas fa-check"></i> Finalizar
                                    </button>
                                ` : ''}
                            ` : `
                                <span class="badge" style="background: #fef3c7; color: #92400e; padding: 10px 16px; font-size: 13px;">
                                    <i class="fas fa-lock"></i> Ações disponíveis apenas para o profissional responsável
                                </span>
                            `}
                        </div>
                    </div>
                </div>
            </div>
        `;
        
        document.body.insertAdjacentHTML('beforeend', modalHtml);
        const modal = new bootstrap.Modal(safeGet('modalVerAtendimento'));
        modal.show();
        
    } catch (error) {
        console.error('Erro ao ver atendimento:', error);
        if(typeof window.mostrarToast === 'function') window.mostrarToast('Erro ao carregar detalhes do atendimento');
    }
}

function fecharVerAtendimento() {
    const modal = bootstrap.Modal.getInstance(safeGet('modalVerAtendimento'));
    if (modal) modal.hide();
    setTimeout(() => {
        const el = safeGet('modalVerAtendimento');
        if (el) el.remove();
    }, 300);
}
