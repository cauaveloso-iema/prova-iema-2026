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

// frontend/js/enfermaria/impressao.js (extraído de enfermaria.js)

// ============================================
// 📄 IMPRIMIR LISTA DE ATENDIMENTOS ATIVOS
// ============================================
async function imprimirAtendimentosAtivos() {
    try {
        const response = await fetch('/api/enfermaria/atendimentos-ativos', {
            headers: { 'Authorization': `Bearer ${token}` }
        });
        const data = await response.json();
        
        if (!data.success || !data.atendimentos || data.atendimentos.length === 0) {
            if(typeof window.mostrarToast === 'function') window.mostrarToast('Não há atendimentos ativos para imprimir', 'warning');
            return;
        }
        
        const html = gerarHTMLAtendimentosAtivos(data.atendimentos);
        if (window.AppInventor) { window.baixarPdfApp(html, 'atendimentos_ativos_' + Date.now() + '.pdf'); return; }
        const win = window.open('', '_blank');
        win.document.write(html);
        win.document.close();
        win.onload = () => setTimeout(() => win.print(), 500);
    } catch (error) {
        console.error('Erro ao imprimir atendimentos ativos:', error);
        if(typeof window.mostrarToast === 'function') window.mostrarToast('Erro ao gerar PDF', 'error');
    }
}

