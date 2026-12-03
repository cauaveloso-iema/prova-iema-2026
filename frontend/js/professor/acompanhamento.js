// frontend/js/professor/acompanhamento.js (extraído de index.js)

// ============================================================================
// MÓDULO DE ACOMPANHAMENTO DE ALUNOS - VERSÃO FINAL CORRIGIDA
// ============================================================================

window.acompanhamentoInterval = null;

window.acompanhamentoUltimaConsulta = null;

window.acompanhamentoAtendimentosConhecidos = new Set();

window.acompanhamentoPrimeiraExecucao = true;

function iniciarAcompanhamento() {
    console.log('👥 Iniciando módulo de acompanhamento...');
    
    carregarAcompanhamento();
    
    if (window.acompanhamentoInterval) {
        clearInterval(window.acompanhamentoInterval);
    }
    
    window.acompanhamentoInterval = setInterval(() => {
        const abaAtiva = document.getElementById('acompanhamento')?.classList.contains('active');
        if (abaAtiva) {
            carregarAcompanhamento();
        }
        verificarNovosAtendimentos();
    }, 30000);
    
    console.log('✅ Acompanhamento iniciado (polling 30s)');
}

async function carregarAcompanhamento() {
    try {
        const token = localStorage.getItem('auth_token');
        if (!token) {
            console.warn('⚠️ Sem token de autenticação');
            return;
        }
        
        const params = new URLSearchParams();
        const turma = document.getElementById('acompanhamentoFiltroTurma')?.value;
        const setor = document.getElementById('acompanhamentoFiltroSetor')?.value;
        const busca = document.getElementById('acompanhamentoFiltroBusca')?.value;
        
        if (turma) params.append('turmaId', turma);
        if (setor && setor !== 'todos') params.append('setor', setor);
        if (busca) params.append('busca', busca);
        
        const response = await fetch(`/api/acompanhamento/ativos?${params}`, {
            headers: { 'Authorization': `Bearer ${token}` }
        });
        
        const data = await response.json();
        
        if (!data.success) {
            throw new Error(data.error || 'Erro ao carregar');
        }
        
        window.acompanhamentoUltimaConsulta = data.timestamp;
        renderizarAcompanhamento(data);
        atualizarStatusAcompanhamento('online', `${data.total} aluno(s) em atendimento`);
        
        if (typeof popularFiltroTurmasAcompanhamento === 'function') {
            popularFiltroTurmasAcompanhamento(data.turmas);
        }
        
    } catch (error) {
        console.error('❌ Erro no acompanhamento:', error);
        atualizarStatusAcompanhamento('erro', 'Erro ao carregar');
        
        const lista = document.getElementById('acompanhamentoLista');
        if (lista) {
            lista.innerHTML = `
                <div class="acompanhamento-empty acompanhamento-empty-erro">
                    <i class="fas fa-exclamation-triangle"></i>
                    <p>Erro ao carregar. Tentando novamente...</p>
                </div>
            `;
        }
    }
}

