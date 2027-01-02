// frontend/js/gestao-geral/atrasos-lista.js (extraído de gestao-geral.js)

async function carregarAtrasosRecentes(pagina = null) {
    const container = safeGet('listaAtrasosRecentes');
    if (!container) return;

    if (pagina === null) pagina = paginacaoAtrasosState.paginaAtual;
    paginacaoAtrasosState.paginaAtual = pagina;

    const busca = (safeGet('filtroAtrasosRecentesBusca')?.value || '').trim();
    const turma = safeGet('filtroAtrasosRecentesTurma')?.value || '';
    const motivo = safeGet('filtroAtrasosRecentesMotivo')?.value || '';
    const dataInicio = safeGet('filtroAtrasosRecentesDataInicio')?.value || '';
    const dataFim = safeGet('filtroAtrasosRecentesDataFim')?.value || '';

    const limit = paginacaoAtrasosState.porPagina;

    // Mostra o loading
    container.innerHTML = `
        <div class="text-center py-4">
            <div class="spinner-border spinner-border-sm text-primary" role="status"></div>
            <p class="text-muted mt-2 mb-0">Carregando atrasos...</p>
        </div>`;

    try {
        const params = new URLSearchParams();
        params.append('limit', limit);
        params.append('page', pagina);
        
        if (turma) params.append('turma', turma);
        if (busca) params.append('alunoNome', busca);
        if (motivo) params.append('motivo', motivo);
        if (dataInicio) params.append('dataInicio', dataInicio);
        if (dataFim) params.append('dataFim', dataFim);

        const response = await fetch(`/api/gestao-geral/atraso/listar?${params.toString()}`, {
            headers: { 'Authorization': `Bearer ${token}` }
        });
        const data = await response.json();

        if (!data.success || !Array.isArray(data.atrasos) || data.atrasos.length === 0) {
            container.innerHTML = `
                <div class="text-center py-4 text-muted">
                    <i class="fas fa-inbox fa-3x mb-3" style="color:#cbd5e1;"></i>
                    <p>Nenhum atraso registrado.</p>
                </div>`;
            paginacaoAtrasosState.totalRegistros = 0;
            paginacaoAtrasosState.totalPaginas = 0;
            return;
        }

        paginacaoAtrasosState.totalRegistros = data.total || 0;
        paginacaoAtrasosState.totalPaginas = data.totalPages || 1;

        __atrasosRecentes = data.atrasos;
        atualizarContadorAtrasosRecentes(data.total || 0);
        renderizarListaAtrasosRecentes(data.atrasos);

    } catch (error) {
        console.error('Erro ao carregar atrasos:', error);
        container.innerHTML = `
            <div class="alert alert-danger text-center">
                <i class="fas fa-exclamation-triangle"></i> 
                Erro ao carregar a lista de atrasos.
            </div>`;
    }
}

function atualizarContadorAtrasosRecentes(total) {
    const el = safeGet('contadorAtrasosRecentes');
    if (el) el.textContent = total;
}

