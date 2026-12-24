// frontend/js/aee/provas-impressao-html.js (extraído de aee-module.js)
// Requer js/aee-module.js e js/aee/provas-impressao-modais.js carregados antes.
// Mesma lógica de impressão do admin e do professor:
//  - um ou vários alunos (documento único, cada aluno em folha nova)
//  - frente e verso: o sistema CONTA as páginas de cada prova e, se forem ímpares,
//    insere uma página em branco explícita (não depende de break-before: right)
//  - questões objetivas e discursivas
//  - adaptações de acessibilidade

(function () {
    'use strict';

    // ============================================
    // ANÁLISE DOS DADOS DA PROVA
    // Tudo que a impressão precisa saber é calculado AQUI, a partir das questões
    // exatamente como estão salvas agora (inclusive depois de edições):
    //   - tipo de cada questão (objetiva / discursiva);
    //   - quantas alternativas cada questão tem;
    //   - se a prova é adaptada (TODAS as objetivas com exatamente 3 alternativas);
    //   - quantas letras e quantas colunas o cartão-resposta terá.
    // Assim a prova impressa e o cartão nunca ficam diferentes das questões reais.
    // ============================================
    const IMPRESSAO_LETRAS = 'ABCDEFGHIJ'.split('');
    const IMPRESSAO_MAX_LINHAS_POR_COLUNA_CARTAO = 20;
    const IMPRESSAO_MAX_COLUNAS_CARTAO = 3;

    function escHtmlImpressao(valor) {
        return String(valor ?? '')
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    }

    function textoOpcaoImpressao(op) {
        if (op === null || op === undefined) return '';
        if (typeof op === 'object') {
            return String(op.texto ?? op.text ?? op.descricao ?? op.conteudo ?? op.label ?? '').trim();
        }
        return String(op).trim();
    }

    // Escapa HTML (evita "x < 3" quebrar a página) e mantém quebras de linha
    // e um conjunto mínimo de formatação (<b>, <i>, <u>, <sub>, <sup>, <br>).
    function textoSeguroImpressao(valor) {
        return escHtmlImpressao(valor)
            .replace(/\r?\n/g, '<br>')
            .replace(/&lt;br\s*\/?&gt;/gi, '<br>')
            .replace(/&lt;(\/?)(b|strong|i|em|u|sub|sup)&gt;/gi, '<$1$2>');
    }

    // Remove "A)", "(A)", "A.", "A -", "A:" do início, só quando a letra bate com a posição
    function removerPrefixoLetraImpressao(texto, letra) {
        return String(texto)
            .replace(new RegExp('^\\s*(?:\\(\\s*' + letra + '\\s*\\)|' + letra + '\\s*[\\)\\.\\-:])\\s*', 'i'), '')
            .trim();
    }

    function normalizarQuestaoImpressao(q, indice) {
        q = q || {};

        // Aceita os nomes de campo antigos e novos para as alternativas
        const candidatos = [q.opcoes, q.options, q.alternativas, q.alternatives];
        let brutas = candidatos.find(c => (Array.isArray(c) && c.length > 0) || (typeof c === 'string' && c.trim())) || [];
        if (typeof brutas === 'string') brutas = brutas.split('\n');

        const opcoes = brutas.map(textoOpcaoImpressao).slice(0, IMPRESSAO_LETRAS.length);
        // alternativa vazia no FIM (sobra de edição) é descartada; no meio é mantida para não deslocar as letras
        while (opcoes.length > 0 && opcoes[opcoes.length - 1] === '') opcoes.pop();

        const tipoTxt = (q.tipo || q.tipoQuestao || '').toString().toLowerCase();
        const tipoDiscursivo = ['discursiva', 'dissertativa', 'aberta'].includes(tipoTxt);
        const tipoObjetivo = ['multipla_escolha', 'multipla escolha', 'objetiva', 'enem'].includes(tipoTxt);
        const discursiva = tipoDiscursivo || (opcoes.length === 0 && !tipoObjetivo);

        return {
            original: q,
            numero: indice + 1,
            tipo: discursiva ? 'discursiva' : 'objetiva',
            opcoes: discursiva ? [] : opcoes,
            pergunta: q.pergunta || q.enunciado || q.question || '',
            contexto: q.contexto || q.textoBase || q.base || ''
        };
    }

    function analisarProvaImpressao(prova, questoes) {
        const lista = Array.isArray(questoes) ? questoes : [];
        const itens = lista.map((q, i) => normalizarQuestaoImpressao(q, i));
        const objetivas = itens.filter(i => i.tipo === 'objetiva');
        const discursivas = itens.filter(i => i.tipo === 'discursiva');
        const comOpcoes = objetivas.filter(i => i.opcoes.length > 0);

        // ADAPTADA = todas as objetivas têm exatamente 3 alternativas (discursivas não contam).
        // Sem nenhuma objetiva para analisar, usa as flags da prova.
        const isAdaptada = comOpcoes.length > 0
            ? comOpcoes.every(i => i.opcoes.length === 3)
            : (prova?.tipoProva === 'adaptada' || prova?.adaptada === true || prova?.tipo === 'adaptada');

        // Letras do cartão: 3 (adaptada / tudo até 3 alternativas) ou 5 (ou mais, se alguma questão tiver mais)
        const maxOpcoes = comOpcoes.reduce((m, i) => Math.max(m, i.opcoes.length), 0);
        let qtdLetras;
        if (comOpcoes.length === 0) qtdLetras = isAdaptada ? 3 : 5;
        else qtdLetras = maxOpcoes <= 3 ? 3 : Math.max(5, maxOpcoes);
        qtdLetras = Math.min(qtdLetras, IMPRESSAO_LETRAS.length);

        // Muitas questões: divide o cartão em colunas lado a lado (mantendo UM quadro com 4 marcadores)
        const colunasCartao = Math.min(
            IMPRESSAO_MAX_COLUNAS_CARTAO,
            Math.max(1, Math.ceil(objetivas.length / IMPRESSAO_MAX_LINHAS_POR_COLUNA_CARTAO))
        );

        return {
            itens,
            objetivas,
            discursivas,
            isAdaptada,
            letras: IMPRESSAO_LETRAS.slice(0, qtdLetras),
            colunasCartao,
            linhasPorColuna: Math.max(1, Math.ceil(objetivas.length / colunasCartao))
        };
    }

    // ============================================================================
    // PAGINAÇÃO PARA FRENTE E VERSO
    // A margem precisa ser a mesma do @page do documento montado abaixo.
    // ============================================================================
    const MARGEM_PAGINA_MM = 10;
    const ALTURA_UTIL_PX = (297 - 2 * MARGEM_PAGINA_MM) * (96 / 25.4) - 1; // A4, -1px de folga

    // Simula a paginação de uma prova: cada ".bloco-impressao" é indivisível
    // (break-inside: avoid) e as questões começam em página nova.
    function contarPaginasSecao(secao) {
        const topoSecao = secao.getBoundingClientRect().top;
        const blocos = Array.from(secao.querySelectorAll('.bloco-impressao'));

        if (blocos.length === 0) {
            return Math.max(1, Math.ceil(secao.getBoundingClientRect().height / ALTURA_UTIL_PX));
        }

        let paginas = 1;
        let usado = 0;
        let fimAnterior = 0;
        let anteriorNoContainer = false;

        for (const el of blocos) {
            const r = el.getBoundingClientRect();
            const top = r.top - topoSecao;
            const altura = r.height;

            const noContainer = !!el.closest('.questoes-container');
            const quebraForcada = noContainer && !anteriorNoContainer; // .questoes-container: page-break-before
            anteriorNoContainer = noContainer;

            let espaco = Math.max(0, top - fimAnterior);
            fimAnterior = top + altura;

            if (quebraForcada && usado > 0) { paginas++; usado = 0; }
            if (usado === 0) espaco = 0; // margens somem no topo da página

            if (usado + espaco + altura <= ALTURA_UTIL_PX) {
                usado += espaco + altura;
                continue;
            }

            if (usado > 0) { paginas++; usado = 0; }

            if (altura <= ALTURA_UTIL_PX) {
                usado = altura;
            } else {
                // bloco maior que uma página (ex.: fonte muito grande)
                const n = Math.ceil(altura / ALTURA_UTIL_PX);
                paginas += n - 1;
                usado = altura - (n - 1) * ALTURA_UTIL_PX;
            }
        }

        return paginas;
    }

    // Insere uma página em branco depois de toda prova com número ímpar de páginas
    // (exceto a última), para a prova seguinte começar sempre na frente da folha.
    function inserirPaginasEmBranco(doc) {
        const secoes = Array.from(doc.querySelectorAll('.prova-aluno'));
        const paginas = secoes.map(contarPaginasSecao); // mede tudo antes de mexer no DOM

        secoes.forEach((secao, i) => {
            if (i < secoes.length - 1 && paginas[i] % 2 === 1) {
                const branca = doc.createElement('div');
                branca.className = 'pagina-branca';
                branca.innerHTML = '&nbsp;';
                secao.after(branca);
            }
        });

        console.log('📄 Páginas por prova:', paginas.join(', '),
            '| páginas em branco inseridas:', paginas.slice(0, -1).filter(p => p % 2 === 1).length);
        return paginas;
    }

    // Espera tudo carregar, (opcionalmente) insere as páginas em branco e abre o diálogo de impressão
    async function finalizarJanelaImpressao(printWindow, frenteVerso) {
        try {
            const doc = printWindow.document;

            if (doc.readyState !== 'complete') {
                await new Promise(res => {
                    printWindow.addEventListener('load', res, { once: true });
                    setTimeout(res, 5000);
                });
            }

            await Promise.all(Array.from(doc.images).map(img => img.complete ? null : new Promise(res => {
                img.addEventListener('load', res, { once: true });
                img.addEventListener('error', res, { once: true });
                setTimeout(res, 3000);
            })));

            if (doc.fonts && doc.fonts.ready) await doc.fonts.ready;

            if (frenteVerso) inserirPaginasEmBranco(doc);
        } catch (e) {
            console.warn('⚠️ Não foi possível calcular as páginas; imprimindo sem páginas em branco:', e);
        }

        setTimeout(() => {
            if (printWindow.closed) return;
            printWindow.onafterprint = () => printWindow.close();
            printWindow.focus();
            printWindow.print();
        }, 300);
    }

    // PDF das provas dentro do aplicativo (Kodular): não usa window.open nem print().
    // Cada aluno é renderizado separadamente e somado ao mesmo PDF, assim o
    // frente e verso usa o número REAL de páginas geradas.
    function baixarProvaPdfApp(html, nome, frenteVerso) {
        const aviso = document.createElement('div');
        aviso.style.cssText = 'position:fixed;left:16px;right:16px;bottom:24px;z-index:2147483647;background:#0f1535;color:#fff;padding:14px;border-radius:10px;text-align:center';
        aviso.textContent = 'Preparando o download...';
        const quadro = document.createElement('iframe');
        quadro.style.cssText = 'position:fixed;left:-10000px;top:0;width:794px;height:1123px;border:0';
        document.body.append(quadro, aviso);
        const fim = (texto) => { aviso.textContent = texto; quadro.remove(); setTimeout(() => aviso.remove(), 6000); };

        // html2canvas ignora @media print: as regras de impressão são repetidas aqui
        const css = '<style>.no-print,.btn-print{display:none!important}'
            + 'body{margin:0!important;padding:0!important;width:auto!important}'
            + '.questoes-container{page-break-before:always;break-before:page;margin-top:0}'
            + '.cartao-resposta,.questao-discursiva-container{page-break-inside:avoid;break-inside:avoid}</style>';

        const doc = quadro.contentDocument;
        doc.open();
        doc.write(html.replace(/<script[\s\S]*?<\/script>/gi, '').replace('</head>', css + '</head>'));
        doc.close();
        // o quebra-página solto do fim da prova geraria uma folha em branco
        doc.querySelectorAll('body > div[style*="page-break-after"]').forEach(el => el.remove());

        const lib = doc.createElement('script');
        lib.src = 'https://cdnjs.cloudflare.com/ajax/libs/html2pdf.js/0.10.1/html2pdf.bundle.min.js';
        lib.onerror = () => fim('Erro: o gerador de PDF não carregou.');
        lib.onload = async () => {
            try {
                await Promise.all(Array.from(doc.images).map(img => img.complete ? null : new Promise(res => {
                    img.onload = res;
                    img.addEventListener('error', res, { once: true });
                    setTimeout(res, 3000);
                })));

                const opcoes = {
                    margin: MARGEM_PAGINA_MM,
                    image: { type: 'jpeg', quality: 0.92 },
                    html2canvas: { scale: 1.5, useCORS: true, windowWidth: 794 },
                    jsPDF: { unit: 'mm', format: 'a4' },
                    pagebreak: { mode: ['css', 'legacy'], avoid: ['tr', '.bloco-impressao'] }
                };

                const secoes = Array.from(doc.querySelectorAll('.prova-aluno'));
                if (secoes.length === 0) secoes.push(doc.body);

                // alto contraste: mantém as cores do body em cada seção
                const estilo = quadro.contentWindow.getComputedStyle(doc.body);
                const cor = estilo.color, fundo = estilo.backgroundColor;

                let pdf = null;
                for (let i = 0; i < secoes.length; i++) {
                    const secao = secoes[i];
                    secao.classList.remove('nova-prova');
                    secao.style.color = cor;
                    secao.style.backgroundColor = fundo;
                    aviso.textContent = `Preparando o download... (${i + 1}/${secoes.length})`;

                    const tarefa = quadro.contentWindow.html2pdf().set(opcoes);
                    if (pdf) {
                        if (frenteVerso && pdf.internal.getNumberOfPages() % 2 === 1) pdf.addPage();
                        pdf.addPage();
                    }
                    await tarefa.from(secao).toContainer().toCanvas()
                        .then(function () { if (pdf) this.prop.pdf = pdf; })
                        .toPdf()
                        .then(function () { pdf = this.prop.pdf; });
                }

                const a = document.createElement('a');
                a.href = URL.createObjectURL(new Blob([pdf.output('blob')], { type: 'application/pdf' }));
                a.download = nome;
                document.body.appendChild(a);
                a.click();
                a.remove();
                fim('Download enviado: ' + nome);
            } catch (erro) {
                fim('Erro ao gerar o PDF: ' + erro.message);
            }
        };
        doc.head.appendChild(lib);
    }

    Object.assign(window.AeeModule, {

        // ========================================================================
        // LER / VALIDAR A SELEÇÃO DE ALUNOS
        // ========================================================================
        _lerSelecaoImpressaoAEE() {
            const alunosTurma = window.alunosDaTurma || [];

            // Sem alunos na turma: imprime só a prova (sem QR Code de aluno)
            if (alunosTurma.length === 0) {
                return { tipo: 'semAlunos', alunos: [] };
            }

            const tipo = document.querySelector('input[name="aeeTipoImpressao"]:checked')?.value || 'individual';
            if (tipo === 'todos') {
                return { tipo, alunos: alunosTurma };
            }
            return { tipo, alunos: this._getAlunosSelecionadosAEE() };
        },

        _validarSelecaoImpressaoAEE(selecao) {
            if (selecao.tipo === 'semAlunos') return true;
            if (selecao.alunos.length > 0) return true;

            if (selecao.tipo === 'todos') {
                this.mostrarToast('⚠️ Nenhum aluno encontrado nesta turma', 'info');
            } else {
                this.mostrarToast('⚠️ Selecione pelo menos um aluno', 'info');
            }
            return false;
        },

        // ========================================================================
        // BUSCAR QR CODE DO ALUNO (SALVO NO BANCO) - silencioso se falhar
        // ========================================================================
        async _buscarQRCodeAlunoAEE(alunoId, alunoNome = 'Aluno') {
            try {
                const token = this.getToken();
                console.log(`📱 Buscando QR Code do aluno ${alunoNome}...`);

                const response = await fetch(`/api/aluno/qrcode/${alunoId}`, {
                    headers: { 'Authorization': `Bearer ${token}` }
                });

                if (!response.ok) return '';

                const contentType = response.headers.get('content-type');
                if (!contentType || !contentType.includes('application/json')) return '';

                const data = await response.json();
                if (data.success && data.qrCode) {
                    console.log(`✅ QR Code do aluno ${alunoNome} obtido`);
                    return data.qrCode;
                }

                console.warn(`⚠️ QR Code não encontrado para ${alunoNome}`);
                return '';
            } catch (error) {
                console.log(`ℹ️ Sem QR Code do aluno ${alunoNome}`);
                return '';
            }
        },

        // ========================================================================
        // DECIDE: SEM ALUNOS, INDIVIDUAL OU DOCUMENTO ÚNICO COM VÁRIOS
        // ========================================================================
        async _despacharImpressaoAEE(prova, questoes, qrCodeDataUrl, opcoes, selecao) {
            const { tipo, alunos } = selecao;

            // Turma sem alunos: só a prova
            if (tipo === 'semAlunos') {
                console.log('ℹ️ Sem alunos - imprimindo prova sem QR Code de aluno');
                window.alunoSelecionadoNome = '';
                await this._gerarHTMLImpressaoAEE(prova, questoes, qrCodeDataUrl, opcoes, null, null);
                return;
            }

            // Um único aluno selecionado: fluxo individual
            if (tipo === 'individual' && alunos.length === 1) {
                const { id, nome } = alunos[0];
                const qrCodeAlunoUrl = await this._buscarQRCodeAlunoAEE(id, nome);

                if (!qrCodeAlunoUrl) {
                    this.mostrarToast('⚠️ QR Code do aluno não encontrado. Peça para o aluno atualizar o cadastro.', 'warning');
                }

                window.alunoSelecionadoNome = nome;
                await this._gerarHTMLImpressaoAEE(prova, questoes, qrCodeDataUrl, opcoes, qrCodeAlunoUrl || null, nome);
                return;
            }

            // Vários alunos (ou todos): documento único, cada aluno em folha nova
            await this._gerarImpressaoTodosAlunosAEE(prova, questoes, qrCodeDataUrl, opcoes, alunos);
        },

        // ========================================================================
        // IMPRESSÃO NORMAL (sem adaptação)
        // ========================================================================
        async _gerarImpressaoNormalAEE() {
            console.log('🖨️ Gerando impressão normal...');

            const { prova, questoes, qrCodeDataUrl } = window.provaParaImpressao || {};
            if (!prova) {
                this.mostrarToast('❌ Erro: dados da prova não encontrados', 'error');
                return;
            }

            // Lê a seleção e a opção de frente e verso ANTES de fechar o modal
            // (fechar remove os checkboxes)
            const selecao = this._lerSelecaoImpressaoAEE();
            if (!this._validarSelecaoImpressaoAEE(selecao)) return; // modal continua aberto
            this._lerOpcaoFrenteVersoAEE();

            this._fecharModaisImpressaoAEE();

            await this._despacharImpressaoAEE(prova, questoes, qrCodeDataUrl, {}, selecao);
        },

        // ========================================================================
        // IMPRESSÃO COM OPÇÕES DE ADAPTAÇÃO
        // ========================================================================
        async _gerarImpressaoComOpcoesAEE() {
            console.log('🎨 Gerando impressão com opções...');

            const { prova, questoes, qrCodeDataUrl } = window.provaParaImpressao || {};
            if (!prova) {
                this.mostrarToast('❌ Dados da prova não encontrados', 'error');
                return;
            }

            // Lê a opção de frente e verso antes de qualquer fechamento de modal
            this._lerOpcaoFrenteVersoAEE();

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

            console.log('🎨 Opções selecionadas:', opcoes);

            // Lê a seleção de alunos (checkboxes ficam na tela anterior, só escondida)
            const selecao = this._lerSelecaoImpressaoAEE();
            if (!this._validarSelecaoImpressaoAEE(selecao)) {
                // Volta para a tela anterior para o usuário marcar os alunos
                this._fecharModalOpcoesAdaptacaoAEE();
                return;
            }

            const nenhumaOpcao = !opcoes.fontePersonalizada && !opcoes.negrito &&
                                !opcoes.altoContraste && !opcoes.layoutSimplificado && !opcoes.caixaAlta;

            if (nenhumaOpcao) {
                const confirmar = confirm('Nenhuma opção de adaptação foi selecionada.\n\nDeseja imprimir a prova normalmente?');
                if (confirmar) {
                    this._fecharModalOpcoesAdaptacaoAEE(); // reexibe o modal com os checkboxes
                    await this._gerarImpressaoNormalAEE();
                }
                return;
            }

            this._fecharModaisImpressaoAEE();

            await this._despacharImpressaoAEE(prova, questoes, qrCodeDataUrl, opcoes, selecao);
        },

        // ========================================================================
        // JUNTA O HTML DE VÁRIOS ALUNOS EM UM ÚNICO DOCUMENTO
        //
        // Cada aluno vira uma <section> e, a partir do 2º, começa em página nova
        // (break-before: page, suportado por todos os navegadores).
        // A página em branco para fechar a folha frente e verso NÃO é feita por CSS:
        // ela é inserida por inserirPaginasEmBranco() depois de contar as páginas.
        //
        // @page fixa A4 e a margem, para a contagem de páginas ser a mesma da impressão.
        // Na tela, o body usa a mesma largura útil da página (190mm) para medir certo.
        // ========================================================================
        _montarDocumentoVariosAlunosAEE(htmls) {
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

                const classes = 'prova-aluno' + (i > 0 ? ' nova-prova' : '');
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

/* ===== Geometria fixa da página (precisa bater com MARGEM_PAGINA_MM no JS) ===== */
@page { size: A4; margin: ${MARGEM_PAGINA_MM}mm; }
@media screen { body { margin: 0 auto; padding: 0; width: ${210 - 2 * MARGEM_PAGINA_MM}mm; } }
@media print  { body { margin: 0; padding: 0; } }

/* ===== Separação entre provas de alunos diferentes ===== */
.prova-aluno { display: block; }
.prova-aluno.nova-prova { page-break-before: always; break-before: page; }

/* Página em branco inserida quando a prova anterior tem número ímpar de páginas */
.pagina-branca { page-break-before: always; break-before: page; height: 1mm; overflow: hidden; font-size: 1mm; line-height: 1mm; }
</style>
</head>
<body>
${secoes.join('\n')}
</body>
</html>`;
        },

        // ========================================================================
        // IMPRESSÃO PARA VÁRIOS ALUNOS (DOCUMENTO ÚNICO)
        // ========================================================================
        async _gerarImpressaoTodosAlunosAEE(prova, questoes, qrCodeDataUrl, opcoesAdaptacao, alunos) {
            const frenteVerso = window.__frenteVersoAEE !== false; // padrão: ligado

            this.mostrarToast(
                `🖨️ Gerando prova para ${alunos.length} aluno(s)${frenteVerso ? ' (frente e verso)' : ''}...`,
                'info'
            );

            try {
                // Busca os QR Codes de todos os alunos em paralelo
                const alunosComQRCode = await Promise.all(alunos.map(async (aluno) => {
                    const alunoId = aluno.id || aluno._id;
                    const alunoNome = aluno.nome || aluno.alunoNome || 'Aluno';
                    const qrCodeAluno = await this._buscarQRCodeAlunoAEE(alunoId, alunoNome);

                    return { ...aluno, id: alunoId, nome: alunoNome, qrCodeDataUrl: qrCodeAluno };
                }));

                const semQR = alunosComQRCode.filter(a => !a.qrCodeDataUrl).map(a => a.nome);
                if (semQR.length > 0) {
                    this.mostrarToast(`⚠️ Sem QR Code: ${semQR.slice(0, 3).join(', ')}${semQR.length > 3 ? ` e mais ${semQR.length - 3}` : ''}`, 'warning');
                }

                // Gera o HTML de cada aluno (um documento por aluno)
                const htmls = [];
                for (let i = 0; i < alunosComQRCode.length; i++) {
                    const aluno = alunosComQRCode[i];
                    console.log(`📄 Gerando prova para: ${aluno.nome} (${i + 1}/${alunosComQRCode.length})`);

                    window.alunoSelecionadoNome = aluno.nome;

                    htmls.push(this._gerarHTMLProvaCompletaAEE(
                        prova, questoes, qrCodeDataUrl, opcoesAdaptacao, aluno.qrCodeDataUrl, aluno.nome
                    ));
                }

                // Junta tudo em UM documento; cada aluno começa numa folha nova
                const htmlCompleto = this._montarDocumentoVariosAlunosAEE(htmls);

                if (window.AppInventor) { baixarProvaPdfApp(htmlCompleto, 'provas_aee_' + Date.now() + '.pdf', frenteVerso); return; }

                const printWindow = window.open('', '_blank');
                if (!printWindow) {
                    this.mostrarToast('⚠️ Permita pop-ups para abrir a impressão', 'warning');
                    return;
                }

                printWindow.document.write(htmlCompleto);
                printWindow.document.close();

                // Conta as páginas, insere páginas em branco (se frente e verso) e imprime
                finalizarJanelaImpressao(printWindow, frenteVerso);

                this.mostrarToast(`✅ Impressão preparada para ${alunosComQRCode.length} aluno(s)!`, 'success');

            } catch (error) {
                console.error('❌ Erro:', error);
                this.mostrarToast(`❌ Erro: ${error.message}`, 'error');
            }
        },

        // ========================================================================
        // GERAR HTML E IMPRIMIR (um aluno ou sem aluno)
        // ========================================================================
        async _gerarHTMLImpressaoAEE(prova, questoes, qrCodeDataUrl, opcoesAdaptacao = {}, qrCodeAlunoUrl = null, alunoNome = null) {
            this.mostrarToast('🖨️ Preparando impressão...', 'info');

            try {
                const printHTML = this._gerarHTMLProvaCompletaAEE(prova, questoes, qrCodeDataUrl, opcoesAdaptacao, qrCodeAlunoUrl, alunoNome);

                if (window.AppInventor) { baixarProvaPdfApp(printHTML, 'prova_aee_' + Date.now() + '.pdf', false); return; }

                const printWindow = window.open('', '_blank');
                if (!printWindow) {
                    this.mostrarToast('⚠️ Permita pop-ups para abrir a impressão', 'warning');
                    return;
                }

                printWindow.document.write(printHTML);
                printWindow.document.close();

                // Um aluno só: não precisa de página em branco
                finalizarJanelaImpressao(printWindow, false);

                this.mostrarToast('✅ Impressão preparada!', 'success');
            } catch (error) {
                console.error('❌ Erro:', error);
                this.mostrarToast(`❌ Erro: ${error.message}`, 'error');
            }
        },

        // ========================================================================
        // 🔥 GERAR HTML COMPLETO DA PROVA (idêntico ao admin/professor)
        // Blocos indivisíveis levam a classe "bloco-impressao" (usada na contagem de páginas).
        // ========================================================================
        _gerarHTMLProvaCompletaAEE(prova, questoes, qrCodeDataUrl, opcoesAdaptacao = {}, qrCodeAlunoUrl = null, alunoNome = null) {
            questoes = Array.isArray(questoes) ? questoes : [];
        const provaTitulo = escHtmlImpressao(prova.titulo || 'Prova sem título');

        // Interpreta as questões como estão salvas agora (tipos, alternativas, adaptada, colunas do cartão)
        const analise = analisarProvaImpressao(prova, questoes);
            const logoIema = '/uploads/logo-iema.png';
            const dataFormatada = new Date().toLocaleDateString('pt-BR', {
                day: '2-digit',
                month: '2-digit',
                year: 'numeric'
            });

            const totalQuestoes = questoes.length;
            const turmaNome = escHtmlImpressao(prova.turma?.nome || 'Turma não especificada');
            const disciplina = escHtmlImpressao(prova.turma?.disciplina || 'Disciplina não especificada');
            const professorNome = escHtmlImpressao(prova.professor?.nome || (typeof prova.professor === 'string' ? prova.professor : '') || 'Professor');
            const periodo = prova.periodo ? `${escHtmlImpressao(prova.periodo)}º Período` : '1º Período';

            const isAdaptada = analise.isAdaptada;
            const letrasUsadas = analise.letras;

            // 🔥 LIMPA PREFIXOS DUPLICADOS: A), (A), A., A -, A:
            // (não remove "A " sozinho, para não cortar textos que começam com o artigo "A")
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
                ];

                for (const padrao of padroes) {
                    if (padrao.test(textoLimpo)) {
                        textoLimpo = textoLimpo.replace(padrao, '').trim();
                        break;
                    }
                }
                return textoLimpo || 'Opção não disponível';
            };

            // Nome do aluno usado nas folhas de resposta e no rodapé
            const nomeAluno = escHtmlImpressao(alunoNome || window.alunoSelecionadoNome || '');

        // Resumo "10 (9 objetivas + 1 discursiva)" quando a prova mistura os dois tipos
        const nObj = analise.objetivas.length;
        const nDisc = analise.discursivas.length;
        const detalheQuestoes = (nObj > 0 && nDisc > 0)
            ? ` (${nObj} objetiva${nObj > 1 ? 's' : ''} + ${nDisc} discursiva${nDisc > 1 ? 's' : ''})`
            : '';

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
                <div class="bloco-impressao" style="background: #fef3c7; border-left: 4px solid #f59e0b; padding: 8px 12px; margin: 10px 0; border-radius: 8px;">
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

            analise.itens.forEach((item, index) => {
                // Texto-base (formato ENEM) vindo da construção da prova
                const contextoHTML = item.contexto
                    ? `<div class="questao-contexto">${textoSeguroImpressao(item.contexto)}</div>`
                    : '';

                if (item.tipo === 'discursiva') {
                    // ===== QUESTÃO DISCURSIVA =====
                    questoesHTML += `
                    <div class="questao-discursiva-container bloco-impressao">
                        <div class="questao-print questao-discursiva">
                            <div class="questao-numero">
                                Questão ${index + 1} (Discursiva)
                                </div>
                                ${contextoHTML}
                                <div class="questao-texto">
                                <strong>${textoSeguroImpressao(item.pergunta) || 'Pergunta não disponível'}</strong>
                            </div>
                            <div class="discursiva-linhas-rapidas">
                                <div class="linha-resposta"></div>
                                <div class="linha-resposta"></div>
                            </div>
                        </div>

                        <div class="pagina-resposta-discursiva">
                            <div class="pagina-resposta-header">
                                <span>Folha de Resposta — Questão ${index + 1} (Discursiva)</span>
                                <span class="pagina-resposta-info">Aluno: ${nomeAluno || '_________________'}</span>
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
                const opcoesFormatadas = item.opcoes.map((opcao, optIndex) => {
                    const letra = IMPRESSAO_LETRAS[optIndex];
                    return { letra, texto: textoSeguroImpressao(limparPrefixoOpcao(opcao, letra)) };
                });

                questoesHTML += `
                <div class="questao-print bloco-impressao">
                    <div class="questao-numero">
                        Questão ${index + 1} ${isAdaptada ? '(Prova Adaptada - 3 alternativas)' : ''}
                        </div>
                        ${contextoHTML}
                        <div class="questao-texto">
                        <strong>${textoSeguroImpressao(item.pergunta) || 'Pergunta não disponível'}</strong>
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

                // Questões discursivas NÃO entram no cartão-resposta (igual ao admin/professor).
                // Se não houver objetivas, não gera cartão.
                if (analise.objetivas.length === 0) {
                    return `
                        <div style="text-align:center;padding:20px;background:#fef3c7;border-radius:8px;margin:20px 0;">
                            <p style="color:#92400e;margin-top:8px;"><strong>Esta prova não possui questões objetivas.</strong></p>
                            <p style="color:#92400e;font-size:0.85rem;">Não há cartão-resposta a ser preenchido.</p>
                        </div>
                    `;
                }


                // Cada linha leva o NÚMERO REAL da questão na prova e quantas alternativas ela realmente tem.
                // Alternativas que a questão não possui (ex.: questão com 3 num cartão de 5) ficam sem bolinha.
                const linhasCartao = analise.objetivas.map(item => ({
                    numeroReal: item.numero,
                    qtdOpcoes: item.opcoes.length || letrasUsadas.length
                }));

                const nColunas = analise.colunasCartao;
                const porColuna = analise.linhasPorColuna;

                const montarTabelaCartao = (linhas) => `
                    <table style="${nColunas > 1 ? 'flex: 1; min-width: 0; ' : 'width: 100%; '}border-collapse: collapse; border: 1px solid #000;">
                        <thead>
                            <tr style="background: #e8e8e8;">
                                <th style="border: 1px solid #000; padding: 6px 3px; text-align: center; font-weight: bold; font-size: 8pt; width: 35px;">Q</th>
                                ${letrasUsadas.map(letra => `<th style="border: 1px solid #000; padding: 6px 3px; text-align: center; font-weight: bold; font-size: 8pt; width: 35px;">${letra}</th>`).join('')}
                            </tr>
                        </thead>
                        <tbody>
                            ${linhas.map(({ numeroReal, qtdOpcoes }) => `
                                <tr>
                                    <td style="border: 1px solid #000; padding: 5px 3px; text-align: center; font-weight: bold; font-size: 8pt;">${numeroReal}</td>
                                    ${letrasUsadas.map((_, idx) => idx < qtdOpcoes ? `
                                        <td style="border: 1px solid #000; padding: 5px 3px; text-align: center;">
                                            <div style="width: 12px; height: 12px; border: 1.5px solid #000; border-radius: 50%; margin: 0 auto;"></div>
                                        </td>
                                    ` : `
                                        <td style="border: 1px solid #000; padding: 5px 3px; background: #e5e5e5; -webkit-print-color-adjust: exact; print-color-adjust: exact;"></td>
                                    `).join('')}
                                </tr>
                            `).join('')}
                        </tbody>
                    </table>`;

                // 1 coluna: igual ao formato original. Várias colunas: tabelas lado a lado dentro do MESMO quadro.
                let tabelasCartao;
                if (nColunas > 1) {
                    const grupos = [];
                    for (let i = 0; i < linhasCartao.length; i += porColuna) {
                        grupos.push(linhasCartao.slice(i, i + porColuna));
                    }
                    tabelasCartao = `<div style="display: flex; gap: 10px; align-items: flex-start;">${grupos.map(montarTabelaCartao).join('')}</div>`;
                } else {
                    tabelasCartao = montarTabelaCartao(linhasCartao);
                }

                const estiloLarguraCartao = nColunas > 1
                    ? 'width: 100%; max-width: none;'
                    : 'width: 85%; max-width: 650px;';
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
                            ${nomeAluno || 'Aluno'}
                        </div>
                    </div>
                </div>
            ` : '';

                return `
                <div style="text-align: center;">
                    <div class="cartao-header bloco-impressao" style="margin-bottom: 8px;">
                        <h4 style="margin: 0 0 5px 0; font-size: 11pt; font-weight: bold; text-align: center;">📝 CARTÃO-RESPOSTA</h4>
                        <div class="instrucoes-cartao" style="font-size: 8pt; color: #333; text-align: center; padding: 8px; background: #fef3c7; border-radius: 6px;">
                            <p style="margin: 0;"><strong>INSTRUÇÕES PARA PREENCHIMENTO DO CARTÃO-RESPOSTA</strong></p>
                            <p style="margin: 5px 0 0 0;">Ao marcar a alternativa correta no cartão-resposta (Gabarito), use caneta esferográfica de tinta azul ou preta. Será anulada a questão que contiver rasura ou, ainda, a que apresentar mais de uma alternativa assinalada no cartão-resposta (Gabarito).</p>
                        </div>
                    </div>

                    <div class="cartao-resposta bloco-impressao" style="position: relative; margin: 8px auto; border: 2px solid #000; padding: ${nColunas > 1 ? '34px' : '15px 12px 12px 12px'}; background: #fff; display: inline-block; ${estiloLarguraCartao} box-sizing: border-box;">
                        <div style="position: absolute; top: 5px; left: 5px; width: 25px; height: 25px; background: #000 !important; border: 1px solid #000 !important; z-index: 5; print-color-adjust: exact;"></div>
                        <div style="position: absolute; top: 5px; right: 5px; width: 25px; height: 25px; background: #000 !important; border: 1px solid #000 !important; z-index: 5; print-color-adjust: exact;"></div>
                        <div style="position: absolute; bottom: 5px; left: 5px; width: 25px; height: 25px; background: #000 !important; border: 1px solid #000 !important; z-index: 5; print-color-adjust: exact;"></div>
                        <div style="position: absolute; bottom: 5px; right: 5px; width: 25px; height: 25px; background: #000 !important; border: 1px solid #000 !important; z-index: 5; print-color-adjust: exact;"></div>

                        ${tabelasCartao}
                    </div>

                    <div class="bloco-impressao" style="display: flex; justify-content: center; align-items: center; gap: 40px; margin-top: 15px; flex-wrap: wrap;">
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
                .opcao-linha .opcao-letra, .opcao-linha .opcao-texto, .questao-contexto, .print-header .student-row,
                .pagina-resposta-header, .discursiva-aviso {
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
                .questao-contexto { font-size: ${t - 2}pt !important; }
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
            } else if (opcoesAdaptacao.fonteAmpliada && !opcoesAdaptacao.fontePersonalizada) {
                cssAdaptacoes += `
                body { font-size: 16pt !important; }
                .questao-texto { font-size: 16pt !important; }
                .opcao-linha { font-size: 14pt !important; }
                .questao-contexto { font-size: 14pt !important; }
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
                body, .questao-texto, .questao-contexto, .opcao-linha, .instrucoes-cartao, .questao-numero,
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
                .questao-contexto { background: transparent !important; color: #ffffff !important; border-left-color: #ffffff !important; }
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
                    }

                    /* Blocos indivisíveis: nunca são cortados entre duas páginas
                       (assim a contagem de páginas para frente e verso é previsível) */
                    .bloco-impressao { break-inside: avoid; page-break-inside: avoid; }

                    body { font-family: 'Times New Roman', Times, serif; font-size: 12pt; line-height: 1.3; margin: 0; padding: 0.4in; background: white; color: black; }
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

                    .questao-print { margin-bottom: 14px; }
                    .questao-numero { font-weight: bold; margin-bottom: 6px; border-bottom: 1px solid #ccc; padding-bottom: 3px; font-size: 10pt; }
                    .questao-texto { margin-bottom: 8px; margin-left: 8px; line-height: 1.35; font-size: 11pt; }
                    .opcao-linha { margin: 4px 0 4px 18px; display: flex; font-size: 10pt; line-height: 1.25; }
                    .opcao-letra { min-width: 22px; font-weight: 500; }
                    .questao-contexto { margin: 0 0 8px 8px; padding: 6px 10px; border-left: 3px solid #999; background: #f7f7f7; font-size: 10pt; line-height: 1.35; font-style: italic; }

                    .rascunho-area { margin-top: 4px; border-top: 1px dashed #ccc; padding-top: 2px; }
                    .rascunho-area small { font-size: 7pt; color: #999; }
                    .rascunho-linhas { min-height: 14px; height: 14px; }

                    /* ===== QUESTÃO DISCURSIVA ===== */
                    .questao-discursiva-container { display: flex; flex-direction: column; }
                    .questao-discursiva { margin-bottom: 15px; }
                    .discursiva-linhas-rapidas { margin: 8px 0 4px 8px; }
                    .linha-resposta { border-bottom: 1px solid #999; height: 20px; margin-bottom: 6px; }
                    .pagina-resposta-discursiva { flex-grow: 1; display: flex; flex-direction: column; margin-top: 10px; }
                    .pagina-resposta-header { display: flex; justify-content: space-between; font-size: 9pt; color: #444; border-bottom: 1px solid #999; padding-bottom: 4px; margin-bottom: 12px; font-weight: bold; }
                    .pagina-resposta-info { font-weight: normal; font-size: 8pt; }
                    .pagina-resposta-linhas { flex-grow: 1; display: flex; flex-direction: column; gap: 24px; padding-top: 6px; }
                    .linha-pautada { border-bottom: 1px solid #ccc; flex-grow: 1; }

                    .print-footer { margin-top: 15px; text-align: center; font-size: 7.5pt; color: #666; border-top: 1px solid #ccc; padding-top: 6px; }

                    ${cssAdaptacoes}
                </style>
            </head>
            <body>
                <div class="print-header bloco-impressao">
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

                <div class="campos-box bloco-impressao">
                    <div class="campo-item"><span class="campo-label">Nota:</span><span class="campo-underline"></span></div>
                    <div class="campo-item"><span class="campo-label">Ass.:</span><span class="campo-underline"></span></div>
                    <div class="campo-item"><span class="campo-label">Data:</span><span class="campo-underline"></span></div>
                </div>

                <div class="instrucoes-box bloco-impressao">
                    <h4>📋 INSTRUÇÕES GERAIS</h4>
                    <ul>
                        <li>Escreva seu nome de registro legível e não esqueça de assinar a lista de frequência.</li>
                        <li>Todas as anotações e cálculos devem ser feitos no caderno de prova.</li>
                        <li>Os celulares <strong>deverão ser desligados</strong> durante todo o período de realização da prova.</li>
                        ${nObj > 0 ? `<li>Cada questão objetiva contém apenas uma alternativa correta.</li>
                        <li>Leia e siga as instruções de preenchimento do cartão-resposta (GABARITO) abaixo.</li>` : ''}
                        ${nDisc > 0 ? `<li>As questões discursivas devem ser respondidas nas folhas de resposta correspondentes.</li>` : ''}
                    </ul>
                </div>

                ${adaptacoesTexto}

                <div class="print-prova-info bloco-impressao">
                    <h3>${provaTitulo}</h3>
                    <div class="info-linha">
                        <span class="info-item">Período: ${periodo}</span>
                        <span class="info-item">Turma: ${turmaNome}</span>
                        <span class="info-item">Disciplina: ${disciplina}</span>
                        <span class="info-item">Professor: ${professorNome}</span>
                        <span class="info-item">Questões: ${totalQuestoes}${detalheQuestoes}</span>
                    </div>
                </div>

                ${gerarCartaoResposta()}

                <div class="questoes-container">
                    ${questoesHTML}
                </div>

                <div class="print-footer bloco-impressao">
                    <p>EducaPleno - ${dataFormatada}</p>
                    <p>📱 Escaneie o QR Code para correção automática</p>
                    <p style="font-size: 6pt;">Aluno: ${nomeAluno || '_________________'} | Turma: ${turmaNome} | Código: ${escHtmlImpressao(prova.codigo || 'N/A')}</p>
                </div>

                <div style="page-break-after: always;"></div>
            </body>
            </html>
        `;
        },

        // ========================================================================
        // FALLBACK SIMPLES (mantido)
        // ========================================================================
        _gerarHTMLProvaFallback(prova, questoes) {
            const esc = (s) => this._escAee ? this._escAee(s) : String(s ?? '');

            const analise = analisarProvaImpressao(prova, questoes);
            let questoesHtml = '';
            analise.itens.forEach((item, idx) => {
                const contexto = item.contexto
                    ? `<div style="margin-bottom: 8px; padding: 6px 10px; border-left: 3px solid #999; background: #f7f7f7; font-style: italic;">${textoSeguroImpressao(item.contexto)}</div>`
                    : '';

                const corpo = item.tipo === 'discursiva'
                    ? `<div style="margin: 8px 0 0 15px;">${Array.from({ length: 8 }).map(() => '<div style="border-bottom: 1px solid #999; height: 22px;"></div>').join('')}</div>`
                    : `<div style="margin-left: 15px;">
                        ${item.opcoes.map((op, i) => `
                            <div style="display: flex; margin: 6px 0;">
                                <span style="font-weight: 600; min-width: 24px;">${IMPRESSAO_LETRAS[i]})</span>
                                <span>${textoSeguroImpressao(removerPrefixoLetraImpressao(op, IMPRESSAO_LETRAS[i]) || 'Opção não disponível')}</span>
                            </div>
                        `).join('')}
                    </div>`;

                questoesHtml += `
                <div style="margin-bottom: 22px;">
                    <div style="font-weight: bold; border-bottom: 1px solid #ccc; padding-bottom: 4px; margin-bottom: 8px;">
                        Questão ${idx + 1}${item.tipo === 'discursiva' ? ' (Discursiva)' : ''}
                    </div>
                    ${contexto}
                    <div style="margin-bottom: 10px;">${textoSeguroImpressao(item.pergunta)}</div>
                    ${corpo}
                </div>
            `;
            });

            const html = `<!DOCTYPE html>
            <html>
            <head>
                <meta charset="UTF-8">
                <title>${esc(prova.titulo)}</title>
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
                    <h2>${esc(prova.titulo)}</h2>
                </div>
                ${questoesHtml}
            </body>
            </html>`;

            if (window.AppInventor) { baixarProvaPdfApp(html, 'prova_aee_' + Date.now() + '.pdf', false); return; }

            const win = window.open('', '_blank');
            if (!win) {
                this.mostrarToast('⚠️ Permita pop-ups para abrir a impressão', 'warning');
                return;
            }
            win.document.write(html);
            win.document.close();
            win.onload = () => setTimeout(() => win.print(), 500);
        },

    });
})();