function renderizarAcompanhamento(data) {
    const lista = document.getElementById('acompanhamentoLista');
    const totalEl = document.getElementById('acompanhamentoTotal');
    const setorEl = document.getElementById('acompanhamentoPorSetor');
    
    if (totalEl) totalEl.textContent = data.total || 0;
    if (setorEl) setorEl.textContent = Object.keys(data.estatisticas?.porSetor || {}).length;
    
    atualizarBadgeAcompanhamento(data.total || 0);
    
    if (!lista) return;
    
    if (data.total === 0) {
        lista.innerHTML = `
            <div class="acompanhamento-empty">
                <i class="fas fa-check-circle" style="color: #10b981;"></i>
                <h3>Nenhum aluno em atendimento</h3>
                <p>Todos os seus alunos estão em sala de aula.</p>
            </div>
        `;
        return;
    }
    
    const atendimentos = data.atendimentos || [];
    
    const porSetor = {};
    atendimentos.forEach(a => {
        const setor = a.setor || 'outros';
        if (!porSetor[setor]) {
            porSetor[setor] = [];
        }
        porSetor[setor].push(a);
    });
    
    let html = '';
    
    const ordemSetores = ['enfermaria', 'psicologia', 'biblioteca', 'gestao_geral', 'supervisao', 'assistente_social'];
    
    ordemSetores.forEach(setorKey => {
        if (!porSetor[setorKey] || porSetor[setorKey].length === 0) return;
        
        const config = getSetorConfig(setorKey);
        const atendimentosSetor = porSetor[setorKey];
        
        if (Object.keys(porSetor).length > 1) {
            html += `
                <div class="acompanhamento-grupo-header" style="
                    display: flex;
                    align-items: center;
                    gap: 10px;
                    padding: 12px 15px;
                    margin: 20px 0 10px;
                    background: ${config.corBg};
                    border-radius: 12px;
                    border-left: 4px solid ${config.cor};
                ">
                    <span style="font-size: 1.3rem;">${config.icone}</span>
                    <strong style="color: ${config.cor};">${config.label}</strong>
                    <span style="
                        background: ${config.cor};
                        color: white;
                        padding: 2px 10px;
                        border-radius: 20px;
                        font-size: 0.75rem;
                        font-weight: 600;
                    ">${atendimentosSetor.length}</span>
                </div>
            `;
        }
        
        atendimentosSetor.forEach(a => {
            const tempoClass = a.tempoMinutos > 60 ? 'acompanhamento-tempo-mostrarAlertaGerala' : '';
            const nomeSeguro = escapeHtmlAcompanhamento(a.alunoNome || 'Aluno');
            const turmaSegura = escapeHtmlAcompanhamento(a.turmaPrincipal || 'Sem turma');
            
            const setorConfig = getSetorConfig(a.setor);
            const setorCor = a.setorCor || setorConfig.cor;
            const setorIcone = a.setorIcone || setorConfig.icone;
            const setorLabel = a.setorLabel || setorConfig.label;
            
            let infoExtra = '';
            if (a.setor === 'biblioteca') {
                const motivo = a.motivoLabel || a.motivo || 'Consulta';
                const atividades = a.atividades && a.atividades.length > 0 
                    ? a.atividades.slice(0, 2).join(', ') 
                    : '';
                
                infoExtra = `
                    <div class="acompanhamento-card-extra" style="
                        display: flex;
                        align-items: center;
                        gap: 8px;
                        margin-top: 8px;
                        padding: 8px 12px;
                        background: ${setorConfig.corBg};
                        border-radius: 8px;
                        font-size: 0.8rem;
                        color: ${setorCor};
                    ">
                        <i class="fas fa-book-open"></i>
                        <span><strong>Motivo:</strong> ${escapeHtmlAcompanhamento(motivo)}</span>
                        ${atividades ? `
                            <span style="margin-left: auto; opacity: 0.8;">
                                <i class="fas fa-tasks"></i> ${escapeHtmlAcompanhamento(atividades)}
                            </span>
                        ` : ''}
                    </div>
                `;
            }
            
            html += `
                <div class="acompanhamento-card" data-atendimento-id="${a.atendimentoId}" style="
                    border-left: 4px solid ${setorCor};
                ">
                    <div class="acompanhamento-card-avatar" style="background: ${setorCor};">
                        ${(a.alunoNome || 'A').charAt(0).toUpperCase()}
                    </div>
                    
                    <div class="acompanhamento-card-content">
                        <div class="acompanhamento-card-header">
                            <div>
                                <h4 class="acompanhamento-card-nome">${nomeSeguro}</h4>
                                <div class="acompanhamento-card-turma">
                                    <i class="fas fa-users"></i> ${turmaSegura}
                                    ${a.alunoMatricula ? `• ${escapeHtmlAcompanhamento(a.alunoMatricula)}` : ''}
                                </div>
                            </div>
                            
                            <div class="acompanhamento-card-setor" style="
                                background: ${setorCor}20; 
                                color: ${setorCor}; 
                                border: 1px solid ${setorCor}40;
                            ">
                                <span>${setorIcone}</span>
                                <span>${escapeHtmlAcompanhamento(setorLabel)}</span>
                            </div>
                        </div>
                        
                        <div class="acompanhamento-card-info">
                            <div class="acompanhamento-card-tempo ${tempoClass}">
                                <i class="fas fa-clock"></i>
                                <span>Há ${a.tempoFormatado || a.tempoMinutos + ' min'}</span>
                            </div>
                            
                            ${infoExtra}
                        </div>
                    </div>
                </div>
            `;
        });
    });
    
    Object.keys(porSetor).forEach(setorKey => {
        if (ordemSetores.includes(setorKey)) return;
        
        const config = getSetorConfig(setorKey);
        porSetor[setorKey].forEach(a => {
            const nomeSeguro = escapeHtmlAcompanhamento(a.alunoNome || 'Aluno');
            const turmaSegura = escapeHtmlAcompanhamento(a.turmaPrincipal || 'Sem turma');
            
            html += `
                <div class="acompanhamento-card" data-atendimento-id="${a.atendimentoId}">
                    <div class="acompanhamento-card-avatar" style="background: ${config.cor};">
                        ${(a.alunoNome || 'A').charAt(0).toUpperCase()}
                    </div>
                    
                    <div class="acompanhamento-card-content">
                        <div class="acompanhamento-card-header">
                            <div>
                                <h4 class="acompanhamento-card-nome">${nomeSeguro}</h4>
                                <div class="acompanhamento-card-turma">
                                    <i class="fas fa-users"></i> ${turmaSegura}
                                </div>
                            </div>
                            
                            <div class="acompanhamento-card-setor" style="
                                background: ${config.cor}20; 
                                color: ${config.cor}; 
                                border: 1px solid ${config.cor}40;
                            ">
                                <span>${config.icone}</span>
                                <span>${config.label}</span>
                            </div>
                        </div>
                        
                        <div class="acompanhamento-card-info">
                            <div class="acompanhamento-card-tempo">
                                <i class="fas fa-clock"></i>
                                <span>Há ${a.tempoFormatado || a.tempoMinutos + ' min'}</span>
                            </div>
                        </div>
                    </div>
                </div>
            `;
        });
    });
    
    lista.innerHTML = html;
}

