// frontend/js/gestao-geral/modulos-impressao.js (extraído de gestao-geral.js)

// ============================================
// ABRIR IMPRESSÃO (computador e app Android)
// ============================================
function abrirImpressao(html) {
    // Computador / navegador comum: mesmo comportamento de antes
    if (!window.AppInventor) {
        const win = window.open('', '_blank');
        win.document.write(html);
        win.document.close();
        win.onload = () => setTimeout(() => win.print(), 500);
        return;
    }

    // App Android: monta o documento escondido na própria tela e chama a impressão do celular
    const doc = window.top.document;
    ['__imp', '__imp_css'].forEach(id => doc.getElementById(id)?.remove());

    const origem = new DOMParser().parseFromString(html, 'text/html');
    let css = Array.from(origem.querySelectorAll('style'), s => s.textContent).join('\n');
    const regrasPagina = (css.match(/@page\s*\{[^}]*\}/g) || []).join('');
    css = css.replace(/@page\s*\{[^}]*\}/g, '')
             .replace(/(^|[{},])(\s*)(?:html|body)(?=\s*[{,:.])/gm, '$1$2:host');

    const caixa = doc.createElement('div');
    caixa.id = '__imp';
    const sombra = caixa.attachShadow({ mode: 'open' });
    const estilo = doc.createElement('style');
    estilo.textContent = ':host{all:initial;display:block;background:#fff;color:#000;-webkit-print-color-adjust:exact;print-color-adjust:exact}' + css;
    sombra.appendChild(estilo);
    Array.from(origem.body.children)
        .filter(el => el.tagName !== 'SCRIPT' && !el.matches('.no-print, .btn-print'))
        .forEach(el => sombra.appendChild(doc.importNode(el, true)));

    const estiloPagina = doc.createElement('style');
    estiloPagina.id = '__imp_css';
    estiloPagina.textContent = regrasPagina +
        '@media screen{#__imp{display:none!important}}' +
        '@media print{html,body{display:block!important;height:auto!important;min-height:0!important;overflow:visible!important;position:static!important;margin:0!important;padding:0!important;background:#fff!important}' +
        'body>*:not(#__imp){display:none!important}}';
    doc.head.appendChild(estiloPagina);
    doc.body.appendChild(caixa);

    // Só imprime depois que logo, carimbo e QR Code carregarem (no máximo 4 s)
    const imagens = Array.from(sombra.querySelectorAll('img'));
    const carregadas = Promise.all(imagens.map(img => img.complete ? null : new Promise(ok => { img.addEventListener('load', ok); img.addEventListener('error', ok); })));
    Promise.race([carregadas, new Promise(ok => setTimeout(ok, 4000))])
        .then(() => setTimeout(() => window.AppInventor.print(), 300));
}
window.abrirImpressao = abrirImpressao;

// ============================================
// IMPRESSÃO COM ASSINATURA
// ============================================
async function imprimirModulo(modulo, id) {
    try {
        const r = await fetch(`/api/gestao-geral/autorizacao/${id}`, {
            headers: { 'Authorization': `Bearer ${token}` }
        });
        const d = await r.json();
        if (!d.success) { notificar('Erro ao carregar'); return; }
        
        const a = d.autorizacao;
        
        let qr = '';
        try {
            const qrR = await fetch(`/api/aluno/qrcode/${a.alunoId}`, {
                headers: { 'Authorization': `Bearer ${token}` }
            });
            if (qrR.ok) {
                const qrD = await qrR.json();
                if (qrD.success && qrD.qrCode) qr = qrD.qrCode;
            }
        } catch (e) {
            console.info('ℹ️ QR Code não pôde ser carregado');
        }
        
        abrirImpressao(gerarHTMLImpressao(modulo, a, qr));
    } catch (e) {
        console.error(e);
        notificar('Erro ao imprimir');
    }
}

