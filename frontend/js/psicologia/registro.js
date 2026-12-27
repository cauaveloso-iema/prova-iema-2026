// frontend/js/psicologia/registro.js
// Funções globais extraídas de psicologia.js (continuam acessíveis pelo onclick do HTML).

function mostrarFormRegistro() {
    safeGet('formRegistro').style.display = 'block';

    // 🆕 Se estiver restaurando rascunho, NÃO limpa os campos
    if (__rascunhoRestaurando) {
        return;
    }

    __tiposSelecionados = [];
    tipoTarefaSelecionado = null;
    const tipoInput = safeGet('tipoTarefaSelecionado');
    if (tipoInput) tipoInput.value = '';
    document.querySelectorAll('.tipo-card').forEach(c => c.classList.remove('selected'));
    safeGet('descricao').value = '';
    safeGet('observacoes').value = '';
    safeGet('gravidade').value = 'media';
    safeGet('prioridade').value = 'normal';
    safeSetHTML('camposEspecificos', '');
    
    window.assinaturaAlunoPsi?.limpar(); // não leva a assinatura de um aluno para o próximo

    const check = safeGet('psicologiaNecessitaAssinatura');
    if (check) check.checked = false;
    
    const sessaoId = estadoSessaoAssinatura.psicologia.sessaoId;
    if (sessaoId) { fetch(`/api/sessoes-assinatura/${sessaoId}`, { method: 'DELETE', headers: { 'Authorization': `Bearer ${token}` } }).catch(e => {}); }
    pararPollingAssinatura();
    estadoSessaoAssinatura.psicologia.sessaoId = null;
    estadoSessaoAssinatura.psicologia.assinaturaCapturada = null;
    estadoSessaoAssinatura.psicologia.qrCodeDataUrl = null;
    
    const bloco = safeGet('psicologiaBlocoAssinaturaInfo');
    if (bloco) { bloco.style.display = 'none'; bloco.innerHTML = ''; }
    
    const modalEl = safeGet('modalAssinaturaQR');
    if (modalEl) { const modal = bootstrap.Modal.getInstance(modalEl); if (modal) modal.hide(); setTimeout(() => modalEl.remove(), 300); }

    limparParticipantesCompleto();
}

function selecionarTipo(tipo) {
    if (!tipo) return;
    const idx = __tiposSelecionados.indexOf(tipo);
    if (idx >= 0) __tiposSelecionados.splice(idx, 1); else __tiposSelecionados.push(tipo);
    document.querySelectorAll('.tipo-card').forEach(c => {
        const t = c.getAttribute('data-tipo');
        if (__tiposSelecionados.includes(t)) c.classList.add('selected'); else c.classList.remove('selected');
    });
    tipoTarefaSelecionado = __tiposSelecionados[0] || null;
    const hidden = safeGet('tipoTarefaSelecionado');
    if (hidden) hidden.value = __tiposSelecionados.join(',');
    renderizarCamposEspecificosMultiplos();
}