function gerarHTMLAtendimentosAtivos(atendimentos) {
    const logoIema = '/uploads/logo-iema.png';
    const carimboEnfermaria = '/icons/assinatura_enfermaria.ico';
    const carimboGestao = '/icons/assinatura_gestao.ico';
    const dataGeracao = new Date().toLocaleString('pt-BR');
    
    const tempoMedio = atendimentos.length > 0
        ? Math.round(atendimentos.reduce((acc, a) => acc + (a.tempoAtendimento || 0), 0) / atendimentos.length)
        : 0;
    
    return `<!DOCTYPE html>
    <html lang="pt-BR">
    <head>
        <meta charset="UTF-8">
        <title>Atendimentos em Andamento</title>
        <style>
            @page { size: A4 portrait; margin: 8mm; }
            * { box-sizing: border-box; margin: 0; padding: 0; }
            body { font-family: 'Times New Roman', Times, serif; font-size: 9.5pt; line-height: 1.25; color: #000; }
            
            .header { text-align: center; border-bottom: 1.5px double #000; padding-bottom: 4px; margin-bottom: 6px; }
            .header img { max-width: 100%; max-height: 14mm; object-fit: contain; display: block; margin: 0 auto 2px; }
            .header h1 { font-size: 10pt; text-transform: uppercase; font-weight: bold; margin: 2px 0 0; }
            .header p { font-size: 8pt; margin: 1px 0 0; }
            
            .titulo {
                text-align: center; font-size: 11pt; font-weight: bold;
                background: #fef3c7; padding: 4px 8px; border: 1.5px solid #000;
                margin: 6px 0 3px; text-transform: uppercase; letter-spacing: 0.5px;
            }
            .subtitulo { text-align: center; font-size: 9pt; margin: 0 0 6px; font-style: italic; }
            
            .stats {
                display: flex; gap: 8px; margin: 6px 0 8px; padding: 6px 8px;
                background: #fffbeb; border-radius: 5px; border: 1px solid #fcd34d;
            }
            .stat { text-align: center; flex: 1; border-right: 1px solid #fcd34d; }
            .stat:last-child { border-right: none; }
            .stat-value { font-size: 13pt; font-weight: bold; color: #d97706; line-height: 1; }
            .stat-label { font-size: 7.5pt; color: #666; margin-top: 2px; }
            
            .alerta {
                background: #fef3c7; border-left: 3px solid #f59e0b;
                padding: 4px 8px; margin-bottom: 6px; border-radius: 4px;
                font-size: 8.5pt;
            }
            
            table { width: 100%; border-collapse: collapse; font-size: 8.5pt; margin-bottom: 6px; }
            th { background: #f59e0b; color: white; padding: 4px 5px; text-align: left; border: 1px solid #d97706; font-size: 8pt; }
            td { padding: 3px 5px; border: 1px solid #ddd; vertical-align: top; }
            tr:nth-child(even) { background: #fffbeb; }
            
            .tempo {
                display: inline-block; padding: 1px 6px; border-radius: 8px;
                font-size: 7.5pt; font-weight: bold;
                background: #fee2e2; color: #991b1b;
            }
            .tempo.ok { background: #d1fae5; color: #065f46; }
            .tempo.medio { background: #fef3c7; color: #92400e; }
            
            .assinaturas { display: flex; justify-content: space-around; margin-top: 25px; gap: 30px; }
            .assinatura { flex: 1; text-align: center; position: relative; max-width: 45%; }
            
            .assinatura-container {
                position: relative;
                min-height: 18mm;
                display: flex;
                align-items: flex-end;
                justify-content: center;
                padding-bottom: 0;
            }
            
            .assinatura-container::after {
                content: '';
                position: absolute;
                bottom: 0;
                left: 0;
                right: 0;
                border-bottom: 1px solid #000;
            }
            
            .carimbo-overlay {
                max-height: 15mm;
                max-width: 55mm;
                object-fit: contain;
                opacity: 0.95;
                position: relative;
                z-index: 1;
                margin-bottom: 1mm;
            }
            
            .assinatura-linha { padding-top: 3px; font-size: 8pt; margin-top: 2px; }
            
            .footer { text-align: center; margin-top: 8px; padding-top: 3px; border-top: 1px solid #ccc; font-size: 6.5pt; color: #666; }
            .footer p { margin: 1px 0; }
            
            .btn-print {
                display: block; margin: 10px auto; padding: 8px 20px;
                background: #059669; color: white; border: none; border-radius: 6px;
                font-weight: bold; cursor: pointer; font-size: 12px; font-family: Arial, sans-serif;
            }
            .btn-print:hover { background: #047857; }
            
            @media print { .no-print { display: none !important; } body { padding: 0; } }
        </style>
    </head>
    <body>
        <button class="btn-print no-print" onclick="window.print()">🖨️ Imprimir</button>
        
        <div class="header">
            <img src="${logoIema}" alt="IEMA" onerror="this.style.display='none'">
            <h1>IEMA Pleno: São Luís - Centro</h1>
            <p>Sistema de Atendimentos — Enfermaria</p>
        </div>
        
        <div class="titulo">⏳ Atendimentos em Andamento</div>
        <div class="subtitulo">Relatório de alunos que estão atualmente em atendimento</div>
        
        <div class="stats">
            <div class="stat">
                <div class="stat-value">${atendimentos.length}</div>
                <div class="stat-label">Alunos em Atendimento</div>
            </div>
            <div class="stat">
                <div class="stat-value">${tempoMedio}</div>
                <div class="stat-label">Tempo Médio (min)</div>
            </div>
            <div class="stat">
                <div class="stat-value">${new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}</div>
                <div class="stat-label">Horário do Relatório</div>
            </div>
        </div>
        
        <div class="alerta">
            <strong>⚠️ Atenção:</strong> Estes alunos estão aguardando finalização do atendimento.
            Total de <strong>${atendimentos.length}</strong> aluno(s) em atendimento no momento.
        </div>
        
        <table>
            <thead>
                <tr>
                    <th style="width:30px;text-align:center;">#</th>
                    <th>Aluno</th>
                    <th style="width:60px;">Turma</th>
                    <th>Queixa</th>
                    <th style="width:80px;text-align:center;">Tempo</th>
                    <th style="width:70px;text-align:center;">Entrada</th>
                </tr>
            </thead>
            <tbody>
                ${atendimentos.map((a, i) => {
                    const tempo = a.tempoAtendimento || 0;
                    let classeTempo = 'ok';
                    if (tempo >= 60) classeTempo = 'medio';
                    if (tempo >= 120) classeTempo = '';
                    
                    const horaEntrada = new Date(a.dataHoraEntrada).toLocaleTimeString('pt-BR', {
                        hour: '2-digit', minute: '2-digit'
                    });
                    
                    return `
                        <tr>
                            <td style="text-align:center;"><strong>${i + 1}</strong></td>
                            <td><strong>${escapeHTML(a.alunoNome || '')}</strong></td>
                            <td>${escapeHTML(a.alunoTurma || '-')}</td>
                            <td>${escapeHTML((a.queixa || '').substring(0, 120))}${(a.queixa || '').length > 120 ? '...' : ''}</td>
                            <td style="text-align:center;"><span class="tempo ${classeTempo}">${tempo} min</span></td>
                            <td style="text-align:center;">${horaEntrada}</td>
                        </tr>
                    `;
                }).join('')}
            </tbody>
        </table>
        
        <div class="assinaturas">
            <div class="assinatura">
                <div class="assinatura-container">
                    <img class="carimbo-overlay" src="${carimboEnfermaria}" alt="Enfermaria" onerror="this.style.display='none'">
                </div>
                <div class="assinatura-linha">Enfermaria</div>
            </div>
            <div class="assinatura">
                <div class="assinatura-container">
                    <img class="carimbo-overlay" src="${carimboGestao}" alt="Gestão" onerror="this.style.display='none'">
                </div>
                <div class="assinatura-linha">Coordenação / Gestão</div>
            </div>
        </div>
        
        <div class="footer">
            <p>Documento gerado em <strong>${dataGeracao}</strong> — EducaPleno — Enfermaria</p>
        </div>
    </body>
    </html>`;
}

