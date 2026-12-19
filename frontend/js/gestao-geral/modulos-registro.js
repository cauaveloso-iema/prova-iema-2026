// frontend/js/gestao-geral/modulos-registro.js (extraído de gestao-geral.js)

function mostrarFormModulo(modulo) {
    const cfg = getCfg(modulo);
    const P = getPrefixo(modulo);
    const I = getPrefixoInput(modulo);
    
    const formEl = safeGet(`form${P}`);
    if (formEl) formEl.style.display = 'block';
    
    const motivoEl = safeGet(`${I}MotivoSelecionado`);
    if (motivoEl) motivoEl.value = '';
    estados[modulo].motivoSelecionado = null;
    document.querySelectorAll(`#form${P} .tipo-card`).forEach(c => c.classList.remove('selected'));
    
    const campos = [
        `${I}Data`, `${I}Horario`, `${I}MotivoOutros`,
        `${I}ResponsavelNome`, `${I}ResponsavelCPF`,
        `${I}ResponsavelTelefone`, `${I}Observacoes`,
        `${I}HorarioEntrada`, `${I}HorarioSaida`,
        `${I}DataEntrada`, `${I}DataSaida`,
        `${I}HorarioAusencia`, `${I}HorarioRetorno`,
        `${I}PeriodoFaltaInicio`, `${I}PeriodoFaltaFim`
    ];
    campos.forEach(id => { const el = safeGet(id); if (el) el.value = ''; });
    
    if (modulo === 'segundaChamada') {
        const inputTipoProva = safeGet('segundaChamadaTipoProvaPerdida');
        if (inputTipoProva) inputTipoProva.value = '';
        
        document.querySelectorAll('#campoSegundaChamadaTipoProva .tipo-card').forEach(c => c.classList.remove('selected'));
        
        const campoProvaOutros = safeGet('campoSegundaChamadaTipoProvaOutros');
        if (campoProvaOutros) campoProvaOutros.style.display = 'none';
        
        const inputProvaOutros = safeGet('segundaChamadaTipoProvaOutros');
        if (inputProvaOutros) inputProvaOutros.value = '';

        const inputPeriodo = safeGet('segundaChamadaPeriodoProva');
        if (inputPeriodo) inputPeriodo.value = '';
        document.querySelectorAll('#campoSegundaChamadaPeriodo .tipo-card').forEach(c => c.classList.remove('selected'));
    }
    
    if (modulo === 'uniforme') {
        const uIni = safeGet('uniformePeriodoInicio');
        const uFim = safeGet('uniformePeriodoFim');
        const uOutros = safeGet('uniformeMotivoOutros');
        const uData = safeGet('uniformeData');
        const uRespNome = safeGet('uniformeResponsavelNome');
        const uRespCPF = safeGet('uniformeResponsavelCPF');
        const uRespTel = safeGet('uniformeResponsavelTelefone');
        const uObs = safeGet('uniformeObservacoes');
        
        if (uIni) uIni.value = '';
        if (uFim) uFim.value = '';
        if (uOutros) uOutros.value = '';
        if (uRespNome) uRespNome.value = '';
        if (uRespCPF) uRespCPF.value = '';
        if (uRespTel) uRespTel.value = '';
        if (uObs) uObs.value = '';
    }
    
    const campoOutros = safeGet(`campo${P}Outros`);
    if (campoOutros) campoOutros.style.display = 'none';
    const campoAusencia = safeGet(`campo${P}AusenciaRetorno`);
    if (campoAusencia) campoAusencia.style.display = 'none';
    
    const dataEl = safeGet(`${I}Data`);
    if (dataEl) dataEl.value = getDataLocalISO();
    
    if (modulo === 'uniforme') {
        const uData = safeGet('uniformeData');
        if (uData && !uData.value) uData.value = getDataLocalISO();
    }
    
    limparAssinatura(modulo);
    
    limparEstadoSessaoAssinatura(modulo);
    const checkAssinatura = safeGet(`${modulo}NecessitaAssinatura`);
    if (checkAssinatura) checkAssinatura.checked = false;
    const blocoInfo = safeGet(`${modulo}BlocoAssinaturaInfo`);
    if (blocoInfo) { blocoInfo.style.display = 'none'; blocoInfo.innerHTML = ''; }
    
    setTimeout(() => {
        const canvas = safeGet(`${modulo}AssinaturaCanvas`);
        if (canvas && canvas.dataset.assinaturaInit !== 'true') {
            inicializarAssinatura(modulo);
        }
    }, 200);
    
    atualizarAvisoIntegracao(modulo);
    
    // 🆕 TRAVA A DATA DO REGISTRO (só para Autorização)
    if (modulo === 'autorizacao') {
        setTimeout(() => travarDataRegistroAutorizacao(), 100);
    }
}

