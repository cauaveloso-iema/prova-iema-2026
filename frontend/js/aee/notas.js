// frontend/js/aee/notas.js (extraído de aee-module.js)
// Requer js/aee-module.js carregado antes.

Object.assign(window.AeeModule, {

    // ============================================
    // 🔥 HISTÓRICO DE NOTAS (NOVA ABA)
    // ============================================
    async carregarNotas(pagina = null) {
        const pane = this.safeGet('aeePaneNotas');
        if (!pane) return;

        if (pagina !== null) this.paginacao.notas.paginaAtual = pagina;

        pane.innerHTML = `
            <div class="text-center py-5">
                <div class="aee-loading"></div>
                <p class="mt-3 text-muted">Carregando notas...</p>
            </div>
        `;

        try {
            const params = new URLSearchParams();
            if (this.filtrosNotas.busca) params.append('busca', this.filtrosNotas.busca);
            if (this.filtrosNotas.turma && this.filtrosNotas.turma !== 'todas') params.append('turma', this.filtrosNotas.turma);
            if (this.filtrosNotas.curso && this.filtrosNotas.curso !== 'todos') params.append('curso', this.filtrosNotas.curso);
            if (this.filtrosNotas.periodo && this.filtrosNotas.periodo !== 'todos') params.append('periodo', this.filtrosNotas.periodo);
            if (this.filtrosNotas.status && this.filtrosNotas.status !== 'todos') params.append('status', this.filtrosNotas.status);
            if (this.filtrosNotas.ordenacao) params.append('ordenacao', this.filtrosNotas.ordenacao);
            params.append('page', this.paginacao.notas.paginaAtual);
            params.append('limit', this.paginacao.notas.porPagina);

            const response = await fetch(`/api/aee/notas?${params.toString()}`, {
                headers: { 'Authorization': `Bearer ${this.getToken()}` }
            });
            const data = await response.json();

            if (!data.success) throw new Error(data.error || 'Erro ao carregar notas');

            this.notas = data.notas;
            this.paginacao.notas.total = data.total;
            this.paginacao.notas.totalPaginas = data.paginacao.pages;

            if (data.filtros) {
                this.filtrosDisponiveis.turmas = data.filtros.turmas || this.filtrosDisponiveis.turmas;
                this.filtrosDisponiveis.cursos = data.filtros.cursos || this.filtrosDisponiveis.cursos;
            }

            this.renderizarNotas(data);

        } catch (error) {
            console.error('❌ Erro ao carregar notas:', error);
            pane.innerHTML = `
                <div class="aee-error">
                    <i class="fas fa-exclamation-triangle"></i>
                    <h3>Erro ao carregar notas</h3>
                    <p>${error.message}</p>
                    <button class="aee-btn aee-btn-primary" onclick="AeeModule.carregarNotas()">
                        <i class="fas fa-sync-alt"></i> Tentar novamente
                    </button>
                </div>
            `;
        }
    },

    renderizarNotas(data) {
        const pane = this.safeGet('aeePaneNotas');
        if (!pane) return;

        const stats = data.estatisticas || {};

        pane.innerHTML = `
            <!-- 🔥 NOVOS CARDS DE ESTATÍSTICA -->
            <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(140px, 1fr)); gap: 15px; margin-bottom: 20px;">
                <div style="background: white; border-radius: 12px; padding: 15px; box-shadow: 0 2px 8px rgba(0,0,0,0.05); border-left: 4px solid #6366f1;">
                    <div style="font-size: 24px; font-weight: 700; color: #1e293b;">${stats.total || 0}</div>
                    <div style="font-size: 12px; color: #64748b; font-weight: 600; text-transform: uppercase; margin-top: 4px;">Total de Notas</div>
                </div>
                <div style="background: white; border-radius: 12px; padding: 15px; box-shadow: 0 2px 8px rgba(0,0,0,0.05); border-left: 4px solid #10b981;">
                    <div style="font-size: 24px; font-weight: 700; color: #10b981;">${stats.aprovados || 0}</div>
                    <div style="font-size: 12px; color: #64748b; font-weight: 600; text-transform: uppercase; margin-top: 4px;">Aprovados</div>
                </div>
                <div style="background: white; border-radius: 12px; padding: 15px; box-shadow: 0 2px 8px rgba(0,0,0,0.05); border-left: 4px solid #ef4444;">
                    <div style="font-size: 24px; font-weight: 700; color: #ef4444;">${stats.reprovados || 0}</div>
                    <div style="font-size: 12px; color: #64748b; font-weight: 600; text-transform: uppercase; margin-top: 4px;">Reprovados</div>
                </div>
                <div style="background: white; border-radius: 12px; padding: 15px; box-shadow: 0 2px 8px rgba(0,0,0,0.05); border-left: 4px solid #f59e0b;">
                    <div style="font-size: 24px; font-weight: 700; color: #f59e0b;">${stats.pendentes || 0}</div>
                    <div style="font-size: 12px; color: #64748b; font-weight: 600; text-transform: uppercase; margin-top: 4px;">Pendentes</div>
                </div>
                <div style="background: white; border-radius: 12px; padding: 15px; box-shadow: 0 2px 8px rgba(0,0,0,0.05); border-left: 4px solid #8b5cf6;">
                    <div style="font-size: 24px; font-weight: 700; color: #8b5cf6;">${stats.media || '0.0'}</div>
                    <div style="font-size: 12px; color: #64748b; font-weight: 600; text-transform: uppercase; margin-top: 4px;">Média Geral</div>
                </div>
            </div>

            <div class="aee-filtros">
                <div class="aee-filtros-row">
                    <div class="aee-filtro-item aee-filtro-busca">
                        <i class="fas fa-search"></i>
                        <input type="text" id="aeeNotasBusca" placeholder="Buscar por aluno ou prova..." value="${this.escapeHtml(this.filtrosNotas.busca)}">
                    </div>

                    <div class="aee-filtro-item">
                        <label>Turma</label>
                        <select id="aeeNotasTurma">
                            ${this.gerarOpcoesSelect(this.filtrosDisponiveis.turmas, this.filtrosNotas.turma, 'Todas')}
                        </select>
                    </div>

                    <div class="aee-filtro-item">
                        <label>Curso</label>
                        <select id="aeeNotasCurso">
                            ${this.gerarOpcoesSelect(this.filtrosDisponiveis.cursos, this.filtrosNotas.curso, 'Todos')}
                        </select>
                    </div>

                    <div class="aee-filtro-item">
                        <label>Período</label>
                        <select id="aeeNotasPeriodo">
                            ${this.gerarOpcoesSelect(['1', '2', '3', '4'], this.filtrosNotas.periodo, 'Todos')}
                        </select>
                    </div>

                    <div class="aee-filtro-item">
                        <label>Status</label>
                        <select id="aeeNotasStatus">
                            <option value="todos" ${this.filtrosNotas.status === 'todos' ? 'selected' : ''}>Todos</option>
                            <option value="aprovado" ${this.filtrosNotas.status === 'aprovado' ? 'selected' : ''}>✓ Aprovados</option>
                            <option value="reprovado" ${this.filtrosNotas.status === 'reprovado' ? 'selected' : ''}>✗ Reprovados</option>
                            <option value="pendente" ${this.filtrosNotas.status === 'pendente' ? 'selected' : ''}>⏳ Pendentes</option>
                        </select>
                    </div>

                    <div class="aee-filtro-item">
                        <label>Ordenar</label>
                        <select id="aeeNotasOrdenacao">
                            <option value="data_desc" ${this.filtrosNotas.ordenacao === 'data_desc' ? 'selected' : ''}>Mais recentes</option>
                            <option value="data_asc" ${this.filtrosNotas.ordenacao === 'data_asc' ? 'selected' : ''}>Mais antigos</option>
                            <option value="nota_desc" ${this.filtrosNotas.ordenacao === 'nota_desc' ? 'selected' : ''}>Maior nota</option>
                            <option value="nota_asc" ${this.filtrosNotas.ordenacao === 'nota_asc' ? 'selected' : ''}>Menor nota</option>
                            <option value="nome_asc" ${this.filtrosNotas.ordenacao === 'nome_asc' ? 'selected' : ''}>Aluno (A-Z)</option>
                        </select>
                    </div>

                    <button class="aee-btn aee-btn-outline" onclick="AeeModule.limparFiltrosNotas()" title="Limpar">
                        <i class="fas fa-eraser"></i>
                    </button>

                    <button class="aee-btn aee-btn-success" onclick="AeeModule.exportarNotasCSV()" title="Exportar CSV">
                        <i class="fas fa-file-csv"></i> CSV
                    </button>
                </div>
            </div>

            <div class="aee-contador">
                <i class="fas fa-clipboard-list"></i>
                <strong>${data.total}</strong> nota(s) encontrada(s)
            </div>

            ${data.notas.length > 0 ? `
                <div class="aee-table-wrapper" style="background: white; border-radius: 12px; box-shadow: 0 2px 8px rgba(0,0,0,0.05); overflow: hidden;">
                    <table class="aee-table" style="width: 100%; border-collapse: collapse;">
                        <thead style="background: #f8fafc; border-bottom: 2px solid #e2e8f0;">
                            <tr>
                                <th style="text-align: left; padding: 12px 15px; color: #475569; font-size: 12px; text-transform: uppercase;">Aluno</th>
                                <th style="text-align: left; padding: 12px 15px; color: #475569; font-size: 12px; text-transform: uppercase;">Prova</th>
                                <th style="text-align: left; padding: 12px 15px; color: #475569; font-size: 12px; text-transform: uppercase;">Turma</th>
                                <th style="text-align: left; padding: 12px 15px; color: #475569; font-size: 12px; text-transform: uppercase;">Nota</th>
                                <th style="text-align: left; padding: 12px 15px; color: #475569; font-size: 12px; text-transform: uppercase;">Data</th>
                                <th style="text-align: left; padding: 12px 15px; color: #475569; font-size: 12px; text-transform: uppercase;">Status</th>
                                <th style="text-align: center; padding: 12px 15px; color: #475569; font-size: 12px; text-transform: uppercase;">Ações</th>
                            </tr>
                        </thead>
                        <tbody>
                            ${data.notas.map(n => `
                                <tr style="border-bottom: 1px solid #f1f5f9; transition: background 0.2s;" onmouseover="this.style.background='#f8fafc'" onmouseout="this.style.background='white'">
                                    <td style="padding: 12px 15px;">
                                        <div style="display: flex; align-items: center; gap: 10px;">
                                            <div style="width: 32px; height: 32px; border-radius: 50%; background: #e0e7ff; color: #4338ca; display: flex; align-items: center; justify-content: center; font-weight: bold; font-size: 14px;">
                                                ${(n.alunoNome || '?').charAt(0).toUpperCase()}
                                            </div>
                                            <div>
                                                <div style="font-weight: 600; color: #1e293b; font-size: 14px;">${this.escapeHtml(n.alunoNome)}</div>
                                                <div style="color: #64748b; font-size: 12px;">${this.escapeHtml(n.alunoMatricula || '')}</div>
                                            </div>
                                        </div>
                                    </td>
                                    <td style="padding: 12px 15px;">
                                        <div style="font-weight: 500; color: #334155; font-size: 14px;">${this.escapeHtml(n.provaTitulo)}</div>
                                        <div style="margin-top: 4px;">
                                            <span style="font-size: 11px; padding: 2px 6px; border-radius: 4px; background: ${n.adaptada ? '#fef3c7' : '#f1f5f9'}; color: ${n.adaptada ? '#92400e' : '#475569'}; font-weight: 600;">
                                                ${n.adaptada ? '🎯 Adaptada' : '📝 Normal'}
                                            </span>
                                        </div>
                                    </td>
                                    <td style="padding: 12px 15px; color: #475569; font-size: 14px;">${this.escapeHtml(n.alunoTurma || '-')}</td>
                                    <td style="padding: 12px 15px;">
                                        <span style="font-size: 15px; font-weight: 700; color: ${n.notaLiberada ? (n.nota >= 7 ? '#10b981' : '#ef4444') : '#94a3b8'};">
                                            ${n.notaLiberada && n.nota !== null ? n.nota.toFixed(1) : '—'}
                                        </span>
                                    </td>
                                    <td style="padding: 12px 15px; color: #64748b; font-size: 13px;">${this.formatarData(n.data)}</td>
                                    <td style="padding: 12px 15px;">
                                        <span style="font-size: 12px; padding: 4px 10px; border-radius: 20px; font-weight: 600; background: ${
                                            n.status === 'aprovado' ? '#d1fae5' : 
                                            n.status === 'reprovado' ? '#fee2e2' : 
                                            n.status === 'cancelada' ? '#f1f5f9' : '#fef3c7'
                                        }; color: ${
                                            n.status === 'aprovado' ? '#065f46' : 
                                            n.status === 'reprovado' ? '#991b1b' : 
                                            n.status === 'cancelada' ? '#475569' : '#92400e'
                                        };">
                                            ${n.status === 'aprovado' ? '✓ Aprovado' : 
                                            n.status === 'reprovado' ? '✗ Reprovado' : 
                                            n.status === 'cancelada' ? '🚫 Cancelada' : '⏳ Pendente'}
                                        </span>
                                    </td>
                                    <td style="padding: 12px 15px; text-align: center;">
                                        <button onclick="AeeModule.verDetalhesNota('${n.id}')" title="Ver detalhes" style="background: #eff6ff; color: #3b82f6; border: none; width: 32px; height: 32px; border-radius: 8px; cursor: pointer; transition: 0.2s;">
                                            <i class="fas fa-eye"></i>
                                        </button>
                                    </td>
                                </tr>
                            `).join('')}
                        </tbody>
                    </table>
                </div>
                ${this.renderizarPaginacao('notas')}
            ` : `
                <div class="aee-empty-state">
                    <i class="fas fa-clipboard-list"></i>
                    <h3>Nenhuma nota encontrada</h3>
                    <p>Não há notas registradas com os filtros atuais.</p>
                </div>
            `}
        `;

        setTimeout(() => this.aplicarEventosFiltrosNotas(), 50);
    },

    aplicarEventosFiltrosNotas() {
        const busca = this.safeGet('aeeNotasBusca');
        const turma = this.safeGet('aeeNotasTurma');
        const curso = this.safeGet('aeeNotasCurso');
        const periodo = this.safeGet('aeeNotasPeriodo');
        const status = this.safeGet('aeeNotasStatus');
        const ordenacao = this.safeGet('aeeNotasOrdenacao');

        if (busca) {
            let timeout;
            busca.addEventListener('input', (e) => {
                clearTimeout(timeout);
                timeout = setTimeout(() => {
                    this.filtrosNotas.busca = e.target.value;
                    this.paginacao.notas.paginaAtual = 1;
                    this.carregarNotas();
                }, 400);
            });
        }

        const aplicar = (chave, el) => {
            if (el) el.addEventListener('change', (e) => {
                this.filtrosNotas[chave] = e.target.value;
                this.paginacao.notas.paginaAtual = 1;
                this.carregarNotas();
            });
        };

        aplicar('turma', turma);
        aplicar('curso', curso);
        aplicar('periodo', periodo);
        aplicar('status', status);
        aplicar('ordenacao', ordenacao);
    },

    limparFiltrosNotas() {
        this.filtrosNotas = { busca: '', turma: 'todas', curso: 'todos', periodo: 'todos', status: 'todos', ordenacao: 'data_desc' };
        this.paginacao.notas.paginaAtual = 1;
        this.carregarNotas();
    },

    exportarNotasCSV() {
        if (!this.notas || this.notas.length === 0) {
            this.mostrarToast('⚠️ Nenhuma nota para exportar', 'warning');
            return;
        }

        const registros = this.notas;

        // ---------- Colunas ----------
        const colunas = [
            { label: 'Aluno', format: (n) => n.alunoNome || '' },
            { label: 'Matrícula', format: (n) => n.alunoMatricula || '' },
            { label: 'Turma', format: (n) => n.alunoTurma || '' },
            { label: 'Curso', format: (n) => n.alunoCurso || '' },
            { label: 'Prova', format: (n) => n.provaTitulo || '' },
            {
                label: 'Tipo de Prova',
                format: (n) => n.adaptada ? 'Adaptada' : 'Normal'
            },
            {
                label: 'Nota',
                format: (n) => (n.notaLiberada && n.nota !== null && n.nota !== undefined)
                    ? Number(n.nota).toFixed(1)
                    : '—'
            },
            {
                label: 'Data',
                format: (n) => this.formatarData(n.data)
            },
            {
                label: 'Status',
                format: (n) => {
                    const map = {
                        'aprovado': 'Aprovado',
                        'reprovado': 'Reprovado',
                        'cancelada': 'Cancelada',
                        'pendente': 'Pendente'
                    };
                    return map[n.status] || n.status || '';
                }
            },
            {
                label: 'Nota Liberada',
                format: (n) => n.notaLiberada ? 'Sim' : 'Não'
            }
        ];

        // ---------- Filtros aplicados ----------
        const filtros = [];
        if (this.filtrosNotas.busca) filtros.push({ label: 'Busca', valor: this.filtrosNotas.busca });
        if (this.filtrosNotas.turma && this.filtrosNotas.turma !== 'todas') filtros.push({ label: 'Turma', valor: this.filtrosNotas.turma });
        if (this.filtrosNotas.curso && this.filtrosNotas.curso !== 'todos') filtros.push({ label: 'Curso', valor: this.filtrosNotas.curso });
        if (this.filtrosNotas.periodo && this.filtrosNotas.periodo !== 'todos') filtros.push({ label: 'Período', valor: `${this.filtrosNotas.periodo}º` });
        if (this.filtrosNotas.status && this.filtrosNotas.status !== 'todos') filtros.push({ label: 'Status', valor: this.filtrosNotas.status });
        if (this.filtrosNotas.ordenacao) filtros.push({ label: 'Ordenação', valor: this.filtrosNotas.ordenacao });

        // ---------- Métricas ----------
        const aprovados = registros.filter(n => n.status === 'aprovado').length;
        const reprovados = registros.filter(n => n.status === 'reprovado').length;
        const pendentes = registros.filter(n => n.status === 'pendente').length;
        const liberadas = registros.filter(n => n.notaLiberada).length;
        const comNota = registros.filter(n => n.notaLiberada && n.nota !== null);
        const media = comNota.length > 0
            ? (comNota.reduce((acc, n) => acc + Number(n.nota), 0) / comNota.length).toFixed(2)
            : '—';

        const ok = this.gerarBaixarCSV({
            titulo: 'Histórico de Notas — AEE',
            subtitulo: `${registros.length} nota(s) no relatório`,
            setor: 'Setor Pedagógico — AEE',
            colunas,
            registros,
            filtros,
            metricas: {
                'Total de notas': registros.length,
                'Aprovados': aprovados,
                'Reprovados': reprovados,
                'Pendentes': pendentes,
                'Notas liberadas': liberadas,
                'Média geral': media
            },
            nomeArquivo: 'aee-historico-notas',
            observacoes: `${registros.length} nota(s) listada(s)`
        });

        if (ok) {
            this.mostrarToast(`✅ CSV exportado (${registros.length} nota(s))!`, 'success');
        }
    },

});
