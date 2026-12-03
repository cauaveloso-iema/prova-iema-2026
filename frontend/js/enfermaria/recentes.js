// frontend/js/enfermaria/recentes.js (extraído de enfermaria.js)

async function carregarTurmasParaDashboardRecentes() {
    try {
        if (__turmasCache.dados && (Date.now() - __turmasCache.timestamp < __TURMAS_CACHE_MS)) {
            const select = safeGet('filtroAtendimentosRecentesTurma');
            if (select && select.options.length <= 1) {
                select.innerHTML = '<option value="">Todas as turmas</option>';
                __turmasCache.dados.forEach(turma => {
                    select.innerHTML += `<option value="${escapeHTML(turma)}">${escapeHTML(turma)}</option>`;
                });
            }
            return;
        }
        const response = await fetch('/api/enfermaria/turmas', { headers: { 'Authorization': `Bearer ${token}` } });
        const data = await response.json();
        if (data.success && Array.isArray(data.turmas)) {
            __turmasCache = { dados: data.turmas, timestamp: Date.now() };
            const select = safeGet('filtroAtendimentosRecentesTurma');
            if (select) {
                const valorAtual = select.value;
                select.innerHTML = '<option value="">Todas as turmas</option>';
                data.turmas.forEach(turma => {
                    select.innerHTML += `<option value="${escapeHTML(turma)}">${escapeHTML(turma)}</option>`;
                });
                if (valorAtual) select.value = valorAtual;
            }
        }
    } catch (error) {}
}

// ============================================
// 🆕 DASHBOARD - ATENDIMENTOS RECENTES
// ============================================
async function carregarAtendimentosRecentes(pagina = 1, forcar = false) {
    const container = safeGet('listaAtendimentosRecentes');
    if (!container) return;

    if (__carregandoRecentes) return;

    const agora = Date.now();
    if (!forcar && pagina === __atendimentosRecentesPaginacao.page &&
        (agora - __ultimaCargaRecentes) < CACHE_RECENTES_MS &&
        __atendimentosRecentes.length > 0) {
        return;
    }

    __carregandoRecentes = true;

    const busca = (safeGet('filtroAtendimentosRecentesBusca')?.value || '').trim();
    const turma = safeGet('filtroAtendimentosRecentesTurma')?.value || '';

    container.innerHTML = `
        <div class="text-center py-4">
            <div class="spinner-border spinner-border-sm text-primary" role="status"></div>
            <p class="text-muted mt-2 mb-0">Carregando atendimentos...</p>
        </div>`;

    try {
        const params = new URLSearchParams();
        params.append('limit', '20');
        params.append('page', pagina);
        if (turma) params.append('turma', turma);
        if (busca) params.append('busca', busca);

        const response = await fetch(`/api/enfermaria/listar?${params.toString()}`, {
            headers: { 'Authorization': `Bearer ${token}` }
        });

        if (!response.ok) throw new Error(`HTTP ${response.status}`);

        const data = await response.json();

        if (!data.success || !Array.isArray(data.atendimentos)) {
            container.innerHTML = `<div class="alert alert-warning">Nenhum atendimento encontrado</div>`;
            return;
        }

        __atendimentosRecentesPaginacao = {
            page: parseInt(data.paginacao?.page) || pagina,
            total: parseInt(data.paginacao?.total) || data.atendimentos.length,
            pages: parseInt(data.paginacao?.pages) || 1,
            limit: parseInt(data.paginacao?.limit) || 20
        };

        __atendimentosRecentes = data.atendimentos;
        __ultimaCargaRecentes = Date.now();

        atualizarContadorAtendimentosRecentes(__atendimentosRecentesPaginacao.total);
        renderizarListaAtendimentosRecentes(data.atendimentos);
        renderizarPaginacaoAtendimentosRecentes();
    } catch (error) {
        console.error('Erro ao carregar atendimentos:', error);
        container.innerHTML = `<div class="alert alert-danger">
            <i class="fas fa-exclamation-triangle"></i> Erro ao carregar
            <button class="btn btn-sm btn-outline-danger ms-2" onclick="carregarAtendimentosRecentes(1, true)">
                <i class="fas fa-sync-alt"></i> Tentar novamente
            </button>
        </div>`;
    } finally {
        __carregandoRecentes = false;
    }
}

function atualizarContadorAtendimentosRecentes(total) {
    const el = safeGet('contadorAtendimentosRecentes');
    if (el) el.textContent = total;
}

