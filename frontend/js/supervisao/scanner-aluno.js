// frontend/js/supervisao/scanner-aluno.js (extraído de supervisao.js)

// ============================================================================
// 📷 SCANNER AUTOMÁTICO — VERSÃO ROBUSTA
// ============================================================================
// ============================================================================
// 📅 ANO LETIVO: anos diferentes do vigente são SOMENTE CONSULTA
// Registrar ocorrência (QR Code, modo manual ou atendimento coletivo) só no ano vigente.
// ============================================================================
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

// Retorna true quando o registro está bloqueado (e já mostra o aviso na tela)
async function aplicarBloqueioAnoRegistro() {
    const info = await registroBloqueadoPorAno();
    if (!info) return false;

    // Esconde tudo que serve para registrar ocorrência
    ['modoAutomatico', 'modoManual', 'alunoInfo', 'formRegistro', 'telaCapturaColetivo'].forEach(id => {
        const el = safeGet(id);
        if (el) el.style.display = 'none';
    });
    document.querySelectorAll('#atendimento .checkbox-atendimento-coletivo').forEach(el => { el.style.display = 'none'; });
    const botoesModo = safeGet('modoAutomaticoBtn')?.closest('.card') || safeGet('modoAutomaticoBtn')?.parentElement;
    if (botoesModo) botoesModo.style.display = 'none';

    // Para a câmera, se estiver ligada
    try { await pararScannerAutomatico(); } catch (e) {}

    const aba = safeGet('atendimento');
    if (aba && !safeGet('avisoAnoSomenteConsulta')) {
        const aviso = document.createElement('div');
        aviso.id = 'avisoAnoSomenteConsulta';
        aviso.className = 'alert alert-warning';
        aviso.style.cssText = 'border-radius: 14px; border-left: 5px solid #f59e0b; padding: 20px;';
        aviso.innerHTML = `
            <h5 class="alert-heading mb-2">
                <i class="fas fa-calendar-times me-2"></i> Ano letivo ${info.selecionado}: somente consulta
            </h5>
            <p class="mb-2">
                Você está visualizando o ano letivo <strong>${info.selecionado}</strong>, mas o ano letivo vigente é
                <strong>${info.vigente}</strong>. Por isso o registro de novas ocorrências
                (<strong>QR Code</strong>, <strong>seleção manual de turma e aluno</strong> e
                <strong>atendimento coletivo</strong>) está desativado.
            </p>
            <p class="mb-3">
                As ocorrências de ${info.selecionado} continuam disponíveis para consulta nas outras abas
                (Dashboard, Relatórios, etc.).
            </p>
            <p class="mb-3">
                <strong>Para registrar uma ocorrência:</strong> volte para o ano ${info.vigente}, no seletor de ano ao lado do seu perfil.
            </p>
            <button type="button" class="btn btn-warning" id="btnVoltarAnoVigente">
                <i class="fas fa-undo me-1"></i> Voltar para ${info.vigente} e registrar ocorrência
            </button>`;
        aba.insertBefore(aviso, aba.firstChild);
        safeGet('btnVoltarAnoVigente')?.addEventListener('click', () => voltarParaAnoVigente(info.vigente));
    }
    return true;
}

