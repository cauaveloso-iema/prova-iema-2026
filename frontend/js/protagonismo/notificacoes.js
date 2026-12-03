// frontend/js/protagonismo/notificacoes.js (extraído de protagonismo.js)

// ============================================
// 3. NOTIFICAÇÕES NO AVATAR (Badge + anel pulsante)
// ============================================
function atualizarBadgeUnificado() {
    let totalNaoLidas = 0;
    let totalLembretes = 0;
    try {
        if (typeof __totalNaoLidasServidor === 'number' && __totalNaoLidasServidor >= 0) {
            totalNaoLidas = __totalNaoLidasServidor;
        } else {
            totalNaoLidas = (__notificacoesCache || []).filter(n => !n.lida).length;
        }
        totalLembretes = (typeof __lembretesCache !== 'undefined' && Array.isArray(__lembretesCache))
            ? __lembretesCache.length
            : 0;
    } catch (e) {
        console.warn('[atualizarBadgeUnificado] erro ao contar:', e);
    }
    const total = totalNaoLidas + totalLembretes;

    const badgeSino = document.getElementById('notificacoesBadge');
    if (badgeSino) {
        if (total > 0) {
            badgeSino.textContent = total > 99 ? '99+' : total;
            badgeSino.style.display = 'flex';
        } else {
            badgeSino.style.display = 'none';
        }
    }

    const badgeAvatar = document.getElementById('userNotificationBadge');
    if (badgeAvatar) {
        if (total > 0) {
            badgeAvatar.textContent = total > 9 ? '9+' : String(total);
            badgeAvatar.style.display = 'flex';
        } else {
            badgeAvatar.style.display = 'none';
        }
    }

    const badgeMenu = document.getElementById('menuNotifBadge');
    if (badgeMenu) {
        if (total > 0) {
            badgeMenu.style.display = 'inline-block';
            badgeMenu.textContent = total > 99 ? '99+' : total;
        } else {
            badgeMenu.style.display = 'none';
        }
    }

    const trigger = document.getElementById('userTrigger');
    if (trigger) {
        if (total > 0) trigger.classList.add('tem-notificacao');
        else trigger.classList.remove('tem-notificacao');
    }
}

// ============================================
// 5. ABRIR MENU DE NOTIFICAÇÕES PELO AVATAR
// ============================================
function abrirMenuNotificacoesSeguro(event) {
    if (event) event.stopPropagation();

    const userDropdown = document.getElementById('userDropdown');
    const chevron = document.getElementById('userChevron');
    if (userDropdown) userDropdown.classList.remove('show');
    if (chevron) chevron.style.transform = 'rotate(0deg)';

    const notifDropdown = document.getElementById('notificacoesDropdown');
    if (notifDropdown) {
        notifDropdown.classList.add('show');
        notifDropdown.style.display = 'block';
    }

    const lista = document.getElementById('notificacoesLista');

    if (lista) {
        lista.innerHTML = `
            <div style="text-align: center; padding: 40px; color: #6c757d;">
                <i class="fas fa-spinner fa-spin" style="font-size: 2rem; margin-bottom: 10px;"></i>
                <p>Carregando...</p>
            </div>
        `;
    }

    if (typeof carregarListaNotificacoes === 'function') {
        carregarListaNotificacoes().catch(err => {
            console.error('Erro ao carregar notificações:', err);
            mostrarFallbackNotificacoes(lista);
        });
    } else if (typeof carregarNotificacoes === 'function') {
        carregarNotificacoes().catch(err => {
            console.error('Erro ao carregar notificações:', err);
            mostrarFallbackNotificacoes(lista);
        });
    } else if (typeof carregarTudo === 'function') {
        try { carregarTudo(); } catch (e) {
            mostrarFallbackNotificacoes(lista);
        }
    } else if (typeof abrirNotificacoes === 'function') {
        try { abrirNotificacoes(); } catch (e) {
            mostrarFallbackNotificacoes(lista);
        }
    } else {
        mostrarFallbackNotificacoes(lista);
    }
}