/**
 * 🆕 Trava o campo Data do Registro para que seja SEMPRE a data atual.
 * Impede alteração por teclado, colar, menu do navegador etc.
 */
function travarDataRegistroAutorizacao() {
    const input = safeGet('autorizacaoData');
    if (!input) return;
    
    // Se já foi travado, não trava de novo
    if (input.dataset.travado === 'true') {
        // Mas garante que o valor continua sendo o de hoje
        input.value = getDataLocalISO();
        return;
    }
    input.dataset.travado = 'true';
    
    // 1) Garante valor inicial = hoje
    input.value = getDataLocalISO();
    
    // 2) Bloqueia teclas que alteram data
    input.addEventListener('keydown', (e) => {
        // Permite TAB, SHIFT+TAB, ENTER e ESC
        const teclasPermitidas = ['Tab', 'Enter', 'Escape'];
        if (teclasPermitidas.includes(e.key)) return;
        e.preventDefault();
    });
    
    // 3) Bloqueia colar (CTRL+V)
    input.addEventListener('paste', (e) => {
        e.preventDefault();
        notificar('🔒 A Data do Registro não pode ser alterada', 'warning', 2000);
    });
    
    // 4) Bloqueia corte (CTRL+X)
    input.addEventListener('cut', (e) => e.preventDefault());
    
    // 5) Se por algum motivo o valor mudar, reverte para hoje
    input.addEventListener('change', () => {
        const hoje = getDataLocalISO();
        if (input.value !== hoje) {
            input.value = hoje;
            notificar('🔒 A Data do Registro não pode ser alterada', 'warning', 2000);
        }
    });
    
    // 6) Bloqueia clique (redundante com pointer-events, mas garante)
    input.addEventListener('click', (e) => {
        e.preventDefault();
        input.blur();
    });
    
    // 7) Bloqueia foco via TAB (opcional — evita até o usuário chegar nele)
    input.addEventListener('focus', (e) => {
        // Mantém o valor atualizado ao ganhar foco (caso a página fique aberta dias)
        input.value = getDataLocalISO();
    });
}

function atualizarAvisoIntegracao(modulo) {
    const P = getPrefixo(modulo);
    const est = estados[modulo];
    const avisoEl = safeGet(`aviso${P}Justificativa`);
    if (!avisoEl) return;
    
    if (modulo === 'autorizacao') {
        const gera = MOTIVOS_AUTORIZACAO_GERAM_JUSTIFICATIVA[est.motivoSelecionado];
        avisoEl.style.display = gera ? 'flex' : 'none';
    } else if (modulo === 'segundaChamada') {
        avisoEl.style.display = 'flex';
    }
}

function selecionarMotivoModulo(modulo, motivo) {
    const P = getPrefixo(modulo);
    const I = getPrefixoInput(modulo);

    estados[modulo].motivoSelecionado = motivo;

    const el = safeGet(`${I}MotivoSelecionado`);
    if (el) el.value = motivo;

    // Remove a seleção somente dos cards de motivo
    const form = safeGet(`form${P}`);

    if (form) {
        form.querySelectorAll('.tipo-card[data-tipo]').forEach(c => {
            c.classList.remove('selected');
        });

        // Seleciona somente o motivo escolhido
        const card = form.querySelector(
            `.tipo-card[data-tipo="${motivo}"]`
        );

        if (card) {
            card.classList.add('selected');
        }
    }

    // Campo "Outros"
    const campoOutros = safeGet(`campo${P}Outros`);

    if (campoOutros) {
        campoOutros.style.display =
            motivo === 'outros' ? 'block' : 'none';
    }

    // Campo ausência e retorno
    const campoAusencia = safeGet(`campo${P}AusenciaRetorno`);

    if (campoAusencia) {
        campoAusencia.style.display =
            motivo === 'necessita_ausentar_retornar' ? 'block' : 'none';
    }

    atualizarAvisoIntegracao(modulo);
}

