// PDF dentro do aplicativo: gera o arquivo e baixa (mesmo caminho do backup)
window.baixarPdfApp = window.baixarPdfApp || function (html, nome) {
    const aviso = document.createElement('div');
    aviso.style.cssText = 'position:fixed;left:16px;right:16px;bottom:24px;z-index:2147483647;background:#0f1535;color:#fff;padding:14px;border-radius:10px;text-align:center';
    aviso.textContent = 'Preparando o download...';
    const quadro = document.createElement('iframe');
    quadro.style.cssText = 'position:fixed;left:-10000px;top:0;width:794px;height:1123px;border:0';
    document.body.append(quadro, aviso);
    const fim = (texto) => { aviso.textContent = texto; quadro.remove(); setTimeout(() => aviso.remove(), 6000); };
    const doc = quadro.contentDocument;
    doc.open();
    doc.write(html.replace(/<script[\s\S]*?<\/script>/gi, '').replace('</head>', '<style>.no-print,.btn-print{display:none!important}</style></head>'));
    doc.close();
    const lib = doc.createElement('script');
    lib.src = 'https://cdnjs.cloudflare.com/ajax/libs/html2pdf.js/0.10.1/html2pdf.bundle.min.js';
    lib.onerror = () => fim('Erro: o gerador de PDF não carregou.');
    lib.onload = () => {
        quadro.contentWindow.html2pdf().set({
            margin: 6,
            image: { type: 'jpeg', quality: 0.92 },
            html2canvas: { scale: 1.5, useCORS: true, windowWidth: 794 },
            jsPDF: { unit: 'mm', format: 'a4' },
            pagebreak: { mode: ['css', 'legacy'], avoid: 'tr' }
        }).from(doc.body).outputPdf('blob').then((blob) => {
            const a = document.createElement('a');
            a.href = URL.createObjectURL(new Blob([blob], { type: 'application/pdf' }));
            a.download = nome;
            document.body.appendChild(a);
            a.click();
            a.remove();
            fim('Download enviado: ' + nome);
        }).catch((erro) => fim('Erro ao gerar o PDF: ' + erro.message));
    };
    doc.head.appendChild(lib);
};

// Documentos da Secretaria: a janela abre já no clique (antes de consultar o servidor) e, no app, o PDF é baixado
window.prepararDocumento = window.prepararDocumento || function () {
    const noApp = !!window.AppInventor;
    const win = noApp ? null : window.open('', '_blank');
    if (win) win.document.body.innerHTML = '<p style="font-family:Arial;padding:20px">Preparando o documento...</p>';

    return {
        cancelar() { if (win && !win.closed) win.close(); },
        // devolve false quando não foi possível mostrar o documento
        mostrar(html, nome, { imprimir = false, depois } = {}) {
            if (noApp) {
                window.baixarPdfApp(html, nome + '_' + Date.now() + '.pdf');
                if (imprimir && depois) depois();
                return true;
            }
            if (!win || win.closed) return false;
            win.document.open();
            win.document.write(html);
            win.document.close();
            if (!imprimir) return true;
            // espera as imagens carregarem (no máximo 10 s) para imprimir
            let tentativas = 0;
            const espera = setInterval(() => {
                if (win.document.readyState !== 'complete' && ++tentativas < 50) return;
                clearInterval(espera);
                setTimeout(() => { if (win.closed) return; win.print(); if (depois) depois(); }, 500);
            }, 200);
            return true;
        }
    };
};

// frontend/js/secretaria/declaracoes-historico.js (extraído de secretaria.js)

// muda após uma exclusão, para a lista ser buscada de novo
let versaoHistorico = 0;

