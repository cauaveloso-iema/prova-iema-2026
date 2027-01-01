// frontend/js/aluno/provas-render.js (extraído de aluno.js)

// ========== RENDERIZAR PROVAS AGUARDANDO CORREÇÃO ==========
function renderizarProvasAguardandoCorrecao(provas) {
    const container = document.getElementById('provasConcluidas');
    if (!container) return;
    
    const aguardandoSection = document.createElement('div');
    aguardandoSection.className = 'aguardando-correcao-section';
    aguardandoSection.style.marginTop = '20px';
    aguardandoSection.style.paddingTop = '15px';
    aguardandoSection.style.borderTop = '1px solid #e5e7eb';
    
    aguardandoSection.innerHTML = `
        <h3 style="color: #f59e0b; margin-bottom: 15px; display: flex; align-items: center; gap: 8px;">
            <i class="fas fa-hourglass-half"></i>
            Aguardando Correção
            <span style="background: #fef3c7; color: #f59e0b; padding: 2px 8px; border-radius: 10px; font-size: 0.8rem;">
                ${provas.length}
            </span>
        </h3>
        <div id="provasAguardandoContainer"></div>
    `;
    
    container.appendChild(aguardandoSection);
    
    const aguardandoContainer = document.getElementById('provasAguardandoContainer');
    if (aguardandoContainer) {
        aguardandoContainer.innerHTML = provas.map(prova => {
            const dataRealizacao = prova.dataRealizacao ? 
                new Date(prova.dataRealizacao).toLocaleDateString('pt-BR') + ' ' + 
                new Date(prova.dataRealizacao).toLocaleTimeString('pt-BR', {hour: '2-digit', minute:'2-digit'}) : 
                'Data não informada';
            
            return `
                <div class="prova-card" style="border-left-color: #f59e0b; background: #fef3c7; margin-bottom: 10px;">
                    <div class="prova-header">
                        <h4 class="prova-titulo">${prova.titulo || 'Prova'}</h4>
                        <span class="prova-status" style="background: #fef3c7; color: #f59e0b;">
                            <i class="fas fa-hourglass-half"></i> AGUARDANDO
                        </span>
                    </div>
                    <div class="prova-info">
                        <div class="prova-info-item">
                            <i class="fas fa-book"></i>
                            <span>${prova.conteudo || 'Conteúdo não especificado'}</span>
                        </div>
                        <div class="prova-info-item">
                            <i class="fas fa-graduation-cap"></i>
                            <span>${prova.turma?.nome || prova.turma?.disciplina || 'Turma não especificada'}</span>
                        </div>
                        <div class="prova-info-item">
                            <i class="far fa-calendar-alt"></i>
                            <span>Realizada em: ${dataRealizacao}</span>
                        </div>
                    </div>
                    <div class="prova-actions">
                        <button class="btn-iniciar-prova" style="background: #f59e0b; color: #92400e;" disabled>
                            <i class="fas fa-hourglass-half"></i> Aguardando correção
                        </button>
                    </div>
                </div>
            `;
        }).join('');
    }
}

