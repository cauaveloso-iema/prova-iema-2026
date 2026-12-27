// frontend/js/assistente-social/assinatura-remota.js (extraído de assistente-social.js)

// ============================================================================
// 📱 MODO ASSINATURA (via URL ?assinatura=UUID)
// ============================================================================
async function mostrarTelaAssinatura(sessaoId) {
    document.querySelectorAll('.header-top, .card, .container > *').forEach(el => {
        if (el && !el.id?.includes('content')) el.style.display = 'none';
    });
    
    let container = safeGet('telaAssinaturaContainer');
    if (!container) {
        container = document.createElement('div');
        container.id = 'telaAssinaturaContainer';
        document.body.innerHTML = '';
        document.body.appendChild(container);
    }
    
    container.innerHTML = `
        <div style="min-height: 100vh; background: #f0f4f8; padding: 10px; display: flex; flex-direction: column; box-sizing: border-box; overflow-y: auto;">
            <div style="max-width: 800px; width: 100%; margin: 0 auto; display: flex; flex-direction: column; flex: 1; min-height: 0;">
                <div style="background: linear-gradient(135deg, #8b5cf6, #7c3aed); color: white; padding: 12px 20px; border-radius: 16px 16px 0 0; text-align: center; flex-shrink: 0;">
                    <h1 style="font-size: 18px; margin: 0; display: flex; align-items: center; justify-content: center; gap: 10px;">
                        <i class="fas fa-signature"></i> Assinatura Digital - Assistente Social
                    </h1>
                </div>
                <div id="telaAssinaturaInfo" style="background: white; padding: 15px; border-left: 4px solid #8b5cf6; flex-shrink: 0; max-height: 40vh; overflow-y: auto;">
                    <div style="text-align: center; padding: 20px;">
                        <div style="width: 30px; height: 30px; border: 4px solid #e2e8f0; border-top-color: #8b5cf6; border-radius: 50%; animation: spin 1s linear infinite; margin: 0 auto 10px;"></div>
                        <p style="color: #64748b; margin: 0; font-size: 14px;">Carregando atendimento...</p>
                    </div>
                </div>
                <div id="telaAssinaturaArea" style="background: white; padding: 15px; display: none; border-radius: 0 0 16px 16px; flex: 1; display: flex; flex-direction: column; min-height: 0;">
                    <div id="canvasWrapper" style="position: relative; background: white; border: 3px dashed #cbd5e0; border-radius: 16px; overflow: hidden; flex: 1; min-height: 150px; margin-bottom: 12px; touch-action: none;">
                        <canvas id="canvasAssinatura" style="width: 100%; height: 100%; display: block;"></canvas>
                        <div id="placeholder" style="position: absolute; top: 50%; left: 50%; transform: translate(-50%, -50%); text-align: center; color: #94a3b8; pointer-events: none; width: 100%;">
                            <i class="fas fa-pen-fancy" style="font-size: 32px; display: block; margin-bottom: 5px;"></i>
                            <span style="font-size: 14px;">Assine aqui com o dedo</span>
                        </div>
                    </div>
                    <div style="display: flex; gap: 10px; flex-shrink: 0;">
                        <button onclick="assistenteSocial.limparAssinaturaTela()" style="flex: 1; padding: 12px; background: #f1f5f9; color: #475569; border: none; border-radius: 12px; font-weight: 600; font-size: 14px;"><i class="fas fa-eraser"></i> Limpar</button>
                        <button id="btnSalvarAssinatura" onclick="assistenteSocial.salvarAssinaturaTela()" disabled style="flex: 2; padding: 12px; background: #cbd5e0; color: white; border: none; border-radius: 12px; font-weight: 600; font-size: 14px; cursor: not-allowed;"><i class="fas fa-check"></i> Confirmar Assinatura</button>
                    </div>
                </div>
            </div>
        </div>
        <style>@keyframes spin { to { transform: rotate(360deg); } } @media (max-height: 500px) { #telaAssinaturaInfo { max-height: 25vh; } #telaAssinaturaArea { padding: 10px; } #canvasWrapper { min-height: 80px; } }</style>`;
    
    try {
        const response = await fetch(`/api/sessoes-assinatura/${sessaoId}`);
        const data = await response.json();
        
        if (!data.success) {
            safeGet('telaAssinaturaInfo').innerHTML = `<div style="text-align: center; padding: 30px 20px;"><i class="fas fa-exclamation-triangle" style="font-size: 40px; color: #ef4444; margin-bottom: 10px; display: block;"></i><h3 style="color: #ef4444; margin: 0 0 8px; font-size: 18px;">Sessão inválida ou expirada</h3><p style="color: #64748b; margin: 0; font-size: 14px;">${escapeHTML(data.error || 'Esta sessão de assinatura não existe mais ou expirou (30 min).')}</p></div>`;
            return;
        }
        
        if (data.sessao.status === 'assinado') {
            safeGet('telaAssinaturaInfo').innerHTML = `<div style="text-align: center; padding: 30px 20px;"><i class="fas fa-check-circle" style="font-size: 40px; color: #10b981; margin-bottom: 10px; display: block;"></i><h3 style="color: #10b981; margin: 0 0 8px; font-size: 18px;">Esta sessão já foi assinada</h3><p style="color: #64748b; margin: 0; font-size: 14px;">Assinada por ${escapeHTML(data.sessao.assinadaPorNome || '')}</p></div>`;
            return;
        }
        
        if (data.sessao.status === 'cancelado') {
            safeGet('telaAssinaturaInfo').innerHTML = `<div style="text-align: center; padding: 30px 20px;"><i class="fas fa-times-circle" style="font-size: 40px; color: #ef4444; margin-bottom: 10px; display: block;"></i><h3 style="color: #ef4444; margin: 0 0 8px; font-size: 18px;">Sessão cancelada</h3><p style="color: #64748b; margin: 0; font-size: 14px;">Esta sessão de assinatura foi cancelada.</p></div>`;
            return;
        }
        
        const d = data.sessao.dadosAtendimento || {};
        
        safeGet('telaAssinaturaInfo').innerHTML = `
            <div style="border-left: 4px solid #8b5cf6; padding-left: 10px; margin-bottom: 10px;">
                <h2 style="margin: 0 0 4px; font-size: 16px; color: #5b21b6;">Assistente Social</h2>
                <p style="margin: 0; color: #64748b; font-size: 12px;">Confirme os dados e assine abaixo</p>
            </div>
            <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 8px;">
                ${d.participanteNome ? `<div style="grid-column: 1 / -1;"><span style="font-size: 10px; color: #64748b; text-transform: uppercase; font-weight: 700; display: block; margin-bottom: 2px;">Quem assina</span><span style="font-size: 13px; color: #1e293b; font-weight: 500;">${escapeHTML(d.participanteNome)}${d.participanteTipo ? ` (${escapeHTML(d.participanteTipo)})` : ''}</span></div>` : ''}
                <div><span style="font-size: 10px; color: #64748b; text-transform: uppercase; font-weight: 700; display: block; margin-bottom: 2px;">Aluno</span><span style="font-size: 13px; color: #1e293b; font-weight: 500;">${escapeHTML(d.alunoNome || '-')}</span></div>
                <div><span style="font-size: 10px; color: #64748b; text-transform: uppercase; font-weight: 700; display: block; margin-bottom: 2px;">Turma</span><span style="font-size: 13px; color: #1e293b; font-weight: 500;">${escapeHTML(d.alunoTurma || '-')}</span></div>
                <div><span style="font-size: 10px; color: #64748b; text-transform: uppercase; font-weight: 700; display: block; margin-bottom: 2px;">Motivo</span><span style="font-size: 13px; color: #1e293b; font-weight: 500;">${escapeHTML(d.motivoLabel || d.tipoTarefaLabel || '-')}</span></div>
                <div><span style="font-size: 10px; color: #64748b; text-transform: uppercase; font-weight: 700; display: block; margin-bottom: 2px;">Gravidade</span><span style="font-size: 13px; color: #1e293b; font-weight: 500;">${escapeHTML((d.gravidade || 'media').toUpperCase())}</span></div>
                ${d.descricao ? `<div style="grid-column: 1 / -1;"><span style="font-size: 10px; color: #64748b; text-transform: uppercase; font-weight: 700; display: block; margin-bottom: 2px;">Descrição</span><span style="font-size: 12px; color: #1e293b;">${escapeHTML(d.descricao.substring(0, 150))}${d.descricao.length > 150 ? '...' : ''}</span></div>` : ''}
            </div>`;
        
        safeGet('telaAssinaturaArea').style.display = 'flex';
        sessaoAssinaturaModo = sessaoId;
        sessaoAssinaturaAtual = data.sessao;
        setTimeout(() => inicializarCanvasTela(), 100);
        window.addEventListener('resize', handleResizeCanvasTela);
    } catch (e) {
        safeGet('telaAssinaturaInfo').innerHTML = `<div style="text-align: center; padding: 30px 20px;"><i class="fas fa-exclamation-triangle" style="font-size: 40px; color: #ef4444; margin-bottom: 10px; display: block;"></i><h3 style="color: #ef4444; margin: 0 0 8px; font-size: 18px;">Erro ao carregar</h3><p style="color: #64748b; margin: 0; font-size: 14px;">${e.message}</p></div>`;
    }
}

