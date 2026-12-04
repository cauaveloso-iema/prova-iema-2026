// frontend/js/professor/provas-correcao.js (com suporte a discursivas)

// ============================================
// HELPERS
// ============================================
function _pcStripHtml(html) {
    if (!html) return '';
    return String(html).replace(/<[^>]*>/g, '').replace(/&nbsp;/g, ' ').trim();
}

function _pcIsDiscursiva(q) {
    return q && q.tipo === 'discursiva';
}

function _pcLetraDoIndice(i) {
    return String.fromCharCode(65 + i);
}

// ============================================
// GERAR PROVA CORRIGIDA
// ============================================
window.gerarProvaCorrigida = async function(provaId, alunoId, alunoNome) {
    try {
        const token = localStorage.getItem('auth_token');
        
        console.log(`📝 Gerando prova corrigida: Prova ${provaId}, Aluno ${alunoNome}`);
        
        const modalContent = `
            <div style="padding: 40px; text-align: center;">
                <i class="fas fa-spinner fa-spin" style="font-size: 2rem; color: #f59e0b; margin-bottom: 15px;"></i>
                <h3 style="color: #4b5563; margin-bottom: 10px;">Gerando Prova Corrigida...</h3>
                <p style="color: #6b7280;">Buscando gabarito e respostas do aluno...</p>
            </div>
        `;
        
        let modal = document.getElementById('modalProvaCorrigida');
        if (!modal) {
            modal = document.createElement('div');
            modal.className = 'modal';
            modal.id = 'modalProvaCorrigida';
            modal.innerHTML = `
                <div class="modal-content modal-prova-corrigida">
                    <div class="modal-header">
                        <h3 style="margin: 0; color: var(--gray-800); display: flex; align-items: center; gap: 10px;">
                            <i class="fas fa-file-check" style="color: #f59e0b;"></i> Prova Corrigida
                        </h3>
                        <button class="modal-close" onclick="fecharModal('modalProvaCorrigida')">&times;</button>
                    </div>
                    <div id="provaCorrigidaConteudo" class="prova-corrigida-container">
                        ${modalContent}
                    </div>
                </div>
            `;
            document.body.appendChild(modal);
        } else {
            document.getElementById('provaCorrigidaConteudo').innerHTML = modalContent;
        }
        
        modal.style.display = 'flex';
        
        // Variáveis globais (presumindo que existam no escopo)
        window.provaParaCorrigir = provaId;
        window.alunoParaCorrigir = alunoId;
        window.alunoNomeParaCorrigir = alunoNome;
        
        // ---- Carrega a prova (gabarito) ----
        const respostaProva = await fetch(`/api/provas/${provaId}`, {
            headers: { 'Authorization': `Bearer ${token}` }
        });
        
        if (!respostaProva.ok) {
            throw new Error(`Erro ${respostaProva.status}: Não foi possível carregar a prova`);
        }
        
        const dadosProva = await respostaProva.json();
        
        if (!dadosProva.success) {
            throw new Error(dadosProva.error || 'Erro ao carregar dados da prova');
        }
        
        // ---- Monta gabarito respeitando tipo (COM PESO/VALOR) ----
        window.gabaritoProva = {
            titulo: dadosProva.prova.titulo,
            temDiscursivas: !!dadosProva.prova.temDiscursivas || dadosProva.questoes.some(_pcIsDiscursiva),
            questoes: dadosProva.questoes.map((q, index) => {
                const valor = Number(q.valor) || (q.tipo === 'discursiva' ? (q.pontuacaoMaxima || 10) : 1);
                const base = {
                    id: q.id,
                    numero: index + 1,
                    tipo: q.tipo || 'multipla_escolha',
                    pergunta: q.pergunta,
                    explicacao: q.explicacao,
                    valor: valor
                };
                
                if (_pcIsDiscursiva(q)) {
                    base.respostaEsperada = q.respostaEsperada || '';
                    base.palavrasChave = q.palavrasChave || [];
                    base.pontuacaoMaxima = q.pontuacaoMaxima || 10;
                    base.linhasResposta = q.linhasResposta || 8;
                } else {
                    base.opcoes = q.opcoes;
                    base.respostaCorreta = q.respostaCorreta;
                    base.respostaCorretaLetra = _pcLetraDoIndice(q.respostaCorreta);
                }
                return base;
            })
        };
        
        // ---- Carrega respostas do aluno ----
        let respostasEncontradas = null;
        let resultadoDetalhado = null;
        
        const respostaResultado = await fetch(`/api/provas/${provaId}/resultados?alunoId=${alunoId}`, {
            headers: { 'Authorization': `Bearer ${token}` }
        });
        
        if (respostaResultado.ok) {
            const dadosResultado = await respostaResultado.json();
            if (dadosResultado.success && dadosResultado.resultados && dadosResultado.resultados.length > 0) {
                const resultadoAluno = dadosResultado.resultados.find(r =>
                    r.alunoId === alunoId || (r.userId && r.userId.toString() === alunoId)
                );
                if (resultadoAluno && resultadoAluno.respostas) {
                    respostasEncontradas = resultadoAluno.respostas;
                    resultadoDetalhado = resultadoAluno.resultadoDetalhado || null;
                    window.notaMetaCorrigida = resultadoAluno.nota != null ? Number(resultadoAluno.nota) : null;
                    window.notaLiberadaCorrigida = resultadoAluno.notaLiberada || resultadoAluno.notaManualLiberada || false;
                }
            }
        }
        
        if (!respostasEncontradas) {
            try {
                const respostaProvaRealizada = await fetch(`/api/provas/${provaId}/correcao`, {
                    headers: { 'Authorization': `Bearer ${token}` }
                });
                if (respostaProvaRealizada.ok) {
                    const dadosCorrecao = await respostaProvaRealizada.json();
                    if (dadosCorrecao.success && dadosCorrecao.alunos) {
                        const provaAluno = dadosCorrecao.alunos.find(a => a.alunoId === alunoId);
                        if (provaAluno && provaAluno.respostas) {
                            respostasEncontradas = provaAluno.respostas;
                            resultadoDetalhado = provaAluno.resultadoDetalhado || null;
                        }
                    }
                }
            } catch (error) {
                console.warn('Não foi possível buscar na rota de correção:', error.message);
            }
        }
        
        if (!respostasEncontradas) {
            throw new Error('Não foi possível encontrar as respostas do aluno');
        }
        
        window.respostasAluno = respostasEncontradas;
        
        const provaCorrigidaHTML = criarHTMLProvaCorrigida(
            window.gabaritoProva,
            window.respostasAluno,
            alunoNome,
            resultadoDetalhado
        );
        
        document.getElementById('provaCorrigidaConteudo').innerHTML = provaCorrigidaHTML;
        
        console.log('✅ Prova corrigida gerada com sucesso');
        
    } catch (error) {
        console.error('❌ Erro ao gerar prova corrigida:', error);
        
        const errorHTML = `
            <div style="padding: 40px; text-align: center;">
                <i class="fas fa-exclamation-triangle" style="font-size: 3rem; color: #ef4444; margin-bottom: 15px;"></i>
                <h3 style="color: #7f1d1d; margin-bottom: 10px;">Erro ao Gerar Prova Corrigida</h3>
                <p style="color: #6b7280; margin-bottom: 20px;">${error.message}</p>
                <div style="display: flex; gap: 10px; justify-content: center;">
                    <button onclick="fecharModal('modalProvaCorrigida')" style="padding: 10px 20px; background: #4f46e5; color: white; border: none; border-radius: 6px; cursor: pointer; font-weight: 600;">
                        Fechar
                    </button>
                    <button onclick="gerarProvaCorrigida('${provaId}', '${alunoId}', '${(alunoNome || 'Aluno').replace(/'/g, "\\'")}')" style="padding: 10px 20px; background: #f59e0b; color: white; border: none; border-radius: 6px; cursor: pointer; font-weight: 600;">
                        Tentar Novamente
                    </button>
                </div>
            </div>
        `;
        
        document.getElementById('provaCorrigidaConteudo').innerHTML = errorHTML;
    }
};

