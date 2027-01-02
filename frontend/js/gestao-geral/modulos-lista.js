// frontend/js/gestao-geral/modulos-lista.js (extraído de gestao-geral.js)

// ============================================
// 👁️ VER DETALHES DO MÓDULO (CORRIGIDO)
// ============================================
async function verDetalhesModulo(modulo, id) {
    if (!id) return;

    try {
        notificar('Carregando detalhes...', 'info', 1500);

        const response = await fetch(`/api/gestao-geral/autorizacao/${id}`, {
            headers: { 'Authorization': `Bearer ${token}` }
        });

        const data = await response.json();

        if (!data.success || !data.autorizacao) {
            notificar('Erro ao carregar detalhes', 'error');
            return;
        }

        const a = data.autorizacao;
        const cfg = getCfg(modulo);

        const oldModal = safeGet('modalVerDetalhesModulo');
        if (oldModal) oldModal.remove();

        // ============================================
        // ✅ CORREÇÃO: separa claramente quem registrou de quem assinou
        // ============================================
        const nomeRegistrador =
            a.registradoPorNome ||
            (typeof a.registradoPor === 'string' ? a.registradoPor : null) ||
            (a.registradoPor && typeof a.registradoPor === 'object' ? a.registradoPor.nome : null) ||
            'Sistema';

        // Quem assinou (responsável) — campo separado
        const nomeAssinanteResp = a.assinadaPorNome || null;

        // Resolve o nome do responsável
        const nomeResponsavel =
            a.responsavelNome ||
            a.ultimoResponsavel?.nome ||
            null;

        // ============================================
        // BLOCO DE ASSINATURA
        // ============================================
        let assinaturaHTML = '';
        if (a.temAssinatura && a.assinaturaBase64) {
            assinaturaHTML = `
                <div class="mt-4">
                    <label class="text-muted small fw-bold mb-2 d-block">ASSINATURA DO RESPONSÁVEL</label>
                    <div style="background: #f0fdf4; border: 2px solid #10b981; border-radius: 12px; padding: 15px; text-align: center;">
                        <img src="${a.assinaturaBase64}" style="max-width: 100%; max-height: 150px; object-fit: contain;" alt="Assinatura">
                        ${nomeAssinanteResp
                            ? `<p class="mb-0 mt-2 text-success" style="font-size: 12px; font-weight: 600;"><i class="fas fa-check-circle"></i> Assinado por: ${escapeHTML(nomeAssinanteResp)}</p>`
                            : `<p class="mb-0 mt-2 text-muted" style="font-size: 12px;"><i class="fas fa-info-circle"></i> Assinatura registrada</p>`}
                        ${a.assinadaEm ? `<p class="mb-0 text-muted" style="font-size: 11px;">Em: ${new Date(a.assinadaEm).toLocaleString('pt-BR')}</p>` : ''}
                    </div>
                </div>
            `;
        } else if (a.precisaAssinatura) {
            assinaturaHTML = `
                <div class="mt-4">
                    <label class="text-muted small fw-bold mb-2 d-block">ASSINATURA DO RESPONSÁVEL</label>
                    <div style="background: #fef3c7; border: 2px dashed #f59e0b; border-radius: 12px; padding: 15px; text-align: center; color: #92400e;">
                        <i class="fas fa-clock fa-2x mb-2"></i>
                        <p class="mb-0" style="font-size: 13px; font-weight: 600;">Aguardando assinatura via QR Code</p>
                    </div>
                </div>
            `;
        }

        // ============================================
        // INFO EXTRA POR TIPO
        // ============================================
        let extraInfoHTML = '';

        if (cfg.tipo === 'autorizacao' && (a.horarioEntrada || a.horarioSaida || a.dataEntrada || a.dataSaida)) {
            extraInfoHTML = `
                <div class="row mt-3">
                    <div class="col-6">
                        <label class="text-muted small fw-bold">ENTRADA</label>
                        <p class="mb-0">${a.dataEntradaFormatada || ''} ${a.horarioEntrada ? `<span class="badge bg-success">${a.horarioEntrada}</span>` : ''}</p>
                    </div>
                    <div class="col-6">
                        <label class="text-muted small fw-bold">SAÍDA</label>
                        <p class="mb-0">${a.dataSaidaFormatada || ''} ${a.horarioSaida ? `<span class="badge bg-danger">${a.horarioSaida}</span>` : ''}</p>
                    </div>
                </div>
            `;
        } else if (cfg.tipo === 'justificativa' || cfg.tipo === 'segunda_chamada') {
            extraInfoHTML = `
                <div class="row mt-3">
                    <div class="col-12">
                        <label class="text-muted small fw-bold">PERÍODO DA FALTA</label>
                        <p class="mb-0 fw-bold text-primary">${a.periodoFaltaFormatado || 'Não informado'}</p>
                    </div>
                </div>
            `;
        } else if (cfg.tipo === 'uniforme') {
            extraInfoHTML = `
                <div class="row mt-3">
                    <div class="col-12">
                        <label class="text-muted small fw-bold">PERÍODO DO UNIFORME</label>
                        <p class="mb-0 fw-bold text-primary">${a.uniformePeriodoFormatado || 'Não informado'}</p>
                    </div>
                </div>
            `;
        }

        if (cfg.tipo === 'segunda_chamada' && a.tipoProvaPerdidaFormatado) {
            extraInfoHTML += `
                <div class="row mt-3">
                    <div class="col-6">
                        <label class="text-muted small fw-bold">TIPO DE PROVA</label>
                        <p class="mb-0"><span class="badge bg-warning text-dark">${escapeHTML(a.tipoProvaPerdidaFormatado)}</span></p>
                    </div>
                    <div class="col-6">
                        <label class="text-muted small fw-bold">PERÍODO DA PROVA</label>
                        <p class="mb-0"><span class="badge bg-primary">${escapeHTML(a.periodoProva || '-')}</span></p>
                    </div>
                </div>
            `;
        }

        // ============================================
        // BLOCO DO RESPONSÁVEL
        // ============================================
        const temDadosResponsavel =
            nomeResponsavel ||
            a.responsavelCPF ||
            a.responsavelTelefone;

        const blocoResponsavelHTML = temDadosResponsavel ? `
            <div class="mt-4">
                <label class="text-muted small fw-bold mb-2 d-block">DADOS DO RESPONSÁVEL</label>
                <div class="p-3 bg-white rounded" style="border: 1px solid #e2e8f0;">
                    <div class="row">
                        <div class="col-md-6 mb-2 mb-md-0">
                            <span class="text-muted" style="font-size: 12px;">Nome</span><br>
                            <strong style="font-size: 14px;">${escapeHTML(nomeResponsavel || 'Não informado')}</strong>
                        </div>
                        <div class="col-md-3 mb-2 mb-md-0">
                            <span class="text-muted" style="font-size: 12px;">CPF</span><br>
                            <strong style="font-size: 14px;">${escapeHTML(a.responsavelCPF || '-')}</strong>
                        </div>
                        <div class="col-md-3">
                            <span class="text-muted" style="font-size: 12px;">Telefone</span><br>
                            <strong style="font-size: 14px;">${escapeHTML(a.responsavelTelefone || '-')}</strong>
                        </div>
                    </div>
                </div>
            </div>
        ` : `
            <div class="mt-4">
                <div class="p-3 bg-white rounded" style="border: 1px dashed #cbd5e1; text-align: center; color: #64748b; font-size: 13px;">
                    <i class="fas fa-user-slash"></i> Nenhum responsável cadastrado neste registro
                </div>
            </div>
        `;

        // ============================================
        // MODAL
        // ============================================
        const modalHtml = `
            <div class="modal fade" id="modalVerDetalhesModulo" tabindex="-1">
                <div class="modal-dialog modal-lg modal-dialog-centered modal-dialog-scrollable">
                    <div class="modal-content" style="border-radius: 16px; border: none; overflow: hidden;">

                        <div class="modal-header" style="background: linear-gradient(135deg, #1e3c72, #2a5298); color: white; border: none; padding: 20px 25px;">
                            <h5 class="modal-title" style="display: flex; align-items: center; gap: 10px;">
                                <i class="fas fa-file-signature"></i> Detalhes - ${cfg.nomeAmigavel}
                            </h5>
                            <button type="button" class="btn-close btn-close-white" data-bs-dismiss="modal"></button>
                        </div>

                        <div class="modal-body" style="padding: 25px; background: #f8fafc;">

                            <div class="d-flex align-items-center gap-3 p-3 mb-4" style="background: white; border-radius: 12px; border-left: 4px solid #1e3c72; box-shadow: 0 2px 10px rgba(0,0,0,0.05);">
                                <img src="${gerarAvatarSVG(a.alunoNome)}" style="width: 60px; height: 60px; border-radius: 50%; border: 2px solid #1e3c72;" alt="">
                                <div>
                                    <h5 style="margin: 0; color: #1e3c72; font-weight: 700;">${escapeHTML(a.alunoNome)}</h5>
                                    <p style="margin: 2px 0 0; font-size: 13px; color: #64748b;">
                                        <i class="fas fa-id-card"></i> ${escapeHTML(a.alunoMatricula || 'Sem matrícula')} •
                                        <i class="fas fa-graduation-cap"></i> ${escapeHTML(a.alunoTurma || '-')}
                                    </p>
                                </div>
                            </div>

                            <div class="row g-3 mb-3">
                                <div class="col-md-6">
                                    <div class="p-3 bg-white rounded" style="border: 1px solid #e2e8f0;">
                                        <label class="text-muted small fw-bold d-block mb-1">DATA DO REGISTRO</label>
                                        <span style="font-size: 15px; font-weight: 600; color: #1e293b;">${a.dataFormatada || '-'}</span>
                                    </div>
                                </div>
                                <div class="col-md-6">
                                    <div class="p-3 bg-white rounded" style="border: 1px solid #e2e8f0;">
                                        <label class="text-muted small fw-bold d-block mb-1">MOTIVO</label>
                                        <span class="badge bg-info text-dark" style="font-size: 13px; padding: 6px 12px;">${escapeHTML(a.motivoLabel || '-')}</span>
                                    </div>
                                </div>
                            </div>

                            ${extraInfoHTML}

                            ${blocoResponsavelHTML}

                            ${a.observacoes ? `
                            <div class="mt-4">
                                <label class="text-muted small fw-bold mb-2 d-block">OBSERVAÇÕES</label>
                                <div class="p-3 bg-white rounded" style="border: 1px solid #e2e8f0; font-size: 13px; color: #475569; white-space: pre-line;">
                                    ${escapeHTML(a.observacoes)}
                                </div>
                            </div>` : ''}

                            ${assinaturaHTML}

                            <div class="mt-4 text-end">
                                <small class="text-muted d-block" style="font-size: 11px;">
                                    Registrado por: <strong>${escapeHTML(nomeRegistrador)}</strong>
                                </small>
                                ${nomeAssinanteResp ? `
                                    <small class="text-muted d-block mt-1" style="font-size: 11px;">
                                        Assinado por: <strong>${escapeHTML(nomeAssinanteResp)}</strong>
                                    </small>
                                ` : ''}
                            </div>

                        </div>

                        <div class="modal-footer" style="background: white; border-top: 1px solid #e2e8f0; padding: 15px 25px;">
                            <button type="button" class="btn btn-secondary" data-bs-dismiss="modal" style="border-radius: 8px;">Fechar</button>
                            <button type="button" class="btn btn-primary" onclick="imprimirModulo('${modulo}', '${a.id}')" style="border-radius: 8px;">
                                <i class="fas fa-print"></i> Imprimir Documento
                            </button>
                        </div>
                    </div>
                </div>
            </div>
        `;

        document.body.insertAdjacentHTML('beforeend', modalHtml);
        new bootstrap.Modal(safeGet('modalVerDetalhesModulo')).show();

    } catch (error) {
        console.error('Erro ao buscar detalhes:', error);
        notificar('Erro de conexão ao buscar detalhes', 'error');
    }
}