async function carregarHistoricoDeclaracoes() {
    const container = safeGet('listaDeclaracoes');
    if (!container) return;
    const tipo = safeGet('histFiltroTipo')?.value || 'todas';
    const nome = safeGet('histFiltroNome')?.value?.trim() || '';
    const dataInicio = safeGet('histFiltroDataInicio')?.value || '';
    const dataFim = safeGet('histFiltroDataFim')?.value || '';
    const impresso = safeGet('histFiltroImpresso')?.value || '';

    container.innerHTML = `<div class="text-center py-3"><div class="loading-spinner"></div><p>Buscando declarações...</p></div>`;
    const filtrosAtuais = () => JSON.stringify([versaoHistorico,
        ...['Tipo', 'Nome', 'DataInicio', 'DataFim', 'Impresso'].map(c => safeGet('histFiltro' + c)?.value || '')]);
    const consulta = filtrosAtuais();

    try {
        const params = new URLSearchParams();
        if (tipo && tipo !== 'todas') params.append('tipo', tipo);
        if (nome) params.append('nome', nome);
        if (dataInicio) params.append('dataInicio', dataInicio);
        if (dataFim) params.append('dataFim', dataFim);
        if (impresso) params.append('impresso', impresso);

        const response = await fetch(`/api/secretaria/declaracoes?${params.toString()}`, {
            headers: { 'Authorization': `Bearer ${token}` }
        });
        const data = await response.json();
        if (consulta !== filtrosAtuais()) return;
        if (!data.success) { container.innerHTML = `<div class="alert alert-danger">Erro ao buscar declarações</div>`; return; }

        declaracoesHistorico = data.declaracoes || [];
        const countEl = safeGet('countDeclaracoes');
        if (countEl) countEl.textContent = data.total || 0;

        if (declaracoesHistorico.length === 0) {
            container.innerHTML = `<div class="empty-relatorio" style="padding: 40px 20px;">
                <i class="fas fa-scroll"></i><h5>Nenhuma declaração encontrada</h5>
                <p>Não há declarações emitidas com os filtros aplicados.</p></div>`;
            return;
        }

        container.innerHTML = `<div class="decl-historico-lista">
            ${declaracoesHistorico.map(d => {
                const tipoLabel = {
                    'aluno': 'Declaração de Aluno',
                    'responsavel': 'Declaração de Pais/Responsáveis',
                    'professor_bolsista': 'Declaração de Professor/Bolsista'
                }[d.tipo] || d.tipo;
                const tipoIcone = {
                    'aluno': 'fa-user-graduate',
                    'responsavel': 'fa-user-friends',
                    'professor_bolsista': 'fa-chalkboard-teacher'
                }[d.tipo] || 'fa-scroll';
                const tipoCor = {
                    'aluno': '#10b981',
                    'responsavel': '#3b82f6',
                    'professor_bolsista': '#f59e0b'
                }[d.tipo] || '#6b7280';

                return `<div class="decl-historico-item">
                    <div class="decl-historico-icon" style="background:${tipoCor};">
                        <i class="fas ${tipoIcone}"></i>
                    </div>
                    <div class="decl-historico-info">
                        <div class="decl-historico-tipo">${escapeHTML(tipoLabel)}</div>
                        <div class="decl-historico-nome">
                            <i class="fas fa-user"></i> ${escapeHTML(d.dados?.nome || '-')}
                        </div>
                        <div class="decl-historico-meta">
                            <span><i class="fas fa-calendar"></i> ${d.dataFormatada || '-'}</span>
                            <span><i class="fas fa-user-tie"></i> ${escapeHTML(d.emitidoPorNome || '-')}</span>
                            ${d.impresso
                                ? `<span class="badge-impresso"><i class="fas fa-check-circle"></i> Impresso</span>`
                                : `<span class="badge-nao-impresso"><i class="fas fa-clock"></i> Não impresso</span>`}
                        </div>
                    </div>
                    <div class="decl-historico-actions">
                        <button class="btn-action-item btn-view-item" onclick="visualizarDeclaracao('${d.id}')" title="Visualizar">
                            <i class="fas fa-eye"></i></button>
                        <button class="btn-action-item btn-print-item" onclick="reimprimirDeclaracao('${d.id}')" title="Reimprimir">
                            <i class="fas fa-print"></i></button>
                        <button class="btn-action-item btn-delete-item" onclick="excluirDeclaracao('${d.id}')" title="Excluir">
                            <i class="fas fa-trash"></i></button>
                    </div>
                </div>`;
            }).join('')}
        </div>`;
    } catch (error) {
        container.innerHTML = `<div class="alert alert-danger">Erro ao buscar declarações</div>`;
    }
}

async function visualizarDeclaracao(id) {
    const documento = window.prepararDocumento();
    try {
        const response = await fetch(`/api/secretaria/declaracoes/${id}`, { headers: { 'Authorization': `Bearer ${token}` } });
        const data = await response.json();
        if (!data.success) { documento.cancelar(); notificar('Erro ao carregar declaração', 'error'); return; }
        const html = gerarHTMLDeclaracao(data.declaracao.tipo, data.declaracao.dados);
        if (!documento.mostrar(html, 'declaracao')) notificar('⚠️ O navegador bloqueou a janela. Libere os pop-ups deste site e tente de novo.', 'warning', 6000);
    } catch (error) { documento.cancelar(); notificar('Erro ao carregar declaração', 'error'); }
}

