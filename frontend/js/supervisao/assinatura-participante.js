// frontend/js/supervisao/assinatura-participante.js (extraído de supervisao.js)

// ============================================================================
// PARTICIPANTES — ASSINATURA VIA QR CODE
// ============================================================================
// ============================================================================
// EXPORTAÇÃO COMPACTA DA ASSINATURA
// ============================================================================
// O canvas é criado multiplicado pelo devicePixelRatio (2x a 3x no celular),
// o que deixa o PNG bem maior sem ganho visível. Limita a largura em 600px,
// mantendo a proporção. Evita o 413 (Content Too Large) ao salvar atendimentos
// com várias assinaturas.
function exportarAssinaturaCompacta(canvas, larguraMax = 600) {
    try {
        const escala = Math.min(1, larguraMax / canvas.width);
        if (escala >= 1) return canvas.toDataURL('image/png');
        const c = document.createElement('canvas');
        c.width = Math.round(canvas.width * escala);
        c.height = Math.round(canvas.height * escala);
        const ctx = c.getContext('2d');
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(canvas, 0, 0, c.width, c.height);
        return c.toDataURL('image/png');
    } catch (e) {
        return canvas.toDataURL('image/png');
    }
}

// Mesma redução para uma assinatura que já está em base64 (ex.: vinda do banco
// ou de uma sessão assinada pelo link). Se não ficar menor, mantém a original.
function compactarAssinaturaDataUrl(dataUrl, larguraMax = 600) {
    return new Promise(resolve => {
        if (!dataUrl || typeof dataUrl !== 'string' || !dataUrl.startsWith('data:image')) return resolve(dataUrl);
        const img = new Image();
        img.onload = () => {
            try {
                if (img.naturalWidth <= larguraMax) return resolve(dataUrl);
                const escala = larguraMax / img.naturalWidth;
                const c = document.createElement('canvas');
                c.width = Math.round(img.naturalWidth * escala);
                c.height = Math.round(img.naturalHeight * escala);
                const ctx = c.getContext('2d');
                ctx.imageSmoothingEnabled = true;
                ctx.imageSmoothingQuality = 'high';
                ctx.drawImage(img, 0, 0, c.width, c.height);
                const out = c.toDataURL('image/png');
                resolve(out.length < dataUrl.length ? out : dataUrl);
            } catch (e) { resolve(dataUrl); }
        };
        img.onerror = () => resolve(dataUrl);
        img.src = dataUrl;
    });
}

async function toggleAssinaturaParticipante(participanteId, precisa) {
    const participante = __participantesAtendimento.find(p => p.id === participanteId);
    if (!participante) return;

    if (precisa) {
        const sessaoId = gerarUUID();
        participante.sessaoId = sessaoId;
        participante.assinaturaCapturada = null;
        participante.precisaAssinatura = true;

        try {
            // No modal de edição, o formulário de criação/currentAluno não têm os
            // dados deste atendimento: usa o snapshot montado a partir da edição.
            const emEdicao = typeof __atendimentoEmEdicao !== 'undefined' && !!__atendimentoEmEdicao
                && typeof montarSnapshotAtendimentoEdicao === 'function';
            const snapshot = emEdicao ? montarSnapshotAtendimentoEdicao() : montarSnapshotAtendimento();
            snapshot.participanteNome = participante.usuarioNome;
            snapshot.participanteTipo = participante.tipoLabel;
            snapshot.participanteTurma = participante.usuarioTurma || '';
            snapshot.participanteEixo = participante.usuarioEixo || '';

            const response = await fetch('/api/sessoes-assinatura', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${token}`
                },
                body: JSON.stringify({
                    sessaoId,
                    tipo: 'supervisao_participante',
                    dadosAtendimento: snapshot
                })
            });

            const data = await response.json();
            if (!data.success) throw new Error(data.error || 'Erro ao criar sessão');

            const urlAssinatura = `${window.location.origin}/supervisao.html?assinatura=${sessaoId}`;

            try {
                const qrResp = await fetch('/api/qrcode/gerar', {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                        'Authorization': `Bearer ${token}`
                    },
                    body: JSON.stringify({ url: urlAssinatura })
                });
                const qrData = await qrResp.json();
                participante.qrCodeDataUrl = (qrData.success && qrData.qrCode)
                    ? qrData.qrCode
                    : `https://api.qrserver.com/v1/create-qr-code/?size=300x300&data=${encodeURIComponent(urlAssinatura)}`;
            } catch (e) {
                participante.qrCodeDataUrl = `https://api.qrserver.com/v1/create-qr-code/?size=300x300&data=${encodeURIComponent(urlAssinatura)}`;
            }

            abrirModalAssinaturaParticipante(participanteId, urlAssinatura);
            iniciarPollingAssinaturaParticipante(participanteId, sessaoId);

            notificar(`📱 QR Code gerado para ${participante.usuarioNome}!`, 'info');

        } catch (e) {
            console.error('Erro ao criar sessão do participante:', e);
            notificar('❌ Erro ao criar sessão de assinatura', 'error');
            participante.precisaAssinatura = false;
            participante.sessaoId = null;
            renderizarParticipantesAdicionados();
        }
    } else {
        if (participante.sessaoId) {
            try {
                await fetch(`/api/sessoes-assinatura/${participante.sessaoId}`, {
                    method: 'DELETE',
                    headers: { 'Authorization': `Bearer ${token}` }
                });
            } catch (e) {}
        }
        if (participante.monitoramentoInterval) {
            clearInterval(participante.monitoramentoInterval);
            participante.monitoramentoInterval = null;
        }
        participante.precisaAssinatura = false;
        participante.sessaoId = null;
        participante.assinaturaCapturada = null;
        participante.qrCodeDataUrl = null;
        renderizarParticipantesAdicionados();
    }
}

