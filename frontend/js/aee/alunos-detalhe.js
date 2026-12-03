// frontend/js/aee/alunos-detalhe.js (extraído de aee-module.js)
// Requer js/aee-module.js carregado antes.

Object.assign(window.AeeModule, {

    async verDetalhesAluno(id) {
        try {
            const response = await fetch(`/api/aee/alunos/${id}`, {
                headers: { 'Authorization': `Bearer ${this.getToken()}` }
            });
            const data = await response.json();

            if (!data.success) throw new Error(data.error);

            const a = data.aluno;
            
            // 🔥 Limpa a palavra "outra" do texto principal
            let condTexto = a.acessibilidade?.condicao?.label || 'Não especificada';
            if (condTexto.toLowerCase().startsWith('outra - ')) {
                condTexto = condTexto.substring(8).trim();
            } else if (condTexto.toLowerCase() === 'outra') {
                condTexto = a.acessibilidade?.condicao?.detalhes || 'Outra Condição';
            }

            const antigo = this.safeGet('aeeModalDetalhes');
            if (antigo) antigo.remove();

            const modalHtml = `
                <div class="aee-modal-backdrop" id="aeeModalDetalhes" style="
                    position: fixed; top: 0; left: 0; width: 100%; height: 100%;
                    background: rgba(15, 23, 42, 0.7); backdrop-filter: blur(4px); z-index: 10000;
                    display: flex; align-items: center; justify-content: center;
                    padding: 20px; box-sizing: border-box;
                ">
                    <div class="aee-modal" style="
                        background: #fff; border-radius: 20px; max-width: 750px; width: 100%;
                        max-height: 90vh; display: flex; flex-direction: column;
                        box-shadow: 0 25px 50px -12px rgba(0, 0, 0, 0.25); overflow: hidden;
                        animation: aeeSlideIn 0.3s ease;
                    ">
                        <!-- CABEÇALHO DO MODAL -->
                        <div style="
                            background: linear-gradient(135deg, #6366f1, #8b5cf6); 
                            padding: 25px 30px; color: white; display: flex; justify-content: space-between; align-items: flex-start;
                        ">
                            <div style="display: flex; align-items: center; gap: 20px;">
                                <div style="
                                    width: 65px; height: 65px; background: rgba(255,255,255,0.2); 
                                    border-radius: 16px; display: flex; align-items: center; justify-content: center; font-size: 28px;
                                    box-shadow: inset 0 2px 4px rgba(0,0,0,0.1);
                                ">
                                    <i class="fas fa-user-graduate"></i>
                                </div>
                                <div>
                                    <h3 style="margin: 0; font-size: 1.4rem; font-weight: 700; letter-spacing: 0.5px;">
                                        ${this.escapeHtml(a.nome)}
                                    </h3>
                                    <p style="margin: 6px 0 0; opacity: 0.9; font-size: 0.9rem; display: flex; align-items: center; gap: 8px;">
                                        <span style="background: rgba(255,255,255,0.2); padding: 2px 8px; border-radius: 4px;">
                                            <i class="fas fa-graduation-cap"></i> Turma: ${this.escapeHtml(a.turma || 'Não informada')}
                                        </span>
                                        <span style="background: rgba(255,255,255,0.2); padding: 2px 8px; border-radius: 4px;">
                                            <i class="fas fa-heart"></i> ${this.escapeHtml(condTexto)}
                                        </span>
                                    </p>
                                </div>
                            </div>
                            <button onclick="AeeModule.fecharModal()" style="
                                background: rgba(255,255,255,0.15); border: none; color: white;
                                width: 36px; height: 36px; border-radius: 50%; cursor: pointer;
                                font-size: 18px; transition: 0.2s; display: flex; align-items: center; justify-content: center;
                            " onmouseover="this.style.background='rgba(255,255,255,0.3)'" onmouseout="this.style.background='rgba(255,255,255,0.15)'">
                                <i class="fas fa-times"></i>
                            </button>
                        </div>

                        <!-- CORPO DO MODAL -->
                        <div style="padding: 25px 30px; overflow-y: auto; flex: 1; display: flex; flex-direction: column; gap: 25px;">
                            
                            <!-- DADOS PESSOAIS -->
                            <div>
                                <h4 style="margin: 0 0 12px; font-size: 0.9rem; color: #64748b; text-transform: uppercase; letter-spacing: 1px; display: flex; align-items: center; gap: 8px;">
                                    <i class="fas fa-id-card" style="color: #6366f1;"></i> Dados Pessoais
                                </h4>
                                <div style="display: grid; grid-template-columns: repeat(3, 1fr); gap: 15px; background: #f8fafc; padding: 15px 20px; border-radius: 12px; border: 1px solid #e2e8f0;">
                                    <div>
                                        <span style="display: block; font-size: 11px; font-weight: 700; color: #94a3b8; text-transform: uppercase;">Matrícula</span>
                                        <span style="font-size: 14px; font-weight: 600; color: #1e293b;">${this.escapeHtml(a.matricula || 'Não informada')}</span>
                                    </div>
                                    <div>
                                        <span style="display: block; font-size: 11px; font-weight: 700; color: #94a3b8; text-transform: uppercase;">Email</span>
                                        <span style="font-size: 14px; font-weight: 500; color: #1e293b;">${this.escapeHtml(a.email || '-')}</span>
                                    </div>
                                    <div>
                                        <span style="display: block; font-size: 11px; font-weight: 700; color: #94a3b8; text-transform: uppercase;">Curso</span>
                                        <span style="font-size: 14px; font-weight: 500; color: #1e293b;">${this.escapeHtml(a.curso || '-')}</span>
                                    </div>
                                </div>
                            </div>

                            <!-- ESTATÍSTICAS -->
                            <div>
                                <h4 style="margin: 0 0 12px; font-size: 0.9rem; color: #64748b; text-transform: uppercase; letter-spacing: 1px; display: flex; align-items: center; gap: 8px;">
                                    <i class="fas fa-chart-line" style="color: #10b981;"></i> Desempenho Acadêmico
                                </h4>
                                ${a.estatisticas ? `
                                    <div style="display: grid; grid-template-columns: repeat(4, 1fr); gap: 12px;">
                                        <div style="background: white; border: 1px solid #e2e8f0; border-radius: 12px; padding: 15px; text-align: center; box-shadow: 0 2px 4px rgba(0,0,0,0.02);">
                                            <div style="font-size: 24px; font-weight: 800; color: #6366f1;">${a.estatisticas.totalProvas}</div>
                                            <div style="font-size: 11px; font-weight: 600; color: #64748b; text-transform: uppercase; margin-top: 4px;">Provas</div>
                                        </div>
                                        <div style="background: white; border: 1px solid #e2e8f0; border-radius: 12px; padding: 15px; text-align: center; box-shadow: 0 2px 4px rgba(0,0,0,0.02);">
                                            <div style="font-size: 24px; font-weight: 800; color: #10b981;">${a.estatisticas.media}</div>
                                            <div style="font-size: 11px; font-weight: 600; color: #64748b; text-transform: uppercase; margin-top: 4px;">Média</div>
                                        </div>
                                        <div style="background: white; border: 1px solid #e2e8f0; border-radius: 12px; padding: 15px; text-align: center; box-shadow: 0 2px 4px rgba(0,0,0,0.02);">
                                            <div style="font-size: 24px; font-weight: 800; color: #f59e0b;">${a.estatisticas.aprovacoes}</div>
                                            <div style="font-size: 11px; font-weight: 600; color: #64748b; text-transform: uppercase; margin-top: 4px;">Aprovações</div>
                                        </div>
                                        <div style="background: white; border: 1px solid #e2e8f0; border-radius: 12px; padding: 15px; text-align: center; box-shadow: 0 2px 4px rgba(0,0,0,0.02);">
                                            <div style="font-size: 24px; font-weight: 800; color: #ef4444;">${a.estatisticas.reprovacoes}</div>
                                            <div style="font-size: 11px; font-weight: 600; color: #64748b; text-transform: uppercase; margin-top: 4px;">Reprovações</div>
                                        </div>
                                    </div>
                                ` : '<p style="color: #94a3b8; font-size: 14px;">Sem dados estatísticos.</p>'}
                            </div>

                            <!-- ÚLTIMAS PROVAS -->
                            <div>
                                <h4 style="margin: 0 0 12px; font-size: 0.9rem; color: #64748b; text-transform: uppercase; letter-spacing: 1px; display: flex; align-items: center; gap: 8px;">
                                    <i class="fas fa-file-alt" style="color: #f59e0b;"></i> Últimas Provas
                                </h4>
                                ${a.provasRealizadas && a.provasRealizadas.length > 0 ? `
                                    <div style="display: flex; flex-direction: column; gap: 8px;">
                                        ${a.provasRealizadas.map(p => `
                                            <div style="display: flex; justify-content: space-between; align-items: center; background: #f8fafc; border: 1px solid #e2e8f0; padding: 12px 15px; border-radius: 10px;">
                                                <div>
                                                    <strong style="display: block; font-size: 14px; color: #1e293b;">${this.escapeHtml(p.provaTitulo || 'Sem título')}</strong>
                                                    <span style="font-size: 12px; color: #64748b;">
                                                        <i class="fas fa-calendar-alt"></i> ${this.formatarData(p.data)} 
                                                        • ${p.adaptada ? '🎯 Adaptada' : '📝 Normal'}
                                                    </span>
                                                </div>
                                                <div style="font-size: 16px; font-weight: 700; color: ${p.notaLiberada ? (p.nota >= 7 ? '#10b981' : '#ef4444') : '#94a3b8'};">
                                                    ${p.notaLiberada && p.nota !== null ? p.nota.toFixed(1) : '—'}
                                                </div>
                                            </div>
                                        `).join('')}
                                    </div>
                                ` : `
                                    <div style="text-align: center; padding: 20px; background: #f8fafc; border-radius: 12px; border: 1px dashed #cbd5e1;">
                                        <i class="fas fa-info-circle" style="color: #94a3b8; font-size: 20px; margin-bottom: 8px;"></i>
                                        <p style="margin: 0; font-size: 13px; color: #64748b;">Nenhuma prova realizada até o momento.</p>
                                    </div>
                                `}
                            </div>
                        </div>

                        <!-- RODAPÉ DO MODAL -->
                        <div style="padding: 15px 30px; border-top: 1px solid #e2e8f0; background: #f8fafc; display: flex; justify-content: flex-end; gap: 10px;">
                            <button onclick="AeeModule.fecharModal()" style="padding: 10px 20px; background: white; color: #475569; border: 1px solid #cbd5e1; border-radius: 8px; font-weight: 600; cursor: pointer; transition: 0.2s;">
                                Fechar
                            </button>
                            <button onclick="AeeModule.verHistoricoCompletoAluno('${a.id}')" style="padding: 10px 20px; background: #6366f1; color: white; border: none; border-radius: 8px; font-weight: 600; cursor: pointer; transition: 0.2s; display: flex; align-items: center; gap: 8px;">
                                <i class="fas fa-history"></i> Histórico Completo
                            </button>
                        </div>
                    </div>
                </div>
            `;

            document.body.insertAdjacentHTML('beforeend', modalHtml);

            setTimeout(() => {
                const backdrop = this.safeGet('aeeModalDetalhes');
                if (backdrop) {
                    backdrop.addEventListener('click', (e) => {
                        if (e.target === backdrop) this.fecharModal();
                    });
                }
            }, 50);

        } catch (error) {
            console.error('❌ Erro ao carregar detalhes:', error);
            this.mostrarToast('Erro: ' + error.message, 'error');
        }
    },

    verHistoricoCompletoAluno(alunoId) {
        this.fecharModal();
        this.trocarTab('notas');
        setTimeout(() => {
            const buscaEl = this.safeGet('aeeNotasBusca');
            if (buscaEl) {
                // Buscar pelo ID - ajustar rota se necessário
                this.filtrosNotas.busca = '';
                this.carregarNotas();
            }
        }, 300);
    },

    fecharModal() {
        const modal = this.safeGet('aeeModalDetalhes');
        if (modal) modal.remove();
    },

});
