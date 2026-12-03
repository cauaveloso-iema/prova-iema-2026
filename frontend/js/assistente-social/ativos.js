// frontend/js/assistente-social/ativos.js (extraído de assistente-social.js)

// ============================================
// ATENDIMENTOS ATIVOS
// ============================================
async function carregarAtendimentosAtivos() {
    const container = safeGet('listaAtendimentosAtivos');
    if (!container) return;
    try {
        const response = await fetchComRetry('/api/assistente-social/atendimentos-ativos', {
            headers: { 'Authorization': `Bearer ${token}` }
        }, 15000);
        const data = await response.json();
        __atendimentosAtivosBrutos = (data.success && Array.isArray(data.atendimentos)) ? data.atendimentos : [];
        popularFiltroTurmasAndamento();
        aplicarFiltrosAndamento();
        atualizarBadgeTabAtivos(__atendimentosAtivosBrutos.length);
        atualizarContadorAtendimentosAntigos();
    } catch (error) {
        container.innerHTML = `<div class="mostrarToastConcluido mostrarToastConcluido-danger"><i class="fas fa-exclamation-triangle"></i> Erro ao carregar</div>`;
    }
}

// ============================================
// 🆕 CONTADOR DE +24H
// ============================================
async function atualizarContadorAtendimentosAntigos() {
    try {
        const response = await fetch(`/api/assistente-social/atendimentos-antigos?t=${Date.now()}`, {
            headers: { 
                'Authorization': `Bearer ${token}`,
                'Cache-Control': 'no-cache'
            }
        });
        if (!response.ok) return;
        const data = await response.json();
        if (!data.success) return;
        
        const total = data.total || 0;
        const totalEl = document.getElementById('totalAtendimentosAntigos');
        if (totalEl) totalEl.textContent = String(total);
        
        const badge = document.getElementById('badgeAtendimentosAntigos');
        if (badge) {
            if (total > 0) { badge.textContent = total; badge.style.display = 'inline-block'; }
            else badge.style.display = 'none';
        }
        
        const alerta = document.getElementById('alertaAtendimentosAntigos');
        if (alerta) {
            if (total > 0) {
                alerta.style.display = 'block';
                alerta.innerHTML = `
                    <div style="background: #fef2f2; border-left: 4px solid #dc2626; padding: 12px 16px; border-radius: 8px; margin-bottom: 16px;">
                        <div style="display: flex; align-items: center; gap: 12px;">
                            <i class="fas fa-exclamation-triangle" style="color: #dc2626; font-size: 24px;"></i>
                            <div style="flex: 1;">
                                <strong style="color: #991b1b; font-size: 15px;">⚠️ ${total} atendimento(s) há mais de 24h em andamento!</strong>
                                <p style="margin: 4px 0 0; font-size: 13px; color: #991b1b;">
                                    Verifique se já foram encerrados.
                                </p>
                            </div>
                            <button onclick="abrirModalVerificacao24h()" class="btn btn-sm btn-danger" style="border-radius: 8px; white-space: nowrap;">
                                <i class="fas fa-clipboard-check"></i> Verificar
                            </button>
                        </div>
                    </div>
                `;
            } else {
                alerta.style.display = 'none';
                alerta.innerHTML = '';
            }
        }
        
        const card = document.getElementById('cardAtendimentosAntigos');
        if (card) {
            if (total > 0) card.classList.add('tem-alerta');
            else card.classList.remove('tem-alerta');
        }
    } catch (error) {}
}

