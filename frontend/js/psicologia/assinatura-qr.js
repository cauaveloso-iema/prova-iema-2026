// frontend/js/psicologia/assinatura-qr.js
// Funções globais extraídas de psicologia.js (continuam acessíveis pelo onclick do HTML).

// ============================================================================
// ASSINATURA VIA QR CODE
// ============================================================================
async function toggleNecessitaAssinatura(modulo) {
    const check = safeGet('assistenteSocialNecessitaAssinatura');
    if (!check) return;
    if (check.checked) {
        if (!currentAluno || !currentAluno.id) { mostrarToastConcluido('⚠️ Selecione um aluno antes de marcar a assinatura', 'warning'); check.checked = false; return; }
        const sessaoId = gerarUUIDPsico();
        estadoSessaoAssinatura.psicologia.sessaoId = sessaoId;
        estadoSessaoAssinatura.psicologia.assinaturaCapturada = null;
        try {
            const snapshot = montarSnapshotAtendimento();
            const response = await fetch('/api/sessoes-assinatura', { method: 'POST', headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` }, body: JSON.stringify({ sessaoId, tipo: 'psicologia', dadosAtendimento: snapshot }) });
            const data = await response.json();
            if (!data.success) throw new Error(data.error || 'Erro ao criar sessão');
            const urlAssinatura = `${window.location.origin}/psicologia.html?assinatura=${sessaoId}`;
            try {
                const qrResp = await fetch('/api/qrcode/gerar', { method: 'POST', headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` }, body: JSON.stringify({ url: urlAssinatura }) });
                const qrData = await qrResp.json();
                if (qrData.success && qrData.qrCode) estadoSessaoAssinatura.psicologia.qrCodeDataUrl = qrData.qrCode;
                else estadoSessaoAssinatura.psicologia.qrCodeDataUrl = `https://api.qrserver.com/v1/create-qr-code/?size=300x300&data=${encodeURIComponent(urlAssinatura)}`;
            } catch (e) { estadoSessaoAssinatura.psicologia.qrCodeDataUrl = `https://api.qrserver.com/v1/create-qr-code/?size=300x300&data=${encodeURIComponent(urlAssinatura)}`; }
            abrirModalAssinaturaQR(urlAssinatura);
            iniciarPollingAssinatura(sessaoId);
            mostrarToastConcluido('📱 QR Code gerado!', 'info');
        } catch (e) {
            mostrarToastConcluido('❌ Erro ao criar sessão', 'error');
            check.checked = false;
            estadoSessaoAssinatura.psicologia.sessaoId = null;
        }
    } else { await cancelarSessaoAssinatura(); }
}

function montarSnapshotAtendimento() {
    const labels = { 'escuta_acolhimento': 'Escutas de Acolhimento', 'manejo_crises_emocionais': 'Manejo de Crises Emocionais', 'atividades_grupos': 'Atividades em Grupos', 'acoes_atividades_saude': 'Ações e Atividades em Saúde', 'acoes_socioemocionais_culturais': 'Ações e Atividades Socioemocionais e Culturais', 'outros': 'Outros' };
    const labelTipos = __tiposSelecionados.map(t => labels[t] || t).join(' + ');
    return {
        alunoId: currentAluno?.id, alunoNome: currentAluno?.nome, alunoMatricula: currentAluno?.matricula, alunoTurma: currentAluno?.turma, alunoCurso: currentAluno?.curso, alunoFoto: currentAluno?.fotoPerfil,
        tiposTarefa: __tiposSelecionados, tipoTarefa: __tiposSelecionados[0], tipoTarefaLabel: labelTipos, motivo: __tiposSelecionados[0], motivoLabel: labelTipos,
        descricao: safeGet('descricao')?.value || '', observacoes: safeGet('observacoes')?.value || '', gravidade: safeGet('gravidade')?.value || 'media', prioridade: safeGet('prioridade')?.value || 'normal',
        dataHora: new Date().toISOString(), dataHoraFormatada: new Date().toLocaleString('pt-BR'), registradoPorNome: JSON.parse(localStorage.getItem('user_data') || '{}').nome || 'Psicologia'
    };
}