// ============================================
// LISTAR MÓDULO - COM PAGINAÇÃO + FILTRO POR PERÍODO DA FALTA
// ============================================
async function carregarListaModulo(modulo, pagina = null) {
    const cfg = getCfg(modulo);
    const container = safeGet(cfg.containerLista);
    if (!container) return;

    const pag = paginacaoModuloState[modulo];
    if (pagina === null) pagina = pag.paginaAtual;
    pag.paginaAtual = pagina;

    await carregarOpcoesFiltrosLista(modulo);

    const P = getPrefixo(modulo);
    const alunoNome = safeGet(`filtroLista${P}Aluno`)?.value || '';
    const turma = safeGet(`filtroLista${P}Turma`)?.value || '';
    const motivo = safeGet(`filtroLista${P}Motivo`)?.value || '';
    const dataInicio = safeGet(`filtroLista${P}DataInicio`)?.value || '';
    const dataFim = safeGet(`filtroLista${P}DataFim`)?.value || '';
    const tipoProvaPerdida = safeGet(`filtroLista${P}TipoProva`)?.value || '';
    const periodoProvaFiltro = safeGet(`filtroLista${P}PeriodoProva`)?.value || '';

    let dataInicioFinal = dataInicio;
    let dataFimFinal = dataFim;

    if (dataInicio && !dataFim) dataFimFinal = dataInicio;
    if (dataFim && !dataInicio) dataInicioFinal = dataFim;

    const limit = pag.porPagina;
    let url = `/api/gestao-geral/autorizacao/listar?tipo=${cfg.tipo}&limit=${limit}&page=${pagina}`;
    if (alunoNome) url += `&alunoNome=${encodeURIComponent(alunoNome)}`;
    if (turma) url += `&turma=${encodeURIComponent(turma)}`;
    if (motivo) url += `&motivo=${encodeURIComponent(motivo)}`;
    if (dataInicioFinal) url += `&dataInicio=${dataInicioFinal}`;
    if (dataFimFinal) url += `&dataFim=${dataFimFinal}`;
    if (tipoProvaPerdida && tipoProvaPerdida !== 'todos') url += `&tipoProvaPerdida=${encodeURIComponent(tipoProvaPerdida)}`;
    if (periodoProvaFiltro && periodoProvaFiltro !== 'todos') url += `&periodoProva=${encodeURIComponent(periodoProvaFiltro)}`;

    if (cfg.tipo === 'justificativa' || cfg.tipo === 'segunda_chamada') {
        url += `&filtrarPorPeriodoFalta=true`;
    }

    container.innerHTML = `
        <div class="text-center py-3">
            <div class="loading-spinner"></div>
            <p>Carregando ${cfg.nomeAmigavel.toLowerCase()}...</p>
        </div>`;

    try {
        const r = await fetch(url, { headers: { 'Authorization': `Bearer ${token}` } });
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        const d = await r.json();

        if (!d.success || !d.autorizacoes || d.autorizacoes.length === 0) {
            container.innerHTML = `<p class="text-muted text-center py-3">
                <i class="fas fa-inbox" style="font-size: 32px; color: #cbd5e1; display: block; margin-bottom: 10px;"></i>
                Nenhum registro de ${cfg.nomeAmigavel.toLowerCase()} encontrado.
            </p>`;
            pag.totalRegistros = 0;
            pag.totalPaginas = 0;
            return;
        }

        pag.totalRegistros = d.total || 0;
        pag.totalPaginas = d.totalPages || 1;

        const mostraHorario = cfg.tipo === 'autorizacao';
        const cabecalhoHorarios = mostraHorario 
            ? '<th>Entrada</th><th>Saída</th>' 
            : '<th>Horário</th>';
        
        const mostrarPeriodoFalta = cfg.tipo === 'justificativa' || cfg.tipo === 'segunda_chamada';
        const mostrarTipoProva = cfg.tipo === 'segunda_chamada';
        const mostraUniforme = cfg.tipo === 'uniforme';

        // ESTILOS COMPACTOS APLICADOS AQUI
        const thStyle = 'padding: 10px 6px; text-align: left; border-bottom: 2px solid #dee2e6; font-weight: 600; color: #495057; white-space: nowrap; background: #f8f9fa; font-size: 12px;';
        const tdStyle = 'padding: 10px 6px; vertical-align: middle; border-bottom: 1px solid #dee2e6; white-space: nowrap; font-size: 12px;';

        // 🔥 CORREÇÃO DE ROLAGEM AQUI (table-responsive + overflow-x: auto)
        container.innerHTML = `
            <div class="table-responsive" style="overflow-x: auto; width: 100%; -webkit-overflow-scrolling: touch;">
                <table class="table table-hover" style="width: 100%; min-width: 900px; border-collapse: collapse; margin-bottom: 0; table-layout: auto;">
                    <thead>
                        <tr>
                            <th style="${thStyle}">Data Registro</th>
                            ${mostrarPeriodoFalta ? `<th style="${thStyle}">Período da Falta</th>` : ''}
                            ${mostraUniforme ? `<th style="${thStyle}">Período do Uniforme</th>` : ''}
                            ${mostrarTipoProva ? `<th style="${thStyle}">Tipo de Prova</th>` : ''}
                            ${mostrarTipoProva ? `<th style="${thStyle}">Período</th>` : ''}
                            <th style="${thStyle}">Aluno</th>
                            <th style="${thStyle}">Turma</th>
                            ${cabecalhoHorarios}
                            <th style="${thStyle}">Motivo</th>
                            <th style="${thStyle}">Responsável</th>
                            <th style="${thStyle} text-align: center;">Assin.</th>
                            <th style="${thStyle} text-align: center;">Ações</th>
                        </tr>
                    </thead>
                    <tbody>
                        ${d.autorizacoes.map(a => {
                            // ENTRADA
                            let celulaEntrada = '<span style="color: #6c757d;">-</span>';
                            if (cfg.tipo === 'autorizacao') {
                                const dE = a.dataEntradaFormatada || '';
                                const hE = a.horarioEntrada || '';
                                if (dE && hE) {
                                    celulaEntrada = `<div style="line-height: 1.2;"><strong>${dE}</strong><br><small style="color: #6c757d;">${hE}</small></div>`;
                                } else if (dE) {
                                    celulaEntrada = `<strong>${dE}</strong>`;
                                } else if (hE) {
                                    celulaEntrada = `<small>${hE}</small>`;
                                }
                            }
                            
                            // SAÍDA
                            let celulaSaida = '<span style="color: #6c757d;">-</span>';
                            if (cfg.tipo === 'autorizacao') {
                                const dS = a.dataSaidaFormatada || '';
                                const hS = a.horarioSaida || '';
                                if (dS && hS) {
                                    celulaSaida = `<div style="line-height: 1.2;"><strong>${dS}</strong><br><small style="color: #6c757d;">${hS}</small></div>`;
                                } else if (dS) {
                                    celulaSaida = `<strong>${dS}</strong>`;
                                } else if (hS) {
                                    celulaSaida = `<small>${hS}</small>`;
                                }
                            }
                            
                            return `
                                <tr>
                                    <td style="${tdStyle}">${a.dataFormatada}</td>
                                    ${mostrarPeriodoFalta 
                                        ? `<td style="${tdStyle}"><strong style="color: #1e3c72;">${a.periodoFaltaFormatado || '-'}</strong></td>` 
                                        : ''}
                                    ${mostraUniforme 
                                        ? `<td style="${tdStyle}"><strong style="color: #1e3c72;">${a.uniformePeriodoFormatado || '-'}</strong></td>` 
                                        : ''}
                                    ${mostrarTipoProva 
                                        ? `<td style="${tdStyle}"><span class="badge bg-warning text-dark">${escapeHTML(a.tipoProvaPerdidaFormatado || a.tipoProvaPerdida || '-')}</span></td>` 
                                        : ''}
                                    ${mostrarTipoProva 
                                        ? `<td style="${tdStyle}"><span class="badge bg-primary">${escapeHTML(a.periodoProvaFormatado || a.periodoProva || '-')}</span></td>` 
                                        : ''}
                                    
                                    <td style="${tdStyle}"><strong>${escapeHTML(a.alunoNome)}</strong></td>
                                    <td style="${tdStyle}">${escapeHTML(a.alunoTurma)}</td>
                                    
                                    ${mostraHorario 
                                        ? `<td style="${tdStyle}">${celulaEntrada}</td><td style="${tdStyle}">${celulaSaida}</td>`
                                        : `<td style="${tdStyle}">${a.horarioEntrada || '-'}</td>`}
                                    
                                    <td style="${tdStyle}; white-space: normal; max-width: 140px;">
                                        <span class="badge bg-info text-dark" style="white-space: normal; display: inline-block; text-align: center; line-height: 1.2; font-size: 10px; padding: 4px 6px;">
                                            ${escapeHTML(a.motivoLabel)}
                                        </span>
                                    </td>
                                    
                                    <td style="${tdStyle}; white-space: normal; min-width: 150px;">
                                        ${a.responsavelNome ? `
                                            <div style="font-size:11px; line-height: 1.2;">
                                                <strong>${escapeHTML(a.responsavelNome)}</strong>
                                                ${a.responsavelCPF ? `<br><small style="color: #6c757d;">CPF: ${escapeHTML(a.responsavelCPF)}</small>` : ''}
                                                ${a.responsavelTelefone ? `<br><small style="color: #6c757d;">Tel: ${escapeHTML(a.responsavelTelefone)}</small>` : ''}
                                            </div>` : '<span style="color: #6c757d;">-</span>'}
                                    </td>
                                    
                                    <td style="${tdStyle} text-align: center;">
                                        ${a.temAssinatura 
                                            ? '<span class="badge bg-success" title="Assinado" style="padding: 4px 6px;"><i class="fas fa-signature"></i></span>' 
                                            : '<span class="badge bg-secondary">Sem</span>'}
                                    </td>
                                    
                                    <td style="${tdStyle} text-align: center;">
                                        <div style="display: flex; flex-direction: row; gap: 2px; justify-content: center;">
                                            <button class="btn btn-sm btn-info" onclick="verDetalhesModulo('${modulo}', '${a.id}')" title="Ver detalhes" style="padding: 3px 5px; font-size: 11px;">
                                                <i class="fas fa-eye"></i>
                                            </button>
                                            <button class="btn btn-sm btn-primary" onclick="imprimirModulo('${modulo}', '${a.id}')" title="Imprimir" style="padding: 3px 5px; font-size: 11px;">
                                                <i class="fas fa-print"></i>
                                            </button>
                                            <button class="btn btn-sm btn-warning" onclick="abrirEditarModulo('${modulo}', '${a.id}')" title="Editar" style="padding: 3px 5px; font-size: 11px;">
                                                <i class="fas fa-edit"></i>
                                            </button>
                                            <button class="btn btn-sm btn-danger" onclick="excluirModulo('${modulo}', '${a.id}')" title="Excluir" style="padding: 3px 5px; font-size: 11px;">
                                                <i class="fas fa-trash"></i>
                                            </button>
                                        </div>
                                    </td>
                                </tr>`;
                        }).join('')}
                    </tbody>
                </table>
            </div>
            ${renderizarPaginacaoModulo(modulo)}
        `;
    } catch (e) {
        console.error(`❌ Erro ao carregar ${cfg.nomeAmigavel}:`, e);
        container.innerHTML = `
            <div class="text-center py-3">
                <p class="text-danger"><i class="fas fa-exclamation-triangle"></i> Erro ao carregar.</p>
                <button class="btn btn-sm btn-outline-primary" onclick="carregarListaModulo('${modulo}', 1)">
                    <i class="fas fa-sync-alt"></i> Tentar novamente
                </button>
            </div>`;
    }
}

