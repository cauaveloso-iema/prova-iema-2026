// frontend/js/gestao-geral/atrasos-registro.js (extraído de gestao-geral.js)

// ============================================================================
// =========================== MÓDULO ATRASOS =================================
// ============================================================================

// ============================================
// 📅 ANO LETIVO: anos diferentes do vigente são SOMENTE CONSULTA
// Registrar (QR Code ou modo manual) só no ano vigente. Vale para Atrasos,
// Autorização, Justificativa, 2ª Chamada, Uniforme e Atendimentos.
// ============================================
const ESCOPOS_REGISTRO_ANO = {
    atraso: {
        pane: 'atraso-registrar', botao: 'modoAutomaticoBtn',
        ocultar: ['modoAutomatico', 'modoManual', 'alunoInfo', 'formRegistro'],
        parar: () => pararScannerAutomatico(), rotulo: 'o registro de novos atrasos'
    },
    autorizacao: {
        pane: 'autorizacao-registrar', botao: 'modoAutomaticoAutorizacaoBtn',
        ocultar: ['modoAutomaticoAutorizacao', 'modoManualAutorizacao', 'alunoInfoAutorizacao', 'formAutorizacao'],
        parar: () => pararScannerModulo('autorizacao'), rotulo: 'o registro de novas autorizações'
    },
    justificativa: {
        pane: 'justificativa-registrar', botao: 'modoAutomaticoJustificativaBtn',
        ocultar: ['modoAutomaticoJustificativa', 'modoManualJustificativa', 'alunoInfoJustificativa', 'formJustificativa'],
        parar: () => pararScannerModulo('justificativa'), rotulo: 'o registro de novas justificativas de faltas'
    },
    segundaChamada: {
        pane: 'segundaChamada-registrar', botao: 'modoAutomaticoSegundaChamadaBtn',
        ocultar: ['modoAutomaticoSegundaChamada', 'modoManualSegundaChamada', 'alunoInfoSegundaChamada', 'formSegundaChamada'],
        parar: () => pararScannerModulo('segundaChamada'), rotulo: 'o registro de novas 2ª chamadas'
    },
    uniforme: {
        pane: 'uniforme-registrar', botao: 'modoAutomaticoUniformeBtn',
        ocultar: ['modoAutomaticoUniforme', 'modoManualUniforme', 'alunoInfoUniforme', 'formUniforme'],
        parar: () => pararScannerModulo('uniforme'), rotulo: 'o registro de uniforme'
    },
    atendimento: {
        pane: 'atendimento-registrar', botao: 'modoAutomaticoAtendimentoBtn',
        ocultar: ['modoAutomaticoAtendimento', 'modoManualAtendimento', 'atendimentoAlunoInfo', 'formAtendimento'],
        parar: () => pararScannerAtendimento(), rotulo: 'o registro de novos atendimentos'
    }
};

async function registroBloqueadoPorAno() {
    try { if (window.AnoLetivo && window.AnoLetivo.pronto) await window.AnoLetivo.pronto; } catch (e) {}
    const al = window.AnoLetivo;
    if (!al || !al.habilitado) return null;               // recurso desligado: sem restrição
    const selecionado = al.ano;
    const vigente = al.config && al.config.anoVigente;
    if (!selecionado || !vigente || selecionado === vigente) return null;
    return { selecionado, vigente };
}

function voltarParaAnoVigente(vigente) {
    const seletor = document.getElementById('anoLetivoSelect');
    if (seletor) {
        seletor.value = String(vigente);
        seletor.dispatchEvent(new Event('change')); // o seletor grava o ano e recarrega a página
    } else {
        try { sessionStorage.setItem('ano_letivo_selecionado', String(vigente)); } catch (e) {}
        window.location.reload();
    }
}

