// frontend/js/gestao-geral/assinatura-responsavel.js (extraído de gestao-geral.js)

/**
 * Marca/desmarca necessidade de assinatura.
 * Ao marcar: cria sessão + gera QR + abre modal + inicia polling
 * Ao desmarcar: cancela a sessão
 */
async function toggleNecessitaAssinatura(modulo) {
    const check = safeGet(`${modulo}NecessitaAssinatura`);
    if (!check) return;
    
    if (check.checked) {
        // 1. CAPTURA DO ALUNO
        let alunoId = null, alunoNome = null, alunoTurma = null, alunoCurso = null, alunoMatricula = null;
        
        if (modulo === 'atraso') {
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
        } else {
            const est = estados[modulo];
            if (est?.currentAluno?.id) {
                alunoId = est.currentAluno.id; alunoNome = est.currentAluno.nome;
                alunoTurma = est.currentAluno.turma; alunoCurso = est.currentAluno.curso; alunoMatricula = est.currentAluno.matricula;
            }
            if (!alunoId) {
                const P = getPrefixo(modulo);
                const nomeDOM = safeGet(`alunoNome${P}`)?.textContent?.trim();
                if (nomeDOM && nomeDOM !== '-') {
                    alunoNome = nomeDOM; alunoMatricula = safeGet(`alunoMatricula${P}`)?.textContent?.trim();
                    alunoTurma = safeGet(`alunoTurma${P}`)?.textContent?.trim(); alunoCurso = safeGet(`alunoCurso${P}`)?.textContent?.trim();
                    alunoId = "DOM_" + Date.now();
                }
            }
        }
        
        if (!alunoId || !alunoNome) {
            notificar('⚠️ Selecione um aluno antes de marcar a assinatura', 'warning');
            check.checked = false;
            return;
        }

        // 2. CAPTURA DOS DADOS (APENAS DO MÓDULO ATUAL)
        let snapshot = {
            alunoId, alunoNome, alunoMatricula: alunoMatricula || '', alunoTurma: alunoTurma || '', alunoCurso: alunoCurso || ''
        };

        if (modulo === 'atraso') {
            const motivosLabel = { 'onibus': 'Ônibus', 'transito': 'Trânsito', 'problemas_pessoais': 'Problemas Pessoais', 'fardamento': 'Fardamento', 'outros': 'Outros' };
            let motVal = safeGet('motivoSelecionado')?.value || (document.querySelector('#formRegistro .tipo-card.selected')?.getAttribute('data-tipo')) || (typeof motivoSelecionado !== 'undefined' ? motivoSelecionado : '');
            const motivoOutrosTxt = safeGet('motivoOutrosTexto')?.value || '';
            let label = motivosLabel[motVal] || motVal;
            if (motVal === 'outros' && motivoOutrosTxt) label = `Outros (${motivoOutrosTxt})`;

            const dataStr = safeGet('atrasoData')?.value || '';
            const horaChegada = safeGet('atrasoHoraChegada')?.value || '';

            snapshot = {
                ...snapshot,
                motivo: motVal || 'onibus',
                motivoLabel: label || 'Não informado',
                motivoOutros: motivoOutrosTxt,
                descricao: safeGet('descricao')?.value || '',
                observacoes: safeGet('observacoes')?.value || '',
                data: dataStr,
                dataFormatada: dataStr ? new Date(dataStr + 'T12:00:00').toLocaleDateString('pt-BR') : '',
                entradaCompleta: horaChegada,
                horarioPrevisto: safeGet('horarioPrevisto')?.value || '',
                // 🆕 Dados do responsável
                responsavelNome: safeGet('atrasoResponsavelNome')?.value || '',
                responsavelCPF: safeGet('atrasoResponsavelCPF')?.value || '',
                responsavelTelefone: safeGet('atrasoResponsavelTelefone')?.value || ''
            };
        } else {
            const P = getPrefixo(modulo);
            const I = getPrefixoInput(modulo);
            const est = estados[modulo];
            
            const motivosLabelMod = {
                'problemas_pessoais': 'Problemas Pessoais', 'problemas_saude': 'Problemas de Saúde',
                'problemas_saude_responsavel_buscou': 'Problemas de Saúde (Responsável veio buscar)',
                'problemas_saude_responsavel_whatsapp': 'Problemas de Saúde (Responsável via WhatsApp)',
                'necessita_ausentar_retornar': 'Necessita se ausentar e retornar',
                'viagens': 'Viagens', 'consultas': 'Consultas', 'viagem': 'Viagem',
                'tratamento_medico': 'Tratamento Médico', 'outros': 'Outros'
            };

            let motivoInput = safeGet(`${I}MotivoSelecionado`)?.value || est?.motivoSelecionado || (document.querySelector(`#form${P} .tipo-card.selected`)?.getAttribute('data-tipo')) || '';
            const motivoOutrosMod = safeGet(`${I}MotivoOutros`)?.value || '';
            let labelMod = motivosLabelMod[motivoInput] || motivoInput;
            if (motivoInput === 'outros' && motivoOutrosMod) labelMod = `Outros (${motivoOutrosMod})`;

            snapshot = {
                ...snapshot,
                motivo: motivoInput,
                motivoLabel: labelMod,
                motivoOutros: motivoOutrosMod,
                responsavelNome: safeGet(`${I}ResponsavelNome`)?.value || '',
                responsavelCPF: safeGet(`${I}ResponsavelCPF`)?.value || '',
                responsavelTelefone: safeGet(`${I}ResponsavelTelefone`)?.value || '',
                observacoes: safeGet(`${I}Observacoes`)?.value || '',
                data: safeGet(`${I}Data`)?.value || ''
            };

            if (modulo === 'autorizacao') {
                const dEntrada = safeGet('autorizacaoDataEntrada')?.value || '';
                const hEntrada = safeGet('autorizacaoHorarioEntrada')?.value || '';
                const dSaida = safeGet('autorizacaoDataSaida')?.value || '';
                const hSaida = safeGet('autorizacaoHorarioSaida')?.value || '';
                
                let entradaCompleta = (dEntrada || hEntrada) 
                    ? `${dEntrada ? new Date(dEntrada+'T12:00:00').toLocaleDateString('pt-BR') : ''} ${hEntrada ? 'às '+hEntrada : ''}`.trim() 
                    : null;
                let saidaCompleta = (dSaida || hSaida) 
                    ? `${dSaida ? new Date(dSaida+'T12:00:00').toLocaleDateString('pt-BR') : ''} ${hSaida ? 'às '+hSaida : ''}`.trim() 
                    : null;

                snapshot.dataEntrada = dEntrada || null;
                snapshot.horarioEntrada = hEntrada || null;
                snapshot.dataSaida = dSaida || null;
                snapshot.horarioSaida = hSaida || null;
                snapshot.entradaCompleta = entradaCompleta;
                snapshot.saidaCompleta = saidaCompleta;
            }

            if (modulo === 'justificativa' || modulo === 'segundaChamada') {
                const pIni = safeGet(`${I}PeriodoFaltaInicio`)?.value || '';
                const pFim = safeGet(`${I}PeriodoFaltaFim`)?.value || '';
                let pFormatado = '';
                if (pIni) {
                    const dIni = new Date(pIni + 'T12:00:00');
                    const dFim = pFim ? new Date(pFim + 'T12:00:00') : dIni;
                    const fmt = d => d.toLocaleDateString('pt-BR');
                    pFormatado = dIni.getTime() === dFim.getTime() ? fmt(dIni) : `${fmt(dIni)} a ${fmt(dFim)}`;
                }
                snapshot.periodoFaltaInicio = pIni || null;
                snapshot.periodoFaltaFim = pFim || pIni || null;
                snapshot.periodoFaltaFormatado = pFormatado;
            }

            if (modulo === 'segundaChamada') {
                let tProva = safeGet('segundaChamadaTipoProvaPerdida')?.value || '';
                const tProvaOutros = safeGet('segundaChamadaTipoProvaOutros')?.value || '';
                let pProva = safeGet('segundaChamadaPeriodoProva')?.value || '';
                let tipoProvaFormatado = tProva ? ((tProva === 'Outros' && tProvaOutros) ? `Outros (${tProvaOutros})` : tProva) : null;

                snapshot.tipoProvaPerdida = tProva || null;
                snapshot.tipoProvaPerdidaOutros = tProvaOutros || null;
                snapshot.tipoProvaPerdidaFormatado = tipoProvaFormatado;
                snapshot.periodoProva = pProva || null;
            }
            
            if (modulo === 'uniforme') {
                const uIni = safeGet('uniformePeriodoInicio')?.value || '';
                const uFim = safeGet('uniformePeriodoFim')?.value || '';
                let uFormatado = '';
                if (uIni) {
                    const dIni = new Date(uIni + 'T12:00:00');
                    const dFim = uFim ? new Date(uFim + 'T12:00:00') : dIni;
                    const fmt = d => d.toLocaleDateString('pt-BR');
                    uFormatado = dIni.getTime() === dFim.getTime() ? fmt(dIni) : `${fmt(dIni)} a ${fmt(dFim)}`;
                }
                snapshot.uniformePeriodoInicio = uIni || null;
                snapshot.uniformePeriodoFim = uFim || null;
                snapshot.uniformePeriodoFormatado = uFormatado;
            }
        }
        
        console.log('%c📦 ENVIANDO PARA O BANCO:', 'background:#10b981;color:white;padding:4px;font-weight:bold;', snapshot);
        
        const sessaoId = gerarUUID();
        estadoSessaoAssinatura[modulo].sessaoId = sessaoId;
        estadoSessaoAssinatura[modulo].assinaturaCapturada = null;
        
        try {
            const tipoSessao = modulo === 'atraso' ? 'atraso' : modulo === 'segundaChamada' ? 'segunda_chamada' : modulo;
            const response = await fetch('/api/gestao-geral/sessoes-assinatura', {
                method: 'POST', headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
                body: JSON.stringify({ sessaoId, tipo: tipoSessao, dadosAtendimento: snapshot })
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
                estadoSessaoAssinatura[modulo].qrCodeDataUrl = (qrData.success && qrData.qrCode) ? qrData.qrCode : `https://api.qrserver.com/v1/create-qr-code/?size=300x300&data=${encodeURIComponent(urlAssinatura)}`;
            } catch (e) {
                estadoSessaoAssinatura[modulo].qrCodeDataUrl = `https://api.qrserver.com/v1/create-qr-code/?size=300x300&data=${encodeURIComponent(urlAssinatura)}`;
            }
            
            abrirModalAssinatura(modulo, urlAssinatura);
            iniciarMonitoramentoSessao(modulo, sessaoId);
            notificar('📱 QR Code gerado!', 'info');
        } catch (e) {
            console.error('Erro:', e);
            notificar('❌ Erro: ' + e.message, 'error');
            check.checked = false;
            estadoSessaoAssinatura[modulo].sessaoId = null;
        }
    } else {
        await cancelarSessaoAssinatura(modulo);
    }
}

/**
 * Monta snapshot dos dados atuais para exibir na tela de assinatura.
 */
function montarSnapshotAtendimento(modulo) {
    const est = estados[modulo];
    if (!est) {
        console.error(`❌ [${modulo}] Estado não encontrado!`);
        return { alunoId: null };
    }

    let aluno = est.currentAluno;
    
    if (!aluno || !aluno.id) {
        const P = getPrefixo(modulo);
        const nomeNaTela = safeGet(`alunoNome${P}`)?.textContent;
        
        if (nomeNaTela && nomeNaTela !== '-') {
            aluno = {
                id: "SALVO_PELA_TELA_" + Date.now(), 
                nome: nomeNaTela,
                turma: safeGet(`alunoTurma${P}`)?.textContent || '',
                curso: safeGet(`alunoCurso${P}`)?.textContent || '',
                matricula: safeGet(`alunoMatricula${P}`)?.textContent || ''
            };
        }
    }

    if (!aluno || !aluno.id) {
        console.error(`❌ [${modulo}] Impossível capturar o aluno.`);
        return { alunoId: null };
    }

    const cfg = getCfg(modulo);
    const I = getPrefixoInput(modulo);

    if (modulo === 'atraso') {
        const motivosLabel = {
            'onibus': 'Ônibus',
            'transito': 'Trânsito',
            'problemas_pessoais': 'Problemas Pessoais',
            'fardamento': 'Fardamento',
            'outros': 'Outros'
        };
        
        const motivosArr = Array.isArray(__motivosSelecionados) && __motivosSelecionados.length > 0
            ? __motivosSelecionados
            : (motivoSelecionado ? [motivoSelecionado] : []);
        
        const labelMotivos = motivosArr.map(m => motivosLabel[m] || m).join(' + ');
        
        return {
            alunoId: aluno.id,
            alunoNome: aluno.nome,
            alunoMatricula: aluno.matricula,
            alunoTurma: aluno.turma,
            alunoCurso: aluno.curso,
            alunoFoto: aluno.fotoPerfil,
            motivo: motivosArr[0] || motivoSelecionado,
            motivos: motivosArr,
            motivoLabel: labelMotivos,
            descricao: safeGet('descricao')?.value || '',
            observacoes: safeGet('observacoes')?.value || '',
            dataHora: safeGet('atrasoData')?.value || '',
            // 🆕 Dados do responsável
            responsavelNome: safeGet('atrasoResponsavelNome')?.value || '',
            responsavelCPF: safeGet('atrasoResponsavelCPF')?.value || '',
            responsavelTelefone: safeGet('atrasoResponsavelTelefone')?.value || ''
        };
    }

    const motivosLabel = {
        'problemas_pessoais': 'Problemas Pessoais',
        'problemas_saude': 'Problemas de Saúde',
        'problemas_saude_responsavel_buscou': 'Problemas de Saúde (Responsável veio buscar)',
        'problemas_saude_responsavel_whatsapp': 'Problemas de Saúde (Responsável via WhatsApp)',
        'necessita_ausentar_retornar': 'Necessita se ausentar e retornar',
        'viagens': 'Viagens',
        'consultas': 'Consultas',
        'viagem': 'Viagem',
        'tratamento_medico': 'Tratamento Médico',
        'outros': 'Outros'
    };

    const pIni = safeGet(`${I}PeriodoFaltaInicio`)?.value || '';
    const pFim = safeGet(`${I}PeriodoFaltaFim`)?.value || '';
    let pFormatado = '';
    if (pIni) {
        const dIni = new Date(pIni + 'T12:00:00');
        const dFim = pFim ? new Date(pFim + 'T12:00:00') : dIni;
        const fmt = d => d.toLocaleDateString('pt-BR');
        pFormatado = dIni.getTime() === dFim.getTime() ? fmt(dIni) : `${fmt(dIni)} a ${fmt(dFim)}`;
    }

    const tProva = safeGet('segundaChamadaTipoProvaPerdida')?.value || '';
    const tProvaOutros = safeGet('segundaChamadaTipoProvaOutros')?.value || '';
    const pProva = safeGet('segundaChamadaPeriodoProva')?.value || '';

    const uIni = safeGet('uniformePeriodoInicio')?.value || '';
    const uFim = safeGet('uniformePeriodoFim')?.value || '';
    let uFormatado = '';
    if (uIni) {
        const dIni = new Date(uIni + 'T12:00:00');
        const dFim = uFim ? new Date(uFim + 'T12:00:00') : dIni;
        const fmt = d => d.toLocaleDateString('pt-BR');
        uFormatado = dIni.getTime() === dFim.getTime() ? fmt(dIni) : `${fmt(dIni)} a ${fmt(dFim)}`;
    }

    // 🆕 Entrada/Saída (Autorização)
    const dEntrada = safeGet(`${I}DataEntrada`)?.value || '';
    const dSaida = safeGet(`${I}DataSaida`)?.value || '';
    const hEntrada = safeGet(`${I}HorarioEntrada`)?.value || '';
    const hSaida = safeGet(`${I}HorarioSaida`)?.value || '';

    let entradaCompleta = '';
    if (dEntrada || hEntrada) {
        const partes = [];
        if (dEntrada) partes.push(new Date(dEntrada + 'T12:00:00').toLocaleDateString('pt-BR'));
        if (hEntrada) partes.push(dEntrada ? `às ${hEntrada}` : hEntrada);
        entradaCompleta = partes.join(' ');
    }

    let saidaCompleta = '';
    if (dSaida || hSaida) {
        const partes = [];
        if (dSaida) partes.push(new Date(dSaida + 'T12:00:00').toLocaleDateString('pt-BR'));
        if (hSaida) partes.push(dSaida ? `às ${hSaida}` : hSaida);
        saidaCompleta = partes.join(' ');
    }

    return {
        alunoId: aluno.id,
        alunoNome: aluno.nome,
        alunoMatricula: aluno.matricula,
        alunoTurma: aluno.turma,
        alunoCurso: aluno.curso,
        alunoFoto: aluno.fotoPerfil,
        motivo: est.motivoSelecionado,
        motivoLabel: motivosLabel[est.motivoSelecionado] || est.motivoSelecionado,
        periodoFaltaInicio: pIni || null,
        periodoFaltaFim: pFim || pIni || null,
        periodoFaltaFormatado: pFormatado,
        tipoProvaPerdida: cfg.tipo === 'segunda_chamada' ? tProva : null,
        tipoProvaPerdidaFormatado: cfg.tipo === 'segunda_chamada' ? (tProva === 'Outros' && tProvaOutros ? `Outros (${tProvaOutros})` : tProva) : null,
        periodoProva: cfg.tipo === 'segunda_chamada' ? pProva : null,
        uniformePeriodoInicio: uIni || null,
        uniformePeriodoFim: uFim || null,
        uniformePeriodoFormatado: uFormatado,
        dataEntrada: dEntrada || null,
        dataSaida: dSaida || null,
        horarioEntrada: hEntrada || null,
        horarioSaida: hSaida || null,
        entradaCompleta: entradaCompleta,
        saidaCompleta: saidaCompleta,
        responsavelNome: safeGet(`${I}ResponsavelNome`)?.value || '',
        responsavelCPF: safeGet(`${I}ResponsavelCPF`)?.value || '',
        observacoes: safeGet(`${I}Observacoes`)?.value || '',
        data: safeGet(`${I}Data`)?.value || ''
    };
}

function getMotivoLabelAtraso(motivo) {
    const labels = {
        'onibus': 'Ônibus',
        'transito': 'Trânsito',
        'problemas_pessoais': 'Problemas Pessoais',
        'fardamento': 'Fardamento',
        'outros': 'Outros'
    };
    return labels[motivo] || motivo;
}

function abrirModalAssinatura(modulo, urlAssinatura) {
    const antigo = safeGet('modalAssinaturaQR');
    if (antigo) antigo.remove();
    
    const qrUrl = estadoSessaoAssinatura[modulo].qrCodeDataUrl || 
        `https://api.qrserver.com/v1/create-qr-code/?size=300x300&data=${encodeURIComponent(urlAssinatura)}`;
    
    const modalHtml = `
        <div class="modal fade" id="modalAssinaturaQR" tabindex="-1" data-bs-backdrop="static" data-bs-keyboard="false">
            <div class="modal-dialog modal-dialog-centered">
                <div class="modal-content" style="border-radius: 20px; border: none; overflow: hidden;">
                    <div class="modal-header" style="background: linear-gradient(135deg, #1e3c72, #2a5298); color: white; border: none; padding: 20px 25px;">
                        <h5 class="modal-title" style="display: flex; align-items: center; gap: 10px;">
                            <i class="fas fa-signature"></i> 
                            Aguardando Assinatura
                        </h5>
                        <button type="button" class="btn-close btn-close-white" onclick="gestaoGeral.fecharModalAssinatura('${modulo}')"></button>
                    </div>
                    
                    <div class="modal-body" style="padding: 30px; text-align: center;">
                        
                        <!-- ============================================ -->
                        <!-- 🆕 ÁREA DO QR CODE (padrão)                  -->
                        <!-- ============================================ -->
                        <div id="modalAssinaturaQRView">
                            <div id="modalAssinaturaStatus" style="margin-bottom: 20px;">
                                <div style="background: #fef3c7; border-radius: 12px; padding: 14px; display: flex; align-items: center; gap: 12px; text-align: left;">
                                    <div style="width: 40px; height: 40px; border-radius: 50%; border: 4px solid #f59e0b; border-top-color: transparent; animation: spin 1s linear infinite; flex-shrink: 0;"></div>
                                    <div>
                                        <strong style="color: #92400e;">Aguardando assinatura...</strong>
                                        <p style="margin: 3px 0 0; font-size: 13px; color: #78350f;">
                                            Peça para o responsável escanear o QR Code abaixo
                                        </p>
                                    </div>
                                </div>
                            </div>
                            
                            <div style="background: white; border: 2px solid #e2e8f0; border-radius: 16px; padding: 20px; display: inline-block;">
                                <img src="${qrUrl}" 
                                    alt="QR Code para assinatura" 
                                    style="width: 260px; height: 260px; display: block;"
                                    id="qrCodeImage">
                                <p style="margin: 12px 0 0; font-size: 13px; color: #64748b;">
                                    <i class="fas fa-mobile-alt"></i> 
                                    Aponte a câmera do celular
                                </p>
                            </div>
                            
                            <div style="margin-top: 20px; padding: 14px; background: #f0f9ff; border-radius: 12px; font-size: 13px; color: #0369a1; text-align: left;">
                                <div style="display: flex; gap: 8px; margin-bottom: 6px;">
                                    <i class="fas fa-info-circle"></i>
                                    <span><strong>O responsável assina direto no celular dele</strong>, sem sair da tela. Assim que ele confirmar, você verá aqui automaticamente.</span>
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
                                        onclick="gestaoGeral.mostrarCanvasAssinaturaInline('${modulo}')"
                                        style="background: transparent; border: none; color: #1e3c72; font-weight: 600; font-size: 14px; cursor: pointer; text-decoration: underline; padding: 6px 10px; border-radius: 8px;">
                                    <i class="fas fa-pen-fancy"></i> Assinar aqui mesmo
                                </button>
                            </div>
                        </div>
                        
                        <!-- ============================================ -->
                        <!-- 🆕 ÁREA DO CANVAS (oculta até clicar no link) -->
                        <!-- ============================================ -->
                        <div id="modalAssinaturaCanvasView" style="display: none;">
                            <div style="background: #f0f9ff; border-radius: 12px; padding: 14px; margin-bottom: 16px; text-align: left;">
                                <div style="display: flex; gap: 8px;">
                                    <i class="fas fa-info-circle" style="color: #0369a1;"></i>
                                    <span style="font-size: 13px; color: #0369a1;">
                                        Peça para o responsável assinar no espaço abaixo com o dedo ou mouse.
                                    </span>
                                </div>
                            </div>
                            
                            <div id="modalCanvasWrapper" 
                                 style="position: relative; background: white; border: 3px dashed #cbd5e0; border-radius: 16px; overflow: hidden; height: 260px; margin-bottom: 14px; touch-action: none;">
                                <canvas id="modalCanvasAssinatura" style="width: 100%; height: 100%; display: block;"></canvas>
                                <div id="modalCanvasPlaceholder" 
                                     style="position: absolute; top: 50%; left: 50%; transform: translate(-50%, -50%); text-align: center; color: #94a3b8; pointer-events: none; width: 100%;">
                                    <i class="fas fa-pen-fancy" style="font-size: 28px; display: block; margin-bottom: 5px;"></i>
                                    <span style="font-size: 13px;">Assine aqui</span>
                                </div>
                            </div>
                            
                            <div style="display: flex; gap: 10px;">
                                <button type="button"
                                        onclick="gestaoGeral.limparCanvasInline()"
                                        style="flex: 1; padding: 12px; background: #f1f5f9; color: #475569; border: none; border-radius: 10px; font-weight: 600; font-size: 14px; cursor: pointer;">
                                    <i class="fas fa-eraser"></i> Limpar
                                </button>
                                <button type="button"
                                        id="btnConfirmarAssinaturaInline"
                                        onclick="gestaoGeral.salvarAssinaturaInline('${modulo}')"
                                        disabled
                                        style="flex: 2; padding: 12px; background: #cbd5e0; color: white; border: none; border-radius: 10px; font-weight: 600; font-size: 14px; cursor: not-allowed;">
                                    <i class="fas fa-check"></i> Confirmar Assinatura
                                </button>
                            </div>
                            
                            <div style="margin-top: 14px;">
                                <button type="button"
                                        onclick="gestaoGeral.voltarParaQRCode('${modulo}')"
                                        style="background: transparent; border: none; color: #64748b; font-size: 13px; cursor: pointer; text-decoration: underline;">
                                    <i class="fas fa-arrow-left"></i> Voltar para o QR Code
                                </button>
                            </div>
                        </div>
                        
                    </div>
                    
                    <div class="modal-footer" style="border-top: 1px solid #e5e7eb; padding: 15px 25px; justify-content: space-between;">
                        <button type="button" class="btn btn-outline-secondary" onclick="gestaoGeral.fecharModalAssinatura('${modulo}')" style="border-radius: 10px;">
                            <i class="fas fa-eye-slash"></i> Ocultar
                        </button>
                        <button type="button" class="btn btn-danger" onclick="gestaoGeral.cancelarSessaoAssinatura('${modulo}')" style="border-radius: 10px;">
                            <i class="fas fa-times"></i> Cancelar Assinatura
                        </button>
                    </div>
                </div>
            </div>
        </div>
        
        <style>
            @keyframes spin { to { transform: rotate(360deg); } }
        </style>
    `;
    
    document.body.insertAdjacentHTML('beforeend', modalHtml);
    estadoSessaoAssinatura[modulo].modalInstance = new bootstrap.Modal(safeGet('modalAssinaturaQR'));
    estadoSessaoAssinatura[modulo].modalInstance.show();
    
    setTimeout(() => {
        const img = safeGet('qrCodeImage');
        if (img && window.innerWidth < 500) {
            img.style.width = '200px';
            img.style.height = '200px';
        }
    }, 200);
}

function mostrarCanvasAssinaturaInline(modulo) {
    const qrView = safeGet('modalAssinaturaQRView');
    const canvasView = safeGet('modalAssinaturaCanvasView');
    if (!qrView || !canvasView) return;
    
    qrView.style.display = 'none';
    canvasView.style.display = 'block';
    
    __inlineCanvasState.modulo = modulo;
    
    // Inicializa o canvas após o elemento estar visível
    setTimeout(() => {
        inicializarCanvasInline(modulo);
    }, 50);
}

function voltarParaQRCode(modulo) {
    const qrView = safeGet('modalAssinaturaQRView');
    const canvasView = safeGet('modalAssinaturaCanvasView');
    if (!qrView || !canvasView) return;
    
    canvasView.style.display = 'none';
    qrView.style.display = 'block';
}

function inicializarCanvasInline(modulo) {
    const canvas = safeGet('modalCanvasAssinatura');
    const wrapper = safeGet('modalCanvasWrapper');
    const placeholder = safeGet('modalCanvasPlaceholder');
    if (!canvas || !wrapper) return;
    
    // Reset do estado
    __inlineCanvasState.canvas = canvas;
    __inlineCanvasState.wrapper = wrapper;
    __inlineCanvasState.placeholder = placeholder;
    __inlineCanvasState.desenhando = false;
    __inlineCanvasState.temAssinatura = false;
    
    // Ajusta o canvas ao tamanho do wrapper
    const rect = wrapper.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) {
        setTimeout(() => inicializarCanvasInline(modulo), 100);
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
    ctx.strokeStyle = '#1e3c72';
    __inlineCanvasState.ctx = ctx;
    
    // Desabilita botão confirmar
    const btn = safeGet('btnConfirmarAssinaturaInline');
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
    if (__inlineCanvasState.inicializado) return;
    __inlineCanvasState.inicializado = true;
    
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
        __inlineCanvasState.desenhando = true;
        __inlineCanvasState.temAssinatura = true;
        const p = getPos(e);
        __inlineCanvasState.lastX = p.x;
        __inlineCanvasState.lastY = p.y;
        if (wrapper) {
            wrapper.style.borderColor = '#1e3c72';
            wrapper.style.borderStyle = 'solid';
        }
        if (placeholder) placeholder.style.opacity = '0';
        
        const btn = safeGet('btnConfirmarAssinaturaInline');
        if (btn) {
            btn.disabled = false;
            btn.style.background = 'linear-gradient(135deg, #10b981, #059669)';
            btn.style.cursor = 'pointer';
        }
    };
    
    const desenhar = (e) => {
        if (!__inlineCanvasState.desenhando) return;
        e.preventDefault();
        const p = getPos(e);
        __inlineCanvasState.ctx.beginPath();
        __inlineCanvasState.ctx.moveTo(__inlineCanvasState.lastX, __inlineCanvasState.lastY);
        __inlineCanvasState.ctx.lineTo(p.x, p.y);
        __inlineCanvasState.ctx.stroke();
        __inlineCanvasState.lastX = p.x;
        __inlineCanvasState.lastY = p.y;
    };
    
    const parar = (e) => {
        if (e?.preventDefault) e.preventDefault();
        __inlineCanvasState.desenhando = false;
    };
    
    canvas.addEventListener('touchstart', iniciar, { passive: false });
    canvas.addEventListener('touchmove', desenhar, { passive: false });
    canvas.addEventListener('touchend', parar, { passive: false });
    canvas.addEventListener('touchcancel', parar, { passive: false });
    canvas.addEventListener('mousedown', iniciar);
    canvas.addEventListener('mousemove', desenhar);
    canvas.addEventListener('mouseup', parar);
    canvas.addEventListener('mouseleave', () => {
        if (__inlineCanvasState.desenhando) parar();
    });
}