// ============================================
// HTML DA PROVA CORRIGIDA
// ============================================
function criarHTMLProvaCorrigida(gabarito, respostas, alunoNome, resultadoDetalhado) {
    let acertosMC = 0;
    let totalMC = 0;
    let somaNotaDiscursivas = 0;
    let totalDiscursivas = 0;
    let discursivasCorrigidas = 0;
    const questoesCorrigidas = [];

    // --- Soma dos pesos (para nota ponderada) ---
    let pesoTotal = 0;
    let pesoAcertosMC = 0;
    let pesoDiscursivasObtido = 0;
    let pesoDiscursivasTotal = 0;

    gabarito.questoes.forEach(q => {
        pesoTotal += Number(q.valor) || 0;
    });

    gabarito.questoes.forEach((questao, index) => {
        const respostaAluno = respostas[index];
        const pesoQuestao = Number(questao.valor) || 0;
        
        // ============ DISCURSIVA ============
        if (questao.tipo === 'discursiva') {
            totalDiscursivas++;
            
            const det = (resultadoDetalhado || []).find(d =>
                (d.questaoId && String(d.questaoId) === String(questao.id)) ||
                (d.tipo === 'discursiva' && d.questaoNumero === questao.numero)
            );
            
            const corrigida = det && det.corrigida;
            const pontuacaoObtida = corrigida ? (det.pontuacaoObtida || 0) : null;
            const pontuacaoMaxima = questao.pontuacaoMaxima || 10;
            
            if (corrigida) {
                discursivasCorrigidas++;
                somaNotaDiscursivas += (pontuacaoObtida / pontuacaoMaxima);
                pesoDiscursivasObtido += (pontuacaoObtida / pontuacaoMaxima) * pesoQuestao;
            }
            pesoDiscursivasTotal += pesoQuestao;
            
            questoesCorrigidas.push({
                tipo: 'discursiva',
                numero: questao.numero,
                id: questao.id,
                pergunta: questao.pergunta,
                respostaTexto: typeof respostaAluno === 'string' ? respostaAluno : (respostaAluno || ''),
                respostaEsperada: questao.respostaEsperada || '',
                palavrasChave: questao.palavrasChave || [],
                pontuacaoMaxima,
                pontuacaoObtida,
                corrigida,
                observacaoProfessor: det ? det.observacaoProfessor : '',
                sugestaoIA: det ? det.sugestaoIA : null,
                explicacao: questao.explicacao,
                valor: pesoQuestao
            });
            return;
        }
        
        // ============ MÚLTIPLA ESCOLHA ============
        totalMC++;
        const respostaAlunoLetra = respostaAluno
            ? (typeof respostaAluno === 'string' ? respostaAluno.toUpperCase().trim() : null)
            : null;
        const respostaCorretaLetra = questao.respostaCorretaLetra;
        const isCorreta = respostaAlunoLetra === respostaCorretaLetra;
        
        if (isCorreta) {
            acertosMC++;
            pesoAcertosMC += pesoQuestao;
        }
        
        let textoRespostaAluno = 'Não respondida';
        if (respostaAlunoLetra) {
            const indiceResposta = respostaAlunoLetra.charCodeAt(0) - 65;
            if (questao.opcoes && questao.opcoes[indiceResposta]) {
                textoRespostaAluno = questao.opcoes[indiceResposta];
            } else {
                textoRespostaAluno = `Opção ${respostaAlunoLetra} (não encontrada)`;
            }
        }
        
        const textoRespostaCorreta = questao.opcoes ? questao.opcoes[questao.respostaCorreta] : '';
        
        questoesCorrigidas.push({
            tipo: 'multipla_escolha',
            numero: questao.numero,
            id: questao.id,
            pergunta: questao.pergunta,
            respostaAluno: respostaAlunoLetra,
            textoRespostaAluno,
            respostaCorreta: respostaCorretaLetra,
            textoRespostaCorreta,
            isCorreta,
            explicacao: questao.explicacao,
            valor: pesoQuestao
        });
    });
    
    // ---- Cálculo da nota (ponderada por peso) ----
    const N = gabarito.questoes.length || 1;
    let notaTotal = 0;
    let notaFinal = null;
    let podeCalcularNota = false;
    
    if (pesoTotal > 0) {
        // Nota ponderada: (soma dos pesos acertados + pesos proporcionais das discursivas) / peso total * 10
        const pesoObtido = pesoAcertosMC + pesoDiscursivasObtido;
        notaTotal = Math.min(10, (pesoObtido / pesoTotal) * 10);
        
        const todasCorrigidas = totalDiscursivas === 0 || discursivasCorrigidas === totalDiscursivas;
        if (todasCorrigidas) {
            notaFinal = notaTotal;
            podeCalcularNota = true;
        }
    } else {
        // Fallback antigo (sem pesos definidos)
        const fatia = 10 / N;
        const notaAutomatica = acertosMC * fatia;
        const notaDiscursivasEscalada = somaNotaDiscursivas * fatia;
        notaTotal = Math.min(10, notaAutomatica + notaDiscursivasEscalada);
        
        const todasCorrigidas = totalDiscursivas === 0 || discursivasCorrigidas === totalDiscursivas;
        if (todasCorrigidas) {
            notaFinal = notaTotal;
            podeCalcularNota = true;
        }
    }
    
    // Se já existe nota meta (liberada pelo backend), usa ela
    if (window.notaMetaCorrigida != null && window.notaLiberadaCorrigida) {
        notaFinal = window.notaMetaCorrigida;
        podeCalcularNota = true;
    }
    
    const totalQuestoes = gabarito.questoes.length;
    const porcentagemAcertos = totalMC > 0 ? ((acertosMC / totalMC) * 100).toFixed(1) : '0.0';
    
    // ============ HEADER COM ESTATÍSTICAS ============
    let html = `
        <div class="correcao-stats">
            <div class="stat-item">
                <div class="stat-number" style="font-size: 1.4rem; text-overflow: ellipsis; overflow: hidden;">${alunoNome.split(' ')[0]}</div>
                <div class="stat-label">Aluno</div>
            </div>
            <div class="stat-item">
                <div class="stat-number">${acertosMC}/${totalMC || 0}</div>
                <div class="stat-label">MC Corretas</div>
            </div>
            ${totalDiscursivas > 0 ? `
            <div class="stat-item">
                <div class="stat-number">${discursivasCorrigidas}/${totalDiscursivas}</div>
                <div class="stat-label">Discursivas</div>
            </div>
            ` : ''}
            <div class="stat-item">
                <div class="stat-number">${porcentagemAcertos}%</div>
                <div class="stat-label">Taxa MC</div>
            </div>
            <div class="stat-item" style="border-left: 3px solid #e5e7eb; padding-left: 12px;">
                <div class="stat-number" style="font-size: 1rem; color: #6b7280;">${pesoTotal.toFixed(1)}</div>
                <div class="stat-label">Soma dos pesos</div>
            </div>
            <div class="stat-item destaque">
                <div class="stat-number">${podeCalcularNota ? notaFinal.toFixed(1) : '—'}</div>
                <div class="stat-label">${podeCalcularNota ? 'Nota Final' : 'Pendente'}</div>
            </div>
        </div>
        
        ${totalDiscursivas > 0 && discursivasCorrigidas < totalDiscursivas ? `
            <div style="background: #fef3c7; border-left: 4px solid #f59e0b; padding: 12px 16px; border-radius: 8px; margin-bottom: 20px; color: #92400e;">
                <i class="fas fa-exclamation-triangle"></i>
                <strong>Correção pendente:</strong> ${totalDiscursivas - discursivasCorrigidas} discursiva(s) ainda não foram corrigidas.
                <button onclick="abrirCorrecaoDiscursivas('${window.provaParaCorrigir}', '${window.alunoParaCorrigir}', '${alunoNome.replace(/'/g, "\\'")}')"
                        style="margin-left: 10px; padding: 6px 12px; background: #f59e0b; color: white; border: none; border-radius: 6px; cursor: pointer; font-weight: 600; font-size: 0.85rem;">
                    <i class="fas fa-pen"></i> Corrigir agora
                </button>
            </div>
        ` : ''}
        
        <div style="margin-bottom: 20px;">
            <h4 style="color: #4b5563; margin-bottom: 15px; display: flex; align-items: center; gap: 8px;">
                <i class="fas fa-list-check"></i> Correção Detalhada (${totalQuestoes} questões)
            </h4>
            <p style="color: #6b7280; font-size: 0.9rem; margin-bottom: 20px;">
                ${totalDiscursivas > 0
                    ? `Questões MC: ${totalMC} · Discursivas: ${totalDiscursivas} · Peso total: ${pesoTotal.toFixed(1)}`
                    : `Comparação entre as respostas do aluno e o gabarito oficial. Peso total: ${pesoTotal.toFixed(1)}`}
            </p>
        </div>
        
        <div id="questoesCorrigidas">
    `;
    
    // ============ RENDER DE CADA QUESTÃO ============
    questoesCorrigidas.forEach(q => {
        if (q.tipo === 'discursiva') {
            html += _pcRenderDiscursivaCorrigida(q);
        } else {
            html += _pcRenderMCCorrigida(q);
        }
    });
    
    html += `
        </div>
        
        <div class="correcao-actions">
            ${totalDiscursivas > 0 && discursivasCorrigidas < totalDiscursivas ? `
                <button class="btn-enviar-correcao" style="background: #f59e0b;"
                        onclick="abrirCorrecaoDiscursivas('${window.provaParaCorrigir}', '${window.alunoParaCorrigir}', '${alunoNome.replace(/'/g, "\\'")}')">
                    <i class="fas fa-pen-fancy"></i> Corrigir Discursivas
                </button>
            ` : `
                <button class="btn-enviar-correcao" onclick="enviarProvaCorrigida()">
                    <i class="fas fa-paper-plane"></i> Enviar para Aluno
                </button>
            `}
            <button class="btn-imprimir-correcao" onclick="imprimirProvaCorrigida()">
                <i class="fas fa-print"></i> Imprimir Correção
            </button>
        </div>
    `;
    
    return html;
}

