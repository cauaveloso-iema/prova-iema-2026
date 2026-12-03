// frontend/js/gestao-geral/sino.js (extraído de gestao-geral.js)

// ------------------------------------------------------------
// 3. ABRIR O SINO A PARTIR DO MENU DO USUÁRIO
// ------------------------------------------------------------
function abrirMenuNotificacoesSeguro(event) {
    if (event) event.stopPropagation();

    // Fecha menu do usuário
    const userDropdown = document.getElementById('userDropdown');
    const chevron = document.getElementById('userChevron');
    if (userDropdown) userDropdown.classList.remove('show');
    if (chevron) chevron.style.transform = 'rotate(0deg)';

    // Abre o dropdown do sino
    const notifDropdown = document.getElementById('notificacoesDropdown');
    if (notifDropdown) {
        notifDropdown.classList.add('show');
        notifDropdown.style.display = 'block';
    }

    // Recarrega as notificações
    if (typeof carregarNotificacoesHeader === 'function') {
        carregarNotificacoesHeader();
    } else if (typeof carregarNotificacoes === 'function') {
        carregarNotificacoes();
    }
}

// ------------------------------------------------------------
// 4. BADGES UNIFICADOS (avatar + menu)
// ------------------------------------------------------------
function atualizarBadgeUnificado() {
    let total = 0;
    try {
        const naoLidas = (window.__notificacoesCache || []).filter(n => !n.lida).length;
        const lembretes = (window.__lembretesCache || []).length;
        total = naoLidas + lembretes;
    } catch (e) {}

    const badgeDot = document.getElementById('userNotificationBadge');
    const menuBadge = document.getElementById('menuNotifBadge');
    const trigger = document.getElementById('userTrigger');

    if (total > 0) {
        if (badgeDot) badgeDot.style.display = 'block';
        if (menuBadge) {
            menuBadge.style.display = 'inline-block';
            menuBadge.textContent = total > 99 ? '99+' : total;
        }
        if (trigger) trigger.classList.add('tem-notificacao');
    } else {
        if (badgeDot) badgeDot.style.display = 'none';
        if (menuBadge) menuBadge.style.display = 'none';
        if (trigger) trigger.classList.remove('tem-notificacao');
    }
}

function isWebViewNotif() {
    return /wv|WebView|Android.*Version\/[\d.]+.*Chrome/i.test(navigator.userAgent) ||
           (typeof window.AppInventor !== 'undefined');
}

function mostrarNotificacaoInterna(mensagem, tipo = 'info') {
    if (!isWebViewNotif()) { alert(mensagem); return; }
    
    const modal = document.createElement('div');
    modal.style.cssText = `position: fixed; top: 0; left: 0; width: 100%; height: 100%;
        background: rgba(0,0,0,0.6); display: flex; align-items: center; justify-content: center;
        z-index: 999999; padding: 20px; box-sizing: border-box;`;
    const icones = { success: '✅', error: '❌', warning: '⚠️', info: 'ℹ️' };
    const cores = { success: '#10b981', error: '#dc2626', warning: '#f59e0b', info: '#1e3c72' };
    
    modal.innerHTML = `
        <div style="background: white; border-radius: 16px; padding: 25px; max-width: 380px; width: 100%;
                    box-shadow: 0 20px 60px rgba(0,0,0,0.3); text-align: center;">
            <div style="font-size: 48px; margin-bottom: 15px;">${icones[tipo] || 'ℹ️'}</div>
            <p style="margin: 0 0 20px; color: #374151; font-size: 15px; line-height: 1.5; white-space: pre-line;">
                ${mensagem}</p>
            <button onclick="this.closest('div').parentElement.remove()"
                    style="width: 100%; padding: 12px; background: ${cores[tipo] || cores.info};
                           color: white; border: none; border-radius: 10px; font-size: 14px;
                           font-weight: 600; cursor: pointer;">OK</button>
        </div>`;
    document.body.appendChild(modal);
}