function abrirModalAssinaturaQR(urlAssinatura) {
    const antigo = safeGet('modalQRCodeAssinatura');
    if (antigo) antigo.remove();
    const qrUrl = estadoSessaoAssinatura.psicologia.qrCodeDataUrl || `https://api.qrserver.com/v1/create-qr-code/?size=300x300&data=${encodeURIComponent(urlAssinatura)}`;
    const modalHtml = `
        <div class="modal fade" id="modalQRCodeAssinatura" tabindex="-1" data-bs-backdrop="static" data-bs-keyboard="false">
            <div class="modal-dialog modal-dialog-centered">
                <div class="modal-content" style="border-radius: 20px; border: none; overflow: hidden;">
                    <div class="modal-header" style="background: linear-gradient(135deg, #14b8a6, #0d9488); color: white; border: none; padding: 20px 25px;">
                        <h5 class="modal-title" style="display: flex; align-items: center; gap: 10px;"><i class="fas fa-signature"></i> Aguardando Assinatura</h5>
                        <button type="button" class="btn-close btn-close-white" onclick="fecharModalAssinaturaQR()"></button>
                    </div>
                    <div class="modal-body" style="padding: 30px; text-align: center;">
                        <div id="psicoQrView">
                            <div id="statusAssinaturaQR" style="margin-bottom: 20px;"><div style="background: #fef3c7; border-radius: 12px; padding: 14px; display: flex; align-items: center; gap: 12px; text-align: left;"><div style="width: 40px; height: 40px; border-radius: 50%; border: 4px solid #f59e0b; border-top-color: transparent; animation: spin 1s linear infinite; flex-shrink: 0;"></div><div><strong style="color: #92400e;">Aguardando assinatura...</strong><p style="margin: 3px 0 0; font-size: 13px; color: #78350f;">Peça para o responsável escanear o QR Code abaixo</p></div></div></div>
                            <div style="background: white; border: 2px solid #e2e8f0; border-radius: 16px; padding: 20px; display: inline-block;"><img src="${qrUrl}" alt="QR Code" style="width: 260px; height: 260px; display: block;" id="qrCodeImage"><p style="margin: 12px 0 0; font-size: 13px; color: #64748b;"><i class="fas fa-mobile-alt"></i> Aponte a câmera</p></div>
                            <div style="margin-top: 20px; padding: 14px; background: #f0fdfa; border-radius: 12px; font-size: 13px; color: #0f766e; text-align: left;"><div style="display: flex; gap: 8px; margin-bottom: 6px;"><i class="fas fa-info-circle"></i><span><strong>O responsável assina direto no celular dele.</strong> Assim que confirmar, você verá aqui.</span></div><div style="display: flex; gap: 8px;"><i class="fas fa-clock"></i><span>Sessão válida por <strong>30 minutos</strong>.</span></div></div>
                            <div style="margin-top: 16px;"><button onclick="copiarLinkAssinatura('${urlAssinatura}')" class="btn btn-outline-primary btn-sm"><i class="fas fa-link"></i> Copiar link</button></div>
                            <div style="margin-top: 14px; padding-top: 14px; border-top: 1px dashed #cbd5e1;"><p style="margin: 0 0 8px; font-size: 12px; color: #64748b;">Não consegue escanear?</p><button type="button" onclick="mostrarCanvasAssinaturaInline()" style="background: transparent; border: none; color: #0d9488; font-weight: 600; font-size: 14px; cursor: pointer; text-decoration: underline; padding: 6px 10px; border-radius: 8px;"><i class="fas fa-pen-fancy"></i> Assinar aqui mesmo</button></div>
                        </div>
                        <div id="psicoCanvasView" style="display: none;">
                            <div style="background: #f0fdfa; border-radius: 12px; padding: 14px; margin-bottom: 16px; text-align: left;"><div style="display: flex; gap: 8px;"><i class="fas fa-info-circle" style="color: #0f766e;"></i><span style="font-size: 13px; color: #0f766e;">Peça para o responsável assinar no espaço abaixo.</span></div></div>
                            <div id="psicoModalCanvasWrapper" style="position: relative; background: white; border: 3px dashed #cbd5e0; border-radius: 16px; overflow: hidden; height: 260px; margin-bottom: 14px; touch-action: none;"><canvas id="psicoModalCanvas" style="width: 100%; height: 100%; display: block;"></canvas><div id="psicoModalPlaceholder" style="position: absolute; top: 50%; left: 50%; transform: translate(-50%, -50%); text-align: center; color: #94a3b8; pointer-events: none; width: 100%;"><i class="fas fa-pen-fancy" style="font-size: 28px; display: block; margin-bottom: 5px;"></i><span style="font-size: 13px;">Assine aqui</span></div></div>
                            <div style="display: flex; gap: 10px;"><button type="button" onclick="limparCanvasInline()" style="flex: 1; padding: 12px; background: #f1f5f9; color: #475569; border: none; border-radius: 10px; font-weight: 600; font-size: 14px; cursor: pointer;"><i class="fas fa-eraser"></i> Limpar</button><button type="button" id="psicoBtnConfirmarInline" onclick="salvarAssinaturaInline()" disabled style="flex: 2; padding: 12px; background: #cbd5e0; color: white; border: none; border-radius: 10px; font-weight: 600; font-size: 14px; cursor: not-allowed;"><i class="fas fa-check"></i> Confirmar</button></div>
                            <div style="margin-top: 14px;"><button type="button" onclick="voltarParaQRCode()" style="background: transparent; border: none; color: #64748b; font-size: 13px; cursor: pointer; text-decoration: underline;"><i class="fas fa-arrow-left"></i> Voltar para o QR Code</button></div>
                        </div>
                    </div>
                    <div class="modal-footer" style="border-top: 1px solid #e5e7eb; padding: 15px 25px; justify-content: space-between;">
                        <button type="button" class="btn btn-outline-secondary" onclick="fecharModalAssinaturaQR()" style="border-radius: 10px;"><i class="fas fa-eye-slash"></i> Ocultar</button>
                        <button type="button" class="btn btn-danger" onclick="cancelarSessaoAssinatura()" style="border-radius: 10px;"><i class="fas fa-times"></i> Cancelar Assinatura</button>
                    </div>
                </div>
            </div>
        </div>
        <style>@keyframes spin { to { transform: rotate(360deg); } } @keyframes fadeIn { from { opacity: 0; transform: translateY(6px); } to { opacity: 1; transform: translateY(0); } }</style>
    `;
    document.body.insertAdjacentHTML('beforeend', modalHtml);
    estadoSessaoAssinatura.psicologia.modalInstance = new bootstrap.Modal(safeGet('modalQRCodeAssinatura'));
    estadoSessaoAssinatura.psicologia.modalInstance.show();
    setTimeout(() => { const img = safeGet('qrCodeImage'); if (img && window.innerWidth < 500) { img.style.width = '200px'; img.style.height = '200px'; } }, 200);
}

