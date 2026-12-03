// frontend/js/supervisao/tipos-tarefa.js (extraído de supervisao.js)

// ============================================================================
// 🆕 MULTI-TIPO DE TAREFA — SELEÇÃO MÚLTIPLA UNIFICADA
// ============================================================================
function toggleTipoTarefa(tipo) {
    if (!tipo) return;

    const idx = __tiposSelecionados.indexOf(tipo);
    if (idx >= 0) __tiposSelecionados.splice(idx, 1);
    else __tiposSelecionados.push(tipo);

    document.querySelectorAll('.tipo-card').forEach(c => {
        const t = c.getAttribute('data-tipo');
        if (__tiposSelecionados.includes(t)) c.classList.add('selected');
        else c.classList.remove('selected');
    });

    tipoTarefaSelecionado = __tiposSelecionados[0] || null;
    const hidden = safeGet('tipoTarefaSelecionado');
    if (hidden) hidden.value = __tiposSelecionados.join(',');

    renderizarCamposEspecificosMultiplos();
}

function selecionarTipo(tipo) {
    toggleTipoTarefa(tipo);
}

function renderizarCamposEspecificosMultiplos() {
    const container = safeGet('camposEspecificos');
    if (!container) return;

    if (__tiposSelecionados.length === 0) {
        container.innerHTML = '';
        return;
    }

    const blocos = __tiposSelecionados.map(tipo => {
        const label = TIPO_LABELS[tipo] || tipo;
        let htmlTipo = '';

        switch (tipo) {
            case 'advertencia_verbal':
            case 'advertencia_escrita':
                htmlTipo = `
                    <div class="mb-3">
                        <label class="form-label">Testemunhas (separadas por vírgula)</label>
                        <input type="text" id="detalheTestemunhas_${tipo}" class="form-control" placeholder="Ex: Prof. João, Coord. Maria" data-detalhe-key="testemunhas">
                    </div>
                    <div class="mb-3">
                        <label class="form-label">Descrição detalhada do ocorrido</label>
                        <textarea id="detalheDescricaoOcorrido_${tipo}" class="form-control" rows="2" data-detalhe-key="descricaoOcorrido"></textarea>
                    </div>`;
                break;
            case 'atendimento_responsavel':
                htmlTipo = `
                    <div class="row">
                        <div class="col-md-6 mb-3">
                            <label class="form-label">Nome do Responsável</label>
                            <input type="text" id="detalheNomeResponsavel_${tipo}" class="form-control" data-detalhe-key="nomeResponsavel">
                        </div>
                        <div class="col-md-6 mb-3">
                            <label class="form-label">Parentesco</label>
                            <input type="text" id="detalheParentesco_${tipo}" class="form-control" data-detalhe-key="parentescoResponsavel">
                        </div>
                    </div>
                    <div class="row">
                        <div class="col-md-6 mb-3">
                            <label class="form-label">Telefone</label>
                            <input type="text" id="detalheTelefone_${tipo}" class="form-control" data-detalhe-key="telefoneResponsavel">
                        </div>
                        <div class="col-md-6 mb-3">
                            <label class="form-label">Compareceu?</label>
                            <select id="detalheCompareceu_${tipo}" class="form-select" data-detalhe-key="compareceu">
                                <option value="true">Sim</option>
                                <option value="false">Não</option>
                            </select>
                        </div>
                    </div>`;
                break;
            case 'atendimento_professor':
                htmlTipo = `
                    <div class="row">
                        <div class="col-md-6 mb-3">
                            <label class="form-label">Nome do Professor</label>
                            <input type="text" id="detalheNomeProfessor_${tipo}" class="form-control" data-detalhe-key="nomeProfessor">
                        </div>
                        <div class="col-md-6 mb-3">
                            <label class="form-label">Disciplina</label>
                            <input type="text" id="detalheDisciplina_${tipo}" class="form-control" data-detalhe-key="disciplina">
                        </div>
                    </div>`;
                break;
            case 'suspensao':
                htmlTipo = `
                    <div class="row">
                        <div class="col-md-4 mb-3">
                            <label class="form-label">Data Início</label>
                            <input type="date" id="detalheDataInicioSuspensao_${tipo}" class="form-control" data-detalhe-key="dataInicioSuspensao">
                        </div>
                        <div class="col-md-4 mb-3">
                            <label class="form-label">Data Fim</label>
                            <input type="date" id="detalheDataFimSuspensao_${tipo}" class="form-control" data-detalhe-key="dataFimSuspensao">
                        </div>
                        <div class="col-md-4 mb-3">
                            <label class="form-label">Total de Dias</label>
                            <input type="number" id="detalheDiasSuspensao_${tipo}" class="form-control" min="1" data-detalhe-key="diasSuspensao">
                        </div>
                    </div>`;
                break;
            case 'encaminhamento':
                htmlTipo = `
                    <div class="mb-3">
                        <label class="form-label">Encaminhado para</label>
                        <select id="detalheEncaminhadoPara_${tipo}" class="form-select" data-detalhe-key="encaminhadoPara">
                            <option value="">Selecione...</option>
                            <option value="Psicólogo">Psicólogo</option>
                            <option value="Assistente Social">Assistente Social</option>
                            <option value="Psiquiatra">Psiquiatra</option>
                            <option value="Conselho Tutelar">Conselho Tutelar</option>
                            <option value="Outro">Outro</option>
                        </select>
                    </div>
                    <div class="mb-3">
                        <label class="form-label">Motivo do Encaminhamento</label>
                        <textarea id="detalheMotivoEncaminhamento_${tipo}" class="form-control" rows="2" data-detalhe-key="motivoEncaminhamento"></textarea>
                    </div>
                    <div class="mb-3">
                        <label class="form-label">Agendado para</label>
                        <input type="date" id="detalheAgendadoPara_${tipo}" class="form-control" data-detalhe-key="agendadoPara">
                    </div>`;
                break;
            case 'outros':
                htmlTipo = `
                    <div class="mb-3">
                        <label class="form-label">Especifique o Tipo de Tarefa <span class="text-danger">*</span></label>
                        <input type="text" id="detalheTipoTarefaOutros_${tipo}" class="form-control" placeholder="Descreva o tipo..." data-detalhe-key="tipoTarefaOutros">
                    </div>`;
                break;
            default:
                htmlTipo = '';
        }

        if (!htmlTipo) return '';

        return `
            <div class="bloco-tipo-especifico" data-tipo-bloco="${tipo}">
                <div class="bloco-tipo-header"><i class="fas fa-tag"></i> ${escapeHTML(label)}</div>
                <div class="bloco-tipo-body">${htmlTipo}</div>
            </div>`;
    }).filter(Boolean);

    const htmlExtras = `
        <div class="mt-3">
            <div class="mb-3">
                <label class="form-label">Providências Tomadas</label>
                <textarea id="detalheProvidencias" class="form-control" rows="2" placeholder="O que já foi feito..."></textarea>
            </div>
            <div class="mb-3">
                <label class="form-label">Próximos Passos</label>
                <textarea id="detalheProximosPassos" class="form-control" rows="2" placeholder="O que será feito..."></textarea>
            </div>
        </div>`;

    container.innerHTML = blocos.join('') + htmlExtras;
}

