// frontend/js/supervisao/assinatura-qr.js (extraído de supervisao.js)

// ============================================================================
// ASSINATURA VIA QR CODE (RESPONSÁVEL E ALUNOS)
// modulo: 'supervisao' (responsável), 'aluno', 'editAluno' ou 'aluno_<id>' (coletivo)
// ============================================================================
const ehModuloAluno = modulo => modulo !== 'supervisao';
const quemAssinaTexto = modulo => ehModuloAluno(modulo) ? 'o aluno' : 'o responsável';
const nomeDeQuemAssina = modulo => ehModuloAluno(modulo) ? (window.alunoDoModulo?.(modulo)?.nome || 'Aluno') : 'Responsável';

function estadoAss(modulo) {
    return estadoSessaoAssinatura[modulo] || (estadoSessaoAssinatura[modulo] = {
        sessaoId: null, assinaturaCapturada: null, qrCodeDataUrl: null, monitoramentoInterval: null, modalInstance: null
    });
}

// apaga a sessão sem perguntar (aluno removido, formulário limpo ou edição fechada)
function descartarAssinatura(modulo) {
    const estado = estadoAss(modulo);
    pararPollingAssinatura(modulo);
    const modalEl = safeGet('modalAssinaturaQR');
    if (modalEl?.dataset.modulo === modulo) { estado.modalInstance?.hide(); setTimeout(() => modalEl.remove(), 300); }
    if (estado.sessaoId) fetch(`/api/sessoes-assinatura/${estado.sessaoId}`, { method: 'DELETE', headers: { 'Authorization': `Bearer ${token}` } }).catch(() => {});
    estado.sessaoId = estado.assinaturaCapturada = estado.qrCodeDataUrl = null;
}

async function toggleNecessitaAssinatura(modulo) {
    const check = safeGet(`${modulo}NecessitaAssinatura`);
    if (!check) return;

    if (check.checked) {
        if (ehModuloAluno(modulo) ? !window.alunoDoModulo?.(modulo)?.id : !currentAluno?.id) {
            mostrarToastConcluido('⚠️ Selecione um aluno antes de marcar a assinatura', 'warning');
            check.checked = false;
            return;
        }

        const sessaoId = gerarUUID();
        estadoAss(modulo).sessaoId = sessaoId;
        estadoAss(modulo).assinaturaCapturada = null;

        try {
            const snapshot = montarSnapshotAtendimento(modulo);

            const response = await fetch('/api/sessoes-assinatura', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
                body: JSON.stringify({ sessaoId, tipo: 'supervisao', dadosAtendimento: snapshot })
            });
            const data = await response.json();
            if (!data.success) throw new Error(data.error || 'Erro ao criar sessão');

            const urlAssinatura = `${window.location.origin}/supervisao.html?assinatura=${sessaoId}`;

            try {
                const qrResp = await fetch('/api/qrcode/gerar', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
                    body: JSON.stringify({ url: urlAssinatura })
                });
                const qrData = await qrResp.json();
                estadoAss(modulo).qrCodeDataUrl = (qrData.success && qrData.qrCode)
                    ? qrData.qrCode
                    : `https://api.qrserver.com/v1/create-qr-code/?size=300x300&data=${encodeURIComponent(urlAssinatura)}`;
            } catch (e) {
                estadoAss(modulo).qrCodeDataUrl = `https://api.qrserver.com/v1/create-qr-code/?size=300x300&data=${encodeURIComponent(urlAssinatura)}`;
            }

            abrirModalAssinaturaQR(urlAssinatura, modulo);
            iniciarPollingAssinatura(sessaoId, modulo);

            mostrarToastConcluido('📱 QR Code gerado! Peça para ' + quemAssinaTexto(modulo) + ' escanear.', 'info');

        } catch (e) {
            mostrarToastConcluido('❌ Erro ao criar sessão de assinatura', 'error');
            check.checked = false;
            estadoAss(modulo).sessaoId = null;
        }
    } else {
        await cancelarSessaoAssinatura(modulo);
    }
}