// 🆕 Renderiza a barra de paginação dos módulos
function renderizarPaginacaoModulo(modulo) {
    const pag = paginacaoModuloState[modulo];
    const { paginaAtual, totalPaginas, totalRegistros, porPagina } = pag;

    if (totalPaginas <= 1) {
        return `<p class="text-muted text-end mt-2"><small>${totalRegistros} registro(s) encontrado(s)</small></p>`;
    }

    const maxBotoes = 5;
    let inicio = Math.max(1, paginaAtual - Math.floor(maxBotoes / 2));
    let fim = Math.min(totalPaginas, inicio + maxBotoes - 1);

    if (fim - inicio + 1 < maxBotoes) {
        inicio = Math.max(1, fim - maxBotoes + 1);
    }

    let botoes = '';

    botoes += paginaAtual > 1
        ? `<li class="page-item"><a class="page-link" href="#" onclick="event.preventDefault(); carregarListaModulo('${modulo}', 1)" title="Primeira"><i class="fas fa-angle-double-left"></i></a></li>`
        : `<li class="page-item disabled"><span class="page-link"><i class="fas fa-angle-double-left"></i></span></li>`;

    botoes += paginaAtual > 1
        ? `<li class="page-item"><a class="page-link" href="#" onclick="event.preventDefault(); carregarListaModulo('${modulo}', ${paginaAtual - 1})" title="Anterior"><i class="fas fa-angle-left"></i></a></li>`
        : `<li class="page-item disabled"><span class="page-link"><i class="fas fa-angle-left"></i></span></li>`;

    if (inicio > 1) {
        botoes += `<li class="page-item disabled"><span class="page-link">…</span></li>`;
    }

    for (let i = inicio; i <= fim; i++) {
        botoes += i === paginaAtual
            ? `<li class="page-item active"><span class="page-link">${i}</span></li>`
            : `<li class="page-item"><a class="page-link" href="#" onclick="event.preventDefault(); carregarListaModulo('${modulo}', ${i})">${i}</a></li>`;
    }

    if (fim < totalPaginas) {
        botoes += `<li class="page-item disabled"><span class="page-link">…</span></li>`;
    }

    botoes += paginaAtual < totalPaginas
        ? `<li class="page-item"><a class="page-link" href="#" onclick="event.preventDefault(); carregarListaModulo('${modulo}', ${paginaAtual + 1})" title="Próxima"><i class="fas fa-angle-right"></i></a></li>`
        : `<li class="page-item disabled"><span class="page-link"><i class="fas fa-angle-right"></i></span></li>`;

    botoes += paginaAtual < totalPaginas
        ? `<li class="page-item"><a class="page-link" href="#" onclick="event.preventDefault(); carregarListaModulo('${modulo}', ${totalPaginas})" title="Última"><i class="fas fa-angle-double-right"></i></a></li>`
        : `<li class="page-item disabled"><span class="page-link"><i class="fas fa-angle-double-right"></i></span></li>`;

    const de = (paginaAtual - 1) * porPagina + 1;
    const ate = Math.min(paginaAtual * porPagina, totalRegistros);

    return `
        <div class="paginacao-modulo" style="display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 10px; margin-top: 16px; padding-top: 12px; border-top: 1px solid #e5e7eb;">
            <small class="text-muted">
                Mostrando <strong>${de}</strong>–<strong>${ate}</strong> de <strong>${totalRegistros}</strong> registros
            </small>
            <nav aria-label="Paginação">
                <ul class="pagination pagination-sm mb-0" style="gap: 2px;">
                    ${botoes}
                </ul>
            </nav>
        </div>
    `;
}

