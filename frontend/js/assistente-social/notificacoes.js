// frontend/js/assistente-social/notificacoes.js (extraído de assistente-social.js)

function abrirMenuNotificacoesSeguro(event) {
    if (event) event.stopPropagation();
    const userDropdown = document.getElementById('userDropdown');
    const chevron = document.getElementById('userChevron');
    if (userDropdown) userDropdown.classList.remove('show');
    if (chevron) chevron.style.transform = 'rotate(0deg)';
    const notifDropdown = document.getElementById('notificacoesDropdown');
    if (notifDropdown) { notifDropdown.classList.add('show'); notifDropdown.style.display = 'block'; }
    if (typeof carregarTudo === 'function') carregarTudo();
}

function fecharNotificacoes() {
    const dropdown = document.getElementById('notificacoesDropdown');
    if (dropdown) {
        dropdown.classList.remove('show');
        dropdown.style.display = 'none';
    }
    const btn = document.getElementById('notificacoesBtn');
    if (btn) btn.classList.remove('active');
}

document.addEventListener('click', function(event) {
    const btnFecharSino = event.target.closest('.notificacoes-header button[onclick*="fecharNotificacoes"]');
    if (btnFecharSino) {
        event.stopPropagation();
        fecharNotificacoes();
    }
}, true);

document.addEventListener('click', function(event) {
    const notifDropdown = document.getElementById('notificacoesDropdown');
    const containerSino = document.getElementById('containerSinoOriginal');
    if (notifDropdown && notifDropdown.classList.contains('show')) {
        if (containerSino && !containerSino.contains(event.target)) fecharNotificacoes();
    }
});

function iniciarSistemaNotificacoesUnificado() {
    if (!document.getElementById('notificacoesBtn')) return;
    carregarTudo();
    if (notificacoesInterval) clearInterval(notificacoesInterval);
    notificacoesInterval = setInterval(carregarTudo, 30000);
    document.addEventListener('click', function(event) {
        const dropdown = document.getElementById('notificacoesDropdown');
        const btn = document.getElementById('notificacoesBtn');
        if (dropdown && btn && !btn.contains(event.target) && !dropdown.contains(event.target)) dropdown.classList.remove('show');
    });
}

async function carregarTudo() {
    await Promise.all([carregarNotificacoesSistema(), carregarLembretesRemarcacao()]);
    renderizarSinoUnificado();
    atualizarBadgeUnificado();
}

async function carregarNotificacoesSistema() {
    try {
        const tk = localStorage.getItem('auth_token');
        if (!tk) return;
        const response = await fetch('/api/notificacoes?apenasNaoLidas=false&limite=20', { headers: { 'Authorization': `Bearer ${tk}` } });
        const data = await response.json();
        if (data.success) __notificacoesCache = data.notificacoes || [];
        
        try {
            const countRes = await fetch('/api/notificacoes/nao-lidas/contador', { headers: { 'Authorization': `Bearer ${tk}` } });
            if (countRes.ok) {
                const countData = await countRes.json();
                __totalNaoLidasServidor = Number(countData.count) || 0;
            }
        } catch (e) { __totalNaoLidasServidor = null; }
        
        atualizarBadgeUnificado();
    } catch (error) {}
}

async function carregarLembretesRemarcacao() {
    try {
        const tk = localStorage.getItem('auth_token');
        if (!tk) return;
        const response = await fetch('/api/assistente-social/remarcacoes/pendentes', { headers: { 'Authorization': `Bearer ${tk}` } });
        const ct = response.headers.get('content-type') || '';
        if (!response.ok || !ct.includes('application/json')) { __lembretesCache = []; atualizarBadgeUnificado(); return; }
        const data = await response.json();
        __lembretesCache = (data.success && Array.isArray(data.remarcacoes)) ? data.remarcacoes : [];
        atualizarBadgeUnificado();
    } catch (error) { __lembretesCache = []; atualizarBadgeUnificado(); }
}

