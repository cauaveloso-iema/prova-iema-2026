// frontend/js/aluno/provas-carregar.js (extraído de aluno.js)

// ============ CARREGAR PROVAS PENDENTES DO ALUNO ============
async function carregarProvasPendentes() {
    try {
        const token = localStorage.getItem('auth_token');
        const userData = JSON.parse(localStorage.getItem('user_data') || '{}');
        
        const precisaAcessibilidade = userData.precisaAcessibilidade || false;
        const condicao = userData.condicaoAcessibilidade || '';
        
        console.log(`🎯 Aluno - Carregando provas...`);
        console.log(`   └─ Precisa de acessibilidade: ${precisaAcessibilidade ? 'SIM' : 'NÃO'}`);
        console.log(`   └─ Condição: ${condicao || 'Não especificada'}`);
        
        const response = await fetch(`${API_BASE_URL}/aluno/provas/pendentes`, {
            headers: {
                'Authorization': `Bearer ${token}`
            }
        });
        
        const data = await response.json();
        
        if (data.success) {
            let todasProvas = data.provas || [];
            
            let provasFiltradas = [];
            
            if (precisaAcessibilidade) {
                provasFiltradas = todasProvas.filter(prova => {
                    const isAdaptada = prova.adaptada === true || 
                                    prova.tipoProva === 'adaptada' || 
                                    prova.adaptada === 'true' ||
                                    prova.tipoProva?.toLowerCase() === 'adaptada';
                    
                    if (isAdaptada) {
                        console.log(`✅ Prova adaptada encontrada: ${prova.titulo} (ID: ${prova.id})`);
                        return true;
                    }
                    return false;
                });
                
                console.log(`🎯 Aluno com acessibilidade: ${provasFiltradas.length} prova(s) adaptada(s) disponível(is)`);
                console.log(`🚫 Provas normais OCULTADAS: ${todasProvas.length - provasFiltradas.length}`);
                
            } else {
                provasFiltradas = todasProvas.filter(prova => {
                    const isAdaptada = prova.adaptada === true || 
                                    prova.tipoProva === 'adaptada' ||
                                    prova.adaptada === 'true' ||
                                    prova.tipoProva?.toLowerCase() === 'adaptada';
                    
                    return !isAdaptada;
                });
                
                console.log(`📚 Aluno sem acessibilidade: ${provasFiltradas.length} prova(s) normal(is) disponível(is)`);
                console.log(`🚫 Provas adaptadas OCULTADAS: ${todasProvas.length - provasFiltradas.length}`);
            }
            
            if (precisaAcessibilidade && provasFiltradas.length === 0) {
                console.log('⚠️ Aluno com acessibilidade - Nenhuma prova adaptada disponível');
                
                const container = document.getElementById('provasPendentes');
                if (container) {
                    container.innerHTML = `
                        <div class="empty-state" style="
                            background: linear-gradient(135deg, #f0f9ff, #e0f2fe);
                            border-radius: 16px;
                            padding: 40px 20px;
                            text-align: center;
                            border: 2px solid #2563eb;
                        ">
                            <div style="
                                width: 80px;
                                height: 80px;
                                background: #2563eb;
                                border-radius: 50%;
                                display: flex;
                                align-items: center;
                                justify-content: center;
                                margin: 0 auto 20px;
                                box-shadow: 0 10px 25px rgba(37, 99, 235, 0.3);
                            ">
                                <i class="fas fa-universal-access" style="font-size: 40px; color: white;"></i>
                            </div>
                            <h3 style="color: #1e40af; font-size: 1.5rem; margin-bottom: 10px;">
                                Nenhuma Prova Adaptada
                            </h3>
                            <p style="color: #3b82f6; font-size: 1rem; max-width: 400px; margin: 0 auto;">
                                No momento não há provas adaptadas disponíveis para você.
                                Aguarde até que seu professor crie uma prova no formato acessível.
                            </p>
                            <div style="
                                margin-top: 25px;
                                padding: 15px;
                                background: rgba(37, 99, 235, 0.1);
                                border-radius: 12px;
                                display: inline-block;
                            ">
                                <span style="display: flex; align-items: center; gap: 10px; color: #1e40af;">
                                    <i class="fas fa-info-circle"></i>
                                    Modo Acessibilidade Ativado
                                </span>
                            </div>
                        </div>
                    `;
                }
                
                provasPendentes = [];
                
            } else {
                provasFiltradas.sort((a, b) => {
                    const dataA = a.dataLimite ? new Date(a.dataLimite) : new Date(9999, 11, 31);
                    const dataB = b.dataLimite ? new Date(b.dataLimite) : new Date(9999, 11, 31);
                    return dataA - dataB;
                });
                
                provasPendentes = provasFiltradas;
                atualizarListaProvas('provasPendentes', provasPendentes, 'pendente', precisaAcessibilidade);
            }
            
            await carregarProvasConcluidas();
            
        } else {
            throw new Error(data.error || 'Erro ao carregar provas pendentes');
        }
    } catch (error) {
        console.error('❌ Erro ao carregar provas pendentes:', error);
        const container = document.getElementById('provasPendentes');
        if (container) {
            container.innerHTML = `
                <div class="empty-state">
                    <i class="fas fa-exclamation-triangle" style="font-size: 3rem; color: #ef4444; margin-bottom: 15px;"></i>
                    <h3>Erro ao carregar provas</h3>
                    <p>${error.message || 'Tente recarregar a página'}</p>
                    <button onclick="carregarProvasPendentes()" style="
                        margin-top: 15px;
                        padding: 10px 20px;
                        background: #4f46e5;
                        color: white;
                        border: none;
                        border-radius: 6px;
                        cursor: pointer;
                    ">
                        <i class="fas fa-redo"></i> Tentar novamente
                    </button>
                </div>
            `;
        }
    }
}

