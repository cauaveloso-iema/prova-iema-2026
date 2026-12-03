// frontend/js/protagonismo/configuracao.js (extraído de protagonismo.js)

// ============================================
// CONFIGURAÇÃO
// ============================================
// ============================================
// CONFIGURAÇÃO (Atualizado com Acolhimento e Datas)
// ============================================
async function carregarConfiguracao() {
    try {
        const response = await fetch('/api/protagonismo/configuracao', {
            headers: { 'Authorization': `Bearer ${token}` }
        });
        const data = await response.json();
        
        if (data.success) {
            const c = data.configuracao;
            
            // Configurações Gerais
            if (safeGet('configInscricoes')) safeGet('configInscricoes').checked = c.inscricoesClubesAbertas || false;
            if (safeGet('configEleicao')) safeGet('configEleicao').checked = c.eleicaoLiderAberta || false;
            if (safeGet('configTutoria')) safeGet('configTutoria').checked = c.tutoriaVisivel || false;
            if (safeGet('configAviso')) safeGet('configAviso').value = c.avisoPublico || '';

            // ACOLHIMENTO (Aba Acolhimento)
            if (safeGet('configAcolhimento')) safeGet('configAcolhimento').checked = c.acolhimentoAberto === true;
            if (safeGet('configAvisoAcolhimento')) safeGet('configAvisoAcolhimento').value = c.avisoAcolhimento || '';
            
            // 🆕 CORREÇÃO DAS DATAS (Abertura e Fechamento)
            if (safeGet('configDataAberturaAcolhimento')) {
                safeGet('configDataAberturaAcolhimento').value = c.dataAberturaAcolhimento 
                    ? new Date(c.dataAberturaAcolhimento).toISOString().slice(0, 16) 
                    : '';
            }
            if (safeGet('configDataFechamentoAcolhimento')) {
                safeGet('configDataFechamentoAcolhimento').value = c.dataFechamentoAcolhimento 
                    ? new Date(c.dataFechamentoAcolhimento).toISOString().slice(0, 16) 
                    : '';
            }

            // ACOLHIMENTO (Aba Configurações - caso tenha duplicado)
            if (safeGet('configAcolhimentoTab')) safeGet('configAcolhimentoTab').checked = c.acolhimentoAberto === true;
            if (safeGet('configAvisoAcolhimentoTab')) safeGet('configAvisoAcolhimentoTab').value = c.avisoAcolhimento || '';
            if (safeGet('configDataAberturaAcolhimentoTab')) {
                safeGet('configDataAberturaAcolhimentoTab').value = c.dataAberturaAcolhimento 
                    ? new Date(c.dataAberturaAcolhimento).toISOString().slice(0, 16) : '';
            }
            if (safeGet('configDataFechamentoAcolhimentoTab')) {
                safeGet('configDataFechamentoAcolhimentoTab').value = c.dataFechamentoAcolhimento 
                    ? new Date(c.dataFechamentoAcolhimento).toISOString().slice(0, 16) : '';
            }

            // Atualiza os badges visuais
            atualizarBadgeStatus('statusInscricoes', c.inscricoesClubesAbertas);
            atualizarBadgeStatus('statusEleicao', c.eleicaoLiderAberta);
            atualizarBadgeStatus('statusTutoria', c.tutoriaVisivel !== false);
            if (typeof atualizarBadgeStatus === 'function') {
                atualizarBadgeStatus('statusAcolhimento', c.acolhimentoAberto === true);
            }
        }
    } catch (error) {
        console.error('Erro ao carregar configuração:', error);
    }
}

async function atualizarConfiguracao() {
    try {
        // Pega os valores das datas de forma segura
        const valAbertura = safeGet('configDataAberturaAcolhimento')?.value || safeGet('configDataAberturaAcolhimentoTab')?.value;
        const valFechamento = safeGet('configDataFechamentoAcolhimento')?.value || safeGet('configDataFechamentoAcolhimentoTab')?.value;

        const dados = {
            // Configurações Gerais
            inscricoesClubesAbertas: safeGet('configInscricoes')?.checked || false,
            eleicaoLiderAberta: safeGet('configEleicao')?.checked || false,
            tutoriaVisivel: safeGet('configTutoria')?.checked || false,
            avisoPublico: safeGet('configAviso')?.value || '',
            
            // 🆕 ACOLHIMENTO
            acolhimentoAberto: safeGet('configAcolhimentoTab')?.checked ?? safeGet('configAcolhimento')?.checked ?? false,
            avisoAcolhimento: safeGet('configAvisoAcolhimentoTab')?.value || safeGet('configAvisoAcolhimento')?.value || '',
            
            // 🆕 A MÁGICA DAS DATAS: Se for vazio ou a string "false", envia null. Senão, envia a data.
            dataAberturaAcolhimento: (valAbertura && valAbertura !== 'false') ? valAbertura : null,
            dataFechamentoAcolhimento: (valFechamento && valFechamento !== 'false') ? valFechamento : null
        };
        
        console.log('📤 Enviando configurações para o servidor:', dados);

        const response = await fetch('/api/protagonismo/configuracao', {
            method: 'PUT',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${token}`
            },
            body: JSON.stringify(dados)
        });
        
        const data = await response.json();
        
        if (data.success) {
            mostrarToast('Configuração atualizada com sucesso!', 'success');
            
            // Atualiza os status visuais
            atualizarBadgeStatus('statusInscricoes', dados.inscricoesClubesAbertas);
            atualizarBadgeStatus('statusEleicao', dados.eleicaoLiderAberta);
            atualizarBadgeStatus('statusTutoria', dados.tutoriaVisivel);
            if (typeof atualizarBadgeStatus === 'function') {
                atualizarBadgeStatus('statusAcolhimento', dados.acolhimentoAberto);
            }
        } else {
            mostrarToast('Erro: ' + data.error, 'error');
        }
    } catch (error) {
        console.error('Erro ao atualizar configuração:', error);
        mostrarToast('Erro ao atualizar', 'error');
    }
}
