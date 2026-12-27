// frontend/js/assistente-social/assinatura-qr.js (extraído de assistente-social.js)

// ============================================================================
// 🆕 SISTEMA DE SESSÃO DE ASSINATURA VIA QR CODE
// ============================================================================

function gerarUUID() {
    return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, c => {
        const r = Math.random() * 16 | 0;
        const v = c === 'x' ? r : (r & 0x3 | 0x8);
        return v.toString(16);
    });
}

async function toggleNecessitaAssinatura(modulo) {
    if (!['aluno', 'editAluno', 'editResp'].includes(modulo) && !String(modulo).startsWith('aluno_')) modulo = 'assistenteSocial';
    if (!estadoSessaoAssinatura[modulo]) limparEstadoSessaoAssinatura(modulo);
    const check = safeGet(`${modulo}NecessitaAssinatura`);
    if (!check) return;
    
    if (check.checked) {
        const snapshot = montarSnapshotAtendimento(modulo);
        if (!snapshot.alunoId) {
            mostrarToastConcluido('⚠️ Selecione um aluno antes de marcar a assinatura', 'warning');
            check.checked = false;
            return;
        }
        
        const sessaoId = gerarUUID();
        estadoSessaoAssinatura[modulo].sessaoId = sessaoId;
        estadoSessaoAssinatura[modulo].assinaturaCapturada = null;
        
        try {
            const response = await fetch('/api/sessoes-assinatura', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
                body: JSON.stringify({ sessaoId, tipo: 'assistente_social', dadosAtendimento: { ...snapshot, assinanteNome: quemAssina(modulo) } })
            });
            const data = await response.json();
            if (!data.success) throw new Error(data.error || 'Erro ao criar sessão');
            
            const urlAssinatura = `${window.location.origin}/assistente-social.html?assinatura=${sessaoId}`;
            
            try {
                const qrResponse = await fetch('/api/qrcode/gerar', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
                    body: JSON.stringify({ url: urlAssinatura })
                });
                const qrData = await qrResponse.json();
                
                if (qrData.success && qrData.qrCode) {
                    estadoSessaoAssinatura[modulo].qrCodeDataUrl = qrData.qrCode;
                } else {
                    estadoSessaoAssinatura[modulo].qrCodeDataUrl = `https://api.qrserver.com/v1/create-qr-code/?size=300x300&data=${encodeURIComponent(urlAssinatura)}`;
                }
            } catch (e) {
                estadoSessaoAssinatura[modulo].qrCodeDataUrl = `https://api.qrserver.com/v1/create-qr-code/?size=300x300&data=${encodeURIComponent(urlAssinatura)}`;
            }
            
            abrirModalAssinatura(modulo, urlAssinatura);
            iniciarMonitoramentoSessao(modulo, sessaoId);
            
            mostrarToastConcluido('📱 QR Code gerado!', 'info');
        } catch (e) {
            console.error('[QR assinatura]', e);
            mostrarToastConcluido('❌ Erro ao criar sessão: ' + e.message, 'error', 8000);
            check.checked = false;
            estadoSessaoAssinatura[modulo].sessaoId = null;
        }
    } else {
        const sessaoId = estadoSessaoAssinatura[modulo].sessaoId;
        if (sessaoId) {
            try { await fetch(`/api/sessoes-assinatura/${sessaoId}`, { method: 'DELETE', headers: { 'Authorization': `Bearer ${token}` } }); } catch (e) {}
        }
        estadoSessaoAssinatura[modulo].sessaoId = null;
        estadoSessaoAssinatura[modulo].assinaturaCapturada = null;
        estadoSessaoAssinatura[modulo].qrCodeDataUrl = null;
        pararMonitoramentoSessao(modulo);
        fecharModalAssinatura(modulo);
    }
}