// ============================================
// 🆕 TIPO DE PROVA PERDIDA (2ª chamada)
// ============================================
function selecionarTipoProvaPerdida(tipo) {
    const input = safeGet('segundaChamadaTipoProvaPerdida');
    if (input) input.value = tipo;
    
    document.querySelectorAll('#campoSegundaChamadaTipoProva .tipo-card').forEach(c => c.classList.remove('selected'));
    const card = document.querySelector(`#campoSegundaChamadaTipoProva .tipo-card[data-prova="${tipo}"]`);
    if (card) card.classList.add('selected');
    
    const campoOutros = safeGet('campoSegundaChamadaTipoProvaOutros');
    if (campoOutros) campoOutros.style.display = tipo === 'Outros' ? 'block' : 'none';
}

// 🆕 Período da prova
function selecionarPeriodoProva(periodo) {
    const input = safeGet('segundaChamadaPeriodoProva');
    if (input) input.value = periodo;
    
    document.querySelectorAll('#campoSegundaChamadaPeriodo .tipo-card').forEach(c => c.classList.remove('selected'));
    const card = document.querySelector(`#campoSegundaChamadaPeriodo .tipo-card[data-periodo="${periodo}"]`);
    if (card) card.classList.add('selected');
}

// ============================================
// REGISTRAR MÓDULO (COM ASSINATURA E INTEGRAÇÃO)
// ============================================
async function registrarModulo(modulo) {
    if (await aplicarBloqueioAnoRegistro(modulo)) return; // ano letivo somente consulta (inclui a justificativa automática)
    const cfg = getCfg(modulo);
    const est = estados[modulo];
    const P = getPrefixo(modulo);
    const I = getPrefixoInput(modulo);
    
    if (!est.motivoSelecionado) { 
        notificar('Selecione o motivo', 'error');
        return; 
    }
    
    const data = safeGet(`${I}Data`)?.value;
    if (!data) { 
        notificar('Preencha a data do registro', 'error');
        return; 
    }
    
    let periodoFaltaInicio = '';
    let periodoFaltaFim = '';
    
    if (cfg.tipo === 'justificativa' || cfg.tipo === 'segunda_chamada') {
        periodoFaltaInicio = safeGet(`${I}PeriodoFaltaInicio`)?.value || '';
        periodoFaltaFim = safeGet(`${I}PeriodoFaltaFim`)?.value || '';
        
        if (!periodoFaltaInicio) {
            notificar('Informe a data da falta (início)', 'error');
            return;
        }
        
        if (periodoFaltaFim && periodoFaltaFim < periodoFaltaInicio) {
            notificar('Data final não pode ser anterior à data inicial', 'error');
            return;
        }
    }
    
    let tipoProvaPerdida = null;
    let tipoProvaPerdidaOutros = '';
    let periodoProva = null;
    
    if (cfg.tipo === 'segunda_chamada') {
        tipoProvaPerdida = safeGet('segundaChamadaTipoProvaPerdida')?.value || '';
        tipoProvaPerdidaOutros = safeGet('segundaChamadaTipoProvaOutros')?.value || '';
        periodoProva = safeGet('segundaChamadaPeriodoProva')?.value || '';
        
        if (!tipoProvaPerdida) {
            notificar('Informe o tipo de prova perdida', 'error');
            return;
        }
        
        if (tipoProvaPerdida === 'Outros' && !tipoProvaPerdidaOutros.trim()) {
            notificar('Especifique o tipo de prova perdida', 'error');
            return;
        }

        if (!periodoProva) {
            notificar('Informe o período da prova', 'error');
            return;
        }
    }
    
    let uniformePeriodoInicio = null;
    let uniformePeriodoFim = null;
    
    if (cfg.tipo === 'uniforme') {
        uniformePeriodoInicio = safeGet('uniformePeriodoInicio')?.value || '';
        uniformePeriodoFim = safeGet('uniformePeriodoFim')?.value || '';
        
        if (!uniformePeriodoInicio) {
            notificar('Informe a data de início da autorização', 'error');
            return;
        }
        if (!uniformePeriodoFim) {
            notificar('Informe a data de término da autorização', 'error');
            return;
        }
        if (uniformePeriodoFim < uniformePeriodoInicio) {
            notificar('Data final não pode ser anterior à data inicial', 'error');
            return;
        }
    }
    
    if (est.motivoSelecionado === 'outros') {
        const motivoOutros = safeGet(`${I}MotivoOutros`)?.value.trim();
        if (!motivoOutros) { 
            notificar('Especifique o motivo', 'error');
            return; 
        }
    }
    if (est.motivoSelecionado === 'necessita_ausentar_retornar') {
        const ha = safeGet(`${I}HorarioAusencia`)?.value;
        const hr = safeGet(`${I}HorarioRetorno`)?.value;
        if (!ha || !hr) { 
            notificar('Informe os horários de ausência e retorno', 'error');
            return; 
        }
    }
    if (!est.currentAluno) { 
        notificar('Nenhum aluno selecionado', 'error');
        return; 
    }
    
    const responsavelCPF = safeGet(`${I}ResponsavelCPF`)?.value || '';
    const cpfObrigatorio = (cfg.tipo === 'justificativa' || cfg.tipo === 'segunda_chamada');
    const cpfPreenchido = responsavelCPF && responsavelCPF.trim() !== '';
    
    if (cpfObrigatorio && !cpfPreenchido) {
        notificar('⚠️ CPF do responsável é obrigatório!', 'error', 5000);
        safeGet(`${I}ResponsavelCPF`)?.focus();
        return;
    }
    
    if (cpfPreenchido) {
        const validacaoCPF = validarCPFCliente(responsavelCPF);
        if (!validacaoCPF.valido) {
            notificar(`⚠️ CPF inválido!\n\n${validacaoCPF.erro}`, 'error', 5000);
            safeGet(`${I}ResponsavelCPF`)?.focus();
            return;
        }
    }
    
    const precisaAssinatura = safeGet(`${modulo}NecessitaAssinatura`)?.checked || false;
    const assinaturaBase64 = estadoSessaoAssinatura[modulo]?.assinaturaCapturada || '';
    const sessaoAssinaturaId = estadoSessaoAssinatura[modulo]?.sessaoId || null;
    
    if (precisaAssinatura && !assinaturaBase64) {
        notificar('⚠️ Aguardando assinatura do responsável!', 'warning', 5000);
        reabrirModalAssinatura(modulo);
        return;
    }
    
    const btn = document.querySelector(`#form${P} .btn-primary-custom`);
    if (btn) btn.disabled = true;
    
    try {
        const body = {
            tipo: cfg.tipo,
            alunoId: est.currentAluno.id,
            data,
            periodoFaltaInicio: periodoFaltaInicio || undefined,
            periodoFaltaFim: periodoFaltaFim || undefined,
            tipoProvaPerdida: tipoProvaPerdida || undefined,
            tipoProvaPerdidaOutros: tipoProvaPerdidaOutros || undefined,
            periodoProva: periodoProva || undefined,
            uniformePeriodoInicio: uniformePeriodoInicio || undefined,
            uniformePeriodoFim: uniformePeriodoFim || undefined,
            horarioEntrada: safeGet(`${I}HorarioEntrada`)?.value || '',
            horarioSaida: safeGet(`${I}HorarioSaida`)?.value || '',
            dataEntrada: cfg.tipo === 'autorizacao' ? (safeGet(`${I}DataEntrada`)?.value || null) : null,  // 🆕
            dataSaida: cfg.tipo === 'autorizacao' ? (safeGet(`${I}DataSaida`)?.value || null) : null,        // 🆕
            responsavelNome: safeGet(`${I}ResponsavelNome`)?.value || '',
            responsavelCPF: responsavelCPF,
            responsavelTelefone: safeGet(`${I}ResponsavelTelefone`)?.value || '',
            motivo: est.motivoSelecionado,
            motivoOutros: safeGet(`${I}MotivoOutros`)?.value || '',
            horarioAusencia: safeGet(`${I}HorarioAusencia`)?.value || '',
            horarioRetorno: safeGet(`${I}HorarioRetorno`)?.value || '',
            observacoes: safeGet(`${I}Observacoes`)?.value || '',
            assinaturaBase64: assinaturaBase64,
            precisaAssinatura: precisaAssinatura,
            sessaoAssinaturaId: sessaoAssinaturaId
        };
        
        const r = await fetch('/api/gestao-geral/autorizacao/registrar', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
            body: JSON.stringify(body)
        });
        const d = await r.json();
        
        if (r.status === 409 || (d.error && d.error.includes('Já existe'))) {
            let msg = '⚠️ Registro duplicado detectado!\n\n';
            msg += d.error || 'Já existe um registro com os mesmos dados.';
            if (d.duplicado) {
                msg += `\n\n📌 Registrado por: ${d.duplicado.registradoPor || 'N/D'}`;
                msg += `\n📅 Data: ${d.duplicado.data ? new Date(d.duplicado.data).toLocaleDateString('pt-BR') : 'N/D'}`;
                msg += `\n👤 CPF: ${d.duplicado.responsavelCPF || 'N/D'}`;
            }
            notificar(msg, 'warning', 7000);
            if (btn) btn.disabled = false;
            return;
        }
        
        if (!d.success) {
            notificar('❌ ' + (d.error || 'Erro'), 'error');
            return;
        }
        
        const sessaoId = estadoSessaoAssinatura[modulo]?.sessaoId;
        if (sessaoId) {
            fetch(`/api/gestao-geral/sessoes-assinatura/${sessaoId}`, {
                method: 'DELETE',
                headers: { 'Authorization': `Bearer ${token}` }
            }).catch(e => console.warn(e));
        }
        pararMonitoramentoSessao(modulo);
        fecharModalAssinatura(modulo);
        limparEstadoSessaoAssinatura(modulo);
        
        let justificativaCriada = false;
        
        if (modulo === 'autorizacao') {
            const motivoJustificativa = MOTIVOS_AUTORIZACAO_GERAM_JUSTIFICATIVA[est.motivoSelecionado];
            if (motivoJustificativa) {
                justificativaCriada = await criarJustificativaAutomatica({
                    alunoId: est.currentAluno.id,
                    data,
                    periodoFaltaInicio: data,
                    periodoFaltaFim: data,
                    motivo: motivoJustificativa,
                    motivoOutros: safeGet(`${I}MotivoOutros`)?.value || '',
                    responsavelNome: safeGet(`${I}ResponsavelNome`)?.value || '',
                    responsavelCPF: responsavelCPF,
                    responsavelTelefone: safeGet(`${I}ResponsavelTelefone`)?.value || '',
                    observacoes: `Gerada automaticamente a partir de ${cfg.nomeAmigavel}: ${d.autorizacao.motivoLabel || ''} | ${safeGet(`${I}Observacoes`)?.value || ''}`.trim(),
                    origemTipo: 'autorizacao',
                    origemId: d.autorizacao.id,
                    assinaturaBase64: assinaturaBase64
                });
            }
        }
        
        if (modulo === 'segundaChamada') {
            const motivoJustificativa = MOTIVOS_SEGUNDA_CHAMADA_PARA_JUSTIFICATIVA[est.motivoSelecionado] || 'outros';
            justificativaCriada = await criarJustificativaAutomatica({
                alunoId: est.currentAluno.id,
                data,
                periodoFaltaInicio,
                periodoFaltaFim,
                motivo: motivoJustificativa,
                motivoOutros: safeGet(`${I}MotivoOutros`)?.value || '',
                responsavelNome: safeGet(`${I}ResponsavelNome`)?.value || '',
                responsavelCPF: responsavelCPF,
                responsavelTelefone: safeGet(`${I}ResponsavelTelefone`)?.value || '',
                observacoes: `Gerada automaticamente a partir de 2ª Chamada | ${safeGet(`${I}Observacoes`)?.value || ''}`.trim(),
                origemTipo: 'segunda_chamada',
                origemId: d.autorizacao.id,
                assinaturaBase64: assinaturaBase64
            });
        }
        
        let msg = `✅ ${d.message}`;
        if (justificativaCriada) msg += ' — Justificativa criada automaticamente!';
        notificar(msg, 'success');
        
        const imprimir = await confirm('Deseja IMPRIMIR agora?');
        if (imprimir) imprimirModulo(modulo, d.autorizacao.id);
        
        limparTelaModulo(modulo);
        carregarListaModulo(modulo, 1);
        
        if (justificativaCriada) carregarListaModulo('justificativa', 1);
        
        if (est.modoAtual === 'automatico') reiniciarScannerModulo(modulo);
    } catch (e) {
        console.error(e);
        notificar('Erro ao registrar', 'error');
    } finally { 
        if (btn) btn.disabled = false; 
    }
}