async function abrirModalVerificacao24h() {
    try {
        const response = await fetch('/api/assistente-social/atendimentos-antigos?t=' + Date.now(), {
            headers: { 'Authorization': `Bearer ${token}`, 'Cache-Control': 'no-cache' }
        });
        const data = await response.json();
        
        if (!data.success || !data.atendimentos || data.atendimentos.length === 0) {
            mostrarToastConcluido('✅ Nenhum atendimento há mais de 24h!', 'success');
            return;
        }
        
        const lista = data.atendimentos;
        const oldModal = safeGet('modalVerificacao24h');
        if (oldModal) oldModal.remove();
        
        const modalHtml = `
            <div class="modal fade" id="modalVerificacao24h" tabindex="-1" data-bs-backdrop="static">
                <div class="modal-dialog modal-lg modal-dialog-scrollable">
                    <div class="modal-content">
                        <div class="modal-header" style="background: linear-gradient(135deg, #dc2626, #991b1b); color: white;">
                            <h5 class="modal-title"><i class="fas fa-clock"></i> Verificação de Atendimentos (>24h)</h5>
                            <button type="button" class="btn-close btn-close-white" data-bs-dismiss="modal"></button>
                        </div>
                        <div class="modal-body">
                            <div style="background: #fef2f2; border-left: 4px solid #dc2626; padding: 12px 16px; border-radius: 8px; margin-bottom: 16px;">
                                <div style="display: flex; align-items: center; gap: 10px;">
                                    <i class="fas fa-exclamation-triangle" style="color: #dc2626; font-size: 20px;"></i>
                                    <div>
                                        <strong style="color: #991b1b;">Atenção!</strong>
                                        <p style="margin: 4px 0 0; font-size: 13px; color: #991b1b;">Os atendimentos abaixo estão em andamento há mais de 24h.</p>
                                    </div>
                                </div>
                            </div>
                            
                            ${lista.map(a => `
                                <div class="card mb-3" style="border-left: 4px solid ${a.nivelAlerta === 'critico' ? '#dc2626' : '#f59e0b'};">
                                    <div class="card-body">
                                        <div style="display: flex; align-items: flex-start; gap: 12px;">
                                            <img src="${a.alunoFoto || gerarAvatarSVG(a.alunoNome)}" style="width: 50px; height: 50px; border-radius: 50%; object-fit: cover;" onerror="this.onerror=null; this.src='${gerarAvatarSVG(a.alunoNome)}'">
                                            <div style="flex: 1;">
                                                <div style="display: flex; justify-content: space-between; align-items: flex-start; flex-wrap: wrap; gap: 8px;">
                                                    <div>
                                                        <h5 style="margin: 0 0 4px; color: #5b21b6;">${escapeHTML(a.alunoNome)}</h5>
                                                        <small style="color: #6b7280;"><i class="fas fa-graduation-cap"></i> ${escapeHTML(a.alunoTurma || '-')}</small>
                                                    </div>
                                                    <div>
                                                        <div style="background: #fef2f2; color: #991b1b; padding: 4px 10px; border-radius: 20px; font-size: 12px; font-weight: bold; display: inline-flex; align-items: center; gap: 4px;"><i class="fas fa-clock"></i> ${escapeHTML(a.tempoTexto)}</div>
                                                    </div>
                                                </div>
                                                <div style="background: #f9fafb; padding: 8px 10px; border-radius: 6px; margin-top: 8px; font-size: 13px;">${escapeHTML((a.descricao || '').substring(0, 200))}</div>
                                                <div style="display: flex; gap: 8px; margin-top: 12px; flex-wrap: wrap;">
                                                    <button class="btn btn-sm btn-success" onclick="verificarAtendimento24h('${a.id}', 'ja_encerrou')"><i class="fas fa-check-circle"></i> Já encerrou</button>
                                                    <button class="btn btn-sm btn-warning" onclick="verificarAtendimento24h('${a.id}', 'manter_aberto')"><i class="fas fa-clock"></i> Manter aberto</button>
                                                    <button class="btn btn-sm btn-info" onclick="verAtendimento('${a.id}')"><i class="fas fa-eye"></i> Ver</button>
                                                </div>
                                            </div>
                                        </div>
                                    </div>
                                </div>
                            `).join('')}
                        </div>
                        <div class="modal-footer">
                            <button type="button" class="btn btn-secondary" data-bs-dismiss="modal"><i class="fas fa-times"></i> Fechar</button>
                        </div>
                    </div>
                </div>
            </div>`;
        document.body.insertAdjacentHTML('beforeend', modalHtml);
        new bootstrap.Modal(safeGet('modalVerificacao24h')).show();
    } catch (error) {}
}

async function verificarAtendimento24h(atendimentoId, acao) {
    try {
        let resultado = 'resolvido';
        let observacoes = '';
        
        if (acao === 'ja_encerrou') {
            const resultadoEscolhido = prompt(`Qual o resultado?\n1 - Resolvido\n2 - Em Acompanhamento\n3 - Reincidente\n4 - Encaminhado\n5 - Pendente`, '1');
            if (resultadoEscolhido === null) return;
            const mapa = { '1': 'resolvido', '2': 'em_acompanhamento', '3': 'reincidente', '4': 'encaminhado', '5': 'pendente' };
            resultado = mapa[resultadoEscolhido] || 'resolvido';
            observacoes = prompt('Observações finais:', '') || '';
        } else {
            if (!(await confirm('Manter o atendimento aberto?'))) return;
        }
        
        const response = await fetch(`/api/assistente-social/atendimento/${atendimentoId}/verificar-24h`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
            body: JSON.stringify({ acao, resultado, observacoes })
        });
        const data = await response.json();
        
        if (data.success) {
            mostrarToastConcluido(`✅ ${data.message}`, 'success');
            await abrirModalVerificacao24h();
            carregarAtendimentosAtivos();
            carregarDashboard();
            atualizarContadorAtendimentosAntigos();
            if (acao === 'ja_encerrou') carregarAtendimentosConcluidos(1);
        } else {
            mostrarToastConcluido('❌ ' + (data.error || 'Erro'), 'error');
        }
    } catch (error) {
        mostrarToastConcluido('Erro ao verificar', 'error');
    }
}

function atualizarBadgeTabAtivos(total) {
    const badge = safeGet('badgeAtivosTab');
    if (!badge) return;
    if (total > 0) { badge.textContent = total; badge.style.display = 'inline-block'; }
    else badge.style.display = 'none';
}

