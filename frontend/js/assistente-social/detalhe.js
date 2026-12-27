// frontend/js/assistente-social/detalhe.js (extraído de assistente-social.js)

// ============================================
// 👁️ VER ATENDIMENTO (MODAL DETALHADO)
// ============================================
async function verAtendimento(atendimentoId) {
    if (!atendimentoId) return;
    fecharNotificacoes();
    
    try {
        const response = await fetch(`/api/assistente-social/atendimento/${atendimentoId}`, {
            headers: { 'Authorization': `Bearer ${token}` }
        });
        const data = await response.json();
        if (!data.success || !data.atendimento) { 
            mostrarToastConcluido('Erro ao carregar atendimento', 'error'); 
            return; 
        }
        const a = data.atendimento;
        const estaMascarado = a._mascarado === true;
        
        let detalhesHTML = '';
        if (a.detalhes && Object.keys(a.detalhes).length > 0) {
            const detalhesMap = {
                contextoFamiliar: 'Contexto Familiar',
                historicoAnterior: 'Histórico Anterior',
                profissionaisEnvolvidos: 'Profissionais Envolvidos',
                condicaoSocial: 'Condição Social',
                encaminhadoPara: 'Encaminhado Para',
                motivoEncaminhamento: 'Motivo do Encaminhamento',
                agendadoPara: 'Agendado Para',
                tipoIntervencao: 'Tipo de Intervenção',
                metodosUtilizados: 'Métodos Utilizados',
                duracaoSessao: 'Duração da Sessão (min)',
                modalidadeAtendimento: 'Modalidade',
                participantesAtendimento: 'Participantes',
                tipoTarefaOutros: 'Especificação',
                providenciasTomadas: 'Providências Tomadas',
                proximosPassos: 'Próximos Passos',
                motivoEvasao: 'Motivo da Evasão',
                frequenciaFaltas: 'Frequência de Faltas',
                disciplinasAfetadas: 'Disciplinas Afetadas',
                estrategiasMotivacao: 'Estratégias de Motivação',
                tipoIndisciplina: 'Tipo de Indisciplina',
                professoresEnvolvidos: 'Professores Envolvidos',
                contextoInsubordinacao: 'Contexto da Insubordinação',
                tipoSubstancia: 'Tipo de Substância',
                encaminhamentoTratamento: 'Encaminhamento p/ Tratamento',
                tipoAgressao: 'Tipo de Agressão',
                vitimas: 'Vítimas',
                notasRecentes: 'Notas Recentes',
                disciplinasCriticas: 'Disciplinas Críticas',
                orgaoEncaminhado: 'Órgão Encaminhado',
                participantesIntervencao: 'Participantes da Intervenção',
                tipoAtendimento: 'Tipo de Atendimento',
                duracaoAtendimento: 'Duração do Atendimento (min)'
            };
            
            detalhesHTML = '<div class="section-title">📋 Detalhes</div>';
            Object.entries(a.detalhes).forEach(([key, value]) => {
                if (!value || (Array.isArray(value) && value.length === 0)) return;
                const label = detalhesMap[key] || key;
                const valor = Array.isArray(value) ? value.join(', ') : value;
                detalhesHTML += `
                    <div class="info-row">
                        <div class="info-label">${escapeHTML(label)}:</div>
                        <div class="info-value">${escapeHTML(String(valor))}</div>
                    </div>`;
            });
        }
        
        let assinaturaHTML = '';
        if (!estaMascarado && a.entrada?.temAssinatura && a.entrada?.assinaturaBase64) {
            assinaturaHTML = `
                <div class="section-title">✍️ Assinatura do Responsável</div>
                <div class="assinatura-preview">
                    <img src="${a.entrada.assinaturaBase64}" alt="Assinatura">
                </div>`;
        }
        
        if (!estaMascarado && a.entrada?.assinaturaAlunoBase64) {
            assinaturaHTML += `<div class="section-title">✍️ Assinatura do Aluno</div><div class="assinatura-preview"><img src="${a.entrada.assinaturaAlunoBase64}" alt="Assinatura do aluno"></div>`;
        }
        const listaParticipantes = estaMascarado ? [] : (a.entrada?.participantes || []);
        if (listaParticipantes.length) assinaturaHTML += `<div class="section-title">👥 Participantes (${listaParticipantes.length})</div>` + listaParticipantes.map(x => `
            <div style="border:1px solid #e2e8f0;border-radius:10px;padding:10px;margin-bottom:8px;">
                <strong>${escapeHTML(x.usuarioNome || '')}</strong> <span class="badge bg-info">${escapeHTML(x.tipoLabel || '')}</span>
                ${x.assinaturaBase64
                    ? `<div class="assinatura-preview"><img src="${x.assinaturaBase64}" alt="Assinatura"></div>`
                    : `<div class="text-muted" style="font-size:12px;">${x.precisaAssinatura ? 'Aguardando assinatura' : 'Assinatura não solicitada'}</div>`}
            </div>`).join('');
        let remarcacoesHTML = '';
        if (a.remarcacoes && a.remarcacoes.length > 0) {
            remarcacoesHTML = '<div class="section-title">📅 Histórico de Remarcações</div>';
            a.remarcacoes.forEach((r, idx) => {
                const statusLabel = {
                    'pendente': '⏳ Pendente',
                    'realizado': '✅ Realizado',
                    'cancelado': '❌ Cancelado'
                }[r.status] || r.status;
                
                remarcacoesHTML += `
                    <div style="background: #f9fafb; padding: 10px; border-radius: 8px; margin-bottom: 8px;">
                        <div style="display: flex; justify-content: space-between; margin-bottom: 4px;">
                            <strong style="color: #7c3aed;">#${idx + 1} - ${statusLabel}</strong>
                            <small style="color: #6b7280;">${formatarDataBR(r.dataRemarcacao)} às ${r.horarioRemarcacao}</small>
                        </div>
                        <div style="font-size: 13px; color: #4b5563;">
                            <strong>Motivo:</strong> ${escapeHTML(r.motivoRemarcacao || '-')}
                        </div>
                        ${r.observacoesRemarcacao ? `<div style="font-size: 12px; color: #6b7280; margin-top: 4px;">${escapeHTML(r.observacoesRemarcacao)}</div>` : ''}
                    </div>`;
            });
        }
        
        const oldModal = safeGet('modalVerAtendimento');
        if (oldModal) oldModal.remove();
        
        const modalHtml = `
            <div class="modal fade" id="modalVerAtendimento" tabindex="-1">
                <div class="modal-dialog modal-lg modal-dialog-scrollable">
                    <div class="modal-content">
                        <div class="modal-header" style="background: linear-gradient(135deg, #8b5cf6, #7c3aed); color: white;">
                            <h5 class="modal-title"><i class="fas fa-eye"></i> Detalhes do Atendimento</h5>
                            <button type="button" class="btn-close btn-close-white" data-bs-dismiss="modal"></button>
                        </div>
                        <div class="modal-body detalhe-atendimento">
                            <div style="display: flex; align-items: center; gap: 12px; padding: 12px; background: #f5f3ff; border-radius: 10px; margin-bottom: 16px;">
                                <img src="${gerarAvatarSVG(a.alunoNome)}" style="width: 50px; height: 50px; border-radius: 50%;" alt="">
                                <div style="flex: 1;">
                                    <h5 style="margin: 0; color: #5b21b6;">${escapeHTML(a.alunoNome)}</h5>
                                    <small style="color: #6b7280;">
                                        <i class="fas fa-id-card"></i> ${escapeHTML(a.alunoMatricula || '-')} • 
                                        <i class="fas fa-graduation-cap"></i> ${escapeHTML(a.alunoTurma || '-')}
                                    </small>
                                </div>
                                <span class="badge" style="background: #8b5cf6; font-size: 12px;">${escapeHTML(a.tipoTarefaLabel)}</span>
                            </div>
                            
                            ${estaMascarado ? `
                                <div style="background: #fef3c7; border-left: 4px solid #f59e0b; padding: 14px 16px; border-radius: 10px; margin-bottom: 16px;">
                                    <div style="display: flex; align-items: center; gap: 12px;">
                                        <i class="fas fa-lock" style="color: #d97706; font-size: 22px;"></i>
                                        <div>
                                            <strong style="color: #92400e; font-size: 15px;">Conteúdo Protegido</strong>
                                            <p style="margin: 4px 0 0; font-size: 13px; color: #92400e; line-height: 1.4;">
                                                Este atendimento foi registrado por <strong>${escapeHTML(a.entrada?.registradoPorNome || 'outro profissional')}</strong>.
                                            </p>
                                        </div>
                                    </div>
                                </div>
                            ` : ''}
                            
                            <div class="section-title">📌 Informações</div>
                            <div class="info-row">
                                <div class="info-label">Status:</div>
                                <div class="info-value">
                                    <span class="badge" style="background: ${a.status === 'finalizado' ? '#10b981' : '#f59e0b'};">
                                        ${a.status === 'finalizado' ? '✅ Finalizado' : '⏳ Em Andamento'}
                                    </span>
                                </div>
                            </div>
                            <div class="info-row">
                                <div class="info-label">Prioridade:</div>
                                <div class="info-value">
                                    <span class="badge" style="background: ${a.prioridade === 'urgente' ? '#dc2626' : a.prioridade === 'alta' ? '#f59e0b' : '#3b82f6'};">
                                        ${escapeHTML(a.prioridade || 'normal').toUpperCase()}
                                    </span>
                                </div>
                            </div>
                            <div class="info-row">
                                <div class="info-label">Gravidade:</div>
                                <div class="info-value">${escapeHTML(a.entrada?.gravidade || 'media').toUpperCase()}</div>
                            </div>
                            <div class="info-row">
                                <div class="info-label">Data de Entrada:</div>
                                <div class="info-value">${a.entrada?.dataHoraFormatada || '-'}</div>
                            </div>
                            <div class="info-row">
                                <div class="info-label">Registrado por:</div>
                                <div class="info-value">${escapeHTML(a.entrada?.registradoPorNome || '-')}</div>
                            </div>
                            
                            <div class="section-title">📝 Descrição</div>
                            <div style="background: ${estaMascarado ? '#fef3c7' : '#f9fafb'}; padding: 12px; border-radius: 8px; font-size: 14px; color: ${estaMascarado ? '#92400e' : '#374151'}; line-height: 1.5; font-style: ${estaMascarado ? 'italic' : 'normal'};">
                                ${escapeHTML(a.entrada?.descricao || '-').replace(/\n/g, '<br>')}
                            </div>
                            
                            ${a.entrada?.observacoes ? `
                                <div class="section-title">💬 Observações</div>
                                <div style="background: ${estaMascarado ? '#fef3c7' : '#f9fafb'}; padding: 12px; border-radius: 8px; font-size: 13px; color: ${estaMascarado ? '#92400e' : '#4b5563'}; font-style: ${estaMascarado ? 'italic' : 'normal'};">
                                    ${escapeHTML(a.entrada.observacoes).replace(/\n/g, '<br>')}
                                </div>` : ''}
                            
                            ${detalhesHTML}
                            ${assinaturaHTML}
                            ${remarcacoesHTML}
                            
                            ${a.saida ? `
                                <div class="section-title">🎯 Resultado</div>
                                <div class="info-row">
                                    <div class="info-label">Resultado:</div>
                                    <div class="info-value"><strong>${escapeHTML(a.saida.resultadoTexto || a.saida.resultado)}</strong></div>
                                </div>
                                <div class="info-row">
                                    <div class="info-label">Data de Saída:</div>
                                    <div class="info-value">${a.saida.dataHoraFormatada || '-'}</div>
                                </div>` : ''}
                        </div>
                        <div class="modal-footer">
                            <button type="button" class="btn btn-secondary" data-bs-dismiss="modal">
                                <i class="fas fa-times"></i> Fechar
                            </button>
                            
                            ${!estaMascarado ? `
                                <button type="button" class="btn btn-info" onclick="imprimirAtendimento('${a.id}')">
                                    <i class="fas fa-print"></i> Imprimir
                                </button>
                                ${a.status === 'em_andamento' ? `
                                    <button type="button" class="btn btn-secondary" onclick="fecharVerAtendimento(); abrirEditarAtendimento('${a.id}')">
                                        <i class="fas fa-edit"></i> Editar
                                    </button>
                                    <button type="button" class="btn btn-warning" onclick="fecharVerAtendimento(); abrirRemarcar('${a.id}')">
                                        <i class="fas fa-calendar-plus"></i> Remarcar
                                    </button>
                                    <button type="button" class="btn btn-success" onclick="fecharVerAtendimento(); abrirFinalizacao('${a.id}')">
                                        <i class="fas fa-check"></i> Finalizar
                                    </button>
                                ` : ''}
                            ` : `
                                <span class="badge" style="background: #fef3c7; color: #92400e; padding: 10px 16px; font-size: 13px;">
                                    <i class="fas fa-lock"></i> Ações disponíveis apenas para o responsável
                                </span>
                            `}
                        </div>
                    </div>
                </div>
            </div>`;
        
        document.body.insertAdjacentHTML('beforeend', modalHtml);
        new bootstrap.Modal(safeGet('modalVerAtendimento')).show();
    } catch (error) {
        mostrarToastConcluido('Erro ao carregar detalhes', 'error');
    }
}

