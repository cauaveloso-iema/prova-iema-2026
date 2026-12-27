// frontend/js/supervisao/edicao-atendimento.js (extraído de supervisao.js)

// ============================================================================
// EDITAR ATENDIMENTO
// ============================================================================
// Atendimento aberto no modal de edição (usado no snapshot da assinatura)
let __atendimentoEmEdicao = null;

async function abrirEditarAtendimento(atendimentoId) {
    if (!atendimentoId) return;

    try {
        const response = await fetch(`/api/supervisao/atendimento/${atendimentoId}`, {
            headers: { 'Authorization': `Bearer ${token}` }
        });
        const data = await response.json();
        if (!data.success || !data.atendimento) { notificar('Erro ao carregar atendimento', 'error'); return; }
        const a = data.atendimento;
        __atendimentoEmEdicao = a;

        if (a._mascarado) {
            mostrarNotificacaoInterna('🔒 Acesso restrito\n\nEste atendimento foi criado por outro profissional e não pode ser editado por você.', 'warning');
            return;
        }

        __participantesAtendimento = (a.entrada?.participantes || []).map((p, idx) => ({
            id: `part_${idx}_${Date.now()}`,
            _id: p.id,
            tipo: p.tipo,
            tipoLabel: p.tipoLabel,
            usuarioId: p.usuarioId,
            usuarioNome: p.usuarioNome,
            usuarioTurma: p.turma || '',
            usuarioEixo: p.eixo || '',
            usuarioMatricula: p.usuarioMatricula || '',
            usuarioFoto: p.usuarioFoto || '',
            filtroValor: p.filtroValor || '',
            precisaAssinatura: p.precisaAssinatura || false,
            assinaturaCapturada: p.assinaturaBase64 || null,
            sessaoId: null,
            qrCodeDataUrl: null,
            monitoramentoInterval: null
        }));

        const tiposDoAtendimento = a.tiposTarefa || [a.tipoTarefa];

        const oldModal = safeGet('modalEditarAtendimento');
        if (oldModal) oldModal.remove();

        const tiposCards = Object.entries(TIPO_LABELS).map(([key, label]) => {
            const selecionado = tiposDoAtendimento.includes(key);
            return `
                <div class="tipo-card ${selecionado ? 'selected' : ''}"
                     data-tipo="${key}"
                     onclick="toggleTipoTarefaEdicao('${key}')">
                    <i class="fas ${getIconePorTipo(key)}"></i>
                    <span>${label}</span>
                </div>`;
        }).join('');

        const modalHtml = `
            <div class="modal fade" id="modalEditarAtendimento" tabindex="-1">
                <div class="modal-dialog modal-lg modal-dialog-scrollable">
                    <div class="modal-content">
                        <div class="modal-header" style="background: linear-gradient(135deg, #0ea5e9, #0284c7); color: white;">
                            <h5 class="modal-title"><i class="fas fa-edit"></i> Editar Atendimento</h5>
                            <button type="button" class="btn-close btn-close-white" data-bs-dismiss="modal"></button>
                        </div>
                        <div class="modal-body">
                            <input type="hidden" id="editAtendimentoId" value="${a.id}">

                            <div style="display: flex; align-items: center; gap: 12px; padding: 12px; background: #f0f9ff; border-radius: 10px; margin-bottom: 16px;">
                                <img src="${gerarAvatarSVG(a.alunoNome)}" style="width: 50px; height: 50px; border-radius: 50%;" alt="">
                                <div style="flex: 1;">
                                    <h5 style="margin: 0; color: #075985;">${escapeHTML(a.alunoNome)}</h5>
                                    <small style="color: #6b7280;">
                                        <i class="fas fa-id-card"></i> ${escapeHTML(a.alunoMatricula || '-')} •
                                        <i class="fas fa-graduation-cap"></i> ${escapeHTML(a.alunoTurma || '-')}
                                    </small>
                                </div>
                            </div>

                            <div class="mb-3">
                                <label class="form-label">Tipos de Tarefa <span class="text-danger">*</span></label>
                                <small class="text-muted d-block mb-2">
                                    <i class="fas fa-info-circle"></i> Você pode marcar mais de um tipo.
                                </small>
                                <div class="tipos-tarefa-grid" id="editTiposGrid">${tiposCards}</div>
                                <input type="hidden" id="editTiposSelecionados" value="${tiposDoAtendimento.join(',')}">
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

                            <div class="checkbox-assinatura-box mb-3" style="background: #f0fdf4; border-color: #86efac;">
                                <div class="form-check d-flex align-items-start">
                                    <input class="form-check-input" type="checkbox" id="editMaisParticipantes"
                                        ${__participantesAtendimento.length > 0 ? 'checked' : ''}
                                        onchange="toggleEditMaisParticipantes()">
                                    <label class="form-check-label fw-bold" for="editMaisParticipantes" style="color: #065f46;">
                                        <i class="fas fa-users"></i> Mais pessoas participaram do atendimento?
                                    </label>
                                </div>
                            </div>

                            <div id="editContainerParticipantes" style="display: ${__participantesAtendimento.length > 0 ? 'block' : 'none'};">
                                <div class="participantes-container">
                                    <h6 style="color: #065f46; margin-bottom: 12px;">
                                        <i class="fas fa-user-plus"></i> Participantes do Atendimento
                                    </h6>
                                    <div id="editListaParticipantes"></div>

                                    <div style="background: white; border: 1px solid #e2e8f0; border-radius: 10px; padding: 14px; margin-top: 10px;">
                                        <h6 style="font-size: 13px; color: #0ea5e9; margin-bottom: 12px;">
                                            <i class="fas fa-plus-circle"></i> Adicionar Participante
                                        </h6>

                                        <div class="row g-2 mb-2">
                                            <div class="col-md-6">
                                                <label class="form-label" style="font-size: 12px; font-weight: 600;">Perfil <span class="text-danger">*</span></label>
                                                <select id="editParticipantePerfil" class="form-select form-select-sm" onchange="carregarUsuariosEditParticipante()">
                                                    <option value="">Selecione o perfil...</option>
                                                </select>
                                            </div>
                                            <div class="col-md-6">
                                                <label class="form-label" style="font-size: 12px; font-weight: 600;">Usuário <span class="text-danger">*</span></label>
                                                <select id="editParticipanteUsuario" class="form-select form-select-sm" disabled>
                                                    <option value="">Selecione o perfil primeiro...</option>
                                                </select>
                                            </div>
                                        </div>

                                        <div class="row g-2 mb-2" id="editRowParticipanteFiltro" style="display: none;">
                                            <div class="col-md-6">
                                                <label class="form-label" style="font-size: 12px; font-weight: 600;" id="editLabelParticipanteFiltro">Turma</label>
                                                <select id="editParticipanteFiltro" class="form-select form-select-sm">
                                                    <option value="">Selecione...</option>
                                                </select>
                                            </div>
                                            <div class="col-md-6 d-flex align-items-end">
                                                <button type="button" class="btn btn-success btn-sm w-100" onclick="adicionarParticipanteEdit()" style="border-radius: 8px;">
                                                    <i class="fas fa-plus"></i> Adicionar
                                                </button>
                                            </div>
                                        </div>
                                    </div>
                                </div>
                            </div>
                        </div>
                        <div class="modal-footer">
                            <button type="button" class="btn btn-secondary" data-bs-dismiss="modal">
                                <i class="fas fa-times"></i> Cancelar
                            </button>
                            <button type="button" class="btn btn-primary" onclick="salvarEdicaoAtendimento()">
                                <i class="fas fa-save"></i> Salvar Alterações
                            </button>
                        </div>
                    </div>
                </div>
            </div>`;

        document.body.insertAdjacentHTML('beforeend', modalHtml);
        const modalEditEl = safeGet('modalEditarAtendimento');
        modalEditEl.addEventListener('hidden.bs.modal', () => { __atendimentoEmEdicao = null; });
        new bootstrap.Modal(modalEditEl).show();

        __tiposSelecionados = [...tiposDoAtendimento];
        preencherCamposEspecificosEdicao(tiposDoAtendimento, a.detalhes || {});
        renderizarEditParticipantes();
        carregarPerfisEditParticipante();
        window.assinaturaAlunoSup?.naEdicao(a);
    } catch (error) {
        notificar('Erro ao carregar para edição', 'error');
    }
}

