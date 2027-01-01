// frontend/js/aluno/notificacoes-desktop.js (extraído de aluno.js)

document.addEventListener('DOMContentLoaded', function() {
    iniciarNotificacoes();
    
    document.addEventListener('click', function(event) {
        const dropdown = document.getElementById('notificacoesDropdown');
        const btn = document.getElementById('notificacoesBtn');
        
        if (dropdown && btn && !btn.contains(event.target) && !dropdown.contains(event.target)) {
            dropdown.classList.remove('show');
        }
    });
});

function iniciarNotificacoes() {
    carregarNotificacoes();
    notificacoesInterval = setInterval(carregarNotificacoes, 30000);
}

function pararNotificacoes() {
    if (notificacoesInterval) {
        clearInterval(notificacoesInterval);
    }
}

async function carregarNotificacoes() {
    try {
        const token = localStorage.getItem('auth_token');
        if (!token) return;
        
        const countResponse = await fetch('/api/notificacoes/nao-lidas/contador', {
            headers: { 'Authorization': `Bearer ${token}` }
        });
        const countData = await countResponse.json();
        
        if (countData.success) {
            const badge = document.getElementById('notificacoesBadge');
            if (countData.count > 0) {
                badge.textContent = countData.count > 99 ? '99+' : countData.count;
                badge.style.display = 'inline';
                
                document.getElementById('notificacoesBtn').classList.add('tem-notificacao');
            } else {
                badge.style.display = 'none';
                document.getElementById('notificacoesBtn').classList.remove('tem-notificacao');
            }
        }
        
        const dropdown = document.getElementById('notificacoesDropdown');
        if (dropdown && dropdown.classList.contains('show')) {
            await carregarListaNotificacoes();
        }
        
    } catch (error) {
        console.error('Erro ao carregar notificações:', error);
    }
}

async function carregarListaNotificacoes() {
    try {
        const token = localStorage.getItem('auth_token');
        const response = await fetch('/api/notificacoes?apenasNaoLidas=false&limite=20', {
            headers: { 'Authorization': `Bearer ${token}` }
        });
        
        const data = await response.json();
        
        if (data.success) {
            renderizarNotificacoes(data.notificacoes);
        }
        
    } catch (error) {
        console.error('Erro ao carregar lista:', error);
    }
}