function abrirModalAssinaturaParticipante(participanteId, urlAssinatura) {
    const participante = __participantesAtendimento.find(p => p.id === participanteId);
    if (!participante) return;

    const antigo = safeGet('modalAssinaturaParticipante');
    if (antigo) antigo.remove();

    const qrUrl = participante.qrCodeDataUrl ||
        `https://api.qrserver.com/v1/create-qr-code/?size=300x300&data=${encodeURIComponent(urlAssinatura)}`;

    const modalHtml = `
        <div class="modal fade" id="modalAssinaturaParticipante" tabindex="-1" data-bs-backdrop="static" data-bs-keyboard="false">
            <div class="modal-dialog modal-dialog-centered">
                <div class="modal-content" style="border-radius: 20px; border: none; overflow: hidden;">
                    <div class="modal-header" style="background: linear-gradient(135deg, #10b981, #059669); color: white; border: none; padding: 20px 25px;">
                        <h5 class="modal-title" style="display: flex; align-items: center; gap: 10px;">
                            <i class="fas fa-signature"></i> Assinatura do Participante
                        </h5>
                        <button type="button" class="btn-close btn-close-white" onclick="fecharModalAssinaturaParticipante()"></button>
                    </div>

                    <div class="modal-body" style="padding: 30px; text-align: center;">
                        <div style="background: #f0fdf4; border-radius: 12px; padding: 12px; margin-bottom: 16px; display: flex; align-items: center; gap: 10px; text-align: left;">
                            <img src="${participante.usuarioFoto || gerarAvatarSVG(participante.usuarioNome)}"
                                 style="width: 40px; height: 40px; border-radius: 50%; object-fit: cover;"
                                 onerror="this.onerror=null; this.src='${gerarAvatarSVG(participante.usuarioNome)}'">
                            <div>
                                <strong style="color: #065f46;">${escapeHTML(participante.usuarioNome)}</strong>
                                <p style="margin: 2px 0 0; font-size: 12px; color: #047857;">
                                    ${escapeHTML(participante.tipoLabel)}
                                    ${participante.usuarioTurma ? ` • ${escapeHTML(participante.usuarioTurma)}` : ''}
                                    ${participante.usuarioEixo ? ` • ${escapeHTML(participante.usuarioEixo)}` : ''}
                                </p>
                            </div>
                        </div>

                        <div id="participanteQrView">
                            <div id="statusAssinaturaParticipante" style="margin-bottom: 20px;">
                                <div style="background: #fef3c7; border-radius: 12px; padding: 14px; display: flex; align-items: center; gap: 12px; text-align: left;">
                                    <div style="width: 40px; height: 40px; border-radius: 50%; border: 4px solid #f59e0b; border-top-color: transparent; animation: spin 1s linear infinite; flex-shrink: 0;"></div>
                                    <div>
                                        <strong style="color: #92400e;">Aguardando assinatura...</strong>
                                        <p style="margin: 3px 0 0; font-size: 13px; color: #78350f;">
                                            Peça para o participante escanear o QR Code
                                        </p>
                                    </div>
                                </div>
                            </div>

                            <div style="background: white; border: 2px solid #e2e8f0; border-radius: 16px; padding: 20px; display: inline-block;">
                                <img src="${qrUrl}"
                                    alt="QR Code para assinatura"
                                    style="width: 240px; height: 240px; display: block;"
                                    id="qrCodeParticipanteImage">
                                <p style="margin: 12px 0 0; font-size: 13px; color: #64748b;">
                                    <i class="fas fa-mobile-alt"></i> Aponte a câmera do celular
                                </p>
                            </div>

                            <div style="margin-top: 16px;">
                                <button onclick="copiarLinkAssinatura('${urlAssinatura}')" class="btn-copiar-link">
                                    <i class="fas fa-link"></i> Copiar link de assinatura
                                </button>
                            </div>

                            <div style="margin-top: 14px; padding-top: 14px; border-top: 1px dashed #cbd5e1;">
                                <p style="margin: 0 0 8px; font-size: 12px; color: #64748b;">Não consegue escanear?</p>
                                <button type="button"
                                        onclick="mostrarCanvasAssinaturaInlineParticipante('${participanteId}')"
                                        style="background: transparent; border: none; color: #10b981; font-weight: 600; font-size: 14px; cursor: pointer; text-decoration: underline; padding: 6px 10px; border-radius: 8px;">
                                    <i class="fas fa-pen-fancy"></i> Assinar aqui mesmo
                                </button>
                            </div>
                        </div>

                        <div id="participanteCanvasView" style="display: none;">
                            <div style="background: #f0fdf4; border-radius: 12px; padding: 14px; margin-bottom: 16px; text-align: left;">
                                <div style="display: flex; gap: 8px;">
                                    <i class="fas fa-info-circle" style="color: #047857;"></i>
                                    <span style="font-size: 13px; color: #047857;">
                                        Peça para o participante assinar no espaço abaixo.
                                    </span>
                                </div>
                            </div>

                            <div id="participanteModalCanvasWrapper"
                                 style="position: relative; background: white; border: 3px dashed #cbd5e0; border-radius: 16px; overflow: hidden; height: 260px; margin-bottom: 14px; touch-action: none;">
                                <canvas id="participanteModalCanvas" style="width: 100%; height: 100%; display: block;"></canvas>
                                <div id="participanteModalPlaceholder"
                                     style="position: absolute; top: 50%; left: 50%; transform: translate(-50%, -50%); text-align: center; color: #94a3b8; pointer-events: none; width: 100%;">
                                    <i class="fas fa-pen-fancy" style="font-size: 28px; display: block; margin-bottom: 5px;"></i>
                                    <span style="font-size: 13px;">Assine aqui</span>
                                </div>
                            </div>

                            <div style="display: flex; gap: 10px;">
                                <button type="button"
                                        onclick="limparCanvasInlineParticipante()"
                                        style="flex: 1; padding: 12px; background: #f1f5f9; color: #475569; border: none; border-radius: 10px; font-weight: 600; font-size: 14px; cursor: pointer;">
                                    <i class="fas fa-eraser"></i> Limpar
                                </button>
                                <button type="button"
                                        id="participanteBtnConfirmarInline"
                                        onclick="salvarAssinaturaInlineParticipante('${participanteId}')"
                                        disabled
                                        style="flex: 2; padding: 12px; background: #cbd5e0; color: white; border: none; border-radius: 10px; font-weight: 600; font-size: 14px; cursor: not-allowed;">
                                    <i class="fas fa-check"></i> Confirmar Assinatura
                                </button>
                            </div>

                            <div style="margin-top: 14px;">
                                <button type="button"
                                        onclick="voltarParaQRCodeParticipante()"
                                        style="background: transparent; border: none; color: #64748b; font-size: 13px; cursor: pointer; text-decoration: underline;">
                                    <i class="fas fa-arrow-left"></i> Voltar para o QR Code
                                </button>
                            </div>
                        </div>
                    </div>

                    <div class="modal-footer" style="border-top: 1px solid #e5e7eb; padding: 15px 25px; justify-content: space-between;">
                        <button type="button" class="btn btn-outline-secondary" onclick="fecharModalAssinaturaParticipante()" style="border-radius: 10px;">
                            <i class="fas fa-eye-slash"></i> Ocultar
                        </button>
                        <button type="button" class="btn btn-danger" onclick="cancelarAssinaturaParticipante('${participanteId}')" style="border-radius: 10px;">
                            <i class="fas fa-times"></i> Cancelar Assinatura
                        </button>
                    </div>
                </div>
            </div>
        </div>

        <style>
            @keyframes spin { to { transform: rotate(360deg); } }
            @keyframes fadeIn { from { opacity: 0; transform: translateY(6px); } to { opacity: 1; transform: translateY(0); } }
        </style>`;

    document.body.insertAdjacentHTML('beforeend', modalHtml);
    new bootstrap.Modal(safeGet('modalAssinaturaParticipante')).show();
}