// ============================================================================
// EDIÇÃO DE PARTICIPANTES
// ============================================================================
function toggleEditMaisParticipantes() {
    const check = safeGet('editMaisParticipantes');
    const container = safeGet('editContainerParticipantes');
    if (!check || !container) return;

    if (check.checked) {
        container.style.display = 'block';
        carregarPerfisEditParticipante();
    } else {
        container.style.display = 'none';
        limparTodosParticipantesEdit();
        renderizarEditParticipantes();
    }
}

function limparTodosParticipantesEdit() {
    for (const p of __participantesAtendimento) {
        if (p.sessaoId) {
            fetch(`/api/sessoes-assinatura/${p.sessaoId}`, {
                method: 'DELETE',
                headers: { 'Authorization': `Bearer ${token}` }
            }).catch(() => {});
        }
        if (p.monitoramentoInterval) clearInterval(p.monitoramentoInterval);
    }
    __participantesAtendimento = [];
}

async function carregarPerfisEditParticipante() {
    const select = safeGet('editParticipantePerfil');
    if (!select) return;
    await carregarPerfisParticipantes();
    select.innerHTML = '<option value="">Selecione o perfil...</option>';
    __perfisDisponiveis.forEach(p => {
        select.innerHTML += `<option value="${escapeHTML(p.valor)}">${escapeHTML(p.label)}</option>`;
    });
}

