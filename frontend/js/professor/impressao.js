// frontend/js/professor/impressao.js (extraído de index.js)

// ============================================
// IMPRESSÃO DA PROVA (COM FLUXO DE ADAPTAÇÃO)
// ============================================
window.imprimirProva = async function(provaId) {
    console.log('🖨️ Preparando impressão da prova:', provaId);
    
    try {
        const token = localStorage.getItem('auth_token');
        
        const IS_LOCALHOST = window.location.hostname === 'localhost' || 
                            window.location.hostname === '127.0.0.1';
        const IS_RENDER = window.location.hostname.includes('render.com') || 
                        window.location.hostname.includes('sistema-avaliativo');
        
        let API_BASE_URL;
        if (IS_LOCALHOST) {
            API_BASE_URL = 'http://localhost:3000/api';
            console.log('🔧 Modo: DESENVOLVIMENTO LOCAL');
        } else if (IS_RENDER) {
            API_BASE_URL = window.location.origin + '/api';
            console.log('🚀 Modo: PRODUÇÃO (Render)');
        } else {
            API_BASE_URL = '/api';
            console.log('⚙️ Modo: FALLBACK');
        }
        
        const response = await fetch(`${API_BASE_URL}/provas/${provaId}`, {
            headers: { 'Authorization': `Bearer ${token}` }
        });
        
        if (!response.ok) throw new Error('Erro ao carregar dados da prova');
        
        const data = await response.json();
        if (!data.success) throw new Error(data.error || 'Erro ao carregar prova');
        
        const prova = data.prova;
        const questoes = data.questoes || [];
        
        let qrCodeDataUrl = '';
        try {
            const correcaoUrl = `${window.location.origin}/corrigir-prova.html?prova=${provaId}`;
            
            const qrResponse = await fetch(`${API_BASE_URL}/qrcode/gerar`, {
                method: 'POST',
                headers: {
                    'Authorization': `Bearer ${token}`,
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({ url: correcaoUrl })
            });
            
            const qrData = await qrResponse.json();
            if (qrData.success && qrData.qrCode) {
                qrCodeDataUrl = qrData.qrCode;
                console.log('✅ QR Code gerado com sucesso');
            }
        } catch (qrError) {
            console.error('❌ Erro ao buscar QR Code:', qrError);
            qrCodeDataUrl = '';
        }
        
        window.provaParaImpressao = { prova, questoes, qrCodeDataUrl, API_BASE_URL, token };
        
        mostrarModalPerguntaAdaptacao();
        
    } catch (error) {
        console.error('❌ Erro ao preparar impressão:', error);
        mostrarAlerta('mostrarAlertaGeralMinhasProvas', `❌ Erro: ${error.message}`, 'error');
    }
};

function gerarHTMLProva(prova, questoes, qrCodeDataUrl, opcoesAdaptacao, qrCodeAlunoUrl) {
    const provaTitulo = prova.titulo || 'Prova sem título';
    const logoIema = '/uploads/logo-iema.png';
    
    const dataAtual = new Date();
    const dataFormatada = dataAtual.toLocaleDateString('pt-BR', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric'
    });
    
    const totalQuestoes = questoes.length;
    const turmaNome = prova.turma?.nome || 'Turma não especificada';
    const disciplina = prova.turma?.disciplina || 'Disciplina não especificada';
    const professorNome = prova.professor?.nome || 'Professor';
    const periodo = prova.periodo ? `${prova.periodo}º Período` : '1º Período';
    
    const isAdaptada = prova.tipoProva === 'adaptada' || prova.adaptada === true;
    const letrasUsadas = isAdaptada ? ['A', 'B', 'C'] : ['A', 'B', 'C', 'D', 'E'];
    
    let adaptacoesTexto = '';
    const temAdaptacoes = opcoesAdaptacao.fonteAmpliada || opcoesAdaptacao.negrito || 
                        opcoesAdaptacao.altoContraste || opcoesAdaptacao.layoutSimplificado;
    
    if (temAdaptacoes) {
        const adaptacoesSelecionadas = [];
        if (opcoesAdaptacao.fonteAmpliada) adaptacoesSelecionadas.push('Fonte Ampliada');
        if (opcoesAdaptacao.negrito) adaptacoesSelecionadas.push('Texto em Negrito');
        if (opcoesAdaptacao.altoContraste) adaptacoesSelecionadas.push('Alto Contraste');
        if (opcoesAdaptacao.layoutSimplificado) adaptacoesSelecionadas.push('Layout Simplificado');
        
        adaptacoesTexto = `
            <div style="background: #fef3c7; border-left: 4px solid #f59e0b; padding: 8px 12px; margin: 10px 0; border-radius: 8px;">
                <p style="margin: 0; font-size: 0.85rem; color: #92400e;">
                    <i class="fas fa-universal-access"></i> <strong>Prova Adaptada</strong> - Esta impressão inclui as seguintes adaptações: ${adaptacoesSelecionadas.join(', ')}.
                </p>
            </div>
        `;
    }
    
    // ============================================
    // GERAÇÃO DAS QUESTÕES (OBJETIVAS + DISCURSIVAS)
    // ============================================
    let questoesHTML = '';
    
    questoes.forEach((questao, index) => {
        const opcoes = questao.opcoes || [];
        
        // Detecção flexível de questão discursiva
        const tipoQuestao = (questao.tipo || questao.tipoQuestao || '').toString().toLowerCase();
        const isDiscursiva = tipoQuestao === 'discursiva' || 
                            tipoQuestao === 'dissertativa' || 
                            tipoQuestao === 'aberta' ||
                            (opcoes.length === 0 && !questao.alternativas);
        
        const opcoesFormatadas = opcoes.map((opcao, optIndex) => {
            const letra = letrasUsadas[optIndex];
            let opcaoLimpa = opcao || 'Opção não disponível';
            if (opcaoLimpa.startsWith(`${letra})`) || opcaoLimpa.startsWith(`${letra}.`)) {
                opcaoLimpa = opcaoLimpa.substring(2).trim();
            }
            return { letra, texto: opcaoLimpa };
        });
        
        if (isDiscursiva) {
            // ===== QUESTÃO DISCURSIVA =====
            questoesHTML += `
                <div class="questao-discursiva-container">
                    <div class="questao-print questao-discursiva">
                        <div class="questao-numero">
                            Questão ${index + 1} (Discursiva)
                        </div>
                        <div class="questao-texto">
                            <strong>${questao.pergunta || 'Pergunta não disponível'}</strong>
                        </div>
                        <div class="discursiva-linhas-rapidas">
                            <div class="linha-resposta"></div>
                            <div class="linha-resposta"></div>
                        </div>
                    </div>
                    
                    <div class="pagina-resposta-discursiva">
                        <div class="pagina-resposta-header">
                            <span>Folha de Resposta — Questão ${index + 1} (Discursiva)</span>
                            <span class="pagina-resposta-info">Aluno: ${window.alunoSelecionadoNome || '_________________'}</span>
                        </div>
                        <div class="pagina-resposta-linhas">
                            ${Array.from({ length: 22 }).map(() => `<div class="linha-pautada"></div>`).join('')}
                        </div>
                    </div>
                </div>
            `;
            return;
        }
        
        // ===== QUESTÃO OBJETIVA (comportamento atual) =====
        questoesHTML += `
            <div class="questao-print">
                <div class="questao-numero">
                    Questão ${index + 1} ${isAdaptada ? '(Prova Adaptada - 3 alternativas)' : ''}
                </div>
                <div class="questao-texto">
                    <strong>${questao.pergunta || 'Pergunta não disponível'}</strong>
                </div>
                <div class="opcoes-print">
                    ${opcoesFormatadas.map(op => `
                        <div class="opcao-linha">
                            <span class="opcao-letra">${op.letra})</span>
                            <span class="opcao-texto">${op.texto}</span>
                        </div>
                    `).join('')}
                </div>
                <div class="rascunho-area">
                    <small>Espaço para rascunho</small>
                    <div class="rascunho-linhas"></div>
                </div>
            </div>
        `;
    });
    
    // ============================================
    // CARTÃO-RESPOSTA
    // ============================================
    const gerarCartaoResposta = () => {
        const IS_LOCALHOST = window.location.hostname === 'localhost' || 
                            window.location.hostname === '127.0.0.1';
        const IS_RENDER = window.location.hostname.includes('render.com') || 
                        window.location.hostname.includes('sistema-avaliativo');
        
        let API_BASE_URL;
        if (IS_LOCALHOST) {
            API_BASE_URL = 'http://localhost:3000';
        } else if (IS_RENDER) {
            API_BASE_URL = window.location.origin;
        } else {
            API_BASE_URL = window.location.origin;
        }
        
        const qrCodeArea = qrCodeDataUrl ? `
            <div style="text-align: center; margin-top: 10px; padding: 8px; background: #f9f9f9; border: 1px solid #ddd; border-radius: 8px; display: inline-block; width: auto;">
                <div style="display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 8px;">
                    <img src="${qrCodeDataUrl}" style="width: 85px; height: auto; border: 1px solid #ccc; border-radius: 8px; box-shadow: 0 2px 5px rgba(0,0,0,0.1);" alt="QR Code">
                    <div style="font-size: 9px; color: #666; text-align: center;">
                        <strong>📱 Correção Automática</strong><br>
                        Escaneie este QR Code
                    </div>
                </div>
            </div>
        ` : '';
        
        const qrCodeAlunoArea = qrCodeAlunoUrl ? `
            <div style="text-align: center; margin-top: 10px; padding: 8px; background: #f9f9f9; border: 1px solid #ddd; border-radius: 8px; display: inline-block; width: auto;">
                <div style="display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 8px;">
                    <img src="${qrCodeAlunoUrl}" style="width: 85px; height: auto; border: 1px solid #ccc; border-radius: 8px; box-shadow: 0 2px 5px rgba(0,0,0,0.1);" alt="QR Code do Aluno">
                    <div style="font-size: 9px; color: #666; text-align: center;">
                        <strong>👤 Identificação do Aluno</strong><br>
                        ${window.alunoSelecionadoNome || 'Aluno'}
                    </div>
                </div>
            </div>
        ` : '';
        
        return `
            <div style="text-align: center;">
                <div class="cartao-header" style="margin-bottom: 8px;">
                    <h4 style="margin: 0 0 5px 0; font-size: 11pt; font-weight: bold; text-align: center;">📝 CARTÃO-RESPOSTA</h4>
                    <div class="instrucoes-cartao" style="font-size: 8pt; color: #333; text-align: center; padding: 8px; background: #fef3c7; border-radius: 6px;">
                        <p style="margin: 0;"><strong>INSTRUÇÕES PARA PREENCHIMENTO DO CARTÃO-RESPOSTA</strong></p>
                        <p style="margin: 5px 0 0 0;">Ao marcar a alternativa correta no cartão-resposta (Gabarito), use caneta esferográfica de tinta azul ou preta. Será anulada a questão que contiver rasura ou, ainda, a que apresentar mais de uma alternativa assinalada no cartão-resposta (Gabarito).</p>
                    </div>
                </div>
                
                <div class="cartao-resposta" style="position: relative; margin: 8px auto; border: 2px solid #000; padding: 15px 12px 12px 12px; background: #fff; display: inline-block; width: 85%; box-sizing: border-box; max-width: 650px;">
                    <div style="position: absolute; top: 5px; left: 5px; width: 25px; height: 25px; background: #000 !important; border: 1px solid #000 !important; z-index: 5; print-color-adjust: exact;"></div>
                    <div style="position: absolute; top: 5px; right: 5px; width: 25px; height: 25px; background: #000 !important; border: 1px solid #000 !important; z-index: 5; print-color-adjust: exact;"></div>
                    <div style="position: absolute; bottom: 5px; left: 5px; width: 25px; height: 25px; background: #000 !important; border: 1px solid #000 !important; z-index: 5; print-color-adjust: exact;"></div>
                    <div style="position: absolute; bottom: 5px; right: 5px; width: 25px; height: 25px; background: #000 !important; border: 1px solid #000 !important; z-index: 5; print-color-adjust: exact;"></div>
                    
                    <table style="width: 100%; border-collapse: collapse; border: 1px solid #000;">
                        <thead>
                            <tr style="background: #e8e8e8;">
                                <th style="border: 1px solid #000; padding: 6px 3px; text-align: center; font-weight: bold; font-size: 8pt; width: 35px;">Q</th>
                                ${letrasUsadas.map(letra => `<th style="border: 1px solid #000; padding: 6px 3px; text-align: center; font-weight: bold; font-size: 8pt; width: 35px;">${letra}</th>`).join('')}
                            </tr>
                        </thead>
                        <tbody>
                            ${Array.from({ length: totalQuestoes }, (_, i) => {
                                const num = i + 1;
                                return `
                                    <tr>
                                        <td style="border: 1px solid #000; padding: 5px 3px; text-align: center; font-weight: bold; font-size: 8pt;">${num}</td>
                                        ${letrasUsadas.map(() => `
                                            <td style="border: 1px solid #000; padding: 5px 3px; text-align: center;">
                                                <div style="width: 12px; height: 12px; border: 1.5px solid #000; border-radius: 50%; margin: 0 auto;"></div>
                                            </td>
                                        `).join('')}
                                    </tr>
                                `;
                            }).join('')}
                        </tbody>
                    </table>
                </div>
                
                <div style="display: flex; justify-content: center; align-items: center; gap: 40px; margin-top: 15px; flex-wrap: wrap;">
                    ${qrCodeArea}
                    ${qrCodeAlunoArea}
                </div>
            </div>
        `;
    };
    
    // ============================================
    // CSS DE ADAPTAÇÕES
    // ============================================
    let cssAdaptacoes = '';

    if (opcoesAdaptacao.caixaAlta) {
        cssAdaptacoes += `
            body, .questao-texto, .opcao-linha, .instrucoes-cartao, .questao-numero, 
            .cartao-header h4, .print-header h1, .print-prova-info h3, .label, .campo-label,
            .instrucoes-box h4, .info-label, .info-linha, .instrucoes-box li, .print-footer,
            .student-item, .campo-item, .cartao-resposta td, .cartao-resposta th,
            .rascunho-area small, .instrucoes-box ul, .instrucoes-box p,
            .student-item .label, .campo-item .campo-label, .info-linha .info-item,
            .print-prova-info .info-linha span, .questao-print, .opcoes-print,
            .opcao-linha .opcao-letra, .opcao-linha .opcao-texto, .print-header .student-row,
            .pagina-resposta-header, .discursiva-aviso {
                text-transform: uppercase !important;
            }
        `;
    }

    if (opcoesAdaptacao.fontePersonalizada && opcoesAdaptacao.tamanhoFonte) {
        const tamanho = opcoesAdaptacao.tamanhoFonte;
        cssAdaptacoes += `
            body { font-size: ${tamanho}pt !important; }
            .questao-texto { font-size: ${tamanho}pt !important; }
            .opcao-linha { font-size: ${tamanho - 2}pt !important; }
            .instrucoes-cartao { font-size: ${tamanho - 5}pt !important; }
            .rascunho-area small { font-size: ${tamanho - 5}pt !important; }
            .questao-numero { font-size: ${tamanho - 2}pt !important; }
            .print-header h1 { font-size: ${tamanho + 4}pt !important; }
            .print-prova-info h3 { font-size: ${tamanho + 2}pt !important; }
            .campos-box .campo-label, .student-item .label { font-size: ${tamanho - 2}pt !important; }
            .instrucoes-box li, .instrucoes-box h4, .info-linha, .info-item { font-size: ${tamanho - 4}pt !important; }
            .cartao-resposta th, .cartao-resposta td { font-size: ${tamanho - 4}pt !important; }
            .instrucoes-cartao p { font-size: ${tamanho - 4}pt !important; }
            .print-footer { font-size: ${tamanho - 4.5}pt !important; }
        `;
    } 
    else if (opcoesAdaptacao.fonteAmpliada && !opcoesAdaptacao.fontePersonalizada) {
        cssAdaptacoes += `
            body { font-size: 16pt !important; }
            .questao-texto { font-size: 16pt !important; }
            .opcao-linha { font-size: 14pt !important; }
            .instrucoes-cartao { font-size: 11pt !important; }
            .rascunho-area small { font-size: 10pt !important; }
            .questao-numero { font-size: 14pt !important; }
            .print-header h1 { font-size: 18pt !important; }
            .print-prova-info h3 { font-size: 16pt !important; }
            .campos-box .campo-label, .student-item .label { font-size: 12pt !important; }
            .instrucoes-box li, .instrucoes-box h4, .info-linha, .info-item { font-size: 11pt !important; }
        `;
    }
    
    if (opcoesAdaptacao.negrito) {
        cssAdaptacoes += `
            body, .questao-texto, .opcao-linha, .instrucoes-cartao, .questao-numero, 
            .cartao-header h4, .print-header h1, .print-prova-info h3, .label, .campo-label,
            .instrucoes-box h4, .info-label, .info-linha, .instrucoes-box li, .print-footer {
                font-weight: bold !important;
            }
        `;
    }
    
    if (opcoesAdaptacao.altoContraste) {
        cssAdaptacoes += `
            body { background: #000000 !important; color: #ffffff !important; }
            .print-header, .campos-box, .instrucoes-box, .print-prova-info, 
            .cartao-resposta, .questao-print, .rascunho-area, .info-linha,
            .pagina-resposta-discursiva, .pagina-resposta-header {
                background: #000000 !important;
                color: #ffffff !important;
                border-color: #ffffff !important;
            }
        `;
    }
    
    if (opcoesAdaptacao.layoutSimplificado) {
        cssAdaptacoes += `
            .print-logo, .logo-iema { display: none !important; }
            .campos-box { border: 1px solid #000 !important; }
            .instrucoes-box { border: 1px solid #000 !important; background: #fefefe !important; }
            .print-header { border-bottom: 1px solid #000 !important; }
        `;
    }
    
    // ============================================
    // HTML FINAL
    // ============================================
    return `
        <!DOCTYPE html>
        <html lang="pt-BR">
        <head>
            <meta charset="UTF-8">
            <meta name="viewport" content="width=device-width, initial-scale=1.0">
            <title>Prova - ${provaTitulo}</title>
            <style>
                @media print {
                    body { margin: 0; padding: 0; }
                    .cartao-resposta { page-break-inside: avoid; }
                    .questoes-container { page-break-before: always; margin-top: 0; }
                    
                    /* Faz a questão discursiva e a folha de resposta ficarem na mesma página, se possível */
                    .questao-discursiva-container {
                        page-break-inside: avoid;
                    }
                }
                
                body {
                    font-family: 'Times New Roman', Times, serif;
                    font-size: 12pt;
                    line-height: 1.3;
                    margin: 0;
                    padding: 0.4in;
                    background: white;
                    color: black;
                }
                
                .print-header {
                    text-align: center;
                    margin-bottom: 6px;
                    padding-bottom: 6px;
                    border-bottom: 2px solid #000;
                }
                
                .print-logo {
                    max-width: 999px;
                    width: 100%;
                    height: auto;
                    display: block;
                    margin: 0 auto 3px auto;
                }
                
                .print-header h1 {
                    font-size: 14pt;
                    font-weight: bold;
                    margin: 0 0 5px 0;
                }
                
                .student-row {
                    display: flex;
                    justify-content: space-between;
                    margin: 4px 0;
                    gap: 15px;
                }
                
                .student-item {
                    flex: 1;
                    display: flex;
                    align-items: baseline;
                    gap: 6px;
                }
                
                .label {
                    font-weight: bold;
                    min-width: 65px;
                    font-size: 10pt;
                }
                
                .underline {
                    border-bottom: 1px dotted #000;
                    flex: 1;
                    height: 16px;
                }
                
                .campos-box {
                    margin: 6px 0;
                    border: 2px solid #000;
                    padding: 5px 12px;
                    display: flex;
                    justify-content: space-between;
                    gap: 20px;
                }
                
                .campo-item {
                    flex: 1;
                    display: flex;
                    align-items: baseline;
                    gap: 6px;
                }
                
                .campo-label {
                    font-weight: bold;
                    min-width: 35px;
                    font-size: 10pt;
                }
                
                .campo-underline {
                    border-bottom: 1px dotted #000;
                    flex: 1;
                    height: 16px;
                }
                
                .instrucoes-box {
                    margin: 6px 0;
                    border: 1px solid #ccc;
                    padding: 8px 12px;
                    background: #fefefe;
                    border-radius: 4px;
                }
                
                .instrucoes-box h4 {
                    margin: 0 0 5px 0;
                    font-size: 10pt;
                    font-weight: bold;
                    color: #4f46e5;
                    text-align: center;
                }
                
                .instrucoes-box ul {
                    margin: 0;
                    padding-left: 20px;
                }
                
                .instrucoes-box li {
                    margin-bottom: 3px;
                    font-size: 8.5pt;
                    line-height: 1.3;
                }
                
                .print-prova-info {
                    margin: 8px 0;
                    padding: 5px 8px;
                    border: 1px solid #ddd;
                    background: #fafafa;
                }
                
                .print-prova-info h3 {
                    margin: 0 0 3px 0;
                    font-size: 11pt;
                    text-align: center;
                    font-weight: bold;
                }
                
                .info-linha {
                    display: flex;
                    justify-content: space-between;
                    flex-wrap: wrap;
                    gap: 8px;
                    font-size: 8pt;
                    border-top: 1px solid #eee;
                    padding-top: 4px;
                    margin-top: 4px;
                }
                
                .questao-print {
                    margin-bottom: 14px;
                }
                
                .questao-numero {
                    font-weight: bold;
                    margin-bottom: 6px;
                    border-bottom: 1px solid #ccc;
                    padding-bottom: 3px;
                    font-size: 10pt;
                }
                
                .questao-texto {
                    margin-bottom: 8px;
                    margin-left: 8px;
                    line-height: 1.35;
                    font-size: 11pt;
                }
                
                .opcao-linha {
                    margin: 4px 0 4px 18px;
                    display: flex;
                    font-size: 10pt;
                    line-height: 1.25;
                }
                
                .opcao-letra {
                    min-width: 22px;
                    font-weight: 500;
                }
                
                /* RASCUNHO COMPACTO (questões objetivas) */
                .rascunho-area {
                    margin-top: 4px;
                    border-top: 1px dashed #ccc;
                    padding-top: 2px;
                }
                
                .rascunho-area small {
                    font-size: 7pt;
                    color: #999;
                }
                
                .rascunho-linhas {
                    min-height: 14px;
                    height: 14px;
                }
                
                /* ===== QUESTÃO DISCURSIVA ===== */
                .questao-discursiva-container {
                    display: flex;
                    flex-direction: column;
                }
                
                .questao-discursiva {
                    margin-bottom: 15px;
                }
                
                .discursiva-linhas-rapidas {
                    margin: 8px 0 4px 8px;
                }
                
                .linha-resposta {
                    border-bottom: 1px solid #999;
                    height: 20px;
                    margin-bottom: 6px;
                }
                
                /* Folha de resposta que preenche o resto da página */
                .pagina-resposta-discursiva {
                    flex-grow: 1; /* Ocupa todo o espaço vertical restante */
                    display: flex;
                    flex-direction: column;
                    margin-top: 10px;
                }
                
                .pagina-resposta-header {
                    display: flex;
                    justify-content: space-between;
                    font-size: 9pt;
                    color: #444;
                    border-bottom: 1px solid #999;
                    padding-bottom: 4px;
                    margin-bottom: 12px;
                    font-weight: bold;
                }
                
                .pagina-resposta-info {
                    font-weight: normal;
                    font-size: 8pt;
                }
                
                .pagina-resposta-linhas {
                    flex-grow: 1;
                    display: flex;
                    flex-direction: column;
                    gap: 24px; /* Espaçamento entre as linhas */
                    padding-top: 6px;
                }
                
                .linha-pautada {
                    border-bottom: 1px solid #ccc;
                    flex-grow: 1; /* Faz as linhas esticarem para preencher o espaço */
                }
                
                .print-footer {
                    margin-top: 15px;
                    text-align: center;
                    font-size: 7.5pt;
                    color: #666;
                    border-top: 1px solid #ccc;
                    padding-top: 6px;
                }
                
                ${cssAdaptacoes}
            </style>
        </head>
        <body>
            <div class="print-header">
                <img src="${logoIema}" class="print-logo" alt="IEMA" onerror="this.style.display='none'">
                <h1>IEMA PLENO: SÃO LUÍS - CENTRO</h1>
                
                <div class="student-row">
                    <div class="student-item">
                        <span class="label">ESTUDANTE:</span>
                        <span class="underline"></span>
                    </div>
                </div>
                
                <div class="student-row">
                    <div class="student-item">
                        <span class="label">CURSO:</span>
                        <span class="underline"></span>
                    </div>
                    <div class="student-item">
                        <span class="label">TURMA:</span>
                        <span class="underline"></span>
                    </div>
                </div>
            </div>
            
            <div class="campos-box">
                <div class="campo-item"><span class="campo-label">Nota:</span><span class="campo-underline"></span></div>
                <div class="campo-item"><span class="campo-label">Ass.:</span><span class="campo-underline"></span></div>
                <div class="campo-item"><span class="campo-label">Data:</span><span class="campo-underline"></span></div>
            </div>
            
            <div class="instrucoes-box">
                <h4>📋 INSTRUÇÕES GERAIS</h4>
                <ul>
                    <li>Escreva seu nome de registro legível e não esqueça de assinar a lista de frequência.</li>
                    <li>Todas as anotações e cálculos devem ser feitos no caderno de prova.</li>
                    <li>Os celulares <strong>deverão ser desligados</strong> durante todo o período de realização da prova.</li>
                    <li>Cada questão contém apenas uma alternativa correta.</li>
                    <li>Leia e siga as instruções de preenchimento do cartão-resposta (GABARITO) abaixo.</li>
                </ul>
            </div>
            
            ${adaptacoesTexto}
            
            <div class="print-prova-info">
                <h3>${provaTitulo}</h3>
                <div class="info-linha">
                    <span class="info-item">Período: ${periodo}</span>
                    <span class="info-item">Turma: ${turmaNome}</span>
                    <span class="info-item">Disciplina: ${disciplina}</span>
                    <span class="info-item">Professor: ${professorNome}</span>
                    <span class="info-item">Questões: ${totalQuestoes}</span>
                </div>
            </div>
            
            ${gerarCartaoResposta()}
            
            <div class="questoes-container">
                ${questoesHTML}
            </div>
            
            <div class="print-footer">
                <p>EducaPleno - ${dataFormatada}</p>
                <p>📱 Escaneie o QR Code para correção automática</p>
                <p style="font-size: 6pt;">Aluno: ${window.alunoSelecionadoNome || '_________________'} | Turma: ${turmaNome} | Código: ${prova.codigo || 'N/A'}</p>
            </div>
            
            <div style="page-break-after: always;"></div>
        </body>
        </html>
    `;
}

