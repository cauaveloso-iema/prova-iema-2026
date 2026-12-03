// frontend/js/protagonismo/clubes.js (extraído de protagonismo.js)

// ============================================
// CLUBES
// ============================================
async function carregarClubes() {
    const container = safeGet('listaClubes');
    if (!container) return;
    
    container.innerHTML = '<div class="text-center py-5"><div class="loading-spinner"></div><p>Carregando...</p></div>';
    
    try {
        const response = await fetch('/api/protagonismo/clubes', {
            headers: { 'Authorization': `Bearer ${token}` }
        });
        const data = await response.json();
        
        if (data.success) {
            clubesData = data.clubes;
            renderizarClubes(data.clubes);
            preencherFiltroClubes(data.clubes);
        } else {
            container.innerHTML = '<div class="text-center py-5 text-danger">Erro ao carregar clubes</div>';
        }
    } catch (error) {
        console.error('Erro:', error);
        container.innerHTML = '<div class="text-center py-5 text-danger">Erro ao carregar clubes</div>';
    }
}

function renderizarClubes(clubes) {
    const container = safeGet('listaClubes');
    if (!container) return;
    
    if (!clubes || clubes.length === 0) {
        container.innerHTML = `
            <div class="text-center py-5" style="grid-column: 1 / -1;">
                <i class="fas fa-users fa-3x mb-3" style="color: #fed7aa;"></i>
                <p class="text-muted">Nenhum clube cadastrado ainda.</p>
                <button class="btn btn-primary" onclick="abrirModalClube()">
                    <i class="fas fa-plus"></i> Criar primeiro clube
                </button>
            </div>
        `;
        return;
    }
    
    let html = '';
    clubes.forEach(c => {
        const ocupacaoPercent = c.vagas > 0 ? (c.inscricoesAtivas / c.vagas * 100) : 0;
        const lotado = c.vagasRestantes <= 0;
        
        html += `
            <div class="clube-card">
                <div class="clube-header" style="background: linear-gradient(135deg, ${c.cor}, ${ajustarCor(c.cor)});">
                    <h3>${escapeHTML(c.nome)}</h3>
                    <p>${escapeHTML(c.descricao.substring(0, 80))}${c.descricao.length > 80 ? '...' : ''}</p>
                    <span class="clube-status-badge">
                        ${c.ativo ? (c.inscricoesAbertas ? '🟢 Aberto' : '🟡 Pausado') : '⚫ Inativo'}
                    </span>
                </div>
                <div class="clube-body">
                    <div class="clube-info">
                        <span><i class="fas fa-crown"></i> Líder:</span>
                        <strong>${escapeHTML(c.lider?.nome || '-')}</strong>
                    </div>
                    <div class="clube-info">
                        <span><i class="fas fa-user-tie"></i> Vice:</span>
                        <strong>${escapeHTML(c.viceLider?.nome || '-')}</strong>
                    </div>
                    <div class="clube-info">
                        <span><i class="fas fa-map-marker-alt"></i> Local:</span>
                        <strong>${escapeHTML(c.local || '-')}</strong>
                    </div>
                    <div class="clube-info">
                        <span><i class="fas fa-calendar"></i> Dia:</span>
                        <strong>${escapeHTML(c.diaSemana || '-')} ${c.horario ? 'às ' + c.horario : ''}</strong>
                    </div>
                    
                    <div class="clube-vagas-bar">
                        <div class="clube-vagas-fill ${lotado ? 'lotado' : ''}" style="width: ${ocupacaoPercent}%"></div>
                    </div>
                    <div class="clube-vagas-texto">
                        <strong>${c.inscricoesAtivas}</strong> / ${c.vagas} vagas 
                        (${c.vagasRestantes} restantes)
                    </div>
                </div>
                <div class="clube-actions">
                    <button class="btn-sm btn-info" onclick="verInscricoesClube('${c._id}')" title="Ver inscrições">
                        <i class="fas fa-list"></i>
                    </button>
                    <button class="btn-sm btn-warning" onclick="editarClube('${c._id}')" title="Editar">
                        <i class="fas fa-edit"></i> Editar
                    </button>
                    <button class="btn-sm btn-danger" onclick="excluirClube('${c._id}', '${escapeHTML(c.nome)}')" title="Excluir">
                        <i class="fas fa-trash"></i>
                    </button>
                </div>
            </div>
        `;
    });
    
    container.innerHTML = html;
}

function ajustarCor(cor) {
    try {
        const hex = cor.replace('#', '');
        const r = Math.max(0, parseInt(hex.substr(0, 2), 16) - 30);
        const g = Math.max(0, parseInt(hex.substr(2, 2), 16) - 30);
        const b = Math.max(0, parseInt(hex.substr(4, 2), 16) - 30);
        return `#${r.toString(16).padStart(2, '0')}${g.toString(16).padStart(2, '0')}${b.toString(16).padStart(2, '0')}`;
    } catch (e) {
        return '#ea580c';
    }
}