async function carregarUsuariosEditParticipante() {
    const perfil = safeGet('editParticipantePerfil')?.value;
    const selectUsuario = safeGet('editParticipanteUsuario');
    const rowFiltro = safeGet('editRowParticipanteFiltro');
    const labelFiltro = safeGet('editLabelParticipanteFiltro');
    const selectFiltro = safeGet('editParticipanteFiltro');

    if (!selectUsuario) return;

    selectUsuario.innerHTML = '<option value="">Selecione o perfil primeiro...</option>';
    selectUsuario.disabled = true;
    if (rowFiltro) rowFiltro.style.display = 'none';
    if (selectFiltro) {
        selectFiltro.innerHTML = '<option value="">Selecione...</option>';
        selectFiltro.onchange = null;
    }

    if (!perfil) return;

    if (perfil === 'professor') {
        if (labelFiltro) labelFiltro.textContent = 'Eixo';
        if (selectFiltro) selectFiltro.innerHTML = '<option value="">Carregando eixos...</option>';
        if (rowFiltro) rowFiltro.style.display = 'flex';
        try {
            const response = await fetch('/api/supervisao/eixos', { headers: { 'Authorization': `Bearer ${token}` } });
            const data = await response.json();
            selectFiltro.innerHTML = '<option value="">Selecione o eixo...</option>';
            (data.eixos || []).forEach(e => {
                selectFiltro.innerHTML += `<option value="${escapeHTML(e)}">${escapeHTML(e)}</option>`;
            });
        } catch (error) {
            selectFiltro.innerHTML = '<option value="">Erro</option>';
        }
        selectFiltro.onchange = () => carregarProfessoresDoEixoEdit();
        return;
    }

    if (perfil === 'aluno') {
        if (labelFiltro) labelFiltro.textContent = 'Turma';
        if (selectFiltro) selectFiltro.innerHTML = '<option value="">Carregando turmas...</option>';
        if (rowFiltro) rowFiltro.style.display = 'flex';
        try {
            const response = await fetch('/api/supervisao/turmas', { headers: { 'Authorization': `Bearer ${token}` } });
            const data = await response.json();
            selectFiltro.innerHTML = '<option value="">Selecione a turma...</option>';
            (data.turmas || []).forEach(t => {
                selectFiltro.innerHTML += `<option value="${escapeHTML(t)}">${escapeHTML(t)}</option>`;
            });
        } catch (error) {
            selectFiltro.innerHTML = '<option value="">Erro</option>';
        }
        selectFiltro.onchange = () => carregarAlunosDaTurmaEdit();
        return;
    }

    if (labelFiltro) labelFiltro.textContent = 'Usuário';
    if (selectFiltro) { selectFiltro.innerHTML = '<option value="">—</option>'; selectFiltro.disabled = true; }
    if (rowFiltro) rowFiltro.style.display = 'flex';

    selectUsuario.innerHTML = '<option value="">Carregando...</option>';
    try {
        const response = await fetch(`/api/supervisao/usuarios-por-perfil?perfil=${encodeURIComponent(perfil)}`, {
            headers: { 'Authorization': `Bearer ${token}` }
        });
        const data = await response.json();
        if (data.success && Array.isArray(data.usuarios)) {
            selectUsuario.innerHTML = '<option value="">Selecione o usuário...</option>';
            data.usuarios.forEach(u => {
                selectUsuario.innerHTML += `
                    <option value="${escapeHTML(u.id)}"
                            data-nome="${escapeHTML(u.nome)}"
                            data-matricula="${escapeHTML(u.matricula || '')}"
                            data-foto="${u.fotoPerfil ? escapeHTML(u.fotoPerfil) : ''}">
                        ${escapeHTML(u.nome)}
                    </option>`;
            });
            selectUsuario.disabled = false;
        }
    } catch (error) {
        selectUsuario.innerHTML = '<option value="">Erro</option>';
    }
}