function coletarDetalhes() {
    const detalhes = {};
    document.querySelectorAll('[data-detalhe-key]').forEach(el => {
        const key = el.getAttribute('data-detalhe-key');
        const val = el.value;
        if (!val) return;

        if (key === 'compareceu') detalhes.compareceu = val === 'true';
        else if (key === 'diasSuspensao') {
            const n = parseInt(val);
            if (!isNaN(n) && n > 0) detalhes.diasSuspensao = n;
        }
        else if (['dataInicioSuspensao', 'dataFimSuspensao', 'agendadoPara'].includes(key)) detalhes[key] = new Date(val);
        else if (key === 'testemunhas') detalhes.testemunhas = val.split(',').map(t => t.trim()).filter(t => t.length > 0);
        else detalhes[key] = val.trim();
    });

    const prov = safeGet('detalheProvidencias');
    if (prov && prov.value.trim()) detalhes.providenciasTomadas = prov.value.trim();
    const prox = safeGet('detalheProximosPassos');
    if (prox && prox.value.trim()) detalhes.proximosPassos = prox.value.trim();

    return detalhes;
}

function preencherCamposEspecificosEdicao(tipos, detalhes) {
    __tiposSelecionados = Array.isArray(tipos) ? [...tipos] : [];
    tipoTarefaSelecionado = __tiposSelecionados[0] || null;

    document.querySelectorAll('#editTiposGrid .tipo-card').forEach(c => {
        const t = c.getAttribute('data-tipo');
        if (__tiposSelecionados.includes(t)) c.classList.add('selected');
        else c.classList.remove('selected');
    });

    renderizarCamposEspecificosEdicao();
    if (!detalhes) return;

    const preencherTodos = (key, valorFormatado) => {
        const els = document.querySelectorAll(`#editCamposEspecificos [data-detalhe-key="${key}"]`);
        els.forEach(el => { el.value = valorFormatado; });
    };

    Object.entries(detalhes).forEach(([detKey, valor]) => {
        if (valor === undefined || valor === null || valor === '') return;
        if (detKey === 'tiposTarefaAdicionais') return;

        let valorFormatado = valor;
        if (Array.isArray(valor)) valorFormatado = valor.join(', ');
        else if (typeof valor === 'boolean') valorFormatado = valor ? 'true' : 'false';
        else if (['dataInicioSuspensao', 'dataFimSuspensao', 'agendadoPara'].includes(detKey)) {
            try {
                const d = new Date(valor);
                if (!isNaN(d.getTime())) valorFormatado = d.toISOString().split('T')[0];
                else return;
            } catch(e){ return; }
        }
        preencherTodos(detKey, valorFormatado);
    });

    const prov = safeGet('editDetalheProvidencias');
    if (prov && detalhes.providenciasTomadas) prov.value = detalhes.providenciasTomadas;
    const prox = safeGet('editDetalheProximosPassos');
    if (prox && detalhes.proximosPassos) prox.value = detalhes.proximosPassos;
}

