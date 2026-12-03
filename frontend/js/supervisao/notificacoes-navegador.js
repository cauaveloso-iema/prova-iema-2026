// frontend/js/supervisao/notificacoes-navegador.js (extraído de supervisao.js)

// ============================================
// NOTIFICAÇÕES DO NAVEGADOR
// ============================================
async function solicitarPermissaoNotificacao() {
    if (!('Notification' in window)) return false;
    if (Notification.permission === 'granted') return true;
    if (Notification.permission === 'denied') return false;
    try {
        const permission = await Notification.requestPermission();
        atualizarStatusNotificacao();
        return permission === 'granted';
    } catch (e) { return false; }
}

function atualizarStatusNotificacao() {
    const el = safeGet('sinoNotifStatus');
    if (!el) return;
    if (!('Notification' in window)) {
        el.className = 'sino-notif-status inativo';
        el.innerHTML = '<i class="fas fa-bell-slash"></i> Não suportado';
        return;
    }
    if (Notification.permission === 'granted') {
        el.className = 'sino-notif-status ativo';
        el.innerHTML = '<i class="fas fa-bell"></i> Notificações ativas';
    } else if (Notification.permission === 'denied') {
        el.className = 'sino-notif-status inativo';
        el.innerHTML = '<i class="fas fa-bell-slash"></i> Notificações bloqueadas';
    } else {
        el.className = 'sino-notif-status inativo';
        el.innerHTML = '<i class="fas fa-bell-slash"></i> Notificações desativadas';
    }
}

function jaNotificou(id, tipo) { return localStorage.getItem(`notif_${tipo}_${id}`) === 'true'; }

function marcarComoNotificado(id, tipo) { localStorage.setItem(`notif_${tipo}_${id}`, 'true'); }

function limparNotificacoesAntigas() {
    if (!__lembretesAtuais) return;
    const idsAtivos = new Set();
    __lembretesAtuais.forEach(r => idsAtivos.add(r.id));
    Object.keys(localStorage).forEach(k => {
        if (k.startsWith('notif_')) {
            const idRem = k.split('_').pop();
            if (!idsAtivos.has(idRem)) localStorage.removeItem(k);
        }
    });
}

function calcularNivelAlerta(r) {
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

function enviarNotificacao(titulo, corpo, urgente = false, onClick = null) {
    if (!('Notification' in window)) return;
    if (Notification.permission !== 'granted') return;
    try {
        const notif = new Notification(titulo, {
            body: corpo, icon: '/icons/favicon.ico', badge: '/icons/favicon.ico',
            tag: urgente ? 'supervisao-urgente' : 'supervisao-lembrete',
            requireInteraction: urgente, vibrate: urgente ? [200, 100, 200] : [100]
        });
        if (onClick) notif.onclick = () => { window.focus(); onClick(); notif.close(); };
        if (!urgente) setTimeout(() => { try { notif.close(); } catch(e) {} }, 8000);
    } catch (e) {}
}

async function verificarLembretesNotificar() {
    if (!('Notification' in window)) return;
    if (Notification.permission !== 'granted') return;
    if (!__lembretesAtuais || __lembretesAtuais.length === 0) return;

    const agora = new Date();
    __lembretesAtuais.forEach(r => {
        const horario = r.horarioRemarcacao || '00:00';
        const dataRem = new Date(r.dataRemarcacao + 'T' + horario + ':00');
        const diffMin = Math.floor((dataRem - agora) / 60000);

        if (diffMin < 0 && !jaNotificou(r.id, 'atrasado')) {
            enviarNotificacao('⚠️ Atendimento ATRASADO',
                `${r.alunoNome} - ${r.tipoTarefaLabel}\nEra ${formatarDataBR(r.dataRemarcacao)} às ${r.horarioRemarcacao}`,
                true, () => abrirNotificacoes());
            marcarComoNotificado(r.id, 'atrasado');
            return;
        }
        if (diffMin > 0 && diffMin <= 30 && !jaNotificou(r.id, 'iminente')) {
            enviarNotificacao('🔔 Atendimento em 30 min!',
                `${r.alunoNome} - ${r.tipoTarefaLabel}\n${r.horarioRemarcacao} • ${r.alunoTurma}`,
                true, () => abrirNotificacoes());
            marcarComoNotificado(r.id, 'iminente');
            return;
        }
        if (diffMin > 30 && diffMin <= 120 && !jaNotificou(r.id, 'proximo')) {
            enviarNotificacao('⏰ Atendimento próximo',
                `${r.alunoNome} - ${r.tipoTarefaLabel}\nEm ${Math.floor(diffMin / 60)}h ${diffMin % 60}min`,
                false, () => abrirNotificacoes());
            marcarComoNotificado(r.id, 'proximo');
            return;
        }
        if (diffMin > 120 && diffMin <= 720 && !jaNotificou(r.id, 'hoje')) {
            enviarNotificacao('📅 Atendimento HOJE',
                `${r.alunoNome} - ${r.tipoTarefaLabel}\nHoje às ${r.horarioRemarcacao}`,
                false, () => abrirNotificacoes());
            marcarComoNotificado(r.id, 'hoje');
            return;
        }
        if (diffMin > 720 && diffMin <= 1440 && !jaNotificou(r.id, 'amanha')) {
            enviarNotificacao('📅 Atendimento AMANHÃ',
                `${r.alunoNome} - ${r.tipoTarefaLabel}\nAmanhã às ${r.horarioRemarcacao}`,
                false, () => abrirNotificacoes());
            marcarComoNotificado(r.id, 'amanha');
        }
    });
}

function atualizarBadgeComUrgencia() {
    const badge = safeGet('sinoBadge');
    const btn = safeGet('sinoBtn');
    if (!badge || !btn || !__lembretesAtuais || __lembretesAtuais.length === 0) return;
    const temUrgente = __lembretesAtuais.some(r => calcularNivelAlerta(r).urgente);
    if (temUrgente) {
        btn.classList.add('tem-novidade');
        badge.style.background = '#dc2626';
    } else {
        btn.classList.remove('tem-novidade');
        badge.style.background = '#ef4444';
    }
}

// ============================================================================
// LEMBRETES — COM CACHE DE 30s
// ============================================================================
async function carregarLembretes(forcar = false) {
    if (!forcar && Date.now() - __ultimoFetchLembretes < __CACHE_LEMBRETES_MS) return;

    try {
        const response = await fetch('/api/supervisao/remarcacoes/pendentes', {
            headers: { 'Authorization': `Bearer ${token}` }
        });
        const contentType = response.headers.get('content-type') || '';
        if (!response.ok || !contentType.includes('application/json')) {
            __lembretesAtuais = [];
            return;
        }
        const data = await response.json();
        __ultimoFetchLembretes = Date.now();

        if (data.success && Array.isArray(data.remarcacoes)) {
            __lembretesAtuais = data.remarcacoes;
            verificarLembretesNotificar();
            atualizarBadgeComUrgencia();
            limparNotificacoesAntigas();
        } else {
            __lembretesAtuais = [];
        }
    } catch (error) {
        __lembretesAtuais = [];
    }
}

window.carregarLembretes = carregarLembretes;