function handleResizeCanvasTela() {
    const canvas = safeGet('canvasAssinatura');
    const wrapper = safeGet('canvasWrapper');
    if (!canvas || !wrapper) return;
    
    if (!telaTemAssinatura) {
        const rect = wrapper.getBoundingClientRect();
        if (rect.width === 0 || rect.height === 0) return;
        const dpr = window.devicePixelRatio || 1;
        canvas.width = rect.width * dpr;
        canvas.height = rect.height * dpr;
        canvas.style.width = rect.width + 'px';
        canvas.style.height = rect.height + 'px';
        const ctx = canvas.getContext('2d');
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.scale(dpr, dpr);
        ctx.lineWidth = 3;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.strokeStyle = '#8b5cf6';
        telaCtx = ctx;
    } else {
        const tempCanvas = document.createElement('canvas');
        tempCanvas.width = canvas.width;
        tempCanvas.height = canvas.height;
        tempCanvas.getContext('2d').drawImage(canvas, 0, 0);
        const rect = wrapper.getBoundingClientRect();
        const dpr = window.devicePixelRatio || 1;
        canvas.width = rect.width * dpr;
        canvas.height = rect.height * dpr;
        canvas.style.width = rect.width + 'px';
        canvas.style.height = rect.height + 'px';
        const ctx = canvas.getContext('2d');
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.scale(dpr, dpr);
        ctx.lineWidth = 3;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.strokeStyle = '#8b5cf6';
        telaCtx = ctx;
        ctx.drawImage(tempCanvas, 0, 0, canvas.width, canvas.height, 0, 0, rect.width, rect.height);
    }
}