function renderizarListaAtrasosRecentes(lista) {
    const container = safeGet('listaAtrasosRecentes');
    if (!container) return;
    
    if (lista.length === 0) {
        container.innerHTML = `
            <div class="text-center py-4 text-muted">
                <i class="fas fa-inbox fa-3x mb-3" style="color:#cbd5e1;"></i>
                <p>Nenhum atraso corresponde aos filtros</p>
            </div>`;
        return;
    }
    
    const corMotivo = {
        'onibus': '#1e3c72',
        'transito': '#0284c7',
        'problemas_pessoais': '#f59e0b',
        'fardamento': '#8b5cf6',
        'outros': '#6b7280'
    };
    
    const thStyle = 'padding: 12px; text-align: left; border-bottom: 2px solid #dee2e6; font-weight: 600; color: #495057; white-space: nowrap;';
    const tdStyle = 'padding: 12px; vertical-align: middle; border-bottom: 1px solid #dee2e6; white-space: nowrap;';

    container.innerHTML = `
        <div class="table-responsive" style="overflow-x: auto; width: 100%;">
            <table class="table table-hover" style="width: 100%; border-collapse: collapse; margin-bottom: 0;">
                <thead style="background-color: #f8f9fa;">
                    <tr>
                        <th style="${thStyle}">Data/Hora</th>
                        <th style="${thStyle}">Aluno</th>
                        <th style="${thStyle}">Turma</th>
                        <th style="${thStyle}">Motivo</th>
                        <th style="${thStyle}">Responsável</th>
                        <th style="${thStyle}">Assinatura</th>
                        <th style="${thStyle} text-align: center;">Ações</th>
                    </tr>
                </thead>
                <tbody>
                    ${lista.map(a => {
                        const cor = corMotivo[a.motivo] || '#6b7280';
                        return `
                            <tr>
                                <td style="${tdStyle}">${a.dataHoraFormatada || new Date(a.dataHora).toLocaleString('pt-BR')}</td>
                                <td style="${tdStyle}">
                                    <strong>${escapeHTML(a.alunoNome || '')}</strong><br>
                                    <small class="text-muted">${escapeHTML(a.alunoMatricula || '')}</small>
                                </td>
                                <td style="${tdStyle}">${escapeHTML(a.alunoTurma || '-')}</td>
                                <td style="${tdStyle}">
                                    <span class="badge" style="background: ${cor}; font-size: 11px;">
                                        ${escapeHTML(a.motivoLabel || a.motivo || '-')}
                                    </span>
                                </td>
                                <td style="${tdStyle}">
                                    ${a.responsavelNome ? `
                                        <div style="font-size:12px; line-height: 1.3;">
                                            <strong>${escapeHTML(a.responsavelNome)}</strong>
                                            ${a.responsavelCPF ? `<br><small style="color: #6c757d;">CPF: ${escapeHTML(a.responsavelCPF)}</small>` : ''}
                                        </div>` : '<span style="color: #6c757d;">-</span>'}
                                </td>
                                <td style="${tdStyle}">
                                    ${a.temAssinatura 
                                        ? '<span class="badge bg-success"><i class="fas fa-signature"></i> Assinado</span>' 
                                        : '<span class="badge bg-secondary">Sem</span>'}
                                </td>
                                <td style="${tdStyle} text-align: center;">
                                    <div style="display: flex; gap: 4px; justify-content: center;">
                                        <button class="btn btn-sm btn-info" onclick="verAtraso('${a.id}')" title="Ver detalhes" style="padding: 4px 8px;">
                                            <i class="fas fa-eye"></i>
                                        </button>
                                        <button class="btn btn-sm btn-primary" onclick="imprimirAtraso('${a.id}')" title="Imprimir" style="padding: 4px 8px;">
                                            <i class="fas fa-print"></i>
                                        </button>
                                        <button class="btn btn-sm btn-warning" onclick="editarAtraso('${a.id}')" title="Editar" style="padding: 4px 8px;">
                                            <i class="fas fa-edit"></i>
                                        </button>
                                        <button class="btn btn-sm btn-danger" onclick="excluirAtraso('${a.id}', '${escapeHTML(a.alunoNome || '')}')" title="Excluir" style="padding: 4px 8px;">
                                            <i class="fas fa-trash"></i>
                                        </button>
                                    </div>
                                </td>
                            </tr>
                        `;
                    }).join('')}
                </tbody>
            </table>
        </div>
        ${renderizarPaginacaoAtrasos()}
    `;
}