async function carregarProfessoresDoEixoEdit() {
    const eixo = safeGet('editParticipanteFiltro')?.value;
    const selectUsuario = safeGet('editParticipanteUsuario');
    if (!selectUsuario) return;
    selectUsuario.innerHTML = '<option value="">Selecione o eixo primeiro...</option>';
    selectUsuario.disabled = true;
    if (!eixo) return;

    selectUsuario.innerHTML = '<option value="">Carregando...</option>';
    try {
        const response = await fetch(`/api/supervisao/professores-por-eixo?eixo=${encodeURIComponent(eixo)}`, {
            headers: { 'Authorization': `Bearer ${token}` }
        });
        const data = await response.json();
        if (data.success && Array.isArray(data.usuarios)) {
            selectUsuario.innerHTML = '<option value="">Selecione o professor...</option>';
            data.usuarios.forEach(u => {
                selectUsuario.innerHTML += `
                    <option value="${escapeHTML(u.id)}"
                            data-nome="${escapeHTML(u.nome)}"
                            data-matricula="${escapeHTML(u.matricula || '')}"
                            data-eixo="${escapeHTML(u.eixo || '')}"
                            data-foto="${u.fotoPerfil ? escapeHTML(u.fotoPerfil) : ''}">
                        ${escapeHTML(u.nome)}
                    </option>`;
            });
            selectUsuario.disabled = false;
        }
    } catch (error) {
        selectUsuario.innerHTML = '<option value="">Erro</option>';
    }
}

async function carregarAlunosDaTurmaEdit() {
    const turma = safeGet('editParticipanteFiltro')?.value;
    const selectUsuario = safeGet('editParticipanteUsuario');
    if (!selectUsuario) return;
    selectUsuario.innerHTML = '<option value="">Selecione a turma primeiro...</option>';
    selectUsuario.disabled = true;
    if (!turma) return;

    selectUsuario.innerHTML = '<option value="">Carregando...</option>';
    try {
        const response = await fetch(`/api/supervisao/alunos-por-turma?turma=${encodeURIComponent(turma)}`, {
            headers: { 'Authorization': `Bearer ${token}` }
        });
        const data = await response.json();
        const listaAlunos = data.usuarios || data.alunos || [];
        if (data.success && Array.isArray(listaAlunos)) {
            selectUsuario.innerHTML = '<option value="">Selecione o aluno...</option>';
            listaAlunos.forEach(a => {
                selectUsuario.innerHTML += `
                    <option value="${escapeHTML(a.id)}"
                            data-nome="${escapeHTML(a.nome)}"
                            data-matricula="${escapeHTML(a.matricula || '')}"
                            data-turma="${escapeHTML(a.turma || turma)}"
                            data-curso="${escapeHTML(a.curso || '')}"
                            data-foto="${a.fotoPerfil ? escapeHTML(a.fotoPerfil) : ''}">
                        ${escapeHTML(a.nome)}
                    </option>`;
            });
            selectUsuario.disabled = false;
        }
    } catch (error) {
        selectUsuario.innerHTML = '<option value="">Erro</option>';
    }
}

