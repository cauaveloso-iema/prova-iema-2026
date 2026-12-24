// ============================================================================
// MÓDULO IMPRESSÃO DE PROVAS (ADMIN)
// Arquivo: frontend/js/admin/impressao-provas-admin.js
// Extraído de provas-admin.js. Os métodos são adicionados ao window.admin.
// ============================================================================

(function () {
    'use strict';

    // ============================================
    // UTIL: escape de HTML (independe de outros helpers do admin)
    // ============================================
    function esc(valor) {
        return String(valor ?? '')
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    }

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

    // Texto de questão para impressão/visualização.
    //  - Se vier HTML (colado de site/Word, com <span style=...>), ele é LIMPO e renderizado
    //    (antes era escapado e aparecia o código <span ...> na prova impressa).
    //  - Se o HTML veio escapado (&lt;span ...&gt;), é decodificado e limpo também.
    //  - Texto simples é escapado (evita "x < 3" quebrar a página) e mantém quebras de linha.
    const IMPRESSAO_REGEX_TAG = /<\/?(?:span|p|div|font|b|strong|i|em|u|sub|sup|br|table|thead|tbody|tr|td|th|ul|ol|li|img|a|h[1-6]|blockquote|section|article)(?=[\s\/>])[^>]*>/i;
    const IMPRESSAO_REGEX_TAG_ESCAPADA = /&lt;\/?(?:span|p|div|font|b|strong|i|em|u|sub|sup|br|table|thead|tbody|tr|td|th|ul|ol|li|img|a|h[1-6]|blockquote|section|article)(?=[\s\/]|&gt;)[\s\S]*?&gt;/i;

    // Converte HTML "sujo" (colado de sites/Word/Docs) em HTML limpo: mantém só
    // negrito, itálico, sublinhado, sub/sobrescrito, quebras, listas, tabelas e imagens.
    // Remove style/class/font/span (cores, fontes, tamanhos) e qualquer script.
    function limparHtmlQuestaoImpressao(html) {
        const doc = new DOMParser().parseFromString(String(html), 'text/html');
        doc.querySelectorAll('script,style,head,meta,link,iframe,object,embed,noscript').forEach(n => n.remove());

        const esc = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
        const BLOCOS = new Set(['P', 'DIV', 'H1', 'H2', 'H3', 'H4', 'H5', 'H6', 'BLOCKQUOTE', 'PRE', 'SECTION', 'ARTICLE']);

        const percorrer = (pai) => {
            let out = '';
            pai.childNodes.forEach(no => {
                if (no.nodeType === 3) { out += esc(no.nodeValue.replace(/\u00a0/g, ' ')); return; }
                if (no.nodeType !== 1) return;

                const tag = no.tagName;
                if (tag === 'BR') { out += '<br>'; return; }
                if (tag === 'IMG') {
                    const src = no.getAttribute('src') || '';
                    if (/^(data:image\/|https?:\/\/|\/)/i.test(src)) {
                        out += '<img src="' + src.replace(/"/g, '&quot;') + '" style="max-width:100%;">';
                    }
                    return;
                }

                let r = percorrer(no);
                const st = (no.getAttribute('style') || '').toLowerCase();

                if (tag === 'TABLE') return void (out += '<table border="1" style="border-collapse:collapse;">' + r + '</table>');
                if (tag === 'THEAD' || tag === 'TBODY') return void (out += '<' + tag.toLowerCase() + '>' + r + '</' + tag.toLowerCase() + '>');
                if (tag === 'TR') return void (out += '<tr>' + r + '</tr>');
                if (tag === 'TD' || tag === 'TH') return void (out += '<' + tag.toLowerCase() + ' style="padding:4px;">' + r + '</' + tag.toLowerCase() + '>');
                if (tag === 'UL' || tag === 'OL' || tag === 'LI') return void (out += '<' + tag.toLowerCase() + '>' + r + '</' + tag.toLowerCase() + '>');

                if (r.trim() !== '') {
                    const negrito = (tag === 'B' || tag === 'STRONG') ? !/font-weight:\s*(normal|400)/.test(st) : /font-weight:\s*(bold|[6-9]00)/.test(st);
                    const italico = tag === 'I' || tag === 'EM' || /font-style:\s*italic/.test(st);
                    const sublinhado = tag === 'U' || /text-decoration[^;]*underline/.test(st);
                    const sub = tag === 'SUB' || /vertical-align:\s*sub/.test(st);
                    const sup = tag === 'SUP' || /vertical-align:\s*super/.test(st);
                    if (sub) r = '<sub>' + r + '</sub>';
                    if (sup) r = '<sup>' + r + '</sup>';
                    if (sublinhado) r = '<u>' + r + '</u>';
                    if (italico) r = '<i>' + r + '</i>';
                    if (negrito) r = '<b>' + r + '</b>';
                    if (BLOCOS.has(tag)) r += '<br>';
                }
                out += r;
            });
            return out;
        };

        return percorrer(doc.body).replace(/^(\s|<br>)+|(\s|<br>)+$/g, '');
    }

    function textoSeguroImpressao(valor) {
        let texto = String(valor ?? '');

        if (!IMPRESSAO_REGEX_TAG.test(texto) && IMPRESSAO_REGEX_TAG_ESCAPADA.test(texto)) {
            const ta = document.createElement('textarea');
            ta.innerHTML = texto;
            texto = ta.value;
        }

        if (IMPRESSAO_REGEX_TAG.test(texto)) {
            // sem tags de bloco, as quebras de linha do texto continuam valendo
            if (!/<(p|div|br|li|tr|h[1-6])[\s/>]/i.test(texto)) texto = texto.replace(/\r?\n/g, '<br>');
            return limparHtmlQuestaoImpressao(texto);
        }

        return escHtmlImpressao(texto)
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


    // ============================================
    // PAGINAÇÃO PARA FRENTE E VERSO
    // O sistema CONTA as páginas de cada prova e, se forem ímpares, insere uma página
    // em branco explícita (não depende de break-before: right do navegador).
    // A margem precisa ser a mesma do @page do documento montado em montarDocumentoVariosAlunos().
    // ============================================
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

    // ============================================
    // PDF DENTRO DO APLICATIVO (Kodular)
    // Renderiza um aluno por vez e fatia nas mesmas quebras da impressão.
    // ============================================
    function calcularCortes(secao) {
        const topo = secao.getBoundingClientRect().top;
        const total = secao.getBoundingClientRect().height;
        const cortes = [0];
        const ultimo = () => cortes[cortes.length - 1];
        let anteriorNoContainer = false;

        secao.querySelectorAll('.bloco-impressao').forEach(el => {
            const r = el.getBoundingClientRect();
            const top = r.top - topo;
            const fim = top + r.height;
            const noContainer = !!el.closest('.questoes-container');
            const forcada = noContainer && !anteriorNoContainer;
            anteriorNoContainer = noContainer;

            if ((forcada || fim - ultimo() > ALTURA_UTIL_PX) && top > ultimo()) cortes.push(top);
            while (fim - ultimo() > ALTURA_UTIL_PX) cortes.push(ultimo() + ALTURA_UTIL_PX);
        });

        while (total - ultimo() > ALTURA_UTIL_PX) cortes.push(ultimo() + ALTURA_UTIL_PX);
        return { cortes, total };
    }

    function carregarScript(doc, src) {
        return new Promise((res, rej) => {
            const s = doc.createElement('script');
            s.src = src;
            s.onload = res;
            s.onerror = () => rej(new Error('o gerador de PDF não carregou'));
            doc.head.appendChild(s);
        });
    }

    async function baixarProvasPdfApp(html, nome, frenteVerso) {
        if (window.__gerandoProvasPdf) return;
        window.__gerandoProvasPdf = true;

        const aviso = document.createElement('div');
        aviso.style.cssText = 'position:fixed;left:16px;right:16px;bottom:24px;z-index:2147483647;background:#0f1535;color:#fff;padding:14px;border-radius:10px;text-align:center';
        aviso.textContent = 'Preparando o download...';
        const larguraMm = 210 - 2 * MARGEM_PAGINA_MM;
        const larguraPx = Math.round(larguraMm * 96 / 25.4);
        const quadro = document.createElement('iframe');
        quadro.style.cssText = `position:fixed;left:-10000px;top:0;width:${larguraPx}px;height:1123px;border:0`;
        document.body.append(quadro, aviso);

        try {
            const doc = quadro.contentDocument;
            doc.open();
            doc.write(html);
            doc.close();

            await Promise.all(Array.from(doc.images).map(img => img.complete ? null : new Promise(res => {
                img.addEventListener('load', res, { once: true });
                img.addEventListener('error', res, { once: true });
                setTimeout(res, 3000);
            })));
            if (doc.fonts && doc.fonts.ready) await doc.fonts.ready;

            await carregarScript(doc, 'https://cdnjs.cloudflare.com/ajax/libs/html2canvas/1.4.1/html2canvas.min.js');
            await carregarScript(doc, 'https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js');

            const win = quadro.contentWindow;
            const pdf = new win.jspdf.jsPDF({ unit: 'mm', format: 'a4' });
            const fundo = win.getComputedStyle(doc.body).backgroundColor;
            const corFundo = (!fundo || fundo === 'rgba(0, 0, 0, 0)') ? 'rgb(255, 255, 255)' : fundo;
            const secoes = Array.from(doc.querySelectorAll('.prova-aluno'));
            const escala = 1.5;
            let primeira = true;
            const novaPagina = () => {
                if (!primeira) pdf.addPage();
                primeira = false;
                if (corFundo !== 'rgb(255, 255, 255)') { // alto contraste
                    pdf.setFillColor(0, 0, 0);
                    pdf.rect(0, 0, 210, 297, 'F');
                }
            };

            for (let i = 0; i < secoes.length; i++) {
                aviso.textContent = `Gerando prova ${i + 1} de ${secoes.length}...`;
                const { cortes, total } = calcularCortes(secoes[i]);
                const tela = await win.html2canvas(secoes[i], { scale: escala, useCORS: true, backgroundColor: corFundo });

                cortes.forEach((inicio, p) => {
                    const fim = p + 1 < cortes.length ? cortes[p + 1] : total;
                    const altura = Math.max(1, Math.round((fim - inicio) * escala));
                    const pagina = doc.createElement('canvas');
                    pagina.width = tela.width;
                    pagina.height = altura;
                    pagina.getContext('2d').drawImage(tela, 0, Math.round(inicio * escala), tela.width, altura, 0, 0, tela.width, altura);
                    novaPagina();
                    pdf.addImage(pagina.toDataURL('image/jpeg', 0.9), 'JPEG', MARGEM_PAGINA_MM, MARGEM_PAGINA_MM,
                        larguraMm, altura * larguraMm / tela.width);
                });

                // Frente e verso: a próxima prova começa sempre na frente da folha
                if (frenteVerso && i < secoes.length - 1 && cortes.length % 2 === 1) novaPagina();
            }

            const link = document.createElement('a');
            link.href = URL.createObjectURL(pdf.output('blob'));
            link.download = nome;
            document.body.appendChild(link);
            link.click();
            link.remove();
            aviso.textContent = 'Download enviado: ' + nome;
        } catch (erro) {
            console.error('❌ Erro ao gerar PDF:', erro);
            aviso.textContent = 'Erro ao gerar o PDF: ' + erro.message;
        } finally {
            quadro.remove();
            setTimeout(() => aviso.remove(), 6000);
            window.__gerandoProvasPdf = false;
        }
    }

    const ImpressaoProvasAdminModule = {

    // ============ FUNÇÃO DE IMPRESSÃO COM FLUXO DE ADAPTAÇÃO ============
    async baixarImprimirProva(provaId) {
        console.log('🖨️ Baixando/Imprimindo prova:', provaId);

        try {
            const token = localStorage.getItem('auth_token');

            // Fechar qualquer modal aberto primeiro
            this.closeAllModals();

            // ========== DETECTAR AMBIENTE ==========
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

            this.showToast('📄 Preparando prova para impressão...', 'info');

            // ========== BUSCAR DADOS DA PROVA ==========
            const response = await fetch(`${API_BASE_URL}/provas/${provaId}`, {
                headers: { 'Authorization': `Bearer ${token}` }
            });

            if (!response.ok) throw new Error('Erro ao carregar dados da prova');

            const data = await response.json();
            if (!data.success) throw new Error(data.error || 'Erro ao carregar prova');

            const prova = data.prova;
            // Usa sempre as questões como estão salvas agora (inclui edições)
            const questoes = (Array.isArray(data.questoes) && data.questoes.length > 0)
                ? data.questoes
                : (Array.isArray(prova?.questoes) ? prova.questoes : []);

            // ========== BUSCAR QR CODE ==========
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

                if (qrResponse.ok) {
                    const qrData = await qrResponse.json();
                    if (qrData.success && qrData.qrCode) {
                        qrCodeDataUrl = qrData.qrCode;
                        console.log('✅ QR Code gerado com sucesso');
                    }
                } else {
                    console.log(`ℹ️ Rota QR Code indisponível (${qrResponse.status}) - prova será impressa sem QR Code`);
                }
            } catch (qrError) {
                console.error('❌ Erro ao buscar QR Code:', qrError);
                qrCodeDataUrl = '';
            }

            // Armazenar dados para uso posterior
            window.provaParaImpressao = { prova, questoes, qrCodeDataUrl, API_BASE_URL, token };

            // Carregar alunos da turma
            await this.carregarAlunosParaImpressao();

            // Mostrar modal de pergunta inicial
            this.mostrarModalPerguntaAdaptacao();

        } catch (error) {
            console.error('❌ Erro ao preparar impressão:', error);
            this.showToast(`❌ Erro: ${error.message}`, 'error');
        }
    },

    // ============ CARREGAR ALUNOS DA TURMA ============
    async carregarAlunosParaImpressao() {
        try {
            const { prova } = window.provaParaImpressao || {};

            if (!prova) {
                window.alunosDaTurma = [];
                return;
            }

            let turmaId = prova.turmaId || prova.turma?.id || prova.turma;

            if (!turmaId) {
                console.log('⚠️ Nenhuma turma associada à prova');
                window.alunosDaTurma = [];
                return;
            }

            const tokenLocal = localStorage.getItem('auth_token');

            console.log('📚 Carregando turma ID:', turmaId);

            // TENTAR DIFERENTES ROTAS PARA ADMIN
            let alunosEncontrados = [];

            // Tentativa 1: Rota principal de turmas
            try {
                const response = await fetch(`/api/turmas/${turmaId}`, {
                    headers: { 'Authorization': `Bearer ${tokenLocal}` }
                });

                console.log('📡 Resposta /api/turmas/:id:', response.status);

                if (response.ok) {
                    const data = await response.json();
                    console.log('📦 Dados da turma:', data);

                    // Extrair alunos de diferentes formatos
                    if (data.turma && data.turma.alunos) {
                        alunosEncontrados = data.turma.alunos;
                    } else if (data.alunos) {
                        alunosEncontrados = data.alunos;
                    }

                    console.log(`✅ Alunos via /api/turmas/: ${alunosEncontrados.length}`);
                } else {
                    console.log('⚠️ Rota /api/turmas/:id retornou erro:', response.status);
                }
            } catch (error) {
                console.warn('⚠️ Erro na rota /api/turmas/:', error.message);
            }

            // Tentativa 2: Buscar da própria prova (se já tiver os alunos populados)
            if (alunosEncontrados.length === 0 && prova.turma && prova.turma.alunos) {
                alunosEncontrados = prova.turma.alunos;
                console.log(`✅ Alunos via prova.turma.alunos: ${alunosEncontrados.length}`);
            }

            // Tentativa 3: Rota do professor (admin também pode acessar)
            if (alunosEncontrados.length === 0) {
                try {
                    const response = await fetch(`/api/professor/turmas/${turmaId}/alunos`, {
                        headers: { 'Authorization': `Bearer ${tokenLocal}` }
                    });

                    console.log('📡 Resposta /api/professor/turmas/:id/alunos:', response.status);

                    if (response.ok) {
                        const data = await response.json();
                        if (data.success && data.alunos) {
                            alunosEncontrados = data.alunos;
                            console.log(`✅ Alunos via /api/professor/turmas/: ${alunosEncontrados.length}`);
                        }
                    }
                } catch (error) {
                    console.warn('⚠️ Erro na rota /api/professor/turmas/:', error.message);
                }
            }

            // Tentativa 4: Rota admin específica
            if (alunosEncontrados.length === 0) {
                try {
                    const response = await fetch(`/api/admin/turmas/${turmaId}/alunos`, {
                        headers: { 'Authorization': `Bearer ${tokenLocal}` }
                    });

                    console.log('📡 Resposta /api/admin/turmas/:id/alunos:', response.status);

                    if (response.ok) {
                        const data = await response.json();
                        if (data.success && data.alunos) {
                            alunosEncontrados = data.alunos;
                            console.log(`✅ Alunos via /api/admin/turmas/: ${alunosEncontrados.length}`);
                        }
                    }
                } catch (error) {
                    console.warn('⚠️ Erro na rota /api/admin/turmas/:', error.message);
                }
            }

            // Se não encontrou alunos, continuar sem eles
            if (alunosEncontrados.length === 0) {
                console.log('⚠️ Nenhum aluno encontrado para esta turma. A impressão será sem identificação de aluno.');
                window.alunosDaTurma = [];
                return;
            }

            // Remover duplicatas por ID
            const alunosUnicos = new Map();

            for (const aluno of alunosEncontrados) {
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

            window.alunosDaTurma = Array.from(alunosUnicos.values());

            console.log(`✅ Total de alunos únicos carregados: ${window.alunosDaTurma.length}`);

        } catch (error) {
            console.error('❌ Erro ao carregar alunos:', error);
            window.alunosDaTurma = [];
        }
    },

    // ============ MODAL: PERGUNTAR SE DESEJA ADAPTAR ============
    mostrarModalPerguntaAdaptacao() {
        if (!window.provaParaImpressao || !window.provaParaImpressao.prova) {
            this.showToast('❌ Dados da prova não encontrados.', 'error');
            return;
        }

        this.closeAllModals();

        const modal = document.createElement('div');
        modal.className = 'modal';
        modal.id = 'modalPerguntaAdaptacao';
        modal.style.display = 'flex';
        modal.style.position = 'fixed';
        modal.style.top = '0';
        modal.style.left = '0';
        modal.style.width = '100%';
        modal.style.height = '100%';
        modal.style.backgroundColor = 'rgba(0, 0, 0, 0.5)';
        modal.style.zIndex = '10001';
        modal.style.alignItems = 'center';
        modal.style.justifyContent = 'center';

        // Ordena por nome para facilitar a escolha
        const alunos = [...(window.alunosDaTurma || [])]
            .sort((a, b) => (a.nome || '').localeCompare(b.nome || '', 'pt-BR'));
        window.alunosDaTurma = alunos;
        const temAlunos = alunos.length > 0;

        const listaHTML = temAlunos
            ? alunos.map(aluno => `
                <label style="display: flex; align-items: center; gap: 10px; padding: 8px 10px; cursor: pointer; border-radius: 6px; transition: background 0.15s;"
                       onmouseover="this.style.background='#f3f4f6'"
                       onmouseout="this.style.background='transparent'">
                    <input type="checkbox" class="checkbox-aluno" value="${esc(aluno.id)}"
                           data-nome="${esc(aluno.nome)}"
                           onchange="admin.atualizarContadorSelecionados()"
                           style="width: 18px; height: 18px; cursor: pointer; accent-color: #4f46e5;">
                    <span style="flex: 1; font-size: 0.9rem;">
                        <strong>${esc(aluno.nome)}</strong>
                        ${aluno.matricula ? `<span style="color: #6b7280; font-size: 0.8rem;"> (${esc(aluno.matricula)})</span>` : ''}
                    </span>
                </label>
            `).join('')
            : `<div style="padding: 10px; color: #dc2626; text-align: center; font-size: 0.9rem;">Nenhum aluno encontrado nesta turma</div>`;

        modal.innerHTML = `
            <div class="modal-content" style="max-width: 560px; width: 90%; background: white; border-radius: 24px; padding: 0; box-shadow: 0 20px 40px rgba(0,0,0,0.2); max-height: 92vh; overflow-y: auto;">
                <div class="modal-header" style="background: linear-gradient(135deg, #4f46e5, #7c3aed); color: white; padding: 20px 25px; border-radius: 24px 24px 0 0; display: flex; justify-content: space-between; align-items: center;">
                    <h3 style="margin: 0; display: flex; align-items: center; gap: 10px;">
                        <i class="fas fa-print"></i> Imprimir Prova
                    </h3>
                    <button onclick="admin.fecharModalImpressao()" style="color: white; background: rgba(255,255,255,0.2); border: none; width: 36px; height: 36px; border-radius: 50%; font-size: 22px; line-height: 1; cursor: pointer; display: flex; align-items: center; justify-content: center;">&times;</button>
                </div>

                <div style="padding: 25px;">
                    <p style="color: #4b5563; margin-bottom: 20px; text-align: center; font-size: 1rem;">
                        Deseja adaptar esta prova para acessibilidade?
                    </p>

                    <div style="margin-bottom: 20px; padding: 15px; background: #f8fafc; border-radius: 16px;">
                        <label style="display: flex; align-items: center; gap: 12px; cursor: pointer; margin-bottom: 12px;">
                            <input type="radio" name="tipoImpressao" value="individual" ${temAlunos ? 'checked' : 'disabled'} onchange="admin.toggleOpcaoAlunos()">
                            <span><strong>👤 Imprimir para aluno(s) específico(s)</strong></span>
                        </label>

                        <label style="display: flex; align-items: center; gap: 12px; cursor: pointer;">
                            <input type="radio" name="tipoImpressao" value="todos" ${temAlunos ? '' : 'checked disabled'} onchange="admin.toggleOpcaoAlunos()">
                            <span><strong>👥 Imprimir para todos os alunos da turma</strong></span>
                        </label>

                        <div id="selectAlunosContainer" style="margin-top: 15px; ${temAlunos ? 'display: block;' : 'display: none;'}">
                            <label style="display: block; margin-bottom: 8px; font-weight: 500; color: #374151;">
                                <i class="fas fa-user-graduate"></i> Selecione o(s) aluno(s):
                            </label>
                            <input type="search" id="buscaAlunoImpressao" placeholder="🔍 Buscar aluno pelo nome..." autocomplete="off" oninput="admin.filtrarAlunos(this.value)" onfocus="this.style.borderColor='#4f46e5'" onblur="this.style.borderColor='#d1d5db'" style="width: 100%; box-sizing: border-box; padding: 9px 12px; margin-bottom: 8px; border: 1px solid #d1d5db; border-radius: 8px; font-size: 0.9rem; outline: none;">
                            <div id="listaAlunosCheckbox" style="max-height: 220px; overflow-y: auto; background: white; border: 1px solid #e5e7eb; border-radius: 8px; padding: 8px;">
                                ${listaHTML}
                            </div>
                            <div style="margin-top: 8px; display: flex; gap: 8px; align-items: center;">
                                <button type="button" onclick="admin.selecionarTodosAlunos(true)" style="padding: 5px 10px; background: #e5e7eb; border: none; border-radius: 6px; cursor: pointer; font-size: 0.8rem;">Selecionar todos</button>
                                <button type="button" onclick="admin.selecionarTodosAlunos(false)" style="padding: 5px 10px; background: #e5e7eb; border: none; border-radius: 6px; cursor: pointer; font-size: 0.8rem;">Desmarcar todos</button>
                                <span id="contadorSelecionados" style="margin-left: auto; padding: 5px; font-size: 0.8rem; color: #6b7280;">0 selecionado(s)</span>
                            </div>
                        </div>

                        <div style="margin-top: 12px; padding: 10px; background: #e0f2fe; border-radius: 8px; font-size: 0.85rem; color: #0369a1;">
                            <i class="fas fa-info-circle"></i>
                            <span id="infoImpressao">${temAlunos
                                ? 'Marque um ou mais alunos. Será gerada uma prova para cada aluno selecionado, com seu QR Code individual.'
                                : 'Nenhum aluno encontrado nesta turma.'}</span>
                        </div>

                        <!-- FRENTE E VERSO -->
                        <label style="display: flex; align-items: flex-start; gap: 10px; margin-top: 12px; padding: 10px; background: #fffbeb; border: 1px solid #fde68a; border-radius: 8px; cursor: pointer;">
                            <input type="checkbox" id="optFrenteVerso" checked style="width: 18px; height: 18px; margin-top: 2px; accent-color: #4f46e5;">
                            <span style="font-size: 0.85rem; color: #92400e;">
                                <strong>🖨️ Impressão frente e verso</strong><br>
                                <span style="font-size: 0.78rem;">Cada aluno sempre começa numa folha nova. O sistema conta as páginas da prova e, se o número for ímpar, insere uma página em branco para a prova do próximo aluno não sair no verso. Vale ao imprimir vários alunos.</span>
                            </span>
                        </label>
                    </div>

                    <div style="display: flex; gap: 15px; margin-top: 20px;">
                        <button onclick="admin.gerarImpressaoNormal()" style="flex: 1; padding: 14px; background: #6b7280; color: white; border: none; border-radius: 12px; font-weight: 600; cursor: pointer; display: flex; align-items: center; justify-content: center; gap: 8px;">
                            <i class="fas fa-times"></i> Não, imprimir normal
                        </button>
                        <button onclick="admin.mostrarModalOpcoesAdaptacao()" style="flex: 1; padding: 14px; background: linear-gradient(135deg, #10b981, #059669); color: white; border: none; border-radius: 12px; font-weight: 600; cursor: pointer; display: flex; align-items: center; justify-content: center; gap: 8px;">
                            <i class="fas fa-universal-access"></i> Sim, adaptar
                        </button>
                    </div>
                </div>
            </div>
        `;

        document.body.appendChild(modal);
        this.atualizarContadorSelecionados();
    },

    // ============ ALTERNAR ENTRE IMPRESSÃO INDIVIDUAL E TODOS ============
    toggleOpcaoAlunos() {
        const tipoImpressao = document.querySelector('input[name="tipoImpressao"]:checked')?.value;
        const selectContainer = document.getElementById('selectAlunosContainer');
        const infoSpan = document.getElementById('infoImpressao');

        if (tipoImpressao === 'individual') {
            if (selectContainer) selectContainer.style.display = 'block';
            if (infoSpan) {
                infoSpan.innerHTML = 'Marque um ou mais alunos. Será gerada uma prova para cada aluno selecionado, com seu QR Code individual.';
            }
        } else {
            if (selectContainer) selectContainer.style.display = 'none';
            if (infoSpan) {
                infoSpan.innerHTML = 'Será gerado um documento único com todos os alunos da turma. Cada aluno terá seu próprio QR Code e haverá quebra de página entre eles.';
            }
        }

        console.log(`🔄 Tipo de impressão alterado para: ${tipoImpressao === 'individual' ? 'Aluno(s) específico(s)' : 'Todos os alunos'}`);
    },

    // ============ SELEÇÃO DE ALUNOS (CHECKBOXES) ============
    atualizarContadorSelecionados() {
        const marcados = document.querySelectorAll('.checkbox-aluno:checked');
        const contador = document.getElementById('contadorSelecionados');
        if (contador) {
            contador.textContent = `${marcados.length} selecionado(s)`;
            contador.style.color = marcados.length > 0 ? '#059669' : '#6b7280';
            contador.style.fontWeight = marcados.length > 0 ? 'bold' : 'normal';
        }
    },

    // Com a busca ativa, "Selecionar/Desmarcar todos" age só nos alunos visíveis
    selecionarTodosAlunos(marcar) {
        document.querySelectorAll('.checkbox-aluno').forEach(cb => {
            const label = cb.closest('label');
            if (label && label.style.display === 'none') return;
            cb.checked = marcar;
        });
        this.atualizarContadorSelecionados();
    },

    // ============ BUSCA DE ALUNO POR NOME ============
    // Filtra a lista sem perder o que já foi marcado (marcados ocultos continuam selecionados).
    filtrarAlunos(termo) {
        const norm = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
        const palavras = norm(termo).split(/\s+/).filter(Boolean);
        const lista = document.getElementById('listaAlunosCheckbox');
        if (!lista) return;

        let visiveis = 0;
        lista.querySelectorAll('.checkbox-aluno').forEach(cb => {
            const label = cb.closest('label');
            if (!label) return;
            const mostrar = palavras.every(p => norm(label.textContent).includes(p));
            label.style.display = mostrar ? 'flex' : 'none';
            if (mostrar) visiveis++;
        });

        let aviso = lista.querySelector('.aviso-sem-resultado-aluno');
        if (visiveis === 0 && palavras.length > 0) {
            if (!aviso) {
                aviso = document.createElement('div');
                aviso.className = 'aviso-sem-resultado-aluno';
                aviso.style.cssText = 'padding: 10px; color: #6b7280; text-align: center; font-size: 0.9rem;';
                lista.appendChild(aviso);
            }
            aviso.textContent = 'Nenhum aluno encontrado para "' + String(termo).trim() + '"';
        } else if (aviso) {
            aviso.remove();
        }
    },

    getAlunosSelecionados() {
        return Array.from(document.querySelectorAll('.checkbox-aluno:checked')).map(cb => ({
            id: cb.value,
            nome: cb.dataset.nome
        }));
    },

    // ============ FRENTE E VERSO ============
    // Lê o checkbox "frente e verso" do modal e guarda o valor. Só atualiza se o
    // checkbox existir (o modal pode já ter sido fechado numa chamada posterior).
    lerOpcaoFrenteVerso() {
        const el = document.getElementById('optFrenteVerso');
        if (el) window.__frenteVerso = el.checked;
        return window.__frenteVerso !== false; // padrão: ligado
    },

    /**
     * Junta o HTML de vários alunos em UM único documento.
     *
     * Cada aluno vira uma <section> e, a partir do 2º, começa em página nova
     * (break-before: page, suportado por todos os navegadores).
     * A página em branco para fechar a folha frente e verso NÃO é feita por CSS:
     * ela é inserida por inserirPaginasEmBranco() depois de contar as páginas.
     *
     * @page fixa A4 e a margem, para a contagem de páginas ser a mesma da impressão.
     * Na tela, o body usa a mesma largura útil da página (190mm) para medir certo.
     */
    montarDocumentoVariosAlunos(htmls) {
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

    // ============ BUSCAR QR CODE DO ALUNO (SALVO NO BANCO) ============
    async buscarQRCodeAluno(alunoId, alunoNome = 'Aluno') {
        try {
            const token = localStorage.getItem('auth_token');
            console.log(`📱 Buscando QR Code do aluno ${alunoNome} no banco...`);

            const response = await fetch(`/api/aluno/qrcode/${alunoId}`, {
                method: 'GET',
                headers: {
                    'Authorization': `Bearer ${token}`,
                    'Content-Type': 'application/json'
                }
            });

            const data = await response.json();

            if (data.success && data.qrCode) {
                console.log(`✅ QR Code do aluno ${alunoNome} obtido do banco`);
                return data.qrCode;
            }

            console.warn(`⚠️ QR Code não encontrado para ${alunoNome}`);
            return '';
        } catch (error) {
            console.error(`❌ Erro ao buscar QR Code para ${alunoNome}:`, error);
            return '';
        }
    },

    // ============ LER / VALIDAR A SELEÇÃO ============
    _lerSelecaoImpressao() {
        const tipo = document.querySelector('input[name="tipoImpressao"]:checked')?.value || 'individual';
        if (tipo === 'todos') {
            return { tipo, alunos: window.alunosDaTurma || [] };
        }
        return { tipo, alunos: this.getAlunosSelecionados() };
    },

    _validarSelecaoImpressao(selecao) {
        if (selecao.alunos.length > 0) return true;

        if (selecao.tipo === 'todos') {
            this.showToast('⚠️ Nenhum aluno encontrado nesta turma', 'info');
        } else {
            this.showToast('⚠️ Selecione pelo menos um aluno', 'info');
        }
        return false;
    },

    // ============ DECIDE: INDIVIDUAL OU DOCUMENTO ÚNICO COM VÁRIOS ============
    async _despacharImpressao(prova, questoes, qrCodeDataUrl, opcoes, selecao) {
        const { tipo, alunos } = selecao;

        // Um único aluno selecionado: fluxo individual
        if (tipo === 'individual' && alunos.length === 1) {
            const { id, nome } = alunos[0];
            const qrCodeAlunoUrl = await this.buscarQRCodeAluno(id, nome);

            if (!qrCodeAlunoUrl) {
                this.showToast('⚠️ QR Code do aluno não encontrado. Peça para o aluno atualizar o cadastro.', 'warning');
            }

            window.alunoSelecionadoNome = nome;
            await this.gerarHTMLImpressao(prova, questoes, qrCodeDataUrl, opcoes, qrCodeAlunoUrl || null, nome);
            return;
        }

        // Vários alunos (ou todos): documento único, cada aluno em folha nova
        await this.gerarImpressaoTodosAlunos(prova, questoes, qrCodeDataUrl, opcoes, alunos);
    },

    // ============ MODAL DE OPÇÕES DE ADAPTAÇÃO COM CAIXA ALTA ============
    mostrarModalOpcoesAdaptacao() {
        if (!window.provaParaImpressao || !window.provaParaImpressao.prova) {
            this.showToast('❌ Dados da prova não encontrados.', 'error');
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

        const { prova, questoes: questoesModal } = window.provaParaImpressao;
        const isAdaptada = analisarProvaImpressao(prova, questoesModal).isAdaptada;

        modal.innerHTML = `
            <div class="modal-content" style="max-width: 580px; width: 90%; background: white; border-radius: 24px; padding: 0; max-height: 90vh; overflow-y: auto;">
                <div class="modal-header" style="background: linear-gradient(135deg, #10b981, #059669); color: white; padding: 20px 25px; border-radius: 24px 24px 0 0; display: flex; justify-content: space-between; position: sticky; top: 0; z-index: 10;">
                    <h3 style="margin: 0;"><i class="fas fa-universal-access"></i> Opções de Adaptação</h3>
                    <button onclick="admin.fecharModalOpcoesAdaptacao()" style="background: none; border: none; color: white; font-size: 28px; cursor: pointer;">&times;</button>
                </div>
                <div style="padding: 25px;">
                    ${isAdaptada ? `<div style="background: #dbeafe; padding: 10px; margin-bottom: 15px; border-radius: 8px;"><i class="fas fa-info-circle"></i> Prova originalmente adaptada - 3 alternativas</div>` : ''}

                    <div style="display: flex; flex-direction: column; gap: 15px;">
                        <!-- FONTE DINÂMICA -->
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
                                    <button type="button" onclick="admin.ajustarFonte(12)" style="flex: 1; padding: 6px; background: #e5e7eb; border: none; border-radius: 6px; cursor: pointer; font-size: 12px;">Normal</button>
                                    <button type="button" onclick="admin.ajustarFonte(18)" style="flex: 1; padding: 6px; background: #e5e7eb; border: none; border-radius: 6px; cursor: pointer; font-size: 12px;">Médio</button>
                                    <button type="button" onclick="admin.ajustarFonte(24)" style="flex: 1; padding: 6px; background: #e5e7eb; border: none; border-radius: 6px; cursor: pointer; font-size: 12px;">Grande</button>
                                    <button type="button" onclick="admin.ajustarFonte(36)" style="flex: 1; padding: 6px; background: #e5e7eb; border: none; border-radius: 6px; cursor: pointer; font-size: 12px;">Muito Grande</button>
                                    <button type="button" onclick="admin.ajustarFonte(48)" style="flex: 1; padding: 6px; background: #e5e7eb; border: none; border-radius: 6px; cursor: pointer; font-size: 12px;">Máximo</button>
                                </div>
                                <div style="margin-top: 10px; padding: 8px; background: #f1f5f9; border-radius: 8px; text-align: center; font-size: 12px; color: #475569;">
                                    <i class="fas fa-mouse-pointer"></i> <strong>Pré-visualização:</strong>
                                    <span id="previewFonte" style="font-size: 12px; display: inline-block; margin-left: 8px;">Texto exemplo</span>
                                </div>
                            </div>
                        </div>

                        <!-- CAIXA ALTA -->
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

                        <!-- NEGRITO -->
                        <div style="background: #f8fafc; padding: 15px; border-radius: 16px; border: 2px solid #e5e7eb;">
                            <label style="display: flex; align-items: center; gap: 12px; cursor: pointer;">
                                <input type="checkbox" id="optNegrito" style="width: 20px; height: 20px;">
                                <div>
                                    <strong style="font-size: 1rem;">🔤 Texto em Negrito</strong>
                                    <p style="margin: 5px 0 0; font-size: 0.85rem; color: #6b7280;">Aplicar negrito em todo o texto da prova</p>
                                </div>
                            </label>
                        </div>

                        <!-- ALTO CONTRASTE -->
                        <div style="background: #f8fafc; padding: 15px; border-radius: 16px; border: 2px solid #e5e7eb;">
                            <label style="display: flex; align-items: center; gap: 12px; cursor: pointer;">
                                <input type="checkbox" id="optAltoContraste" style="width: 20px; height: 20px;">
                                <div>
                                    <strong style="font-size: 1rem;">🎨 Alto Contraste</strong>
                                    <p style="margin: 5px 0 0; font-size: 0.85rem; color: #6b7280;">Fundo escuro com texto claro para melhor visualização</p>
                                </div>
                            </label>
                        </div>

                        <!-- LAYOUT SIMPLIFICADO -->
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
                        <button type="button" onclick="admin.gerarImpressaoComOpcoes()" style="flex: 1; padding: 14px; background: linear-gradient(135deg, #10b981, #059669); color: white; border: none; border-radius: 12px; font-weight: 600; cursor: pointer;">Imprimir com Adaptações</button>
                        <button type="button" onclick="admin.fecharModalOpcoesAdaptacao()" style="flex: 1; padding: 14px; background: #6b7280; color: white; border: none; border-radius: 12px; font-weight: 600; cursor: pointer;">Cancelar</button>
                    </div>
                </div>
            </div>
        `;

        document.body.appendChild(modal);

        // Event listeners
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
    },

    // ============ FUNÇÃO PARA AJUSTAR FONTE RAPIDAMENTE ============
    ajustarFonte(tamanho) {
        const slider = document.getElementById('fonteSlider');
        const tamanhoAtual = document.getElementById('tamanhoFonteAtual');
        const previewFonte = document.getElementById('previewFonte');

        if (slider) {
            slider.value = tamanho;
            if (tamanhoAtual) tamanhoAtual.textContent = tamanho + 'pt';
            if (previewFonte) previewFonte.style.fontSize = tamanho + 'pt';

            // Marcar o checkbox se ainda não estiver marcado
            const checkbox = document.getElementById('optFonteDinamica');
            if (checkbox && !checkbox.checked) {
                checkbox.checked = true;
                const sliderContainer = document.getElementById('sliderContainer');
                if (sliderContainer) sliderContainer.style.display = 'block';
            }
        }
    },

    // ============ IMPRESSÃO NORMAL (SEM ADAPTAÇÃO) ============
    async gerarImpressaoNormal() {
        console.log('🖨️ Gerando impressão normal (sem adaptações)...');

        const { prova, questoes, qrCodeDataUrl } = window.provaParaImpressao || {};
        if (!prova) {
            console.error('❌ Dados da prova não encontrados');
            this.showToast('❌ Erro: dados da prova não encontrados', 'error');
            return;
        }

        // Lê a seleção e a opção de frente e verso ANTES de fechar o modal
        // (fechar remove os checkboxes)
        const selecao = this._lerSelecaoImpressao();
        if (!this._validarSelecaoImpressao(selecao)) return; // modal continua aberto
        this.lerOpcaoFrenteVerso();

        this.fecharModalImpressao();

        await this._despacharImpressao(prova, questoes, qrCodeDataUrl, {}, selecao);
    },

    // ============ IMPRESSÃO COM OPÇÕES DE ADAPTAÇÃO ============
    async gerarImpressaoComOpcoes() {
        console.log('🎨 Gerando impressão com as opções selecionadas...');

        const { prova, questoes, qrCodeDataUrl } = window.provaParaImpressao || {};
        if (!prova) {
            this.showToast('❌ Dados da prova não encontrados', 'error');
            return;
        }

        // Lê a opção de frente e verso antes de qualquer fechamento de modal
        this.lerOpcaoFrenteVerso();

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

        console.log('🎨 Opções selecionadas:', opcoes);

        // Lê a seleção de alunos (checkboxes ficam na tela anterior, só escondida)
        const selecao = this._lerSelecaoImpressao();
        if (!this._validarSelecaoImpressao(selecao)) {
            // Volta para a tela anterior para o usuário marcar os alunos
            this.fecharModalOpcoesAdaptacao();
            return;
        }

        const nenhumaOpcao = !opcoes.fontePersonalizada && !opcoes.negrito &&
                             !opcoes.altoContraste && !opcoes.layoutSimplificado && !opcoes.caixaAlta;

        if (nenhumaOpcao) {
            const confirmar = await this.mostrarConfirmacao(
                'Nenhuma adaptação selecionada',
                'Nenhuma opção de adaptação foi selecionada. Deseja imprimir a prova normalmente?',
                {
                    textoConfirmar: 'Imprimir normal',
                    textoCancelar: 'Voltar',
                    icone: '🖨️'
                }
            );
            if (confirmar) {
                this.fecharModalOpcoesAdaptacao(); // reexibe o modal com os checkboxes
                await this.gerarImpressaoNormal();
            }
            return;
        }

        this.fecharModalOpcoesAdaptacao();
        this.fecharModalImpressao();

        await this._despacharImpressao(prova, questoes, qrCodeDataUrl, opcoes, selecao);
    },

    // ============ GERAR IMPRESSÃO PARA VÁRIOS ALUNOS (DOCUMENTO ÚNICO) ============
    async gerarImpressaoTodosAlunos(prova, questoes, qrCodeDataUrl, opcoesAdaptacao, alunos) {
        const frenteVerso = window.__frenteVerso !== false; // padrão: ligado

        this.showToast(
            `🖨️ Gerando prova para ${alunos.length} aluno(s)${frenteVerso ? ' (frente e verso)' : ''}...`,
            'info'
        );

        try {
            // Busca os QR Codes de todos os alunos em paralelo
            const alunosComQRCode = await Promise.all(alunos.map(async (aluno) => {
                const alunoId = aluno.id || aluno._id;
                const alunoNome = aluno.nome || aluno.alunoNome || 'Aluno';
                const qrCodeAluno = await this.buscarQRCodeAluno(alunoId, alunoNome);

                return { ...aluno, id: alunoId, nome: alunoNome, qrCodeDataUrl: qrCodeAluno };
            }));

            const semQR = alunosComQRCode.filter(a => !a.qrCodeDataUrl).map(a => a.nome);
            if (semQR.length > 0) {
                this.showToast(`⚠️ Sem QR Code: ${semQR.slice(0, 3).join(', ')}${semQR.length > 3 ? ` e mais ${semQR.length - 3}` : ''}`, 'warning');
            }

            // Gera o HTML de cada aluno (um documento por aluno)
            const htmls = alunosComQRCode.map((aluno, i) => {
                console.log(`📄 Gerando prova para: ${aluno.nome} (${i + 1}/${alunosComQRCode.length})`);
                return this.gerarHTMLProvaCompleta(
                    prova, questoes, qrCodeDataUrl, opcoesAdaptacao, aluno.qrCodeDataUrl, aluno.nome
                );
            });

            // Junta tudo em UM documento; cada aluno começa numa folha nova
            const htmlCompleto = this.montarDocumentoVariosAlunos(htmls);

            if (window.AppInventor) {
                await baixarProvasPdfApp(htmlCompleto, 'provas_' + Date.now() + '.pdf', frenteVerso);
                return;
            }

            const printWindow = window.open('', '_blank');
            if (!printWindow) {
                this.showToast('⚠️ Permita pop-ups para abrir a impressão', 'warning');
                return;
            }

            printWindow.document.write(htmlCompleto);
            printWindow.document.close();

            // Conta as páginas, insere páginas em branco (se frente e verso) e imprime
            finalizarJanelaImpressao(printWindow, frenteVerso);

            this.showToast(`✅ Impressão preparada para ${alunosComQRCode.length} aluno(s)!`, 'success');

        } catch (error) {
            console.error('❌ Erro:', error);
            this.showToast(`❌ Erro: ${error.message}`, 'error');
        }
    },

    // ============ GERAR HTML COMPLETO DA PROVA ============
    // Blocos indivisíveis levam a classe "bloco-impressao" (usada na contagem de páginas).
    gerarHTMLProvaCompleta(prova, questoes, qrCodeDataUrl, opcoesAdaptacao = {}, qrCodeAlunoUrl = null, alunoNome = null) {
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
        const professorNome = escHtmlImpressao(prova.professor?.nome || 'Professor');
        const periodo = prova.periodo ? `${escHtmlImpressao(prova.periodo)}º Período` : '1º Período';

        const isAdaptada = analise.isAdaptada;
        const letrasUsadas = analise.letras;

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
                const opcaoLimpa = removerPrefixoLetraImpressao(opcao, letra) || 'Opção não disponível';
                return { letra, texto: textoSeguroImpressao(opcaoLimpa) };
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
        // CARTÃO-RESPOSTA (apenas questões OBJETIVAS)
        // A numeração exibida é a real da prova (Q1, Q2, Q4...),
        // mas as linhas do cartão seguem apenas as objetivas,
        // garantindo que o OMR leia na ordem correta.
        // Questões discursivas NÃO entram no cartão-resposta.
        // ============================================
        const gerarCartaoResposta = () => {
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

            // Se não houver objetivas, não gera cartão
            if (linhasCartao.length === 0) {
                return `
                    <div style="text-align:center;padding:20px;background:#fef3c7;border-radius:8px;margin:20px 0;">
                        <i class="fas fa-info-circle" style="color:#92400e;font-size:1.5rem;"></i>
                        <p style="color:#92400e;margin-top:8px;"><strong>Esta prova não possui questões objetivas.</strong></p>
                        <p style="color:#92400e;font-size:0.85rem;">Não há cartão-resposta a ser preenchido.</p>
                    </div>
                `;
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
            const tamanho = opcoesAdaptacao.tamanhoFonte;
            cssAdaptacoes += `
                body { font-size: ${tamanho}pt !important; }
                .questao-texto { font-size: ${tamanho}pt !important; }
                .opcao-linha { font-size: ${tamanho - 2}pt !important; }
                .questao-contexto { font-size: ${tamanho - 2}pt !important; }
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

    // ============ GERAR HTML E IMPRIMIR (um aluno) ============
    async gerarHTMLImpressao(prova, questoes, qrCodeDataUrl, opcoesAdaptacao = {}, qrCodeAlunoUrl = null, alunoNome = null) {
        this.showToast('🖨️ Preparando impressão...', 'info');

        try {
            const printHTML = this.gerarHTMLProvaCompleta(
                prova, questoes, qrCodeDataUrl, opcoesAdaptacao, qrCodeAlunoUrl, alunoNome
            );

            if (window.AppInventor) {
                await baixarProvasPdfApp(this.montarDocumentoVariosAlunos([printHTML]), 'prova_' + Date.now() + '.pdf', false);
                return;
            }

            const printWindow = window.open('', '_blank');
            if (!printWindow) {
                this.showToast('⚠️ Permita pop-ups para abrir a impressão', 'warning');
                return;
            }

            printWindow.document.write(printHTML);
            printWindow.document.close();

            // Um aluno só: não precisa de página em branco
            finalizarJanelaImpressao(printWindow, false);

            this.showToast('✅ Impressão preparada!', 'success');

        } catch (error) {
            console.error('❌ Erro:', error);
            this.showToast(`❌ Erro: ${error.message}`, 'error');
        }
    },

    // ============ FECHAR MODAIS ============
    fecharModalImpressao() {
        const modal = document.getElementById('modalPerguntaAdaptacao');
        if (modal) modal.remove();
    },

    fecharModalOpcoesAdaptacao() {
        const modal = document.getElementById('modalOpcoesAdaptacao');
        if (modal) modal.remove();
        const modalPergunta = document.getElementById('modalPerguntaAdaptacao');
        if (modalPergunta) modalPergunta.style.display = 'flex';
    },

    closeAllModals() {
        const modal = document.getElementById('modal');
        if (modal) modal.style.display = 'none';
        const confirmModal = document.getElementById('confirmModal');
        if (confirmModal) confirmModal.style.display = 'none';
        this.fecharModalImpressao();
        this.fecharModalOpcoesAdaptacao();
    },

    // ============ ALIAS PARA COMPATIBILIDADE ============
    fecharModal() {
        console.log('⚠️ fecharModal() chamado - redirecionando para closeAllModals()');
        this.closeAllModals();
    }

    };

    // ========== ANEXAR AO ADMIN ==========
    (function anexarAoAdmin() {
        function tentarAnexar() {
            if (typeof window.admin !== 'undefined' && window.admin !== null) {
                Object.assign(window.admin, ImpressaoProvasAdminModule);
                console.log('✅ Impressão de provas anexada ao admin. baixarImprimirProva:', typeof window.admin.baixarImprimirProva);
                return true;
            }
            return false;
        }
        if (tentarAnexar()) return;
        let tentativas = 0;
        const interval = setInterval(() => {
            tentativas++;
            if (tentarAnexar() || tentativas > 20) clearInterval(interval);
        }, 100);
    })();
})();