// ========== RENDERIZAR PROVAS CANCELADAS ==========
function renderizarProvasCanceladas(provas) {
    const container = document.getElementById('provasConcluidas');
    if (!container) return;
    
    const canceladasSection = document.createElement('div');
    canceladasSection.className = 'provas-canceladas-section';
    canceladasSection.style.marginTop = '20px';
    canceladasSection.style.paddingTop = '15px';
    canceladasSection.style.borderTop = '1px solid #e5e7eb';
    
    canceladasSection.innerHTML = `
        <h3 style="color: #dc2626; margin-bottom: 15px; display: flex; align-items: center; gap: 8px;">
            <i class="fas fa-exclamation-triangle"></i>
            Provas Canceladas
            <span style="background: #fee2e2; color: #dc2626; padding: 2px 8px; border-radius: 10px; font-size: 0.8rem;">
                ${provas.length}
            </span>
        </h3>
        <div id="provasCanceladasContainer"></div>
    `;
    
    container.appendChild(canceladasSection);
    
    const canceladasContainer = document.getElementById('provasCanceladasContainer');
    if (canceladasContainer) {
        canceladasContainer.innerHTML = provas.map(prova => {
            const isViolacao = prova.motivoCancelamento?.toLowerCase().includes('violação') ||
                            prova.motivoCancelamento?.toLowerCase().includes('violacao') ||
                            prova.flagViolacao;
            
            const config = isViolacao ? {
                cor: '#dc2626',
                corFundo: '#fee2e2',
                icone: 'user-slash',
                texto: 'CANCELADA - VIOLAÇÃO'
            } : {
                cor: '#f59e0b',
                corFundo: '#fef3c7',
                icone: 'clock',
                texto: 'CANCELADA - PRAZO'
            };
            
            return `
                <div class="prova-card" data-prova-id="${prova._id}" style="border-left-color: ${config.cor}; background: ${config.corFundo}; margin-bottom: 10px;">
                    <div class="prova-header">
                        <h4 class="prova-titulo">${prova.titulo || 'Prova cancelada'}</h4>
                        <span class="prova-status" style="background: ${config.corFundo}; color: ${config.cor};">
                            <i class="fas fa-${config.icone}"></i> ${config.texto}
                        </span>
                    </div>
                    <div class="prova-info">
                        <div class="prova-info-item">
                            <i class="fas fa-book"></i>
                            <span>${prova.conteudo || 'Conteúdo não especificado'}</span>
                        </div>
                        <div class="prova-info-item">
                            <i class="fas fa-graduation-cap"></i>
                            <span>${prova.turma?.nome || prova.turma?.disciplina || 'Turma não especificada'}</span>
                        </div>
                        <div class="prova-info-item">
                            <i class="fas fa-question-circle"></i>
                            <span>${prova.quantidadeQuestoes || '?'} questões</span>
                        </div>
                    </div>
                    <div class="prova-actions">
                        <button class="btn-sair-prova" onclick="verDetalhesCancelamentoCompleto('${prova._id}')">
                            <i class="fas fa-info-circle"></i> Ver Detalhes
                        </button>
                    </div>
                </div>
            `;
        }).join('');
    }
}

