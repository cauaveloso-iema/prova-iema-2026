// frontend/js/setor-pedagogico/provas.js (extraído de setor-pedagogico.js)
// Requer js/setor-pedagogico.js carregado antes.
'use strict';

Object.assign(SetorPedagogico.prototype, {

    // ============================================================================
    // 📝 PROVAS (visualizar / imprimir normal — SEM adaptação)
    // ============================================================================
    async loadProvas() {
        const content = document.getElementById('content');
        if (!content) return;

        // 🔥 Cache de 60s
        const agora = Date.now();
        const cacheValido = this._provasCache && (agora - this._provasCache.ts) < 60000;

        if (!cacheValido) {
            content.innerHTML = '<div class="text-center py-5"><div class="loading"></div><p class="mt-3 text-muted">Carregando provas...</p></div>';
        }

        try {
            let data;
            if (cacheValido) {
                data = this._provasCache.data;
                console.log('⚡ Provas do cache');
            } else {
                // 🚀 limita no servidor (o backend já aceita ?limit)
                data = await this.apiRequest('/api/setor-pedagogico/provas?limit=200');
                this._provasCache = { data, ts: agora };
            }

            if (data.success) {
                content.innerHTML = `
                    <div class="filtros-card">
                        <div class="row g-3 align-items-end">
                            <div class="col-md-3">
                                <label class="fw-semibold mb-2">Tipo de Prova</label>
                                <select class="form-select" id="filtroTipoProva">
                                    <option value="">Todos</option>
                                    <option value="adaptada">Adaptadas (3 alternativas)</option>
                                    <option value="normal">Normais (5 alternativas)</option>
                                </select>
                            </div>
                            <div class="col-md-3">
                                <label class="fw-semibold mb-2">Turma</label>
                                <select class="form-select" id="filtroTurmaProva">
                                    <option value="">Todas</option>
                                    ${data.filtros.turmas.map(t => `<option value="${t.id}">${t.nome}</option>`).join('')}
                                </select>
                            </div>
                            <div class="col-md-3">
                                <label class="fw-semibold mb-2">Status</label>
                                <select class="form-select" id="filtroStatusProva">
                                    <option value="">Todos</option>
                                    <option value="ativa">Ativas</option>
                                    <option value="encerrada">Encerradas</option>
                                </select>
                            </div>
                            <div class="col-md-3">
                                <div class="d-flex gap-2">
                                    <button class="btn btn-primary flex-grow-1" onclick="setorPedagogico.aplicarFiltrosProvas()">
                                        <i class="fas fa-search me-2"></i> Filtrar
                                    </button>
                                    <button class="btn btn-outline-secondary" onclick="setorPedagogico.limparFiltrosProvas()">
                                        <i class="fas fa-eraser"></i>
                                    </button>
                                </div>
                            </div>
                        </div>
                    </div>

                    <div class="table-container">
                        <div class="table-header d-flex justify-content-between align-items-center">
                            <h5 class="mb-0 fw-bold"><i class="fas fa-file-alt me-2 text-primary"></i> Provas Publicadas</h5>
                            <div>
                                <button class="btn btn-sm btn-outline-primary" onclick="setorPedagogico.carregarProvas()">
                                    <i class="fas fa-sync-alt me-1"></i> Atualizar
                                </button>
                            </div>
                        </div>
                        <div class="table-responsive">
                            <table class="table table-hover">
                                <thead>
                                    <tr><th>Código</th><th>Título</th><th>Tipo</th><th>Turma</th><th>Professor</th><th>Questões</th><th>Data Limite</th><th>Ações</th></tr>
                                </thead>
                                <tbody>
                                    ${data.provas.map(prova => `
                                        <tr>
                                            <td><code class="bg-light px-2 py-1 rounded">${prova.codigo}</code></td>
                                            <td><strong>${prova.titulo}</strong></td>
                                            <td>
                                                <span class="badge ${prova.tipo === 'adaptada' ? 'bg-warning' : 'bg-info'} px-3 py-2">
                                                    ${prova.tipo === 'adaptada' ? '🎯 Adaptada' : '📝 Normal'}
                                                </span>
                                            </td>
                                            <td>${prova.turma?.nome || '-'}</td>
                                            <td>${prova.professor}</td>
                                            <td><span class="fw-bold">${prova.quantidadeQuestoes}</span></td>
                                            <td>${prova.dataLimite ? new Date(prova.dataLimite).toLocaleDateString('pt-BR') : '-'}</td>
                                            <td>
                                                <div class="d-flex gap-2">
                                                    <button class="btn btn-sm btn-outline-info" onclick="setorPedagogico.visualizarProva('${prova.id}')">
                                                        <i class="fas fa-eye"></i>
                                                    </button>
                                                    <button class="btn btn-sm btn-print" onclick="setorPedagogico.imprimirProvaNormal('${prova.id}', '${prova.titulo}')">
                                                        <i class="fas fa-print"></i>
                                                    </button>
                                                </div>
                                            </td>
                                        </tr>
                                    `).join('')}
                                    ${data.provas.length === 0 ? '<tr><td colspan="8" class="text-center text-muted py-5">Nenhuma prova encontrada</td></tr>' : ''}
                                </tbody>
                            </table>
                        </div>
                    </div>
                `;
                window.provasData = data;
            }
        } catch (error) {
            console.error('Erro ao carregar provas:', error);
            content.innerHTML = '<div class="alert alert-danger">Erro ao carregar provas</div>';
        }
    },

    async visualizarProva(provaId) {
        try {
            const data = await this.apiRequest(`/api/setor-pedagogico/provas/${provaId}/visualizar`);
            if (data.success) {
                const p = data.prova;
                let questoesHtml = '';
                p.questoes.forEach((q, index) => {
                    questoesHtml += `
                        <div class="questao-item">
                            <div class="questao-pergunta"><span class="badge bg-primary me-2">${index + 1}</span> ${q.pergunta}</div>
                            <ul class="opcoes-list">${q.opcoes.map(opcao => `<li>${opcao}</li>`).join('')}</ul>
                            <div class="mt-2 text-muted small bg-light p-2 rounded">
                                <i class="fas fa-lightbulb text-warning me-1"></i> ${q.explicacao}
                            </div>
                        </div>
                    `;
                });

                const modalHtml = `
                    <div class="prova-preview">
                        <div class="text-center mb-5">
                            <h1 class="fw-bold" style="background: linear-gradient(135deg, #667eea, #764ba2); -webkit-background-clip: text; -webkit-text-fill-color: transparent;">${p.titulo}</h1>
                            <div class="row mt-4">
                                <div class="col-md-3"><div class="border rounded p-2"><small class="text-muted">Código</small><div><strong>${p.codigo}</strong></div></div></div>
                                <div class="col-md-3"><div class="border rounded p-2"><small class="text-muted">Turma</small><div><strong>${p.turma?.nome || '-'}</strong></div></div></div>
                                <div class="col-md-3"><div class="border rounded p-2"><small class="text-muted">Professor</small><div><strong>${p.professor}</strong></div></div></div>
                                <div class="col-md-3"><div class="border rounded p-2"><small class="text-muted">Duração</small><div><strong>${p.duracaoMinutos} min</strong></div></div></div>
                            </div>
                            <hr class="my-4">
                        </div>
                        <div class="questoes">${questoesHtml}</div>
                        <div class="text-center mt-5"><hr><p class="text-muted small">Documento gerado pelo EducaPleno - Setor Pedagógico</p></div>
                    </div>
                `;

                const modal = new bootstrap.Modal(document.getElementById('provaModal'));
                document.getElementById('provaModalBody').innerHTML = modalHtml;
                document.getElementById('provaModal').querySelector('.modal-title').innerHTML = `<i class="fas fa-file-alt me-2"></i> ${p.titulo}`;
                document.getElementById('printProvaBtn').style.display = 'block';
                document.getElementById('printProvaBtn').onclick = () => this.imprimirProvaNormal(provaId, p.titulo);
                modal.show();
            }
        } catch (error) {
            console.error('Erro ao visualizar prova:', error);
            this.showToast('Erro ao carregar prova para visualização', 'error');
        }
    },

    async imprimirProvaNormal(provaId, titulo) {
        try {
            const data = await this.apiRequest(`/api/setor-pedagogico/provas/${provaId}/visualizar`);
            if (!data.success) throw new Error(data.error || 'Erro ao carregar prova');

            const p = data.prova;

            let questoesHtml = '';
            p.questoes.forEach((q, idx) => {
                questoesHtml += `
                    <div style="margin-bottom: 22px; page-break-inside: avoid;">
                        <div style="font-weight: bold; border-bottom: 1px solid #ccc; padding-bottom: 4px; margin-bottom: 8px;">
                            Questão ${idx + 1}
                        </div>
                        <div style="margin-bottom: 10px; line-height: 1.5;">${q.pergunta}</div>
                        <div style="margin-left: 15px;">
                            ${(q.opcoes || []).map((op, i) => `
                                <div style="display: flex; margin: 6px 0;">
                                    <span style="font-weight: 600; min-width: 24px;">${String.fromCharCode(65 + i)})</span>
                                    <span>${op}</span>
                                </div>
                            `).join('')}
                        </div>
                    </div>
                `;
            });

            const html = `<!DOCTYPE html>
                <html lang="pt-BR">
                <head>
                    <meta charset="UTF-8">
                    <title>${this.escapeHtml(p.titulo)}</title>
                    <style>
                        @page { size: A4; margin: 15mm; }
                        * { box-sizing: border-box; margin: 0; padding: 0; }
                        body { font-family: 'Times New Roman', serif; font-size: 11pt; line-height: 1.4; color: #000; }
                        .header { text-align: center; border-bottom: 2px solid #000; padding-bottom: 10px; margin-bottom: 20px; }
                        .header h1 { font-size: 14pt; text-transform: uppercase; }
                        .header h2 { font-size: 11pt; font-weight: normal; margin-top: 4px; }
                        .info-box { display: flex; justify-content: space-between; flex-wrap: wrap; gap: 10px; padding: 8px; background: #f5f5f5; border: 1px solid #ccc; margin-bottom: 20px; font-size: 10pt; }
                        .aluno-box { display: flex; flex-direction: column; gap: 8px; margin-bottom: 20px; }
                        .aluno-linha { display: flex; align-items: baseline; gap: 8px; }
                        .aluno-linha strong { min-width: 90px; }
                        .aluno-linha .linha { flex: 1; border-bottom: 1px dotted #000; height: 18px; }
                        .btn-print { display: block; margin: 15px auto; padding: 10px 24px; background: #667eea; color: white; border: none; border-radius: 8px; cursor: pointer; font-weight: bold; }
                        @media print { .btn-print { display: none; } }
                    </style>
                </head>
                <body>
                    <button class="btn-print" onclick="window.print()">🖨️ Imprimir</button>

                    <div class="header">
                        <h1>IEMA Pleno: São Luís - Centro</h1>
                        <h2>${this.escapeHtml(p.titulo)}</h2>
                    </div>

                    <div class="info-box">
                        <span><strong>Código:</strong> ${this.escapeHtml(p.codigo || '-')}</span>
                        <span><strong>Turma:</strong> ${this.escapeHtml(p.turma?.nome || '-')}</span>
                        <span><strong>Disciplina:</strong> ${this.escapeHtml(p.turma?.disciplina || '-')}</span>
                        <span><strong>Professor:</strong> ${this.escapeHtml(p.professor || '-')}</span>
                        <span><strong>Duração:</strong> ${p.duracaoMinutos || '-'} min</span>
                    </div>

                    <div class="aluno-box">
                        <div class="aluno-linha">
                            <strong>ESTUDANTE:</strong>
                            <span class="linha"></span>
                        </div>
                        <div class="aluno-linha">
                            <strong>TURMA:</strong>
                            <span class="linha"></span>
                            <strong style="margin-left: 20px;">DATA:</strong>
                            <span class="linha"></span>
                        </div>
                    </div>

                    ${questoesHtml}

                    <div style="margin-top: 40px; text-align: center; font-size: 9pt; color: #666; border-top: 1px solid #ccc; padding-top: 8px;">
                        Documento gerado pelo EducaPleno — Setor Pedagógico
                    </div>
                </body>
                </html>`;

            const printWindow = window.open('', '_blank');
            printWindow.document.write(html);
            printWindow.document.close();
            printWindow.onload = () => {
                printWindow.print();
                printWindow.onafterprint = () => printWindow.close();
            };

            this.showToast('✅ Impressão preparada!', 'success');
        } catch (error) {
            console.error('❌ Erro na impressão:', error);
            this.showToast('Erro ao preparar impressão: ' + error.message, 'error');
        }
    },

    aplicarFiltrosProvas() { this.loadProvas(); },

    limparFiltrosProvas() {
        if (document.getElementById('filtroTipoProva')) document.getElementById('filtroTipoProva').value = '';
        if (document.getElementById('filtroTurmaProva')) document.getElementById('filtroTurmaProva').value = '';
        if (document.getElementById('filtroStatusProva')) document.getElementById('filtroStatusProva').value = '';
        this.loadProvas();
    },

    carregarProvas() { this.loadProvas(); },

});