function mostrarFallbackNotificacoes(lista) {
    if (!lista) return;
    lista.innerHTML = `
        <div style="text-align: center; padding: 40px; color: #6c757d;">
            <i class="fas fa-exclamation-triangle" style="font-size: 2rem; margin-bottom: 10px; color: #f59e0b;"></i>
            <p>Não foi possível carregar as notificações.</p>
            <button onclick="abrirMenuNotificacoesSeguro()" 
                    style="margin-top: 10px; padding: 8px 16px; background: #f97316; color: white; border: none; border-radius: 8px; cursor: pointer; font-weight: 600;">
                <i class="fas fa-sync-alt"></i> Tentar novamente
            </button>
        </div>
    `;
}

// ============================================
// 6. FECHAR O SINO (BOTÃO X)
// ============================================
function fecharNotificacoes() {
    const dropdown = document.getElementById('notificacoesDropdown');
    if (dropdown) {
        dropdown.classList.remove('show');
        dropdown.style.display = 'none';
    }

    const btn = document.getElementById('notificacoesBtn');
    if (btn) btn.classList.remove('active');
}

document.addEventListener('click', function (event) {
    const btnFecharSino = event.target.closest('.notificacoes-header button[onclick*="fecharNotificacoes"]');
    if (btnFecharSino) {
        event.stopPropagation();
        fecharNotificacoes();
    }
}, true);

document.addEventListener('click', function (event) {
    const notifDropdown = document.getElementById('notificacoesDropdown');
    const containerSino = document.getElementById('containerSinoOriginal');

    if (notifDropdown && notifDropdown.classList.contains('show')) {
        if (containerSino && !containerSino.contains(event.target)) {
            fecharNotificacoes();
        }
    }
});

function iniciarNotificacoes() {
    carregarNotificacoes();
    notificacoesInterval = setInterval(carregarNotificacoes, 30000);
    
    document.addEventListener('click', function(event) {
        const dropdown = document.getElementById('notificacoesDropdown');
        const btn = document.getElementById('notificacoesBtn');
        
        if (dropdown && btn && !btn.contains(event.target) && !dropdown.contains(event.target)) {
            dropdown.classList.remove('show');
        }
    });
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
            __totalNaoLidasServidor = Number(countData.count) || 0;

            const badge = document.getElementById('notificacoesBadge');
            if (badge) {
                if (__totalNaoLidasServidor > 0) {
                    badge.textContent = __totalNaoLidasServidor > 99 ? '99+' : __totalNaoLidasServidor;
                    badge.style.display = 'inline';
                    document.getElementById('notificacoesBtn')?.classList.add('tem-notificacao');
                } else {
                    badge.style.display = 'none';
                    document.getElementById('notificacoesBtn')?.classList.remove('tem-notificacao');
                }
            }
        }

        atualizarBadgeUnificado();

        const dropdown = document.getElementById('notificacoesDropdown');
        if (dropdown && (dropdown.classList.contains('show') || dropdown.style.display === 'block')) {
            await carregarListaNotificacoes();
        }
    } catch (error) {
        console.error('Erro ao carregar notificações:', error);
    }
}

async function carregarListaNotificacoes() {
    try {
        const token = localStorage.getItem('auth_token');
        if (!token) {
            const lista = document.getElementById('notificacoesLista');
            if (lista) {
                lista.innerHTML = '<p style="text-align:center; padding: 20px;">Faça login para ver as notificações.</p>';
            }
            return;
        }

        const response = await fetch('/api/notificacoes?apenasNaoLidas=false&limite=20', {
            headers: { 'Authorization': `Bearer ${token}` }
        });

        const data = await response.json();

        if (data.success) {
            if (Array.isArray(data.notificacoes)) {
                __notificacoesCache = data.notificacoes;
            }

            renderizarNotificacoes(data.notificacoes);
            atualizarBadgeUnificado();
        }
    } catch (error) {
        console.error('Erro ao carregar lista:', error);
        const lista = document.getElementById('notificacoesLista');
        if (lista) {
            lista.innerHTML = `
                <div style="text-align: center; padding: 40px; color: #6c757d;">
                    <i class="fas fa-exclamation-triangle" style="font-size: 2rem; margin-bottom: 10px; color: #f59e0b;"></i>
                    <p>Erro ao carregar as notificações.</p>
                    <button onclick="carregarListaNotificacoes()" 
                            style="margin-top: 10px; padding: 8px 16px; background: #f97316; color: white; border: none; border-radius: 8px; cursor: pointer; font-weight: 600;">
                        <i class="fas fa-sync-alt"></i> Tentar novamente
                    </button>
                </div>
            `;
        }
    }
}