function fecharModalAssinaturaParticipante() {
    const modalEl = safeGet('modalAssinaturaParticipante');
    if (modalEl) {
        const modal = bootstrap.Modal.getInstance(modalEl);
        if (modal) modal.hide();
        setTimeout(() => modalEl.remove(), 300);
    }
}

function reabrirModalAssinaturaParticipante(participanteId) {
    const participante = __participantesAtendimento.find(p => p.id === participanteId);
    if (!participante || !participante.sessaoId) {
        notificar('⚠️ Nenhuma sessão ativa', 'warning');
        return;
    }
    const urlAssinatura = `${window.location.origin}/supervisao.html?assinatura=${participante.sessaoId}`;
    abrirModalAssinaturaParticipante(participanteId, urlAssinatura);
}

async function cancelarAssinaturaParticipante(participanteId) {
    const confirmar = await confirm('Cancelar a assinatura deste participante?');
    if (!confirmar) return;

    const participante = __participantesAtendimento.find(p => p.id === participanteId);
    if (!participante) return;

    if (participante.sessaoId) {
        try {
            await fetch(`/api/sessoes-assinatura/${participante.sessaoId}`, {
                method: 'DELETE',
                headers: { 'Authorization': `Bearer ${token}` }
            });
        } catch (e) {}
    }
    if (participante.monitoramentoInterval) {
        clearInterval(participante.monitoramentoInterval);
        participante.monitoramentoInterval = null;
    }
    participante.precisaAssinatura = false;
    participante.sessaoId = null;
    participante.assinaturaCapturada = null;
    participante.qrCodeDataUrl = null;

    fecharModalAssinaturaParticipante();

    const check = safeGet(`check_assinatura_${participanteId}`);
    if (check) check.checked = false;

    renderizarParticipantesAdicionados();
    notificar('Sessão de assinatura cancelada', 'info');
}

