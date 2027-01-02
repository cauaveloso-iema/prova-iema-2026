// frontend/js/assistente-social/concluidos.js (extraído de assistente-social.js)

function configurarFiltrosConcluidos() {
    ['filtroConcluidosBusca', 'filtroConcluidosTurma', 'filtroConcluidosTipo', 'filtroConcluidosResultado'].forEach(id => {
        const el = safeGet(id);
        if (!el) return;
        if (el.tagName === 'INPUT') {
            let t;
            el.addEventListener('input', () => { clearTimeout(t); t = setTimeout(() => carregarAtendimentosConcluidos(1), 300); });
        } else {
            el.addEventListener('change', () => carregarAtendimentosConcluidos(1));
        }
    });
}

function limparFiltrosConcluidos() {
    const busca = safeGet('filtroConcluidosBusca');
    const turma = safeGet('filtroConcluidosTurma');
    if (turma) turma.value = '';
    const tipo = safeGet('filtroConcluidosTipo');
    const resultado = safeGet('filtroConcluidosResultado');
    if (busca) busca.value = '';
    if (tipo) tipo.value = '';
    if (resultado) resultado.value = '';
    __concluidosPaginaAtual = 1;
    carregarAtendimentosConcluidos(1);
}

// ============================================
// 🗑️ GERENCIAR ATENDIMENTOS CONCLUÍDOS
// ============================================
async function carregarAtendimentosConcluidos(pagina = 1) {
    const container = safeGet('listaConcluidos');
    if (!container) return;
    __concluidosPaginaAtual = pagina;
    
    const busca = (safeGet('filtroConcluidosBusca')?.value || '').trim();
    const tipo = safeGet('filtroConcluidosTipo')?.value || '';
    const resultado = safeGet('filtroConcluidosResultado')?.value || '';
    
    container.innerHTML = `<div class="text-center py-4"><div class="spinner-border spinner-border-sm text-primary" role="status"></div><p class="text-muted mt-2 mb-0">Carregando atendimentos...</p></div>`;
    
    try {
        const params = new URLSearchParams();
        params.append('status', 'finalizado');
        params.append('limit', __concluidosPorPagina);
        params.append('page', pagina);
        const turma = safeGet('filtroConcluidosTurma')?.value || '';
        if (turma) params.append('turma', turma);
        if (tipo) params.append('tipo', tipo);
        if (busca) params.append('busca', busca);
        if (resultado) params.append('resultado', resultado);
        
        const response = await fetch(`/api/assistente-social/atendimentos?${params.toString()}`, {
            headers: { 'Authorization': `Bearer ${token}` }
        });
        const data = await response.json();
        
        if (!data.success || !Array.isArray(data.atendimentos)) {
            container.innerHTML = `<div class="mostrarToastConcluido mostrarToastConcluido-warning">Nenhum atendimento concluído encontrado</div>`;
            return;
        }
        
        const lista = data.atendimentos;
        __concluidosDados = lista;
        __concluidosTotal = data.total || lista.length;
        
        preencherTurmasConcluidos(data.turmasDisponiveis);
        atualizarContadorConcluidos(data.total || lista.length);
        renderizarListaConcluidos(lista);
        renderizarPaginacaoConcluidos(data.totalPages || 1);
    } catch (error) {
        container.innerHTML = `<div class="mostrarToastConcluido mostrarToastConcluido-danger"><i class="fas fa-exclamation-triangle"></i> Erro ao carregar atendimentos</div>`;
    }
}

function atualizarContadorConcluidos(total) {
    const el = safeGet('contadorConcluidos');
    if (el) el.textContent = total;
}