// Retorna true quando o registro está bloqueado (e já mostra o aviso na aba)
async function aplicarBloqueioAnoRegistro(escopo) {
    const info = await registroBloqueadoPorAno();
    if (!info) return false;
    const cfg = ESCOPOS_REGISTRO_ANO[escopo];
    if (!cfg) return true;

    // Esconde tudo que serve para registrar
    cfg.ocultar.forEach(id => {
        const el = document.getElementById(id);
        if (el) el.style.display = 'none';
    });
    const btn = document.getElementById(cfg.botao);
    const cardModo = btn ? (btn.closest('.card') || btn.parentElement) : null;
    if (cardModo) cardModo.style.display = 'none';

    // Para a câmera, se estiver ligada
    try { await cfg.parar(); } catch (e) {}

    const pane = document.getElementById(cfg.pane);
    const avisoId = `avisoAnoSomenteConsulta_${escopo}`;
    if (pane && !document.getElementById(avisoId)) {
        const aviso = document.createElement('div');
        aviso.id = avisoId;
        aviso.className = 'alert alert-warning';
        aviso.style.cssText = 'border-radius: 14px; border-left: 5px solid #f59e0b; padding: 20px;';
        aviso.innerHTML = `
            <h5 class="alert-heading mb-2">
                <i class="fas fa-calendar-times me-2"></i> Ano letivo ${info.selecionado}: somente consulta
            </h5>
            <p class="mb-2">
                Você está visualizando o ano letivo <strong>${info.selecionado}</strong>, mas o ano letivo vigente é
                <strong>${info.vigente}</strong>. Por isso ${cfg.rotulo}
                (<strong>QR Code</strong> e <strong>seleção manual de turma e aluno</strong>) está desativado.
            </p>
            <p class="mb-3">
                Os registros de ${info.selecionado} continuam disponíveis para consulta nas abas
                Dashboard e Relatórios.
            </p>
            <p class="mb-3">
                <strong>Para registrar:</strong> volte para o ano ${info.vigente}, no seletor de ano ao lado do seu perfil.
            </p>
            <button type="button" class="btn btn-warning" data-voltar-ano-vigente>
                <i class="fas fa-undo me-1"></i> Voltar para ${info.vigente} e registrar
            </button>`;
        pane.insertBefore(aviso, pane.firstChild);
        aviso.querySelector('[data-voltar-ano-vigente]')?.addEventListener('click', () => voltarParaAnoVigente(info.vigente));
    }
    return true;
}

function avisarAnoSomenteConsulta() {
    const msg = '📅 Ano letivo somente para consulta. Volte para o ano vigente para registrar.';
    if (typeof notificar === 'function') notificar(msg, 'error');
    else if (typeof window.mostrarToast === 'function') window.mostrarToast(msg);
}

async function iniciarScannerAutomatico() {
    const qrContainer = safeGet('qr-reader-auto');
    if (!qrContainer) return;
    // 📅 Ano letivo diferente do vigente: não liga a câmera, mostra o aviso
    if (await aplicarBloqueioAnoRegistro('atraso')) return;
    if (scannerAutoAtivo) return;
    
    qrContainer.innerHTML = '<div id="qr-reader-auto-new" style="width: 100%;"></div>';
    
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        qrContainer.innerHTML = `
            <div class="alert alert-warning m-3" style="border-radius: 12px;">
                <i class="fas fa-video-slash" style="font-size: 32px; display: block; margin-bottom: 10px;"></i>
                <strong>Câmera não disponível</strong><br>
                Use o <strong>Modo Manual</strong> para continuar.
                <button class="btn btn-sm btn-primary mt-3" onclick="setModo('manual')" style="border-radius: 30px;">
                    <i class="fas fa-users"></i> Modo Manual
                </button>
            </div>`;
        return;
    }
    
    scannerAuto = new Html5Qrcode("qr-reader-auto-new");
    const config = { fps: 10, qrbox: { width: 250, height: 250 }, aspectRatio: 1.0 };
    
    try {
        await scannerAuto.start({ facingMode: "environment" }, config, onScanSuccessAuto, () => {});
        scannerAutoAtivo = true;
        console.log('✅ Scanner Atraso iniciado');
    } catch (err) {
        console.error('Erro ao iniciar scanner:', err);
        let msg = 'Não foi possível acessar a câmera.';
        if (err.message?.includes('NotFoundError')) msg = 'Nenhuma câmera encontrada.';
        else if (err.message?.includes('NotAllowedError')) msg = 'Permissão de câmera negada.';
        
        qrContainer.innerHTML = `
            <div class="alert alert-warning m-3" style="border-radius: 12px;">
                <i class="fas fa-video-slash" style="font-size: 32px; display: block; margin-bottom: 10px;"></i>
                <strong>Câmera indisponível</strong><br>
                <span style="font-size: 13px;">${msg}</span>
                <button class="btn btn-sm btn-primary mt-3" onclick="setModo('manual')" style="border-radius: 30px;">
                    <i class="fas fa-users"></i> Modo Manual
                </button>
            </div>`;
        scannerAutoAtivo = false;
    }
}

