// frontend/js/gestao-geral/assinatura-aluno.js (extraído de gestao-geral.js)

// ============================================================================
// 🆕 SISTEMA DE ASSINATURA DO ALUNO (Apenas Atrasos)
// ============================================================================

async function toggleNecessitaAssinaturaAluno(modulo) {
    if (modulo !== 'atraso') return;
    const check = safeGet(`${modulo}NecessitaAssinaturaAluno`);
    if (!check) return;
    
    if (check.checked) {
        let alunoId = null, alunoNome = null, alunoTurma = null, alunoCurso = null, alunoMatricula = null;
        
        if (typeof currentAluno !== 'undefined' && currentAluno?.id) {
            alunoId = currentAluno.id; alunoNome = currentAluno.nome;
            alunoTurma = currentAluno.turma; alunoCurso = currentAluno.curso; alunoMatricula = currentAluno.matricula;
        }
        if (!alunoId) {
            const nomeDOM = safeGet('alunoNome')?.textContent?.trim();
            if (nomeDOM && nomeDOM !== '-') {
                alunoNome = nomeDOM; alunoMatricula = safeGet('alunoMatricula')?.textContent?.trim();
                alunoTurma = safeGet('alunoTurma')?.textContent?.trim(); alunoCurso = safeGet('alunoCurso')?.textContent?.trim();
                alunoId = "DOM_" + Date.now();
            }
        }
        if (!alunoId || !alunoNome) {
            notificar('⚠️ Selecione um aluno antes de marcar a assinatura', 'warning');
            check.checked = false;
            return;
        }

        const motivosLabel = { 'onibus': 'Ônibus', 'transito': 'Trânsito', 'problemas_pessoais': 'Problemas Pessoais', 'fardamento': 'Fardamento', 'outros': 'Outros' };
        let motVal = safeGet('motivoSelecionado')?.value || (document.querySelector('#formRegistro .tipo-card.selected')?.getAttribute('data-tipo')) || (typeof motivoSelecionado !== 'undefined' ? motivoSelecionado : '');
        const motivoOutrosTxt = safeGet('motivoOutrosTexto')?.value || '';
        let label = motivosLabel[motVal] || motVal;
        if (motVal === 'outros' && motivoOutrosTxt) label = `Outros (${motivoOutrosTxt})`;

        const dataStr = safeGet('atrasoData')?.value || '';
        const horaChegada = safeGet('atrasoHoraChegada')?.value || '';

        const snapshot = {
            alunoId, alunoNome, alunoMatricula: alunoMatricula || '', alunoTurma: alunoTurma || '', alunoCurso: alunoCurso || '',
            motivo: motVal || 'onibus',
            motivoLabel: label || 'Não informado',
            motivoOutros: motivoOutrosTxt,
            descricao: safeGet('descricao')?.value || '',
            observacoes: safeGet('observacoes')?.value || '',
            data: dataStr,
            entradaCompleta: horaChegada,
            horarioPrevisto: safeGet('horarioPrevisto')?.value || '',
            tipoAssinante: 'aluno',
            // 🆕 Dados do responsável (mesmo sendo assinatura do aluno, mantém)
            responsavelNome: safeGet('atrasoResponsavelNome')?.value || '',
            responsavelCPF: safeGet('atrasoResponsavelCPF')?.value || '',
            responsavelTelefone: safeGet('atrasoResponsavelTelefone')?.value || ''
        };
        
        console.log('%c📦 ENVIANDO (ALUNO - ATRASO):', 'background:#059669;color:white;padding:4px;font-weight:bold;', snapshot);
        
        const sessaoId = gerarUUID();
        estadoSessaoAssinaturaAluno[modulo].sessaoId = sessaoId;
        estadoSessaoAssinaturaAluno[modulo].assinaturaCapturada = null;
        
        try {
            const response = await fetch('/api/gestao-geral/sessoes-assinatura', {
                method: 'POST', headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
                body: JSON.stringify({ sessaoId, tipo: 'atraso_aluno', dadosAtendimento: snapshot })
            });
            
            const data = await response.json();
            if (!data.success) throw new Error(data.error || 'Erro ao criar sessão');
            
            const urlAssinatura = `${window.location.origin}/gestao-geral.html?assinatura=${sessaoId}`;
            try {
                const qrResponse = await fetch('/api/qrcode/gerar', {
                    method: 'POST', headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
                    body: JSON.stringify({ url: urlAssinatura })
                });
                const qrData = await qrResponse.json();
                estadoSessaoAssinaturaAluno[modulo].qrCodeDataUrl = (qrData.success && qrData.qrCode) ? qrData.qrCode : `https://api.qrserver.com/v1/create-qr-code/?size=300x300&data=${encodeURIComponent(urlAssinatura)}`;
            } catch (e) {
                estadoSessaoAssinaturaAluno[modulo].qrCodeDataUrl = `https://api.qrserver.com/v1/create-qr-code/?size=300x300&data=${encodeURIComponent(urlAssinatura)}`;
            }
            
            abrirModalAssinaturaAluno(modulo, urlAssinatura);
            iniciarMonitoramentoSessaoAluno(modulo, sessaoId);
            notificar('📱 QR Code do aluno gerado!', 'info');
        } catch (e) {
            console.error('Erro:', e);
            notificar('❌ Erro: ' + e.message, 'error');
            check.checked = false;
            estadoSessaoAssinaturaAluno[modulo].sessaoId = null;
        }
    } else {
        await cancelarSessaoAssinaturaAluno(modulo);
    }
}

