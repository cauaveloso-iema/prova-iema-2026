// frontend/js/aluno/escala-mobile.js (extraído de aluno.js)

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
