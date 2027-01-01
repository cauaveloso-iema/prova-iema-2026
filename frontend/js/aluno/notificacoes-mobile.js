// frontend/js/aluno/notificacoes-mobile.js (extraído de aluno.js)

function abrirNotificacoesMobile() {
    const bottomSheet = document.getElementById('bottomSheet');
    const sheetOverlay = document.getElementById('sheetOverlay');
    if (bottomSheet) bottomSheet.classList.remove('open');
    if (sheetOverlay) sheetOverlay.classList.remove('active');
    
    const modal = document.getElementById('modalNotificacoesMobile');
    if (modal) {
        modal.style.display = 'flex';
        modal.classList.add('show');
    }
    
    carregarNotificacoesMobile();
}

function fecharModalNotificacoesMobile() {
    const modal = document.getElementById('modalNotificacoesMobile');
    if (modal) {
        modal.style.display = 'none';
        modal.classList.remove('show');
    }
}

async function carregarNotificacoesMobile() {
    try {
        const token = localStorage.getItem('auth_token');
        if (!token) return;
        
        const response = await fetch('/api/notificacoes?apenasNaoLidas=false&limite=30', {
            headers: { 'Authorization': `Bearer ${token}` }
        });
        
        const data = await response.json();
        
        if (data.success) {
            renderizarNotificacoesMobile(data.notificacoes);
            atualizarBadgesMobile(data.notificacoes);
        }
        
    } catch (error) {
        console.error('❌ Erro ao carregar notificações mobile:', error);
        const lista = document.getElementById('notificacoesListaMobile');
        if (lista) {
            lista.innerHTML = `
                <div style="text-align: center; padding: 40px; color: #ef4444;">
                    <i class="fas fa-exclamation-triangle" style="font-size: 2rem; margin-bottom: 10px;"></i>
                    <p>Erro ao carregar notificações</p>
                    <button onclick="carregarNotificacoesMobile()" style="
                        margin-top: 15px;
                        padding: 10px 20px;
                        background: #4f46e5;
                        color: white;
                        border: none;
                        border-radius: 8px;
                        cursor: pointer;
                    ">
                        <i class="fas fa-redo"></i> Tentar novamente
                    </button>
                </div>
            `;
        }
    }
}

