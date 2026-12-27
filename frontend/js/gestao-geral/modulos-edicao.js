// frontend/js/gestao-geral/modulos-edicao.js (extraído de gestao-geral.js)

// ============================================
// ✏️ EDITAR MÓDULO
// ============================================
async function abrirEditarModulo(modulo, id) {
    if (!modulo || !id) return;

    const cfg = getCfg(modulo);

    try {
        const r = await fetch(`/api/gestao-geral/autorizacao/${id}`, {
            headers: { 'Authorization': `Bearer ${token}` }
        });
        const d = await r.json();

        if (!d.success || !d.autorizacao) {
            notificar('Erro ao carregar registro');
            return;
        }

        const a = d.autorizacao;
        const old = safeGet('modalEditarModulo');
        if (old) old.remove();

        const motivos = getMotivosPorTipo(cfg.tipo);
        const motivosOptions = motivos.map(m =>
            `<option value="${m.valor}" ${a.motivo === m.valor ? 'selected' : ''}>${m.label}</option>`
        ).join('');

        let dataInput = '';
        if (a.data) {
            dataInput = getDataLocalISO(new Date(a.data));
        }
        
        let periodoInicioInput = '';
        let periodoFimInput = '';
        if (a.periodoFaltaInicio) periodoInicioInput = getDataLocalISO(new Date(a.periodoFaltaInicio));
        if (a.periodoFaltaFim) periodoFimInput = getDataLocalISO(new Date(a.periodoFaltaFim));

        let uniformeInicioInput = '';
        let uniformeFimInput = '';
        if (a.uniformePeriodoInicio) uniformeInicioInput = getDataLocalISO(new Date(a.uniformePeriodoInicio));
        if (a.uniformePeriodoFim) uniformeFimInput = getDataLocalISO(new Date(a.uniformePeriodoFim));

        // 🆕 Entrada/Saída (Autorização)
        let dataEntradaInput = '';
        let dataSaidaInput = '';
        if (a.dataEntrada) dataEntradaInput = getDataLocalISO(new Date(a.dataEntrada));
        if (a.dataSaida) dataSaidaInput = getDataLocalISO(new Date(a.dataSaida));
        
        const mostrarPeriodoFalta = cfg.tipo === 'justificativa' || cfg.tipo === 'segunda_chamada';
        const mostrarTipoProva = cfg.tipo === 'segunda_chamada';
        const mostraUniforme = cfg.tipo === 'uniforme';
        const mostraEntradaSaida = cfg.tipo === 'autorizacao';
        
        const cpfObrigatorio = cfg.tipo === 'justificativa' || cfg.tipo === 'segunda_chamada';
        const cpfLabelHTML = cpfObrigatorio
            ? 'CPF <span class="text-danger">*</span>'
            : 'CPF <small class="text-muted">(opcional)</small>';
        
        // 🆕 BLOCO DE DATA PARA AUTORIZAÇÃO (Apenas Registro, Entrada e Saída)
        const blocoDataAutorizacao = mostraEntradaSaida ? `
            <div class="row mb-3">
                <div class="col-md-4 mb-3">
                    <label class="form-label">Data do Registro</label>
                    <input type="date" id="editModuloData" class="form-control" value="${dataInput}" disabled style="background-color: #e9ecef;">
                    <small class="text-muted">Data em que foi cadastrado</small>
                </div>
                <div class="col-md-4 mb-3">
                    <label class="form-label"><i class="fas fa-sign-in-alt text-success"></i> Data de Entrada</label>
                    <input type="date" id="editModuloDataEntrada" class="form-control" value="${dataEntradaInput}">
                </div>
                <div class="col-md-4 mb-3">
                    <label class="form-label"><i class="fas fa-sign-out-alt text-danger"></i> Data de Saída</label>
                    <input type="date" id="editModuloDataSaida" class="form-control" value="${dataSaidaInput}">
                </div>
            </div>
            <div class="row mb-3">
                <div class="col-md-6 mb-3">
                    <label class="form-label">Horário de Entrada</label>
                    <input type="time" id="editModuloHorarioEntrada" class="form-control" value="${a.horarioEntrada || ''}">
                </div>
                <div class="col-md-6 mb-3">
                    <label class="form-label">Horário de Saída</label>
                    <input type="time" id="editModuloHorarioSaida" class="form-control" value="${a.horarioSaida || ''}">
                </div>
            </div>
        ` : '';

        // Bloco para Justificativa / 2ª Chamada
        const blocoPeriodoFalta = mostrarPeriodoFalta ? `
            <div class="row">
                <div class="col-md-4 mb-3">
                    <label class="form-label">Data da Falta (Início) <span class="text-danger">*</span></label>
                    <input type="date" id="editModuloPeriodoFaltaInicio" class="form-control" value="${periodoInicioInput}" required>
                </div>
                <div class="col-md-4 mb-3">
                    <label class="form-label">Data da Falta (Fim)</label>
                    <input type="date" id="editModuloPeriodoFaltaFim" class="form-control" value="${periodoFimInput}">
                    <small class="text-muted">Deixe vazio se for 1 dia só</small>
                </div>
                <div class="col-md-4 mb-3">
                    <label class="form-label">Data do Registro</label>
                    <input type="date" id="editModuloData" class="form-control" value="${dataInput}" disabled style="background-color: #e9ecef;">
                </div>
            </div>
        ` : mostraUniforme ? `
            <div class="row">
                <div class="col-md-4 mb-3">
                    <label class="form-label">Início do Uniforme <span class="text-danger">*</span></label>
                    <input type="date" id="editModuloUniformeInicio" class="form-control" value="${uniformeInicioInput}" required>
                </div>
                <div class="col-md-4 mb-3">
                    <label class="form-label">Término do Uniforme <span class="text-danger">*</span></label>
                    <input type="date" id="editModuloUniformeFim" class="form-control" value="${uniformeFimInput}" required>
                </div>
                <div class="col-md-4 mb-3">
                    <label class="form-label">Data do Registro</label>
                    <input type="date" id="editModuloData" class="form-control" value="${dataInput}" disabled style="background-color: #e9ecef;">
                </div>
            </div>
        ` : '';
        
        const blocoTipoProva = mostrarTipoProva ? `
            <div class="mb-3">
                <label class="form-label">Tipo de Prova Perdida <span class="text-danger">*</span></label>
                <select id="editModuloTipoProva" class="form-select" onchange="toggleEditTipoProvaOutros()">
                    <option value="">Selecione...</option>
                    <option value="AV1" ${a.tipoProvaPerdida === 'AV1' ? 'selected' : ''}>AV1</option>
                    <option value="AV2" ${a.tipoProvaPerdida === 'AV2' ? 'selected' : ''}>AV2</option>
                    <option value="AV3" ${a.tipoProvaPerdida === 'AV3' ? 'selected' : ''}>AV3</option>
                    <option value="AV4" ${a.tipoProvaPerdida === 'AV4' ? 'selected' : ''}>AV4</option>
                    <option value="Recuperação" ${a.tipoProvaPerdida === 'Recuperação' ? 'selected' : ''}>Recuperação</option>
                    <option value="Outros" ${a.tipoProvaPerdida === 'Outros' ? 'selected' : ''}>Outros</option>
                </select>
            </div>
            <div id="editCampoTipoProvaOutros" style="display: ${a.tipoProvaPerdida === 'Outros' ? 'block' : 'none'};">
                <div class="mb-3">
                    <label class="form-label">Especifique o Tipo de Prova</label>
                    <input type="text" id="editModuloTipoProvaOutros" class="form-control" value="${escapeHTML(a.tipoProvaPerdidaOutros || '')}">
                </div>
            </div>
            <div class="mb-3">
                <label class="form-label">Período da Prova <span class="text-danger">*</span></label>
                <select id="editModuloPeriodoProva" class="form-select">
                    <option value="">Selecione...</option>
                    <option value="1º Período" ${a.periodoProva === '1º Período' ? 'selected' : ''}>1º Período</option>
                    <option value="2º Período" ${a.periodoProva === '2º Período' ? 'selected' : ''}>2º Período</option>
                    <option value="3º Período" ${a.periodoProva === '3º Período' ? 'selected' : ''}>3º Período</option>
                    <option value="4º Período" ${a.periodoProva === '4º Período' ? 'selected' : ''}>4º Período</option>
                </select>
            </div>
        ` : '';

        const modalHtml = `
            <div class="modal fade" id="modalEditarModulo" tabindex="-1">
                <div class="modal-dialog modal-lg modal-dialog-scrollable">
                    <div class="modal-content">
                        <div class="modal-header" style="background: linear-gradient(135deg, #1e3c72, #2a5298); color: white;">
                            <h5 class="modal-title">
                                <i class="fas fa-edit"></i> Editar ${cfg.nomeAmigavel}
                            </h5>
                            <button type="button" class="btn-close btn-close-white" data-bs-dismiss="modal"></button>
                        </div>
                        <div class="modal-body">
                            <input type="hidden" id="editModuloId" value="${a.id}">
                            <input type="hidden" id="editModuloTipo" value="${modulo}">

                            <div style="display: flex; align-items: center; gap: 12px; padding: 12px; background: #eef2ff; border-radius: 10px; margin-bottom: 16px;">
                                <img src="${gerarAvatarSVG(a.alunoNome)}" style="width: 50px; height: 50px; border-radius: 50%;" alt="">
                                <div style="flex: 1;">
                                    <h5 style="margin: 0; color: #1e3c72;">${escapeHTML(a.alunoNome)}</h5>
                                    <small style="color: #6b7280;">
                                        <i class="fas fa-id-card"></i> ${escapeHTML(a.alunoMatricula || '-')} • 
                                        <i class="fas fa-graduation-cap"></i> ${escapeHTML(a.alunoTurma || '-')}
                                    </small>
                                </div>
                            </div>

                            ${blocoDataAutorizacao}
                            ${blocoPeriodoFalta}
                            ${blocoTipoProva}

                            <div class="mb-3">
                                <label class="form-label">Motivo <span class="text-danger">*</span></label>
                                <select id="editModuloMotivo" class="form-select" onchange="toggleEditMotivoOutros()">
                                    ${motivosOptions}
                                </select>
                            </div>

                            <div id="editCampoOutros" style="display: ${a.motivo === 'outros' ? 'block' : 'none'};">
                                <div class="mb-3">
                                    <label class="form-label">Especifique o Motivo</label>
                                    <input type="text" id="editModuloMotivoOutros" class="form-control" value="${escapeHTML(a.motivoOutros || '')}">
                                </div>
                            </div>

                            ${cfg.tipo === 'autorizacao' ? `
                                <div id="editCampoAusenciaRetorno" style="display: ${a.motivo === 'necessita_ausentar_retornar' ? 'block' : 'none'};">
                                    <div class="row">
                                        <div class="col-md-6 mb-3">
                                            <label class="form-label">Horário de Ausência</label>
                                            <input type="time" id="editModuloHorarioAusencia" class="form-control" value="${a.horarioAusencia || ''}">
                                        </div>
                                        <div class="col-md-6 mb-3">
                                            <label class="form-label">Horário de Retorno</label>
                                            <input type="time" id="editModuloHorarioRetorno" class="form-control" value="${a.horarioRetorno || ''}">
                                        </div>
                                    </div>
                                </div>
                            ` : ''}

                            <div class="card mb-3" style="background: #f8fafc; border: 1px solid #e2e8f0;">
                                <div class="card-body">
                                    <h6 style="margin-bottom: 15px; color: #1e3c72;">
                                        <i class="fas fa-user-shield"></i> Dados do Responsável
                                    </h6>
                                    <div class="row">
                                        <div class="col-md-6 mb-3">
                                            <label class="form-label">Nome do Responsável</label>
                                            <input type="text" id="editModuloResponsavelNome" class="form-control" value="${escapeHTML(a.responsavelNome || '')}">
                                        </div>
                                        <div class="col-md-3 mb-3">
                                            <label class="form-label">${cpfLabelHTML}</label>
                                            <input type="text" id="editModuloResponsavelCPF" class="form-control" value="${escapeHTML(a.responsavelCPF || '')}" maxlength="14" oninput="formatarCPF(this)">
                                        </div>
                                        <div class="col-md-3 mb-3">
                                            <label class="form-label">Telefone</label>
                                            <input type="text" id="editModuloResponsavelTelefone" class="form-control" value="${escapeHTML(a.responsavelTelefone || '')}" maxlength="15" oninput="formatarTelefone(this)">
                                        </div>
                                    </div>
                                </div>
                            </div>

                            <div class="mb-3">
                                <label class="form-label">Observações</label>
                                <textarea id="editModuloObservacoes" class="form-control" rows="3">${escapeHTML(a.observacoes || '')}</textarea>
                            </div>
                        </div>
                        <div class="modal-footer">
                            <button type="button" class="btn btn-secondary" data-bs-dismiss="modal">
                                <i class="fas fa-times"></i> Cancelar
                            </button>
                            <button type="button" class="btn btn-primary" onclick="salvarEdicaoModulo()">
                                <i class="fas fa-save"></i> Salvar Alterações
                            </button>
                        </div>
                    </div>
                </div>
            </div>`;

        document.body.insertAdjacentHTML('beforeend', modalHtml);
        new bootstrap.Modal(safeGet('modalEditarModulo')).show();
    } catch (error) {
        console.error('Erro:', error);
        notificar('Erro ao carregar registro para edição');
    }
}

