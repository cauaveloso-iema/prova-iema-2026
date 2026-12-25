// frontend/js/protagonismo/cabecalho.js (extraído de protagonismo.js)

// ============================================
// FOTO DE PERFIL
// ============================================
async function carregarFotoPerfil() {
    try {
        const response = await fetch('/api/perfil/me', {
            headers: { 'Authorization': `Bearer ${token}` }
        });
        const data = await response.json();
        if (data.success && data.perfil?.fotoPerfil) {
            const avatar = safeGet('userAvatar');
            if (avatar) avatar.innerHTML = `<img src="${data.perfil.fotoPerfil}" alt="Foto">`;
        }
    } catch (error) {
        console.error('Erro ao carregar foto:', error);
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
    const body = document.body;

    if (dropdown) {
        const isShowing = dropdown.classList.contains('show');
        if (isShowing) {
            dropdown.classList.remove('show');
            body.classList.remove('menu-user-aberto');
            if (chevron) chevron.style.transform = 'rotate(0deg)';
        } else {
            dropdown.classList.add('show');
            // Só aplica overlay no mobile
            if (window.innerWidth <= 768) {
                body.classList.add('menu-user-aberto');
            }
            if (chevron) chevron.style.transform = 'rotate(180deg)';
        }
    }
}

// Fecha o menu ao clicar fora
document.addEventListener('click', function (event) {
    const container = document.getElementById('userMenuContainer');
    const dropdown = document.getElementById('userDropdown');
    const chevron = document.getElementById('userChevron');

    if (container && !container.contains(event.target)) {
        if (dropdown) dropdown.classList.remove('show');
        if (chevron) chevron.style.transform = 'rotate(0deg)';
        document.body.classList.remove('menu-user-aberto');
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

    atualizarFaixaMobile(userData.nome, turno, icone);
}

// Faixa de boas-vindas e turno, visível só no celular (ver protagonismo.css)
function atualizarFaixaMobile(nome, turno, icone) {
    const header = document.querySelector('.header-top');
    if (!header) return;

    let faixa = document.getElementById('boasVindasMobile');
    if (!faixa) {
        faixa = document.createElement('div');
        faixa.id = 'boasVindasMobile';
        faixa.innerHTML = '<strong></strong><span><i></i> <span></span></span>';
        header.insertAdjacentElement('afterend', faixa);
    }

    const primeiroNome = (nome || '').trim().split(' ')[0];
    faixa.querySelector('strong').textContent =
        primeiroNome ? `Bem-vindo(a), ${primeiroNome}!` : 'Bem-vindo(a)!';
    faixa.querySelector('i').className = `fas ${icone} me-1`;
    faixa.querySelector('span span').textContent = `Turno ${turno}`;
}

document.addEventListener('DOMContentLoaded', () => {
    atualizarBoasVindasETurno();
    setInterval(atualizarBoasVindasETurno, 60000);
});