function mostrarCanvasAssinaturaInline() {
    const qrView = safeGet('psicoQrView');
    const canvasView = safeGet('psicoCanvasView');
    if (!qrView || !canvasView) return;
    qrView.style.display = 'none';
    canvasView.style.display = 'block';
    setTimeout(() => inicializarCanvasInlinePsico(), 50);
}

function voltarParaQRCode() {
    const qrView = safeGet('psicoQrView');
    const canvasView = safeGet('psicoCanvasView');
    if (!qrView || !canvasView) return;
    canvasView.style.display = 'none';
    qrView.style.display = 'block';
}

function inicializarCanvasInlinePsico() {
    const canvas = safeGet('psicoModalCanvas');
    const wrapper = safeGet('psicoModalCanvasWrapper');
    const placeholder = safeGet('psicoModalPlaceholder');
    if (!canvas || !wrapper) return;
    __inlineCanvasStatePsico.canvas = canvas;
    __inlineCanvasStatePsico.wrapper = wrapper;
    __inlineCanvasStatePsico.placeholder = placeholder;
    __inlineCanvasStatePsico.desenhando = false;
    __inlineCanvasStatePsico.temAssinatura = false;
    const rect = wrapper.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) { setTimeout(() => inicializarCanvasInlinePsico(), 100); return; }
    const dpr = window.devicePixelRatio || 1;
    canvas.width = rect.width * dpr; canvas.height = rect.height * dpr;
    canvas.style.width = rect.width + 'px'; canvas.style.height = rect.height + 'px';
    const ctx = canvas.getContext('2d');
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.scale(dpr, dpr);
    ctx.lineWidth = 3; ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.strokeStyle = '#14b8a6';
    __inlineCanvasStatePsico.ctx = ctx;
    const btn = safeGet('psicoBtnConfirmarInline');
    if (btn) { btn.disabled = true; btn.style.background = '#cbd5e0'; btn.style.cursor = 'not-allowed'; }
    if (placeholder) placeholder.style.opacity = '1';
    if (wrapper) { wrapper.style.borderColor = '#cbd5e0'; wrapper.style.borderStyle = 'dashed'; }
    if (__inlineCanvasStatePsico.inicializado) return;
    __inlineCanvasStatePsico.inicializado = true;
    const getPos = (e) => {
        const rect = canvas.getBoundingClientRect();
        let cx, cy;
        if (e.touches?.length > 0) { cx = e.touches[0].clientX; cy = e.touches[0].clientY; }
        else if (e.changedTouches?.length > 0) { cx = e.changedTouches[0].clientX; cy = e.changedTouches[0].clientY; }
        else { cx = e.clientX; cy = e.clientY; }
        return { x: cx - rect.left, y: cy - rect.top };
    };
    const iniciar = (e) => { e.preventDefault(); __inlineCanvasStatePsico.desenhando = true; __inlineCanvasStatePsico.temAssinatura = true; const p = getPos(e); __inlineCanvasStatePsico.lastX = p.x; __inlineCanvasStatePsico.lastY = p.y; if (wrapper) { wrapper.style.borderColor = '#14b8a6'; wrapper.style.borderStyle = 'solid'; } if (placeholder) placeholder.style.opacity = '0'; if (btn) { btn.disabled = false; btn.style.background = 'linear-gradient(135deg, #10b981, #059669)'; btn.style.cursor = 'pointer'; } };
    const desenhar = (e) => { if (!__inlineCanvasStatePsico.desenhando) return; e.preventDefault(); const p = getPos(e); __inlineCanvasStatePsico.ctx.beginPath(); __inlineCanvasStatePsico.ctx.moveTo(__inlineCanvasStatePsico.lastX, __inlineCanvasStatePsico.lastY); __inlineCanvasStatePsico.ctx.lineTo(p.x, p.y); __inlineCanvasStatePsico.ctx.stroke(); __inlineCanvasStatePsico.lastX = p.x; __inlineCanvasStatePsico.lastY = p.y; };
    const parar = (e) => { if (e?.preventDefault) e.preventDefault(); __inlineCanvasStatePsico.desenhando = false; };
    canvas.addEventListener('touchstart', iniciar, { passive: false });
    canvas.addEventListener('touchmove', desenhar, { passive: false });
    canvas.addEventListener('touchend', parar, { passive: false });
    canvas.addEventListener('touchcancel', parar, { passive: false });
    canvas.addEventListener('mousedown', iniciar);
    canvas.addEventListener('mousemove', desenhar);
    canvas.addEventListener('mouseup', parar);
    canvas.addEventListener('mouseleave', () => { if (__inlineCanvasStatePsico.desenhando) parar(); });
}