function montarSnapshotAtendimento(modulo) {
    const e = modulo.startsWith('edit') ? __atendimentoEmEdicao : null;
    const aluno = e ? { id: e.alunoId, nome: e.alunoNome, matricula: e.alunoMatricula, turma: e.alunoTurma, curso: e.alunoCurso } : (window.alunoColetivo?.(modulo) || currentAluno);
    const labels = {
        'evasao_escolar': 'Evasão Escolar', 'desinteresse_aprendizado': 'Desinteresse pelo Aprendizado',
        'problemas_disciplina': 'Problemas com Disciplina', 'insubordinacao_limites': 'Insubordinação a Limites/Regras',
        'vulnerabilidade_drogas': 'Vulnerabilidade às Drogas', 'atitudes_agressivas': 'Atitudes Agressivas/Violentas',
        'baixo_rendimento': 'Baixo Rendimento Escolar', 'encaminhamento': 'Encaminhamento',
        'intervencao': 'Intervenção', 'atendimento': 'Atendimento', 'outros': 'Outros'
    };
    
    const labelTipos = __tiposSelecionados.map(t => labels[t] || t).join(' + ');
    
    return {
        alunoId: aluno?.id, alunoNome: aluno?.nome, alunoMatricula: aluno?.matricula,
        alunoTurma: aluno?.turma, alunoCurso: aluno?.curso, alunoFoto: aluno?.fotoPerfil,
        tiposTarefa: __tiposSelecionados, tipoTarefa: __tiposSelecionados[0], tipoTarefaLabel: labelTipos,
        motivo: __tiposSelecionados[0], motivoLabel: labelTipos,
        descricao: safeGet(e ? 'editDescricao' : 'descricao')?.value || '', observacoes: safeGet(e ? 'editObservacoes' : 'observacoes')?.value || '',
        gravidade: safeGet(e ? 'editGravidade' : 'gravidade')?.value || 'media', prioridade: safeGet(e ? 'editPrioridade' : 'prioridade')?.value || 'normal',
        data: new Date().toISOString().split('T')[0]
    };
}

