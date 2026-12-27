// frontend/js/psicologia/participantes.js (extraído de psicologia.js)

// Estado dos participantes do atendimento
let __participantesAtendimento = [];
let __perfisDisponiveis = [];
let __contadorParticipanteId = 0;
let __perfisCache = { dados: null, timestamp: 0 };
const PERFIS_CACHE_TTL_MS = 60 * 1000;
let __inlineCanvasStatePart = {
    ctx: null, canvas: null, wrapper: null, placeholder: null,
    desenhando: false, temAssinatura: false, lastX: 0, lastY: 0, inicializado: false, participanteId: null
};
function notificar(mensagem, tipo = 'success', duracao = 3500) { mostrarToastConcluido(mensagem, tipo, duracao); }

// ============================================================================
// PARTICIPANTES — TOGGLE
// ============================================================================
function toggleMaisParticipantes() {
    const check = safeGet('psicologiaMaisParticipantes');
    const container = safeGet('containerParticipantes');
    if (!check || !container) return;

    if (check.checked) {
        container.style.display = 'block';
        carregarPerfisParticipantes();
    } else {
        container.style.display = 'none';
        limparTodosParticipantes();
    }
}

async function carregarPerfisParticipantes(forceRefresh = false) {
    const select = safeGet('participantePerfil');
    if (!select) return;

    const agora = Date.now();
    const cacheValido = !forceRefresh && __perfisCache.dados &&
                        (agora - __perfisCache.timestamp < PERFIS_CACHE_TTL_MS);

    if (cacheValido) {
        __perfisDisponiveis = __perfisCache.dados;
        renderizarSelectPerfis();
        return;
    }

    select.innerHTML = '<option value="">Carregando perfis...</option>';
    select.disabled = true;

    try {
        const response = await fetch('/api/psicologia/perfis-participantes', {
            headers: { 'Authorization': `Bearer ${token}`, 'Cache-Control': 'no-cache' }
        });
        const data = await response.json();
        __perfisDisponiveis = (data.success && Array.isArray(data.perfis)) ? data.perfis : [];
        __perfisCache = { dados: __perfisDisponiveis, timestamp: agora };
    } catch (error) {
        __perfisDisponiveis = [];
    }

    renderizarSelectPerfis();
}

function renderizarSelectPerfis() {
    const select = safeGet('participantePerfil');
    if (!select) return;
    select.innerHTML = '<option value="">Selecione o perfil...</option>';
    __perfisDisponiveis.forEach(p => {
        select.innerHTML += `<option value="${escapeHTML(p.valor)}">${escapeHTML(p.label)}</option>`;
    });
    select.disabled = false;
}

async function recarregarPerfisParticipantes(event) {
    const btn = event?.target?.closest('button')
             || document.querySelector('button[onclick*="recarregarPerfisParticipantes"]');
    if (btn) {
        btn.disabled = true;
        const iconOriginal = btn.innerHTML;
        btn.innerHTML = '<i class="fas fa-sync-alt fa-spin"></i>';
        try {
            await carregarPerfisParticipantes(true);
            notificar('✅ Perfis atualizados!', 'success');
        } catch (error) {
            notificar('❌ Erro ao recarregar perfis', 'error');
        } finally {
            setTimeout(() => { btn.disabled = false; btn.innerHTML = iconOriginal; }, 500);
        }
    } else {
        await carregarPerfisParticipantes(true);
        notificar('✅ Perfis atualizados!', 'success');
    }
}