function inicializarCanvasTela() {
    const canvas = safeGet('canvasAssinatura');
    const wrapper = safeGet('canvasWrapper');
    const placeholder = safeGet('placeholder');
    if (!canvas || !wrapper) return;
    
    telaCanvas = canvas;
    telaWrapper = wrapper;
    telaPlaceholder = placeholder;
    telaTemAssinatura = false;
    telaDesenhando = false;
    
    const ajustar = () => {
        const rect = wrapper.getBoundingClientRect();
        if (rect.width === 0 || rect.height === 0) { setTimeout(ajustar, 200); return; }
        const dpr = window.devicePixelRatio || 1;
        canvas.width = rect.width * dpr;
        canvas.height = rect.height * dpr;
        canvas.style.width = rect.width + 'px';
        canvas.style.height = rect.height + 'px';
        const ctx = canvas.getContext('2d');
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.scale(dpr, dpr);
        ctx.lineWidth = 3;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.strokeStyle = '#8b5cf6';
        telaCtx = ctx;
    };
    ajustar();
    
    window.removeEventListener('resize', handleResizeCanvasTela);
    window.addEventListener('resize', handleResizeCanvasTela);
    
    const getPos = (e) => {
        const rect = canvas.getBoundingClientRect();
        let cx, cy;
        if (e.touches?.length > 0) { cx = e.touches[0].clientX; cy = e.touches[0].clientY; }
        else if (e.changedTouches?.length > 0) { cx = e.changedTouches[0].clientX; cy = e.changedTouches[0].clientY; }
        else { cx = e.clientX; cy = e.clientY; }
        return { x: cx - rect.left, y: cy - rect.top };
    };
    
    const iniciar = (e) => {
        e.preventDefault();
        telaDesenhando = true;
        telaTemAssinatura = true;
        const p = getPos(e);
        telaLastX = p.x;
        telaLastY = p.y;
        wrapper.style.borderColor = '#8b5cf6';
        wrapper.style.borderStyle = 'solid';
        placeholder.style.opacity = '0';
        const btn = safeGet('btnSalvarAssinatura');
        if (btn) { btn.disabled = false; btn.style.background = 'linear-gradient(135deg, #10b981, #059669)'; btn.style.cursor = 'pointer'; }
    };
    
    const desenhar = (e) => {
        if (!telaDesenhando) return;
        e.preventDefault();
        const p = getPos(e);
        telaCtx.beginPath();
        telaCtx.moveTo(telaLastX, telaLastY);
        telaCtx.lineTo(p.x, p.y);
        telaCtx.stroke();
        telaLastX = p.x;
        telaLastY = p.y;
    };
    
    const parar = (e) => {
        if (e?.preventDefault) e.preventDefault();
        telaDesenhando = false;
    };
    
    canvas.addEventListener('touchstart', iniciar, { passive: false });
    canvas.addEventListener('touchmove', desenhar, { passive: false });
    canvas.addEventListener('touchend', parar, { passive: false });
    canvas.addEventListener('touchcancel', parar, { passive: false });
    canvas.addEventListener('mousedown', iniciar);
    canvas.addEventListener('mousemove', desenhar);
    canvas.addEventListener('mouseup', parar);
    canvas.addEventListener('mouseleave', () => { if (telaDesenhando) parar(); });
}

