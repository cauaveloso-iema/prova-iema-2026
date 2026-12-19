// frontend/js/enfermaria/registro.js (extraído de enfermaria.js)

function mostrarFormEntrada() {
    safeGet('formEntrada').style.display = 'block';
    safeGet('formSaida').style.display = 'none';

    // 🆕 Se estiver restaurando rascunho, NÃO limpa os campos
    if (__rascunhoRestaurando) {
        return;
    }

    safeGet('queixa').value = '';
    safeGet('observacoesEntrada').value = '';
    const agora = new Date();
    const offset = agora.getTimezoneOffset() * 60000;
    safeGet('dataEntrada').value = new Date(agora.getTime() - offset).toISOString().slice(0, 16);
}

function mostrarFormSaida() {
    safeGet('formEntrada').style.display = 'none';
    safeGet('formSaida').style.display = 'block';

    // 🆕 Se estiver restaurando rascunho, NÃO limpa os campos
    if (__rascunhoRestaurando) {
        return;
    }

    safeGet('desfecho').value = '';
    safeGet('coordenadorPatioNome').value = '';
    safeGet('outrosTexto').value = '';
    safeGet('observacoesSaida').value = '';
    safeGet('campoCoordenador').style.display = 'none';
    safeGet('campoOutros').style.display = 'none';
    const agora = new Date();
    const offset = agora.getTimezoneOffset() * 60000;
    safeGet('dataSaida').value = new Date(agora.getTime() - offset).toISOString().slice(0, 16);
}

async function registrarEntrada() {
    if (await aplicarBloqueioAnoRegistro()) return; // ano letivo somente consulta
    const queixa = (safeGet('queixa')?.value || '').trim();
    if (!queixa) { if(typeof window.mostrarToast === 'function') window.mostrarToast('Descreva a queixa'); return; }
    const dataEntradaInput = safeGet('dataEntrada')?.value;
    if (!dataEntradaInput) { if(typeof window.mostrarToast === 'function') window.mostrarToast('Informe a data'); return; }
    const dataEntrada = new Date(dataEntradaInput);
    if (dataEntrada > new Date()) { if(typeof window.mostrarToast === 'function') window.mostrarToast('⚠️ Data não pode ser no futuro'); return; }
    if (!currentAluno || !currentAluno.id) { if(typeof window.mostrarToast === 'function') window.mostrarToast('Nenhum aluno selecionado'); return; }
    
    const btn = document.querySelector('#formEntrada .btn-primary-custom');
    if (btn) btn.disabled = true;
    try {
        const response = await fetch('/api/enfermaria/entrada', {
            method: 'POST', headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
            body: JSON.stringify({ alunoId: currentAluno.id, queixa, observacoes: safeGet('observacoesEntrada').value, dataEntrada: dataEntrada.toISOString() })
        });
        const data = await response.json();
        if (data.success) {
            // 🆕 Rascunho consumido com sucesso → apaga
            limparRascunho();
            if(typeof window.mostrarToast === 'function') window.mostrarToast(`✅ ${data.message}`);
            finalizarAposSucesso();
        }
        else { if(typeof window.mostrarToast === 'function') window.mostrarToast('❌ ' + data.error); if (modoAtual === 'automatico') reiniciarScannerAutomatico(); }
    } catch (error) { if(typeof window.mostrarToast === 'function') window.mostrarToast('Erro ao registrar'); if (modoAtual === 'automatico') reiniciarScannerAutomatico(); }
    finally { if (btn) btn.disabled = false; }
}

async function registrarSaida() {
    if (await aplicarBloqueioAnoRegistro()) return; // ano letivo somente consulta
    const desfecho = safeGet('desfecho').value;
    if (!desfecho) { if(typeof window.mostrarToast === 'function') window.mostrarToast('Selecione o desfecho'); return; }
    const dataSaidaInput = safeGet('dataSaida')?.value;
    if (!dataSaidaInput) { if(typeof window.mostrarToast === 'function') window.mostrarToast('Informe a data de saída'); return; }
    const dataSaida = new Date(dataSaidaInput);
    if (dataSaida > new Date()) { if(typeof window.mostrarToast === 'function') window.mostrarToast('⚠️ Data não pode ser no futuro'); return; }
    if (currentAtendimento && currentAtendimento.dataHoraEntrada) {
        if (dataSaida < new Date(currentAtendimento.dataHoraEntrada)) { if(typeof window.mostrarToast === 'function') window.mostrarToast('⚠️ Saída anterior à entrada'); return; }
    }
    if (desfecho === 'outros' && !(safeGet('outrosTexto').value || '').trim()) { if(typeof window.mostrarToast === 'function') window.mostrarToast('Descreva o desfecho'); return; }
    if (!currentAluno || !currentAluno.id) { if(typeof window.mostrarToast === 'function') window.mostrarToast('Nenhum aluno selecionado'); return; }
    
    const btn = document.querySelector('#formSaida .btn-primary-custom');
    if (btn) btn.disabled = true;
    try {
        const response = await fetch('/api/enfermaria/saida', {
            method: 'POST', headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
            body: JSON.stringify({ alunoId: currentAluno.id, desfecho, desfechoOutrosTexto: safeGet('outrosTexto').value, coordenadorPatioNome: safeGet('coordenadorPatioNome').value, observacoes: safeGet('observacoesSaida').value, dataSaida: dataSaida.toISOString() })
        });
        const data = await response.json();
        if (data.success) {
            // 🆕 Rascunho consumido com sucesso → apaga
            limparRascunho();
            if(typeof window.mostrarToast === 'function') window.mostrarToast(`✅ ${data.message}`);
            finalizarAposSucesso();
        }
        else { if(typeof window.mostrarToast === 'function') window.mostrarToast('❌ ' + data.error); if (modoAtual === 'automatico') reiniciarScannerAutomatico(); }
    } catch (error) { if(typeof window.mostrarToast === 'function') window.mostrarToast('Erro ao registrar'); if (modoAtual === 'automatico') reiniciarScannerAutomatico(); }
    finally { if (btn) btn.disabled = false; }
}

function toggleOutrosCampos() {
    const desfecho = safeGet('desfecho').value;
    safeGet('campoCoordenador').style.display = desfecho === 'liberado_coordenador' ? 'block' : 'none';
    safeGet('campoOutros').style.display = desfecho === 'outros' ? 'block' : 'none';
}

function finalizarAposSucesso() {
    limparTela();
    if (modoAtual === 'automatico') reiniciarScannerAutomatico();
    else carregarAlunosPorTurma();
    carregarAtendimentosAtivos();
    carregarDashboard();
}

function limparTela() {
    safeGet('alunoInfo').style.display = 'none';
    safeGet('formEntrada').style.display = 'none';
    safeGet('formSaida').style.display = 'none';
    currentAluno = null;
    currentAtendimento = null;

    // 🆕 Cancela o rascunho ao sair do formulário
    limparRascunho();
}