function abrirModalAssinaturaAluno(modulo, urlAssinatura) {
    const antigo = safeGet('modalAssinaturaAlunoQR');
    if (antigo) antigo.remove();
    
    const qrUrl = estadoSessaoAssinaturaAluno[modulo].qrCodeDataUrl || 
        `https://api.qrserver.com/v1/create-qr-code/?size=300x300&data=${encodeURIComponent(urlAssinatura)}`;
    
    const modalHtml = `
        <div class="modal fade" id="modalAssinaturaAlunoQR" tabindex="-1" data-bs-backdrop="static" data-bs-keyboard="false">
            <div class="modal-dialog modal-dialog-centered">
                <div class="modal-content" style="border-radius: 20px; border: none; overflow: hidden;">
                    <div class="modal-header" style="background: linear-gradient(135deg, #059669, #10b981); color: white; border: none; padding: 20px 25px;">
                        <h5 class="modal-title" style="display: flex; align-items: center; gap: 10px;">
                            <i class="fas fa-user-graduate"></i> 
                            Aguardando Assinatura do Aluno
                        </h5>
                        <button type="button" class="btn-close btn-close-white" onclick="gestaoGeral.fecharModalAssinaturaAluno('${modulo}')"></button>
                    </div>
                    
                    <div class="modal-body" style="padding: 30px; text-align: center;">
                        
                        <!-- ============================================ -->
                        <!-- 🆕 ÁREA DO QR CODE (padrão)                  -->
                        <!-- ============================================ -->
                        <div id="modalAssinaturaAlunoQRView">
                            <div id="modalAssinaturaAlunoStatus" style="margin-bottom: 20px;">
                                <div style="background: #fef3c7; border-radius: 12px; padding: 14px; display: flex; align-items: center; gap: 12px; text-align: left;">
                                    <div style="width: 40px; height: 40px; border-radius: 50%; border: 4px solid #f59e0b; border-top-color: transparent; animation: spin 1s linear infinite; flex-shrink: 0;"></div>
                                    <div>
                                        <strong style="color: #92400e;">Aguardando assinatura do aluno...</strong>
                                        <p style="margin: 3px 0 0; font-size: 13px; color: #78350f;">
                                            Peça para o aluno escanear o QR Code abaixo
                                        </p>
                                    </div>
                                </div>
                            </div>
                            
                            <div style="background: white; border: 2px solid #e2e8f0; border-radius: 16px; padding: 20px; display: inline-block;">
                                <img src="${qrUrl}" 
                                    alt="QR Code para assinatura do aluno" 
                                    style="width: 260px; height: 260px; display: block;"
                                    id="qrCodeAlunoImage">
                                <p style="margin: 12px 0 0; font-size: 13px; color: #64748b;">
                                    <i class="fas fa-mobile-alt"></i> 
                                    Aponte a câmera do celular
                                </p>
                            </div>
                            
                            <div style="margin-top: 20px; padding: 14px; background: #f0f9ff; border-radius: 12px; font-size: 13px; color: #0369a1; text-align: left;">
                                <div style="display: flex; gap: 8px; margin-bottom: 6px;">
                                    <i class="fas fa-info-circle"></i>
                                    <span><strong>O aluno assina direto no celular dele</strong>. Assim que confirmar, você verá aqui automaticamente.</span>
                                </div>
                                <div style="display: flex; gap: 8px;">
                                    <i class="fas fa-clock"></i>
                                    <span>Sessão válida por <strong>30 minutos</strong>.</span>
                                </div>
                            </div>
                            
                            <div style="margin-top: 16px;">
                                <button onclick="gestaoGeral.copiarLinkAssinatura('${urlAssinatura}')"
                                        class="btn-copiar-link">
                                    <i class="fas fa-link"></i> Copiar link de assinatura
                                </button>
                            </div>
                            
                            <!-- ============================================ -->
                            <!-- 🆕 LINK: ASSINAR AQUI MESMO                 -->
                            <!-- ============================================ -->
                            <div style="margin-top: 14px; padding-top: 14px; border-top: 1px dashed #cbd5e1;">
                                <p style="margin: 0 0 8px; font-size: 12px; color: #64748b;">
                                    Não consegue escanear? 
                                </p>
                                <button type="button"
                                        onclick="gestaoGeral.mostrarCanvasAssinaturaAlunoInline('${modulo}')"
                                        style="background: transparent; border: none; color: #059669; font-weight: 600; font-size: 14px; cursor: pointer; text-decoration: underline; padding: 6px 10px; border-radius: 8px;">
                                    <i class="fas fa-pen-fancy"></i> Assinar aqui mesmo
                                </button>
                            </div>
                        </div>
                        
                        <!-- ============================================ -->
                        <!-- 🆕 ÁREA DO CANVAS DO ALUNO (oculta)          -->
                        <!-- ============================================ -->
                        <div id="modalAssinaturaAlunoCanvasView" style="display: none;">
                            <div style="background: #f0f9ff; border-radius: 12px; padding: 14px; margin-bottom: 16px; text-align: left;">
                                <div style="display: flex; gap: 8px;">
                                    <i class="fas fa-info-circle" style="color: #0369a1;"></i>
                                    <span style="font-size: 13px; color: #0369a1;">
                                        Peça para o aluno assinar no espaço abaixo com o dedo ou mouse.
                                    </span>
                                </div>
                            </div>
                            
                            <div id="modalAlunoCanvasWrapper" 
                                 style="position: relative; background: white; border: 3px dashed #cbd5e0; border-radius: 16px; overflow: hidden; height: 260px; margin-bottom: 14px; touch-action: none;">
                                <canvas id="modalAlunoCanvasAssinatura" style="width: 100%; height: 100%; display: block;"></canvas>
                                <div id="modalAlunoCanvasPlaceholder" 
                                     style="position: absolute; top: 50%; left: 50%; transform: translate(-50%, -50%); text-align: center; color: #94a3b8; pointer-events: none; width: 100%;">
                                    <i class="fas fa-pen-fancy" style="font-size: 28px; display: block; margin-bottom: 5px;"></i>
                                    <span style="font-size: 13px;">Assine aqui</span>
                                </div>
                            </div>
                            
                            <div style="display: flex; gap: 10px;">
                                <button type="button"
                                        onclick="gestaoGeral.limparCanvasAlunoInline()"
                                        style="flex: 1; padding: 12px; background: #f1f5f9; color: #475569; border: none; border-radius: 10px; font-weight: 600; font-size: 14px; cursor: pointer;">
                                    <i class="fas fa-eraser"></i> Limpar
                                </button>
                                <button type="button"
                                        id="btnConfirmarAssinaturaAlunoInline"
                                        onclick="gestaoGeral.salvarAssinaturaAlunoInline('${modulo}')"
                                        disabled
                                        style="flex: 2; padding: 12px; background: #cbd5e0; color: white; border: none; border-radius: 10px; font-weight: 600; font-size: 14px; cursor: not-allowed;">
                                    <i class="fas fa-check"></i> Confirmar Assinatura
                                </button>
                            </div>
                            
                            <div style="margin-top: 14px;">
                                <button type="button"
                                        onclick="gestaoGeral.voltarParaQRCodeAluno('${modulo}')"
                                        style="background: transparent; border: none; color: #64748b; font-size: 13px; cursor: pointer; text-decoration: underline;">
                                    <i class="fas fa-arrow-left"></i> Voltar para o QR Code
                                </button>
                            </div>
                        </div>
                        
                    </div>
                    
                    <div class="modal-footer" style="border-top: 1px solid #e5e7eb; padding: 15px 25px; justify-content: space-between;">
                        <button type="button" class="btn btn-outline-secondary" onclick="gestaoGeral.fecharModalAssinaturaAluno('${modulo}')" style="border-radius: 10px;">
                            <i class="fas fa-eye-slash"></i> Ocultar
                        </button>
                        <button type="button" class="btn btn-danger" onclick="gestaoGeral.cancelarSessaoAssinaturaAluno('${modulo}')" style="border-radius: 10px;">
                            <i class="fas fa-times"></i> Cancelar Assinatura
                        </button>
                    </div>
                </div>
            </div>
        </div>
    `;
    
    document.body.insertAdjacentHTML('beforeend', modalHtml);
    estadoSessaoAssinaturaAluno[modulo].modalInstance = new bootstrap.Modal(safeGet('modalAssinaturaAlunoQR'));
    estadoSessaoAssinaturaAluno[modulo].modalInstance.show();
    
    setTimeout(() => {
        const img = safeGet('qrCodeAlunoImage');
        if (img && window.innerWidth < 500) {
            img.style.width = '200px';
            img.style.height = '200px';
        }
    }, 200);
}

