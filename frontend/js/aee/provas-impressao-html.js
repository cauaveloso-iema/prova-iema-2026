// frontend/js/aee/provas-impressao-html.js (extraído de aee-module.js)
// Requer js/aee-module.js carregado antes.

Object.assign(window.AeeModule, {

    // ============================================================================
    // IMPRESSÃO NORMAL (com fallback se não houver alunos)
    // ============================================================================
    async _gerarImpressaoNormalAEE() {
        console.log('🖨️ Gerando impressão normal...');

        const { prova, questoes, qrCodeDataUrl } = window.provaParaImpressao || {};
        if (!prova) {
            this.mostrarToast('❌ Erro: dados da prova não encontrados', 'error');
            return;
        }

        const tipoImpressao = document.querySelector('input[name="aeeTipoImpressao"]:checked')?.value;
        const selectAluno = document.getElementById('aeeSelectAlunoImpressao');
        const alunoId = selectAluno?.value;
        const alunoNome = selectAluno?.options[selectAluno.selectedIndex]?.text.split('(')[0].trim();

        this._fecharModaisImpressaoAEE();

        // 🔥 Se não há alunos, imprime só a prova (sem QR Code de aluno)
        const alunos = window.alunosDaTurma || [];
        if (alunos.length === 0) {
            console.log('ℹ️ Sem alunos - imprimindo prova sem QR Code de aluno');
            await this._gerarHTMLImpressaoAEE(prova, questoes, qrCodeDataUrl, {}, null, null);
            return;
        }

        if (tipoImpressao === 'todos') {
            await this._gerarImpressaoTodosAlunosAEE(prova, questoes, qrCodeDataUrl, {}, alunos);
            return;
        }

        if (!alunoId) {
            this.mostrarToast('⚠️ Selecione um aluno ou escolha "todos"', 'info');
            this._mostrarModalPerguntaAdaptacao();
            return;
        }

        // Tenta buscar QR Code do aluno (silencioso se falhar)
        let qrCodeAlunoUrl = null;
        try {
            const token = this.getToken();
            const response = await fetch(`/api/aluno/qrcode/${alunoId}`, {
                headers: { 'Authorization': `Bearer ${token}` }
            });

            if (response.ok) {
                const contentType = response.headers.get('content-type');
                if (contentType && contentType.includes('application/json')) {
                    const data = await response.json();
                    if (data.success && data.qrCode) {
                        qrCodeAlunoUrl = data.qrCode;
                        console.log('✅ QR Code do aluno obtido');
                    }
                }
            }
        } catch (error) {
            console.log('ℹ️ Sem QR Code do aluno');
        }

        await this._gerarHTMLImpressaoAEE(prova, questoes, qrCodeDataUrl, {}, qrCodeAlunoUrl, alunoNome);
    },

    // ============================================================================
    // IMPRESSÃO COM OPÇÕES
    // ============================================================================
    async _gerarImpressaoComOpcoesAEE() {
        console.log('🎨 Gerando impressão com opções...');

        const { prova, questoes, qrCodeDataUrl } = window.provaParaImpressao || {};
        if (!prova) {
            this.mostrarToast('❌ Dados da prova não encontrados', 'error');
            return;
        }

        const fonteDinamicaHabilitada = document.getElementById('aeeOptFonteDinamica')?.checked || false;
        const tamanhoFonte = fonteDinamicaHabilitada ? (document.getElementById('aeeFonteSlider')?.value || 12) : 12;

        const opcoes = {
            fonteAmpliada: fonteDinamicaHabilitada ? tamanhoFonte : false,
            fontePersonalizada: fonteDinamicaHabilitada ? tamanhoFonte : false,
            negrito: document.getElementById('aeeOptNegrito')?.checked || false,
            altoContraste: document.getElementById('aeeOptAltoContraste')?.checked || false,
            layoutSimplificado: document.getElementById('aeeOptLayoutSimplificado')?.checked || false,
            tamanhoFonte: parseInt(tamanhoFonte),
            caixaAlta: document.getElementById('aeeOptCaixaAlta')?.checked || false
        };

        const nenhumaOpcao = !opcoes.fonteAmpliada && !opcoes.negrito &&
                            !opcoes.altoContraste && !opcoes.layoutSimplificado && !opcoes.caixaAlta;

        if (nenhumaOpcao) {
            const confirmar = confirm('Nenhuma opção de adaptação foi selecionada.\n\nDeseja imprimir a prova normalmente?');
            if (confirmar) {
                this._fecharModalOpcoesAdaptacaoAEE();
                this._fecharModaisImpressaoAEE();
                await this._gerarImpressaoNormalAEE();
            }
            return;
        }

        const tipoImpressao = document.querySelector('input[name="aeeTipoImpressao"]:checked')?.value;
        const selectAluno = document.getElementById('aeeSelectAlunoImpressao');
        const alunoId = selectAluno?.value;
        const alunoNome = selectAluno?.options[selectAluno.selectedIndex]?.text.split('(')[0].trim();

        this._fecharModaisImpressaoAEE();

        if (tipoImpressao === 'todos') {
            const alunos = window.alunosDaTurma || [];
            if (alunos.length === 0) {
                this.mostrarToast('⚠️ Nenhum aluno encontrado', 'info');
                return;
            }
            await this._gerarImpressaoTodosAlunosAEE(prova, questoes, qrCodeDataUrl, opcoes, alunos);
            return;
        }

        if (!alunoId) {
            this.mostrarToast('⚠️ Selecione um aluno', 'info');
            this._mostrarModalPerguntaAdaptacao();
            return;
        }

        let qrCodeAlunoUrl = null;
        try {
            const token = this.getToken();
            const response = await fetch(`/api/aluno/qrcode/${alunoId}`, {
                headers: { 'Authorization': `Bearer ${token}` }
            });
            const data = await response.json();
            if (data.success && data.qrCode) qrCodeAlunoUrl = data.qrCode;
        } catch (error) {
            console.warn('⚠️ Sem QR Code:', error.message);
        }

        await this._gerarHTMLImpressaoAEE(prova, questoes, qrCodeDataUrl, opcoes, qrCodeAlunoUrl, alunoNome);
    },

    // ============================================================================
    // IMPRESSÃO PARA TODOS OS ALUNOS
    // ============================================================================
    async _gerarImpressaoTodosAlunosAEE(prova, questoes, qrCodeDataUrl, opcoesAdaptacao, alunos) {
        this.mostrarToast(`🖨️ Gerando prova para ${alunos.length} aluno(s)...`, 'info');

        try {
            const token = this.getToken();

            const alunosComQRCode = await Promise.all(alunos.map(async (aluno) => {
                const alunoId = aluno.id || aluno._id;
                const alunoNome = aluno.nome || aluno.alunoNome || 'Aluno';
                let qrCodeAlunoUrl = '';

                try {
                    const response = await fetch(`/api/aluno/qrcode/${alunoId}`, {
                        headers: { 'Authorization': `Bearer ${token}` }
                    });
                    const data = await response.json();
                    if (data.success && data.qrCode) qrCodeAlunoUrl = data.qrCode;
                } catch (error) {
                    console.error(`❌ QR ${alunoNome}:`, error);
                }

                return { ...aluno, qrCodeDataUrl: qrCodeAlunoUrl, id: alunoId, nome: alunoNome };
            }));

            let htmlCompleto = '';
            for (let i = 0; i < alunosComQRCode.length; i++) {
                const aluno = alunosComQRCode[i];
                const htmlAluno = this._gerarHTMLProvaCompletaAEE(prova, questoes, qrCodeDataUrl, opcoesAdaptacao, aluno.qrCodeDataUrl, aluno.nome);
                htmlCompleto += htmlAluno;

                if (i < alunosComQRCode.length - 1) {
                    htmlCompleto += `<div style="page-break-before: always; break-before: page;"></div>`;
                }
            }

            const printWindow = window.open('', '_blank');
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

            this.mostrarToast(`✅ Impressão preparada para ${alunosComQRCode.length} aluno(s)!`, 'success');

        } catch (error) {
            console.error('❌ Erro:', error);
            this.mostrarToast(`❌ Erro: ${error.message}`, 'error');
        }
    },

    // ============================================================================
    // GERAR HTML E IMPRIMIR
    // ============================================================================
    async _gerarHTMLImpressaoAEE(prova, questoes, qrCodeDataUrl, opcoesAdaptacao = {}, qrCodeAlunoUrl = null, alunoNome = null) {
        try {
            const printHTML = this._gerarHTMLProvaCompletaAEE(prova, questoes, qrCodeDataUrl, opcoesAdaptacao, qrCodeAlunoUrl, alunoNome);
            const printWindow = window.open('', '_blank');
            printWindow.document.write(printHTML);
            printWindow.document.close();
            printWindow.onload = () => {
                printWindow.print();
                printWindow.onafterprint = () => printWindow.close();
            };
            this.mostrarToast('✅ Impressão preparada!', 'success');
        } catch (error) {
            console.error('❌ Erro:', error);
            this.mostrarToast(`❌ Erro: ${error.message}`, 'error');
        }
    },

    // ============================================================================
    // 🔥 GERAR HTML COMPLETO DA PROVA (idêntico admin-simples)
    // ============================================================================
    _gerarHTMLProvaCompletaAEE(prova, questoes, qrCodeDataUrl, opcoesAdaptacao = {}, qrCodeAlunoUrl = null, alunoNome = null) {
        const provaTitulo = prova.titulo || 'Prova sem título';
        const logoIema = '/uploads/logo-iema.png';
        const dataFormatada = new Date().toLocaleDateString('pt-BR');

        const totalQuestoes = questoes.length;
        const turmaNome = prova.turma?.nome || 'Turma não especificada';
        const disciplina = prova.turma?.disciplina || 'Disciplina não especificada';
        const professorNome = prova.professor?.nome || prova.professor || 'Professor';
        const periodo = prova.periodo ? `${prova.periodo}º Período` : '1º Período';

        const isAdaptada = prova.tipoProva === 'adaptada' || prova.adaptada === true || prova.tipo === 'adaptada';
        const letrasUsadas = isAdaptada ? ['A', 'B', 'C'] : ['A', 'B', 'C', 'D', 'E'];

        // 🔥 LIMPA PREFIXOS DUPLICADOS: A), a), A., A -, (A), etc
        const limparPrefixoOpcao = (texto, letra) => {
            if (!texto) return 'Opção não disponível';
            let textoLimpo = String(texto).trim();
            const letraUpper = letra.toUpperCase();

            const padroes = [
                new RegExp(`^\\(${letraUpper}\\)\\s*`, 'i'),
                new RegExp(`^${letraUpper}\\)\\s*`, 'i'),
                new RegExp(`^${letraUpper}\\.\\s*`, 'i'),
                new RegExp(`^${letraUpper}\\s*-\\s*`, 'i'),
                new RegExp(`^${letraUpper}:\\s*`, 'i'),
                new RegExp(`^${letraUpper}\\s+`, 'i'),
            ];

            for (const padrao of padroes) {
                if (padrao.test(textoLimpo)) {
                    textoLimpo = textoLimpo.replace(padrao, '').trim();
                    break;
                }
            }
            return textoLimpo || 'Opção não disponível';
        };

        let adaptacoesTexto = '';
        const temAdaptacoes = opcoesAdaptacao.fonteAmpliada || opcoesAdaptacao.negrito ||
                            opcoesAdaptacao.altoContraste || opcoesAdaptacao.layoutSimplificado || opcoesAdaptacao.caixaAlta;

        if (temAdaptacoes) {
            const adaptacoesSelecionadas = [];
            if (opcoesAdaptacao.fonteAmpliada) adaptacoesSelecionadas.push('Fonte Ampliada');
            if (opcoesAdaptacao.negrito) adaptacoesSelecionadas.push('Texto em Negrito');
            if (opcoesAdaptacao.altoContraste) adaptacoesSelecionadas.push('Alto Contraste');
            if (opcoesAdaptacao.layoutSimplificado) adaptacoesSelecionadas.push('Layout Simplificado');
            if (opcoesAdaptacao.caixaAlta) adaptacoesSelecionadas.push('Caixa Alta');

            adaptacoesTexto = `
                <div style="background: #fef3c7; border-left: 4px solid #f59e0b; padding: 8px 12px; margin: 10px 0; border-radius: 8px;">
                    <p style="margin: 0; font-size: 0.85rem; color: #92400e;">
                        <i class="fas fa-universal-access"></i> <strong>Prova Adaptada</strong> - ${adaptacoesSelecionadas.join(', ')}.
                    </p>
                </div>
            `;
        }

        let questoesHTML = '';
        questoes.forEach((questao, index) => {
            const opcoes = questao.opcoes || [];
            const opcoesFormatadas = opcoes.map((opcao, optIndex) => {
                const letra = letrasUsadas[optIndex];
                const textoLimpo = limparPrefixoOpcao(opcao, letra);
                return { letra, texto: textoLimpo };
            });

            questoesHTML += `
                <div class="questao-print">
                    <div class="questao-numero">Questão ${index + 1} ${isAdaptada ? '(Prova Adaptada - 3 alternativas)' : ''}</div>
                    <div class="questao-texto"><strong>${questao.pergunta || 'Pergunta não disponível'}</strong></div>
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

        const gerarCartaoResposta = () => {
            const qrCodeArea = qrCodeDataUrl ? `
                <div style="text-align: center; margin-top: 10px; padding: 8px; background: #f9f9f9; border: 1px solid #ddd; border-radius: 8px; display: inline-block;">
                    <div style="display: flex; flex-direction: column; align-items: center; gap: 8px;">
                        <img src="${qrCodeDataUrl}" style="width: 85px; height: auto; border: 1px solid #ccc; border-radius: 8px;" alt="QR">
                        <div style="font-size: 9px; color: #666; text-align: center;">
                            <strong>📱 Correção Automática</strong><br>Escaneie este QR Code
                        </div>
                    </div>
                </div>
            ` : '';

            const qrCodeAlunoArea = qrCodeAlunoUrl ? `
                <div style="text-align: center; margin-top: 10px; padding: 8px; background: #f9f9f9; border: 1px solid #ddd; border-radius: 8px; display: inline-block;">
                    <div style="display: flex; flex-direction: column; align-items: center; gap: 8px;">
                        <img src="${qrCodeAlunoUrl}" style="width: 85px; height: auto; border: 1px solid #ccc; border-radius: 8px;" alt="QR Aluno">
                        <div style="font-size: 9px; color: #666; text-align: center;">
                            <strong>👤 Identificação</strong><br>${alunoNome || 'Aluno'}
                        </div>
                    </div>
                </div>
            ` : '';

            return `
                <div style="text-align: center;">
                    <div class="cartao-header" style="margin-bottom: 8px;">
                        <h4 style="margin: 0 0 5px 0; font-size: 11pt; font-weight: bold;">📝 CARTÃO-RESPOSTA</h4>
                        <div class="instrucoes-cartao" style="font-size: 8pt; color: #333; text-align: center; padding: 8px; background: #fef3c7; border-radius: 6px;">
                            <p style="margin: 0;"><strong>INSTRUÇÕES PARA PREENCHIMENTO</strong></p>
                            <p style="margin: 5px 0 0 0;">Use caneta esferográfica azul ou preta. Será anulada a questão com rasura ou mais de uma alternativa assinalada.</p>
                        </div>
                    </div>
                    <div class="cartao-resposta" style="position: relative; margin: 8px auto; border: 2px solid #000; padding: 15px 12px 12px 12px; background: #fff; display: inline-block; width: 85%; box-sizing: border-box; max-width: 650px;">
                        <div style="position: absolute; top: 5px; left: 5px; width: 25px; height: 25px; background: #000; z-index: 5;"></div>
                        <div style="position: absolute; top: 5px; right: 5px; width: 25px; height: 25px; background: #000; z-index: 5;"></div>
                        <div style="position: absolute; bottom: 5px; left: 5px; width: 25px; height: 25px; background: #000; z-index: 5;"></div>
                        <div style="position: absolute; bottom: 5px; right: 5px; width: 25px; height: 25px; background: #000; z-index: 5;"></div>
                        <table style="width: 100%; border-collapse: collapse; border: 1px solid #000;">
                            <thead><tr style="background: #e8e8e8;"><th style="border: 1px solid #000; padding: 6px 3px; text-align: center; font-weight: bold; font-size: 8pt; width: 35px;">Q</th>${letrasUsadas.map(letra => `<th style="border: 1px solid #000; padding: 6px 3px; text-align: center; font-weight: bold; font-size: 8pt; width: 35px;">${letra}</th>`).join('')}</tr></thead>
                            <tbody>${Array.from({ length: totalQuestoes }, (_, i) => `<tr><td style="border: 1px solid #000; padding: 5px 3px; text-align: center; font-weight: bold; font-size: 8pt;">${i + 1}</td>${letrasUsadas.map(() => `<td style="border: 1px solid #000; padding: 5px 3px; text-align: center;"><div style="width: 12px; height: 12px; border: 1.5px solid #000; border-radius: 50%; margin: 0 auto;"></div></td>`).join('')}</tr>`).join('')}</tbody>
                        </table>
                    </div>
                    <div style="display: flex; justify-content: center; align-items: center; gap: 40px; margin-top: 15px; flex-wrap: wrap;">${qrCodeArea}${qrCodeAlunoArea}</div>
                </div>
            `;
        };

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
                .opcao-linha .opcao-letra, .opcao-linha .opcao-texto, .print-header .student-row {
                    text-transform: uppercase !important;
                }
            `;
        }

        if (opcoesAdaptacao.fontePersonalizada && opcoesAdaptacao.tamanhoFonte) {
            const t = opcoesAdaptacao.tamanhoFonte;
            cssAdaptacoes += `
                body { font-size: ${t}pt !important; }
                .questao-texto { font-size: ${t}pt !important; }
                .opcao-linha { font-size: ${t - 2}pt !important; }
                .instrucoes-cartao { font-size: ${t - 5}pt !important; }
                .rascunho-area small { font-size: ${t - 5}pt !important; }
                .questao-numero { font-size: ${t - 2}pt !important; }
                .print-header h1 { font-size: ${t + 4}pt !important; }
                .print-prova-info h3 { font-size: ${t + 2}pt !important; }
                .campos-box .campo-label, .student-item .label { font-size: ${t - 2}pt !important; }
                .instrucoes-box li, .instrucoes-box h4, .info-linha, .info-item { font-size: ${t - 4}pt !important; }
                .cartao-resposta th, .cartao-resposta td { font-size: ${t - 4}pt !important; }
                .instrucoes-cartao p { font-size: ${t - 4}pt !important; }
                .print-footer { font-size: ${t - 4.5}pt !important; }
            `;
        } else if (opcoesAdaptacao.fonteAmpliada) {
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
                body { background: #000 !important; color: #fff !important; }
                .print-header, .campos-box, .instrucoes-box, .print-prova-info,
                .cartao-resposta, .questao-print, .rascunho-area, .info-linha {
                    background: #000 !important; color: #fff !important; border-color: #fff !important;
                }
                .underline, .campo-underline { border-bottom-color: #fff !important; }
                .rascunho-linhas { background: repeating-linear-gradient(transparent, transparent 16px, #fff 16px, #fff 18px) !important; }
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
                        .questao-print { page-break-inside: avoid; }
                        .cartao-resposta { page-break-inside: avoid; }
                        .questoes-container { page-break-before: always; margin-top: 0; }
                    }
                    body { font-family: 'Times New Roman', serif; font-size: 12pt; line-height: 1.3; margin: 0; padding: 0.4in; background: white; color: black; }
                    .print-header { text-align: center; margin-bottom: 6px; padding-bottom: 6px; border-bottom: 2px solid #000; }
                    .print-logo { max-width: 999px; width: 100%; height: auto; display: block; margin: 0 auto 3px auto; }
                    .print-header h1 { font-size: 14pt; font-weight: bold; margin: 0 0 5px 0; }
                    .student-row { display: flex; justify-content: space-between; margin: 4px 0; gap: 15px; }
                    .student-item { flex: 1; display: flex; align-items: baseline; gap: 6px; }
                    .label { font-weight: bold; min-width: 65px; font-size: 10pt; }
                    .underline { border-bottom: 1px dotted #000; flex: 1; height: 16px; }
                    .campos-box { margin: 6px 0; border: 2px solid #000; padding: 5px 12px; display: flex; justify-content: space-between; gap: 20px; }
                    .campo-item { flex: 1; display: flex; align-items: baseline; gap: 6px; }
                    .campo-label { font-weight: bold; min-width: 35px; font-size: 10pt; }
                    .campo-underline { border-bottom: 1px dotted #000; flex: 1; height: 16px; }
                    .instrucoes-box { margin: 6px 0; border: 1px solid #ccc; padding: 8px 12px; background: #fefefe; border-radius: 4px; }
                    .instrucoes-box h4 { margin: 0 0 5px 0; font-size: 10pt; font-weight: bold; color: #4f46e5; text-align: center; }
                    .instrucoes-box ul { margin: 0; padding-left: 20px; }
                    .instrucoes-box li { margin-bottom: 3px; font-size: 8.5pt; line-height: 1.3; }
                    .print-prova-info { margin: 8px 0; padding: 5px 8px; border: 1px solid #ddd; background: #fafafa; }
                    .print-prova-info h3 { margin: 0 0 3px 0; font-size: 11pt; text-align: center; font-weight: bold; }
                    .info-linha { display: flex; justify-content: space-between; flex-wrap: wrap; gap: 8px; font-size: 8pt; border-top: 1px solid #eee; padding-top: 4px; margin-top: 4px; }
                    .questao-print { margin-bottom: 20px; }
                    .questao-numero { font-weight: bold; margin-bottom: 6px; border-bottom: 1px solid #ccc; padding-bottom: 3px; font-size: 10pt; }
                    .questao-texto { margin-bottom: 10px; margin-left: 8px; line-height: 1.4; font-size: 11pt; }
                    .opcao-linha { margin: 6px 0 6px 18px; display: flex; font-size: 10pt; }
                    .opcao-letra { min-width: 22px; font-weight: 500; }
                    .rascunho-area { margin-top: 8px; border-top: 1px dashed #ccc; padding-top: 5px; }
                    .rascunho-area small { font-size: 7pt; }
                    .rascunho-linhas { min-height: 35px; background: repeating-linear-gradient(transparent, transparent 16px, #eee 16px, #eee 18px); }
                    .print-footer { margin-top: 25px; text-align: center; font-size: 7.5pt; color: #666; border-top: 1px solid #ccc; padding-top: 8px; }
                    ${cssAdaptacoes}
                </style>
            </head>
            <body>
                <div class="print-header">
                    <img src="${logoIema}" class="print-logo" alt="IEMA" onerror="this.style.display='none'">
                    <h1>IEMA PLENO: SÃO LUÍS - CENTRO</h1>
                    <div class="student-row">
                        <div class="student-item"><span class="label">ESTUDANTE:</span><span class="underline"></span></div>
                    </div>
                    <div class="student-row">
                        <div class="student-item"><span class="label">CURSO:</span><span class="underline"></span></div>
                        <div class="student-item"><span class="label">TURMA:</span><span class="underline"></span></div>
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
                <div class="questoes-container">${questoesHTML}</div>
                <div class="print-footer">
                    <p>EducaPleno - ${dataFormatada}</p>
                    <p>📱 Escaneie o QR Code para correção automática</p>
                    <p style="font-size: 6pt;">Aluno: ${alunoNome || '_________________'} | Turma: ${turmaNome} | Código: ${prova.codigo || 'N/A'}</p>
                </div>
                <div style="page-break-after: always;"></div>
            </body>
            </html>
        `;
    },

    _gerarHTMLProvaFallback(prova, questoes) {
        let questoesHtml = '';
        questoes.forEach((q, idx) => {
            questoesHtml += `
                <div style="margin-bottom: 22px;">
                    <div style="font-weight: bold; border-bottom: 1px solid #ccc; padding-bottom: 4px; margin-bottom: 8px;">
                        Questão ${idx + 1}
                    </div>
                    <div style="margin-bottom: 10px;">${q.pergunta}</div>
                    <div style="margin-left: 15px;">
                        ${(q.opcoes || []).map((op, i) => `
                            <div style="display: flex; margin: 6px 0;">
                                <span style="font-weight: 600; min-width: 24px;">${String.fromCharCode(65 + i)})</span>
                                <span>${op}</span>
                            </div>
                        `).join('')}
                    </div>
                </div>
            `;
        });

        const html = `<!DOCTYPE html>
            <html>
            <head>
                <meta charset="UTF-8">
                <title>${this.escapeHtml(prova.titulo)}</title>
                <style>
                    @page { size: A4; margin: 15mm; }
                    body { font-family: 'Times New Roman', serif; font-size: 11pt; line-height: 1.4; }
                    .header { text-align: center; border-bottom: 2px solid #000; padding-bottom: 10px; margin-bottom: 20px; }
                    .btn-print { display: block; margin: 15px auto; padding: 10px 24px; background: #667eea; color: white; border: none; border-radius: 8px; cursor: pointer; font-weight: bold; }
                    @media print { .btn-print { display: none; } }
                </style>
            </head>
            <body>
                <button class="btn-print" onclick="window.print()">🖨️ Imprimir</button>
                <div class="header">
                    <h1>IEMA PLENO: SÃO LUÍS - CENTRO</h1>
                    <h2>${this.escapeHtml(prova.titulo)}</h2>
                </div>
                ${questoesHtml}
            </body>
            </html>`;

        const win = window.open('', '_blank');
        win.document.write(html);
        win.document.close();
        win.onload = () => setTimeout(() => win.print(), 500);
    },

});