function limparCanvasInline() {
    const canvas = __inlineCanvasStatePsico.canvas;
    const ctx = __inlineCanvasStatePsico.ctx;
    if (!canvas || !ctx) return;
    const rect = canvas.getBoundingClientRect();
    ctx.clearRect(0, 0, rect.width, rect.height);
    __inlineCanvasStatePsico.temAssinatura = false;
    if (__inlineCanvasStatePsico.placeholder) __inlineCanvasStatePsico.placeholder.style.opacity = '1';
    if (__inlineCanvasStatePsico.wrapper) { __inlineCanvasStatePsico.wrapper.style.borderColor = '#cbd5e0'; __inlineCanvasStatePsico.wrapper.style.borderStyle = 'dashed'; }
    const btn = safeGet('psicoBtnConfirmarInline');
    if (btn) { btn.disabled = true; btn.style.background = '#cbd5e0'; btn.style.cursor = 'not-allowed'; }
}

async function salvarAssinaturaInline() {
    if (!__inlineCanvasStatePsico.temAssinatura || !__inlineCanvasStatePsico.canvas) { mostrarToastConcluido('⚠️ Assine antes de confirmar', 'warning'); return; }
    const sessaoId = estadoSessaoAssinatura.psicologia?.sessaoId;
    if (!sessaoId) { mostrarToastConcluido('⚠️ Sessão não encontrada', 'error'); return; }
    const btn = safeGet('psicoBtnConfirmarInline');
    if (btn) { btn.disabled = true; btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Salvando...'; }
    try {
        const base64 = __inlineCanvasStatePsico.canvas.toDataURL('image/png');
        const response = await fetch(`/api/sessoes-assinatura/${sessaoId}/assinar`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ assinaturaBase64: base64, assinanteNome: 'Responsável' }) });
        const data = await response.json();
        if (!data.success) throw new Error(data.error || 'Erro ao salvar');
        estadoSessaoAssinatura.psicologia.assinaturaCapturada = base64;
        const canvasView = safeGet('psicoCanvasView');
        if (canvasView) {
            const agora = new Date().toLocaleString('pt-BR');
            canvasView.innerHTML = `<div style="animation: fadeIn 0.3s ease;"><div style="background: linear-gradient(135deg, #10b981, #059669); border-radius: 14px; padding: 16px 20px; margin-bottom: 16px; display: flex; align-items: center; gap: 14px; color: white; box-shadow: 0 4px 14px rgba(16, 185, 129, 0.3);"><div style="width: 44px; height: 44px; border-radius: 50%; background: rgba(255,255,255,0.25); display: flex; align-items: center; justify-content: center; flex-shrink: 0;"><i class="fas fa-check" style="font-size: 22px;"></i></div><div style="flex: 1; text-align: left;"><h4 style="margin: 0 0 2px; font-size: 16px; font-weight: 700;">Assinatura Registrada!</h4><p style="margin: 0; font-size: 13px; opacity: 0.95;">Confirmada em ${agora}</p></div></div><div style="text-align: left; margin-bottom: 10px;"><span style="font-size: 11px; color: #64748b; text-transform: uppercase; font-weight: 700; letter-spacing: 0.5px;"><i class="fas fa-signature"></i> Assinatura capturada</span></div><div style="position: relative; background: #f0fdf4; border: 3px solid #10b981; border-radius: 16px; overflow: hidden; height: 220px; display: flex; align-items: center; justify-content: center; padding: 12px; box-sizing: border-box; box-shadow: inset 0 2px 8px rgba(16, 185, 129, 0.08);"><img src="${base64}" alt="Assinatura" style="max-width: 100%; max-height: 100%; object-fit: contain; display: block;"><div style="position: absolute; top: 10px; right: 10px; background: #10b981; color: white; padding: 4px 10px; border-radius: 20px; font-size: 10px; font-weight: 700; display: flex; align-items: center; gap: 4px; box-shadow: 0 2px 8px rgba(16, 185, 129, 0.4);"><i class="fas fa-lock" style="font-size: 9px;"></i> VERIFICADA</div></div><div style="display: flex; gap: 10px; margin-top: 16px;"><button type="button" onclick="refazerAssinaturaPsico()" style="flex: 1; padding: 12px; background: #fef3c7; color: #92400e; border: 2px solid #f59e0b; border-radius: 10px; font-weight: 600; font-size: 13px; cursor: pointer;"><i class="fas fa-redo"></i> Refazer</button><button type="button" onclick="fecharModalAssinaturaQR()" style="flex: 2; padding: 12px; background: linear-gradient(135deg, #14b8a6, #0d9488); color: white; border: none; border-radius: 10px; font-weight: 600; font-size: 13px; cursor: pointer;"><i class="fas fa-check-circle"></i> Concluir</button></div></div>`;
        }
        pararPollingAssinatura();
        atualizarStatusAssinado({ assinaturaBase64: base64, assinadaPorNome: 'Responsável', assinadaEm: new Date().toISOString() });
        mostrarToastConcluido('✅ Assinatura registrada!', 'success');
    } catch (e) {
        mostrarToastConcluido('❌ ' + e.message, 'error');
        if (btn) { btn.disabled = false; btn.innerHTML = '<i class="fas fa-check"></i> Confirmar'; }
    }
}

