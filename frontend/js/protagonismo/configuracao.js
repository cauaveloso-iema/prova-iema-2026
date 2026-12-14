// frontend/js/protagonismo/configuracao.js (extraído de protagonismo.js)

// ============================================
// CONFIGURAÇÃO
// ============================================
// ============================================
// CONFIGURAÇÃO (Atualizado com Acolhimento e Datas)
// ============================================
// Data do servidor (UTC) -> valor do input datetime-local (horário local)
function paraInputLocal(valor) {
    if (!valor) return '';
    const d = new Date(valor);
    if (isNaN(d)) return '';
    return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
}

// Valor do input datetime-local -> ISO/UTC
function paraISO(valor) {
    if (!valor) return null;
    const d = new Date(valor);
    return isNaN(d) ? null : d.toISOString();
}

// Mantém iguais os campos duplicados (aba Acolhimento e aba Configurações)
['configAcolhimento', 'configAvisoAcolhimento', 'configDataAberturaAcolhimento', 'configDataFechamentoAcolhimento']
    .forEach(id => {
        ['input', 'change'].forEach(evento => {
            // captura = roda antes do onchange que salva
            document.addEventListener(evento, e => {
                if (e.target.id !== id && e.target.id !== id + 'Tab') return;
                const outro = document.getElementById(e.target.id === id ? id + 'Tab' : id);
                if (!outro) return;
                if (e.target.type === 'checkbox') outro.checked = e.target.checked;
                else outro.value = e.target.value;
            }, true);
        });
    });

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
                    ? paraInputLocal(c.dataAberturaAcolhimento) 
                    : '';
            }
            if (safeGet('configDataFechamentoAcolhimento')) {
                safeGet('configDataFechamentoAcolhimento').value = c.dataFechamentoAcolhimento 
                    ? paraInputLocal(c.dataFechamentoAcolhimento) 
                    : '';
            }

            // ACOLHIMENTO (Aba Configurações - caso tenha duplicado)
            if (safeGet('configAcolhimentoTab')) safeGet('configAcolhimentoTab').checked = c.acolhimentoAberto === true;
            if (safeGet('configAvisoAcolhimentoTab')) safeGet('configAvisoAcolhimentoTab').value = c.avisoAcolhimento || '';
            if (safeGet('configDataAberturaAcolhimentoTab')) {
                safeGet('configDataAberturaAcolhimentoTab').value = c.dataAberturaAcolhimento 
                    ? paraInputLocal(c.dataAberturaAcolhimento) : '';
            }
            if (safeGet('configDataFechamentoAcolhimentoTab')) {
                safeGet('configDataFechamentoAcolhimentoTab').value = c.dataFechamentoAcolhimento 
                    ? paraInputLocal(c.dataFechamentoAcolhimento) : '';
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
        const campo = id => safeGet(id + 'Tab') || safeGet(id);
        // Campo que não existe na tela vira undefined e NÃO é enviado (não sobrescreve o banco)
        const marcado = id => campo(id)?.checked;
        const texto = id => campo(id)?.value;
        const data_ = id => campo(id) ? paraISO(campo(id).value) : undefined;

        const dados = {
            inscricoesClubesAbertas: marcado('configInscricoes'),
            eleicaoLiderAberta: marcado('configEleicao'),
            tutoriaVisivel: marcado('configTutoria'),
            avisoPublico: texto('configAviso'),
            acolhimentoAberto: marcado('configAcolhimento'),
            avisoAcolhimento: texto('configAvisoAcolhimento'),
            dataAberturaAcolhimento: data_('configDataAberturaAcolhimento'),
            dataFechamentoAcolhimento: data_('configDataFechamentoAcolhimento')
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
            
            // Recarrega a tela com o que o servidor realmente gravou
            await carregarConfiguracao();
        } else {
            mostrarToast('Erro: ' + data.error, 'error');
        }
    } catch (error) {
        console.error('Erro ao atualizar configuração:', error);
        mostrarToast('Erro ao atualizar', 'error');
    }
}