async function verificarNovosAtendimentos() {
    try {
        const token = localStorage.getItem('auth_token');
        if (!token) return;
        
        const params = new URLSearchParams();
        if (window.acompanhamentoUltimaConsulta) {
            params.append('desde', window.acompanhamentoUltimaConsulta);
        }
        
        const response = await fetch(`/api/acompanhamento/notificacoes?${params}`, {
            headers: { 'Authorization': `Bearer ${token}` }
        });
        
        const data = await response.json();
        
        if (!data.success) return;
        
        (data.novos || []).forEach(novo => {
            if (window.acompanhamentoAtendimentosConhecidos.has(novo.atendimentoId)) {
                return;
            }
            
            window.acompanhamentoAtendimentosConhecidos.add(novo.atendimentoId);
            
            if (novo.setor === 'biblioteca') {
                novo.setorLabel = 'Biblioteca';
                novo.setorIcone = '📚';
                novo.setorCor = '#0ea5e9';
            }
            
            mostrarNotificacaoAcompanhamento(novo);
            enviarNotificacaoNavegador(novo);
        });
        
    } catch (error) {
        console.debug('Erro ao verificar novos atendimentos:', error.message);
    }
}

function mostrarNotificacaoAcompanhamento(novo) {
    const existente = document.querySelector(`[data-toast-atendimento="${novo.atendimentoId}"]`);
    if (existente) return;
    
    const toast = document.createElement('div');
    toast.className = 'acompanhamento-toast';
    toast.setAttribute('data-toast-atendimento', novo.atendimentoId);
    toast.style.cssText = `
        position: fixed;
        bottom: 20px;
        right: 20px;
        background: white;
        border-radius: 16px;
        padding: 16px 20px;
        box-shadow: 0 10px 30px rgba(0,0,0,0.15);
        display: flex;
        align-items: center;
        gap: 15px;
        z-index: 10000;
        max-width: 400px;
        border-left: 4px solid ${novo.setorCor};
        animation: slideInRight 0.4s cubic-bezier(0.4, 0, 0.2, 1);
        cursor: pointer;
    `;
    
    toast.innerHTML = `
        <div style="
            width: 44px;
            height: 44px;
            border-radius: 50%;
            background: ${novo.setorCor};
            display: flex;
            align-items: center;
            justify-content: center;
            font-size: 22px;
            flex-shrink: 0;
            color: white;
        ">
            ${novo.setorIcone}
        </div>
        <div style="flex: 1; min-width: 0;">
            <div style="font-size: 12px; color: ${novo.setorCor}; font-weight: 600; margin-bottom: 4px;">
                🚨 NOVO ATENDIMENTO • ${escapeHtmlAcompanhamento(novo.setorLabel)}
            </div>
            <div style="font-weight: 600; color: #1f2937; margin-bottom: 4px; font-size: 14px;">
                ${escapeHtmlAcompanhamento(novo.alunoNome)}
            </div>
            <div style="font-size: 12px; color: #6b7280;">
                <i class="fas fa-users"></i> ${escapeHtmlAcompanhamento(novo.turmaPrincipal || 'Sem turma')}
            </div>
        </div>
        <button style="
            background: none;
            border: none;
            font-size: 20px;
            color: #9ca3af;
            cursor: pointer;
            padding: 0 5px;
            flex-shrink: 0;
        " onclick="event.stopPropagation(); this.parentElement.remove();">
            &times;
        </button>
    `;
    
    toast.onclick = () => {
        mostrarTab('acompanhamento');
        toast.remove();
    };
    
    document.body.appendChild(toast);
    
    setTimeout(() => {
        if (toast.parentNode) {
            toast.style.animation = 'slideOutRight 0.4s ease';
            setTimeout(() => toast.remove(), 400);
        }
    }, 10000);
    
    if (!document.getElementById('acompanhamentoAnimacoes')) {
        const style = document.createElement('style');
        style.id = 'acompanhamentoAnimacoes';
        style.textContent = `
            @keyframes slideInRight {
                from { transform: translateX(100%); opacity: 0; }
                to { transform: translateX(0); opacity: 1; }
            }
            @keyframes slideOutRight {
                from { transform: translateX(0); opacity: 1; }
                to { transform: translateX(100%); opacity: 0; }
            }
        `;
        document.head.appendChild(style);
    }
}

