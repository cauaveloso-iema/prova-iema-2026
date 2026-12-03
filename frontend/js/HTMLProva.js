/**
 * HTMLProva.js
 * Geração centralizada do HTML de impressão da prova.
 * Usado tanto pelo Painel do Professor quanto pelo Painel do Admin.
 *
 * Uso:
 *   const html = window.HTMLProva.gerar(prova, questoes, qrCodeDataUrl, opcoesAdaptacao, qrCodeAlunoUrl, alunoNome);
 *   window.HTMLProva.imprimir(prova, questoes, qrCodeDataUrl, opcoesAdaptacao, qrCodeAlunoUrl, alunoNome);
 */

(function (global) {
    'use strict';

    // ============================================
    // FUNÇÃO PRINCIPAL: GERA O HTML DA PROVA
    // ============================================
    function gerarHTMLProva(prova, questoes, qrCodeDataUrl, opcoesAdaptacao, qrCodeAlunoUrl, alunoNome) {
        opcoesAdaptacao = opcoesAdaptacao || {};
        alunoNome = alunoNome || (typeof window !== 'undefined' ? window.alunoSelecionadoNome : null) || null;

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

        // Só questões objetivas vão para o cartão-resposta
        const questoesObjetivas = questoes.filter(q => {
            const opcoes = q.opcoes || [];
            const tipo = (q.tipo || q.tipoQuestao || '').toString().toLowerCase();
            const isDiscursiva = tipo === 'discursiva' || tipo === 'dissertativa' || tipo === 'aberta' ||
                                (opcoes.length === 0 && !q.alternativas);
            return !isDiscursiva;
        });
        const totalObjetivas = questoesObjetivas.length;

        // ============================================
        // TEXTO DE ADAPTAÇÕES
        // ============================================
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
                                <span class="pagina-resposta-info">Aluno: ${alunoNome || '_________________'}</span>
                            </div>
                            <div class="pagina-resposta-linhas">
                                ${Array.from({ length: 22 }).map(() => `<div class="linha-pautada"></div>`).join('')}
                            </div>
                        </div>
                    </div>
                `;
                return;
            }

            // ===== QUESTÃO OBJETIVA =====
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
            if (totalObjetivas === 0) return '';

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
                            ${alunoNome || 'Aluno'}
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
                                ${Array.from({ length: totalObjetivas }, (_, i) => {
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
                .underline, .campo-underline { border-bottom-color: #ffffff !important; }
                .rascunho-linhas { background: repeating-linear-gradient(transparent, transparent 16px, #ffffff 16px, #ffffff 18px) !important; }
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
                        .questao-discursiva-container { page-break-inside: avoid; }
                        .questao-print { page-break-inside: avoid; }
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

                    .pagina-resposta-discursiva {
                        flex-grow: 1;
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
                        gap: 24px;
                        padding-top: 6px;
                    }

                    .linha-pautada {
                        border-bottom: 1px solid #ccc;
                        flex-grow: 1;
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
                    <p style="font-size: 6pt;">Aluno: ${alunoNome || '_________________'} | Turma: ${turmaNome} | Código: ${prova.codigo || 'N/A'}</p>
                </div>

                <div style="page-break-after: always;"></div>
            </body>
            </html>
        `;
    }

    // ============================================
    // ABRE JANELA E IMPRIME
    // ============================================
    function imprimir(prova, questoes, qrCodeDataUrl, opcoesAdaptacao, qrCodeAlunoUrl, alunoNome) {
        const html = gerarHTMLProva(prova, questoes, qrCodeDataUrl, opcoesAdaptacao, qrCodeAlunoUrl, alunoNome);
        const printWindow = window.open('', '_blank');
        printWindow.document.write(html);
        printWindow.document.close();
        printWindow.onload = () => {
            printWindow.print();
            printWindow.onafterprint = () => printWindow.close();
        };
    }

    // ============================================
    // EXPORTA GLOBAL
    // ============================================
    global.HTMLProva = {
        gerar: gerarHTMLProva,
        imprimir: imprimir
    };

})(window);