function renderizarCamposEspecificosMultiplos() {
    const container = safeGet('camposEspecificos');
    if (!container) return;
    if (__tiposSelecionados.length === 0) { container.innerHTML = ''; return; }
    const blocos = __tiposSelecionados.map(tipo => {
        const label = TIPO_LABELS[tipo] || tipo;
        let htmlTipo = '';
        switch (tipo) {
            case 'escuta_acolhimento': htmlTipo = `<div class="row"><div class="col-md-6 mb-3"><label class="form-label">Tipo de Escuta</label><select id="detalheTipoEscuta_${tipo}" class="form-select" data-detalhe-key="tipoEscuta"><option value="">Selecione...</option><option value="Individual">Individual</option><option value="Em Grupo">Em Grupo</option><option value="Com Responsável">Com Responsável</option><option value="Com Professor">Com Professor</option></select></div><div class="col-md-6 mb-3"><label class="form-label">Duração (minutos)</label><input type="number" id="detalheDuracaoEscuta_${tipo}" class="form-control" min="1" data-detalhe-key="duracaoEscuta"></div></div>`; break;
            case 'manejo_crises_emocionais': htmlTipo = `<div class="mb-3"><label class="form-label">Tipo de Crise</label><select id="detalheTipoCrise_${tipo}" class="form-select" data-detalhe-key="tipoCrise"><option value="">Selecione...</option><option value="Ansiedade">Ansiedade</option><option value="Pânico">Pânico</option><option value="Depressão">Depressão</option><option value="Agressividade">Agressividade</option><option value="Automutilação">Automutilação</option><option value="Ideação Suicida">Ideação Suicida</option><option value="Outro">Outro</option></select></div><div class="mb-3"><label class="form-label">Ações Tomadas</label><textarea id="detalheAcoesTomadas_${tipo}" class="form-control" rows="2" data-detalhe-key="acoesTomadas" placeholder="O que foi feito durante o manejo..."></textarea></div><div class="mb-3"><label class="form-label">Encaminhamento Emergencial</label><input type="text" id="detalheEncaminhamentoEmergencial_${tipo}" class="form-control" data-detalhe-key="encaminhamentoEmergencial" placeholder="Ex: SAMU, Bombeiros, Família"></div>`; break;
            case 'atividades_grupos': htmlTipo = `<div class="row"><div class="col-md-6 mb-3"><label class="form-label">Nome da Atividade</label><input type="text" id="detalheNomeAtividade_${tipo}" class="form-control" data-detalhe-key="nomeAtividade" placeholder="Ex: Roda de Conversa"></div><div class="col-md-6 mb-3"><label class="form-label">Local</label><input type="text" id="detalheLocalAtividade_${tipo}" class="form-control" data-detalhe-key="localAtividade" placeholder="Ex: Sala 3, Pátio"></div></div><div class="row"><div class="col-md-6 mb-3"><label class="form-label">Participantes (separados por vírgula)</label><input type="text" id="detalheParticipantesAtividade_${tipo}" class="form-control" data-detalhe-key="participantesAtividade" placeholder="Ex: João, Maria, Pedro"></div><div class="col-md-6 mb-3"><label class="form-label">Duração (minutos)</label><input type="number" id="detalheDuracaoAtividade_${tipo}" class="form-control" min="1" data-detalhe-key="duracaoAtividade"></div></div>`; break;
            case 'acoes_atividades_saude': htmlTipo = `<div class="row"><div class="col-md-6 mb-3"><label class="form-label">Tema da Ação</label><input type="text" id="detalheTemaAcao_${tipo}" class="form-control" data-detalhe-key="temaAcao" placeholder="Ex: Saúde Mental"></div><div class="col-md-6 mb-3"><label class="form-label">Local</label><input type="text" id="detalheLocalAcao_${tipo}" class="form-control" data-detalhe-key="localAcao" placeholder="Ex: Pátio, Auditório"></div></div><div class="mb-3"><label class="form-label">Público Alvo</label><input type="text" id="detalhePublicoAlvo_${tipo}" class="form-control" data-detalhe-key="publicoAlvo" placeholder="Ex: Todos os alunos"></div>`; break;
            case 'acoes_socioemocionais_culturais': htmlTipo = `<div class="row"><div class="col-md-6 mb-3"><label class="form-label">Tema Socioemocional</label><input type="text" id="detalheTemaSocioemocional_${tipo}" class="form-control" data-detalhe-key="temaSocioemocional" placeholder="Ex: Empatia"></div><div class="col-md-6 mb-3"><label class="form-label">Tipo de Atividade Cultural</label><input type="text" id="detalheTipoAtividadeCultural_${tipo}" class="form-control" data-detalhe-key="tipoAtividadeCultural" placeholder="Ex: Teatro, Música"></div></div><div class="mb-3"><label class="form-label">Parcerias</label><input type="text" id="detalheParceria_${tipo}" class="form-control" data-detalhe-key="parceria" placeholder="Ex: Secretaria de Cultura"></div>`; break;
            case 'outros': htmlTipo = `<div class="mb-3"><label class="form-label">Especifique o Tipo de Tarefa <span class="text-danger">*</span></label><input type="text" id="detalheTipoTarefaOutros_${tipo}" class="form-control" data-detalhe-key="tipoTarefaOutros" placeholder="Descreva o tipo..."></div>`; break;
            default: htmlTipo = '';
        }
        if (!htmlTipo) return '';
        return `<div class="bloco-tipo-especifico" data-tipo-bloco="${tipo}"><div class="bloco-tipo-header"><i class="fas fa-tag"></i> ${escapeHTML(label)}</div><div class="bloco-tipo-body">${htmlTipo}</div></div>`;
    }).filter(Boolean);
    const htmlExtras = `<div class="mt-3"><div class="mb-3"><label class="form-label">Contexto Familiar</label><textarea id="detalheContextoFamiliar" class="form-control" rows="2" data-detalhe-key="contextoFamiliar" placeholder="Informações sobre o contexto familiar..."></textarea></div><div class="mb-3"><label class="form-label">Histórico Anterior</label><textarea id="detalheHistoricoAnterior" class="form-control" rows="2" data-detalhe-key="historicoAnterior" placeholder="Histórico de situações anteriores..."></textarea></div><div class="mb-3"><label class="form-label">Providências Tomadas</label><textarea id="detalheProvidencias" class="form-control" rows="2" data-detalhe-key="providenciasTomadas" placeholder="O que já foi feito..."></textarea></div><div class="mb-3"><label class="form-label">Próximos Passos</label><textarea id="detalheProximosPassos" class="form-control" rows="2" data-detalhe-key="proximosPassos" placeholder="O que será feito..."></textarea></div></div>`;
    container.innerHTML = blocos.join('') + htmlExtras;
}