async function carregarUsuariosPorPerfil() {
    const perfil = safeGet('participantePerfil')?.value;
    const selectUsuario = safeGet('participanteUsuario');
    const rowFiltro = safeGet('rowParticipanteFiltro');
    const labelFiltro = safeGet('labelParticipanteFiltro');
    const selectFiltro = safeGet('participanteFiltro');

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
            const response = await fetch('/api/psicologia/eixos', {
                headers: { 'Authorization': `Bearer ${token}` }
            });
            const data = await response.json();
            if (data.success && Array.isArray(data.eixos) && data.eixos.length > 0) {
                selectFiltro.innerHTML = '<option value="">Selecione o eixo...</option>';
                data.eixos.forEach(e => {
                    selectFiltro.innerHTML += `<option value="${escapeHTML(e)}">${escapeHTML(e)}</option>`;
                });
            } else {
                selectFiltro.innerHTML = '<option value="">Nenhum eixo encontrado</option>';
            }
        } catch (error) {
            selectFiltro.innerHTML = '<option value="">Erro ao carregar</option>';
        }
        selectFiltro.onchange = () => carregarProfessoresDoEixo();
        return;
    }

    if (perfil === 'aluno') {
        if (labelFiltro) labelFiltro.textContent = 'Turma';
        if (selectFiltro) selectFiltro.innerHTML = '<option value="">Carregando turmas...</option>';
        if (rowFiltro) rowFiltro.style.display = 'flex';
        try {
            const response = await fetch('/api/psicologia/turmas', {
                headers: { 'Authorization': `Bearer ${token}` }
            });
            const data = await response.json();
            if (data.success && Array.isArray(data.turmas) && data.turmas.length > 0) {
                selectFiltro.innerHTML = '<option value="">Selecione a turma...</option>';
                data.turmas.forEach(t => {
                    selectFiltro.innerHTML += `<option value="${escapeHTML(t)}">${escapeHTML(t)}</option>`;
                });
            } else {
                selectFiltro.innerHTML = '<option value="">Nenhuma turma encontrada</option>';
            }
        } catch (error) {
            selectFiltro.innerHTML = '<option value="">Erro ao carregar</option>';
        }
        selectFiltro.onchange = () => carregarAlunosDaTurma();
        return;
    }

    if (labelFiltro) labelFiltro.textContent = 'Usuário';
    if (selectFiltro) { selectFiltro.innerHTML = '<option value="">—</option>'; selectFiltro.disabled = true; }
    if (rowFiltro) rowFiltro.style.display = 'flex';

    selectUsuario.innerHTML = '<option value="">Carregando usuários...</option>';
    try {
        const response = await fetch(`/api/psicologia/usuarios-por-perfil?perfil=${encodeURIComponent(perfil)}`, {
            headers: { 'Authorization': `Bearer ${token}` }
        });
        const data = await response.json();
        if (data.success && Array.isArray(data.usuarios)) {
            if (data.usuarios.length === 0) {
                selectUsuario.innerHTML = '<option value="">Nenhum usuário encontrado</option>';
                return;
            }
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
        } else {
            selectUsuario.innerHTML = '<option value="">Erro ao carregar</option>';
        }
    } catch (error) {
        selectUsuario.innerHTML = '<option value="">Erro ao carregar</option>';
    }
}

async function carregarProfessoresDoEixo() {
    const eixo = safeGet('participanteFiltro')?.value;
    const selectUsuario = safeGet('participanteUsuario');
    if (!selectUsuario) return;

    selectUsuario.innerHTML = '<option value="">Selecione o eixo primeiro...</option>';
    selectUsuario.disabled = true;
    if (!eixo) return;

    selectUsuario.innerHTML = '<option value="">Carregando professores...</option>';
    try {
        const response = await fetch(`/api/psicologia/professores-por-eixo?eixo=${encodeURIComponent(eixo)}`, {
            headers: { 'Authorization': `Bearer ${token}` }
        });
        const data = await response.json();
        if (data.success && Array.isArray(data.usuarios)) {
            if (data.usuarios.length === 0) {
                selectUsuario.innerHTML = '<option value="">Nenhum professor neste eixo</option>';
                return;
            }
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
        } else {
            selectUsuario.innerHTML = '<option value="">Erro ao carregar</option>';
        }
    } catch (error) {
        selectUsuario.innerHTML = '<option value="">Erro ao carregar</option>';
    }
}