async function carregarOpcoesFiltrosLista(modulo) {
    const P = getPrefixo(modulo);
    const cfg = getCfg(modulo);

    const selectTurma = safeGet(`filtroLista${P}Turma`);
    if (selectTurma && selectTurma.options.length <= 1) {
        try {
            const r = await fetch('/api/gestao-geral/autorizacao/turmas', {
                headers: { 'Authorization': `Bearer ${token}` }
            });
            const d = await r.json();
            if (d.success) {
                // Substitui a lista inteira: chamadas simultâneas não duplicam as turmas
                const escolhida = selectTurma.value;
                const primeira = selectTurma.options[0]?.outerHTML || '<option value="">Todas as turmas</option>';
                selectTurma.innerHTML = primeira + d.turmas.map(t => `<option value="${escapeHTML(t)}">${escapeHTML(t)}</option>`).join('');
                selectTurma.value = escolhida;
            }
        } catch (e) { console.warn(e); }
    }

    const selectMotivo = safeGet(`filtroLista${P}Motivo`);
    if (selectMotivo && selectMotivo.options.length <= 1) {
        const motivos = getMotivosPorTipo(cfg.tipo);
        motivos.forEach(m => {
            selectMotivo.innerHTML += `<option value="${m.valor}">${m.label}</option>`;
        });
    }
}