async function adicionarParticipanteEdit() {
    const perfil = safeGet('editParticipantePerfil')?.value;
    const usuarioSelect = safeGet('editParticipanteUsuario');
    const usuarioId = usuarioSelect?.value;
    const usuarioOption = usuarioSelect?.options[usuarioSelect.selectedIndex];
    const usuarioNome = usuarioOption?.getAttribute('data-nome') || '';
    const usuarioMatricula = usuarioOption?.getAttribute('data-matricula') || '';
    const usuarioTurma = usuarioOption?.getAttribute('data-turma') || '';
    const usuarioEixo = usuarioOption?.getAttribute('data-eixo') || '';
    const usuarioCurso = usuarioOption?.getAttribute('data-curso') || '';
    const usuarioFoto = usuarioOption?.getAttribute('data-foto') || '';
    const filtroValor = safeGet('editParticipanteFiltro')?.value || '';

    if (!perfil || !usuarioId) { notificar('Selecione perfil e usuário', 'error'); return; }
    if (__participantesAtendimento.some(p => p.usuarioId === usuarioId)) {
        notificar('⚠️ Este usuário já foi adicionado!', 'warning');
        return;
    }
    if ((perfil === 'aluno' || perfil === 'professor') && !filtroValor) {
        notificar(`Selecione ${perfil === 'aluno' ? 'a turma' : 'o eixo'}`, 'error');
        return;
    }

    const tipoLabel = __perfisDisponiveis.find(p => p.valor === perfil)?.label || perfil;
    let turmaFinal = usuarioTurma;
    let eixoFinal = usuarioEixo;
    if (perfil === 'aluno') { turmaFinal = usuarioTurma || filtroValor; eixoFinal = ''; }
    else if (perfil === 'professor') { eixoFinal = usuarioEixo || filtroValor; turmaFinal = ''; }
    else { turmaFinal = ''; eixoFinal = ''; }

    __participantesAtendimento.push({
        id: `part_${++__contadorParticipanteId}_${Date.now()}`,
        tipo: perfil, tipoLabel,
        usuarioId, usuarioNome, usuarioMatricula,
        usuarioTurma: turmaFinal, usuarioEixo: eixoFinal, usuarioCurso, usuarioFoto,
        filtroValor, precisaAssinatura: false,
        sessaoId: null, assinaturaCapturada: null, qrCodeDataUrl: null, monitoramentoInterval: null
    });

    renderizarEditParticipantes();

    safeGet('editParticipantePerfil').value = '';
    safeGet('editParticipanteUsuario').innerHTML = '<option value="">Selecione o perfil primeiro...</option>';
    safeGet('editParticipanteUsuario').disabled = true;
    if (safeGet('editRowParticipanteFiltro')) safeGet('editRowParticipanteFiltro').style.display = 'none';
    if (safeGet('editParticipanteFiltro')) {
        safeGet('editParticipanteFiltro').onchange = null;
        safeGet('editParticipanteFiltro').disabled = false;
    }

    notificar(`✅ ${usuarioNome} adicionado!`, 'success');
}

function renderizarEditParticipantes() {
    const container = safeGet('editListaParticipantes');
    if (!container) return;

    if (__participantesAtendimento.length === 0) {
        container.innerHTML = `
            <div class="text-center text-muted py-3" style="font-size: 13px;">
                <i class="fas fa-users" style="font-size: 24px; color: #cbd5e1; display: block; margin-bottom: 8px;"></i>
                Nenhum participante adicionado ainda
            </div>`;
        return;
    }

    container.innerHTML = __participantesAtendimento.map(p => {
        let statusAssinatura = '';
        if (p.precisaAssinatura) {
            if (p.assinaturaCapturada) {
                statusAssinatura = `
                    <div class="participante-status-assinatura assinado">
                        <i class="fas fa-check-circle"></i>
                        <span style="flex: 1;">Assinatura capturada</span>
                    </div>`;
            } else {
                statusAssinatura = `
                    <div class="participante-status-assinatura aguardando">
                        <i class="fas fa-clock"></i>
                        <span style="flex: 1;">Aguardando assinatura</span>
                        <button class="btn-reabrir-qr" onclick="reabrirModalAssinaturaParticipante('${p.id}')">
                            <i class="fas fa-qrcode"></i> Mostrar QR
                        </button>
                    </div>`;
            }
        }

        const detalhes = [];
        if (p.usuarioTurma) detalhes.push(`Turma: ${escapeHTML(p.usuarioTurma)}`);
        if (p.usuarioEixo) detalhes.push(`Eixo: ${escapeHTML(p.usuarioEixo)}`);

        return `
            <div class="participante-card" data-participante-id="${p.id}">
                <div class="participante-header">
                    <div style="display: flex; align-items: center; gap: 10px;">
                        <img src="${p.usuarioFoto || gerarAvatarSVG(p.usuarioNome)}"
                             style="width: 40px; height: 40px; border-radius: 50%; object-fit: cover;"
                             onerror="this.onerror=null; this.src='${gerarAvatarSVG(p.usuarioNome)}'">
                        <div>
                            <div style="font-weight: 700; color: #1e293b; font-size: 14px;">${escapeHTML(p.usuarioNome)}</div>
                            <div style="font-size: 11px; color: #64748b;">
                                <span class="badge" style="background: #0ea5e9; font-size: 10px;">${escapeHTML(p.tipoLabel)}</span>
                                ${detalhes.length > 0 ? ' • ' + detalhes.join(' • ') : ''}
                            </div>
                        </div>
                    </div>
                    <button class="btn-remover-participante" onclick="removerParticipanteEdit('${p.id}')" title="Remover">
                        <i class="fas fa-times"></i>
                    </button>
                </div>

                <div class="form-check" style="margin-top: 8px; padding-left: 0;">
                    <input class="form-check-input" type="checkbox" id="edit_check_assinatura_${p.id}"
                           ${p.precisaAssinatura ? 'checked' : ''}
                           onchange="toggleAssinaturaParticipanteEdit('${p.id}', this.checked)"
                           style="width: 18px; height: 18px; cursor: pointer; border: 2px solid #0ea5e9; margin-left: 0;">
                    <label class="form-check-label" for="edit_check_assinatura_${p.id}" style="font-size: 13px; color: #075985; cursor: pointer; margin-left: 6px;">
                        <i class="fas fa-signature"></i> Precisa de assinatura deste participante?
                    </label>
                </div>

                ${statusAssinatura}
            </div>`;
    }).join('');
}