function abrirModalAssinatura(modulo, urlAssinatura) {
    const antigo = safeGet('modalAssinaturaQR');
    if (antigo) {
        bootstrap.Modal.getInstance(antigo)?.dispose(); // remove também o fundo escuro
        antigo.remove();
    }
    
    const qrUrl = estadoSessaoAssinatura[modulo].qrCodeDataUrl || 
        `https://api.qrserver.com/v1/create-qr-code/?size=300x300&data=${encodeURIComponent(urlAssinatura)}`;
    
    const modalHtml = `
        <div class="modal fade" id="modalAssinaturaQR" tabindex="-1" data-bs-backdrop="static" data-bs-keyboard="false">
            <div class="modal-dialog modal-dialog-centered">
                <div class="modal-content" style="border-radius: 20px; border: none; overflow: hidden;">
                    <div class="modal-header" style="background: linear-gradient(135deg, #8b5cf6, #7c3aed); color: white; border: none; padding: 20px 25px;">
                        <h5 class="modal-title" style="display: flex; align-items: center; gap: 10px;">
                            <i class="fas fa-signature"></i> Aguardando Assinatura
                        </h5>
                        <button type="button" class="btn-close btn-close-white" onclick="assistenteSocial.fecharModalAssinatura('${modulo}')"></button>
                    </div>
                    <div class="modal-body" style="padding: 30px; text-align: center;">
                        <div id="assistenteQrView">
                            <div style="margin-bottom: 20px;">
                                <div style="background: #fef3c7; border-radius: 12px; padding: 14px; display: flex; align-items: center; gap: 12px; text-align: left;">
                                    <div style="width: 40px; height: 40px; border-radius: 50%; border: 4px solid #f59e0b; border-top-color: transparent; animation: spinQR 1s linear infinite; flex-shrink: 0;"></div>
                                    <div>
                                        <strong style="color: #92400e;">Aguardando assinatura...</strong>
                                        <p style="margin: 3px 0 0; font-size: 13px; color: #78350f;">Peça para ${/aluno/i.test(modulo) ? 'o aluno' : 'o responsável'} escanear o QR Code</p>
                                    </div>
                                </div>
                            </div>
                            <div style="background: white; border: 2px solid #e2e8f0; border-radius: 16px; padding: 20px; display: inline-block;">
                                <img src="${qrUrl}" alt="QR Code" style="width: 260px; height: 260px; display: block;" id="qrCodeImage">
                                <p style="margin: 12px 0 0; font-size: 13px; color: #64748b;"><i class="fas fa-mobile-alt"></i> Aponte a câmera</p>
                            </div>
                            <div style="margin-top: 20px; padding: 14px; background: #f5f3ff; border-radius: 12px; font-size: 13px; color: #5b21b6; text-align: left;">
                                <div style="display: flex; gap: 8px; margin-bottom: 6px;"><i class="fas fa-info-circle"></i><span><strong>${/aluno/i.test(modulo) ? 'O aluno' : 'O responsável'} assina direto no celular dele.</strong></span></div>
                                <div style="display: flex; gap: 8px;"><i class="fas fa-clock"></i><span>Sessão válida por <strong>30 minutos</strong>.</span></div>
                            </div>
                            <div style="margin-top: 16px;">
                                <button onclick="assistenteSocial.copiarLinkAssinatura('${urlAssinatura}')" class="btn btn-outline-primary btn-sm"><i class="fas fa-link"></i> Copiar link</button>
                            </div>
                            <div style="margin-top: 14px; padding-top: 14px; border-top: 1px dashed #cbd5e1;">
                                <p style="margin: 0 0 8px; font-size: 12px; color: #64748b;">Não consegue escanear?</p>
                                <button type="button" onclick="mostrarCanvasAssinaturaInline('${modulo}')" style="background: transparent; border: none; color: #7c3aed; font-weight: 600; font-size: 14px; cursor: pointer; text-decoration: underline;">
                                    <i class="fas fa-pen-fancy"></i> Assinar aqui mesmo
                                </button>
                            </div>
                        </div>
                        <div id="assistenteCanvasView" style="display: none;">
                            <div style="background: #f5f3ff; border-radius: 12px; padding: 14px; margin-bottom: 16px; text-align: left;">
                                <div style="display: flex; gap: 8px;"><i class="fas fa-info-circle" style="color: #5b21b6;"></i><span style="font-size: 13px; color: #5b21b6;">Peça para ${/aluno/i.test(modulo) ? 'o aluno' : 'o responsável'} assinar abaixo.</span></div>
                            </div>
                            <div id="assistenteModalCanvasWrapper" style="position: relative; background: white; border: 3px dashed #cbd5e0; border-radius: 16px; overflow: hidden; height: 260px; margin-bottom: 14px; touch-action: none;">
                                <canvas id="assistenteModalCanvas" style="width: 100%; height: 100%; display: block;"></canvas>
                                <div id="assistenteModalPlaceholder" style="position: absolute; top: 50%; left: 50%; transform: translate(-50%, -50%); text-align: center; color: #94a3b8; pointer-events: none; width: 100%;">
                                    <i class="fas fa-pen-fancy" style="font-size: 28px; display: block; margin-bottom: 5px;"></i><span style="font-size: 13px;">Assine aqui</span>
                                </div>
                            </div>
                            <div style="display: flex; gap: 10px;">
                                <button type="button" onclick="limparCanvasInline()" style="flex: 1; padding: 12px; background: #f1f5f9; color: #475569; border: none; border-radius: 10px; font-weight: 600; font-size: 14px; cursor: pointer;"><i class="fas fa-eraser"></i> Limpar</button>
                                <button type="button" id="assistenteBtnConfirmarInline" onclick="salvarAssinaturaInline('${modulo}')" disabled style="flex: 2; padding: 12px; background: #cbd5e0; color: white; border: none; border-radius: 10px; font-weight: 600; font-size: 14px; cursor: not-allowed;"><i class="fas fa-check"></i> Confirmar Assinatura</button>
                            </div>
                            <div style="margin-top: 14px;">
                                <button type="button" onclick="voltarParaQRCode()" style="background: transparent; border: none; color: #64748b; font-size: 13px; cursor: pointer; text-decoration: underline;"><i class="fas fa-arrow-left"></i> Voltar para o QR Code</button>
                            </div>
                        </div>
                    </div>
                    <div class="modal-footer" style="border-top: 1px solid #e5e7eb; padding: 15px 25px; justify-content: space-between;">
                        <button type="button" class="btn btn-outline-secondary" onclick="assistenteSocial.fecharModalAssinatura('${modulo}')" style="border-radius: 10px;"><i class="fas fa-eye-slash"></i> Ocultar</button>
                        <button type="button" class="btn btn-danger" onclick="assistenteSocial.cancelarSessaoAssinatura('${modulo}')" style="border-radius: 10px;"><i class="fas fa-times"></i> Cancelar Assinatura</button>
                    </div>
                </div>
            </div>
        </div>
        <style>@keyframes spinQR { to { transform: rotate(360deg); } } @keyframes fadeInCanvas { from { opacity: 0; transform: translateY(6px); } to { opacity: 1; transform: translateY(0); } }</style>`;
    
    document.body.insertAdjacentHTML('beforeend', modalHtml);
    safeGet('modalAssinaturaQR').dataset.modulo = modulo; // de quem é o modal aberto
    estadoSessaoAssinatura[modulo].modalInstance = new bootstrap.Modal(safeGet('modalAssinaturaQR'));
    estadoSessaoAssinatura[modulo].modalInstance.show();
}