function limparAssinaturaTela() {
    if (!telaCtx || !telaCanvas) return;
    const rect = telaCanvas.getBoundingClientRect();
    telaCtx.clearRect(0, 0, rect.width, rect.height);
    telaTemAssinatura = false;
    if (telaPlaceholder) telaPlaceholder.style.opacity = '1';
    if (telaWrapper) { telaWrapper.style.borderColor = '#cbd5e0'; telaWrapper.style.borderStyle = 'dashed'; }
    const btn = safeGet('btnSalvarAssinatura');
    if (btn) { btn.disabled = true; btn.style.background = '#cbd5e0'; btn.style.cursor = 'not-allowed'; }
}

async function salvarAssinaturaTela() {
    if (!telaTemAssinatura || !sessaoAssinaturaModo) return;
    
    const btn = safeGet('btnSalvarAssinatura');
    if (btn) { btn.disabled = true; btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Salvando...'; }
    
    try {
        // reduzida para no máximo 600px (evita o erro 413 ao salvar o atendimento)
        const base64 = exportarAssinaturaCompacta(telaCanvas);
        const response = await fetch(`/api/sessoes-assinatura/${sessaoAssinaturaModo}/assinar`, {
            method: 'PUT', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ assinaturaBase64: base64, assinanteNome: sessaoAssinaturaAtual?.dadosAtendimento?.participanteNome || sessaoAssinaturaAtual?.dadosAtendimento?.assinanteNome || 'Responsável' })
        });
        
        const data = await response.json();
        if (!data.success) throw new Error(data.error || 'Erro ao salvar');
        
        safeGet('telaAssinaturaInfo').innerHTML = `<div style="display: flex; flex-direction: column; align-items: center; justify-content: center; padding: 20px; text-align: center; width: 100%;"><i class="fas fa-check-circle" style="font-size: 56px; color: #10b981; margin-bottom: 15px; display: block;"></i><h2 style="color: #10b981; margin: 0 0 8px; font-size: 20px;">Assinatura Confirmada!</h2><p style="color: #64748b; margin: 0 0 20px; font-size: 14px; line-height: 1.5;">A assinatura foi registrada com sucesso.<br>Você já pode fechar esta janela.</p><button onclick="window.close()" style="padding: 12px 28px; background: #8b5cf6; color: white; border: none; border-radius: 10px; font-weight: 600; cursor: pointer; font-size: 14px; display: inline-flex; align-items: center; gap: 8px;"><i class="fas fa-times"></i> Fechar</button></div>`;
        safeGet('telaAssinaturaArea').style.display = 'none';
        
        const telaInfo = safeGet('telaAssinaturaInfo');
        if (telaInfo) { telaInfo.style.flex = '1'; telaInfo.style.display = 'flex'; telaInfo.style.alignItems = 'center'; telaInfo.style.justifyContent = 'center'; telaInfo.style.maxHeight = 'none'; telaInfo.style.borderLeft = 'none'; telaInfo.style.borderRadius = '0 0 16px 16px'; }
    } catch (e) {
        mostrarToastConcluido('❌ ' + e.message, 'error');
        if (btn) { btn.disabled = false; btn.innerHTML = '<i class="fas fa-check"></i> Confirmar Assinatura'; }
    }
}