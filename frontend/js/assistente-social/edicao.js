// frontend/js/assistente-social/edicao.js (extraído de assistente-social.js)

// ============================================
// EDITAR ATENDIMENTO
// ============================================
async function abrirEditarAtendimento(atendimentoId) {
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
        const tiposDoAtendimento = a.tiposTarefa || [a.tipoTarefa];
        
        __tiposSelecionados = [...tiposDoAtendimento];
        
        const oldModal = safeGet('modalEditarAtendimento');
        if (oldModal) oldModal.remove();
        
        const tiposCards = Object.entries(TIPO_LABELS).map(([key, label]) => {
            const selecionado = tiposDoAtendimento.includes(key);
            return `
                <div class="tipo-card ${selecionado ? 'selected' : ''}" 
                     data-tipo="${key}" 
                     onclick="toggleTipoTarefaEdicaoAS('${key}')">
                    <i class="fas ${getIconePorTipoAS(key)}"></i>
                    <span>${label}</span>
                </div>
            `;
        }).join('');
        
        const modalHtml = `
            <div class="modal fade" id="modalEditarAtendimento" tabindex="-1">
                <div class="modal-dialog modal-lg modal-dialog-scrollable">
                    <div class="modal-content">
                        <div class="modal-header" style="background: linear-gradient(135deg, #8b5cf6, #7c3aed); color: white;">
                            <h5 class="modal-title"><i class="fas fa-edit"></i> Editar Atendimento</h5>
                            <button type="button" class="btn-close btn-close-white" data-bs-dismiss="modal"></button>
                        </div>
                        <div class="modal-body">
                            <input type="hidden" id="editAtendimentoId" value="${a.id}">
                            <input type="hidden" id="editTiposSelecionados" value="${tiposDoAtendimento.join(',')}">
                            
                            <div style="display: flex; align-items: center; gap: 12px; padding: 12px; background: #f5f3ff; border-radius: 10px; margin-bottom: 16px;">
                                <img src="${gerarAvatarSVG(a.alunoNome)}" style="width: 50px; height: 50px; border-radius: 50%;" alt="">
                                <div style="flex: 1;">
                                    <h5 style="margin: 0; color: #5b21b6;">${escapeHTML(a.alunoNome)}</h5>
                                    <small style="color: #6b7280;">
                                        <i class="fas fa-id-card"></i> ${escapeHTML(a.alunoMatricula || '-')} • 
                                        <i class="fas fa-graduation-cap"></i> ${escapeHTML(a.alunoTurma || '-')}
                                    </small>
                                </div>
                            </div>
                            
                            <div class="mb-3">
                                <label class="form-label">Tipos de Tarefa <span class="text-danger">*</span></label>
                                <small class="text-muted d-block mb-2"><i class="fas fa-info-circle"></i> Você pode marcar mais de um tipo.</small>
                                <div class="tipos-tarefa-grid" id="editTiposGrid">${tiposCards}</div>
                            </div>
                            
                            <div class="mb-3">
                                <label class="form-label">Descrição <span class="text-danger">*</span></label>
                                <textarea id="editDescricao" class="form-control" rows="3">${escapeHTML(a.entrada?.descricao || '')}</textarea>
                            </div>
                            
                            <div class="row">
                                <div class="col-md-6 mb-3">
                                    <label class="form-label">Gravidade</label>
                                    <select id="editGravidade" class="form-select">
                                        <option value="baixa" ${a.entrada?.gravidade === 'baixa' ? 'selected' : ''}>Baixa</option>
                                        <option value="media" ${a.entrada?.gravidade === 'media' ? 'selected' : ''}>Média</option>
                                        <option value="alta" ${a.entrada?.gravidade === 'alta' ? 'selected' : ''}>Alta</option>
                                        <option value="critica" ${a.entrada?.gravidade === 'critica' ? 'selected' : ''}>Crítica</option>
                                    </select>
                                </div>
                                <div class="col-md-6 mb-3">
                                    <label class="form-label">Prioridade</label>
                                    <select id="editPrioridade" class="form-select">
                                        <option value="baixa" ${a.prioridade === 'baixa' ? 'selected' : ''}>Baixa</option>
                                        <option value="normal" ${a.prioridade === 'normal' ? 'selected' : ''}>Normal</option>
                                        <option value="alta" ${a.prioridade === 'alta' ? 'selected' : ''}>Alta</option>
                                        <option value="urgente" ${a.prioridade === 'urgente' ? 'selected' : ''}>Urgente</option>
                                    </select>
                                </div>
                            </div>
                            
                            <div class="mb-3">
                                <label class="form-label">Observações</label>
                                <textarea id="editObservacoes" class="form-control" rows="2">${escapeHTML(a.entrada?.observacoes || '')}</textarea>
                            </div>
                            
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
        
        preencherCamposEspecificosEdicaoAS(tiposDoAtendimento, a.detalhes || {});
        
    } catch (error) {
        mostrarToastConcluido('Erro ao carregar para edição', 'error');
    }
}

function getIconePorTipoAS(tipo) {
    const icones = {
        'evasao_escolar': 'fa-door-open', 'desinteresse_aprendizado': 'fa-frown',
        'problemas_disciplina': 'fa-exclamation-triangle', 'insubordinacao_limites': 'fa-hand-paper',
        'vulnerabilidade_drogas': 'fa-pills', 'atitudes_agressivas': 'fa-angry',
        'baixo_rendimento': 'fa-chart-line', 'encaminhamento': 'fa-share',
        'intervencao': 'fa-hands-helping', 'atendimento': 'fa-comments', 'outros': 'fa-ellipsis-h'
    };
    return icones[tipo] || 'fa-tag';
}

function toggleTipoTarefaEdicaoAS(tipo) {
    if (!tipo) return;
    const valoresAtuais = coletarValoresAtuaisEdicaoAS();
    const idx = __tiposSelecionados.indexOf(tipo);
    if (idx >= 0) __tiposSelecionados.splice(idx, 1); else __tiposSelecionados.push(tipo);
    
    document.querySelectorAll('#editTiposGrid .tipo-card').forEach(c => {
        const t = c.getAttribute('data-tipo');
        if (__tiposSelecionados.includes(t)) c.classList.add('selected'); else c.classList.remove('selected');
    });
    
    const hidden = safeGet('editTiposSelecionados');
    if (hidden) hidden.value = __tiposSelecionados.join(',');
    
    renderizarCamposEspecificosEdicaoAS();
    restaurarValoresEdicaoAS(valoresAtuais);
}

function renderizarCamposEspecificosEdicaoAS() {
    const container = safeGet('editCamposEspecificos');
    if (!container) return;
    if (__tiposSelecionados.length === 0) { container.innerHTML = ''; return; }
    
    const blocos = __tiposSelecionados.map(tipo => {
        const label = TIPO_LABELS[tipo] || tipo;
        let htmlTipo = '';
        
        switch (tipo) {
            case 'evasao_escolar': htmlTipo = `<div class="row"><div class="col-md-6 mb-3"><label class="form-label">Motivo da Evasão</label><input type="text" id="editDetalheMotivoEvasao_${tipo}" class="form-control" data-detalhe-key="motivoEvasao"></div><div class="col-md-6 mb-3"><label class="form-label">Frequência de Faltas</label><input type="text" id="editDetalheFrequenciaFaltas_${tipo}" class="form-control" data-detalhe-key="frequenciaFaltas"></div></div>`; break;
            case 'desinteresse_aprendizado': htmlTipo = `<div class="mb-3"><label class="form-label">Disciplinas Afetadas</label><input type="text" id="editDetalheDisciplinasAfetadas_${tipo}" class="form-control" data-detalhe-key="disciplinasAfetadas"></div><div class="mb-3"><label class="form-label">Estratégias de Motivação</label><textarea id="editDetalheEstrategiasMotivacao_${tipo}" class="form-control" rows="2" data-detalhe-key="estrategiasMotivacao"></textarea></div>`; break;
            case 'problemas_disciplina': htmlTipo = `<div class="mb-3"><label class="form-label">Tipo de Indisciplina</label><input type="text" id="editDetalheTipoIndisciplina_${tipo}" class="form-control" data-detalhe-key="tipoIndisciplina"></div><div class="mb-3"><label class="form-label">Professores Envolvidos</label><input type="text" id="editDetalheProfessoresEnvolvidos_${tipo}" class="form-control" data-detalhe-key="professoresEnvolvidos"></div>`; break;
            case 'insubordinacao_limites': htmlTipo = `<div class="mb-3"><label class="form-label">Contexto da Insubordinação</label><textarea id="editDetalheContextoInsubordinacao_${tipo}" class="form-control" rows="2" data-detalhe-key="contextoInsubordinacao"></textarea></div>`; break;
            case 'vulnerabilidade_drogas': htmlTipo = `<div class="row"><div class="col-md-6 mb-3"><label class="form-label">Tipo de Substância</label><input type="text" id="editDetalheTipoSubstancia_${tipo}" class="form-control" data-detalhe-key="tipoSubstancia"></div><div class="col-md-6 mb-3"><label class="form-label">Encaminhamento p/ Tratamento</label><input type="text" id="editDetalheEncaminhamentoTratamento_${tipo}" class="form-control" data-detalhe-key="encaminhamentoTratamento"></div></div>`; break;
            case 'atitudes_agressivas': htmlTipo = `<div class="row"><div class="col-md-6 mb-3"><label class="form-label">Tipo de Agressão</label><input type="text" id="editDetalheTipoAgressao_${tipo}" class="form-control" data-detalhe-key="tipoAgressao"></div><div class="col-md-6 mb-3"><label class="form-label">Vítimas</label><input type="text" id="editDetalheVitimas_${tipo}" class="form-control" data-detalhe-key="vitimas"></div></div>`; break;
            case 'baixo_rendimento': htmlTipo = `<div class="mb-3"><label class="form-label">Notas Recentes</label><input type="text" id="editDetalheNotasRecentes_${tipo}" class="form-control" data-detalhe-key="notasRecentes"></div><div class="mb-3"><label class="form-label">Disciplinas Críticas</label><input type="text" id="editDetalheDisciplinasCriticas_${tipo}" class="form-control" data-detalhe-key="disciplinasCriticas"></div>`; break;
            case 'encaminhamento': htmlTipo = `<div class="mb-3"><label class="form-label">Órgão Encaminhado</label><input type="text" id="editDetalheOrgaoEncaminhado_${tipo}" class="form-control" data-detalhe-key="orgaoEncaminhado"></div><div class="mb-3"><label class="form-label">Motivo do Encaminhamento</label><textarea id="editDetalheMotivoEncaminhamento_${tipo}" class="form-control" rows="2" data-detalhe-key="motivoEncaminhamento"></textarea></div>`; break;
            case 'intervencao': htmlTipo = `<div class="mb-3"><label class="form-label">Tipo de Intervenção</label><input type="text" id="editDetalheTipoIntervencao_${tipo}" class="form-control" data-detalhe-key="tipoIntervencao"></div><div class="mb-3"><label class="form-label">Participantes</label><input type="text" id="editDetalheParticipantesIntervencao_${tipo}" class="form-control" data-detalhe-key="participantesIntervencao"></div>`; break;
            case 'atendimento': htmlTipo = `<div class="row"><div class="col-md-6 mb-3"><label class="form-label">Tipo de Atendimento</label><input type="text" id="editDetalheTipoAtendimento_${tipo}" class="form-control" data-detalhe-key="tipoAtendimento"></div><div class="col-md-6 mb-3"><label class="form-label">Duração (min)</label><input type="number" id="editDetalheDuracaoAtendimento_${tipo}" class="form-control" min="1" data-detalhe-key="duracaoAtendimento"></div></div>`; break;
            case 'outros': htmlTipo = `<div class="mb-3"><label class="form-label">Especifique</label><input type="text" id="editDetalheTipoTarefaOutros_${tipo}" class="form-control" data-detalhe-key="tipoTarefaOutros"></div>`; break;
            default: htmlTipo = '';
        }
        
        if (!htmlTipo) return '';
        
        return `<div class="bloco-tipo-especifico" data-tipo-bloco="${tipo}"><div class="bloco-tipo-header"><i class="fas fa-tag"></i> ${escapeHTML(label)}</div><div class="bloco-tipo-body">${htmlTipo}</div></div>`;
    }).filter(Boolean);
    
    const htmlExtras = `<div class="mt-3"><div class="mb-3"><label class="form-label">Contexto Familiar</label><textarea id="editDetalheContextoFamiliar" class="form-control" rows="2" data-detalhe-key="contextoFamiliar"></textarea></div><div class="mb-3"><label class="form-label">Histórico Anterior</label><textarea id="editDetalheHistoricoAnterior" class="form-control" rows="2" data-detalhe-key="historicoAnterior"></textarea></div><div class="mb-3"><label class="form-label">Providências Tomadas</label><textarea id="editDetalheProvidencias" class="form-control" rows="2" data-detalhe-key="providenciasTomadas"></textarea></div><div class="mb-3"><label class="form-label">Próximos Passos</label><textarea id="editDetalheProximosPassos" class="form-control" rows="2" data-detalhe-key="proximosPassos"></textarea></div></div>`;
    container.innerHTML = blocos.join('') + htmlExtras;
}

function preencherCamposEspecificosEdicaoAS(tipos, detalhes) {
    __tiposSelecionados = Array.isArray(tipos) ? [...tipos] : [];
    document.querySelectorAll('#editTiposGrid .tipo-card').forEach(c => {
        const t = c.getAttribute('data-tipo');
        if (__tiposSelecionados.includes(t)) c.classList.add('selected'); else c.classList.remove('selected');
    });
    renderizarCamposEspecificosEdicaoAS();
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

function coletarValoresAtuaisEdicaoAS() {
    const valores = {};
    document.querySelectorAll('#editCamposEspecificos [data-detalhe-key]').forEach(el => {
        const key = el.getAttribute('data-detalhe-key');
        if (valores[key] !== undefined && valores[key] !== '') return;
        if (el.value) valores[key] = el.value;
    });
    return valores;
}

function restaurarValoresEdicaoAS(valores) {
    if (!valores || Object.keys(valores).length === 0) return;
    Object.entries(valores).forEach(([key, val]) => {
        document.querySelectorAll(`#editCamposEspecificos [data-detalhe-key="${key}"]`).forEach(el => { el.value = val; });
    });
}