function montarSnapshotAtendimento(modulo = 'supervisao') {
    const doAluno = ehModuloAluno(modulo) ? window.alunoDoModulo?.(modulo) : null;
    const snapshot = {
        alunoId: currentAluno?.id,
        alunoNome: currentAluno?.nome,
        alunoMatricula: currentAluno?.matricula,
        alunoTurma: currentAluno?.turma,
        alunoCurso: currentAluno?.curso,
        alunoFoto: currentAluno?.fotoPerfil,
        tiposTarefa: __tiposSelecionados,
        tipoTarefa: __tiposSelecionados[0],
        tipoTarefaLabel: __tiposSelecionados.map(t => TIPO_LABELS[t] || t).join(' + '),
        descricao: safeGet('descricao')?.value || '',
        observacoes: safeGet('observacoes')?.value || '',
        gravidade: safeGet('gravidade')?.value || 'media',
        prioridade: safeGet('prioridade')?.value || 'normal',
        dataHora: new Date().toISOString(),
        dataHoraFormatada: new Date().toLocaleString('pt-BR'),
        registradoPorNome: JSON.parse(localStorage.getItem('user_data') || '{}').nome || 'Supervisão',
        participantes: __participantesAtendimento.map(p => ({
            usuarioId: p.usuarioId,
            usuarioNome: p.usuarioNome,
            tipo: p.tipo,
            tipoLabel: p.tipoLabel,
            turma: p.usuarioTurma || null,
            eixo: p.usuarioEixo || null,
            filtroValor: p.filtroValor,
            precisaAssinatura: p.precisaAssinatura,
            assinaturaBase64: p.assinaturaCapturada || null
        }))
    };
    if (doAluno) Object.assign(snapshot, {
        alunoId: doAluno.id, alunoNome: doAluno.nome, alunoMatricula: doAluno.matricula,
        alunoTurma: doAluno.turma, alunoCurso: doAluno.curso, alunoFoto: doAluno.fotoPerfil,
        assinanteNome: doAluno.nome, participantes: []
    });
    return snapshot;
}

