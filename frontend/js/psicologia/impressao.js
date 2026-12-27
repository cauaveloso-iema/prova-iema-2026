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

// frontend/js/psicologia/impressao.js
// Funções globais extraídas de psicologia.js (continuam acessíveis pelo onclick do HTML).

// ============================================
// IMPRESSÃO
// ============================================
async function imprimirAtendimento(atendimentoId) {
    if (!atendimentoId) return;
    try {
        const response = await fetch(`/api/psicologia/atendimento/${atendimentoId}`, { headers: { 'Authorization': `Bearer ${token}` } });
        const data = await response.json();
        if (!data.success || !data.atendimento) { mostrarToastConcluido('Erro', 'error'); return; }
        const a = data.atendimento;
        let qr = '';
        try { const qrR = await fetch(`/api/aluno/qrcode/${a.alunoId}`, { headers: { 'Authorization': `Bearer ${token}` } }); if (qrR.ok) { const qrD = await qrR.json(); if (qrD.success && qrD.qrCode) qr = qrD.qrCode; } } catch (e) {}
        const html = gerarHTMLImpressaoPsicologia(a, qr);
        if (window.AppInventor) { window.baixarPdfApp(html, 'atendimento_psicologia_' + Date.now() + '.pdf'); return; }
        const win = window.open('', '_blank');
        win.document.write(html);
        win.document.close();
        win.onload = () => setTimeout(() => win.print(), 500);
    } catch (e) { mostrarToastConcluido('Erro ao imprimir', 'error'); }
}