function renderizarSinoUnificado() {
    const lista = document.getElementById('notificacoesLista');
    if (!lista) return;
    const temNotificacoes = __notificacoesCache.length > 0;
    const temLembretes = __lembretesCache.length > 0;
    if (!temNotificacoes && !temLembretes) {
        lista.innerHTML = `<div class="notificacoes-vazio"><i class="fas fa-bell-slash"></i><p>Nenhuma notificação</p></div>`;
        return;
    }
    let html = '';
    if (temLembretes) {
        html += `<div class="notificacoes-secao"><div class="notificacoes-secao-titulo"><i class="fas fa-calendar-alt"></i><span>Lembretes de Remarcação</span><span class="badge-count">${__lembretesCache.length}</span></div>`;
        const ordem = { atrasado: 0, iminente: 1, proximo: 2, hoje: 3, amanha: 4, futuro: 5 };
        const lembretesOrdenados = [...__lembretesCache].sort((a, b) => ordem[calcularNivelAlerta(a).nivel] - ordem[calcularNivelAlerta(b).nivel]);
        lembretesOrdenados.forEach(r => {
            const nivel = calcularNivelAlerta(r); let itemClass = '', badgeClass = 'futuro', badgeText = nivel.label;
            if (nivel.nivel === 'atrasado') { itemClass = 'atrasado'; badgeClass = 'atrasado'; badgeText = `⚠️ ${nivel.label}`; }
            else if (nivel.nivel === 'iminente') { itemClass = 'urgente'; badgeClass = 'urgente'; badgeText = `🔴 ${nivel.label}`; }
            else if (nivel.nivel === 'proximo') { itemClass = 'proximo'; badgeClass = 'proximo'; badgeText = `🟠 ${nivel.label}`; }
            else if (nivel.nivel === 'hoje') { itemClass = 'hoje'; badgeClass = 'hoje'; badgeText = `🟡 Hoje ${r.horarioRemarcacao}`; }
            else if (nivel.nivel === 'amanha') { itemClass = 'amanha'; badgeClass = 'amanha'; badgeText = `🔵 Amanhã ${r.horarioRemarcacao}`; }
            html += `<div class="lembrete-item ${itemClass}"><div class="lembrete-header"><span class="lembrete-nome">${escapeHTML(r.alunoNome || '')}</span><span class="lembrete-badge ${badgeClass}">${badgeText}</span></div><div class="lembrete-turma"><i class="fas fa-graduation-cap"></i> ${escapeHTML(r.alunoTurma || '-')}</div><div class="lembrete-data"><span><i class="fas fa-calendar"></i> ${formatarDataBR(r.dataRemarcacao)}</span><span><i class="fas fa-clock"></i> ${r.horarioRemarcacao || '-'}</span></div><span class="lembrete-tipo">${escapeHTML(r.tipoTarefaLabel || '')}</span><div class="lembrete-acoes"><button class="btn btn-primary btn-sm" onclick="event.stopPropagation(); verAtendimento('${r.atendimentoId}')"><i class="fas fa-eye"></i> Ver</button><button class="btn btn-warning btn-sm" onclick="event.stopPropagation(); abrirRemarcar('${r.atendimentoId}')"><i class="fas fa-calendar-plus"></i> Remarcar</button><button class="btn btn-success btn-sm" onclick="event.stopPropagation(); abrirFinalizacaoRemarcacao('${r.id}')"><i class="fas fa-check"></i> Finalizar</button></div></div>`;
        });
        html += `</div>`;
    }
    if (temNotificacoes) {
        html += `<div class="notificacoes-secao"><div class="notificacoes-secao-titulo" style="background: #ede9fe; color: #5b21b6;"><i class="fas fa-bell" style="color: #8b5cf6;"></i><span>Notificações do Sistema</span><span class="badge-count" style="background: #8b5cf6;">${__notificacoesCache.filter(n => !n.lida).length} não lidas</span></div>`;
        __notificacoesCache.forEach(notif => {
            const data = new Date(notif.createdAt); const agora = new Date(); const diffMs = agora - data;
            const diffMin = Math.floor(diffMs / 60000); const diffHr = Math.floor(diffMs / 3600000); const diffDia = Math.floor(diffMs / 86400000);
            let tempoTexto = diffMin < 1 ? 'agora mesmo' : diffMin < 60 ? `há ${diffMin} min` : diffHr < 24 ? `há ${diffHr} h` : `há ${diffDia} d`;
            const classeLida = notif.lida ? '' : 'nao-lida';
            const linkSeguro = String(notif.link || '#').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
            const idSeguro = String(notif._id || '').replace(/"/g, '').replace(/'/g, '');
            const temLink = notif.link && notif.link !== '#' && notif.link !== 'null' && notif.link !== 'undefined';
            html += `<div class="notificacao-item ${classeLida}" data-notif-id="${idSeguro}" data-notif-link="${linkSeguro}" style="cursor: pointer;"><div class="notificacao-icone" style="background: ${notif.cor || '#8b5cf6'};">${notif.icone || '📋'}</div><div class="notificacao-conteudo"><div class="notificacao-titulo">${escapeHTML(notif.titulo || '')}</div><div class="notificacao-mensagem">${escapeHTML(notif.mensagem || '')}</div><div class="notificacao-tempo"><i class="far fa-clock"></i> ${tempoTexto}${temLink ? `<span style="margin-left: 8px; color: #8b5cf6; font-weight: 600;"><i class="fas fa-external-link-alt"></i> Abrir</span>` : ''}</div></div></div>`;
        });
        html += `</div>`;
    }
    lista.innerHTML = html;
    lista.querySelectorAll('.notificacao-item').forEach(item => {
        item.addEventListener('click', () => abrirNotificacao(item.getAttribute('data-notif-id'), item.getAttribute('data-notif-link')));
    });
}

async function abrirNotificacao(id, link) {
    try {
        const tk = localStorage.getItem('auth_token');
        if (id) {
            try { await fetch(`/api/notificacoes/${id}/lida`, { method: 'PUT', headers: { 'Authorization': `Bearer ${tk}` } }); } catch (e) {}
        }
        fecharNotificacoes();
        await carregarTudo();
        if (link && link !== '#' && link !== 'null' && link !== 'undefined' && String(link).trim() !== '') window.location.href = link;
    } catch (error) { mostrarNotificacaoInterna('Erro ao processar notificação', 'error'); }
}

function atualizarBadgeUnificado() {
    let totalNaoLidas = 0, totalLembretes = 0;
    try {
        totalNaoLidas = (typeof __totalNaoLidasServidor === 'number' && __totalNaoLidasServidor >= 0) ? __totalNaoLidasServidor : (__notificacoesCache || []).filter(n => !n.lida).length;
        totalLembretes = (__lembretesCache || []).length;
    } catch (e) {}
    const total = totalNaoLidas + totalLembretes;
    const badgeSino = document.getElementById('notificacoesBadge'); const btnSino = document.getElementById('notificacoesBtn');
    if (badgeSino) { if (total > 0) { badgeSino.textContent = total > 99 ? '99+' : total; badgeSino.style.setProperty('display', 'inline', 'important'); } else badgeSino.style.setProperty('display', 'none', 'important'); }
    const badgeAvatar = document.getElementById('userNotificationBadge');
    if (badgeAvatar) { if (total > 0) { badgeAvatar.textContent = total > 9 ? '9+' : String(total); badgeAvatar.style.setProperty('display', 'flex', 'important'); } else badgeAvatar.style.setProperty('display', 'none', 'important'); }
    const badgeMenu = document.getElementById('menuNotifBadge');
    if (badgeMenu) { if (total > 0) { badgeMenu.style.setProperty('display', 'inline-block', 'important'); badgeMenu.textContent = total > 99 ? '99+' : total; } else badgeMenu.style.setProperty('display', 'none', 'important'); }
    const trigger = document.getElementById('userTrigger');
    if (trigger) { if (total > 0) trigger.classList.add('tem-notificacao'); else trigger.classList.remove('tem-notificacao'); }
    if (badgeSino && total > 0) { const temUrgente = (__lembretesCache || []).some(r => calcularNivelAlerta(r).urgente); badgeSino.style.background = temUrgente ? '#dc2626' : '#ef4444'; if (temUrgente && btnSino) btnSino.classList.add('tem-novidade'); else if (btnSino) btnSino.classList.remove('tem-novidade'); }
}

function abrirNotificacoes() {
    const dropdown = document.getElementById('notificacoesDropdown');
    if (!dropdown) return;
    dropdown.classList.toggle('show');
    if (dropdown.classList.contains('show')) carregarTudo();
}

async function marcarTodasLidas() {
    try {
        const token = localStorage.getItem('auth_token');
        const response = await fetch('/api/notificacoes/marcar-todas-lidas', { method: 'PUT', headers: { 'Authorization': `Bearer ${token}` } });
        const data = await response.json();
        if (data.success) { await carregarTudo(); mostrarNotificacaoInterna('Notificações marcadas como lidas!', 'success'); }
    } catch (error) {}
}

async function limparMinhasNotificacoes(event) {
    try {
        const token = localStorage.getItem('auth_token');
        const confirmacao = await confirmarInterno('🗑️ Deseja excluir TODAS as suas notificações do sistema?\n\n⚠️ Os lembretes de remarcação NÃO serão afetados.');
        if (!confirmacao) return;
        const response = await fetch('/api/notificacoes/limpar-minhas', { method: 'DELETE', headers: { 'Authorization': `Bearer ${token}`, 'Content-Type': 'application/json' } });
        const data = await response.json();
        if (data.success) { __notificacoesCache = []; await carregarTudo(); mostrarNotificacaoInterna('Notificações excluídas!', 'success'); }
        else throw new Error(data.error || 'Erro');
    } catch (error) { mostrarNotificacaoInterna(error.message, 'error'); }
}

document.addEventListener('DOMContentLoaded', () => {
    setTimeout(() => iniciarSistemaNotificacoesUnificado(), 500);
    setTimeout(async () => { try { await carregarTudo(); } catch (e) {} }, 1200);
});

window.addEventListener('beforeunload', () => { if (notificacoesInterval) clearInterval(notificacoesInterval); });