function getIconePorTipo(tipo) {
    const icones = {
        'advertencia_verbal': 'fa-comment-dots',
        'advertencia_escrita': 'fa-file-signature',
        'atendimento_aluno': 'fa-user-graduate',
        'atendimento_responsavel': 'fa-users',
        'atendimento_professor': 'fa-chalkboard-teacher',
        'suspensao': 'fa-ban',
        'encaminhamento': 'fa-share',
        'outros': 'fa-ellipsis-h'
    };
    return icones[tipo] || 'fa-tag';
}

function toggleTipoTarefaEdicao(tipo) {
    if (!tipo) return;
    const valoresAtuais = coletarValoresAtuaisEdicao();

    const idx = __tiposSelecionados.indexOf(tipo);
    if (idx >= 0) __tiposSelecionados.splice(idx, 1);
    else __tiposSelecionados.push(tipo);

    document.querySelectorAll('#editTiposGrid .tipo-card').forEach(c => {
        const t = c.getAttribute('data-tipo');
        if (__tiposSelecionados.includes(t)) c.classList.add('selected');
        else c.classList.remove('selected');
    });

    const hidden = safeGet('editTiposSelecionados');
    if (hidden) hidden.value = __tiposSelecionados.join(',');

    renderizarCamposEspecificosEdicao();
    restaurarValoresEdicao(valoresAtuais);
}

function coletarValoresAtuaisEdicao() {
    const valores = {};
    document.querySelectorAll('#editCamposEspecificos [data-detalhe-key]').forEach(el => {
        const key = el.getAttribute('data-detalhe-key');
        if (valores[key] !== undefined && valores[key] !== '') return;
        if (el.value) valores[key] = el.value;
    });
    const prov = safeGet('editDetalheProvidencias');
    if (prov && prov.value) valores.__providencias = prov.value;
    const prox = safeGet('editDetalheProximosPassos');
    if (prox && prox.value) valores.__proximosPassos = prox.value;
    return valores;
}

