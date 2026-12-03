// frontend/js/enfermaria/ativos.js (extraído de enfermaria.js)

async function carregarAtendimentosAtivos() {
    const container = safeGet('listaAtendimentosAtivos');
    if (!container) return;
    
    try {
        const response = await fetchComRetry('/api/enfermaria/atendimentos-ativos', { headers: { 'Authorization': `Bearer ${token}` } }, 15000);
        const data = await response.json();
        
        if (data.success && Array.isArray(data.atendimentos) && data.atendimentos.length > 0) {
            container.innerHTML = data.atendimentos.map(a => {
                const estaMascarado = a._mascarado === true;
                const tempo = formatarTempoAtendimentoFront(a.tempoAtendimento || 0);
                
                return `
                <div class="list-group-item" data-id="${a.id}" ${estaMascarado ? 'style="border-left: 4px solid #f59e0b;"' : ''}>
                    ${estaMascarado ? `
                        <div style="background: #fef3c7; color: #92400e; padding: 6px 10px; border-radius: 6px; font-size: 12px; margin-bottom: 8px;">
                            <i class="fas fa-lock"></i> <strong>Conteúdo protegido</strong> — criado por ${escapeHTML(a._criadorNome || 'outro profissional')}
                        </div>
                    ` : ''}
                    ${a.alerta24hAtivo ? `
                        <div style="background: #fef2f2; border-left: 3px solid #dc2626; padding: 6px 10px; border-radius: 6px; font-size: 12px; margin-bottom: 8px; display: flex; align-items: center; gap: 8px;">
                            <i class="fas fa-exclamation-triangle" style="color: #dc2626;"></i>
                            <strong style="color: #991b1b;">Atendimento há mais de 24h!</strong>
                            <span style="color: #991b1b; font-size: 11px;">${a.totalAlertas24h || 0} alerta(s) enviado(s)</span>
                        </div>
                    ` : ''}
                    <div class="d-flex justify-content-between align-items-start flex-wrap gap-2">
                        <div class="d-flex align-items-center gap-3">
                            <img src="${a.alunoFoto || gerarAvatarSVG(a.alunoNome || '?')}" 
                                 style="width:50px;height:50px;border-radius:50%;object-fit:cover;"
                                 onerror="this.onerror=null; this.src='${gerarAvatarSVG(a.alunoNome || '?')}'">
                            <div>
                                <strong>${escapeHTML(a.alunoNome || '')}</strong>
                                <br><small class="text-muted">Turma: ${escapeHTML(a.alunoTurma || '-')}</small>
                                <br><small class="text-muted ${tempo.critico ? 'text-danger fw-bold' : ''}">
                                    <i class="fas fa-clock"></i> ${tempo.texto}
                                </small>
                                <br>
                                <span class="badge ${tempo.critico ? 'bg-danger' : 'bg-warning text-dark'}">Em atendimento</span>
                            </div>
                        </div>
                        <div class="d-flex flex-wrap gap-1 justify-content-end">
                            <button class="btn btn-sm btn-info" 
                                    onclick="verAtendimento('${a.id}')" 
                                    title="Ver detalhes">
                                <i class="fas fa-eye"></i> Ver
                            </button>
                            
                            ${a.alerta24hAtivo ? `
                                <button class="btn btn-sm btn-danger" onclick="abrirModalVerificacao24h()" title="Verificar 24h">
                                    <i class="fas fa-exclamation-triangle"></i> Verificar
                                </button>
                            ` : ''}
                            
                            ${!estaMascarado ? `
                                <button class="btn btn-sm btn-secondary" 
                                        onclick="imprimirAtendimentoIndividual('${a.id}')" 
                                        title="Imprimir ficha do atendimento">
                                    <i class="fas fa-print"></i>
                                </button>
                                <button class="btn btn-sm btn-warning" 
                                        onclick="editarAtendimento('${a.id}')" 
                                        title="Editar queixa/observações">
                                    <i class="fas fa-edit"></i> Editar
                                </button>
                                <button class="btn btn-sm btn-success" 
                                        onclick="finalizarAtendimentoAtivo('${a.alunoId}')" 
                                        title="Finalizar atendimento">
                                    <i class="fas fa-check"></i> Finalizar
                                </button>
                                <button class="btn btn-sm btn-danger" 
                                        onclick="excluirAtendimento('${a.id}', '${escapeHTML(a.alunoNome || '')}')" 
                                        title="Excluir atendimento">
                                    <i class="fas fa-trash"></i>
                                </button>
                            ` : `
                                <span class="badge" style="background:#fef3c7;color:#92400e;padding:8px 12px;font-size:12px;" 
                                      title="Somente o profissional que criou pode editar">
                                    <i class="fas fa-lock"></i> Somente leitura
                                </span>
                            `}
                        </div>
                    </div>
                    <div class="mt-2 p-2" style="background:${estaMascarado ? '#fef3c7' : '#f8fafc'};border-radius:8px;font-size:13px;${estaMascarado ? 'color:#92400e;font-style:italic;' : ''}">
                        <strong>Queixa:</strong> ${escapeHTML((a.queixa || '').substring(0, 200))}${(a.queixa || '').length > 200 ? '...' : ''}
                    </div>
                </div>
            `;
            }).join('');
        } else {
            container.innerHTML = `
                <div class="text-center text-muted py-5">
                    <i class="fas fa-check-circle fa-3x mb-3" style="color:#10b981;"></i>
                    <p>Nenhum atendimento ativo no momento</p>
                </div>
            `;
        }
        
        atualizarContadorAtendimentosAntigos();
    } catch (error) {
        console.error('Erro:', error);
        container.innerHTML = '<div class="mostrarToast mostrarToast-danger">Erro ao carregar atendimentos</div>';
    }
}

// ============================================
// 🆕 HELPER: FORMATAÇÃO DE TEMPO (frontend)
// ============================================
function formatarTempoAtendimentoFront(minutos) {
    if (minutos < 60) {
        return { texto: `${minutos} min`, critico: false, nivel: minutos >= 45 ? 'atencao' : 'normal' };
    }
    if (minutos < 1440) {
        const h = Math.floor(minutos / 60), m = minutos % 60;
        const texto = m > 0 ? `${h}h ${m}min` : `${h}h`;
        return { texto, critico: false, nivel: minutos >= 720 ? 'alerta' : 'atencao' };
    }
    const d = Math.floor(minutos / 1440);
    const h = Math.floor((minutos % 1440) / 60);
    const m = minutos % 60;
    let texto = `${d}d`;
    if (h > 0) texto += ` ${h}h`;
    if (m > 0) texto += ` ${m}min`;
    return { texto, critico: true, nivel: 'critico' };
}
