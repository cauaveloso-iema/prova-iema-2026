// frontend/js/protagonismo/inscricoes.js (extraído de protagonismo.js)

// ============================================
// INSCRIÇÕES
// ============================================
async function carregarInscricoes() {
    const tbody = safeGet('tabelaInscricoes');
    if (!tbody) return;
    
    const clubeId = safeGet('filtroClubeInscricoes')?.value || '';
    const turma = safeGet('filtroTurmaInscricoes')?.value || '';
    const status = safeGet('filtroStatusInscricoes')?.value || '';
    
    let url = '/api/protagonismo/inscricoes?';
    if (clubeId) url += `clubeId=${clubeId}&`;
    if (turma) url += `turma=${encodeURIComponent(turma)}&`;
    if (status) url += `status=${status}&`;
    
    tbody.innerHTML = '<tr><td colspan="7" class="text-center py-3"><div class="loading-spinner"></div></td></tr>';
    
    try {
        const response = await fetch(url, {
            headers: { 'Authorization': `Bearer ${token}` }
        });
        const data = await response.json();
        
        if (data.success) {
            if (data.inscricoes.length === 0) {
                tbody.innerHTML = '<tr><td colspan="7" class="text-center py-3 text-muted">Nenhuma inscrição encontrada</td></tr>';
                return;
            }
            
            tbody.innerHTML = data.inscricoes.map(i => `
                <tr>
                    <td><strong>${escapeHTML(i.nomeCompleto)}</strong></td>
                    <td>${i.dataNascimento ? new Date(i.dataNascimento).toLocaleDateString('pt-BR', { timeZone: 'UTC' }) : '-'}</td>
                    <td>${escapeHTML(i.turma)}</td>
                    <td>${escapeHTML(i.curso)}</td>
                    <td>
                        <span class="badge" style="background: ${i.clubeCor}; color: white; padding: 5px 10px;">
                            ${escapeHTML(i.clubeNome)}
                        </span>
                    </td>
                    <td>${new Date(i.createdAt).toLocaleString('pt-BR')}</td>
                    <td>
                        <button class="btn-sm btn-danger" onclick="excluirInscricao('${i.id}', '${escapeHTML(i.nomeCompleto)}')">
                            <i class="fas fa-trash"></i>
                        </button>
                    </td>
                </tr>
            `).join('');
        }
    } catch (error) {
        console.error('Erro:', error);
        tbody.innerHTML = '<tr><td colspan="7" class="text-center text-danger">Erro ao carregar</td></tr>';
    }
}

async function excluirInscricao(id, nome) {
    const confirmar = await confirm(`Excluir a inscrição de "${nome}"?\n\nA vaga será liberada no clube.`);
    if (!confirmar) return;
    
    try {
        const response = await fetch(`/api/protagonismo/inscricoes/${id}`, {
            method: 'DELETE',
            headers: { 'Authorization': `Bearer ${token}` }
        });
        const data = await response.json();
        
        if (data.success) {
            mostrarToast('Inscrição excluída!', 'success');
            await carregarInscricoes();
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
            mostrarToast('Erro ao excluir', 'error');
        } else {
            console.error('Erro ao excluir');
        }
    }
}