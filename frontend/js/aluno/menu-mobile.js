// frontend/js/aluno/menu-mobile.js (extraído de aluno.js)

// ========== FUNÇÕES DO MENU MOBILE ==========
(function() {
    function initMenuMobile() {
        const fabBtn = document.getElementById('fabMenuBtn');
        const bottomSheet = document.getElementById('bottomSheet');
        const sheetOverlay = document.getElementById('sheetOverlay');
        const closeSheetBtn = document.getElementById('closeSheetBtn');
        
        function openBottomSheet() {
            if (bottomSheet) bottomSheet.classList.add('open');
            if (sheetOverlay) sheetOverlay.classList.add('active');
        }
        
        function closeBottomSheet() {
            if (bottomSheet) bottomSheet.classList.remove('open');
            if (sheetOverlay) sheetOverlay.classList.remove('active');
        }
        
        if (fabBtn) fabBtn.addEventListener('click', openBottomSheet);
        if (closeSheetBtn) closeSheetBtn.addEventListener('click', closeBottomSheet);
        if (sheetOverlay) sheetOverlay.addEventListener('click', closeBottomSheet);
        
        console.log('✅ Menu mobile inicializado');
    }
    
    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', initMenuMobile);
    } else {
        initMenuMobile();
    }
})();

// ========== LOGOUT MOBILE ==========
const logoutMobileBtn = document.getElementById('logoutMobileBtn');

if (logoutMobileBtn) {
    logoutMobileBtn.addEventListener('click', function() {
        localStorage.clear();
        sessionStorage.clear();
        window.location.href = 'login.html';
    });
}

// ============================================
// CORREÇÃO DO MENU MOBILE - VERSÃO FUNCIONAL
// ============================================
(function() {
    function aplicarMenuMobile() {
        const isMobile = window.innerWidth < 768;
        
        const headerActions = document.querySelector('.aluno-header > div:last-child');
        const btnLogout = document.getElementById('btnLogout');
        const fabMenu = document.getElementById('fabMenuContainer');
        
        if (isMobile) {
            if (headerActions) {
                headerActions.style.setProperty('display', 'none', 'important');
            }
            if (btnLogout) {
                btnLogout.style.setProperty('display', 'none', 'important');
            }
            if (fabMenu) {
                fabMenu.style.setProperty('display', 'block', 'important');
            }
            console.log('📱 Modo mobile ativado - Header oculto, menu FAB visível (direita)');
        } else {
            if (headerActions) {
                headerActions.style.setProperty('display', 'flex', 'important');
            }
            if (btnLogout) {
                btnLogout.style.setProperty('display', 'flex', 'important');
            }
            if (fabMenu) {
                fabMenu.style.setProperty('display', 'none', 'important');
            }
            console.log('💻 Modo desktop ativado - Header visível, menu FAB oculto');
        }
    }
    
    aplicarMenuMobile();
    window.addEventListener('resize', aplicarMenuMobile);
    window.addEventListener('DOMContentLoaded', aplicarMenuMobile);
    setTimeout(aplicarMenuMobile, 100);
    setTimeout(aplicarMenuMobile, 500);
})();