// 🆕 Renderiza paginação dos atrasos
function renderizarPaginacaoAtrasos() {
    const { paginaAtual, totalPaginas, totalRegistros, porPagina } = paginacaoAtrasosState;

    if (totalPaginas <= 1) {
        return `<p class="text-muted text-end mt-2"><small>${totalRegistros} registro(s) encontrado(s)</small></p>`;
    }

    const maxBotoes = 5;
    let inicio = Math.max(1, paginaAtual - Math.floor(maxBotoes / 2));
    let fim = Math.min(totalPaginas, inicio + maxBotoes - 1);

    if (fim - inicio + 1 < maxBotoes) {
        inicio = Math.max(1, fim - maxBotoes + 1);
    }

    let botoes = '';

    botoes += paginaAtual > 1
        ? `<li class="page-item"><a class="page-link" href="#" onclick="event.preventDefault(); carregarAtrasosRecentes(1)" title="Primeira"><i class="fas fa-angle-double-left"></i></a></li>`
        : `<li class="page-item disabled"><span class="page-link"><i class="fas fa-angle-double-left"></i></span></li>`;

    botoes += paginaAtual > 1
        ? `<li class="page-item"><a class="page-link" href="#" onclick="event.preventDefault(); carregarAtrasosRecentes(${paginaAtual - 1})" title="Anterior"><i class="fas fa-angle-left"></i></a></li>`
        : `<li class="page-item disabled"><span class="page-link"><i class="fas fa-angle-left"></i></span></li>`;

    if (inicio > 1) {
        botoes += `<li class="page-item disabled"><span class="page-link">…</span></li>`;
    }

    for (let i = inicio; i <= fim; i++) {
        botoes += i === paginaAtual
            ? `<li class="page-item active"><span class="page-link">${i}</span></li>`
            : `<li class="page-item"><a class="page-link" href="#" onclick="event.preventDefault(); carregarAtrasosRecentes(${i})">${i}</a></li>`;
    }

    if (fim < totalPaginas) {
        botoes += `<li class="page-item disabled"><span class="page-link">…</span></li>`;
    }

    botoes += paginaAtual < totalPaginas
        ? `<li class="page-item"><a class="page-link" href="#" onclick="event.preventDefault(); carregarAtrasosRecentes(${paginaAtual + 1})" title="Próxima"><i class="fas fa-angle-right"></i></a></li>`
        : `<li class="page-item disabled"><span class="page-link"><i class="fas fa-angle-right"></i></span></li>`;

    botoes += paginaAtual < totalPaginas
        ? `<li class="page-item"><a class="page-link" href="#" onclick="event.preventDefault(); carregarAtrasosRecentes(${totalPaginas})" title="Última"><i class="fas fa-angle-double-right"></i></a></li>`
        : `<li class="page-item disabled"><span class="page-link"><i class="fas fa-angle-double-right"></i></span></li>`;

    const de = (paginaAtual - 1) * porPagina + 1;
    const ate = Math.min(paginaAtual * porPagina, totalRegistros);

    return `
        <div class="paginacao-modulo" style="display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 10px; margin-top: 16px; padding-top: 12px; border-top: 1px solid #e5e7eb;">
            <small class="text-muted">
                Mostrando <strong>${de}</strong>–<strong>${ate}</strong> de <strong>${totalRegistros}</strong> registros
            </small>
            <nav aria-label="Paginação">
                <ul class="pagination pagination-sm mb-0" style="gap: 2px;">
                    ${botoes}
                </ul>
            </nav>
        </div>
    `;
}

// ============================================
// 🔧 INICIALIZAÇÃO DOS FILTROS
// ============================================
function configurarFiltrosAtrasosRecentes() {
    const selectTurma = safeGet('filtroAtrasosRecentesTurma');
    if (selectTurma && selectTurma.options.length <= 1) {
        fetch('/api/gestao-geral/atraso/turmas', {
            headers: { 'Authorization': `Bearer ${token}` }
        })
        .then(r => r.json())
        .then(data => {
            if (data.success && Array.isArray(data.turmas)) {
                // Substitui a lista inteira: chamadas simultâneas não duplicam as turmas
                const escolhida = selectTurma.value;
                const primeira = selectTurma.options[0]?.outerHTML || '<option value="">Todas as turmas</option>';
                selectTurma.innerHTML = primeira + data.turmas.map(t => `<option value="${escapeHTML(t)}">${escapeHTML(t)}</option>`).join('');
                selectTurma.value = escolhida;
            }
        })
        .catch(e => console.warn('Erro ao buscar turmas:', e));
    }

    const busca = safeGet('filtroAtrasosRecentesBusca');
    if (busca && !busca.dataset.listenerAttached) {
        busca.dataset.listenerAttached = 'true';
        let timeout;
        busca.addEventListener('input', () => {
            clearTimeout(timeout);
            timeout = setTimeout(() => carregarAtrasosRecentes(1), 400);
        });
    }
    
    const filtros = [
        'filtroAtrasosRecentesTurma', 
        'filtroAtrasosRecentesMotivo', 
        'filtroAtrasosRecentesDataInicio', 
        'filtroAtrasosRecentesDataFim'
    ];
    
    filtros.forEach(id => {
        const el = safeGet(id);
        if (el && !el.dataset.listenerAttached) {
            el.dataset.listenerAttached = 'true';
            el.addEventListener('change', () => carregarAtrasosRecentes(1));
        }
    });
}

function popularFiltroTurmasAtrasosRecentes() {
    const select = safeGet('filtroAtrasosRecentesTurma');
    if (!select) return;
    
    const valorAtual = select.value;
    const turmas = [...new Set(__atrasosRecentes.map(a => a.alunoTurma).filter(Boolean))].sort();
    
    select.innerHTML = '<option value="">Todas as turmas</option>';
    turmas.forEach(t => {
        select.innerHTML += `<option value="${escapeHTML(t)}">${escapeHTML(t)}</option>`;
    });
    
    if (valorAtual && turmas.includes(valorAtual)) select.value = valorAtual;
}

window.carregarAtrasosRecentes = carregarAtrasosRecentes;