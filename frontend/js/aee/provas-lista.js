// frontend/js/aee/provas-lista.js (extraído de aee-module.js)
// Requer js/aee-module.js carregado antes.

Object.assign(window.AeeModule, {

    // ============================================
    // 🔥 PROVAS (com filtros + impressão idêntica ao admin-simples)
    // ============================================
    async carregarProvas(pagina = null) {
        const pane = this.safeGet('aeePaneProvas');
        if (!pane) return;

        if (pagina !== null) this.paginacao.provas.paginaAtual = pagina;

        pane.innerHTML = `
            <div class="text-center py-5">
                <div class="aee-loading"></div>
                <p class="mt-3 text-muted">Carregando provas...</p>
            </div>
        `;

        try {
            const params = new URLSearchParams();
            if (this.filtrosProvas.busca) params.append('busca', this.filtrosProvas.busca);
            if (this.filtrosProvas.turma && this.filtrosProvas.turma !== 'todas') params.append('turma', this.filtrosProvas.turma);
            if (this.filtrosProvas.tipo && this.filtrosProvas.tipo !== 'todas') params.append('tipo', this.filtrosProvas.tipo);
            if (this.filtrosProvas.periodo && this.filtrosProvas.periodo !== 'todos') params.append('periodo', this.filtrosProvas.periodo);
            params.append('page', this.paginacao.provas.paginaAtual);
            params.append('limit', this.paginacao.provas.porPagina);

            const response = await fetch(`/api/aee/provas?${params.toString()}`, {
                headers: { 'Authorization': `Bearer ${this.getToken()}` }
            });
            const data = await response.json();

            if (!data.success) throw new Error(data.error || 'Erro ao carregar');

            this.provas = data.provas;
            this.paginacao.provas.total = data.total;
            this.paginacao.provas.totalPaginas = data.paginacao.pages;

            if (data.filtros) {
                this.filtrosDisponiveis.turmas = data.filtros.turmas || this.filtrosDisponiveis.turmas;
            }

            this.renderizarProvas(data);

        } catch (error) {
            console.error('❌ Erro ao carregar provas:', error);
            pane.innerHTML = `
                <div class="aee-error">
                    <i class="fas fa-exclamation-triangle"></i>
                    <h3>Erro ao carregar provas</h3>
                    <p>${error.message}</p>
                    <button class="aee-btn aee-btn-primary" onclick="AeeModule.carregarProvas()">
                        <i class="fas fa-sync-alt"></i> Tentar novamente
                    </button>
                </div>
            `;
        }
    },

    renderizarProvas(data) {
        const pane = this.safeGet('aeePaneProvas');
        if (!pane) return;

        pane.innerHTML = `
            <div class="aee-filtros">
                <div class="aee-filtros-row">
                    <div class="aee-filtro-item aee-filtro-busca">
                        <i class="fas fa-search"></i>
                        <input type="text" id="aeeProvasBusca" placeholder="Buscar por título, código, professor..." value="${this.escapeHtml(this.filtrosProvas.busca)}">
                    </div>
                    <div class="aee-filtro-item">
                        <label>Turma</label>
                        <select id="aeeProvasTurma">
                            ${this.gerarOpcoesSelect(this.filtrosDisponiveis.turmas, this.filtrosProvas.turma, 'Todas')}
                        </select>
                    </div>
                    <div class="aee-filtro-item">
                        <label>Tipo</label>
                        <select id="aeeProvasTipo">
                            <option value="todas" ${this.filtrosProvas.tipo === 'todas' ? 'selected' : ''}>Todas</option>
                            <option value="adaptada" ${this.filtrosProvas.tipo === 'adaptada' ? 'selected' : ''}>🎯 Adaptadas</option>
                            <option value="normal" ${this.filtrosProvas.tipo === 'normal' ? 'selected' : ''}>📝 Normais</option>
                        </select>
                    </div>
                    <div class="aee-filtro-item">
                        <label>Período</label>
                        <select id="aeeProvasPeriodo">
                            ${this.gerarOpcoesSelect(['1', '2', '3', '4'], this.filtrosProvas.periodo, 'Todos')}
                        </select>
                    </div>
                    <button class="aee-btn aee-btn-outline" onclick="AeeModule.limparFiltrosProvas()" title="Limpar">
                        <i class="fas fa-eraser"></i>
                    </button>
                </div>
            </div>

            <div class="aee-contador">
                <i class="fas fa-file-alt"></i>
                <strong>${data.total}</strong> prova(s) encontrada(s)
            </div>

            ${data.provas.length > 0 ? `
                <div class="aee-table-wrapper">
                    <table class="aee-table">
                        <thead>
                            <tr>
                                <th>Código</th>
                                <th>Título</th>
                                <th>Turma</th>
                                <th>Professor</th>
                                <th>Tipo</th>
                                <th>Questões</th>
                                <th>Data Limite</th>
                                <th>Ações</th>
                            </tr>
                        </thead>
                        <tbody>
                            ${data.provas.map(p => `
                                <tr>
                                    <td><code class="aee-code">${this.escapeHtml(p.codigo || '-')}</code></td>
                                    <td><strong>${this.escapeHtml(p.titulo)}</strong></td>
                                    <td>${this.escapeHtml(p.turma?.nome || '-')}</td>
                                    <td>${this.escapeHtml(p.professor || '-')}</td>
                                    <td>
                                        <span class="aee-badge-tipo ${p.tipo === 'adaptada' ? 'adaptada' : 'normal'}">
                                            ${p.tipo === 'adaptada' ? '🎯 Adaptada' : '📝 Normal'}
                                        </span>
                                    </td>
                                    <td>${p.quantidadeQuestoes}</td>
                                    <td>${this.formatarData(p.dataLimite)}</td>
                                    <td>
                                        <div class="aee-td-actions">
                                            <button class="aee-btn-icon" onclick="AeeModule.visualizarProva('${p.id}')" title="Visualizar">
                                                <i class="fas fa-eye"></i>
                                            </button>
                                            <button class="aee-btn-icon aee-btn-print" onclick="AeeModule.baixarImprimirProva('${p.id}')" title="Imprimir">
                                                <i class="fas fa-print"></i>
                                            </button>
                                        </div>
                                    </td>
                                </tr>
                            `).join('')}
                        </tbody>
                    </table>
                </div>
                ${this.renderizarPaginacao('provas')}
            ` : `
                <div class="aee-empty-state">
                    <i class="fas fa-file-alt"></i>
                    <h3>Nenhuma prova encontrada</h3>
                    <p>Ajuste os filtros para encontrar provas.</p>
                </div>
            `}
        `;

        setTimeout(() => this.aplicarEventosFiltrosProvas(), 50);
    },

    aplicarEventosFiltrosProvas() {
        const busca = this.safeGet('aeeProvasBusca');
        const turma = this.safeGet('aeeProvasTurma');
        const tipo = this.safeGet('aeeProvasTipo');
        const periodo = this.safeGet('aeeProvasPeriodo');

        if (busca) {
            let timeout;
            busca.addEventListener('input', (e) => {
                clearTimeout(timeout);
                timeout = setTimeout(() => {
                    this.filtrosProvas.busca = e.target.value;
                    this.paginacao.provas.paginaAtual = 1;
                    this.carregarProvas();
                }, 400);
            });
        }

        const aplicar = (chave, el) => {
            if (el) el.addEventListener('change', (e) => {
                this.filtrosProvas[chave] = e.target.value;
                this.paginacao.provas.paginaAtual = 1;
                this.carregarProvas();
            });
        };

        aplicar('turma', turma);
        aplicar('tipo', tipo);
        aplicar('periodo', periodo);
    },

    limparFiltrosProvas() {
        this.filtrosProvas = { busca: '', turma: 'todas', tipo: 'todas', periodo: 'todos' };
        this.paginacao.provas.paginaAtual = 1;
        this.carregarProvas();
    },

    // ============================================================================
    // 🔥 VISUALIZAR PROVA (apenas visualização, SEM respostas corretas)
    // ============================================================================
    async visualizarProva(provaId) {
        console.log('👁️ AEE - Visualizando prova:', provaId);

        try {
            const token = this.getToken();

            // Fecha modais anteriores
            const antigo = document.getElementById('aeeModalVisualizarProva');
            if (antigo) antigo.remove();

            this.mostrarToast('📄 Carregando prova...', 'info');

            const response = await fetch(`/api/provas/${provaId}`, {
                headers: { 'Authorization': `Bearer ${token}` }
            });

            if (!response.ok) throw new Error('Erro ao carregar prova');

            const data = await response.json();
            if (!data.success) throw new Error(data.error || 'Erro ao carregar prova');

            const prova = data.prova;
            const questoes = data.questoes || [];

            const isAdaptada = prova.tipoProva === 'adaptada' || prova.adaptada === true || prova.tipo === 'adaptada';
            const letrasUsadas = isAdaptada ? ['A', 'B', 'C'] : ['A', 'B', 'C', 'D', 'E'];

            // 🔥 LIMPA PREFIXOS DUPLICADOS: A), a), A., A -, (A)
            const limparPrefixoOpcao = (texto, letra) => {
                if (!texto) return 'Opção não disponível';
                let textoLimpo = String(texto).trim();
                const letraUpper = letra.toUpperCase();

                const padroes = [
                    new RegExp(`^\\(${letraUpper}\\)\\s*`, 'i'),
                    new RegExp(`^${letraUpper}\\)\\s*`, 'i'),
                    new RegExp(`^${letraUpper}\\.\\s*`, 'i'),
                    new RegExp(`^${letraUpper}\\s*-\\s*`, 'i'),
                    new RegExp(`^${letraUpper}:\\s*`, 'i'),
                    new RegExp(`^${letraUpper}\\s+`, 'i'),
                ];

                for (const padrao of padroes) {
                    if (padrao.test(textoLimpo)) {
                        textoLimpo = textoLimpo.replace(padrao, '').trim();
                        break;
                    }
                }
                return textoLimpo || 'Opção não disponível';
            };

            // Monta HTML das questões (SEM respostas corretas)
            let questoesHTML = '';
            questoes.forEach((q, index) => {
                const opcoes = q.opcoes || [];
                const opcoesFormatadas = opcoes.map((opcao, optIndex) => {
                    const letra = letrasUsadas[optIndex];
                    const textoLimpo = limparPrefixoOpcao(opcao, letra);
                    return { letra, texto: textoLimpo };
                });

                questoesHTML += `
                    <div style="margin-bottom: 22px; page-break-inside: avoid; padding: 15px; background: #f8fafc; border-radius: 10px; border-left: 4px solid #6366f1;">
                        <div style="font-weight: bold; margin-bottom: 8px; padding-bottom: 5px; border-bottom: 1px solid #e2e8f0; color: #1e293b; display: flex; justify-content: space-between; align-items: center;">
                            <span>Questão ${index + 1}</span>
                            <span style="background: #e0e7ff; color: #4338ca; padding: 2px 10px; border-radius: 20px; font-size: 11px; font-weight: 600;">
                                ${q.dificuldade || 'Média'}
                            </span>
                        </div>
                        <div style="margin-bottom: 12px; line-height: 1.5; color: #1f2937;">
                            ${this.escapeHtml(q.pergunta || 'Pergunta não disponível')}
                        </div>
                        <div style="margin-left: 8px; background: white; padding: 12px; border-radius: 8px;">
                            ${opcoesFormatadas.map(op => `
                                <div style="display: flex; margin: 8px 0; padding: 6px 8px; border-radius: 6px;">
                                    <span style="font-weight: 600; min-width: 28px; color: #4338ca;">${op.letra})</span>
                                    <span style="color: #374151;">${this.escapeHtml(op.texto)}</span>
                                </div>
                            `).join('')}
                        </div>
                    </div>
                `;
            });

            const modalHtml = `
                <div class="aee-modal-backdrop" id="aeeModalVisualizarProva" style="
                    position: fixed; top: 0; left: 0; width: 100%; height: 100%;
                    background: rgba(0,0,0,0.6); z-index: 10000;
                    display: flex; align-items: center; justify-content: center;
                    padding: 20px; box-sizing: border-box;
                ">
                    <div class="aee-modal" style="
                        background: white; border-radius: 20px; max-width: 900px; width: 100%;
                        max-height: 90vh; display: flex; flex-direction: column;
                        box-shadow: 0 20px 60px rgba(0,0,0,0.3); overflow: hidden;
                    ">
                        <div class="aee-modal-header" style="
                            background: linear-gradient(135deg, #6366f1, #8b5cf6);
                            color: white; padding: 20px 25px;
                            display: flex; justify-content: space-between; align-items: center;
                        ">
                            <div style="display: flex; align-items: center; gap: 15px;">
                                <div style="
                                    width: 48px; height: 48px; background: rgba(255,255,255,0.2);
                                    border-radius: 12px; display: flex; align-items: center; justify-content: center;
                                    font-size: 22px;
                                ">
                                    <i class="fas fa-eye"></i>
                                </div>
                                <div>
                                    <h3 style="margin: 0; font-size: 1.2rem; font-weight: 700;">
                                        ${this.escapeHtml(prova.titulo)}
                                    </h3>
                                    <p style="margin: 4px 0 0; opacity: 0.9; font-size: 0.85rem;">
                                        <i class="fas fa-file-alt"></i>
                                        ${isAdaptada ? '🎯 Prova Adaptada' : '📝 Prova Normal'} •
                                        ${questoes.length} questões
                                    </p>
                                </div>
                            </div>
                            <button onclick="document.getElementById('aeeModalVisualizarProva').remove()" style="
                                background: rgba(255,255,255,0.2); border: none; color: white;
                                width: 36px; height: 36px; border-radius: 50%; cursor: pointer;
                                font-size: 20px; display: flex; align-items: center; justify-content: center;
                            ">
                                <i class="fas fa-times"></i>
                            </button>
                        </div>

                        <div class="aee-modal-body" style="
                            padding: 20px 25px; overflow-y: auto; flex: 1;
                        ">
                            <div style="
                                background: #eff6ff; border-left: 4px solid #3b82f6;
                                padding: 12px 15px; border-radius: 8px; margin-bottom: 20px;
                                display: flex; align-items: center; gap: 10px;
                                font-size: 0.9rem; color: #1e40af;
                            ">
                                <i class="fas fa-info-circle" style="font-size: 1.2rem;"></i>
                                <span>
                                    <strong>Visualização apenas.</strong>
                                    As respostas corretas estão ocultas. Use o botão <strong>"Imprimir"</strong> para gerar o PDF.
                                </span>
                            </div>

                            <div style="
                                background: #f8fafc; border-radius: 12px; padding: 15px;
                                margin-bottom: 20px; border: 1px solid #e2e8f0;
                            ">
                                <div style="display: grid; grid-template-columns: repeat(2, 1fr); gap: 12px; font-size: 0.9rem;">
                                    <div>
                                        <span style="color: #64748b; font-size: 0.75rem; display: block; text-transform: uppercase; font-weight: 600;">Código</span>
                                        <span style="color: #1e293b; font-weight: 600;">${this.escapeHtml(prova.codigo || '-')}</span>
                                    </div>
                                    <div>
                                        <span style="color: #64748b; font-size: 0.75rem; display: block; text-transform: uppercase; font-weight: 600;">Turma</span>
                                        <span style="color: #1e293b; font-weight: 600;">${this.escapeHtml(prova.turma?.nome || '-')}</span>
                                    </div>
                                    <div>
                                        <span style="color: #64748b; font-size: 0.75rem; display: block; text-transform: uppercase; font-weight: 600;">Disciplina</span>
                                        <span style="color: #1e293b; font-weight: 600;">${this.escapeHtml(prova.turma?.disciplina || '-')}</span>
                                    </div>
                                    <div>
                                        <span style="color: #64748b; font-size: 0.75rem; display: block; text-transform: uppercase; font-weight: 600;">Professor</span>
                                        <span style="color: #1e293b; font-weight: 600;">${this.escapeHtml(prova.professor?.nome || prova.professor || '-')}</span>
                                    </div>
                                    <div>
                                        <span style="color: #64748b; font-size: 0.75rem; display: block; text-transform: uppercase; font-weight: 600;">Data Limite</span>
                                        <span style="color: #1e293b; font-weight: 600;">${this.formatarData(prova.dataLimite)}</span>
                                    </div>
                                    <div>
                                        <span style="color: #64748b; font-size: 0.75rem; display: block; text-transform: uppercase; font-weight: 600;">Duração</span>
                                        <span style="color: #1e293b; font-weight: 600;">${prova.duracaoMinutos || '-'} min</span>
                                    </div>
                                </div>
                            </div>

                            <h4 style="margin: 0 0 15px; color: #1e293b; display: flex; align-items: center; gap: 8px;">
                                <i class="fas fa-list-ol" style="color: #6366f1;"></i>
                                Questões (${questoes.length})
                            </h4>

                            <div>
                                ${questoesHTML}
                            </div>
                        </div>

                        <div class="aee-modal-footer" style="
                            padding: 15px 25px; border-top: 1px solid #e2e8f0;
                            display: flex; justify-content: flex-end; gap: 10px;
                            background: #f8fafc;
                        ">
                            <button onclick="document.getElementById('aeeModalVisualizarProva').remove()" style="
                                padding: 10px 20px; background: #6b7280; color: white;
                                border: none; border-radius: 10px; font-weight: 600;
                                cursor: pointer; font-size: 0.9rem;
                            ">
                                <i class="fas fa-times"></i> Fechar
                            </button>
                            <button onclick="document.getElementById('aeeModalVisualizarProva').remove(); AeeModule.baixarImprimirProva('${provaId}')" style="
                                padding: 10px 20px; background: linear-gradient(135deg, #10b981, #059669);
                                color: white; border: none; border-radius: 10px; font-weight: 600;
                                cursor: pointer; font-size: 0.9rem;
                            ">
                                <i class="fas fa-print"></i> Imprimir Prova
                            </button>
                        </div>
                    </div>
                </div>
            `;

            document.body.insertAdjacentHTML('beforeend', modalHtml);

            // Fecha ao clicar fora
            setTimeout(() => {
                const backdrop = document.getElementById('aeeModalVisualizarProva');
                if (backdrop) {
                    backdrop.addEventListener('click', (e) => {
                        if (e.target === backdrop) backdrop.remove();
                    });
                }
            }, 50);

        } catch (error) {
            console.error('❌ Erro ao visualizar prova:', error);
            this.mostrarToast('❌ ' + error.message, 'error');
        }
    },

});