function limparCanvasInline() {
    const canvas = __inlineCanvasState.canvas;
    const ctx = __inlineCanvasState.ctx;
    const wrapper = __inlineCanvasState.wrapper;
    const placeholder = __inlineCanvasState.placeholder;
    if (!canvas || !ctx) return;
    
    const rect = canvas.getBoundingClientRect();
    ctx.clearRect(0, 0, rect.width, rect.height);
    __inlineCanvasState.temAssinatura = false;
    
    if (placeholder) placeholder.style.opacity = '1';
    if (wrapper) {
        wrapper.style.borderColor = '#cbd5e0';
        wrapper.style.borderStyle = 'dashed';
    }
    
    const btn = safeGet('btnConfirmarAssinaturaInline');
    if (btn) {
        btn.disabled = true;
        btn.style.background = '#cbd5e0';
        btn.style.cursor = 'not-allowed';
    }
}

async function salvarAssinaturaInline(modulo) {
    if (!__inlineCanvasState.temAssinatura || !__inlineCanvasState.canvas) {
        notificar('⚠️ Assine antes de confirmar', 'warning');
        return;
    }
    
    const sessaoId = estadoSessaoAssinatura[modulo]?.sessaoId;
    if (!sessaoId) {
        notificar('⚠️ Sessão não encontrada', 'error');
        return;
    }
    
    const btn = safeGet('btnConfirmarAssinaturaInline');
    if (btn) {
        btn.disabled = true;
        btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Salvando...';
    }
    
    try {
        const base64 = __inlineCanvasState.canvas.toDataURL('image/png');
        
        // Mesma rota pública usada pela tela de assinatura via URL
        const response = await fetch(`/api/gestao-geral/sessoes-assinatura/${sessaoId}/assinar`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                assinaturaBase64: base64,
                assinanteNome: 'Responsável'
            })
        });
        
        const data = await response.json();
        if (!data.success) throw new Error(data.error || 'Erro ao salvar');
        
        // ============================================
        // ATUALIZA O ESTADO LOCAL
        // ============================================
        estadoSessaoAssinatura[modulo].assinaturaCapturada = base64;
        
        // ============================================
        // 🆕 MOSTRA A ASSINATURA DENTRO DO MODAL
        // (substitui o canvas por uma "cópia" visual da assinatura)
        // ============================================
        const canvasView = safeGet('modalAssinaturaCanvasView');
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
                                Assinatura Registrada!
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
                             alt="Assinatura do Responsável" 
                             style="max-width: 100%; max-height: 100%; 
                                    object-fit: contain; display: block;">
                        
                        <!-- SELO DE VALIDAÇÃO -->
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
                            <div><strong>Assinante:</strong> Responsável pelo aluno</div>
                            <div><strong>Data/Hora:</strong> ${dataHora}</div>
                            <div><strong>Sessão:</strong> <code style="font-size: 10px; color: #64748b;">${sessaoId.substring(0, 8)}...</code></div>
                        </div>
                    </div>
                    
                    <!-- BOTÕES DE AÇÃO -->
                    <div style="display: flex; gap: 10px; margin-top: 16px;">
                        <button type="button"
                                onclick="gestaoGeral.refazerAssinaturaInline('${modulo}')"
                                style="flex: 1; padding: 12px; background: #fef3c7; color: #92400e;
                                       border: 2px solid #f59e0b; border-radius: 10px; 
                                       font-weight: 600; font-size: 13px; cursor: pointer;
                                       display: flex; align-items: center; justify-content: center; gap: 6px;
                                       transition: all 0.2s;">
                            <i class="fas fa-redo"></i> Refazer
                        </button>
                        <button type="button"
                                onclick="gestaoGeral.fecharModalAssinatura('${modulo}')"
                                style="flex: 2; padding: 12px; 
                                       background: linear-gradient(135deg, #1e3c72, #2a5298); 
                                       color: white; border: none; border-radius: 10px;
                                       font-weight: 600; font-size: 13px; cursor: pointer;
                                       display: flex; align-items: center; justify-content: center; gap: 6px;
                                       box-shadow: 0 4px 12px rgba(30, 60, 114, 0.3);
                                       transition: all 0.2s;">
                            <i class="fas fa-check-circle"></i> Concluir
                        </button>
                    </div>
                </div>
            `;
        }
        
        // ============================================
        // PARA O MONITORAMENTO (a sessão já está assinada)
        // ============================================
        pararMonitoramentoSessao(modulo);
        
        // ============================================
        // ATUALIZA O BLOCO COMPACTO (fica escondido
        // atrás do modal, mas mostra quando fechar)
        // ============================================
        atualizarStatusAssinado(modulo, {
            assinaturaBase64: base64,
            assinadaPorNome: 'Responsável',
            assinadaEm: new Date().toISOString()
        });
        
        notificar('✅ Assinatura registrada com sucesso!', 'success');
        
    } catch (e) {
        console.error('Erro ao salvar assinatura inline:', e);
        notificar('❌ ' + e.message, 'error');
        if (btn) {
            btn.disabled = false;
            btn.innerHTML = '<i class="fas fa-check"></i> Confirmar Assinatura';
        }
    }
}

async function refazerAssinaturaInline(modulo) {
    const confirmar = await confirm('Refazer a assinatura? A atual será descartada.');
    if (!confirmar) return;
    
    // Pega o sessaoId (a sessão ainda existe, já está assinada)
    const sessaoId = estadoSessaoAssinatura[modulo]?.sessaoId;
    if (!sessaoId) {
        notificar('⚠️ Sessão não encontrada', 'error');
        return;
    }
    
    try {
        // Apaga a assinatura no backend, volta a sessão para "pendente"
        await fetch(`/api/gestao-geral/sessoes-assinatura/${sessaoId}/reset`, {
            method: 'PUT',
            headers: { 'Authorization': `Bearer ${token}` }
        });
    } catch (e) {
        // Se a rota /reset não existir, apenas cancela a sessão antiga
        // e cria uma nova, mantendo o mesmo QR/canvas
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
    
    // Limpa estado local
    estadoSessaoAssinatura[modulo].assinaturaCapturada = null;
    
    // Restaura a view do canvas (recria o HTML original)
    const canvasView = safeGet('modalAssinaturaCanvasView');
    if (canvasView) {
        canvasView.innerHTML = `
            <div style="background: #f0f9ff; border-radius: 12px; padding: 14px; margin-bottom: 16px; text-align: left;">
                <div style="display: flex; gap: 8px;">
                    <i class="fas fa-info-circle" style="color: #0369a1;"></i>
                    <span style="font-size: 13px; color: #0369a1;">
                        Peça para o responsável assinar no espaço abaixo com o dedo ou mouse.
                    </span>
                </div>
            </div>
            
            <div id="modalCanvasWrapper" 
                 style="position: relative; background: white; border: 3px dashed #cbd5e0; 
                        border-radius: 16px; overflow: hidden; height: 260px; 
                        margin-bottom: 14px; touch-action: none;">
                <canvas id="modalCanvasAssinatura" style="width: 100%; height: 100%; display: block;"></canvas>
                <div id="modalCanvasPlaceholder" 
                     style="position: absolute; top: 50%; left: 50%; 
                            transform: translate(-50%, -50%); text-align: center; 
                            color: #94a3b8; pointer-events: none; width: 100%;">
                    <i class="fas fa-pen-fancy" style="font-size: 28px; display: block; margin-bottom: 5px;"></i>
                    <span style="font-size: 13px;">Assine aqui</span>
                </div>
            </div>
            
            <div style="display: flex; gap: 10px;">
                <button type="button"
                        onclick="gestaoGeral.limparCanvasInline()"
                        style="flex: 1; padding: 12px; background: #f1f5f9; color: #475569; 
                               border: none; border-radius: 10px; font-weight: 600; 
                               font-size: 14px; cursor: pointer;">
                    <i class="fas fa-eraser"></i> Limpar
                </button>
                <button type="button"
                        id="btnConfirmarAssinaturaInline"
                        onclick="gestaoGeral.salvarAssinaturaInline('${modulo}')"
                        disabled
                        style="flex: 2; padding: 12px; background: #cbd5e0; color: white; 
                               border: none; border-radius: 10px; font-weight: 600; 
                               font-size: 14px; cursor: not-allowed;">
                    <i class="fas fa-check"></i> Confirmar Assinatura
                </button>
            </div>
            
            <div style="margin-top: 14px;">
                <button type="button"
                        onclick="gestaoGeral.voltarParaQRCode('${modulo}')"
                        style="background: transparent; border: none; color: #64748b; 
                               font-size: 13px; cursor: pointer; text-decoration: underline;">
                    <i class="fas fa-arrow-left"></i> Voltar para o QR Code
                </button>
            </div>
        `;
    }
    
    // Reinicializa o canvas
    __inlineCanvasState.inicializado = false;
    setTimeout(() => {
        inicializarCanvasInline(modulo);
    }, 100);
    
    notificar('✏️ Assinatura apagada. Pode assinar novamente.', 'info');
}

function fecharModalAssinatura(modulo) {
    if (estadoSessaoAssinatura[modulo].modalInstance) {
        estadoSessaoAssinatura[modulo].modalInstance.hide();
    }
    const modalEl = safeGet('modalAssinaturaQR');
    if (modalEl) setTimeout(() => modalEl.remove(), 300);
    
    // 🆕 Verifica se já foi assinado. Se sim, mostra o bloco VERDE. Senão, mostra o AMARELO.
    if (estadoSessaoAssinatura[modulo].assinaturaCapturada) {
        atualizarStatusAssinado(modulo, {
            assinaturaBase64: estadoSessaoAssinatura[modulo].assinaturaCapturada,
            assinadaPorNome: 'Responsável',
            assinadaEm: new Date().toISOString()
        });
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
                    <p style="margin: 3px 0 0; font-size: 12px;">O responsável precisa escanear o QR Code</p>
                </div>
                <button type="button" class="btn btn-sm btn-warning" 
                        onclick="gestaoGeral.reabrirModalAssinatura('${modulo}')"
                        style="border-radius: 8px;">
                    <i class="fas fa-qrcode"></i> Mostrar QR
                </button>
            </div>
        </div>
    `;
}

