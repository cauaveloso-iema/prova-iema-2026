// frontend/js/secretaria/data.js (extraído de secretaria.js)

async function carregarCursosDisponiveis() {
    try {
        const response = await fetch('/api/secretaria/justificativa/cursos', { headers: { 'Authorization': `Bearer ${token}` } });
        const data = await response.json();
        if (data.success && Array.isArray(data.cursos)) {
            cursosDisponiveis = data.cursos;
            popularSelectCursosData();
        }
    } catch (error) { /* silencioso */ }
}

function popularSelectTurmasData() {
    const select = safeGet('filtroDataTurma');
    if (!select) return;
    if (select.options.length > 1) return;
    const valorAtual = select.value;
    select.innerHTML = '<option value="">Todas as turmas</option>';
    turmasDisponiveis.forEach(turma => {
        select.innerHTML += `<option value="${escapeHTML(turma)}">${escapeHTML(turma)}</option>`;
    });
    if (valorAtual) select.value = valorAtual;
}

function popularSelectCursosData() {
    const select = safeGet('filtroDataCurso');
    if (!select) return;
    if (select.options.length > 1) return;
    const valorAtual = select.value;
    select.innerHTML = '<option value="">Todos os cursos</option>';
    cursosDisponiveis.forEach(curso => {
        select.innerHTML += `<option value="${escapeHTML(curso)}">${escapeHTML(curso)}</option>`;
    });
    if (valorAtual) select.value = valorAtual;
}

function limparFiltrosData() {
    ['filtroDataNome', 'filtroDataTurma', 'filtroDataCurso', 'filtroDataMotivo'].forEach(id => {
        const el = safeGet(id); if (el) el.value = '';
    });
    notificar('Filtros limpos', 'info', 1800);
}

// ============================================
// BUSCA POR DATA
// ============================================
// numera as buscas: resposta de uma busca antiga não sobrescreve a mais nova
let ultimaBuscaData = 0;

