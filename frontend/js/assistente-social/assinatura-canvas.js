// frontend/js/assistente-social/assinatura-canvas.js (extraído de assistente-social.js)

// ============================================
// ASSINATURA DIGITAL (CANVAS TRADICIONAL)
// ============================================
function inicializarAssinatura() {
    const canvas = safeGet('assinaturaCanvas');
    if (!canvas || canvas.dataset.assinaturaInit === 'true') return;
    canvas.dataset.assinaturaInit = 'true';
    
    const state = assinaturaState;
    const container = canvas.parentElement;
    const placeholder = safeGet('assinaturaPlaceholder');
    
    function ajustarCanvas() {
        const rect = canvas.getBoundingClientRect();
        if (rect.width === 0 || rect.height === 0) { setTimeout(ajustarCanvas, 300); return; }
        const dpr = window.devicePixelRatio || 1;
        canvas.width = rect.width * dpr;
        canvas.height = rect.height * dpr;
        canvas.style.width = rect.width + 'px';
        canvas.style.height = rect.height + 'px';
        const ctx = canvas.getContext('2d');
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.scale(dpr, dpr);
        ctx.lineWidth = 2.5; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
        ctx.strokeStyle = '#7c3aed';
        state.ctx = ctx;
    }
    ajustarCanvas();
    window.addEventListener('resize', () => { if (!state.temAssinatura) ajustarCanvas(); });
    state.canvas = canvas;
    
    function getPos(e) {
        const rect = canvas.getBoundingClientRect();
        let cx, cy;
        if (e.touches && e.touches.length > 0) { cx = e.touches[0].clientX; cy = e.touches[0].clientY; }
        else if (e.changedTouches && e.changedTouches.length > 0) { cx = e.changedTouches[0].clientX; cy = e.changedTouches[0].clientY; }
        else { cx = e.clientX; cy = e.clientY; }
        return { x: cx - rect.left, y: cy - rect.top };
    }
    function iniciar(e) {
        e.preventDefault();
        state.desenhando = true;
        const p = getPos(e);
        state.lastX = p.x; state.lastY = p.y;
        state.temAssinatura = true;
        container.classList.add('ativa');
        if (placeholder) placeholder.classList.add('escondido');
    }
    function desenhar(e) {
        if (!state.desenhando) return;
        e.preventDefault();
        const p = getPos(e);
        state.ctx.beginPath();
        state.ctx.moveTo(state.lastX, state.lastY);
        state.ctx.lineTo(p.x, p.y);
        state.ctx.stroke();
        state.lastX = p.x; state.lastY = p.y;
    }
    function parar(e) {
        if (e && e.preventDefault) e.preventDefault();
        state.desenhando = false;
        container.classList.remove('ativa');
        salvarAssinaturaBase64();
    }
    canvas.addEventListener('touchstart', iniciar, { passive: false });
    canvas.addEventListener('touchmove', desenhar, { passive: false });
    canvas.addEventListener('touchend', parar, { passive: false });
    canvas.addEventListener('touchcancel', parar, { passive: false });
    canvas.addEventListener('mousedown', iniciar);
    canvas.addEventListener('mousemove', desenhar);
    canvas.addEventListener('mouseup', parar);
    canvas.addEventListener('mouseleave', () => { if (state.desenhando) parar(); });
}

function limparAssinatura() {
    const state = assinaturaState;
    if (!state.canvas || !state.ctx) return;
    const rect = state.canvas.getBoundingClientRect();
    state.ctx.clearRect(0, 0, rect.width, rect.height);
    state.temAssinatura = false;
    const ph = safeGet('assinaturaPlaceholder');
    if (ph) ph.classList.remove('escondido');
    const h = safeGet('assinaturaBase64');
    if (h) h.value = '';
}

function salvarAssinaturaBase64() {
    const state = assinaturaState;
    if (!state.canvas || !state.temAssinatura) return;
    try {
        const h = safeGet('assinaturaBase64');
        if (h) h.value = state.canvas.toDataURL('image/png');
    } catch (e) {}
}

function obterAssinaturaBase64() {
    const state = assinaturaState;
    if (!state || !state.temAssinatura) return '';
    try { return state.canvas.toDataURL('image/png'); } catch (e) { return ''; }
}