function abrirModalAssinaturaQR(urlAssinatura, modulo = 'supervisao') {
    const antigo = safeGet('modalAssinaturaQR');
    if (antigo) {
        bootstrap.Modal.getInstance(antigo)?.dispose(); // remove também o fundo escuro
        antigo.remove();
    }

    const qrUrl = estadoAss(modulo).qrCodeDataUrl ||
        `https://api.qrserver.com/v1/create-qr-code/?size=300x300&data=${encodeURIComponent(urlAssinatura)}`;

    const modalHtml = `
        <div class="modal fade" id="modalAssinaturaQR" data-modulo="${modulo}" style="z-index:2000;" tabindex="-1" data-bs-backdrop="static" data-bs-keyboard="false">
            <div class="modal-dialog modal-dialog-centered">
                <div class="modal-content" style="border-radius: 20px; border: none; overflow: hidden;">
                    <div class="modal-header" style="background: linear-gradient(135deg, #0ea5e9, #0284c7); color: white; border: none; padding: 20px 25px;">
                        <h5 class="modal-title" style="display: flex; align-items: center; gap: 10px;">
                            <i class="fas fa-signature"></i> Aguardando Assinatura
                        </h5>
                        <button type="button" class="btn-close btn-close-white" onclick="fecharModalAssinaturaQR('${modulo}')"></button>
                    </div>

                    <div class="modal-body" style="padding: 30px; text-align: center;">
                        <div id="supervisaoQrView">
                            <div id="statusAssinaturaQR" style="margin-bottom: 20px;">
                                <div style="background: #fef3c7; border-radius: 12px; padding: 14px; display: flex; align-items: center; gap: 12px; text-align: left;">
                                    <div style="width: 40px; height: 40px; border-radius: 50%; border: 4px solid #f59e0b; border-top-color: transparent; animation: spin 1s linear infinite; flex-shrink: 0;"></div>
                                    <div>
                                        <strong style="color: #92400e;">Aguardando assinatura...</strong>
                                        <p style="margin: 3px 0 0; font-size: 13px; color: #78350f;">
                                            Peça para ${quemAssinaTexto(modulo)} escanear o QR Code abaixo
                                        </p>
                                    </div>
                                </div>
                            </div>

                            <div style="background: white; border: 2px solid #e2e8f0; border-radius: 16px; padding: 20px; display: inline-block;">
                                <img src="${qrUrl}" alt="QR Code para assinatura" style="width: 260px; height: 260px; display: block;" id="qrCodeImage">
                                <p style="margin: 12px 0 0; font-size: 13px; color: #64748b;">
                                    <i class="fas fa-mobile-alt"></i> Aponte a câmera do celular
                                </p>
                            </div>

                            <div style="margin-top: 20px; padding: 14px; background: #f0f9ff; border-radius: 12px; font-size: 13px; color: #075985; text-align: left;">
                                <div style="display: flex; gap: 8px; margin-bottom: 6px;">
                                    <i class="fas fa-info-circle"></i>
                                    <span><strong>${ehModuloAluno(modulo) ? 'O aluno' : 'O responsável'} assina direto no celular dele.</strong> Assim que ele confirmar, você verá aqui automaticamente.</span>
                                </div>
                                <div style="display: flex; gap: 8px;">
                                    <i class="fas fa-clock"></i>
                                    <span>Sessão válida por <strong>30 minutos</strong>.</span>
                                </div>
                            </div>

                            <div style="margin-top: 16px;">
                                <button onclick="copiarLinkAssinatura('${urlAssinatura}')" class="btn-copiar-link">
                                    <i class="fas fa-link"></i> Copiar link de assinatura
                                </button>
                            </div>

                            <div style="margin-top: 14px; padding-top: 14px; border-top: 1px dashed #cbd5e1;">
                                <p style="margin: 0 0 8px; font-size: 12px; color: #64748b;">Não consegue escanear?</p>
                                <button type="button" onclick="mostrarCanvasAssinaturaInline('${modulo}')"
                                        style="background: transparent; border: none; color: #0ea5e9; font-weight: 600; font-size: 14px; cursor: pointer; text-decoration: underline; padding: 6px 10px; border-radius: 8px;">
                                    <i class="fas fa-pen-fancy"></i> Assinar aqui mesmo
                                </button>
                            </div>
                        </div>

                        <div id="supervisaoCanvasView" style="display: none;">
                            <div style="background: #f0f9ff; border-radius: 12px; padding: 14px; margin-bottom: 16px; text-align: left;">
                                <div style="display: flex; gap: 8px;">
                                    <i class="fas fa-info-circle" style="color: #0369a1;"></i>
                                    <span style="font-size: 13px; color: #0369a1;">
                                        Peça para ${quemAssinaTexto(modulo)} assinar no espaço abaixo com o dedo ou mouse.
                                    </span>
                                </div>
                            </div>

                            <div id="supervisaoModalCanvasWrapper"
                                 style="position: relative; background: white; border: 3px dashed #cbd5e0; border-radius: 16px; overflow: hidden; height: 260px; margin-bottom: 14px; touch-action: none;">
                                <canvas id="supervisaoModalCanvas" style="width: 100%; height: 100%; display: block;"></canvas>
                                <div id="supervisaoModalPlaceholder"
                                     style="position: absolute; top: 50%; left: 50%; transform: translate(-50%, -50%); text-align: center; color: #94a3b8; pointer-events: none; width: 100%;">
                                    <i class="fas fa-pen-fancy" style="font-size: 28px; display: block; margin-bottom: 5px;"></i>
                                    <span style="font-size: 13px;">Assine aqui</span>
                                </div>
                            </div>

                            <div style="display: flex; gap: 10px;">
                                <button type="button" onclick="limparCanvasInline('${modulo}')"
                                        style="flex: 1; padding: 12px; background: #f1f5f9; color: #475569; border: none; border-radius: 10px; font-weight: 600; font-size: 14px; cursor: pointer;">
                                    <i class="fas fa-eraser"></i> Limpar
                                </button>
                                <button type="button" id="supervisaoBtnConfirmarInline"
                                        onclick="salvarAssinaturaInline('${modulo}')"
                                        disabled
                                        style="flex: 2; padding: 12px; background: #cbd5e0; color: white; border: none; border-radius: 10px; font-weight: 600; font-size: 14px; cursor: not-allowed;">
                                    <i class="fas fa-check"></i> Confirmar Assinatura
                                </button>
                            </div>

                            <div style="margin-top: 14px;">
                                <button type="button" onclick="voltarParaQRCode('${modulo}')"
                                        style="background: transparent; border: none; color: #64748b; font-size: 13px; cursor: pointer; text-decoration: underline;">
                                    <i class="fas fa-arrow-left"></i> Voltar para o QR Code
                                </button>
                            </div>
                        </div>
                    </div>

                    <div class="modal-footer" style="border-top: 1px solid #e5e7eb; padding: 15px 25px; justify-content: space-between;">
                        <button type="button" class="btn btn-outline-secondary" onclick="fecharModalAssinaturaQR('${modulo}')" style="border-radius: 10px;">
                            <i class="fas fa-eye-slash"></i> Ocultar
                        </button>
                        <button type="button" class="btn btn-danger" onclick="cancelarSessaoAssinatura('${modulo}')" style="border-radius: 10px;">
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
    estadoAss(modulo).modalInstance = new bootstrap.Modal(safeGet('modalAssinaturaQR'));
    estadoAss(modulo).modalInstance.show();
}

function mostrarCanvasAssinaturaInline(modulo) {
    const qrView = safeGet('supervisaoQrView');
    const canvasView = safeGet('supervisaoCanvasView');
    if (!qrView || !canvasView) return;

    qrView.style.display = 'none';
    canvasView.style.display = 'block';

    setTimeout(() => inicializarCanvasInlineSup(), 50);
}

function voltarParaQRCode(modulo) {
    const qrView = safeGet('supervisaoQrView');
    const canvasView = safeGet('supervisaoCanvasView');
    if (!qrView || !canvasView) return;

    canvasView.style.display = 'none';
    qrView.style.display = 'block';
}

function inicializarCanvasInlineSup() {
    const canvas = safeGet('supervisaoModalCanvas');
    const wrapper = safeGet('supervisaoModalCanvasWrapper');
    const placeholder = safeGet('supervisaoModalPlaceholder');
    if (!canvas || !wrapper) return;

    __inlineCanvasStateSup.canvas = canvas;
    __inlineCanvasStateSup.wrapper = wrapper;
    __inlineCanvasStateSup.placeholder = placeholder;
    __inlineCanvasStateSup.desenhando = false;
    __inlineCanvasStateSup.temAssinatura = false;

    const rect = wrapper.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) {
        setTimeout(() => inicializarCanvasInlineSup(), 100);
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
    ctx.strokeStyle = '#0ea5e9';
    __inlineCanvasStateSup.ctx = ctx;

    const btn = safeGet('supervisaoBtnConfirmarInline');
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
        __inlineCanvasStateSup.desenhando = true;
        __inlineCanvasStateSup.temAssinatura = true;
        const p = getPos(e);
        __inlineCanvasStateSup.lastX = p.x;
        __inlineCanvasStateSup.lastY = p.y;
        if (wrapper) { wrapper.style.borderColor = '#0ea5e9'; wrapper.style.borderStyle = 'solid'; }
        if (placeholder) placeholder.style.opacity = '0';
        if (btn) {
            btn.disabled = false;
            btn.style.background = 'linear-gradient(135deg, #10b981, #059669)';
            btn.style.cursor = 'pointer';
        }
    };

    const desenhar = (e) => {
        if (!__inlineCanvasStateSup.desenhando) return;
        e.preventDefault();
        const p = getPos(e);
        __inlineCanvasStateSup.ctx.beginPath();
        __inlineCanvasStateSup.ctx.moveTo(__inlineCanvasStateSup.lastX, __inlineCanvasStateSup.lastY);
        __inlineCanvasStateSup.ctx.lineTo(p.x, p.y);
        __inlineCanvasStateSup.ctx.stroke();
        __inlineCanvasStateSup.lastX = p.x;
        __inlineCanvasStateSup.lastY = p.y;
    };

    const parar = (e) => {
        if (e?.preventDefault) e.preventDefault();
        __inlineCanvasStateSup.desenhando = false;
    };

    canvas.addEventListener('touchstart', iniciar, { passive: false });
    canvas.addEventListener('touchmove', desenhar, { passive: false });
    canvas.addEventListener('touchend', parar, { passive: false });
    canvas.addEventListener('touchcancel', parar, { passive: false });
    canvas.addEventListener('mousedown', iniciar);
    canvas.addEventListener('mousemove', desenhar);
    canvas.addEventListener('mouseup', parar);
    canvas.addEventListener('mouseleave', () => { if (__inlineCanvasStateSup.desenhando) parar(); });
}

function limparCanvasInline(modulo) {
    const canvas = __inlineCanvasStateSup.canvas;
    const ctx = __inlineCanvasStateSup.ctx;
    if (!canvas || !ctx) return;

    const rect = canvas.getBoundingClientRect();
    ctx.clearRect(0, 0, rect.width, rect.height);
    __inlineCanvasStateSup.temAssinatura = false;

    if (__inlineCanvasStateSup.placeholder) __inlineCanvasStateSup.placeholder.style.opacity = '1';
    if (__inlineCanvasStateSup.wrapper) {
        __inlineCanvasStateSup.wrapper.style.borderColor = '#cbd5e0';
        __inlineCanvasStateSup.wrapper.style.borderStyle = 'dashed';
    }

    const btn = safeGet('supervisaoBtnConfirmarInline');
    if (btn) {
        btn.disabled = true;
        btn.style.background = '#cbd5e0';
        btn.style.cursor = 'not-allowed';
    }
}

async function salvarAssinaturaInline(modulo) {
    if (!__inlineCanvasStateSup.temAssinatura || !__inlineCanvasStateSup.canvas) {
        mostrarToastConcluido('⚠️ Assine antes de confirmar', 'warning');
        return;
    }

    const sessaoId = estadoAss(modulo)?.sessaoId;
    if (!sessaoId) {
        mostrarToastConcluido('⚠️ Sessão não encontrada', 'error');
        return;
    }

    const btn = safeGet('supervisaoBtnConfirmarInline');
    if (btn) { btn.disabled = true; btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Salvando...'; }

    try {
        const base64 = typeof exportarAssinaturaCompacta === 'function'
            ? exportarAssinaturaCompacta(__inlineCanvasStateSup.canvas)
            : __inlineCanvasStateSup.canvas.toDataURL('image/png');

        const response = await fetch(`/api/sessoes-assinatura/${sessaoId}/assinar`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ assinaturaBase64: base64, assinanteNome: nomeDeQuemAssina(modulo) })
        });
        const data = await response.json();
        if (!data.success) throw new Error(data.error || 'Erro ao salvar');

        estadoAss(modulo).assinaturaCapturada = base64;

        const canvasView = safeGet('supervisaoCanvasView');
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
                            <p style="margin: 0; font-size: 13px; opacity: 0.95;">Confirmada em ${agora}</p>
                        </div>
                    </div>
                    <div style="text-align: left; margin-bottom: 10px;">
                        <span style="font-size: 11px; color: #64748b; text-transform: uppercase; font-weight: 700; letter-spacing: 0.5px;"><i class="fas fa-signature"></i> Assinatura capturada</span>
                    </div>
                    <div style="position: relative; background: #f0fdf4; border: 3px solid #10b981; border-radius: 16px; overflow: hidden; height: 220px; display: flex; align-items: center; justify-content: center; padding: 12px; box-sizing: border-box; box-shadow: inset 0 2px 8px rgba(16, 185, 129, 0.08);">
                        <img src="${base64}" alt="Assinatura" style="max-width: 100%; max-height: 100%; object-fit: contain; display: block;">
                        <div style="position: absolute; top: 10px; right: 10px; background: #10b981; color: white; padding: 4px 10px; border-radius: 20px; font-size: 10px; font-weight: 700; display: flex; align-items: center; gap: 4px; box-shadow: 0 2px 8px rgba(16, 185, 129, 0.4);">
                            <i class="fas fa-lock" style="font-size: 9px;"></i> VERIFICADA
                        </div>
                    </div>
                    <div style="display: flex; gap: 10px; margin-top: 16px;">
                        <button type="button" onclick="refazerAssinaturaSupervisao('${modulo}')" style="flex: 1; padding: 12px; background: #fef3c7; color: #92400e; border: 2px solid #f59e0b; border-radius: 10px; font-weight: 600; font-size: 13px; cursor: pointer;">
                            <i class="fas fa-redo"></i> Refazer
                        </button>
                        <button type="button" onclick="fecharModalAssinaturaQR('${modulo}')" style="flex: 2; padding: 12px; background: linear-gradient(135deg, #0ea5e9, #0284c7); color: white; border: none; border-radius: 10px; font-weight: 600; font-size: 13px; cursor: pointer;">
                            <i class="fas fa-check-circle"></i> Concluir
                        </button>
                    </div>
                </div>`;
        }

        pararPollingAssinatura(modulo);
        atualizarStatusAssinado({
            assinaturaBase64: base64,
            assinadaPorNome: nomeDeQuemAssina(modulo),
            assinadaEm: new Date().toISOString()
        }, modulo);
        mostrarToastConcluido('✅ Assinatura registrada com sucesso!', 'success');

    } catch (e) {
        mostrarToastConcluido('❌ ' + e.message, 'error');
        if (btn) { btn.disabled = false; btn.innerHTML = '<i class="fas fa-check"></i> Confirmar Assinatura'; }
    }
}