async function carregarAlunosDaTurma() {
    const turma = safeGet('participanteFiltro')?.value;
    const selectUsuario = safeGet('participanteUsuario');
    if (!selectUsuario) return;

    selectUsuario.innerHTML = '<option value="">Selecione a turma primeiro...</option>';
    selectUsuario.disabled = true;
    if (!turma) return;

    selectUsuario.innerHTML = '<option value="">Carregando alunos...</option>';
    try {
        const response = await fetch(`/api/psicologia/alunos-por-turma?turma=${encodeURIComponent(turma)}`, {
            headers: { 'Authorization': `Bearer ${token}` }
        });
        const data = await response.json();
        const listaAlunos = data.usuarios || data.alunos || [];
        if (data.success && Array.isArray(listaAlunos)) {
            if (listaAlunos.length === 0) {
                selectUsuario.innerHTML = '<option value="">Nenhum aluno nesta turma</option>';
                return;
            }
            selectUsuario.innerHTML = '<option value="">Selecione o aluno...</option>';
            listaAlunos.forEach(a => {
                selectUsuario.innerHTML += `
                    <option value="${escapeHTML(a.id)}"
                            data-nome="${escapeHTML(a.nome)}"
                            data-matricula="${escapeHTML(a.matricula || '')}"
                            data-turma="${escapeHTML(a.turma || turma)}"
                            data-curso="${escapeHTML(a.curso || '')}"
                            data-foto="${a.fotoPerfil ? escapeHTML(a.fotoPerfil) : ''}">
                        ${escapeHTML(a.nome)}${a.matricula ? ` (${escapeHTML(a.matricula)})` : ''}
                    </option>`;
            });
            selectUsuario.disabled = false;
        } else {
            selectUsuario.innerHTML = '<option value="">Erro ao carregar</option>';
        }
    } catch (error) {
        selectUsuario.innerHTML = '<option value="">Erro ao carregar</option>';
    }
}

function onParticipanteUsuarioChange() { /* no-op */ }

async function adicionarParticipante() {
    const perfil = safeGet('participantePerfil')?.value;
    const usuarioSelect = safeGet('participanteUsuario');
    const usuarioId = usuarioSelect?.value;
    const usuarioOption = usuarioSelect?.options[usuarioSelect.selectedIndex];
    const usuarioNome = usuarioOption?.getAttribute('data-nome') || '';
    const usuarioMatricula = usuarioOption?.getAttribute('data-matricula') || '';
    const usuarioTurma = usuarioOption?.getAttribute('data-turma') || '';
    const usuarioEixo = usuarioOption?.getAttribute('data-eixo') || '';
    const usuarioCurso = usuarioOption?.getAttribute('data-curso') || '';
    const usuarioFoto = usuarioOption?.getAttribute('data-foto') || '';
    const filtroValor = safeGet('participanteFiltro')?.value || '';

    if (!perfil) { notificar('Selecione o perfil', 'error'); return; }
    if (!usuarioId) { notificar('Selecione o usuário', 'error'); return; }
    if (__participantesAtendimento.some(p => p.usuarioId === usuarioId)) {
        notificar('⚠️ Este usuário já foi adicionado!', 'warning');
        return;
    }
    if ((perfil === 'aluno' || perfil === 'professor') && !filtroValor) {
        notificar(`Selecione ${perfil === 'aluno' ? 'a turma' : 'o eixo'}`, 'error');
        return;
    }

    const participanteId = `part_${++__contadorParticipanteId}_${Date.now()}`;
    const tipoLabel = __perfisDisponiveis.find(p => p.valor === perfil)?.label || perfil;

    let turmaFinal = usuarioTurma;
    let eixoFinal = usuarioEixo;
    if (perfil === 'aluno') { turmaFinal = usuarioTurma || filtroValor; eixoFinal = ''; }
    else if (perfil === 'professor') { eixoFinal = usuarioEixo || filtroValor; turmaFinal = ''; }
    else { turmaFinal = ''; eixoFinal = ''; }

    __participantesAtendimento.push({
        id: participanteId,
        tipo: perfil,
        tipoLabel: tipoLabel,
        usuarioId: usuarioId,
        usuarioNome: usuarioNome,
        usuarioMatricula: usuarioMatricula,
        usuarioTurma: turmaFinal,
        usuarioEixo: eixoFinal,
        usuarioCurso: usuarioCurso,
        usuarioFoto: usuarioFoto,
        filtroValor: filtroValor,
        precisaAssinatura: false,
        sessaoId: null,
        assinaturaCapturada: null,
        qrCodeDataUrl: null,
        monitoramentoInterval: null
    });

    renderizarParticipantesAdicionados();

    safeGet('participantePerfil').value = '';
    safeGet('participanteUsuario').innerHTML = '<option value="">Selecione o perfil primeiro...</option>';
    safeGet('participanteUsuario').disabled = true;
    if (safeGet('rowParticipanteFiltro')) safeGet('rowParticipanteFiltro').style.display = 'none';
    if (safeGet('participanteFiltro')) {
        safeGet('participanteFiltro').innerHTML = '<option value="">Selecione...</option>';
        safeGet('participanteFiltro').onchange = null;
        safeGet('participanteFiltro').disabled = false;
    }

    notificar(`✅ ${usuarioNome} adicionado como participante!`, 'success');
}