// ============================================
// 📄 IMPRIMIR ATENDIMENTO INDIVIDUAL
// ============================================
async function imprimirAtendimentoIndividual(atendimentoId) {
    if (!atendimentoId) return;
    
    try {
        const response = await fetch(`/api/enfermaria/atendimento/${atendimentoId}`, {
            headers: { 'Authorization': `Bearer ${token}` }
        });
        const data = await response.json();
        
        if (!data.success || !data.atendimento) {
            if(typeof window.mostrarToast === 'function') window.mostrarToast('Erro ao carregar atendimento', 'error');
            return;
        }
        
        const a = data.atendimento;
        
        let qrCodeUrl = '';
        try {
            const qrR = await fetch(`/api/aluno/qrcode/${a.alunoId}`, {
                headers: { 'Authorization': `Bearer ${token}` }
            });
            if (qrR.ok) {
                const qrD = await qrR.json();
                if (qrD.success && qrD.qrCode) qrCodeUrl = qrD.qrCode;
            }
        } catch (e) {}
        
        const html = gerarHTMLAtendimentoIndividual(a, qrCodeUrl);
        
        if (window.AppInventor) { window.baixarPdfApp(html, 'atendimento_' + Date.now() + '.pdf'); return; }
        const win = window.open('', '_blank');
        win.document.write(html);
        win.document.close();
        win.onload = () => setTimeout(() => win.print(), 500);
        
    } catch (error) {
        console.error('Erro:', error);
        if(typeof window.mostrarToast === 'function') window.mostrarToast('Erro ao gerar PDF', 'error');
    }
}