function iniciarPollingAssinaturaParticipante(participanteId, sessaoId) {
    const participante = __participantesAtendimento.find(p => p.id === participanteId);
    if (!participante) return;

    if (participante.monitoramentoInterval) clearInterval(participante.monitoramentoInterval);

    participante.monitoramentoInterval = setInterval(async () => {
        try {
            const response = await fetch(`/api/sessoes-assinatura/${sessaoId}`, {
                headers: { 'Authorization': `Bearer ${token}` }
            });
            if (!response.ok) {
                if (response.status === 404) {
                    clearInterval(participante.monitoramentoInterval);
                    participante.monitoramentoInterval = null;
                }
                return;
            }
            const data = await response.json();
            if (!data.success) return;

            if (data.sessao.status === 'assinado') {
                participante.assinaturaCapturada = data.sessao.assinaturaBase64;
                clearInterval(participante.monitoramentoInterval);
                participante.monitoramentoInterval = null;
                fecharModalAssinaturaParticipante();
                renderizarParticipantesAdicionados();
                // Também atualiza a lista do modal "Editar atendimento", se estiver aberto
                if (safeGet('modalEditarAtendimento') && typeof renderizarEditParticipantes === 'function') {
                    renderizarEditParticipantes();
                }
                notificar(`✅ Assinatura de ${participante.usuarioNome} capturada!`, 'success');
            } else if (data.sessao.status === 'cancelado') {
                clearInterval(participante.monitoramentoInterval);
                participante.monitoramentoInterval = null;
            }
        } catch (e) {}
    }, 3000);
}