function fecharModalAssinaturaQR(modulo = 'supervisao') {
    if (estadoAss(modulo).modalInstance) {
        estadoAss(modulo).modalInstance.hide();
    }
    const modalEl = safeGet('modalAssinaturaQR');
    if (modalEl?.dataset.modulo === modulo) setTimeout(() => modalEl.remove(), 300);

    if (estadoAss(modulo).assinaturaCapturada) {
        atualizarStatusAssinado({
            assinaturaBase64: estadoAss(modulo).assinaturaCapturada,
            assinadaPorNome: nomeDeQuemAssina(modulo),
            assinadaEm: new Date().toISOString()
        }, modulo);
    } else {
        mostrarBlocoCompactoAssinatura(modulo);
    }
}

function mostrarBlocoCompactoAssinatura(modulo = 'supervisao') {
    let bloco = safeGet(`${modulo}BlocoAssinaturaInfo`);
    if (!bloco) {
        bloco = document.createElement('div');
        bloco.id = `${modulo}BlocoAssinaturaInfo`;
        const check = safeGet(`${modulo}NecessitaAssinatura`);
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
                    <strong>Aguardando assinatura...</strong>
                    <p style="margin: 3px 0 0; font-size: 12px;">${ehModuloAluno(modulo) ? 'O aluno' : 'O responsável'} precisa escanear o QR Code</p>
                </div>
                <button type="button" class="btn btn-sm btn-warning" onclick="reabrirModalAssinaturaQR('${modulo}')" style="border-radius: 8px;">
                    <i class="fas fa-qrcode"></i> Mostrar QR
                </button>
            </div>
        </div>`;
}

function reabrirModalAssinaturaQR(modulo = 'supervisao') {
    if (!estadoAss(modulo).sessaoId) {
        mostrarToastConcluido('⚠️ Nenhuma sessão ativa', 'warning');
        return;
    }
    const urlAssinatura = `${window.location.origin}/supervisao.html?assinatura=${estadoAss(modulo).sessaoId}`;
    abrirModalAssinaturaQR(urlAssinatura, modulo);
}

async function copiarLinkAssinatura(url) {
    try {
        await navigator.clipboard.writeText(url);
        mostrarToastConcluido('✅ Link copiado!', 'success');
    } catch (e) {
        prompt('Copie o link:', url);
    }
}

function iniciarPollingAssinatura(sessaoId, modulo = 'supervisao') {
    pararPollingAssinatura(modulo);

    estadoAss(modulo).monitoramentoInterval = setInterval(async () => {
        try {
            const response = await fetch(`/api/sessoes-assinatura/${sessaoId}`, {
                headers: { 'Authorization': `Bearer ${token}` }
            });
            if (!response.ok) {
                if (response.status === 404) pararPollingAssinatura(modulo);
                return;
            }
            const data = await response.json();
            if (!data.success || !data.sessao) return;

            if (data.sessao.status === 'assinado') {
                estadoAss(modulo).assinaturaCapturada = data.sessao.assinaturaBase64;
                atualizarStatusAssinado(data.sessao, modulo);
                pararPollingAssinatura(modulo);

                const modalEl = safeGet('modalAssinaturaQR');
                if (modalEl?.dataset.modulo === modulo) {
                    const modal = bootstrap.Modal.getInstance(modalEl);
                    if (modal) modal.hide();
                    setTimeout(() => modalEl.remove(), 300);
                }
                mostrarToastConcluido(`✅ Assinatura capturada por ${data.sessao.assinadaPorNome || 'Responsável'}!`, 'success');
            } else if (data.sessao.status === 'cancelado') {
                pararPollingAssinatura(modulo);
            }
        } catch (e) {}
    }, 3000);
}

function pararPollingAssinatura(modulo = 'supervisao') {
    if (estadoAss(modulo).monitoramentoInterval) {
        clearInterval(estadoAss(modulo).monitoramentoInterval);
        estadoAss(modulo).monitoramentoInterval = null;
    }
}

function pararMonitoramentoSessao(modulo = 'supervisao') {
    pararPollingAssinatura(modulo);
}

function atualizarStatusAssinado(sessao, modulo = 'supervisao') {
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
                    <p style="margin: 3px 0 0; font-size: 12px; color: #047857;">
                        Assinado por <strong>${escapeHTML(sessao.assinadaPorNome || '')}</strong>
                        ${sessao.assinadaEm ? ` em ${new Date(sessao.assinadaEm).toLocaleString('pt-BR')}` : ''}
                    </p>
                </div>
            </div>
            <div style="background: white; border-radius: 8px; padding: 8px; text-align: center;">
                <img src="${sessao.assinaturaBase64}" style="max-width: 100%; max-height: 100px;" alt="Assinatura">
            </div>
            <button type="button" onclick="refazerAssinaturaSupervisao('${modulo}')" class="btn btn-sm btn-outline-danger w-100 mt-2" style="border-radius: 8px;">
                <i class="fas fa-redo"></i> Refazer Assinatura
            </button>
        </div>`;
}

async function cancelarSessaoAssinatura(modulo = 'supervisao') {
    const confirmar = await confirm('Cancelar a assinatura deste atendimento?');
    if (!confirmar) {
        const check = safeGet(`${modulo}NecessitaAssinatura`);
        if (check) check.checked = true;
        return;
    }

    const sessaoId = estadoAss(modulo).sessaoId;
    if (sessaoId) {
        try {
            await fetch(`/api/sessoes-assinatura/${sessaoId}`, {
                method: 'DELETE',
                headers: { 'Authorization': `Bearer ${token}` }
            });
        } catch (e) {}
    }

    pararPollingAssinatura(modulo);
    fecharModalAssinaturaQR(modulo);
    estadoAss(modulo).sessaoId = null;
    estadoAss(modulo).assinaturaCapturada = null;
    estadoAss(modulo).qrCodeDataUrl = null;

    const check = safeGet(`${modulo}NecessitaAssinatura`);
    if (check) check.checked = false;

    const bloco = safeGet(`${modulo}BlocoAssinaturaInfo`);
    if (bloco) bloco.style.display = 'none';

    mostrarToastConcluido('Sessão cancelada', 'info');
}

async function refazerAssinaturaSupervisao(modulo = 'supervisao') {
    const confirmar = await confirm('Refazer a assinatura? A atual será descartada.');
    if (!confirmar) return;

    const sessaoId = estadoAss(modulo).sessaoId;
    if (sessaoId) {
        try {
            await fetch(`/api/sessoes-assinatura/${sessaoId}`, {
                method: 'DELETE',
                headers: { 'Authorization': `Bearer ${token}` }
            });
        } catch (e) {}
    }

    pararPollingAssinatura(modulo);
    estadoAss(modulo).sessaoId = null;
    estadoAss(modulo).assinaturaCapturada = null;
    estadoAss(modulo).qrCodeDataUrl = null;

    const bloco = safeGet(`${modulo}BlocoAssinaturaInfo`);
    if (bloco) bloco.style.display = 'none';

    const check = safeGet(`${modulo}NecessitaAssinatura`);
    if (check) { check.checked = false; check.checked = true; await toggleNecessitaAssinatura(modulo); }
}

window.toggleNecessitaAssinatura = toggleNecessitaAssinatura;

window.abrirModalAssinaturaQR = abrirModalAssinaturaQR;

window.fecharModalAssinaturaQR = fecharModalAssinaturaQR;

window.reabrirModalAssinaturaQR = reabrirModalAssinaturaQR;

window.copiarLinkAssinatura = copiarLinkAssinatura;

window.cancelarSessaoAssinatura = cancelarSessaoAssinatura;

window.refazerAssinaturaSupervisao = refazerAssinaturaSupervisao;

window.mostrarCanvasAssinaturaInline = mostrarCanvasAssinaturaInline;

window.voltarParaQRCode = voltarParaQRCode;

window.limparCanvasInline = limparCanvasInline;

window.salvarAssinaturaInline = salvarAssinaturaInline;

window.descartarAssinatura = descartarAssinatura;