function enviarNotificacaoNavegador(novo) {
    if (!('Notification' in window)) return;
    if (Notification.permission !== 'granted') return;
    
    try {
        const titulo = `${novo.setorIcone} Novo atendimento - ${novo.setorLabel}`;
        const corpo = `${novo.alunoNome} (${novo.turmaPrincipal || 'Sem turma'})`;
        
        const notif = new Notification(titulo, {
            body: corpo,
            icon: '/icons/favicon.ico',
            badge: '/icons/favicon.ico',
            tag: `acompanhamento-${novo.atendimentoId}`,
            requireInteraction: false,
            silent: false,
            vibrate: [200, 100, 200]
        });
        
        notif.onclick = () => {
            window.focus();
            mostrarTab('acompanhamento');
            notif.close();
        };
        
        setTimeout(() => {
            try { notif.close(); } catch(e) {}
        }, 8000);
        
    } catch (e) {
        console.warn('Erro ao enviar notificação do navegador:', e);
    }
}

function atualizarBadgeAcompanhamento(total) {
    const badge = document.getElementById('badgeAcompanhamento');
    if (badge) {
        if (total > 0) {
            badge.textContent = total > 99 ? '99+' : total;
            badge.style.display = 'inline-flex';
        } else {
            badge.style.display = 'none';
        }
    }
    
    const badgeTopo = document.getElementById('badgeAcompanhamentoTopo');
    if (badgeTopo) {
        if (total > 0) {
            badgeTopo.textContent = total > 99 ? '99+' : total;
            badgeTopo.style.display = 'inline-flex';
            badgeTopo.style.animation = 'pulse-notification 2s infinite';
        } else {
            badgeTopo.style.display = 'none';
            badgeTopo.style.animation = 'none';
        }
    }
}

function atualizarStatusAcompanhamento(status, texto) {
    const el = document.getElementById('acompanhamentoStatusTexto');
    const dot = document.querySelector('.acompanhamento-status .status-dot');
    
    if (!el) return;
    el.textContent = texto;
    
    if (dot) {
        if (status === 'online') {
            dot.style.background = '#10b981';
            dot.style.animation = 'pulse-dot 2s infinite';
        } else if (status === 'erro') {
            dot.style.background = '#ef4444';
            dot.style.animation = 'none';
        }
    }
}

function aplicarFiltrosAcompanhamento() {
    carregarAcompanhamento();
}