function mostrarModalPerguntaAdaptacao() {
    let modal = document.getElementById('modalPerguntaAdaptacao');
    if (!modal) {
        modal = document.createElement('div');
        modal.className = 'modal';
        modal.id = 'modalPerguntaAdaptacao';
        document.body.appendChild(modal);
    }

    modal.innerHTML = `
        <div class="modal-content" style="max-width: 560px; border-radius: 24px; padding: 0;">
            <div class="modal-header" style="background: linear-gradient(135deg, #4f46e5, #7c3aed); color: white; padding: 20px 25px; border-radius: 24px 24px 0 0; display: flex; justify-content: space-between; align-items: center;">
                <h3 style="margin: 0; display: flex; align-items: center; gap: 10px;">
                    <i class="fas fa-print"></i> Imprimir Prova
                </h3>
                <button class="modal-close" onclick="fecharModal('modalPerguntaAdaptacao')" style="color: white; background: rgba(255,255,255,0.2); border: none; width: 36px; height: 36px; border-radius: 50%; font-size: 22px; line-height: 1; cursor: pointer; display: flex; align-items: center; justify-content: center;">&times;</button>
            </div>
            
            <div style="padding: 25px;">
                <p style="color: #4b5563; margin-bottom: 20px; text-align: center; font-size: 1rem;">
                    Deseja adaptar esta prova para acessibilidade?
                </p>
                
                <div style="margin-bottom: 20px; padding: 15px; background: #f8fafc; border-radius: 16px;">
                    <label style="display: flex; align-items: center; gap: 12px; cursor: pointer; margin-bottom: 12px;">
                        <input type="radio" name="tipoImpressao" value="individual" checked onchange="toggleOpcaoAlunos()">
                        <span><strong>👤 Imprimir para aluno(s) específico(s)</strong></span>
                    </label>
                    
                    <label style="display: flex; align-items: center; gap: 12px; cursor: pointer;">
                        <input type="radio" name="tipoImpressao" value="todos" onchange="toggleOpcaoAlunos()">
                        <span><strong>👥 Imprimir para todos os alunos da turma</strong></span>
                    </label>
                    
                    <div id="selectAlunosContainer" style="margin-top: 15px;">
                        <label style="display: block; margin-bottom: 8px; font-weight: 500; color: #374151;">
                            <i class="fas fa-user-graduate"></i> Selecione o(s) aluno(s):
                        </label>
                        <div id="listaAlunosCheckbox" style="max-height: 220px; overflow-y: auto; background: white; border: 1px solid #e5e7eb; border-radius: 8px; padding: 8px;">
                            <div style="padding: 10px; color: #6b7280; text-align: center; font-size: 0.9rem;">
                                Carregando alunos...
                            </div>
                        </div>
                        <div style="margin-top: 8px; display: flex; gap: 8px;">
                            <button type="button" onclick="selecionarTodosAlunos(true)" style="padding: 5px 10px; background: #e5e7eb; border: none; border-radius: 6px; cursor: pointer; font-size: 0.8rem;">Selecionar todos</button>
                            <button type="button" onclick="selecionarTodosAlunos(false)" style="padding: 5px 10px; background: #e5e7eb; border: none; border-radius: 6px; cursor: pointer; font-size: 0.8rem;">Desmarcar todos</button>
                            <span id="contadorSelecionados" style="margin-left: auto; padding: 5px; font-size: 0.8rem; color: #6b7280;">0 selecionado(s)</span>
                        </div>
                    </div>
                    
                    <div style="margin-top: 12px; padding: 10px; background: #e0f2fe; border-radius: 8px; font-size: 0.85rem; color: #0369a1;">
                        <i class="fas fa-info-circle"></i>
                        <span id="infoImpressao">Será gerada uma prova para cada aluno selecionado, com seu QR Code individual.</span>
                    </div>
                    
                    <!-- FRENTE E VERSO -->
                    <label style="display: flex; align-items: flex-start; gap: 10px; margin-top: 12px; padding: 10px; background: #fffbeb; border: 1px solid #fde68a; border-radius: 8px; cursor: pointer;">
                        <input type="checkbox" id="optFrenteVerso" checked style="width: 18px; height: 18px; margin-top: 2px; accent-color: #4f46e5;">
                        <span style="font-size: 0.85rem; color: #92400e;">
                            <strong>🖨️ Impressão frente e verso</strong><br>
                            <span style="font-size: 0.78rem;">Cada aluno sempre começa numa folha nova. Se a prova tiver um número ímpar de páginas, uma página em branco é inserida para a prova do próximo aluno não sair no verso. Vale ao imprimir vários alunos.</span>
                        </span>
                    </label>
                </div>
                
                <div style="display: flex; gap: 15px; margin-top: 20px;">
                    <button onclick="fecharModal('modalPerguntaAdaptacao'); gerarImpressaoNormal()" style="
                        flex: 1;
                        padding: 14px;
                        background: #6b7280;
                        color: white;
                        border: none;
                        border-radius: 12px;
                        font-weight: 600;
                        cursor: pointer;
                        display: flex;
                        align-items: center;
                        justify-content: center;
                        gap: 8px;
                    ">
                        <i class="fas fa-times"></i> Não, imprimir normal
                    </button>
                    
                    <button onclick="fecharModal('modalPerguntaAdaptacao'); mostrarModalOpcoesAdaptacao()" style="
                        flex: 1;
                        padding: 14px;
                        background: linear-gradient(135deg, #10b981, #059669);
                        color: white;
                        border: none;
                        border-radius: 12px;
                        font-weight: 600;
                        cursor: pointer;
                        display: flex;
                        align-items: center;
                        justify-content: center;
                        gap: 8px;
                    ">
                        <i class="fas fa-universal-access"></i> Sim, adaptar
                    </button>
                </div>
            </div>
        </div>
    `;

    mostrarModal('modalPerguntaAdaptacao');
    carregarAlunosParaImpressao();
}