function renderizarNotificacoesMobile(notificacoes) {
    const lista = document.getElementById('notificacoesListaMobile');
    if (!lista) return;
    
    if (!notificacoes || notificacoes.length === 0) {
        lista.innerHTML = `
            <div style="text-align: center; padding: 50px 20px; color: #6c757d;">
                <i class="fas fa-bell-slash" style="font-size: 3rem; margin-bottom: 15px; opacity: 0.4;"></i>
                <p style="font-size: 1rem; margin: 0;">Nenhuma notificação</p>
                <p style="font-size: 0.85rem; margin-top: 5px; opacity: 0.7;">Você está em dia! 🎉</p>
            </div>
        `;
        return;
    }
    
    let html = '';
    notificacoes.forEach(notif => {
        const data = new Date(notif.createdAt);
        const agora = new Date();
        const diffMs = agora - data;
        const diffMin = Math.floor(diffMs / 60000);
        const diffHr = Math.floor(diffMs / 3600000);
        const diffDia = Math.floor(diffMs / 86400000);
        
        let tempoTexto;
        if (diffMin < 1) tempoTexto = 'agora mesmo';
        else if (diffMin < 60) tempoTexto = `há ${diffMin} min`;
        else if (diffHr < 24) tempoTexto = `há ${diffHr}h`;
        else tempoTexto = `há ${diffDia}d`;
        
        const classeNaoLida = notif.lida ? '' : 'nao-lida';
        const linkSeguro = (notif.link || '').replace(/'/g, "\\'");
        
        html += `
            <div class="notificacao-item-mobile ${classeNaoLida}" 
                 onclick="abrirNotificacaoMobile('${notif._id}', '${linkSeguro}')">
                <div style="
                    width: 42px;
                    height: 42px;
                    border-radius: 12px;
                    background: ${notif.cor || '#4f46e5'};
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    color: white;
                    font-size: 1.1rem;
                    flex-shrink: 0;
                ">
                    ${notif.icone || '📋'}
                </div>
                <div style="flex: 1; min-width: 0;">
                    <div style="
                        font-weight: 600;
                        margin-bottom: 4px;
                        font-size: 0.9rem;
                        color: ${!notif.lida ? '#1e40af' : '#1f2937'};
                    ">${String(notif.titulo).replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';')}</div>
                    <div style="
                        font-size: 0.8rem;
                        color: #6b7280;
                        margin-bottom: 6px;
                        line-height: 1.4;
                        display: -webkit-box;
                        -webkit-line-clamp: 2;
                        -webkit-box-orient: vertical;
                        overflow: hidden;
                    ">${String(notif.mensagem).replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';')}</div>
                    <div style="
                        font-size: 0.7rem;
                        color: #9ca3af;
                        display: flex;
                        align-items: center;
                        gap: 5px;
                    ">
                        <i class="far fa-clock"></i> ${tempoTexto}
                        ${!notif.lida ? '<span style="background: #3b82f6; color: white; padding: 1px 6px; border-radius: 10px; font-size: 0.6rem; margin-left: 5px;">NOVA</span>' : ''}
                    </div>
                </div>
                <div style="display: flex; align-items: center; color: #9ca3af; align-self: center;">
                    <i class="fas fa-chevron-right"></i>
                </div>
            </div>
        `;
    });
    
    lista.innerHTML = html;
}

function atualizarBadgesMobile(notificacoes) {
    const naoLidas = notificacoes ? notificacoes.filter(n => !n.lida).length : 0;
    
    const fabBadge = document.getElementById('fabNotificationBadge');
    if (fabBadge) {
        if (naoLidas > 0) {
            fabBadge.textContent = naoLidas > 99 ? '99+' : naoLidas;
            fabBadge.style.display = 'block';
        } else {
            fabBadge.style.display = 'none';
        }
    }
    
    const menuBadge = document.getElementById('menuNotificationBadge');
    if (menuBadge) {
        if (naoLidas > 0) {
            menuBadge.textContent = naoLidas > 99 ? '99+' : naoLidas;
            menuBadge.style.display = 'inline-block';
        } else {
            menuBadge.style.display = 'none';
        }
    }
    
    const modalBadge = document.getElementById('modalNotificacoesBadge');
    if (modalBadge) {
        if (naoLidas > 0) {
            modalBadge.textContent = `${naoLidas} nova${naoLidas > 1 ? 's' : ''}`;
            modalBadge.style.display = 'inline-block';
        } else {
            modalBadge.style.display = 'none';
        }
    }
}

async function abrirNotificacaoMobile(id, link) {
    try {
        const token = localStorage.getItem('auth_token');
        
        await fetch(`/api/notificacoes/${id}/lida`, {
            method: 'PUT',
            headers: { 'Authorization': `Bearer ${token}` }
        });
        
        fecharModalNotificacoesMobile();
        
        if (link && link !== '' && link !== '#') {
            window.location.href = link;
        } else {
            carregarNotificacoesMobile();
            if (typeof carregarNotificacoes === 'function') {
                carregarNotificacoes();
            }
        }
        
    } catch (error) {
        console.error('❌ Erro ao abrir notificação:', error);
    }
}

async function marcarTodasLidasMobile() {
    try {
        const token = localStorage.getItem('auth_token');
        
        const response = await fetch('/api/notificacoes/marcar-todas-lidas', {
            method: 'PUT',
            headers: { 'Authorization': `Bearer ${token}` }
        });
        
        const data = await response.json();
        
        if (data.success) {
            await carregarNotificacoesMobile();
            atualizarBadgesMobile([]);
            
            const desktopBadge = document.getElementById('notificacoesBadge');
            if (desktopBadge) desktopBadge.style.display = 'none';
            
            const desktopBtn = document.getElementById('notificacoesBtn');
            if (desktopBtn) desktopBtn.classList.remove('tem-notificacao');
            
            if (typeof mostrarMensagemAluno === 'function') {
                mostrarMensagemAluno('✅ Todas as notificações foram marcadas como lidas!', 'info');
            }
        }
        
    } catch (error) {
        console.error('❌ Erro ao marcar todas como lidas:', error);
        if (typeof mostrarMensagemAluno === 'function') {
            mostrarMensagemAluno('❌ Erro ao marcar notificações como lidas', 'info');
        }
    }
}

async function limparNotificacoesMobile(event) {
    try {
        const token = localStorage.getItem('auth_token');
        
        const confirmacao = await confirm('🗑️ Deseja excluir TODAS as suas notificações?\n\nEsta ação não pode ser desfeita.');
        
        if (!confirmacao) return;
        
        const btn = event?.currentTarget;
        if (btn) {
            btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Excluindo...';
            btn.disabled = true;
        }
        
        const response = await fetch('/api/notificacoes/limpar-minhas', {
            method: 'DELETE',
            headers: { 
                'Authorization': `Bearer ${token}`,
                'Content-Type': 'application/json'
            }
        });
        
        const data = await response.json();
        
        if (data.success) {
            await carregarNotificacoesMobile();
            atualizarBadgesMobile([]);
            
            const desktopBadge = document.getElementById('notificacoesBadge');
            if (desktopBadge) desktopBadge.style.display = 'none';
            
            const desktopBtn = document.getElementById('notificacoesBtn');
            if (desktopBtn) desktopBtn.classList.remove('tem-notificacao');
            
            if (typeof mostrarMensagemAluno === 'function') {
                mostrarMensagemAluno(`✅ ${data.message || 'Notificações excluídas com sucesso!'}`, 'info');
            }
        } else {
            throw new Error(data.error || 'Erro ao excluir notificações');
        }
        
    } catch (error) {
        console.error('❌ Erro:', error);
        if (typeof mostrarMensagemAluno === 'function') {
            mostrarMensagemAluno('❌ ' + error.message, 'info');
        }
    } finally {
        const btn = document.querySelector('#modalNotificacoesMobile button[onclick*="limparNotificacoesMobile"]');
        if (btn) {
            btn.innerHTML = '<i class="fas fa-trash"></i> Limpar';
            btn.disabled = false;
        }
    }
}

// Fechar modal ao clicar fora
document.addEventListener('click', function(event) {
    const modal = document.getElementById('modalNotificacoesMobile');
    if (modal && event.target === modal) {
        fecharModalNotificacoesMobile();
    }
});

// ========== INICIALIZAR SISTEMA MOBILE ==========
document.addEventListener('DOMContentLoaded', function() {
    const isMobile = window.innerWidth < 768;
    
    if (isMobile) {
        async function carregarContadorMobile() {
            try {
                const token = localStorage.getItem('auth_token');
                if (!token) return;
                
                const response = await fetch('/api/notificacoes/nao-lidas/contador', {
                    headers: { 'Authorization': `Bearer ${token}` }
                });
                
                const data = await response.json();
                
                if (data.success) {
                    const naoLidas = data.count || 0;
                    
                    const fabBadge = document.getElementById('fabNotificationBadge');
                    if (fabBadge) {
                        if (naoLidas > 0) {
                            fabBadge.textContent = naoLidas > 99 ? '99+' : naoLidas;
                            fabBadge.style.display = 'block';
                        } else {
                            fabBadge.style.display = 'none';
                        }
                    }
                    
                    const menuBadge = document.getElementById('menuNotificationBadge');
                    if (menuBadge) {
                        if (naoLidas > 0) {
                            menuBadge.textContent = naoLidas > 99 ? '99+' : naoLidas;
                            menuBadge.style.display = 'inline-block';
                        } else {
                            menuBadge.style.display = 'none';
                        }
                    }
                }
                
            } catch (error) {
                console.error('❌ Erro ao carregar contador mobile:', error);
            }
        }
        
        carregarContadorMobile();
        notificacoesMobileInterval = setInterval(carregarContadorMobile, 30000);
    }
    
    window.addEventListener('beforeunload', function() {
        if (notificacoesMobileInterval) {
            clearInterval(notificacoesMobileInterval);
        }
    });
});