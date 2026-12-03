// frontend/js/aee/alunos-edicao.js (extraído de aee-module.js)
// Requer js/aee-module.js carregado antes.

Object.assign(window.AeeModule, {

    async editarAlunoAEE(alunoId) {
        try {
            const token = this.getToken();
            const antigo = document.getElementById('aeeModalEditarAluno');
            if (antigo) antigo.remove();

            this.mostrarToast('📄 Carregando dados...', 'info');

            const response = await fetch(`/api/aee/alunos/${alunoId}`, {
                headers: { 'Authorization': `Bearer ${token}` }
            });

            const data = await response.json();
            if (!data.success) throw new Error(data.error);

            const aluno = data.aluno;
            
            // 🔥 LÓGICA DE EXIBIÇÃO NO FORMULÁRIO
            let textoCondicao = aluno.acessibilidade?.condicao?.label || '';
            if (textoCondicao.toLowerCase().startsWith('outra - ')) {
                textoCondicao = textoCondicao.substring(8).trim();
            } else if (textoCondicao.toLowerCase() === 'outra') {
                textoCondicao = aluno.acessibilidade?.condicao?.detalhes || '';
            }

            const modalHtml = `
                <div class="aee-modal-backdrop" id="aeeModalEditarAluno" style="
                    position: fixed; top: 0; left: 0; width: 100%; height: 100%;
                    background: rgba(0,0,0,0.6); z-index: 10000;
                    display: flex; align-items: center; justify-content: center;
                    padding: 20px; box-sizing: border-box;
                ">
                    <div class="aee-modal" style="
                        background: white; border-radius: 20px; max-width: 650px; width: 100%;
                        max-height: 90vh; display: flex; flex-direction: column;
                        box-shadow: 0 20px 60px rgba(0,0,0,0.3); overflow: hidden;
                    ">
                        <div class="aee-modal-header" style="background: linear-gradient(135deg, #f59e0b, #d97706); color: white; padding: 20px 25px; display: flex; justify-content: space-between; align-items: center;">
                            <div style="display: flex; align-items: center; gap: 15px;">
                                <div style="width: 48px; height: 48px; background: rgba(255,255,255,0.2); border-radius: 12px; display: flex; align-items: center; justify-content: center; font-size: 22px;">
                                    <i class="fas fa-user-edit"></i>
                                </div>
                                <div>
                                    <h3 style="margin: 0; font-size: 1.2rem; font-weight: 700;">Editar Aluno AEE</h3>
                                    <p style="margin: 4px 0 0; opacity: 0.9; font-size: 0.85rem;">
                                        <i class="fas fa-user"></i> ${this.escapeHtml(aluno.nome)}
                                    </p>
                                </div>
                            </div>
                            <button onclick="document.getElementById('aeeModalEditarAluno').remove()" style="background: rgba(255,255,255,0.2); border: none; color: white; width: 36px; height: 36px; border-radius: 50%; cursor: pointer; font-size: 20px;">
                                <i class="fas fa-times"></i>
                            </button>
                        </div>

                        <div class="aee-modal-body" style="padding: 20px 25px; overflow-y: auto; flex: 1;">
                            
                            <div style="margin-bottom: 20px;">
                                <h4 style="margin: 0 0 12px; font-size: 0.95rem; color: #374151;"><i class="fas fa-user" style="color: #f59e0b;"></i> Dados Pessoais</h4>
                                <div style="display: grid; gap: 12px;">
                                    <div>
                                        <label style="font-size: 12px; font-weight: 600; color: #64748b; text-transform: uppercase;">Nome Completo *</label>
                                        <input type="text" id="aeeEditNome" value="${this.escapeHtml(aluno.nome || '')}" style="width: 100%; padding: 10px; border: 2px solid #e2e8f0; border-radius: 8px;">
                                    </div>
                                    <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 12px;">
                                        <div>
                                            <label style="font-size: 12px; font-weight: 600; color: #64748b; text-transform: uppercase;">Email</label>
                                            <input type="email" id="aeeEditEmail" value="${this.escapeHtml(aluno.email || '')}" style="width: 100%; padding: 10px; border: 2px solid #e2e8f0; border-radius: 8px;">
                                        </div>
                                        <div>
                                            <label style="font-size: 12px; font-weight: 600; color: #64748b; text-transform: uppercase;">Matrícula</label>
                                            <input type="text" id="aeeEditMatricula" value="${this.escapeHtml(aluno.matricula || '')}" style="width: 100%; padding: 10px; border: 2px solid #e2e8f0; border-radius: 8px;">
                                        </div>
                                    </div>
                                    <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 12px;">
                                        <div>
                                            <label style="font-size: 12px; font-weight: 600; color: #64748b; text-transform: uppercase;">Turma</label>
                                            <input type="text" id="aeeEditTurma" value="${this.escapeHtml(aluno.turma || '')}" style="width: 100%; padding: 10px; border: 2px solid #e2e8f0; border-radius: 8px;">
                                        </div>
                                        <div>
                                            <label style="font-size: 12px; font-weight: 600; color: #64748b; text-transform: uppercase;">Curso</label>
                                            <input type="text" id="aeeEditCurso" value="${this.escapeHtml(aluno.curso || '')}" style="width: 100%; padding: 10px; border: 2px solid #e2e8f0; border-radius: 8px;">
                                        </div>
                                    </div>
                                </div>
                            </div>

                            <div style="margin-bottom: 20px; padding: 15px; background: #fef3c7; border-radius: 12px; border: 1px solid #fde68a;">
                                <h4 style="margin: 0 0 12px; font-size: 0.95rem; color: #92400e;"><i class="fas fa-universal-access"></i> Acessibilidade</h4>
                                <div>
                                    <label style="display: block; font-size: 12px; font-weight: 600; color: #92400e; margin-bottom: 4px; text-transform: uppercase;">
                                        Condição / Descrição *
                                    </label>
                                    <textarea id="aeeEditCondicao" rows="4"
                                        placeholder="Digite a condição exata do aluno..."
                                        style="width: 100%; padding: 10px; border: 2px solid #fde68a; border-radius: 8px; font-size: 14px; font-family: inherit;"
                                    >${this.escapeHtml(textoCondicao)}</textarea>
                                </div>
                            </div>
                        </div>

                        <div class="aee-modal-footer" style="padding: 15px 25px; border-top: 1px solid #e2e8f0; display: flex; justify-content: flex-end; gap: 10px; background: #f8fafc;">
                            <button onclick="document.getElementById('aeeModalEditarAluno').remove()" style="padding: 10px 20px; background: #6b7280; color: white; border: none; border-radius: 10px; font-weight: 600; cursor: pointer;">
                                Cancelar
                            </button>
                            <button id="aeeBtnSalvarEdicao" onclick="AeeModule.salvarEdicaoAlunoAEE('${alunoId}')" style="padding: 10px 20px; background: linear-gradient(135deg, #10b981, #059669); color: white; border: none; border-radius: 10px; font-weight: 600; cursor: pointer;">
                                <i class="fas fa-save"></i> Salvar Alterações
                            </button>
                        </div>
                    </div>
                </div>
            `;

            document.body.insertAdjacentHTML('beforeend', modalHtml);

            setTimeout(() => {
                const backdrop = document.getElementById('aeeModalEditarAluno');
                if (backdrop) {
                    backdrop.addEventListener('click', (e) => {
                        if (e.target === backdrop) backdrop.remove();
                    });
                }
            }, 50);

        } catch (error) {
            console.error('❌ Erro ao abrir edição:', error);
            this.mostrarToast('❌ ' + error.message, 'error');
        }
    },

    async salvarEdicaoAlunoAEE(alunoId) {
        console.log('💾 AEE - Salvando edição:', alunoId);

        const btn = document.getElementById('aeeBtnSalvarEdicao');
        if (btn) {
            btn.disabled = true;
            btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Salvando...';
        }

        try {
            const token = this.getToken();

            const payload = {
                nome: document.getElementById('aeeEditNome')?.value?.trim(),
                email: document.getElementById('aeeEditEmail')?.value?.trim(),
                matricula: document.getElementById('aeeEditMatricula')?.value?.trim(),
                turma: document.getElementById('aeeEditTurma')?.value?.trim(),
                curso: document.getElementById('aeeEditCurso')?.value?.trim(),
                condicao: document.getElementById('aeeEditCondicao')?.value?.trim(), // Agora pega o texto
                detalhes: document.getElementById('aeeEditDetalhes')?.value?.trim() || ''
            };

            if (!payload.nome) {
                this.mostrarToast('⚠️ Nome é obrigatório', 'warning');
                if (btn) {
                    btn.disabled = false;
                    btn.innerHTML = '<i class="fas fa-save"></i> Salvar Alterações';
                }
                return;
            }
            if (!payload.condicao) {
                this.mostrarToast('⚠️ Preencha a condição de acessibilidade', 'warning');
                if (btn) {
                    btn.disabled = false;
                    btn.innerHTML = '<i class="fas fa-save"></i> Salvar Alterações';
                }
                return;
            }

            const response = await fetch(`/api/aee/alunos/${alunoId}`, {
                method: 'PUT',
                headers: {
                    'Authorization': `Bearer ${token}`,
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify(payload)
            });

            const data = await response.json();

            if (!data.success) {
                throw new Error(data.error || 'Erro ao salvar');
            }

            this.mostrarToast('✅ Aluno atualizado com sucesso!', 'success');

            const modal = document.getElementById('aeeModalEditarAluno');
            if (modal) modal.remove();

            await this.carregarAlunos();
            
        } catch (error) {
            console.error('❌ Erro ao salvar:', error);
            this.mostrarToast('❌ ' + error.message, 'error');
            if (btn) {
                btn.disabled = false;
                btn.innerHTML = '<i class="fas fa-save"></i> Salvar Alterações';
            }
        }
    },

});
