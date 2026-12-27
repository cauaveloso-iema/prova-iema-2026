// frontend/js/psicologia/atendimento-ver.js
// Funções globais extraídas de psicologia.js (continuam acessíveis pelo onclick do HTML).

// ============================================
// VER ATENDIMENTO (MODAL)
// ============================================
async function verAtendimento(atendimentoId) {
    if (!atendimentoId) return;
    fecharNotificacoes();

    try {
        const response = await fetch(`/api/psicologia/atendimento/${atendimentoId}`, { headers: { 'Authorization': `Bearer ${token}` } });
        const data = await response.json();
        if (!data.success || !data.atendimento) { mostrarToastConcluido('Erro ao carregar atendimento', 'error'); return; }
        const a = data.atendimento;
        const estaMascarado = a._mascarado === true;

        let detalhesHTML = '';
        if (a.detalhes && Object.keys(a.detalhes).length > 0) {
            const detalhesMap = {
                tipoEscuta: 'Tipo de Escuta', duracaoEscuta: 'Duração (min)', tipoCrise: 'Tipo de Crise', acoesTomadas: 'Ações Tomadas', encaminhamentoEmergencial: 'Encaminhamento', nomeAtividade: 'Nome da Atividade', participantesAtividade: 'Participantes', localAtividade: 'Local', duracaoAtividade: 'Duração (min)', temaAcao: 'Tema', publicoAlvo: 'Público Alvo', localAcao: 'Local', temaSocioemocional: 'Tema Socioemocional', tipoAtividadeCultural: 'Tipo Cultural', parceria: 'Parcerias', tipoTarefaOutros: 'Especificação', providenciasTomadas: 'Providências', proximosPassos: 'Próximos Passos', contextoFamiliar: 'Contexto Familiar', historicoAnterior: 'Histórico Anterior'
            };
            detalhesHTML = '<div class="section-title">📋 Detalhes</div>';
            Object.entries(a.detalhes).forEach(([key, value]) => {
                if (!value || (Array.isArray(value) && value.length === 0)) return;
                const label = detalhesMap[key] || key;
                const valor = Array.isArray(value) ? value.join(', ') : value;
                detalhesHTML += `<div class="info-row"><div class="info-label">${escapeHTML(label)}:</div><div class="info-value">${escapeHTML(String(valor))}</div></div>`;
            });
        }

        let assinaturaHTML = '';
        if (!estaMascarado && a.entrada?.temAssinatura && a.entrada?.assinaturaBase64) {
            assinaturaHTML = `<div class="section-title">✍️ Assinatura do Responsável</div><div class="assinatura-preview"><img src="${a.entrada.assinaturaBase64}" alt="Assinatura"></div>`;
        }

        let remarcacoesHTML = '';
        if (a.remarcacoes && a.remarcacoes.length > 0) {
            remarcacoesHTML = '<div class="section-title">📅 Histórico de Remarcações</div>';
            a.remarcacoes.forEach((r, idx) => {
                const statusLabel = { 'pendente': '⏳ Pendente', 'realizado': '✅ Realizado', 'cancelado': '❌ Cancelado' }[r.status] || r.status;
                remarcacoesHTML += `<div style="background: #f9fafb; padding: 10px; border-radius: 8px; margin-bottom: 8px;"><div style="display: flex; justify-content: space-between; margin-bottom: 4px;"><strong style="color: #0d9488;">#${idx + 1} - ${statusLabel}</strong><small style="color: #6b7280;">${formatarDataBR(r.dataRemarcacao)} às ${r.horarioRemarcacao}</small></div><div style="font-size: 13px; color: #4b5563;"><strong>Motivo:</strong> ${escapeHTML(r.motivoRemarcacao || '-')}</div>${r.observacoesRemarcacao ? `<div style="font-size: 12px; color: #6b7280; margin-top: 4px;">${escapeHTML(r.observacoesRemarcacao)}</div>` : ''}</div>`;
            });
        }

        if (!estaMascarado && a.entrada?.assinaturaAlunoBase64) {
            assinaturaHTML += `<div class="section-title">✍️ Assinatura do Aluno</div><div class="assinatura-preview"><img src="${escapeHTML(a.entrada.assinaturaAlunoBase64)}" alt="Assinatura do aluno"></div>`;
        }

        const participantesHTML = (a.entrada?.participantes || []).length
            ? '<div class="section-title">👥 Participantes</div>' + a.entrada.participantes.map(p =>
                `<div class="info-row"><div class="info-label">${escapeHTML(p.usuarioNome)} (${escapeHTML(p.tipoLabel)})</div><div class="info-value">${!estaMascarado && p.assinaturaBase64 ? `<img src="${escapeHTML(p.assinaturaBase64)}" alt="Assinatura" style="max-height:50px">` : 'Sem assinatura visível'}</div></div>`
            ).join('')
            : '';

        const oldModal = safeGet('modalVerAtendimento');
        if (oldModal) oldModal.remove();

        const modalHtml = `
            <div class="modal fade" id="modalVerAtendimento" tabindex="-1">
                <div class="modal-dialog modal-lg modal-dialog-scrollable">
                    <div class="modal-content">
                        <div class="modal-header" style="background: linear-gradient(135deg, #14b8a6, #0d9488); color: white;">
                            <h5 class="modal-title"><i class="fas fa-eye"></i> Detalhes do Atendimento</h5>
                            <button type="button" class="btn-close btn-close-white" data-bs-dismiss="modal"></button>
                        </div>
                        <div class="modal-body detalhe-atendimento">
                            <div style="display: flex; align-items: center; gap: 12px; padding: 12px; background: #f0fdfa; border-radius: 10px; margin-bottom: 16px;">
                                <img src="${gerarAvatarSVG(a.alunoNome)}" style="width: 50px; height: 50px; border-radius: 50%;" alt="">
                                <div style="flex: 1;">
                                    <h5 style="margin: 0; color: #0f766e;">${escapeHTML(a.alunoNome)}</h5>
                                    <small style="color: #6b7280;"><i class="fas fa-id-card"></i> ${escapeHTML(a.alunoMatricula || '-')} • <i class="fas fa-graduation-cap"></i> ${escapeHTML(a.alunoTurma || '-')}</small>
                                </div>
                                <span class="badge" style="background: #14b8a6; font-size: 12px;">${escapeHTML(a.tipoTarefaLabel)}</span>
                            </div>
                            ${estaMascarado ? `<div style="background: #fef3c7; border-left: 4px solid #f59e0b; padding: 14px 16px; border-radius: 10px; margin-bottom: 16px;"><div style="display: flex; align-items: center; gap: 12px;"><i class="fas fa-lock" style="color: #d97706; font-size: 22px;"></i><div><strong style="color: #92400e; font-size: 15px;">Conteúdo Protegido</strong><p style="margin: 4px 0 0; font-size: 13px; color: #92400e; line-height: 1.4;">Este atendimento foi registrado por <strong>${escapeHTML(a.entrada?.registradoPorNome || 'outro profissional')}</strong>.</p></div></div></div>` : ''}
                            <div class="section-title">📌 Informações</div>
                            <div class="info-row"><div class="info-label">Status:</div><div class="info-value"><span class="badge" style="background: ${a.status === 'finalizado' ? '#10b981' : '#f59e0b'};">${a.status === 'finalizado' ? '✅ Finalizado' : '⏳ Em Andamento'}</span></div></div>
                            <div class="info-row"><div class="info-label">Prioridade:</div><div class="info-value"><span class="badge" style="background: ${a.prioridade === 'urgente' ? '#dc2626' : a.prioridade === 'alta' ? '#f59e0b' : '#3b82f6'};">${escapeHTML(a.prioridade || 'normal').toUpperCase()}</span></div></div>
                            <div class="info-row"><div class="info-label">Gravidade:</div><div class="info-value">${escapeHTML(a.entrada?.gravidade || 'media').toUpperCase()}</div></div>
                            <div class="info-row"><div class="info-label">Data de Entrada:</div><div class="info-value">${a.entrada?.dataHoraFormatada || '-'}</div></div>
                            <div class="info-row"><div class="info-label">Registrado por:</div><div class="info-value">${escapeHTML(a.entrada?.registradoPorNome || '-')}</div></div>
                            <div class="section-title">📝 Descrição</div>
                            <div style="background: ${estaMascarado ? '#fef3c7' : '#f9fafb'}; padding: 12px; border-radius: 8px; font-size: 14px; color: ${estaMascarado ? '#92400e' : '#374151'}; line-height: 1.5; font-style: ${estaMascarado ? 'italic' : 'normal'};">${escapeHTML(a.entrada?.descricao || '-').replace(/\n/g, '<br>')}</div>
                            ${a.entrada?.observacoes ? `<div class="section-title">💬 Observações</div><div style="background: ${estaMascarado ? '#fef3c7' : '#f9fafb'}; padding: 12px; border-radius: 8px; font-size: 13px; color: ${estaMascarado ? '#92400e' : '#4b5563'}; font-style: ${estaMascarado ? 'italic' : 'normal'};">${escapeHTML(a.entrada.observacoes).replace(/\n/g, '<br>')}</div>` : ''}
                            ${detalhesHTML} ${assinaturaHTML} ${participantesHTML} ${remarcacoesHTML}
                            ${a.saida ? `<div class="section-title">🎯 Resultado</div><div class="info-row"><div class="info-label">Resultado:</div><div class="info-value"><strong>${escapeHTML(a.saida.resultadoTexto || a.saida.resultado)}</strong></div></div><div class="info-row"><div class="info-label">Data de Saída:</div><div class="info-value">${a.saida.dataHoraFormatada || '-'}</div></div>${a.saida.observacoesFinais ? `<div class="info-row"><div class="info-label">Obs. Finais:</div><div class="info-value">${escapeHTML(a.saida.observacoesFinais)}</div></div>` : ''}` : ''}
                        </div>
                        <div class="modal-footer">
                            <button type="button" class="btn btn-secondary" data-bs-dismiss="modal"><i class="fas fa-times"></i> Fechar</button>
                            ${!estaMascarado ? `<button type="button" class="btn btn-info" onclick="imprimirAtendimento('${a.id}')"><i class="fas fa-print"></i> Imprimir</button>${a.status === 'em_andamento' ? `<button type="button" class="btn btn-secondary" onclick="fecharVerAtendimento(); abrirEditarAtendimento('${a.id}')"><i class="fas fa-edit"></i> Editar</button><button type="button" class="btn btn-warning" onclick="fecharVerAtendimento(); abrirRemarcar('${a.id}')"><i class="fas fa-calendar-plus"></i> Remarcar</button><button type="button" class="btn btn-success" onclick="fecharVerAtendimento(); abrirFinalizacao('${a.id}')"><i class="fas fa-check"></i> Finalizar</button>` : ''}` : `<span class="badge" style="background: #fef3c7; color: #92400e; padding: 10px 16px; font-size: 13px;"><i class="fas fa-lock"></i> Ações disponíveis apenas para o profissional responsável</span>`}
                        </div>
                    </div>
                </div>
            </div>
        `;
        document.body.insertAdjacentHTML('beforeend', modalHtml);
        new bootstrap.Modal(safeGet('modalVerAtendimento')).show();
    } catch (error) { mostrarToastConcluido('Erro ao carregar detalhes', 'error'); }
}

function fecharVerAtendimento() {
    const modal = bootstrap.Modal.getInstance(safeGet('modalVerAtendimento'));
    if (modal) modal.hide();
    setTimeout(() => { const el = safeGet('modalVerAtendimento'); if (el) el.remove(); }, 300);
}