async function removerParticipante(participanteId) {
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
    renderizarParticipantesAdicionados();
    notificar(`Participante ${participante.usuarioNome} removido.`, 'info');
}

async function limparTodosParticipantes() {
    for (const p of __participantesAtendimento) {
        if (p.sessaoId) {
            try {
                await fetch(`/api/sessoes-assinatura/${p.sessaoId}`, {
                    method: 'DELETE',
                    headers: { 'Authorization': `Bearer ${token}` }
                });
            } catch (e) {}
        }
        if (p.monitoramentoInterval) clearInterval(p.monitoramentoInterval);
    }
    __participantesAtendimento = [];
    renderizarParticipantesAdicionados();
}

function renderizarParticipantesAdicionados() {
    const container = safeGet('listaParticipantesAdicionados');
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
        if (p.usuarioMatricula) detalhes.push(`Mat: ${escapeHTML(p.usuarioMatricula)}`);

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
                                <span class="badge" style="background: #14b8a6; font-size: 10px;">${escapeHTML(p.tipoLabel)}</span>
                                ${detalhes.length > 0 ? ' • ' + detalhes.join(' • ') : ''}
                            </div>
                        </div>
                    </div>
                    <button class="btn-remover-participante" onclick="removerParticipante('${p.id}')" title="Remover">
                        <i class="fas fa-times"></i>
                    </button>
                </div>

                <div class="form-check" style="margin-top: 8px; padding-left: 0;">
                    <input class="form-check-input"
                           type="checkbox"
                           id="check_assinatura_${p.id}"
                           ${p.precisaAssinatura ? 'checked' : ''}
                           onchange="toggleAssinaturaParticipante('${p.id}', this.checked)"
                           style="width: 18px; height: 18px; cursor: pointer; border: 2px solid #14b8a6; margin-left: 0;">
                    <label class="form-check-label" for="check_assinatura_${p.id}" style="font-size: 13px; color: #115e59; cursor: pointer; margin-left: 6px;">
                        <i class="fas fa-signature"></i> Precisa de assinatura deste participante?
                    </label>
                </div>

                ${statusAssinatura}
            </div>`;
    }).join('');
}

function limparParticipantesCompleto() {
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

    const check = safeGet('psicologiaMaisParticipantes');
    if (check) check.checked = false;

    const container = safeGet('containerParticipantes');
    if (container) container.style.display = 'none';

    const selectPerfil = safeGet('participantePerfil');
    if (selectPerfil) selectPerfil.value = '';

    const selectUsuario = safeGet('participanteUsuario');
    if (selectUsuario) {
        selectUsuario.innerHTML = '<option value="">Selecione o perfil primeiro...</option>';
        selectUsuario.disabled = true;
    }

    const rowFiltro = safeGet('rowParticipanteFiltro');
    if (rowFiltro) rowFiltro.style.display = 'none';

    const selectFiltro = safeGet('participanteFiltro');
    if (selectFiltro) {
        selectFiltro.innerHTML = '<option value="">Selecione...</option>';
        selectFiltro.onchange = null;
        selectFiltro.disabled = false;
    }

    renderizarParticipantesAdicionados();
}

window.toggleMaisParticipantes = toggleMaisParticipantes;

window.adicionarParticipante = adicionarParticipante;

window.removerParticipante = removerParticipante;

window.carregarUsuariosPorPerfil = carregarUsuariosPorPerfil;

window.onParticipanteUsuarioChange = onParticipanteUsuarioChange;

window.limparTodosParticipantes = limparTodosParticipantes;

window.recarregarPerfisParticipantes = recarregarPerfisParticipantes;

window.renderizarSelectPerfis = renderizarSelectPerfis;