function renderizarNotificacoes(notificacoes) {
    const lista = document.getElementById('notificacoesLista');
    if (!lista) return;

    if (!notificacoes || notificacoes.length === 0) {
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

        const linkSeguro = String(notif.link || '#')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
        const idSeguro = String(notif._id).replace(/"/g, '').replace(/'/g, '');

        const temLink = notif.link
            && notif.link !== '#'
            && notif.link !== 'null'
            && notif.link !== 'undefined';

        html += `
            <div class="notificacao-item ${classeLida}" 
                 data-notif-id="${idSeguro}" 
                 data-notif-link="${linkSeguro}">
                <div class="notificacao-icone" style="background: ${notif.cor || '#f97316'};">
                    ${notif.icone || '📋'}
                </div>
                <div class="notificacao-conteudo">
                    <div class="notificacao-titulo">${escapeHTML(notif.titulo || '')}</div>
                    <div class="notificacao-mensagem">${escapeHTML(notif.mensagem || '')}</div>
                    <div class="notificacao-tempo">
                        <i class="far fa-clock"></i> ${tempoTexto}
                        ${temLink ? `<span style="margin-left: 8px; color: #f97316; font-weight: 600;"><i class="fas fa-external-link-alt"></i> Abrir</span>` : ''}
                    </div>
                </div>
            </div>
        `;
    });

    lista.innerHTML = html;

    lista.querySelectorAll('.notificacao-item').forEach(item => {
        item.addEventListener('click', () => {
            const id = item.getAttribute('data-notif-id');
            const link = item.getAttribute('data-notif-link');
            abrirNotificacao(id, link);
        });
    });
}

async function abrirNotificacao(id, link) {
    try {
        const tk = localStorage.getItem('auth_token');

        if (id) {
            try {
                await fetch(`/api/notificacoes/${id}/lida`, {
                    method: 'PUT',
                    headers: { 'Authorization': `Bearer ${tk}` }
                });
            } catch (e) {
                console.warn('[abrirNotificacao] erro ao marcar como lida:', e);
            }
        }

        fecharNotificacoes();
        await carregarNotificacoes();

        if (link && link !== '#' && link !== 'null' && link !== 'undefined' && String(link).trim() !== '') {
            window.location.href = link;
        }
    } catch (error) {
        console.error('[abrirNotificacao]', error);
    }
}

function abrirNotificacoes() {
    const dropdown = document.getElementById('notificacoesDropdown');
    if (!dropdown) return;
    
    dropdown.classList.toggle('show');
    
    if (dropdown.classList.contains('show')) {
        carregarListaNotificacoes();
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
            document.getElementById('notificacoesBtn')?.classList.remove('tem-notificacao');
        }
        
    } catch (error) {
        console.error('Erro ao marcar todas como lidas:', error);
    }
}

async function limparMinhasNotificacoes(event) {
    try {
        const token = localStorage.getItem('auth_token');
        
        const confirmacao = await confirmar('🗑️ Deseja excluir TODAS as suas notificações?\n\nEsta ação não pode ser desfeita.');
        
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
            document.getElementById('notificacoesBtn')?.classList.remove('tem-notificacao');
            mostrarNotificacao(data.message || 'Notificações excluídas com sucesso!', 'success');
        } else {
            throw new Error(data.error || 'Erro ao excluir notificações');
        }
        
    } catch (error) {
        console.error('❌ Erro:', error);
        mostrarNotificacao(error.message, 'error');
    } finally {
        const btn = document.querySelector('.notificacao-footer button');
        if (btn) {
            btn.innerHTML = '<i class="fas fa-trash"></i> Limpar todas';
            btn.disabled = false;
        }
    }
}

document.addEventListener('DOMContentLoaded', function() {
    if (document.getElementById('notificacoesBtn')) {
        iniciarNotificacoes();

        setTimeout(async () => {
            try { await carregarNotificacoes(); } catch (e) { /* silencioso */ }
        }, 1200);
    }
});

window.addEventListener('beforeunload', function() {
    if (notificacoesInterval) {
        clearInterval(notificacoesInterval);
    }
});