function gerarHTMLImpressao(modulo, a, qrCodeUrl) {
    const cfg = getCfg(modulo);
    const titulo = cfg.nomeAmigavel.toUpperCase();
    const logo = '/uploads/logo-iema.png';
    const carimboGestao = '/icons/assinatura_gestao.ico';
    const dataGeracao = new Date().toLocaleString('pt-BR');
    
    const entrada = new Date(a.data);
    const dataExt = entrada.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' });
    const horaExt = new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
    
    let detalheMotivo = '';
    if (a.motivo === 'outros' && a.motivoOutros) {
        detalheMotivo = ` <strong>(Especificação: ${a.motivoOutros})</strong>`;
    }
    if (a.motivo === 'necessita_ausentar_retornar' && a.horarioAusencia && a.horarioRetorno) {
        detalheMotivo = ` <strong>(Ausência: ${a.horarioAusencia} | Retorno: ${a.horarioRetorno})</strong>`;
    }
    
    // 🆕 ENTRADA / SAÍDA (autorização) — mostra data + hora
    const mostrarEntradaSaida = cfg.tipo === 'autorizacao' && 
        (a.dataEntrada || a.dataSaida || a.horarioEntrada || a.horarioSaida);
    
    let horariosHTML = '';
    if (mostrarEntradaSaida) {
        const dEntradaFmt = a.dataEntrada ? new Date(a.dataEntrada).toLocaleDateString('pt-BR') : '';
        const dSaidaFmt = a.dataSaida ? new Date(a.dataSaida).toLocaleDateString('pt-BR') : '';
        const hEntrada = a.horarioEntrada || '';
        const hSaida = a.horarioSaida || '';
        
        let entradaTexto = '';
        if (dEntradaFmt && hEntrada) entradaTexto = `${dEntradaFmt} às ${hEntrada}`;
        else if (dEntradaFmt) entradaTexto = dEntradaFmt;
        else if (hEntrada) entradaTexto = hEntrada;
        else entradaTexto = '-';
        
        let saidaTexto = '';
        if (dSaidaFmt && hSaida) saidaTexto = `${dSaidaFmt} às ${hSaida}`;
        else if (dSaidaFmt) saidaTexto = dSaidaFmt;
        else if (hSaida) saidaTexto = hSaida;
        else saidaTexto = '-';
        
        horariosHTML = `
            <div class="section-title">📅 Previsão de Entrada / Saída</div>
            <div class="info-grid" style="grid-template-columns: 1fr 1fr;">
                <div class="info-item">
                    <span class="info-label">Entrada:</span>
                    <span class="info-value"><strong>${entradaTexto}</strong></span>
                </div>
                <div class="info-item">
                    <span class="info-label">Saída:</span>
                    <span class="info-value"><strong>${saidaTexto}</strong></span>
                </div>
            </div>
        `;
    }
    
    const mostrarPeriodoFalta = cfg.tipo === 'justificativa' || cfg.tipo === 'segunda_chamada';
    const mostrarTipoProva = cfg.tipo === 'segunda_chamada';
    const mostrarUniforme = cfg.tipo === 'uniforme';
    
    let periodoFaltaHTML = '';
    if (mostrarPeriodoFalta && a.periodoFaltaInicio) {
        const ini = new Date(a.periodoFaltaInicio);
        const fim = a.periodoFaltaFim ? new Date(a.periodoFaltaFim) : ini;
        const iniFmt = ini.toLocaleDateString('pt-BR');
        const fimFmt = fim.toLocaleDateString('pt-BR');
        const texto = iniFmt === fimFmt ? iniFmt : `${iniFmt} a ${fimFmt}`;
        
        periodoFaltaHTML = `
            <div class="section-title">📆 Período da Falta Justificada</div>
            <div class="motivo-box" style="background: #dbeafe; border-color: #1e3c72;">
                <p style="margin: 0; font-size: 11pt; text-align: center;">
                    <strong>${texto}</strong>
                </p>
            </div>
        `;
    }
    
    let uniformeHTML = '';
    if (mostrarUniforme && a.uniformePeriodoInicio) {
        const ini = new Date(a.uniformePeriodoInicio);
        const fim = a.uniformePeriodoFim ? new Date(a.uniformePeriodoFim) : ini;
        const iniFmt = ini.toLocaleDateString('pt-BR');
        const fimFmt = fim.toLocaleDateString('pt-BR');
        const textoPeriodo = iniFmt === fimFmt ? iniFmt : `${iniFmt} a ${fimFmt}`;
        
        uniformeHTML = `
            <div class="section-title">👕 Período da Autorização (Uniforme)</div>
            <div class="motivo-box" style="background: #eef2ff; border-color: #1e3c72;">
                <p style="margin: 0; font-size: 11pt; text-align: center;">
                    <strong>${textoPeriodo}</strong>
                </p>
            </div>
            <div class="descricao-box" style="font-size: 10pt; line-height: 1.55; margin-top: 6px; background: #f8fafc; border: 1px solid #cbd5e1; padding: 8px 10px;">
                Autorizo o(a) aluno(a) <strong>${escapeHTML(a.alunoNome || '')}</strong>, 
                do curso <strong>${escapeHTML(a.alunoCurso || 'Não informado')}</strong>, 
                da turma <strong>${escapeHTML(a.alunoTurma || 'Não informada')}</strong>, 
                a permanecer <strong>sem uniforme</strong> no ambiente escolar no período de 
                <strong>${textoPeriodo}</strong>.
            </div>
        `;
    }
    
    let tipoProvaHTML = '';
    if (mostrarTipoProva && a.tipoProvaPerdida) {
        const textoProva = a.tipoProvaPerdida === 'Outros' && a.tipoProvaPerdidaOutros
            ? `Outros (${a.tipoProvaPerdidaOutros})`
            : a.tipoProvaPerdida;
        
        tipoProvaHTML = `
            <div class="section-title">📝 Tipo de Prova Perdida</div>
            <div class="motivo-box" style="background: #fef3c7; border-color: #f59e0b;">
                <p style="margin: 0; font-size: 11pt; text-align: center;">
                    <strong>${escapeHTML(textoProva)}</strong>
                </p>
            </div>
        `;
    }
    
    let periodoProvaHTML = '';
    if (mostrarTipoProva && a.periodoProva) {
        periodoProvaHTML = `
            <div class="section-title">📚 Período da Prova</div>
            <div class="motivo-box" style="background: #eef2ff; border-color: #1e3c72;">
                <p style="margin: 0; font-size: 11pt; text-align: center;">
                    <strong>${escapeHTML(a.periodoProva)}</strong>
                </p>
            </div>
        `;
    }
    
    const assinaturaHTML = a.assinaturaBase64 
        ? `<img class="assinatura-img" src="${a.assinaturaBase64}" alt="Assinatura" style="max-height:12mm;max-width:100%;object-fit:contain;position:relative;z-index:1;">`
        : '';
    
    const temResponsavel = a.responsavelNome || a.responsavelCPF || a.responsavelTelefone;
    const responsavelHTML = temResponsavel ? `
        <div class="section-title">👤 Responsável</div>
        <div class="detalhes-compactos">
            ${a.responsavelNome ? `<span class="det-item"><strong>Nome:</strong> ${escapeHTML(a.responsavelNome)}</span>` : ''}
            ${a.responsavelCPF ? `<span class="det-item"><strong>CPF:</strong> ${escapeHTML(a.responsavelCPF)}</span>` : ''}
            ${a.responsavelTelefone ? `<span class="det-item"><strong>Telefone:</strong> ${escapeHTML(a.responsavelTelefone)}</span>` : ''}
        </div>
    ` : '';
    
    return `<!DOCTYPE html>
    <html lang="pt-BR">
    <head>
        <meta charset="UTF-8">
        <title>${titulo} - ${escapeHTML(a.alunoNome)}</title>
        <style>
            @page { size: A4 portrait; margin: 8mm; }
            * { box-sizing: border-box; margin: 0; padding: 0; }
            body { font-family: 'Times New Roman', Times, serif; font-size: 9.5pt; line-height: 1.25; color: #000; }
            
            .header { text-align: center; border-bottom: 1.5px double #000; padding-bottom: 4px; margin-bottom: 6px; }
            .header img { max-width: 100%; max-height: 14mm; object-fit: contain; display: block; margin: 0 auto 2px; }
            .header h1 { font-size: 10pt; text-transform: uppercase; font-weight: bold; margin: 2px 0 0; }
            .header p { font-size: 8pt; margin: 1px 0 0; }
            
            .titulo { text-align: center; font-size: 11pt; font-weight: bold; background: #eef2ff; padding: 4px 8px; border: 1.5px solid #000; margin: 6px 0 3px; text-transform: uppercase; letter-spacing: 0.5px; }
            
            .aluno-box { display: flex; align-items: center; gap: 8px; padding: 5px 8px; background: #eef2ff; border: 1px solid #c7d2fe; border-radius: 5px; margin-bottom: 6px; }
            .aluno-foto { width: 38px; height: 38px; border-radius: 50%; object-fit: cover; border: 1.5px solid #1e3c72; flex-shrink: 0; }
            .aluno-info { flex: 1; }
            .aluno-nome { font-size: 10pt; font-weight: bold; color: #1e3c72; margin-bottom: 1px; }
            .aluno-detalhes { font-size: 8pt; color: #374151; }
            
            .section-title { font-size: 9pt; font-weight: bold; background: #e8e8e8; padding: 2px 6px; border-left: 3px solid #1e3c72; margin: 5px 0 3px; }
            
            .info-grid { display: grid; grid-template-columns: 1fr 1fr 1fr; gap: 3px 12px; margin: 3px 0 5px; font-size: 8.5pt; }
            .info-item { display: flex; gap: 4px; }
            .info-label { font-weight: bold; white-space: nowrap; }
            .info-value { flex: 1; }
            
            .motivo-box { background: #f5f5f5; border: 1px solid #000; padding: 5px 8px; margin: 5px 0; border-radius: 4px; }
            .motivo-box strong { font-size: 9pt; }
            .motivo-box p { margin: 3px 0 0; font-size: 9.5pt; font-weight: bold; }
            
            .descricao-box { background: #f9fafb; border: 1px solid #e5e7eb; border-radius: 4px; padding: 5px 8px; font-size: 8.5pt; line-height: 1.3; min-height: 30px; max-height: 80px; overflow: hidden; word-wrap: break-word; }
            
            .detalhes-compactos { background: #f9fafb; border: 1px solid #e5e7eb; border-radius: 4px; padding: 4px 6px; font-size: 8pt; line-height: 1.35; }
            .det-item { display: inline-block; margin-right: 10px; margin-bottom: 2px; }
            
            .assinaturas { display: flex; justify-content: space-around; margin-top: 15px; gap: 15px; }
            .assinatura { flex: 1; text-align: center; font-size: 8pt; position: relative; }
            .assinatura-container { position: relative; border-bottom: 1px solid #000; min-height: 14mm; display: flex; align-items: flex-end; justify-content: center; padding-bottom: 2px; }
            .carimbo-overlay { max-height: 13mm; max-width: 55%; object-fit: contain; opacity: 0.85; }
            .assinatura-linha { padding-top: 2px; font-size: 8pt; margin-top: 2px; }
            
            .qr-code { text-align: center; margin-top: 6px; }
            .qr-code img { width: 25mm; height: 25mm; border: 1.5px solid #000; padding: 2px; display: block; margin: 0 auto; }
            .qr-code p { font-size: 8pt; margin: 3px 0 0 0; color: #444; font-weight: bold; }
            
            .footer { text-align: center; margin-top: 5px; padding-top: 3px; border-top: 1px solid #ccc; font-size: 6.5pt; color: #666; }
            .footer p { margin: 1px 0; }
            
            .btn-print { display: block; margin: 10px auto; padding: 8px 20px; background: #1e3c72; color: white; border: none; border-radius: 6px; font-weight: bold; cursor: pointer; font-size: 12px; font-family: Arial, sans-serif; }
            .btn-print:hover { background: #2a5298; }
            
            @media print { .no-print { display: none !important; } body { padding: 0; } }
        </style>
    </head>
    <body>
        <button class="btn-print no-print" onclick="window.print()">🖨️ Imprimir</button>
        
        <div class="header">
            <img src="${logo}" alt="IEMA" onerror="this.style.display='none'">
            <h1>IEMA Pleno: São Luís - Centro</h1>
            <p>Sistema de Atendimentos — Gestão Geral</p>
        </div>
        
        <div class="titulo">📋 ${titulo}</div>
        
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
        
        ${periodoFaltaHTML}
        ${uniformeHTML}
        ${tipoProvaHTML}
        ${periodoProvaHTML}
        ${horariosHTML}
        
        <div class="section-title">📌 Dados do Registro</div>
        <div class="info-grid">
            <div class="info-item"><span class="info-label">Data:</span><span class="info-value">${dataExt}</span></div>
            <div class="info-item"><span class="info-label">Hora:</span><span class="info-value">${horaExt}</span></div>
            <div class="info-item"><span class="info-label">Registrado por:</span><span class="info-value">${escapeHTML(a.registradoPorNome || '-')}</span></div>
        </div>
        
        <div class="motivo-box">
            <strong>📌 Motivo:</strong>
            <p>☑ ${escapeHTML(a.motivoLabel || '-')}${detalheMotivo}</p>
        </div>
        
        ${responsavelHTML}
        
        ${a.observacoes ? `
            <div class="section-title">💬 Observações</div>
            <div class="descricao-box" style="min-height: 20px; max-height: 60px;">${escapeHTML(a.observacoes).replace(/\n/g, '<br>')}</div>
        ` : ''}
        
        <div class="assinaturas">
            <div class="assinatura">
                <div class="assinatura-container">
                    ${assinaturaHTML}
                </div>
                <div class="assinatura-linha">Assinatura do Responsável</div>
            </div>
            <div class="assinatura">
                <div class="assinatura-container">
                    <img class="carimbo-overlay" src="${carimboGestao}" alt="Carimbo" onerror="this.style.display='none'">
                </div>
                <div class="assinatura-linha">Coordenação / Gestão Geral</div>
            </div>
        </div>
        
        ${qrCodeUrl ? `
            <div class="qr-code">
                <img src="${qrCodeUrl}" alt="QR Code">
                <p>Identificação do Aluno</p>
            </div>
        ` : ''}
        
        <div class="footer">
            <p>Documento gerado em <strong>${dataGeracao}</strong> — EducaPleno — Gestão Geral — ${cfg.nomeAmigavel}</p>
        </div>
    </body>
    </html>`;
}

window.imprimirModulo = imprimirModulo;