function mostrarCanvasAssinaturaInlineParticipante(participanteId) {
    const qrView = safeGet('participanteQrView');
    const canvasView = safeGet('participanteCanvasView');
    if (!qrView || !canvasView) return;

    qrView.style.display = 'none';
    canvasView.style.display = 'block';
    __inlineCanvasStatePart.participanteId = participanteId;
    setTimeout(() => inicializarCanvasInlinePart(), 50);
}

function voltarParaQRCodeParticipante() {
    const qrView = safeGet('participanteQrView');
    const canvasView = safeGet('participanteCanvasView');
    if (!qrView || !canvasView) return;
    canvasView.style.display = 'none';
    qrView.style.display = 'block';
}

function inicializarCanvasInlinePart() {
    const canvas = safeGet('participanteModalCanvas');
    const wrapper = safeGet('participanteModalCanvasWrapper');
    const placeholder = safeGet('participanteModalPlaceholder');
    if (!canvas || !wrapper) return;

    __inlineCanvasStatePart.canvas = canvas;
    __inlineCanvasStatePart.wrapper = wrapper;
    __inlineCanvasStatePart.placeholder = placeholder;
    __inlineCanvasStatePart.desenhando = false;
    __inlineCanvasStatePart.temAssinatura = false;

    const rect = wrapper.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) {
        setTimeout(() => inicializarCanvasInlinePart(), 100);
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
    ctx.lineWidth = 3;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = '#059669';
    __inlineCanvasStatePart.ctx = ctx;

    const btn = safeGet('participanteBtnConfirmarInline');
    if (btn) { btn.disabled = true; btn.style.background = '#cbd5e0'; btn.style.cursor = 'not-allowed'; }
    if (placeholder) placeholder.style.opacity = '1';
    if (wrapper) { wrapper.style.borderColor = '#cbd5e0'; wrapper.style.borderStyle = 'dashed'; }

    if (__inlineCanvasStatePart.inicializado) return;
    __inlineCanvasStatePart.inicializado = true;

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
        __inlineCanvasStatePart.desenhando = true;
        __inlineCanvasStatePart.temAssinatura = true;
        const p = getPos(e);
        __inlineCanvasStatePart.lastX = p.x;
        __inlineCanvasStatePart.lastY = p.y;
        if (wrapper) { wrapper.style.borderColor = '#10b981'; wrapper.style.borderStyle = 'solid'; }
        if (placeholder) placeholder.style.opacity = '0';
        if (btn) { btn.disabled = false; btn.style.background = 'linear-gradient(135deg, #10b981, #059669)'; btn.style.cursor = 'pointer'; }
    };

    const desenhar = (e) => {
        if (!__inlineCanvasStatePart.desenhando) return;
        e.preventDefault();
        const p = getPos(e);
        __inlineCanvasStatePart.ctx.beginPath();
        __inlineCanvasStatePart.ctx.moveTo(__inlineCanvasStatePart.lastX, __inlineCanvasStatePart.lastY);
        __inlineCanvasStatePart.ctx.lineTo(p.x, p.y);
        __inlineCanvasStatePart.ctx.stroke();
        __inlineCanvasStatePart.lastX = p.x;
        __inlineCanvasStatePart.lastY = p.y;
    };

    const parar = (e) => { if (e?.preventDefault) e.preventDefault(); __inlineCanvasStatePart.desenhando = false; };

    canvas.addEventListener('touchstart', iniciar, { passive: false });
    canvas.addEventListener('touchmove', desenhar, { passive: false });
    canvas.addEventListener('touchend', parar, { passive: false });
    canvas.addEventListener('touchcancel', parar, { passive: false });
    canvas.addEventListener('mousedown', iniciar);
    canvas.addEventListener('mousemove', desenhar);
    canvas.addEventListener('mouseup', parar);
    canvas.addEventListener('mouseleave', () => { if (__inlineCanvasStatePart.desenhando) parar(); });
}