function gerarHTMLAtendimentoIndividual(a, qrCodeUrl = '') {
    const logoIema = '/uploads/logo-iema.png';
    const carimboEnfermaria = '/icons/assinatura_enfermaria.ico';
    const carimboGestao = '/icons/assinatura_gestao.ico';
    const dataGeracao = new Date().toLocaleString('pt-BR');
    
    const entrada = new Date(a.entrada.dataHora);
    const dataEntradaExt = entrada.toLocaleDateString('pt-BR', {
        weekday: 'long', year: 'numeric', month: 'long', day: 'numeric'
    });
    const horaEntrada = entrada.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
    
    let saidaHTML = '';
    if (a.saida) {
        const saida = new Date(a.saida.dataHora);
        const dataSaidaExt = saida.toLocaleDateString('pt-BR');
        const horaSaida = saida.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
        
        saidaHTML = `
            <div class="section-title">✅ Finalização do Atendimento</div>
            <div class="info-grid">
                <div class="info-item">
                    <div class="info-label">Data da Saída:</div>
                    <div class="info-value">${dataSaidaExt} às ${horaSaida}</div>
                </div>
                <div class="info-item">
                    <div class="info-label">Desfecho:</div>
                    <div class="info-value"><strong>${escapeHTML(a.saida.desfechoTexto || '')}</strong></div>
                </div>
                ${a.saida.coordenadorPatioNome ? `
                    <div class="info-item">
                        <div class="info-label">Coordenador de Pátio:</div>
                        <div class="info-value">${escapeHTML(a.saida.coordenadorPatioNome)}</div>
                    </div>
                ` : ''}
                <div class="info-item">
                    <div class="info-label">Registrado por:</div>
                    <div class="info-value">${escapeHTML(a.saida.registradoPorNome || '-')}</div>
                </div>
            </div>
            ${a.saida.observacoes ? `
                <div class="section-title">💬 Observações Finais</div>
                <div class="observacoes-box">${escapeHTML(a.saida.observacoes).replace(/\n/g, '<br>')}</div>
            ` : ''}
        `;
    } else {
        saidaHTML = `
            <div class="section-title">⏳ Status</div>
            <div class="alerta-andamento">
                <strong>⚠️ Atendimento em andamento</strong><br>
                Este aluno ainda não teve o atendimento finalizado.
            </div>
        `;
    }
    
    let editadoHTML = '';
    if (a.entrada.editadoEm) {
        editadoHTML = `
            <div class="editado-info">
                <i class="fas fa-info-circle"></i>
                <strong>Editado em:</strong> ${new Date(a.entrada.editadoEm).toLocaleString('pt-BR')}
                por <strong>${escapeHTML(a.entrada.editadoPorNome || 'Enfermeiro')}</strong>
            </div>
        `;
    }
    
    const badgeStatus = a.status === 'finalizado' 
        ? '<span class="badge-finalizado">✅ FINALIZADO</span>' 
        : '<span class="badge-andamento">⏳ EM ATENDIMENTO</span>';
    
    return `<!DOCTYPE html>
    <html lang="pt-BR">
    <head>
        <meta charset="UTF-8">
        <title>Ficha de Atendimento - ${escapeHTML(a.alunoNome)}</title>
        <style>
            @page { size: A4 portrait; margin: 10mm; }
            * { box-sizing: border-box; margin: 0; padding: 0; }
            body { 
                font-family: 'Times New Roman', Times, serif; 
                font-size: 10pt; 
                line-height: 1.35; 
                color: #000;
            }
            
            .header { 
                text-align: center; 
                border-bottom: 2px double #000; 
                padding-bottom: 6px; 
                margin-bottom: 10px; 
            }
            .header img { 
                max-width: 100%; 
                max-height: 18mm; 
                object-fit: contain;
                display: block;
                margin: 0 auto 3px;
            }
            .header h1 { 
                font-size: 11pt; 
                text-transform: uppercase; 
                font-weight: bold;
                margin: 2px 0 0;
            }
            .header p {
                font-size: 8pt;
                margin: 1px 0 0;
            }
            
            .titulo { 
                text-align: center; 
                font-size: 12pt; 
                font-weight: bold; 
                background: #d1fae5; 
                padding: 6px; 
                border: 1.5px solid #000; 
                margin: 8px 0 4px;
                text-transform: uppercase;
                letter-spacing: 1px;
            }
            .status-badge {
                text-align: center;
                margin: 0 0 10px;
            }
            .badge-finalizado {
                background: #d1fae5; color: #065f46;
                padding: 3px 12px; border-radius: 12px;
                font-size: 9pt; font-weight: bold;
                border: 1px solid #10b981;
            }
            .badge-andamento {
                background: #fef3c7; color: #92400e;
                padding: 3px 12px; border-radius: 12px;
                font-size: 9pt; font-weight: bold;
                border: 1px solid #f59e0b;
            }
            
            .aluno-box {
                display: flex;
                align-items: center;
                gap: 10px;
                padding: 8px 10px;
                background: #f0fdf4;
                border: 1px solid #86efac;
                border-radius: 6px;
                margin-bottom: 10px;
            }
            .aluno-foto {
                width: 50px; height: 50px;
                border-radius: 50%;
                object-fit: cover;
                border: 2px solid #10b981;
                flex-shrink: 0;
            }
            .aluno-info { flex: 1; }
            .aluno-nome {
                font-size: 11pt; font-weight: bold;
                color: #065f46; margin-bottom: 2px;
            }
            .aluno-detalhes {
                font-size: 8.5pt; color: #374151;
                line-height: 1.3;
            }
            
            .section-title { 
                font-size: 9.5pt; 
                font-weight: bold; 
                background: #e8e8e8; 
                padding: 3px 8px; 
                border-left: 3px solid #059669; 
                margin: 8px 0 5px;
            }
            
            .info-grid {
                display: grid;
                grid-template-columns: 1fr 1fr;
                gap: 4px 20px;
                margin: 5px 0 8px;
            }
            .info-item { display: flex; gap: 6px; font-size: 9pt; }
            .info-label { font-weight: bold; min-width: 110px; }
            .info-value { flex: 1; }
            
            .queixa-box, .observacoes-box {
                background: #f9fafb;
                border: 1px solid #e5e7eb;
                border-radius: 5px;
                padding: 8px;
                font-size: 9.5pt;
                line-height: 1.4;
                min-height: 35px;
                max-height: 60px;
                overflow: hidden;
            }
            
            .alerta-andamento {
                background: #fef3c7;
                border-left: 3px solid #f59e0b;
                padding: 8px 10px;
                border-radius: 4px;
                font-size: 9pt;
            }
            
            .editado-info {
                background: #eff6ff;
                border-left: 3px solid #3b82f6;
                padding: 5px 10px;
                border-radius: 4px;
                font-size: 8pt;
                margin-top: 8px;
                color: #1e40af;
            }
            
            .assinaturas { 
                display: flex; 
                justify-content: space-around; 
                margin-top: 25px; 
                gap: 30px; 
                page-break-inside: avoid;
            }
            .assinatura { 
                flex: 1; 
                text-align: center;
                position: relative;
                max-width: 45%;
            }
            .assinatura-container {
                position: relative;
                border-bottom: 1px solid #000;
                min-height: 12mm;
                display: flex;
                align-items: flex-end;
                justify-content: center;
                padding-bottom: 2px;
            }
            .carimbo-overlay {
                max-height: 11mm;
                max-width: 55%;
                object-fit: contain;
                opacity: 0.9;
                position: relative;
                z-index: 1;
            }
            .assinatura-linha { 
                padding-top: 3px; 
                font-size: 9pt; 
            }
            
            .qr-code {
                text-align: center;
                margin-top: 8px;
                page-break-inside: avoid;
            }
            .qr-code img {
                width: 22mm;
                height: 22mm;
                border: 1.5px solid #000;
                padding: 2px;
                display: block;
                margin: 0 auto;
            }
            .qr-code p {
                font-size: 7.5pt;
                margin: 3px 0 0 0;
                color: #444;
                font-weight: bold;
            }
            
            .footer { 
                text-align: center; 
                margin-top: 10px; 
                padding-top: 6px; 
                border-top: 1px solid #ccc; 
                font-size: 7pt; 
                color: #666; 
            }
            .footer p { margin: 1px 0; }
            
            .btn-print { 
                display: block; 
                margin: 15px auto; 
                padding: 10px 24px; 
                background: #059669; 
                color: white; 
                border: none; 
                border-radius: 8px; 
                font-weight: bold; 
                cursor: pointer; 
                font-size: 13px;
                font-family: Arial, sans-serif;
            }
            .btn-print:hover { background: #047857; }
            @media print { .no-print { display: none !important; } body { padding: 0; } }
        </style>
    </head>
    <body>
        <button class="btn-print no-print" onclick="window.print()">🖨️ Imprimir</button>
        
        <div class="header">
            <img src="${logoIema}" alt="IEMA" onerror="this.style.display='none'">
            <h1>IEMA Pleno: São Luís - Centro</h1>
            <p>Sistema de Atendimentos — Enfermaria</p>
        </div>
        
        <div class="titulo">🏥 Ficha de Atendimento</div>
        <div class="status-badge">${badgeStatus}</div>
        
        <div class="aluno-box">
            <img class="aluno-foto" src="${a.alunoFoto || gerarAvatarSVG(a.alunoNome)}" 
                 alt="${escapeHTML(a.alunoNome)}"
                 onerror="this.onerror=null; this.src='${gerarAvatarSVG(a.alunoNome)}'">
            <div class="aluno-info">
                <div class="aluno-nome">${escapeHTML(a.alunoNome)}</div>
                <div class="aluno-detalhes">
                    <strong>Matrícula:</strong> ${escapeHTML(a.alunoMatricula || 'Não informada')}<br>
                    <strong>Turma:</strong> ${escapeHTML(a.alunoTurma || '-')} 
                    ${a.alunoCurso ? ` • <strong>Curso:</strong> ${escapeHTML(a.alunoCurso)}` : ''}
                </div>
            </div>
        </div>
        
        <div class="section-title">📌 Dados da Entrada</div>
        <div class="info-grid">
            <div class="info-item">
                <div class="info-label">Data:</div>
                <div class="info-value">${dataEntradaExt}</div>
            </div>
            <div class="info-item">
                <div class="info-label">Horário:</div>
                <div class="info-value">${horaEntrada}</div>
            </div>
            <div class="info-item">
                <div class="info-label">Registrado por:</div>
                <div class="info-value">${escapeHTML(a.entrada.registradoPorNome || '-')}</div>
            </div>
        </div>
        
        <div class="section-title">📝 Queixa / Motivo</div>
        <div class="queixa-box">${escapeHTML(a.entrada.queixa || '-').replace(/\n/g, '<br>')}</div>
        
        ${a.entrada.observacoes ? `
            <div class="section-title">💬 Observações</div>
            <div class="observacoes-box">${escapeHTML(a.entrada.observacoes).replace(/\n/g, '<br>')}</div>
        ` : ''}
        
        ${editadoHTML}
        ${saidaHTML}
        
        <div class="assinaturas">
            <div class="assinatura">
                <div class="assinatura-container">
                    <img class="carimbo-overlay" src="${carimboEnfermaria}" alt="Enfermaria" onerror="this.style.display='none'">
                </div>
                <div class="assinatura-linha">Enfermaria</div>
            </div>
            <div class="assinatura">
                <div class="assinatura-container">
                    <img class="carimbo-overlay" src="${carimboGestao}" alt="Gestão" onerror="this.style.display='none'">
                </div>
                <div class="assinatura-linha">Coordenação / Gestão</div>
            </div>
        </div>
        
        ${qrCodeUrl ? `
            <div class="qr-code">
                <img src="${qrCodeUrl}" alt="QR Code do Aluno">
                <p>Identificação do Aluno</p>
            </div>
        ` : ''}
        
        <div class="footer">
            <p>Ficha gerada em <strong>${dataGeracao}</strong></p>
            <p>EducaPleno — Sistema de Atendimentos Enfermaria</p>
        </div>
    </body>
    </html>`;
}