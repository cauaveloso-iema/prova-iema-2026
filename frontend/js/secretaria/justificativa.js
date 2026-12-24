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

// frontend/js/secretaria/justificativa.js (extraído de secretaria.js)

// ============================================
// VISUALIZAR JUSTIFICATIVA
// ============================================
async function verJustificativa(id) {
    if (!id) return;
    try {
        const response = await fetch(`/api/secretaria/justificativa/${id}`, {
            headers: { 'Authorization': `Bearer ${token}` }, cache: 'no-store'
        });
        const data = await response.json();
        if (!data.success || !data.autorizacao) { notificar('Erro ao carregar justificativa', 'error'); return; }
        const a = data.autorizacao;
        const periodoFalta = getPeriodoFaltaFormatado(a);
        const tipoProva = getTipoProvaFormatado(a);
        const old = safeGet('modalVerJustificativa');
        if (old) old.remove();
        const modalHtml = `
            <div class="modal fade" id="modalVerJustificativa" tabindex="-1">
                <div class="modal-dialog modal-lg modal-dialog-scrollable">
                    <div class="modal-content">
                        <div class="modal-header modal-header-success">
                            <h5 class="modal-title"><i class="fas fa-file-alt"></i> Detalhes da Justificativa</h5>
                            <button type="button" class="btn-close btn-close-white" data-bs-dismiss="modal"></button>
                        </div>
                        <div class="modal-body">
                            <div class="modal-aluno-header">
                                <img src="${gerarAvatarSVG(a.alunoNome)}" alt="">
                                <div class="modal-aluno-info">
                                    <h5>${escapeHTML(a.alunoNome)}</h5>
                                    <small><i class="fas fa-id-card"></i> ${escapeHTML(a.alunoMatricula || '-')} • 
                                    <i class="fas fa-graduation-cap"></i> ${escapeHTML(a.alunoTurma || '-')}
                                    ${a.alunoCurso ? ` • ${escapeHTML(a.alunoCurso)}` : ''}</small>
                                </div>
                                <span class="badge-motivo-modal">${escapeHTML(a.motivoLabel)}</span>
                            </div>
                            <div class="modal-detail-row"><strong><i class="fas fa-calendar"></i> Data do Registro:</strong>
                                <span>${a.dataFormatada || '-'}</span></div>
                            ${periodoFalta ? `<div class="modal-detail-row" style="background: #dbeafe; padding: 10px; border-radius: 8px; margin-top: 8px;">
                                <strong><i class="fas fa-calendar-times"></i> Período da Falta:</strong>
                                <span style="font-weight: 600; color: #1e3c72;">${escapeHTML(periodoFalta)}</span></div>` : ''}
                            ${tipoProva ? `<div class="modal-detail-row" style="background: #fef3c7; padding: 10px; border-radius: 8px; margin-top: 8px;">
                                <strong><i class="fas fa-file-alt"></i> Tipo de Prova Perdida:</strong>
                                <span style="font-weight: 600; color: #92400e;">${escapeHTML(tipoProva)}</span></div>` : ''}
                            ${a.observacoes ? `<div class="modal-section"><h6><i class="fas fa-comment"></i> Observações</h6><p>${escapeHTML(a.observacoes)}</p></div>` : ''}
                            ${a.responsavelNome ? `<div class="modal-section"><h6><i class="fas fa-user-shield"></i> Responsável</h6>
                                <p><strong>Nome:</strong> ${escapeHTML(a.responsavelNome)}</p>
                                ${a.responsavelCPF ? `<p><strong>CPF:</strong> ${escapeHTML(a.responsavelCPF)}</p>` : ''}
                                ${a.responsavelTelefone ? `<p><strong>Telefone:</strong> ${escapeHTML(a.responsavelTelefone)}</p>` : ''}</div>` : ''}
                            ${a.temAssinatura ? `<div class="modal-section"><h6><i class="fas fa-signature"></i> Assinatura Digital</h6>
                                <div class="modal-assinatura-preview"><img src="${a.assinaturaBase64}" alt="Assinatura"></div></div>` : ''}
                            <div class="modal-detail-row"><strong><i class="fas fa-user-tie"></i> Registrado por:</strong>
                                <span>${escapeHTML(a.registradoPorNome || '-')}</span></div>
                        </div>
                        <div class="modal-footer">
                            <button type="button" class="btn-modal btn-modal-secondary" data-bs-dismiss="modal">
                                <i class="fas fa-times"></i> Fechar</button>
                            <button type="button" class="btn-modal btn-modal-success" onclick="imprimirJustificativa('${a.id}')">
                                <i class="fas fa-print"></i> Imprimir</button>
                        </div>
                    </div>
                </div>
            </div>`;
        document.body.insertAdjacentHTML('beforeend', modalHtml);
        if (typeof bootstrap === 'undefined') { notificar('Erro: Bootstrap não carregado', 'error'); return; }
        new bootstrap.Modal(safeGet('modalVerJustificativa')).show();
        marcarComoVistoAutomatico(id);
    } catch (error) { notificar('Erro ao carregar justificativa', 'error'); }
}