// ============================================
// RENDER — MC corrigida
// ============================================
function _pcRenderMCCorrigida(q) {
    return `
        <div class="resposta-item ${q.isCorreta ? 'correta' : 'incorreta'}">
            <div class="questao-numero">
                <i class="fas ${q.isCorreta ? 'fa-check-circle' : 'fa-times-circle'}"></i>
                Questão ${q.numero}
                <span style="background: #e5e7eb; color: #374151; padding: 2px 8px; border-radius: 10px; font-size: 0.75rem; margin-left: 8px;">
                    Peso: ${q.valor.toFixed(1)}
                </span>
                <span class="badge-correcao ${q.isCorreta ? 'badge-corrigido' : 'badge-erro'}" style="margin-left: auto;">
                    ${q.isCorreta ? 'Correta' : 'Incorreta'}
                </span>
            </div>
            
            <div class="pergunta">${q.pergunta}</div>
            
            <div class="resposta-detalhes">
                <div class="resposta-info">
                    <h5><i class="fas fa-user-graduate"></i> Resposta do Aluno</h5>
                    <div class="resposta-texto aluno">${q.textoRespostaAluno}</div>
                    <small style="color: #6b7280;">Resposta do aluno: <strong>${q.respostaAluno || 'Não respondida'}</strong> · Correta: <strong>${q.respostaCorreta}</strong></small>
                </div>
                
                <div class="resposta-info">
                    <h5><i class="fas fa-check-circle"></i> Resposta Correta</h5>
                    <div class="resposta-texto ${q.isCorreta ? 'correta' : 'incorreta'}">${q.textoRespostaCorreta}</div>
                    <small style="color: #6b7280;">Opção correta: ${q.respostaCorreta} ${q.isCorreta ? `· +${q.valor.toFixed(1)} pts ponderados` : `· 0 / ${q.valor.toFixed(1)} pts`}</small>
                </div>
            </div>
            
            ${q.explicacao ? `
            <div class="explicacao">
                <h6><i class="fas fa-lightbulb"></i> Explicação</h6>
                <p>${q.explicacao}</p>
            </div>
            ` : ''}
        </div>
    `;
}