let alunosDaTurma = [];

async function carregarAlunosParaImpressao() {
    const container = document.getElementById('listaAlunosCheckbox');
    
    try {
        const { prova } = window.provaParaImpressao || {};
        
        console.log('🔍 Verificando dados da prova:', prova);
        
        if (!prova) {
            console.log('⚠️ Nenhuma prova encontrada');
            if (container) {
                container.innerHTML = '<div style="padding: 10px; color: #dc2626; text-align: center;">Nenhuma prova carregada</div>';
            }
            return;
        }
        
        let turmaId = prova.turmaId || prova.turma?.id || prova.turma;
        
        if (!turmaId) {
            console.log('⚠️ Nenhuma turma associada à prova');
            if (container) {
                container.innerHTML = '<div style="padding: 10px; color: #dc2626; text-align: center;">Nenhuma turma associada</div>';
            }
            return;
        }
        
        console.log('📚 Carregando turma ID:', turmaId);
        
        const tokenLocal = localStorage.getItem('auth_token');
        
        const response = await fetch(`/api/turmas/${turmaId}`, {
            headers: { 'Authorization': `Bearer ${tokenLocal}` }
        });
        
        console.log('📡 Resposta da API (GET /api/turmas/:id):', response.status);
        
        if (!response.ok) {
            throw new Error(`Erro ${response.status}`);
        }
        
        const data = await response.json();
        console.log('📦 Dados da turma recebidos:', data);
        
        let alunosRaw = [];
        
        if (data.success && data.turma && data.turma.alunos) {
            alunosRaw = data.turma.alunos;
        } else if (data.turma && data.turma.alunos) {
            alunosRaw = data.turma.alunos;
        } else if (data.alunos) {
            alunosRaw = data.alunos;
        }
        
        console.log(`📊 Alunos brutos encontrados: ${alunosRaw.length}`);
        
        const alunosUnicos = new Map();
        
        for (const aluno of alunosRaw) {
            const alunoId = aluno._id || aluno.id || aluno.alunoId;
            
            if (alunoId && !alunosUnicos.has(alunoId.toString())) {
                alunosUnicos.set(alunoId.toString(), {
                    id: alunoId,
                    nome: aluno.nome || aluno.alunoNome || 'Aluno',
                    email: aluno.email || aluno.alunoEmail || '',
                    matricula: aluno.matricula || ''
                });
            }
        }
        
        alunosDaTurma = Array.from(alunosUnicos.values());
        
        console.log(`✅ Alunos únicos após remoção de duplicatas: ${alunosDaTurma.length}`);
        
        if (!container) return;
        
        if (alunosDaTurma.length === 0) {
            container.innerHTML = '<div style="padding: 10px; color: #dc2626; text-align: center;">Nenhum aluno encontrado nesta turma</div>';
            return;
        }
        
        // Renderiza checkboxes
        container.innerHTML = alunosDaTurma.map(aluno => `
            <label style="display: flex; align-items: center; gap: 10px; padding: 8px 10px; cursor: pointer; border-radius: 6px; transition: background 0.15s;" 
                   onmouseover="this.style.background='#f3f4f6'" 
                   onmouseout="this.style.background='transparent'">
                <input type="checkbox" class="checkbox-aluno" value="${aluno.id}" 
                       data-nome="${aluno.nome}" 
                       onchange="atualizarContadorSelecionados()"
                       style="width: 18px; height: 18px; cursor: pointer; accent-color: #4f46e5;">
                <span style="flex: 1; font-size: 0.9rem;">
                    <strong>${aluno.nome}</strong>
                    ${aluno.matricula ? `<span style="color: #6b7280; font-size: 0.8rem;"> (${aluno.matricula})</span>` : ''}
                </span>
            </label>
        `).join('');
        
        console.log(`✅ Checkboxes renderizados para ${alunosDaTurma.length} alunos`);
        atualizarContadorSelecionados();
        
    } catch (error) {
        console.error('❌ Erro ao carregar alunos:', error);
        if (container) {
            container.innerHTML = '<div style="padding: 10px; color: #dc2626; text-align: center;">Erro ao carregar alunos. Tente novamente.</div>';
        }
    }
}

