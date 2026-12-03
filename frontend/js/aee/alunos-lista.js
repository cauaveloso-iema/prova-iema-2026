// frontend/js/aee/alunos-lista.js (extraído de aee-module.js)
// Requer js/aee-module.js carregado antes.

Object.assign(window.AeeModule, {

    // ============================================
    // 🔥 ALUNOS AEE (CORRIGIDO com filtros dinâmicos)
    // ============================================
    async carregarAlunos(pagina = null) {
        const pane = this.safeGet('aeePaneAlunos');
        if (!pane) return;

        if (pagina !== null) this.paginacao.alunos.paginaAtual = pagina;

        pane.innerHTML = `
            <div class="text-center py-5">
                <div class="aee-loading"></div>
                <p class="mt-3 text-muted">Carregando alunos...</p>
            </div>
        `;

        try {
            const params = new URLSearchParams();
            if (this.filtros.condicao && this.filtros.condicao !== 'todos') params.append('condicao', this.filtros.condicao);
            if (this.filtros.turma && this.filtros.turma !== 'todas') params.append('turma', this.filtros.turma);
            if (this.filtros.curso && this.filtros.curso !== 'todos') params.append('curso', this.filtros.curso);
            if (this.filtros.periodo && this.filtros.periodo !== 'todos') params.append('periodo', this.filtros.periodo);
            if (this.filtros.status && this.filtros.status !== 'todos') params.append('status', this.filtros.status);
            if (this.filtros.busca) params.append('busca', this.filtros.busca);
            params.append('page', this.paginacao.alunos.paginaAtual);
            params.append('limit', this.paginacao.alunos.porPagina);

            const response = await fetch(`/api/aee/alunos?${params.toString()}`, {
                headers: { 'Authorization': `Bearer ${this.getToken()}` }
            });
            const data = await response.json();

            if (!data.success) throw new Error(data.error || 'Erro ao carregar');

            this.alunos = data.alunos;
            this.paginacao.alunos.total = data.total;
            this.paginacao.alunos.totalPaginas = data.paginacao.pages;

            // 🔥 Atualiza filtros do banco
            if (data.filtros) {
                this.filtrosDisponiveis.condicoes = data.filtros.condicoes || [];
                this.filtrosDisponiveis.turmas = data.filtros.turmas || [];
                this.filtrosDisponiveis.cursos = data.filtros.cursos || [];
            }

            this.renderizarAlunos(data);

            const badge = this.safeGet('aeeBadgeAlunos');
            if (badge) badge.textContent = data.total;

        } catch (error) {
            console.error('❌ Erro ao carregar alunos:', error);
            pane.innerHTML = `
                <div class="aee-error">
                    <i class="fas fa-exclamation-triangle"></i>
                    <h3>Erro ao carregar alunos</h3>
                    <p>${error.message}</p>
                    <button class="aee-btn aee-btn-primary" onclick="AeeModule.carregarAlunos()">
                        <i class="fas fa-sync-alt"></i> Tentar novamente
                    </button>
                </div>
            `;
        }
    },

    renderizarAlunos(data) {
        const pane = this.safeGet('aeePaneAlunos');
        if (!pane) return;

        const lista = data.alunos || [];

        pane.innerHTML = `
            <div class="aee-filtros">
                <div class="aee-filtros-row">
                    <div class="aee-filtro-item aee-filtro-busca">
                        <i class="fas fa-search"></i>
                        <input type="text" id="aeeBusca" placeholder="Buscar por nome, matrícula ou email..." value="${this.escapeHtml(this.filtros.busca)}">
                    </div>

                    <div class="aee-filtro-item">
                        <label>Condição</label>
                        <select id="aeeFiltroCondicao">
                            ${this.gerarOpcoesSelect(this.filtrosDisponiveis.condicoes, this.filtros.condicao, 'Todas')}
                        </select>
                    </div>

                    <div class="aee-filtro-item">
                        <label>Turma</label>
                        <select id="aeeFiltroTurma">
                            ${this.gerarOpcoesSelect(this.filtrosDisponiveis.turmas, this.filtros.turma, 'Todas')}
                        </select>
                    </div>

                    <div class="aee-filtro-item">
                        <label>Curso</label>
                        <select id="aeeFiltroCurso">
                            ${this.gerarOpcoesSelect(this.filtrosDisponiveis.cursos, this.filtros.curso, 'Todos')}
                        </select>
                    </div>

                    <div class="aee-filtro-item">
                        <label>Período</label>
                        <select id="aeeFiltroPeriodo">
                            ${this.gerarOpcoesSelect(['1', '2', '3', '4'], this.filtros.periodo, 'Todos')}
                        </select>
                    </div>

                    <button class="aee-btn aee-btn-outline" onclick="AeeModule.limparFiltros()" title="Limpar filtros">
                        <i class="fas fa-eraser"></i>
                    </button>
                </div>
            </div>

            <div class="aee-contador">
                <i class="fas fa-users"></i>
                <strong>${data.total || 0}</strong> aluno(s) encontrado(s)
            </div>

            ${lista.length > 0 ? `
                <div class="aee-alunos-grid">
                    ${lista.map(aluno => {
                        const condTipo = aluno.condicao?.tipo || aluno.condicao || 'nao_especificada';
                        
                        // 🔥 CORREÇÃO: Limpa a palavra "outra" antes de mostrar no card
                        let condLabel = aluno.condicao?.label || this.getLabelCondicao(condTipo);
                        if (condLabel.toLowerCase().startsWith('outra - ')) {
                            condLabel = condLabel.substring(8).trim();
                        } else if (condLabel.toLowerCase() === 'outra') {
                            condLabel = aluno.condicao?.descricao || 'Outra Condição';
                        }

                        const sn = aluno.statusNotas || { total: 0, liberadas: 0, pendentes: 0, temNotas: false };
                        let badgeNotas = '';
                        if (sn.temNotas) {
                            if (sn.todasLiberadas) {
                                badgeNotas = `<span class="aee-badge-status notas-liberadas"><i class="fas fa-check-double"></i> ${sn.liberadas} nota(s) liberada(s)</span>`;
                            } else {
                                badgeNotas = `<span class="aee-badge-status notas-pendentes"><i class="fas fa-hourglass-half"></i> ${sn.pendentes} nota(s) pendente(s)</span>`;
                            }
                        }

                        return `
                            <div class="aee-aluno-card" data-aluno-id="${aluno.id}">
                                <div class="aee-aluno-avatar"
                                    style="background: ${this.getCorCondicao(condTipo)}20; color: ${this.getCorCondicao(condTipo)};"
                                    onclick="AeeModule.verDetalhesAluno('${aluno.id}')">
                                    <i class="fas ${this.getIconeCondicao(condTipo)}"></i>
                                </div>
                                <div class="aee-aluno-info" onclick="AeeModule.verDetalhesAluno('${aluno.id}')" style="cursor: pointer;">
                                    <div class="aee-aluno-nome">${this.escapeHtml(aluno.nome || 'Sem nome')}</div>
                                    <div class="aee-aluno-detalhes">
                                        <span><i class="fas fa-id-card"></i> ${this.escapeHtml(aluno.matricula || '-')}</span>
                                        <span><i class="fas fa-graduation-cap"></i> ${this.escapeHtml(aluno.turma || aluno.turmaNome || '-')}</span>
                                        ${aluno.curso ? `<span><i class="fas fa-book"></i> ${this.escapeHtml(aluno.curso)}</span>` : ''}
                                    </div>
                                    <div class="aee-aluno-condicao" style="background: ${this.getCorCondicao(condTipo)}15; color: ${this.getCorCondicao(condTipo)};">
                                        <i class="fas ${this.getIconeCondicao(condTipo)}"></i>
                                        ${this.escapeHtml(condLabel)}
                                    </div>
                                    ${badgeNotas ? `<div class="aee-aluno-badges" style="margin-top: 8px;">${badgeNotas}</div>` : ''}
                                </div>
                                <div class="aee-aluno-actions">
                                    <button class="aee-btn-icon aee-btn-edit" onclick="event.stopPropagation(); AeeModule.editarAlunoAEE('${aluno.id}')" title="Editar">
                                        <i class="fas fa-edit"></i>
                                    </button>
                                    <button class="aee-btn-icon aee-btn-view" onclick="event.stopPropagation(); AeeModule.verDetalhesAluno('${aluno.id}')" title="Ver detalhes">
                                        <i class="fas fa-eye"></i>
                                    </button>
                                </div>
                            </div>
                        `;
                    }).join('')}
                </div>
                ${this.renderizarPaginacao('alunos')}
            ` : `
                <div class="aee-empty-state">
                    <i class="fas fa-user-slash"></i>
                    <h3>Nenhum aluno encontrado</h3>
                    <p>Nenhum registro retornado pelo servidor.</p>
                </div>
            `}
        `;

        setTimeout(() => this.aplicarEventosFiltros(), 50);
    },

    aplicarEventosFiltros() {
        const busca = this.safeGet('aeeBusca');
        const condicao = this.safeGet('aeeFiltroCondicao');
        const turma = this.safeGet('aeeFiltroTurma');
        const curso = this.safeGet('aeeFiltroCurso');
        const periodo = this.safeGet('aeeFiltroPeriodo');
        const status = this.safeGet('aeeFiltroStatus');

        if (busca) {
            let timeout;
            busca.addEventListener('input', (e) => {
                clearTimeout(timeout);
                timeout = setTimeout(() => {
                    this.filtros.busca = e.target.value;
                    this.paginacao.alunos.paginaAtual = 1;
                    this.carregarAlunos();
                }, 400);
            });
        }

        const aplicar = (chave, el) => {
            if (el) el.addEventListener('change', (e) => {
                this.filtros[chave] = e.target.value;
                this.paginacao.alunos.paginaAtual = 1;
                this.carregarAlunos();
            });
        };

        aplicar('condicao', condicao);
        aplicar('turma', turma);
        aplicar('curso', curso);
        aplicar('periodo', periodo);
        aplicar('status', status);
    },

    limparFiltros() {
        this.filtros = { condicao: 'todos', turma: 'todas', curso: 'todos', periodo: 'todos', status: 'todos', busca: '' };
        this.paginacao.alunos.paginaAtual = 1;
        this.carregarAlunos();
    },

});
