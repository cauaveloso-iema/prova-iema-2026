// frontend/js/protagonismo/tutoria.js (extraído de protagonismo.js)

// ============================================
// TUTORIA
// ============================================
async function carregarTutores() {
    const container = safeGet('listaTutores');
    if (!container) return;
    
    container.innerHTML = '<div class="text-center py-5"><div class="loading-spinner"></div><p>Carregando...</p></div>';
    
    const turma = safeGet('filtroTurmaTutores')?.value || '';
    let url = '/api/protagonismo/tutores';
    if (turma) url += `?turma=${encodeURIComponent(turma)}`;
    
    try {
        const response = await fetch(url, {
            headers: { 'Authorization': `Bearer ${token}` }
        });
        const data = await response.json();
        
        if (data.success) {
            tutoresData = data.tutores;
            renderizarTutores(data.porTurma);
        } else {
            container.innerHTML = '<div class="text-center py-5 text-danger">Erro ao carregar tutores</div>';
        }
    } catch (error) {
        console.error('Erro:', error);
        container.innerHTML = '<div class="text-center py-5 text-danger">Erro ao carregar</div>';
    }
}

function renderizarTutores(porTurma) {
    const container = safeGet('listaTutores');
    if (!container) return;
    
    const turmas = Object.keys(porTurma || {});
    
    if (turmas.length === 0) {
        container.innerHTML = `
            <div class="text-center py-5">
                <i class="fas fa-chalkboard-teacher fa-3x mb-3" style="color: #fed7aa;"></i>
                <p class="text-muted">Nenhum tutor cadastrado ainda.</p>
            </div>
        `;
        return;
    }
    
    let html = '';
    turmas.forEach(turma => {
        const tutores = porTurma[turma];
        html += `
            <div class="tutor-turma-grupo">
                <div class="tutor-turma-titulo">
                    <h4><i class="fas fa-users-class me-2"></i>Turma: ${escapeHTML(turma)}</h4>
                    <span class="badge bg-primary">${tutores.length}/2 tutores</span>
                </div>
                <div class="tutores-lista">
                    ${tutores.map(t => `
                        <div class="tutor-card">
                            <h5>${escapeHTML(t.nomeProfessor)}</h5>
                            <p><strong>Área:</strong> ${escapeHTML(t.area)}</p>
                            <p><strong>Curso:</strong> ${escapeHTML(t.curso)}</p>
                            ${t.observacoes ? `<p><strong>Obs:</strong> ${escapeHTML(t.observacoes)}</p>` : ''}
                            <div style="margin-top: 10px; display: flex; gap: 8px;">
                                <button class="btn-sm btn-warning" onclick="editarTutor('${t._id}')">
                                    <i class="fas fa-edit"></i>
                                </button>
                                <button class="btn-sm btn-danger" onclick="excluirTutor('${t._id}', '${escapeHTML(t.nomeProfessor)}')">
                                    <i class="fas fa-trash"></i>
                                </button>
                            </div>
                        </div>
                    `).join('')}
                </div>
            </div>
        `;
    });
    
    container.innerHTML = html;
}

// ============================================
// SELECT DE PROFESSORES (busca no banco)
// ============================================
let _professoresTutoria = [];