function mostrarCanvasAssinaturaAlunoInline(modulo) {
    const qrView = safeGet('modalAssinaturaAlunoQRView');
    const canvasView = safeGet('modalAssinaturaAlunoCanvasView');
    if (!qrView || !canvasView) return;
    
    qrView.style.display = 'none';
    canvasView.style.display = 'block';
    
    __inlineCanvasAlunoState.modulo = modulo;
    
    setTimeout(() => {
        inicializarCanvasAlunoInline(modulo);
    }, 50);
}

function voltarParaQRCodeAluno(modulo) {
    const qrView = safeGet('modalAssinaturaAlunoQRView');
    const canvasView = safeGet('modalAssinaturaAlunoCanvasView');
    if (!qrView || !canvasView) return;
    
    canvasView.style.display = 'none';
    qrView.style.display = 'block';
}

function inicializarCanvasAlunoInline(modulo) {
    const canvas = safeGet('modalAlunoCanvasAssinatura');
    const wrapper = safeGet('modalAlunoCanvasWrapper');
    const placeholder = safeGet('modalAlunoCanvasPlaceholder');
    if (!canvas || !wrapper) return;
    
    // Reset do estado
    __inlineCanvasAlunoState.canvas = canvas;
    __inlineCanvasAlunoState.wrapper = wrapper;
    __inlineCanvasAlunoState.placeholder = placeholder;
    __inlineCanvasAlunoState.desenhando = false;
    __inlineCanvasAlunoState.temAssinatura = false;
    
    // Ajusta o canvas ao tamanho do wrapper
    const rect = wrapper.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) {
        setTimeout(() => inicializarCanvasAlunoInline(modulo), 100);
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
    __inlineCanvasAlunoState.ctx = ctx;
    
    // Desabilita botão confirmar
    const btn = safeGet('btnConfirmarAssinaturaAlunoInline');
    if (btn) {
        btn.disabled = true;
        btn.style.background = '#cbd5e0';
        btn.style.cursor = 'not-allowed';
    }
    
    if (placeholder) placeholder.style.opacity = '1';
    if (wrapper) {
        wrapper.style.borderColor = '#cbd5e0';
        wrapper.style.borderStyle = 'dashed';
    }
    
    // Se já inicializou os listeners, não repete
    if (__inlineCanvasAlunoState.inicializado) return;
    __inlineCanvasAlunoState.inicializado = true;
    
    const getPos = (e) => {
        const rect = canvas.getBoundingClientRect();
        let cx, cy;
        if (e.touches?.length > 0) {
            cx = e.touches[0].clientX;
            cy = e.touches[0].clientY;
        } else if (e.changedTouches?.length > 0) {
            cx = e.changedTouches[0].clientX;
            cy = e.changedTouches[0].clientY;
        } else {
            cx = e.clientX;
            cy = e.clientY;
        }
        return { x: cx - rect.left, y: cy - rect.top };
    };
    
    const iniciar = (e) => {
        e.preventDefault();
        __inlineCanvasAlunoState.desenhando = true;
        __inlineCanvasAlunoState.temAssinatura = true;
        const p = getPos(e);
        __inlineCanvasAlunoState.lastX = p.x;
        __inlineCanvasAlunoState.lastY = p.y;
        if (wrapper) {
            wrapper.style.borderColor = '#059669';
            wrapper.style.borderStyle = 'solid';
        }
        if (placeholder) placeholder.style.opacity = '0';
        
        const btn = safeGet('btnConfirmarAssinaturaAlunoInline');
        if (btn) {
            btn.disabled = false;
            btn.style.background = 'linear-gradient(135deg, #10b981, #059669)';
            btn.style.cursor = 'pointer';
        }
    };
    
    const desenhar = (e) => {
        if (!__inlineCanvasAlunoState.desenhando) return;
        e.preventDefault();
        const p = getPos(e);
        __inlineCanvasAlunoState.ctx.beginPath();
        __inlineCanvasAlunoState.ctx.moveTo(__inlineCanvasAlunoState.lastX, __inlineCanvasAlunoState.lastY);
        __inlineCanvasAlunoState.ctx.lineTo(p.x, p.y);
        __inlineCanvasAlunoState.ctx.stroke();
        __inlineCanvasAlunoState.lastX = p.x;
        __inlineCanvasAlunoState.lastY = p.y;
    };
    
    const parar = (e) => {
        if (e?.preventDefault) e.preventDefault();
        __inlineCanvasAlunoState.desenhando = false;
    };
    
    canvas.addEventListener('touchstart', iniciar, { passive: false });
    canvas.addEventListener('touchmove', desenhar, { passive: false });
    canvas.addEventListener('touchend', parar, { passive: false });
    canvas.addEventListener('touchcancel', parar, { passive: false });
    canvas.addEventListener('mousedown', iniciar);
    canvas.addEventListener('mousemove', desenhar);
    canvas.addEventListener('mouseup', parar);
    canvas.addEventListener('mouseleave', () => {
        if (__inlineCanvasAlunoState.desenhando) parar();
    });
}