function atualizarContadorSelecionados() {
    const checkboxes = document.querySelectorAll('.checkbox-aluno:checked');
    const contador = document.getElementById('contadorSelecionados');
    if (contador) {
        contador.textContent = `${checkboxes.length} selecionado(s)`;
        contador.style.color = checkboxes.length > 0 ? '#059669' : '#6b7280';
        contador.style.fontWeight = checkboxes.length > 0 ? 'bold' : 'normal';
    }
}

function selecionarTodosAlunos(marcar) {
    document.querySelectorAll('.checkbox-aluno').forEach(cb => {
        cb.checked = marcar;
    });
    atualizarContadorSelecionados();
}

function getAlunosSelecionados() {
    const checkboxes = document.querySelectorAll('.checkbox-aluno:checked');
    return Array.from(checkboxes).map(cb => ({
        id: cb.value,
        nome: cb.dataset.nome
    }));
}

function toggleOpcaoAlunos() {
    const tipoImpressao = document.querySelector('input[name="tipoImpressao"]:checked')?.value;
    const selectContainer = document.getElementById('selectAlunosContainer');
    const infoSpan = document.getElementById('infoImpressao');
    
    if (tipoImpressao === 'individual') {
        if (selectContainer) {
            selectContainer.style.display = 'block';
        }
        if (infoSpan) {
            infoSpan.innerHTML = 'Marque um ou mais alunos. Será gerada uma prova para cada aluno selecionado, com seu QR Code individual.';
        }
    } else {
        if (selectContainer) {
            selectContainer.style.display = 'none';
        }
        if (infoSpan) {
            infoSpan.innerHTML = 'Será gerado um documento único com todos os alunos da turma. Cada aluno terá seu próprio QR Code e haverá quebra de página entre eles.';
        }
    }
    
    console.log(`🔄 Tipo de impressão alterado para: ${tipoImpressao === 'individual' ? 'Aluno(s) específico(s)' : 'Todos os alunos'}`);
}