function restaurarValoresEdicao(valores) {
    if (!valores || Object.keys(valores).length === 0) return;

    Object.entries(valores).forEach(([key, val]) => {
        if (key === '__providencias') {
            const el = safeGet('editDetalheProvidencias');
            if (el) el.value = val;
            return;
        }
        if (key === '__proximosPassos') {
            const el = safeGet('editDetalheProximosPassos');
            if (el) el.value = val;
            return;
        }
        document.querySelectorAll(`#editCamposEspecificos [data-detalhe-key="${key}"]`).forEach(el => {
            el.value = val;
        });
    });
}

function renderizarCamposEspecificosEdicao() {
    const container = safeGet('editCamposEspecificos');
    if (!container) return;

    if (__tiposSelecionados.length === 0) {
        container.innerHTML = '';
        return;
    }

    const blocos = __tiposSelecionados.map(tipo => {
        const label = TIPO_LABELS[tipo] || tipo;
        let htmlTipo = '';

        switch (tipo) {
            case 'advertencia_verbal':
            case 'advertencia_escrita':
                htmlTipo = `
                    <div class="mb-3">
                        <label class="form-label">Testemunhas (separadas por vírgula)</label>
                        <input type="text" id="editDetalheTestemunhas_${tipo}" class="form-control" data-detalhe-key="testemunhas">
                    </div>
                    <div class="mb-3">
                        <label class="form-label">Descrição detalhada do ocorrido</label>
                        <textarea id="editDetalheDescricaoOcorrido_${tipo}" class="form-control" rows="2" data-detalhe-key="descricaoOcorrido"></textarea>
                    </div>`;
                break;
            case 'atendimento_responsavel':
                htmlTipo = `
                    <div class="row">
                        <div class="col-md-6 mb-3">
                            <label class="form-label">Nome do Responsável</label>
                            <input type="text" id="editDetalheNomeResponsavel_${tipo}" class="form-control" data-detalhe-key="nomeResponsavel">
                        </div>
                        <div class="col-md-6 mb-3">
                            <label class="form-label">Parentesco</label>
                            <input type="text" id="editDetalheParentesco_${tipo}" class="form-control" data-detalhe-key="parentescoResponsavel">
                        </div>
                    </div>
                    <div class="row">
                        <div class="col-md-6 mb-3">
                            <label class="form-label">Telefone</label>
                            <input type="text" id="editDetalheTelefone_${tipo}" class="form-control" data-detalhe-key="telefoneResponsavel">
                        </div>
                        <div class="col-md-6 mb-3">
                            <label class="form-label">Compareceu?</label>
                            <select id="editDetalheCompareceu_${tipo}" class="form-select" data-detalhe-key="compareceu">
                                <option value="true">Sim</option>
                                <option value="false">Não</option>
                            </select>
                        </div>
                    </div>`;
                break;
            case 'atendimento_professor':
                htmlTipo = `
                    <div class="row">
                        <div class="col-md-6 mb-3">
                            <label class="form-label">Nome do Professor</label>
                            <input type="text" id="editDetalheNomeProfessor_${tipo}" class="form-control" data-detalhe-key="nomeProfessor">
                        </div>
                        <div class="col-md-6 mb-3">
                            <label class="form-label">Disciplina</label>
                            <input type="text" id="editDetalheDisciplina_${tipo}" class="form-control" data-detalhe-key="disciplina">
                        </div>
                    </div>`;
                break;
            case 'suspensao':
                htmlTipo = `
                    <div class="row">
                        <div class="col-md-4 mb-3">
                            <label class="form-label">Data Início</label>
                            <input type="date" id="editDetalheDataInicioSuspensao_${tipo}" class="form-control" data-detalhe-key="dataInicioSuspensao">
                        </div>
                        <div class="col-md-4 mb-3">
                            <label class="form-label">Data Fim</label>
                            <input type="date" id="editDetalheDataFimSuspensao_${tipo}" class="form-control" data-detalhe-key="dataFimSuspensao">
                        </div>
                        <div class="col-md-4 mb-3">
                            <label class="form-label">Total de Dias</label>
                            <input type="number" id="editDetalheDiasSuspensao_${tipo}" class="form-control" min="1" data-detalhe-key="diasSuspensao">
                        </div>
                    </div>`;
                break;
            case 'encaminhamento':
                htmlTipo = `
                    <div class="mb-3">
                        <label class="form-label">Encaminhado para</label>
                        <select id="editDetalheEncaminhadoPara_${tipo}" class="form-select" data-detalhe-key="encaminhadoPara">
                            <option value="">Selecione...</option>
                            <option value="Psicólogo">Psicólogo</option>
                            <option value="Assistente Social">Assistente Social</option>
                            <option value="Psiquiatra">Psiquiatra</option>
                            <option value="Conselho Tutelar">Conselho Tutelar</option>
                            <option value="Outro">Outro</option>
                        </select>
                    </div>
                    <div class="mb-3">
                        <label class="form-label">Motivo do Encaminhamento</label>
                        <textarea id="editDetalheMotivoEncaminhamento_${tipo}" class="form-control" rows="2" data-detalhe-key="motivoEncaminhamento"></textarea>
                    </div>
                    <div class="mb-3">
                        <label class="form-label">Agendado para</label>
                        <input type="date" id="editDetalheAgendadoPara_${tipo}" class="form-control" data-detalhe-key="agendadoPara">
                    </div>`;
                break;
            case 'outros':
                htmlTipo = `
                    <div class="mb-3">
                        <label class="form-label">Especifique o Tipo de Tarefa</label>
                        <input type="text" id="editDetalheTipoTarefaOutros_${tipo}" class="form-control" data-detalhe-key="tipoTarefaOutros">
                    </div>`;
                break;
            default:
                htmlTipo = '';
        }

        if (!htmlTipo) return '';

        return `
            <div class="bloco-tipo-especifico" data-tipo-bloco="${tipo}">
                <div class="bloco-tipo-header"><i class="fas fa-tag"></i> ${escapeHTML(label)}</div>
                <div class="bloco-tipo-body">${htmlTipo}</div>
            </div>`;
    }).filter(Boolean);

    const htmlExtras = `
        <div class="mt-3">
            <div class="mb-3">
                <label class="form-label">Providências Tomadas</label>
                <textarea id="editDetalheProvidencias" class="form-control" rows="2"></textarea>
            </div>
            <div class="mb-3">
                <label class="form-label">Próximos Passos</label>
                <textarea id="editDetalheProximosPassos" class="form-control" rows="2"></textarea>
            </div>
        </div>`;

    container.innerHTML = blocos.join('') + htmlExtras;
}