function fecharVerAtendimento() {
    const modal = bootstrap.Modal.getInstance(safeGet('modalVerAtendimento'));
    if (modal) modal.hide();
    setTimeout(() => { const el = safeGet('modalVerAtendimento'); if (el) el.remove(); }, 300);
}

// ============================================
// 🖨️ IMPRESSÃO DE ATENDIMENTO (COM ASSINATURA)
// ============================================
async function imprimirAtendimento(atendimentoId) {
    if (!atendimentoId) return;
    
    try {
        const response = await fetch(`/api/assistente-social/atendimento/${atendimentoId}`, {
            headers: { 'Authorization': `Bearer ${token}` }
        });
        const data = await response.json();
        
        if (!data.success || !data.atendimento) {
            mostrarToastConcluido('Erro ao carregar atendimento', 'error');
            return;
        }
        
        const a = data.atendimento;
        
        let qr = '';
        try {
            const qrR = await fetch(`/api/aluno/qrcode/${a.alunoId}`, {
                headers: { 'Authorization': `Bearer ${token}` }
            });
            if (qrR.ok) {
                const qrD = await qrR.json();
                if (qrD.success && qrD.qrCode) qr = qrD.qrCode;
            }
        } catch (e) {}
        
        const html = gerarHTMLImpressaoAS(a, qr);
        // no aplicativo não existe window.print: gera o PDF e baixa
        if (window.AppInventor) { window.baixarPdfApp(html, 'atendimento_assistente_social_' + Date.now() + '.pdf'); return; }
        const win = window.open('', '_blank');
        win.document.write(html);
        win.document.close();
        win.onload = () => setTimeout(() => win.print(), 500);
    } catch (e) {
        mostrarToastConcluido('Erro ao imprimir atendimento', 'error');
    }
}