function mostrarCanvasAssinaturaInline(modulo) {
    const qrView = safeGet('assistenteQrView');
    const canvasView = safeGet('assistenteCanvasView');
    if (!qrView || !canvasView) return;
    qrView.style.display = 'none';
    canvasView.style.display = 'block';
    setTimeout(() => inicializarCanvasInlineAS(), 50);
}

function voltarParaQRCode() {
    const qrView = safeGet('assistenteQrView');
    const canvasView = safeGet('assistenteCanvasView');
    if (!qrView || !canvasView) return;
    canvasView.style.display = 'none';
    qrView.style.display = 'block';
}

function inicializarCanvasInlineAS() {
    const canvas = safeGet('assistenteModalCanvas');
    const wrapper = safeGet('assistenteModalCanvasWrapper');
    const placeholder = safeGet('assistenteModalPlaceholder');
    if (!canvas || !wrapper) return;
    
    __inlineCanvasStateAS.canvas = canvas;
    __inlineCanvasStateAS.wrapper = wrapper;
    __inlineCanvasStateAS.placeholder = placeholder;
    __inlineCanvasStateAS.desenhando = false;
    __inlineCanvasStateAS.temAssinatura = false;
    
    const rect = wrapper.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) { setTimeout(() => inicializarCanvasInlineAS(), 100); return; }
    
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
    __inlineCanvasStateAS.ctx = ctx;
    
    const btn = safeGet('assistenteBtnConfirmarInline');
    if (btn) { btn.disabled = true; btn.style.background = '#cbd5e0'; btn.style.cursor = 'not-allowed'; }
    
    if (placeholder) placeholder.style.opacity = '1';
    if (wrapper) { wrapper.style.borderColor = '#cbd5e0'; wrapper.style.borderStyle = 'dashed'; }
    
    // os eventos são ligados uma vez por canvas (cada modal cria um canvas novo)
    if (canvas.dataset.eventosInit === 'true') return;
    canvas.dataset.eventosInit = 'true';
    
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
        __inlineCanvasStateAS.desenhando = true;
        __inlineCanvasStateAS.temAssinatura = true;
        const p = getPos(e);
        __inlineCanvasStateAS.lastX = p.x;
        __inlineCanvasStateAS.lastY = p.y;
        if (wrapper) { wrapper.style.borderColor = '#8b5cf6'; wrapper.style.borderStyle = 'solid'; }
        if (placeholder) placeholder.style.opacity = '0';
        if (btn) { btn.disabled = false; btn.style.background = 'linear-gradient(135deg, #10b981, #059669)'; btn.style.cursor = 'pointer'; }
    };
    
    const desenhar = (e) => {
        if (!__inlineCanvasStateAS.desenhando) return;
        e.preventDefault();
        const p = getPos(e);
        __inlineCanvasStateAS.ctx.beginPath();
        __inlineCanvasStateAS.ctx.moveTo(__inlineCanvasStateAS.lastX, __inlineCanvasStateAS.lastY);
        __inlineCanvasStateAS.ctx.lineTo(p.x, p.y);
        __inlineCanvasStateAS.ctx.stroke();
        __inlineCanvasStateAS.lastX = p.x;
        __inlineCanvasStateAS.lastY = p.y;
    };
    
    const parar = (e) => {
        if (e?.preventDefault) e.preventDefault();
        __inlineCanvasStateAS.desenhando = false;
    };
    
    canvas.addEventListener('touchstart', iniciar, { passive: false });
    canvas.addEventListener('touchmove', desenhar, { passive: false });
    canvas.addEventListener('touchend', parar, { passive: false });
    canvas.addEventListener('touchcancel', parar, { passive: false });
    canvas.addEventListener('mousedown', iniciar);
    canvas.addEventListener('mousemove', desenhar);
    canvas.addEventListener('mouseup', parar);
    canvas.addEventListener('mouseleave', () => { if (__inlineCanvasStateAS.desenhando) parar(); });
}