function renderizarListaAtendimentosAtivos(lista) {
    const container = safeGet('listaAtendimentosAtivos');
    if (!container) return;
    
    if (!lista || lista.length === 0) {
        if (__atendimentosAtivosBrutos.length > 0) {
            container.innerHTML = `<div class="estado-vazio-filtro"><i class="fas fa-search"></i><p>Nenhum atendimento corresponde aos filtros</p><button class="btn btn-sm btn-outline-primary" onclick="limparFiltrosAndamento()"><i class="fas fa-times"></i> Limpar filtros</button></div>`;
        } else {
            container.innerHTML = `<div class="text-center text-muted py-5"><i class="fas fa-check-circle fa-3x mb-3" style="color:#10b981;"></i><p>Nenhum atendimento em andamento</p></div>`;
        }
        return;
    }
    
    const prioridadeIcon = { urgente: '🔴', alta: '🟠', normal: '🟡', baixa: '🟢' };
    
    container.innerHTML = lista.map(a => {
        const estaMascarado = a._mascarado === true;
        const podeEditar = !estaMascarado;
        
        return `
        <div class="list-group-item filtrado" ${estaMascarado ? 'style="border-left: 4px solid #f59e0b;"' : ''}>
            ${estaMascarado ? `<div style="background: #fef3c7; color: #92400e; padding: 6px 10px; border-radius: 6px; font-size: 12px; margin-bottom: 8px;"><i class="fas fa-lock"></i> <strong>Conteúdo protegido</strong> — criado por ${escapeHTML(a._criadorNome || 'outro profissional')}</div>` : ''}
            ${a.alerta24hAtivo ? `<div style="background: #fef2f2; border-left: 3px solid #dc2626; padding: 6px 10px; border-radius: 6px; font-size: 12px; margin-bottom: 8px; display: flex; align-items: center; gap: 8px;"><i class="fas fa-exclamation-triangle" style="color: #dc2626;"></i><strong style="color: #991b1b;">Atendimento há mais de 24h!</strong></div>` : ''}
            <div class="d-flex justify-content-between align-items-start flex-wrap gap-2">
                <div class="d-flex align-items-center gap-3">
                    <img src="${a.alunoFoto || gerarAvatarSVG(a.alunoNome || '?')}" style="width:50px;height:50px;border-radius:50%;object-fit:cover;" onerror="this.onerror=null; this.src='${gerarAvatarSVG(a.alunoNome || '?')}'">
                    <div>
                        <strong>${escapeHTML(a.alunoNome || '')}</strong>
                        <br><small class="text-muted">Turma: ${escapeHTML(a.alunoTurma || '-')}</small>
                        <br>
                        <span class="badge" style="background: #8b5cf6;">${escapeHTML(a.tipoTarefaLabel || '')}</span>
                        <span class="badge badge-gravidade gravidade-${a.gravidade || 'media'}">${escapeHTML(a.gravidade || 'media')}</span>
                        <span class="badge bg-secondary">${prioridadeIcon[a.prioridade] || '🟡'} ${escapeHTML(a.prioridade || 'normal')}</span>
                        ${a.temRemarcacaoPendente ? '<span class="badge bg-warning text-dark"><i class="fas fa-calendar"></i> Remarcado</span>' : ''}
                        ${a.temAssinatura ? '<span class="badge bg-success"><i class="fas fa-signature"></i></span>' : ''}
                    </div>
                </div>
                <div class="text-end">
                    <small class="text-muted d-block"><i class="fas fa-clock"></i> Há ${a.tempoAtendimento || 0} min</small>
                    <div class="mt-2 d-flex gap-1 flex-wrap justify-content-end">
                        <button class="btn btn-sm btn-info" onclick="verAtendimento('${a.id}')" title="Ver detalhes"><i class="fas fa-eye"></i> Ver</button>
                        <button class="btn btn-sm btn-success" onclick="imprimirAtendimento('${a.id}')" title="Imprimir"><i class="fas fa-print"></i></button>
                        ${podeEditar ? `
                            <button class="btn btn-sm btn-secondary" onclick="abrirEditarAtendimento('${a.id}')" title="Editar"><i class="fas fa-edit"></i></button>
                            <button class="btn btn-sm btn-primary" onclick="abrirFinalizacao('${a.id}')" title="Finalizar"><i class="fas fa-check"></i></button>
                            <button class="btn btn-sm btn-warning" onclick="abrirRemarcar('${a.id}')" title="Remarcar"><i class="fas fa-calendar-plus"></i></button>
                            <button class="btn btn-sm btn-danger" onclick="excluirAtendimento('${a.id}')" title="Excluir"><i class="fas fa-trash"></i></button>
                        ` : `<span class="badge" style="background: #fef3c7; color: #92400e; padding: 6px 10px;" title="Somente leitura"><i class="fas fa-lock"></i> Somente leitura</span>`}
                    </div>
                </div>
            </div>
            <div class="mt-2 p-2" style="background:#f8fafc;border-radius:8px;font-size:13px;">
                ${escapeHTML((a.descricao || '').substring(0, 150))}${(a.descricao || '').length > 150 ? '...' : ''}
            </div>
        </div>`;
    }).join('');
}
