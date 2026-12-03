// frontend/js/secretaria/declaracoes-historico.js (extraído de secretaria.js)

async function carregarHistoricoDeclaracoes() {
    const container = safeGet('listaDeclaracoes');
    if (!container) return;
    const tipo = safeGet('histFiltroTipo')?.value || 'todas';
    const nome = safeGet('histFiltroNome')?.value?.trim() || '';
    const dataInicio = safeGet('histFiltroDataInicio')?.value || '';
    const dataFim = safeGet('histFiltroDataFim')?.value || '';
    const impresso = safeGet('histFiltroImpresso')?.value || '';

    container.innerHTML = `<div class="text-center py-3"><div class="loading-spinner"></div><p>Buscando declarações...</p></div>`;

    try {
        const params = new URLSearchParams();
        if (tipo && tipo !== 'todas') params.append('tipo', tipo);
        if (nome) params.append('nome', nome);
        if (dataInicio) params.append('dataInicio', dataInicio);
        if (dataFim) params.append('dataFim', dataFim);
        if (impresso) params.append('impresso', impresso);

        const response = await fetch(`/api/secretaria/declaracoes?${params.toString()}`, {
            headers: { 'Authorization': `Bearer ${token}` }
        });
        const data = await response.json();
        if (!data.success) { container.innerHTML = `<div class="alert alert-danger">Erro ao buscar declarações</div>`; return; }

        declaracoesHistorico = data.declaracoes || [];
        const countEl = safeGet('countDeclaracoes');
        if (countEl) countEl.textContent = data.total || 0;

        if (declaracoesHistorico.length === 0) {
            container.innerHTML = `<div class="empty-relatorio" style="padding: 40px 20px;">
                <i class="fas fa-scroll"></i><h5>Nenhuma declaração encontrada</h5>
                <p>Não há declarações emitidas com os filtros aplicados.</p></div>`;
            return;
        }

        container.innerHTML = `<div class="decl-historico-lista">
            ${declaracoesHistorico.map(d => {
                const tipoLabel = {
                    'aluno': 'Declaração de Aluno',
                    'responsavel': 'Declaração de Pais/Responsáveis',
                    'professor_bolsista': 'Declaração de Professor/Bolsista'
                }[d.tipo] || d.tipo;
                const tipoIcone = {
                    'aluno': 'fa-user-graduate',
                    'responsavel': 'fa-user-friends',
                    'professor_bolsista': 'fa-chalkboard-teacher'
                }[d.tipo] || 'fa-scroll';
                const tipoCor = {
                    'aluno': '#10b981',
                    'responsavel': '#3b82f6',
                    'professor_bolsista': '#f59e0b'
                }[d.tipo] || '#6b7280';

                return `<div class="decl-historico-item">
                    <div class="decl-historico-icon" style="background:${tipoCor};">
                        <i class="fas ${tipoIcone}"></i>
                    </div>
                    <div class="decl-historico-info">
                        <div class="decl-historico-tipo">${escapeHTML(tipoLabel)}</div>
                        <div class="decl-historico-nome">
                            <i class="fas fa-user"></i> ${escapeHTML(d.dados?.nome || '-')}
                        </div>
                        <div class="decl-historico-meta">
                            <span><i class="fas fa-calendar"></i> ${d.dataFormatada || '-'}</span>
                            <span><i class="fas fa-user-tie"></i> ${escapeHTML(d.emitidoPorNome || '-')}</span>
                            ${d.impresso
                                ? `<span class="badge-impresso"><i class="fas fa-check-circle"></i> Impresso</span>`
                                : `<span class="badge-nao-impresso"><i class="fas fa-clock"></i> Não impresso</span>`}
                        </div>
                    </div>
                    <div class="decl-historico-actions">
                        <button class="btn-action-item btn-view-item" onclick="visualizarDeclaracao('${d.id}')" title="Visualizar">
                            <i class="fas fa-eye"></i></button>
                        <button class="btn-action-item btn-print-item" onclick="reimprimirDeclaracao('${d.id}')" title="Reimprimir">
                            <i class="fas fa-print"></i></button>
                        <button class="btn-action-item btn-delete-item" onclick="excluirDeclaracao('${d.id}')" title="Excluir">
                            <i class="fas fa-trash"></i></button>
                    </div>
                </div>`;
            }).join('')}
        </div>`;
    } catch (error) {
        container.innerHTML = `<div class="alert alert-danger">Erro ao buscar declarações</div>`;
    }
}

async function visualizarDeclaracao(id) {
    try {
        const response = await fetch(`/api/secretaria/declaracoes/${id}`, { headers: { 'Authorization': `Bearer ${token}` } });
        const data = await response.json();
        if (!data.success) { notificar('Erro ao carregar declaração', 'error'); return; }
        const html = gerarHTMLDeclaracao(data.declaracao.tipo, data.declaracao.dados);
        const win = window.open('', '_blank');
        win.document.write(html);
        win.document.close();
    } catch (error) { notificar('Erro ao carregar declaração', 'error'); }
}

async function reimprimirDeclaracao(id) {
    try {
        const response = await fetch(`/api/secretaria/declaracoes/${id}`, { headers: { 'Authorization': `Bearer ${token}` } });
        const data = await response.json();
        if (!data.success) { notificar('Erro ao carregar declaração', 'error'); return; }
        const html = gerarHTMLDeclaracao(data.declaracao.tipo, data.declaracao.dados);
        const win = window.open('', '_blank');
        win.document.write(html);
        win.document.close();
        win.onload = () => setTimeout(() => { win.print(); marcarDeclaracaoComoImpressa(id); }, 500);
    } catch (error) { notificar('Erro ao reimprimir', 'error'); }
}

async function excluirDeclaracao(id) {
    const confirmado = await confirmarInternoNotif('Tem certeza que deseja excluir esta declaração?\n\nEla sairá do histórico, mas o documento físico continua válido.');
    if (!confirmado) return;
    try {
        const response = await fetch(`/api/secretaria/declaracoes/${id}`, {
            method: 'DELETE', headers: { 'Authorization': `Bearer ${token}` }
        });
        const data = await response.json();
        if (data.success) {
            notificar('✅ Declaração excluída', 'success');
            carregarHistoricoDeclaracoes();
        }
    } catch (error) { notificar('Erro ao excluir', 'error'); }
}

function limparFiltrosHistorico() {
    ['histFiltroTipo', 'histFiltroNome', 'histFiltroDataInicio', 'histFiltroDataFim', 'histFiltroImpresso'].forEach(id => {
        const el = safeGet(id);
        if (!el) return;
        if (id === 'histFiltroTipo') el.value = 'todas';
        else el.value = '';
    });
    notificar('Filtros limpos', 'info', 1500);
}