async function pararScannerAutomatico() {
    if (scannerAuto && scannerAutoAtivo) {
        try { await scannerAuto.stop(); } catch (e) {}
    }
    scannerAutoAtivo = false;
    scannerAuto = null;
}

async function onScanSuccessAuto(decodedText) {
    const alunoId = extrairAlunoId(decodedText);
    if (!alunoId) { notificar('QR Code inválido'); return; }
    await pararScannerAutomatico();
    await buscarAluno(alunoId);
}

function extrairAlunoId(decodedText) {
    if (!decodedText || typeof decodedText !== 'string') return null;
    if (decodedText.match(/^[a-f0-9]{24}$/i)) return decodedText;
    const matchAluno = decodedText.match(/[?&]aluno=([a-f0-9]{24})/i);
    if (matchAluno) return matchAluno[1];
    const matchId = decodedText.match(/[?&]id=([a-f0-9]{24})/i);
    if (matchId) return matchId[1];
    return null;
}

async function setModo(modo) {
    if (await aplicarBloqueioAnoRegistro('atraso')) return;
    modoAtual = modo;

    const hide = (id) => { const el = safeGet(id); if (el) el.style.display = 'none'; };
    const show = (id, v = 'block') => { const el = safeGet(id); if (el) el.style.display = v; };
    const addClass = (id, c) => { const el = safeGet(id); if (el) el.classList.add(c); };
    const removeClass = (id, c) => { const el = safeGet(id); if (el) el.classList.remove(c); };

    hide('alunoInfo');
    hide('formRegistro');
    currentAluno = null;
    motivoSelecionado = null;
    __motivosSelecionados = [];

    if (modo === 'automatico') {
        addClass('modoAutomaticoBtn', 'active');
        removeClass('modoManualBtn', 'active');
        show('modoAutomatico');
        hide('modoManual');
        await iniciarScannerAutomatico();
    } else {
        addClass('modoManualBtn', 'active');
        removeClass('modoAutomaticoBtn', 'active');
        hide('modoAutomatico');
        show('modoManual');
        await pararScannerAutomatico();
        const turma = safeGet('filtroTurmaManual')?.value;
        if (turma) {
            await carregarAlunosPorTurma();
        } else {
            const lista = safeGet('listaAlunosManual');
            if (lista) lista.innerHTML = '<div class="text-center py-3">Selecione uma turma para ver os alunos</div>';
        }
    }
}

async function carregarTurmasParaManual() {
    if (await registroBloqueadoPorAno()) return; // ano só de consulta: seletor de turma não é usado
    try {
        const response = await fetch('/api/gestao-geral/atraso/turmas', {
            headers: { 'Authorization': `Bearer ${token}` }
        });
        const data = await response.json();
        if (data.success && Array.isArray(data.turmas)) {
            turmasDisponiveis = data.turmas;
            const select = safeGet('filtroTurmaManual');
            if (select) {
                select.innerHTML = '<option value="">Selecione uma turma...</option>';
                data.turmas.forEach(turma => {
                    select.innerHTML += `<option value="${escapeHTML(turma)}">${escapeHTML(turma)}</option>`;
                });
            }
        }
    } catch (error) { console.error('Erro:', error); }
}