function limparCanvasInline() {
    const canvas = __inlineCanvasStateAS.canvas;
    const ctx = __inlineCanvasStateAS.ctx;
    if (!canvas || !ctx) return;
    const rect = canvas.getBoundingClientRect();
    ctx.clearRect(0, 0, rect.width, rect.height);
    __inlineCanvasStateAS.temAssinatura = false;
    if (__inlineCanvasStateAS.placeholder) __inlineCanvasStateAS.placeholder.style.opacity = '1';
    if (__inlineCanvasStateAS.wrapper) { __inlineCanvasStateAS.wrapper.style.borderColor = '#cbd5e0'; __inlineCanvasStateAS.wrapper.style.borderStyle = 'dashed'; }
    const btn = safeGet('assistenteBtnConfirmarInline');
    if (btn) { btn.disabled = true; btn.style.background = '#cbd5e0'; btn.style.cursor = 'not-allowed'; }
}

// Reduz a imagem da assinatura para não estourar o limite de envio (HTTP 413)
function compactarCanvasAS(canvas, larguraMax = 600) {
    const escala = Math.min(1, larguraMax / canvas.width);
    if (escala >= 1) return canvas.toDataURL('image/png');
    const c = document.createElement('canvas');
    c.width = Math.round(canvas.width * escala);
    c.height = Math.round(canvas.height * escala);
    c.getContext('2d').drawImage(canvas, 0, 0, c.width, c.height);
    return c.toDataURL('image/png');
}