function limparCanvasInlineParticipante() {
    const canvas = __inlineCanvasStatePart.canvas;
    const ctx = __inlineCanvasStatePart.ctx;
    if (!canvas || !ctx) return;
    const rect = canvas.getBoundingClientRect();
    ctx.clearRect(0, 0, rect.width, rect.height);
    __inlineCanvasStatePart.temAssinatura = false;
    if (__inlineCanvasStatePart.placeholder) __inlineCanvasStatePart.placeholder.style.opacity = '1';
    if (__inlineCanvasStatePart.wrapper) {
        __inlineCanvasStatePart.wrapper.style.borderColor = '#cbd5e0';
        __inlineCanvasStatePart.wrapper.style.borderStyle = 'dashed';
    }
    const btn = safeGet('participanteBtnConfirmarInline');
    if (btn) { btn.disabled = true; btn.style.background = '#cbd5e0'; btn.style.cursor = 'not-allowed'; }
}

async function salvarAssinaturaInlineParticipante(participanteId) {
    if (!__inlineCanvasStatePart.temAssinatura || !__inlineCanvasStatePart.canvas) {
        mostrarToastConcluido('⚠️ Assine antes de confirmar', 'warning');
        return;
    }

    const participante = __participantesAtendimento.find(p => p.id === participanteId);
    if (!participante || !participante.sessaoId) {
        mostrarToastConcluido('⚠️ Sessão não encontrada', 'error');
        return;
    }

    const btn = safeGet('participanteBtnConfirmarInline');
    if (btn) { btn.disabled = true; btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Salvando...'; }

    try {
        const base64 = exportarAssinaturaCompacta(__inlineCanvasStatePart.canvas);

        const response = await fetch(`/api/sessoes-assinatura/${participante.sessaoId}/assinar`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ assinaturaBase64: base64, assinanteNome: participante.usuarioNome })
        });
        const data = await response.json();
        if (!data.success) throw new Error(data.error || 'Erro ao salvar');

        participante.assinaturaCapturada = base64;

        const canvasView = safeGet('participanteCanvasView');
        if (canvasView) {
            const agora = new Date().toLocaleString('pt-BR');
            canvasView.innerHTML = `
                <div style="animation: fadeIn 0.3s ease;">
                    <div style="background: linear-gradient(135deg, #10b981, #059669); border-radius: 14px; padding: 16px 20px; margin-bottom: 16px; display: flex; align-items: center; gap: 14px; color: white; box-shadow: 0 4px 14px rgba(16, 185, 129, 0.3);">
                        <div style="width: 44px; height: 44px; border-radius: 50%; background: rgba(255,255,255,0.25); display: flex; align-items: center; justify-content: center; flex-shrink: 0;">
                            <i class="fas fa-check" style="font-size: 22px;"></i>
                        </div>
                        <div style="flex: 1; text-align: left;">
                            <h4 style="margin: 0 0 2px; font-size: 16px; font-weight: 700;">Assinatura Registrada!</h4>
                            <p style="margin: 0; font-size: 13px; opacity: 0.95;">${escapeHTML(participante.usuarioNome)} • ${agora}</p>
                        </div>
                    </div>
                    <div style="text-align: left; margin-bottom: 10px;">
                        <span style="font-size: 11px; color: #64748b; text-transform: uppercase; font-weight: 700; letter-spacing: 0.5px;"><i class="fas fa-signature"></i> Assinatura capturada</span>
                    </div>
                    <div style="position: relative; background: #f0fdf4; border: 3px solid #10b981; border-radius: 16px; overflow: hidden; height: 220px; display: flex; align-items: center; justify-content: center; padding: 12px; box-sizing: border-box;">
                        <img src="${base64}" alt="Assinatura" style="max-width: 100%; max-height: 100%; object-fit: contain; display: block;">
                    </div>
                    <div style="display: flex; gap: 10px; margin-top: 16px;">
                        <button type="button" onclick="refazerAssinaturaParticipante('${participanteId}')" style="flex: 1; padding: 12px; background: #fef3c7; color: #92400e; border: 2px solid #f59e0b; border-radius: 10px; font-weight: 600; font-size: 13px; cursor: pointer;">
                            <i class="fas fa-redo"></i> Refazer
                        </button>
                        <button type="button" onclick="fecharModalAssinaturaParticipante()" style="flex: 2; padding: 12px; background: linear-gradient(135deg, #10b981, #059669); color: white; border: none; border-radius: 10px; font-weight: 600; font-size: 13px; cursor: pointer;">
                            <i class="fas fa-check-circle"></i> Concluir
                        </button>
                    </div>
                </div>`;
        }

        if (participante.monitoramentoInterval) {
            clearInterval(participante.monitoramentoInterval);
            participante.monitoramentoInterval = null;
        }

        renderizarParticipantesAdicionados();
        renderizarEditParticipantes();
        mostrarToastConcluido(`✅ Assinatura de ${participante.usuarioNome} registrada!`, 'success');

    } catch (e) {
        mostrarToastConcluido('❌ ' + e.message, 'error');
        if (btn) { btn.disabled = false; btn.innerHTML = '<i class="fas fa-check"></i> Confirmar Assinatura'; }
    }
}