async function carregarAlunosPorTurma() {
    const turma = safeGet('filtroTurmaManual')?.value;
    if (!turma) {
        safeGet('listaAlunosManual').innerHTML = '<div class="text-center py-3">Selecione uma turma</div>';
        return;
    }
    safeGet('listaAlunosManual').innerHTML = '<div class="text-center py-3"><div class="loading-spinner"></div><p>Carregando...</p></div>';
    
    try {
        const response = await fetch(`/api/gestao-geral/atraso/alunos-por-turma?turma=${encodeURIComponent(turma)}`, {
            headers: { 'Authorization': `Bearer ${token}` }
        });
        const data = await response.json();
        if (data.success && Array.isArray(data.alunos)) {
            alunosPorTurma = data.alunos;
            filtrarAlunosManual();
        } else {
            safeGet('listaAlunosManual').innerHTML = '<div class="alert alert-warning">Nenhum aluno encontrado</div>';
        }
    } catch (error) { console.error('Erro:', error); }
}

function filtrarAlunosManual() {
    if (!Array.isArray(alunosPorTurma)) return;
    const busca = (safeGet('filtroBuscaManual')?.value || '').toLowerCase();
    let filtrados = alunosPorTurma;
    if (busca) filtrados = filtrados.filter(a => (a.nome || '').toLowerCase().includes(busca));
    filtrados.sort((a, b) => (a.nome || '').localeCompare(b.nome || ''));
    
    const container = safeGet('listaAlunosManual');
    if (filtrados.length === 0) {
        container.innerHTML = '<div class="text-center text-muted py-3">Nenhum aluno encontrado</div>';
        return;
    }
    
    let html = '<div class="list-group">';
    filtrados.forEach(aluno => {
        html += `
            <div class="list-group-item list-group-item-action d-flex justify-content-between align-items-center" 
                 data-aluno-id="${aluno.id}" data-aluno-nome="${escapeHTML(aluno.nome)}" style="cursor: pointer;">
                <div>
                    <strong>${escapeHTML(aluno.nome)}</strong><br>
                    <small class="text-muted">${escapeHTML(aluno.matricula || 'Sem matrícula')} • ${escapeHTML(aluno.curso || '')}</small>
                </div>
                <i class="fas fa-hand-pointer fa-2x text-primary"></i>
            </div>`;
    });
    html += '</div>';
    container.innerHTML = html;
    
    container.querySelectorAll('.list-group-item').forEach(item => {
        item.addEventListener('click', () => {
            const id = item.getAttribute('data-aluno-id');
            const nome = item.getAttribute('data-aluno-nome');
            selecionarAluno(id, nome, item);
        });
    });
}

async function selecionarAluno(alunoId, alunoNome, itemEl) {
    if (itemEl) {
        itemEl.style.background = '#dbeafe';
        itemEl.style.borderColor = '#1e3c72';
        itemEl.style.pointerEvents = 'none';
        itemEl.innerHTML = `
            <div><strong>${escapeHTML(alunoNome)}</strong><br><small style="color: #1e3c72;">Processando...</small></div>
            <i class="fas fa-spinner fa-spin fa-2x" style="color: #1e3c72;"></i>`;
    }
    try { await buscarAluno(alunoId); } catch (error) { console.error('Erro:', error); }
}

async function buscarAluno(alunoId) {
    // Vale para QR Code e para clique no modo manual
    if (await aplicarBloqueioAnoRegistro('atraso')) { avisarAnoSomenteConsulta(); return; }
    try {
        await pararScannerAutomatico();
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), 10000);
        
        const response = await fetch(`/api/gestao-geral/atraso/aluno/${alunoId}`, {
            headers: { 'Authorization': `Bearer ${token}` },
            signal: controller.signal
        });
        clearTimeout(timeoutId);
        
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        const data = await response.json();
        
        if (data.success && data.aluno) {
            currentAluno = data.aluno;
            exibirAluno(data);
            mostrarFormRegistro();
        } else {
            notificar(data.error || 'Aluno não encontrado');
            if (modoAtual === 'automatico') reiniciarScannerAutomatico();
            else carregarAlunosPorTurma();
        }
    } catch (error) {
        console.error('Erro:', error);
        if (error.name === 'AbortError') notificar('Tempo esgotado. Tente novamente.');
        else notificar('Erro ao buscar aluno');
        if (modoAtual === 'automatico') reiniciarScannerAutomatico();
        else carregarAlunosPorTurma();
    }
}