function getMotivosPorTipo(tipo) {
    if (tipo === 'autorizacao') {
        return [
            { valor: 'problemas_pessoais', label: 'Problemas Pessoais' },
            { valor: 'problemas_saude_responsavel_buscou', label: 'Problemas de Saúde (Responsável veio buscar)' },
            { valor: 'problemas_saude_responsavel_whatsapp', label: 'Problemas de Saúde (Responsável via WhatsApp)' },
            { valor: 'necessita_ausentar_retornar', label: 'Necessita se ausentar e retornar' },
            { valor: 'viagens', label: 'Viagens' },
            { valor: 'consultas', label: 'Consultas' },
            { valor: 'outros', label: 'Outros' }
        ];
    }
    // 🆕 UNIFORME
    if (tipo === 'uniforme') {
        return [
            { valor: 'problemas_saude', label: 'Problemas de Saúde' },
            { valor: 'problemas_pessoais', label: 'Problemas Pessoais' },
            { valor: 'tratamento_medico', label: 'Tratamento Médico' },
            { valor: 'outros', label: 'Outros' }
        ];
    }
    return [
        { valor: 'problemas_pessoais', label: 'Problemas Pessoais' },
        { valor: 'problemas_saude', label: 'Problemas de Saúde' },
        { valor: 'viagem', label: 'Viagem' },
        { valor: 'outros', label: 'Outros' }
    ];
}