function limparCanvasAlunoInline() {
    const canvas = __inlineCanvasAlunoState.canvas;
    const ctx = __inlineCanvasAlunoState.ctx;
    const wrapper = __inlineCanvasAlunoState.wrapper;
    const placeholder = __inlineCanvasAlunoState.placeholder;
    if (!canvas || !ctx) return;
    
    const rect = canvas.getBoundingClientRect();
    ctx.clearRect(0, 0, rect.width, rect.height);
    __inlineCanvasAlunoState.temAssinatura = false;
    
    if (placeholder) placeholder.style.opacity = '1';
    if (wrapper) {
        wrapper.style.borderColor = '#cbd5e0';
        wrapper.style.borderStyle = 'dashed';
    }
    
    const btn = safeGet('btnConfirmarAssinaturaAlunoInline');
    if (btn) {
        btn.disabled = true;
        btn.style.background = '#cbd5e0';
        btn.style.cursor = 'not-allowed';
    }
}

async function salvarAssinaturaAlunoInline(modulo) {
    if (!__inlineCanvasAlunoState.temAssinatura || !__inlineCanvasAlunoState.canvas) {
        notificar('⚠️ Assine antes de confirmar', 'warning');
        return;
    }
    
    const sessaoId = estadoSessaoAssinaturaAluno[modulo]?.sessaoId;
    if (!sessaoId) {
        notificar('⚠️ Sessão não encontrada', 'error');
        return;
    }
    
    const btn = safeGet('btnConfirmarAssinaturaAlunoInline');
    if (btn) {
        btn.disabled = true;
        btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Salvando...';
    }
    
    try {
        const base64 = __inlineCanvasAlunoState.canvas.toDataURL('image/png');
        
        // Mesma rota pública usada pela tela de assinatura via URL
        const response = await fetch(`/api/gestao-geral/sessoes-assinatura/${sessaoId}/assinar`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                assinaturaBase64: base64,
                assinanteNome: 'Aluno'
            })
        });
        
        const data = await response.json();
        if (!data.success) throw new Error(data.error || 'Erro ao salvar');
        
        // ============================================
        // ATUALIZA O ESTADO LOCAL
        // ============================================
        estadoSessaoAssinaturaAluno[modulo].assinaturaCapturada = base64;
        
        // ============================================
        // 🆕 MOSTRA A ASSINATURA DENTRO DO MODAL
        // ============================================
        const canvasView = safeGet('modalAssinaturaAlunoCanvasView');
        if (canvasView) {
            const agora = new Date();
            const dataHora = agora.toLocaleString('pt-BR');
            
            canvasView.innerHTML = `
                <div style="animation: fadeIn 0.3s ease;">
                    <!-- BANNER DE SUCESSO -->
                    <div style="background: linear-gradient(135deg, #10b981, #059669); 
                                border-radius: 14px; padding: 16px 20px; margin-bottom: 16px;
                                display: flex; align-items: center; gap: 14px; color: white;
                                box-shadow: 0 4px 14px rgba(16, 185, 129, 0.3);">
                        <div style="width: 44px; height: 44px; border-radius: 50%; 
                                    background: rgba(255,255,255,0.25); 
                                    display: flex; align-items: center; justify-content: center;
                                    flex-shrink: 0;">
                            <i class="fas fa-check" style="font-size: 22px;"></i>
                        </div>
                        <div style="flex: 1; text-align: left;">
                            <h4 style="margin: 0 0 2px; font-size: 16px; font-weight: 700;">
                                Assinatura do Aluno Registrada!
                            </h4>
                            <p style="margin: 0; font-size: 13px; opacity: 0.95;">
                                Confirmada em ${dataHora}
                            </p>
                        </div>
                    </div>
                    
                    <!-- PREVIEW DA ASSINATURA -->
                    <div style="text-align: left; margin-bottom: 10px;">
                        <span style="font-size: 11px; color: #64748b; 
                                     text-transform: uppercase; font-weight: 700; 
                                     letter-spacing: 0.5px;">
                            <i class="fas fa-signature"></i> Assinatura capturada
                        </span>
                    </div>
                    
                    <div style="position: relative; background: #f0fdf4; 
                                border: 3px solid #10b981; border-radius: 16px; 
                                overflow: hidden; height: 220px; 
                                display: flex; align-items: center; justify-content: center;
                                padding: 12px; box-sizing: border-box;
                                box-shadow: inset 0 2px 8px rgba(16, 185, 129, 0.08);">
                        <img src="${base64}" 
                             alt="Assinatura do Aluno" 
                             style="max-width: 100%; max-height: 100%; 
                                    object-fit: contain; display: block;">
                        
                        <div style="position: absolute; top: 10px; right: 10px;
                                    background: #10b981; color: white;
                                    padding: 4px 10px; border-radius: 20px;
                                    font-size: 10px; font-weight: 700;
                                    display: flex; align-items: center; gap: 4px;
                                    box-shadow: 0 2px 8px rgba(16, 185, 129, 0.4);">
                            <i class="fas fa-lock" style="font-size: 9px;"></i>
                            VERIFICADA
                        </div>
                    </div>
                    
                    <!-- INFO DO ASSINANTE -->
                    <div style="margin-top: 12px; padding: 10px 14px; 
                                background: #f8fafc; border-radius: 10px;
                                border-left: 3px solid #10b981; text-align: left;">
                        <div style="font-size: 12px; color: #475569; line-height: 1.6;">
                            <div><strong>Assinante:</strong> Aluno</div>
                            <div><strong>Data/Hora:</strong> ${dataHora}</div>
                            <div><strong>Sessão:</strong> <code style="font-size: 10px; color: #64748b;">${sessaoId.substring(0, 8)}...</code></div>
                        </div>
                    </div>
                    
                    <!-- BOTÕES DE AÇÃO -->
                    <div style="display: flex; gap: 10px; margin-top: 16px;">
                        <button type="button"
                                onclick="gestaoGeral.refazerAssinaturaAlunoInline('${modulo}')"
                                style="flex: 1; padding: 12px; background: #fef3c7; color: #92400e;
                                       border: 2px solid #f59e0b; border-radius: 10px; 
                                       font-weight: 600; font-size: 13px; cursor: pointer;
                                       display: flex; align-items: center; justify-content: center; gap: 6px;">
                            <i class="fas fa-redo"></i> Refazer
                        </button>
                        <button type="button"
                                onclick="gestaoGeral.fecharModalAssinaturaAluno('${modulo}')"
                                style="flex: 2; padding: 12px; 
                                       background: linear-gradient(135deg, #059669, #10b981); 
                                       color: white; border: none; border-radius: 10px;
                                       font-weight: 600; font-size: 13px; cursor: pointer;
                                       display: flex; align-items: center; justify-content: center; gap: 6px;
                                       box-shadow: 0 4px 12px rgba(5, 150, 105, 0.3);">
                            <i class="fas fa-check-circle"></i> Concluir
                        </button>
                    </div>
                </div>
            `;
        }
        
        // Para o monitoramento (a sessão já está assinada)
        pararMonitoramentoSessaoAluno(modulo);
        
        // Atualiza o bloco compacto (fica escondido atrás do modal)
        atualizarStatusAssinadoAluno(modulo, {
            assinaturaBase64: base64,
            assinadaPorNome: 'Aluno',
            assinadaEm: new Date().toISOString()
        });
        
        notificar('✅ Assinatura do aluno registrada com sucesso!', 'success');
        
    } catch (e) {
        console.error('Erro ao salvar assinatura inline do aluno:', e);
        notificar('❌ ' + e.message, 'error');
        if (btn) {
            btn.disabled = false;
            btn.innerHTML = '<i class="fas fa-check"></i> Confirmar Assinatura';
        }
    }
}