function gerarHTMLImpressaoAS(a, qrCodeUrl) {
    const logo = '/uploads/logo-iema.png';
    const carimbo = '/icons/assinatura_assistente_social.ico';
    const dataGeracao = new Date().toLocaleString('pt-BR');
    
    const entrada = new Date(a.entrada.dataHora);
    const dataExt = entrada.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' });
    const horaExt = entrada.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
    
    const badgeStatus = a.status === 'finalizado'
        ? '<span class="badge-finalizado">✅ FINALIZADO</span>'
        : '<span class="badge-andamento">⏳ EM ANDAMENTO</span>';
    
    const temAssinaturaDigital = a.entrada?.temAssinatura && a.entrada?.assinaturaBase64;
    const assinaturaHTML = temAssinaturaDigital
        ? `<img class="assinatura-img" src="${a.entrada.assinaturaBase64}" alt="Assinatura">`
        : '';
    
    let detalhesHTML = '';
    if (a.detalhes && Object.keys(a.detalhes).length > 0) {
        const mapaDetalhes = {
            contextoFamiliar: 'Contexto Familiar', historicoAnterior: 'Histórico Anterior',
            profissionaisEnvolvidos: 'Profissionais Envolvidos', condicaoSocial: 'Condição Social',
            encaminhadoPara: 'Encaminhado Para', motivoEncaminhamento: 'Motivo do Encaminhamento',
            agendadoPara: 'Agendado Para', tipoIntervencao: 'Tipo de Intervenção',
            metodosUtilizados: 'Métodos Utilizados', duracaoSessao: 'Duração da Sessão (min)',
            modalidadeAtendimento: 'Modalidade', participantesAtendimento: 'Participantes',
            tipoTarefaOutros: 'Especificação', providenciasTomadas: 'Providências',
            proximosPassos: 'Próximos Passos', motivoEvasao: 'Motivo da Evasão',
            frequenciaFaltas: 'Frequência de Faltas', disciplinasAfetadas: 'Disciplinas Afetadas',
            estrategiasMotivacao: 'Estratégias de Motivação', tipoIndisciplina: 'Tipo de Indisciplina',
            professoresEnvolvidos: 'Professores Envolvidos', contextoInsubordinacao: 'Contexto da Insubordinação',
            tipoSubstancia: 'Tipo de Substância', encaminhamentoTratamento: 'Encaminhamento p/ Tratamento',
            tipoAgressao: 'Tipo de Agressão', vitimas: 'Vítimas', notasRecentes: 'Notas Recentes',
            disciplinasCriticas: 'Disciplinas Críticas', orgaoEncaminhado: 'Órgão Encaminhado',
            participantesIntervencao: 'Participantes da Intervenção', tipoAtendimento: 'Tipo de Atendimento',
            duracaoAtendimento: 'Duração do Atendimento (min)'
        };
        
        const linhas = [];
        Object.entries(a.detalhes).forEach(([key, value]) => {
            if (!value || (Array.isArray(value) && value.length === 0)) return;
            const label = mapaDetalhes[key] || key;
            let valor = value;
            if (Array.isArray(value)) valor = value.join(', ');
            if (typeof value === 'boolean') valor = value ? 'Sim' : 'Não';
            if (typeof value === 'string' && value.match(/^\d{4}-\d{2}-\d{2}/)) {
                try { valor = new Date(value).toLocaleDateString('pt-BR'); } catch(e){}
            }
            linhas.push(`<span class="det-item"><strong>${escapeHTML(label)}:</strong> ${escapeHTML(String(valor))}</span>`);
        });
        
        if (linhas.length > 0) {
            detalhesHTML = `
                <div class="section-title">📋 Detalhes</div>
                <div class="detalhes-compactos">${linhas.join('')}</div>`;
        }
    }
    
    let saidaHTML = '';
    if (a.saida) {
        saidaHTML = `
            <div class="section-title">✅ Resultado Final</div>
            <div class="linha-compacta">
                <span><strong>Resultado:</strong> ${escapeHTML(a.saida.resultadoTexto || a.saida.resultado || '-')}</span>
                <span><strong>Data:</strong> ${a.saida.dataHoraFormatada || '-'}</span>
            </div>`;
    }
    
    let remarcacoesHTML = '';
    if (a.remarcacoes && a.remarcacoes.length > 0) {
        remarcacoesHTML = `
            <div class="section-title">📅 Remarcações</div>
            <table class="tabela-remarcacoes">
                <thead><tr><th style="width:5%;">#</th><th style="width:15%;">Data</th><th style="width:10%;">Hora</th><th style="width:15%;">Status</th><th>Motivo</th></tr></thead>
                <tbody>
                    ${a.remarcacoes.slice(0, 5).map((r, i) => `
                        <tr>
                            <td><strong>${i + 1}</strong></td>
                            <td>${formatarDataBR(r.dataRemarcacao)}</td>
                            <td>${r.horarioRemarcacao || '-'}</td>
                            <td><span class="status-remarcacao status-${r.status}">${r.status === 'pendente' ? '⏳' : r.status === 'realizado' ? '✅' : '❌'}</span></td>
                            <td>${escapeHTML((r.motivoRemarcacao || '-').substring(0, 60))}</td>
                        </tr>`).join('')}
                </tbody>
            </table>`;
    }
    
    return `<!DOCTYPE html>
    <html lang="pt-BR">
    <head>
        <meta charset="UTF-8">
        <title>Atendimento Assistente Social - ${escapeHTML(a.alunoNome)}</title>
        <style>
            @page { size: A4 portrait; margin: 8mm; }
            * { box-sizing: border-box; margin: 0; padding: 0; }
            body { font-family: 'Times New Roman', Times, serif; font-size: 9.5pt; line-height: 1.25; color: #000; }
            
            .header { text-align: center; border-bottom: 1.5px double #000; padding-bottom: 4px; margin-bottom: 6px; }
            .header img { max-width: 100%; max-height: 14mm; object-fit: contain; display: block; margin: 0 auto 2px; }
            .header h1 { font-size: 10pt; text-transform: uppercase; font-weight: bold; margin: 2px 0 0; }
            .header p { font-size: 8pt; margin: 1px 0 0; }
            
            .titulo { text-align: center; font-size: 11pt; font-weight: bold; background: #ede9fe; padding: 4px 8px; border: 1.5px solid #000; margin: 6px 0 3px; text-transform: uppercase; letter-spacing: 0.5px; }
            .status-badge { text-align: center; margin: 0 0 5px; }
            .badge-finalizado { background: #d1fae5; color: #065f46; padding: 2px 10px; border-radius: 12px; font-size: 8pt; font-weight: bold; border: 1px solid #10b981; display: inline-block; }
            .badge-andamento { background: #fef3c7; color: #92400e; padding: 2px 10px; border-radius: 12px; font-size: 8pt; font-weight: bold; border: 1px solid #f59e0b; display: inline-block; }
            
            .aluno-box { display: flex; align-items: center; gap: 8px; padding: 5px 8px; background: #f5f3ff; border: 1px solid #ddd6fe; border-radius: 5px; margin-bottom: 6px; }
            .aluno-foto { width: 38px; height: 38px; border-radius: 50%; object-fit: cover; border: 1.5px solid #8b5cf6; flex-shrink: 0; }
            .aluno-info { flex: 1; }
            .aluno-nome { font-size: 10pt; font-weight: bold; color: #5b21b6; margin-bottom: 1px; }
            .aluno-detalhes { font-size: 8pt; color: #374151; }
            
            .section-title { font-size: 9pt; font-weight: bold; background: #e8e8e8; padding: 2px 6px; border-left: 3px solid #8b5cf6; margin: 5px 0 3px; }
            
            .info-grid { display: grid; grid-template-columns: 1fr 1fr 1fr; gap: 3px 12px; margin: 3px 0 5px; font-size: 8.5pt; }
            .info-item { display: flex; gap: 4px; }
            .info-label { font-weight: bold; white-space: nowrap; }
            .info-value { flex: 1; }
            
            .descricao-box { background: #f9fafb; border: 1px solid #e5e7eb; border-radius: 4px; padding: 5px 8px; font-size: 8.5pt; line-height: 1.3; min-height: 30px; overflow-wrap: anywhere; word-wrap: break-word; }
            
            .detalhes-compactos { background: #f9fafb; border: 1px solid #e5e7eb; border-radius: 4px; padding: 4px 6px; font-size: 8pt; line-height: 1.35; }
            .det-item { display: inline-block; margin-right: 10px; margin-bottom: 2px; }
            
            .linha-compacta { display: flex; justify-content: space-between; gap: 10px; padding: 3px 6px; background: #f9fafb; border-radius: 4px; font-size: 8.5pt; margin-bottom: 3px; }
            
            .tabela-remarcacoes { width: 100%; border-collapse: collapse; font-size: 7.5pt; margin-top: 2px; }
            .tabela-remarcacoes th { background: #8b5cf6; color: white; padding: 2px 4px; text-align: left; border: 1px solid #7c3aed; font-size: 7.5pt; }
            .tabela-remarcacoes td { padding: 2px 4px; border: 1px solid #ddd; }
            .tabela-remarcacoes tr:nth-child(even) { background: #f9fafb; }
            .status-remarcacao { padding: 1px 5px; border-radius: 8px; font-size: 7pt; font-weight: bold; }
            .status-pendente { background: #fef3c7; color: #92400e; }
            .status-realizado { background: #d1fae5; color: #065f46; }
            .status-cancelado { background: #fee2e2; color: #991b1b; }
            
            .assinaturas { display: flex; justify-content: space-around; margin-top: 25px; gap: 20px; }
            .assinatura { flex: 0 0 30%; text-align: center; }
            
            .assinatura-container-relatorio { position: relative; min-height: 18mm; display: flex; align-items: flex-end; justify-content: center; padding-bottom: 0; }
            .assinatura-container-relatorio::after { content: ''; position: absolute; bottom: 0; left: 0; right: 0; border-bottom: 1px solid #000; }
            .assinatura-img { max-height: 14mm; max-width: 100%; object-fit: contain; position: relative; z-index: 2; margin-bottom: 1mm; }
            .carimbo-overlay { position: absolute; bottom: 1mm; left: 50%; transform: translateX(-50%); max-height: 15mm; max-width: 45mm; object-fit: contain; opacity: 0.95; pointer-events: none; z-index: 1; }
            .assinatura-linha { padding-top: 3px; font-size: 8pt; margin-top: 2px; }
            
            .qr-code { text-align: center; margin-top: 10px; }
            .qr-code img { width: 22mm; height: 22mm; border: 1.5px solid #000; padding: 2px; display: block; margin: 0 auto; }
            .qr-code p { font-size: 7.5pt; margin: 2px 0 0 0; color: #444; font-weight: bold; }
            
            .footer { text-align: center; margin-top: 8px; padding-top: 3px; border-top: 1px solid #ccc; font-size: 6.5pt; color: #666; }
            .footer p { margin: 1px 0; }
            
            .btn-print { display: block; margin: 10px auto; padding: 8px 20px; background: #8b5cf6; color: white; border: none; border-radius: 6px; font-weight: bold; cursor: pointer; font-size: 12px; font-family: Arial, sans-serif; }
            .btn-print:hover { background: #7c3aed; }
            
            @media print { .no-print { display: none !important; } body { padding: 0; } }
        </style>
    </head>
    <body>
        <button class="btn-print no-print" onclick="window.print()">🖨️ Imprimir</button>
        
        <div class="header">
            <img src="${logo}" alt="IEMA" onerror="this.style.display='none'">
            <h1>IEMA Pleno: São Luís - Centro</h1>
            <p>Sistema de Atendimentos — Assistente Social</p>
        </div>
        
        <div class="titulo">🤝 Atendimento Assistente Social</div>
        <div class="status-badge">${badgeStatus}</div>
        
        <div class="aluno-box">
            <img class="aluno-foto" src="${gerarAvatarSVG(a.alunoNome)}" alt="${escapeHTML(a.alunoNome)}">
            <div class="aluno-info">
                <div class="aluno-nome">${escapeHTML(a.alunoNome)}</div>
                <div class="aluno-detalhes">
                    <strong>Matrícula:</strong> ${escapeHTML(a.alunoMatricula || 'Não informada')} • 
                    <strong>Turma:</strong> ${escapeHTML(a.alunoTurma || '-')}
                    ${a.alunoCurso ? ` • <strong>Curso:</strong> ${escapeHTML(a.alunoCurso)}` : ''}
                </div>
            </div>
        </div>
        
        <div class="section-title">📌 Dados do Atendimento</div>
        <div class="info-grid">
            <div class="info-item"><span class="info-label">Tipo:</span><span class="info-value"><strong>${escapeHTML(a.tipoTarefaLabel || '-')}</strong></span></div>
            <div class="info-item"><span class="info-label">Data:</span><span class="info-value">${dataExt}</span></div>
            <div class="info-item"><span class="info-label">Hora:</span><span class="info-value">${horaExt}</span></div>
            <div class="info-item"><span class="info-label">Gravidade:</span><span class="info-value"><strong>${escapeHTML((a.entrada?.gravidade || 'media').toUpperCase())}</strong></span></div>
            <div class="info-item"><span class="info-label">Prioridade:</span><span class="info-value"><strong>${escapeHTML((a.prioridade || 'normal').toUpperCase())}</strong></span></div>
            <div class="info-item"><span class="info-label">Registrado por:</span><span class="info-value">${escapeHTML(a.entrada?.registradoPorNome || '-')}</span></div>
        </div>
        
        <div class="section-title">📝 Descrição do Ocorrido</div>
        <div class="descricao-box">${escapeHTML(a.entrada?.descricao || '-').replace(/\n/g, '<br>')}</div>
        
        ${a.entrada?.observacoes ? `
            <div class="section-title">💬 Observações</div>
            <div class="descricao-box" style="min-height: 20px;">${escapeHTML(a.entrada.observacoes).replace(/\n/g, '<br>')}</div>
        ` : ''}
        
        ${detalhesHTML}
        ${saidaHTML}
        ${remarcacoesHTML}
        
        ${(a.entrada?.participantes || []).length ? `<div class="section-title">👥 Participantes do Atendimento</div><div>${a.entrada.participantes.map(x => `<span style="margin-right:12px;"><strong>${escapeHTML(x.usuarioNome)}</strong> (${escapeHTML(x.tipoLabel)})</span>`).join('')}</div>` : ''}
        <div class="assinaturas" style="display:flex;flex-wrap:wrap;justify-content:center;gap:15px;">
            ${[{ img: a.entrada?.assinaturaAlunoBase64, nome: a.alunoNome, papel: 'Aluno' },
               ...(a.entrada?.participantes || []).filter(x => x.precisaAssinatura && x.assinaturaBase64).map(x => ({ img: x.assinaturaBase64, nome: x.usuarioNome, papel: x.tipoLabel }))]
              .filter(x => x.img).map(x => `<div class="assinatura"><div class="assinatura-container-relatorio"><img class="assinatura-img" src="${x.img}" alt="Assinatura"></div><div class="assinatura-linha">${escapeHTML(x.nome)}<br>${escapeHTML(x.papel)}</div></div>`).join('')}
            <div class="assinatura">
                <div class="assinatura-container-relatorio">${assinaturaHTML}</div>
                <div class="assinatura-linha">Assinatura do Responsável</div>
            </div>
            <div class="assinatura">
                <div class="assinatura-container-relatorio">
                    <img class="carimbo-overlay" src="${carimbo}" alt="Carimbo" onerror="this.style.display='none'">
                </div>
                <div class="assinatura-linha">Assistente Social</div>
            </div>
        </div>
        
        ${qrCodeUrl ? `
            <div class="qr-code">
                <img src="${qrCodeUrl}" alt="QR Code">
                <p>Identificação do Aluno</p>
            </div>
        ` : ''}
        
        <div class="footer">
            <p>Documento gerado em <strong>${dataGeracao}</strong> — EducaPleno — Assistente Social</p>
        </div>
    </body>
    </html>`;
}