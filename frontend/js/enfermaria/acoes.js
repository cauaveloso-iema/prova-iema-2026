// frontend/js/enfermaria/acoes.js (extraído de enfermaria.js)

// ============================================
// 🗑️ EXCLUIR ATENDIMENTO
// ============================================
async function excluirAtendimento(atendimentoId, alunoNome) {
    if (!atendimentoId) return;
    
    if (!(await confirmar(`⚠️ Tem certeza que deseja EXCLUIR este atendimento?\n\nAluno: ${alunoNome}\n\nEsta ação NÃO pode ser desfeita!`))) {
        return;
    }
    
    if (!(await confirmar('⚠️ ÚLTIMA CONFIRMAÇÃO!\n\nTodos os dados serão perdidos permanentemente.\n\nDeseja continuar?'))) {
        return;
    }
    
    try {
        const response = await fetch(`/api/enfermaria/atendimento/${atendimentoId}`, {
            method: 'DELETE',
            headers: { 'Authorization': `Bearer ${token}` }
        });
        
        const data = await response.json();
        
        if (data.success) {
            if(typeof window.mostrarToast === 'function') window.mostrarToast('✅ Atendimento excluído com sucesso!');
            
            const row = document.querySelector(`[data-id="${atendimentoId}"]`);
            if (row) {
                row.style.transition = 'all 0.3s';
                row.style.opacity = '0';
                row.style.transform = 'translateX(-20px)';
                setTimeout(() => row.remove(), 300);
            }
            
            carregarAtendimentosAtivos();
            carregarAtendimentosRecentes(1, true);
            carregarDashboard();
        } else {
            if (data.code === 'ADMIN_NAO_CRIADOR') {
                if(typeof window.mostrarToast === 'function') window.mostrarToast('🔒 ' + data.error);
            } else {
                if(typeof window.mostrarToast === 'function') window.mostrarToast('❌ ' + (data.error || 'Erro ao excluir'));
            }
        }
    } catch (error) {
        console.error('Erro:', error);
        if(typeof window.mostrarToast === 'function') window.mostrarToast('Erro ao excluir atendimento');
    }
}

// ============================================
// FINALIZAR ATENDIMENTO ATIVO
// ============================================
async function finalizarAtendimentoAtivo(alunoId) {
    if (!alunoId) return;
    
    try {
        const response = await fetch(`/api/enfermaria/aluno/${alunoId}`, {
            headers: { 'Authorization': `Bearer ${token}` }
        });
        const data = await response.json();
        
        if (data.success && data.aluno) {
            currentAluno = data.aluno;
            const modalVer = bootstrap.Modal.getInstance(safeGet('modalVerAtendimento'));
            if (modalVer) modalVer.hide();
            
            const tabAtendimento = safeGet('atendimento-tab');
            if (tabAtendimento) {
                new bootstrap.Tab(tabAtendimento).show();
            }
            
            exibirAluno(data);
            mostrarFormSaida();
        } else {
            if(typeof window.mostrarToast === 'function') window.mostrarToast('Erro ao carregar dados do aluno');
        }
    } catch (error) {
        console.error('Erro:', error);
        if(typeof window.mostrarToast === 'function') window.mostrarToast('Erro ao carregar aluno');
    }
}