function exibirAluno(data) {
    if (!data || !data.aluno) return;
    const aluno = data.aluno;
    
    const fotoEl = safeGet('alunoFoto');
    if (fotoEl) {
        fotoEl.onerror = null;
        fotoEl.src = aluno.fotoPerfil || gerarAvatarSVG(aluno.nome);
        fotoEl.onerror = function() { this.onerror = null; this.src = gerarAvatarSVG(aluno.nome); };
    }
    
    safeSetText('alunoNome', aluno.nome || '-');
    safeSetText('alunoMatricula', aluno.matricula || 'Não informada');
    safeSetText('alunoTurma', aluno.turma || 'Não informada');
    safeSetText('alunoCurso', aluno.curso || 'Não informado');
    
    const statusDiv = safeGet('statusAluno');
    if (statusDiv && data.estatisticas) {
        statusDiv.innerHTML = `
            <div class="alert alert-info">
                <i class="fas fa-info-circle"></i> 
                <strong>Total de atrasos:</strong> ${data.estatisticas.totalAtrasos} | 
                <strong>Últimos 30 dias:</strong> ${data.estatisticas.atrasosUltimos30}
            </div>`;
    }
    
    const histDiv = safeGet('historicoRecente');
    if (histDiv) {
        // Pega o histórico (seja do campo historicoRecente ou ultimasAutorizacoes)
        let historico = data.historicoRecente || [];
        if (historico.length === 0 && data.ultimasAutorizacoes) {
            historico = data.ultimasAutorizacoes.map(h => ({
                id: h.id,
                motivoLabel: h.motivoLabel,
                descricao: h.observacoes || 'Sem descrição',
                dataHora: h.data
            }));
        }
        
        if (historico.length > 0) {
            histDiv.innerHTML = `
                <h6 class="text-muted mt-3 mb-2"><i class="fas fa-history"></i> Últimos Registros</h6>
                ${historico.map(h => `
                    <div class="p-2 mb-2" style="background: #f8fafc; border-radius: 8px; font-size: 13px; border-left: 3px solid #1e3c72;">
                        <strong>${escapeHTML(h.motivoLabel || 'Atraso')}</strong>
                        <br><small class="text-muted">
                            <i class="far fa-clock"></i> 
                            ${h.dataHora ? new Date(h.dataHora).toLocaleString('pt-BR') : (h.data ? new Date(h.data).toLocaleDateString('pt-BR') : '')}
                        </small>
                        ${h.descricao ? `<br><span style="font-size: 12px; color: #475569;">${escapeHTML(h.descricao)}</span>` : ''}
                    </div>`).join('')}`;
        } else {
            histDiv.innerHTML = `<p class="text-muted small">Nenhum registro recente.</p>`;
        }
    }
    
    safeGet('alunoInfo').style.display = 'block';
    safeGet('alunoInfo').scrollIntoView({ behavior: 'smooth' });
}

