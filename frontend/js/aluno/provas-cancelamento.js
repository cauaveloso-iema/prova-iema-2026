// frontend/js/aluno/provas-cancelamento.js (extraído de aluno.js)

// Adicione esta função no aluno.js (logo após as variáveis globais)
function detectarTipoCancelamento(prova) {
    console.log('🔍 Analisando tipo de cancelamento:', prova);
    
    const motivo = prova.motivoCancelamento || '';
    const motivoLower = motivo.toLowerCase();
    
    const temEstatisticasViolacao = prova.estatisticasCancelamento && 
                                (prova.estatisticasCancelamento.avisos > 0 || 
                                    prova.estatisticasCancelamento.tentativasAtalho > 0 ||
                                    prova.estatisticasCancelamento.capturasTela > 0);
    
    const palavrasViolacao = [
        'violação', 'violacao', 'violou', 'viola', 'regras', 
        'multiplas', 'múltiplas', 'monitoramento', 'avançar',
        'trapaça', 'trapaca', 'fraude', 'irregular', 'conjunto de regras'
    ];
    
    let isViolacao = false;
    
    if (prova.flagViolacao === true) {
        isViolacao = true;
        console.log('✅ Detectado por flagViolacao: true');
    }
    else if (palavrasViolacao.some(palavra => motivoLower.includes(palavra))) {
        isViolacao = true;
        console.log(`✅ Detectado por palavra no motivo: "${motivo}"`);
    }
    else if (temEstatisticasViolacao) {
        isViolacao = true;
        console.log('✅ Detectado por estatísticas de violação');
    }
    else if (prova.tipoCancelamento === 'violacao' || prova.status === 'violacao') {
        isViolacao = true;
        console.log('✅ Detectado por tipoCancelamento');
    }
    else if (prova.estatisticasCancelamento && prova.estatisticasCancelamento.avisos > 0) {
        isViolacao = true;
        console.log('✅ Detectado por avisos > 0');
    }
    else {
        isViolacao = false;
        console.log('📅 Detectado como prazo expirado');
    }
    
    console.log(`🎯 Resultado: ${isViolacao ? 'VIOLAÇÃO' : 'PRAZO EXPIRADO'}`);
    return isViolacao;
}

// Função para mostrar modal com detalhes completos do cancelamento
async function verDetalhesCancelamentoCompleto(provaId) {
    try {
        const token = localStorage.getItem('auth_token');
        
        mostrarLoading('Carregando detalhes do cancelamento...');
        
        const response = await fetch(`${API_BASE_URL}/aluno/provas/${provaId}/cancelamento-detailed`, {
            headers: { 'Authorization': `Bearer ${token}` }
        });
        
        const data = await response.json();
        
        esconderLoading();
        
        if (!data.success) {
            throw new Error(data.error || 'Erro ao carregar detalhes');
        }
        
        criarModalDetalhesCancelamento(data);
        
    } catch (error) {
        esconderLoading();
        console.error('Erro ao carregar detalhes:', error);
        mostrarMensagemAluno('Não foi possível carregar os detalhes do cancelamento: ' + error.message, 'info');
    }
}