async function buscarPorData() {
    const dataInicio = safeGet('filtroDataInicio')?.value || '';
    const dataFim = safeGet('filtroDataFim')?.value || dataInicio;
    const turma = safeGet('filtroDataTurma')?.value || '';
    const curso = safeGet('filtroDataCurso')?.value || '';
    const nome = safeGet('filtroDataNome')?.value?.trim() || '';
    const motivo = safeGet('filtroDataMotivo')?.value || '';

    if (!dataInicio) { notificar('Informe a data de início', 'warning'); return; }
    if (dataFim && dataFim < dataInicio) { notificar('Data final não pode ser anterior à inicial', 'warning'); return; }

    const container = safeGet('listaJustificativasData');
    if (!container) return;
    container.innerHTML = `<div class="text-center py-3"><div class="loading-spinner"></div><p>Buscando justificativas...</p></div>`;
    const numeroBusca = ++ultimaBuscaData;

    try {
        const params = new URLSearchParams();
        params.append('dataInicio', dataInicio);
        if (dataFim) params.append('dataFim', dataFim);
        if (turma) params.append('turma', turma);
        if (curso) params.append('curso', curso);
        if (nome) params.append('nome', nome);
        if (motivo) params.append('motivo', motivo);

        const response = await fetch(`/api/secretaria/justificativa/por-data?${params.toString()}`, {
            headers: { 'Authorization': `Bearer ${token}` }, cache: 'no-store'
        });
        const data = await response.json();
        if (numeroBusca !== ultimaBuscaData) return;

        if (!data.success) { container.innerHTML = `<div class="alert alert-danger">Erro ao buscar</div>`; return; }

        resultadosPorData = data.registros || [];
        const countEl = safeGet('countJustificativasData');
        if (countEl) countEl.textContent = data.total || 0;
        const acoes = safeGet('acoesData');
        if (acoes) acoes.style.display = resultadosPorData.length > 0 ? 'flex' : 'none';

        if (resultadosPorData.length === 0) {
            container.innerHTML = `<div class="empty-relatorio" style="padding: 40px 20px;">
                <i class="fas fa-inbox"></i><h5>Nenhuma justificativa encontrada</h5>
                <p>Não há registros no período selecionado com os filtros aplicados.</p></div>`;
            return;
        }

        const porData = {};
        resultadosPorData.forEach(r => {
            const periodoFalta = getPeriodoFaltaFormatado(r);
            const key = periodoFalta || r.dataFormatada || 'Sem data';
            if (!porData[key]) porData[key] = [];
            porData[key].push(r);
        });

        const datasOrdenadas = Object.keys(porData).sort((a, b) => {
            const extrairData = (s) => {
                const match = s.match(/(\d{2})\/(\d{2})\/(\d{4})/);
                if (match) return new Date(`${match[3]}-${match[2]}-${match[1]}`);
                return new Date(0);
            };
            return extrairData(b) - extrairData(a);
        });

        let html = '';
        datasOrdenadas.forEach(dataKey => {
            const registros = porData[dataKey];
            html += `<div class="data-group">
                <div class="data-group-header">
                    <i class="fas fa-calendar-check"></i>
                    <strong>${escapeHTML(dataKey)}</strong>
                    <span class="badge-count-verde">${registros.length}</span>
                </div>
                <div class="justificativas-lista">
                    ${registros.map(j => {
                        const dataFormatada = j.dataFormatada || (j.data ? new Date(j.data).toLocaleDateString('pt-BR') : '-');
                        const tipoProva = getTipoProvaFormatado(j);
                        return `<div class="justificativa-item" data-id="${j.id}" data-registro-id="${j.id}">
                            <div class="justificativa-header-item">
                                <span class="badge-motivo-item">${escapeHTML(j.motivoLabel)}</span>
                                <span class="justificativa-data-item"><i class="fas fa-user-graduate"></i> ${escapeHTML(j.alunoNome)}</span>
                            </div>
                            <div class="justificativa-resp-item">
                                <i class="fas fa-graduation-cap"></i>
                                <span><strong>${escapeHTML(j.alunoTurma || '-')}</strong> 
                                ${j.alunoCurso ? ' • ' + escapeHTML(j.alunoCurso) : ''}</span>
                            </div>
                            ${tipoProva ? `<div class="justificativa-resp-item" style="background: #fef3c7; padding: 4px 8px; border-radius: 6px; margin-top: 4px; font-size: 0.85em;">
                                <i class="fas fa-file-alt" style="color: #92400e;"></i>
                                <span><strong>Tipo:</strong> ${escapeHTML(tipoProva)}</span></div>` : ''}
                            ${j.observacoes ? `<div class="justificativa-obs-item">
                                <i class="fas fa-comment"></i>
                                <span>${escapeHTML(j.observacoes.substring(0, 150))}${j.observacoes.length > 150 ? '...' : ''}</span></div>` : ''}
                            ${j.responsavelNome ? `<div class="justificativa-resp-item">
                                <i class="fas fa-user-shield"></i>
                                <span><strong>${escapeHTML(j.responsavelNome)}</strong></span></div>` : ''}
                            <div class="justificativa-footer-item">
                                <div class="footer-left-check">
                                    <label class="check-visto-wrapper" title="${j.vistoSecretaria ? 'Visto por ' + escapeHTML(j.vistoSecretariaPorNome || '') : 'Marcar como visto'}">
                                        <input type="checkbox" class="check-visto-justificativa" data-id="${j.id}"
                                               ${j.vistoSecretaria ? 'checked' : ''}
                                               onchange="toggleVistoJustificativa('${j.id}', this.checked)">
                                        <span class="check-visto-label">
                                            <i class="fas fa-check-circle"></i>
                                            ${j.vistoSecretaria ? 'Visto' : 'Marcar como visto'}
                                        </span>
                                    </label>
                                </div>
                                <span class="badge-assinatura-item ${j.temAssinatura ? 'assinado' : 'pendente'}">
                                    <i class="fas fa-signature"></i>
                                    ${j.temAssinatura ? 'Assinado' : 'Sem assinatura'}
                                </span>
                                <div class="justificativa-actions-item">
                                    <button class="btn-action-item btn-view-item" onclick="verJustificativa('${j.id}')" title="Visualizar">
                                        <i class="fas fa-eye"></i></button>
                                    <button class="btn-action-item btn-print-item" onclick="imprimirJustificativa('${j.id}')" title="Imprimir">
                                        <i class="fas fa-print"></i></button>
                                </div>
                            </div>
                        </div>`;
                    }).join('')}
                </div>
            </div>`;
        });
        container.innerHTML = html;
    } catch (error) {
        if (numeroBusca !== ultimaBuscaData) return;
        container.innerHTML = `<div class="alert alert-danger">Erro ao buscar</div>`;
    }
}