function mostrarFormRegistro() {
    safeGet('formRegistro').style.display = 'block';
    
    // 🆕 Reseta estado de multi-seleção
    __motivosSelecionados = [];
    motivoSelecionado = null;
    const hiddenMotivo = safeGet('motivoSelecionado');
    if (hiddenMotivo) hiddenMotivo.value = '';
    
    document.querySelectorAll('#formRegistro .tipo-card').forEach(c => c.classList.remove('selected'));
    safeGet('descricao').value = '';
    safeGet('observacoes').value = '';
    safeGet('horarioPrevisto').value = '';
    safeGet('horarioChegada').value = '';
    safeGet('motivoOutrosTexto').value = '';
    safeGet('campoOutros').style.display = 'none';
    
    // 🆕 Limpa dados do responsável
    const respNomeEl = safeGet('atrasoResponsavelNome');
    const respCPFEl = safeGet('atrasoResponsavelCPF');
    const respTelEl = safeGet('atrasoResponsavelTelefone');
    if (respNomeEl) respNomeEl.value = '';
    if (respCPFEl) respCPFEl.value = '';
    if (respTelEl) respTelEl.value = '';
    
    // Limpa assinatura do RESPONSÁVEL
    limparEstadoSessaoAssinatura('atraso');
    const checkAssinatura = safeGet('atrasoNecessitaAssinatura');
    if (checkAssinatura) checkAssinatura.checked = false;
    const blocoInfo = safeGet('atrasoBlocoAssinaturaInfo');
    if (blocoInfo) { blocoInfo.style.display = 'none'; blocoInfo.innerHTML = ''; }
    
    // Limpa assinatura do ALUNO
    limparEstadoSessaoAssinaturaAluno('atraso');
    const checkAssinaturaAluno = safeGet('atrasoNecessitaAssinaturaAluno');
    if (checkAssinaturaAluno) checkAssinaturaAluno.checked = false;
    const blocoInfoAluno = safeGet('atrasoBlocoAssinaturaAlunoInfo');
    if (blocoInfoAluno) { blocoInfoAluno.style.display = 'none'; blocoInfoAluno.innerHTML = ''; }
    
    const hoje = getDataLocalISO();
    const dataEl = safeGet('atrasoData');
    if (dataEl) dataEl.value = hoje;
    
    const agora = new Date();
    const horaAtual = String(agora.getHours()).padStart(2, '0') + ':' + 
                      String(agora.getMinutes()).padStart(2, '0');
    const horaEl = safeGet('atrasoHoraChegada');
    if (horaEl) horaEl.value = horaAtual;
    
    setTimeout(() => { dataEl?.focus(); }, 100);
}

function selecionarMotivo(motivo) {
    if (!motivo) return;
    
    const idx = __motivosSelecionados.indexOf(motivo);
    if (idx >= 0) {
        __motivosSelecionados.splice(idx, 1);
    } else {
        __motivosSelecionados.push(motivo);
    }
    
    // Atualiza visual dos cards
    document.querySelectorAll('#formRegistro .tipo-card').forEach(c => {
        const t = c.getAttribute('data-tipo');
        if (__motivosSelecionados.includes(t)) c.classList.add('selected');
        else c.classList.remove('selected');
    });
    
    // Atualiza hidden + estado global
    motivoSelecionado = __motivosSelecionados[0] || null;
    const hidden = safeGet('motivoSelecionado');
    if (hidden) hidden.value = __motivosSelecionados.join(',');
    
    // Mostra/oculta campo "Outros" se estiver entre os selecionados
    const campoOutros = safeGet('campoOutros');
    if (campoOutros) {
        campoOutros.style.display = __motivosSelecionados.includes('outros') ? 'block' : 'none';
    }
}