async function popularFiltroTurmasAcompanhamento(turmasDaAPI) {
    const select = document.getElementById('acompanhamentoFiltroTurma');
    if (!select) {
        console.warn('⚠️ Select #acompanhamentoFiltroTurma não encontrado');
        return;
    }
    
    console.log('📚 Populando filtro de turmas do acompanhamento...');
    
    const valorAtual = select.value;
    
    let listaTurmas = [];
    
    if (turmasDaAPI && Array.isArray(turmasDaAPI) && turmasDaAPI.length > 0) {
        listaTurmas = turmasDaAPI.map(t => {
            if (typeof t === 'string') {
                return { id: t, nome: t };
            }
            return {
                id: t.id || t._id || t.nome,
                nome: t.nome || t
            };
        });
        console.log(`   ✅ ${listaTurmas.length} turmas da API de acompanhamento`);
    }
    
    if (listaTurmas.length === 0) {
        try {
            const token = localStorage.getItem('auth_token');
            const response = await fetch('/api/turmas', {
                headers: { 'Authorization': `Bearer ${token}` }
            });
            
            if (response.ok) {
                const data = await response.json();
                if (data.success && Array.isArray(data.turmas)) {
                    listaTurmas = data.turmas.map(t => ({
                        id: t.id || t._id,
                        nome: t.nome
                    }));
                    console.log(`   ✅ ${listaTurmas.length} turmas da API /api/turmas`);
                }
            }
        } catch (error) {
            console.warn('⚠️ Erro ao buscar turmas:', error.message);
        }
    }
    
    if (listaTurmas.length === 0) {
        console.warn('⚠️ Nenhuma turma disponível para o filtro');
        select.innerHTML = '<option value="">🏫 Todas as turmas</option>';
        return;
    }
    
    listaTurmas.sort((a, b) => (a.nome || '').localeCompare(b.nome || ''));
    
    let html = '<option value="">🏫 Todas as turmas</option>';
    
    listaTurmas.forEach(t => {
        const nome = typeof escapeHtmlAcompanhamento === 'function' 
            ? escapeHtmlAcompanhamento(t.nome || 'Turma sem nome')
            : (t.nome || 'Turma sem nome');
        
        html += `<option value="${t.id}">${nome}</option>`;
    });
    
    select.innerHTML = html;
    
    if (valorAtual) {
        const existe = Array.from(select.options).some(opt => opt.value === valorAtual);
        if (existe) select.value = valorAtual;
    }
    
    console.log(`✅ Filtro populado com ${listaTurmas.length} turmas`);
}

function escapeHtmlAcompanhamento(str) {
    if (typeof str !== 'string') return '';
    return str
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

window.iniciarAcompanhamento = iniciarAcompanhamento;

window.carregarAcompanhamento = carregarAcompanhamento;

window.renderizarAcompanhamento = renderizarAcompanhamento;

window.verificarNovosAtendimentos = verificarNovosAtendimentos;

window.mostrarNotificacaoAcompanhamento = mostrarNotificacaoAcompanhamento;

window.enviarNotificacaoNavegador = enviarNotificacaoNavegador;

window.atualizarBadgeAcompanhamento = atualizarBadgeAcompanhamento;

window.atualizarStatusAcompanhamento = atualizarStatusAcompanhamento;

window.aplicarFiltrosAcompanhamento = aplicarFiltrosAcompanhamento;

window.popularFiltroTurmasAcompanhamento = popularFiltroTurmasAcompanhamento;

window.escapeHtmlAcompanhamento = escapeHtmlAcompanhamento;

console.log('✅ Funções de acompanhamento expostas globalmente');

(function gerenciarBotaoAcompanhamento() {
    const isMobile = () => window.innerWidth < 768;
    
    function gerenciar() {
        const btnHeader = document.getElementById('btnAcompanhamentoTopo');
        const menuContainer = document.querySelector('.professor-mobile-menu-items');
        
        if (!btnHeader) {
            console.warn('⚠️ Botão #btnAcompanhamentoTopo não encontrado no header');
            return;
        }
        
        const mobile = isMobile();
        
        if (mobile && menuContainer) {
            const jaExisteNoMenu = menuContainer.querySelector('.mobile-menu-item[data-original="acompanhamento"]');
            
            if (!jaExisteNoMenu) {
                const menuItem = document.createElement('a');
                menuItem.href = '#';
                menuItem.className = 'mobile-menu-item';
                menuItem.setAttribute('data-original', 'acompanhamento');
                menuItem.innerHTML = `
                    <i class="fas fa-user-clock"></i>
                    <span>Acompanhamento</span>
                `;
                menuItem.onclick = function(e) {
                    e.preventDefault();
                    mostrarTab('acompanhamento');
                    if (typeof fecharMenuMobile === 'function') fecharMenuMobile();
                };
                
                const logoutBtn = menuContainer.querySelector('.mobile-logout-btn, .logout-item');
                if (logoutBtn) {
                    menuContainer.insertBefore(menuItem, logoutBtn);
                } else {
                    menuContainer.appendChild(menuItem);
                }
                
                console.log('📱 Botão Acompanhamento adicionado ao menu mobile');
            }
            
            btnHeader.style.display = 'none';
            
        } else {
            btnHeader.style.display = 'inline-flex';
            
            const itemNoMenu = menuContainer?.querySelector('.mobile-menu-item[data-original="acompanhamento"]');
            if (itemNoMenu) {
                itemNoMenu.remove();
            }
        }
    }
    
    const tentar = () => {
        if (document.querySelector('.professor-mobile-menu-items') || document.getElementById('btnAcompanhamentoTopo')) {
            gerenciar();
        } else {
            setTimeout(tentar, 300);
        }
    };
    
    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', tentar);
    } else {
        tentar();
    }
    
    let resizeTimeout;
    window.addEventListener('resize', () => {
        clearTimeout(resizeTimeout);
        resizeTimeout = setTimeout(gerenciar, 200);
    });
    
    window.gerenciarBotaoAcompanhamento = gerenciar;
})();