function toggleEditMotivoOutros() {
    const motivo = safeGet('editModuloMotivo')?.value;
    const campo = safeGet('editCampoOutros');
    if (campo) campo.style.display = motivo === 'outros' ? 'block' : 'none';

    const campoAusencia = safeGet('editCampoAusenciaRetorno');
    if (campoAusencia) campoAusencia.style.display = motivo === 'necessita_ausentar_retornar' ? 'block' : 'none';
}

// ============================================
// 🆕 TOGGLE TIPO DE PROVA OUTROS (2ª Chamada)
// ============================================
function toggleEditTipoProvaOutros() {
    const tipoProva = safeGet('editModuloTipoProva')?.value;
    const campo = safeGet('editCampoTipoProvaOutros');
    if (campo) {
        campo.style.display = tipoProva === 'Outros' ? 'block' : 'none';
    }
}

async function salvarEdicaoModulo() {
    const id = safeGet('editModuloId')?.value;
    const modulo = safeGet('editModuloTipo')?.value;
    const cfg = getCfg(modulo);
    
    const data = safeGet('editModuloData')?.value;
    const motivo = safeGet('editModuloMotivo')?.value;
    const motivoOutros = safeGet('editModuloMotivoOutros')?.value || '';
    const responsavelNome = safeGet('editModuloResponsavelNome')?.value || '';
    const responsavelCPF = safeGet('editModuloResponsavelCPF')?.value || '';
    const responsavelTelefone = safeGet('editModuloResponsavelTelefone')?.value || '';
    const observacoes = safeGet('editModuloObservacoes')?.value || '';
    const horarioAusencia = safeGet('editModuloHorarioAusencia')?.value || '';
    const horarioRetorno = safeGet('editModuloHorarioRetorno')?.value || '';

    const horarioEntrada = safeGet('editModuloHorarioEntrada')?.value || safeGet('editModuloHorario')?.value || '';
    const horarioSaida = safeGet('editModuloHorarioSaida')?.value || '';

    if (!motivo) {
        notificar('Preencha o motivo');
        return;
    }
    
    let periodoFaltaInicio = '';
    let periodoFaltaFim = '';
    
    if (cfg.tipo === 'justificativa' || cfg.tipo === 'segunda_chamada') {
        periodoFaltaInicio = safeGet('editModuloPeriodoFaltaInicio')?.value || '';
        periodoFaltaFim = safeGet('editModuloPeriodoFaltaFim')?.value || '';
        
        if (!periodoFaltaInicio) {
            notificar('Informe a data da falta (início)');
            return;
        }
        
        if (periodoFaltaFim && periodoFaltaFim < periodoFaltaInicio) {
            notificar('Data final não pode ser anterior à data inicial');
            return;
        }
    } else if (cfg.tipo === 'uniforme') {
        const uIni = safeGet('editModuloUniformeInicio')?.value || '';
        const uFim = safeGet('editModuloUniformeFim')?.value || '';
        
        if (!uIni) { notificar('Informe a data de início do uniforme'); return; }
        if (!uFim) { notificar('Informe a data de término do uniforme'); return; }
        if (uFim < uIni) { notificar('Data final não pode ser anterior à data inicial'); return; }
    } else {
        if (!data) {
            notificar('Preencha a data');
            return;
        }
    }
    
    let tipoProvaPerdida = null;
    let tipoProvaPerdidaOutros = '';
    let periodoProva = null;
    
    if (cfg.tipo === 'segunda_chamada') {
        tipoProvaPerdida = safeGet('editModuloTipoProva')?.value || '';
        tipoProvaPerdidaOutros = safeGet('editModuloTipoProvaOutros')?.value || '';
        periodoProva = safeGet('editModuloPeriodoProva')?.value || '';
        
        if (!tipoProvaPerdida) { notificar('Informe o tipo de prova perdida'); return; }
        if (tipoProvaPerdida === 'Outros' && !tipoProvaPerdidaOutros.trim()) {
            notificar('Especifique o tipo de prova perdida');
            return;
        }
        if (!periodoProva) { notificar('Informe o período da prova'); return; }
    }

    if (motivo === 'outros' && !motivoOutros.trim()) {
        notificar('Especifique o motivo "Outros"');
        return;
    }
    
    const cpfObrigatorio = (cfg.tipo === 'justificativa' || cfg.tipo === 'segunda_chamada');
    const cpfPreenchido = responsavelCPF && responsavelCPF.trim() !== '';
    
    if (cpfObrigatorio && !cpfPreenchido) {
        notificar('⚠️ CPF do responsável é obrigatório!', 'error', 5000);
        safeGet('editModuloResponsavelCPF')?.focus();
        return;
    }
    
    if (cpfPreenchido) {
        const validacaoCPF = validarCPFCliente(responsavelCPF);
        if (!validacaoCPF.valido) {
            notificar(`⚠️ CPF inválido!\n\n${validacaoCPF.erro}`, 'error', 5000);
            safeGet('editModuloResponsavelCPF')?.focus();
            return;
        }
    }

    try {
        const body = {
            motivo,
            motivoOutros,
            responsavelNome,
            responsavelCPF,
            responsavelTelefone,
            observacoes,
            horarioEntrada,
            horarioSaida,
            horarioAusencia,
            horarioRetorno
        };
        
        if (cfg.tipo === 'autorizacao' && data) {
            body.data = data;
        }

        // 🆕 ENTRADA / SAÍDA (só autorização)
        if (cfg.tipo === 'autorizacao') {
            body.dataEntrada = safeGet('editModuloDataEntrada')?.value || null;
            body.dataSaida = safeGet('editModuloDataSaida')?.value || null;
        }
        
        if (cfg.tipo === 'justificativa' || cfg.tipo === 'segunda_chamada') {
            body.periodoFaltaInicio = periodoFaltaInicio;
            body.periodoFaltaFim = periodoFaltaFim || periodoFaltaInicio;
        }
        
        if (cfg.tipo === 'uniforme') {
            body.uniformePeriodoInicio = safeGet('editModuloUniformeInicio')?.value || '';
            body.uniformePeriodoFim = safeGet('editModuloUniformeFim')?.value || '';
        }
        
        if (cfg.tipo === 'segunda_chamada') {
            body.tipoProvaPerdida = tipoProvaPerdida;
            body.tipoProvaPerdidaOutros = tipoProvaPerdidaOutros;
            body.periodoProva = periodoProva;
        }

        const response = await fetch(`/api/gestao-geral/autorizacao/${id}`, {
            method: 'PUT',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${token}`
            },
            body: JSON.stringify(body)
        });
        const result = await response.json();

        if (response.status === 409 || (result.error && result.error.includes('Já existe'))) {
            let msg = '⚠️ Registro duplicado detectado!\n\n';
            msg += result.error || 'Já existe outro registro com os mesmos dados.';
            if (result.duplicado) {
                msg += `\n\n📌 Registrado por: ${result.duplicado.registradoPor || 'N/D'}`;
                msg += `\n📅 Data: ${result.duplicado.data ? new Date(result.duplicado.data).toLocaleDateString('pt-BR') : 'N/D'}`;
                msg += `\n👤 CPF: ${result.duplicado.responsavelCPF || 'N/D'}`;
            }
            notificar(msg, 'warning', 7000);
            return;
        }

        if (result.success) {
            const modal = bootstrap.Modal.getInstance(safeGet('modalEditarModulo'));
            if (modal) modal.hide();

            notificar('✅ Registro atualizado com sucesso!', 'success');
            carregarListaModulo(modulo, 1);
        } else {
            notificar('❌ ' + (result.error || 'Erro ao salvar'));
        }
    } catch (error) {
        console.error('Erro:', error);
        notificar('Erro ao salvar alterações');
    }
}

async function excluirModulo(modulo, id) {
    const cfg = getCfg(modulo);
    const confirmar = await confirm(`Tem certeza que deseja EXCLUIR este registro de ${cfg.nomeAmigavel}?\n\nEsta ação não pode ser desfeita.`);
    if (!confirmar) return;
    
    try {
        const r = await fetch(`/api/gestao-geral/autorizacao/${id}`, {
            method: 'DELETE',
            headers: { 'Authorization': `Bearer ${token}` }
        });
        const d = await r.json();
        if (d.success) {
            notificar('✅ Excluído com sucesso!', 'success');
            carregarListaModulo(modulo, 1);
        } else {
            notificar('❌ ' + (d.error || 'Erro'), 'error');
        }
    } catch (e) {
        console.error(e);
        notificar('Erro ao excluir', 'error');
    }
}

window.excluirModulo = excluirModulo;

window.abrirEditarModulo = abrirEditarModulo;

window.salvarEdicaoModulo = salvarEdicaoModulo;

window.toggleEditMotivoOutros = toggleEditMotivoOutros;

window.toggleEditTipoProvaOutros = toggleEditTipoProvaOutros;

// ============================================
// RASCUNHO DA EDIÇÃO (atendimentos, módulos e atrasos)
// Guarda no navegador o que ainda não foi salvo
// (queda de internet, computador desligado, página fechada).
// ============================================
(function () {
    const PREFIXO = 'rascunho_gestao_edicao_';
    const TELAS = {
        modalEditarAtendimento: {
            prefixoCampo: 'editAtend',
            abrir: d => window.abrirEditarAtendimento(d.id),
            atualizar: m => {
                // os cards de motivo/providência seguem os campos ocultos
                ['Motivos', 'Providencias'].forEach(nome => {
                    const marcados = (m.querySelector('#editAtend' + nome)?.value || '').split(',');
                    m.querySelectorAll(`#editAtend${nome}Grid .tipo-card`)
                        .forEach(c => c.classList.toggle('selected', marcados.includes(c.dataset.tipo)));
                });
            }
        },
        modalEditarAtraso: {
            prefixoCampo: 'editAtraso',
            abrir: d => window.editarAtraso(d.id),
            atualizar: m => {
                const marcados = (m.querySelector('#editAtrasoMotivos')?.value || '').split(',');
                m.querySelectorAll('#editMotivosGrid .tipo-card')
                    .forEach(c => c.classList.toggle('selected', marcados.includes(c.dataset.tipo)));
                const outros = m.querySelector('#editAtrasoCampoOutros');
                if (outros) outros.style.display = marcados.includes('outros') ? 'block' : 'none';
            }
        },
        modalEditarModulo: {
            prefixoCampo: 'editModulo',
            abrir: d => window.abrirEditarModulo(d.modulo, d.id),
            atualizar: () => { toggleEditMotivoOutros(); toggleEditTipoProvaOutros(); }
        }
    };
    let alterado = false; // só grava se a pessoa mexeu em algo

    const usuario = () => {
        try { const u = JSON.parse(localStorage.getItem('user_data') || '{}'); return String(u.id || u._id || u.email || u.nome || ''); }
        catch (e) { return ''; }
    };
    const chave = (tela, id) => `${PREFIXO}${tela}_${id}`;
    const idDe = m => m.querySelector(`#${TELAS[m.id].prefixoCampo}Id`)?.value;
    const telaAberta = () => document.querySelector('#modalEditarAtendimento.show, #modalEditarModulo.show, #modalEditarAtraso.show');

    function gravar() {
        const m = telaAberta();
        if (!m || !alterado) return;
        const id = idDe(m);
        if (!id) return;
        const p = TELAS[m.id].prefixoCampo;
        const campos = {};
        m.querySelectorAll(`[id^="${p}"]`).forEach(el => {
            if (!el.matches('input, select, textarea') || el.disabled || el.type === 'file') return;
            campos[el.id] = el.type === 'checkbox' ? el.checked : el.value;
        });
        try {
            localStorage.setItem(chave(m.id, id), JSON.stringify({
                tela: m.id, id, usuario: usuario(), salvoEm: Date.now(),
                titulo: m.querySelector('.modal-title')?.textContent.trim().replace(/^Editar\s+/, '') || '',
                modulo: m.querySelector('#editModuloTipo')?.value || null,
                nome: m.querySelector('.modal-body h5')?.textContent.trim()
                    || m.querySelector('.modal-body input[type="text"]:disabled')?.value || '',
                campos
            }));
        } catch (e) { console.warn('[rascunho da edição]', e); }
    }

    function pendente() {
        return Object.keys(localStorage).filter(k => k.startsWith(PREFIXO)).map(k => {
            try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; }
        }).filter(d => d && TELAS[d.tela] && d.usuario === usuario())
          .sort((a, b) => b.salvoEm - a.salvoEm)[0];
    }

    async function continuar(d) {
        await TELAS[d.tela].abrir(d);
        const m = document.getElementById(d.tela);
        if (!m || idDe(m) !== String(d.id)) {
            notificar('Não foi possível abrir a edição agora. O rascunho continua guardado.', 'warning');
            return false;
        }
        Object.entries(d.campos).forEach(([id, v]) => {
            const el = m.querySelector('#' + id);
            if (!el) return;
            if (el.type === 'checkbox') el.checked = v; else el.value = v;
        });
        TELAS[d.tela].atualizar(m);
        alterado = true;
        notificar('📝 Edição recuperada. Confira e clique em Salvar.', 'success');
        return true;
    }

    function avisar() {
        const d = pendente();
        if (!d || document.getElementById('bannerRascunhoEdicao')) return;
        const caixa = document.createElement('div');
        caixa.id = 'bannerRascunhoEdicao';
        caixa.style.cssText = 'position:fixed;left:16px;right:16px;bottom:16px;max-width:640px;margin:auto;z-index:1040;background:#1e293b;color:#fff;border-radius:12px;padding:14px;display:flex;gap:10px;align-items:center;flex-wrap:wrap;';
        caixa.innerHTML = `<div style="flex:1;min-width:200px;"><strong data-titulo></strong><div data-info style="font-size:13px;"></div></div>
            <button type="button" class="btn btn-light btn-sm">Continuar edição</button>
            <button type="button" class="btn btn-outline-light btn-sm">Descartar</button>`;
        caixa.querySelector('[data-info]').textContent = `${d.nome} • ${new Date(d.salvoEm).toLocaleString('pt-BR')}`;
        // rascunhos gravados antes não têm o título: usa o nome da tela
        const modulo = d.titulo || (d.tela === 'modalEditarModulo' ? d.modulo : d.tela.replace('modalEditar', ''));
        caixa.querySelector('[data-titulo]').textContent = `Edição não salva em: ${modulo}`;
        const [seguir, descartar] = caixa.querySelectorAll('button');
        seguir.onclick = async () => {
            seguir.disabled = true;
            if (await continuar(d)) caixa.remove(); else seguir.disabled = false;
        };
        descartar.onclick = async () => {
            if (!await confirm('Descartar as alterações não salvas?')) return;
            localStorage.removeItem(chave(d.tela, d.id));
            caixa.remove();
        };
        document.body.appendChild(caixa);
    }

    // grava a cada evento dentro da edição (depois que o onclick dos cards rodar)
    ['input', 'change', 'click'].forEach(tipo => document.addEventListener(tipo, e => {
        if (!e.target.closest?.('#modalEditarAtendimento .modal-body, #modalEditarModulo .modal-body, #modalEditarAtraso .modal-body')) return;
        alterado = true;
        setTimeout(gravar, 0);
    }, true));
    ['beforeunload', 'pagehide', 'offline'].forEach(tipo => window.addEventListener(tipo, gravar));
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') gravar(); });

    // fechar a janela (salvou ou cancelou) descarta o rascunho
    document.addEventListener('hidden.bs.modal', e => {
        if (!TELAS[e.target.id]) return;
        const id = idDe(e.target);
        if (alterado && id) localStorage.removeItem(chave(e.target.id, id));
        alterado = false;
    });

    const iniciar = () => setTimeout(avisar, 1500);
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', iniciar);
    else iniciar();
})();