async function registrarAtraso() {
    if (await aplicarBloqueioAnoRegistro('atraso')) return; // ano letivo somente consulta
    // 🆕 Valida multi-seleção
    if (!__motivosSelecionados || __motivosSelecionados.length === 0) { 
        notificar('Selecione pelo menos um motivo do atraso', 'error');
        return; 
    }
    
    const dataAtraso = safeGet('atrasoData')?.value;
    if (!dataAtraso) { 
        notificar('Selecione a data do atraso', 'error');
        return; 
    }
    
    const hoje = new Date();
    hoje.setHours(23, 59, 59, 999);
    const dataSelecionada = new Date(dataAtraso + 'T00:00:00');
    if (dataSelecionada > hoje) {
        const confirmar = await confirm('⚠️ A data selecionada é no futuro. Deseja continuar mesmo assim?');
        if (!confirmar) return;
    }
    
    const descricao = (safeGet('descricao')?.value || '').trim();
    if (!descricao) { 
        notificar('Descreva o ocorrido', 'error');
        return; 
    }
    if (!currentAluno || !currentAluno.id) { 
        notificar('Nenhum aluno selecionado', 'error');
        return; 
    }
    
    // Se "outros" estiver selecionado, exige o texto
    if (__motivosSelecionados.includes('outros')) {
        const motivoOutros = (safeGet('motivoOutrosTexto')?.value || '').trim();
        if (!motivoOutros) { 
            notificar('Especifique o motivo "Outros"', 'error');
            return; 
        }
    }
    
    // 🆕 Dados do responsável (opcionais, mas se CPF preenchido, valida)
    const responsavelNome = (safeGet('atrasoResponsavelNome')?.value || '').trim();
    const responsavelCPF = (safeGet('atrasoResponsavelCPF')?.value || '').trim();
    const responsavelTelefone = (safeGet('atrasoResponsavelTelefone')?.value || '').trim();
    
    if (responsavelCPF) {
        const validacao = validarCPFCliente(responsavelCPF);
        if (!validacao.valido) {
            notificar(`⚠️ CPF do responsável inválido!\n\n${validacao.erro}`, 'error', 5000);
            safeGet('atrasoResponsavelCPF')?.focus();
            return;
        }
    }
    
    // Assinatura do RESPONSÁVEL
    const precisaAssinatura = safeGet('atrasoNecessitaAssinatura')?.checked || false;
    const assinaturaBase64 = estadoSessaoAssinatura.atraso?.assinaturaCapturada || '';
    const sessaoAssinaturaId = estadoSessaoAssinatura.atraso?.sessaoId || null;
    
    if (precisaAssinatura && !assinaturaBase64) {
        notificar('⚠️ Aguardando assinatura do responsável!', 'warning', 5000);
        reabrirModalAssinatura('atraso');
        return;
    }
    
    // Assinatura do ALUNO
    const precisaAssinaturaAluno = safeGet('atrasoNecessitaAssinaturaAluno')?.checked || false;
    const assinaturaAlunoBase64 = estadoSessaoAssinaturaAluno.atraso?.assinaturaCapturada || '';
    const sessaoAssinaturaAlunoId = estadoSessaoAssinaturaAluno.atraso?.sessaoId || null;
    
    if (precisaAssinaturaAluno && !assinaturaAlunoBase64) {
        notificar('⚠️ Aguardando assinatura do aluno!', 'warning', 5000);
        reabrirModalAssinaturaAluno('atraso');
        return;
    }
    
    const btn = document.querySelector('#formRegistro .btn-primary-custom');
    if (btn) btn.disabled = true;
    
    try {
        const horaChegada = safeGet('atrasoHoraChegada')?.value || '';
        let dataHoraCompleta;
        
        if (horaChegada) {
            dataHoraCompleta = new Date(dataAtraso + 'T' + horaChegada + ':00');
        } else {
            dataHoraCompleta = new Date(dataAtraso + 'T12:00:00');
        }
        
        const response = await fetch('/api/gestao-geral/atraso/registrar', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
            body: JSON.stringify({
                alunoId: currentAluno.id,
                motivos: __motivosSelecionados,
                motivo: __motivosSelecionados[0],
                descricao,
                observacoes: safeGet('observacoes')?.value || '',
                dataHora: dataHoraCompleta.toISOString(),
                detalhes: {
                    motivoOutros: safeGet('motivoOutrosTexto')?.value || '',
                    horarioPrevisto: safeGet('horarioPrevisto')?.value || '',
                    horarioChegada: safeGet('horarioChegada')?.value || ''
                },
                // 🆕 Dados do responsável
                responsavelNome,
                responsavelCPF,
                responsavelTelefone,
                
                precisaAssinatura: precisaAssinatura,
                assinaturaBase64: assinaturaBase64,
                sessaoAssinaturaId: sessaoAssinaturaId,
                precisaAssinaturaAluno: precisaAssinaturaAluno,
                assinaturaAlunoBase64: assinaturaAlunoBase64,
                sessaoAssinaturaAlunoId: sessaoAssinaturaAlunoId
            })
        });
        const data = await response.json();
        if (data.success) {
            // Limpa sessão do responsável
            const sessaoId = estadoSessaoAssinatura.atraso?.sessaoId;
            if (sessaoId) {
                fetch(`/api/gestao-geral/sessoes-assinatura/${sessaoId}`, {
                    method: 'DELETE',
                    headers: { 'Authorization': `Bearer ${token}` }
                }).catch(e => console.warn(e));
            }
            pararMonitoramentoSessao('atraso');
            fecharModalAssinatura('atraso');
            limparEstadoSessaoAssinatura('atraso');
            
            // Limpa sessão do aluno
            const sessaoAlunoId = estadoSessaoAssinaturaAluno.atraso?.sessaoId;
            if (sessaoAlunoId) {
                fetch(`/api/gestao-geral/sessoes-assinatura/${sessaoAlunoId}`, {
                    method: 'DELETE',
                    headers: { 'Authorization': `Bearer ${token}` }
                }).catch(e => console.warn(e));
            }
            pararMonitoramentoSessaoAluno('atraso');
            fecharModalAssinaturaAluno('atraso');
            limparEstadoSessaoAssinaturaAluno('atraso');
            
            notificar(`✅ ${data.message}`, 'success');
            limparTela();
            if (modoAtual === 'automatico') reiniciarScannerAutomatico();
            else carregarAlunosPorTurma();
        } else {
            notificar('❌ ' + (data.error || 'Erro'), 'error');
        }
    } catch (error) {
        console.error('Erro:', error);
        notificar('Erro ao registrar', 'error');
    } finally { 
        if (btn) btn.disabled = false; 
    }
}

