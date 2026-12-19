// frontend/js/gestao-geral/modulos-aluno.js (extraído de gestao-geral.js)

// ============================================
// SCANNER DOS MÓDULOS
// ============================================
async function iniciarScannerModulo(modulo) {
    const cfg = getCfg(modulo);
    const est = estados[modulo];
    const idContainer = `qr-reader-${cfg.tipo.replace(/_/g, '-')}`;
    const container = safeGet(idContainer);
    if (!container) return;
    // 📅 Ano letivo diferente do vigente: não liga a câmera, mostra o aviso
    if (await aplicarBloqueioAnoRegistro(modulo)) return;
    if (est.scannerAtivo) return;
    
    const innerId = `qr-reader-${modulo}-new`;
    container.innerHTML = `<div id="${innerId}" style="width: 100%;"></div>`;
    
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        container.innerHTML = `
            <div class="alert alert-warning m-3" style="border-radius: 12px;">
                <i class="fas fa-video-slash" style="font-size: 32px; display: block; margin-bottom: 10px;"></i>
                <strong>Câmera não disponível</strong><br>
                Use o <strong>Modo Manual</strong>.
                <button class="btn btn-sm btn-primary mt-3" onclick="setModoModulo('${modulo}', 'manual')" style="border-radius: 30px;">
                    <i class="fas fa-users"></i> Modo Manual
                </button>
            </div>`;
        return;
    }
    
    try {
        est.scanner = new Html5Qrcode(innerId);
        const config = { fps: 10, qrbox: { width: 250, height: 250 }, aspectRatio: 1.0 };
        await est.scanner.start({ facingMode: "environment" }, config,
            (text) => onScanSuccessModulo(modulo, text), () => {});
        est.scannerAtivo = true;
        console.log(`✅ Scanner ${cfg.nomeAmigavel} iniciado`);
    } catch (err) {
        console.error(`❌ Erro scanner ${cfg.nomeAmigavel}:`, err);
        let msg = 'Não foi possível acessar a câmera.';
        if (err.message?.includes('NotFoundError')) msg = 'Nenhuma câmera encontrada.';
        else if (err.message?.includes('NotAllowedError')) msg = 'Permissão negada.';
        
        container.innerHTML = `
            <div class="alert alert-warning m-3" style="border-radius: 12px;">
                <i class="fas fa-video-slash" style="font-size: 32px; display: block; margin-bottom: 10px;"></i>
                <strong>Câmera indisponível</strong><br>
                <span style="font-size: 13px;">${msg}</span>
                <button class="btn btn-sm btn-primary mt-3" onclick="setModoModulo('${modulo}', 'manual')" style="border-radius: 30px;">
                    <i class="fas fa-users"></i> Modo Manual
                </button>
            </div>`;
        est.scannerAtivo = false;
        est.scanner = null;
    }
}

async function pararScannerModulo(modulo) {
    const est = estados[modulo];
    if (est.scanner && est.scannerAtivo) {
        try { await est.scanner.stop(); } catch (e) {}
    }
    est.scannerAtivo = false;
    est.scanner = null;
}

async function onScanSuccessModulo(modulo, text) {
    const id = extrairAlunoId(text);
    if (!id) { notificar('QR Code inválido'); return; }
    await pararScannerModulo(modulo);
    await buscarAlunoModulo(modulo, id);
}

// ============================================
// MODO (AUTO/MANUAL) DOS MÓDULOS
// ============================================
async function setModoModulo(modulo, modo) {
    if (await aplicarBloqueioAnoRegistro(modulo)) return;
    const est = estados[modulo];
    const P = getPrefixo(modulo);
    est.modoAtual = modo;
    
    const infoEl = safeGet(`alunoInfo${P}`);
    const formEl = safeGet(`form${P}`);
    if (infoEl) infoEl.style.display = 'none';
    if (formEl) formEl.style.display = 'none';
    est.currentAluno = null;
    
    if (modo === 'automatico') {
        safeGet(`modoAutomatico${P}Btn`)?.classList.add('active');
        safeGet(`modoManual${P}Btn`)?.classList.remove('active');
        const ma = safeGet(`modoAutomatico${P}`);
        const mm = safeGet(`modoManual${P}`);
        if (ma) ma.style.display = 'block';
        if (mm) mm.style.display = 'none';
        await iniciarScannerModulo(modulo);
    } else {
        safeGet(`modoManual${P}Btn`)?.classList.add('active');
        safeGet(`modoAutomatico${P}Btn`)?.classList.remove('active');
        const ma = safeGet(`modoAutomatico${P}`);
        const mm = safeGet(`modoManual${P}`);
        if (ma) ma.style.display = 'none';
        if (mm) mm.style.display = 'block';
        await pararScannerModulo(modulo);
        const turma = safeGet(`filtroTurmaManual${P}`)?.value;
        if (turma) await carregarAlunosTurmaModulo(modulo);
    }
}