async function reimprimirDeclaracao(id) {
    const documento = window.prepararDocumento();
    try {
        const response = await fetch(`/api/secretaria/declaracoes/${id}`, { headers: { 'Authorization': `Bearer ${token}` } });
        const data = await response.json();
        if (!data.success) { documento.cancelar(); notificar('Erro ao carregar declaração', 'error'); return; }
        const html = gerarHTMLDeclaracao(data.declaracao.tipo, data.declaracao.dados);
        if (!documento.mostrar(html, 'declaracao', { imprimir: true, depois: () => marcarDeclaracaoComoImpressa(id) })) notificar('⚠️ O navegador bloqueou a janela. Libere os pop-ups deste site e tente de novo.', 'warning', 6000);
    } catch (error) { documento.cancelar(); notificar('Erro ao reimprimir', 'error'); }
}

async function excluirDeclaracao(id) {
    const confirmado = await confirmarInternoNotif('Tem certeza que deseja excluir esta declaração?\n\nEla sairá do histórico, mas o documento físico continua válido.');
    if (!confirmado) return;
    try {
        const response = await fetch(`/api/secretaria/declaracoes/${id}`, {
            method: 'DELETE', headers: { 'Authorization': `Bearer ${token}` }
        });
        const data = await response.json();
        if (data.success) {
            notificar('✅ Declaração excluída', 'success');
            versaoHistorico++;
            carregarHistoricoDeclaracoes();
        }
    } catch (error) { notificar('Erro ao excluir', 'error'); }
}

function limparFiltrosHistorico() {
    ['histFiltroTipo', 'histFiltroNome', 'histFiltroDataInicio', 'histFiltroDataFim', 'histFiltroImpresso'].forEach(id => {
        const el = safeGet(id);
        if (!el) return;
        if (id === 'histFiltroTipo') el.value = 'todas';
        else el.value = '';
    });
    notificar('Filtros limpos', 'info', 1500);
}

// ============================================
// BLOQUEIO DOS BOTÕES (evita cliques e requisições repetidas)
// ============================================
(function () {
    const emAndamento = {};
    const ultimoPedido = {};

    // chamada repetida não faz nova requisição: recebe a mesma promessa da que está em andamento
    function travar(nome, original, { esperaMinima = 0, chave = () => nome, exportar = [], temDados } = {}) {
        return function (...args) {
            const id = chave(...args);
            if (emAndamento[id]) return emAndamento[id];

            const botao = window.event?.target?.closest?.('button');
            const usarBotao = botao && (botao.getAttribute('onclick') || '').includes(nome + '(');
            const conteudo = usarBotao ? botao.innerHTML : '';
            if (usarBotao) {
                botao.disabled = true;
                // botões só com ícone continuam do mesmo tamanho
                botao.innerHTML = botao.textContent.trim()
                    ? '<i class="fas fa-spinner fa-spin"></i> Aguarde...'
                    : '<i class="fas fa-spinner fa-spin"></i>';
            }

            // durante a busca, CSV e PDF ficam desativados
            const botoesExportar = exportar.map(i => document.getElementById(i)).filter(Boolean);
            botoesExportar.forEach(b => { b.disabled = true; });

            let resultado;
            try {
                // chama a ação na hora, para o navegador não bloquear a janela de impressão
                resultado = original.apply(this, args);
            } catch (erro) {
                resultado = Promise.reject(erro);
            }

            const promessa = Promise.all([resultado, new Promise(resolve => setTimeout(resolve, esperaMinima))])
                .then(([valor]) => valor)
                .finally(() => {
                    delete emAndamento[id];
                    if (usarBotao) {
                        botao.innerHTML = conteudo;
                        botao.disabled = false;
                    }
                    botoesExportar.forEach(b => { b.disabled = !temDados(); });
                });
            emAndamento[id] = promessa;
            return promessa;
        };
    }

    // a chave inclui os filtros, então mudar o filtro continua buscando
    carregarHistoricoDeclaracoes = travar('carregarHistoricoDeclaracoes', carregarHistoricoDeclaracoes, {
        chave: () => (ultimoPedido.historico = JSON.stringify([versaoHistorico,
            ...['Tipo', 'Nome', 'DataInicio', 'DataFim', 'Impresso'].map(c => safeGet('histFiltro' + c)?.value || '')]))
    });
    visualizarDeclaracao = travar('visualizarDeclaracao', visualizarDeclaracao, { chave: (id) => `ver-${id}` });
    reimprimirDeclaracao = travar('reimprimirDeclaracao', reimprimirDeclaracao, { esperaMinima: 3000, chave: (id) => `imprimir-${id}` });
    excluirDeclaracao = travar('excluirDeclaracao', excluirDeclaracao, { chave: (id) => `excluir-${id}` });
})();