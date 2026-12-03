// frontend/js/setor-pedagogico/atrasos-lista.js (extraído de setor-pedagogico.js)
// Requer js/setor-pedagogico.js carregado antes.
'use strict';

Object.assign(SetorPedagogico.prototype, {

    async carregarListaAtrasos() {
        const container = document.getElementById('listaAtrasos');
        if (!container) return;

        container.innerHTML = '<div class="text-center py-3"><div class="loading"></div><p>Carregando...</p></div>';

        try {
            const params = new URLSearchParams();
            const mes = document.getElementById('filtroMesAtraso')?.value;
            const busca = document.getElementById('filtroBuscaAtraso')?.value;
            const motivo = document.getElementById('filtroMotivoAtraso')?.value;
            const dataInicio = document.getElementById('filtroDataInicioAtraso')?.value;

            if (mes) params.append('mes', mes);
            if (busca) params.append('busca', busca);
            if (motivo) params.append('motivo', motivo);
            if (dataInicio) params.append('dataInicio', dataInicio);

            const response = await fetch(`/api/atraso-professor/listar?${params.toString()}`, {
                headers: { 'Authorization': `Bearer ${this.token}` }
            });
            const data = await response.json();

            if (data.success) {
                this.atrasosState = this.atrasosState || {};
                this.atrasosState.atrasos = data.atrasos;

                this.renderizarListaAtrasos(data.atrasos);

                const contador = document.getElementById('contadorListaAtrasos');
                if (contador) contador.textContent = `${data.total} registro${data.total !== 1 ? 's' : ''}`;

                const badge = document.getElementById('badgeTotalAtrasos');
                if (badge) badge.textContent = data.total;
            }
        } catch (error) {
            console.error('Erro:', error);
            container.innerHTML = '<div class="empty-state"><i class="fas fa-exclamation-triangle"></i><p>Erro ao carregar</p></div>';
        }
    },

    renderizarListaAtrasos(lista) {
        const container = document.getElementById('listaAtrasos');
        if (!container) return;

        if (lista.length === 0) {
            container.innerHTML = `
                <div class="empty-state">
                    <i class="fas fa-inbox"></i>
                    <h4>Nenhum atraso encontrado</h4>
                    <p>Registre o primeiro atraso ou ajuste os filtros.</p>
                </div>
            `;
            return;
        }

        const MOTIVOS_CORES = {
            'nao_justificado': '#ef4444',
            'problema_transporte': '#f59e0b',
            'problema_pessoal': '#8b5cf6',
            'problema_saude': '#dc2626',
            'transito': '#3b82f6',
            'clima': '#06b6d4',
            'outros': '#64748b'
        };

        container.innerHTML = `
            <div class="table-responsive">
                <table class="table table-hover">
                    <thead>
                        <tr>
                            <th>Data</th>
                            <th>Horário</th>
                            <th>Professor</th>
                            <th>Turma</th>
                            <th>Minutos</th>
                            <th>Motivo</th>
                            <th>Ações</th>
                        </tr>
                    </thead>
                    <tbody>
                        ${lista.map(a => `
                            <tr>
                                <td>
                                    <strong>${a.dataFormatada}</strong>
                                    <br><small style="color:#6b7280;">${a.diaSemana}</small>
                                </td>
                                <td>
                                    <span class="badge-custom badge-primary">${a.horario}º Horário</span>
                                    ${a.horarioChegada ? `<br><small>Chegou: ${a.horarioChegada}</small>` : ''}
                                </td>
                                <td>
                                    <strong>${this.escapeHtml(a.professorNome)}</strong>
                                    <br><small style="color:#6b7280;">${this.escapeHtml(a.professorEixo || '')}</small>
                                </td>
                                <td>${a.turma ? `<span class="badge-custom badge-gray">${this.escapeHtml(a.turma)}</span>` : '-'}</td>
                                <td>
                                    ${a.minutosAtraso > 0
                                        ? `<span class="badge-custom" style="background: #fee2e2; color: #dc2626;">${a.minutosAtraso} min</span>`
                                        : '-'
                                    }
                                </td>
                                <td>
                                    <span class="badge-custom" style="background:${(MOTIVOS_CORES[a.motivo] || '#64748b')}20; color:${MOTIVOS_CORES[a.motivo] || '#64748b'};">
                                        ${a.motivoLabel}
                                    </span>
                                </td>
                                <td>
                                    <div class="action-buttons">
                                        <button class="btn-action btn-view" onclick="setorPedagogico.verDetalhesAtraso('${a.id}')" title="Ver">
                                            <i class="fas fa-eye"></i>
                                        </button>
                                        <button class="btn-action btn-edit" onclick="setorPedagogico.abrirEdicaoAtraso('${a.id}')" title="Editar">
                                            <i class="fas fa-edit"></i>
                                        </button>
                                        <button class="btn-action btn-delete" onclick="setorPedagogico.excluirAtraso('${a.id}')" title="Excluir">
                                            <i class="fas fa-trash"></i>
                                        </button>
                                    </div>
                                </td>
                            </tr>
                        `).join('')}
                    </tbody>
                </table>
            </div>
        `;
    },

    limparFiltrosAtraso() {
        const mes = document.getElementById('filtroMesAtraso');
        if (mes) mes.value = new Date().toISOString().substring(0, 7);

        const busca = document.getElementById('filtroBuscaAtraso');
        if (busca) busca.value = '';

        const motivo = document.getElementById('filtroMotivoAtraso');
        if (motivo) motivo.value = '';

        const dataInicio = document.getElementById('filtroDataInicioAtraso');
        if (dataInicio) dataInicio.value = '';

        this.carregarListaAtrasos();
    },

    async verDetalhesAtraso(id) {
        try {
            const response = await fetch(`/api/atraso-professor/${id}`, {
                headers: { 'Authorization': `Bearer ${this.token}` }
            });
            const data = await response.json();

            if (!data.success) {
                this.showToast('Atraso não encontrado', 'error');
                return;
            }

            const a = data.atraso;

            const MOTIVOS_LABELS = {
                'nao_justificado': 'Não Justificado',
                'problema_transporte': 'Problema de Transporte',
                'problema_pessoal': 'Problema Pessoal',
                'problema_saude': 'Problema de Saúde',
                'transito': 'Trânsito',
                'clima': 'Condições Climáticas',
                'outros': 'Outros'
            };

            const modalHtml = `
                <div class="modal fade" id="modalDetalhesAtraso" tabindex="-1">
                    <div class="modal-dialog modal-lg">
                        <div class="modal-content">
                            <div class="modal-header" style="background: linear-gradient(135deg, #1e3c72, #2a5298); color: white;">
                                <h5 class="modal-title"><i class="fas fa-clock me-2"></i> Detalhes do Atraso</h5>
                                <button type="button" class="btn-close btn-close-white" data-bs-dismiss="modal"></button>
                            </div>
                            <div class="modal-body">
                                <div style="background: #f0f4ff; padding: 20px; border-radius: 12px; margin-bottom: 20px;">
                                    <div style="display: flex; align-items: center; gap: 15px;">
                                        <div style="width: 60px; height: 60px; border-radius: 50%; background: linear-gradient(135deg, #1e3c72, #2a5298); color: white; display: flex; align-items: center; justify-content: center; font-size: 24px; font-weight: 700;">
                                            ${(a.professorNome || '?').charAt(0).toUpperCase()}
                                        </div>
                                        <div>
                                            <div style="font-weight: 700; font-size: 18px;">${this.escapeHtml(a.professorNome)}</div>
                                            <div style="font-size: 13px; color: #6b7280;">${this.escapeHtml(a.professorEmail || '')}</div>
                                            ${a.professorEixo ? `<div style="font-size: 12px; color: #6b7280; margin-top: 3px;"><i class="fas fa-sitemap"></i> ${this.escapeHtml(a.professorEixo)}</div>` : ''}
                                        </div>
                                    </div>
                                </div>

                                <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 15px;">
                                    <div><strong>Data:</strong> ${new Date(a.data + 'T12:00:00').toLocaleDateString('pt-BR')} (${a.diaSemana})</div>
                                    <div><strong>Horário:</strong> ${a.horario}º Horário</div>
                                    ${a.horarioChegada ? `<div><strong>Chegada:</strong> ${a.horarioChegada}</div>` : ''}
                                    ${a.minutosAtraso ? `<div><strong>Minutos:</strong> ${a.minutosAtraso} min</div>` : ''}
                                    ${a.turma ? `<div><strong>Turma:</strong> ${this.escapeHtml(a.turma)}</div>` : ''}
                                    <div><strong>Motivo:</strong> ${MOTIVOS_LABELS[a.motivo] || a.motivo}</div>
                                </div>

                                ${a.observacoes ? `
                                    <div style="margin-top: 15px;">
                                        <strong>Observações:</strong>
                                        <div style="background: #f9fafb; padding: 15px; border-radius: 10px; margin-top: 5px;">
                                            ${this.escapeHtml(a.observacoes)}
                                        </div>
                                    </div>
                                ` : ''}

                                ${a.motivoDetalhes ? `
                                    <div style="margin-top: 15px;">
                                        <strong>Detalhes do Motivo:</strong>
                                        <div style="background: #f9fafb; padding: 15px; border-radius: 10px; margin-top: 5px;">
                                            ${this.escapeHtml(a.motivoDetalhes)}
                                        </div>
                                    </div>
                                ` : ''}

                                <div style="background: #f0fdf4; padding: 15px; border-radius: 10px; margin-top: 20px; font-size: 13px;">
                                    <i class="fas fa-user-check" style="color: #10b981;"></i>
                                    Registrado por <strong>${this.escapeHtml(a.registradoPorNome)}</strong>
                                    em ${new Date(a.registradoEm).toLocaleString('pt-BR')}
                                </div>
                            </div>
                            <div class="modal-footer">
                                <button class="btn btn-secondary" data-bs-dismiss="modal">Fechar</button>
                            </div>
                        </div>
                    </div>
                </div>
            `;

            const oldModal = document.getElementById('modalDetalhesAtraso');
            if (oldModal) oldModal.remove();

            document.body.insertAdjacentHTML('beforeend', modalHtml);
            new bootstrap.Modal(document.getElementById('modalDetalhesAtraso')).show();

        } catch (error) {
            console.error('Erro:', error);
            this.showToast('Erro ao carregar detalhes', 'error');
        }
    },

    async abrirEdicaoAtraso(id) {
        try {
            const response = await fetch(`/api/atraso-professor/${id}`, {
                headers: { 'Authorization': `Bearer ${this.token}` }
            });
            const data = await response.json();

            if (!data.success) return;

            const a = data.atraso;
            this.atrasosState = this.atrasosState || {};
            this.atrasosState.editandoId = id;

            const MOTIVOS_LABELS = {
                'nao_justificado': 'Não Justificado',
                'problema_transporte': 'Problema de Transporte',
                'problema_pessoal': 'Problema Pessoal',
                'problema_saude': 'Problema de Saúde',
                'transito': 'Trânsito',
                'clima': 'Condições Climáticas',
                'outros': 'Outros'
            };

            const motivosOptions = Object.entries(MOTIVOS_LABELS).map(([key, label]) =>
                `<option value="${key}" ${a.motivo === key ? 'selected' : ''}>${label}</option>`
            ).join('');

            const turmasOptions = (this.atrasosState.turmas || []).map(t =>
                `<option value="${this.escapeHtml(t)}" ${t === a.turma ? 'selected' : ''}>${this.escapeHtml(t)}</option>`
            ).join('');

            let horariosOptions = '';
            for (let i = 1; i <= 9; i++) {
                horariosOptions += `<option value="${i}" ${a.horario === i ? 'selected' : ''}>${i}º Horário</option>`;
            }

            const modalHtml = `
                <div class="modal fade" id="modalEditarAtraso" tabindex="-1">
                    <div class="modal-dialog modal-lg">
                        <div class="modal-content">
                            <div class="modal-header" style="background: linear-gradient(135deg, #f59e0b, #d97706); color: white;">
                                <h5 class="modal-title"><i class="fas fa-edit me-2"></i> Editar Atraso</h5>
                                <button type="button" class="btn-close btn-close-white" data-bs-dismiss="modal"></button>
                            </div>
                            <div class="modal-body">
                                <div style="background: #f0f4ff; padding: 15px; border-radius: 10px; margin-bottom: 20px;">
                                    <strong>${this.escapeHtml(a.professorNome)}</strong>
                                    <br><small>${this.escapeHtml(a.professorEmail || '')}</small>
                                </div>

                                <div class="row g-3">
                                    <div class="col-md-4">
                                        <label class="form-label">Data</label>
                                        <input type="date" id="editDataAtraso" class="form-control" value="${a.data}">
                                    </div>
                                    <div class="col-md-4">
                                        <label class="form-label">Horário</label>
                                        <select id="editHorarioAtraso" class="form-select">${horariosOptions}</select>
                                    </div>
                                    <div class="col-md-4">
                                        <label class="form-label">Horário Chegada</label>
                                        <input type="time" id="editHorarioChegadaAtraso" class="form-control" value="${a.horarioChegada || ''}">
                                    </div>
                                </div>

                                <div class="row g-3 mt-3">
                                    <div class="col-md-4">
                                        <label class="form-label">Minutos de Atraso</label>
                                        <input type="number" id="editMinutosAtraso" class="form-control" min="0" max="300" value="${a.minutosAtraso || 0}">
                                    </div>
                                    <div class="col-md-4">
                                        <label class="form-label">Turma</label>
                                        <select id="editTurmaAtraso" class="form-select">
                                            <option value="">Sem turma</option>
                                            ${turmasOptions}
                                        </select>
                                    </div>
                                    <div class="col-md-4">
                                        <label class="form-label">Motivo</label>
                                        <select id="editMotivoAtraso" class="form-select">${motivosOptions}</select>
                                    </div>
                                </div>

                                <div class="mt-3">
                                    <label class="form-label">Detalhes do Motivo</label>
                                    <input type="text" id="editMotivoDetalhesAtraso" class="form-control" value="${this.escapeHtml(a.motivoDetalhes || '')}">
                                </div>

                                <div class="mt-3">
                                    <label class="form-label">Observações</label>
                                    <textarea id="editObservacoesAtraso" class="form-control" rows="3">${this.escapeHtml(a.observacoes || '')}</textarea>
                                </div>
                            </div>
                            <div class="modal-footer">
                                <button class="btn btn-secondary" data-bs-dismiss="modal">Cancelar</button>
                                <button class="btn btn-primary" onclick="setorPedagogico.salvarEdicaoAtraso()">
                                    <i class="fas fa-save me-2"></i> Salvar
                                </button>
                            </div>
                        </div>
                    </div>
                </div>
            `;

            const oldModal = document.getElementById('modalEditarAtraso');
            if (oldModal) oldModal.remove();

            document.body.insertAdjacentHTML('beforeend', modalHtml);
            new bootstrap.Modal(document.getElementById('modalEditarAtraso')).show();

        } catch (error) {
            console.error('Erro:', error);
            this.showToast('Erro ao carregar atraso', 'error');
        }
    },

    async salvarEdicaoAtraso() {
        if (!this.atrasosState || !this.atrasosState.editandoId) return;

        const dados = {
            data: document.getElementById('editDataAtraso')?.value,
            horario: parseInt(document.getElementById('editHorarioAtraso')?.value),
            horarioChegada: document.getElementById('editHorarioChegadaAtraso')?.value || '',
            minutosAtraso: parseInt(document.getElementById('editMinutosAtraso')?.value) || 0,
            turma: document.getElementById('editTurmaAtraso')?.value || '',
            motivo: document.getElementById('editMotivoAtraso')?.value,
            motivoDetalhes: document.getElementById('editMotivoDetalhesAtraso')?.value || '',
            observacoes: document.getElementById('editObservacoesAtraso')?.value || ''
        };

        if (!dados.data || !dados.horario) {
            this.showToast('Preencha data e horário', 'warning');
            return;
        }

        try {
            const response = await fetch(`/api/atraso-professor/${this.atrasosState.editandoId}`, {
                method: 'PUT',
                headers: {
                    'Authorization': `Bearer ${this.token}`,
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify(dados)
            });

            const result = await response.json();

            if (result.success) {
                this.showToast('✅ Atraso atualizado!', 'success');
                bootstrap.Modal.getInstance(document.getElementById('modalEditarAtraso'))?.hide();
                await this.carregarListaAtrasos();
                await this.carregarDashboardAtrasos();
            } else {
                throw new Error(result.error || 'Erro ao atualizar');
            }
        } catch (error) {
            this.showToast(error.message, 'error');
        }
    },

    async excluirAtraso(id) {
        const confirmar = await this.confirmarAcao('⚠️ Tem certeza que deseja excluir este registro de atraso?\n\nEsta ação não pode ser desfeita.');
        if (!confirmar) return;

        try {
            const response = await fetch(`/api/atraso-professor/${id}`, {
                method: 'DELETE',
                headers: { 'Authorization': `Bearer ${this.token}` }
            });

            const data = await response.json();

            if (data.success) {
                this.showToast('✅ Atraso excluído!', 'success');
                await this.carregarListaAtrasos();
                await this.carregarDashboardAtrasos();
            }
        } catch (error) {
            this.showToast('Erro ao excluir', 'error');
        }
    },

});
