// frontend/js/assistente-social/registro.js (extraído de assistente-social.js)

// ============================================
// FORMULÁRIO
// ============================================
function mostrarFormRegistro() {
    safeGet('formRegistro').style.display = 'block';
    const tipoInput = safeGet('tipoTarefaSelecionado');
    if (tipoInput) tipoInput.value = '';
    tipoTarefaSelecionado = null;

    // 🆕 Se estiver restaurando rascunho, NÃO limpa os campos
    if (__rascunhoRestaurando) {
        return;
    }

    __tiposSelecionados = [];
    document.querySelectorAll('.tipo-card').forEach(c => c.classList.remove('selected'));
    safeGet('descricao').value = '';
    safeGet('observacoes').value = '';
    safeGet('gravidade').value = 'media';
    safeGet('prioridade').value = 'normal';
    safeSetHTML('camposEspecificos', '');
    limparAssinatura();
    
    limparEstadoSessaoAssinatura('assistenteSocial');
    limparParticipantesCompleto();
    const checkAssinatura = safeGet('assistenteSocialNecessitaAssinatura');
    if (checkAssinatura) checkAssinatura.checked = false;
    const blocoInfo = safeGet('assistenteSocialBlocoAssinaturaInfo');
    if (blocoInfo) { blocoInfo.style.display = 'none'; blocoInfo.innerHTML = ''; }
}

function selecionarTipo(tipo) {
    if (!tipo) return;
    
    const idx = __tiposSelecionados.indexOf(tipo);
    if (idx >= 0) {
        __tiposSelecionados.splice(idx, 1);
    } else {
        __tiposSelecionados.push(tipo);
    }
    
    document.querySelectorAll('.tipo-card').forEach(c => {
        const t = c.getAttribute('data-tipo');
        if (__tiposSelecionados.includes(t)) c.classList.add('selected');
        else c.classList.remove('selected');
    });
    
    tipoTarefaSelecionado = __tiposSelecionados[0] || null;
    const hidden = safeGet('tipoTarefaSelecionado');
    if (hidden) hidden.value = __tiposSelecionados.join(',');
    
    renderizarCamposEspecificosMultiplos();
}