async function iniciarScannerAutomatico() {
    const qrContainer = safeGet('qr-reader-auto');
    if (!qrContainer) return;

    // 📅 Ano letivo diferente do vigente: não liga a câmera, mostra o aviso
    if (await aplicarBloqueioAnoRegistro()) return;

    // 🛡️ Guarda 1: já ativo
    if (scannerAutoAtivo) return;

    // 🛡️ Guarda 2: inicialização em andamento
    if (__scannerIniciando) return;
    __scannerIniciando = true;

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
        __scannerIniciando = false;
        return;
    }

    try {
        scannerAuto = new Html5Qrcode("qr-reader-auto-new");
        const config = { fps: 10, qrbox: { width: 250, height: 250 }, aspectRatio: 1.0 };

        const onScan = (decodedText) => {
            const agora = Date.now();
            const isColetivo = safeGet('supervisaoAtendimentoColetivo')?.checked;
            if (isColetivo) {
                if (agora - __ultimoScaneamento > 3000) {
                    __ultimoScaneamento = agora;
                    onScanSuccessAuto(decodedText);
                }
            } else {
                onScanSuccessAuto(decodedText);
            }
        };

        await scannerAuto.start({ facingMode: "environment" }, config, onScan, () => {});
        scannerAutoAtivo = true;

    } catch (err) {
        let msg = 'Não foi possível acessar a câmera.';
        if (err.message?.includes('NotFoundError')) msg = 'Nenhuma câmera encontrada.';
        else if (err.message?.includes('NotAllowedError')) msg = 'Permissão de câmera negada.';
        else if (err.message?.includes('NotReadableError')) msg = 'Câmera em uso por outro aplicativo.';
        else if (err.message?.includes('OverconstrainedError')) msg = 'Câmera não suporta a configuração.';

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
        scannerAuto = null;
    } finally {
        __scannerIniciando = false;
    }
}

async function pararScannerAutomatico() {
    if (!scannerAuto) {
        scannerAutoAtivo = false;
        __scannerIniciando = false;
        return;
    }
    try {
        if (scannerAutoAtivo) await scannerAuto.stop();
    } catch (e) {}
    scannerAutoAtivo = false;
    scannerAuto = null;
    __scannerIniciando = false;
}

async function onScanSuccessAuto(decodedText) {
    const alunoId = extrairAlunoId(decodedText);
    if (!alunoId) { notificar('QR Code inválido', 'error'); return; }

    const isColetivo = safeGet('supervisaoAtendimentoColetivo')?.checked;

    if (isColetivo) {
        try {
            const res = await fetch(`/api/supervisao/aluno/${alunoId}`, {
                headers: { 'Authorization': `Bearer ${token}` }
            });
            const data = await res.json();
            if (data.success && data.aluno) {
                if (!__alunosColetivo.some(a => String(a.id) === String(data.aluno.id))) {
                    adicionarAlunoColetivo(data.aluno.id, data.aluno.nome, data.aluno.turma, data.aluno.matricula, data.aluno.fotoPerfil);
                } else {
                    notificar(`⚠️ ${data.aluno.nome} já está na lista!`, 'warning');
                }
            } else {
                notificar('Aluno não encontrado', 'error');
            }
        } catch (e) {
            notificar('Erro ao buscar aluno', 'error');
        }
    } else {
        await pararScannerAutomatico();
        await buscarAluno(alunoId);
    }
}

function extrairAlunoId(decodedText) {
    if (!decodedText || typeof decodedText !== 'string') return null;
    if (decodedText.match(/^[a-f0-9]{24}$/i)) return decodedText;
    const m1 = decodedText.match(/[?&]aluno=([a-f0-9]{24})/i);
    if (m1) return m1[1];
    const m2 = decodedText.match(/[?&]id=([a-f0-9]{24})/i);
    if (m2) return m2[1];
    return null;
}

async function setModo(modo) {
    if (await aplicarBloqueioAnoRegistro()) return;
    modoAtual = modo;
    safeGet('alunoInfo').style.display = 'none';
    safeGet('formRegistro').style.display = 'none';
    currentAluno = null;
    __tiposSelecionados = [];
    tipoTarefaSelecionado = null;

    if (modo === 'automatico') {
        safeGet('modoAutomaticoBtn').classList.add('active');
        safeGet('modoManualBtn').classList.remove('active');
        safeGet('modoAutomatico').style.display = 'block';
        safeGet('modoManual').style.display = 'none';
        await iniciarScannerAutomatico();
    } else {
        safeGet('modoManualBtn').classList.add('active');
        safeGet('modoAutomaticoBtn').classList.remove('active');
        safeGet('modoAutomatico').style.display = 'none';
        safeGet('modoManual').style.display = 'block';
        await pararScannerAutomatico();
        const turma = safeGet('filtroTurmaManual').value;
        if (turma) await carregarAlunosPorTurma();
        else safeGet('listaAlunosManual').innerHTML = '<div class="text-center py-3">Selecione uma turma</div>';
    }
}