function exportarCSVData() {
    if (!resultadosPorData || resultadosPorData.length === 0) {
        notificar('⚠️ Nenhum dado para exportar', 'warning');
        return;
    }

    const dataInicio = safeGet('filtroDataInicio')?.value || '';
    const dataFim = safeGet('filtroDataFim')?.value || dataInicio;
    const turma = safeGet('filtroDataTurma')?.value || '';
    const curso = safeGet('filtroDataCurso')?.value || '';
    const nome = safeGet('filtroDataNome')?.value?.trim() || '';
    const motivoSel = safeGet('filtroDataMotivo')?.value || '';

    const colunas = [
        {
            label: 'Data do Registro',
            format: (a) => a.dataFormatada
                || (a.data ? new Date(a.data).toLocaleDateString('pt-BR') : '')
        },
        {
            label: 'Período da Falta',
            format: (a) => getPeriodoFaltaFormatado(a) || ''
        },
        {
            label: 'Tipo de Prova Perdida',
            format: (a) => getTipoProvaFormatado(a) || ''
        },
        {
            label: 'Aluno',
            format: (a) => a.alunoNome || ''
        },
        {
            label: 'Matrícula',
            format: (a) => a.alunoMatricula || ''
        },
        {
            label: 'Turma',
            format: (a) => a.alunoTurma || ''
        },
        {
            label: 'Curso',
            format: (a) => a.alunoCurso || ''
        },
        {
            label: 'Motivo',
            format: (a) => a.motivoLabel || ''
        },
        {
            label: 'Observações',
            format: (a) => a.observacoes || ''
        },
        {
            label: 'Responsável',
            format: (a) => a.responsavelNome || ''
        },
        {
            label: 'CPF Responsável',
            format: (a) => a.responsavelCPF || ''
        },
        {
            label: 'Registrado por',
            format: (a) => a.registradoPorNome || a.registradoPor || ''
        },
        {
            label: 'Visto Secretaria',
            format: (a) => a.vistoSecretaria ? 'Sim' : 'Não'
        }
    ];

    const filtros = [];
    if (dataInicio) filtros.push({ label: 'Data início', valor: dataInicio });
    if (dataFim && dataFim !== dataInicio) filtros.push({ label: 'Data fim', valor: dataFim });
    if (turma) filtros.push({ label: 'Turma', valor: turma });
    if (curso) filtros.push({ label: 'Curso', valor: curso });
    if (nome) filtros.push({ label: 'Nome', valor: nome });
    if (motivoSel) filtros.push({ label: 'Motivo', valor: getMotivoLabel(motivoSel) || motivoSel });

    const ok = gerarBaixarCSV({
        titulo: 'Justificativas por Data',
        subtitulo: 'Consulta por período',
        setor: 'Secretaria',
        colunas,
        registros: resultadosPorData,
        filtros,
        metricas: {
            'Total de justificativas': resultadosPorData.length
        },
        nomeArquivo: 'justificativas-por-data',
        observacoes: `${resultadosPorData.length} justificativa(s) no período`
    });

    if (ok) {
        notificar('✅ CSV exportado com sucesso!', 'success');
    }
}