function renderizarCamposEspecificos(tipo) { renderizarCamposEspecificosMultiplos(); }

function coletarDetalhes() {
    const detalhes = {};
    document.querySelectorAll('[data-detalhe-key]').forEach(el => {
        const key = el.getAttribute('data-detalhe-key');
        const val = el.value;
        if (!val) return;
        if (key === 'duracaoEscuta' || key === 'duracaoAtividade') { const n = parseInt(val); if (!isNaN(n) && n > 0) detalhes[key] = n; }
        else if (key === 'participantesAtividade' || key === 'profissionaisEnvolvidos') detalhes[key] = val.split(',').map(t => t.trim()).filter(t => t.length > 0);
        else detalhes[key] = val.trim();
    });
    return detalhes;
}

async function registrarOcorrencia() {
    if (await aplicarBloqueioAnoRegistro()) return; // ano letivo somente consulta (vale também para o coletivo)
    if (safeGet('psicologiaAtendimentoColetivo')?.checked) return registrarOcorrenciaColetivo();
    if (__tiposSelecionados.length === 0) { mostrarToastConcluido('Selecione pelo menos um tipo de tarefa', 'error'); return; }
    const descricao = (safeGet('descricao')?.value || '').trim();
    if (!descricao) { mostrarToastConcluido('Descreva o ocorrido', 'error'); return; }
    if (!currentAluno || !currentAluno.id) { mostrarToastConcluido('Nenhum aluno selecionado', 'error'); return; }
    const precisaAssinatura = !!safeGet('psicologiaNecessitaAssinatura')?.checked;
    const assinaturaBase64 = estadoSessaoAssinatura.psicologia?.assinaturaCapturada || '';
    if (precisaAssinatura && !assinaturaBase64) { mostrarToastConcluido('⚠️ Aguardando assinatura!', 'warning', 5000); reabrirModalAssinaturaQR(); return; }
    const pendente = __participantesAtendimento.find(p => p.precisaAssinatura && !p.assinaturaCapturada);
    if (pendente) { mostrarToastConcluido(`⚠️ Aguardando assinatura de ${pendente.usuarioNome}`, 'warning', 5000); reabrirModalAssinaturaParticipante(pendente.id); return; }
    if (window.assinaturaAlunoPsi?.falta()) { mostrarToastConcluido('⚠️ Falta a assinatura do aluno', 'warning'); window.assinaturaAlunoPsi.abrir(); return; }
    const btn = document.querySelector('#formRegistro .btn-primary-custom');
    if (btn) btn.disabled = true;
    try {
        const response = await fetch('/api/psicologia/registrar', { method: 'POST', headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` }, body: JSON.stringify({ assinaturaAlunoBase64: window.assinaturaAlunoPsi?.obter() || '', participantes: participantesParaEnvio(), alunoId: currentAluno.id, tiposTarefa: __tiposSelecionados, tipoTarefa: __tiposSelecionados[0], descricao, observacoes: safeGet('observacoes')?.value || '', gravidade: safeGet('gravidade')?.value || 'media', prioridade: safeGet('prioridade')?.value || 'normal', detalhes: coletarDetalhes(), precisaAssinatura: precisaAssinatura }) });
        const data = await response.json();
        if (data.success) {
            // 🆕 Rascunho consumido com sucesso → apaga
            limparRascunho();
            encerrarSessoesParticipantes();

            if (assinaturaBase64 && data.atendimento?.id) {
                try { await fetch('/api/psicologia/aplicar-assinatura', { method: 'POST', headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` }, body: JSON.stringify({ atendimentoId: data.atendimento.id, sessaoId: estadoSessaoAssinatura.psicologia.sessaoId }) }); } catch (e) {}
            }
            const sessaoId = estadoSessaoAssinatura.psicologia.sessaoId;
            if (sessaoId) fetch(`/api/sessoes-assinatura/${sessaoId}`, { method: 'DELETE', headers: { 'Authorization': `Bearer ${token}` } }).catch(e => {});
            pararPollingAssinatura(); fecharModalAssinaturaQR();
            estadoSessaoAssinatura.psicologia.sessaoId = null; estadoSessaoAssinatura.psicologia.assinaturaCapturada = null; estadoSessaoAssinatura.psicologia.qrCodeDataUrl = null;
            const bloco = safeGet('psicologiaBlocoAssinaturaInfo'); if (bloco) bloco.style.display = 'none';
            mostrarToastConcluido(`✅ ${data.message}`, 'success');
            finalizarAposSucesso();
        } else mostrarToastConcluido('❌ ' + (data.error || 'Erro ao registrar'), 'error');
    } catch (error) { mostrarToastConcluido('Erro ao registrar', 'error'); }
    finally { if (btn) btn.disabled = false; }
}