function mostrarModalOpcoesAdaptacao() {
    if (!window.provaParaImpressao || !window.provaParaImpressao.prova) {
        mostrarAlerta('mostrarAlertaGeralMinhasProvas', '❌ Dados da prova não encontrados.', 'error');
        return;
    }
    
    const modalPergunta = document.getElementById('modalPerguntaAdaptacao');
    if (modalPergunta) modalPergunta.style.display = 'none';
    
    let modalOpcoes = document.getElementById('modalOpcoesAdaptacao');
    if (modalOpcoes) modalOpcoes.remove();
    
    const modal = document.createElement('div');
    modal.className = 'modal';
    modal.id = 'modalOpcoesAdaptacao';
    modal.style.display = 'flex';
    modal.style.position = 'fixed';
    modal.style.top = '0';
    modal.style.left = '0';
    modal.style.width = '100%';
    modal.style.height = '100%';
    modal.style.backgroundColor = 'rgba(0, 0, 0, 0.5)';
    modal.style.zIndex = '10002';
    modal.style.alignItems = 'center';
    modal.style.justifyContent = 'center';
    
    const { prova } = window.provaParaImpressao;
    const isAdaptada = prova?.tipoProva === 'adaptada' || prova?.adaptada === true;
    
    modal.innerHTML = `
        <div class="modal-content" style="max-width: 580px; width: 90%; background: white; border-radius: 24px; padding: 0; max-height: 90vh; overflow-y: auto;">
            <div class="modal-header" style="background: linear-gradient(135deg, #10b981, #059669); color: white; padding: 20px 25px; border-radius: 24px 24px 0 0; display: flex; justify-content: space-between; position: sticky; top: 0; z-index: 10;">
                <h3 style="margin: 0;"><i class="fas fa-universal-access"></i> Opções de Adaptação</h3>
                <button onclick="fecharModalOpcoesAdaptacao()" style="background: none; border: none; color: white; font-size: 28px; cursor: pointer;">&times;</button>
            </div>
            <div style="padding: 25px;">
                ${isAdaptada ? `<div style="background: #dbeafe; padding: 10px; margin-bottom: 15px; border-radius: 8px;"><i class="fas fa-info-circle"></i> Prova originalmente adaptada - 3 alternativas</div>` : ''}
                
                <div style="display: flex; flex-direction: column; gap: 15px;">
                    <div style="background: #f8fafc; padding: 15px; border-radius: 16px; border: 2px solid #e5e7eb;">
                        <label style="display: flex; align-items: center; gap: 12px; cursor: pointer; margin-bottom: 10px;">
                            <input type="checkbox" id="optFonteDinamica" style="width: 20px; height: 20px;">
                            <div>
                                <strong style="font-size: 1rem;">🔍 Fonte Dinâmica</strong>
                                <p style="margin: 5px 0 0; font-size: 0.85rem; color: #6b7280;">Amplie o tamanho da fonte conforme sua necessidade</p>
                            </div>
                        </label>
                        <div id="sliderContainer" style="display: none; margin-top: 15px; padding-top: 10px; border-top: 1px solid #e5e7eb;">
                            <div style="display: flex; justify-content: space-between; margin-bottom: 8px;">
                                <span style="font-size: 12px;">Normal (12pt)</span>
                                <span style="font-size: 12px; font-weight: bold;" id="tamanhoFonteAtual">12pt</span>
                                <span style="font-size: 12px;">Máximo (48pt)</span>
                            </div>
                            <input type="range" id="fonteSlider" min="12" max="48" step="1" value="12" style="width: 100%; margin: 10px 0;">
                            <div style="display: flex; justify-content: space-between; gap: 10px; margin-top: 10px;">
                                <button type="button" onclick="ajustarFonteRapido(12)" style="flex: 1; padding: 6px; background: #e5e7eb; border: none; border-radius: 6px; cursor: pointer; font-size: 12px;">Normal</button>
                                <button type="button" onclick="ajustarFonteRapido(18)" style="flex: 1; padding: 6px; background: #e5e7eb; border: none; border-radius: 6px; cursor: pointer; font-size: 12px;">Médio</button>
                                <button type="button" onclick="ajustarFonteRapido(24)" style="flex: 1; padding: 6px; background: #e5e7eb; border: none; border-radius: 6px; cursor: pointer; font-size: 12px;">Grande</button>
                                <button type="button" onclick="ajustarFonteRapido(36)" style="flex: 1; padding: 6px; background: #e5e7eb; border: none; border-radius: 6px; cursor: pointer; font-size: 12px;">Muito Grande</button>
                                <button type="button" onclick="ajustarFonteRapido(48)" style="flex: 1; padding: 6px; background: #e5e7eb; border: none; border-radius: 6px; cursor: pointer; font-size: 12px;">Máximo</button>
                            </div>
                            <div style="margin-top: 10px; padding: 8px; background: #f1f5f9; border-radius: 8px; text-align: center; font-size: 12px; color: #475569;">
                                <i class="fas fa-mouse-pointer"></i> <strong>Pré-visualização:</strong>
                                <span id="previewFonte" style="font-size: 12px; display: inline-block; margin-left: 8px;">Texto exemplo</span>
                            </div>
                        </div>
                    </div>
                    
                    <div style="background: #f8fafc; padding: 15px; border-radius: 16px; border: 2px solid #e5e7eb;">
                        <label style="display: flex; align-items: center; gap: 12px; cursor: pointer;">
                            <input type="checkbox" id="optCaixaAlta" style="width: 20px; height: 20px;">
                            <div>
                                <strong style="font-size: 1rem;">🔠 CAIXA ALTA (Maiúsculas)</strong>
                                <p style="margin: 5px 0 0; font-size: 0.85rem; color: #6b7280;">Converte todo o texto para letras maiúsculas</p>
                            </div>
                        </label>
                        <div id="caixaAltaPreview" style="margin-top: 10px; padding: 8px; background: #fff; border-radius: 8px; font-size: 12px; color: #64748b; border: 1px solid #e5e7eb;">
                            <i class="fas fa-eye"></i> Pré-visualização: <span id="previewCaixaAlta">Exemplo de texto em maiúsculas</span>
                        </div>
                    </div>
                    
                    <div style="background: #f8fafc; padding: 15px; border-radius: 16px; border: 2px solid #e5e7eb;">
                        <label style="display: flex; align-items: center; gap: 12px; cursor: pointer;">
                            <input type="checkbox" id="optNegrito" style="width: 20px; height: 20px;">
                            <div>
                                <strong style="font-size: 1rem;">🔤 Texto em Negrito</strong>
                                <p style="margin: 5px 0 0; font-size: 0.85rem; color: #6b7280;">Aplicar negrito em todo o texto da prova</p>
                            </div>
                        </label>
                    </div>
                    
                    <div style="background: #f8fafc; padding: 15px; border-radius: 16px; border: 2px solid #e5e7eb;">
                        <label style="display: flex; align-items: center; gap: 12px; cursor: pointer;">
                            <input type="checkbox" id="optAltoContraste" style="width: 20px; height: 20px;">
                            <div>
                                <strong style="font-size: 1rem;">🎨 Alto Contraste</strong>
                                <p style="margin: 5px 0 0; font-size: 0.85rem; color: #6b7280;">Fundo escuro com texto claro para melhor visualização</p>
                            </div>
                        </label>
                    </div>
                    
                    <div style="background: #f8fafc; padding: 15px; border-radius: 16px; border: 2px solid #e5e7eb;">
                        <label style="display: flex; align-items: center; gap: 12px; cursor: pointer;">
                            <input type="checkbox" id="optLayoutSimplificado" style="width: 20px; height: 20px;">
                            <div>
                                <strong style="font-size: 1rem;">📄 Layout Simplificado</strong>
                                <p style="margin: 5px 0 0; font-size: 0.85rem; color: #6b7280;">Remover elementos decorativos, manter apenas o essencial</p>
                            </div>
                        </label>
                    </div>
                </div>
                
                <div style="margin-top: 20px; padding: 12px; background: #fef3c7; border-radius: 12px;">
                    <p style="margin: 0; font-size: 0.85rem;"><i class="fas fa-lightbulb"></i> <strong>Dica:</strong> Você pode combinar várias opções conforme a necessidade do aluno.</p>
                </div>
                
                <div style="display: flex; gap: 12px; margin-top: 25px;">
                    <button type="button" onclick="gerarImpressaoAdaptada()" style="flex: 1; padding: 14px; background: linear-gradient(135deg, #10b981, #059669); color: white; border: none; border-radius: 12px; font-weight: 600; cursor: pointer;">Imprimir com Adaptações</button>
                    <button type="button" onclick="fecharModalOpcoesAdaptacao()" style="flex: 1; padding: 14px; background: #6b7280; color: white; border: none; border-radius: 12px; font-weight: 600; cursor: pointer;">Cancelar</button>
                </div>
            </div>
        </div>
    `;
    
    document.body.appendChild(modal);
    
    setTimeout(() => {
        const fonteDinamicaCheckbox = document.getElementById('optFonteDinamica');
        const sliderContainer = document.getElementById('sliderContainer');
        const fonteSlider = document.getElementById('fonteSlider');
        const tamanhoAtual = document.getElementById('tamanhoFonteAtual');
        const previewFonte = document.getElementById('previewFonte');
        
        const caixaAltaCheckbox = document.getElementById('optCaixaAlta');
        const previewCaixaAlta = document.getElementById('previewCaixaAlta');
        
        if (caixaAltaCheckbox && previewCaixaAlta) {
            caixaAltaCheckbox.addEventListener('change', function() {
                if (this.checked) {
                    previewCaixaAlta.style.textTransform = 'uppercase';
                    previewCaixaAlta.style.fontWeight = 'bold';
                    previewCaixaAlta.style.color = '#10b981';
                    previewCaixaAlta.innerHTML = 'EXEMPLO DE TEXTO EM MAIÚSCULAS';
                } else {
                    previewCaixaAlta.style.textTransform = 'none';
                    previewCaixaAlta.style.fontWeight = 'normal';
                    previewCaixaAlta.style.color = '#64748b';
                    previewCaixaAlta.innerHTML = 'Exemplo de texto em maiúsculas';
                }
            });
        }
        
        if (fonteDinamicaCheckbox) {
            fonteDinamicaCheckbox.addEventListener('change', function() {
                sliderContainer.style.display = this.checked ? 'block' : 'none';
            });
        }
        
        if (fonteSlider) {
            fonteSlider.addEventListener('input', function() {
                const tamanho = this.value;
                tamanhoAtual.textContent = tamanho + 'pt';
                previewFonte.style.fontSize = tamanho + 'pt';
                previewFonte.style.fontWeight = 'bold';
            });
            fonteSlider.dispatchEvent(new Event('input'));
        }
    }, 100);
}