async function refazerAssinaturaAlunoInline(modulo) {
    const confirmar = await confirm('Refazer a assinatura do aluno? A atual será descartada.');
    if (!confirmar) return;
    
    const sessaoId = estadoSessaoAssinaturaAluno[modulo]?.sessaoId;
    if (!sessaoId) {
        notificar('⚠️ Sessão não encontrada', 'error');
        return;
    }
    
    try {
        await fetch(`/api/gestao-geral/sessoes-assinatura/${sessaoId}/reset`, {
            method: 'PUT',
            headers: { 'Authorization': `Bearer ${token}` }
        });
    } catch (e) {
        console.warn('Rota /reset não disponível, tentando cancelar e recriar...', e);
        try {
            await fetch(`/api/gestao-geral/sessoes-assinatura/${sessaoId}`, {
                method: 'DELETE',
                headers: { 'Authorization': `Bearer ${token}` }
            });
        } catch (err) {
            console.warn(err);
        }
    }
    
    estadoSessaoAssinaturaAluno[modulo].assinaturaCapturada = null;
    
    // Restaura a view do canvas (recria o HTML original)
    const canvasView = safeGet('modalAssinaturaAlunoCanvasView');
    if (canvasView) {
        canvasView.innerHTML = `
            <div style="background: #f0f9ff; border-radius: 12px; padding: 14px; margin-bottom: 16px; text-align: left;">
                <div style="display: flex; gap: 8px;">
                    <i class="fas fa-info-circle" style="color: #0369a1;"></i>
                    <span style="font-size: 13px; color: #0369a1;">
                        Peça para o aluno assinar no espaço abaixo com o dedo ou mouse.
                    </span>
                </div>
            </div>
            
            <div id="modalAlunoCanvasWrapper" 
                 style="position: relative; background: white; border: 3px dashed #cbd5e0; 
                        border-radius: 16px; overflow: hidden; height: 260px; 
                        margin-bottom: 14px; touch-action: none;">
                <canvas id="modalAlunoCanvasAssinatura" style="width: 100%; height: 100%; display: block;"></canvas>
                <div id="modalAlunoCanvasPlaceholder" 
                     style="position: absolute; top: 50%; left: 50%; 
                            transform: translate(-50%, -50%); text-align: center; 
                            color: #94a3b8; pointer-events: none; width: 100%;">
                    <i class="fas fa-pen-fancy" style="font-size: 28px; display: block; margin-bottom: 5px;"></i>
                    <span style="font-size: 13px;">Assine aqui</span>
                </div>
            </div>
            
            <div style="display: flex; gap: 10px;">
                <button type="button"
                        onclick="gestaoGeral.limparCanvasAlunoInline()"
                        style="flex: 1; padding: 12px; background: #f1f5f9; color: #475569; 
                               border: none; border-radius: 10px; font-weight: 600; 
                               font-size: 14px; cursor: pointer;">
                    <i class="fas fa-eraser"></i> Limpar
                </button>
                <button type="button"
                        id="btnConfirmarAssinaturaAlunoInline"
                        onclick="gestaoGeral.salvarAssinaturaAlunoInline('${modulo}')"
                        disabled
                        style="flex: 2; padding: 12px; background: #cbd5e0; color: white; 
                               border: none; border-radius: 10px; font-weight: 600; 
                               font-size: 14px; cursor: not-allowed;">
                    <i class="fas fa-check"></i> Confirmar Assinatura
                </button>
            </div>
            
            <div style="margin-top: 14px;">
                <button type="button"
                        onclick="gestaoGeral.voltarParaQRCodeAluno('${modulo}')"
                        style="background: transparent; border: none; color: #64748b; 
                               font-size: 13px; cursor: pointer; text-decoration: underline;">
                    <i class="fas fa-arrow-left"></i> Voltar para o QR Code
                </button>
            </div>
        `;
    }
    
    __inlineCanvasAlunoState.inicializado = false;
    setTimeout(() => {
        inicializarCanvasAlunoInline(modulo);
    }, 100);
    
    notificar('✏️ Assinatura do aluno apagada. Pode assinar novamente.', 'info');
}

