// frontend/js/index.js — arquivo principal do painel do professor
// Os módulos grandes ficam em frontend/js/professor/ e são carregados ANTES deste arquivo.

// ============================================
// ESTADO
// ============================================

// ============================================
// VARIÁVEIS GLOBAIS
// ============================================
let usuario = null;

let turmasProfessor = [];

let provaGerada = null;

let turmaParaExcluir = null;

let arquivosOriginaisParaRegeneracao = [];

let arquivosOriginaisBackup = [];

let editoresCKEditor = {};

let questaoAtualIndex = 0;

let provaParaCorrigir = null;

let alunoParaCorrigir = null;

let gabaritoProva = null;

let respostasAluno = null;

let provasOriginais = [];

let filtrosAtivos = {
    status: 'todos',
    dificuldade: 'todas',
    tipo: 'todos',
    turma: 'todas',
    busca: ''
};

// 🆕 Cache de eixos do professor
let eixosProfessorCache = null;

// 🆕 Cache de turmas do professor (com TTL)
let turmasProfessorCache = {
    dados: [],
    timestamp: 0,
    TTL: 30000 // 30 segundos
};

// ============================================
// UI-GERAL
// ============================================

// ============================================
// BOTÃO SCROLL TO BOTTOM (APARECE SÓ AO ROLAR)
// ============================================
function scrollToBottom() {
    const btn = document.getElementById('btnScrollToBottom');
    
    if (btn) {
        btn.style.transform = 'scale(0.9)';
        btn.style.background = 'linear-gradient(135deg, #10b981 0%, #059669 100%)';
        
        setTimeout(() => {
            btn.style.transform = 'scale(1.1)';
        }, 200);
        
        setTimeout(() => {
            btn.style.transform = 'scale(1)';
            btn.style.background = 'linear-gradient(135deg, #4f46e5 0%, #3730a3 100%)';
        }, 400);
    }
    
    window.scrollTo({
        top: document.body.scrollHeight,
        behavior: 'smooth'
    });
}

// ✅ Lógica que mostra/esconde a seta baseada no scroll
document.addEventListener('DOMContentLoaded', function() {
    const btn = document.getElementById('btnScrollToBottom');
    if (!btn) return;

    // Esconde o botão ao carregar a página
    btn.style.opacity = '0';
    btn.style.pointerEvents = 'none';
    btn.style.transition = 'all 0.3s ease';
    btn.style.transform = 'translateY(20px)';

    window.addEventListener('scroll', function() {
        const scrollY = window.scrollY || document.documentElement.scrollTop;
        const scrollHeight = document.documentElement.scrollHeight;
        const clientHeight = document.documentElement.clientHeight;
        
        // Mostra apenas se rolar mais de 200px para baixo
        // E esconde se estiver no final da página (opcional, mas melhora a UX)
        const estaNoFinal = (scrollY + clientHeight) >= (scrollHeight - 100);
        
        if (scrollY > 200 && !estaNoFinal) {
            btn.style.opacity = '1';
            btn.style.pointerEvents = 'auto';
            btn.style.transform = 'translateY(0)';
        } else {
            btn.style.opacity = '0';
            btn.style.pointerEvents = 'none';
            btn.style.transform = 'translateY(20px)';
        }
    }, { passive: true });
});

// ============================================
// DETECTAR SUPORTE A TEXT GRADIENT
// ============================================
function detectTextGradient() {
    const el = document.createElement('div');
    el.style.background = 'linear-gradient(black, black) text';
    const style = el.style;
    const supports = style.backgroundClip && style.backgroundClip.includes('text') ||
                   style.webkitBackgroundClip && style.webkitBackgroundClip.includes('text');
    
    if (!supports) {
        document.body.classList.add('no-textgradient');
    }
}

document.addEventListener('DOMContentLoaded', detectTextGradient);

function esconderLoading() {
    const loadingOverlay = document.getElementById('loading-overlay');
    if (loadingOverlay) {
        loadingOverlay.style.opacity = '0';
        setTimeout(() => {
            loadingOverlay.style.display = 'none';
        }, 300);
    }
}

function mostrarLoading(mensagem = 'Carregando...') {
    const loadingOverlay = document.getElementById('loading-overlay');
    if (loadingOverlay) {
        loadingOverlay.style.display = 'flex';
        loadingOverlay.style.opacity = '1';
        loadingOverlay.querySelector('p').textContent = mensagem;
    }
}