// ============================================
// IMPRIMIR JUSTIFICATIVA
// ============================================
async function imprimirJustificativa(id) {
    if (!id) return;
    const documento = window.prepararDocumento();
    try {
        const response = await fetch(`/api/secretaria/justificativa/${id}`, {
            headers: { 'Authorization': `Bearer ${token}` }, cache: 'no-store'
        });
        const data = await response.json();
        if (!data.success || !data.autorizacao) { documento.cancelar(); notificar('Erro ao carregar justificativa', 'error'); return; }
        const a = data.autorizacao;
        let qr = '';
        try {
            const qrR = await fetch(`/api/aluno/qrcode/${a.alunoId}`, { headers: { 'Authorization': `Bearer ${token}` } });
            if (qrR.ok) {
                const qrD = await qrR.json();
                if (qrD.success && qrD.qrCode) qr = qrD.qrCode;
            }
        } catch (e) { /* sem QR */ }
        const mostrou = documento.mostrar(gerarHTMLImpressao(a, qr), 'justificativa', { imprimir: true, depois: () => marcarComoVistoAutomatico(id) });
        if (!mostrou) notificar('⚠️ O navegador bloqueou a janela. Libere os pop-ups deste site e tente de novo.', 'warning', 6000);
    } catch (error) { documento.cancelar(); notificar('Erro ao imprimir', 'error'); }
}