// Função para gerar card de prova - VERSÃO COM DADOS DO LOG
function gerarCardProva(prova, isCancelada) {
    const dataLimite = prova.dataLimite ? 
        new Date(prova.dataLimite).toLocaleDateString('pt-BR', {
            day: '2-digit',
            month: '2-digit',
            year: 'numeric'
        }) : 'Sem data limite';
    
    let isViolacao = false;
    let motivoExibicao = prova.motivoCancelamento || 'Prova cancelada';
    
    if (isCancelada) {
        isViolacao = detectarTipoCancelamento(prova);
        
        if (isViolacao) {
            motivoExibicao = prova.motivoCancelamento || 'Prova cancelada por violação das regras';
        } else {
            motivoExibicao = prova.motivoCancelamento || 'Prazo de entrega expirado';
        }
    }
    
    let statusText, statusColor, borderColor, backgroundColor, iconeStatus;
    
    if (isCancelada) {
        if (isViolacao) {
            statusText = 'CANCELADA - VIOLAÇÃO';
            statusColor = '#dc2626';
            borderColor = '#dc2626';
            backgroundColor = '#fef2f2';
            iconeStatus = '<i class="fas fa-user-slash"></i>';
        } else {
            statusText = 'CANCELADA - PRAZO';
            statusColor = '#ef4444';
            borderColor = '#ef4444';
            backgroundColor = '#fff7ed';
            iconeStatus = '<i class="fas fa-clock"></i>';
        }
    } else if (prova.status === 'aguardando_correcao') {
        statusText = 'AGUARDANDO CORREÇÃO';
        statusColor = '#f59e0b';
        borderColor = '#f59e0b';
        backgroundColor = '';
        iconeStatus = '<i class="fas fa-hourglass-half"></i>';
    } else {
        statusText = 'CONCLUÍDA';
        statusColor = '#6b7280';
        borderColor = '#6b7280';
        backgroundColor = '';
        iconeStatus = '<i class="fas fa-check-circle"></i>';
    }
    
    let botaoAcao = '';
    if (isCancelada) {
        botaoAcao = `
            <button class="btn-sair-prova" onclick="verDetalhesCancelamento('${prova._id || prova.id}')">
                <i class="fas fa-info-circle"></i> Ver Detalhes
            </button>
        `;
    } else if (prova.status === 'aguardando_correcao') {
        botaoAcao = `
            <button class="btn-iniciar-prova" style="background: #6b7280;" disabled>
                <i class="fas fa-hourglass-half"></i> Aguardando Correção
            </button>
        `;
    } else if (prova.nota !== null && prova.nota !== undefined) {
        botaoAcao = `
            <button class="btn-ver-resultado" onclick="verResultado('${prova._id || prova.id}')">
                <i class="fas fa-star"></i> Ver Nota: ${prova.nota.toFixed(1)}
            </button>
        `;
    } else {
        botaoAcao = `
            <button class="btn-iniciar-prova" style="background: #6b7280;" disabled>
                <i class="fas fa-hourglass-half"></i> Sem nota disponível
            </button>
        `;
    }
    
    const infoItems = [
        { icon: 'book', text: prova.conteudo || 'Conteúdo não especificado' },
        { icon: 'graduation-cap', text: prova.turma?.nome || prova.turma?.disciplina || 'Turma não especificada' },
        { icon: 'question-circle', text: `${prova.quantidadeQuestoes || '?'} questões` }
    ];
    
    if (prova.duracao) {
        infoItems.push({ icon: 'clock', text: `${prova.duracao} min` });
    }
    
    if (prova.dataLimite) {
        infoItems.push({ icon: 'calendar-alt', text: `Até ${dataLimite}` });
    }
    
    return `
    <div class="prova-card ${isCancelada ? 'cancelada' : 'concluida'}" 
        style="border-left-color: ${borderColor}; ${backgroundColor ? 'background: ' + backgroundColor + ';' : ''}">
        <div class="prova-header">
            <h4 class="prova-titulo">${prova.titulo || 'Prova sem título'}</h4>
            <div style="display: flex; align-items: center; gap: 10px;">
                <span class="prova-status" 
                    style="background: ${isCancelada ? (isViolacao ? '#fee2e2' : '#fef3c7') : prova.status === 'aguardando_correcao' ? '#fef3c7' : '#f3f4f6'}; 
                            color: ${statusColor};
                            border: 1px solid ${statusColor}20;
                            padding: 5px 12px;
                            border-radius: 20px;
                            font-size: 0.8rem;
                            font-weight: bold;
                            display: flex;
                            align-items: center;
                            gap: 5px;">
                    ${iconeStatus}
                    ${statusText}
                </span>
            </div>
        </div>
        <div class="prova-info">
            ${infoItems.map(item => `
                <div class="prova-info-item">
                    <i class="fas fa-${item.icon}"></i>
                    <span>${item.text}</span>
                </div>
            `).join('')}
        </div>
        <div class="prova-actions">
            ${botaoAcao}
        </div>
        ${isCancelada ? `
        <div style="margin-top: 10px; padding: 8px; background: #fee2e2; border-radius: 6px; border: 1px solid #fecaca;">
            <div style="display: flex; align-items: center; gap: 5px; color: #dc2626;">
                <i class="fas fa-exclamation-circle"></i>
                <strong>Prova Cancelada</strong>
            </div>
            <div style="font-size: 0.85rem; margin-top: 5px; color: #7f1d1d;">
                Clique em "Ver Detalhes" para mais informações
            </div>
        </div>
        ` : ''}
    </div>
    `;
}

