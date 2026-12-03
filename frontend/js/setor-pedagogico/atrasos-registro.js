// frontend/js/setor-pedagogico/atrasos-registro.js (extraído de setor-pedagogico.js)
// Requer js/setor-pedagogico.js carregado antes.
'use strict';

Object.assign(SetorPedagogico.prototype, {

    // ============================================================================
    // 🔥 MÓDULO DE ATRASOS
    // ============================================================================
    async carregarConteudoAtrasos() {
        // 🔥 Limpa intervalo anterior (evita vazamento)
        if (this._intervaloHorarioAtraso) {
            clearInterval(this._intervaloHorarioAtraso);
            this._intervaloHorarioAtraso = null;
        }

        const container = document.querySelector('#sp-atrasos');
        if (!container) return;

        container.innerHTML = `
            <div class="text-center py-5">
                <div class="loading"></div>
                <p class="mt-3 text-muted">Carregando módulo de atrasos...</p>
            </div>
        `;

        try {
            // 🚀 Em paralelo
            const [professoresRes, turmasRes] = await Promise.allSettled([
                fetch('/api/atraso-professor/professores', {
                    headers: { 'Authorization': `Bearer ${this.token}` }
                }).then(r => r.json()),
                fetch('/api/atraso-professor/turmas', {
                    headers: { 'Authorization': `Bearer ${this.token}` }
                }).then(r => r.json())
            ]);

            if (professoresRes.status === 'fulfilled' && professoresRes.value.success) {
                this.atrasosState = this.atrasosState || {};
                this.atrasosState.professores = professoresRes.value.professores;
            }

            if (turmasRes.status === 'fulfilled' && turmasRes.value.success) {
                this.atrasosState = this.atrasosState || {};
                this.atrasosState.turmas = turmasRes.value.turmas;
            }

            container.innerHTML = this.getHTMLAtrasos();

            setTimeout(() => {
                this.inicializarEventosAtrasos();
            }, 100);

        } catch (error) {
            console.error('❌ Erro ao carregar módulo de atrasos:', error);
            container.innerHTML = `
                <div class="alert alert-danger m-4">
                    <i class="fas fa-exclamation-triangle"></i>
                    Erro ao carregar módulo de atrasos: ${error.message}
                </div>
            `;
        }
    },

    getHTMLAtrasos() {
        return `
            <ul class="nav nav-pills mb-3" role="tablist" style="gap: 8px;">
                <li class="nav-item">
                    <button class="nav-link active" id="atraso-registrar-tab" data-bs-toggle="pill" data-bs-target="#atraso-registrar" type="button">
                        <i class="fas fa-plus-circle"></i> Registrar
                    </button>
                </li>
                <li class="nav-item">
                    <button class="nav-link" id="atraso-lista-tab" data-bs-toggle="pill" data-bs-target="#atraso-lista" type="button">
                        <i class="fas fa-list"></i> Lista
                        <span class="badge bg-danger ms-1" id="badgeTotalAtrasos">0</span>
                    </button>
                </li>
                <li class="nav-item">
                    <button class="nav-link" id="atraso-dashboard-tab" data-bs-toggle="pill" data-bs-target="#atraso-dashboard" type="button">
                        <i class="fas fa-chart-line"></i> Dashboard
                    </button>
                </li>
                <li class="nav-item">
                    <button class="nav-link" id="atraso-relatorios-tab" data-bs-toggle="pill" data-bs-target="#atraso-relatorios" type="button">
                        <i class="fas fa-file-alt"></i> Relatórios
                    </button>
                </li>
            </ul>

            <div class="tab-content">
                <div class="tab-pane fade show active" id="atraso-registrar">
                    <div class="card mb-3">
                        <div class="card-body">
                            <div class="etapa-header">
                                <div class="etapa-numero">1</div>
                                <div class="etapa-titulo">
                                    <h5><i class="fas fa-user-clock me-2"></i> Professor Atrasado</h5>
                                    <small class="text-muted">Selecione o professor que chegou atrasado</small>
                                </div>
                            </div>

                            <div class="professor-selecionado-box mt-3" id="professorSelecionadoAtraso" style="display: none;">
                                <div class="professor-selecionado-content">
                                    <div class="professor-avatar-lg" id="avatarProfessorAtraso">?</div>
                                    <div class="professor-selecionado-info">
                                        <strong id="nomeProfessorAtraso">-</strong>
                                        <small id="emailProfessorAtraso">-</small>
                                    </div>
                                    <button class="btn btn-sm btn-outline-danger" onclick="setorPedagogico.limparProfessorAtraso()">
                                        <i class="fas fa-times"></i>
                                    </button>
                                </div>
                            </div>

                            <div class="search-box mt-3">
                                <i class="fas fa-search"></i>
                                <input type="text" id="buscaProfessorAtraso" placeholder="Buscar professor por nome, email ou matrícula...">
                            </div>
                            <div class="professor-list mt-3" id="listaProfessoresAtraso">
                                <div class="text-center py-3">
                                    <div class="loading"></div>
                                    <p>Carregando professores...</p>
                                </div>
                            </div>
                        </div>
                    </div>

                    <div class="card mb-3" id="cardDetalhesAtraso" style="display: none;">
                        <div class="card-body">
                            <div class="etapa-header">
                                <div class="etapa-numero">2</div>
                                <div class="etapa-titulo">
                                    <h5><i class="fas fa-clipboard-list me-2"></i> Detalhes do Atraso</h5>
                                    <small class="text-muted">Informe os dados do atraso</small>
                                </div>
                            </div>

                            <div class="row g-3 mt-3">
                                <div class="col-md-4">
                                    <label class="form-label">Data do Atraso <span class="text-danger">*</span></label>
                                    <input type="date" id="inputDataAtraso" class="form-control">
                                </div>
                                <div class="col-md-4">
                                    <label class="form-label">Horário da Aula <span class="text-danger">*</span></label>
                                    <select id="selectHorarioAtraso" class="form-select">
                                        <option value="">Selecione...</option>
                                        <option value="1">1º Horário</option>
                                        <option value="2">2º Horário</option>
                                        <option value="3">3º Horário</option>
                                        <option value="4">4º Horário</option>
                                        <option value="5">5º Horário</option>
                                        <option value="6">6º Horário</option>
                                        <option value="7">7º Horário</option>
                                        <option value="8">8º Horário</option>
                                        <option value="9">9º Horário</option>
                                    </select>
                                </div>
                                <div class="col-md-4">
                                    <label class="form-label">Horário de Chegada</label>
                                    <input type="time" id="inputHorarioChegadaAtraso" class="form-control">
                                </div>
                            </div>

                            <div class="row g-3 mt-3">
                                <div class="col-md-4">
                                    <label class="form-label">Minutos de Atraso</label>
                                    <input type="number" id="inputMinutosAtraso" class="form-control" min="0" max="300" placeholder="Ex: 15">
                                </div>
                                <div class="col-md-4">
                                    <label class="form-label">Turma</label>
                                    <select id="selectTurmaAtraso" class="form-select">
                                        <option value="">Selecione a turma...</option>
                                    </select>
                                </div>
                                <div class="col-md-4">
                                    <label class="form-label">Motivo</label>
                                    <select id="selectMotivoAtraso" class="form-select" onchange="setorPedagogico.toggleMotivoDetalhesAtraso()">
                                        <option value="nao_justificado">Não Justificado</option>
                                        <option value="problema_transporte">Problema de Transporte</option>
                                        <option value="problema_pessoal">Problema Pessoal</option>
                                        <option value="problema_saude">Problema de Saúde</option>
                                        <option value="transito">Trânsito</option>
                                        <option value="clima">Condições Climáticas</option>
                                        <option value="outros">Outros</option>
                                    </select>
                                </div>
                            </div>

                            <div class="mt-3" id="grupoMotivoDetalhesAtraso" style="display: none;">
                                <label class="form-label">Especifique o Motivo</label>
                                <input type="text" id="inputMotivoDetalhesAtraso" class="form-control" placeholder="Descreva o motivo...">
                            </div>

                            <div class="mt-3">
                                <label class="form-label">Observações</label>
                                <textarea id="inputObservacoesAtraso" class="form-control" rows="3" placeholder="Informações adicionais (opcional)..."></textarea>
                            </div>

                            <div class="info-preenchimento mt-3">
                                <i class="fas fa-clock"></i>
                                <div>
                                    <strong>Horário do Preenchimento:</strong>
                                    <span id="horarioPreenchimentoAtraso"></span>
                                </div>
                            </div>

                            <div class="d-flex gap-2 mt-4 justify-content-end">
                                <button class="btn btn-secondary" onclick="setorPedagogico.resetarFormularioAtraso()">
                                    <i class="fas fa-times me-2"></i> Cancelar
                                </button>
                                <button class="btn btn-primary" onclick="setorPedagogico.registrarAtraso()" id="btnRegistrarAtraso">
                                    <i class="fas fa-save me-2"></i> Registrar Atraso
                                </button>
                            </div>
                        </div>
                    </div>
                </div>

                <div class="tab-pane fade" id="atraso-lista">
                    <div class="card mb-3">
                        <div class="card-body">
                            <h6 class="card-title"><i class="fas fa-filter me-2"></i> Filtros</h6>
                            <div class="row g-3">
                                <div class="col-md-3">
                                    <label class="form-label">Mês</label>
                                    <input type="month" id="filtroMesAtraso" class="form-control">
                                </div>
                                <div class="col-md-3">
                                    <label class="form-label">Professor</label>
                                    <input type="text" id="filtroBuscaAtraso" class="form-control" placeholder="Nome...">
                                </div>
                                <div class="col-md-2">
                                    <label class="form-label">Motivo</label>
                                    <select id="filtroMotivoAtraso" class="form-select">
                                        <option value="">Todos</option>
                                        <option value="nao_justificado">Não Justificado</option>
                                        <option value="problema_transporte">Transporte</option>
                                        <option value="problema_pessoal">Pessoal</option>
                                        <option value="problema_saude">Saúde</option>
                                        <option value="transito">Trânsito</option>
                                        <option value="clima">Clima</option>
                                        <option value="outros">Outros</option>
                                    </select>
                                </div>
                                <div class="col-md-2">
                                    <label class="form-label">Data Início</label>
                                    <input type="date" id="filtroDataInicioAtraso" class="form-control">
                                </div>
                                <div class="col-md-2 d-flex align-items-end gap-2">
                                    <button class="btn btn-secondary flex-fill" onclick="setorPedagogico.limparFiltrosAtraso()">
                                        <i class="fas fa-eraser"></i>
                                    </button>
                                    <button class="btn btn-primary flex-fill" onclick="setorPedagogico.carregarListaAtrasos()">
                                        <i class="fas fa-search"></i>
                                    </button>
                                </div>
                            </div>
                        </div>
                    </div>
                    <div class="card">
                        <div class="card-body">
                            <div class="d-flex justify-content-between align-items-center mb-3">
                                <h6 class="card-title mb-0"><i class="fas fa-list me-2"></i> Atrasos Registrados</h6>
                                <span class="badge bg-primary" id="contadorListaAtrasos">0 registros</span>
                            </div>
                            <div id="listaAtrasos"></div>
                        </div>
                    </div>
                </div>

                <div class="tab-pane fade" id="atraso-dashboard">
                    <div class="card mb-3">
                        <div class="card-body">
                            <div class="row g-3 align-items-end">
                                <div class="col-md-4">
                                    <label class="form-label">Mês de Referência</label>
                                    <input type="month" id="dashboardMesAtraso" class="form-control">
                                </div>
                                <div class="col-md-3">
                                    <button class="btn btn-primary w-100" onclick="setorPedagogico.carregarDashboardAtrasos()">
                                        <i class="fas fa-sync-alt me-2"></i> Atualizar
                                    </button>
                                </div>
                            </div>
                        </div>
                    </div>

                    <div class="row mb-4">
                        <div class="col-md-3 mb-3">
                            <div class="metric-card">
                                <i class="fas fa-clock fa-2x text-primary mb-2"></i>
                                <div class="metric-value" id="atrasoStatTotalMes">0</div>
                                <div class="metric-label">Atrasos no Mês</div>
                            </div>
                        </div>
                        <div class="col-md-3 mb-3">
                            <div class="metric-card">
                                <i class="fas fa-calendar-day fa-2x text-success mb-2"></i>
                                <div class="metric-value" id="atrasoStatMediaDiaria">0</div>
                                <div class="metric-label">Média Diária</div>
                            </div>
                        </div>
                        <div class="col-md-3 mb-3">
                            <div class="metric-card">
                                <i class="fas fa-user-clock fa-2x text-warning mb-2"></i>
                                <div class="metric-value" id="atrasoStatProfessores">0</div>
                                <div class="metric-label">Professores</div>
                            </div>
                        </div>
                        <div class="col-md-3 mb-3">
                            <div class="metric-card">
                                <i class="fas fa-hourglass-half fa-2x text-danger mb-2"></i>
                                <div class="metric-value" id="atrasoStatTotalMinutos">0</div>
                                <div class="metric-label">Tempo Total</div>
                            </div>
                        </div>
                    </div>

                    <div class="row">
                        <div class="col-md-6 mb-4">
                            <div class="card h-100">
                                <div class="card-body">
                                    <h6 class="card-title"><i class="fas fa-chart-pie"></i> Por Motivo</h6>
                                    <canvas id="atrasoChartMotivos"></canvas>
                                </div>
                            </div>
                        </div>
                        <div class="col-md-6 mb-4">
                            <div class="card h-100">
                                <div class="card-body">
                                    <h6 class="card-title"><i class="fas fa-chart-bar"></i> Por Horário</h6>
                                    <canvas id="atrasoChartHorarios"></canvas>
                                </div>
                            </div>
                        </div>
                        <div class="col-md-6 mb-4">
                            <div class="card h-100">
                                <div class="card-body">
                                    <h6 class="card-title"><i class="fas fa-chart-line"></i> Por Dia</h6>
                                    <canvas id="atrasoChartDias"></canvas>
                                </div>
                            </div>
                        </div>
                        <div class="col-md-6 mb-4">
                            <div class="card h-100">
                                <div class="card-body">
                                    <h6 class="card-title"><i class="fas fa-trophy"></i> Professores com Mais Atrasos</h6>
                                    <div id="atrasoRankingProfessores" class="ranking-list mt-3"></div>
                                </div>
                            </div>
                        </div>
                    </div>

                    <div class="card">
                        <div class="card-body">
                            <h6 class="card-title"><i class="fas fa-history"></i> Últimos Atrasos</h6>
                            <div id="atrasoUltimosRegistros" class="mt-3"></div>
                        </div>
                    </div>
                </div>

                <div class="tab-pane fade" id="atraso-relatorios">
                    <div class="card mb-3">
                        <div class="card-body">
                            <h6 class="card-title"><i class="fas fa-file-alt me-2"></i> Gerar Relatório</h6>
                            <div class="row g-3">
                                <div class="col-md-3">
                                    <label class="form-label">Mês</label>
                                    <input type="month" id="relatorioMesAtraso" class="form-control">
                                </div>
                                <div class="col-md-3">
                                    <label class="form-label">Data Início</label>
                                    <input type="date" id="relatorioDataInicioAtraso" class="form-control">
                                </div>
                                <div class="col-md-3">
                                    <label class="form-label">Data Fim</label>
                                    <input type="date" id="relatorioDataFimAtraso" class="form-control">
                                </div>
                                <div class="col-md-3">
                                    <label class="form-label">Professor</label>
                                    <select id="relatorioProfessorAtraso" class="form-select">
                                        <option value="">Todos</option>
                                    </select>
                                </div>
                                <div class="col-md-3">
                                    <label class="form-label">Motivo</label>
                                    <select id="relatorioMotivoAtraso" class="form-select">
                                        <option value="">Todos</option>
                                        <option value="nao_justificado">Não Justificado</option>
                                        <option value="problema_transporte">Transporte</option>
                                        <option value="problema_pessoal">Pessoal</option>
                                        <option value="problema_saude">Saúde</option>
                                        <option value="transito">Trânsito</option>
                                        <option value="clima">Clima</option>
                                        <option value="outros">Outros</option>
                                    </select>
                                </div>
                                <div class="col-md-3">
                                    <label class="form-label">&nbsp;</label>
                                    <button class="btn btn-primary w-100" onclick="setorPedagogico.gerarRelatorioAtrasos()">
                                        <i class="fas fa-search me-2"></i> Gerar
                                    </button>
                                </div>
                                <div class="col-md-6">
                                    <label class="form-label">&nbsp;</label>
                                    <div class="btn-group w-100">
                                        <button class="btn btn-success" onclick="setorPedagogico.exportarCSVAtrasos()" id="btnExportarCSVAtraso" disabled>
                                            <i class="fas fa-file-csv me-1"></i> CSV
                                        </button>
                                        <button class="btn btn-danger" onclick="setorPedagogico.imprimirRelatorioAtrasos()" id="btnImprimirRelatorioAtraso" disabled>
                                            <i class="fas fa-print me-1"></i> PDF
                                        </button>
                                    </div>
                                </div>
                            </div>
                        </div>
                    </div>
                    <div id="resultadoRelatorioAtrasos">
                        <div class="text-center py-5">
                            <i class="fas fa-chart-line fa-3x text-muted mb-3"></i>
                            <p class="text-muted">Selecione os filtros e clique em Gerar</p>
                        </div>
                    </div>
                </div>
            </div>
        `;
    },

    inicializarEventosAtrasos() {
        const hoje = getDataLocalISO();
        const mesAtual = new Date().toISOString().substring(0, 7);

        const inputData = document.getElementById('inputDataAtraso');
        if (inputData) inputData.value = hoje;

        ['filtroMesAtraso', 'dashboardMesAtraso', 'relatorioMesAtraso'].forEach(id => {
            const el = document.getElementById(id);
            if (el) el.value = mesAtual;
        });

        // 🚀 Em paralelo
        Promise.allSettled([
            this.carregarProfessoresAtraso(),
            this.carregarTurmasAtraso(),
            this.carregarListaAtrasos()
        ]);

        const busca = document.getElementById('buscaProfessorAtraso');
        if (busca) {
            busca.addEventListener('input', (e) => {
                this.filtrarProfessoresAtraso(e.target.value);
            });
        }

        const selectMotivo = document.getElementById('selectMotivoAtraso');
        if (selectMotivo) {
            selectMotivo.addEventListener('change', () => this.toggleMotivoDetalhesAtraso());
        }

        document.getElementById('atraso-dashboard-tab')?.addEventListener('shown.bs.tab', () => {
            this.carregarDashboardAtrasos();
        });

        this.preencherSelectProfessoresAtraso();
    },

    toggleMotivoDetalhesAtraso() {
        const motivo = document.getElementById('selectMotivoAtraso')?.value;
        const grupo = document.getElementById('grupoMotivoDetalhesAtraso');

        if (motivo === 'outros') {
            grupo.style.display = 'block';
        } else {
            grupo.style.display = 'none';
            const input = document.getElementById('inputMotivoDetalhesAtraso');
            if (input) input.value = '';
        }
    },

    async carregarProfessoresAtraso() {
        const container = document.getElementById('listaProfessoresAtraso');
        if (!container) return;

        try {
            const response = await fetch('/api/atraso-professor/professores', {
                headers: { 'Authorization': `Bearer ${this.token}` }
            });
            const data = await response.json();

            if (data.success) {
                this.atrasosState = this.atrasosState || {};
                this.atrasosState.professores = data.professores;
                this.renderizarListaProfessoresAtraso(data.professores);
            }
        } catch (error) {
            console.error('Erro ao carregar professores:', error);
            container.innerHTML = '<div class="empty-state"><i class="fas fa-exclamation-triangle"></i><p>Erro ao carregar</p></div>';
        }
    },

    renderizarListaProfessoresAtraso(lista) {
        const container = document.getElementById('listaProfessoresAtraso');
        if (!container) return;

        if (lista.length === 0) {
            container.innerHTML = `
                <div class="empty-state">
                    <i class="fas fa-user-slash"></i>
                    <p>Nenhum professor encontrado</p>
                </div>
            `;
            return;
        }

        container.innerHTML = lista.map(p => `
            <div class="professor-item" data-id="${p.id}" onclick="setorPedagogico.selecionarProfessorAtraso('${p.id}')">
                <div class="professor-avatar">${(p.nome || '?').charAt(0).toUpperCase()}</div>
                <div class="professor-info">
                    <div class="professor-nome">${this.escapeHtml(p.nome)}</div>
                    <div class="professor-detalhes">
                        <span><i class="fas fa-envelope"></i> ${this.escapeHtml(p.email || 'Sem email')}</span>
                        <span><i class="fas fa-phone"></i> ${p.telefone || 'N/A'}</span>
                        <span><i class="fas fa-sitemap"></i> ${this.escapeHtml(p.eixo || 'Sem eixo')}</span>
                    </div>
                </div>
            </div>
        `).join('');
    },

    filtrarProfessoresAtraso(termo) {
        if (!this.atrasosState || !this.atrasosState.professores) return;

        const termoLower = (termo || '').toLowerCase();
        let filtrados = this.atrasosState.professores;

        if (termoLower) {
            filtrados = filtrados.filter(p =>
                (p.nome || '').toLowerCase().includes(termoLower) ||
                (p.email || '').toLowerCase().includes(termoLower) ||
                (p.matricula || '').toLowerCase().includes(termoLower)
            );
        }

        this.renderizarListaProfessoresAtraso(filtrados);
    },

    selecionarProfessorAtraso(id) {
        if (!this.atrasosState || !this.atrasosState.professores) return;

        const professor = this.atrasosState.professores.find(p => p.id === id);
        if (!professor) return;

        this.atrasosState.professorSelecionado = professor;

        document.querySelectorAll('#listaProfessoresAtraso .professor-item').forEach(el => {
            el.classList.toggle('selected', el.dataset.id === id);
        });

        const box = document.getElementById('professorSelecionadoAtraso');
        if (box) {
            box.style.display = 'block';
            document.getElementById('avatarProfessorAtraso').textContent = (professor.nome || '?').charAt(0).toUpperCase();
            document.getElementById('nomeProfessorAtraso').textContent = professor.nome;
            document.getElementById('emailProfessorAtraso').textContent = professor.email || 'Sem email';
        }

        const lista = document.getElementById('listaProfessoresAtraso');
        if (lista) lista.style.display = 'none';

        const busca = document.getElementById('buscaProfessorAtraso');
        if (busca) busca.style.display = 'none';

        const card = document.getElementById('cardDetalhesAtraso');
        if (card) {
            card.style.display = 'block';
            card.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }

        this.atualizarHorarioPreenchimentoAtraso();

        // 🔥 CORREÇÃO CRÍTICA: limpa interval anterior antes de criar novo
        if (this._intervaloHorarioAtraso) {
            clearInterval(this._intervaloHorarioAtraso);
        }
        this._intervaloHorarioAtraso = setInterval(() => this.atualizarHorarioPreenchimentoAtraso(), 1000);
    },

    limparProfessorAtraso() {
        if (this.atrasosState) {
            this.atrasosState.professorSelecionado = null;
        }

        const box = document.getElementById('professorSelecionadoAtraso');
        if (box) box.style.display = 'none';

        const lista = document.getElementById('listaProfessoresAtraso');
        if (lista) lista.style.display = 'block';

        const busca = document.getElementById('buscaProfessorAtraso');
        if (busca) {
            busca.style.display = 'block';
            busca.value = '';
        }

        const card = document.getElementById('cardDetalhesAtraso');
        if (card) card.style.display = 'none';

        document.querySelectorAll('#listaProfessoresAtraso .professor-item').forEach(el => {
            el.classList.remove('selected');
        });
    },

    atualizarHorarioPreenchimentoAtraso() {
        const el = document.getElementById('horarioPreenchimentoAtraso');
        if (el) {
            el.textContent = new Date().toLocaleString('pt-BR', {
                day: '2-digit', month: '2-digit', year: 'numeric',
                hour: '2-digit', minute: '2-digit', second: '2-digit'
            });
        }
    },

    async carregarTurmasAtraso() {
        try {
            const response = await fetch('/api/atraso-professor/turmas', {
                headers: { 'Authorization': `Bearer ${this.token}` }
            });
            const data = await response.json();

            if (data.success) {
                this.atrasosState = this.atrasosState || {};
                this.atrasosState.turmas = data.turmas;

                const options = data.turmas.map(t => `<option value="${this.escapeHtml(t)}">${this.escapeHtml(t)}</option>`).join('');

                const selectTurma = document.getElementById('selectTurmaAtraso');
                if (selectTurma) {
                    selectTurma.innerHTML = '<option value="">Selecione a turma...</option>' + options;
                }
            }
        } catch (error) {
            console.error('Erro ao carregar turmas:', error);
        }
    },

    async preencherSelectProfessoresAtraso() {
        if (!this.atrasosState || !this.atrasosState.professores) return;

        const select = document.getElementById('relatorioProfessorAtraso');
        if (!select) return;

        select.innerHTML = '<option value="">Todos os professores</option>' +
            this.atrasosState.professores.map(p =>
                `<option value="${p.id}">${this.escapeHtml(p.nome)}</option>`
            ).join('');
    },

    async registrarAtraso() {
        if (!this.atrasosState || !this.atrasosState.professorSelecionado) {
            this.showToast('⚠️ Selecione um professor', 'warning');
            return;
        }

        const data = document.getElementById('inputDataAtraso')?.value;
        const horario = document.getElementById('selectHorarioAtraso')?.value;

        if (!data) {
            this.showToast('⚠️ Informe a data', 'warning');
            return;
        }

        if (!horario) {
            this.showToast('⚠️ Selecione o horário', 'warning');
            return;
        }

        const btn = document.getElementById('btnRegistrarAtraso');
        if (btn) {
            btn.disabled = true;
            btn.innerHTML = '<i class="fas fa-spinner fa-spin me-2"></i> Registrando...';
        }

        try {
            const payload = {
                professorId: this.atrasosState.professorSelecionado.id,
                data,
                horario: parseInt(horario),
                horarioChegada: document.getElementById('inputHorarioChegadaAtraso')?.value || '',
                minutosAtraso: parseInt(document.getElementById('inputMinutosAtraso')?.value) || 0,
                turma: document.getElementById('selectTurmaAtraso')?.value || '',
                observacoes: document.getElementById('inputObservacoesAtraso')?.value || '',
                motivo: document.getElementById('selectMotivoAtraso')?.value || 'nao_justificado',
                motivoDetalhes: document.getElementById('inputMotivoDetalhesAtraso')?.value || ''
            };

            const response = await fetch('/api/atraso-professor/registrar', {
                method: 'POST',
                headers: {
                    'Authorization': `Bearer ${this.token}`,
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify(payload)
            });

            const result = await response.json();

            if (result.success) {
                this.showToast('✅ Atraso registrado!', 'success');
                this.resetarFormularioAtraso();
                await this.carregarListaAtrasos();

                const listaTab = document.getElementById('atraso-lista-tab');
                if (listaTab) new bootstrap.Tab(listaTab).show();
            } else {
                throw new Error(result.error || 'Erro ao registrar');
            }
        } catch (error) {
            console.error('Erro:', error);
            this.showToast(error.message, 'error');
        } finally {
            if (btn) {
                btn.disabled = false;
                btn.innerHTML = '<i class="fas fa-save me-2"></i> Registrar Atraso';
            }
        }
    },

    resetarFormularioAtraso() {
        if (this.atrasosState) {
            this.atrasosState.professorSelecionado = null;
        }

        const box = document.getElementById('professorSelecionadoAtraso');
        if (box) box.style.display = 'none';

        const lista = document.getElementById('listaProfessoresAtraso');
        if (lista) lista.style.display = 'block';

        const busca = document.getElementById('buscaProfessorAtraso');
        if (busca) {
            busca.style.display = 'block';
            busca.value = '';
        }

        const card = document.getElementById('cardDetalhesAtraso');
        if (card) card.style.display = 'none';

        const hoje = getDataLocalISO();
        const inputData = document.getElementById('inputDataAtraso');
        if (inputData) inputData.value = hoje;

        const selectHorario = document.getElementById('selectHorarioAtraso');
        if (selectHorario) selectHorario.value = '';

        const inputChegada = document.getElementById('inputHorarioChegadaAtraso');
        if (inputChegada) inputChegada.value = '';

        const inputMinutos = document.getElementById('inputMinutosAtraso');
        if (inputMinutos) inputMinutos.value = '';

        const selectTurma = document.getElementById('selectTurmaAtraso');
        if (selectTurma) selectTurma.value = '';

        const selectMotivo = document.getElementById('selectMotivoAtraso');
        if (selectMotivo) selectMotivo.value = 'nao_justificado';

        const inputDetalhes = document.getElementById('inputMotivoDetalhesAtraso');
        if (inputDetalhes) inputDetalhes.value = '';

        const inputObs = document.getElementById('inputObservacoesAtraso');
        if (inputObs) inputObs.value = '';

        const grupo = document.getElementById('grupoMotivoDetalhesAtraso');
        if (grupo) grupo.style.display = 'none';

        if (this.atrasosState && this.atrasosState.professores) {
            this.renderizarListaProfessoresAtraso(this.atrasosState.professores);
        }
    },

});