function fecharModalOpcoesAdaptacao() {
    const modal = document.getElementById('modalOpcoesAdaptacao');
    if (modal) modal.style.display = 'none';
}

function ajustarFonteRapido(tamanho) {
    const slider = document.getElementById('fonteSlider');
    const tamanhoAtual = document.getElementById('tamanhoFonteAtual');
    const previewFonte = document.getElementById('previewFonte');
    
    if (slider) {
        slider.value = tamanho;
        if (tamanhoAtual) tamanhoAtual.textContent = tamanho + 'pt';
        if (previewFonte) previewFonte.style.fontSize = tamanho + 'pt';
        
        const checkbox = document.getElementById('optFonteDinamica');
        if (checkbox && !checkbox.checked) {
            checkbox.checked = true;
            const sliderContainer = document.getElementById('sliderContainer');
            if (sliderContainer) sliderContainer.style.display = 'block';
        }
    }
}

// ============================================
// FRENTE E VERSO
// ============================================
// Lê o checkbox "frente e verso" do modal e guarda o valor. Só atualiza se o
// checkbox existir (o modal pode já ter sido fechado numa chamada posterior).
function lerOpcaoFrenteVerso() {
    const el = document.getElementById('optFrenteVerso');
    if (el) window.__frenteVerso = el.checked;
    return window.__frenteVerso !== false; // padrão: ligado
}