// ============ CARREGAR PROVAS CONCLUÍDAS ============
async function carregarProvasConcluidas() {
    try {
        const token = localStorage.getItem('auth_token');
        
        console.log('%c🎯 CARREGANDO PROVAS CONCLUÍDAS', 'font-weight:bold; color:blue;');
        
        const response = await fetch(`${API_BASE_URL}/aluno/provas`, {
            headers: { 'Authorization': `Bearer ${token}` }
        });
        
        const data = await response.json();
        
        if (data.success) {
            const provas = data.provas || [];
            
            console.log(`📊 Total de provas: ${provas.length}`);
            
            window.provasConcluidas = provas;
            localStorage.setItem('backupProvasConcluidas', JSON.stringify(provas));
            
            await configurarFiltrosProvasBanco();
            aplicarFiltroEStatus(provas);
        }
    } catch (error) {
        console.error('❌ Erro ao carregar provas concluídas:', error);
        document.getElementById('provasConcluidas').innerHTML = `
            <div class="empty-state">
                <i class="fas fa-exclamation-triangle"></i>
                <h3>Erro ao carregar provas</h3>
                <p>Tente recarregar a página</p>
            </div>
        `;
    }
}

// ========== PROVAS PENDENTES - VERSÃO ESTÁVEL ==========
async function carregarProvasPendentes() {
    try {
        const token = localStorage.getItem('auth_token');
        const userData = JSON.parse(localStorage.getItem('user_data') || '{}');
        
        const precisaAcessibilidade = userData.precisaAcessibilidade || false;
        const turmaAluno = userData.turma || '';
        
        if (!turmaAluno) {
            console.error('❌ Turma do aluno não encontrada!');
            return;
        }
        
        console.log(`🎯 Carregando provas pendentes para turma ${turmaAluno}`);
        
        const response = await fetch(`${API_BASE_URL}/aluno/provas/pendentes`, {
            headers: { 'Authorization': `Bearer ${token}` }
        });
        
        const data = await response.json();
        
        if (data.success) {
            const provasDaTurma = (data.provas || []).filter(prova => {
                const turmaProva = prova.turma?.codigo || prova.turma?.nome || prova.turmaId || '';
                return turmaProva === turmaAluno || 
                    turmaProva.includes(turmaAluno) ||
                    prova.turmaId?.includes(turmaAluno);
            });
            
            let provasFiltradas = provasDaTurma;
            
            if (precisaAcessibilidade) {
                provasFiltradas = provasDaTurma.filter(prova => 
                    prova.adaptada === true || 
                    prova.tipoProva === 'adaptada'
                );
            } else {
                provasFiltradas = provasDaTurma.filter(prova => 
                    !(prova.adaptada === true || prova.tipoProva === 'adaptada')
                );
            }
            
            provasPendentes = provasFiltradas;
            atualizarListaProvas('provasPendentes', provasPendentes, 'pendente', precisaAcessibilidade);
            
            await carregarProvasConcluidas();
        }
    } catch (error) {
        console.error('❌ Erro ao carregar provas pendentes:', error);
    }
}

// ADICIONE esta função para verificar o status de correção automaticamente
async function verificarStatusProva(provaId) {
    try {
        const token = localStorage.getItem('auth_token');
        const response = await fetch(`${API_BASE_URL}/aluno/provas/${provaId}/status-correcao`, {
            headers: { 'Authorization': `Bearer ${token}` }
        });
        
        const data = await response.json();
        
        if (data.success) {
            if (data.notaLiberada) {
                carregarProvasConcluidas();
            }
        }
    } catch (error) {
        console.error('Erro ao verificar status da correção:', error);
    }
}