function renderizarCamposEspecificosMultiplos() {
    const container = safeGet('camposEspecificos');
    if (!container) return;
    
    if (__tiposSelecionados.length === 0) {
        container.innerHTML = '';
        return;
    }
    
    const blocos = __tiposSelecionados.map(tipo => {
        const label = TIPO_LABELS[tipo] || tipo;
        let htmlTipo = '';
        
        switch (tipo) {
            case 'evasao_escolar':
                htmlTipo = `<div class="row">
                    <div class="col-md-6 mb-3"><label class="form-label">Motivo da Evasão</label><input type="text" id="detalheMotivoEvasao_${tipo}" class="form-control" data-detalhe-key="motivoEvasao" placeholder="Ex: Desmotivação, trabalho"></div>
                    <div class="col-md-6 mb-3"><label class="form-label">Frequência de Faltas</label><input type="text" id="detalheFrequenciaFaltas_${tipo}" class="form-control" data-detalhe-key="frequenciaFaltas" placeholder="Ex: 3x por semana"></div>
                </div>`;
                break;
            case 'desinteresse_aprendizado':
                htmlTipo = `<div class="mb-3"><label class="form-label">Disciplinas Afetadas (separadas por vírgula)</label><input type="text" id="detalheDisciplinasAfetadas_${tipo}" class="form-control" data-detalhe-key="disciplinasAfetadas"></div>
                    <div class="mb-3"><label class="form-label">Estratégias de Motivação</label><textarea id="detalheEstrategiasMotivacao_${tipo}" class="form-control" rows="2" data-detalhe-key="estrategiasMotivacao"></textarea></div>`;
                break;
            case 'problemas_disciplina':
                htmlTipo = `<div class="mb-3"><label class="form-label">Tipo de Indisciplina</label><input type="text" id="detalheTipoIndisciplina_${tipo}" class="form-control" data-detalhe-key="tipoIndisciplina"></div>
                    <div class="mb-3"><label class="form-label">Professores Envolvidos (separados por vírgula)</label><input type="text" id="detalheProfessoresEnvolvidos_${tipo}" class="form-control" data-detalhe-key="professoresEnvolvidos"></div>`;
                break;
            case 'insubordinacao_limites':
                htmlTipo = `<div class="mb-3"><label class="form-label">Contexto da Insubordinação</label><textarea id="detalheContextoInsubordinacao_${tipo}" class="form-control" rows="2" data-detalhe-key="contextoInsubordinacao"></textarea></div>`;
                break;
            case 'vulnerabilidade_drogas':
                htmlTipo = `<div class="row">
                    <div class="col-md-6 mb-3"><label class="form-label">Tipo de Substância</label><input type="text" id="detalheTipoSubstancia_${tipo}" class="form-control" data-detalhe-key="tipoSubstancia"></div>
                    <div class="col-md-6 mb-3"><label class="form-label">Encaminhamento p/ Tratamento</label><input type="text" id="detalheEncaminhamentoTratamento_${tipo}" class="form-control" data-detalhe-key="encaminhamentoTratamento"></div>
                </div>`;
                break;
            case 'atitudes_agressivas':
                htmlTipo = `<div class="row">
                    <div class="col-md-6 mb-3"><label class="form-label">Tipo de Agressão</label><input type="text" id="detalheTipoAgressao_${tipo}" class="form-control" data-detalhe-key="tipoAgressao"></div>
                    <div class="col-md-6 mb-3"><label class="form-label">Vítimas</label><input type="text" id="detalheVitimas_${tipo}" class="form-control" data-detalhe-key="vitimas"></div>
                </div>`;
                break;
            case 'baixo_rendimento':
                htmlTipo = `<div class="mb-3"><label class="form-label">Notas Recentes</label><input type="text" id="detalheNotasRecentes_${tipo}" class="form-control" data-detalhe-key="notasRecentes"></div>
                    <div class="mb-3"><label class="form-label">Disciplinas Críticas (separadas por vírgula)</label><input type="text" id="detalheDisciplinasCriticas_${tipo}" class="form-control" data-detalhe-key="disciplinasCriticas"></div>`;
                break;
            case 'encaminhamento':
                htmlTipo = `<div class="mb-3"><label class="form-label">Órgão Encaminhado</label><input type="text" id="detalheOrgaoEncaminhado_${tipo}" class="form-control" data-detalhe-key="orgaoEncaminhado" placeholder="Ex: CRAS, CREAS, Conselho Tutelar"></div>
                    <div class="mb-3"><label class="form-label">Motivo do Encaminhamento</label><textarea id="detalheMotivoEncaminhamento_${tipo}" class="form-control" rows="2" data-detalhe-key="motivoEncaminhamento"></textarea></div>`;
                break;
            case 'intervencao':
                htmlTipo = `<div class="mb-3"><label class="form-label">Tipo de Intervenção</label><input type="text" id="detalheTipoIntervencao_${tipo}" class="form-control" data-detalhe-key="tipoIntervencao"></div>
                    <div class="mb-3"><label class="form-label">Participantes (separados por vírgula)</label><input type="text" id="detalheParticipantesIntervencao_${tipo}" class="form-control" data-detalhe-key="participantesIntervencao"></div>`;
                break;
            case 'atendimento':
                htmlTipo = `<div class="row">
                    <div class="col-md-6 mb-3"><label class="form-label">Tipo de Atendimento</label><input type="text" id="detalheTipoAtendimento_${tipo}" class="form-control" data-detalhe-key="tipoAtendimento"></div>
                    <div class="col-md-6 mb-3"><label class="form-label">Duração (min)</label><input type="number" id="detalheDuracaoAtendimento_${tipo}" class="form-control" min="1" data-detalhe-key="duracaoAtendimento"></div>
                </div>`;
                break;
            case 'outros':
                htmlTipo = `<div class="mb-3"><label class="form-label">Especifique <span class="text-danger">*</span></label><input type="text" id="detalheTipoTarefaOutros_${tipo}" class="form-control" data-detalhe-key="tipoTarefaOutros"></div>`;
                break;
            default:
                htmlTipo = '';
        }
        
        if (!htmlTipo) return '';
        
        return `
            <div class="bloco-tipo-especifico" data-tipo-bloco="${tipo}">
                <div class="bloco-tipo-header">
                    <i class="fas fa-tag"></i> ${escapeHTML(label)}
                </div>
                <div class="bloco-tipo-body">
                    ${htmlTipo}
                </div>
            </div>
        `;
    }).filter(Boolean);
    
    const htmlExtras = `
        <div class="mt-3">
            <div class="mb-3">
                <label class="form-label">Contexto Familiar</label>
                <textarea id="detalheContextoFamiliar" class="form-control" rows="2" data-detalhe-key="contextoFamiliar" placeholder="Informações sobre o contexto familiar..."></textarea>
            </div>
            <div class="mb-3">
                <label class="form-label">Histórico Anterior</label>
                <textarea id="detalheHistoricoAnterior" class="form-control" rows="2" data-detalhe-key="historicoAnterior" placeholder="Histórico de situações anteriores..."></textarea>
            </div>
            <div class="mb-3">
                <label class="form-label">Providências Tomadas</label>
                <textarea id="detalheProvidencias" class="form-control" rows="2" data-detalhe-key="providenciasTomadas" placeholder="O que já foi feito..."></textarea>
            </div>
            <div class="mb-3">
                <label class="form-label">Próximos Passos</label>
                <textarea id="detalheProximosPassos" class="form-control" rows="2" data-detalhe-key="proximosPassos" placeholder="O que será feito..."></textarea>
            </div>
        </div>
    `;
    
    container.innerHTML = blocos.join('') + htmlExtras;
}

