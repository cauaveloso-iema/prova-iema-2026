// frontend/js/protagonismo/candidatos.js (extraído de protagonismo.js)

// ============================================
// CANDIDATOS
// ============================================
async function carregarCandidatos() {
    const container = safeGet('listaCandidatos');
    if (!container) return;
    
    container.innerHTML = '<div class="text-center py-5"><div class="loading-spinner"></div><p>Carregando...</p></div>';
    
    const turma = safeGet('filtroTurmaCandidatos')?.value || '';
    const cargo = safeGet('filtroCargoCandidatos')?.value || '';
    
    let url = '/api/protagonismo/candidatos?';
    if (turma) url += `turma=${encodeURIComponent(turma)}&`;
    if (cargo) url += `cargo=${cargo}`;
    
    try {
        const response = await fetch(url, {
            headers: { 'Authorization': `Bearer ${token}` }
        });
        const data = await response.json();
        
        if (data.success) {
            candidatosData = data.candidatos;
            renderizarCandidatos(data.porTurma);
        }
    } catch (error) {
        console.error('Erro:', error);
    }
}

function renderizarCandidatos(porTurma) {
    const container = safeGet('listaCandidatos');
    if (!container) return;
    
    const turmas = Object.keys(porTurma || {});
    
    if (turmas.length === 0) {
        container.innerHTML = `
            <div class="text-center py-5">
                <i class="fas fa-vote-yea fa-3x mb-3" style="color: #fed7aa;"></i>
                <p class="text-muted">Nenhum candidato cadastrado ainda.</p>
            </div>
        `;
        return;
    }
    
    let html = '';
    turmas.forEach(turma => {
        const { lider, vice_lider } = porTurma[turma];
        
        html += `
            <div class="candidato-turma-grupo">
                <div class="tutor-turma-titulo">
                    <h4><i class="fas fa-users me-2"></i>Turma: ${escapeHTML(turma)}</h4>
                    <span class="badge bg-primary">${lider.length + vice_lider.length} candidatos</span>
                </div>
                
                ${lider.length > 0 ? `
                    <h6 style="margin: 15px 0 10px; color: #92400e;">
                        <i class="fas fa-crown"></i> Candidatos a Líder (${lider.length})
                    </h6>
                    <div class="candidatos-lista">
                        ${lider.map(c => renderizarCandidato(c)).join('')}
                    </div>
                ` : ''}
                
                ${vice_lider.length > 0 ? `
                    <h6 style="margin: 15px 0 10px; color: #1e40af;">
                        <i class="fas fa-user-tie"></i> Candidatos a Vice-Líder (${vice_lider.length})
                    </h6>
                    <div class="candidatos-lista">
                        ${vice_lider.map(c => renderizarCandidato(c)).join('')}
                    </div>
                ` : ''}
            </div>
        `;
    });
    
    container.innerHTML = html;
}

function renderizarCandidato(c) {
    return `
        <div class="candidato-card">
            <img src="${c.fotoPerfil || gerarAvatarSVG(c.nome)}" class="candidato-foto" 
                 onerror="this.onerror=null; this.src='${gerarAvatarSVG(c.nome)}'">
            <h5>${escapeHTML(c.nome)}</h5>
            <span class="candidato-cargo ${c.cargo}">${c.cargo === 'lider' ? 'Líder' : 'Vice-Líder'}</span>
            ${c.slogan ? `<div class="candidato-slogan">"${escapeHTML(c.slogan)}"</div>` : ''}
            <div class="candidato-votos">${c.votos || 0}</div>
            <small class="text-muted">votos</small>
            <div style="margin-top: 10px; display: flex; gap: 6px; justify-content: center;">
                <button class="btn-sm btn-danger" onclick="excluirCandidato('${c._id}', '${escapeHTML(c.nome)}')">
                    <i class="fas fa-trash"></i>
                </button>
            </div>
        </div>
    `;
}

function abrirModalCandidato() {
    safeGet('candidatoTurma').value = '';
    safeGet('candidatoAluno').innerHTML = '<option value="">Selecione a turma primeiro...</option>';
    safeGet('candidatoCargo').value = '';
    safeGet('candidatoSlogan').value = '';
    safeGet('candidatoProposta').value = '';
    
    if (modalCandidato) modalCandidato.show();
}

async function carregarAlunosTurma() {
    const turma = safeGet('candidatoTurma').value;
    const select = safeGet('candidatoAluno');
    
    if (!turma) {
        select.innerHTML = '<option value="">Selecione a turma primeiro...</option>';
        return;
    }
    
    select.innerHTML = '<option value="">Carregando...</option>';
    
    try {
        const response = await fetch(`/api/protagonismo/alunos-por-turma?turma=${encodeURIComponent(turma)}`, {
            headers: { 'Authorization': `Bearer ${token}` }
        });
        const data = await response.json();
        
        if (data.success && data.alunos.length > 0) {
            select.innerHTML = '<option value="">Selecione o aluno...</option>';
            data.alunos.forEach(a => {
                select.innerHTML += `<option value="${a.id}">${escapeHTML(a.nome)} (${escapeHTML(a.matricula || 'Sem matrícula')})</option>`;
            });
        } else {
            select.innerHTML = '<option value="">Nenhum aluno encontrado</option>';
        }
    } catch (error) {
        console.error('Erro:', error);
        select.innerHTML = '<option value="">Erro ao carregar</option>';
    }
}

async function salvarCandidato() {
    const alunoId = safeGet('candidatoAluno').value;
    const cargo = safeGet('candidatoCargo').value;
    
    if (!alunoId || !cargo) {
        mostrarToast('Aluno e cargo são obrigatórios');
        return;
    }
    
    const dados = {
        alunoId,
        cargo,
        slogan: safeGet('candidatoSlogan').value.trim(),
        proposta: safeGet('candidatoProposta').value.trim()
    };
    
    try {
        const response = await fetch('/api/protagonismo/candidatos', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${token}`
            },
            body: JSON.stringify(dados)
        });
        
        const data = await response.json();
        
        if (data.success) {
            mostrarToast('Candidato cadastrado!', 'success');
            if (modalCandidato) modalCandidato.hide();
            await carregarCandidatos();
            await carregarEstatisticas();
        } else {
            mostrarToast('Erro: ' + data.error);
        }
    } catch (error) {
        console.error('Erro:', error);
        mostrarToast('Erro ao salvar candidato');
    }
}

async function excluirCandidato(id, nome) {
    const confirmar = await confirm(`Excluir o candidato "${nome}"?`);
    if (!confirmar) return;
    
    try {
        const response = await fetch(`/api/protagonismo/candidatos/${id}`, {
            method: 'DELETE',
            headers: { 'Authorization': `Bearer ${token}` }
        });
        const data = await response.json();
        
        if (data.success) {
            mostrarToast('Candidato excluído!', 'success');
            await carregarCandidatos();
            await carregarEstatisticas();
        } else {
            if (typeof mostrarToast === 'function') {
                mostrarToast('Erro: ' + data.error, 'error');
            } else {
                console.error('Erro: ' + data.error);
            }
        }
    } catch (error) {
        console.error('Erro:', error);
    }
}