function exportarPDFData() {
    if (!resultadosPorData || resultadosPorData.length === 0) { notificar('Nenhum dado para exportar', 'warning'); return; }
    const dataInicio = safeGet('filtroDataInicio')?.value || '';
    const dataFim = safeGet('filtroDataFim')?.value || dataInicio;
    const turma = safeGet('filtroDataTurma')?.value || 'Todas';
    const curso = safeGet('filtroDataCurso')?.value || 'Todos';
    const nome = safeGet('filtroDataNome')?.value?.trim() || '';
    const motivo = safeGet('filtroDataMotivo')?.value || 'Todos';
    const fmtBR = (s) => { if (!s) return '-'; const [y, m, d] = s.split('-'); return `${d}/${m}/${y}`; };
    const logo = '/uploads/logo-iema.png';
    const carimbo = '/icons/assinatura_secretaria.ico';
    const dataGeracao = new Date().toLocaleString('pt-BR');

    const html = `<!DOCTYPE html>
    <html lang="pt-BR">
    <head>
        <meta charset="UTF-8">
        <title>Justificativas por Data</title>
        <style>
            @page { size: A4 portrait; margin: 10mm; }
            * { box-sizing: border-box; margin: 0; padding: 0; }
            body { font-family: 'Times New Roman', serif; font-size: 10pt; line-height: 1.3; }
            .header { text-align: center; border-bottom: 1.5px solid #000; padding-bottom: 5px; margin-bottom: 10px; }
            .header img { max-height: 16mm; object-fit: contain; display: block; margin: 0 auto 3px; }
            .header h1 { font-size: 12pt; text-transform: uppercase; }
            .header p { font-size: 9pt; margin-top: 3px; }
            .titulo { text-align: center; font-size: 12pt; font-weight: bold; background: #d1fae5; padding: 6px; border: 1.5px solid #000; margin: 10px 0; text-transform: uppercase; }
            .filtros { text-align: center; font-size: 9pt; margin-bottom: 12px; color: #333; }
            .filtros span { margin: 0 10px; display: inline-block; }
            table { width: 100%; border-collapse: collapse; font-size: 8.5pt; }
            th { background: #10b981; color: white; padding: 5px; text-align: left; border: 1px solid #059669; }
            td { padding: 4px 5px; border: 1px solid #ccc; vertical-align: top; }
            tr:nth-child(even) { background: #f5f5f5; }
            .assinaturas { display: flex; justify-content: center; margin-top: 30px; }
            .assinatura { flex: 0 0 60%; text-align: center; }
            .assinatura-container { position: relative; border-bottom: 1px solid #000; min-height: 15mm; display: flex; align-items: flex-end; justify-content: center; }
            .carimbo-overlay { position: absolute; bottom: 1mm; left: 50%; transform: translateX(-50%); max-height: 15mm; max-width: 55mm; opacity: 0.9; }
            .assinatura-linha { padding-top: 3px; font-size: 9pt; }
            .footer { text-align: center; margin-top: 15px; padding-top: 5px; border-top: 1px solid #ccc; font-size: 7.5pt; color: #555; }
            .btn-print { display: block; margin: 15px auto; padding: 10px 24px; background: #10b981; color: white; border: none; border-radius: 6px; font-weight: bold; cursor: pointer; font-family: Arial; }
            @media print { .no-print { display: none !important; } }
        </style>
    </head>
    <body>
        <button class="btn-print no-print" onclick="window.print()">🖨️ Imprimir</button>
        <div class="header">
            <img src="${logo}" alt="IEMA" onerror="this.style.display='none'">
            <h1>IEMA Pleno: São Luís - Centro</h1>
            <p>Sistema de Atendimentos — Secretaria</p>
        </div>
        <div class="titulo">📋 Justificativas por Data</div>
        <div class="filtros">
            <span><strong>Período:</strong> ${fmtBR(dataInicio)}${dataFim && dataFim !== dataInicio ? ' a ' + fmtBR(dataFim) : ''}</span>
            <span><strong>Turma:</strong> ${escapeHTML(turma)}</span>
            <span><strong>Curso:</strong> ${escapeHTML(curso)}</span>
            ${nome ? `<span><strong>Nome:</strong> ${escapeHTML(nome)}</span>` : ''}
            <span><strong>Motivo:</strong> ${escapeHTML(motivo)}</span>
            <span><strong>Total:</strong> ${resultadosPorData.length}</span>
        </div>
        <table>
            <thead><tr>
                <th style="width:70px;">Data Reg.</th>
                <th style="width:90px;">Período Falta</th>
                <th style="width:70px;">Tipo Prova</th>
                <th>Aluno</th>
                <th style="width:60px;">Turma</th>
                <th style="width:100px;">Motivo</th>
                <th>Observações</th>
                <th style="width:40px;">Visto</th>
            </tr></thead>
            <tbody>
                ${resultadosPorData.map(a => {
                    const periodoFalta = getPeriodoFaltaFormatado(a) || '-';
                    const tipoProva = getTipoProvaFormatado(a) || '-';
                    return `<tr>
                        <td>${a.dataFormatada || '-'}</td>
                        <td><strong style="color: #1e3c72;">${escapeHTML(periodoFalta)}</strong></td>
                        <td>${escapeHTML(tipoProva)}</td>
                        <td><strong>${escapeHTML(a.alunoNome || '')}</strong><br><small>${escapeHTML(a.alunoMatricula || '')}</small></td>
                        <td>${escapeHTML(a.alunoTurma || '-')}</td>
                        <td>${escapeHTML(a.motivoLabel || '')}</td>
                        <td>${escapeHTML((a.observacoes || '').substring(0, 100))}</td>
                        <td style="text-align:center; font-weight:bold; color:${a.vistoSecretaria ? '#10b981' : '#999'};">${a.vistoSecretaria ? '✓' : '—'}</td>
                    </tr>`;
                }).join('')}
            </tbody>
        </table>
        <div class="assinaturas">
            <div class="assinatura">
                <div class="assinatura-container">
                    <img class="carimbo-overlay" src="${carimbo}" alt="Carimbo" onerror="this.style.display='none'">
                </div>
                <div class="assinatura-linha">Secretaria</div>
            </div>
        </div>
        <div class="footer"><p>Relatório gerado em <strong>${dataGeracao}</strong> — EducaPleno — Secretaria</p></div>
    </body>
    </html>`;
    const win = window.open('', '_blank');
    win.document.write(html);
    win.document.close();
    win.onload = () => setTimeout(() => win.print(), 500);
}