function preencherFiltroClubes(clubes) {
    const select = safeGet('filtroClubeInscricoes');
    if (!select) return;
    
    select.innerHTML = '<option value="">Todos os clubes</option>';
    clubes.forEach(c => {
        select.innerHTML += `<option value="${c._id}">${escapeHTML(c.nome)}</option>`;
    });
}

function abrirModalClube() {
    clubeEditandoId = null;
    safeGet('modalClubeTitulo').textContent = 'Novo Clube';
    
    safeGet('clubeNome').value = '';
    safeGet('clubeDescricao').value = '';
    safeGet('clubeLider').value = '';
    safeGet('clubeViceLider').value = '';
    safeGet('clubeVagas').value = 30;
    safeGet('clubeCor').value = '#f97316';
    safeGet('clubeLocal').value = '';
    safeGet('clubeDiaSemana').value = '';
    safeGet('clubeHorario').value = '';
    safeGet('clubeAtivo').checked = true;
    safeGet('clubeInscricoesAbertas').checked = false;
    
    if (modalClube) modalClube.show();
}

async function editarClube(id) {
    try {
        const response = await fetch(`/api/protagonismo/clubes/${id}`, {
            headers: { 'Authorization': `Bearer ${token}` }
        });
        const data = await response.json();
        
        if (!data.success) {
            mostrarToast('Erro ao carregar clube');
            return;
        }
        
        const c = data.clube;
        clubeEditandoId = id;
        safeGet('modalClubeTitulo').textContent = 'Editar Clube';
        
        safeGet('clubeNome').value = c.nome || '';
        safeGet('clubeDescricao').value = c.descricao || '';
        safeGet('clubeLider').value = c.lider?.nome || '';
        safeGet('clubeViceLider').value = c.viceLider?.nome || '';
        safeGet('clubeVagas').value = c.vagas || 30;
        safeGet('clubeCor').value = c.cor || '#f97316';
        safeGet('clubeLocal').value = c.local || '';
        safeGet('clubeDiaSemana').value = c.diaSemana || '';
        safeGet('clubeHorario').value = c.horario || '';
        safeGet('clubeAtivo').checked = c.ativo !== false;
        safeGet('clubeInscricoesAbertas').checked = c.inscricoesAbertas === true;
        
        if (modalClube) modalClube.show();
    } catch (error) {
        console.error('Erro:', error);
        mostrarToast('Erro ao carregar clube');
    }
}

async function salvarClube() {
    const nome = safeGet('clubeNome').value.trim();
    const descricao = safeGet('clubeDescricao').value.trim();
    
    if (!nome || !descricao) {
        mostrarToast('Nome e descrição são obrigatórios');
        return;
    }
    
    const dados = {
        nome,
        descricao,
        lider: { nome: safeGet('clubeLider').value.trim(), alunoId: null },
        viceLider: { nome: safeGet('clubeViceLider').value.trim(), alunoId: null },
        vagas: parseInt(safeGet('clubeVagas').value) || 30,
        cor: safeGet('clubeCor').value,
        local: safeGet('clubeLocal').value.trim(),
        diaSemana: safeGet('clubeDiaSemana').value,
        horario: safeGet('clubeHorario').value,
        ativo: safeGet('clubeAtivo').checked,
        inscricoesAbertas: safeGet('clubeInscricoesAbertas').checked
    };
    
    try {
        const url = clubeEditandoId 
            ? `/api/protagonismo/clubes/${clubeEditandoId}`
            : '/api/protagonismo/clubes';
        const method = clubeEditandoId ? 'PUT' : 'POST';
        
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
            mostrarToast('Clube salvo com sucesso!', 'success');
            if (modalClube) modalClube.hide();
            await carregarClubes();
            await carregarEstatisticas();
        } else {
            mostrarToast('Erro: ' + data.error);
        }
    } catch (error) {
        console.error('Erro:', error);
        mostrarToast('Erro ao salvar clube');
    }
}

async function excluirClube(id, nome) {
    const confirmar = await confirm(`Excluir o clube "${nome}"?\n\nEsta ação não pode ser desfeita.`);
    if (!confirmar) return;
    
    try {
        const response = await fetch(`/api/protagonismo/clubes/${id}`, {
            method: 'DELETE',
            headers: { 'Authorization': `Bearer ${token}` }
        });
        const data = await response.json();
        
        if (data.success) {
            mostrarToast('Clube excluído!', 'success');
            await carregarClubes();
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
        if (typeof mostrarToast === 'function') {
            mostrarToast('Erro ao excluir clube', 'error');
        } else {
            console.error('Erro ao excluir clube');
        }
    }
}

function verInscricoesClube(id) {
    const filtroSelect = safeGet('filtroClubeInscricoes');
    if (filtroSelect) filtroSelect.value = id;
    
    const tab = new bootstrap.Tab(safeGet('aba-inscricoes'));
    tab.show();
}