// ============================================
// RENDER — Discursiva corrigida
// ============================================
function _pcRenderDiscursivaCorrigida(q) {
    const statusBadge = !q.corrigida
        ? `<span class="badge-correcao badge-pendente" style="margin-left:auto;">
              <i class="fas fa-hourglass-half"></i> Aguardando correção
           </span>`
        : `<span class="badge-correcao badge-corrigido" style="margin-left:auto;">
              <i class="fas fa-check-circle"></i> ${q.pontuacaoObtida.toFixed(1)} / ${q.pontuacaoMaxima.toFixed(1)}
           </span>`;
    
    const palavras = q.palavrasChave && q.palavrasChave.length
        ? `<div style="margin-top: 8px; display: flex; flex-wrap: wrap; gap: 6px;">
              ${q.palavrasChave.map(p => `<span style="background: #eef2ff; color: #3730a3; border: 1px solid #c7d2fe; border-radius: 999px; padding: 2px 8px; font-size: 0.75rem;">${p}</span>`).join('')}
           </div>`
        : '';
    
    const ptsPonderados = q.corrigida
        ? `<span style="font-size: 0.75rem; color: #6b7280; margin-left: 8px;">+${((q.pontuacaoObtida / q.pontuacaoMaxima) * q.valor).toFixed(2)} pts ponderados</span>`
        : '';
    
    return `
        <div class="resposta-item discursiva ${q.corrigida ? 'correta' : 'pendente'}" style="border-left: 4px solid #f59e0b;">
            <div class="questao-numero">
                <i class="fas fa-pen-fancy" style="color: #f59e0b;"></i>
                Questão ${q.numero}
                <span style="background: #f59e0b; color: white; padding: 2px 8px; border-radius: 10px; font-size: 0.75rem; margin-left: 8px;">DISCURSIVA</span>
                <span style="background: #e5e7eb; color: #374151; padding: 2px 8px; border-radius: 10px; font-size: 0.75rem; margin-left: 4px;">
                    Peso: ${q.valor.toFixed(1)}
                </span>
                ${statusBadge}
            </div>
            
            <div class="pergunta">${q.pergunta}</div>
            
            <div style="margin-top: 15px;">
                <h5 style="margin-bottom: 6px; color: #4b5563; font-size: 0.9rem;">
                    <i class="fas fa-user-graduate"></i> Resposta do Aluno
                </h5>
                <div style="padding: 12px; background: #f9fafb; border: 1px solid #e5e7eb; border-radius: 6px; font-size: 0.9rem; line-height: 1.5; white-space: pre-wrap; min-height: 60px;">
                    ${q.respostaTexto && _pcStripHtml(q.respostaTexto).length > 0
                        ? q.respostaTexto
                        : '<em style="color:#9ca3af;">Não respondida</em>'}
                </div>
            </div>
            
            <div style="margin-top: 15px;">
                <h5 style="margin-bottom: 6px; color: #4b5563; font-size: 0.9rem;">
                    <i class="fas fa-check-double"></i> Resposta Esperada (modelo)
                </h5>
                <div style="padding: 12px; background: #fffbeb; border: 1px solid #fcd34d; border-radius: 6px; font-size: 0.9rem; line-height: 1.5;">
                    ${q.respostaEsperada || '<em style="color:#9ca3af;">Não definida</em>'}
                </div>
                ${palavras}
            </div>
            
            ${q.corrigida ? `
                <div style="margin-top: 12px; padding: 10px 12px; background: #f0fdf4; border-left: 3px solid #10b981; border-radius: 6px; font-size: 0.85rem; color: #065f46; display: flex; justify-content: space-between; align-items: center;">
                    <div>
                        <strong><i class="fas fa-check-circle"></i> Pontuação:</strong>
                        ${q.pontuacaoObtida.toFixed(1)} / ${q.pontuacaoMaxima.toFixed(1)}
                        ${ptsPonderados}
                    </div>
                </div>
            ` : ''}
            
            ${q.corrigida && q.observacaoProfessor ? `
                <div style="margin-top: 8px; padding: 10px 12px; background: #f0fdf4; border-left: 3px solid #10b981; border-radius: 6px; font-size: 0.85rem; color: #065f46;">
                    <strong><i class="fas fa-comment-dots"></i> Observação do professor:</strong>
                    ${q.observacaoProfessor}
                </div>
            ` : ''}
            
            ${q.sugestaoIA && !q.corrigida ? `
                <div style="margin-top: 12px; padding: 10px 12px; background: #eff6ff; border-left: 3px solid #3b82f6; border-radius: 6px; font-size: 0.8rem; color: #1e40af;">
                    <strong><i class="fas fa-robot"></i> Sugestão por palavras-chave:</strong>
                    ${q.sugestaoIA.pontuacao} ponto(s) — ${q.sugestaoIA.comentario || 'revisar'}
                </div>
            ` : ''}
            
            ${q.explicacao ? `
            <div class="explicacao" style="margin-top: 12px;">
                <h6><i class="fas fa-lightbulb"></i> Critérios de correção</h6>
                <p>${q.explicacao}</p>
            </div>
            ` : ''}
        </div>
    `;
}