async function salvarAssinaturaInline(modulo) {
    if (!__inlineCanvasStateAS.temAssinatura || !__inlineCanvasStateAS.canvas) { mostrarToastConcluido('⚠️ Assine antes de confirmar', 'warning'); return; }
    const sessaoId = estadoSessaoAssinatura[modulo]?.sessaoId;
    if (!sessaoId) { mostrarToastConcluido('⚠️ Sessão não encontrada', 'error'); return; }
    
    const btn = safeGet('assistenteBtnConfirmarInline');
    if (btn) { btn.disabled = true; btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Salvando...'; }
    
    try {
        const base64 = compactarCanvasAS(__inlineCanvasStateAS.canvas);
        const response = await fetch(`/api/sessoes-assinatura/${sessaoId}/assinar`, {
            method: 'PUT', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ assinaturaBase64: base64, assinanteNome: quemAssina(modulo) })
        });
        const data = await response.json();
        if (!data.success) throw new Error(data.error || 'Erro ao salvar');
        
        estadoSessaoAssinatura[modulo].assinaturaCapturada = base64;
        
        const canvasView = safeGet('assistenteCanvasView');
        if (canvasView) {
            const agora = new Date().toLocaleString('pt-BR');
            canvasView.innerHTML = `
                <div style="animation: fadeInCanvas 0.3s ease;">
                    <div style="background: linear-gradient(135deg, #10b981, #059669); border-radius: 14px; padding: 16px 20px; margin-bottom: 16px; display: flex; align-items: center; gap: 14px; color: white;">
                        <div style="width: 44px; height: 44px; border-radius: 50%; background: rgba(255,255,255,0.25); display: flex; align-items: center; justify-content: center; flex-shrink: 0;"><i class="fas fa-check" style="font-size: 22px;"></i></div>
                        <div style="flex: 1; text-align: left;">
                            <h4 style="margin: 0 0 2px; font-size: 16px; font-weight: 700;">Assinatura Registrada!</h4>
                            <p style="margin: 0; font-size: 13px; opacity: 0.95;">Confirmada em ${agora}</p>
                        </div>
                    </div>
                    <div style="position: relative; background: #f0fdf4; border: 3px solid #10b981; border-radius: 16px; overflow: hidden; height: 220px; display: flex; align-items: center; justify-content: center; padding: 12px; box-sizing: border-box;">
                        <img src="${base64}" alt="Assinatura" style="max-width: 100%; max-height: 100%; object-fit: contain; display: block;">
                    </div>
                    <div style="display: flex; gap: 10px; margin-top: 16px;">
                        <button type="button" onclick="assistenteSocial.refazerAssinatura('${modulo}')" style="flex: 1; padding: 12px; background: #fef3c7; color: #92400e; border: 2px solid #f59e0b; border-radius: 10px; font-weight: 600; font-size: 13px; cursor: pointer;"><i class="fas fa-redo"></i> Refazer</button>
                        <button type="button" onclick="assistenteSocial.fecharModalAssinatura('${modulo}')" style="flex: 2; padding: 12px; background: linear-gradient(135deg, #8b5cf6, #7c3aed); color: white; border: none; border-radius: 10px; font-weight: 600; font-size: 13px; cursor: pointer;"><i class="fas fa-check-circle"></i> Concluir</button>
                    </div>
                </div>`;
        }
        
        pararMonitoramentoSessao(modulo);
        atualizarStatusAssinado(modulo, { assinaturaBase64: base64, assinadaPorNome: quemAssina(modulo), assinadaEm: new Date().toISOString() });
        mostrarToastConcluido('✅ Assinatura registrada!', 'success');
        
    } catch (e) {
        mostrarToastConcluido('❌ ' + e.message, 'error');
        if (btn) { btn.disabled = false; btn.innerHTML = '<i class="fas fa-check"></i> Confirmar Assinatura'; }
    }
}

function fecharModalAssinatura(modulo) {
    if (estadoSessaoAssinatura[modulo].modalInstance) estadoSessaoAssinatura[modulo].modalInstance.hide();
    const modalEl = safeGet('modalAssinaturaQR');
    if (modalEl?.dataset.modulo === modulo) setTimeout(() => modalEl.remove(), 300);
    
    if (estadoSessaoAssinatura[modulo].assinaturaCapturada) {
        atualizarStatusAssinado(modulo, { assinaturaBase64: estadoSessaoAssinatura[modulo].assinaturaCapturada, assinadaPorNome: quemAssina(modulo), assinadaEm: new Date().toISOString() });
    } else {
        mostrarBlocoCompactoAssinatura(modulo);
    }
}