async function carregarProfessoresSelect(nomeSelecionado = '') {
    const select = safeGet('tutorNome');
    if (!select) return;

    select.innerHTML = '<option value="">Carregando professores...</option>';
    select.disabled = true;

    try {
        const response = await fetch('/api/protagonismo/professores', {
            headers: { 'Authorization': `Bearer ${token}` }
        });
        const data = await response.json();

        if (!data.success) throw new Error(data.error || 'Falha ao buscar professores');
        _professoresTutoria = data.professores || [];
    } catch (error) {
        console.error('Erro ao carregar professores:', error);
        _professoresTutoria = [];
    }

    let html = '<option value="">Selecione o professor...</option>';
    _professoresTutoria.forEach(p => {
        html += `<option value="${escapeHTML(p.nome)}" data-area="${escapeHTML(p.area || '')}">${escapeHTML(p.nome)}</option>`;
    });

    // Tutor antigo digitado à mão e que não está na lista: mantém a opção para não perder o nome
    if (nomeSelecionado && !_professoresTutoria.some(p => p.nome === nomeSelecionado)) {
        html += `<option value="${escapeHTML(nomeSelecionado)}">${escapeHTML(nomeSelecionado)} (não cadastrado)</option>`;
    }

    if (_professoresTutoria.length === 0 && !nomeSelecionado) {
        html = '<option value="">Nenhum professor cadastrado</option>';
    }

    select.innerHTML = html;
    select.disabled = false;
    select.value = nomeSelecionado || '';

    // Ao escolher o professor, sugere a área se o campo ainda estiver vazio
    select.onchange = () => {
        const area = select.selectedOptions[0]?.dataset?.area || '';
        const campoArea = safeGet('tutorArea');
        if (campoArea && area && !campoArea.value.trim()) campoArea.value = area;
    };
}

async function abrirModalTutor() {
    tutorEditandoId = null;
    safeGet('modalTutorTitulo').textContent = 'Novo Tutor';
    
    await carregarProfessoresSelect('');
    safeGet('tutorArea').value = '';
    safeGet('tutorCurso').value = '';
    safeGet('tutorTurma').value = '';
    safeGet('tutorObservacoes').value = '';
    
    if (modalTutor) modalTutor.show();
}

async function editarTutor(id) {
    try {
        const response = await fetch('/api/protagonismo/tutores', {
            headers: { 'Authorization': `Bearer ${token}` }
        });
        const data = await response.json();
        
        if (!data.success) return;
        
        const tutor = data.tutores.find(t => t._id === id);
        if (!tutor) { mostrarToast('Tutor não encontrado'); return; }
        
        tutorEditandoId = id;
        safeGet('modalTutorTitulo').textContent = 'Editar Tutor';
        
        await carregarProfessoresSelect(tutor.nomeProfessor || '');
        safeGet('tutorArea').value = tutor.area || '';
        safeGet('tutorCurso').value = tutor.curso || '';
        safeGet('tutorTurma').value = tutor.turma || '';
        safeGet('tutorObservacoes').value = tutor.observacoes || '';
        
        if (modalTutor) modalTutor.show();
    } catch (error) {
        console.error('Erro:', error);
    }
}

async function salvarTutor() {
    const dados = {
        nomeProfessor: safeGet('tutorNome').value.trim(),
        area: safeGet('tutorArea').value.trim(),
        curso: safeGet('tutorCurso').value,
        turma: safeGet('tutorTurma').value,
        observacoes: safeGet('tutorObservacoes').value.trim()
    };
    
    if (!dados.nomeProfessor || !dados.area || !dados.curso || !dados.turma) {
        mostrarToast('Preencha todos os campos obrigatórios');
        return;
    }
    
    try {
        const url = tutorEditandoId 
            ? `/api/protagonismo/tutores/${tutorEditandoId}`
            : '/api/protagonismo/tutores';
        const method = tutorEditandoId ? 'PUT' : 'POST';
        
        const response = await fetch(url, {
            method,
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${token}`
            },
            body: JSON.stringify(dados)
        });
        
        const data = await response.json();
        
        if (data.success) {
            mostrarToast('Tutor salvo!', 'success');
            if (modalTutor) modalTutor.hide();
            await carregarTutores();
            await carregarEstatisticas();
        } else {
            mostrarToast('Erro: ' + data.error);
        }
    } catch (error) {
        console.error('Erro:', error);
        mostrarToast('Erro ao salvar tutor');
    }
}

async function excluirTutor(id, nome) {
    const confirmar = await confirm(`Excluir o tutor "${nome}"?`);
    if (!confirmar) return;
    
    try {
        const response = await fetch(`/api/protagonismo/tutores/${id}`, {
            method: 'DELETE',
            headers: { 'Authorization': `Bearer ${token}` }
        });
        const data = await response.json();
        
        if (data.success) {
            mostrarToast('Tutor excluído!', 'success');
            await carregarTutores();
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