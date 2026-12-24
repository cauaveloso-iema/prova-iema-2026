// frontend/js/aee/relatorios.js (extraído de aee-module.js)
// Requer js/aee-module.js carregado antes.

Object.assign(window.AeeModule, {

    // ============================================================================
    // RELATÓRIOS — Corrigido: Sem status e com texto dinâmico do banco
    // ============================================================================
    renderizarRelatorios() {
        const pane = this.safeGet('aeePaneRelatorios');
        if (!pane) return;

        pane.innerHTML = `
            <div class="aee-card">
                <div class="aee-card-header">
                    <h3><i class="fas fa-file-alt"></i> Gerar Relatório</h3>
                </div>
                <div class="aee-card-body">
                    <div class="aee-relatorio-filtros" style="display: grid; grid-template-columns: repeat(auto-fit, minmax(180px, 1fr)); gap: 15px; align-items: end;">
                        <div class="aee-filtro-item">
                            <label style="font-weight: 600; font-size: 13px; color: #374151;">Tipo de Relatório</label>
                            <select id="aeeTipoRelatorio" class="form-select">
                                <option value="geral">Geral (todos os alunos AEE)</option>
                                <option value="turma">Por Turma</option>
                                <option value="aluno">Por Aluno</option>
                            </select>
                        </div>

                        <div class="aee-filtro-item" id="aeeRelatorioTurmaDiv" style="display: none;">
                            <label style="font-weight: 600; font-size: 13px; color: #374151;">Turma</label>
                            <select id="aeeRelatorioTurma" class="form-select">
                                ${this.gerarOpcoesSelect(this.filtrosDisponiveis.turmas, '', 'Selecione...')}
                            </select>
                        </div>

                        <div class="aee-filtro-item" id="aeeRelatorioAlunoDiv" style="display: none;">
                            <label style="font-weight: 600; font-size: 13px; color: #374151;">Aluno</label>
                            <select id="aeeRelatorioAluno" class="form-select">
                                <option value="">Selecione...</option>
                            </select>
                        </div>

                        <div class="aee-filtro-item">
                            <label style="font-weight: 600; font-size: 13px; color: #374151;">Condição</label>
                            <select id="aeeRelatorioCondicao" class="form-select">
                                ${this.gerarOpcoesSelect(this.filtrosDisponiveis.condicoes, '', 'Todas')}
                            </select>
                        </div>

                        <div class="aee-filtro-item">
                            <label style="font-weight: 600; font-size: 13px; color: #374151;">Curso</label>
                            <select id="aeeRelatorioCurso" class="form-select">
                                ${this.gerarOpcoesSelect(this.filtrosDisponiveis.cursos, '', 'Todos')}
                            </select>
                        </div>

                        <div class="aee-filtro-item">
                            <label style="font-weight: 600; font-size: 13px; color: #374151;">Período</label>
                            <select id="aeeRelatorioPeriodo" class="form-select">
                                ${this.gerarOpcoesSelect(['1', '2', '3', '4'], '', 'Todos')}
                            </select>
                        </div>
                    </div>

                    <div class="aee-relatorio-botoes" style="margin-top: 20px; display: flex; gap: 10px; justify-content: flex-end; flex-wrap: wrap;">
                        <button class="aee-btn aee-btn-primary" onclick="AeeModule.travarClique(this, () => AeeModule.gerarRelatorio())" id="aeeBtnGerar">
                            <i class="fas fa-search"></i> Gerar
                        </button>
                        <button class="aee-btn aee-btn-success" onclick="AeeModule.travarClique(this, () => AeeModule.exportarCSV())" id="aeeBtnExportarCSV" disabled>
                            <i class="fas fa-file-csv"></i> Exportar CSV
                        </button>
                        <button class="aee-btn aee-btn-danger" onclick="AeeModule.travarClique(this, () => AeeModule.imprimirRelatorio(), 3000)" id="aeeBtnImprimir" disabled>
                            <i class="fas fa-print"></i> Imprimir / PDF
                        </button>
                    </div>
                </div>
            </div>

            <div id="aeeResultadoRelatorio" class="aee-relatorio-resultado" style="margin-top: 20px;">
                <div class="aee-empty-state">
                    <i class="fas fa-chart-bar"></i>
                    <h3>Selecione os filtros e clique em Gerar</h3>
                    <p>O relatório será exibido aqui.</p>
                </div>
            </div>
        `;

        setTimeout(async () => {
            await this.popularSelectsRelatorio();
            this.aplicarEventosRelatorio();
        }, 50);
    },

    // Bloqueia o botão enquanto a ação roda (evita requisições repetidas)
    async travarClique(botao, acao, esperaMinima = 1500) {
        if (botao.dataset.ocupado) return;
        botao.dataset.ocupado = '1';
        botao.disabled = true;
        const conteudo = botao.innerHTML;
        botao.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Aguarde...';

        // enquanto gera um relatório novo, não deixa exportar o anterior
        const gerando = botao.id === 'aeeBtnGerar';
        const exportar = ['aeeBtnExportarCSV', 'aeeBtnImprimir'].map(id => this.safeGet(id)).filter(Boolean);
        if (gerando) {
            this.gerandoRelatorio = true;
            exportar.forEach(b => { b.disabled = true; });
        }

        try {
            await Promise.all([acao(), new Promise(resolve => setTimeout(resolve, esperaMinima))]);
        } finally {
            delete botao.dataset.ocupado;
            botao.innerHTML = conteudo;
            if (gerando) {
                this.gerandoRelatorio = false;
                botao.disabled = false;
                exportar.forEach(b => { b.disabled = !this.relatorioAtual || !!b.dataset.ocupado; });
            } else {
                botao.disabled = !this.relatorioAtual || !!this.gerandoRelatorio;
            }
        }
    },

    async popularSelectsRelatorio() {
        try {
            const response = await fetch('/api/aee/alunos?limit=1000', {
                headers: { 'Authorization': `Bearer ${this.getToken()}` }
            });
            const data = await response.json();

            if (data.success) {
                const selectAluno = this.safeGet('aeeRelatorioAluno');
                if (selectAluno) {
                    selectAluno.innerHTML = '<option value="">Selecione...</option>' +
                        data.alunos.map(a => `
                            <option value="${a.id}">${this.escapeHtml(a.nome)} — ${this.escapeHtml(a.turma || 'Sem turma')}</option>
                        `).join('');
                }

                if (data.filtros) {
                    this.filtrosDisponiveis.turmas = data.filtros.turmas || this.filtrosDisponiveis.turmas;
                    this.filtrosDisponiveis.cursos = data.filtros.cursos || this.filtrosDisponiveis.cursos;
                    this.filtrosDisponiveis.condicoes = data.filtros.condicoes || this.filtrosDisponiveis.condicoes;
                }
            }
        } catch (error) {
            console.warn('Erro ao popular selects:', error);
        }
    },

    aplicarEventosRelatorio() {
        const selectTipo = this.safeGet('aeeTipoRelatorio');
        if (selectTipo) {
            selectTipo.addEventListener('change', (e) => {
                const tipo = e.target.value;
                const divTurma = this.safeGet('aeeRelatorioTurmaDiv');
                const divAluno = this.safeGet('aeeRelatorioAlunoDiv');
                if (divTurma) divTurma.style.display = tipo === 'turma' ? 'block' : 'none';
                if (divAluno) divAluno.style.display = tipo === 'aluno' ? 'block' : 'none';

                const btnCSV = this.safeGet('aeeBtnExportarCSV');
                const btnPDF = this.safeGet('aeeBtnImprimir');
                if (btnCSV) btnCSV.disabled = true;
                if (btnPDF) btnPDF.disabled = true;
                this.relatorioAtual = null;
            });
        }
    },

    async gerarRelatorio() {
        const container = this.safeGet('aeeResultadoRelatorio');
        if (!container) return;

        container.innerHTML = `
            <div class="text-center py-5">
                <div class="aee-loading"></div>
                <p class="mt-3 text-muted">Gerando relatório...</p>
            </div>
        `;

        try {
            const tipo = this.safeGet('aeeTipoRelatorio')?.value || 'geral';
            const turma = this.safeGet('aeeRelatorioTurma')?.value || '';
            const alunoId = this.safeGet('aeeRelatorioAluno')?.value || '';
            const condicao = this.safeGet('aeeRelatorioCondicao')?.value || '';
            const curso = this.safeGet('aeeRelatorioCurso')?.value || '';
            const periodo = this.safeGet('aeeRelatorioPeriodo')?.value || '';

            let url = '/api/aee/relatorio';
            const params = new URLSearchParams();

            if (tipo === 'turma' && turma) {
                url = `/api/aee/relatorio/turma/${encodeURIComponent(turma)}`;
            } else if (tipo === 'aluno' && alunoId) {
                url = `/api/aee/relatorio/aluno/${alunoId}`;
            } else {
                if (condicao && condicao !== 'todos') params.append('condicao', condicao);
                if (curso && curso !== 'todos') params.append('curso', curso);
                if (periodo && periodo !== 'todos') params.append('periodo', periodo);
                if (params.toString()) url += '?' + params.toString();
            }

            const response = await fetch(url, {
                headers: { 'Authorization': `Bearer ${this.getToken()}` }
            });
            const data = await response.json();

            if (!data.success) throw new Error(data.error);

            this.relatorioAtual = data;
            this.relatorioTipo = tipo;

            const btnCSV = this.safeGet('aeeBtnExportarCSV');
            const btnImprimir = this.safeGet('aeeBtnImprimir');
            if (btnCSV) btnCSV.disabled = false;
            if (btnImprimir) btnImprimir.disabled = false;

            this.renderizarResultadoRelatorio(data, tipo);

        } catch (error) {
            console.error('❌ Erro ao gerar relatório:', error);
            container.innerHTML = `
                <div class="aee-error">
                    <i class="fas fa-exclamation-triangle"></i>
                    <h3>Erro ao gerar relatório</h3>
                    <p>${error.message}</p>
                </div>
            `;
        }
    },

    renderizarResultadoRelatorio(data, tipo) {
        const container = this.safeGet('aeeResultadoRelatorio');
        if (!container) return;

        // ---------- RELATÓRIO POR ALUNO ----------
        if (tipo === 'aluno' && data.aluno) {
            const a = data.aluno;
            // 🔥 Usa o texto exato que o backend mandou
            const condTexto = a.condicao?.label || a.condicaoAcessibilidade || 'Não especificada';

            container.innerHTML = `
                <div class="aee-card">
                    <div class="aee-card-header">
                        <h3><i class="fas fa-user"></i> ${this.escapeHtml(a.nome)}</h3>
                        <span class="aee-count-badge">${this.escapeHtml(a.turma || 'Sem turma')}</span>
                    </div>
                    <div class="aee-card-body">
                        <div class="aee-info-grid" style="display: grid; grid-template-columns: repeat(auto-fit, minmax(200px, 1fr)); gap: 15px;">
                            <div class="aee-info-item">
                                <span class="aee-info-label" style="display: block; font-size: 12px; color: #64748b; text-transform: uppercase; font-weight: 600;">Matrícula</span>
                                <span class="aee-info-value" style="font-size: 15px; font-weight: 600; color: #1e293b;">${this.escapeHtml(a.matricula || '-')}</span>
                            </div>
                            <div class="aee-info-item">
                                <span class="aee-info-label" style="display: block; font-size: 12px; color: #64748b; text-transform: uppercase; font-weight: 600;">Email</span>
                                <span class="aee-info-value" style="font-size: 15px; color: #1e293b;">${this.escapeHtml(a.email || '-')}</span>
                            </div>
                            <div class="aee-info-item" style="grid-column: 1 / -1;">
                                <span class="aee-info-label" style="display: block; font-size: 12px; color: #64748b; text-transform: uppercase; font-weight: 600;">Condição / Acessibilidade</span>
                                <span class="aee-info-value" style="font-size: 15px; font-weight: 600; color: #6366f1;">
                                    <i class="fas fa-heart"></i> ${this.escapeHtml(condTexto)}
                                </span>
                            </div>
                        </div>

                        ${data.provasRealizadas && data.provasRealizadas.length > 0 ? `
                            <h4 style="margin-top: 30px; display: flex; align-items: center; gap: 8px;">
                                <i class="fas fa-file-alt" style="color: #6366f1;"></i>
                                Provas Realizadas (${data.provasRealizadas.length})
                            </h4>
                            <div class="aee-table-responsive" style="margin-top: 10px; overflow-x: auto;">
                                <table class="aee-table" style="width: 100%; border-collapse: collapse;">
                                    <thead>
                                        <tr style="background: #6366f1; color: white;">
                                            <th style="padding: 10px; text-align: left; font-size: 12px;">Prova</th>
                                            <th style="padding: 10px; text-align: left; font-size: 12px;">Tipo</th>
                                            <th style="padding: 10px; text-align: center; font-size: 12px;">Nota</th>
                                            <th style="padding: 10px; text-align: center; font-size: 12px;">Data</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        ${data.provasRealizadas.map(p => `
                                            <tr style="border-bottom: 1px solid #e5e7eb;">
                                                <td style="padding: 10px;">${this.escapeHtml(p.provaTitulo || '-')}</td>
                                                <td style="padding: 10px;">${p.adaptada ? '🎯 Adaptada' : '📝 Normal'}</td>
                                                <td style="padding: 10px; text-align: center; font-weight: 700; color: ${p.nota >= 7 ? '#10b981' : p.nota !== null ? '#ef4444' : '#6b7280'};">
                                                    ${p.nota !== null ? Number(p.nota).toFixed(1) : '—'}
                                                </td>
                                                <td style="padding: 10px; text-align: center;">${this.formatarData(p.data)}</td>
                                            </tr>
                                        `).join('')}
                                    </tbody>
                                </table>
                            </div>
                        ` : `
                            <p style="text-align: center; color: #94a3b8; margin-top: 20px;">
                                <i class="fas fa-info-circle"></i> Nenhuma prova realizada ainda.
                            </p>
                        `}
                    </div>
                </div>
            `;
            return;
        }

        // ---------- RELATÓRIO POR TURMA ----------
        if (tipo === 'turma' && data.alunos) {
            container.innerHTML = `
                <div class="aee-card">
                    <div class="aee-card-header">
                        <h3><i class="fas fa-school"></i> Turma: ${this.escapeHtml(data.turma)}</h3>
                        <span class="aee-count-badge">${data.total} aluno(s)</span>
                    </div>
                    <div class="aee-card-body">
                        <div class="aee-table-responsive" style="overflow-x: auto;">
                            <table class="aee-table" style="width: 100%; border-collapse: collapse;">
                                <thead>
                                    <tr style="background: #6366f1; color: white;">
                                        <th style="padding: 10px; text-align: left; font-size: 12px;">Nome</th>
                                        <th style="padding: 10px; text-align: left; font-size: 12px;">Matrícula</th>
                                        <th style="padding: 10px; text-align: left; font-size: 12px;">Condição</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    ${data.alunos.map(a => `
                                        <tr style="border-bottom: 1px solid #e5e7eb;">
                                            <td style="padding: 10px;"><strong>${this.escapeHtml(a.nome)}</strong></td>
                                            <td style="padding: 10px;">${this.escapeHtml(a.matricula || '-')}</td>
                                            <td style="padding: 10px;">
                                                <span style="background: #e0e7ff; color: #4338ca; padding: 4px 10px; border-radius: 20px; font-size: 12px; font-weight: 600;">
                                                    <i class="fas fa-heart"></i> ${this.escapeHtml(a.condicao || 'Não especificada')}
                                                </span>
                                            </td>
                                        </tr>
                                    `).join('')}
                                </tbody>
                            </table>
                        </div>
                    </div>
                </div>
            `;
            return;
        }

        // ---------- RELATÓRIO GERAL ----------
        const rel = data.relatorio;
        if (!rel) {
            container.innerHTML = '<div class="aee-empty-state">Nenhum dado disponível</div>';
            return;
        }

        container.innerHTML = `
            <div class="aee-relatorio-geral">
                <div class="aee-relatorio-stats" style="display: grid; grid-template-columns: repeat(2, 1fr); gap: 15px; margin-bottom: 20px;">
                    <div class="aee-stat-mini" style="background: white; border-radius: 12px; padding: 20px; text-align: center; box-shadow: 0 2px 8px rgba(0,0,0,0.05); border-left: 4px solid #6366f1;">
                        <div class="aee-stat-mini-value" style="font-size: 32px; font-weight: 700; color: #6366f1;">${rel.totalAlunos}</div>
                        <div class="aee-stat-mini-label" style="font-size: 13px; color: #64748b; margin-top: 5px;">Total de Alunos</div>
                    </div>
                    <div class="aee-stat-mini" style="background: white; border-radius: 12px; padding: 20px; text-align: center; box-shadow: 0 2px 8px rgba(0,0,0,0.05); border-left: 4px solid #10b981;">
                        <div class="aee-stat-mini-value" style="font-size: 32px; font-weight: 700; color: #10b981;">${rel.porTurma.length}</div>
                        <div class="aee-stat-mini-label" style="font-size: 13px; color: #64748b; margin-top: 5px;">Turmas Envolvidas</div>
                    </div>
                </div>

                <div class="aee-card">
                    <div class="aee-card-header">
                        <h3><i class="fas fa-heart"></i> Distribuição por Condição</h3>
                    </div>
                    <div class="aee-card-body">
                        ${rel.porCondicao.map(c => `
                            <div class="aee-condicao-item" style="display: flex; justify-content: space-between; align-items: center; padding: 12px 0; border-bottom: 1px solid #f1f5f9;">
                                <span style="font-size: 14px; color: #374151; max-width: 80%;"><i class="fas fa-heart" style="color: #ec4899; margin-right: 8px;"></i> ${this.escapeHtml(c.condicao)}</span>
                                <span class="aee-count-badge" style="background: #e0e7ff; color: #4338ca; padding: 4px 14px; border-radius: 20px; font-weight: 700; font-size: 13px;">${c.total}</span>
                            </div>
                        `).join('')}
                    </div>
                </div>

                ${rel.porTurma.map(t => `
                    <div class="aee-card" style="margin-top: 16px;">
                        <div class="aee-card-header">
                            <h3><i class="fas fa-school"></i> ${this.escapeHtml(t.turma)}</h3>
                            <span class="aee-count-badge">${t.total} aluno(s)</span>
                        </div>
                        <div class="aee-card-body">
                            <div class="aee-table-responsive" style="overflow-x: auto;">
                                <table class="aee-table" style="width: 100%; border-collapse: collapse;">
                                    <thead>
                                        <tr style="background: #6366f1; color: white;">
                                            <th style="padding: 10px; text-align: left; font-size: 12px;">Nome</th>
                                            <th style="padding: 10px; text-align: left; font-size: 12px;">Matrícula</th>
                                            <th style="padding: 10px; text-align: left; font-size: 12px;">Condição</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        ${t.alunos.map(a => `
                                            <tr style="border-bottom: 1px solid #e5e7eb;">
                                                <td style="padding: 10px;">${this.escapeHtml(a.nome)}</td>
                                                <td style="padding: 10px;">${this.escapeHtml(a.matricula || '-')}</td>
                                                <td style="padding: 10px;">${this.escapeHtml(a.condicao)}</td>
                                            </tr>
                                        `).join('')}
                                    </tbody>
                                </table>
                            </div>
                        </div>
                    </div>
                `).join('')}
            </div>
        `;
    },

    exportarCSV() {
        if (!this.relatorioAtual) {
            this.mostrarToast('⚠️ Gere um relatório primeiro', 'warning');
            return;
        }

        const data = this.relatorioAtual;
        const tipo = this.relatorioTipo;

        let titulo = 'Relatório AEE';
        let subtitulo = '';

        if (tipo === 'aluno' && data.aluno) {
            titulo = 'Relatório Individual AEE';
            subtitulo = `${data.aluno.nome} — ${data.aluno.turma || 'Sem turma'}`;
        } else if (tipo === 'turma' && data.alunos) {
            titulo = 'Relatório AEE por Turma';
            subtitulo = `Turma: ${data.turma} — ${data.alunos.length} aluno(s)`;
        } else if (tipo === 'geral' && data.relatorio) {
            titulo = 'Relatório Geral AEE';
            subtitulo = `${data.relatorio.totalAlunos} aluno(s) AEE`;
        }

        const filtros = [];
        const condicao = this.safeGet('aeeRelatorioCondicao')?.value;
        const curso = this.safeGet('aeeRelatorioCurso')?.value;
        const periodo = this.safeGet('aeeRelatorioPeriodo')?.value;

        if (condicao && condicao !== 'todos') filtros.push({ label: 'Condição', valor: condicao });
        if (curso && curso !== 'todos') filtros.push({ label: 'Curso', valor: curso });
        if (periodo && periodo !== 'todos') filtros.push({ label: 'Período', valor: `${periodo}º` });

        // TIPO: ALUNO
        if (tipo === 'aluno' && data.aluno) {
            const a = data.aluno;

            const colunas = [
                { label: 'Nome', format: () => a.nome || '' },
                { label: 'Matrícula', format: () => a.matricula || '' },
                { label: 'Email', format: () => a.email || '' },
                { label: 'Turma', format: () => a.turma || '' },
                { label: 'Curso', format: () => a.curso || '' },
                { label: 'Condição', format: () => a.condicao?.label || '' },
                { label: 'Data da Solicitação', format: () => this.formatarData(a.dataSolicitacao) }
            ];

            const ok = this.gerarBaixarCSV({
                titulo,
                subtitulo,
                setor: 'Setor Pedagógico — AEE',
                colunas,
                registros: [a],
                filtros,
                metricas: { 'Total de provas realizadas': (data.provasRealizadas || []).length },
                nomeArquivo: `aee-aluno-${(a.nome || 'sem-nome').replace(/\s+/g, '-').toLowerCase()}`,
                observacoes: 'Relatório individual do aluno'
            });

            if (ok) this.mostrarToast('✅ CSV exportado!', 'success');
            return;
        }

        // TIPO: TURMA
        if (tipo === 'turma' && data.alunos) {
            const colunas = [
                { label: 'Turma', format: () => data.turma || '' },
                { label: 'Aluno', format: (a) => a.nome || '' },
                { label: 'Matrícula', format: (a) => a.matricula || '' },
                { label: 'Curso', format: (a) => a.curso || '' },
                { label: 'Condição', format: (a) => a.condicao || '' }
            ];

            const ok = this.gerarBaixarCSV({
                titulo,
                subtitulo,
                setor: 'Setor Pedagógico — AEE',
                colunas,
                registros: data.alunos,
                filtros,
                metricas: { 'Total de alunos': data.alunos.length },
                nomeArquivo: `aee-turma-${(data.turma || 'sem-turma').replace(/\s+/g, '-').toLowerCase()}`,
                observacoes: `${data.alunos.length} aluno(s) da turma ${data.turma}`
            });

            if (ok) this.mostrarToast(`✅ CSV exportado (${data.alunos.length} aluno(s))!`, 'success');
            return;
        }

        // TIPO: GERAL
        if (tipo === 'geral' && data.relatorio) {
            const rel = data.relatorio;

            const linhas = [];
            rel.porTurma.forEach(t => {
                t.alunos.forEach(a => {
                    linhas.push({
                        turma: t.turma,
                        nome: a.nome,
                        matricula: a.matricula,
                        curso: a.curso,
                        condicao: a.condicao,
                        detalhes: a.detalhes
                    });
                });
            });

            const colunas = [
                { label: 'Turma', format: (l) => l.turma || '' },
                { label: 'Aluno', format: (l) => l.nome || '' },
                { label: 'Matrícula', format: (l) => l.matricula || '' },
                { label: 'Curso', format: (l) => l.curso || '' },
                { label: 'Condição', format: (l) => l.condicao || '' },
                { label: 'Detalhes', format: (l) => l.detalhes || '' }
            ];

            const metricas = {
                'Total de alunos': rel.totalAlunos,
                'Turmas envolvidas': rel.porTurma.length
            };
            (rel.porCondicao || []).forEach(c => {
                metricas[`Condição — ${c.condicao}`] = c.total;
            });

            const ok = this.gerarBaixarCSV({
                titulo,
                subtitulo,
                setor: 'Setor Pedagógico — AEE',
                colunas,
                registros: linhas,
                filtros,
                metricas,
                nomeArquivo: 'aee-relatorio-geral',
                observacoes: `${linhas.length} aluno(s) listado(s)`
            });

            if (ok) this.mostrarToast(`✅ CSV exportado (${linhas.length} aluno(s))!`, 'success');
            return;
        }

        this.mostrarToast('⚠️ Nenhum dado disponível para exportar', 'warning');
    },

});