function confirmarInternoNotif(mensagem) {
    return new Promise((resolve) => {
        const old = document.getElementById('confirmInternoModalNotif');
        if (old) old.remove();
        
        const modalHtml = `
            <div class="modal fade" id="confirmInternoModalNotif" tabindex="-1" data-bs-backdrop="static">
                <div class="modal-dialog modal-dialog-centered">
                    <div class="modal-content">
                        <div class="modal-header" style="background: linear-gradient(135deg, #1e3c72, #2a5298); color: white;">
                            <h5 class="modal-title"><i class="fas fa-question-circle"></i> Confirmação</h5>
                        </div>
                        <div class="modal-body" style="white-space: pre-line; font-size: 15px;">${escapeHTML(mensagem)}</div>
                        <div class="modal-footer">
                            <button type="button" class="btn btn-secondary" id="btnCancelarConfirmInternoNotif">
                                <i class="fas fa-times"></i> Cancelar</button>
                            <button type="button" class="btn btn-danger" id="btnConfirmarConfirmInternoNotif">
                                <i class="fas fa-check"></i> Confirmar</button>
                        </div>
                    </div>
                </div>
            </div>`;
        document.body.insertAdjacentHTML('beforeend', modalHtml);
        
        const modalEl = document.getElementById('confirmInternoModalNotif');
        const modal = new bootstrap.Modal(modalEl);
        modal.show();
        
        const finalizar = (resultado) => {
            modal.hide();
            setTimeout(() => modalEl.remove(), 300);
            resolve(resultado);
        };
        document.getElementById('btnConfirmarConfirmInternoNotif').addEventListener('click', () => finalizar(true));
        document.getElementById('btnCancelarConfirmInternoNotif').addEventListener('click', () => finalizar(false));
    });
}

function iniciarSistemaNotificacoesUnificado() {
    if (!document.getElementById('notificacoesBtn')) return;
    
    carregarTudo();
    if (notificacoesInterval) clearInterval(notificacoesInterval);
    notificacoesInterval = setInterval(carregarTudo, 30000);
    
    document.addEventListener('click', function(event) {
        const dropdown = document.getElementById('notificacoesDropdown');
        const btn = document.getElementById('notificacoesBtn');
        if (dropdown && btn && !btn.contains(event.target) && !dropdown.contains(event.target)) {
            dropdown.classList.remove('show');
        }
    });
}

async function carregarTudo() {
    await Promise.all([
        carregarNotificacoesSistema(),
        carregarLembretesRemarcacao()
    ]);

    renderizarSinoUnificado();
    atualizarBadgeUnificado();

    // 🔥 Busca o contador REAL da API (fonte da verdade)
    try {
        const token = localStorage.getItem('auth_token');
        if (token) {
            const res = await fetch('/api/notificacoes/nao-lidas/contador', {
                headers: { 'Authorization': `Bearer ${token}` }
            });
            if (res.ok) {
                const d = await res.json();
                atualizarBadgeNotificacoes(d.count || 0);
            }
        }
    } catch (e) {
        console.warn('[Badge] Erro ao buscar contador:', e);
    }
}

// ============================================================
// 🔔 POLLING DO BADGE — atualiza o contador do avatar a cada 30s
// (independente do carregarTudo / cache)
// ============================================================
document.addEventListener('DOMContentLoaded', () => {
    // Primeira atualização após 1.5s (espera o DOM e o login estabilizarem)
    setTimeout(async () => {
        await atualizarContadorBadgeDireto();
    }, 1500);

    // Polling contínuo
    setInterval(async () => {
        await atualizarContadorBadgeDireto();
    }, 30000);
});

async function atualizarContadorBadgeDireto() {
    try {
        const token = localStorage.getItem('auth_token');
        if (!token) return;

        const res = await fetch('/api/notificacoes/nao-lidas/contador', {
            headers: { 'Authorization': `Bearer ${token}` }
        });
        if (!res.ok) return;

        const data = await res.json();
        const total = data.count || 0;

        // Soma lembretes em cache, se houver
        let lembretes = 0;
        try {
            lembretes = (window.__lembretesCache || []).length;
        } catch (e) {}

        atualizarBadgeNotificacoes(total + lembretes);
    } catch (e) {
        // silencioso — não spamma console em caso de rede instável
    }
}