function fecharModalAssinaturaAluno(modulo) {
    if (estadoSessaoAssinaturaAluno[modulo].modalInstance) {
        estadoSessaoAssinaturaAluno[modulo].modalInstance.hide();
    }
    const modalEl = safeGet('modalAssinaturaAlunoQR');
    if (modalEl) setTimeout(() => modalEl.remove(), 300);
    
    // 🆕 Verifica se já foi assinado
    if (estadoSessaoAssinaturaAluno[modulo].assinaturaCapturada) {
        atualizarStatusAssinadoAluno(modulo, {
            assinaturaBase64: estadoSessaoAssinaturaAluno[modulo].assinaturaCapturada,
            assinadaEm: new Date().toISOString()
        });
    } else {
        mostrarBlocoCompactoAssinaturaAluno(modulo);
    }
}

function mostrarBlocoCompactoAssinaturaAluno(modulo) {
    let bloco = safeGet(`${modulo}BlocoAssinaturaAlunoInfo`);
    
    if (!bloco) {
        bloco = document.createElement('div');
        bloco.id = `${modulo}BlocoAssinaturaAlunoInfo`;
        const check = safeGet(`${modulo}NecessitaAssinaturaAluno`);
        if (check && check.parentElement) {
            check.parentElement.parentElement.appendChild(bloco);
        }
    }
    
    bloco.style.display = 'block';
    bloco.innerHTML = `
        <div class="alert alert-warning" style="font-size: 13px; border-radius: 10px; border-left: 4px solid #f59e0b; margin-top: 10px;">
            <div style="display: flex; align-items: center; gap: 10px; flex-wrap: wrap;">
                <i class="fas fa-clock"></i>
                <div style="flex: 1;">
                    <strong>Aguardando assinatura do aluno...</strong>
                    <p style="margin: 3px 0 0; font-size: 12px;">O aluno precisa escanear o QR Code</p>
                </div>
                <button type="button" class="btn btn-sm btn-warning" 
                        onclick="gestaoGeral.reabrirModalAssinaturaAluno('${modulo}')"
                        style="border-radius: 8px;">
                    <i class="fas fa-qrcode"></i> Mostrar QR
                </button>
            </div>
        </div>
    `;
}

