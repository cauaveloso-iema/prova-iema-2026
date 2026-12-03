// frontend/js/setor-pedagogico/substituicao-registro.js (extraído de setor-pedagogico.js)
// Requer js/setor-pedagogico.js carregado antes.
'use strict';

Object.assign(SetorPedagogico.prototype, {

    // ============================================================================
    // 🔥 SUBSTITUIÇÃO DE PROFESSORES
    // ============================================================================
    async loadSubstituicaoProfessores() {
        // 🔥 Limpa intervalos anteriores (evita vazamento)
        if (this._intervaloHorarioSubstituicao) {
            clearInterval(this._intervaloHorarioSubstituicao);
            this._intervaloHorarioSubstituicao = null;
        }

        const content = document.getElementById('content');

        if (!this.temPermissaoSubstituicao) {
            content.innerHTML = `
                <div class="alert alert-warning m-4">
                    <i class="fas fa-lock"></i>
                    <strong>Acesso Restrito</strong>
                    <p>Você não tem permissão para acessar este módulo.</p>
                </div>
            `;
            return;
        }

        content.innerHTML = `
            <div class="substituicao-professores-container">
                <ul class="nav nav-tabs mb-3" role="tablist">
                    <li class="nav-item">
                        <button class="nav-link active" id="sp-registrar-tab" data-bs-toggle="tab" data-bs-target="#sp-registrar" type="button">
                            <i class="fas fa-plus-circle"></i> Registrar
                        </button>
                    </li>
                    <li class="nav-item">
                        <button class="nav-link" id="sp-lista-tab" data-bs-toggle="tab" data-bs-target="#sp-lista" type="button">
                            <i class="fas fa-list"></i> Substituições
                            <span class="badge bg-danger ms-1" id="badgeTotalSubstituicoes">0</span>
                        </button>
                    </li>
                    <li class="nav-item">
                        <button class="nav-link" id="sp-dashboard-tab" data-bs-toggle="tab" data-bs-target="#sp-dashboard" type="button">
                            <i class="fas fa-chart-line"></i> Dashboard
                        </button>
                    </li>
                    <li class="nav-item">
                        <button class="nav-link" id="sp-relatorios-tab" data-bs-toggle="tab" data-bs-target="#sp-relatorios" type="button">
                            <i class="fas fa-file-alt"></i> Relatórios
                        </button>
                    </li>
                    <li class="nav-item">
                        <button class="nav-link" id="sp-atrasos-tab" data-bs-toggle="tab" data-bs-target="#sp-atrasos" type="button">
                            <i class="fas fa-clock"></i> Atrasos
                            <span class="badge bg-warning text-dark ms-1" id="badgeTotalAtrasos">0</span>
                        </button>
                    </li>
                </ul>

                <div class="tab-content">
                    <div class="tab-pane fade show active" id="sp-registrar">

                        <div class="card mb-3" style="border: 2px solid #e0e7ff; background: linear-gradient(135deg, #f8faff 0%, #eef2ff 100%);">
                            <div class="card-body d-flex justify-content-between align-items-center flex-wrap gap-3">
                                <div style="display: flex; align-items: center; gap: 15px;">
                                    <div style="
                                        width: 55px; height: 55px; border-radius: 12px;
                                        background: linear-gradient(135deg, #6366f1, #8b5cf6);
                                        color: white; display: flex; align-items: center;
                                        justify-content: center; font-size: 24px;
                                        box-shadow: 0 4px 12px rgba(99, 102, 241, 0.3);
                                    ">
                                        <i class="fas fa-users-cog"></i>
                                    </div>
                                    <div>
                                        <h5 class="mb-1" style="color: #1e293b; font-weight: 700;">
                                            Gerenciar Professores
                                        </h5>
                                        <small class="text-muted">
                                            Visualize, cadastre, edite ou exclua professores do sistema
                                        </small>
                                    </div>
                                </div>
                                <button class="btn btn-primary"
                                        onclick="setorPedagogico.abrirGerenciarProfessores()"
                                        style="background: linear-gradient(135deg, #6366f1, #8b5cf6); border: none; border-radius: 10px; padding: 10px 22px; font-weight: 600; box-shadow: 0 4px 12px rgba(99, 102, 241, 0.3);">
                                    <i class="fas fa-user-plus me-2"></i> Gerenciar Professores
                                </button>
                            </div>
                        </div>

                        <div class="card mb-3" id="cardProfessorAusente">
                            <div class="card-body">
                                <div class="etapa-header">
                                    <div class="etapa-numero">1</div>
                                    <div class="etapa-titulo">
                                        <h5><i class="fas fa-user-slash me-2"></i> Professor Ausente</h5>
                                        <small class="text-muted">Selecione o professor que estará ausente</small>
                                    </div>
                                </div>
                                <div class="search-box mt-3">
                                    <i class="fas fa-search"></i>
                                    <input type="text" id="buscaProfessorAusente" placeholder="Buscar professor por nome, email ou matrícula...">
                                </div>
                                <div class="professor-list mt-3" id="listaProfessoresAusentes">
                                    <div class="text-center py-3"><div class="loading"></div><p>Carregando professores...</p></div>
                                </div>
                            </div>
                        </div>

                        <div class="card mb-3" id="cardProfessorSubstituto" style="display: none;">
                            <div class="card-body">
                                <div class="etapa-header">
                                    <div class="etapa-numero">2</div>
                                    <div class="etapa-titulo">
                                        <h5><i class="fas fa-user-check me-2"></i> Professor Substituto</h5>
                                        <small class="text-muted">Selecione quem irá substituir</small>
                                    </div>
                                </div>
                                <div class="search-box mt-3">
                                    <i class="fas fa-search"></i>
                                    <input type="text" id="buscaProfessorSubstituto" placeholder="Buscar professor substituto...">
                                </div>
                                <div class="professor-list mt-3" id="listaProfessoresSubstitutos">
                                    <div class="text-center py-3"><div class="loading"></div><p>Carregando professores...</p></div>
                                </div>

                                <div class="mt-3">
                                    <div style="background: #fef2f2; border: 2px solid #fecaca; border-radius: 12px; padding: 15px;">
                                        <label style="display: flex; align-items: center; gap: 12px; cursor: pointer;">
                                            <input type="checkbox" id="checkSemSubstituto"
                                                onchange="setorPedagogico.toggleSemSubstituto()"
                                                style="width: 22px; height: 22px; accent-color: #dc2626; cursor: pointer;">
                                            <div>
                                                <strong style="font-size: 1rem; color: #dc2626;">
                                                    <i class="fas fa-user-slash"></i> Não há substituto disponível
                                                </strong>
                                                <p style="margin: 5px 0 0; font-size: 0.85rem; color: #991b1b;">
                                                    Marque esta opção quando ninguém puder substituir o professor ausente
                                                </p>
                                            </div>
                                        </label>

                                        <div id="camposSemSubstituto" style="display: none; margin-top: 15px; padding-top: 15px; border-top: 1px solid #fecaca;">
                                            <div class="mb-3">
                                                <label class="form-label" style="color: #991b1b; font-weight: 600;">
                                                    <i class="fas fa-exclamation-circle"></i> Motivo da Ausência do Substituto
                                                </label>
                                                <select id="selectMotivoSemSubstituto" class="form-select" style="border-color: #fecaca;">
                                                    <option value="">Selecione o motivo...</option>
                                                    <option value="falta_substituto">Falta do Substituto</option>
                                                    <option value="atestado_substituto">Atestado Médico</option>
                                                    <option value="emergencia">Emergência</option>
                                                    <option value="conflito_horario">Conflito de Horário</option>
                                                    <option value="outros">Outros</option>
                                                </select>
                                            </div>
                                            <div class="mb-0">
                                                <label class="form-label" style="color: #991b1b; font-weight: 600;">
                                                    <i class="fas fa-comment"></i> Observações
                                                </label>
                                                <textarea id="inputObservacoesSemSubstituto" class="form-control" rows="2"
                                                        placeholder="Informações adicionais sobre a ausência do substituto..."
                                                        style="border-color: #fecaca;"></textarea>
                                            </div>
                                        </div>
                                    </div>
                                </div>
                            </div>
                        </div>

                        <div class="card mb-3" id="cardDetalhes" style="display: none;">
                            <div class="card-body">
                                <div class="etapa-header">
                                    <div class="etapa-numero">3</div>
                                    <div class="etapa-titulo">
                                        <h5><i class="fas fa-clipboard-list me-2"></i> Detalhes da Substituição</h5>
                                        <small class="text-muted">Informe os dados da aula</small>
                                    </div>
                                </div>

                                <div class="resumo-professores mt-3">
                                    <div class="resumo-professor">
                                        <div class="resumo-role">AUSENTE</div>
                                        <div class="resumo-nome" id="resumoProfessorAusente">-</div>
                                    </div>
                                    <div class="resumo-arrow"><i class="fas fa-arrow-right"></i></div>
                                    <div class="resumo-professor">
                                        <div class="resumo-role">SUBSTITUTO</div>
                                        <div class="resumo-nome" id="resumoProfessorSubstituto">-</div>
                                    </div>
                                </div>

                                <div class="row g-3 mt-3">
                                    <div class="col-md-6">
                                        <label class="form-label">Turma <span class="text-danger">*</span></label>
                                        <select id="selectTurmaSubstituicao" class="form-select">
                                            <option value="">Selecione a turma...</option>
                                        </select>
                                    </div>
                                    <div class="col-md-6">
                                        <label class="form-label">Data <span class="text-danger">*</span></label>
                                        <input type="date" id="inputDataSubstituicao" class="form-control">
                                    </div>
                                </div>

                                <div class="mt-3">
                                    <label class="form-label">Horário(s) da Aula <span class="text-danger">*</span></label>
                                    <div class="horarios-grid" id="horariosGridSubstituicao">
                                        ${[1,2,3,4,5,6,7,8,9].map(n => `
                                            <div class="horario-card" data-horario="${n}" onclick="setorPedagogico.toggleHorarioSubstituicao(${n})">
                                                <div class="horario-numero">${n}º</div>
                                                <div class="horario-label">Horário</div>
                                            </div>
                                        `).join('')}
                                    </div>
                                    <input type="hidden" id="inputHorariosSubstituicao" value="">
                                    <small class="text-muted d-block mt-2">
                                        <i class="fas fa-info-circle"></i> Clique em vários para selecionar horários consecutivos (ex: 1º e 2º).
                                    </small>
                                </div>

                                <div id="blocoMotivoSubstituicao">
                                    <div class="mt-3">
                                        <label class="form-label">Motivo <span class="text-danger">*</span></label>
                                        <select id="selectMotivoSubstituicao" class="form-select" onchange="setorPedagogico.atualizarMotivoDetalhesSubstituicao()">
                                            <option value="">Selecione o motivo...</option>
                                            <option value="falta_professor">Falta do Professor</option>
                                            <option value="licenca_medica">Licença Médica</option>
                                            <option value="licenca_maternidade_paternidade">Licença Maternidade/Paternidade</option>
                                            <option value="capacitacao_formacao">Capacitação/Formação</option>
                                            <option value="reuniao_externa">Reunião Externa</option>
                                            <option value="problema_pessoal">Problema Pessoal</option>
                                            <option value="atestado">Atestado</option>
                                            <option value="outros">Outros</option>
                                        </select>
                                    </div>

                                    <div class="mt-3" id="grupoMotivoDetalhesSubstituicao" style="display: none;">
                                        <label class="form-label">Especifique o Motivo</label>
                                        <input type="text" id="inputMotivoDetalhesSubstituicao" class="form-control" placeholder="Descreva o motivo...">
                                    </div>
                                </div>

                                <div class="mt-3">
                                    <label class="form-label">Observações</label>
                                    <textarea id="inputObservacoesSubstituicao" class="form-control" rows="3" placeholder="Informações adicionais (opcional)..."></textarea>
                                </div>

                                <div class="info-preenchimento mt-3">
                                    <i class="fas fa-clock"></i>
                                    <div>
                                        <strong>Horário do Preenchimento:</strong>
                                        <span id="horarioPreenchimentoSubstituicao"></span>
                                    </div>
                                </div>

                                <div class="d-flex gap-2 mt-4 justify-content-end">
                                    <button class="btn btn-secondary" onclick="setorPedagogico.resetarFormularioSubstituicao()">
                                        <i class="fas fa-times me-2"></i> Cancelar
                                    </button>
                                    <button class="btn btn-primary" onclick="setorPedagogico.registrarSubstituicao()" id="btnRegistrarSubstituicao">
                                        <i class="fas fa-save me-2"></i> Registrar Substituição
                                    </button>
                                </div>
                            </div>
                        </div>
                    </div>

                    <div class="tab-pane fade" id="sp-lista">
                        <div class="card mb-3">
                            <div class="card-body">
                                <h6 class="card-title"><i class="fas fa-filter me-2"></i> Filtros</h6>
                                <div class="row g-3">
                                    <div class="col-md-3">
                                        <label class="form-label">Mês de Referência</label>
                                        <input type="month" id="filtroMesSubstituicao" class="form-control">
                                    </div>
                                    <div class="col-md-3">
                                        <label class="form-label">Buscar</label>
                                        <input type="text" id="filtroBuscaSubstituicao" class="form-control" placeholder="Nome ou turma...">
                                    </div>
                                    <div class="col-md-2">
                                        <label class="form-label">Turma</label>
                                        <select id="filtroTurmaSubstituicao" class="form-select"><option value="">Todas</option></select>
                                    </div>
                                    <div class="col-md-2">
                                        <label class="form-label">Motivo</label>
                                        <select id="filtroMotivoSubstituicao" class="form-select">
                                            <option value="">Todos</option>
                                            <option value="falta_professor">Falta</option>
                                            <option value="licenca_medica">Licença Médica</option>
                                            <option value="licenca_maternidade_paternidade">Lic. Mat/Pater</option>
                                            <option value="capacitacao_formacao">Capacitação</option>
                                            <option value="reuniao_externa">Reunião</option>
                                            <option value="problema_pessoal">Pessoal</option>
                                            <option value="atestado">Atestado</option>
                                            <option value="sem_substituto">Sem Substituto</option>
                                            <option value="outros">Outros</option>
                                        </select>
                                    </div>
                                    <div class="col-md-2 d-flex align-items-end gap-2">
                                        <button class="btn btn-secondary flex-fill" onclick="setorPedagogico.limparFiltrosSubstituicao()">
                                            <i class="fas fa-eraser"></i>
                                        </button>
                                        <button class="btn btn-primary flex-fill" onclick="setorPedagogico.carregarListaSubstituicoes()">
                                            <i class="fas fa-search"></i>
                                        </button>
                                    </div>
                                </div>
                            </div>
                        </div>
                        <div class="card">
                            <div class="card-body">
                                <div class="d-flex justify-content-between align-items-center mb-3">
                                    <h6 class="card-title mb-0"><i class="fas fa-list me-2"></i> Substituições Registradas</h6>
                                    <span class="badge bg-primary" id="contadorListaSubstituicoes">0 registros</span>
                                </div>
                                <div id="listaSubstituicoes"></div>
                            </div>
                        </div>
                    </div>

                    <div class="tab-pane fade" id="sp-dashboard">
                        <div class="card mb-3">
                            <div class="card-body">
                                <div class="row g-3 align-items-end">
                                    <div class="col-md-4">
                                        <label class="form-label">Mês de Referência</label>
                                        <input type="month" id="dashboardMesSubstituicao" class="form-control">
                                    </div>
                                    <div class="col-md-3">
                                        <button class="btn btn-primary w-100" onclick="setorPedagogico.carregarDashboardSubstituicoes()">
                                            <i class="fas fa-sync-alt me-2"></i> Atualizar
                                        </button>
                                    </div>
                                </div>
                            </div>
                        </div>
                        <div class="row mb-4">
                            <div class="col-md-3 mb-3">
                                <div class="metric-card">
                                    <i class="fas fa-people-arrows fa-2x text-primary mb-2"></i>
                                    <div class="metric-value" id="spStatTotalMes">0</div>
                                    <div class="metric-label">Substituições no Mês</div>
                                </div>
                            </div>
                            <div class="col-md-3 mb-3">
                                <div class="metric-card">
                                    <i class="fas fa-user-slash fa-2x text-warning mb-2"></i>
                                    <div class="metric-value" id="spStatProfessoresAusentes">0</div>
                                    <div class="metric-label">Professores Ausentes</div>
                                </div>
                            </div>
                            <div class="col-md-3 mb-3">
                                <div class="metric-card">
                                    <i class="fas fa-user-check fa-2x text-success mb-2"></i>
                                    <div class="metric-value" id="spStatProfessoresSubstitutos">0</div>
                                    <div class="metric-label">Substitutos</div>
                                </div>
                            </div>
                            <div class="col-md-3 mb-3">
                                <div class="metric-card" style="border-left: 4px solid #dc2626;">
                                    <i class="fas fa-user-times fa-2x text-danger mb-2"></i>
                                    <div class="metric-value" id="spStatSubstitutosAusentes">0</div>
                                    <div class="metric-label">Substitutos Ausentes</div>
                                </div>
                            </div>
                        </div>
                        <div class="row">
                            <div class="col-md-6 mb-4">
                                <div class="card h-100"><div class="card-body">
                                    <h6 class="card-title"><i class="fas fa-chart-pie"></i> Por Motivo</h6>
                                    <canvas id="spChartMotivos"></canvas>
                                </div></div>
                            </div>
                            <div class="col-md-6 mb-4">
                                <div class="card h-100"><div class="card-body">
                                    <h6 class="card-title"><i class="fas fa-chart-bar"></i> Por Horário</h6>
                                    <canvas id="spChartHorarios"></canvas>
                                </div></div>
                            </div>
                            <div class="col-md-6 mb-4">
                                <div class="card h-100"><div class="card-body">
                                    <h6 class="card-title"><i class="fas fa-chart-line"></i> Por Dia</h6>
                                    <canvas id="spChartDias"></canvas>
                                </div></div>
                            </div>
                            <div class="col-md-6 mb-4">
                                <div class="card h-100"><div class="card-body">
                                    <h6 class="card-title"><i class="fas fa-school"></i> Por Turma</h6>
                                    <canvas id="spChartTurmas"></canvas>
                                </div></div>
                            </div>
                        </div>
                        <div class="row">
                            <div class="col-md-6 mb-4">
                                <div class="card h-100"><div class="card-body">
                                    <h6 class="card-title"><i class="fas fa-trophy"></i> Mais Ausentes</h6>
                                    <div id="spRankingAusentes" class="ranking-list mt-3"></div>
                                </div></div>
                            </div>
                            <div class="col-md-6 mb-4">
                                <div class="card h-100"><div class="card-body">
                                    <h6 class="card-title"><i class="fas fa-medal"></i> Mais Substituíram</h6>
                                    <div id="spRankingSubstitutos" class="ranking-list mt-3"></div>
                                </div></div>
                            </div>
                        </div>
                        <div class="card">
                            <div class="card-body">
                                <h6 class="card-title"><i class="fas fa-history"></i> Últimas Substituições</h6>
                                <div id="spUltimasSubstituicoes" class="mt-3"></div>
                            </div>
                        </div>
                    </div>

                    <div class="tab-pane fade" id="sp-relatorios">
                        <div class="card mb-3">
                            <div class="card-body">
                                <h6 class="card-title"><i class="fas fa-file-alt me-2"></i> Gerar Relatório</h6>
                                <div class="row g-3">
                                    <div class="col-md-3">
                                        <label class="form-label">Mês</label>
                                        <input type="month" id="relatorioMesSubstituicao" class="form-control">
                                    </div>
                                    <div class="col-md-3">
                                        <label class="form-label">Data Início</label>
                                        <input type="date" id="relatorioDataInicioSubstituicao" class="form-control">
                                    </div>
                                    <div class="col-md-3">
                                        <label class="form-label">Data Fim</label>
                                        <input type="date" id="relatorioDataFimSubstituicao" class="form-control">
                                    </div>
                                    <div class="col-md-3">
                                        <label class="form-label">Turma</label>
                                        <select id="relatorioTurmaSubstituicao" class="form-select"><option value="">Todas</option></select>
                                    </div>
                                    <div class="col-md-3">
                                        <label class="form-label">Motivo</label>
                                        <select id="relatorioMotivoSubstituicao" class="form-select">
                                            <option value="">Todos</option>
                                            <option value="falta_professor">Falta</option>
                                            <option value="licenca_medica">Licença Médica</option>
                                            <option value="licenca_maternidade_paternidade">Lic. Mat/Pater</option>
                                            <option value="capacitacao_formacao">Capacitação</option>
                                            <option value="reuniao_externa">Reunião</option>
                                            <option value="problema_pessoal">Pessoal</option>
                                            <option value="atestado">Atestado</option>
                                            <option value="sem_substituto">Sem Substituto</option>
                                            <option value="outros">Outros</option>
                                        </select>
                                    </div>
                                    <div class="col-md-3">
                                        <label class="form-label">Substituto Ausente</label>
                                        <select id="relatorioSubstitutoAusenteSubstituicao" class="form-select">
                                            <option value="">Todos</option>
                                            <option value="false">Apenas com substituto</option>
                                            <option value="true">Apenas substituto ausente</option>
                                        </select>
                                    </div>
                                    <div class="col-md-3">
                                        <label class="form-label">&nbsp;</label>
                                        <button class="btn btn-primary w-100" onclick="setorPedagogico.gerarRelatorioSubstituicoes()">
                                            <i class="fas fa-search me-2"></i> Gerar
                                        </button>
                                    </div>
                                    <div class="col-md-6">
                                        <label class="form-label">&nbsp;</label>
                                        <div class="btn-group w-100">
                                            <button class="btn btn-success" onclick="setorPedagogico.exportarCSVSubstituicoes()" id="btnExportarCSVSubstituicao" disabled>
                                                <i class="fas fa-file-csv me-1"></i> CSV
                                            </button>
                                            <button class="btn btn-danger" onclick="setorPedagogico.imprimirRelatorioSubstituicoes()" id="btnImprimirRelatorioSubstituicao" disabled>
                                                <i class="fas fa-print me-1"></i> PDF
                                            </button>
                                        </div>
                                    </div>
                                </div>
                            </div>
                        </div>
                        <div id="resultadoRelatorioSubstituicoes">
                            <div class="text-center py-5">
                                <i class="fas fa-chart-line fa-3x text-muted mb-3"></i>
                                <p class="text-muted">Selecione os filtros e clique em Gerar</p>
                            </div>
                        </div>
                    </div>

                    <div class="tab-pane fade" id="sp-atrasos">
                        <div class="text-center py-5">
                            <div class="loading"></div>
                            <p class="mt-3 text-muted">Carregando módulo de atrasos...</p>
                        </div>
                    </div>
                </div>
            </div>
        `;

        setTimeout(async () => {
            const hoje = getDataLocalISO();
            const mesAtual = new Date().toISOString().substring(0, 7);

            const inputData = document.getElementById('inputDataSubstituicao');
            if (inputData) {
                inputData.value = hoje;
                this.substituicaoState.formData.data = hoje;
            }

            ['filtroMesSubstituicao', 'dashboardMesSubstituicao', 'relatorioMesSubstituicao'].forEach(id => {
                const el = document.getElementById(id);
                if (el) el.value = mesAtual;
            });

            // 🚀 TUDO EM PARALELO (não em cascata)
            await Promise.allSettled([
                this.carregarProfessoresSubstituicao(),
                this.carregarTurmasSubstituicao(),
                this.carregarListaSubstituicoes(),
                this.carregarDashboardSubstituicoes()
            ]);

            const buscaAusente = document.getElementById('buscaProfessorAusente');
            if (buscaAusente) {
                buscaAusente.addEventListener('input', (e) => {
                    this.filtrarProfessoresSubstituicao(e.target.value, 'listaProfessoresAusentes', 'ausente');
                });
            }

            const buscaSubstituto = document.getElementById('buscaProfessorSubstituto');
            if (buscaSubstituto) {
                buscaSubstituto.addEventListener('input', (e) => {
                    this.filtrarProfessoresSubstituicao(e.target.value, 'listaProfessoresSubstitutos', 'substituto');
                });
            }

            const selectTurma = document.getElementById('selectTurmaSubstituicao');
            if (selectTurma) {
                selectTurma.addEventListener('change', (e) => {
                    this.substituicaoState.formData.turma = e.target.value;
                });
            }

            const inputDataSub = document.getElementById('inputDataSubstituicao');
            if (inputDataSub) {
                inputDataSub.addEventListener('change', (e) => {
                    this.substituicaoState.formData.data = e.target.value;
                });
            }

            const selectMotivo = document.getElementById('selectMotivoSubstituicao');
            if (selectMotivo) {
                selectMotivo.addEventListener('change', (e) => {
                    this.substituicaoState.formData.motivo = e.target.value;
                });
            }

            const inputMotivoDet = document.getElementById('inputMotivoDetalhesSubstituicao');
            if (inputMotivoDet) {
                inputMotivoDet.addEventListener('input', (e) => {
                    this.substituicaoState.formData.motivoDetalhes = e.target.value;
                });
            }

            const inputObs = document.getElementById('inputObservacoesSubstituicao');
            if (inputObs) {
                inputObs.addEventListener('input', (e) => {
                    this.substituicaoState.formData.observacoes = e.target.value;
                });
            }

            this.atualizarHorarioPreenchimentoSubstituicao();

            // 🔥 CORREÇÃO CRÍTICA: limpa interval anterior antes de criar novo
            if (this._intervaloHorarioSubstituicao) {
                clearInterval(this._intervaloHorarioSubstituicao);
            }
            this._intervaloHorarioSubstituicao = setInterval(() => this.atualizarHorarioPreenchimentoSubstituicao(), 1000);

            document.getElementById('sp-dashboard-tab')?.addEventListener('shown.bs.tab', () => {
                this.carregarDashboardSubstituicoes();
            });

            document.getElementById('sp-atrasos-tab')?.addEventListener('shown.bs.tab', () => {
                this.carregarConteudoAtrasos();
            });

        }, 200);
    },

    async carregarProfessoresSubstituicao() {
        try {
            const response = await fetch('/api/substituicao-professor/professores', {
                headers: { 'Authorization': `Bearer ${this.token}` }
            });
            const data = await response.json();

            if (data.success) {
                this.substituicaoState.professores = data.professores;
                this.renderizarListaProfessoresSubstituicao(this.substituicaoState.professores, 'listaProfessoresAusentes', 'ausente');
                this.renderizarListaProfessoresSubstituicao(this.substituicaoState.professores, 'listaProfessoresSubstitutos', 'substituto');
            }
        } catch (error) {
            console.error('Erro ao carregar professores:', error);
        }
    },

    renderizarListaProfessoresSubstituicao(lista, containerId, tipo) {
        const container = document.getElementById(containerId);
        if (!container) return;

        if (lista.length === 0) {
            container.innerHTML = `<div class="empty-state"><i class="fas fa-user-slash"></i><p>Nenhum professor encontrado</p></div>`;
            return;
        }

        container.innerHTML = lista.map(p => `
            <div class="professor-item" data-id="${p.id}" data-tipo="${tipo}"
                 onclick="setorPedagogico.selecionarProfessorSubstituicao('${p.id}', '${tipo}')">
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

    filtrarProfessoresSubstituicao(termo, containerId, tipo) {
        const termoLower = (termo || '').toLowerCase();
        let filtrados = this.substituicaoState.professores;

        if (termoLower) {
            filtrados = filtrados.filter(p =>
                (p.nome || '').toLowerCase().includes(termoLower) ||
                (p.email || '').toLowerCase().includes(termoLower) ||
                (p.matricula || '').toLowerCase().includes(termoLower)
            );
        }

        if (tipo === 'substituto' && this.substituicaoState.formData.professorAusente) {
            filtrados = filtrados.filter(p => p.id !== this.substituicaoState.formData.professorAusente.id);
        }

        this.renderizarListaProfessoresSubstituicao(filtrados, containerId, tipo);
    },

    toggleSemSubstituto() {
        const check = document.getElementById('checkSemSubstituto');
        const campos = document.getElementById('camposSemSubstituto');
        const blocoMotivo = document.getElementById('blocoMotivoSubstituicao');

        if (check && campos) {
            if (check.checked) {
                campos.style.display = 'block';
                campos.style.opacity = '0';
                setTimeout(() => {
                    campos.style.transition = 'opacity 0.3s';
                    campos.style.opacity = '1';
                }, 10);

                if (blocoMotivo) blocoMotivo.style.display = 'none';
                const selectMotivo = document.getElementById('selectMotivoSubstituicao');
                if (selectMotivo) selectMotivo.value = '';
                const grupoDet = document.getElementById('grupoMotivoDetalhesSubstituicao');
                if (grupoDet) grupoDet.style.display = 'none';
                const inputDet = document.getElementById('inputMotivoDetalhesSubstituicao');
                if (inputDet) inputDet.value = '';

                this.substituicaoState.formData.professorSubstituto = null;
                document.querySelectorAll('#listaProfessoresSubstitutos .professor-item')
                    .forEach(el => el.classList.remove('selected'));

                document.getElementById('cardDetalhes').style.display = 'block';
                this.atualizarResumoSubstituicao();

                setTimeout(() => {
                    document.getElementById('cardDetalhes').scrollIntoView({ behavior: 'smooth', block: 'start' });
                }, 100);
            } else {
                campos.style.display = 'none';
                const selectMotivoSemSub = document.getElementById('selectMotivoSemSubstituto');
                const inputObsSemSub = document.getElementById('inputObservacoesSemSubstituto');
                if (selectMotivoSemSub) selectMotivoSemSub.value = '';
                if (inputObsSemSub) inputObsSemSub.value = '';

                if (blocoMotivo) blocoMotivo.style.display = 'block';

                if (!this.substituicaoState.formData.professorSubstituto) {
                    document.getElementById('cardDetalhes').style.display = 'none';
                }

                this.atualizarResumoSubstituicao();
            }
        }
    },

    selecionarProfessorSubstituicao(id, tipo) {
        const professor = this.substituicaoState.professores.find(p => p.id === id);
        if (!professor) return;

        if (tipo === 'ausente') {
            this.substituicaoState.formData.professorAusente = professor;
            document.querySelectorAll('#listaProfessoresAusentes .professor-item').forEach(el => {
                el.classList.toggle('selected', el.dataset.id === id);
            });

            this.substituicaoState.formData.professorSubstituto = null;
            const checkSemSub = document.getElementById('checkSemSubstituto');
            if (checkSemSub) checkSemSub.checked = false;
            const camposSemSub = document.getElementById('camposSemSubstituto');
            if (camposSemSub) camposSemSub.style.display = 'none';

            document.querySelectorAll('#listaProfessoresSubstitutos .professor-item').forEach(el => {
                el.classList.remove('selected');
            });

            document.getElementById('cardDetalhes').style.display = 'none';
            document.getElementById('cardProfessorSubstituto').style.display = 'block';
            this.atualizarResumoSubstituicao();

            const busca = document.getElementById('buscaProfessorSubstituto')?.value || '';
            this.filtrarProfessoresSubstituicao(busca, 'listaProfessoresSubstitutos', 'substituto');
            document.getElementById('cardProfessorSubstituto').scrollIntoView({ behavior: 'smooth', block: 'start' });
        } else {
            const checkSemSub = document.getElementById('checkSemSubstituto');
            if (checkSemSub && checkSemSub.checked) {
                checkSemSub.checked = false;
                const camposSemSub = document.getElementById('camposSemSubstituto');
                if (camposSemSub) camposSemSub.style.display = 'none';
                const selectMotivo = document.getElementById('selectMotivoSemSubstituto');
                if (selectMotivo) selectMotivo.value = '';
                const inputObs = document.getElementById('inputObservacoesSemSubstituto');
                if (inputObs) inputObs.value = '';
            }

            if (this.substituicaoState.formData.professorAusente && this.substituicaoState.formData.professorAusente.id === id) {
                this.showToast('O substituto deve ser diferente do ausente', 'warning');
                return;
            }

            this.substituicaoState.formData.professorSubstituto = professor;
            document.querySelectorAll('#listaProfessoresSubstitutos .professor-item').forEach(el => {
                el.classList.toggle('selected', el.dataset.id === id);
            });

            document.getElementById('cardDetalhes').style.display = 'block';
            this.atualizarResumoSubstituicao();
            document.getElementById('cardDetalhes').scrollIntoView({ behavior: 'smooth', block: 'start' });
        }
    },

    atualizarResumoSubstituicao() {
        const ausente = document.getElementById('resumoProfessorAusente');
        const substituto = document.getElementById('resumoProfessorSubstituto');
        if (ausente) ausente.textContent = this.substituicaoState.formData.professorAusente?.nome || '-';
        if (substituto) substituto.textContent = this.substituicaoState.formData.professorSubstituto?.nome || '-';
    },

    async carregarTurmasSubstituicao() {
        try {
            const response = await fetch('/api/substituicao-professor/turmas', {
                headers: { 'Authorization': `Bearer ${this.token}` }
            });
            const data = await response.json();

            if (data.success) {
                this.substituicaoState.turmas = data.turmas;
                const options = this.substituicaoState.turmas.map(t => `<option value="${this.escapeHtml(t)}">${this.escapeHtml(t)}</option>`).join('');

                const selectTurma = document.getElementById('selectTurmaSubstituicao');
                if (selectTurma) selectTurma.innerHTML = '<option value="">Selecione a turma...</option>' + options;

                const filtroTurma = document.getElementById('filtroTurmaSubstituicao');
                if (filtroTurma) filtroTurma.innerHTML = '<option value="">Todas as turmas</option>' + options;

                const relTurma = document.getElementById('relatorioTurmaSubstituicao');
                if (relTurma) relTurma.innerHTML = '<option value="">Todas as turmas</option>' + options;
            }
        } catch (error) {
            console.error('Erro ao carregar turmas:', error);
        }
    },

    toggleHorarioSubstituicao(horario) {
        if (!Array.isArray(this.substituicaoState.formData.horarios)) {
            this.substituicaoState.formData.horarios = [];
        }

        const lista = this.substituicaoState.formData.horarios;
        const idx = lista.indexOf(horario);

        if (idx >= 0) {
            lista.splice(idx, 1);
        } else {
            lista.push(horario);
        }

        lista.sort((a, b) => a - b);

        const input = document.getElementById('inputHorariosSubstituicao');
        if (input) input.value = lista.join(',');

        document.querySelectorAll('#horariosGridSubstituicao .horario-card').forEach(card => {
            const n = parseInt(card.dataset.horario);
            card.classList.toggle('selected', lista.includes(n));
        });

        this.substituicaoState.formData.horario = lista[0] || null;
    },

    atualizarMotivoDetalhesSubstituicao() {
        const motivo = document.getElementById('selectMotivoSubstituicao')?.value;
        const grupo = document.getElementById('grupoMotivoDetalhesSubstituicao');

        if (motivo === 'outros') {
            grupo?.style.setProperty('display', 'block');
        } else {
            grupo?.style.setProperty('display', 'none');
            const input = document.getElementById('inputMotivoDetalhesSubstituicao');
            if (input) input.value = '';
        }
    },

    toggleSubstitutoAusente() {
        const check = document.getElementById('checkSubstitutoAusente');
        const campos = document.getElementById('camposSubstitutoAusente');

        if (check && campos) {
            if (check.checked) {
                campos.style.display = 'block';
                campos.style.opacity = '0';
                setTimeout(() => {
                    campos.style.transition = 'opacity 0.3s';
                    campos.style.opacity = '1';
                }, 10);
            } else {
                campos.style.display = 'none';
                const selectMotivo = document.getElementById('selectMotivoSubstitutoAusente');
                const inputObs = document.getElementById('inputObservacoesSubstitutoAusente');
                if (selectMotivo) selectMotivo.value = '';
                if (inputObs) inputObs.value = '';
            }
        }
    },

    atualizarHorarioPreenchimentoSubstituicao() {
        const el = document.getElementById('horarioPreenchimentoSubstituicao');
        if (el) {
            el.textContent = new Date().toLocaleString('pt-BR', {
                day: '2-digit', month: '2-digit', year: 'numeric',
                hour: '2-digit', minute: '2-digit', second: '2-digit'
            });
        }
    },

    async registrarSubstituicao() {
        const formData = this.substituicaoState.formData;

        const inputData = document.getElementById('inputDataSubstituicao');
        const valorData = inputData?.value || formData.data || '';

        const selectTurma = document.getElementById('selectTurmaSubstituicao');
        const valorTurma = selectTurma?.value || formData.turma || '';

        const listaHorarios = Array.isArray(formData.horarios) ? formData.horarios : [];

        const selectMotivo = document.getElementById('selectMotivoSubstituicao');
        const valorMotivo = selectMotivo?.value || formData.motivo || '';

        const inputDetalhes = document.getElementById('inputMotivoDetalhesSubstituicao');
        const valorDetalhes = inputDetalhes?.value || formData.motivoDetalhes || '';

        const inputObs = document.getElementById('inputObservacoesSubstituicao');
        const valorObs = inputObs?.value || formData.observacoes || '';

        const semSubstituto = document.getElementById('checkSemSubstituto')?.checked || false;
        const substitutoAusenteMotivo = semSubstituto
            ? (document.getElementById('selectMotivoSemSubstituto')?.value || '')
            : '';
        const substitutoAusenteObservacoes = semSubstituto
            ? (document.getElementById('inputObservacoesSemSubstituto')?.value || '')
            : '';

        this.substituicaoState.formData.data = valorData;
        this.substituicaoState.formData.turma = valorTurma;
        this.substituicaoState.formData.horarios = listaHorarios;
        this.substituicaoState.formData.motivo = valorMotivo;
        this.substituicaoState.formData.motivoDetalhes = valorDetalhes;
        this.substituicaoState.formData.observacoes = valorObs;

        if (!formData.professorAusente) {
            this.showToast('⚠️ Selecione o professor ausente', 'warning');
            return;
        }

        if (!semSubstituto && !formData.professorSubstituto) {
            this.showToast('⚠️ Selecione o professor substituto ou marque "Não há substituto disponível"', 'warning');
            return;
        }

        if (semSubstituto && !substitutoAusenteMotivo) {
            this.showToast('⚠️ Selecione o motivo da ausência do substituto', 'warning');
            return;
        }

        if (!valorTurma) {
            this.showToast('⚠️ Selecione a turma', 'warning');
            return;
        }

        if (!valorData) {
            this.showToast('⚠️ Informe a data', 'warning');
            return;
        }

        if (listaHorarios.length === 0) {
            this.showToast('⚠️ Selecione pelo menos um horário', 'warning');
            return;
        }

        if (!semSubstituto) {
            if (!valorMotivo) {
                this.showToast('⚠️ Selecione o motivo', 'warning');
                return;
            }
            if (valorMotivo === 'outros' && !valorDetalhes) {
                this.showToast('⚠️ Especifique o motivo', 'warning');
                return;
            }
        }

        const btn = document.getElementById('btnRegistrarSubstituicao');
        if (btn) {
            btn.disabled = true;
            btn.innerHTML = '<i class="fas fa-spinner fa-spin me-2"></i> Registrando...';
        }

        try {
            const payload = {
                professorAusenteId: formData.professorAusente.id,
                turma: valorTurma,
                horarios: listaHorarios,
                data: valorData,
                observacoes: valorObs,
                substitutoAusente: semSubstituto,
                substitutoAusenteMotivo: semSubstituto ? substitutoAusenteMotivo : '',
                substitutoAusenteObservacoes: semSubstituto ? substitutoAusenteObservacoes : ''
            };

            if (!semSubstituto) {
                payload.professorSubstitutoId = formData.professorSubstituto.id;
                payload.motivo = valorMotivo;
                payload.motivoDetalhes = valorDetalhes;
            }

            const response = await fetch('/api/substituicao-professor/registrar', {
                method: 'POST',
                headers: {
                    'Authorization': `Bearer ${this.token}`,
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify(payload)
            });

            const data = await response.json();

            if (data.success) {
                this.showToast('✅ Substituição registrada!', 'success');
                this.resetarFormularioSubstituicao();
                await this.carregarListaSubstituicoes();
                await this.carregarDashboardSubstituicoes();

                const listaTab = document.getElementById('sp-lista-tab');
                if (listaTab) new bootstrap.Tab(listaTab).show();
            } else {
                throw new Error(data.error || 'Erro ao registrar');
            }
        } catch (error) {
            console.error('Erro:', error);
            this.showToast(error.message, 'error');
        } finally {
            if (btn) {
                btn.disabled = false;
                btn.innerHTML = '<i class="fas fa-save me-2"></i> Registrar Substituição';
            }
        }
    },

    resetarFormularioSubstituicao() {
        const hoje = getDataLocalISO();
        this.substituicaoState.formData = {
            professorAusente: null,
            professorSubstituto: null,
            turma: '',
            data: hoje,
            horarios: [],
            horario: null,
            motivo: '',
            motivoDetalhes: '',
            observacoes: '',
            substitutoAusente: false,
            substitutoAusenteMotivo: '',
            substitutoAusenteObservacoes: ''
        };

        const inputData = document.getElementById('inputDataSubstituicao');
        if (inputData) inputData.value = hoje;

        const selectTurma = document.getElementById('selectTurmaSubstituicao');
        if (selectTurma) selectTurma.value = '';

        const selectMotivo = document.getElementById('selectMotivoSubstituicao');
        if (selectMotivo) selectMotivo.value = '';

        const inputDetalhes = document.getElementById('inputMotivoDetalhesSubstituicao');
        if (inputDetalhes) inputDetalhes.value = '';

        const inputObs = document.getElementById('inputObservacoesSubstituicao');
        if (inputObs) inputObs.value = '';

        const inputHorarios = document.getElementById('inputHorariosSubstituicao');
        if (inputHorarios) inputHorarios.value = '';

        const checkSemSub = document.getElementById('checkSemSubstituto');
        if (checkSemSub) checkSemSub.checked = false;

        const camposSemSub = document.getElementById('camposSemSubstituto');
        if (camposSemSub) camposSemSub.style.display = 'none';

        const selectMotivoSemSub = document.getElementById('selectMotivoSemSubstituto');
        if (selectMotivoSemSub) selectMotivoSemSub.value = '';

        const inputObsSemSub = document.getElementById('inputObservacoesSemSubstituto');
        if (inputObsSemSub) inputObsSemSub.value = '';

        const blocoMotivo = document.getElementById('blocoMotivoSubstituicao');
        if (blocoMotivo) blocoMotivo.style.display = 'block';

        const grupoDet = document.getElementById('grupoMotivoDetalhesSubstituicao');
        if (grupoDet) grupoDet.style.display = 'none';

        document.querySelectorAll('.professor-item').forEach(el => el.classList.remove('selected'));
        document.querySelectorAll('.horario-card').forEach(el => el.classList.remove('selected'));

        const cardSub = document.getElementById('cardProfessorSubstituto');
        if (cardSub) cardSub.style.display = 'none';

        const cardDet = document.getElementById('cardDetalhes');
        if (cardDet) cardDet.style.display = 'none';

        const buscaAusente = document.getElementById('buscaProfessorAusente');
        if (buscaAusente) buscaAusente.value = '';

        const buscaSubstituto = document.getElementById('buscaProfessorSubstituto');
        if (buscaSubstituto) buscaSubstituto.value = '';

        this.renderizarListaProfessoresSubstituicao(this.substituicaoState.professores, 'listaProfessoresAusentes', 'ausente');
        this.renderizarListaProfessoresSubstituicao(this.substituicaoState.professores, 'listaProfessoresSubstitutos', 'substituto');

        this.atualizarResumoSubstituicao();
    },

});