function renderizarNotificacoes(notificacoes) {
    const lista = document.getElementById('notificacoesLista');
    if (!lista) return;
    
    if (notificacoes.length === 0) {
        lista.innerHTML = `
            <div style="text-align: center; padding: 40px; color: #6c757d;">
                <i class="fas fa-bell-slash" style="font-size: 48px; margin-bottom: 15px; opacity: 0.5;"></i>
                <p style="font-size: 1rem;">Nenhuma notificação</p>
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
        else if (diffHr < 24) tempoTexto = `há ${diffHr} h`;
        else tempoTexto = `há ${diffDia} d`;
        
        const classeLida = notif.lida ? '' : 'nao-lida';
        
        html += `
            <div class="notificacao-item ${classeLida}" style="
                padding: 12px 15px;
                border-bottom: 1px solid #e5e7eb;
                cursor: pointer;
                transition: all 0.3s;
                display: flex;
                gap: 12px;
                background: ${notif.lida ? 'white' : '#eff6ff'};
                ${!notif.lida ? 'border-left: 3px solid #3b82f6;' : ''}
            " onclick="abrirNotificacao('${notif._id}', '${notif.link || '#'}')">
                <div class="notificacao-icone" style="
                    width: 36px;
                    height: 36px;
                    border-radius: 8px;
                    background: ${notif.cor || '#0d6efd'};
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    color: white;
                    font-size: 1rem;
                    flex-shrink: 0;
                ">
                    ${notif.icone || '📋'}
                </div>
                <div class="notificacao-conteudo" style="flex: 1;">
                    <div class="notificacao-titulo" style="
                        font-weight: 600;
                        margin-bottom: 3px;
                        font-size: 0.9rem;
                        color: #1f2937;
                    ">${String(notif.titulo).replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';')}</div>
                    <div class="notificacao-mensagem" style="
                        font-size: 0.8rem;
                        color: #6b7280;
                        margin-bottom: 4px;
                        line-height: 1.4;
                    ">${String(notif.mensagem).replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';')}</div>
                    <div class="notificacao-tempo" style="
                        font-size: 0.65rem;
                        color: #9ca3af;
                        display: flex;
                        align-items: center;
                        gap: 4px;
                    ">
                        <i class="far fa-clock"></i> ${tempoTexto}
                    </div>
                </div>
            </div>
        `;
    });
    
    lista.innerHTML = html;
}

function abrirNotificacoes() {
    const dropdown = document.getElementById('notificacoesDropdown');
    if (!dropdown) return;
    
    dropdown.classList.toggle('show');
    
    if (dropdown.classList.contains('show')) {
        carregarListaNotificacoes();
    }
}

async function abrirNotificacao(id, link) {
    try {
        const token = localStorage.getItem('auth_token');
        
        await fetch(`/api/notificacoes/${id}/lida`, {
            method: 'PUT',
            headers: { 'Authorization': `Bearer ${token}` }
        });
        
        document.getElementById('notificacoesDropdown').classList.remove('show');
        
        if (link && link !== '#') {
            window.location.href = link;
        }
        
        carregarNotificacoes();
        
    } catch (error) {
        console.error('Erro ao abrir notificação:', error);
    }
}

async function marcarTodasLidas() {
    try {
        const token = localStorage.getItem('auth_token');
        
        const response = await fetch('/api/notificacoes/marcar-todas-lidas', {
            method: 'PUT',
            headers: { 'Authorization': `Bearer ${token}` }
        });
        
        const data = await response.json();
        
        if (data.success) {
            await carregarListaNotificacoes();
            document.getElementById('notificacoesBadge').style.display = 'none';
            document.getElementById('notificacoesBtn').classList.remove('tem-notificacao');
        }
        
    } catch (error) {
        console.error('Erro ao marcar todas como lidas:', error);
    }
}

async function limparMinhasNotificacoes(event) {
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
            await carregarListaNotificacoes();
            
            document.getElementById('notificacoesBadge').style.display = 'none';
            document.getElementById('notificacoesBtn').classList.remove('tem-notificacao');
            
            mostrarMensagemAluno(`✅ ${data.message || 'Notificações excluídas com sucesso!'}`, 'info');
            
        } else {
            throw new Error(data.error || 'Erro ao excluir notificações');
        }
        
    } catch (error) {
        console.error('❌ Erro:', error);
        mostrarMensagemAluno('❌ ' + error.message, 'info');
    } finally {
        const btn = document.querySelector('.notificacao-footer button');
        if (btn) {
            btn.innerHTML = '<i class="fas fa-trash"></i> Limpar todas';
            btn.disabled = false;
        }
    }
}

function fecharNotificacoes() {
    const dropdown = document.getElementById('notificacoesDropdown');
    if (dropdown) {
        dropdown.classList.remove('show');
    }
}

function verTodasNotificacoes(event) {
    event.preventDefault();
    window.location.href = 'notificacoes.html';
}

window.addEventListener('beforeunload', function() {
    if (notificacoesInterval) {
        clearInterval(notificacoesInterval);
    }
});

// Adicionar estilos CSS
const style = document.createElement('style');

style.textContent = `
.notificacoes-container {
    position: relative;
    display: inline-block;
}

.notificacoes-btn:hover {
    background: rgba(255,255,255,0.25) !important;
    transform: scale(1.05);
}

.notificacoes-btn.tem-notificacao {
    animation: pulse-notification 2s infinite;
}

@keyframes pulse-notification {
    0% { box-shadow: 0 0 0 0 rgba(255,255,255,0.7); }
    70% { box-shadow: 0 0 0 10px rgba(255,255,255,0); }
    100% { box-shadow: 0 0 0 0 rgba(255,255,255,0); }
}

.notificacoes-dropdown.show {
    display: block !important;
    animation: slideDown 0.3s ease;
}

@keyframes slideDown {
    from {
        opacity: 0;
        transform: translateY(-10px);
    }
    to {
        opacity: 1;
        transform: translateY(0);
    }
}

.notificacao-item:hover {
    background: #f1f5f9 !important;
    transform: translateX(5px);
}

.notificacao-footer button:hover {
    color: #b91c1c !important;
    text-decoration: underline;
}

.notificacao-footer button:disabled {
    opacity: 0.5;
    cursor: not-allowed;
}

/* Responsividade do botão calendário */
@media (max-width: 768px) {
    .btn-calendario span {
        display: none;
    }
    
    .btn-calendario {
        padding: 8px 12px !important;
    }
    
    .btn-calendario i {
        margin: 0 !important;
    }
}
`;

document.head.appendChild(style);