(function inicializarAcompanhamentoSeguro() {
    const iniciar = () => {
        console.log('🚀 Inicializando acompanhamento...');
        setTimeout(() => {
            iniciarAcompanhamento();
        }, 1000);
    };
    
    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', iniciar);
    } else {
        iniciar();
    }
})();

(function wrapperMostrarTab() {
    const tentarWrapper = () => {
        if (typeof window.mostrarTab === 'function' && !window.mostrarTab._wrapped) {
            const originalMostrarTab = window.mostrarTab;
            
            window.mostrarTab = function(tabId) {
                originalMostrarTab.apply(this, arguments);
                
                if (tabId === 'acompanhamento') {
                    console.log('📊 Aba acompanhamento ativada - carregando dados...');
                    setTimeout(async () => {
                        if (typeof popularFiltroTurmasAcompanhamento === 'function') {
                            await popularFiltroTurmasAcompanhamento();
                        }
                        
                        if (typeof carregarAcompanhamento === 'function') {
                            carregarAcompanhamento();
                        }
                        
                        if (!window.acompanhamentoInterval && typeof iniciarAcompanhamento === 'function') {
                            iniciarAcompanhamento();
                        }
                    }, 100);
                }
            };
            
            window.mostrarTab._wrapped = true;
            console.log('✅ mostrarTab envolvida para carregar acompanhamento automaticamente');
            
        } else if (!window.mostrarTab) {
            setTimeout(tentarWrapper, 200);
        }
    };
    
    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', tentarWrapper);
    } else {
        tentarWrapper();
    }
})();

window.addEventListener('beforeunload', function() {
    if (window.acompanhamentoInterval) {
        clearInterval(window.acompanhamentoInterval);
        console.log('🛑 Polling de acompanhamento interrompido');
    }
});

const SETORES_CONFIG = {
    'enfermaria': { label: 'Enfermaria', icone: '🏥', cor: '#10b981', corBg: '#d1fae5' },
    'psicologia': { label: 'Psicologia', icone: '🧠', cor: '#14b8a6', corBg: '#ccfbf1' },
    'assistente_social': { label: 'Assistente Social', icone: '🤝', cor: '#7c3aed', corBg: '#ede9fe' },
    'supervisao': { label: 'Supervisão', icone: '🛡️', cor: '#1e3a8a', corBg: '#dbeafe' },
    'biblioteca': { label: 'Biblioteca', icone: '📚', cor: '#0ea5e9', corBg: '#e0f2fe' }
};

function getSetorConfig(setor) {
    return SETORES_CONFIG[setor] || {
        label: setor || 'Setor',
        icone: '📍',
        cor: '#6b7280',
        corBg: '#f3f4f6'
    };
}