// ============================================================================
// TURMAS — COM CACHE DE 60s
// ============================================================================
async function carregarTurmasParaManual() {
    if (await registroBloqueadoPorAno()) return; // ano só de consulta: seletor de turma não é usado
    try {
        // 🛡️ Cache de 60s
        if (__turmasCache.dados && (Date.now() - __turmasCache.timestamp < __TURMAS_CACHE_MS)) {
            turmasDisponiveis = __turmasCache.dados;
            const select = safeGet('filtroTurmaManual');
            if (select && select.options.length <= 1) {
                select.innerHTML = '<option value="">Selecione uma turma...</option>';
                turmasDisponiveis.forEach(t => {
                    select.innerHTML += `<option value="${escapeHTML(t)}">${escapeHTML(t)}</option>`;
                });
            }
            return;
        }

        const response = await fetch('/api/supervisao/turmas', {
            headers: { 'Authorization': `Bearer ${token}` }
        });
        const data = await response.json();

        if (data.success && Array.isArray(data.turmas)) {
            turmasDisponiveis = data.turmas;
            __turmasCache = { dados: data.turmas, timestamp: Date.now() };

            const select = safeGet('filtroTurmaManual');
            if (select) {
                select.innerHTML = '<option value="">Selecione uma turma...</option>';
                data.turmas.forEach(t => {
                    select.innerHTML += `<option value="${escapeHTML(t)}">${escapeHTML(t)}</option>`;
                });
            }
        }
    } catch (error) {}
}

async function carregarAlunosPorTurma() {
    const turma = safeGet('filtroTurmaManual')?.value;
    const container = safeGet('listaAlunosManual');
    if (!container) return;

    if (!turma) {
        container.innerHTML = '<div class="text-center py-3">Selecione uma turma</div>';
        return;
    }
    if (__carregandoAlunosPorTurma) return;
    __carregandoAlunosPorTurma = true;

    container.innerHTML = '<div class="text-center py-3"><div class="loading"></div><p>Carregando...</p></div>';

    try {
        const response = await fetch(
            `/api/supervisao/alunos-por-turma?turma=${encodeURIComponent(turma)}`,
            { headers: { 'Authorization': `Bearer ${token}` } }
        );
        const data = await response.json();
        const lista = data.alunos || data.usuarios || [];

        if (data.success && Array.isArray(lista)) {
            alunosPorTurma = lista;
            filtrarAlunosManual();
        } else {
            container.innerHTML = '<div class="notificar notificar-warning">Nenhum aluno</div>';
        }
    } catch (error) {
        container.innerHTML = '<div class="notificar notificar-danger">Erro</div>';
    } finally {
        __carregandoAlunosPorTurma = false;
    }
}