function coletarDetalhesEdicaoAS() {
    const detalhes = {};
    const chavesArray = ['profissionaisEnvolvidos', 'participantesAtendimento', 'disciplinasAfetadas', 'professoresEnvolvidos', 'disciplinasCriticas', 'participantesIntervencao'];
    document.querySelectorAll('#editCamposEspecificos [data-detalhe-key]').forEach(el => {
        const key = el.getAttribute('data-detalhe-key');
        const val = el.value;
        if (!val) return;
        if (key === 'duracaoAtendimento' || key === 'duracaoSessao') { const n = parseInt(val); if (!isNaN(n) && n > 0) detalhes[key] = n; }
        else if (chavesArray.includes(key)) detalhes[key] = val.split(',').map(t => t.trim()).filter(t => t.length > 0);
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
    
    const detalhesEnviados = coletarDetalhesEdicaoAS();
    
    try {
        const response = await fetch(`/api/assistente-social/atendimento/${atendimentoId}`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
            body: JSON.stringify({
                tiposTarefa: __tiposSelecionados,
                descricao, gravidade, prioridade, observacoes,
                detalhes: detalhesEnviados,
                assinaturaAlunoBase64: window.assinaturaDaEdicao?.('editAssinaturaAluno'),
                assinaturaBase64: window.assinaturaDaEdicao?.('editAssinaturaResp'),
                participantes: __atendimentoEmEdicao ? __participantesAtendimento.map(p => ({
                    _id: p._id, usuarioId: p.usuarioId, usuarioNome: p.usuarioNome, usuarioMatricula: p.usuarioMatricula,
                    usuarioFoto: p.usuarioFoto, tipo: p.tipo, tipoLabel: p.tipoLabel, turma: p.usuarioTurma || p.turma || null,
                    eixo: p.usuarioEixo || p.eixo || null, filtroValor: p.filtroValor, precisaAssinatura: p.precisaAssinatura,
                    assinaturaBase64: p.assinaturaCapturada || p.assinaturaBase64 || null, assinadaEm: p.assinadaEm,
                    assinadaPorNome: p.assinadaPorNome, sessaoId: p.sessaoId
                })) : undefined
            })
        });
        const data = await response.json();
        
        if (data.success) {
            const modal = bootstrap.Modal.getInstance(safeGet('modalEditarAtendimento'));
            if (modal) modal.hide();
            mostrarToastConcluido('✅ Atendimento atualizado!', 'success');
            carregarAtendimentosAtivos();
            carregarDashboard();
            carregarLembretes();
            carregarAtendimentosConcluidos(__concluidosPaginaAtual);
        } else {
            if (data.code === 'ADMIN_NAO_CRIADOR') {
                const modal = bootstrap.Modal.getInstance(safeGet('modalEditarAtendimento'));
                if (modal) modal.hide();
                mostrarNotificacaoInterna('🔒 Acesso restrito\n\n' + data.error, 'warning');
            } else {
                mostrarToastConcluido('❌ ' + (data.error || 'Erro'), 'error');
            }
        }
    } catch (error) { mostrarToastConcluido('Erro ao salvar', 'error'); }
}