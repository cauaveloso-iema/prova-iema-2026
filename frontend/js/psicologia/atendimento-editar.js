// frontend/js/psicologia/atendimento-editar.js
// Funções globais extraídas de psicologia.js (continuam acessíveis pelo onclick do HTML).

// ============================================
// EDITAR ATENDIMENTO
// ============================================
async function abrirEditarAtendimento(atendimentoId) {
    if (!atendimentoId) return;
    try {
        const response = await fetch(`/api/psicologia/atendimento/${atendimentoId}`, { headers: { 'Authorization': `Bearer ${token}` } });
        const data = await response.json();
        if (!data.success || !data.atendimento) { mostrarToastConcluido('Erro ao carregar atendimento', 'error'); return; }
        const a = data.atendimento;
        const tiposDoAtendimento = a.tiposTarefa || [a.tipoTarefa];
        __tiposSelecionados = [...tiposDoAtendimento];
        const oldModal = safeGet('modalEditarAtendimento');
        if (oldModal) oldModal.remove();

        const tiposCards = Object.entries(TIPO_LABELS).map(([key, label]) => {
            const selecionado = tiposDoAtendimento.includes(key);
            return `<div class="tipo-card ${selecionado ? 'selected' : ''}" data-tipo="${key}" onclick="toggleTipoTarefaEdicao('${key}')"><i class="fas ${getIconePorTipoPsico(key)}"></i><span>${label}</span></div>`;
        }).join('');

        const modalHtml = `
            <div class="modal fade" id="modalEditarAtendimento" tabindex="-1">
                <div class="modal-dialog modal-lg modal-dialog-scrollable">
                    <div class="modal-content">
                        <div class="modal-header" style="background: linear-gradient(135deg, #14b8a6, #0d9488); color: white;">
                            <h5 class="modal-title"><i class="fas fa-edit"></i> Editar Atendimento</h5>
                            <button type="button" class="btn-close btn-close-white" data-bs-dismiss="modal"></button>
                        </div>
                        <div class="modal-body">
                            <input type="hidden" id="editAtendimentoId" value="${a.id}">
                            <input type="hidden" id="editTiposSelecionados" value="${tiposDoAtendimento.join(',')}">
                            <div style="display: flex; align-items: center; gap: 12px; padding: 12px; background: #f0fdfa; border-radius: 10px; margin-bottom: 16px;">
                                <img src="${gerarAvatarSVG(a.alunoNome)}" style="width: 50px; height: 50px; border-radius: 50%;" alt="">
                                <div style="flex: 1;">
                                    <h5 style="margin: 0; color: #0f766e;">${escapeHTML(a.alunoNome)}</h5>
                                    <small style="color: #6b7280;"><i class="fas fa-id-card"></i> ${escapeHTML(a.alunoMatricula || '-')} • <i class="fas fa-graduation-cap"></i> ${escapeHTML(a.alunoTurma || '-')}</small>
                                </div>
                            </div>
                            <div class="mb-3">
                                <label class="form-label">Tipos de Tarefa <span class="text-danger">*</span></label>
                                <small class="text-muted d-block mb-2"><i class="fas fa-info-circle"></i> Você pode marcar mais de um tipo.</small>
                                <div class="tipos-tarefa-grid" id="editTiposGrid">${tiposCards}</div>
                            </div>
                            <div class="mb-3"><label class="form-label">Descrição <span class="text-danger">*</span></label><textarea id="editDescricao" class="form-control" rows="3">${escapeHTML(a.entrada?.descricao || '')}</textarea></div>
                            <div class="row">
                                <div class="col-md-6 mb-3"><label class="form-label">Gravidade</label><select id="editGravidade" class="form-select"><option value="baixa" ${a.entrada?.gravidade === 'baixa' ? 'selected' : ''}>Baixa</option><option value="media" ${a.entrada?.gravidade === 'media' ? 'selected' : ''}>Média</option><option value="alta" ${a.entrada?.gravidade === 'alta' ? 'selected' : ''}>Alta</option><option value="critica" ${a.entrada?.gravidade === 'critica' ? 'selected' : ''}>Crítica</option></select></div>
                                <div class="col-md-6 mb-3"><label class="form-label">Prioridade</label><select id="editPrioridade" class="form-select"><option value="baixa" ${a.prioridade === 'baixa' ? 'selected' : ''}>Baixa</option><option value="normal" ${a.prioridade === 'normal' ? 'selected' : ''}>Normal</option><option value="alta" ${a.prioridade === 'alta' ? 'selected' : ''}>Alta</option><option value="urgente" ${a.prioridade === 'urgente' ? 'selected' : ''}>Urgente</option></select></div>
                            </div>
                            <div class="mb-3"><label class="form-label">Observações</label><textarea id="editObservacoes" class="form-control" rows="2">${escapeHTML(a.entrada?.observacoes || '')}</textarea></div>
                            <div id="editCamposEspecificos"></div>
                        </div>
                        <div class="modal-footer">
                            <button type="button" class="btn btn-secondary" data-bs-dismiss="modal"><i class="fas fa-times"></i> Cancelar</button>
                            <button type="button" class="btn btn-primary" onclick="salvarEdicaoAtendimento()"><i class="fas fa-save"></i> Salvar</button>
                        </div>
                    </div>
                </div>
            </div>`;

        document.body.insertAdjacentHTML('beforeend', modalHtml);
        new bootstrap.Modal(safeGet('modalEditarAtendimento')).show();
        preencherCamposEspecificosEdicaoPsico(tiposDoAtendimento, a.detalhes || {});
    } catch (error) { mostrarToastConcluido('Erro ao carregar para edição', 'error'); }
}