function renderizarListaAtendimentosRecentes(lista) {
    const container = safeGet('listaAtendimentosRecentes');
    if (!container) return;
    
    if (!lista || lista.length === 0) {
        container.innerHTML = `
            <div class="text-center py-4 text-muted">
                <i class="fas fa-inbox fa-3x mb-3" style="color:#cbd5e1;"></i>
                <p>Nenhum atendimento corresponde aos filtros</p>
            </div>`;
        return;
    }
    
    container.innerHTML = `
        <div class="table-responsive">
            <table class="table table-hover table-sm align-middle">
                <thead style="background: #e8f5e9;">
                    <tr>
                        <th style="width: 25%;">Aluno</th>
                        <th style="width: 12%;">Turma</th>
                        <th style="width: 20%;">Entrada</th>
                        <th style="width: 13%;">Status</th>
                        <th style="width: 30%; text-align: center;">Ações</th>
                    </tr>
                </thead>
                <tbody>
                    ${lista.map(a => {
                        const estaMascarado = a._mascarado === true;
                        const badge = a.status === 'finalizado'
                            ? '<span class="badge bg-success">✅ Finalizado</span>'
                            : '<span class="badge bg-warning text-dark">⏳ Em Atendimento</span>';
                        const badgeBloqueado = estaMascarado
                            ? '<span class="badge" style="background:#fef3c7;color:#92400e;margin-left:4px;" title="Criado por outro profissional"><i class="fas fa-lock"></i></span>'
                            : '';
                        
                        const dataEntrada = a.entrada?.dataHoraFormatada || (a.entrada?.dataHora ? new Date(a.entrada.dataHora).toLocaleString('pt-BR') : '-');
                        
                        return `
                            <tr data-id="${a.id}">
                                <td>
                                    <div class="d-flex align-items-center gap-2">
                                        <img src="${a.alunoFoto || gerarAvatarSVG(a.alunoNome || '?')}" 
                                             style="width: 32px; height: 32px; border-radius: 50%;" alt=""
                                             onerror="this.onerror=null; this.src='${gerarAvatarSVG(a.alunoNome || '?')}'">
                                        <div>
                                            <strong style="font-size: 13px;">${escapeHTML(a.alunoNome || '')}</strong>
                                            <br><small class="text-muted" style="font-size: 11px;">${escapeHTML(a.alunoMatricula || '')}</small>
                                        </div>
                                    </div>
                                </td>
                                <td><small>${escapeHTML(a.alunoTurma || '-')}</small></td>
                                <td><small>${dataEntrada}</small></td>
                                <td>${badge}${badgeBloqueado}</td>
                                <td class="text-center">
                                    <div class="d-flex gap-1 justify-content-center flex-wrap">
                                        <button class="btn btn-sm btn-info" onclick="verAtendimento('${a.id}')" title="Ver detalhes">
                                            <i class="fas fa-eye"></i>
                                        </button>
                                        ${!estaMascarado ? `
                                            <button class="btn btn-sm btn-warning" onclick="editarAtendimento('${a.id}')" title="Editar">
                                                <i class="fas fa-edit"></i>
                                            </button>
                                        ` : ''}
                                        <button class="btn btn-sm btn-success" onclick="imprimirAtendimentoIndividual('${a.id}')" title="Imprimir">
                                            <i class="fas fa-print"></i>
                                        </button>
                                        ${!estaMascarado ? `
                                            <button class="btn btn-sm btn-danger" onclick="excluirAtendimento('${a.id}', '${escapeHTML(a.alunoNome || '')}')" title="Excluir">
                                                <i class="fas fa-trash"></i>
                                            </button>
                                        ` : ''}
                                    </div>
                                </td>
                            </tr>`;
                    }).join('')}
                </tbody>
            </table>
        </div>`;
}

function renderizarPaginacaoAtendimentosRecentes() {
    let pagContainer = safeGet('paginacaoAtendimentosRecentes');
    
    if (!pagContainer) {
        const listaContainer = safeGet('listaAtendimentosRecentes');
        if (!listaContainer) return;
        
        pagContainer = document.createElement('div');
        pagContainer.id = 'paginacaoAtendimentosRecentes';
        pagContainer.style.cssText = `
            display: flex;
            justify-content: center;
            align-items: center;
            gap: 15px;
            padding: 15px 0 5px 0;
            border-top: 1px solid #e5e7eb;
            margin-top: 10px;
        `;
        listaContainer.parentNode.insertBefore(pagContainer, listaContainer.nextSibling);
    }
    
    const { page, pages, total, limit } = __atendimentosRecentesPaginacao;
    
    if (pages <= 1) {
        pagContainer.style.display = 'none';
        return;
    }
    
    pagContainer.style.display = 'flex';
    
    const inicio = (page - 1) * limit + 1;
    const fim = Math.min(page * limit, total);
    
    pagContainer.innerHTML = `
        <button class="btn btn-sm btn-outline-secondary" 
                onclick="carregarAtendimentosRecentes(${page - 1}, true)"
                ${page <= 1 ? 'disabled' : ''}>
            <i class="fas fa-chevron-left"></i> Anterior
        </button>
        
        <span style="font-size: 13px; color: #6b7280; font-weight: 500; text-align: center; line-height: 1.4;">
            Página <strong>${page}</strong> de <strong>${pages}</strong>
            <br>
            <small style="font-size: 11px;">Mostrando ${inicio}-${fim} de ${total} registros</small>
        </span>
        
        <button class="btn btn-sm btn-outline-secondary" 
                onclick="carregarAtendimentosRecentes(${page + 1}, true)"
                ${page >= pages ? 'disabled' : ''}>
            Próxima <i class="fas fa-chevron-right"></i>
        </button>
    `;
}

function configurarFiltrosAtendimentosRecentes() {
    const busca = safeGet('filtroAtendimentosRecentesBusca');
    if (busca && !busca.dataset.listenerAttached) {
        busca.dataset.listenerAttached = 'true';
        let timeout;
        busca.addEventListener('input', () => {
            clearTimeout(timeout);
            timeout = setTimeout(() => carregarAtendimentosRecentes(1, true), 300);
        });
    }
    
    const turma = safeGet('filtroAtendimentosRecentesTurma');
    if (turma && !turma.dataset.listenerAttached) {
        turma.dataset.listenerAttached = 'true';
        turma.addEventListener('change', () => carregarAtendimentosRecentes(1, true));
    }
}
