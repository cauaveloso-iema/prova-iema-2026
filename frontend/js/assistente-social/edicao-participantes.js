// frontend/js/assistente-social/edicao-participantes.js — participantes na edição (como na supervisão)
let __atendimentoEmEdicao = null;

(function () {
    const abrirOriginal = window.abrirEditarAtendimento;

    window.abrirEditarAtendimento = async function (atendimentoId) {
        await abrirOriginal(atendimentoId);
        const modalEl = safeGet('modalEditarAtendimento');
        if (!modalEl) return;
        const r = await fetch(`/api/assistente-social/atendimento/${atendimentoId}`, { headers: { 'Authorization': `Bearer ${token}` } });
        const data = await r.json();
        const a = data.atendimento;
        if (!data.success || !a || a._mascarado) return;

        const anteriores = __participantesAtendimento; // participantes do formulário de registro
        __atendimentoEmEdicao = a;
        __participantesAtendimento = (a.entrada?.participantes || []).map((p, idx) => ({
            id: `part_${idx}_${Date.now()}`,
            _id: p._id || p.id,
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
        modalEl.querySelector('.modal-body').insertAdjacentHTML('beforeend', `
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
                        `);
        modalEl.addEventListener('hidden.bs.modal', () => {
            // encerra as sessões de assinatura abertas na edição
            __participantesAtendimento.forEach(p => {
                if (p.monitoramentoInterval) clearInterval(p.monitoramentoInterval);
                if (p.sessaoId) fetch(`/api/sessoes-assinatura/${p.sessaoId}`, { method: 'DELETE', headers: { 'Authorization': `Bearer ${token}` } }).catch(() => {});
            });
            __atendimentoEmEdicao = null;
            __participantesAtendimento = anteriores;
        });
        renderizarEditParticipantes();
        carregarPerfisEditParticipante();
        const corpo = modalEl.querySelector('.modal-body');
        montarQuadro(corpo, 'editAssinaturaAluno', 'Assinatura do Aluno', a.entrada?.assinaturaAlunoBase64);
        montarQuadro(corpo, 'editAssinaturaResp', 'Assinatura do Responsável', a.entrada?.assinaturaBase64);
    };

    // mesma captura do registro: caixinha que abre o modal do QR Code
    function montarQuadro(alvo, id, titulo, atual) {
        const m = id === 'editAssinaturaAluno' ? 'editAluno' : 'editResp';
        limparEstadoSessaoAssinatura(m);
        alvo.insertAdjacentHTML('beforeend', `<div class="form-check p-3 mb-2" style="background:#f8fafc;border-radius:10px;border:2px solid #e2e8f0;">
            <input class="form-check-input ms-0 me-2" type="checkbox" id="${m}NecessitaAssinatura" onchange="assistenteSocial.toggleNecessitaAssinatura('${m}')">
            <label for="${m}NecessitaAssinatura"><strong><i class="fas fa-signature"></i> Gerar QR Code: ${titulo}</strong></label>
            ${atual ? `<div><img src="${atual}" alt="Assinatura atual" style="max-height:70px;"><small class="text-muted d-block">Assinatura atual. Marque só se quiser substituir.</small></div>` : ''}
            <div id="${m}BlocoAssinaturaInfo" style="display:none;"></div>
        </div>`);
        safeGet('modalEditarAtendimento').addEventListener('hidden.bs.modal', () => {
            const sessaoId = estadoSessaoAssinatura[m]?.sessaoId;
            pararMonitoramentoSessao(m);
            if (sessaoId) fetch(`/api/sessoes-assinatura/${sessaoId}`, { method: 'DELETE', headers: { 'Authorization': `Bearer ${token}` } }).catch(() => {});
        }, { once: true });
    }

    window.assinaturaDaEdicao = id => estadoSessaoAssinatura[id === 'editAssinaturaAluno' ? 'editAluno' : 'editResp']?.assinaturaCapturada || undefined;
})();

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
            const response = await fetch('/api/assistente-social/eixos', { headers: { 'Authorization': `Bearer ${token}` } });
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
            const response = await fetch('/api/assistente-social/turmas', { headers: { 'Authorization': `Bearer ${token}` } });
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
        const response = await fetch(`/api/assistente-social/usuarios-por-perfil?perfil=${encodeURIComponent(perfil)}`, {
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
        const response = await fetch(`/api/assistente-social/professores-por-eixo?eixo=${encodeURIComponent(eixo)}`, {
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
        const response = await fetch(`/api/assistente-social/alunos-por-turma?turma=${encodeURIComponent(turma)}`, {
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
        registradoPorNome: JSON.parse(localStorage.getItem('user_data') || '{}').nome || 'Assistente Social',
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

window.toggleEditMaisParticipantes = toggleEditMaisParticipantes;
window.carregarUsuariosEditParticipante = carregarUsuariosEditParticipante;
window.adicionarParticipanteEdit = adicionarParticipanteEdit;
window.removerParticipanteEdit = removerParticipanteEdit;
window.toggleAssinaturaParticipanteEdit = toggleAssinaturaParticipanteEdit;
window.montarSnapshotAtendimentoEdicao = montarSnapshotAtendimentoEdicao;