function getIconePorTipoPsico(tipo) {
    const icones = { 'escuta_acolhimento': 'fa-comments', 'manejo_crises_emocionais': 'fa-heartbeat', 'atividades_grupos': 'fa-users', 'acoes_atividades_saude': 'fa-notes-medical', 'acoes_socioemocionais_culturais': 'fa-palette', 'outros': 'fa-ellipsis-h' };
    return icones[tipo] || 'fa-tag';
}

function toggleTipoTarefaEdicao(tipo) {
    if (!tipo) return;
    const valoresAtuais = coletarValoresAtuaisEdicaoPsico();
    const idx = __tiposSelecionados.indexOf(tipo);
    if (idx >= 0) __tiposSelecionados.splice(idx, 1); else __tiposSelecionados.push(tipo);
    document.querySelectorAll('#editTiposGrid .tipo-card').forEach(c => {
        const t = c.getAttribute('data-tipo');
        if (__tiposSelecionados.includes(t)) c.classList.add('selected'); else c.classList.remove('selected');
    });
    const hidden = safeGet('editTiposSelecionados');
    if (hidden) hidden.value = __tiposSelecionados.join(',');
    renderizarCamposEspecificosEdicaoPsico();
    restaurarValoresEdicaoPsico(valoresAtuais);
}