function mostrarBlocoCompactoAssinatura(modulo) {
    let bloco = safeGet(`${modulo}BlocoAssinaturaInfo`);
    if (!bloco) {
        bloco = document.createElement('div');
        bloco.id = `${modulo}BlocoAssinaturaInfo`;
        const check = safeGet(`${modulo}NecessitaAssinatura`);
        if (check && check.parentElement) check.parentElement.parentElement.appendChild(bloco);
    }
    bloco.style.display = 'block';
    bloco.innerHTML = `
        <div class="alert alert-warning" style="font-size: 13px; border-radius: 10px; border-left: 4px solid #f59e0b; margin-top: 10px;">
            <div style="display: flex; align-items: center; gap: 10px; flex-wrap: wrap;">
                <i class="fas fa-clock"></i>
                <div style="flex: 1;"><strong>Aguardando assinatura...</strong><p style="margin: 3px 0 0; font-size: 12px;">${/aluno/i.test(modulo) ? 'O aluno' : 'O responsável'} precisa escanear o QR Code</p></div>
                <button type="button" class="btn btn-sm btn-warning" onclick="assistenteSocial.reabrirModalAssinatura('${modulo}')" style="border-radius: 8px;"><i class="fas fa-qrcode"></i> Mostrar QR</button>
            </div>
        </div>`;
}

function reabrirModalAssinatura(modulo) {
    const sessaoId = estadoSessaoAssinatura[modulo].sessaoId;
    if (!sessaoId) { mostrarToastConcluido('⚠️ Nenhuma sessão ativa', 'warning'); return; }
    const urlAssinatura = `${window.location.origin}/assistente-social.html?assinatura=${sessaoId}`;
    abrirModalAssinatura(modulo, urlAssinatura);
}

async function copiarLinkAssinatura(url) {
    try {
        await navigator.clipboard.writeText(url);
        mostrarToastConcluido('✅ Link copiado!', 'success');
    } catch (e) {
        const textarea = document.createElement('textarea');
        textarea.value = url;
        document.body.appendChild(textarea);
        textarea.select();
        document.execCommand('copy');
        document.body.removeChild(textarea);
        mostrarToastConcluido('✅ Link copiado!', 'success');
    }
}

function iniciarMonitoramentoSessao(modulo, sessaoId) {
    pararMonitoramentoSessao(modulo);
    
    estadoSessaoAssinatura[modulo].monitoramentoInterval = setInterval(async () => {
        try {
            const response = await fetch(`/api/sessoes-assinatura/${sessaoId}`, { headers: { 'Authorization': `Bearer ${token}` } });
            if (!response.ok) {
                if (response.status === 404) pararMonitoramentoSessao(modulo);
                return;
            }
            const data = await response.json();
            if (!data.success) return;
            
            if (data.sessao.status === 'assinado') {
                estadoSessaoAssinatura[modulo].assinaturaCapturada = data.sessao.assinaturaBase64;
                atualizarStatusAssinado(modulo, data.sessao);
                pararMonitoramentoSessao(modulo);
                
                if (estadoSessaoAssinatura[modulo].modalInstance) estadoSessaoAssinatura[modulo].modalInstance.hide();
                const modalEl = safeGet('modalAssinaturaQR');
                if (modalEl?.dataset.modulo === modulo) setTimeout(() => modalEl.remove(), 300);
                
                mostrarToastConcluido(`✅ Assinatura capturada!`, 'success');
            } else if (data.sessao.status === 'cancelado') {
                pararMonitoramentoSessao(modulo);
            }
        } catch (e) {}
    }, 3000);
}

function pararMonitoramentoSessao(modulo) {
    const id = estadoSessaoAssinatura[modulo]?.monitoramentoInterval;
    if (id) {
        clearInterval(id);
        estadoSessaoAssinatura[modulo].monitoramentoInterval = null;
    }
}