// ============================================
// CORREÇÃO DE DISCURSIVAS
// ============================================
window.abrirCorrecaoDiscursivas = async function(provaId, alunoId, alunoNome) {
    try {
        const token = localStorage.getItem('auth_token');
        
        // Busca resultado detalhado para saber o que já foi corrigido
        const response = await fetch(`/api/provas/${provaId}/resultados?alunoId=${alunoId}`, {
            headers: { 'Authorization': `Bearer ${token}` }
        });
        
        if (!response.ok) throw new Error('Erro ao buscar resultado do aluno');
        
        const data = await response.json();
        const resultado = (data.resultados || [])[0];
        
        if (!resultado) throw new Error('Resultado do aluno não encontrado');
        
        const detalhado = resultado.resultadoDetalhado || [];
        const discursivas = detalhado.filter(d => d.tipo === 'discursiva');
        
        if (discursivas.length === 0) {
            if(typeof mostrarAlerta === 'function') mostrarAlerta('mostrarAlertaGeralMinhasProvas', '⚠️ Esta prova não possui questões discursivas.', 'info');
            return;
        }
        
        // ---- Carrega a prova para obter o peso real de cada questão ----
        const provaResp = await fetch(`/api/provas/${provaId}`, {
            headers: { 'Authorization': `Bearer ${token}` }
        });
        if (!provaResp.ok) throw new Error('Erro ao carregar dados da prova');
        const provaData = await provaResp.json();
        if (!provaData.success) throw new Error(provaData.error || 'Erro ao carregar prova');
        
        // Mapas por ID e por NÚMERO (fallback robusto)
        const mapPesoPorId = {};
        const mapPesoPorNumero = {};
        const mapPontMaxPorId = {};
        const mapPontMaxPorNumero = {};
        
        (provaData.questoes || []).forEach((q, idx) => {
            const id = String(q.id);
            const numero = Number(q.numero) || (idx + 1);
            const ehDisc = q.tipo === 'discursiva';
            
            // Na opção B, o "valor" é o peso real (teto de pontos da discursiva)
            const peso = Number(q.valor) || (ehDisc ? (q.pontuacaoMaxima || 10) : 1);
            const pontMaxOriginal = ehDisc ? (q.pontuacaoMaxima || 10) : null;
            
            mapPesoPorId[id] = peso;
            mapPontMaxPorId[id] = pontMaxOriginal;
            
            if (ehDisc) {
                mapPesoPorNumero[numero] = peso;
                mapPontMaxPorNumero[numero] = pontMaxOriginal;
            }
        });
        
        // Resolução do PESO (que agora será o TETO do input)
        const resolverPeso = (d) => {
            const byId = mapPesoPorId[String(d.questaoId)];
            if (byId != null) return byId;
            const byNum = mapPesoPorNumero[Number(d.questaoNumero)];
            if (byNum != null) return byNum;
            return d.pontuacaoMaxima || 10;
        };
        
        let modal = document.getElementById('modalCorrecaoDiscursivas');
        if (!modal) {
            modal = document.createElement('div');
            modal.className = 'modal';
            modal.id = 'modalCorrecaoDiscursivas';
            document.body.appendChild(modal);
        }
        
        const questoesHTML = discursivas.map((d, i) => {
            const corrigida = d.corrigida;
            
            // OPÇÃO B: O teto (max) é o próprio peso da questão
            const max = resolverPeso(d); 
            const peso = max; 
            
            const obtida = d.pontuacaoObtida != null ? d.pontuacaoObtida : '';
            
            return `
                <div class="disc-correcao-item" data-questao-id="${d.questaoId}"
                     data-questao-numero="${d.questaoNumero || (i + 1)}"
                     data-pontuacao-maxima="${max}"
                     data-peso="${peso}"
                     style="margin-bottom: 20px; padding: 16px; background: #fffbeb; border: 1px solid #fcd34d; border-radius: 10px;">
                    <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 10px;">
                        <strong>
                            <i class="fas fa-pen-fancy"></i> Questão ${d.questaoNumero || i + 1}
                        </strong>
                        <div style="display: flex; gap: 8px; align-items: center;">
                            <span style="background:#e5e7eb; color:#374151; padding:3px 10px; border-radius:10px; font-size:0.75rem; font-weight:600;">
                                Peso: ${peso.toFixed(1)}
                            </span>
                            ${corrigida
                                ? '<span style="background:#d1fae5; color:#065f46; padding:3px 10px; border-radius:10px; font-size:0.8rem; font-weight:600;">✓ Corrigida</span>'
                                : '<span style="background:#fef3c7; color:#92400e; padding:3px 10px; border-radius:10px; font-size:0.8rem; font-weight:600;">⏳ Pendente</span>'}
                        </div>
                    </div>
                    
                    <div style="font-size: 0.9rem; margin-bottom: 10px; color: #4b5563;">
                        <strong>Enunciado:</strong> ${d.pergunta}
                    </div>
                    
                    <div style="font-size: 0.9rem; margin-bottom: 10px;">
                        <strong><i class="fas fa-user-graduate"></i> Resposta do aluno:</strong>
                        <div style="padding: 10px; background: white; border: 1px solid #e5e7eb; border-radius: 6px; margin-top: 4px; white-space: pre-wrap; min-height: 40px;">
                            ${d.respostaTexto && _pcStripHtml(d.respostaTexto).length > 0 ? d.respostaTexto : '<em style="color:#9ca3af;">Não respondida</em>'}
                        </div>
                    </div>
                    
                    <div style="font-size: 0.9rem; margin-bottom: 10px;">
                        <strong><i class="fas fa-check-double"></i> Resposta esperada:</strong>
                        <div style="padding: 10px; background: #fef9c3; border: 1px solid #fde047; border-radius: 6px; margin-top: 4px;">
                            ${d.respostaEsperada || '<em style="color:#9ca3af;">Não definida</em>'}
                        </div>
                    </div>
                    
                    ${Array.isArray(d.palavrasChave) && d.palavrasChave.length ? `
                        <div style="margin-bottom: 10px;">
                            <strong style="font-size: 0.85rem;">Palavras-chave:</strong>
                            <div style="display: flex; flex-wrap: wrap; gap: 4px; margin-top: 4px;">
                                ${d.palavrasChave.map(p => `<span style="background:#eef2ff; color:#3730a3; border-radius:999px; padding:2px 8px; font-size:0.75rem;">${p}</span>`).join('')}
                            </div>
                        </div>
                    ` : ''}
                    
                    <div style="display: grid; grid-template-columns: 120px 1fr; gap: 10px; align-items: end;">
                        <div>
                            <label style="font-size: 0.85rem; font-weight: 600;">Pontos (0–${max}):</label>
                            <input type="number" min="0" max="${max}" step="0.5" class="disc-pontos"
                                   value="${obtida}" style="width: 100%; padding: 8px; border: 2px solid #e5e7eb; border-radius: 6px;">
                        </div>
                        <div>
                            <label style="font-size: 0.85rem; font-weight: 600;">Observação (opcional):</label>
                            <input type="text" class="disc-obs" value="${d.observacaoProfessor || ''}"
                                   placeholder="Ex: Faltou citar X, bom desenvolvimento..."
                                   style="width: 100%; padding: 8px; border: 2px solid #e5e7eb; border-radius: 6px;">
                        </div>
                    </div>
                </div>
            `;
        }).join('');
        
        const pendentes = discursivas.filter(d => !d.corrigida).length;
        
        modal.innerHTML = `
            <div class="modal-content" style="max-width: 800px; max-height: 90vh; overflow-y: auto;">
                <div class="modal-header" style="background: linear-gradient(135deg, #f59e0b, #d97706); color: white; padding: 20px;">
                    <h3 style="margin: 0; display: flex; align-items: center; gap: 10px;">
                        <i class="fas fa-pen-fancy"></i> Correção de Discursivas
                    </h3>
                    <button class="modal-close" onclick="fecharModal('modalCorrecaoDiscursivas')" style="color: white;">&times;</button>
                </div>
                
                <div style="padding: 20px;">
                    <div style="background: #f8fafc; padding: 12px 16px; border-radius: 8px; margin-bottom: 20px; display: flex; justify-content: space-between; align-items: center;">
                        <div>
                            <strong>${alunoNome}</strong>
                            <div style="font-size: 0.85rem; color: #6b7280;">
                                ${discursivas.length} discursiva(s) · ${pendentes} pendente(s)
                            </div>
                        </div>
                        <div style="font-size: 0.9rem; color: #92400e; font-weight: 600; background: #fef3c7; padding: 6px 12px; border-radius: 999px;">
                            Nota automática (MC): ${(resultado.notaAutomatica || 0).toFixed(2)}
                        </div>
                    </div>
                    
                    ${questoesHTML}
                    
                    <div style="display: flex; gap: 10px; margin-top: 20px; padding-top: 20px; border-top: 2px solid #e5e7eb;">
                        <button onclick="salvarCorrecaoDiscursivas('${provaId}', '${alunoId}', false, '${alunoNome.replace(/'/g, "\\'")}')"
                                style="flex: 1; padding: 12px; background: #10b981; color: white; border: none; border-radius: 8px; font-weight: 600; cursor: pointer;">
                            <i class="fas fa-save"></i> Salvar Correção
                        </button>
                        <button onclick="salvarCorrecaoDiscursivas('${provaId}', '${alunoId}', true, '${alunoNome.replace(/'/g, "\\'")}')"
                                style="flex: 1; padding: 12px; background: #4f46e5; color: white; border: none; border-radius: 8px; font-weight: 600; cursor: pointer;">
                            <i class="fas fa-paper-plane"></i> Salvar e Liberar Nota
                        </button>
                        <button onclick="fecharModal('modalCorrecaoDiscursivas')"
                                style="padding: 12px 20px; background: #6b7280; color: white; border: none; border-radius: 8px; font-weight: 600; cursor: pointer;">
                            Cancelar
                        </button>
                    </div>
                </div>
            </div>
        `;
        
        modal.style.display = 'flex';
        
    } catch (error) {
        console.error('❌ Erro ao abrir correção de discursivas:', error);
        if(typeof mostrarAlerta === 'function') mostrarAlerta('mostrarAlertaGeralMinhasProvas', `❌ Erro: ${error.message}`, 'error');
    }
};

