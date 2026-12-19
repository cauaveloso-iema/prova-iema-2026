// frontend/js/psicologia.js — inicialização, listeners e exports globais
// Os módulos de frontend/js/psicologia/ são carregados ANTES deste arquivo.

// ============================================
// INICIALIZAÇÃO
// ============================================
document.addEventListener('DOMContentLoaded', async () => {
    const modoAssinatura = new URLSearchParams(window.location.search).get('assinatura');
    if (modoAssinatura) {
        await mostrarTelaAssinatura(modoAssinatura);
        return;
    }
    
    const verificarAtendimentoId = new URLSearchParams(window.location.search).get('verificar');
    
    if (!token) { 
        window.location.href = '/login.html'; 
        return; 
    }

    const userData = JSON.parse(localStorage.getItem('user_data') || '{}');
    const allowedRoles = ['psicologia', 'super_admin', 'admin'];

    if (!allowedRoles.includes(userData.role)) {
        mostrarToastConcluido('Acesso negado.', 'error');
        window.location.href = '/login.html';
        return;
    }

    safeSetText('userName', userData.nome || 'Usuário');
    safeSetText('dataAtual', new Date().toLocaleDateString('pt-BR'));

    atualizarStatusNotificacao();

    await iniciarScannerAutomatico();

    setTimeout(async () => {
        try { await carregarFotoPerfil(); } catch (e) {}
        setTimeout(() => carregarTurmasParaManual(), 300);
        setTimeout(() => carregarTurmasParaRelatorio(), 600);
        setTimeout(() => carregarAtendimentosAtivos(), 900);
        setTimeout(() => carregarDashboard(), 1200);
        setTimeout(() => carregarLembretes(), 1500);
    }, 100);

    configurarFiltrosAndamento();
    configurarFiltrosConcluidos();

    // 🆕 RASCUNHO: vincula auto-save e mostra banner se existir
    setTimeout(async () => {
        vincularAutoSaveRascunho();
        const rascunho = obterRascunho();
        // 📅 Em ano só de consulta não oferece restaurar rascunho (não dá para registrar)
        if (rascunho && !(await registroBloqueadoPorAno())) mostrarBannerRascunho(rascunho);
    }, 1000);

    setTimeout(async () => {
        const permitido = await solicitarPermissaoNotificacao();
        if (permitido) setTimeout(() => verificarLembretesNotificar(), 2000);
    }, 3000);

    setInterval(() => {
        if (__scannerIniciando) return;
        if (safeGet('ativos')?.classList.contains('active')) carregarAtendimentosAtivos();
        if (safeGet('dashboard')?.classList.contains('active')) carregarDashboard();
        carregarLembretes();
    }, 30000);

    setInterval(() => {
        if (__lembretesAtuais && __lembretesAtuais.length > 0) {
            atualizarBadgeComUrgencia();
            verificarLembretesNotificar();
        }
    }, 60000);

    setTimeout(() => atualizarContadorAtendimentosAntigos(), 5000);
    setInterval(() => atualizarContadorAtendimentosAntigos(), 60000);

    if (verificarAtendimentoId) {
        setTimeout(async () => {
            const urlLimpa = new URL(window.location.href);
            urlLimpa.searchParams.delete('verificar');
            window.history.replaceState({}, '', urlLimpa.toString());
            await abrirModalVerificacao24h();
        }, 2500);
    }

    safeGet('dashboard-tab')?.addEventListener('shown.bs.tab', () => {
        carregarDashboard();
        carregarAtendimentosConcluidos(1);
        atualizarContadorAtendimentosAntigos();
    });
    safeGet('relatorios-tab')?.addEventListener('shown.bs.tab', () => carregarTurmasParaRelatorio());
    safeGet('ativos-tab')?.addEventListener('shown.bs.tab', () => {
        carregarAtendimentosAtivos();
        atualizarContadorAtendimentosAntigos();
    });

    safeGet('modoAutomaticoBtn')?.addEventListener('click', () => setModo('automatico'));
    safeGet('modoManualBtn')?.addEventListener('click', () => setModo('manual'));

    safeGet('filtroTurmaManual')?.addEventListener('change', () => carregarAlunosPorTurma());
    safeGet('filtroBuscaManual')?.addEventListener('input', () => filtrarAlunosManual());

    document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape' && currentAluno) {
            limparTela();
            if (modoAtual === 'automatico') reiniciarScannerAutomatico();
        }
    });
});

window.addEventListener('beforeunload', () => {
    pararScannerAutomatico();
    pararPollingAssinatura();
    window.removeEventListener('resize', handleResizeCanvasTela);
});

setInterval(atualizarRelogio, 1000);

atualizarRelogio();

document.addEventListener('click', function (event) {
    const container = document.getElementById('userMenuContainer');
    const dropdown = document.getElementById('userDropdown');
    const chevron = document.getElementById('userChevron');
    if (container && !container.contains(event.target)) {
        if (dropdown) dropdown.classList.remove('show');
        if (chevron) chevron.style.transform = 'rotate(0deg)';
    }
});

