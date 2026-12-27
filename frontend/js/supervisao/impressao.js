// PDF dentro do aplicativo: gera o arquivo e baixa (mesmo caminho do backup)
window.baixarPdfApp = function (html, nome) {
    const deitado = /@page\s*\{[^}]*landscape/i.test(html);
    const largura = deitado ? 1123 : 794;
    const aviso = document.createElement('div');
    aviso.style.cssText = 'position:fixed;left:16px;right:16px;bottom:24px;z-index:2147483647;background:#0f1535;color:#fff;padding:14px;border-radius:10px;text-align:center';
    aviso.textContent = 'Preparando o download...';
    const quadro = document.createElement('iframe');
    quadro.style.cssText = 'position:fixed;left:-10000px;top:0;width:' + largura + 'px;height:1123px;border:0';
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
            html2canvas: { scale: 1.5, useCORS: true, windowWidth: largura },
            jsPDF: { unit: 'mm', format: 'a4', orientation: deitado ? 'landscape' : 'portrait' },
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

// frontend/js/supervisao/impressao.js (extraído de supervisao.js)

// ============================================================================
// IMPRESSÃO DE ATENDIMENTO
// ============================================================================
async function imprimirAtendimento(atendimentoId) {
    if (!atendimentoId) return;
    try {
        const response = await fetch(`/api/supervisao/atendimento/${atendimentoId}`, {
            headers: { 'Authorization': `Bearer ${token}` }
        });
        const data = await response.json();
        if (!data.success || !data.atendimento) { notificar('Erro ao carregar atendimento', 'error'); return; }

        const a = data.atendimento;
        let qr = '';
        try {
            const qrR = await fetch(`/api/aluno/qrcode/${a.alunoId}`, {
                headers: { 'Authorization': `Bearer ${token}` }
            });
            if (qrR.ok) {
                const qrD = await qrR.json();
                if (qrD.success && qrD.qrCode) qr = qrD.qrCode;
            }
        } catch (e) {}

        const html = gerarHTMLImpressaoSupervisao(a, qr);
        if (window.AppInventor) { window.baixarPdfApp(html, 'atendimento_supervisao_' + Date.now() + '.pdf'); return; }
        const win = window.open('', '_blank');
        win.document.write(html);
        win.document.close();
        win.onload = () => setTimeout(() => win.print(), 500);
    } catch (e) {
        notificar('Erro ao imprimir', 'error');
    }
}

function gerarHTMLImpressaoSupervisao(a, qrCodeUrl) {
    const logo = '/uploads/logo-iema.png';
    const carimbo = '/icons/assinatura_supervisao.ico';
    const dataGeracao = new Date().toLocaleString('pt-BR');
    const entrada = new Date(a.entrada.dataHora);
    const dataExt = entrada.toLocaleDateString('pt-BR');
    const horaExt = entrada.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });

    const badgeStatus = a.status === 'finalizado'
        ? '<span class="badge-finalizado">✅ FINALIZADO</span>'
        : '<span class="badge-andamento">⏳ EM ANDAMENTO</span>';

    const assinaturaRespHTML = (a.entrada?.temAssinatura && a.entrada?.assinaturaBase64)
        ? `<img class="assinatura-img" src="${a.entrada.assinaturaBase64}" alt="Assinatura Responsável">`
        : '';

    const participantes = a.entrada?.participantes || [];
    const participantesComAssinatura = participantes.filter(p => p.precisaAssinatura && p.assinaturaBase64);

    const assinaturaAlunoHTML = a.entrada?.assinaturaAlunoBase64
        ? `<div class="assinatura"><div class="assinatura-container-relatorio"><img class="assinatura-img" src="${a.entrada.assinaturaAlunoBase64}" alt="Assinatura do aluno"></div><div class="assinatura-linha">${escapeHTML(a.alunoNome)}<br><small>Aluno</small></div></div>`
        : '';

    const assinaturasParticipantesHTML = assinaturaAlunoHTML + participantesComAssinatura.map(p => `
        <div class="assinatura">
            <div class="assinatura-container-relatorio">
                <img class="assinatura-img" src="${p.assinaturaBase64}" alt="Assinatura ${escapeHTML(p.usuarioNome)}">
            </div>
            <div class="assinatura-linha">
                ${escapeHTML(p.usuarioNome)}<br>
                <small>${escapeHTML(p.tipoLabel)}</small>
            </div>
        </div>`).join('');

    let detalhesHTML = '';
    if (a.detalhes && Object.keys(a.detalhes).length > 0) {
        const mapa = {
            testemunhas: 'Testemunhas', descricaoOcorrido: 'Descrição', nomeResponsavel: 'Responsável',
            parentescoResponsavel: 'Parentesco', telefoneResponsavel: 'Telefone', compareceu: 'Compareceu',
            nomeProfessor: 'Professor', disciplina: 'Disciplina', dataInicioSuspensao: 'Início',
            dataFimSuspensao: 'Fim', diasSuspensao: 'Dias', encaminhadoPara: 'Encaminhado',
            motivoEncaminhamento: 'Motivo', agendadoPara: 'Agendado', tipoTarefaOutros: 'Especificação',
            providenciasTomadas: 'Providências', proximosPassos: 'Próximos Passos'
        };
        const linhas = [];
        Object.entries(a.detalhes).forEach(([k, v]) => {
            if (!v || (Array.isArray(v) && v.length === 0)) return;
            const label = mapa[k] || k;
            let val = v;
            if (Array.isArray(v)) val = v.join(', ');
            if (typeof v === 'boolean') val = v ? 'Sim' : 'Não';
            if (typeof v === 'string' && v.match(/^\d{4}-\d{2}-\d{2}/)) {
                try { val = new Date(v).toLocaleDateString('pt-BR'); } catch(e){}
            }
            linhas.push(`<span class="det-item"><strong>${escapeHTML(label)}:</strong> ${escapeHTML(String(val))}</span>`);
        });
        if (linhas.length > 0) detalhesHTML = `<div class="section-title">📋 Detalhes</div><div class="detalhes-compactos">${linhas.join('')}</div>`;
    }

    let participantesHTML = '';
    if (participantes.length > 0) {
        participantesHTML = `
            <div class="section-title">👥 Participantes do Atendimento</div>
            <div class="detalhes-compactos">
                ${participantes.map(p => {
                    const det = [];
                    if (p.turma) det.push(`Turma: ${escapeHTML(p.turma)}`);
                    if (p.eixo) det.push(`Eixo: ${escapeHTML(p.eixo)}`);
                    return `<span class="det-item"><strong>${escapeHTML(p.usuarioNome)}</strong> (${escapeHTML(p.tipoLabel)})${det.length > 0 ? ' — ' + det.join(', ') : ''}</span>`;
                }).join('')}
            </div>`;
    }

    let saidaHTML = '';
    if (a.saida) {
        saidaHTML = `<div class="section-title">✅ Resultado Final</div>
            <div class="linha-compacta"><span><strong>Resultado:</strong> ${escapeHTML(a.saida.resultadoTexto || a.saida.resultado || '-')}</span>
            <span><strong>Data:</strong> ${a.saida.dataHoraFormatada || '-'}</span></div>`;
    }

    const temResp = !!assinaturaRespHTML;
    const temParticipantes = participantesComAssinatura.length > 0 || !!assinaturaAlunoHTML;

    let assinaturasHTML = '';
    if (temResp && temParticipantes) {
        assinaturasHTML = `
            <div class="assinaturas">
                <div class="assinatura"><div class="assinatura-container-relatorio">${assinaturaRespHTML}</div><div class="assinatura-linha">Assinatura do Responsável</div></div>
                ${assinaturasParticipantesHTML}
                <div class="assinatura"><div class="assinatura-container-relatorio"><img class="carimbo-overlay" src="${carimbo}" onerror="this.style.display='none'"></div><div class="assinatura-linha">Supervisão</div></div>
            </div>`;
    } else if (temParticipantes && !temResp) {
        assinaturasHTML = `
            <div class="assinaturas">
                ${assinaturasParticipantesHTML}
                <div class="assinatura"><div class="assinatura-container-relatorio"><img class="carimbo-overlay" src="${carimbo}" onerror="this.style.display='none'"></div><div class="assinatura-linha">Supervisão</div></div>
            </div>`;
    } else if (temResp && !temParticipantes) {
        assinaturasHTML = `
            <div class="assinaturas">
                <div class="assinatura"><div class="assinatura-container-relatorio">${assinaturaRespHTML}</div><div class="assinatura-linha">Assinatura do Responsável</div></div>
                <div class="assinatura"><div class="assinatura-container-relatorio"><img class="carimbo-overlay" src="${carimbo}" onerror="this.style.display='none'"></div><div class="assinatura-linha">Supervisão</div></div>
            </div>`;
    } else {
        assinaturasHTML = `
            <div class="assinaturas">
                <div class="assinatura"><div class="assinatura-container-relatorio"><img class="carimbo-overlay" src="${carimbo}" onerror="this.style.display='none'"></div><div class="assinatura-linha">Supervisão</div></div>
            </div>`;
    }

    return `<!DOCTYPE html><html lang="pt-BR"><head><meta charset="UTF-8"><title>Atendimento - ${escapeHTML(a.alunoNome)}</title>
    <style>
        @page { size: A4 portrait; margin: 8mm; }
        * { box-sizing: border-box; margin: 0; padding: 0; }
        body { font-family: 'Times New Roman', Times, serif; font-size: 9.5pt; line-height: 1.25; color: #000; }
        .header { text-align: center; border-bottom: 1.5px double #000; padding-bottom: 4px; margin-bottom: 6px; }
        .header img { max-width: 100%; max-height: 14mm; object-fit: contain; display: block; margin: 0 auto 2px; }
        .header h1 { font-size: 10pt; text-transform: uppercase; font-weight: bold; }
        .header p { font-size: 8pt; }
        .titulo { text-align: center; font-size: 11pt; font-weight: bold; background: #e0f2fe; padding: 4px 8px; border: 1.5px solid #000; margin: 6px 0 3px; text-transform: uppercase; }
        .status-badge { text-align: center; margin: 0 0 5px; }
        .badge-finalizado { background: #d1fae5; color: #065f46; padding: 2px 10px; border-radius: 12px; font-size: 8pt; font-weight: bold; border: 1px solid #10b981; display: inline-block; }
        .badge-andamento { background: #fef3c7; color: #92400e; padding: 2px 10px; border-radius: 12px; font-size: 8pt; font-weight: bold; border: 1px solid #f59e0b; display: inline-block; }
        .aluno-box { display: flex; align-items: center; gap: 8px; padding: 5px 8px; background: #f0f9ff; border: 1px solid #bae6fd; border-radius: 5px; margin-bottom: 6px; }
        .aluno-foto { width: 38px; height: 38px; border-radius: 50%; object-fit: cover; border: 1.5px solid #0ea5e9; flex-shrink: 0; }
        .aluno-info { flex: 1; }
        .aluno-nome { font-size: 10pt; font-weight: bold; color: #075985; }
        .aluno-detalhes { font-size: 8pt; color: #374151; }
        .section-title { font-size: 9pt; font-weight: bold; background: #e8e8e8; padding: 2px 6px; border-left: 3px solid #0ea5e9; margin: 5px 0 3px; }
        .info-grid { display: grid; grid-template-columns: 1fr 1fr 1fr; gap: 3px 12px; margin: 3px 0 5px; font-size: 8.5pt; }
        .info-item { display: flex; gap: 4px; }
        .info-label { font-weight: bold; white-space: nowrap; }
        .info-value { flex: 1; }
        .descricao-box { background: #f9fafb; border: 1px solid #e5e7eb; border-radius: 4px; padding: 5px 8px; font-size: 8.5pt; min-height: 30px; overflow-wrap: anywhere; }
        .detalhes-compactos { background: #f9fafb; border: 1px solid #e5e7eb; border-radius: 4px; padding: 4px 6px; font-size: 8pt; line-height: 1.35; }
        .det-item { display: inline-block; margin-right: 10px; margin-bottom: 2px; }
        .linha-compacta { display: flex; justify-content: space-between; gap: 10px; padding: 3px 6px; background: #f9fafb; border-radius: 4px; font-size: 8.5pt; }
        .assinaturas { display: flex; flex-wrap: wrap; justify-content: center; gap: 15px; margin-top: 20px; }
        .assinatura { flex: 1 1 30%; min-width: 120px; max-width: 200px; text-align: center; }
        .assinatura-container-relatorio { position: relative; min-height: 15mm; display: flex; align-items: flex-end; justify-content: center; }
        .assinatura-container-relatorio::after { content: ''; position: absolute; bottom: 0; left: 0; right: 0; border-bottom: 1px solid #000; }
        .assinatura-img { max-height: 12mm; max-width: 100%; object-fit: contain; position: relative; z-index: 2; margin-bottom: 1mm; }
        .carimbo-overlay { position: absolute; bottom: 1mm; left: 50%; transform: translateX(-50%); max-height: 13mm; max-width: 45mm; object-fit: contain; opacity: 0.95; z-index: 1; }
        .assinatura-linha { padding-top: 3px; font-size: 8pt; }
        .qr-code { text-align: center; margin-top: 10px; }
        .qr-code img { width: 22mm; height: 22mm; border: 1.5px solid #000; padding: 2px; }
        .qr-code p { font-size: 7.5pt; margin: 2px 0 0 0; color: #444; font-weight: bold; }
        .footer { text-align: center; margin-top: 8px; padding-top: 3px; border-top: 1px solid #ccc; font-size: 6.5pt; color: #666; }
        .btn-print { display: block; margin: 10px auto; padding: 8px 20px; background: #0ea5e9; color: white; border: none; border-radius: 6px; font-weight: bold; cursor: pointer; }
        @media print { .no-print { display: none !important; } }
    </style></head><body>
        <button class="btn-print no-print" onclick="window.print()">🖨️ Imprimir</button>
        <div class="header"><img src="${logo}" alt="IEMA" onerror="this.style.display='none'"><h1>IEMA Pleno: São Luís - Centro</h1><p>Sistema de Atendimentos — Supervisão</p></div>
        <div class="titulo">🛡️ Atendimento Supervisão</div>
        <div class="status-badge">${badgeStatus}</div>
        <div class="aluno-box">
            <img class="aluno-foto" src="${gerarAvatarSVG(a.alunoNome)}" alt="">
            <div class="aluno-info">
                <div class="aluno-nome">${escapeHTML(a.alunoNome)}</div>
                <div class="aluno-detalhes"><strong>Matrícula:</strong> ${escapeHTML(a.alunoMatricula || '-')} • <strong>Turma:</strong> ${escapeHTML(a.alunoTurma || '-')}</div>
            </div>
        </div>
        <div class="section-title">📌 Dados</div>
        <div class="info-grid">
            <div class="info-item"><span class="info-label">Tipo:</span><span class="info-value"><strong>${escapeHTML(a.tipoTarefaLabel || '-')}</strong></span></div>
            <div class="info-item"><span class="info-label">Data:</span><span class="info-value">${dataExt}</span></div>
            <div class="info-item"><span class="info-label">Hora:</span><span class="info-value">${horaExt}</span></div>
            <div class="info-item"><span class="info-label">Gravidade:</span><span class="info-value">${escapeHTML((a.entrada?.gravidade || 'media').toUpperCase())}</span></div>
            <div class="info-item"><span class="info-label">Prioridade:</span><span class="info-value">${escapeHTML((a.prioridade || 'normal').toUpperCase())}</span></div>
            <div class="info-item"><span class="info-label">Registrado por:</span><span class="info-value">${escapeHTML(a.entrada?.registradoPorNome || '-')}</span></div>
        </div>
        <div class="section-title">📝 Descrição</div>
        <div class="descricao-box">${escapeHTML(a.entrada?.descricao || '-').replace(/\n/g, '<br>')}</div>
        ${a.entrada?.observacoes ? `<div class="section-title">💬 Observações</div><div class="descricao-box" style="min-height: 20px;">${escapeHTML(a.entrada.observacoes).replace(/\n/g, '<br>')}</div>` : ''}
        ${detalhesHTML}
        ${participantesHTML}
        ${saidaHTML}
        ${assinaturasHTML}
        ${qrCodeUrl ? `<div class="qr-code"><img src="${qrCodeUrl}" alt="QR"><p>Identificação do Aluno</p></div>` : ''}
        <div class="footer"><p>Gerado em <strong>${dataGeracao}</strong> — EducaPleno — Supervisão</p></div>
    </body></html>`;
}

window.imprimirAtendimento = imprimirAtendimento;