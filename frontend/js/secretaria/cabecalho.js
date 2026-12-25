// frontend/js/secretaria/cabecalho.js (extraído de secretaria.js)

async function carregarFotoPerfil() {
    const avatar = document.getElementById('userAvatar');
    if (!avatar) return;
    const mostrarFoto = (url) => {
        avatar.innerHTML = `<img src="${url}" alt="Foto" style="width:100%;height:100%;object-fit:cover;border-radius:50%;">`;
    };

    // sem foto, mostra as iniciais (igual à Gestão ADM)
    const userData = JSON.parse(localStorage.getItem('user_data') || '{}');
    if (userData.fotoPerfil) {
        mostrarFoto(userData.fotoPerfil);
    } else if (userData.nome) {
        const span = document.createElement('span');
        span.textContent = userData.nome.trim().split(/\s+/).map(n => n[0]).join('').substring(0, 2).toUpperCase();
        avatar.replaceChildren(span);
    }

    try {
        const response = await fetch('/api/perfil/me', {
            headers: { 'Authorization': `Bearer ${localStorage.getItem('auth_token')}` }
        });
        const data = await response.json();
        if (data.success && data.perfil?.fotoPerfil) mostrarFoto(data.perfil.fotoPerfil);
    } catch (error) {
        console.warn('Não foi possível carregar a foto do perfil:', error.message);
    }
}

// ============================================
// 1. RELÓGIO EM TEMPO REAL
// ============================================
function atualizarRelogio() {
    const elTempo = document.getElementById('relogioTempoReal');
    const elData = document.getElementById('relogioData');
    if (!elTempo) return;

    const agora = new Date();
    const horas = String(agora.getHours()).padStart(2, '0');
    const minutos = String(agora.getMinutes()).padStart(2, '0');
    const segundos = String(agora.getSeconds()).padStart(2, '0');

    elTempo.textContent = `${horas}:${minutos}:${segundos}`;

    if (elData) {
        const dataFormatada = agora.toLocaleDateString('pt-BR', {
            weekday: 'short', day: '2-digit', month: 'short', year: 'numeric'
        });
        elData.textContent = dataFormatada.replace(/\./g, '').replace(/,/g, ' •');
    }
}

setInterval(atualizarRelogio, 1000);

atualizarRelogio();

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

document.addEventListener('click', function (event) {
    const container = document.getElementById('userMenuContainer');
    const dropdown = document.getElementById('userDropdown');
    const chevron = document.getElementById('userChevron');

    if (container && !container.contains(event.target)) {
        if (dropdown) dropdown.classList.remove('show');
        if (chevron) chevron.style.transform = 'rotate(0deg)';
    }
});

// ============================================
// 4. BOAS-VINDAS E TURNO DINÂMICO
// ============================================
function atualizarBoasVindasETurno() {
    const userData = JSON.parse(localStorage.getItem('user_data') || '{}');
    const nomeEl = document.getElementById('headerNomeUsuario');
    if (nomeEl && userData.nome) {
        nomeEl.textContent = userData.nome.split(' ')[0];
    }

    const agora = new Date();
    const hora = agora.getHours();
    let turno = 'Matutino';
    let icone = 'fa-sun text-warning';

    if (hora >= 12 && hora < 18) {
        turno = 'Vespertino';
        icone = 'fa-cloud-sun text-warning';
    } else if (hora >= 18 || hora < 5) {
        turno = 'Noturno';
        icone = 'fa-moon text-primary';
    }

    const turnoEl = document.getElementById('headerTurno');
    const iconeEl = document.getElementById('headerTurnoIcone');

    if (turnoEl) turnoEl.textContent = turno;
    if (iconeEl) iconeEl.className = `fas ${icone} me-1`;
}

document.addEventListener('DOMContentLoaded', () => {
    carregarFotoPerfil();
    atualizarBoasVindasETurno();
    setInterval(atualizarBoasVindasETurno, 60000);
});