// Nova função para carregar provas aguardando correção
async function carregarProvasAguardandoCorrecao() {
    try {
        const token = localStorage.getItem('auth_token');
        const response = await fetch(`${API_BASE_URL}/aluno/provas`, {
            headers: {
                'Authorization': `Bearer ${token}`
            }
        });
        
        const data = await response.json();
        
        if (data.success) {
            const provasAguardando = (data.provas || []).filter(prova => {
                return prova.status === 'concluida' && 
                    (prova.nota === null || prova.nota === undefined) &&
                    prova.statusCorrecao !== 'corrigida';
            });
            
            if (provasAguardando.length > 0) {
                const container = document.getElementById('provasConcluidas');
                if (container) {
                    container.insertAdjacentHTML('beforeend', `
                        <div style="margin-top: 30px; padding-top: 20px; border-top: 2px solid #e5e7eb;">
                            <h3 style="color: #6b7280; margin-bottom: 15px;">
                                <i class="fas fa-clock"></i> Aguardando Correção
                            </h3>
                            ${provasAguardando.map(prova => `
                                <div class="prova-card concluida" style="opacity: 0.7;">
                                    <div class="prova-header">
                                        <h4 class="prova-titulo">${prova.titulo || 'Prova sem título'}</h4>
                                        <span class="prova-status status-pendente">
                                            AGUARDANDO
                                        </span>
                                    </div>
                                    <div class="prova-info">
                                        <div class="prova-info-item">
                                            <i class="fas fa-book"></i>
                                            <span>${prova.conteudo || 'Conteúdo não especificado'}</span>
                                        </div>
                                        <div class="prova-info-item">
                                            <i class="fas fa-graduation-cap"></i>
                                            <span>${prova.turma?.nome || prova.turma?.disciplina || 'Turma não especificada'}</span>
                                        </div>
                                        <div class="prova-info-item">
                                            <i class="fas fa-question-circle"></i>
                                            <span>${prova.quantidadeQuestoes || '?'} questões</span>
                                        </div>
                                    </div>
                                    <div class="prova-actions">
                                        <button class="btn-iniciar-prova" style="background: #6b7280;" disabled>
                                            <i class="fas fa-hourglass-half"></i> Aguardando Correção
                                        </button>
                                    </div>
                                </div>
                            `).join('')}
                        </div>
                    `);
                }
            }
        }
    } catch (error) {
        console.error('Erro ao carregar provas aguardando correção:', error);
    }
}

// ============================================================================
// PATCH PARA CARREGAR HORÁRIOS EM BACKGROUND
// ============================================================================
(function() {
    console.log('🔄 Iniciando patch para carregar horários...');
    
    const originalCarregarProvasPendentes = window.carregarProvasPendentes;
    
    window.carregarProvasPendentes = async function() {
        console.log('📥 Carregando provas pendentes com patch de horários...');
        
        await originalCarregarProvasPendentes.apply(this, arguments);
        
        if (provasPendentes && provasPendentes.length > 0) {
            console.log(`🔍 Buscando horários para ${provasPendentes.length} provas...`);
            
            setTimeout(async () => {
                const token = localStorage.getItem('auth_token');
                if (!token) return;
                
                for (const prova of provasPendentes) {
                    if (!prova.horarioInicio && prova._id) {
                        try {
                            const response = await fetch(`${API_BASE_URL}/provas/${prova._id}`, {
                                headers: {
                                    'Authorization': `Bearer ${token}`,
                                    'Content-Type': 'application/json'
                                }
                            });
                            
                            if (response.ok) {
                                const data = await response.json();
                                if (data.success && data.prova && data.prova.horarioInicio) {
                                    prova.horarioInicio = data.prova.horarioInicio;
                                    prova.horarioTermino = data.prova.horarioTermino;
                                    prova.duracaoMinutos = data.prova.duracaoMinutos;
                                    prova.duracaoFormatada = data.prova.duracaoFormatada;
                                    
                                    console.log(`✅ Horários carregados para: ${prova.titulo.substring(0, 30)}...`);
                                }
                            }
                        } catch (error) {
                        }
                    }
                }
                
                if (document.getElementById('provasPendentes') && document.getElementById('provasPendentes').innerHTML.includes('prova-card')) {
                    console.log('🔄 Atualizando interface com horários...');
                    atualizarListaProvas('provasPendentes', provasPendentes, 'pendente');
                }
            }, 1500);
        }
    };
    
    console.log('✅ Patch para horários aplicado com sucesso!');
})();