function finalizarAposSucesso() {
    limparTela();
    if (modoAtual === 'automatico') reiniciarScannerAutomatico(); else carregarAlunosPorTurma();
    carregarAtendimentosAtivos(); carregarDashboard(); carregarLembretes();
}

function limparTela() {
    const coletivo = safeGet('psicologiaAtendimentoColetivo');
    if (coletivo?.checked) { coletivo.checked = false; toggleAtendimentoColetivo(); }
    limparParticipantesCompleto();
    window.assinaturaAlunoPsi?.limpar();
    safeGet('alunoInfo').style.display = 'none';
    safeGet('formRegistro').style.display = 'none';
    currentAluno = null; currentAtendimento = null;
    __tiposSelecionados = []; tipoTarefaSelecionado = null;
    const tipoInput = safeGet('tipoTarefaSelecionado'); if (tipoInput) tipoInput.value = '';
    document.querySelectorAll('.tipo-card').forEach(c => c.classList.remove('selected'));
    const sessaoId = estadoSessaoAssinatura.psicologia.sessaoId;
    if (sessaoId) fetch(`/api/sessoes-assinatura/${sessaoId}`, { method: 'DELETE', headers: { 'Authorization': `Bearer ${token}` } }).catch(e => {});
    pararPollingAssinatura();
    estadoSessaoAssinatura.psicologia.sessaoId = null; estadoSessaoAssinatura.psicologia.assinaturaCapturada = null; estadoSessaoAssinatura.psicologia.qrCodeDataUrl = null;
    const check = safeGet('psicologiaNecessitaAssinatura'); if (check) check.checked = false;
    const bloco = safeGet('psicologiaBlocoAssinaturaInfo'); if (bloco) { bloco.style.display = 'none'; bloco.innerHTML = ''; }

    // esvazia o formulário: senão o salvamento ao sair da página recria o rascunho
    safeGet('descricao').value = '';
    safeGet('observacoes').value = '';
    safeGet('gravidade').value = 'media';
    safeGet('prioridade').value = 'normal';
    safeSetHTML('camposEspecificos', '');

    // 🆕 Cancela o rascunho ao sair do formulário
    limparRascunho();
}

function participantesParaEnvio() {
    return __participantesAtendimento.map(p => ({
        usuarioId: p.usuarioId, usuarioNome: p.usuarioNome, usuarioMatricula: p.usuarioMatricula,
        usuarioFoto: p.usuarioFoto, tipo: p.tipo, tipoLabel: p.tipoLabel,
        turma: p.usuarioTurma || null, eixo: p.usuarioEixo || null, filtroValor: p.filtroValor,
        precisaAssinatura: p.precisaAssinatura, assinaturaBase64: p.assinaturaCapturada || null, sessaoId: p.sessaoId
    }));
}

function encerrarSessoesParticipantes() {
    for (const p of __participantesAtendimento) {
        if (p.monitoramentoInterval) clearInterval(p.monitoramentoInterval);
        if (p.sessaoId) fetch(`/api/sessoes-assinatura/${p.sessaoId}`, { method: 'DELETE', headers: { 'Authorization': `Bearer ${token}` } }).catch(() => {});
    }
}