function renderizarCamposEspecificosEdicaoPsico() {
    const container = safeGet('editCamposEspecificos');
    if (!container) return;
    if (__tiposSelecionados.length === 0) { container.innerHTML = ''; return; }
    const blocos = __tiposSelecionados.map(tipo => {
        const label = TIPO_LABELS[tipo] || tipo;
        let htmlTipo = '';
        switch (tipo) {
            case 'escuta_acolhimento': htmlTipo = `<div class="row"><div class="col-md-6 mb-3"><label class="form-label">Tipo de Escuta</label><select id="editDetalheTipoEscuta_${tipo}" class="form-select" data-detalhe-key="tipoEscuta"><option value="">Selecione...</option><option value="Individual">Individual</option><option value="Em Grupo">Em Grupo</option><option value="Com Responsável">Com Responsável</option><option value="Com Professor">Com Professor</option></select></div><div class="col-md-6 mb-3"><label class="form-label">Duração (minutos)</label><input type="number" id="editDetalheDuracaoEscuta_${tipo}" class="form-control" min="1" data-detalhe-key="duracaoEscuta"></div></div>`; break;
            case 'manejo_crises_emocionais': htmlTipo = `<div class="mb-3"><label class="form-label">Tipo de Crise</label><select id="editDetalheTipoCrise_${tipo}" class="form-select" data-detalhe-key="tipoCrise"><option value="">Selecione...</option><option value="Ansiedade">Ansiedade</option><option value="Pânico">Pânico</option><option value="Depressão">Depressão</option><option value="Agressividade">Agressividade</option><option value="Automutilação">Automutilação</option><option value="Ideação Suicida">Ideação Suicida</option><option value="Outro">Outro</option></select></div><div class="mb-3"><label class="form-label">Ações Tomadas</label><textarea id="editDetalheAcoesTomadas_${tipo}" class="form-control" rows="2" data-detalhe-key="acoesTomadas"></textarea></div><div class="mb-3"><label class="form-label">Encaminhamento Emergencial</label><input type="text" id="editDetalheEncaminhamentoEmergencial_${tipo}" class="form-control" data-detalhe-key="encaminhamentoEmergencial"></div>`; break;
            case 'atividades_grupos': htmlTipo = `<div class="row"><div class="col-md-6 mb-3"><label class="form-label">Nome da Atividade</label><input type="text" id="editDetalheNomeAtividade_${tipo}" class="form-control" data-detalhe-key="nomeAtividade"></div><div class="col-md-6 mb-3"><label class="form-label">Local</label><input type="text" id="editDetalheLocalAtividade_${tipo}" class="form-control" data-detalhe-key="localAtividade"></div></div><div class="row"><div class="col-md-6 mb-3"><label class="form-label">Participantes (separados por vírgula)</label><input type="text" id="editDetalheParticipantesAtividade_${tipo}" class="form-control" data-detalhe-key="participantesAtividade"></div><div class="col-md-6 mb-3"><label class="form-label">Duração (minutos)</label><input type="number" id="editDetalheDuracaoAtividade_${tipo}" class="form-control" min="1" data-detalhe-key="duracaoAtividade"></div></div>`; break;
            case 'acoes_atividades_saude': htmlTipo = `<div class="row"><div class="col-md-6 mb-3"><label class="form-label">Tema da Ação</label><input type="text" id="editDetalheTemaAcao_${tipo}" class="form-control" data-detalhe-key="temaAcao"></div><div class="col-md-6 mb-3"><label class="form-label">Local</label><input type="text" id="editDetalheLocalAcao_${tipo}" class="form-control" data-detalhe-key="localAcao"></div></div><div class="mb-3"><label class="form-label">Público Alvo</label><input type="text" id="editDetalhePublicoAlvo_${tipo}" class="form-control" data-detalhe-key="publicoAlvo"></div>`; break;
            case 'acoes_socioemocionais_culturais': htmlTipo = `<div class="row"><div class="col-md-6 mb-3"><label class="form-label">Tema Socioemocional</label><input type="text" id="editDetalheTemaSocioemocional_${tipo}" class="form-control" data-detalhe-key="temaSocioemocional"></div><div class="col-md-6 mb-3"><label class="form-label">Tipo de Atividade Cultural</label><input type="text" id="editDetalheTipoAtividadeCultural_${tipo}" class="form-control" data-detalhe-key="tipoAtividadeCultural"></div></div><div class="mb-3"><label class="form-label">Parcerias</label><input type="text" id="editDetalheParceria_${tipo}" class="form-control" data-detalhe-key="parceria"></div>`; break;
            case 'outros': htmlTipo = `<div class="mb-3"><label class="form-label">Especifique o Tipo de Tarefa</label><input type="text" id="editDetalheTipoTarefaOutros_${tipo}" class="form-control" data-detalhe-key="tipoTarefaOutros"></div>`; break;
            default: htmlTipo = '';
        }
        if (!htmlTipo) return '';
        return `<div class="bloco-tipo-especifico" data-tipo-bloco="${tipo}"><div class="bloco-tipo-header"><i class="fas fa-tag"></i> ${escapeHTML(label)}</div><div class="bloco-tipo-body">${htmlTipo}</div></div>`;
    }).filter(Boolean);
    const htmlExtras = `<div class="mt-3"><div class="mb-3"><label class="form-label">Contexto Familiar</label><textarea id="editDetalheContextoFamiliar" class="form-control" rows="2" data-detalhe-key="contextoFamiliar"></textarea></div><div class="mb-3"><label class="form-label">Histórico Anterior</label><textarea id="editDetalheHistoricoAnterior" class="form-control" rows="2" data-detalhe-key="historicoAnterior"></textarea></div><div class="mb-3"><label class="form-label">Providências Tomadas</label><textarea id="editDetalheProvidencias" class="form-control" rows="2" data-detalhe-key="providenciasTomadas"></textarea></div><div class="mb-3"><label class="form-label">Próximos Passos</label><textarea id="editDetalheProximosPassos" class="form-control" rows="2" data-detalhe-key="proximosPassos"></textarea></div></div>`;
    container.innerHTML = blocos.join('') + htmlExtras;
}

