// frontend/js/psicologia/cabecalho.js
// Funções globais extraídas de psicologia.js (continuam acessíveis pelo onclick do HTML).

async function carregarFotoPerfil() {
    try {
        const response = await fetch('/api/perfil/me', { headers: { 'Authorization': `Bearer ${token}` } });
        const data = await response.json();
        if (data.success && data.perfil?.fotoPerfil) {
            const avatar = safeGet('userAvatar');
            if (avatar) avatar.innerHTML = `<img src="${data.perfil.fotoPerfil}" alt="Foto">`;
        }
    } catch (error) {}
}

// ============================================
// 1. RELÓGIO EM TEMPO REAL
// ============================================
function atualizarRelogio() {
    const elTempo = document.getElementById('relogioTempoReal');
    const elData = document.getElementById('relogioData');
    if (!elTempo) return;
    const agora = new Date();
    elTempo.textContent = `${String(agora.getHours()).padStart(2, '0')}:${String(agora.getMinutes()).padStart(2, '0')}:${String(agora.getSeconds()).padStart(2, '0')}`;
    if (elData) {
        elData.textContent = agora.toLocaleDateString('pt-BR', { weekday: 'short', day: '2-digit', month: 'short', year: 'numeric' }).replace(/\./g, '').replace(/,/g, ' •');
    }
}

// ============================================
// 2. MENU DO USUÁRIO (Avatar)
// ============================================
function toggleUserMenu(event) {
    if (event) event.stopPropagation();
    const dropdown = document.getElementById('userDropdown');
    const chevron = document.getElementById('userChevron');
    if (dropdown) {
        const isShowing = dropdown.classList.contains('show');
        if (isShowing) {
            dropdown.classList.remove('show');
            if (chevron) chevron.style.transform = 'rotate(0deg)';
        } else {
            dropdown.classList.add('show');
            if (chevron) chevron.style.transform = 'rotate(180deg)';
        }
    }
}

// ============================================
// 4. BOAS-VINDAS E TURNO DINÂMICO
// ============================================
function atualizarBoasVindasETurno() {
    const userData = JSON.parse(localStorage.getItem('user_data') || '{}');
    const nomeEl = document.getElementById('headerNomeUsuario');
    if (nomeEl && userData.nome) nomeEl.textContent = userData.nome.split(' ')[0];
    const agora = new Date();
    const hora = agora.getHours();
    let turno = 'Matutino', icone = 'fa-sun text-warning';
    if (hora >= 12 && hora < 18) { turno = 'Vespertino'; icone = 'fa-cloud-sun text-warning'; }
    else if (hora >= 18 || hora < 5) { turno = 'Noturno'; icone = 'fa-moon text-primary'; }
    const turnoEl = document.getElementById('headerTurno');
    const iconeEl = document.getElementById('headerTurnoIcone');
    if (turnoEl) turnoEl.textContent = turno;
    if (iconeEl) iconeEl.className = `fas ${icone} me-1`;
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
    if (notifDropdown) { notifDropdown.classList.add('show'); notifDropdown.style.display = 'block'; }
    if (typeof carregarTudo === 'function') carregarTudo();
}

async function logout() {
    const confirmar = await confirm('Tem certeza que deseja sair do sistema?');
    if (confirmar) { localStorage.removeItem('auth_token'); localStorage.removeItem('user_data'); window.location.href = '/login.html'; }
}