// ============================================
// LISTA DE ALUNOS POR TURMA (MODO MANUAL)
// ============================================
async function carregarTurmasManualModulo(modulo) {
    if (await registroBloqueadoPorAno()) return; // ano só de consulta: seletor de turma não é usado
    const P = getPrefixo(modulo);
    try {
        const r = await fetch('/api/gestao-geral/autorizacao/turmas', {
            headers: { 'Authorization': `Bearer ${token}` }
        });
        const d = await r.json();
        if (d.success) {
            const s = safeGet(`filtroTurmaManual${P}`);
            if (s && s.options.length <= 1) {
                s.innerHTML = '<option value="">Selecione uma turma...</option>';
                d.turmas.forEach(t => s.innerHTML += `<option value="${escapeHTML(t)}">${escapeHTML(t)}</option>`);
            }
        }
    } catch (e) { console.error(e); }
}

async function carregarAlunosTurmaModulo(modulo) {
    const est = estados[modulo];
    const P = getPrefixo(modulo);
    const turma = safeGet(`filtroTurmaManual${P}`)?.value;
    const lista = safeGet(`listaAlunosManual${P}`);
    
    if (!turma) {
        if (lista) lista.innerHTML = '<div class="text-center py-3">Selecione uma turma</div>';
        return;
    }
    if (lista) lista.innerHTML = '<div class="text-center py-3"><div class="loading-spinner"></div><p>Carregando...</p></div>';
    
    try {
        const r = await fetch(`/api/gestao-geral/autorizacao/alunos-por-turma?turma=${encodeURIComponent(turma)}`, {
            headers: { 'Authorization': `Bearer ${token}` }
        });
        const d = await r.json();
        if (d.success) {
            est.alunosPorTurma = d.alunos;
            filtrarAlunosManualModulo(modulo);
        }
    } catch (e) { console.error(e); }
}

function filtrarAlunosManualModulo(modulo) {
    const est = estados[modulo];
    const P = getPrefixo(modulo);
    const busca = (safeGet(`filtroBuscaManual${P}`)?.value || '').toLowerCase();
    let filtrados = est.alunosPorTurma;
    if (busca) filtrados = filtrados.filter(a => (a.nome || '').toLowerCase().includes(busca));
    filtrados.sort((a, b) => (a.nome || '').localeCompare(b.nome || ''));
    
    const c = safeGet(`listaAlunosManual${P}`);
    if (!c) return;
    if (filtrados.length === 0) {
        c.innerHTML = '<div class="text-center text-muted py-3">Nenhum aluno encontrado</div>';
        return;
    }
    c.innerHTML = '<div class="list-group">' + filtrados.map(a => `
        <div class="list-group-item list-group-item-action d-flex justify-content-between align-items-center" 
             data-aluno-id="${a.id}" data-aluno-nome="${escapeHTML(a.nome)}" style="cursor:pointer;">
            <div>
                <strong>${escapeHTML(a.nome)}</strong><br>
                <small class="text-muted">${escapeHTML(a.matricula || 'Sem matrícula')} • ${escapeHTML(a.curso || '')}</small>
            </div>
            <i class="fas fa-hand-pointer fa-2x text-primary"></i>
        </div>
    `).join('') + '</div>';
    
    c.querySelectorAll('.list-group-item').forEach(item => {
        item.addEventListener('click', () => {
            selecionarAlunoModulo(modulo, item.dataset.alunoId, item.dataset.alunoNome, item);
        });
    });
}