async function criarJustificativaAutomatica(params) {
    try {
        const {
            alunoId, data, motivo, motivoOutros = '',
            responsavelNome = '', responsavelCPF = '', responsavelTelefone = '',
            observacoes = '', origemTipo, origemId, assinaturaBase64 = '',
            periodoFaltaInicio = '', periodoFaltaFim = ''
        } = params;
        
        const body = {
            tipo: 'justificativa',
            alunoId,
            data,
            periodoFaltaInicio: periodoFaltaInicio || data,
            periodoFaltaFim: periodoFaltaFim || periodoFaltaInicio || data,
            motivo,
            motivoOutros,
            responsavelNome,
            responsavelCPF,
            responsavelTelefone,
            observacoes,
            assinaturaBase64,
            origemTipo,
            origemId
        };
        
        const r = await fetch('/api/gestao-geral/autorizacao/registrar', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
            body: JSON.stringify(body)
        });
        const d = await r.json();
        
        if (d.success) {
            console.log(`✅ Justificativa automática criada: ${d.autorizacao.id}`);
            return true;
        } else {
            console.warn(`⚠️ Erro ao criar justificativa automática: ${d.error}`);
            return false;
        }
    } catch (e) {
        console.error('Erro na integração automática:', e);
        return false;
    }
}