function formatFileSize(bytes) {
    if (bytes === 0) return '0 Bytes';
    
    const k = 1024;
    const sizes = ['Bytes', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
}

function mostrarAlerta(elementId, mensagem, tipo = 'info') {
    const mostrarAlertaGerala = document.getElementById(elementId);
    if (!mostrarAlertaGerala) {
        console.error('Elemento de mostrarAlertaGerala não encontrado:', elementId);
        return;
    }
    
    mostrarAlertaGerala.innerHTML = `
        <div style="display: flex; align-items: flex-start; gap: 10px;">
            <i class="fas fa-${tipo === 'success' ? 'check-circle' : tipo === 'error' ? 'exclamation-circle' : 'info-circle'}"></i>
            <div>
                <strong>${tipo === 'success' ? 'Sucesso!' : tipo === 'error' ? 'Erro!' : 'Informação'}</strong>
                <p style="margin: 5px 0 0 0;">${mensagem}</p>
            </div>
        </div>
    `;
    
    mostrarAlertaGerala.className = `mostrarAlertaGeral mostrarAlertaGeral-${tipo}`;
    mostrarAlertaGerala.style.display = 'block';
    
    if (tipo !== 'error') {
        setTimeout(() => {
            mostrarAlertaGerala.style.display = 'none';
        }, 5000);
    }
}

// ============================================================================
// 📦 HELPERS (com fallback seguro)
// ============================================================================
function mostrarModal(id) {
    const modal = document.getElementById(id);
    if (!modal) {
        console.warn(`⚠️ Modal não encontrado: "${id}"`);
        return;
    }
    modal.style.display = 'flex';
}

function fecharModal(id) {
    const modal = document.getElementById(id);
    if (!modal) {
        console.warn(`⚠️ Modal não encontrado: "${id}"`);
        return;
    }
    modal.style.display = 'none';
}

function mostrarAlertaGeral(mensagem, tipo = 'info') {
    const mostrarAlertaGerala = document.getElementById('mostrarAlertaGeralGeral');
    if (mostrarAlertaGerala) {
        mostrarAlertaGerala.innerHTML = `
            <div style="display: flex; align-items: center; gap: 10px;">
                <i class="fas fa-${tipo === 'success' ? 'check-circle' : tipo === 'error' ? 'exclamation-circle' : 'info-circle'}"></i>
                <div>${mensagem}</div>
            </div>
        `;
        mostrarAlertaGerala.className = `mostrarAlertaGeral mostrarAlertaGeral-${tipo}`;
        mostrarAlertaGerala.style.display = 'block';
        
        setTimeout(() => {
            mostrarAlertaGerala.style.display = 'none';
        }, 5000);
    } else {
        mostrarAlertaGeral(mensagem);
    }
}

window.fecharModal = fecharModal;

// ============================================
// PULL-TO-REFRESH
// ============================================
let touchStartY = 0;

let touchCurrentY = 0;

let isPulling = false;

const PULL_THRESHOLD = 600;

const TOP_TOLERANCE = 100;

document.addEventListener('touchstart', function(e) {
    if (window.scrollY <= TOP_TOLERANCE) {
        touchStartY = e.touches[0].clientY;
        isPulling = true;
    }
}, { passive: true });

document.addEventListener('touchmove', function(e) {
    if (!isPulling) return;
    
    touchCurrentY = e.touches[0].clientY;
    const pullDistance = touchCurrentY - touchStartY;
    
    if (pullDistance > 0) {
        if (pullDistance > 50) {
            mostrarIndicadorPull(pullDistance);
        }
        
        if (pullDistance > PULL_THRESHOLD) {
            e.preventDefault();
            atualizarPagina();
        }
    }
}, { passive: true });

document.addEventListener('touchend', function(e) {
    if (!isPulling) return;
    
    const pullDistance = touchCurrentY - touchStartY;
    
    if (pullDistance < PULL_THRESHOLD) {
        esconderIndicadorPull();
    }
    
    isPulling = false;
    touchStartY = 0;
    touchCurrentY = 0;
}, { passive: true });

function atualizarPagina() {
    mostrarMensagem('Atualizando página...');
    
    document.body.style.opacity = '0.7';
    document.body.style.transition = 'opacity 0.3s';
    
    setTimeout(() => {
        location.reload();
    }, 500);
}

function mostrarIndicadorPull(distancia) {
    let indicador = document.getElementById('pull-indicator');
    
    if (!indicador) {
        indicador = document.createElement('div');
        indicador.id = 'pull-indicator';
        indicador.style.cssText = `
            position: fixed;
            top: 0;
            left: 0;
            right: 0;
            background: #4f46e5;
            color: white;
            text-align: center;
            padding: 10px;
            font-size: 14px;
            z-index: 9999;
            transform: translateY(-100%);
            transition: transform 0.2s;
        `;
        indicador.innerHTML = '↓ Solte para atualizar';
        document.body.appendChild(indicador);
    }
    
    if (distancia > 50) {
        indicador.style.transform = 'translateY(0)';
    }
}

function esconderIndicadorPull() {
    const indicador = document.getElementById('pull-indicator');
    if (indicador) {
        indicador.style.transform = 'translateY(-100%)';
    }
}

function mostrarMensagem(texto) {
    const msg = document.createElement('div');
    msg.style.cssText = `
        position: fixed;
        top: 50%;
        left: 50%;
        transform: translate(-50%, -50%);
        background: #10b981;
        color: white;
        padding: 15px 30px;
        border-radius: 10px;
        font-weight: bold;
        z-index: 10000;
        box-shadow: 0 4px 12px rgba(0,0,0,0.2);
    `;
    msg.textContent = texto;
    document.body.appendChild(msg);
    
    setTimeout(() => msg.remove(), 1500);
}

// ============================================
// SISTEMA DE ESCALONAMENTO PROPORCIONAL - APENAS MOBILE
// ============================================
(function() {
    if (window.innerWidth > 768) {
        console.log('📐 Desktop detectado - escalonamento desativado');
        return;
    }
    
    console.log('📐 Inicializando sistema de escalonamento proporcional (mobile)...');
    
    function calcularEscalaMobile() {
        const width = window.innerWidth;
        const baseWidth = 768;
        let escala = Math.max(0.5, Math.min(1, width / baseWidth));
        
        if (width <= 320) escala = 0.55;
        else if (width <= 360) escala = 0.6;
        else if (width <= 400) escala = 0.65;
        else if (width <= 500) escala = 0.75;
        else if (width <= 600) escala = 0.85;
        else if (width <= 700) escala = 0.95;
        else escala = 1;
        
        return escala;
    }
    
    function aplicarEscalaMobile() {
        if (window.innerWidth > 768) return;
        
        const escala = calcularEscalaMobile();
        
        document.documentElement.style.setProperty('--scale-ratio', escala);
        document.documentElement.style.setProperty('--current-width', window.innerWidth);
        
        console.log(`📐 Mobile: escala ${escala.toFixed(2)} | largura: ${window.innerWidth}px`);
    }
    
    aplicarEscalaMobile();
    
    let timeout;
    window.addEventListener('resize', function() {
        clearTimeout(timeout);
        timeout = setTimeout(() => {
            if (window.innerWidth <= 768) {
                aplicarEscalaMobile();
            } else {
                document.documentElement.style.setProperty('--scale-ratio', '1');
                console.log('📐 Modo desktop - escala resetada');
            }
        }, 100);
    });
    
    window.addEventListener('orientationchange', function() {
        setTimeout(() => {
            if (window.innerWidth <= 768) {
                aplicarEscalaMobile();
            }
        }, 200);
    });
    
    console.log('✅ Sistema de escalonamento mobile ativo!');
    
})();

window.addEventListener('online', () => console.log('🌐 Online'));

window.addEventListener('offline', () => console.log('📴 Offline'));

window.fecharModal = fecharModal;

// ============================================
// NAVEGACAO
// ============================================

function mostrarTab(tabId) {
    if (event) {
        event.preventDefault();
        event.stopPropagation();
    }
    
    console.log(`📋 Mudando para tab: ${tabId}`);
    
    document.querySelectorAll('.tab-content').forEach(tab => {
        tab.classList.remove('active');
    });
    
    const tabElement = document.getElementById(tabId);
    if (tabElement) {
        tabElement.classList.add('active');
    }
    
    document.querySelectorAll('.content-tabs .content-tab').forEach(tab => {
        tab.classList.remove('active');
    });
    
    document.querySelectorAll('.sidebar .nav-item').forEach(tab => {
        tab.classList.remove('active');
    });
    
    const sidebarTab = document.querySelector(`.sidebar .nav-item[onclick*="${tabId}"]`);
    if (sidebarTab) {
        sidebarTab.classList.add('active');
    }
    
    const headerTab = document.querySelector(`.content-tabs .content-tab[onclick*="${tabId}"]`);
    if (headerTab) {
        headerTab.classList.add('active');
    }
    
    if (tabId === 'turmas') {
        setTimeout(() => {
            carregarTurmasProfessor();
        }, 100);
    } else if (tabId === 'minhas-provas') {
        setTimeout(() => {
            carregarProvasProfessor();
        }, 100);
    } else if (tabId === 'resultados-gerais') {
        setTimeout(() => {
            carregarResultadosGerais();
        }, 100);
    }
}

window.mostrarTab = mostrarTab;

// ============================================
// MOVER BOTÕES PARA O MENU MOBILE
// ============================================
(function() {
    function isMobile() {
        return window.innerWidth < 768;
    }
    
    function moverBotoesParaMenuMobile() {
        const mobile = isMobile();
        
        const btnAdaptar = document.querySelector('button[onclick*="abrirModalUploadAdaptarDocumento"]');
        const btnBaixarApp = document.querySelector('a[href*="drive.google.com"]');
        
        const menuContainer = document.querySelector('.professor-mobile-menu-items');
        
        if (!menuContainer) {
            console.log('⚠️ Menu mobile não encontrado');
            return;
        }
        
        if (mobile) {
            const jaExisteAdaptar = menuContainer.querySelector('.mobile-menu-item[data-original="adaptar"]');
            const jaExisteBaixar = menuContainer.querySelector('.mobile-menu-item[data-original="baixar"]');
            
            if (btnAdaptar && !jaExisteAdaptar) {
                const menuItemAdaptar = document.createElement('a');
                menuItemAdaptar.href = '#';
                menuItemAdaptar.className = 'mobile-menu-item';
                menuItemAdaptar.setAttribute('data-original', 'adaptar');
                menuItemAdaptar.innerHTML = `
                    <i class="fas fa-universal-access"></i>
                    <span>Adaptar Documento</span>
                `;
                menuItemAdaptar.onclick = function(e) {
                    e.preventDefault();
                    if (typeof abrirModalUploadAdaptarDocumento === 'function') {
                        abrirModalUploadAdaptarDocumento();
                    }
                    fecharMenuMobile();
                };
                
                const logoutBtn = menuContainer.querySelector('.mobile-logout-btn, .logout-item');
                if (logoutBtn) {
                    menuContainer.insertBefore(menuItemAdaptar, logoutBtn);
                } else {
                    menuContainer.appendChild(menuItemAdaptar);
                }
                
                btnAdaptar.style.display = 'none';
                console.log('📱 Botão "Adaptar Documento" movido para o menu mobile');
            }
            
            if (btnBaixarApp && !jaExisteBaixar) {
                const menuItemBaixar = document.createElement('a');
                menuItemBaixar.href = btnBaixarApp.href;
                menuItemBaixar.target = '_blank';
                menuItemBaixar.className = 'mobile-menu-item';
                menuItemBaixar.setAttribute('data-original', 'baixar');
                menuItemBaixar.innerHTML = `
                    <i class="fas fa-download"></i>
                    <span>Baixar App</span>
                `;
                menuItemBaixar.onclick = function() {
                    fecharMenuMobile();
                };
                
                const logoutBtn = menuContainer.querySelector('.mobile-logout-btn, .logout-item');
                if (logoutBtn) {
                    menuContainer.insertBefore(menuItemBaixar, logoutBtn);
                } else {
                    menuContainer.appendChild(menuItemBaixar);
                }
                
                btnBaixarApp.style.display = 'none';
                console.log('📱 Botão "Baixar App" movido para o menu mobile');
            }
            
        } else {
            if (btnAdaptar) {
                btnAdaptar.style.display = 'inline-flex';
            }
            
            if (btnBaixarApp) {
                btnBaixarApp.style.display = 'inline-flex';
            }
            
            const menuAdaptar = document.querySelector('.mobile-menu-item[data-original="adaptar"]');
            const menuBaixar = document.querySelector('.mobile-menu-item[data-original="baixar"]');
            
            if (menuAdaptar) menuAdaptar.remove();
            if (menuBaixar) menuBaixar.remove();
            
            console.log('💻 Botões restaurados no cabeçalho (desktop)');
        }
    }
    
    function fecharMenuMobile() {
        const mobileSidebar = document.getElementById('professorMobileSidebar');
        const mobileOverlay = document.getElementById('professorMobileOverlay');
        
        if (mobileSidebar) mobileSidebar.classList.remove('active');
        if (mobileOverlay) mobileOverlay.classList.remove('active');
        if (document.body) document.body.classList.remove('menu-aberto');
    }
    
    document.addEventListener('DOMContentLoaded', function() {
        setTimeout(moverBotoesParaMenuMobile, 500);
    });
    
    window.addEventListener('resize', function() {
        setTimeout(moverBotoesParaMenuMobile, 200);
    });
    
    window.addEventListener('load', function() {
        setTimeout(moverBotoesParaMenuMobile, 100);
    });
    
    window.fecharMenuMobile = fecharMenuMobile;
    
})();

window.mostrarTab = mostrarTab;

// ============================================
// MENU MOBILE
// ============================================
document.addEventListener('DOMContentLoaded', function() {
    const menuToggle = document.getElementById('professorMobileMenuToggle');
    const mobileSidebar = document.getElementById('professorMobileSidebar');
    const mobileOverlay = document.getElementById('professorMobileOverlay');
    const mobileClose = document.getElementById('professorMobileClose');
    
    if (menuToggle && mobileSidebar && mobileOverlay) {
        menuToggle.addEventListener('click', function() {
            mobileSidebar.classList.add('active');
            mobileOverlay.classList.add('active');
            document.body.classList.add('menu-aberto');
        });
        
        mobileOverlay.addEventListener('click', function() {
            mobileSidebar.classList.remove('active');
            mobileOverlay.classList.remove('active');
            document.body.classList.remove('menu-aberto');
        });
        
        if (mobileClose) {
            mobileClose.addEventListener('click', function() {
                mobileSidebar.classList.remove('active');
                mobileOverlay.classList.remove('active');
                document.body.classList.remove('menu-aberto');
            });
        }
    }
    
    function atualizarMenuMobile() {
        const userData = JSON.parse(localStorage.getItem('user_data') || '{}');
        const mobileNome = document.getElementById('mobileProfessorNome');
        const mobileEmail = document.getElementById('mobileProfessorEmail');
        
        if (mobileNome) mobileNome.textContent = userData.nome || 'Professor';
        if (mobileEmail) mobileEmail.textContent = userData.email || 'carregando...';
    }
    
    atualizarMenuMobile();
    
    window.addEventListener('storage', function(e) {
        if (e.key === 'user_data') {
            atualizarMenuMobile();
        }
    });
});

function mostrarTabMobile(tabId) {
    const mobileSidebar = document.getElementById('professorMobileSidebar');
    const mobileOverlay = document.getElementById('professorMobileOverlay');
    
    if (mobileSidebar && mobileOverlay) {
        mobileSidebar.classList.remove('active');
        mobileOverlay.classList.remove('active');
        document.body.classList.remove('menu-aberto');
    }
    
    if (typeof mostrarTab === 'function') {
        mostrarTab(tabId);
    }
}

// ============================================
// NOTIFICACOES
// ============================================

// ============================================
// SISTEMA DE NOTIFICAÇÕES DO PROFESSOR
// ============================================
let notificacoesInterval;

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
    
    const userData = JSON.parse(localStorage.getItem('user_data') || '{}');
    const isAdmin = userData.role === 'admin' || userData.role === 'super_admin';
    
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
            <div class="notificacao-item ${classeLida}" style="position: relative; padding-right: ${isAdmin ? '40px' : '15px'};">
                <div onclick="abrirNotificacao('${notif._id}', '${notif.link || '#'}')" style="display: flex; gap: 12px; flex: 1; cursor: pointer;">
                    <div class="notificacao-icone" style="background: ${notif.cor || '#0d6efd'};">
                        ${notif.icone || '📋'}
                    </div>
                    <div class="notificacao-conteudo">
                        <div class="notificacao-titulo">${String(notif.titulo).replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';')}</div>
                        <div class="notificacao-mensagem">${String(notif.mensagem).replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';')}</div>
                        <div class="notificacao-tempo">
                            <i class="far fa-clock"></i> ${tempoTexto}
                        </div>
                    </div>
                </div>
                
                ${isAdmin ? `
                <button onclick="if(window.admin) admin.excluirNotificacao('${notif._id}')" style="
                    position: absolute;
                    top: 50%;
                    right: 10px;
                    transform: translateY(-50%);
                    background: #fee2e2;
                    color: #dc2626;
                    border: none;
                    border-radius: 6px;
                    width: 30px;
                    height: 30px;
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    cursor: pointer;
                    font-size: 1rem;
                    opacity: 0.6;
                    transition: all 0.2s;
                " onmouseover="this.style.opacity='1'; this.style.background='#fecaca'" 
                   onmouseout="this.style.opacity='0.6'; this.style.background='#fee2e2'"
                   title="Excluir notificação">
                    <i class="fas fa-trash"></i>
                </button>
                ` : ''}
            </div>
        `;
    });
    
    lista.innerHTML = html;
}

async function limparMinhasNotificacoes() {
    const btn = document.querySelector('.notificacao-footer button');
    
    try {
        const token = localStorage.getItem('auth_token');
        
        const confirmacao = await confirm('🗑️ Deseja excluir TODAS as suas notificações?\n\nEsta ação não pode ser desfeita.');
        
        if (!confirmacao) return;
        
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
            
            if (typeof showToast === 'function') {
                showToast(`✅ ${data.message || 'Notificações excluídas com sucesso!'}`, 'success');
            } else {
                console.log(`✅ ${data.message || 'Notificações excluídas com sucesso!'}`);
            }
        } else {
            throw new Error(data.error || 'Erro ao excluir notificações');
        }
        
    } catch (error) {
        console.error('❌ Erro:', error);
        if (typeof showToast === 'function') {
            showToast('❌ ' + error.message, 'error');
        } else {
            console.error('❌ ' + error.message);
        }
    } finally {
        if (btn) {
            btn.innerHTML = '<i class="fas fa-trash"></i> Limpar todas';
            btn.disabled = false;
        }
    }
}

function abrirNotificacoes() {
    const dropdown = document.getElementById('notificacoesDropdown');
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

function verTodasNotificacoes(event) {
    event.preventDefault();
    event.stopPropagation();
    
    console.log('🔍 Redirecionando para página de notificações...');
    
    const userData = JSON.parse(localStorage.getItem('user_data') || '{}');
    const role = userData.role || 'aluno';
    
    window.location.href = 'notificacoes.html';
}

window.addEventListener('beforeunload', function() {
    if (notificacoesInterval) {
        clearInterval(notificacoesInterval);
    }
});

// ============================================
// AUTH
// ============================================

async function verificarAutenticacao() {
    const token = localStorage.getItem('auth_token');
    const userData = localStorage.getItem('user_data');
    
    if (!token) {
        console.log('❌ Nenhum token encontrado, redirecionando para login...');
        window.location.href = 'login.html';
        return false;
    }
    
    try {
        const response = await fetch('/api/auth/me', {
            headers: {
                'Authorization': `Bearer ${token}`
            }
        });
        
        if (response.status === 401) {
            console.log('❌ Token inválido ou expirado');
            localStorage.clear();
            window.location.href = 'login.html';
            return false;
        }
        
        const data = await response.json();
        
        if (data.success) {
            usuario = data.user;
            localStorage.setItem('user_data', JSON.stringify(data.user));
            
            // 🆕 Limpar caches quando o usuário é identificado
            limparCacheTurmasProfessor();
            eixosProfessorCache = null;
            
            if (usuario.role !== 'professor' && usuario.role !== 'admin') {
                console.log('❌ Acesso negado - Não é professor');
                window.location.href = usuario.role === 'aluno' ? 'aluno.html' : 'login.html';
                return false;
            }
            
            return true;
        } else {
            throw new Error(data.error || 'Erro na autenticação');
        }
        
    } catch (error) {
        console.error('Erro na verificação de autenticação:', error);
        localStorage.clear();
        window.location.href = 'login.html';
        return false;
    }
}

async function carregarDadosProfessor() {
    try {
        mostrarLoading('Verificando autenticação...');
        const autenticado = await verificarAutenticacao();
        if (!autenticado) return;
        
        atualizarInterfaceProfessor();
        await carregarTurmasProfessor();
        
        esconderLoading();
        
    } catch (error) {
        console.error('Erro ao carregar dados:', error);
        mostrarAlerta('mostrarAlertaGeralProva', '❌ Erro ao carregar dados. Tente recarregar a página.', 'error');
        esconderLoading();
    }
}

function atualizarInterfaceProfessor() {
    try {
        const professorNomeEl = document.getElementById('professorNome');
        if (professorNomeEl) {
            professorNomeEl.textContent = usuario.nome;
        }
        
        const professorEmailEl = document.getElementById('professorEmail');
        if (professorEmailEl) {
            professorEmailEl.textContent = usuario.email;
        }
        
        const professorEixoEl = document.getElementById('professorEixo');
        if (professorEixoEl) {
            console.log('🎯 Eixo detectado:', usuario.eixo);
            
            const eixoConfig = {
                'natureza': { 
                    texto: '🔬 Eixo Natureza e Matemática',
                    classe: 'eixo-natureza'
                },
                'humanas': { 
                    texto: '🏛️ Eixo Humanas',
                    classe: 'eixo-humanas'
                },
                'linguagens': { 
                    texto: '🎭 Eixo Linguagens',
                    classe: 'eixo-linguagens'
                },
                'desenvolvimento': { 
                    texto: '💻 Desenvolvimento de Sistemas',
                    classe: 'eixo-desenvolvimento'
                },
                'redes': { 
                    texto: '🌐 Redes de Computadores',
                    classe: 'eixo-redes'
                },
                'gestao': { 
                    texto: '📊 Gestão e Negócios',
                    classe: 'eixo-gestao'
                },
                'producao': { 
                    texto: '🎬 Produção Cultural e Design',
                    classe: 'eixo-producao'
                },
                'turismo': { 
                    texto: '✈️ Turismo, Hospitalidade e Lazer',
                    classe: 'eixo-turismo'
                },
                'ambiente': { 
                    texto: '🌱 Ambiente e Saúde',
                    classe: 'eixo-ambiente'
                }
            };
            
            if (usuario.eixo && eixoConfig[usuario.eixo]) {
                const config = eixoConfig[usuario.eixo];
                professorEixoEl.textContent = config.texto;
                professorEixoEl.className = `eixo-badge ${config.classe}`;
                console.log('✅ Eixo atualizado:', config.texto, 'com classe', config.classe);
            } else if (usuario.eixo) {
                professorEixoEl.textContent = `📌 Eixo ${usuario.eixo}`;
                professorEixoEl.className = 'eixo-badge eixo-generico';
            } else {
                professorEixoEl.textContent = '❓ Eixo não definido';
                professorEixoEl.className = 'eixo-badge eixo-generico';
            }
        }
        
    } catch (error) {
        console.error('❌ Erro ao atualizar interface:', error);
    }
}

function logout() {
    // 🆕 Limpar caches antes do logout
    limparCacheTurmasProfessor();
    eixosProfessorCache = null;
    
    localStorage.removeItem('auth_token');
    localStorage.removeItem('user_data');
    sessionStorage.removeItem('auth_token');
    sessionStorage.removeItem('user_data');
    window.location.href = 'login.html';
}

// ============================================
// CARREGAR FOTO DE PERFIL NA SIDEBAR
// ============================================
async function carregarFotoPerfilSidebar() {
    try {
        const token = localStorage.getItem('auth_token');
        if (!token) {
            console.log('❌ Token não encontrado');
            return;
        }
        
        console.log('🔍 Buscando foto de perfil...');
        
        const response = await fetch('/api/perfil/me', {
            headers: { 'Authorization': `Bearer ${token}` }
        });
        
        if (!response.ok) {
            console.error('❌ Erro ao buscar perfil:', response.status);
            return;
        }
        
        const data = await response.json();
        
        console.log('📸 Dados do perfil recebidos:', {
            temFoto: !!data.perfil?.fotoPerfil,
            fotoLength: data.perfil?.fotoPerfil?.length || 0
        });
        
        if (data.success && data.perfil) {
            const imgElement = document.getElementById('professorFotoPerfil');
            const iconElement = document.getElementById('professorAvatarIcon');
            
            if (imgElement && iconElement) {
                if (data.perfil.fotoPerfil && data.perfil.fotoPerfil.startsWith('data:image')) {
                    imgElement.src = data.perfil.fotoPerfil;
                    imgElement.style.display = 'block';
                    iconElement.style.display = 'none';
                    console.log('✅ Foto de perfil carregada com sucesso!');
                } else {
                    imgElement.style.display = 'none';
                    iconElement.style.display = 'block';
                    console.log('📸 Nenhuma foto cadastrada, usando ícone padrão');
                }
            }
        }
        
    } catch (error) {
        console.error('❌ Erro ao carregar foto:', error);
    }
}

async function atualizarDadosProfessor() {
    try {
        const token = localStorage.getItem('auth_token');
        if (!token) return;
        
        const response = await fetch('/api/auth/me', {
            headers: { 'Authorization': `Bearer ${token}` }
        });
        
        const data = await response.json();
        
        if (data.success) {
            const usuario = data.user;
            
            document.getElementById('professorNome').textContent = usuario.nome;
            document.getElementById('professorEmail').textContent = usuario.email;
            
            const eixoConfig = {
                'natureza': { texto: '🔬 Eixo Natureza e Matemática', classe: 'eixo-natureza' },
                'humanas': { texto: '🏛️ Eixo Humanas', classe: 'eixo-humanas' },
                'linguagens': { texto: '🎭 Eixo Linguagens', classe: 'eixo-linguagens' },
                'desenvolvimento': { texto: '💻 Desenvolvimento de Sistemas', classe: 'eixo-desenvolvimento' },
                'gestao': { texto: '📊 Gestão e Negócios', classe: 'eixo-gestao' },
                'producao': { texto: '🎬 Produção Cultural e Design', classe: 'eixo-producao' },
                'turismo': { texto: '✈️ Turismo, Hospitalidade e Lazer', classe: 'eixo-turismo' },
                'ambiente': { texto: '🌱 Ambiente e Saúde', classe: 'eixo-ambiente' }
            };
            
            const eixoElement = document.getElementById('professorEixo');
            if (usuario.eixo && eixoConfig[usuario.eixo]) {
                eixoElement.textContent = eixoConfig[usuario.eixo].texto;
                eixoElement.className = `eixo-badge ${eixoConfig[usuario.eixo].classe}`;
            }
        }
        
    } catch (error) {
        console.error('Erro ao atualizar dados:', error);
    }
}

document.addEventListener('DOMContentLoaded', function() {
    atualizarDadosProfessor();
    
    setTimeout(() => {
        carregarFotoPerfilSidebar();
    }, 500);
});

setInterval(async () => {
    const token = localStorage.getItem('auth_token');
    if (token) {
        try {
            await fetch('/api/auth/me', {
                headers: { 'Authorization': `Bearer ${token}` }
            });
        } catch (error) {
            console.log('Sessão expirada');
        }
    }
}, 5 * 60 * 1000);

// ============================================
// SERVICE-WORKER
// ============================================

// ============================================
// SERVICE WORKER
// ============================================
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js')
      .then(registration => {
        console.log('✅ Service Worker registrado:', registration.scope);
      })
      .catch(error => {
        console.log('❌ Service Worker falhou:', error);
      });
  });
}

// ============================================
// INIT
// ============================================

// ============================================
// INICIALIZAÇÃO PRINCIPAL
// ============================================

document.addEventListener('DOMContentLoaded', function() {

    setTimeout(inicializarFiltrosCompletos, 500);

    console.log('🚀 Dashboard do Professor - Carregando...');

    


    
    const btnLogout = document.getElementById('btnLogout');

    if (btnLogout) {
        btnLogout.addEventListener('click', logout);
    }

    
    const tabs = document.querySelectorAll('.tab');

    tabs.forEach(tab => {
        tab.addEventListener('click', function() {
            const tabId = this.getAttribute('onclick').match(/'([^']+)'/)[1];
            mostrarTab(tabId);
        });
    });

    
    document.querySelectorAll('.modal').forEach(modal => {
        modal.addEventListener('click', function(e) {
            if (e.target === this) {
                this.style.display = 'none';
            }
        });
    });

    
    document.querySelectorAll('.modal-close').forEach(btn => {
        btn.addEventListener('click', function() {
            this.closest('.modal').style.display = 'none';
        });
    });

    
    carregarDadosProfessor();


    setTimeout(async () => {
        // 🔥 Carrega eixos + turmas em paralelo (usa rota do professor)
        await Promise.all([
            carregarEixosProfessor(),
            carregarTurmasProfessor()
        ]);
        console.log('✅ Eixos e turmas carregados no bootstrap');
    }, 500);


    setTimeout(() => {
        carregarEixosParaSelect();
    }, 1000);

    
    setTimeout(esconderLoading, 5000);
});

// ============================================
// PROTECOES
// ============================================

// ============================================
// 🛡️ PROTEÇÃO CONTRA alert() E confirm() NATIVOS
// ============================================
(function protegerContraAlertEConfirmNativos() {
    let __mostrarAlertaGeralaEmProgresso = false;
    
    window.mostrarAlertaGeral = function(mensagem) {
        if (__mostrarAlertaGeralaEmProgresso) return;
        __mostrarAlertaGeralaEmProgresso = true;
        
        try {
            const isWebView = /wv|WebView|Android.*Version\/[\d.]+.*Chrome/i.test(navigator.userAgent) ||
                            (typeof window.AppInventor !== 'undefined');
            
            if (typeof window.mostrarAlertaGeral === 'function') {
                window.mostrarAlertaGeral(String(mensagem), 'info');
                return;
            }
            if (typeof window.mostrarAlerta === 'function') {
                window.mostrarAlerta('mostrarAlertaGeralGeral', String(mensagem), 'info');
                return;
            }
            
            if (!isWebView) {
                console.log('%c[ALERT] ' + mensagem, 'background:#4f46e5;color:white;padding:4px 8px;border-radius:4px;');
                return;
            }
            
            const modal = document.createElement('div');
            modal.style.cssText = `position:fixed;top:0;left:0;width:100%;height:100%;
                background:rgba(0,0,0,0.6);display:flex;align-items:center;
                justify-content:center;z-index:999999;padding:20px;box-sizing:border-box;`;
            modal.innerHTML = `
                <div style="background:white;border-radius:16px;padding:25px;max-width:380px;
                            width:100%;box-shadow:0 20px 60px rgba(0,0,0,0.3);text-align:center;">
                    <div style="font-size:48px;margin-bottom:15px;">ℹ️</div>
                    <p style="margin:0 0 20px;color:#374151;font-size:15px;
                            line-height:1.5;white-space:pre-line;">${String(mensagem)}</p>
                    <button onclick="this.closest('div').parentElement.remove()"
                            style="width:100%;padding:12px;background:#4f46e5;color:white;
                                border:none;border-radius:10px;font-size:14px;
                                font-weight:600;cursor:pointer;">OK</button>
                </div>
            `;
            document.body.appendChild(modal);
        } finally {
            __mostrarAlertaGeralaEmProgresso = false;
        }
    };
    
    const confirmOriginal = window.confirm;
    const jaSobrescrito = !confirmOriginal.toString().includes('[native code]');
    
    if (!jaSobrescrito) {
        window.confirm = function(mensagem) {
            console.warn('⚠️ confirm() nativo — usando fallback');
            return true;
        };
    }
    
    console.log('🛡️ [Proteção] mostrarAlertaGeral() e confirm() blindados (professor)');
})();