async function selecionarAlunoModulo(modulo, alunoId, alunoNome, itemEl) {
    if (itemEl) {
        itemEl.style.background = '#dbeafe';
        itemEl.style.borderColor = '#1e3c72';
        itemEl.style.pointerEvents = 'none';
        itemEl.innerHTML = `
            <div><strong>${escapeHTML(alunoNome)}</strong><br><small style="color: #1e3c72;">Processando...</small></div>
            <i class="fas fa-spinner fa-spin fa-2x" style="color: #1e3c72;"></i>`;
    }
    
    try { 
        await buscarAlunoModulo(modulo, alunoId); 
    } catch (e) { 
        console.error('Erro ao selecionar aluno:', e);
        // Restaura o card caso dê erro
        if (itemEl) {
            itemEl.style.background = '';
            itemEl.style.borderColor = '';
            itemEl.style.pointerEvents = 'auto';
            itemEl.innerHTML = `
                <div>
                    <strong>${escapeHTML(alunoNome)}</strong><br>
                    <small class="text-muted">Erro ao carregar. Tente novamente.</small>
                </div>
                <i class="fas fa-hand-pointer fa-2x text-primary"></i>`;
        }
    }
}

// ============================================
// BUSCAR / EXIBIR ALUNO (MÓDULOS)
// ============================================
async function buscarAlunoModulo(modulo, alunoId) {
    const est = estados[modulo];
    // Vale para QR Code e para clique no modo manual
    if (await aplicarBloqueioAnoRegistro(modulo)) { avisarAnoSomenteConsulta(); return; }
    try {
        await pararScannerModulo(modulo);
        const r = await fetch(`/api/gestao-geral/autorizacao/aluno/${alunoId}`, {
            headers: { 'Authorization': `Bearer ${token}` }
        });
        const d = await r.json();
        
        if (d.success && d.aluno) {
            est.currentAluno = d.aluno;
            exibirAlunoModulo(modulo, d);
            mostrarFormModulo(modulo);
        } else {
            notificar(d.error || 'Aluno não encontrado');
            if (est.modoAtual === 'automatico') reiniciarScannerModulo(modulo);
            else carregarAlunosTurmaModulo(modulo);
        }
    } catch (e) {
        console.error(e);
        notificar('Erro ao buscar aluno');
    }
}

function exibirAlunoModulo(modulo, data) {
    const P = getPrefixo(modulo);
    const aluno = data.aluno;
    
    const foto = safeGet(`alunoFoto${P}`);
    if (foto) {
        foto.onerror = null;
        foto.src = aluno.fotoPerfil || gerarAvatarSVG(aluno.nome);
        foto.onerror = function() { this.onerror = null; this.src = gerarAvatarSVG(aluno.nome); };
    }
    
    safeSetText(`alunoNome${P}`, aluno.nome || '-');
    safeSetText(`alunoMatricula${P}`, aluno.matricula || 'Não informada');
    safeSetText(`alunoTurma${P}`, aluno.turma || 'Não informada');
    safeSetText(`alunoCurso${P}`, aluno.curso || 'Não informado');
    
    const hist = safeGet(`historico${P}Aluno`);
    if (hist) {
        if (data.ultimasAutorizacoes?.length > 0) {
            hist.innerHTML = `
                <h6 class="text-muted mt-3 mb-2"><i class="fas fa-history"></i> Últimos Registros</h6>
                ${data.ultimasAutorizacoes.map(h => `
                    <div class="p-2 mb-2" style="background: #f8fafc; border-radius: 8px; font-size: 13px;">
                        <strong>${escapeHTML(h.motivoLabel)}</strong>
                        <br><small class="text-muted">
                            ${new Date(h.data).toLocaleDateString('pt-BR')}
                            ${h.horarioEntrada ? ` • Entrada: ${h.horarioEntrada}` : ''}
                            ${h.horarioSaida ? ` • Saída: ${h.horarioSaida}` : ''}
                        </small>
                    </div>`).join('')}`;
        } else { hist.innerHTML = ''; }
    }
    
    const infoEl = safeGet(`alunoInfo${P}`);
    if (infoEl) {
        infoEl.style.display = 'block';
        infoEl.scrollIntoView({ behavior: 'smooth' });
    }
}

function reiniciarScannerModulo(modulo) {
    setTimeout(() => {
        if (!estados[modulo].scannerAtivo && estados[modulo].modoAtual === 'automatico') {
            iniciarScannerModulo(modulo);
        }
    }, 1000);
}

window.setModoModulo = setModoModulo;