function renderizarListaConcluidos(lista) {
    const container = safeGet('listaConcluidos');
    if (!container) return;
    
    if (lista.length === 0) {
        container.innerHTML = `<div class="text-center py-4 text-muted"><i class="fas fa-inbox fa-3x mb-3" style="color:#cbd5e1;"></i><p>Nenhum atendimento corresponde aos filtros</p></div>`;
        return;
    }
    
    const resultadoLabel = {
        'resolvido': { label: 'Resolvido', color: '#10b981', icon: '✅' },
        'em_acompanhamento': { label: 'Em Acompanhamento', color: '#3b82f6', icon: '🔄' },
        'reincidente': { label: 'Reincidente', color: '#f59e0b', icon: '⚠️' },
        'encaminhado': { label: 'Encaminhado', color: '#8b5cf6', icon: '↗️' },
        'pendente': { label: 'Pendente', color: '#6b7280', icon: '⏳' }
    };
    
    container.innerHTML = `
        <div class="table-responsive">
            <table class="table table-hover table-sm align-middle">
                <thead style="background: #f5f3ff;">
                    <tr>
                        <th style="width: 30%;">Aluno</th>
                        <th style="width: 20%;">Tipo</th>
                        <th style="width: 15%;">Entrada</th>
                        <th style="width: 15%;">Saída</th>
                        <th style="width: 12%;">Resultado</th>
                        <th style="width: 8%; text-align: center;">Ações</th>
                    </tr>
                </thead>
                <tbody>
                    ${lista.map(a => {
                        const r = resultadoLabel[a.saida?.resultado] || { label: a.saida?.resultado || '-', color: '#6b7280', icon: '•' };
                        return `
                            <tr data-id="${a.id}">
                                <td>
                                    <div class="d-flex align-items-center gap-2">
                                        <img src="${gerarAvatarSVG(a.alunoNome || '?')}" style="width: 32px; height: 32px; border-radius: 50%;" alt="">
                                        <div>
                                            <strong style="font-size: 13px;">${escapeHTML(a.alunoNome || '')}</strong>
                                            <br><small class="text-muted" style="font-size: 11px;">${escapeHTML(a.alunoMatricula || '')} • ${escapeHTML(a.alunoTurma || '')}</small>
                                        </div>
                                    </div>
                                </td>
                                <td><span class="badge" style="background: #8b5cf6; font-size: 10px;">${escapeHTML(a.tipoTarefaLabel || '')}</span></td>
                                <td><small>${a.dataEntradaFormatada || (a.dataEntrada ? new Date(a.dataEntrada).toLocaleDateString('pt-BR') : '-')}</small></td>
                                <td><small>${a.saida?.dataHoraFormatada || '-'}</small></td>
                                <td><span class="badge" style="background: ${r.color}; font-size: 10px;">${r.icon} ${escapeHTML(r.label)}</span></td>
                                <td class="text-center">
                                    <div class="d-flex gap-1 justify-content-center">
                                        <button class="btn btn-sm btn-info" onclick="verAtendimento('${a.id}')" title="Ver detalhes"><i class="fas fa-eye"></i></button>
                                        <button class="btn btn-sm btn-danger" onclick="excluirAtendimentoConcluido('${a.id}', '${escapeHTML(a.alunoNome || '')}')" title="Excluir"><i class="fas fa-trash"></i></button>
                                    </div>
                                </td>
                            </tr>`;
                    }).join('')}
                </tbody>
            </table>
        </div>`;
}

function renderizarPaginacaoConcluidos(totalPaginas) {
    const container = safeGet('paginacaoConcluidos');
    const info = safeGet('infoPaginacaoConcluidos');
    if (!container) return;
    
    if (info) info.textContent = `Página ${__concluidosPaginaAtual} de ${totalPaginas}`;
    if (totalPaginas <= 1) { container.innerHTML = ''; return; }
    
    let html = '<nav><ul class="pagination pagination-sm mb-0">';
    html += `<li class="page-item ${__concluidosPaginaAtual === 1 ? 'disabled' : ''}"><a class="page-link" href="#" onclick="event.preventDefault(); ${__concluidosPaginaAtual > 1 ? `carregarAtendimentosConcluidos(${__concluidosPaginaAtual - 1})` : ''}"><i class="fas fa-chevron-left"></i></a></li>`;
    
    const inicio = Math.max(1, __concluidosPaginaAtual - 2);
    const fim = Math.min(totalPaginas, __concluidosPaginaAtual + 2);
    
    if (inicio > 1) {
        html += `<li class="page-item"><a class="page-link" href="#" onclick="event.preventDefault(); carregarAtendimentosConcluidos(1)">1</a></li>`;
        if (inicio > 2) html += `<li class="page-item disabled"><span class="page-link">...</span></li>`;
    }
    
    for (let i = inicio; i <= fim; i++) {
        html += `<li class="page-item ${i === __concluidosPaginaAtual ? 'active' : ''}"><a class="page-link" href="#" onclick="event.preventDefault(); carregarAtendimentosConcluidos(${i})">${i}</a></li>`;
    }
    
    if (fim < totalPaginas) {
        if (fim < totalPaginas - 1) html += `<li class="page-item disabled"><span class="page-link">...</span></li>`;
        html += `<li class="page-item"><a class="page-link" href="#" onclick="event.preventDefault(); carregarAtendimentosConcluidos(${totalPaginas})">${totalPaginas}</a></li>`;
    }
    
    html += `<li class="page-item ${__concluidosPaginaAtual === totalPaginas ? 'disabled' : ''}"><a class="page-link" href="#" onclick="event.preventDefault(); ${__concluidosPaginaAtual < totalPaginas ? `carregarAtendimentosConcluidos(${__concluidosPaginaAtual + 1})` : ''}"><i class="fas fa-chevron-right"></i></a></li>`;
    html += '</ul></nav>';
    container.innerHTML = html;
}