window.salvarCorrecaoDiscursivas = async function(provaId, alunoId, liberarNota = false, alunoNome = 'Aluno') {
    try {
        const token = localStorage.getItem('auth_token');
        
        const itens = document.querySelectorAll('#modalCorrecaoDiscursivas .disc-correcao-item');
        const correcoes = [];
        
        itens.forEach(item => {
            const questaoId = item.dataset.questaoId;
            const questaoNumero = item.dataset.questaoNumero ? Number(item.dataset.questaoNumero) : null;
            const pontosInput = item.querySelector('.disc-pontos');
            const obsInput = item.querySelector('.disc-obs');
            
            // max vem do atributo data-pontuacao-maxima (resolvido com fallback ID→Número),
            // senão cai no max do próprio input
            const maxData = item.dataset.pontuacaoMaxima ? parseFloat(item.dataset.pontuacaoMaxima) : null;
            const maxAttr = (maxData != null && !isNaN(maxData))
                ? maxData
                : (pontosInput ? parseFloat(pontosInput.getAttribute('max')) : 10);
            
            let pontos = parseFloat(pontosInput.value);
            if (pontosInput.value === '' || isNaN(pontos)) return;
            
            // Sanitiza: 0 <= pontos <= max
            pontos = Math.max(0, Math.min(maxAttr, pontos));
            
            const correcao = {
                questaoId,
                pontuacaoObtida: pontos,
                pontuacaoMaxima: maxAttr,
                observacaoProfessor: obsInput.value || ''
            };
            if (questaoNumero != null) correcao.questaoNumero = questaoNumero;
            
            correcoes.push(correcao);
        });
        
        if (correcoes.length === 0) {
            if(typeof mostrarAlerta === 'function') mostrarAlerta('mostrarAlertaGeralMinhasProvas', '⚠️ Nenhuma pontuação foi atribuída.', 'info');
            return;
        }
        
        if(typeof mostrarAlerta === 'function') mostrarAlerta('mostrarAlertaGeralMinhasProvas', '💾 Salvando correção...', 'info');
        
        const response = await fetch(`/api/professor/provas/${provaId}/corrigir-discursivas`, {
            method: 'POST',
            headers: {
                'Authorization': `Bearer ${token}`,
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({ alunoId, correcoes, liberarNota })
        });
        
        const data = await response.json();
        
        if (data.success) {
            const msg = liberarNota
                ? `✅ Correção salva e nota liberada! Nota final: ${data.nota.toFixed(2)}`
                : `✅ Correção salva! Nota parcial: ${data.nota.toFixed(2)} (${data.discursivasCorrigidas}/${data.discursivasTotal} discursivas)`;
            
            if(typeof mostrarAlerta === 'function') mostrarAlerta('mostrarAlertaGeralMinhasProvas', msg, 'success');
            fecharModal('modalCorrecaoDiscursivas');
            
            const modalProvaCorrigida = document.getElementById('modalProvaCorrigida');
            if (modalProvaCorrigida && modalProvaCorrigida.style.display === 'flex') {
                setTimeout(() => {
                    gerarProvaCorrigida(provaId, alunoId, alunoNome);
                }, 500);
            }
            
            setTimeout(() => {
                if (typeof carregarProvasProfessor === 'function') carregarProvasProfessor();
            }, 1500);
        } else {
            throw new Error(data.error || 'Erro ao salvar correção');
        }
    } catch (error) {
        console.error('❌ Erro ao salvar correção de discursivas:', error);
        if(typeof mostrarAlerta === 'function') mostrarAlerta('mostrarAlertaGeralMinhasProvas', `❌ Erro: ${error.message}`, 'error');
    }
};

// ============================================
// ENVIAR PROVA CORRIGIDA
// ============================================
async function enviarProvaCorrigida() {
    if (!window.provaParaCorrigir || !window.alunoParaCorrigir) {
        if(typeof mostrarAlerta === 'function') mostrarAlerta('mostrarAlertaGeralMinhasProvas', '❌ Nenhum aluno selecionado para enviar a correção', 'error');
        return;
    }
    
    try {
        const token = localStorage.getItem('auth_token');
        
        if (window.gabaritoProva && window.gabaritoProva.temDiscursivas) {
            let totalDisc = 0;
            let corrigidas = 0;
            
            const checkResp = await fetch(`/api/provas/${window.provaParaCorrigir}/resultados?alunoId=${window.alunoParaCorrigir}`, {
                headers: { 'Authorization': `Bearer ${token}` }
            });
            
            if (checkResp.ok) {
                const checkData = await checkResp.json();
                const resultado = (checkData.resultados || [])[0];
                if (resultado && resultado.resultadoDetalhado) {
                    resultado.resultadoDetalhado.forEach(d => {
                        if (d.tipo === 'discursiva') {
                            totalDisc++;
                            if (d.corrigida) corrigidas++;
                        }
                    });
                }
            }
            
            if (corrigidas < totalDisc) {
                const irParaCorrecao = await confirm(
                    `⚠️ Esta prova possui ${totalDisc} discursiva(s), mas apenas ${corrigidas} foram corrigidas.\n\n` +
                    `Deseja abrir a tela de correção de discursivas antes de liberar a nota?`
                );
                
                if (irParaCorrecao) {
                    abrirCorrecaoDiscursivas(window.provaParaCorrigir, window.alunoParaCorrigir, window.alunoNomeParaCorrigir || 'Aluno');
                    return;
                }
            }
            
            const confirmar = await confirm(
                `Liberar nota final deste aluno?\n\n` +
                `A nota já leva em conta as discursivas corrigidas.\n\n` +
                `Deseja continuar?`
            );
            
            if (!confirmar) return;
            
            const liberarResp = await fetch(`/api/professor/provas/${window.provaParaCorrigir}/liberar-notas`, {
                method: 'POST',
                headers: {
                    'Authorization': `Bearer ${token}`,
                    'Content-Type': 'application/json'
                }
            });
            
            const liberarData = await liberarResp.json();
            
            if (liberarData.success) {
                if(typeof mostrarAlerta === 'function') mostrarAlerta('mostrarAlertaGeralMinhasProvas', '✅ Notas liberadas com sucesso!', 'success');
                fecharModal('modalProvaCorrigida');
                setTimeout(() => {
                    if (typeof carregarProvasProfessor === 'function') carregarProvasProfessor();
                }, 1500);
            } else {
                throw new Error(liberarData.error || 'Erro ao liberar notas');
            }
            return;
        }
        
        const confirmacao = await confirm('Enviar esta correção para o aluno? O aluno poderá visualizar a prova corrigida.');
        if (!confirmacao) return;
        
        let nota = 0;
        if (window.gabaritoProva && window.respostasAluno) {
            let pesoAcertos = 0;
            let pesoTotal = 0;
            window.gabaritoProva.questoes.forEach((questao, index) => {
                const peso = Number(questao.valor) || 1;
                pesoTotal += peso;
                const respostaAluno = window.respostasAluno[index];
                const respostaCorretaLetra = questao.respostaCorretaLetra || String.fromCharCode(65 + questao.respostaCorreta);
                if (respostaAluno && respostaAluno.toUpperCase().trim() === respostaCorretaLetra) {
                    pesoAcertos += peso;
                }
            });
            nota = pesoTotal > 0 ? (pesoAcertos / pesoTotal) * 10 : 0;
        }
        
        const resposta = await fetch(`/api/professor/provas/${window.provaParaCorrigir}/corrigir`, {
            method: 'POST',
            headers: {
                'Authorization': `Bearer ${token}`,
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({
                alunoId: window.alunoParaCorrigir,
                nota: nota.toFixed(2),
                liberarNota: true
            })
        });
        
        const dados = await resposta.json();
        
        if (dados.success) {
            if(typeof mostrarAlerta === 'function') mostrarAlerta('mostrarAlertaGeralMinhasProvas', `✅ Prova corrigida enviada para o aluno! Nota: ${nota.toFixed(2)}`, 'success');
            fecharModal('modalProvaCorrigida');
            
            setTimeout(() => {
                if (typeof carregarProvasProfessor === 'function') carregarProvasProfessor();
            }, 2000);
        } else {
            throw new Error(dados.error || 'Erro ao enviar correção');
        }
        
    } catch (error) {
        console.error('❌ Erro ao enviar prova corrigida:', error);
        if(typeof mostrarAlerta === 'function') mostrarAlerta('mostrarAlertaGeralMinhasProvas', `❌ Erro ao enviar correção: ${error.message}`, 'error');
    }
}

// ============================================
// IMPRIMIR
// ============================================
function imprimirProvaCorrigida() {
    const modal = document.getElementById('modalProvaCorrigida');
    if (!modal) return;
    
    const printContent = document.getElementById('provaCorrigidaConteudo').innerHTML;
    
    const printWindow = window.open('', '_blank');
    printWindow.document.write(`
        <!DOCTYPE html>
        <html lang="pt-BR">
        <head>
            <meta charset="UTF-8">
            <meta name="viewport" content="width=device-width, initial-scale=1.0">
            <title>Prova Corrigida - EducaPleno</title>
            <style>
                @media print {
                    body { margin: 0; padding: 20px; font-family: Arial, sans-serif; font-size: 12px; }
                    .no-print { display: none !important; }
                    .correcao-stats, .stat-item, .stat-number, .stat-label {
                        display: none !important;
                    }
                    .resposta-item {
                        page-break-inside: avoid; border: 1px solid #ddd !important;
                        margin-bottom: 10px; padding: 10px; background: #fff !important;
                    }
                    .resposta-item.correta { border-left: 3px solid #28a745 !important; }
                    .resposta-item.incorreta { border-left: 3px solid #dc3545 !important; }
                    .resposta-item.discursiva { border-left: 3px solid #f59e0b !important; }
                    .badge-correcao {
                        display: inline-block; padding: 2px 8px;
                        border-radius: 10px; font-size: 10px; margin-left: 10px;
                    }
                    .badge-corrigido { background: #d4edda !important; color: #155724 !important; }
                    .badge-erro { background: #f8d7da !important; color: #721c24 !important; }
                    .badge-pendente { background: #fff3cd !important; color: #856404 !important; }
                    h3, h4, h5 { color: #000 !important; }
                    .explicacao { background: #f8f9fa !important; padding: 8px; }
                    .correcao-actions { display: none !important; }
                }
                body { font-family: Arial, sans-serif; }
                .header-print { text-align: center; margin-bottom: 20px; border-bottom: 2px solid #000; padding-bottom: 15px; }
            </style>
        </head>
        <body>
            <div class="header-print">
                <h1>PROVA CORRIGIDA</h1>
                <h2>${window.gabaritoProva?.titulo || 'Prova'}</h2>
                <p>EducaPleno - ${new Date().toLocaleDateString('pt-BR')}</p>
            </div>
            
            ${printContent}
            
            <div style="text-align: center; margin-top: 30px; font-size: 10px; color: #666;">
                EducaPleno - Corrigido em ${new Date().toLocaleDateString('pt-BR')} às ${new Date().toLocaleTimeString('pt-BR')}
            </div>
        </body>
        </html>
    `);
    printWindow.document.close();
    
    setTimeout(() => {
        printWindow.print();
        printWindow.onafterprint = function() { printWindow.close(); };
    }, 500);
}

// ============================================
// BUSCAR RESULTADOS / ABRIR LISTA
// ============================================
async function buscarResultadosProva(provaId) {
    try {
        const token = localStorage.getItem('auth_token');
        const response = await fetch(`/api/provas/${provaId}/resultados`, {
            headers: { 'Authorization': `Bearer ${token}` }
        });
        if (!response.ok) throw new Error(`Erro ${response.status}`);
        const data = await response.json();
        if (data.success) {
            const resultadosUnicos = [];
            const alunosProcessados = new Set();
            data.resultados.forEach(resultado => {
                const alunoId = resultado.alunoId || resultado.userId;
                if (alunoId && !alunosProcessados.has(alunoId)) {
                    alunosProcessados.add(alunoId);
                    resultadosUnicos.push(resultado);
                }
            });
            return resultadosUnicos;
        } else {
            throw new Error(data.error || 'Erro ao buscar resultados');
        }
    } catch (error) {
        console.error('❌ Erro ao buscar resultados:', error);
        return [];
    }
}

async function abrirProvaCorrigida(provaId) {
    try {
        const token = localStorage.getItem('auth_token');
        const response = await fetch(`/api/provas/${provaId}/resultados`, {
            headers: { 'Authorization': `Bearer ${token}` }
        });
        if (!response.ok) throw new Error(`Erro ${response.status}`);
        const data = await response.json();
        if (!data.success) throw new Error(data.error || 'Erro ao buscar resultados');
        
        const resultados = data.resultados || [];
        if (resultados.length === 0) {
            if(typeof mostrarAlerta === 'function') mostrarAlerta('mostrarAlertaGeralMinhasProvas', '❌ Nenhum aluno realizou esta prova ainda', 'info');
            return;
        }
        
        let modal = document.getElementById('modalSelecionarAluno');
        if (!modal) {
            modal = document.createElement('div');
            modal.className = 'modal';
            modal.id = 'modalSelecionarAluno';
            modal.innerHTML = `
                <div class="modal-content" style="max-width: 600px;">
                    <div class="modal-header">
                        <h3 style="margin: 0; color: var(--gray-800); display: flex; align-items: center; gap: 10px;">
                            <i class="fas fa-user-check"></i> Selecionar Aluno para Correção
                        </h3>
                        <button class="modal-close" onclick="fecharModal('modalSelecionarAluno')">&times;</button>
                    </div>
                    <div id="listaAlunosCorrecao" style="max-height: 400px; overflow-y: auto; padding: 20px;">
                    </div>
                </div>
            `;
            document.body.appendChild(modal);
        }
        
        const listaHTML = resultados.map(aluno => {
            const nota = aluno.nota !== null && aluno.nota !== undefined ? aluno.nota.toFixed(1) : 'Não corrigida';
            const notaLiberada = aluno.notaLiberada || aluno.notaManualLiberada;
            const status = notaLiberada ? 'Nota liberada' : 'Aguardando correção';
            const statusClass = notaLiberada ? 'badge-corrigido' : 'badge-pendente';
            
            const temDiscursivas = aluno.temDiscursivas || (aluno.discursivasTotal > 0);
            const discInfo = temDiscursivas
                ? `<span style="margin-left: 8px; font-size: 0.8rem; color: #92400e; background: #fef3c7; padding: 2px 8px; border-radius: 10px;">
                       <i class="fas fa-pen-fancy"></i> ${aluno.discursivasCorrigidas || 0}/${aluno.discursivasTotal || 0}
                   </span>`
                : '';
            
            return `
                <div style="padding: 15px; border-bottom: 1px solid #e5e7eb; display: flex; justify-content: space-between; align-items: center;">
                    <div>
                        <div style="font-weight: 600; color: #1f2937; margin-bottom: 5px;">${aluno.alunoNome}</div>
                        <div style="font-size: 0.85rem; color: #6b7280;">
                            ${aluno.alunoEmail || ''}
                            ${aluno.alunoMatricula ? ` • Matrícula: ${aluno.alunoMatricula}` : ''}
                        </div>
                        <div style="margin-top: 8px; display: flex; align-items: center; flex-wrap: wrap;">
                            <span class="badge-correcao ${statusClass}" style="font-size: 0.8rem;">${status}</span>
                            ${aluno.nota !== null ? `<span style="margin-left: 10px; font-weight: 600; color: ${aluno.nota >= 7 ? '#10b981' : aluno.nota >= 5 ? '#f59e0b' : '#ef4444'}">Nota: ${nota}</span>` : ''}
                            ${discInfo}
                        </div>
                    </div>
                    <div style="display: flex; gap: 8px; flex-direction: column;">
                        <button onclick="gerarProvaCorrigida('${provaId}', '${aluno.alunoId}', '${(aluno.alunoNome || 'Aluno').replace(/'/g, "\\'")}')" 
                                style="padding: 8px 16px; background: #f59e0b; color: white; border: none; border-radius: 6px; cursor: pointer; font-weight: 600; display: flex; align-items: center; gap: 5px; font-size: 0.9rem;">
                            <i class="fas fa-file-check"></i> Ver Correção
                        </button>
                        ${temDiscursivas ? `
                            <button onclick="abrirCorrecaoDiscursivas('${provaId}', '${aluno.alunoId}', '${(aluno.alunoNome || 'Aluno').replace(/'/g, "\\'")}')" 
                                    style="padding: 6px 12px; background: #4f46e5; color: white; border: none; border-radius: 6px; cursor: pointer; font-weight: 600; font-size: 0.85rem; display: flex; align-items: center; gap: 5px;">
                                <i class="fas fa-pen-fancy"></i> Corrigir Discursivas
                            </button>
                        ` : ''}
                    </div>
                </div>
            `;
        }).join('');
        
        document.getElementById('listaAlunosCorrecao').innerHTML = listaHTML || '<p style="text-align: center; color: #6b7280; padding: 40px;">Nenhum aluno encontrado</p>';
        
        modal.style.display = 'flex';
        
    } catch (error) {
        console.error('❌ Erro ao abrir prova corrigida:', error);
        if(typeof mostrarAlerta === 'function') mostrarAlerta('mostrarAlertaGeralMinhasProvas', `❌ Erro: ${error.message}`, 'error');
    }
}

// ============================================
// LIBERAR NOTAS EM MASSA / INDIVIDUAL
// ============================================
async function liberarTodasNotas(provaId, provaTitulo) {
    try {
        const token = localStorage.getItem('auth_token');
        const resultados = await buscarResultadosProva(provaId);
        
        if (resultados.length === 0) {
            if(typeof mostrarAlerta === 'function') mostrarAlerta('mostrarAlertaGeralMinhasProvas', '❌ Nenhum aluno realizou esta prova ainda', 'info');
            return;
        }
        
        const confirmacao = await confirm(
            `Deseja liberar TODAS as notas da prova "${provaTitulo}"?\n\n` +
            `• ${resultados.length} aluno(s) realizaram a prova\n` +
            `• Esta ação enviará a prova corrigida para cada aluno\n\n` +
            `⚠️ Alunos com discursivas pendentes terão nota parcial liberada.`
        );
        
        if (!confirmacao) return;
        
        if(typeof mostrarAlerta === 'function') mostrarAlerta('mostrarAlertaGeralMinhasProvas', `🔧 Liberando notas para ${resultados.length} aluno(s)...`, 'info');
        
        const response = await fetch(`/api/professor/provas/${provaId}/liberar-notas`, {
            method: 'POST',
            headers: {
                'Authorization': `Bearer ${token}`,
                'Content-Type': 'application/json'
            }
        });
        
        const data = await response.json();
        
        if (data.success) {
            const total = data.totalLiberados || resultados.length;
            if(typeof mostrarAlerta === 'function') mostrarAlerta('mostrarAlertaGeralMinhasProvas', `✅ Notas liberadas para ${total} aluno(s)!`, 'success');
            setTimeout(() => {
                if (typeof carregarProvasProfessor === 'function') carregarProvasProfessor();
            }, 2000);
        } else {
            throw new Error(data.error || 'Erro ao liberar notas');
        }
        
    } catch (error) {
        console.error('❌ Erro ao liberar notas:', error);
        if(typeof mostrarAlerta === 'function') mostrarAlerta('mostrarAlertaGeralMinhasProvas', `❌ Erro: ${error.message}`, 'error');
    }
}

async function liberarNotaAluno(provaId, alunoId, alunoNome, notaAtual) {
    try {
        const token = localStorage.getItem('auth_token');
        const confirmacao = await confirm(`Liberar nota para o aluno ${alunoNome}?\nNota: ${notaAtual !== undefined && notaAtual !== null ? notaAtual.toFixed(1) : 'N/A'}`);
        
        if (!confirmacao) return;
        
        if(typeof mostrarAlerta === 'function') mostrarAlerta('mostrarAlertaGeralMinhasProvas', `🔧 Liberando nota para ${alunoNome}...`, 'info');
        
        const response = await fetch(`/api/professor/provas/${provaId}/corrigir`, {
            method: 'POST',
            headers: {
                'Authorization': `Bearer ${token}`,
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({
                alunoId: alunoId,
                nota: notaAtual || 0,
                liberarNota: true
            })
        });
        
        const data = await response.json();
        
        if (data.success) {
            if(typeof mostrarAlerta === 'function') mostrarAlerta('mostrarAlertaGeralMinhasProvas', `✅ Nota liberada para ${alunoNome}!`, 'success');
            setTimeout(() => {
                if (typeof carregarProvasProfessor === 'function') carregarProvasProfessor();
            }, 2000);
        } else {
            throw new Error(data.error || 'Erro ao liberar nota');
        }
        
    } catch (error) {
        console.error('❌ Erro ao liberar nota:', error);
        if (error.message && error.message.includes('discursivas')) {
            if(typeof mostrarAlerta === 'function') mostrarAlerta('mostrarAlertaGeralMinhasProvas', '⚠️ Esta prova tem discursivas. Use a correção de discursivas.', 'warning');
            abrirCorrecaoDiscursivas(provaId, alunoId, alunoNome);
            return;
        }
        if(typeof mostrarAlerta === 'function') mostrarAlerta('mostrarAlertaGeralMinhasProvas', `❌ Erro: ${error.message}`, 'error');
    }
}