// ============ FUNÇÃO PARA ATUALIZAR LISTA DE PROVAS DO ALUNO ============
function atualizarListaProvas(elementId, provas, tipo) {
    const container = document.getElementById(elementId);
    
    if (!provas || provas.length === 0) {
        container.innerHTML = `
            <div class="empty-state">
                <i class="fas fa-${tipo === 'pendente' ? 'check-circle' : 'file'}"></i>
                <h3>${tipo === 'pendente' ? 'Nenhuma prova pendente' : 'Nenhuma prova concluída'}</h3>
                <p>${tipo === 'pendente' ? 'Todas as provas foram concluídas' : 'Você ainda não realizou nenhuma prova'}</p>
            </div>
        `;
        return;
    }
    
    container.innerHTML = provas.map(prova => {
        const isAdaptada = 
            prova.adaptada === true || 
            prova.adaptada === 'true' || 
            prova.tipoProva === 'adaptada' ||
            prova.tipoProva?.toLowerCase() === 'adaptada' ||
            prova.alternativas === 3 ||
            false;
        
        const alternativas = isAdaptada ? 3 : (prova.alternativas || 5);
        
        const badgeAdaptada = isAdaptada ? `
            <span style="
                background: linear-gradient(135deg, #2563eb, #1e40af);
                color: white;
                padding: 4px 12px;
                border-radius: 20px;
                font-size: 0.75rem;
                font-weight: 600;
                display: inline-flex;
                align-items: center;
                gap: 6px;
                margin-left: 10px;
                border: 1px solid rgba(255,255,255,0.2);
                box-shadow: 0 2px 4px rgba(0,0,0,0.1);
            ">
                <i class="fas fa-universal-access"></i>
                Adaptada (${alternativas} alternativas)
            </span>
        ` : '';
        
        const cardStyle = isAdaptada ? 
            'border-left: 4px solid #2563eb; background: linear-gradient(to right, #f0f9ff, white);' : 
            'border-left: 4px solid #4f46e5; background: white;';
        
        const dataLimite = prova.dataLimite ? 
            new Date(prova.dataLimite).toLocaleDateString('pt-BR', {
                day: '2-digit',
                month: '2-digit',
                year: 'numeric',
            }) : 'Sem data limite';
        
        let tempoInfo = '';
        if (prova.dataLimite) {
            const dataLimiteObj = new Date(prova.dataLimite);
            const hoje = new Date();
            
            const hojeSemHora = new Date(hoje.getFullYear(), hoje.getMonth(), hoje.getDate());
            const dataLimiteSemHora = new Date(dataLimiteObj.getFullYear(), dataLimiteObj.getMonth(), dataLimiteObj.getDate());
            
            const diffMs = dataLimiteSemHora - hojeSemHora;
            const diffDias = Math.floor(diffMs / (1000 * 60 * 60 * 24));
            
            if (diffDias === 0) {
                tempoInfo = `⏰ <span style="color: #dc2626; font-weight: bold;">HOJE</span>`;
            } else if (diffDias === 1) {
                tempoInfo = `⏰ <span style="color: #f59e0b;">Amanhã</span>`;
            } else if (diffDias > 1 && diffDias <= 7) {
                tempoInfo = `⏰ <span style="color: #f59e0b;">Faltam ${diffDias} dias</span>`;
            } else if (diffDias > 7) {
                tempoInfo = `⏰ <span style="color: #10b981;">Faltam ${diffDias} dias</span>`;
            }
        }
        
        let horarioStatus = '';
        let horarioColor = '#6b7280';
        let horarioIcon = 'clock';
        let horarioText = '';
        let botaoDesabilitado = false;
        let mensagemBotao = '';

        if (prova.horarioInicio && prova.horarioTermino) {
            const agora = new Date();
            
            let ano, mes, dia;
            
            if (prova.dataLimite) {
                const dataLimite = new Date(prova.dataLimite);
                ano = dataLimite.getFullYear();
                mes = String(dataLimite.getMonth() + 1).padStart(2, '0');
                dia = String(dataLimite.getDate()).padStart(2, '0');
            } else {
                ano = agora.getFullYear();
                mes = String(agora.getMonth() + 1).padStart(2, '0');
                dia = String(agora.getDate()).padStart(2, '0');
            }
            
            const inicioProva = new Date(`${ano}-${mes}-${dia}T${prova.horarioInicio}:00`);
            const terminoProva = new Date(`${ano}-${mes}-${dia}T${prova.horarioTermino}:00`);
            
            console.log('📅 VERIFICAÇÃO:', {
                dataProva: `${ano}-${mes}-${dia}`,
                inicio: inicioProva.toLocaleString('pt-BR'),
                termino: terminoProva.toLocaleString('pt-BR'),
                agora: agora.toLocaleString('pt-BR')
            });
            
            if (agora < inicioProva) {
                const diffMs = inicioProva - agora;
                const dias = Math.floor(diffMs / (1000 * 60 * 60 * 24));
                const horas = Math.floor((diffMs % (1000 * 60 * 60 * 24)) / (1000 * 60 * 60));
                const minutos = Math.floor((diffMs % (1000 * 60 * 60)) / (1000 * 60));
                
                horarioColor = '#f59e0b';
                horarioIcon = 'hourglass-start';
                
                if (dias > 0) {
                    horarioText = `⏰ Inicia em ${dias}d ${horas}h ${minutos}min`;
                    mensagemBotao = `Disponível em ${dias}d ${horas}h ${minutos}min`;
                } else if (horas > 0) {
                    horarioText = `⏰ Inicia em ${horas}h ${minutos}min`;
                    mensagemBotao = `Disponível em ${horas}h ${minutos}min`;
                } else {
                    horarioText = `⏰ Inicia em ${minutos}min`;
                    mensagemBotao = `Disponível em ${minutos}min`;
                }
                
                botaoDesabilitado = true;
                
            } else if (agora >= inicioProva && agora <= terminoProva) {
                const diffMs = terminoProva - agora;
                const horas = Math.floor(diffMs / (1000 * 60 * 60));
                const minutos = Math.floor((diffMs % (1000 * 60 * 60)) / (1000 * 60));
                
                horarioColor = '#10b981';
                horarioIcon = 'play-circle';
                
                if (horas > 0) {
                    horarioText = `✅ Termina em ${horas}h ${minutos}min`;
                } else {
                    horarioText = `✅ Termina em ${minutos}min`;
                }
                
                botaoDesabilitado = false;
                
            } else {
                horarioColor = '#ef4444';
                horarioIcon = 'ban';
                horarioText = '❌ Horário encerrado';
                mensagemBotao = 'Horário encerrado';
                botaoDesabilitado = true;
            }
        }

        const provaCancelada = prova.cancelada === true || prova.motivoCancelamento || 
                            prova.status === 'cancelada' || 
                            (prova.status === 'finalizada' && prova.nota === 0 && prova.motivoCancelamento);
        
        let statusClass = 'pendente';
        let statusText = 'PENDENTE';
        let statusColor = '#f59e0b';
        
        if (tipo === 'concluida') {
            if (provaCancelada) {
                statusClass = 'cancelada';
                statusText = 'CANCELADA';
                statusColor = '#ef4444';
            } else if (prova.status === 'aguardando_correcao') {
                statusClass = 'pendente';
                statusText = 'AGUARDANDO CORREÇÃO';
                statusColor = '#f59e0b';
            } else if (prova.status === 'concluida' || prova.status === 'finalizada' || prova.status === 'corrigida') {
                statusClass = 'concluida';
                statusText = 'CONCLUÍDA';
                statusColor = '#6b7280';
            }
        } else if (tipo === 'pendente') {
            if (provaCancelada) {
                statusClass = 'cancelada';
                statusText = 'CANCELADA';
                statusColor = '#ef4444';
            } else {
                statusClass = 'pendente';
                statusText = 'PENDENTE';
                statusColor = '#f59e0b';
            }
        }

        let horarioInfo = '';
        if (prova.horarioInicio && prova.horarioTermino) {
            const agora = new Date();
            
            let ano, mes, dia;
            
            if (prova.dataLimite) {
                const dataLimite = new Date(prova.dataLimite);
                ano = dataLimite.getFullYear();
                mes = String(dataLimite.getMonth() + 1).padStart(2, '0');
                dia = String(dataLimite.getDate()).padStart(2, '0');
            } else {
                ano = agora.getFullYear();
                mes = String(agora.getMonth() + 1).padStart(2, '0');
                dia = String(agora.getDate()).padStart(2, '0');
            }
            
            const inicioProva = new Date(`${ano}-${mes}-${dia}T${prova.horarioInicio}:00`);
            const terminoProva = new Date(`${ano}-${mes}-${dia}T${prova.horarioTermino}:00`);
            
            if (agora >= inicioProva && agora <= terminoProva) {
                const minutosRestantes = Math.floor((terminoProva - agora) / (1000 * 60));
                horarioInfo = `<span style="color: #10b981; font-size: 0.9rem;">
                    ⏰ Disponível agora (termina em ${minutosRestantes} min)
                </span>`;
            } else if (agora < inicioProva) {
                const minutosRestantes = Math.floor((inicioProva - agora) / (1000 * 60));
                horarioInfo = `<span style="color: #f59e0b; font-size: 0.9rem;">
                    ⏰ Disponível às ${prova.horarioInicio} (${minutosRestantes > 60 ? 
                        Math.floor(minutosRestantes/60) + 'h' : 
                        minutosRestantes + 'min'})
                </span>`;
            } else {
                horarioInfo = `<span style="color: #ef4444; font-size: 0.9rem;">
                    ⏰ Horário encerrado
                </span>`;
            }
        }
        
        let botaoAcao = '';
        
        if (tipo === 'pendente') {
            
            if (botaoDesabilitado) {
                botaoAcao = `
                    <button class="btn-iniciar-prova" style="background: #6b7280;" disabled>
                        <i class="fas ${horarioIcon}"></i> ${mensagemBotao || horarioText}
                    </button>
                `;
            } else {
                botaoAcao = `
                    <button class="btn-iniciar-prova" onclick="selecionarProva('${prova._id || prova.id}')" 
                        style="background: ${isAdaptada ? 'linear-gradient(135deg, #2563eb, #1e40af)' : 'linear-gradient(135deg, #4f46e5, #3730a3)'};">
                        <i class="fas ${horarioIcon}"></i> 
                        ${isAdaptada ? 'Iniciar Prova Adaptada' : 'Iniciar Prova'}
                    </button>
                `;
            }
        } else if (tipo === 'concluida') {
            if (provaCancelada) {
                botaoAcao = `
                    <button class="btn-sair-prova" onclick="verDetalhesCancelamento('${prova._id || prova.id}')">
                        <i class="fas fa-info-circle"></i> Ver Detalhes
                    </button>
                    ${prova.nota !== undefined ? `
                    <div style="margin-top: 10px; padding: 8px; background: #fee2e2; border-radius: 6px; border-left: 3px solid #ef4444;">
                        <strong style="color: #ef4444;">Nota: ${prova.nota.toFixed(1)}</strong>
                    </div>
                    ` : ''}
                `;
            } else if (prova.status === 'aguardando_correcao') {
                botaoAcao = `
                    <button class="btn-iniciar-prova" style="background: #6b7280;" disabled>
                        <i class="fas fa-hourglass-half"></i> Aguardando Correção
                    </button>
                `;
            } else if (prova.nota !== null && prova.nota !== undefined) {
                botaoAcao = `
                    <button class="btn-ver-resultado" onclick="verResultado('${prova._id || prova.id}')">
                        <i class="fas fa-star"></i> Ver Nota: ${prova.nota.toFixed(1)}
                    </button>
                `;
            } else {
                botaoAcao = `
                    <button class="btn-iniciar-prova" style="background: #6b7280;" disabled>
                        <i class="fas fa-hourglass-half"></i> Sem nota disponível
                    </button>
                `;
            }
        }

        const infoHorarioDuracao = prova.horarioInicio && prova.horarioTermino ? `
            <div style="margin: 15px 0; padding: 12px; background: #f8fafc; border-radius: 8px; border: 1px solid #e5e7eb;">
                <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); gap: 15px;">
                    <div style="text-align: center;">
                        <div style="display: flex; align-items: center; justify-content: center; gap: 8px; margin-bottom: 5px; color: #4f46e5;">
                            <i class="far fa-clock"></i>
                            <strong>Horário</strong>
                        </div>
                        <div style="font-size: 0.9rem; color: #374151;">
                            ${prova.horarioInicio} às ${prova.horarioTermino}
                        </div>
                    </div>
                    
                    <div style="text-align: center;">
                        <div style="display: flex; align-items: center; justify-content: center; gap: 8px; margin-bottom: 5px; color: #10b981;">
                            <i class="fas fa-hourglass-half"></i>
                            <strong>Duração</strong>
                        </div>
                        <div style="font-size: 0.9rem; color: #374151;">
                            ${tempoLegivel(prova.duracaoMinutos || 60)}
                        </div>
                    </div>
                    
                    <div style="text-align: center;">
                        <div style="display: flex; align-items: center; justify-content: center; gap: 8px; margin-bottom: 5px; color: ${isAdaptada ? '#2563eb' : horarioColor};">
                            <i class="fas fa-${isAdaptada ? 'universal-access' : horarioIcon}"></i>
                            <strong>${isAdaptada ? 'Acessibilidade' : 'Status'}</strong>
                        </div>
                        <div style="font-size: 0.9rem; color: ${isAdaptada ? '#2563eb' : horarioColor}; font-weight: 500;">
                            ${isAdaptada ? `${alternativas} alternativas` : horarioText}
                        </div>
                    </div>
                </div>
            </div>
        ` : '';
        
        return `
        <div class="prova-card ${tipo}" style="${cardStyle} border-left-color: ${isAdaptada ? '#2563eb' : statusColor}; ${provaCancelada ? 'background: #fef2f2;' : ''}">
            <div class="prova-header">
                <h4 class="prova-titulo" style="display: flex; align-items: center; flex-wrap: wrap; gap: 8px;">
                    ${prova.titulo || 'Prova sem título'}
                    ${badgeAdaptada}
                </h4>
                <div style="display: flex; align-items: center; gap: 10px;">
                    ${tempoInfo ? `<span style="font-size: 0.8rem; font-weight: 600;">${tempoInfo}</span>` : ''}
                    <span class="prova-status status-${statusClass}" 
                        style="background: ${statusClass === 'pendente' ? '#fef3c7' : statusClass === 'concluida' ? '#f3f4f6' : '#fee2e2'}; 
                                color: ${statusColor};">
                        ${statusText}
                    </span>
                </div>
            </div>
            
            ${infoHorarioDuracao}
            
            <div class="prova-info">
                <div class="prova-info-item">
                    <i class="fas fa-book"></i>
                    <span>${prova.conteudo || 'Conteúdo não especificado'}</span>
                </div>
                <div class="prova-info-item">
                    <i class="fas fa-graduation-cap"></i>
                    <span>${prova.turma?.nome || prova.turma?.disciplina || 'Turma não especificada'}</span>
                </div>
                <div class="prova-info-item">
                    <i class="fas fa-question-circle"></i>
                    <span>${prova.quantidadeQuestoes || '?'} questões</span>
                </div>
                ${isAdaptada ? `
                <div class="prova-info-item">
                    <i class="fas fa-list-ol" style="color: #2563eb;"></i>
                    <span><strong>${alternativas}</strong> alternativas por questão</span>
                </div>
                ` : ''}
                ${prova.dataLimite ? `
                <div class="prova-info-item">
                    <i class="fas fa-calendar-alt"></i>
                    <span>Data limite: ${dataLimite}</span>
                </div>
                ` : ''}
                <div class="prova-info-item">
                    <i class="fas fa-calendar-week" style="color: ${prova.periodo === '1' ? '#10b981' : 
                                                            prova.periodo === '2' ? '#f59e0b' : 
                                                            prova.periodo === '3' ? '#8b5cf6' : 
                                                            prova.periodo === '4' ? '#ef4444' : '#6b7280'};"></i>
                    <span>${prova.periodo ? prova.periodo + 'º Período' : '1º Período'}</span>
                </div>
            </div>
            
            <div class="prova-actions">
                ${botaoAcao}
            </div>
            
            ${isAdaptada ? `
            <div style="margin-top: 15px; padding: 10px; background: #dbeafe; border-radius: 6px; border-left: 3px solid #2563eb;">
                <div style="display: flex; align-items: center; gap: 8px; color: #1e40af;">
                    <i class="fas fa-info-circle"></i>
                    <span style="font-size: 0.85rem;">
                        <strong>Prova adaptada exclusiva:</strong> Criada especialmente para alunos com necessidades de acessibilidade. 
                        Possui ${alternativas} alternativas por questão e recursos visuais otimizados.
                    </span>
                </div>
            </div>
            ` : ''}
            
            ${provaCancelada ? `
            <div style="margin-top: 10px; padding: 8px; background: #fee2e2; border-radius: 6px; border: 1px solid #fecaca;">
                <div style="display: flex; align-items: center; gap: 5px; color: #dc2626;">
                    <i class="fas fa-exclamation-circle"></i>
                    <strong>Prova Cancelada</strong>
                </div>
                <div style="font-size: 0.85rem; margin-top: 5px; color: #7f1d1d;">
                    Clique em "Ver Detalhes" para mais informações
                </div>
            </div>
            ` : ''}
        </div>
        `;
    }).join('');
}