function renderizarCamposEspecificos(tipo) {
    renderizarCamposEspecificosMultiplos();
}

function coletarDetalhes() {
    const detalhes = {};
    
    document.querySelectorAll('[data-detalhe-key]').forEach(el => {
        const key = el.getAttribute('data-detalhe-key');
        const val = el.value;
        
        if (!val) return;
        
        const chavesArray = [
            'profissionaisEnvolvidos', 'participantesAtendimento', 'disciplinasAfetadas',
            'professoresEnvolvidos', 'disciplinasCriticas', 'participantesIntervencao'
        ];
        
        if (key === 'duracaoAtendimento' || key === 'duracaoSessao') {
            const n = parseInt(val);
            if (!isNaN(n) && n > 0) detalhes[key] = n;
        } else if (chavesArray.includes(key)) {
            detalhes[key] = val.split(',').map(t => t.trim()).filter(t => t.length > 0);
        } else {
            detalhes[key] = val.trim();
        }
    });
    
    return detalhes;
}

// ============================================
// REGISTRAR OCORRÊNCIA
// ============================================
async function registrarOcorrencia() {
    if (await aplicarBloqueioAnoRegistro()) return; // ano letivo somente consulta
    if (__tiposSelecionados.length === 0) { 
        mostrarToastConcluido('Selecione pelo menos um tipo de tarefa', 'error'); 
        return; 
    }
    const descricao = (safeGet('descricao')?.value || '').trim();
    if (!descricao) { 
        mostrarToastConcluido('Descreva o ocorrido', 'error'); 
        return; 
    }
    if (!currentAluno || !currentAluno.id) { 
        mostrarToastConcluido('Nenhum aluno selecionado', 'error'); 
        return; 
    }
    
    const precisaAssinatura = safeGet('assistenteSocialNecessitaAssinatura')?.checked || false;
    const assinaturaQRCapturada = estadoSessaoAssinatura.assistenteSocial?.assinaturaCapturada || '';
    const assinaturaCanvas = obterAssinaturaBase64();
    const assinaturaFinal = assinaturaQRCapturada; // responsável (QR Code)
    
    if (precisaAssinatura && !assinaturaQRCapturada) {
        mostrarToastConcluido('⚠️ Aguardando assinatura! O responsável ainda não assinou o QR Code.', 'error', 5000);
        reabrirModalAssinatura('assistenteSocial');
        return;
    }
    
    const pendentes = __participantesAtendimento.filter(x => x.precisaAssinatura && !x.assinaturaCapturada);
    if (pendentes.length) {
        mostrarToastConcluido('⚠️ Aguardando assinatura de: ' + pendentes.map(x => x.usuarioNome).join(', '), 'error', 5000);
        reabrirModalAssinaturaParticipante(pendentes[0].id);
        return;
    }

    const btn = document.querySelector('#formRegistro .btn-primary-custom');
    if (btn) btn.disabled = true;
    
    try {
        const response = await fetch('/api/assistente-social/registrar', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
            body: JSON.stringify({
                alunoId: currentAluno.id,
                tiposTarefa: __tiposSelecionados,
                tipoTarefa: __tiposSelecionados[0],
                descricao,
                observacoes: safeGet('observacoes')?.value || '',
                gravidade: safeGet('gravidade')?.value || 'media',
                prioridade: safeGet('prioridade')?.value || 'normal',
                detalhes: coletarDetalhes(),
                assinaturaBase64: assinaturaFinal,
                assinaturaAlunoBase64: assinaturaCanvas,
                participantes: participantesParaEnvio(),
                precisaAssinatura: precisaAssinatura
            })
        });
        const data = await response.json();
        
        if (data.success) {
            // 🆕 Rascunho consumido com sucesso → apaga
            limparRascunho();

            const sessaoId = estadoSessaoAssinatura.assistenteSocial?.sessaoId;
            if (sessaoId) {
                fetch(`/api/sessoes-assinatura/${sessaoId}`, {
                    method: 'DELETE',
                    headers: { 'Authorization': `Bearer ${token}` }
                }).catch(e => {});
            }
            pararMonitoramentoSessao('assistenteSocial');
            fecharModalAssinatura('assistenteSocial');
            limparEstadoSessaoAssinatura('assistenteSocial');
            
            mostrarToastConcluido(`✅ ${data.message}`, 'success');
            finalizarAposSucesso();
        } else {
            mostrarToastConcluido('❌ ' + (data.error || 'Erro ao registrar'), 'error');
        }
    } catch (error) { 
        mostrarToastConcluido('Erro: ' + error.message, 'error'); 
    }
    finally { 
        if (btn) btn.disabled = false; 
    }
}