function gerarHTMLImpressao(a, qrCodeUrl) {
    const logo = '/uploads/logo-iema.png';
    const carimbo = '/icons/assinatura_secretaria.ico';
    const dataGeracao = new Date().toLocaleString('pt-BR');
    const periodoFalta = getPeriodoFaltaFormatado(a);
    const tipoProva = getTipoProvaFormatado(a);
    const dataFormatada = a.dataFormatada || (a.data ? new Date(a.data).toLocaleDateString('pt-BR') : '-');

    const referenciaArquivo = periodoFalta || dataFormatada;
    const dataArquivo = referenciaArquivo
        .replace(/\//g, '-')
        .replace(/\s+a\s+/g, '_a_');

    return `<!DOCTYPE html>
    <html lang="pt-BR">
    <head>
        <meta charset="UTF-8">
        <title>Justificativa - ${escapeHTML(a.alunoNome)} - ${dataArquivo}</title>
        <style>
            @page { size: A4 portrait; margin: 8mm; }
            * { box-sizing: border-box; margin: 0; padding: 0; }
            body { font-family: 'Times New Roman', Times, serif; font-size: 9.5pt; line-height: 1.25; color: #000; }
            .header { text-align: center; border-bottom: 1.5px double #000; padding-bottom: 4px; margin-bottom: 6px; }
            .header img { max-width: 100%; max-height: 14mm; object-fit: contain; display: block; margin: 0 auto 2px; }
            .header h1 { font-size: 10pt; text-transform: uppercase; font-weight: bold; margin: 2px 0 0; }
            .header p { font-size: 8pt; margin: 1px 0 0; }
            .titulo { text-align: center; font-size: 11pt; font-weight: bold; background: #d1fae5; padding: 4px 8px; border: 1.5px solid #000; margin: 6px 0 3px; text-transform: uppercase; }
            .aluno-box { display: flex; align-items: center; gap: 8px; padding: 5px 8px; background: #ecfdf5; border: 1px solid #a7f3d0; border-radius: 5px; margin-bottom: 6px; }
            .aluno-foto { width: 38px; height: 38px; border-radius: 50%; object-fit: cover; border: 1.5px solid #10b981; flex-shrink: 0; }
            .aluno-info { flex: 1; }
            .aluno-nome { font-size: 10pt; font-weight: bold; color: #059669; margin-bottom: 1px; }
            .aluno-detalhes { font-size: 8pt; color: #374151; }
            .section-title { font-size: 9pt; font-weight: bold; background: #e8e8e8; padding: 2px 6px; border-left: 3px solid #10b981; margin: 5px 0 3px; }
            .info-grid { display: grid; grid-template-columns: 1fr 1fr 1fr; gap: 3px 12px; margin: 3px 0 5px; font-size: 8.5pt; }
            .info-item { display: flex; gap: 4px; }
            .info-label { font-weight: bold; white-space: nowrap; }
            .motivo-box { background: #f5f5f5; border: 1px solid #000; padding: 5px 8px; margin: 5px 0; border-radius: 4px; }
            .motivo-box strong { font-size: 9pt; }
            .motivo-box p { margin: 3px 0 0; font-size: 9.5pt; font-weight: bold; }
            .destaque-box { background: #dbeafe; border: 1px solid #1e3c72; padding: 6px 10px; margin: 5px 0; border-radius: 4px; text-align: center; }
            .destaque-box .label { font-size: 8pt; color: #1e3c72; text-transform: uppercase; font-weight: bold; }
            .destaque-box .value { font-size: 11pt; color: #1e3c72; font-weight: bold; margin-top: 2px; }
            .destaque-box-prova { background: #fef3c7; border: 1px solid #f59e0b; padding: 6px 10px; margin: 5px 0; border-radius: 4px; text-align: center; }
            .destaque-box-prova .label { font-size: 8pt; color: #92400e; text-transform: uppercase; font-weight: bold; }
            .destaque-box-prova .value { font-size: 11pt; color: #92400e; font-weight: bold; margin-top: 2px; }
            .descricao-box { background: #f9fafb; border: 1px solid #e5e7eb; border-radius: 4px; padding: 5px 8px; font-size: 8.5pt; line-height: 1.3; min-height: 30px; max-height: 80px; overflow: hidden; word-wrap: break-word; }
            .assinaturas { display: flex; justify-content: space-around; margin-top: 15px; gap: 15px; }
            .assinatura { flex: 1; text-align: center; font-size: 8pt; position: relative; }
            .assinatura-container { position: relative; border-bottom: 1px solid #000; min-height: 14mm; display: flex; align-items: flex-end; justify-content: center; padding-bottom: 2px; }
            .assinatura-img { max-height: 12mm; max-width: 100%; object-fit: contain; position: relative; z-index: 1; }
            .carimbo-overlay { max-height: 13mm; max-width: 55%; object-fit: contain; opacity: 0.85; position: relative; z-index: 2; }
            .assinatura-linha { padding-top: 2px; font-size: 8pt; margin-top: 2px; }
            .qr-code { text-align: center; margin-top: 6px; }
            .qr-code img { width: 25mm; height: 25mm; border: 1.5px solid #000; padding: 2px; display: block; margin: 0 auto; }
            .qr-code p { font-size: 8pt; margin: 3px 0 0 0; color: #444; font-weight: bold; }
            .footer { text-align: center; margin-top: 5px; padding-top: 3px; border-top: 1px solid #ccc; font-size: 6.5pt; color: #666; }
            .footer p { margin: 1px 0; }
            .btn-print { display: block; margin: 10px auto; padding: 8px 20px; background: #10b981; color: white; border: none; border-radius: 6px; font-weight: bold; cursor: pointer; font-size: 12px; font-family: Arial, sans-serif; }
            @media print { .no-print { display: none !important; } body { padding: 0; } }
        </style>
    </head>
    <body>
        <button class="btn-print no-print" onclick="window.print()">🖨️ Imprimir</button>
        <div class="header">
            <img src="${logo}" alt="IEMA" onerror="this.style.display='none'">
            <h1>IEMA Pleno: São Luís - Centro</h1>
            <p>Sistema de Atendimentos — Secretaria</p>
        </div>
        <div class="titulo">📋 Justificativa de Falta</div>
        <div class="aluno-box">
            <img class="aluno-foto" src="${gerarAvatarSVG(a.alunoNome)}" alt="${escapeHTML(a.alunoNome)}">
            <div class="aluno-info">
                <div class="aluno-nome">${escapeHTML(a.alunoNome)}</div>
                <div class="aluno-detalhes">
                    <strong>Matrícula:</strong> ${escapeHTML(a.alunoMatricula || 'Não informada')} •
                    <strong>Turma:</strong> ${escapeHTML(a.alunoTurma || '-')}
                    ${a.alunoCurso ? ` • <strong>Curso:</strong> ${escapeHTML(a.alunoCurso)}` : ''}
                </div>
            </div>
        </div>
        <div class="section-title">📌 Dados do Registro</div>
        <div class="info-grid">
            <div class="info-item"><span class="info-label">Data:</span><span>${dataFormatada}</span></div>
            <div class="info-item"><span class="info-label">Registrado por:</span><span>${escapeHTML(a.registradoPorNome || '-')}</span></div>
        </div>
        ${periodoFalta ? `<div class="section-title">📆 Período da Falta</div>
            <div class="destaque-box"><div class="label">Período da Falta Justificada</div>
            <div class="value">${escapeHTML(periodoFalta)}</div></div>` : ''}
        ${tipoProva ? `<div class="section-title">📝 Tipo de Prova Perdida</div>
            <div class="destaque-box-prova"><div class="label">Tipo de Prova</div>
            <div class="value">${escapeHTML(tipoProva)}</div></div>` : ''}
        <div class="motivo-box"><strong>📌 Motivo:</strong><p>☑ ${escapeHTML(a.motivoLabel || '-')}</p></div>
        ${a.responsavelNome ? `<div class="section-title">👤 Responsável</div>
            <div class="descricao-box"><strong>Nome:</strong> ${escapeHTML(a.responsavelNome)}
            ${a.responsavelCPF ? ` • <strong>CPF:</strong> ${escapeHTML(a.responsavelCPF)}` : ''}
            ${a.responsavelTelefone ? ` • <strong>Telefone:</strong> ${escapeHTML(a.responsavelTelefone)}` : ''}</div>` : ''}
        ${a.observacoes ? `<div class="section-title">💬 Observações</div>
            <div class="descricao-box">${escapeHTML(a.observacoes).replace(/\n/g, '<br>')}</div>` : ''}
        <div class="assinaturas">
            <div class="assinatura">
                <div class="assinatura-container">
                    ${a.assinaturaBase64 ? `<img class="assinatura-img" src="${a.assinaturaBase64}" alt="Assinatura">` : ''}
                </div>
                <div class="assinatura-linha">Assinatura do Responsável</div>
            </div>
            <div class="assinatura">
                <div class="assinatura-container">
                    <img class="carimbo-overlay" src="${carimbo}" alt="Carimbo" onerror="this.style.display='none'">
                </div>
                <div class="assinatura-linha">Secretaria</div>
            </div>
        </div>
        ${qrCodeUrl ? `<div class="qr-code"><img src="${qrCodeUrl}" alt="QR Code"><p>Identificação do Aluno</p></div>` : ''}
        <div class="footer"><p>Documento gerado em <strong>${dataGeracao}</strong> — EducaPleno — Secretaria</p></div>
    </body>
    </html>`;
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

    verJustificativa = travar('verJustificativa', verJustificativa, { chave: (id) => `ver-${id}` });
    imprimirJustificativa = travar('imprimirJustificativa', imprimirJustificativa, { esperaMinima: 3000, chave: (id) => `imprimir-${id}` });
})();