// 🆕 Debounce no filtro manual
function filtrarAlunosManual() {
    if (!Array.isArray(alunosPorTurma)) return;

    clearTimeout(__debounceFiltroManualTimer);
    __debounceFiltroManualTimer = setTimeout(() => {
        const busca = (safeGet('filtroBuscaManual')?.value || '').toLowerCase().trim();
        const isColetivo = safeGet('supervisaoAtendimentoColetivo')?.checked;

        let filtrados = alunosPorTurma;
        if (busca) {
            filtrados = filtrados.filter(a =>
                (a.nome || '').toLowerCase().includes(busca) ||
                (a.matricula || '').toLowerCase().includes(busca)
            );
        }
        filtrados.sort((a, b) => (a.nome || '').localeCompare(b.nome || ''));

        const container = safeGet('listaAlunosManual');
        if (!container) return;

        if (filtrados.length === 0) {
            container.innerHTML = '<div class="text-center text-muted py-3">Nenhum aluno</div>';
            return;
        }

        container.innerHTML = '<div class="list-group">' + filtrados.map(a => {
            const jaAdicionado = __alunosColetivo.some(adt => String(adt.id) === String(a.id));

            if (isColetivo) {
                return `
                    <div class="list-group-item d-flex justify-content-between align-items-center" style="${jaAdicionado ? 'opacity: 0.6; background: #f8fafc;' : ''}">
                        <div>
                            <strong>${escapeHTML(a.nome)}</strong><br>
                            <small class="text-muted">${escapeHTML(a.matricula || '')} • ${escapeHTML(a.curso || '')}</small>
                        </div>
                        <div>
                            ${jaAdicionado
                                ? '<span class="badge bg-success"><i class="fas fa-check"></i> Adicionado</span>'
                                : `<button class="btn btn-sm btn-primary" onclick="adicionarAlunoColetivo('${a.id}', '${escapeHTML(a.nome)}', '${escapeHTML(a.turma || '')}', '${escapeHTML(a.matricula || '')}', '${a.fotoPerfil || ''}')"><i class="fas fa-plus"></i> Add</button>`
                            }
                        </div>
                    </div>`;
            } else {
                return `
                    <div class="list-group-item list-group-item-action d-flex justify-content-between align-items-center"
                         data-aluno-id="${a.id}" data-aluno-nome="${escapeHTML(a.nome)}" style="cursor: pointer;"
                         onclick="selecionarAluno('${a.id}', '${escapeHTML(a.nome)}', this)">
                        <div><strong>${escapeHTML(a.nome)}</strong><br><small class="text-muted">${escapeHTML(a.matricula || '')} • ${escapeHTML(a.curso || '')}</small></div>
                        <i class="fas fa-hand-pointer fa-2x" style="color: #0ea5e9;"></i>
                    </div>`;
            }
        }).join('') + '</div>';
    }, 200);
}

async function selecionarAluno(alunoId, alunoNome, itemEl) {
    if (itemEl) {
        itemEl.style.background = '#f0f9ff';
        itemEl.style.borderColor = '#0ea5e9';
        itemEl.style.pointerEvents = 'none';
        itemEl.innerHTML = `<div><strong>${escapeHTML(alunoNome)}</strong><br><small style="color: #0284c7;">Processando...</small></div><i class="fas fa-spinner fa-spin fa-2x" style="color: #0284c7;"></i>`;
    }
    try { await buscarAluno(alunoId); } catch (error) {}
}