async function carregarNotificacoesSistema() {
    try {
        const token = localStorage.getItem('auth_token');
        if (!token) return;
        
        const response = await fetch('/api/notificacoes?apenasNaoLidas=false&limite=20', {
            headers: { 'Authorization': `Bearer ${token}` }
        });
        const data = await response.json();
        if (data.success) {
            __notificacoesCache = data.notificacoes || [];
        }
    } catch (error) {
        console.error('Erro ao carregar notificações:', error);
    }
}

async function carregarLembretesRemarcacao() {
    // ⚠️ Gestão Geral NÃO tem sistema de remarcações (é exclusivo da Psicologia)
    __lembretesCache = [];
    return;
}

function calcularNivelAlertaNotif(r) {
    const agora = new Date();
    const horario = r.horarioRemarcacao || '00:00';
    const dataRem = new Date(r.dataRemarcacao + 'T' + horario + ':00');
    const diffMin = Math.floor((dataRem - agora) / 60000);
    const diffHoras = Math.floor(diffMin / 60);

    if (diffMin < 0) {
        const p = Math.abs(diffMin);
        if (p < 60) return { nivel: 'atrasado', label: `Atrasado ${p}min`, urgente: true };
        if (p < 1440) return { nivel: 'atrasado', label: `Atrasado ${Math.floor(p / 60)}h`, urgente: true };
        return { nivel: 'atrasado', label: `Atrasado ${Math.floor(p / 1440)}d`, urgente: true };
    }
    if (diffMin <= 30) return { nivel: 'iminente', label: `Em ${diffMin}min`, urgente: true };
    if (diffMin <= 120) return { nivel: 'proximo', label: `Em ${diffHoras}h ${diffMin % 60}min`, urgente: false };
    if (diffHoras < 24) return { nivel: 'hoje', label: `Hoje ${horario}`, urgente: false };
    if (diffHoras < 48) return { nivel: 'amanha', label: `Amanhã ${horario}`, urgente: false };
    return { nivel: 'futuro', label: `Em ${Math.floor(diffHoras / 24)} dias`, urgente: false };
}

function formatarDataBRNotif(dataStr) {
    if (!dataStr) return '-';
    try {
        const d = new Date(dataStr + 'T00:00:00');
        return d.toLocaleDateString('pt-BR');
    } catch (e) {
        return dataStr;
    }
}