function preencherCamposEspecificosEdicaoPsico(tipos, detalhes) {
    __tiposSelecionados = Array.isArray(tipos) ? [...tipos] : [];
    document.querySelectorAll('#editTiposGrid .tipo-card').forEach(c => {
        const t = c.getAttribute('data-tipo');
        if (__tiposSelecionados.includes(t)) c.classList.add('selected'); else c.classList.remove('selected');
    });
    renderizarCamposEspecificosEdicaoPsico();
    if (!detalhes) return;
    const preencherTodos = (key, valorFormatado) => {
        const els = document.querySelectorAll(`#editCamposEspecificos [data-detalhe-key="${key}"]`);
        els.forEach(el => { el.value = valorFormatado; });
    };
    Object.entries(detalhes).forEach(([detKey, valor]) => {
        if (valor === undefined || valor === null || valor === '') return;
        if (detKey === 'tiposTarefaAdicionais') return;
        let valorFormatado = valor;
        if (Array.isArray(valor)) valorFormatado = valor.join(', ');
        preencherTodos(detKey, valorFormatado);
    });
}

function coletarValoresAtuaisEdicaoPsico() {
    const valores = {};
    document.querySelectorAll('#editCamposEspecificos [data-detalhe-key]').forEach(el => {
        const key = el.getAttribute('data-detalhe-key');
        if (valores[key] !== undefined && valores[key] !== '') return;
        if (el.value) valores[key] = el.value;
    });
    return valores;
}

function restaurarValoresEdicaoPsico(valores) {
    if (!valores || Object.keys(valores).length === 0) return;
    Object.entries(valores).forEach(([key, val]) => {
        document.querySelectorAll(`#editCamposEspecificos [data-detalhe-key="${key}"]`).forEach(el => { el.value = val; });
    });
}

function coletarDetalhesEdicaoPsico() {
    const detalhes = {};
    document.querySelectorAll('#editCamposEspecificos [data-detalhe-key]').forEach(el => {
        const key = el.getAttribute('data-detalhe-key');
        const val = el.value;
        if (!val) return;
        if (key === 'duracaoEscuta' || key === 'duracaoAtividade') { const n = parseInt(val); if (!isNaN(n) && n > 0) detalhes[key] = n; }
        else if (key === 'participantesAtividade' || key === 'profissionaisEnvolvidos') detalhes[key] = val.split(',').map(t => t.trim()).filter(t => t.length > 0);
        else detalhes[key] = val.trim();
    });
    return detalhes;
}

async function salvarEdicaoAtendimento() {
    const atendimentoId = safeGet('editAtendimentoId')?.value;
    const descricao = (safeGet('editDescricao')?.value || '').trim();
    const gravidade = safeGet('editGravidade')?.value;
    const prioridade = safeGet('editPrioridade')?.value;
    const observacoes = safeGet('editObservacoes')?.value || '';
    if (__tiposSelecionados.length === 0) { mostrarToastConcluido('Selecione pelo menos um tipo', 'error'); return; }
    if (!descricao) { mostrarToastConcluido('A descrição é obrigatória', 'error'); return; }
    const detalhesEnviados = coletarDetalhesEdicaoPsico();
    try {
        const response = await fetch(`/api/psicologia/atendimento/${atendimentoId}`, { method: 'PUT', headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` }, body: JSON.stringify({ tiposTarefa: __tiposSelecionados, descricao, gravidade, prioridade, observacoes, detalhes: detalhesEnviados }) });
        const data = await response.json();
        if (data.success) {
            const modal = bootstrap.Modal.getInstance(safeGet('modalEditarAtendimento')); if (modal) modal.hide();
            mostrarToastConcluido('✅ Atendimento atualizado!', 'success');
            carregarAtendimentosAtivos(); carregarDashboard(); carregarLembretes(); carregarAtendimentosConcluidos(__concluidosPaginaAtual);
        } else {
            if (data.code === 'ADMIN_NAO_CRIADOR') { const modal = bootstrap.Modal.getInstance(safeGet('modalEditarAtendimento')); if (modal) modal.hide(); mostrarNotificacaoInterna('🔒 Acesso restrito\n\n' + data.error, 'warning'); }
            else mostrarToastConcluido('❌ ' + (data.error || 'Erro'), 'error');
        }
    } catch (error) { mostrarToastConcluido('Erro ao salvar', 'error'); }
}
