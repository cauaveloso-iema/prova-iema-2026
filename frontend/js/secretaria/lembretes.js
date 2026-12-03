// frontend/js/secretaria/lembretes.js (extraído de secretaria.js)

// ============================================
// 🆕 DEEP LINK DOS LEMBRETES DE RETROATIVIDADE
// ============================================

/**
 * Abre a aba "Por Data", pré-preenche filtros com a data da falta,
 * executa a busca e destaca o registro específico.
 */
async function abrirLembreteRetroativo(lembrete) {
    try {
        const d = lembrete.dados || {};
        const dataFaltaISO = d.dataFaltaISO || (d.dataFalta ? String(d.dataFalta).split('T')[0] : null);
        const autorizacaoId = d.autorizacaoId || null;

        if (!dataFaltaISO) {
            notificar('Não foi possível identificar a data do registro', 'warning');
            return;
        }

        // 1. Fecha o dropdown de notificações
        fecharNotificacoes();

        // 2. Marca o lembrete como visto (some do badge)
        try {
            await fetch(`/api/secretaria/lembretes-retroativos/${lembrete.id}/visto`, {
                method: 'PUT',
                headers: { 'Authorization': `Bearer ${token}`, 'Content-Type': 'application/json' }
            });
            __lembretesCache = __lembretesCache.filter(l => String(l.id) !== String(lembrete.id));
            atualizarBadgeUnificado();
        } catch (e) { /* silencioso */ }

        // 3. Muda para a aba "Por Data"
        await setModo('data');

        // 4. Pré-preenche os filtros
        const inputInicio = safeGet('filtroDataInicio');
        const inputFim    = safeGet('filtroDataFim');
        const inputNome   = safeGet('filtroDataNome');

        if (inputInicio) inputInicio.value = dataFaltaISO;
        if (inputFim)    inputFim.value    = dataFaltaISO;
        if (inputNome && d.alunoNome) inputNome.value = d.alunoNome;

        // 5. Executa a busca
        await buscarPorData();

        // 6. Aguarda o DOM renderizar e destaca o registro
        if (autorizacaoId) {
            setTimeout(() => {
                destacarRegistroPorId(autorizacaoId);
                const abaData = safeGet('modoData');
                if (abaData) abaData.scrollIntoView({ behavior: 'smooth', block: 'start' });
            }, 500);
        }

        notificar(`📅 Abrindo registro de ${d.dataFaltaFormatada || dataFaltaISO}`, 'info', 2500);
    } catch (error) {
        console.error('[abrirLembreteRetroativo]', error);
        notificar('Erro ao abrir o lembrete', 'error');
    }
}

/**
 * Rola até o card do registro e adiciona um destaque visual (pisca 3x).
 */
function destacarRegistroPorId(autorizacaoId) {
    if (!autorizacaoId) return;

    const seletores = [
        `[data-registro-id="${autorizacaoId}"]`,
        `.justificativa-item[data-id="${autorizacaoId}"]`,
        `.btn-view-item[onclick*="${autorizacaoId}"]`,
        `.btn-print-item[onclick*="${autorizacaoId}"]`
    ];

    let alvo = null;
    for (const sel of seletores) {
        const el = document.querySelector(sel);
        if (el) {
            alvo = el.closest('.justificativa-item') || el;
            break;
        }
    }

    if (!alvo) {
        console.warn('[destacarRegistro] Registro não encontrado no DOM:', autorizacaoId);
        return;
    }

    alvo.style.transition = 'all 0.4s ease';
    alvo.style.boxShadow = '0 0 0 4px #f59e0b, 0 8px 25px rgba(245, 158, 11, 0.5)';
    alvo.style.transform = 'scale(1.02)';
    alvo.style.background = '#fffbeb';

    alvo.scrollIntoView({ behavior: 'smooth', block: 'center' });

    let piscadas = 0;
    const interval = setInterval(() => {
        piscadas++;
        alvo.style.boxShadow = piscadas % 2 === 0
            ? '0 0 0 4px #f59e0b, 0 8px 25px rgba(245, 158, 11, 0.5)'
            : '0 0 0 2px #f59e0b';
        if (piscadas >= 6) {
            clearInterval(interval);
            setTimeout(() => {
                alvo.style.boxShadow = '';
                alvo.style.transform = '';
                alvo.style.background = '';
            }, 1500);
        }
    }, 350);
}

/**
 * 🔥 Processa deep link da URL (?tab=por-data&dataInicio=...&autorizacaoId=...)
 * Chamado no DOMContentLoaded.
 */
async function processarDeepLink() {
    const params = new URLSearchParams(window.location.search);
    const tab = params.get('tab');

    if (tab !== 'por-data') return;

    const dataInicio = params.get('dataInicio');
    const dataFim = params.get('dataFim');
    const autorizacaoId = params.get('autorizacaoId');

    if (!dataInicio) return;

    // Aguarda as turmas/cursos carregarem
    await new Promise(r => setTimeout(r, 600));

    await setModo('data');

    const inputInicio = safeGet('filtroDataInicio');
    const inputFim = safeGet('filtroDataFim');
    if (inputInicio) inputInicio.value = dataInicio;
    if (inputFim) inputFim.value = dataFim || dataInicio;

    await buscarPorData();

    if (autorizacaoId) {
        setTimeout(() => {
            destacarRegistroPorId(autorizacaoId);
            const abaData = safeGet('modoData');
            if (abaData) abaData.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }, 500);
    }

    // Limpa a URL para não reabrir em refresh
    window.history.replaceState({}, document.title, window.location.pathname);
}