function gerarHTMLImpressaoPsicologia(a, qrCodeUrl) {
    const logo = '/uploads/logo-iema.png';
    const carimbo = '/icons/assinatura_psicologia.ico';
    const dataGeracao = new Date().toLocaleString('pt-BR');
    const entrada = new Date(a.entrada.dataHora);
    const dataExt = entrada.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' });
    const horaExt = entrada.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
    const badgeStatus = a.status === 'finalizado' ? '<span class="badge-finalizado">✅ FINALIZADO</span>' : '<span class="badge-andamento">⏳ EM ANDAMENTO</span>';
    const temAssinaturaDigital = a.entrada?.temAssinatura && a.entrada?.assinaturaBase64;
    const assinaturaHTML = temAssinaturaDigital ? `<img class="assinatura-img" src="${a.entrada.assinaturaBase64}" alt="Assinatura">` : '';
    let detalhesHTML = '';
    if (a.detalhes && Object.keys(a.detalhes).length > 0) {
        const mapa = { tipoEscuta: 'Tipo de Escuta', duracaoEscuta: 'Duração (min)', tipoCrise: 'Tipo de Crise', acoesTomadas: 'Ações Tomadas', encaminhamentoEmergencial: 'Encaminhamento', nomeAtividade: 'Atividade', participantesAtividade: 'Participantes', localAtividade: 'Local', duracaoAtividade: 'Duração (min)', temaAcao: 'Tema', publicoAlvo: 'Público', localAcao: 'Local', temaSocioemocional: 'Tema Socio.', tipoAtividadeCultural: 'Tipo Cultural', parceria: 'Parcerias', tipoTarefaOutros: 'Especificação', providenciasTomadas: 'Providências', proximosPassos: 'Próximos Passos', contextoFamiliar: 'Contexto Familiar', historicoAnterior: 'Histórico Anterior' };
        const linhas = [];
        Object.entries(a.detalhes).forEach(([key, value]) => { if (!value || (Array.isArray(value) && value.length === 0)) return; const label = mapa[key] || key; let valor = value; if (Array.isArray(value)) valor = value.join(', '); if (typeof value === 'boolean') valor = value ? 'Sim' : 'Não'; if (typeof value === 'string' && value.match(/^\d{4}-\d{2}-\d{2}/)) { try { valor = new Date(value).toLocaleDateString('pt-BR'); } catch(e){} } linhas.push(`<span class="det-item"><strong>${escapeHTML(label)}:</strong> ${escapeHTML(String(valor))}</span>`); });
        if (linhas.length > 0) detalhesHTML = `<div class="section-title">📋 Detalhes</div><div class="detalhes-compactos">${linhas.join('')}</div>`;
    }
    let saidaHTML = '';
    if (a.saida) { saidaHTML = `<div class="section-title">✅ Resultado Final</div><div class="linha-compacta"><span><strong>Resultado:</strong> ${escapeHTML(a.saida.resultadoTexto || a.saida.resultado || '-')}</span><span><strong>Data:</strong> ${a.saida.dataHoraFormatada || (a.saida.dataHora ? new Date(a.saida.dataHora).toLocaleString('pt-BR') : '-')}</span></div>${a.saida.observacoesFinais ? `<div class="obs-compacta"><strong>Obs:</strong> ${escapeHTML(a.saida.observacoesFinais)}</div>` : ''}`; }
    let remarcacoesHTML = '';
    if (a.remarcacoes && a.remarcacoes.length > 0) { remarcacoesHTML = `<div class="section-title">📅 Remarcações</div><table class="tabela-remarcacoes"><thead><tr><th style="width: 5%;">#</th><th style="width: 15%;">Data</th><th style="width: 10%;">Hora</th><th style="width: 15%;">Status</th><th>Motivo</th></tr></thead><tbody>${a.remarcacoes.slice(0, 5).map((r, i) => `<tr><td><strong>${i + 1}</strong></td><td>${formatarDataBR(r.dataRemarcacao)}</td><td>${r.horarioRemarcacao || '-'}</td><td><span class="status-remarcacao status-${r.status}">${r.status === 'pendente' ? '⏳' : r.status === 'realizado' ? '✅' : '❌'}</span></td><td>${escapeHTML((r.motivoRemarcacao || '-').substring(0, 60))}</td></tr>`).join('')}</tbody></table>`; }
    return `<!DOCTYPE html><html lang="pt-BR"><head><meta charset="UTF-8"><title>Atendimento Psicologia - ${escapeHTML(a.alunoNome)}</title><style>
        @page { size: A4 portrait; margin: 8mm; } * { box-sizing: border-box; margin: 0; padding: 0; } body { font-family: 'Times New Roman', Times, serif; font-size: 9.5pt; line-height: 1.25; color: #000; }
        .header { text-align: center; border-bottom: 1.5px double #000; padding-bottom: 4px; margin-bottom: 6px; } .header img { max-width: 100%; max-height: 14mm; object-fit: contain; display: block; margin: 0 auto 2px; } .header h1 { font-size: 10pt; text-transform: uppercase; font-weight: bold; margin: 2px 0 0; } .header p { font-size: 8pt; margin: 1px 0 0; }
        .titulo { text-align: center; font-size: 11pt; font-weight: bold; background: #ccfbf1; padding: 4px 8px; border: 1.5px solid #000; margin: 6px 0 3px; text-transform: uppercase; letter-spacing: 0.5px; } .status-badge { text-align: center; margin: 0 0 5px; } .badge-finalizado { background: #d1fae5; color: #065f46; padding: 2px 10px; border-radius: 12px; font-size: 8pt; font-weight: bold; border: 1px solid #10b981; display: inline-block; } .badge-andamento { background: #fef3c7; color: #92400e; padding: 2px 10px; border-radius: 12px; font-size: 8pt; font-weight: bold; border: 1px solid #f59e0b; display: inline-block; }
        .aluno-box { display: flex; align-items: center; gap: 8px; padding: 5px 8px; background: #f0fdfa; border: 1px solid #99f6e4; border-radius: 5px; margin-bottom: 6px; } .aluno-foto { width: 38px; height: 38px; border-radius: 50%; object-fit: cover; border: 1.5px solid #14b8a6; flex-shrink: 0; } .aluno-info { flex: 1; } .aluno-nome { font-size: 10pt; font-weight: bold; color: #115e59; margin-bottom: 1px; } .aluno-detalhes { font-size: 8pt; color: #374151; }
        .section-title { font-size: 9pt; font-weight: bold; background: #e8e8e8; padding: 2px 6px; border-left: 3px solid #14b8a6; margin: 5px 0 3px; }
        .info-grid { display: grid; grid-template-columns: 1fr 1fr 1fr; gap: 3px 12px; margin: 3px 0 5px; font-size: 8.5pt; } .info-item { display: flex; gap: 4px; } .info-label { font-weight: bold; white-space: nowrap; } .info-value { flex: 1; }
        .descricao-box { background: #f9fafb; border: 1px solid #e5e7eb; border-radius: 4px; padding: 5px 8px; font-size: 8.5pt; line-height: 1.3; min-height: 30px; max-height: 80px; overflow: hidden; word-wrap: break-word; }
        .detalhes-compactos { background: #f9fafb; border: 1px solid #e5e7eb; border-radius: 4px; padding: 4px 6px; font-size: 8pt; line-height: 1.35; } .det-item { display: inline-block; margin-right: 10px; margin-bottom: 2px; }
        .linha-compacta { display: flex; justify-content: space-between; gap: 10px; padding: 3px 6px; background: #f9fafb; border-radius: 4px; font-size: 8.5pt; margin-bottom: 3px; } .obs-compacta { padding: 3px 6px; background: #f9fafb; border-radius: 4px; font-size: 8pt; font-style: italic; }
        .tabela-remarcacoes { width: 100%; border-collapse: collapse; font-size: 7.5pt; margin-top: 2px; } .tabela-remarcacoes th { background: #14b8a6; color: white; padding: 2px 4px; text-align: left; border: 1px solid #0d9488; font-size: 7.5pt; } .tabela-remarcacoes td { padding: 2px 4px; border: 1px solid #ddd; } .tabela-remarcacoes tr:nth-child(even) { background: #f9fafb; } .status-remarcacao { padding: 1px 5px; border-radius: 8px; font-size: 7pt; font-weight: bold; } .status-pendente { background: #fef3c7; color: #92400e; } .status-realizado { background: #d1fae5; color: #065f46; } .status-cancelado { background: #fee2e2; color: #991b1b; }
        .assinaturas { display: flex; justify-content: space-around; margin-top: 25px; gap: 20px; } .assinatura { flex: 0 0 42%; text-align: center; } .assinatura-container-relatorio { position: relative; min-height: 18mm; display: flex; align-items: flex-end; justify-content: center; padding-bottom: 0; } .assinatura-container-relatorio::after { content: ''; position: absolute; bottom: 0; left: 0; right: 0; border-bottom: 1px solid #000; } .assinatura-img { max-height: 14mm; max-width: 100%; object-fit: contain; position: relative; z-index: 2; margin-bottom: 1mm; } .carimbo-overlay { position: absolute; bottom: 1mm; left: 50%; transform: translateX(-50%); max-height: 15mm; max-width: 45mm; object-fit: contain; opacity: 0.95; pointer-events: none; z-index: 1; } .assinatura-linha { padding-top: 3px; font-size: 8pt; margin-top: 2px; }
        .qr-code { text-align: center; margin-top: 10px; } .qr-code img { width: 22mm; height: 22mm; border: 1.5px solid #000; padding: 2px; display: block; margin: 0 auto; } .qr-code p { font-size: 7.5pt; margin: 2px 0 0 0; color: #444; font-weight: bold; }
        .footer { text-align: center; margin-top: 8px; padding-top: 3px; border-top: 1px solid #ccc; font-size: 6.5pt; color: #666; } .footer p { margin: 1px 0; }
        .btn-print { display: block; margin: 10px auto; padding: 8px 20px; background: #14b8a6; color: white; border: none; border-radius: 6px; font-weight: bold; cursor: pointer; font-size: 12px; font-family: Arial, sans-serif; } .btn-print:hover { background: #0d9488; }
        @media print { .no-print { display: none !important; } body { padding: 0; } }
    </style></head><body>
        <button class="btn-print no-print" onclick="window.print()">🖨️ Imprimir</button>
        <div class="header"><img src="${logo}" alt="IEMA" onerror="this.style.display='none'"><h1>IEMA Pleno: São Luís - Centro</h1><p>Sistema de Atendimentos — Psicologia</p></div>
        <div class="titulo">🧠 Atendimento Psicologia</div><div class="status-badge">${badgeStatus}</div>
        <div class="aluno-box"><img class="aluno-foto" src="${gerarAvatarSVG(a.alunoNome)}" alt="${escapeHTML(a.alunoNome)}"><div class="aluno-info"><div class="aluno-nome">${escapeHTML(a.alunoNome)}</div><div class="aluno-detalhes"><strong>Matrícula:</strong> ${escapeHTML(a.alunoMatricula || 'Não informada')} • <strong>Turma:</strong> ${escapeHTML(a.alunoTurma || '-')} ${a.alunoCurso ? ` • <strong>Curso:</strong> ${escapeHTML(a.alunoCurso)}` : ''}</div></div></div>
        <div class="section-title">📌 Dados do Atendimento</div><div class="info-grid"><div class="info-item"><span class="info-label">Tipo:</span><span class="info-value"><strong>${escapeHTML(a.tipoTarefaLabel || '-')}</strong></span></div><div class="info-item"><span class="info-label">Data:</span><span class="info-value">${dataExt}</span></div><div class="info-item"><span class="info-label">Hora:</span><span class="info-value">${horaExt}</span></div><div class="info-item"><span class="info-label">Gravidade:</span><span class="info-value"><strong>${escapeHTML((a.entrada?.gravidade || 'media').toUpperCase())}</strong></span></div><div class="info-item"><span class="info-label">Prioridade:</span><span class="info-value"><strong>${escapeHTML((a.prioridade || 'normal').toUpperCase())}</strong></span></div><div class="info-item"><span class="info-label">Registrado por:</span><span class="info-value">${escapeHTML(a.entrada?.registradoPorNome || '-')}</span></div></div>
        <div class="section-title">📝 Descrição do Ocorrido</div><div class="descricao-box">${escapeHTML(a.entrada?.descricao || '-').replace(/\n/g, '<br>')}</div>
        ${a.entrada?.observacoes ? `<div class="section-title">💬 Observações</div><div class="descricao-box" style="min-height: 20px; max-height: 40px;">${escapeHTML(a.entrada.observacoes).replace(/\n/g, '<br>')}</div>` : ''}
        ${detalhesHTML} ${saidaHTML} ${remarcacoesHTML}
        ${(a.entrada?.participantes || []).length ? `<div class="section-title">👥 Participantes</div>${a.entrada.participantes.map(p => `<div style="display:inline-block;width:45%;margin:6px 2%;text-align:center;page-break-inside:avoid"><div style="height:40px">${p.assinaturaBase64 ? `<img src="${escapeHTML(p.assinaturaBase64)}" alt="Assinatura" style="max-height:40px;max-width:100%">` : ''}</div><div style="border-top:1px solid #000;font-size:10px">${escapeHTML(p.usuarioNome)} (${escapeHTML(p.tipoLabel)})</div></div>`).join('')}` : ''}
        ${a.entrada?.assinaturaAlunoBase64 ? `<div style="width:45%;margin:8px auto 0;text-align:center"><img src="${escapeHTML(a.entrada.assinaturaAlunoBase64)}" alt="Assinatura do aluno" style="max-height:40px;max-width:100%"><div style="border-top:1px solid #000;font-size:10px">Assinatura do Aluno: ${escapeHTML(a.alunoNome)}</div></div>` : ''}
        <div class="assinaturas"><div class="assinatura"><div class="assinatura-container-relatorio">${assinaturaHTML}</div><div class="assinatura-linha">Assinatura do Responsável</div></div><div class="assinatura"><div class="assinatura-container-relatorio"><img class="carimbo-overlay" src="${carimbo}" alt="Carimbo" onerror="this.style.display='none'"></div><div class="assinatura-linha">Psicologia</div></div></div>
        ${qrCodeUrl ? `<div class="qr-code"><img src="${qrCodeUrl}" alt="QR Code"><p>Identificação do Aluno</p></div>` : ''}
        <div class="footer"><p>Documento gerado em <strong>${dataGeracao}</strong> — EducaPleno — Psicologia</p></div>
    </body></html>`;
}