function atualizarStatusAssinado(modulo, sessao) {
    let bloco = safeGet(`${modulo}BlocoAssinaturaInfo`);
    if (!bloco) {
        bloco = document.createElement('div');
        bloco.id = `${modulo}BlocoAssinaturaInfo`;
        const check = safeGet(`${modulo}NecessitaAssinatura`);
        if (check && check.parentElement) check.parentElement.parentElement.appendChild(bloco);
    }
    bloco.style.display = 'block';
    bloco.innerHTML = `
        <div style="margin-top: 10px; background: #f0fdf4; border: 2px solid #10b981; border-radius: 12px; padding: 14px;">
            <div style="display: flex; align-items: center; gap: 10px; margin-bottom: 10px;">
                <i class="fas fa-check-circle" style="color: #10b981; font-size: 22px;"></i>
                <div style="flex: 1;">
                    <strong style="color: #065f46;">✓ Assinatura capturada!</strong>
                    <p style="margin: 3px 0 0; font-size: 12px; color: #047857;">Assinado por <strong>${escapeHTML(sessao.assinadaPorNome || '')}</strong> ${sessao.assinadaEm ? ` em ${new Date(sessao.assinadaEm).toLocaleString('pt-BR')}` : ''}</p>
                </div>
            </div>
            <div style="background: white; border-radius: 8px; padding: 8px; text-align: center;">
                <img src="${sessao.assinaturaBase64}" style="max-width: 100%; max-height: 100px;" alt="Assinatura">
            </div>
            <button type="button" onclick="assistenteSocial.refazerAssinatura('${modulo}')" class="btn btn-sm btn-outline-danger w-100 mt-2" style="border-radius: 8px;"><i class="fas fa-redo"></i> Refazer Assinatura</button>
        </div>`;
}

async function cancelarSessaoAssinatura(modulo) {
    const confirmar = await confirm('Cancelar a assinatura?');
    if (!confirmar) return;
    const sessaoId = estadoSessaoAssinatura[modulo].sessaoId;
    if (sessaoId) {
        try { await fetch(`/api/sessoes-assinatura/${sessaoId}`, { method: 'DELETE', headers: { 'Authorization': `Bearer ${token}` } }); } catch (e) {}
    }
    pararMonitoramentoSessao(modulo);
    fecharModalAssinatura(modulo);
    estadoSessaoAssinatura[modulo].sessaoId = null;
    estadoSessaoAssinatura[modulo].assinaturaCapturada = null;
    estadoSessaoAssinatura[modulo].qrCodeDataUrl = null;
    const check = safeGet(`${modulo}NecessitaAssinatura`);
    if (check) check.checked = false;
    const bloco = safeGet(`${modulo}BlocoAssinaturaInfo`);
    if (bloco) bloco.style.display = 'none';
    mostrarToastConcluido('Sessão cancelada', 'info');
}

async function refazerAssinatura(modulo) {
    const confirmar = await confirm('Refazer a assinatura?');
    if (!confirmar) return;
    const sessaoId = estadoSessaoAssinatura[modulo].sessaoId;
    if (sessaoId) {
        try { await fetch(`/api/sessoes-assinatura/${sessaoId}`, { method: 'DELETE', headers: { 'Authorization': `Bearer ${token}` } }); } catch (e) {}
    }
    pararMonitoramentoSessao(modulo);
    estadoSessaoAssinatura[modulo].sessaoId = null;
    estadoSessaoAssinatura[modulo].assinaturaCapturada = null;
    estadoSessaoAssinatura[modulo].qrCodeDataUrl = null;
    const bloco = safeGet(`${modulo}BlocoAssinaturaInfo`);
    if (bloco) bloco.style.display = 'none';
    const check = safeGet(`${modulo}NecessitaAssinatura`);
    if (check) { check.checked = false; check.checked = true; await toggleNecessitaAssinatura(modulo); }
}

function limparEstadoSessaoAssinatura(modulo) {
    estadoSessaoAssinatura[modulo] = {
        sessaoId: null,
        assinaturaCapturada: null,
        qrCodeDataUrl: null,
        monitoramentoInterval: null,
        modalInstance: null
    };
}

function quemAssina(modulo) {
    const doColetivo = window.alunoColetivo?.(modulo);
    if (doColetivo) return doColetivo.nome;
    return /aluno/i.test(modulo) ? ((modulo === 'editAluno' ? __atendimentoEmEdicao?.alunoNome : currentAluno?.nome) || 'Aluno') : 'Responsável';
}