function fecharModalAssinaturaQR() {
    if (estadoSessaoAssinatura.psicologia.modalInstance) estadoSessaoAssinatura.psicologia.modalInstance.hide();
    const modalEl = safeGet('modalQRCodeAssinatura');
    if (modalEl) setTimeout(() => modalEl.remove(), 300);
    if (estadoSessaoAssinatura.psicologia.assinaturaCapturada) atualizarStatusAssinado({ assinaturaBase64: estadoSessaoAssinatura.psicologia.assinaturaCapturada, assinadaPorNome: 'Responsável', assinadaEm: new Date().toISOString() });
    else mostrarBlocoCompactoAssinatura();
}

function mostrarBlocoCompactoAssinatura() {
    let bloco = safeGet('assistenteSocialBlocoAssinaturaInfo');
    if (!bloco) { bloco = document.createElement('div'); bloco.id = 'assistenteSocialBlocoAssinaturaInfo'; const check = safeGet('assistenteSocialNecessitaAssinatura'); if (check && check.parentElement) check.parentElement.parentElement.appendChild(bloco); }
    bloco.style.display = 'block';
    bloco.innerHTML = `<div class="alert alert-warning" style="font-size: 13px; border-radius: 10px; border-left: 4px solid #f59e0b; margin-top: 10px;"><div style="display: flex; align-items: center; gap: 10px; flex-wrap: wrap;"><i class="fas fa-clock"></i><div style="flex: 1;"><strong>Aguardando assinatura...</strong><p style="margin: 3px 0 0; font-size: 12px;">O responsável precisa escanear o QR Code</p></div><button type="button" class="btn btn-sm btn-warning" onclick="reabrirModalAssinaturaQR()" style="border-radius: 8px;"><i class="fas fa-qrcode"></i> Mostrar QR</button></div></div>`;
}