function finalizarAposSucesso() {
    limparTela();
    if (modoAtual === 'automatico') reiniciarScannerAutomatico(); 
    else carregarAlunosPorTurma();
    carregarAtendimentosAtivos();
    carregarDashboard();
    carregarLembretes();
}

function limparTela() {
    safeGet('alunoInfo').style.display = 'none';
    safeGet('formRegistro').style.display = 'none';
    currentAluno = null;
    currentAtendimento = null;
    
    __tiposSelecionados = [];
    tipoTarefaSelecionado = null;
    const tipoInput = safeGet('tipoTarefaSelecionado');
    if (tipoInput) tipoInput.value = '';
    document.querySelectorAll('.tipo-card').forEach(c => c.classList.remove('selected'));
    
    limparAssinatura();
    limparParticipantesCompleto();
    
    const sessaoId = estadoSessaoAssinatura.assistenteSocial?.sessaoId;
    if (sessaoId) {
        fetch(`/api/sessoes-assinatura/${sessaoId}`, {
            method: 'DELETE',
            headers: { 'Authorization': `Bearer ${token}` }
        }).catch(e => {});
    }
    pararMonitoramentoSessao('assistenteSocial');
    fecharModalAssinatura('assistenteSocial');
    limparEstadoSessaoAssinatura('assistenteSocial');
    
    const checkAssinatura = safeGet('assistenteSocialNecessitaAssinatura');
    if (checkAssinatura) checkAssinatura.checked = false;
    const blocoInfo = safeGet('assistenteSocialBlocoAssinaturaInfo');
    if (blocoInfo) { blocoInfo.style.display = 'none'; blocoInfo.innerHTML = ''; }

    // esvazia o formulário: senão o salvamento ao sair/atualizar a página recria o rascunho
    safeGet('descricao').value = '';
    safeGet('observacoes').value = '';
    safeGet('gravidade').value = 'media';
    safeGet('prioridade').value = 'normal';
    safeGet('camposEspecificos').innerHTML = '';

    // 🆕 Cancela o rascunho ao sair do formulário
    limparRascunho();
}