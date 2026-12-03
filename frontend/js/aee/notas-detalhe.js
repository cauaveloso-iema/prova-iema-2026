// frontend/js/aee/notas-detalhe.js (extraído de aee-module.js)
// Requer js/aee-module.js carregado antes.

Object.assign(window.AeeModule, {

    // ============================================================================
    // 🔥 VER RESPOSTAS DO ALUNO EM UMA PROVA
    // ============================================================================
    async verRespostasAluno(provaId, alunoId) {
        console.log('📝 AEE - Ver respostas:', { provaId, alunoId });

        try {
            const token = this.getToken();

            // Fecha modal anterior
            const antigo = document.getElementById('aeeModalRespostas');
            if (antigo) antigo.remove();

            this.mostrarToast('📄 Carregando respostas...', 'info');

            const response = await fetch(`/api/aee/respostas/${provaId}/${alunoId}`, {
                headers: { 'Authorization': `Bearer ${token}` }
            });

            if (!response.ok) throw new Error('Erro ao carregar respostas');

            const data = await response.json();
            if (!data.success) throw new Error(data.error || 'Erro ao carregar respostas');

            const { aluno, prova, resultado, questoes } = data;

            // Monta as questões
            let questoesHTML = '';
            questoes.forEach((q) => {
                const correta = q.correta;
                const classe = correta ? 'resposta-correta' : 'resposta-errada';
                const icone = correta ? 'fa-check-circle' : 'fa-times-circle';

                questoesHTML += `
                    <div class="resposta-questao ${classe}">
                        <div class="resposta-questao-header">
                            <div class="resposta-questao-numero">
                                <span class="resposta-questao-badge">Q${q.numero}</span>
                                <span class="resposta-questao-status">
                                    <i class="fas ${icone}"></i>
                                    ${correta ? 'Correta' : 'Incorreta'}
                                </span>
                            </div>
                        </div>

                        <div class="resposta-questao-pergunta">${this.escapeHtml(q.pergunta)}</div>

                        <div class="resposta-questao-opcoes">
                            ${q.opcoes.map(op => {
                                let classe = '';
                                let icone = '';

                                if (op.marcadaPeloAluno && op.correta) {
                                    classe = 'opcao-correta';
                                    icone = '<i class="fas fa-check-circle"></i> Marcada (Correta)';
                                } else if (op.marcadaPeloAluno && !op.correta) {
                                    classe = 'opcao-errada';
                                    icone = '<i class="fas fa-times-circle"></i> Marcada (Errada)';
                                } else if (op.correta) {
                                    classe = 'opcao-gabarito';
                                    icone = '<i class="fas fa-key"></i> Gabarito';
                                } else {
                                    classe = 'opcao-neutral';
                                }

                                return `
                                    <div class="resposta-opcao ${classe}">
                                        <span class="resposta-opcao-letra">${op.letra})</span>
                                        <span class="resposta-opcao-texto">${this.escapeHtml(op.texto)}</span>
                                        ${icone ? `<span class="resposta-opcao-tag">${icone}</span>` : ''}
                                    </div>
                                `;
                            }).join('')}
                        </div>

                        ${q.explicacao ? `
                            <div class="resposta-questao-explicacao">
                                <i class="fas fa-lightbulb"></i>
                                <strong>Explicação:</strong> ${this.escapeHtml(q.explicacao)}
                            </div>
                        ` : ''}
                    </div>
                `;
            });

            const notaExibida = resultado.notaLiberada && resultado.nota !== null
                ? resultado.nota.toFixed(1)
                : '—';

            const modalHtml = `
                <div class="aee-modal-backdrop" id="aeeModalRespostas" style="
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
                                    <i class="fas fa-clipboard-check"></i>
                                </div>
                                <div>
                                    <h3 style="margin: 0; font-size: 1.2rem; font-weight: 700;">
                                        Respostas do Aluno
                                    </h3>
                                    <p style="margin: 4px 0 0; opacity: 0.9; font-size: 0.85rem;">
                                        <i class="fas fa-user"></i> ${this.escapeHtml(aluno.nome)}
                                    </p>
                                </div>
                            </div>
                            <button onclick="document.getElementById('aeeModalRespostas').remove()" style="
                                background: rgba(255,255,255,0.2); border: none; color: white;
                                width: 36px; height: 36px; border-radius: 50%; cursor: pointer;
                                font-size: 20px; display: flex; align-items: center; justify-content: center;
                            ">
                                <i class="fas fa-times"></i>
                            </button>
                        </div>

                        <div class="aee-modal-body" style="padding: 20px 25px; overflow-y: auto; flex: 1;">
                            <!-- Info da prova -->
                            <div style="
                                background: #f8fafc; border-radius: 12px; padding: 15px;
                                margin-bottom: 20px; border: 1px solid #e2e8f0;
                            ">
                                <div style="display: grid; grid-template-columns: repeat(2, 1fr); gap: 12px; font-size: 0.9rem;">
                                    <div>
                                        <span style="color: #64748b; font-size: 0.75rem; display: block; text-transform: uppercase; font-weight: 600;">Prova</span>
                                        <span style="color: #1e293b; font-weight: 600;">${this.escapeHtml(prova.titulo)}</span>
                                    </div>
                                    <div>
                                        <span style="color: #64748b; font-size: 0.75rem; display: block; text-transform: uppercase; font-weight: 600;">Código</span>
                                        <span style="color: #1e293b; font-weight: 600;">${this.escapeHtml(prova.codigo || '-')}</span>
                                    </div>
                                    <div>
                                        <span style="color: #64748b; font-size: 0.75rem; display: block; text-transform: uppercase; font-weight: 600;">Turma</span>
                                        <span style="color: #1e293b; font-weight: 600;">${this.escapeHtml(aluno.turma || '-')}</span>
                                    </div>
                                    <div>
                                        <span style="color: #64748b; font-size: 0.75rem; display: block; text-transform: uppercase; font-weight: 600;">Realizada em</span>
                                        <span style="color: #1e293b; font-weight: 600;">${this.formatarData(resultado.data)}</span>
                                    </div>
                                </div>
                            </div>

                            <!-- Stats -->
                            <div style="
                                display: grid; grid-template-columns: repeat(4, 1fr); gap: 12px;
                                margin-bottom: 20px;
                            ">
                                <div style="
                                    background: ${resultado.notaLiberada ? (resultado.nota >= 7 ? '#d1fae5' : '#fee2e2') : '#f3f4f6'};
                                    border-radius: 12px; padding: 15px; text-align: center;
                                ">
                                    <div style="font-size: 26px; font-weight: 700; color: ${resultado.notaLiberada ? (resultado.nota >= 7 ? '#065f46' : '#991b1b') : '#6b7280'};">
                                        ${notaExibida}
                                    </div>
                                    <div style="font-size: 11px; color: ${resultado.notaLiberada ? (resultado.nota >= 7 ? '#065f46' : '#991b1b') : '#6b7280'}; text-transform: uppercase; font-weight: 600; margin-top: 4px;">
                                        Nota
                                    </div>
                                </div>

                                <div style="background: #dbeafe; border-radius: 12px; padding: 15px; text-align: center;">
                                    <div style="font-size: 26px; font-weight: 700; color: #1e40af;">
                                        ${resultado.acertos}/${resultado.total}
                                    </div>
                                    <div style="font-size: 11px; color: #1e40af; text-transform: uppercase; font-weight: 600; margin-top: 4px;">
                                        Acertos
                                    </div>
                                </div>

                                <div style="background: #fef3c7; border-radius: 12px; padding: 15px; text-align: center;">
                                    <div style="font-size: 26px; font-weight: 700; color: #92400e;">
                                        ${resultado.porcentagem}%
                                    </div>
                                    <div style="font-size: 11px; color: #92400e; text-transform: uppercase; font-weight: 600; margin-top: 4px;">
                                        Aproveitamento
                                    </div>
                                </div>

                                <div style="background: #e0e7ff; border-radius: 12px; padding: 15px; text-align: center;">
                                    <div style="font-size: 26px; font-weight: 700; color: #4338ca;">
                                        ${resultado.tempoGasto ? Math.round(resultado.tempoGasto / 60) + 'm' : '—'}
                                    </div>
                                    <div style="font-size: 11px; color: #4338ca; text-transform: uppercase; font-weight: 600; margin-top: 4px;">
                                        Tempo
                                    </div>
                                </div>
                            </div>

                            <!-- Legenda -->
                            <div style="
                                display: flex; gap: 20px; flex-wrap: wrap; justify-content: center;
                                padding: 12px; background: #f8fafc; border-radius: 10px;
                                margin-bottom: 20px; font-size: 0.8rem;
                            ">
                                <div style="display: flex; align-items: center; gap: 6px;">
                                    <div style="width: 14px; height: 14px; border-radius: 4px; background: #10b981;"></div>
                                    <span style="color: #065f46; font-weight: 600;">Marcada Correta</span>
                                </div>
                                <div style="display: flex; align-items: center; gap: 6px;">
                                    <div style="width: 14px; height: 14px; border-radius: 4px; background: #ef4444;"></div>
                                    <span style="color: #991b1b; font-weight: 600;">Marcada Errada</span>
                                </div>
                                <div style="display: flex; align-items: center; gap: 6px;">
                                    <div style="width: 14px; height: 14px; border-radius: 4px; background: #fbbf24;"></div>
                                    <span style="color: #92400e; font-weight: 600;">Gabarito</span>
                                </div>
                            </div>

                            <!-- Questões -->
                            <h4 style="margin: 0 0 15px; color: #1e293b; display: flex; align-items: center; gap: 8px;">
                                <i class="fas fa-list-ol" style="color: #6366f1;"></i>
                                Questões (${questoes.length})
                            </h4>

                            <div>${questoesHTML}</div>
                        </div>

                        <div class="aee-modal-footer" style="
                            padding: 15px 25px; border-top: 1px solid #e2e8f0;
                            display: flex; justify-content: flex-end; gap: 10px;
                            background: #f8fafc;
                        ">
                            <button onclick="document.getElementById('aeeModalRespostas').remove()" style="
                                padding: 10px 20px; background: #6b7280; color: white;
                                border: none; border-radius: 10px; font-weight: 600;
                                cursor: pointer; font-size: 0.9rem;
                            ">
                                <i class="fas fa-times"></i> Fechar
                            </button>
                        </div>
                    </div>
                </div>
            `;

            document.body.insertAdjacentHTML('beforeend', modalHtml);

            setTimeout(() => {
                const backdrop = document.getElementById('aeeModalRespostas');
                if (backdrop) {
                    backdrop.addEventListener('click', (e) => {
                        if (e.target === backdrop) backdrop.remove();
                    });
                }
            }, 50);

        } catch (error) {
            console.error('❌ Erro ao ver respostas:', error);
            this.mostrarToast('❌ ' + error.message, 'error');
        }
    },

    async verDetalhesNota(id) {
        try {
            const response = await fetch(`/api/aee/notas/${id}`, {
                headers: { 'Authorization': `Bearer ${this.getToken()}` }
            });
            const data = await response.json();

            if (!data.success) throw new Error(data.error);

            const n = data.nota;

            const antigo = this.safeGet('aeeModalNota');
            if (antigo) antigo.remove();

            const modalHtml = `
                <div class="aee-modal-backdrop" id="aeeModalNota">
                    <div class="aee-modal">
                        <div class="aee-modal-header" style="background: linear-gradient(135deg, #6366f1, #8b5cf6);">
                            <div class="aee-modal-header-content">
                                <div class="aee-modal-avatar">
                                    <i class="fas fa-clipboard-list"></i>
                                </div>
                                <div>
                                    <h3>Detalhes da Nota</h3>
                                    <p>${this.escapeHtml(n.provaTitulo)}</p>
                                </div>
                            </div>
                            <button class="aee-modal-close" onclick="AeeModule.fecharModalNota()">
                                <i class="fas fa-times"></i>
                            </button>
                        </div>

                        <div class="aee-modal-body">
                            <div class="aee-modal-section">
                                <h4><i class="fas fa-user"></i> Aluno</h4>
                                <div class="aee-info-grid">
                                    <div class="aee-info-item aee-info-full">
                                        <span class="aee-info-label">Nome</span>
                                        <span class="aee-info-value"><strong>${this.escapeHtml(n.alunoNome)}</strong></span>
                                    </div>
                                    <div class="aee-info-item">
                                        <span class="aee-info-label">Matrícula</span>
                                        <span class="aee-info-value">${this.escapeHtml(n.alunoMatricula || '-')}</span>
                                    </div>
                                    <div class="aee-info-item">
                                        <span class="aee-info-label">Turma</span>
                                        <span class="aee-info-value">${this.escapeHtml(n.alunoTurma || '-')}</span>
                                    </div>
                                </div>
                            </div>

                            <div class="aee-modal-section">
                                <h4><i class="fas fa-file-alt"></i> Prova</h4>
                                <div class="aee-info-grid">
                                    <div class="aee-info-item aee-info-full">
                                        <span class="aee-info-label">Título</span>
                                        <span class="aee-info-value"><strong>${this.escapeHtml(n.provaTitulo)}</strong></span>
                                    </div>
                                    <div class="aee-info-item">
                                        <span class="aee-info-label">Tipo</span>
                                        <span class="aee-info-value">
                                            <span class="aee-badge-tipo ${n.adaptada ? 'adaptada' : 'normal'}">
                                                ${n.adaptada ? '🎯 Adaptada' : '📝 Normal'}
                                            </span>
                                        </span>
                                    </div>
                                    <div class="aee-info-item">
                                        <span class="aee-info-label">Data</span>
                                        <span class="aee-info-value">${this.formatarData(n.data)}</span>
                                    </div>
                                </div>
                            </div>

                            <div class="aee-modal-section">
                                <h4><i class="fas fa-chart-bar"></i> Resultado</h4>
                                <div class="aee-modal-stats">
                                    <div class="aee-modal-stat">
                                        <div class="aee-modal-stat-value ${n.notaLiberada ? (n.nota >= 7 ? 'nota-alta' : 'nota-baixa') : ''}">
                                            ${n.notaLiberada && n.nota !== null ? n.nota.toFixed(1) : '—'}
                                        </div>
                                        <div class="aee-modal-stat-label">Nota</div>
                                    </div>
                                    <div class="aee-modal-stat">
                                        <div class="aee-modal-stat-value">${n.acertos || 0}/${n.total || 0}</div>
                                        <div class="aee-modal-stat-label">Acertos</div>
                                    </div>
                                    <div class="aee-modal-stat">
                                        <div class="aee-modal-stat-value">${n.tempoGasto ? Math.round(n.tempoGasto / 60) + ' min' : '—'}</div>
                                        <div class="aee-modal-stat-label">Tempo</div>
                                    </div>
                                    <div class="aee-modal-stat">
                                        <div class="aee-modal-stat-value">
                                            <span class="aee-status-badge aee-status-${n.status}">
                                                ${n.status === 'aprovado' ? '✓' : n.status === 'reprovado' ? '✗' : '⏳'}
                                            </span>
                                        </div>
                                        <div class="aee-modal-stat-label">${n.status}</div>
                                    </div>
                                </div>
                            </div>

                            ${n.observacoes ? `
                                <div class="aee-modal-section">
                                    <h4><i class="fas fa-comment"></i> Observações</h4>
                                    <p style="background: #f8fafc; padding: 12px; border-radius: 8px; margin: 0;">
                                        ${this.escapeHtml(n.observacoes)}
                                    </p>
                                </div>
                            ` : ''}
                        </div>

                        <div class="aee-modal-footer">
                            <button class="aee-btn aee-btn-outline" onclick="AeeModule.fecharModalNota()">
                                <i class="fas fa-times"></i> Fechar
                            </button>
                        </div>
                    </div>
                </div>
            `;

            document.body.insertAdjacentHTML('beforeend', modalHtml);

            setTimeout(() => {
                const backdrop = this.safeGet('aeeModalNota');
                if (backdrop) {
                    backdrop.addEventListener('click', (e) => {
                        if (e.target === backdrop) this.fecharModalNota();
                    });
                }
            }, 50);

        } catch (error) {
            console.error('❌ Erro ao carregar detalhes da nota:', error);
            this.mostrarToast('Erro: ' + error.message, 'error');
        }
    },

    fecharModalNota() {
        const modal = this.safeGet('aeeModalNota');
        if (modal) modal.remove();
    },

});