function reabrirModalAssinaturaQR() {
    if (!estadoSessaoAssinatura.psicologia.sessaoId) { mostrarToastConcluido('⚠️ Nenhuma sessão ativa', 'warning'); return; }
    abrirModalAssinaturaQR(`${window.location.origin}/psicologia.html?assinatura=${estadoSessaoAssinatura.psicologia.sessaoId}`);
}

function copiarLinkAssinatura(url) {
    if (navigator.clipboard) { navigator.clipboard.writeText(url).then(() => mostrarToastConcluido('✅ Link copiado!', 'success')).catch(() => prompt('Copie o link:', url)); }
    else prompt('Copie o link:', url);
}

function iniciarPollingAssinatura(sessaoId) {
    pararPollingAssinatura();
    estadoSessaoAssinatura.psicologia.monitoramentoInterval = setInterval(async () => {
        try {
            const response = await fetch(`/api/sessoes-assinatura/${sessaoId}`, { headers: { 'Authorization': `Bearer ${token}` } });
            if (!response.ok) { if (response.status === 404) pararPollingAssinatura(); return; }
            const data = await response.json();
            if (!data.success || !data.sessao) return;
            if (data.sessao.status === 'assinado') {
                estadoSessaoAssinatura.psicologia.assinaturaCapturada = data.sessao.assinaturaBase64;
                atualizarStatusAssinado(data.sessao);
                pararPollingAssinatura();
                const modalEl = safeGet('modalQRCodeAssinatura');
                if (modalEl) { const modal = bootstrap.Modal.getInstance(modalEl); if (modal) modal.hide(); setTimeout(() => modalEl.remove(), 300); }
                mostrarToastConcluido(`✅ Assinatura capturada!`, 'success');
            } else if (data.sessao.status === 'cancelado') pararPollingAssinatura();
        } catch (e) {}
    }, 3000);
}