/**
 * Junta o HTML de vários alunos em UM único documento.
 *
 * Cada aluno vira uma <section>. A partir do 2º, a section começa em página nova:
 *  - frenteVerso = true  -> "break-before: right": a prova só pode começar numa
 *    página da direita (frente da folha). Se a anterior terminou numa página
 *    ímpar, o navegador insere sozinho uma página em branco para completar a
 *    folha. Assim nenhuma prova cai no verso da folha de outro aluno.
 *  - frenteVerso = false -> "break-before: page": só quebra de página normal.
 */
function montarDocumentoVariosAlunos(htmls, frenteVerso) {
    const parser = new DOMParser();
    let estilos = '';
    let titulo = 'Provas';

    const secoes = htmls.map((html, i) => {
        const doc = parser.parseFromString(html, 'text/html');

        if (i === 0) {
            estilos = Array.from(doc.querySelectorAll('style')).map(s => s.textContent).join('\n');
            titulo = doc.title || titulo;
        }

        // Remove o quebra-página solto no final de cada prova
        // (ele gerava uma página em branco extra entre os alunos)
        doc.body.querySelectorAll(':scope > div[style*="page-break-after"]').forEach(el => el.remove());

        const classes = 'prova-aluno' + (i > 0 ? (frenteVerso ? ' nova-prova-fv' : ' nova-prova') : '');
        return `<section class="${classes}">${doc.body.innerHTML}</section>`;
    });

    return `<!DOCTYPE html>
<html lang="pt-BR">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>${titulo}</title>
<style>
${estilos}

/* ===== Separação entre provas de alunos diferentes ===== */
.prova-aluno { display: block; }
.prova-aluno.nova-prova {
    page-break-before: always;
    break-before: page;
}
.prova-aluno.nova-prova-fv {
    page-break-before: right;
    break-before: right;
}
</style>
</head>
<body>
${secoes.join('\n')}
</body>
</html>`;
}

async function gerarImpressaoNormal() {
    const { prova, questoes, qrCodeDataUrl } = window.provaParaImpressao || {};
    if (!prova) {
        console.error('❌ Dados da prova não encontrados');
        mostrarAlerta('mostrarAlertaGeralMinhasProvas', '❌ Erro: dados da prova não encontrados', 'error');
        return;
    }
    
    // Lê a opção de frente e verso antes de qualquer fechamento de modal
    lerOpcaoFrenteVerso();
    
    const tipoImpressao = document.querySelector('input[name="tipoImpressao"]:checked')?.value;
    
    const modalPergunta = document.getElementById('modalPerguntaAdaptacao');
    if (modalPergunta) modalPergunta.style.display = 'none';
    
    if (tipoImpressao === 'todos') {
        const alunos = window.alunosDaTurma || alunosDaTurma || [];
        if (alunos.length === 0) {
            mostrarAlerta('mostrarAlertaGeralMinhasProvas', '⚠️ Nenhum aluno encontrado nesta turma', 'info');
            return;
        }
        await gerarImpressaoTodosAlunos(prova, questoes, qrCodeDataUrl, {}, alunos);
        return;
    }
    
    const alunosSelecionados = getAlunosSelecionados();
    
    if (alunosSelecionados.length === 0) {
        mostrarAlerta('mostrarAlertaGeralMinhasProvas', '⚠️ Selecione pelo menos um aluno', 'info');
        mostrarModalPerguntaAdaptacao();
        return;
    }
    
    if (alunosSelecionados.length === 1) {
        // Um aluno: fluxo individual original
        const alunoId = alunosSelecionados[0].id;
        const alunoNome = alunosSelecionados[0].nome;
        
        let qrCodeAlunoUrl = null;
        try {
            const token = localStorage.getItem('auth_token');
            console.log(`📱 Buscando QR Code do aluno ${alunoId} no banco...`);
            
            const response = await fetch(`/api/aluno/qrcode/${alunoId}`, {
                method: 'GET',
                headers: {
                    'Authorization': `Bearer ${token}`,
                    'Content-Type': 'application/json'
                }
            });
            
            const data = await response.json();
            
            if (data.success && data.qrCode) {
                qrCodeAlunoUrl = data.qrCode;
                window.alunoSelecionadoNome = alunoNome;
                console.log(`✅ QR Code do aluno ${alunoNome} obtido do banco (gerado em ${data.geradoEm})`);
            } else {
                console.warn('⚠️ QR Code não encontrado no banco para o aluno:', alunoId);
                mostrarAlerta('mostrarAlertaGeralMinhasProvas', '⚠️ QR Code do aluno não encontrado. Peça para o aluno atualizar o cadastro.', 'warning');
            }
        } catch (error) {
            console.error('❌ Erro ao buscar QR Code do aluno no banco:', error);
            mostrarAlerta('mostrarAlertaGeralMinhasProvas', '❌ Erro ao buscar QR Code do aluno', 'error');
        }
        
        await gerarHTMLImpressao(prova, questoes, qrCodeDataUrl, {}, qrCodeAlunoUrl);
    } else {
        // Vários alunos: gera documento único com todos
        await gerarImpressaoTodosAlunos(prova, questoes, qrCodeDataUrl, {}, alunosSelecionados);
    }
}

async function gerarHTMLImpressao(prova, questoes, qrCodeDataUrl, opcoesAdaptacao = {}, qrCodeAlunoUrl = null) {
    mostrarAlerta('mostrarAlertaGeralMinhasProvas', '🖨️ Preparando impressão...', 'info');
    
    try {
        const printHTML = gerarHTMLProva(prova, questoes, qrCodeDataUrl, opcoesAdaptacao, qrCodeAlunoUrl);
        
        const printWindow = window.open('', '_blank');
        printWindow.document.write(printHTML);
        printWindow.document.close();
        
        printWindow.onload = function() {
            printWindow.print();
            printWindow.onafterprint = function() {
                printWindow.close();
            };
        };
        
        mostrarAlerta('mostrarAlertaGeralMinhasProvas', '✅ Impressão preparada!', 'success');
        
    } catch (error) {
        console.error('❌ Erro:', error);
        mostrarAlerta('mostrarAlertaGeralMinhasProvas', `❌ Erro: ${error.message}`, 'error');
    }
}