// ============================================
// BLOQUEIO DO BOTÃO DE BUSCA (evita cliques e requisições repetidas)
// ============================================
(function () {
    const original = buscarPorData;
    const emAndamento = {};
    let buscando = 0;
    let conteudo = '';

    function travarBotoes(travar) {
        const botao = document.getElementById('btnBuscarPorData');
        if (botao) {
            if (travar) conteudo = botao.innerHTML;
            botao.disabled = travar;
            botao.innerHTML = travar ? '<i class="fas fa-spinner fa-spin"></i> Aguarde...' : conteudo;
        }
        // durante a busca, CSV e PDF ficam desativados
        document.querySelectorAll('#acoesData button').forEach(b => { b.disabled = travar; });
    }

    // a chave inclui os filtros: repetir a mesma busca (clique ou Enter) não faz nova requisição
    buscarPorData = function () {
        const id = JSON.stringify(['DataInicio', 'DataFim', 'DataTurma', 'DataCurso', 'DataNome', 'DataMotivo']
            .map(c => safeGet('filtro' + c)?.value || ''));
        if (emAndamento[id]?.numero === ultimaBuscaData) return emAndamento[id].promessa;

        if (buscando++ === 0) travarBotoes(true);
        const resultado = original();
        const pedido = { numero: ultimaBuscaData };
        pedido.promessa = Promise.all([resultado, new Promise(resolve => setTimeout(resolve, 1500))])
            .then(() => {})
            .finally(() => {
                if (emAndamento[id] === pedido) delete emAndamento[id];
                if (--buscando === 0) travarBotoes(false);
            });
        emAndamento[id] = pedido;
        return pedido.promessa;
    };
})();