async function excluirAtendimentoConcluido(atendimentoId, alunoNome) {
    if (!atendimentoId) return;
    
    const confirmar1 = await confirm(`⚠️ Tem certeza que deseja EXCLUIR este atendimento?\n\nAluno: ${alunoNome}`);
    if (!confirmar1) return;
    
    const confirmar2 = await confirm('⚠️ ÚLTIMA CONFIRMAÇÃO!');
    if (!confirmar2) return;
    
    try {
        const response = await fetch(`/api/assistente-social/atendimento/${atendimentoId}`, {
            method: 'DELETE',
            headers: { 'Authorization': `Bearer ${token}` }
        });
        const data = await response.json();
        if (data.success) {
            const row = document.querySelector(`tr[data-id="${atendimentoId}"]`);
            if (row) {
                row.style.transition = 'all 0.3s';
                row.style.opacity = '0';
                row.style.transform = 'translateX(-20px)';
                setTimeout(() => {
                    row.remove();
                    const contador = safeGet('contadorConcluidos');
                    if (contador) {
                        const atual = parseInt(contador.textContent) || 0;
                        contador.textContent = Math.max(0, atual - 1);
                    }
                    const tabela = document.querySelector('#listaConcluidos tbody');
                    if (tabela && tabela.children.length === 0) {
                        carregarAtendimentosConcluidos(__concluidosPaginaAtual);
                    }
                }, 300);
            }
            mostrarToastConcluido('✅ Atendimento excluído!', 'success');
            carregarDashboard();
            carregarLembretes();
        }
    } catch (error) {}
}

// ============================================
// ⚠️ EXCLUSÃO EM MASSA
// ============================================
function abrirExclusaoEmMassa() {
    const modalHtml = `
        <div class="modal fade" id="modalExclusaoMassa" tabindex="-1">
            <div class="modal-dialog"><div class="modal-content">
                <div class="modal-header bg-danger text-white">
                    <h5 class="modal-title"><i class="fas fa-exclamation-triangle"></i> Exclusão em Massa</h5>
                    <button type="button" class="btn-close btn-close-white" data-bs-dismiss="modal"></button>
                </div>
                <div class="modal-body">
                    <div class="mostrarToastConcluido mostrarToastConcluido-danger"><strong>⚠️ ATENÇÃO!</strong><br>Esta ação é <strong>IRREVERSÍVEL</strong>.</div>
                    <div class="mb-3"><label class="form-label">Excluir finalizados antes de:</label><input type="date" id="massaDataCorte" class="form-control" value="${new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString().split('T')[0]}"></div>
                    <div class="mb-3"><label class="form-label">Digite "CONFIRMAR":</label><input type="text" id="massaConfirmacao" class="form-control" placeholder="Digite CONFIRMAR" autocomplete="off"></div>
                </div>
                <div class="modal-footer">
                    <button type="button" class="btn btn-secondary" data-bs-dismiss="modal">Cancelar</button>
                    <button type="button" class="btn btn-danger" onclick="confirmarExclusaoMassa()"><i class="fas fa-trash-alt"></i> Excluir Definitivamente</button>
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
    if (confirmacao !== 'CONFIRMAR') { mostrarToastConcluido('⚠️ Digite "CONFIRMAR"', 'error'); return; }
    if (!dataCorte) { mostrarToastConcluido('⚠️ Selecione uma data', 'error'); return; }
    
    const modal = bootstrap.Modal.getInstance(safeGet('modalExclusaoMassa'));
    if (modal) modal.hide();
    
    try {
        const response = await fetch('/api/assistente-social/atendimentos/exclusao-massa', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
            body: JSON.stringify({ dataCorte, status: 'finalizado', confirmacao: 'CONFIRMAR' })
        });
        const ct = response.headers.get('content-type') || '';
        if (!ct.includes('application/json')) { mostrarToastConcluido('⚠️ Indisponível.', 'error'); return; }
        const data = await response.json();
        if (data.success) {
            mostrarToastConcluido(`✅ ${data.excluidos || 0} atendimentos excluídos!`, 'success');
            carregarAtendimentosConcluidos(1);
            carregarDashboard();
        } else mostrarToastConcluido('❌ ' + (data.error || 'Erro'), 'error');
    } catch (error) { mostrarToastConcluido('Erro ao excluir em massa', 'error'); }
}


// Substitui a lista inteira (não duplica) e mantém a turma escolhida
function preencherTurmasConcluidos(turmas) {
    const select = safeGet('filtroConcluidosTurma');
    if (!select || !Array.isArray(turmas)) return;
    const escolhida = select.value;
    select.replaceChildren(new Option('Todas as turmas', ''), ...turmas.map(t => new Option(t, t)));
    select.value = escolhida;
}