async function gerarImpressaoTodosAlunos(prova, questoes, qrCodeDataUrl, opcoesAdaptacao, alunos) {
    const frenteVerso = window.__frenteVerso !== false; // padrão: ligado
    
    mostrarAlerta(
        'mostrarAlertaGeralMinhasProvas',
        `🖨️ Gerando prova para ${alunos.length} aluno(s)${frenteVerso ? ' (frente e verso)' : ''}...`,
        'info'
    );
    
    try {
        const token = localStorage.getItem('auth_token');
        
        const alunosComQRCode = await Promise.all(alunos.map(async (aluno) => {
            const alunoId = aluno.id || aluno._id;
            const alunoNome = aluno.nome || aluno.alunoNome || 'Aluno';
            
            console.log(`📱 Buscando QR Code do aluno ${alunoNome} no banco...`);
            
            let qrCodeAlunoUrl = '';
            try {
                const response = await fetch(`/api/aluno/qrcode/${alunoId}`, {
                    method: 'GET',
                    headers: {
                        'Authorization': `Bearer ${token}`,
                        'Content-Type': 'application/json'
                    }
                });
                
                const data = await response.json();
                if (data.success && data.qrCode) {
                    qrCodeAlunoUrl = data.qrCode;
                    console.log(`✅ QR Code do aluno ${alunoNome} obtido do banco`);
                } else {
                    console.warn(`⚠️ QR Code não encontrado para ${alunoNome}`);
                }
            } catch (error) {
                console.error(`❌ Erro ao buscar QR Code para ${alunoNome}:`, error);
            }
            
            return { 
                ...aluno, 
                qrCodeDataUrl: qrCodeAlunoUrl,
                id: alunoId,
                nome: alunoNome
            };
        }));
        
        // Gera o HTML de cada aluno (um documento por aluno)
        const htmls = [];
        
        for (let i = 0; i < alunosComQRCode.length; i++) {
            const aluno = alunosComQRCode[i];
            
            console.log(`📄 Gerando prova para: ${aluno.nome} (${i + 1}/${alunosComQRCode.length})`);
            
            window.alunoSelecionadoNome = aluno.nome;
            
            htmls.push(gerarHTMLProva(prova, questoes, qrCodeDataUrl, opcoesAdaptacao, aluno.qrCodeDataUrl));
        }
        
        // Junta tudo em UM documento; cada aluno começa numa folha nova
        // (com página em branco automática se precisar, no modo frente e verso)
        const htmlCompleto = montarDocumentoVariosAlunos(htmls, frenteVerso);
        
        const printWindow = window.open('', '_blank');
        if (!printWindow) {
            mostrarAlerta('mostrarAlertaGeralMinhasProvas', '⚠️ Permita pop-ups para abrir a impressão', 'warning');
            return;
        }
        
        printWindow.document.write(htmlCompleto);
        printWindow.document.close();
        
        printWindow.onload = function() {
            setTimeout(() => {
                printWindow.print();
                printWindow.onafterprint = function() {
                    printWindow.close();
                };
            }, 500);
        };
        
        mostrarAlerta('mostrarAlertaGeralMinhasProvas', `✅ Impressão preparada para ${alunosComQRCode.length} aluno(s)!`, 'success');
        
    } catch (error) {
        console.error('❌ Erro:', error);
        mostrarAlerta('mostrarAlertaGeralMinhasProvas', `❌ Erro: ${error.message}`, 'error');
    }
}

async function gerarImpressaoAdaptada() {
    const { prova, questoes, qrCodeDataUrl } = window.provaParaImpressao || {};
    if (!prova) {
        console.error('❌ Dados da prova não encontrados');
        mostrarAlerta('mostrarAlertaGeralMinhasProvas', '❌ Erro: dados da prova não encontrados', 'error');
        return;
    }

    // Lê a opção de frente e verso antes de qualquer fechamento de modal
    lerOpcaoFrenteVerso();

    const fonteDinamicaHabilitada = document.getElementById('optFonteDinamica')?.checked || false;
    const tamanhoFonte = fonteDinamicaHabilitada ? (document.getElementById('fonteSlider')?.value || 12) : 12;
    
    const opcoes = {
        fonteAmpliada: fonteDinamicaHabilitada ? tamanhoFonte : false,
        fontePersonalizada: fonteDinamicaHabilitada ? tamanhoFonte : false,
        negrito: document.getElementById('optNegrito')?.checked || false,
        altoContraste: document.getElementById('optAltoContraste')?.checked || false,
        layoutSimplificado: document.getElementById('optLayoutSimplificado')?.checked || false,
        tamanhoFonte: parseInt(tamanhoFonte),
        caixaAlta: document.getElementById('optCaixaAlta')?.checked || false
    };
    
    console.log('🎨 Opções de adaptação selecionadas:', opcoes);
    
    const tipoImpressao = document.querySelector('input[name="tipoImpressao"]:checked')?.value || 'individual';
    
    const nenhumaOpcao = !opcoes.fontePersonalizada && !opcoes.negrito && !opcoes.altoContraste && !opcoes.layoutSimplificado && !opcoes.caixaAlta;
    
    if (nenhumaOpcao) {
        const confirmar = await confirm('Nenhuma opção de adaptação foi selecionada. Deseja imprimir a prova normalmente?');
        if (confirmar) {
            await gerarImpressaoNormal();
        } else {
            mostrarModalOpcoesAdaptacao();
        }
        return;
    }
    
    const modalOpcoes = document.getElementById('modalOpcoesAdaptacao');
    const modalPergunta = document.getElementById('modalPerguntaAdaptacao');
    if (modalOpcoes) modalOpcoes.style.display = 'none';
    if (modalPergunta) modalPergunta.style.display = 'none';
    
    if (tipoImpressao === 'todos') {
        const alunos = alunosDaTurma || [];
        if (alunos.length === 0) {
            mostrarAlerta('mostrarAlertaGeralMinhasProvas', '⚠️ Nenhum aluno encontrado nesta turma', 'info');
            return;
        }
        await gerarImpressaoTodosAlunos(prova, questoes, qrCodeDataUrl, opcoes, alunos);
        return;
    }
    
    const alunosSelecionados = getAlunosSelecionados();
    
    if (alunosSelecionados.length === 0) {
        mostrarAlerta('mostrarAlertaGeralMinhasProvas', '⚠️ Selecione pelo menos um aluno', 'info');
        mostrarModalPerguntaAdaptacao();
        return;
    }
    
    if (alunosSelecionados.length === 1) {
        const alunoId = alunosSelecionados[0].id;
        const alunoNome = alunosSelecionados[0].nome;
        let qrCodeAlunoUrl = null;
        
        try {
            const token = localStorage.getItem('auth_token');
            console.log(`📱 Buscando QR Code do aluno ${alunoId} no banco...`);
            
            const response = await fetch(`/api/aluno/qrcode/${alunoId}`, {
                method: 'GET',
                headers: {
                    'Authorization': `Bearer ${token}`,
                    'Content-Type': 'application/json'
                }
            });
            
            const data = await response.json();
            
            if (data.success && data.qrCode) {
                qrCodeAlunoUrl = data.qrCode;
                window.alunoSelecionadoNome = alunoNome;
                console.log(`✅ QR Code do aluno ${alunoNome} obtido do banco`);
            } else {
                console.warn('⚠️ QR Code não encontrado no banco para o aluno:', alunoId);
                mostrarAlerta('mostrarAlertaGeralMinhasProvas', '⚠️ QR Code do aluno não encontrado. Peça para o aluno atualizar o cadastro.', 'warning');
            }
        } catch (error) {
            console.error('❌ Erro ao buscar QR Code do aluno no banco:', error);
        }
        
        await gerarHTMLImpressao(prova, questoes, qrCodeDataUrl, opcoes, qrCodeAlunoUrl);
    } else {
        await gerarImpressaoTodosAlunos(prova, questoes, qrCodeDataUrl, opcoes, alunosSelecionados);
    }
}