function renderizarSinoUnificado() {
    const lista = document.getElementById('notificacoesLista');
    if (!lista) return;
    
    const temNotificacoes = __notificacoesCache.length > 0;
    const temLembretes = __lembretesCache.length > 0;
    
    if (!temNotificacoes && !temLembretes) {
        lista.innerHTML = `
            <div class="notificacoes-vazio">
                <i class="fas fa-bell-slash"></i>
                <p>Nenhuma notificação</p>
            </div>`;
        return;
    }
    
    let html = '';
    
    if (temLembretes) {
        html += `
            <div class="notificacoes-secao">
                <div class="notificacoes-secao-titulo">
                    <i class="fas fa-calendar-alt"></i>
                    <span>Lembretes de Remarcação</span>
                    <span class="badge-count">${__lembretesCache.length}</span>
                </div>`;
        
        const ordem = { atrasado: 0, iminente: 1, proximo: 2, hoje: 3, amanha: 4, futuro: 5 };
        const lembretesOrdenados = [...__lembretesCache].sort((a, b) => {
            return ordem[calcularNivelAlertaNotif(a).nivel] - ordem[calcularNivelAlertaNotif(b).nivel];
        });
        
        lembretesOrdenados.forEach(r => {
            const nivel = calcularNivelAlertaNotif(r);
            let itemClass = '';
            let badgeClass = 'futuro';
            let badgeText = nivel.label;
            
            if (nivel.nivel === 'atrasado') { itemClass = 'atrasado'; badgeClass = 'atrasado'; badgeText = `⚠️ ${nivel.label}`; }
            else if (nivel.nivel === 'iminente') { itemClass = 'urgente'; badgeClass = 'urgente'; badgeText = `🔴 ${nivel.label}`; }
            else if (nivel.nivel === 'proximo') { itemClass = 'proximo'; badgeClass = 'proximo'; badgeText = `🟠 ${nivel.label}`; }
            else if (nivel.nivel === 'hoje') { itemClass = 'hoje'; badgeClass = 'hoje'; badgeText = `🟡 Hoje ${r.horarioRemarcacao}`; }
            else if (nivel.nivel === 'amanha') { itemClass = 'amanha'; badgeClass = 'amanha'; badgeText = `🔵 Amanhã ${r.horarioRemarcacao}`; }
            
            html += `
                <div class="lembrete-item ${itemClass}">
                    <div class="lembrete-header">
                        <span class="lembrete-nome">${escapeHTML(r.alunoNome || '')}</span>
                        <span class="lembrete-badge ${badgeClass}">${badgeText}</span>
                    </div>
                    <div class="lembrete-turma">
                        <i class="fas fa-graduation-cap"></i> ${escapeHTML(r.alunoTurma || '-')}
                    </div>
                    <div class="lembrete-data">
                        <span><i class="fas fa-calendar"></i> ${formatarDataBRNotif(r.dataRemarcacao)}</span>
                        <span><i class="fas fa-clock"></i> ${r.horarioRemarcacao || '-'}</span>
                    </div>
                    <span class="lembrete-tipo">${escapeHTML(r.tipoTarefaLabel || '')}</span>
                </div>`;
        });
        
        html += `</div>`;
    }
    
    if (temNotificacoes) {
        html += `
            <div class="notificacoes-secao">
                <div class="notificacoes-secao-titulo">
                    <i class="fas fa-bell"></i>
                    <span>Notificações do Sistema</span>
                    <span class="badge-count">${__notificacoesCache.filter(n => !n.lida).length} não lidas</span>
                </div>`;
        
        __notificacoesCache.forEach(notif => {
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
                <div class="notificacao-item ${classeLida}"
                     data-notif-id="${notif._id}"
                     data-notif-link="${escapeHTML(notif.link || '#')}"
                     style="cursor: pointer;">
                    <div class="notificacao-icone" style="background: ${notif.cor || '#1e3c72'};">
                        ${notif.icone || '📋'}
                    </div>
                    <div class="notificacao-conteudo">
                        <div class="notificacao-titulo">${escapeHTML(notif.titulo || '')}</div>
                        <div class="notificacao-mensagem">${escapeHTML(notif.mensagem || '')}</div>
                        <div class="notificacao-tempo"><i class="far fa-clock"></i> ${tempoTexto}</div>
                    </div>
                </div>`;
        });
        
        html += `</div>`;
    }
    
    lista.innerHTML = html;
    
    lista.querySelectorAll('.notificacao-item').forEach(item => {
        item.addEventListener('click', () => {
            const id = item.getAttribute('data-notif-id');
            const link = item.getAttribute('data-notif-link');
            abrirNotificacao(id, link);
        });
    });
}

// ============================================================
// 🔔 BADGE UNIFICADO — número ao redor do avatar + badge no menu
// ============================================================
function atualizarBadgeUnificado() {
    // Conta a partir do cache (se já carregou) ou usa o último valor conhecido
    let naoLidas = 0;
    try {
        naoLidas = (window.__notificacoesCache || []).filter(n => !n.lida).length;
    } catch (e) {}

    let lembretes = 0;
    try {
        lembretes = (window.__lembretesCache || []).length;
    } catch (e) {}

    const total = naoLidas + lembretes;

    // Elementos do header
    const badgeDot   = document.getElementById('userNotificationBadge'); // ponto/número no avatar
    const menuBadge  = document.getElementById('menuNotifBadge');        // badge no dropdown
    const trigger    = document.getElementById('userTrigger');           // container do avatar

    if (total > 0) {
        if (badgeDot) {
            badgeDot.style.display = 'flex';
            badgeDot.textContent = total > 9 ? '9+' : total;
        }
        if (menuBadge) {
            menuBadge.style.display = 'inline-block';
            menuBadge.textContent = total > 99 ? '99+' : total;
        }
        if (trigger) trigger.classList.add('tem-notificacao');
    } else {
        if (badgeDot) {
            badgeDot.style.display = 'none';
            badgeDot.textContent = '';
        }
        if (menuBadge) {
            menuBadge.style.display = 'none';
            menuBadge.textContent = '';
        }
        if (trigger) trigger.classList.remove('tem-notificacao');
    }
}

// ============================================================
// 🔔 BADGE DIRETO (recebe o total da API e escreve no avatar)
// ============================================================
function atualizarBadgeNotificacoes(total) {
    const badgeDot  = document.getElementById('userNotificationBadge');
    const menuBadge = document.getElementById('menuNotifBadge');
    const trigger   = document.getElementById('userTrigger');

    if (total > 0) {
        if (badgeDot) {
            badgeDot.style.display = 'flex';
            badgeDot.textContent = total > 9 ? '9+' : total;
        }
        if (menuBadge) {
            menuBadge.style.display = 'inline-block';
            menuBadge.textContent = total > 99 ? '99+' : total;
        }
        if (trigger) trigger.classList.add('tem-notificacao');
    } else {
        if (badgeDot) {
            badgeDot.style.display = 'none';
            badgeDot.textContent = '';
        }
        if (menuBadge) {
            menuBadge.style.display = 'none';
            menuBadge.textContent = '';
        }
        if (trigger) trigger.classList.remove('tem-notificacao');
    }
}

function abrirNotificacoes() {
    const dropdown = document.getElementById('notificacoesDropdown');
    if (!dropdown) return;
    dropdown.classList.toggle('show');
    if (dropdown.classList.contains('show')) {
        carregarTudo();
    }
}

function fecharNotificacoes() {
    document.getElementById('notificacoesDropdown')?.classList.remove('show');
}

async function abrirNotificacao(id, link) {
    try {
        const token = localStorage.getItem('auth_token');
        await fetch(`/api/notificacoes/${id}/lida`, {
            method: 'PUT',
            headers: { 'Authorization': `Bearer ${token}` }
        });
        fecharNotificacoes();
        if (link && link !== '#') window.location.href = link;
        carregarTudo();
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
            await carregarTudo();
            mostrarNotificacaoInterna('Notificações marcadas como lidas!', 'success');
        }
    } catch (error) {
        console.error('Erro ao marcar todas como lidas:', error);
    }
}

async function limparMinhasNotificacoes(event) {
    try {
        const token = localStorage.getItem('auth_token');
        const confirmacao = await confirmarInternoNotif('🗑️ Deseja excluir TODAS as suas notificações do sistema?\n\n⚠️ Os lembretes de remarcação NÃO serão afetados.\n\nEsta ação não pode ser desfeita.');
        if (!confirmacao) return;
        
        const response = await fetch('/api/notificacoes/limpar-minhas', {
            method: 'DELETE',
            headers: { 
                'Authorization': `Bearer ${token}`,
                'Content-Type': 'application/json'
            }
        });
        const data = await response.json();
        
        if (data.success) {
            __notificacoesCache = [];
            await carregarTudo();
            mostrarNotificacaoInterna('Notificações excluídas com sucesso!', 'success');
        } else {
            throw new Error(data.error || 'Erro ao excluir');
        }
    } catch (error) {
        console.error('❌ Erro:', error);
        mostrarNotificacaoInterna(error.message, 'error');
    }
}

// Inicia o sistema de notificações APENAS se NÃO estiver em modo assinatura
if (!window.__MODO_ASSINATURA__ && !new URLSearchParams(window.location.search).get('assinatura')) {
    document.addEventListener('DOMContentLoaded', () => {
        setTimeout(() => iniciarSistemaNotificacoesUnificado(), 500);
    });

    window.addEventListener('beforeunload', () => {
        if (notificacoesInterval) clearInterval(notificacoesInterval);
    });
}

window.abrirNotificacoes = abrirNotificacoes;

window.abrirNotificacao = abrirNotificacao;

window.marcarTodasLidas = marcarTodasLidas;

window.limparMinhasNotificacoes = limparMinhasNotificacoes;

window.fecharNotificacoes = fecharNotificacoes;

window.mostrarNotificacaoInterna = mostrarNotificacaoInterna;

window.confirmarInternoNotif = confirmarInternoNotif;

window.abrirMenuNotificacoesSeguro = abrirMenuNotificacoesSeguro;

window.atualizarBadgeUnificado = atualizarBadgeUnificado;