async function refazerAssinaturaParticipante(participanteId) {
    const participante = __participantesAtendimento.find(p => p.id === participanteId);
    if (!participante) return;

    const confirmar = await confirm('Refazer a assinatura? A atual será descartada.');
    if (!confirmar) return;

    participante.assinaturaCapturada = null;

    const canvasView = safeGet('participanteCanvasView');
    if (canvasView) {
        canvasView.innerHTML = `
            <div style="background: #f0fdf4; border-radius: 12px; padding: 14px; margin-bottom: 16px; text-align: left;">
                <div style="display: flex; gap: 8px;">
                    <i class="fas fa-info-circle" style="color: #047857;"></i>
                    <span style="font-size: 13px; color: #047857;">Peça para o participante assinar no espaço abaixo.</span>
                </div>
            </div>
            <div id="participanteModalCanvasWrapper" style="position: relative; background: white; border: 3px dashed #cbd5e0; border-radius: 16px; overflow: hidden; height: 260px; margin-bottom: 14px; touch-action: none;">
                <canvas id="participanteModalCanvas" style="width: 100%; height: 100%; display: block;"></canvas>
                <div id="participanteModalPlaceholder" style="position: absolute; top: 50%; left: 50%; transform: translate(-50%, -50%); text-align: center; color: #94a3b8; pointer-events: none; width: 100%;">
                    <i class="fas fa-pen-fancy" style="font-size: 28px; display: block; margin-bottom: 5px;"></i>
                    <span style="font-size: 13px;">Assine aqui</span>
                </div>
            </div>
            <div style="display: flex; gap: 10px;">
                <button type="button" onclick="limparCanvasInlineParticipante()" style="flex: 1; padding: 12px; background: #f1f5f9; color: #475569; border: none; border-radius: 10px; font-weight: 600; font-size: 14px; cursor: pointer;">
                    <i class="fas fa-eraser"></i> Limpar
                </button>
                <button type="button" id="participanteBtnConfirmarInline" onclick="salvarAssinaturaInlineParticipante('${participanteId}')" disabled style="flex: 2; padding: 12px; background: #cbd5e0; color: white; border: none; border-radius: 10px; font-weight: 600; font-size: 14px; cursor: not-allowed;">
                    <i class="fas fa-check"></i> Confirmar Assinatura
                </button>
            </div>`;
    }

    __inlineCanvasStatePart.inicializado = false;
    setTimeout(() => inicializarCanvasInlinePart(), 100);

    renderizarParticipantesAdicionados();
    renderizarEditParticipantes();
    mostrarToastConcluido('✏️ Assinatura apagada. Pode assinar novamente.', 'info');
}

window.exportarAssinaturaCompacta = exportarAssinaturaCompacta;

window.compactarAssinaturaDataUrl = compactarAssinaturaDataUrl;

window.mostrarCanvasAssinaturaInlineParticipante = mostrarCanvasAssinaturaInlineParticipante;

window.voltarParaQRCodeParticipante = voltarParaQRCodeParticipante;

window.limparCanvasInlineParticipante = limparCanvasInlineParticipante;

window.salvarAssinaturaInlineParticipante = salvarAssinaturaInlineParticipante;

window.refazerAssinaturaParticipante = refazerAssinaturaParticipante;

window.toggleAssinaturaParticipante = toggleAssinaturaParticipante;

window.reabrirModalAssinaturaParticipante = reabrirModalAssinaturaParticipante;

window.fecharModalAssinaturaParticipante = fecharModalAssinaturaParticipante;

window.cancelarAssinaturaParticipante = cancelarAssinaturaParticipante;