async function removerParticipanteEdit(participanteId) {
    const index = __participantesAtendimento.findIndex(p => p.id === participanteId);
    if (index === -1) return;

    const participante = __participantesAtendimento[index];
    if (participante.sessaoId) {
        try {
            await fetch(`/api/sessoes-assinatura/${participante.sessaoId}`, {
                method: 'DELETE',
                headers: { 'Authorization': `Bearer ${token}` }
            });
        } catch (e) {}
    }
    if (participante.monitoramentoInterval) clearInterval(participante.monitoramentoInterval);

    __participantesAtendimento.splice(index, 1);
    renderizarEditParticipantes();
    notificar(`Participante removido.`, 'info');
}

// Mesmo formato de montarSnapshotAtendimento() (assinatura-qr.js), mas com os
// dados do atendimento em edição em vez do currentAluno/formulário de criação.
function montarSnapshotAtendimentoEdicao() {
    const a = __atendimentoEmEdicao || {};
    const dataOriginal = a.dataHora || a.createdAt || a.entrada?.dataHora || null;
    const data = dataOriginal ? new Date(dataOriginal) : new Date();
    return {
        alunoId: a.alunoId || null,
        alunoNome: a.alunoNome || '',
        alunoMatricula: a.alunoMatricula || '',
        alunoTurma: a.alunoTurma || '',
        alunoCurso: a.alunoCurso || a.curso || '',
        alunoFoto: a.fotoPerfil || '',
        tiposTarefa: __tiposSelecionados,
        tipoTarefa: __tiposSelecionados[0],
        tipoTarefaLabel: __tiposSelecionados.map(t => TIPO_LABELS[t] || t).join(' + '),
        descricao: safeGet('editDescricao')?.value || '',
        observacoes: safeGet('editObservacoes')?.value || '',
        gravidade: safeGet('editGravidade')?.value || 'media',
        prioridade: safeGet('editPrioridade')?.value || 'normal',
        dataHora: data.toISOString(),
        dataHoraFormatada: data.toLocaleString('pt-BR'),
        registradoPorNome: JSON.parse(localStorage.getItem('user_data') || '{}').nome || 'Supervisão',
        participantes: __participantesAtendimento.map(p => ({
            usuarioId: p.usuarioId,
            usuarioNome: p.usuarioNome,
            tipo: p.tipo,
            tipoLabel: p.tipoLabel,
            turma: p.usuarioTurma || null,
            eixo: p.usuarioEixo || null,
            filtroValor: p.filtroValor,
            precisaAssinatura: p.precisaAssinatura,
            assinaturaBase64: p.assinaturaCapturada || null
        }))
    };
}

async function toggleAssinaturaParticipanteEdit(participanteId, precisa) {
    await toggleAssinaturaParticipante(participanteId, precisa);
    renderizarEditParticipantes();
}

