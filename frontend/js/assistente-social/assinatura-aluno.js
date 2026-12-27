// frontend/js/assistente-social/assinatura-aluno.js — assinatura do aluno (mesmo modal do responsável)
(function () {
    const estado = () => estadoSessaoAssinatura.aluno;

    // o registro e a limpeza do formulário já chamam estas duas funções
    window.obterAssinaturaBase64 = () => estado()?.assinaturaCapturada || '';
    window.limparAssinatura = () => {
        const sessaoId = estado()?.sessaoId;
        if (sessaoId) fetch(`/api/sessoes-assinatura/${sessaoId}`, { method: 'DELETE', headers: { 'Authorization': `Bearer ${token}` } }).catch(() => {});
        if (estado()) pararMonitoramentoSessao('aluno');
        limparEstadoSessaoAssinatura('aluno');
        const check = safeGet('alunoNecessitaAssinatura');
        if (check) check.checked = false;
        const bloco = safeGet('alunoBlocoAssinaturaInfo');
        if (bloco) { bloco.style.display = 'none'; bloco.innerHTML = ''; }
    };

    const registrar = window.registrarOcorrencia;
    window.registrarOcorrencia = async function () {
        if (safeGet('alunoNecessitaAssinatura')?.checked && !window.obterAssinaturaBase64()) {
            mostrarToastConcluido('Aguardando a assinatura do aluno', 'warning');
            return reabrirModalAssinatura('aluno');
        }
        return registrar();
    };
})();