function reabrirModalAssinatura(modulo) {
    const sessaoId = estadoSessaoAssinatura[modulo].sessaoId;
    if (!sessaoId) {
        notificar('⚠️ Nenhuma sessão ativa', 'warning');
        return;
    }
    const urlAssinatura = `${window.location.origin}/gestao-geral.html?assinatura=${sessaoId}`;
    abrirModalAssinatura(modulo, urlAssinatura);
}

async function copiarLinkAssinatura(url) {
    try {
        await navigator.clipboard.writeText(url);
        notificar('✅ Link copiado!', 'success');
    } catch (e) {
        const textarea = document.createElement('textarea');
        textarea.value = url;
        document.body.appendChild(textarea);
        textarea.select();
        document.execCommand('copy');
        document.body.removeChild(textarea);
        notificar('✅ Link copiado!', 'success');
    }
}

function iniciarMonitoramentoSessao(modulo, sessaoId) {
    pararMonitoramentoSessao(modulo);
    
    console.log('👀 Monitorando sessão:', sessaoId);
    
    const intervalId = setInterval(async () => {
        try {
            const response = await fetch(`/api/gestao-geral/sessoes-assinatura/${sessaoId}`);
            
            if (!response.ok) {
                if (response.status === 404) {
                    console.warn('⚠️ Sessão expirou ou foi removida');
                    pararMonitoramentoSessao(modulo);
                    
                    estadoSessaoAssinatura[modulo].sessaoId = null;
                    const check = safeGet(`${modulo}NecessitaAssinatura`);
                    if (check) check.checked = false;
                    
                    const bloco = safeGet(`${modulo}BlocoAssinaturaInfo`);
                    if (bloco) bloco.style.display = 'none';
                    
                    notificar('⚠️ Sessão de assinatura expirou. Marque novamente.', 'warning');
                }
                return;
            }
            
            const data = await response.json();
            if (!data.success) return;
            
            if (data.sessao.status === 'assinado') {
                console.log('✅ Assinatura capturada!');
                
                estadoSessaoAssinatura[modulo].assinaturaCapturada = data.sessao.assinaturaBase64;
                
                atualizarStatusAssinado(modulo, data.sessao);
                pararMonitoramentoSessao(modulo);
                
                if (estadoSessaoAssinatura[modulo].modalInstance) {
                    estadoSessaoAssinatura[modulo].modalInstance.hide();
                }
                const modalEl = safeGet('modalAssinaturaQR');
                if (modalEl) setTimeout(() => modalEl.remove(), 300);
                
                notificar(`✅ Assinatura capturada por ${data.sessao.assinadaPorNome || 'Responsável'}!`, 'success');
                
            } else if (data.sessao.status === 'cancelado') {
                console.log('🚫 Sessão cancelada');
                pararMonitoramentoSessao(modulo);
                estadoSessaoAssinatura[modulo].sessaoId = null;
                
                const check = safeGet(`${modulo}NecessitaAssinatura`);
                if (check) check.checked = false;
                
                const bloco = safeGet(`${modulo}BlocoAssinaturaInfo`);
                if (bloco) bloco.style.display = 'none';
            }
        } catch (e) {
            console.warn('Erro no monitoramento:', e);
        }
    }, 3000);
    
    estadoSessaoAssinatura[modulo].monitoramentoInterval = intervalId;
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
                    <strong style="color: #065f46; font-size: 15px;">Assinatura Capturada!</strong>
                    <p style="margin: 2px 0 0; font-size: 12px; color: #047857;">
                        Assinado por <strong>${escapeHTML(sessao.assinadaPorNome || 'Responsável')}</strong>
                        ${sessao.assinadaEm ? ` • ${new Date(sessao.assinadaEm).toLocaleString('pt-BR')}` : ''}
                    </p>
                </div>
            </div>
            
            <div style="background: white; border-radius: 10px; padding: 12px; text-align: center; border: 1px dashed #10b981;">
                <img src="${sessao.assinaturaBase64}" 
                    style="max-width: 100%; max-height: 120px; object-fit: contain;" 
                    alt="Assinatura do Responsável">
            </div>
            
            <button type="button" 
                    onclick="gestaoGeral.refazerAssinatura('${modulo}')"
                    class="btn btn-sm btn-outline-danger w-100 mt-3"
                    style="border-radius: 8px; font-weight: 600;">
                <i class="fas fa-redo"></i> Refazer Assinatura
            </button>
        </div>
    `;
}

async function cancelarSessaoAssinatura(modulo) {
    const confirmar = await confirm('Cancelar a assinatura? O responsável não poderá mais assinar este atendimento.');
    if (!confirmar) {
        const check = safeGet(`${modulo}NecessitaAssinatura`);
        if (check) check.checked = true;
        return;
    }
    
    const sessaoId = estadoSessaoAssinatura[modulo].sessaoId;
    if (sessaoId) {
        try {
            await fetch(`/api/gestao-geral/sessoes-assinatura/${sessaoId}`, {
                method: 'DELETE',
                headers: { 'Authorization': `Bearer ${token}` }
            });
        } catch (e) { console.warn(e); }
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
    
    notificar('Sessão cancelada', 'info');
}

async function refazerAssinatura(modulo) {
    const confirmar = await confirm('Refazer a assinatura? A atual será descartada.');
    if (!confirmar) return;
    
    const sessaoId = estadoSessaoAssinatura[modulo].sessaoId;
    if (sessaoId) {
        try {
            await fetch(`/api/gestao-geral/sessoes-assinatura/${sessaoId}`, {
                method: 'DELETE',
                headers: { 'Authorization': `Bearer ${token}` }
            });
        } catch (e) { console.warn(e); }
    }
    
    pararMonitoramentoSessao(modulo);
    estadoSessaoAssinatura[modulo].sessaoId = null;
    estadoSessaoAssinatura[modulo].assinaturaCapturada = null;
    estadoSessaoAssinatura[modulo].qrCodeDataUrl = null;
    
    const bloco = safeGet(`${modulo}BlocoAssinaturaInfo`);
    if (bloco) bloco.style.display = 'none';
    
    const check = safeGet(`${modulo}NecessitaAssinatura`);
    if (check) {
        check.checked = false;
        check.checked = true;
        await toggleNecessitaAssinatura(modulo);
    }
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