function coletarDetalhesEdicao() {
    const detalhes = {};
    document.querySelectorAll('#editCamposEspecificos [data-detalhe-key]').forEach(el => {
        const key = el.getAttribute('data-detalhe-key');
        const val = el.value;

        if (key === 'compareceu') {
            if (val === 'true' || val === 'false') detalhes.compareceu = val === 'true';
            return;
        }
        if (!val || !String(val).trim()) return;

        if (key === 'diasSuspensao') {
            const n = parseInt(val);
            if (!isNaN(n) && n > 0) detalhes.diasSuspensao = n;
        }
        else if (['dataInicioSuspensao', 'dataFimSuspensao', 'agendadoPara'].includes(key)) detalhes[key] = new Date(val);
        else if (key === 'testemunhas') detalhes.testemunhas = val.split(',').map(t => t.trim()).filter(t => t.length > 0);
        else detalhes[key] = val.trim();
    });

    const prov = safeGet('editDetalheProvidencias');
    if (prov && prov.value.trim()) detalhes.providenciasTomadas = prov.value.trim();
    const prox = safeGet('editDetalheProximosPassos');
    if (prox && prox.value.trim()) detalhes.proximosPassos = prox.value.trim();
    return detalhes;
}

// ============================================================================
// EXPORTAR FUNÇÕES GLOBAIS
// ============================================================================
window.selecionarTipo = selecionarTipo;

window.toggleTipoTarefa = toggleTipoTarefa;

window.toggleTipoTarefaEdicao = toggleTipoTarefaEdicao;
