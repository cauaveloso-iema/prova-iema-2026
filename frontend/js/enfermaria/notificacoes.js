// frontend/js/enfermaria/notificacoes.js (extraído de enfermaria.js)

window.atualizarBadgeUnificado = function () {
    let total = 0;
    try {
        total = (window.__notificacoesCache || []).filter(n => !n.lida).length + (window.__lembretesCache || []).length;
    } catch (e) {}
    const badgeDot = document.getElementById('userNotificationBadge');
    const menuBadge = document.getElementById('menuNotifBadge');
    const trigger = document.getElementById('userTrigger');
    if (total > 0) {
        if (badgeDot) badgeDot.style.display = 'block';
        if (menuBadge) { menuBadge.style.display = 'inline-block'; menuBadge.textContent = total > 99 ? '99+' : total; }
        if (trigger) trigger.classList.add('tem-notificacao');
    } else {
        if (badgeDot) badgeDot.style.display = 'none';
        if (menuBadge) menuBadge.style.display = 'none';
        if (trigger) trigger.classList.remove('tem-notificacao');
    }
};

async function carregarNotificacoesHeader() {
    const lista = document.getElementById('notificacoesLista');
    if (!token) return;
    try {
        const countRes = await fetch('/api/notificacoes/nao-lidas/contador', { headers: { 'Authorization': `Bearer ${token}` } });
        let totalNaoLidas = 0;
        if (countRes.ok) totalNaoLidas = (await countRes.json()).count || 0;
        
        const res = await fetch('/api/notificacoes?limite=20', { headers: { 'Authorization': `Bearer ${token}` } });
        const data = await res.json();
        if (data.success) {
            atualizarBadgeNotificacoes(totalNaoLidas);
            if (lista) {
                if (!data.notificacoes || data.notificacoes.length === 0) {
                    lista.innerHTML = `<div style="text-align: center; padding: 40px; color: #6c757d;"><i class="fas fa-bell-slash" style="font-size: 2rem; margin-bottom: 10px; opacity: 0.5;"></i><p style="margin: 0;">Nenhuma notificação</p></div>`;
                    return;
                }
                lista.innerHTML = data.notificacoes.map(n => {
                    const diffMin = Math.floor((new Date() - new Date(n.createdAt)) / 60000);
                    let tempoTexto = 'agora';
                    if (diffMin >= 1 && diffMin < 60) tempoTexto = `há ${diffMin} min`;
                    else if (diffMin >= 60 && diffMin < 1440) tempoTexto = `há ${Math.floor(diffMin / 60)} h`;
                    else if (diffMin >= 1440) tempoTexto = `há ${Math.floor(diffMin / 1440)} d`;
                    const naoLida = !n.lida ? 'background: #f0fdf4; border-left: 3px solid #10b981;' : '';
                    const linkSeguro = (n.link || '').replace(/'/g, '&#39;').replace(/"/g, '&quot;');
                    const idSeguro = (n._id || '').replace(/'/g, '');
                    return `
                        <div style="padding: 12px 16px; border-bottom: 1px solid #f3f4f6; display: flex; gap: 12px; align-items: flex-start; cursor: pointer; transition: background 0.15s; ${naoLida}" onmouseover="this.style.background='#f3f4f6'" onmouseout="this.style.background='${n.lida ? 'transparent' : '#f0fdf4'}'" onclick="abrirNotificacaoEnfermaria('${idSeguro}', '${linkSeguro}')">
                            <div style="width: 40px; height: 40px; border-radius: 50%; background: ${n.cor || '#10b981'}; color: white; display: flex; align-items: center; justify-content: center; font-size: 16px; flex-shrink: 0;"><i class="fas ${n.icone || 'fa-bell'}"></i></div>
                            <div style="flex: 1; min-width: 0;">
                                <div style="font-weight: 700; font-size: 14px; color: #1f2937; margin-bottom: 3px;">${escapeHTML(n.titulo || 'Notificação')}</div>
                                <div style="font-size: 13px; color: #4b5563; line-height: 1.4; margin-bottom: 5px;">${escapeHTML(n.mensagem || '')}</div>
                                <div style="font-size: 11px; color: #9ca3af;"><i class="far fa-clock"></i> ${tempoTexto} ${linkSeguro && linkSeguro !== '#' ? '<span style="margin-left: 8px; color: #10b981;"><i class="fas fa-external-link-alt"></i> Abrir</span>' : ''}</div>
                            </div>
                        </div>`;
                }).join('');
            }
        }
    } catch (error) {
        if (lista) {
            lista.innerHTML = `<div style="text-align: center; padding: 40px; color: #6c757d;"><i class="fas fa-exclamation-triangle" style="font-size: 2rem; margin-bottom: 10px; color: #f59e0b;"></i><p>Erro ao carregar.</p><button onclick="carregarNotificacoesHeader()" style="margin-top: 10px; padding: 8px 16px; background: #10b981; color: white; border: none; border-radius: 8px; cursor: pointer; font-weight: 600;"><i class="fas fa-sync-alt"></i> Tentar novamente</button></div>`;
        }
    }
}

function atualizarBadgeNotificacoes(total) {
    const badgeDot = document.getElementById('userNotificationBadge');
    const menuBadge = document.getElementById('menuNotifBadge');
    const trigger = document.getElementById('userTrigger');
    if (total > 0) {
        if (badgeDot) { badgeDot.style.display = 'block'; badgeDot.textContent = total > 9 ? '9+' : total; }
        if (menuBadge) { menuBadge.style.display = 'inline-block'; menuBadge.textContent = total > 99 ? '99+' : total; }
        if (trigger) trigger.classList.add('tem-notificacao');
    } else {
        if (badgeDot) badgeDot.style.display = 'none';
        if (menuBadge) menuBadge.style.display = 'none';
        if (trigger) trigger.classList.remove('tem-notificacao');
    }
}

async function abrirNotificacaoEnfermaria(id, link) {
    try {
        if (id) await fetch(`/api/notificacoes/${id}/lida`, { method: 'PUT', headers: { 'Authorization': `Bearer ${token}` } });
        const countRes = await fetch('/api/notificacoes/nao-lidas/contador', { headers: { 'Authorization': `Bearer ${token}` } });
        if (countRes.ok) atualizarBadgeNotificacoes((await countRes.json()).count || 0);
        if (link && link !== '#' && link !== 'null' && link !== 'undefined' && link !== '') {
            fecharNotificacoes();
            window.location.href = link;
        } else {
            carregarNotificacoesHeader();
        }
    } catch (error) {}
}

function abrirMenuNotificacoesSeguro(event) {
    if (event) event.stopPropagation();
    const userDropdown = document.getElementById('userDropdown');
    const chevron = document.getElementById('userChevron');
    if (userDropdown) userDropdown.classList.remove('show');
    if (chevron) chevron.style.transform = 'rotate(0deg)';
    const notifDropdown = document.getElementById('notificacoesDropdown');
    if (notifDropdown) { notifDropdown.classList.add('show'); notifDropdown.style.display = 'block'; }
    carregarNotificacoesHeader();
}

function fecharNotificacoes() {
    const dropdown = document.getElementById('notificacoesDropdown');
    if (dropdown) { dropdown.classList.remove('show'); dropdown.style.display = 'none'; }
    const btn = document.getElementById('notificacoesBtn');
    if (btn) btn.classList.remove('active');
}

document.addEventListener('click', function (event) {
    const notifDropdown = document.getElementById('notificacoesDropdown');
    const containerSino = document.getElementById('containerSinoOriginal');
    if (notifDropdown && notifDropdown.classList.contains('show')) {
        if (containerSino && !containerSino.contains(event.target)) {
            if (!event.target.closest('[onclick*="abrirNotificacaoEnfermaria"]')) fecharNotificacoes();
        }
    }
});

async function marcarNotificacaoLidaHeader(id) {
    try { await fetch(`/api/notificacoes/${id}/lida`, { method: 'PUT', headers: { 'Authorization': `Bearer ${token}` } }); carregarNotificacoesHeader(); } catch (e) {}
}

async function marcarTodasLidas() {
    try { await fetch('/api/notificacoes/marcar-todas-lidas', { method: 'PUT', headers: { 'Authorization': `Bearer ${token}` } }); atualizarBadgeNotificacoes(0); carregarNotificacoesHeader(); } catch (e) {}
}

async function limparMinhasNotificacoes(event) {
    if (event) event.stopPropagation();
    if (!confirm('🗑️ Deseja excluir TODAS as suas notificações?\n\nEsta ação não pode ser desfeita.')) return;
    try {
        const res = await fetch('/api/notificacoes/limpar-minhas', { method: 'DELETE', headers: { 'Authorization': `Bearer ${token}` } });
        if ((await res.json()).success) { fecharNotificacoes(); atualizarBadgeNotificacoes(0); alert('✅ Notificações excluídas!'); }
    } catch (e) {}
}

document.addEventListener('DOMContentLoaded', () => {
    setTimeout(() => carregarNotificacoesHeader(), 1000);
    setInterval(async () => {
        if (!token) return;
        try {
            const countRes = await fetch('/api/notificacoes/nao-lidas/contador', { headers: { 'Authorization': `Bearer ${token}` } });
            if (countRes.ok) atualizarBadgeNotificacoes((await countRes.json()).count || 0);
        } catch (error) {}
    }, 30000);
});