async function buscarAluno(alunoId) {
    // Vale para QR Code e para clique no modo manual
    if (await aplicarBloqueioAnoRegistro()) {
        notificar('📅 Ano letivo somente para consulta. Volte para o ano vigente para registrar ocorrências.', 'error');
        return;
    }
    try {
        await pararScannerAutomatico();
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), 10000);
        const response = await fetch(`/api/supervisao/aluno/${alunoId}`, {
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
            notificar(data.error || 'Aluno não encontrado', 'error');
            if (modoAtual === 'automatico') reiniciarScannerAutomatico();
            else carregarAlunosPorTurma();
        }
    } catch (error) {
        notificar(error.name === 'AbortError' ? 'Tempo esgotado' : 'Erro ao buscar aluno', 'error');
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

    const statusDiv = safeGet('statusAtendimento');
    if (statusDiv) {
        if (data.atendimentosAtivos && data.atendimentosAtivos.length > 0) {
            statusDiv.innerHTML = `
                <div class="notificar notificar-warning">
                    <i class="fas fa-clock"></i> <strong>${data.atendimentosAtivos.length} atendimento(s) em andamento</strong>
                    ${data.atendimentosAtivos.map(a => `
                        <div class="mt-2 p-2" style="background: white; border-radius: 8px;">
                            <strong>${escapeHTML(a.tipoTarefaLabel || '')}</strong>: ${escapeHTML((a.descricao || '').substring(0, 100))}
                            <br><small class="text-muted"><i class="fas fa-clock"></i> ${a.dataHoraEntrada ? new Date(a.dataHoraEntrada).toLocaleString('pt-BR') : ''}</small>
                        </div>`).join('')}
                </div>`;
        } else {
            statusDiv.innerHTML = `<div class="notificar notificar-info"><i class="fas fa-info-circle"></i> Nenhum atendimento em andamento</div>`;
        }
    }

    const histDiv = safeGet('historicoRecente');
    if (histDiv) {
        if (data.historicoRecente && data.historicoRecente.length > 0) {
            histDiv.innerHTML = `
                <h6 class="text-muted mt-3 mb-2"><i class="fas fa-history"></i> Histórico Recente</h6>
                ${data.historicoRecente.map(h => `
                    <div class="p-2 mb-2" style="background: #f8fafc; border-radius: 8px; font-size: 13px;">
                        <strong>${escapeHTML(h.tipoTarefaLabel || '')}</strong>: ${escapeHTML((h.descricao || '').substring(0, 80))}
                        <br><small class="text-muted">${h.dataHora ? new Date(h.dataHora).toLocaleDateString('pt-BR') : ''} ${h.resultado ? `• ${escapeHTML(h.resultado)}` : ''}</small>
                    </div>`).join('')}`;
        } else histDiv.innerHTML = '';
    }
    safeGet('alunoInfo').style.display = 'block';
    // desce até o formulário de registro (e não só até o nome do aluno)
    setTimeout(() => (safeGet('formRegistro') || safeGet('alunoInfo'))?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 150);
}

function mostrarFormRegistro() {
    safeGet('formRegistro').style.display = 'block';
    const tipoInput = safeGet('tipoTarefaSelecionado');
    if (tipoInput) tipoInput.value = '';

    // 🆕 Se estiver restaurando rascunho, NÃO limpa nada
    if (__rascunhoRestaurando) {
        return;
    }

    __tiposSelecionados = [];
    tipoTarefaSelecionado = null;
    document.querySelectorAll('.tipo-card').forEach(c => c.classList.remove('selected'));
    safeGet('descricao').value = '';
    safeGet('observacoes').value = '';
    safeGet('gravidade').value = 'media';
    safeGet('prioridade').value = 'normal';
    safeSetHTML('camposEspecificos', '');

    window.assinaturaAlunoSup?.limpar(); // não leva a assinatura de um aluno para o próximo

    const check = safeGet('supervisaoNecessitaAssinatura');
    if (check) check.checked = false;

    const sessaoId = estadoSessaoAssinatura.supervisao.sessaoId;
    if (sessaoId) {
        fetch(`/api/sessoes-assinatura/${sessaoId}`, {
            method: 'DELETE',
            headers: { 'Authorization': `Bearer ${token}` }
        }).catch(() => {});
    }
    pararPollingAssinatura();
    estadoSessaoAssinatura.supervisao.sessaoId = null;
    estadoSessaoAssinatura.supervisao.assinaturaCapturada = null;
    estadoSessaoAssinatura.supervisao.qrCodeDataUrl = null;

    const bloco = safeGet('supervisaoBlocoAssinaturaInfo');
    if (bloco) { bloco.style.display = 'none'; bloco.innerHTML = ''; }

    const modalEl = safeGet('modalAssinaturaQR');
    if (modalEl) {
        const modal = bootstrap.Modal.getInstance(modalEl);
        if (modal) modal.hide();
        setTimeout(() => modalEl.remove(), 300);
    }

    limparParticipantesCompleto();
}

function reiniciarScannerAutomatico() {
    setTimeout(() => {
        if (!scannerAutoAtivo && !__scannerIniciando && modoAtual === 'automatico') {
            iniciarScannerAutomatico();
        }
    }, 1000);
}