function limparTelaModulo(modulo) {
    const P = getPrefixo(modulo);
    const infoEl = safeGet(`alunoInfo${P}`);
    const formEl = safeGet(`form${P}`);
    if (infoEl) infoEl.style.display = 'none';
    if (formEl) formEl.style.display = 'none';
    estados[modulo].currentAluno = null;
    estados[modulo].motivoSelecionado = null;
    limparAssinatura(modulo);
    
    const sessaoId = estadoSessaoAssinatura[modulo]?.sessaoId;
    if (sessaoId) {
        fetch(`/api/gestao-geral/sessoes-assinatura/${sessaoId}`, {
            method: 'DELETE',
            headers: { 'Authorization': `Bearer ${token}` }
        }).catch(e => console.warn(e));
    }
    pararMonitoramentoSessao(modulo);
    fecharModalAssinatura(modulo);
    limparEstadoSessaoAssinatura(modulo);
    
    const checkAssinatura = safeGet(`${modulo}NecessitaAssinatura`);
    if (checkAssinatura) checkAssinatura.checked = false;
    const blocoInfo = safeGet(`${modulo}BlocoAssinaturaInfo`);
    if (blocoInfo) { blocoInfo.style.display = 'none'; blocoInfo.innerHTML = ''; }
}

window.selecionarTipoProvaPerdida = selecionarTipoProvaPerdida;

window.selecionarPeriodoProva = selecionarPeriodoProva;