document.addEventListener('DOMContentLoaded', () => { atualizarBoasVindasETurno(); setInterval(atualizarBoasVindasETurno, 60000); });

document.addEventListener('click', function(event) {
    const notifDropdown = document.getElementById('notificacoesDropdown');
    const containerSino = document.getElementById('containerSinoOriginal');
    if (notifDropdown && notifDropdown.classList.contains('show')) {
        if (containerSino && !containerSino.contains(event.target)) fecharNotificacoes();
    }
});

document.addEventListener('DOMContentLoaded', () => {
    setTimeout(() => iniciarSistemaNotificacoesUnificado(), 500);
    setTimeout(async () => { try { await carregarTudo(); } catch (e) {} }, 1200);
});

window.addEventListener('beforeunload', () => { if (notificacoesInterval) clearInterval(notificacoesInterval); });

// ============================================
// EXPORTAR FUNÇÕES GLOBAIS
// ============================================
window.selecionarTipo = selecionarTipo;

window.registrarOcorrencia = registrarOcorrencia;

window.limparTela = limparTela;

window.abrirFinalizacao = abrirFinalizacao;

window.confirmarFinalizacao = confirmarFinalizacao;

window.abrirRemarcar = abrirRemarcar;

window.confirmarRemarcacao = confirmarRemarcacao;

window.abrirFinalizacaoRemarcacao = abrirFinalizacaoRemarcacao;

window.confirmarFinalizacaoRemarcacao = confirmarFinalizacaoRemarcacao;

window.abrirRemarcarPorRemarcacao = abrirRemarcarPorRemarcacao;

window.excluirAtendimento = excluirAtendimento;

window.verAtendimento = verAtendimento;

window.fecharVerAtendimento = fecharVerAtendimento;

window.toggleRelatorioFiltros = toggleRelatorioFiltros;

window.carregarRelatorio = carregarRelatorio;

window.exportarCSV = exportarCSV;

window.logout = logout;

window.selecionarAlunoAutocomplete = selecionarAlunoAutocomplete;

window.carregarLembretes = carregarLembretes;

window.toggleFiltrosAvancados = toggleFiltrosAvancados;

window.limparFiltrosAndamento = limparFiltrosAndamento;

window.limparFiltroIndividual = limparFiltroIndividual;

window.abrirEditarAtendimento = abrirEditarAtendimento;

window.salvarEdicaoAtendimento = salvarEdicaoAtendimento;

window.carregarAtendimentosConcluidos = carregarAtendimentosConcluidos;

window.excluirAtendimentoConcluido = excluirAtendimentoConcluido;

window.limparFiltrosConcluidos = limparFiltrosConcluidos;

window.abrirExclusaoEmMassa = abrirExclusaoEmMassa;

window.confirmarExclusaoMassa = confirmarExclusaoMassa;

window.mostrarToastConcluido = mostrarToastConcluido;

window.imprimirAtendimento = imprimirAtendimento;

window.abrirNotificacoes = abrirNotificacoes;

window.abrirNotificacao = abrirNotificacao;

window.marcarTodasLidas = marcarTodasLidas;

window.limparMinhasNotificacoes = limparMinhasNotificacoes;

window.fecharNotificacoes = fecharNotificacoes;

window.mostrarNotificacaoInterna = mostrarNotificacaoInterna;

window.confirmarInterno = confirmarInterno;

window.exportarPDF = exportarPDF;

window.habilitarBotoesRelatorio = habilitarBotoesRelatorio;

window.toggleNecessitaAssinatura = toggleNecessitaAssinatura;

window.abrirModalAssinaturaQR = abrirModalAssinaturaQR;

window.fecharModalAssinaturaQR = fecharModalAssinaturaQR;

window.reabrirModalAssinaturaQR = reabrirModalAssinaturaQR;

window.copiarLinkAssinatura = copiarLinkAssinatura;

window.cancelarSessaoAssinatura = cancelarSessaoAssinatura;

window.refazerAssinaturaPsico = refazerAssinaturaPsico;

window.mostrarTelaAssinatura = mostrarTelaAssinatura;

window.limparAssinaturaTela = limparAssinaturaTela;

window.salvarAssinaturaTela = salvarAssinaturaTela;

window.mostrarCanvasAssinaturaInline = mostrarCanvasAssinaturaInline;

window.voltarParaQRCode = voltarParaQRCode;

window.limparCanvasInline = limparCanvasInline;

window.salvarAssinaturaInline = salvarAssinaturaInline;

window.abrirModalVerificacao24h = abrirModalVerificacao24h;

window.verificarAtendimento24h = verificarAtendimento24h;

window.atualizarContadorAtendimentosAntigos = atualizarContadorAtendimentosAntigos;