async function salvarEdicaoAtendimento() {
    const atendimentoId = safeGet('editAtendimentoId')?.value;
    const descricao = (safeGet('editDescricao')?.value || '').trim();
    const gravidade = safeGet('editGravidade')?.value;
    const prioridade = safeGet('editPrioridade')?.value;
    const observacoes = safeGet('editObservacoes')?.value || '';

    if (__tiposSelecionados.length === 0) { notificar('Selecione pelo menos um tipo de tarefa', 'error'); return; }
    if (!descricao) { notificar('A descrição é obrigatória', 'error'); return; }

    const pendentes = __participantesAtendimento.filter(p => p.precisaAssinatura && !p.assinaturaCapturada);
    if (pendentes.length > 0) {
        notificar(`⚠️ Aguardando assinatura de: ${pendentes.map(p => p.usuarioNome).join(', ')}`, 'warning', 5000);
        return;
    }

    // Reduz as assinaturas (inclusive as que já vieram do banco) antes de enviar,
    // para o corpo do PUT não passar do limite do servidor (413).
    if (typeof compactarAssinaturaDataUrl === 'function') {
        for (const p of __participantesAtendimento) {
            if (p.assinaturaCapturada) {
                p.assinaturaCapturada = await compactarAssinaturaDataUrl(p.assinaturaCapturada);
            }
        }
    }

    const participantesParaEnvio = __participantesAtendimento.map(p => ({
        _id: p._id || undefined,
        usuarioId: p.usuarioId,
        usuarioNome: p.usuarioNome,
        usuarioMatricula: p.usuarioMatricula,
        usuarioFoto: p.usuarioFoto,
        tipo: p.tipo, tipoLabel: p.tipoLabel,
        turma: p.usuarioTurma || null,
        eixo: p.usuarioEixo || null,
        filtroValor: p.filtroValor,
        precisaAssinatura: p.precisaAssinatura,
        assinaturaBase64: p.assinaturaCapturada || null,
        sessaoId: p.sessaoId
    }));

    const detalhesEnviados = coletarDetalhesEdicao();

    try {
        const corpo = JSON.stringify({
            tiposTarefa: __tiposSelecionados,
            descricao, gravidade, prioridade, observacoes,
            detalhes: detalhesEnviados,
            participantes: participantesParaEnvio,
            assinaturaAlunoBase64: window.assinaturaAlunoSup?.daEdicao()
        });
        console.log(`💾 Salvando edição do atendimento (${Math.round(corpo.length / 1024)} KB)`);

        const response = await fetch(`/api/supervisao/atendimento/${atendimentoId}`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
            body: corpo
        });
        if (response.status === 413) {
            notificar('❌ O atendimento ficou grande demais para o servidor (assinaturas). Avise o suporte técnico.', 'error', 6000);
            return;
        }
        const data = await response.json();

        if (data.success) {
            const modal = bootstrap.Modal.getInstance(safeGet('modalEditarAtendimento'));
            if (modal) modal.hide();

            mostrarToastConcluido('✅ Atendimento atualizado com sucesso!', 'success');
            limparParticipantesCompleto();
            carregarAtendimentosAtivos();
            carregarDashboard();
            carregarLembretes(true);
            carregarAtendimentosConcluidos(__concluidosPaginaAtual);
        } else {
            if (data.code === 'ADMIN_NAO_CRIADOR') {
                const modal = bootstrap.Modal.getInstance(safeGet('modalEditarAtendimento'));
                if (modal) modal.hide();
                mostrarNotificacaoInterna('🔒 Acesso restrito\n\n' + data.error, 'warning');
            } else {
                notificar('❌ ' + (data.error || 'Erro ao salvar'));
            }
        }
    } catch (error) {
        notificar('Erro ao salvar alterações', 'error');
    }
}

window.abrirEditarAtendimento = abrirEditarAtendimento;

window.montarSnapshotAtendimentoEdicao = montarSnapshotAtendimentoEdicao;

window.salvarEdicaoAtendimento = salvarEdicaoAtendimento;

window.toggleEditMaisParticipantes = toggleEditMaisParticipantes;

window.carregarUsuariosEditParticipante = carregarUsuariosEditParticipante;

window.adicionarParticipanteEdit = adicionarParticipanteEdit;

window.removerParticipanteEdit = removerParticipanteEdit;

window.toggleAssinaturaParticipanteEdit = toggleAssinaturaParticipanteEdit;