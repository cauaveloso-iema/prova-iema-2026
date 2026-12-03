// frontend/js/protagonismo/eleicao.js (extraído de protagonismo.js)

// ============================================
// RESULTADOS DA ELEIÇÃO
// ============================================
async function carregarResultadosEleicao() {
    const container = safeGet('resultadosEleicao');
    if (!container) return;
    
    container.innerHTML = '<div class="text-center py-5"><div class="loading-spinner"></div><p>Carregando resultados...</p></div>';
    
    try {
        const response = await fetch('/api/protagonismo/eleicao/resultados', {
            headers: { 'Authorization': `Bearer ${token}` }
        });
        const data = await response.json();
        
        if (data.success) {
            safeSetText('totalVotos', data.totalVotos || 0);
            
            if (!data.porTurma || data.porTurma.length === 0) {
                container.innerHTML = `
                    <div class="text-center py-5">
                        <i class="fas fa-trophy fa-3x mb-3" style="color: #fed7aa;"></i>
                        <p class="text-muted">Ainda não há votos registrados.</p>
                    </div>
                `;
                return;
            }
            
            let html = '';
            data.porTurma.forEach(t => {
                html += `
                    <div class="resultado-turma">
                        <h4><i class="fas fa-users me-2"></i>Turma: ${escapeHTML(t.turma)}</h4>
                        
                        ${t.vencedorLider ? `
                            <h6 style="color: #92400e; margin-bottom: 10px;">
                                <i class="fas fa-crown"></i> Líder Eleito
                            </h6>
                            <div class="vencedor-card">
                                <img src="${t.vencedorLider.fotoPerfil || gerarAvatarSVG(t.vencedorLider.nome)}" 
                                     onerror="this.onerror=null; this.src='${gerarAvatarSVG(t.vencedorLider.nome)}'">
                                <div class="vencedor-info">
                                    <h5>${escapeHTML(t.vencedorLider.nome)}</h5>
                                    <div class="votos">${t.vencedorLider.votos} votos</div>
                                </div>
                            </div>
                        ` : ''}
                        
                        ${t.vencedorVice ? `
                            <h6 style="color: #1e40af; margin: 15px 0 10px;">
                                <i class="fas fa-user-tie"></i> Vice-Líder Eleito
                            </h6>
                            <div class="vencedor-card" style="background: linear-gradient(135deg, #dbeafe, #bfdbfe); border-color: #3b82f6;">
                                <img src="${t.vencedorVice.fotoPerfil || gerarAvatarSVG(t.vencedorVice.nome)}" 
                                     style="border-color: #3b82f6;"
                                     onerror="this.onerror=null; this.src='${gerarAvatarSVG(t.vencedorVice.nome)}'">
                                <div class="vencedor-info">
                                    <h5 style="color: #1e3a8a;">${escapeHTML(t.vencedorVice.nome)}</h5>
                                    <div class="votos" style="color: #1e40af;">${t.vencedorVice.votos} votos</div>
                                </div>
                            </div>
                        ` : ''}
                        
                        ${t.lider.length > 1 ? `
                            <div style="margin-top: 15px;">
                                <small class="text-muted"><strong>Ranking de Líder:</strong></small>
                                ${t.lider.slice(0, 5).map((c, i) => `
                                    <div style="display: flex; justify-content: space-between; padding: 5px 0; font-size: 13px;">
                                        <span>${i+1}º ${escapeHTML(c.nome)}</span>
                                        <span><strong>${c.votos}</strong> votos</span>
                                    </div>
                                `).join('')}
                            </div>
                        ` : ''}
                        
                        ${t.vice_lider.length > 1 ? `
                            <div style="margin-top: 15px;">
                                <small class="text-muted"><strong>Ranking de Vice-Líder:</strong></small>
                                ${t.vice_lider.slice(0, 5).map((c, i) => `
                                    <div style="display: flex; justify-content: space-between; padding: 5px 0; font-size: 13px;">
                                        <span>${i+1}º ${escapeHTML(c.nome)}</span>
                                        <span><strong>${c.votos}</strong> votos</span>
                                    </div>
                                `).join('')}
                            </div>
                        ` : ''}
                    </div>
                `;
            });
            
            container.innerHTML = html;
        }
    } catch (error) {
        console.error('Erro:', error);
        container.innerHTML = '<div class="text-center py-5 text-danger">Erro ao carregar resultados</div>';
    }
}