// Função para criar o modal com detalhes do cancelamento
function criarModalDetalhesCancelamento(dados) {
    const tipo = dados.tipoCancelamento;
    const config = {
        'violacao': {
            titulo: 'CANCELADA - VIOLAÇÃO DAS REGRAS',
            cor: '#dc2626',
            corFundo: '#fee2e2',
            icone: 'user-slash',
            mensagemPrincipal: 'Esta prova foi cancelada por violação das regras estabelecidas para realização da avaliação.',
            explicacao: 'O sistema de monitoramento detectou comportamentos que violam as regras da prova.'
        },
        'prazo': {
            titulo: 'CANCELADA - PRAZO EXPIRADO',
            cor: '#f59e0b',
            corFundo: '#fef3c7',
            icone: 'clock',
            mensagemPrincipal: 'Esta prova foi cancelada automaticamente por expiração do prazo de entrega.',
            explicacao: 'O tempo limite para realização da prova foi excedido.'
        },
        'outro': {
            titulo: 'PROVA CANCELADA',
            cor: '#6b7280',
            corFundo: '#f3f4f6',
            icone: 'ban',
            mensagemPrincipal: 'Esta prova foi cancelada.',
            explicacao: 'A prova foi cancelada pelo sistema.'
        }
    }[tipo] || config.outro;
    
    const dataCancelamento = new Date(dados.cancelamento.data);
    const dataFormatada = dataCancelamento.toLocaleDateString('pt-BR', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit'
    });
    
    let estatisticasHTML = '';
    if (dados.estatisticas) {
        const stats = dados.estatisticas;
        
        estatisticasHTML = `
            <div style="margin-top: 20px; border-top: 1px solid ${config.cor}30; padding-top: 15px;">
                <h5 style="color: ${config.cor}; margin-bottom: 10px; display: flex; align-items: center; gap: 8px;">
                    <i class="fas fa-chart-bar"></i> 
                    DETALHES DO MONITORAMENTO
                </h5>
                <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(120px, 1fr)); gap: 10px;">
                    ${stats.avisos !== undefined ? `
                    <div style="text-align: center; padding: 10px; background: rgba(255,255,255,0.7); border-radius: 6px; border: 1px solid ${config.cor}30;">
                        <div style="font-size: 1.5rem; font-weight: bold; color: ${config.cor}">${stats.avisos}</div>
                        <div style="font-size: 0.8rem; color: ${config.cor}">Avisos Recebidos</div>
                    </div>
                    ` : ''}
                    
                    ${stats.tentativasAtalho !== undefined ? `
                    <div style="text-align: center; padding: 10px; background: rgba(255,255,255,0.7); border-radius: 6px; border: 1px solid ${config.cor}30;">
                        <div style="font-size: 1.5rem; font-weight: bold; color: ${config.cor}">${stats.tentativasAtalho}</div>
                        <div style="font-size: 0.8rem; color: ${config.cor}">Tentativas de Atalho</div>
                    </div>
                    ` : ''}
                    
                    ${stats.capturasTela !== undefined ? `
                    <div style="text-align: center; padding: 10px; background: rgba(255,255,255,0.7); border-radius: 6px; border: 1px solid ${config.cor}30;">
                        <div style="font-size: 1.5rem; font-weight: bold; color: ${config.cor}">${stats.capturasTela}</div>
                        <div style="font-size: 0.8rem; color: ${config.cor}">Capturas de Tela</div>
                    </div>
                    ` : ''}
                    
                    ${stats.tempoFora !== undefined ? `
                    <div style="text-align: center; padding: 10px; background: rgba(255,255,255,0.7); border-radius: 6px; border: 1px solid ${config.cor}30;">
                        <div style="font-size: 1.5rem; font-weight: bold; color: ${config.cor}">${stats.tempoFora}s</div>
                        <div style="font-size: 0.8rem; color: ${config.cor}">Tempo Fora da Página</div>
                    </div>
                    ` : ''}
                </div>
                
                ${stats.timestamp ? `
                <div style="margin-top: 10px; font-size: 0.8rem; color: #6b7280; text-align: center;">
                    <i class="far fa-clock"></i> 
                    Registro do sistema: ${new Date(stats.timestamp).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}
                </div>
                ` : ''}
            </div>
        `;
    }
    
    const modalHTML = `
        <div class="modal" id="modalDetalhesCancelamentoCompleto" style="display: flex;">
            <div class="modal-content" style="max-width: 700px; max-height: 90vh; overflow-y: auto;">
                <div style="background: ${config.corFundo}; padding: 20px; border-radius: 8px 8px 0 0; border-bottom: 3px solid ${config.cor};">
                    <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 15px;">
                        <div style="display: flex; align-items: center; gap: 10px;">
                            <div style="background: ${config.cor}; color: white; width: 40px; height: 40px; border-radius: 50%; display: flex; align-items: center; justify-content: center; font-size: 1.2rem;">
                                <i class="fas fa-${config.icone}"></i>
                            </div>
                            <h3 style="margin: 0; color: ${config.cor};">
                                ${config.titulo}
                            </h3>
                        </div>
                        <button class="modal-close" onclick="fecharModal('modalDetalhesCancelamentoCompleto')" style="background: none; border: none; font-size: 1.5rem; cursor: pointer; color: ${config.cor};">&times;</button>
                    </div>
                    
                    <div style="display: flex; align-items: center; gap: 15px; margin-top: 10px;">
                        <div style="flex: 1;">
                            <h4 style="margin: 0 0 5px 0; color: #374151;">${dados.prova.titulo}</h4>
                            <p style="margin: 0; color: #6b7280; font-size: 0.9rem;">
                                <i class="fas fa-book"></i> ${dados.prova.conteudo}
                            </p>
                        </div>
                        <div style="text-align: center; min-width: 100px;">
                            <div style="font-size: 2rem; font-weight: bold; color: ${config.cor}">
                                ${dados.cancelamento.nota.toFixed(1)}
                            </div>
                            <div style="font-size: 0.8rem; color: ${config.cor}">Nota Final</div>
                        </div>
                    </div>
                </div>
                
                <div style="padding: 20px;">
                    <div style="background: ${tipo === 'violacao' ? '#fee2e2' : '#fef3c7'}; padding: 15px; border-radius: 8px; margin-bottom: 20px; border-left: 4px solid ${config.cor};">
                        <div style="display: flex; align-items: center; gap: 10px; margin-bottom: 10px;">
                            <i class="fas fa-exclamation-circle" style="color: ${config.cor}; font-size: 1.2rem;"></i>
                            <h4 style="margin: 0; color: ${config.cor};">Motivo do Cancelamento</h4>
                        </div>
                        <p style="margin: 0; color: ${tipo === 'violacao' ? '#7f1d1d' : '#92400e'}; font-size: 1rem; line-height: 1.5;">
                            <strong>"${dados.cancelamento.motivo}"</strong>
                        </p>
                        <p style="margin: 10px 0 0 0; color: ${tipo === 'violacao' ? '#7f1d1d' : '#92400e'}; font-size: 0.9rem;">
                            ${config.explicacao}
                        </p>
                    </div>
                    
                    <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 20px; margin-bottom: 20px;">
                        <div style="background: #f8fafc; padding: 15px; border-radius: 8px; border: 1px solid #e5e7eb;">
                            <h5 style="margin: 0 0 10px 0; color: #374151; display: flex; align-items: center; gap: 8px;">
                                <i class="fas fa-info-circle" style="color: #6b7280;"></i>
                                Informações
                            </h5>
                            <p style="margin: 8px 0; color: #6b7280; font-size: 0.9rem;">
                                <strong><i class="far fa-calendar-alt"></i> Data:</strong><br>
                                ${dataFormatada}
                            </p>
                            <p style="margin: 8px 0; color: #6b7280; font-size: 0.9rem;">
                                <strong><i class="fas fa-user-graduate"></i> Aluno:</strong><br>
                                ${dados.aluno.nome}
                            </p>
                        </div>
                        
                        <div style="background: #f8fafc; padding: 15px; border-radius: 8px; border: 1px solid #e5e7eb;">
                            <h5 style="margin: 0 0 10px 0; color: #374151; display: flex; align-items: center; gap: 8px;">
                                <i class="fas fa-chart-line" style="color: #6b7280;"></i>
                                Desempenho
                            </h5>
                            <p style="margin: 8px 0; color: #6b7280; font-size: 0.9rem;">
                                <strong><i class="fas fa-stopwatch"></i> Tempo gasto:</strong><br>
                                ${Math.floor(dados.cancelamento.tempoGasto / 60)} minutos
                            </p>
                            <p style="margin: 8px 0; color: #6b7280; font-size: 0.9rem;">
                                <strong><i class="fas fa-star" style="color: ${config.cor};"></i> Status final:</strong><br>
                                <span style="color: ${config.cor}; font-weight: bold;">${config.titulo}</span>
                            </p>
                        </div>
                    </div>
                    
                    ${estatisticasHTML}
                    
                    ${dados.professor ? `
                    <div style="margin-top: 20px; padding: 15px; background: #f0f9ff; border-radius: 8px; border-left: 4px solid #0ea5e9;">
                        <div style="display: flex; align-items: center; gap: 10px; margin-bottom: 10px;">
                            <i class="fas fa-bell" style="color: #0ea5e9;"></i>
                            <h5 style="margin: 0; color: #0ea5e9;">Notificação enviada</h5>
                        </div>
                        <p style="margin: 0; color: #0369a1; font-size: 0.9rem;">
                            O professor <strong>${dados.professor.nome}</strong> foi notificado sobre este cancelamento em 
                            <strong>${dataFormatada}</strong>
                        </p>
                        <p style="margin: 8px 0 0 0; color: #0369a1; font-size: 0.85rem;">
                            <i class="fas fa-envelope"></i> ${dados.professor.email}
                        </p>
                    </div>
                    ` : ''}
                    
                    <div style="margin-top: 20px; padding: 15px; background: ${tipo === 'violacao' ? '#f0f9ff' : '#fefce8'}; border-radius: 8px; border: 1px dashed ${tipo === 'violacao' ? '#0ea5e9' : '#f59e0b'};">
                        <div style="display: flex; align-items: flex-start; gap: 10px;">
                            <i class="fas fa-lightbulb" style="color: ${tipo === 'violacao' ? '#0ea5e9' : '#f59e0b'}; font-size: 1.2rem; margin-top: 2px;"></i>
                            <div>
                                <h5 style="margin: 0 0 8px 0; color: ${tipo === 'violacao' ? '#0ea5e0b' : '#92400e'};">
                                    ${tipo === 'violacao' ? 'Para evitar cancelamentos futuros:' : 'Recomendação:'}
                                </h5>
                                <p style="margin: 0; color: ${tipo === 'violacao' ? '#0369a1' : '#92400e'}; font-size: 0.9rem;">
                                    ${dados.recomendacao}
                                </p>
                            </div>
                        </div>
                    </div>
                </div>
                
                <div style="padding: 15px 20px; background: #f9fafb; border-top: 1px solid #e5e7eb; border-radius: 0 0 8px 8px; display: flex; justify-content: space-between; align-items: center;">
                    <div style="font-size: 0.8rem; color: #6b7280;">
                        <i class="fas fa-history"></i> Última atualização: ${new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}
                    </div>
                    <button class="btn-sair-prova" onclick="fecharModal('modalDetalhesCancelamentoCompleto')">
                        <i class="fas fa-times"></i> Fechar
                    </button>
                </div>
            </div>
        </div>
    `;
    
    const modalContainer = document.createElement('div');
    modalContainer.innerHTML = modalHTML;
    document.body.appendChild(modalContainer.firstElementChild);
}

