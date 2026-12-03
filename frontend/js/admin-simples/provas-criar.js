// frontend/js/admin-simples/provas-criar.js (extraído de admin-simples.js)
// Métodos da classe AdminSimples. São acoplados à classe pelo admin-simples.js,
// por isso este arquivo precisa ser carregado ANTES dele.
'use strict';

window.__adminSimplesMixins = window.__adminSimplesMixins || {};
window.__adminSimplesMixins['provas-criar'] = {
    // ============================================================================
    // CRIAR PROVA COM IA
    // ============================================================================
    async carregarProfessoresParaSelect() {
        try {
            const token = localStorage.getItem('auth_token');
            const response = await fetch('/api/admin/usuarios?role=professor&limit=100', {
                headers: { 'Authorization': `Bearer ${token}` }
            });
            const data = await response.json();
            this.professoresParaSelect = data.success ? (data.usuarios || []) : [];
            console.log(`✅ ${this.professoresParaSelect.length} professores`);
        } catch (error) {
            console.error('❌ Erro ao carregar professores:', error);
            this.professoresParaSelect = [];
        }
    },

    async carregarTurmasParaSelect() {
        try {
            const token = localStorage.getItem('auth_token');
            const response = await fetch('/api/admin/turmas?limit=100', {
                headers: { 'Authorization': `Bearer ${token}` }
            });
            const data = await response.json();
            this.turmasParaSelect = data.success ? (data.turmas || []) : [];
            console.log(`✅ ${this.turmasParaSelect.length} turmas`);
        } catch (error) {
            console.error('❌ Erro ao carregar turmas:', error);
            this.turmasParaSelect = [];
        }
    },

    preencherSelectProfessores() {
        const select = document.getElementById('professorProvaSimples');
        if (!select) return;
        select.innerHTML = '<option value="">Selecione um professor...</option>';
        if (!this.professoresParaSelect || this.professoresParaSelect.length === 0) {
            select.innerHTML += '<option value="" disabled>Nenhum professor disponível</option>';
            return;
        }
        this.professoresParaSelect.forEach(prof => {
            const option = document.createElement('option');
            option.value = prof._id;
            option.textContent = `${prof.nome} - ${prof.email}`;
            select.appendChild(option);
        });
    },

    preencherSelectTurmas() {
        const select = document.getElementById('turmaProvaSimples');
        if (!select) return;
        select.innerHTML = '<option value="">Selecione uma turma...</option>';
        if (!this.turmasParaSelect || this.turmasParaSelect.length === 0) {
            select.innerHTML += '<option value="" disabled>Nenhuma turma disponível</option>';
            return;
        }
        this.turmasParaSelect.forEach(turma => {
            const option = document.createElement('option');
            option.value = turma.id || turma._id;
            option.textContent = `${turma.nome} - ${turma.disciplina || 'Sem disciplina'} (${turma.totalAlunos || 0} alunos)`;
            select.appendChild(option);
        });
    },

    calcularDuracaoSimples() {
        const inicio = document.getElementById('horarioInicioSimples')?.value;
        const termino = document.getElementById('horarioTerminoSimples')?.value;
        if (!inicio || !termino) return;

        const [h1, m1] = inicio.split(':').map(Number);
        const [h2, m2] = termino.split(':').map(Number);
        const totalMinutos = (h2 * 60 + m2) - (h1 * 60 + m1);

        const duracaoEl = document.getElementById('duracaoCalculadaSimples');
        if (!duracaoEl) return;

        if (totalMinutos <= 0) {
            duracaoEl.innerHTML = '<span style="color:#ef4444;">⚠️ Horário inválido</span>';
            return;
        }

        const horas = Math.floor(totalMinutos / 60);
        const minutos = totalMinutos % 60;
        let duracaoTexto = '';
        if (horas > 0) duracaoTexto += `${horas} hora${horas > 1 ? 's' : ''}`;
        if (minutos > 0) {
            if (horas > 0) duracaoTexto += ' e ';
            duracaoTexto += `${minutos} minuto${minutos > 1 ? 's' : ''}`;
        }
        duracaoEl.innerHTML = `<strong>⏱️ ${duracaoTexto}</strong> (${totalMinutos} minutos)`;
    },

    mudarTipoProvaSimples() {
        const tipo = document.getElementById('tipoProvaSimples')?.value;
        if (tipo === 'adaptada') {
            this.showToast('♿ Modo Adaptada ativado! 3 alternativas por questão.', 'info');
        } else if (tipo === 'enem') {
            this.showToast('🎯 Modo ENEM ativado!', 'info');
        }
    },

    fecharFormCriarProva() {
        const container = document.getElementById('formCriarProvaContainer');
        if (container) { container.style.display = 'none'; container.innerHTML = ''; }
        this.provaGeradaSimples = null;
    },

    mostrarFormCriarProva() {
        console.log('📝 Abrindo formulário de criação...');
        const container = document.getElementById('formCriarProvaContainer');
        if (!container) {
            this.showToast('❌ Container não encontrado', 'error');
            return;
        }

        this.carregarProfessoresParaSelect();
        this.carregarTurmasParaSelect();

        container.innerHTML = `
            <div style="background:white;border-radius:16px;padding:25px;
                box-shadow:0 4px 12px rgba(0,0,0,0.1);border:2px solid #1e3a8a;margin-bottom:30px;">
                <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:20px;">
                    <h3 style="margin:0;display:flex;align-items:center;gap:10px;">
                        <i class="fas fa-magic" style="color:#1e3a8a;"></i> Criar Nova Prova com IA
                    </h3>
                    <button onclick="adminSimples.fecharFormCriarProva()"
                        style="background:none;border:none;font-size:24px;cursor:pointer;color:#6b7280;">&times;</button>
                </div>

                <form id="formNovaProvaSimples" onsubmit="event.preventDefault(); adminSimples.gerarProvaSimples();">
                    <div style="display:grid;grid-template-columns:repeat(2,1fr);gap:20px;">
                        <div style="grid-column:span 2;">
                            <label style="display:block;margin-bottom:5px;font-weight:600;">
                                <i class="fas fa-lightbulb"></i> Tema da Prova
                            </label>
                            <textarea id="temaProvaSimples" rows="2" required
                                style="width:100%;padding:10px;border:2px solid #e5e7eb;border-radius:8px;"
                                placeholder="Ex: Equações do 2º grau, Segunda Guerra Mundial..."></textarea>
                        </div>
                        <div>
                            <label style="display:block;margin-bottom:5px;font-weight:600;">Título</label>
                            <input type="text" id="tituloProvaSimples" required
                                style="width:100%;padding:10px;border:2px solid #e5e7eb;border-radius:8px;"
                                placeholder="Ex: Prova Bimestral">
                        </div>
                        <div>
                            <label style="display:block;margin-bottom:5px;font-weight:600;">Período</label>
                            <select id="periodoProvaSimples" required
                                style="width:100%;padding:10px;border:2px solid #e5e7eb;border-radius:8px;">
                                <option value="">Selecione...</option>
                                <option value="1">1º Período</option>
                                <option value="2">2º Período</option>
                                <option value="3">3º Período</option>
                                <option value="4">4º Período</option>
                            </select>
                        </div>
                        <div>
                            <label style="display:block;margin-bottom:5px;font-weight:600;">Professor</label>
                            <select id="professorProvaSimples" required
                                style="width:100%;padding:10px;border:2px solid #e5e7eb;border-radius:8px;">
                                <option value="">Carregando...</option>
                            </select>
                        </div>
                        <div>
                            <label style="display:block;margin-bottom:5px;font-weight:600;">Turma</label>
                            <select id="turmaProvaSimples" required
                                style="width:100%;padding:10px;border:2px solid #e5e7eb;border-radius:8px;">
                                <option value="">Carregando...</option>
                            </select>
                        </div>
                        <div>
                            <label style="display:block;margin-bottom:5px;font-weight:600;">Tipo</label>
                            <select id="tipoProvaSimples" onchange="adminSimples.mudarTipoProvaSimples()"
                                style="width:100%;padding:10px;border:2px solid #e5e7eb;border-radius:8px;">
                                <option value="simples">📝 Simples (5 alternativas)</option>
                                <option value="enem">🎯 Formato ENEM</option>
                                <option value="adaptada">♿ Adaptada (3 alternativas)</option>
                            </select>
                        </div>
                        <div>
                            <label style="display:block;margin-bottom:5px;font-weight:600;">Questões</label>
                            <select id="quantidadeSimples"
                                style="width:100%;padding:10px;border:2px solid #e5e7eb;border-radius:8px;">
                                <option value="5">5 questões</option>
                                <option value="10" selected>10 questões</option>
                                <option value="15">15 questões</option>
                                <option value="20">20 questões</option>
                                <option value="25">25 questões</option>
                                <option value="30">30 questões</option>
                            </select>
                        </div>
                        <div>
                            <label style="display:block;margin-bottom:5px;font-weight:600;">Dificuldade</label>
                            <select id="dificuldadeSimples"
                                style="width:100%;padding:10px;border:2px solid #e5e7eb;border-radius:8px;">
                                <option value="facil">🟢 Fácil</option>
                                <option value="media" selected>🟡 Médio</option>
                                <option value="dificil">🔴 Difícil</option>
                            </select>
                        </div>
                        <div>
                            <label style="display:block;margin-bottom:5px;font-weight:600;">Data Limite</label>
                            <input type="date" id="dataLimiteSimples"
                                style="width:100%;padding:10px;border:2px solid #e5e7eb;border-radius:8px;">
                        </div>
                        <div>
                            <label style="display:block;margin-bottom:5px;font-weight:600;">Início</label>
                            <input type="time" id="horarioInicioSimples" value="08:00" required
                                style="width:100%;padding:10px;border:2px solid #e5e7eb;border-radius:8px;">
                        </div>
                        <div>
                            <label style="display:block;margin-bottom:5px;font-weight:600;">Término</label>
                            <input type="time" id="horarioTerminoSimples" value="09:30" required
                                style="width:100%;padding:10px;border:2px solid #e5e7eb;border-radius:8px;">
                        </div>
                    </div>

                    <div style="margin:20px 0;padding:15px;background:#f3f4f6;border-radius:8px;
                        text-align:center;font-weight:600;" id="duracaoCalculadaSimples">
                        Calculando duração...
                    </div>

                    <button type="submit"
                        style="width:100%;padding:15px;background:linear-gradient(135deg,#10b981,#059669);
                               color:white;border:none;border-radius:8px;font-weight:600;
                               font-size:16px;cursor:pointer;">
                        <i class="fas fa-magic"></i> Gerar Prova com IA
                    </button>
                </form>
            </div>`;

        container.style.display = 'block';

        setTimeout(() => {
            this.preencherSelectProfessores();
            this.preencherSelectTurmas();

            const inicio = document.getElementById('horarioInicioSimples');
            const termino = document.getElementById('horarioTerminoSimples');
            if (inicio && termino) {
                inicio.addEventListener('change', () => this.calcularDuracaoSimples());
                termino.addEventListener('change', () => this.calcularDuracaoSimples());
                this.calcularDuracaoSimples();
            }
        }, 100);
    },

    async gerarProvaSimples() {
        console.log('🤖 Gerando prova com IA...');
        const btn = document.querySelector('#formNovaProvaSimples button[type="submit"]');
        if (!btn) return;

        const originalText = btn.innerHTML;
        btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Gerando...';
        btn.disabled = true;

        try {
            const token = localStorage.getItem('auth_token');
            const professorId = document.getElementById('professorProvaSimples')?.value;
            const turmaId = document.getElementById('turmaProvaSimples')?.value;
            const titulo = document.getElementById('tituloProvaSimples')?.value;
            const tema = document.getElementById('temaProvaSimples')?.value;
            const periodo = document.getElementById('periodoProvaSimples')?.value;
            const tipoProva = document.getElementById('tipoProvaSimples')?.value;
            const quantidade = parseInt(document.getElementById('quantidadeSimples')?.value) || 10;
            const dificuldade = document.getElementById('dificuldadeSimples')?.value;
            const horarioInicio = document.getElementById('horarioInicioSimples')?.value;
            const horarioTermino = document.getElementById('horarioTerminoSimples')?.value;

            if (!professorId) throw new Error('Selecione um professor');
            if (!turmaId) throw new Error('Selecione uma turma');
            if (!periodo) throw new Error('Selecione o período');
            if (!tema) throw new Error('Digite o tema');

            let dataLimite = null;
            const dataLimiteInput = document.getElementById('dataLimiteSimples')?.value;
            if (dataLimiteInput) {
                const [ano, mes, dia] = dataLimiteInput.split('-').map(Number);
                dataLimite = new Date(ano, mes - 1, dia, 23, 59, 59).toISOString();
            }

            const dadosBase = {
                professorId, turmaId, titulo, conteudo: tema,
                tipoProva, periodo, quantidadeQuestoes: quantidade,
                dificuldade, dataLimite, horarioInicio, horarioTermino
            };

            if (tipoProva === 'adaptada') {
                dadosBase.adaptada = true;
                dadosBase.alternativas = 3;
            }

            const response = await fetch(`/api/turmas/${turmaId}/prova-v2`, {
                method: 'POST',
                headers: {
                    'Authorization': `Bearer ${token}`,
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify(dadosBase)
            });

            const data = await response.json();
            if (!response.ok) throw new Error(data.error || `Erro ${response.status}`);

            if (data.success) {
                this.provaGeradaSimples = { id: data.provaId, ...data.prova, questoes: data.questoes || [] };
                this.showToast('✅ Prova gerada!', 'success');
                this.mostrarPreviewProvaSimples(data.questoes || []);
            } else {
                throw new Error(data.error || 'Erro ao gerar prova');
            }
        } catch (error) {
            console.error('❌ Erro:', error);
            this.showToast('❌ ' + error.message, 'error');
        } finally {
            btn.innerHTML = originalText;
            btn.disabled = false;
        }
    },

    mostrarPreviewProvaSimples(questoes) {
        const container = document.getElementById('formCriarProvaContainer');
        if (!container) return;

        if (!questoes || questoes.length === 0) {
            container.innerHTML += `
                <div style="padding:20px;background:#fef3c7;border-radius:12px;margin-top:20px;text-align:center;">
                    <i class="fas fa-exclamation-triangle" style="font-size:32px;color:#f59e0b;margin-bottom:10px;"></i>
                    <p style="color:#92400e;">Nenhuma questão foi gerada.</p>
                </div>`;
            return;
        }

        let questoesHTML = '';
        questoes.forEach((q, index) => {
            const tipo = q.tipo === 'enem' ? 'ENEM' : (q.tipo === 'adaptada' ? 'ADAPTADA' : 'SIMPLES');
            const tipoBg = q.tipo === 'enem' ? '#cffafe' : (q.tipo === 'adaptada' ? '#fef3c7' : '#e0e7ff');
            const tipoTextoCor = q.tipo === 'enem' ? '#055160' : (q.tipo === 'adaptada' ? '#856404' : '#1e40af');

            const respostaCorreta = q.respostaCorreta !== undefined ? q.respostaCorreta : 0;
            const opcoes = q.opcoes || [];

            questoesHTML += `
                <div style="margin-bottom:20px;padding:15px;background:#f8fafc;border-radius:8px;
                    border-left:4px solid #10b981;">
                    <div style="display:flex;justify-content:space-between;margin-bottom:10px;">
                        <span style="background:#10b981;color:white;padding:2px 10px;
                            border-radius:12px;font-size:12px;font-weight:600;">
                            Questão ${index + 1}
                        </span>
                        <span style="padding:2px 10px;border-radius:12px;font-size:11px;
                            font-weight:600;background:${tipoBg};color:${tipoTextoCor};">
                            ${tipo}
                        </span>
                    </div>
                    <div style="margin-bottom:10px;font-weight:500;color:#1f2937;font-size:0.95rem;">
                        ${q.pergunta || q.enunciado || 'Pergunta não disponível'}
                    </div>
                    <div style="margin-left:15px;">
                        ${opcoes.map((opcao, idx) => {
                            const letra = String.fromCharCode(65 + idx);
                            const isCorreta = idx === respostaCorreta;
                            return `
                                <div style="padding:5px 8px;margin-bottom:4px;border-radius:4px;
                                    ${isCorreta ? 'background:#d1fae5;font-weight:600;color:#065f46;' : 'color:#4b5563;'}">
                                    <strong>${letra})</strong> ${opcao} ${isCorreta ? ' ✓' : ''}
                                </div>`;
                        }).join('')}
                    </div>
                    ${q.explicacao ? `
                        <div style="margin-top:10px;padding:10px;background:#f0f9ff;border-radius:6px;
                            font-size:0.85rem;color:#0369a1;">
                            <i class="fas fa-lightbulb"></i> <strong>Explicação:</strong> ${q.explicacao}
                        </div>` : ''}
                </div>`;
        });

        container.insertAdjacentHTML('beforeend', `
            <div style="margin-top:20px;padding:20px;background:white;border-radius:16px;
                border:2px solid #10b981;box-shadow:0 4px 12px rgba(16,185,129,0.15);">
                <div style="display:flex;justify-content:space-between;align-items:center;
                    margin-bottom:20px;padding-bottom:15px;border-bottom:2px solid #f0f0f0;">
                    <h3 style="margin:0;display:flex;align-items:center;gap:8px;color:#1f2937;">
                        <i class="fas fa-eye" style="color:#10b981;"></i> Pré-visualização
                    </h3>
                    <span style="background:#10b981;color:white;padding:5px 15px;
                        border-radius:30px;font-weight:600;font-size:14px;">
                        ${questoes.length} ${questoes.length === 1 ? 'questão' : 'questões'}
                    </span>
                </div>
                <div style="max-height:60vh;overflow-y:auto;padding-right:10px;">
                    ${questoesHTML}
                </div>
                <div style="display:flex;gap:10px;margin-top:20px;padding-top:20px;
                    border-top:2px solid #f0f0f0;">
                    <button onclick="adminSimples.publicarProvaSimples()"
                        style="flex:1;padding:12px;background:linear-gradient(135deg,#10b981,#059669);
                               color:white;border:none;border-radius:8px;font-weight:600;cursor:pointer;">
                        <i class="fas fa-paper-plane"></i> Publicar Prova
                    </button>
                    <button onclick="adminSimples.regenerarProvaSimples()"
                        style="flex:1;padding:12px;background:linear-gradient(135deg,#f59e0b,#d97706);
                               color:white;border:none;border-radius:8px;font-weight:600;cursor:pointer;">
                        <i class="fas fa-redo"></i> Regenerar
                    </button>
                    <button onclick="adminSimples.fecharPreviewSimples()"
                        style="padding:12px 20px;background:#6b7280;color:white;border:none;
                               border-radius:8px;font-weight:600;cursor:pointer;">
                        <i class="fas fa-times"></i> Cancelar
                    </button>
                </div>
            </div>`);

        setTimeout(() => {
            const preview = container.lastElementChild;
            if (preview) preview.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }, 200);
    },

    async publicarProvaSimples() {
        if (!this.provaGeradaSimples || !this.provaGeradaSimples.id) {
            this.showToast('❌ Nenhuma prova para publicar', 'error');
            return;
        }

        try {
            this.showToast('📢 Publicando...', 'info');
            const token = localStorage.getItem('auth_token');
            const response = await fetch(`/api/professor/provas/${this.provaGeradaSimples.id}/publicar`, {
                method: 'POST',
                headers: {
                    'Authorization': `Bearer ${token}`,
                    'Content-Type': 'application/json'
                }
            });
            const data = await response.json();
            if (data.success) {
                this.showToast('✅ Prova publicada!', 'success');
                this.fecharFormCriarProva();
                await this.carregarProvas();
            } else {
                throw new Error(data.error || 'Erro ao publicar');
            }
        } catch (error) {
            console.error('❌ Erro:', error);
            this.showToast('❌ ' + error.message, 'error');
        }
    },

    async regenerarProvaSimples() {
        if (!this.provaGeradaSimples) {
            this.showToast('❌ Nenhuma prova para regenerar', 'error');
            return;
        }
        this.showToast('🔄 Regenerando...', 'info');
        await this.gerarProvaSimples();
    },

    fecharPreviewSimples() {
        const container = document.getElementById('formCriarProvaContainer');
        if (container) {
            const previews = container.querySelectorAll('div[style*="border:2px solid #10b981"], div[style*="border: 2px solid #10b981"]');
            previews.forEach(p => p.remove());
        }
        this.provaGeradaSimples = null;
    },
};