function reabrirModalAssinaturaAluno(modulo) {
    const sessaoId = estadoSessaoAssinaturaAluno[modulo].sessaoId;
    if (!sessaoId) {
        notificar('⚠️ Nenhuma sessão ativa', 'warning');
        return;
    }
    const urlAssinatura = `${window.location.origin}/gestao-geral.html?assinatura=${sessaoId}`;
    abrirModalAssinaturaAluno(modulo, urlAssinatura);
}

function iniciarMonitoramentoSessaoAluno(modulo, sessaoId) {
    pararMonitoramentoSessaoAluno(modulo);
    
    console.log('👀 Monitorando sessão do aluno:', sessaoId);
    
    const intervalId = setInterval(async () => {
        try {
            const response = await fetch(`/api/gestao-geral/sessoes-assinatura/${sessaoId}`);
            
            if (!response.ok) {
                if (response.status === 404) {
                    console.warn('⚠️ Sessão do aluno expirou');
                    pararMonitoramentoSessaoAluno(modulo);
                    
                    estadoSessaoAssinaturaAluno[modulo].sessaoId = null;
                    const check = safeGet(`${modulo}NecessitaAssinaturaAluno`);
                    if (check) check.checked = false;
                    
                    const bloco = safeGet(`${modulo}BlocoAssinaturaAlunoInfo`);
                    if (bloco) bloco.style.display = 'none';
                    
                    notificar('⚠️ Sessão de assinatura do aluno expirou. Marque novamente.', 'warning');
                }
                return;
            }
            
            const data = await response.json();
            if (!data.success) return;
            
            if (data.sessao.status === 'assinado') {
                console.log('✅ Assinatura do aluno capturada!');
                
                estadoSessaoAssinaturaAluno[modulo].assinaturaCapturada = data.sessao.assinaturaBase64;
                
                atualizarStatusAssinadoAluno(modulo, data.sessao);
                pararMonitoramentoSessaoAluno(modulo);
                
                if (estadoSessaoAssinaturaAluno[modulo].modalInstance) {
                    estadoSessaoAssinaturaAluno[modulo].modalInstance.hide();
                }
                const modalEl = safeGet('modalAssinaturaAlunoQR');
                if (modalEl) setTimeout(() => modalEl.remove(), 300);
                
                notificar(`✅ Assinatura do aluno capturada!`, 'success');
                
            } else if (data.sessao.status === 'cancelado') {
                console.log('🚫 Sessão do aluno cancelada');
                pararMonitoramentoSessaoAluno(modulo);
                estadoSessaoAssinaturaAluno[modulo].sessaoId = null;
                
                const check = safeGet(`${modulo}NecessitaAssinaturaAluno`);
                if (check) check.checked = false;
                
                const bloco = safeGet(`${modulo}BlocoAssinaturaAlunoInfo`);
                if (bloco) bloco.style.display = 'none';
            }
        } catch (e) {
            console.warn('Erro no monitoramento do aluno:', e);
        }
    }, 3000);
    
    estadoSessaoAssinaturaAluno[modulo].monitoramentoInterval = intervalId;
}

function pararMonitoramentoSessaoAluno(modulo) {
    const id = estadoSessaoAssinaturaAluno[modulo]?.monitoramentoInterval;
    if (id) {
        clearInterval(id);
        estadoSessaoAssinaturaAluno[modulo].monitoramentoInterval = null;
    }
}