function limparTela() {
    safeGet('alunoInfo').style.display = 'none';
    safeGet('formRegistro').style.display = 'none';
    currentAluno = null;
    
    // 🆕 Reseta multi-seleção
    __motivosSelecionados = [];
    motivoSelecionado = null;
    const hiddenMotivo = safeGet('motivoSelecionado');
    if (hiddenMotivo) hiddenMotivo.value = '';
    document.querySelectorAll('#formRegistro .tipo-card').forEach(c => c.classList.remove('selected'));
    
    // Limpa sessão do RESPONSÁVEL
    const sessaoId = estadoSessaoAssinatura.atraso?.sessaoId;
    if (sessaoId) {
        fetch(`/api/gestao-geral/sessoes-assinatura/${sessaoId}`, {
            method: 'DELETE',
            headers: { 'Authorization': `Bearer ${token}` }
        }).catch(e => console.warn(e));
    }
    pararMonitoramentoSessao('atraso');
    fecharModalAssinatura('atraso');
    limparEstadoSessaoAssinatura('atraso');
    
    const checkAssinatura = safeGet('atrasoNecessitaAssinatura');
    if (checkAssinatura) checkAssinatura.checked = false;
    const blocoInfo = safeGet('atrasoBlocoAssinaturaInfo');
    if (blocoInfo) { blocoInfo.style.display = 'none'; blocoInfo.innerHTML = ''; }
    
    // Limpa sessão do ALUNO
    const sessaoAlunoId = estadoSessaoAssinaturaAluno.atraso?.sessaoId;
    if (sessaoAlunoId) {
        fetch(`/api/gestao-geral/sessoes-assinatura/${sessaoAlunoId}`, {
            method: 'DELETE',
            headers: { 'Authorization': `Bearer ${token}` }
        }).catch(e => console.warn(e));
    }
    pararMonitoramentoSessaoAluno('atraso');
    fecharModalAssinaturaAluno('atraso');
    limparEstadoSessaoAssinaturaAluno('atraso');
    
    const checkAssinaturaAluno = safeGet('atrasoNecessitaAssinaturaAluno');
    if (checkAssinaturaAluno) checkAssinaturaAluno.checked = false;
    const blocoInfoAluno = safeGet('atrasoBlocoAssinaturaAlunoInfo');
    if (blocoInfoAluno) { blocoInfoAluno.style.display = 'none'; blocoInfoAluno.innerHTML = ''; }
}

function reiniciarScannerAutomatico() {
    setTimeout(() => {
        if (!scannerAutoAtivo && modoAtual === 'automatico') iniciarScannerAutomatico();
    }, 1000);
}

// ============================================
// EXPORTAR GLOBAIS
// ============================================
window.selecionarMotivo = selecionarMotivo;

window.registrarAtraso = registrarAtraso;

window.limparTela = limparTela;

window.setModo = setModo;