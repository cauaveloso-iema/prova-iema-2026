// frontend/js/setor-pedagogico/substituicao-lista.js (extraído de setor-pedagogico.js)
// Requer js/setor-pedagogico.js carregado antes.
'use strict';

Object.assign(SetorPedagogico.prototype, {

    async carregarListaSubstituicoes() {
        const container = document.getElementById('listaSubstituicoes');
        if (!container) return;

        container.innerHTML = '<div class="text-center py-3"><div class="loading"></div><p>Carregando...</p></div>';

        try {
            const params = new URLSearchParams();
            const mes = document.getElementById('filtroMesSubstituicao')?.value;
            const busca = document.getElementById('filtroBuscaSubstituicao')?.value;
            const turma = document.getElementById('filtroTurmaSubstituicao')?.value;
            const motivo = document.getElementById('filtroMotivoSubstituicao')?.value;

            if (mes) params.append('mes', mes);
            if (busca) params.append('busca', busca);
            if (turma) params.append('turma', turma);
            if (motivo) params.append('motivo', motivo);

            const response = await fetch(`/api/substituicao-professor/listar?${params.toString()}`, {
                headers: { 'Authorization': `Bearer ${this.token}` }
            });
            const data = await response.json();

            if (data.success) {
                this.substituicaoState.substituicoes = data.substituicoes;
                this.renderizarListaSubstituicoes(data.substituicoes);

                const contador = document.getElementById('contadorListaSubstituicoes');
                if (contador) contador.textContent = `${data.total} registro${data.total !== 1 ? 's' : ''}`;

                const badge = document.getElementById('badgeTotalSubstituicoes');
                if (badge) badge.textContent = data.total;
            }
        } catch (error) {
            console.error('Erro:', error);
            container.innerHTML = '<div class="empty-state"><i class="fas fa-exclamation-triangle"></i><p>Erro ao carregar</p></div>';
        }
    },

    renderizarListaSubstituicoes(lista) {
        const container = document.getElementById('listaSubstituicoes');
        if (!container) return;

        if (lista.length === 0) {
            container.innerHTML = `
                <div class="empty-state">
                    <i class="fas fa-inbox"></i>
                    <h4>Nenhuma substituição encontrada</h4>
                    <p>Registre a primeira substituição ou ajuste os filtros.</p>
                </div>
            `;
            return;
        }

        const MOTIVOS_LABELS = {
            'falta_professor': 'Falta do Professor',
            'licenca_medica': 'Licença Médica',
            'licenca_maternidade_paternidade': 'Licença Mat/Pater',
            'capacitacao_formacao': 'Capacitação/Formação',
            'reuniao_externa': 'Reunião Externa',
            'problema_pessoal': 'Problema Pessoal',
            'atestado': 'Atestado',
            'outros': 'Outros',
            'sem_substituto': 'Sem Substituto'
        };

        const MOTIVOS_CORES = {
            'falta_professor': '#ef4444',
            'licenca_medica': '#f59e0b',
            'licenca_maternidade_paternidade': '#8b5cf6',
            'capacitacao_formacao': '#3b82f6',
            'reuniao_externa': '#10b981',
            'problema_pessoal': '#f97316',
            'atestado': '#6b7280',
            'sem_substituto': '#dc2626',
            'outros': '#64748b'
        };

        container.innerHTML = `
            <div class="table-responsive">
                <table class="table table-hover">
                    <thead>
                        <tr>
                            <th>Data</th>
                            <th>Horário(s)</th>
                            <th>Professor Ausente</th>
                            <th>Professor Substituto</th>
                            <th>Turma</th>
                            <th>Motivo</th>
                            <th>Ações</th>
                        </tr>
                    </thead>
                    <tbody>
                        ${lista.map(s => {
                            const badgeSubstitutoAusente = s.substitutoAusente
                                ? `<span class="badge-custom" style="background: #fee2e2; color: #dc2626; margin-left: 5px;">
                                    <i class="fas fa-user-slash"></i> Substituto Ausente
                                </span>`
                                : '';

                            const horariosList = (s.horarios && s.horarios.length > 0)
                                ? s.horarios
                                : (s.horario ? [s.horario] : []);

                            const horariosHTML = horariosList.length > 0
                                ? horariosList.map(h => `<span class="badge-custom badge-primary" style="margin-right:3px;">${h}º</span>`).join('')
                                : '<span class="text-muted">-</span>';

                            return `
                            <tr ${s.substitutoAusente ? 'style="background: #fef2f2;"' : ''}>
                                <td>
                                    <strong>${s.dataFormatada}</strong>
                                    <br><small style="color:#6b7280;">${s.diaSemana}</small>
                                </td>
                                <td>${horariosHTML}</td>
                                <td>
                                    <strong>${this.escapeHtml(s.professorAusente.nome)}</strong>
                                    <br><small style="color:#6b7280;">${this.escapeHtml(s.professorAusente.eixo || '')}</small>
                                </td>
                                <td>
                                    <strong>${this.escapeHtml(s.professorSubstituto.nome)}</strong>
                                    ${badgeSubstitutoAusente}
                                    <br><small style="color:#6b7280;">${this.escapeHtml(s.professorSubstituto.eixo || '')}</small>
                                </td>
                                <td><span class="badge-custom badge-gray">${this.escapeHtml(s.turma)}</span></td>
                                <td>
                                    <span class="badge-custom" style="background:${(MOTIVOS_CORES[s.motivo] || '#64748b')}20; color:${MOTIVOS_CORES[s.motivo] || '#64748b'};">
                                        ${MOTIVOS_LABELS[s.motivo] || s.motivo}
                                    </span>
                                </td>
                                <td>
                                    <div class="action-buttons">
                                        <button class="btn-action btn-view" onclick="setorPedagogico.verDetalhesSubstituicao('${s.id}')" title="Ver">
                                            <i class="fas fa-eye"></i>
                                        </button>
                                        <button class="btn-action btn-edit" onclick="setorPedagogico.abrirEdicaoSubstituicao('${s.id}')" title="Editar">
                                            <i class="fas fa-edit"></i>
                                        </button>
                                        <button class="btn-action btn-print" onclick="setorPedagogico.imprimirSubstituicao('${s.id}')" title="Imprimir">
                                            <i class="fas fa-print"></i>
                                        </button>
                                        <button class="btn-action btn-delete" onclick="setorPedagogico.excluirSubstituicao('${s.id}')" title="Excluir">
                                            <i class="fas fa-trash"></i>
                                        </button>
                                    </div>
                                </td>
                            </tr>`;
                        }).join('')}
                    </tbody>
                </table>
            </div>
        `;
    },

    limparFiltrosSubstituicao() {
        const mes = document.getElementById('filtroMesSubstituicao');
        if (mes) mes.value = new Date().toISOString().substring(0, 7);

        const busca = document.getElementById('filtroBuscaSubstituicao');
        if (busca) busca.value = '';

        const turma = document.getElementById('filtroTurmaSubstituicao');
        if (turma) turma.value = '';

        const motivo = document.getElementById('filtroMotivoSubstituicao');
        if (motivo) motivo.value = '';

        this.carregarListaSubstituicoes();
    },

    async verDetalhesSubstituicao(id) {
        try {
            const response = await fetch(`/api/substituicao-professor/${id}`, {
                headers: { 'Authorization': `Bearer ${this.token}` }
            });
            const data = await response.json();

            if (!data.success) { this.showToast('Não encontrada', 'error'); return; }

            const s = data.substituicao;
            this.substituicaoState.substituicaoParaImprimir = s;

            const MOTIVOS_LABELS = {
                'falta_professor': 'Falta do Professor',
                'licenca_medica': 'Licença Médica',
                'licenca_maternidade_paternidade': 'Licença Maternidade/Paternidade',
                'capacitacao_formacao': 'Capacitação/Formação',
                'reuniao_externa': 'Reunião Externa',
                'problema_pessoal': 'Problema Pessoal',
                'atestado': 'Atestado',
                'outros': 'Outros'
            };

            const SUBSTITUTO_MOTIVOS = {
                'falta_substituto': 'Falta do Substituto',
                'atestado_substituto': 'Atestado Médico',
                'emergencia': 'Emergência',
                'conflito_horario': 'Conflito de Horário',
                'outros': 'Outros'
            };

            const alertaSubstitutoAusente = s.substitutoAusente ? `
                <div style="background: #fef2f2; border: 2px solid #fecaca; padding: 15px; border-radius: 12px; margin-top: 20px;">
                    <div style="display: flex; align-items: center; gap: 10px; margin-bottom: 8px;">
                        <i class="fas fa-user-slash" style="color: #dc2626; font-size: 20px;"></i>
                        <strong style="color: #dc2626; font-size: 1.05rem;">Atenção: Professor Substituto Ausente</strong>
                    </div>
                    ${s.substitutoAusenteMotivo ? `<p style="margin: 5px 0; color: #991b1b;"><strong>Motivo:</strong> ${SUBSTITUTO_MOTIVOS[s.substitutoAusenteMotivo] || s.substitutoAusenteMotivo}</p>` : ''}
                    ${s.substitutoAusenteObservacoes ? `<p style="margin: 5px 0; color: #991b1b;"><strong>Obs:</strong> ${this.escapeHtml(s.substitutoAusenteObservacoes)}</p>` : ''}
                </div>
            ` : '';

            const modalHtml = `
                <div class="modal fade" id="modalDetalhesSp" tabindex="-1">
                    <div class="modal-dialog modal-lg">
                        <div class="modal-content">
                            <div class="modal-header" style="background: linear-gradient(135deg, #1e3c72, #2a5298); color: white;">
                                <h5 class="modal-title"><i class="fas fa-eye me-2"></i> Detalhes da Substituição</h5>
                                <button type="button" class="btn-close btn-close-white" data-bs-dismiss="modal"></button>
                            </div>
                            <div class="modal-body">
                                <div style="display: grid; grid-template-columns: 1fr auto 1fr; gap: 15px; align-items: center; background: #f0f4ff; padding: 20px; border-radius: 12px;">
                                    <div style="text-align: center;">
                                        <div style="font-size: 12px; color: #6b7280; margin-bottom: 8px;">AUSENTE</div>
                                        <div style="font-weight: 700; font-size: 16px;">${this.escapeHtml(s.professorAusenteNome)}</div>
                                        <div style="font-size: 12px; color: #6b7280; margin-top: 5px;">${this.escapeHtml(s.professorAusenteEmail || '')}</div>
                                    </div>
                                    <div style="font-size: 24px; color: #1e3c72;"><i class="fas fa-arrow-right"></i></div>
                                    <div style="text-align: center;">
                                        <div style="font-size: 12px; color: #6b7280; margin-bottom: 8px;">SUBSTITUTO</div>
                                        <div style="font-weight: 700; font-size: 16px;">${this.escapeHtml(s.professorSubstitutoNome)}</div>
                                        <div style="font-size: 12px; color: #6b7280; margin-top: 5px;">${this.escapeHtml(s.professorSubstitutoEmail || '')}</div>
                                    </div>
                                </div>
                                <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 15px; margin-top: 20px;">
                                    <div><strong>Turma:</strong> ${this.escapeHtml(s.turma)}</div>
                                    <div><strong>Horário(s):</strong> ${(s.horarios && s.horarios.length > 0 ? s.horarios : (s.horario ? [s.horario] : [])).map(h => `${h}º`).join(', ') || '-'}</div>
                                    <div><strong>Data:</strong> ${new Date(s.data + 'T12:00:00').toLocaleDateString('pt-BR')} (${s.diaSemana})</div>
                                    <div><strong>Motivo:</strong> ${MOTIVOS_LABELS[s.motivo] || s.motivo}</div>
                                </div>
                                ${s.observacoes ? `<div style="margin-top: 15px; background: #f9fafb; padding: 15px; border-radius: 10px;"><strong>Observações:</strong><br>${this.escapeHtml(s.observacoes)}</div>` : ''}
                                ${alertaSubstitutoAusente}
                                <div style="background: #f0fdf4; padding: 15px; border-radius: 10px; margin-top: 20px; font-size: 13px;">
                                    <i class="fas fa-user-check" style="color: #10b981;"></i>
                                    Registrado por <strong>${this.escapeHtml(s.registradoPorNome)}</strong> em ${new Date(s.registradoEm).toLocaleString('pt-BR')}
                                </div>
                            </div>
                            <div class="modal-footer">
                                <button class="btn btn-secondary" data-bs-dismiss="modal">Fechar</button>
                                <button class="btn btn-primary" onclick="setorPedagogico.imprimirSubstituicaoAtual()">
                                    <i class="fas fa-print me-2"></i> Imprimir
                                </button>
                            </div>
                        </div>
                    </div>
                </div>
            `;

            const oldModal = document.getElementById('modalDetalhesSp');
            if (oldModal) oldModal.remove();

            document.body.insertAdjacentHTML('beforeend', modalHtml);
            new bootstrap.Modal(document.getElementById('modalDetalhesSp')).show();
        } catch (error) {
            console.error('Erro:', error);
            this.showToast('Erro ao carregar detalhes', 'error');
        }
    },

    async abrirEdicaoSubstituicao(id) {
        try {
            const response = await fetch(`/api/substituicao-professor/${id}`, {
                headers: { 'Authorization': `Bearer ${this.token}` }
            });
            const data = await response.json();

            if (!data.success) return;

            const s = data.substituicao;
            this.substituicaoState.editandoId = id;

            const turmasOptions = this.substituicaoState.turmas.map(t =>
                `<option value="${this.escapeHtml(t)}" ${t === s.turma ? 'selected' : ''}>${this.escapeHtml(t)}</option>`
            ).join('');

            const MOTIVOS_LABELS = {
                'falta_professor': 'Falta do Professor',
                'licenca_medica': 'Licença Médica',
                'licenca_maternidade_paternidade': 'Licença Maternidade/Paternidade',
                'capacitacao_formacao': 'Capacitação/Formação',
                'reuniao_externa': 'Reunião Externa',
                'problema_pessoal': 'Problema Pessoal',
                'atestado': 'Atestado',
                'outros': 'Outros',
                'sem_substituto': 'Sem Substituto'
            };

            const motivosOptions = Object.entries(MOTIVOS_LABELS).map(([key, label]) =>
                `<option value="${key}" ${s.motivo === key ? 'selected' : ''}>${label}</option>`
            ).join('');

            const horariosAtuais = (s.horarios && s.horarios.length > 0)
                ? s.horarios
                : (s.horario ? [s.horario] : []);

            let horariosHTML = '';
            for (let i = 1; i <= 9; i++) {
                const selected = horariosAtuais.includes(i);
                horariosHTML += `
                    <div class="horario-card ${selected ? 'selected' : ''}"
                        data-horario="${i}"
                        onclick="setorPedagogico.toggleHorarioEdicaoSubstituicao(${i})">
                        <div class="horario-numero">${i}º</div>
                        <div class="horario-label">Horário</div>
                    </div>
                `;
            }

            const SUBSTITUTO_MOTIVOS = {
                'falta_substituto': 'Falta do Substituto',
                'atestado_substituto': 'Atestado Médico',
                'emergencia': 'Emergência',
                'conflito_horario': 'Conflito de Horário',
                'outros': 'Outros'
            };

            const substitutoMotivosOptions = Object.entries(SUBSTITUTO_MOTIVOS).map(([key, label]) =>
                `<option value="${key}" ${s.substitutoAusenteMotivo === key ? 'selected' : ''}>${label}</option>`
            ).join('');

            const modalHtml = `
                <div class="modal fade" id="modalEditarSp" tabindex="-1">
                    <div class="modal-dialog modal-lg">
                        <div class="modal-content">
                            <div class="modal-header" style="background: linear-gradient(135deg, #f59e0b, #d97706); color: white;">
                                <h5 class="modal-title"><i class="fas fa-edit me-2"></i> Editar Substituição</h5>
                                <button type="button" class="btn-close btn-close-white" data-bs-dismiss="modal"></button>
                            </div>
                            <div class="modal-body">
                                <div class="row g-3">
                                    <div class="col-md-6">
                                        <label class="form-label">Turma</label>
                                        <select id="editTurmaSp" class="form-select">${turmasOptions}</select>
                                    </div>
                                    <div class="col-md-6">
                                        <label class="form-label">Data</label>
                                        <input type="date" id="editDataSp" class="form-control" value="${s.data}">
                                    </div>
                                </div>
                                <div class="mt-3">
                                    <label class="form-label">Horário(s)</label>
                                    <div class="horarios-grid" id="editHorariosGrid">${horariosHTML}</div>
                                    <input type="hidden" id="editHorariosSp" value="${horariosAtuais.join(',')}">
                                    <small class="text-muted d-block mt-2">
                                        <i class="fas fa-info-circle"></i> Clique em vários para selecionar horários consecutivos.
                                    </small>
                                </div>
                                <div class="row g-3 mt-3">
                                    <div class="col-md-6">
                                        <label class="form-label">Motivo</label>
                                        <select id="editMotivoSp" class="form-select">${motivosOptions}</select>
                                    </div>
                                    <div class="col-md-6">
                                        <label class="form-label">Detalhes</label>
                                        <input type="text" id="editMotivoDetalhesSp" class="form-control" value="${this.escapeHtml(s.motivoDetalhes || '')}">
                                    </div>
                                </div>

                                <div class="mt-3">
                                    <div style="background: #fef2f2; border: 2px solid #fecaca; border-radius: 12px; padding: 15px;">
                                        <label style="display: flex; align-items: center; gap: 12px; cursor: pointer;">
                                            <input type="checkbox" id="editSubstitutoAusente"
                                                ${s.substitutoAusente ? 'checked' : ''}
                                                onchange="document.getElementById('editCamposSubstitutoAusente').style.display = this.checked ? 'block' : 'none'"
                                                style="width: 22px; height: 22px; accent-color: #dc2626;">
                                            <div>
                                                <strong style="color: #dc2626;">
                                                    <i class="fas fa-user-slash"></i> Professor substituto ausente
                                                </strong>
                                                <p style="margin: 5px 0 0; font-size: 0.85rem; color: #991b1b;">
                                                    Marque se o substituto também não compareceu
                                                </p>
                                            </div>
                                        </label>
                                        <div id="editCamposSubstitutoAusente" style="display: ${s.substitutoAusente ? 'block' : 'none'}; margin-top: 15px; padding-top: 15px; border-top: 1px solid #fecaca;">
                                            <div class="mb-2">
                                                <label class="form-label" style="color: #991b1b;">Motivo da Ausência</label>
                                                <select id="editMotivoSubstitutoAusente" class="form-select" style="border-color: #fecaca;">
                                                    <option value="">Selecione...</option>
                                                    ${substitutoMotivosOptions}
                                                </select>
                                            </div>
                                            <div>
                                                <label class="form-label" style="color: #991b1b;">Observações</label>
                                                <textarea id="editObsSubstitutoAusente" class="form-control" rows="2" style="border-color: #fecaca;">${this.escapeHtml(s.substitutoAusenteObservacoes || '')}</textarea>
                                            </div>
                                        </div>
                                    </div>
                                </div>

                                <div class="mt-3">
                                    <label class="form-label">Observações</label>
                                    <textarea id="editObservacoesSp" class="form-control" rows="3">${this.escapeHtml(s.observacoes || '')}</textarea>
                                </div>
                            </div>
                            <div class="modal-footer">
                                <button class="btn btn-secondary" data-bs-dismiss="modal">Cancelar</button>
                                <button class="btn btn-primary" onclick="setorPedagogico.salvarEdicaoSubstituicao()">
                                    <i class="fas fa-save me-2"></i> Salvar
                                </button>
                            </div>
                        </div>
                    </div>
                </div>
            `;

            const oldModal = document.getElementById('modalEditarSp');
            if (oldModal) oldModal.remove();

            document.body.insertAdjacentHTML('beforeend', modalHtml);
            new bootstrap.Modal(document.getElementById('modalEditarSp')).show();
        } catch (error) {
            console.error('Erro:', error);
        }
    },

    toggleHorarioEdicaoSubstituicao(horario) {
        const input = document.getElementById('editHorariosSp');
        if (!input) return;

        let lista = input.value
            ? input.value.split(',').map(n => parseInt(n)).filter(n => !isNaN(n) && n >= 1 && n <= 9)
            : [];

        const idx = lista.indexOf(horario);
        if (idx >= 0) {
            lista.splice(idx, 1);
        } else {
            lista.push(horario);
        }

        lista.sort((a, b) => a - b);
        input.value = lista.join(',');

        document.querySelectorAll('#editHorariosGrid .horario-card').forEach(card => {
            const n = parseInt(card.dataset.horario);
            card.classList.toggle('selected', lista.includes(n));
        });
    },

    async salvarEdicaoSubstituicao() {
        if (!this.substituicaoState.editandoId) return;

        const substitutoAusente = document.getElementById('editSubstitutoAusente')?.checked || false;
        const substitutoAusenteMotivo = substitutoAusente
            ? (document.getElementById('editMotivoSubstitutoAusente')?.value || '')
            : '';
        const substitutoAusenteObservacoes = substitutoAusente
            ? (document.getElementById('editObsSubstitutoAusente')?.value || '')
            : '';

        if (substitutoAusente && !substitutoAusenteMotivo) {
            this.showToast('⚠️ Selecione o motivo da ausência do substituto', 'warning');
            return;
        }

        const inputHorarios = document.getElementById('editHorariosSp');
        const horarios = inputHorarios?.value
            ? inputHorarios.value.split(',').map(n => parseInt(n)).filter(n => !isNaN(n) && n >= 1 && n <= 9)
            : [];

        if (horarios.length === 0) {
            this.showToast('⚠️ Selecione pelo menos um horário', 'warning');
            return;
        }

        const dados = {
            turma: document.getElementById('editTurmaSp').value,
            data: document.getElementById('editDataSp').value,
            horarios: horarios,
            motivo: document.getElementById('editMotivoSp').value,
            motivoDetalhes: document.getElementById('editMotivoDetalhesSp').value,
            observacoes: document.getElementById('editObservacoesSp').value,
            substitutoAusente,
            substitutoAusenteMotivo,
            substitutoAusenteObservacoes
        };

        try {
            const response = await fetch(`/api/substituicao-professor/${this.substituicaoState.editandoId}`, {
                method: 'PUT',
                headers: {
                    'Authorization': `Bearer ${this.token}`,
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify(dados)
            });

            const data = await response.json();

            if (data.success) {
                this.showToast('✅ Atualizada!', 'success');
                bootstrap.Modal.getInstance(document.getElementById('modalEditarSp'))?.hide();
                await this.carregarListaSubstituicoes();
                await this.carregarDashboardSubstituicoes();
            }
        } catch (error) {
            this.showToast('Erro ao atualizar', 'error');
        }
    },

    async excluirSubstituicao(id) {
        const confirmar = await this.confirmarAcao('⚠️ Tem certeza que deseja excluir?\n\nEsta ação não pode ser desfeita.');
        if (!confirmar) return;

        try {
            const response = await fetch(`/api/substituicao-professor/${id}`, {
                method: 'DELETE',
                headers: { 'Authorization': `Bearer ${this.token}` }
            });

            const data = await response.json();

            if (data.success) {
                this.showToast('✅ Excluída!', 'success');
                await this.carregarListaSubstituicoes();
                await this.carregarDashboardSubstituicoes();
            }
        } catch (error) {
            this.showToast('Erro ao excluir', 'error');
        }
    },

    async imprimirSubstituicao(id) {
        try {
            const response = await fetch(`/api/substituicao-professor/${id}`, {
                headers: { 'Authorization': `Bearer ${this.token}` }
            });
            const data = await response.json();
            if (data.success) this.gerarImpressaoSubstituicao(data.substituicao);
        } catch (error) {
            this.showToast('Erro ao imprimir', 'error');
        }
    },

    imprimirSubstituicaoAtual() {
        if (this.substituicaoState.substituicaoParaImprimir) {
            this.gerarImpressaoSubstituicao(this.substituicaoState.substituicaoParaImprimir);
        }
    },

    gerarImpressaoSubstituicao(s) {
        const MOTIVOS_LABELS = {
            'falta_professor': 'Falta do Professor',
            'licenca_medica': 'Licença Médica',
            'licenca_maternidade_paternidade': 'Licença Maternidade/Paternidade',
            'capacitacao_formacao': 'Capacitação/Formação',
            'reuniao_externa': 'Reunião Externa',
            'problema_pessoal': 'Problema Pessoal',
            'atestado': 'Atestado',
            'outros': 'Outros'
        };

        const SUBSTITUTO_MOTIVOS = {
            'falta_substituto': 'Falta do Substituto',
            'atestado_substituto': 'Atestado Médico',
            'emergencia': 'Emergência',
            'conflito_horario': 'Conflito de Horário',
            'outros': 'Outros'
        };

        const dataExt = new Date(s.data + 'T12:00:00').toLocaleDateString('pt-BR', {
            weekday: 'long', year: 'numeric', month: 'long', day: 'numeric'
        });

        const alertaSubstitutoAusenteImpressao = s.substitutoAusente ? `
            <div style="margin-top: 15px; padding: 12px; background: #fef2f2; border: 2px solid #fecaca; border-radius: 8px;">
                <div style="display: flex; align-items: center; gap: 8px; margin-bottom: 6px;">
                    <span style="font-size: 16pt; color: #dc2626;">⚠️</span>
                    <strong style="color: #dc2626; font-size: 11pt; text-transform: uppercase;">ATENÇÃO: Professor Substituto Ausente</strong>
                </div>
                ${s.substitutoAusenteMotivo ? `<p style="margin: 4px 0; color: #991b1b; font-size: 10pt;"><strong>Motivo:</strong> ${SUBSTITUTO_MOTIVOS[s.substitutoAusenteMotivo] || s.substitutoAusenteMotivo}</p>` : ''}
                ${s.substitutoAusenteObservacoes ? `<p style="margin: 4px 0; color: #991b1b; font-size: 10pt;"><strong>Observações:</strong> ${s.substitutoAusenteObservacoes}</p>` : ''}
            </div>
        ` : '';

        const html = `
            <!DOCTYPE html>
            <html lang="pt-BR">
            <head>
                <meta charset="UTF-8">
                <title>Substituição - ${s.professorAusenteNome}</title>
                <style>
                    @page { size: A4 portrait; margin: 15mm; }
                    * { box-sizing: border-box; margin: 0; padding: 0; }
                    body { font-family: 'Times New Roman', serif; font-size: 11pt; line-height: 1.5; }
                    .header { text-align: center; border-bottom: 2px solid #000; padding-bottom: 10px; margin-bottom: 20px; }
                    .header h1 { font-size: 14pt; text-transform: uppercase; }
                    .titulo { text-align: center; font-size: 14pt; font-weight: bold; background: #f0f0f0; padding: 10px; border: 2px solid #000; margin: 20px 0; }
                    .section-title { font-size: 11pt; font-weight: bold; background: #e8e8e8; padding: 5px 10px; border-left: 4px solid #1e3c72; margin: 15px 0 10px; }
                    .professores-box { display: flex; align-items: center; gap: 20px; border: 1px solid #000; padding: 15px; margin: 15px 0; }
                    .professor { flex: 1; text-align: center; }
                    .professor-role { font-size: 9pt; text-transform: uppercase; color: #666; margin-bottom: 5px; }
                    .professor-nome { font-size: 12pt; font-weight: bold; }
                    .professor-detalhes { font-size: 10pt; color: #444; margin-top: 3px; }
                    .arrow { font-size: 20pt; color: #1e3c72; }
                    .info-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; margin: 15px 0; }
                    .info-item { border-bottom: 1px dotted #666; padding: 5px 0; }
                    .info-label { font-weight: bold; font-size: 10pt; }
                    .info-value { font-size: 11pt; }
                    .observacoes { border: 1px solid #000; padding: 10px; min-height: 60px; margin-top: 10px; }
                    .assinaturas { display: flex; justify-content: space-around; margin-top: 50px; gap: 40px; }
                    .assinatura { flex: 1; text-align: center; }
                    .assinatura-linha { border-top: 1px solid #000; padding-top: 5px; font-size: 10pt; }
                    .footer { text-align: center; margin-top: 30px; padding-top: 10px; border-top: 1px solid #ccc; font-size: 8pt; color: #666; }
                    .registro-info { font-size: 9pt; color: #666; margin-top: 20px; text-align: center; }
                    .btn-print { display: block; margin: 20px auto; padding: 12px 30px; background: #1e3c72; color: white; border: none; border-radius: 8px; font-weight: bold; cursor: pointer; font-size: 14px; }
                    @media print { .no-print { display: none; } }
                </style>
            </head>
            <body>
                <button class="btn-print no-print" onclick="window.print()">🖨️ Imprimir</button>
                <div class="header">
                    <h1>IEMA Pleno: São Luís - Centro</h1>
                    <h2 style="font-weight: normal; font-size: 12pt; margin-top: 5px;">Sistema de Substituição de Professores</h2>
                </div>
                <div class="titulo">📋 Registro de Substituição</div>
                <div class="section-title">👥 Professores Envolvidos</div>
                <div class="professores-box">
                    <div class="professor">
                        <div class="professor-role">Professor Ausente</div>
                        <div class="professor-nome">${s.professorAusenteNome}</div>
                        <div class="professor-detalhes">${s.professorAusenteEmail || ''}<br>${s.professorAusenteEixo || ''}</div>
                    </div>
                    <div class="arrow">➜</div>
                    <div class="professor">
                        <div class="professor-role">Professor Substituto</div>
                        <div class="professor-nome">${s.professorSubstitutoNome}</div>
                        <div class="professor-detalhes">${s.professorSubstitutoEmail || ''}<br>${s.professorSubstitutoEixo || ''}</div>
                    </div>
                </div>
                ${alertaSubstitutoAusenteImpressao}
                <div class="section-title">📚 Informações da Aula</div>
                <div class="info-grid">
                    <div class="info-item"><div class="info-label">Turma:</div><div class="info-value">${s.turma}</div></div>
                    <div class="info-item">
                        <div class="info-label">Horário(s):</div>
                        <div class="info-value">
                            ${(s.horarios && s.horarios.length > 0 ? s.horarios : (s.horario ? [s.horario] : [])).map(h => `${h}º`).join(', ') || '-'}
                        </div>
                    </div>
                    <div class="info-item"><div class="info-label">Data:</div><div class="info-value">${dataExt}</div></div>
                    <div class="info-item"><div class="info-label">Dia da Semana:</div><div class="info-value">${s.diaSemana}</div></div>
                </div>
                <div class="section-title">📝 Motivo</div>
                <div class="info-item"><div class="info-value"><strong>${MOTIVOS_LABELS[s.motivo] || s.motivo}</strong></div></div>
                ${s.motivoDetalhes ? `<div style="margin-top:10px; font-size:10pt;"><strong>Detalhes:</strong> ${s.motivoDetalhes}</div>` : ''}
                ${s.observacoes ? `
                    <div class="section-title">💬 Observações</div>
                    <div class="observacoes">${s.observacoes.replace(/\n/g, '<br>')}</div>
                ` : ''}
                <div class="assinaturas">
                    <div class="assinatura"><div class="assinatura-linha">Professor Substituto</div></div>
                    <div class="assinatura"><div class="assinatura-linha">Coordenação / Setor Pedagógico</div></div>
                </div>
                <div class="registro-info">
                    Registrado por <strong>${s.registradoPorNome}</strong> em ${new Date(s.registradoEm).toLocaleString('pt-BR')}
                </div>
                <div class="footer">
                    <p>Documento gerado automaticamente pelo EducaPleno</p>
                </div>
            </body>
            </html>
        `;

        const win = window.open('', '_blank');
        win.document.write(html);
        win.document.close();
        win.onload = () => setTimeout(() => win.print(), 500);
    },

});