// Função para atualizar o card da prova com informações do cancelamento
function atualizarCardProvaCancelada(provaId, dadosCancelamento) {
    const card = document.querySelector(`[data-prova-id="${provaId}"]`);
    
    if (!card) return;
    
    const tipo = dadosCancelamento.tipoCancelamento;
    const config = {
        'violacao': {
            cor: '#dc2626',
            corFundo: '#fee2e2',
            icone: 'user-slash',
            texto: 'CANCELADA - VIOLAÇÃO'
        },
        'prazo': {
            cor: '#f59e0b',
            corFundo: '#fef3c7',
            icone: 'clock',
            texto: 'CANCELADA - PRAZO'
        }
    }[tipo] || { cor: '#ef4444', corFundo: '#fef2f2', icone: 'ban', texto: 'CANCELADA' };
    
    const statusDiv = card.querySelector('.prova-status');
    if (statusDiv) {
        statusDiv.innerHTML = `
            <i class="fas fa-${config.icone}"></i> ${config.texto}
        `;
        statusDiv.style.background = config.corFundo;
        statusDiv.style.color = config.cor;
        statusDiv.style.borderColor = config.cor;
    }
}

// Função para ver detalhes completos do cancelamento
async function verDetalhesCancelamento(provaId) {
    try {
        const token = localStorage.getItem('auth_token');
        
        const response = await fetch(`${API_BASE_URL}/aluno/provas/${provaId}/resultado`, {
            headers: { 'Authorization': `Bearer ${token}` }
        });
        
        const data = await response.json();
        
        if (data.success) {
            console.log('📊 Dados completos recebidos:', data);
            
            const isViolacao = detectarTipoCancelamento(data);
            let motivoExibicao = data.motivoCancelamento || 'Prova cancelada';
            
            if (isViolacao) {
                motivoExibicao = data.motivoCancelamento || 'Prova cancelada por violação das regras';
            } else {
                motivoExibicao = data.motivoCancelamento || 'Prazo de entrega expirado';
            }
            
            const tituloCancelamento = isViolacao ? 
                'CANCELADA - VIOLAÇÃO DAS REGRAS' : 
                'CANCELADA - PRAZO EXPIRADO';
            
            const corPrincipal = isViolacao ? '#dc2626' : '#ef4444';
            const corFundo = isViolacao ? '#fee2e2' : '#fef3c7';
            const corTexto = isViolacao ? '#7f1d1d' : '#991b1b';
            
            let estatisticasHtml = '';
            if (data.estatisticasCancelamento) {
                const stats = data.estatisticasCancelamento;
                estatisticasHtml = `
                    <div style="margin-top: 20px; padding-top: 15px; border-top: 1px solid ${corPrincipal}40;">
                        <h5 style="color: ${corTexto}; margin-bottom: 10px;">
                            <i class="fas fa-chart-bar"></i> DETALHES DO MONITORAMENTO
                        </h5>
                        <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(120px, 1fr)); gap: 10px;">
                            ${stats.avisos ? `
                            <div style="text-align: center; background: rgba(255,255,255,0.7); padding: 10px; border-radius: 6px; border: 1px solid ${corPrincipal}30;">
                                <div style="font-size: 1.5rem; font-weight: bold; color: ${corPrincipal}">
                                    ${stats.avisos}
                                </div>
                                <div style="font-size: 0.8rem; color: ${corTexto}">Avisos Recebidos</div>
                            </div>
                            ` : ''}
                            
                            ${stats.tentativasAtalho !== undefined ? `
                            <div style="text-align: center; background: rgba(255,255,255,0.7); padding: 10px; border-radius: 6px; border: 1px solid ${corPrincipal}30;">
                                <div style="font-size: 1.5rem; font-weight: bold; color: ${corPrincipal}">
                                    ${stats.tentativasAtalho}
                                </div>
                                <div style="font-size: 0.8rem; color: ${corTexto}">Tentativas de Atalho</div>
                            </div>
                            ` : ''}
                            
                            ${stats.capturasTela !== undefined ? `
                            <div style="text-align: center; background: rgba(255,255,255,0.7); padding: 10px; border-radius: 6px; border: 1px solid ${corPrincipal}30;">
                                <div style="font-size: 1.5rem; font-weight: bold; color: ${corPrincipal}">
                                    ${stats.capturasTela}
                                </div>
                                <div style="font-size: 0.8rem; color: ${corTexto}">Capturas de Tela</div>
                            </div>
                            ` : ''}
                            
                            ${stats.tempoFora !== undefined ? `
                            <div style="text-align: center; background: rgba(255,255,255,0.7); padding: 10px; border-radius: 6px; border: 1px solid ${corPrincipal}30;">
                                <div style="font-size: 1.5rem; font-weight: bold; color: ${corPrincipal}">
                                    ${stats.tempoFora}s
                                </div>
                                <div style="font-size: 0.8rem; color: ${corTexto}">Tempo Fora da Página</div>
                            </div>
                            ` : ''}
                            
                            ${stats.timestamp ? `
                            <div style="text-align: center; background: rgba(255,255,255,0.7); padding: 10px; border-radius: 6px; border: 1px solid ${corPrincipal}30;">
                                <div style="font-size: 1rem; font-weight: bold; color: ${corPrincipal}">
                                    ${new Date(stats.timestamp).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}
                                </div>
                                <div style="font-size: 0.8rem; color: ${corTexto}">Horário</div>
                            </div>
                            ` : ''}
                        </div>
                        
                        ${isViolacao ? `
                        <div style="margin-top: 15px; padding: 10px; background: rgba(220, 38, 38, 0.1); border-radius: 6px; border-left: 3px solid #dc2626;">
                            <div style="display: flex; align-items: center; gap: 8px; color: #dc2626; margin-bottom: 5px;">
                                <i class="fas fa-exclamation-triangle"></i>
                                <strong>ATENÇÃO: VIOLAÇÃO DETECTADA</strong>
                            </div>
                            <div style="font-size: 0.85rem; color: #7f1d1d;">
                                Esta prova foi cancelada automaticamente pelo sistema de monitoramento por violação das regras estabelecidas.
                            </div>
                        </div>
                        ` : ''}
                    </div>
                `;
            }
            
            const modalHTML = `
                <div class="modal" id="modalDetalhesCancelamento" style="display: flex;">
                    <div class="modal-content" style="max-width: 700px;">
                        <div class="modal-header">
                            <h3 style="color: ${corPrincipal};">
                                <i class="fas fa-ban"></i> 
                                Detalhes do Cancelamento
                            </h3>
                            <button class="modal-close" onclick="fecharModal('modalDetalhesCancelamento')">&times;</button>
                        </div>
                        
                        <div style="padding: 20px;">
                            <div style="background: #f8fafc; padding: 15px; border-radius: 8px; margin-bottom: 20px; border-left: 4px solid ${corPrincipal};">
                                <h4 style="margin-top: 0; color: #374151; display: flex; align-items: center; gap: 10px;">
                                    <i class="fas fa-file-alt"></i>
                                    ${data.prova?.titulo || 'Prova Cancelada'}
                                </h4>
                                <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 10px; margin-top: 10px;">
                                    <div>
                                        <p style="color: #6b7280; margin: 5px 0; font-size: 0.9rem;">
                                            <strong>Conteúdo:</strong> ${data.prova?.conteudo || 'Não especificado'}
                                        </p>
                                        ${data.prova?.turma ? `
                                        <p style="color: #6b7280; margin: 5px 0; font-size: 0.9rem;">
                                            <strong>Turma:</strong> ${data.prova.turma.nome || data.prova.turma.disciplina}
                                        </p>
                                        ` : ''}
                                    </div>
                                    <div>
                                        <p style="color: #6b7280; margin: 5px 0; font-size: 0.9rem;">
                                            <strong>Data do Cancelamento:</strong><br>
                                            ${new Date(data.dataEntrega || Date.now()).toLocaleDateString('pt-BR')} 
                                            ${new Date(data.dataEntrega || Date.now()).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}
                                        </p>
                                    </div>
                                </div>
                            </div>
                            
                            <div style="background: ${corFundo}; padding: 20px; border-radius: 8px; margin-bottom: 20px; border-left: 4px solid ${corPrincipal};">
                                <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 15px;">
                                    <h4 style="color: ${corPrincipal}; margin: 0; display: flex; align-items: center; gap: 10px;">
                                        <i class="fas fa-exclamation-triangle"></i>
                                        ${tituloCancelamento}
                                    </h4>
                                    <div style="font-size: 2rem; font-weight: bold; color: ${corPrincipal}">0.0</div>
                                </div>
                                
                                <div style="margin-top: 15px;">
                                    <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 15px;">
                                        <div>
                                            <p style="color: ${corTexto}; margin: 10px 0; font-size: 0.9rem;">
                                                <strong><i class="fas fa-exclamation-circle"></i> Motivo:</strong><br>
                                                ${motivoExibicao}
                                            </p>
                                        </div>
                                        <div>
                                            <p style="color: ${corTexto}; margin: 10px 0; font-size: 0.9rem;">
                                                <strong><i class="fas fa-user"></i> Aluno:</strong><br>
                                                ${data.alunoNome || 'Não informado'}
                                            </p>
                                        </div>
                                    </div>
                                    
                                    ${data.professorEmail ? `
                                    <div style="margin-top: 15px; padding: 10px; background: rgba(255,255,255,0.5); border-radius: 6px;">
                                        <p style="color: ${corTexto}; margin: 5px 0; font-size: 0.9rem;">
                                            <strong><i class="fas fa-chalkboard-teacher"></i> Professor Notificado:</strong><br>
                                            ${data.professorEmail}
                                        </p>
                                    </div>
                                    ` : ''}
                                </div>
                                
                                ${estatisticasHtml}
                            </div>
                            
                            <div style="background: #f3f4f6; padding: 15px; border-radius: 8px; margin-bottom: 20px;">
                                <h5 style="color: #374151; margin-top: 0; display: flex; align-items: center; gap: 8px;">
                                    <i class="fas fa-info-circle"></i> Informações Importantes
                                </h5>
                                <ul style="color: #6b7280; margin: 10px 0; padding-left: 20px; font-size: 0.9rem;">
                                    <li>Esta prova foi cancelada automaticamente pelo sistema</li>
                                    <li>A nota atribuída é <strong>0.0 (zero)</strong></li>
                                    <li>O professor responsável foi notificado sobre este cancelamento</li>
                                    ${isViolacao ? 
                                        '<li><strong>Violou as regras estabelecidas:</strong> A realização da prova requer atenção e cumprimento das normas</li>' : 
                                        '<li><strong>Prazo expirado:</strong> O tempo limite para realização da prova foi excedido</li>'
                                    }
                                    <li>Em caso de dúvidas, entre em contato com o professor da disciplina</li>
                                </ul>
                            </div>
                            
                            <div style="display: flex; justify-content: space-between; align-items: center; padding: 15px; background: #f8fafc; border-radius: 8px; border: 1px solid #e5e7eb;">
                                <div>
                                    <div style="font-size: 0.9rem; color: #6b7280;">Status Final</div>
                                    <div style="font-size: 1.1rem; font-weight: bold; color: ${corPrincipal}">
                                        ${tituloCancelamento}
                                    </div>
                                </div>
                                <div style="text-align: right;">
                                    <div style="font-size: 0.9rem; color: #6b7280;">Nota Atribuída</div>
                                    <div style="font-size: 2rem; font-weight: bold; color: ${corPrincipal}">0.0</div>
                                </div>
                            </div>
                        </div>
                        
                        <button class="btn-sair-prova" style="width: 100%; margin-top: 20px;" 
                                onclick="fecharModal('modalDetalhesCancelamento')">
                            <i class="fas fa-times"></i> Fechar
                        </button>
                    </div>
                </div>
            `;
            
            const modalContainer = document.createElement('div');
            modalContainer.innerHTML = modalHTML;
            document.body.appendChild(modalContainer.firstElementChild);
            
        } else {
            throw new Error(data.error || 'Não foi possível carregar os detalhes');
        }
        
    } catch (error) {
        console.error('Erro ao buscar detalhes:', error);
        mostrarMensagemAluno('Não foi possível carregar os detalhes do cancelamento.', 'info');
    }
}