function pararPollingAssinatura() {
    if (estadoSessaoAssinatura.psicologia.monitoramentoInterval) { clearInterval(estadoSessaoAssinatura.psicologia.monitoramentoInterval); estadoSessaoAssinatura.psicologia.monitoramentoInterval = null; }
}

function atualizarStatusAssinado(sessao) {
    let bloco = safeGet('assistenteSocialBlocoAssinaturaInfo');
    if (!bloco) { bloco = document.createElement('div'); bloco.id = 'assistenteSocialBlocoAssinaturaInfo'; const check = safeGet('assistenteSocialNecessitaAssinatura'); if (check && check.parentElement) check.parentElement.parentElement.appendChild(bloco); }
    bloco.style.display = 'block';
    bloco.innerHTML = `<div style="margin-top: 10px; background: #f0fdf4; border: 2px solid #10b981; border-radius: 12px; padding: 14px;"><div style="display: flex; align-items: center; gap: 10px; margin-bottom: 10px;"><i class="fas fa-check-circle" style="color: #10b981; font-size: 22px;"></i><div style="flex: 1;"><strong style="color: #065f46;">✓ Assinatura capturada!</strong><p style="margin: 3px 0 0; font-size: 12px; color: #047857;">Assinado por <strong>${escapeHTML(sessao.assinadaPorNome || '')}</strong> ${sessao.assinadaEm ? ` em ${new Date(sessao.assinadaEm).toLocaleString('pt-BR')}` : ''}</p></div></div><div style="background: white; border-radius: 8px; padding: 8px; text-align: center;"><img src="${sessao.assinaturaBase64}" style="max-width: 100%; max-height: 100px;" alt="Assinatura"></div><button type="button" onclick="refazerAssinaturaPsico()" class="btn btn-sm btn-outline-danger w-100 mt-2" style="border-radius: 8px;"><i class="fas fa-redo"></i> Refazer Assinatura</button></div>`;
}

async function cancelarSessaoAssinatura() {
    const confirmar = await confirm('Cancelar a assinatura?');
    if (!confirmar) { const check = safeGet('assistenteSocialNecessitaAssinatura'); if (check) check.checked = true; return; }
    const sessaoId = estadoSessaoAssinatura.psicologia.sessaoId;
    if (sessaoId) { try { await fetch(`/api/sessoes-assinatura/${sessaoId}`, { method: 'DELETE', headers: { 'Authorization': `Bearer ${token}` } }); } catch (e) {} }
    pararPollingAssinatura(); fecharModalAssinaturaQR();
    estadoSessaoAssinatura.psicologia.sessaoId = null; estadoSessaoAssinatura.psicologia.assinaturaCapturada = null; estadoSessaoAssinatura.psicologia.qrCodeDataUrl = null;
    const check = safeGet('assistenteSocialNecessitaAssinatura'); if (check) check.checked = false;
    const bloco = safeGet('assistenteSocialBlocoAssinaturaInfo'); if (bloco) bloco.style.display = 'none';
    mostrarToastConcluido('Sessão cancelada', 'info');
}

async function refazerAssinaturaPsico() {
    const confirmar = await confirm('Refazer a assinatura?');
    if (!confirmar) return;
    const sessaoId = estadoSessaoAssinatura.psicologia.sessaoId;
    if (sessaoId) { try { await fetch(`/api/sessoes-assinatura/${sessaoId}`, { method: 'DELETE', headers: { 'Authorization': `Bearer ${token}` } }); } catch (e) {} }
    pararPollingAssinatura();
    estadoSessaoAssinatura.psicologia.sessaoId = null; estadoSessaoAssinatura.psicologia.assinaturaCapturada = null; estadoSessaoAssinatura.psicologia.qrCodeDataUrl = null;
    const bloco = safeGet('assistenteSocialBlocoAssinaturaInfo'); if (bloco) bloco.style.display = 'none';
    const check = safeGet('assistenteSocialNecessitaAssinatura'); if (check) { check.checked = false; check.checked = true; await toggleNecessitaAssinatura(); }
}