function atualizarStatusAssinadoAluno(modulo, sessao) {
    let bloco = safeGet(`${modulo}BlocoAssinaturaAlunoInfo`);
    
    if (!bloco) {
        bloco = document.createElement('div');
        bloco.id = `${modulo}BlocoAssinaturaAlunoInfo`;
        const check = safeGet(`${modulo}NecessitaAssinaturaAluno`);
        if (check && check.parentElement) {
            check.parentElement.parentElement.appendChild(bloco);
        }
    }
    
    bloco.style.display = 'block';
    bloco.innerHTML = `
        <div style="margin-top: 10px; background: #f0fdf4; border: 2px solid #10b981; border-radius: 12px; padding: 16px; animation: fadeIn 0.3s ease;">
            <div style="display: flex; align-items: center; gap: 12px; margin-bottom: 12px;">
                <div style="width: 32px; height: 32px; border-radius: 50%; background: #10b981; color: white; display: flex; align-items: center; justify-content: center; flex-shrink: 0;">
                    <i class="fas fa-check"></i>
                </div>
                <div style="flex: 1;">
                    <strong style="color: #065f46; font-size: 15px;">Assinatura do Aluno Capturada!</strong>
                    <p style="margin: 2px 0 0; font-size: 12px; color: #047857;">
                        ${sessao.assinadaEm ? `Assinado em ${new Date(sessao.assinadaEm).toLocaleString('pt-BR')}` : ''}
                    </p>
                </div>
            </div>
            
            <div style="background: white; border-radius: 10px; padding: 12px; text-align: center; border: 1px dashed #10b981;">
                <img src="${sessao.assinaturaBase64}" 
                    style="max-width: 100%; max-height: 120px; object-fit: contain;" 
                    alt="Assinatura do Aluno">
            </div>
            
            <button type="button" 
                    onclick="gestaoGeral.refazerAssinaturaAluno('${modulo}')"
                    class="btn btn-sm btn-outline-danger w-100 mt-3"
                    style="border-radius: 8px; font-weight: 600;">
                <i class="fas fa-redo"></i> Refazer Assinatura do Aluno
            </button>
        </div>
    `;
}

async function cancelarSessaoAssinaturaAluno(modulo) {
    const confirmar = await confirm('Cancelar a assinatura do aluno? Ele não poderá mais assinar este atendimento.');
    if (!confirmar) {
        const check = safeGet(`${modulo}NecessitaAssinaturaAluno`);
        if (check) check.checked = true;
        return;
    }
    
    const sessaoId = estadoSessaoAssinaturaAluno[modulo].sessaoId;
    if (sessaoId) {
        try {
            await fetch(`/api/gestao-geral/sessoes-assinatura/${sessaoId}`, {
                method: 'DELETE',
                headers: { 'Authorization': `Bearer ${token}` }
            });
        } catch (e) { console.warn(e); }
    }
    
    pararMonitoramentoSessaoAluno(modulo);
    fecharModalAssinaturaAluno(modulo);
    
    estadoSessaoAssinaturaAluno[modulo].sessaoId = null;
    estadoSessaoAssinaturaAluno[modulo].assinaturaCapturada = null;
    estadoSessaoAssinaturaAluno[modulo].qrCodeDataUrl = null;
    
    const check = safeGet(`${modulo}NecessitaAssinaturaAluno`);
    if (check) check.checked = false;
    
    const bloco = safeGet(`${modulo}BlocoAssinaturaAlunoInfo`);
    if (bloco) bloco.style.display = 'none';
    
    notificar('Sessão do aluno cancelada', 'info');
}

async function refazerAssinaturaAluno(modulo) {
    const confirmar = await confirm('Refazer a assinatura do aluno? A atual será descartada.');
    if (!confirmar) return;
    
    const sessaoId = estadoSessaoAssinaturaAluno[modulo].sessaoId;
    if (sessaoId) {
        try {
            await fetch(`/api/gestao-geral/sessoes-assinatura/${sessaoId}`, {
                method: 'DELETE',
                headers: { 'Authorization': `Bearer ${token}` }
            });
        } catch (e) { console.warn(e); }
    }
    
    pararMonitoramentoSessaoAluno(modulo);
    estadoSessaoAssinaturaAluno[modulo].sessaoId = null;
    estadoSessaoAssinaturaAluno[modulo].assinaturaCapturada = null;
    estadoSessaoAssinaturaAluno[modulo].qrCodeDataUrl = null;
    
    const bloco = safeGet(`${modulo}BlocoAssinaturaAlunoInfo`);
    if (bloco) bloco.style.display = 'none';
    
    const check = safeGet(`${modulo}NecessitaAssinaturaAluno`);
    if (check) {
        check.checked = false;
        check.checked = true;
        await toggleNecessitaAssinaturaAluno(modulo);
    }
}

function limparEstadoSessaoAssinaturaAluno(modulo) {
    estadoSessaoAssinaturaAluno[modulo] = {
        sessaoId: null,
        assinaturaCapturada: null,
        qrCodeDataUrl: null,
        monitoramentoInterval: null,
        modalInstance: null
    };
}