function aplicarFiltrosLista(modulo) {
    carregarListaModulo(modulo, 1);
}

// ============================================
// EVENT LISTENERS DOS MÓDULOS
// ============================================
function configurarEventosModulo(modulo) {
    const P = getPrefixo(modulo);

    // Listener do dashboard
    safeGet(`${modulo}-dashboard-tab`)?.addEventListener('shown.bs.tab', () => {
        carregarDashboardModulo(modulo);
    });

    // 🆕 Para UNIFORME: sub-abas têm IDs diferentes (uniforme-sub-dashboard-tab, etc)
    if (modulo === 'uniforme') {
        safeGet('uniforme-sub-dashboard-tab')?.addEventListener('shown.bs.tab', () => {
            carregarDashboardModulo(modulo);
        });
        safeGet('uniforme-sub-relatorios-tab')?.addEventListener('shown.bs.tab', () => {
            carregarTurmasFiltroModulo(modulo);
        });
    }

    // Listener dos relatórios
    safeGet(`${modulo}-relatorios-tab`)?.addEventListener('shown.bs.tab', () => {
        carregarTurmasFiltroModulo(modulo);
    });

    // Listener do select tipo relatório
    const selectTipo = safeGet(`${P}TipoRelatorio`);
    if (selectTipo && !selectTipo.dataset.listenerAttached) {
        selectTipo.dataset.listenerAttached = 'true';
        selectTipo.addEventListener('change', () => toggleRelatorioFiltrosModulo(modulo));
    }

    // Filtros da lista
    safeGet(`filtroLista${P}Aluno`)?.addEventListener('input', () => {
        clearTimeout(window[`_timeoutFiltro${P}`]);
        window[`_timeoutFiltro${P}`] = setTimeout(() => carregarListaModulo(modulo, 1), 500);
    });
    safeGet(`filtroLista${P}Turma`)?.addEventListener('change', () => carregarListaModulo(modulo, 1));
    safeGet(`filtroLista${P}Motivo`)?.addEventListener('change', () => carregarListaModulo(modulo, 1));
    safeGet(`filtroLista${P}DataInicio`)?.addEventListener('change', () => carregarListaModulo(modulo, 1));
    safeGet(`filtroLista${P}DataFim`)?.addEventListener('change', () => carregarListaModulo(modulo, 1));
    safeGet(`filtroLista${P}TipoProva`)?.addEventListener('change', () => carregarListaModulo(modulo, 1));
}

window.carregarListaModulo = carregarListaModulo;

window.aplicarFiltrosLista = aplicarFiltrosLista;