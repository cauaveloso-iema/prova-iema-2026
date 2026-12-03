// frontend/js/gestao-geral/assinatura-canvas.js (extraído de gestao-geral.js)

// ============================================================================
// ====================== ASSINATURA DIGITAL (CANVAS) =========================
// ============================================================================
function inicializarAssinatura(modulo) {
    const canvas = safeGet(`${modulo}AssinaturaCanvas`);
    if (!canvas) {
        console.warn(`⚠️ Canvas de assinatura não encontrado para ${modulo}`);
        return;
    }
    if (canvas.dataset.assinaturaInit === 'true') return;
    canvas.dataset.assinaturaInit = 'true';

    const state = assinaturaState[modulo];
    const container = canvas.parentElement;
    const placeholder = safeGet(`${modulo}AssinaturaPlaceholder`);

    function ajustarCanvas() {
        const rect = canvas.getBoundingClientRect();
        if (rect.width === 0 || rect.height === 0) {
            setTimeout(ajustarCanvas, 300);
            return;
        }
        const dpr = window.devicePixelRatio || 1;
        canvas.width = rect.width * dpr;
        canvas.height = rect.height * dpr;
        canvas.style.width = rect.width + 'px';
        canvas.style.height = rect.height + 'px';
        const ctx = canvas.getContext('2d');
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.scale(dpr, dpr);
        ctx.lineWidth = 2.5;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.strokeStyle = '#1e3c72';
        state.ctx = ctx;
        state.larguraBase = rect.width;
        state.alturaBase = rect.height;
    }
    ajustarCanvas();

    window.addEventListener('resize', () => {
        if (!state.temAssinatura) ajustarCanvas();
    });

    state.canvas = canvas;

    function getPos(e) {
        const rect = canvas.getBoundingClientRect();
        let clientX, clientY;
        if (e.touches && e.touches.length > 0) {
            clientX = e.touches[0].clientX;
            clientY = e.touches[0].clientY;
        } else if (e.changedTouches && e.changedTouches.length > 0) {
            clientX = e.changedTouches[0].clientX;
            clientY = e.changedTouches[0].clientY;
        } else {
            clientX = e.clientX;
            clientY = e.clientY;
        }
        return { x: clientX - rect.left, y: clientY - rect.top };
    }

    function iniciar(e) {
        e.preventDefault();
        state.desenhando = true;
        const pos = getPos(e);
        state.lastX = pos.x;
        state.lastY = pos.y;
        state.temAssinatura = true;
        container.classList.add('ativa');
        if (placeholder) placeholder.classList.add('escondido');
    }

    function desenhar(e) {
        if (!state.desenhando) return;
        e.preventDefault();
        const pos = getPos(e);
        state.ctx.beginPath();
        state.ctx.moveTo(state.lastX, state.lastY);
        state.ctx.lineTo(pos.x, pos.y);
        state.ctx.stroke();
        state.lastX = pos.x;
        state.lastY = pos.y;
    }

    function parar(e) {
        if (e && e.preventDefault) e.preventDefault();
        state.desenhando = false;
        container.classList.remove('ativa');
        salvarAssinaturaBase64(modulo);
    }

    canvas.addEventListener('touchstart', iniciar, { passive: false });
    canvas.addEventListener('touchmove', desenhar, { passive: false });
    canvas.addEventListener('touchend', parar, { passive: false });
    canvas.addEventListener('touchcancel', parar, { passive: false });
    canvas.addEventListener('mousedown', iniciar);
    canvas.addEventListener('mousemove', desenhar);
    canvas.addEventListener('mouseup', parar);
    canvas.addEventListener('mouseleave', () => {
        if (state.desenhando) parar();
    });

    console.log(`✅ Assinatura inicializada para ${modulo}`);
}

function limparAssinatura(modulo) {
    const state = assinaturaState[modulo];
    if (!state || !state.canvas || !state.ctx) return;
    const rect = state.canvas.getBoundingClientRect();
    state.ctx.clearRect(0, 0, rect.width, rect.height);
    state.temAssinatura = false;
    const placeholder = safeGet(`${modulo}AssinaturaPlaceholder`);
    if (placeholder) placeholder.classList.remove('escondido');
    const hidden = safeGet(`${modulo}AssinaturaBase64`);
    if (hidden) hidden.value = '';
    console.log(`🧹 Assinatura ${modulo} limpa`);
}

function salvarAssinaturaBase64(modulo) {
    const state = assinaturaState[modulo];
    if (!state || !state.canvas || !state.temAssinatura) return;
    try {
        const dataURL = state.canvas.toDataURL('image/png');
        const hidden = safeGet(`${modulo}AssinaturaBase64`);
        if (hidden) hidden.value = dataURL;
        console.log(`💾 Assinatura ${modulo} salva (${Math.round(dataURL.length / 1024)} KB)`);
    } catch (e) {
        console.warn('Erro ao salvar assinatura:', e);
    }
}

function obterAssinaturaBase64(modulo) {
    const state = assinaturaState[modulo];
    if (!state || !state.temAssinatura) return '';
    try {
        return state.canvas.toDataURL('image/png');
    } catch (e) {
        return '';
    }
}

window.limparAssinatura = limparAssinatura;

window.inicializarAssinatura = inicializarAssinatura;

window.obterAssinaturaBase64 = obterAssinaturaBase64;
