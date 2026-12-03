// frontend/js/admin-simples/provas-acoes.js (extraído de admin-simples.js)
// Métodos da classe AdminSimples. São acoplados à classe pelo admin-simples.js,
// por isso este arquivo precisa ser carregado ANTES dele.
'use strict';

window.__adminSimplesMixins = window.__adminSimplesMixins || {};
window.__adminSimplesMixins['provas-acoes'] = {
    // ============================================================================
    // EDITAR / PUBLICAR / ADIAR / EXCLUIR PROVA
    // ============================================================================
    async editarProvaSimples(provaId) {
        console.log('✏️ Editando prova:', provaId);

        const prova = this.provas.find(p => (p.id || p._id) === provaId);
        if (!prova) { this.showToast('❌ Prova não encontrada', 'error'); return; }

        try {
            this.showToast('📝 Carregando dados...', 'info');
            const token = localStorage.getItem('auth_token');
            const response = await fetch(`/api/provas/${provaId}`, {
                headers: { 'Authorization': `Bearer ${token}` }
            });
            const data = await response.json();
            if (!data.success) throw new Error(data.error || 'Erro ao carregar prova');

            const provaCompleta = data.prova || prova;
            const questoes = data.questoes || [];

            let dataLimiteStr = '';
            if (provaCompleta.dataLimite) {
                const dl = new Date(provaCompleta.dataLimite);
                const ano = dl.getFullYear();
                const mes = String(dl.getMonth() + 1).padStart(2, '0');
                const dia = String(dl.getDate()).padStart(2, '0');
                dataLimiteStr = `${ano}-${mes}-${dia}`;
            }

            this.criarModalEdicaoProvaSimples(
                provaId, provaCompleta, questoes, dataLimiteStr,
                provaCompleta.horarioInicio || prova.horarioInicio || '08:00',
                provaCompleta.horarioTermino || prova.horarioTermino || '09:30'
            );
        } catch (error) {
            console.error('❌ Erro:', error);
            this.showToast('❌ ' + error.message, 'error');
        }
    },

    criarModalEdicaoProvaSimples(provaId, prova, questoes, dataLimiteStr, horarioInicio, horarioTermino) {
        let modal = document.getElementById('modalEditarProvaSimples');
        if (!modal) {
            modal = document.createElement('div');
            modal.className = 'modal';
            modal.id = 'modalEditarProvaSimples';
            document.body.appendChild(modal);
        }

        let questoesHTML = '';
        questoes.forEach((q, index) => {
            const opcoes = q.opcoes || ['', '', '', '', ''];
            const letras = ['A', 'B', 'C', 'D', 'E'];

            questoesHTML += `
                <div style="margin-bottom:30px;padding:20px;background:#f8fafc;
                    border-radius:12px;border-left:4px solid #f39c12;">
                    <h4 style="margin:0 0 15px;display:flex;align-items:center;gap:10px;">
                        <span style="background:#f39c12;color:white;width:30px;height:30px;
                            display:flex;align-items:center;justify-content:center;border-radius:50%;">
                            ${index + 1}
                        </span>
                        Questão ${index + 1}
                    </h4>
                    <div style="margin-bottom:15px;">
                        <label style="display:block;margin-bottom:5px;font-weight:600;">Pergunta</label>
                        <textarea id="edit-pergunta-${index}" rows="3"
                            style="width:100%;padding:10px;border:2px solid #e5e7eb;border-radius:8px;">${q.pergunta || ''}</textarea>
                    </div>
                    <div style="margin-bottom:15px;">
                        <label style="display:block;margin-bottom:5px;font-weight:600;">Opções</label>
                        ${opcoes.map((opcao, optIdx) => {
                            const letra = letras[optIdx];
                            const isCorreta = optIdx === q.respostaCorreta;
                            return `
                            <div style="display:flex;gap:10px;margin-bottom:8px;align-items:center;">
                                <span style="font-weight:600;min-width:30px;">${letra})</span>
                                <input type="text" id="edit-opcao-${index}-${optIdx}"
                                    value="${opcao.replace(/"/g, '&quot;')}"
                                    style="flex:1;padding:8px;border:2px solid #e5e7eb;border-radius:6px;">
                                <div style="display:flex;align-items:center;gap:5px;">
                                    <input type="radio" name="resposta-correta-${index}" value="${optIdx}"
                                        ${isCorreta ? 'checked' : ''}
                                        onchange="adminSimples.marcarRespostaCorreta(${index}, ${optIdx})">
                                    <span>Correta</span>
                                </div>
                            </div>`;
                        }).join('')}
                    </div>
                    <div>
                        <label style="display:block;margin-bottom:5px;font-weight:600;">Explicação</label>
                        <textarea id="edit-explicacao-${index}" rows="2"
                            style="width:100%;padding:10px;border:2px solid #e5e7eb;border-radius:8px;">${q.explicacao || ''}</textarea>
                    </div>
                </div>`;
        });

        modal.innerHTML = `
            <div class="modal-content" style="max-width:900px;max-height:90vh;overflow-y:auto;">
                <div class="modal-header" style="background:linear-gradient(135deg,#f39c12,#e67e22);
                    color:white;padding:20px;">
                    <h3 style="margin:0;display:flex;align-items:center;gap:10px;">
                        <i class="fas fa-edit"></i> Editar Prova
                    </h3>
                    <button class="modal-close" onclick="fecharModalEditarSimples()"
                        style="color:white;background:none;border:none;font-size:28px;cursor:pointer;">&times;</button>
                </div>
                <div style="padding:25px;">
                    <div style="background:#f8fafc;padding:20px;border-radius:12px;margin-bottom:25px;">
                        <h4 style="margin:0 0 15px;">Informações Básicas</h4>
                        <div style="display:grid;grid-template-columns:1fr 1fr;gap:15px;margin-bottom:15px;">
                            <div>
                                <label style="display:block;margin-bottom:5px;font-weight:600;">Título</label>
                                <input type="text" id="edit-titulo" value="${prova.titulo || ''}"
                                    style="width:100%;padding:10px;border:2px solid #e5e7eb;border-radius:8px;">
                            </div>
                            <div>
                                <label style="display:block;margin-bottom:5px;font-weight:600;">Conteúdo</label>
                                <input type="text" id="edit-conteudo" value="${prova.conteudo || ''}"
                                    style="width:100%;padding:10px;border:2px solid #e5e7eb;border-radius:8px;">
                            </div>
                        </div>
                        <div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:15px;">
                            <div>
                                <label style="display:block;margin-bottom:5px;font-weight:600;">Data Limite</label>
                                <input type="date" id="edit-data-limite" value="${dataLimiteStr}"
                                    style="width:100%;padding:10px;border:2px solid #e5e7eb;border-radius:8px;">
                            </div>
                            <div>
                                <label style="display:block;margin-bottom:5px;font-weight:600;">Início</label>
                                <input type="time" id="edit-horario-inicio" value="${horarioInicio}"
                                    style="width:100%;padding:10px;border:2px solid #e5e7eb;border-radius:8px;">
                            </div>
                            <div>
                                <label style="display:block;margin-bottom:5px;font-weight:600;">Término</label>
                                <input type="time" id="edit-horario-termino" value="${horarioTermino}"
                                    style="width:100%;padding:10px;border:2px solid #e5e7eb;border-radius:8px;">
                            </div>
                        </div>
                        <div style="margin-top:15px;padding:10px;background:#f1f5f9;border-radius:8px;
                            font-weight:600;color:#f39c12;text-align:center;" id="duracao-calculada-edit">
                            Calculando...
                        </div>
                    </div>
                    <h4 style="margin:0 0 15px;">Questões (${questoes.length})</h4>
                    <div id="questoes-edit-container">${questoesHTML}</div>
                    <input type="hidden" id="questoes-count" value="${questoes.length}">
                    <div style="display:flex;gap:10px;margin-top:25px;">
                        <button onclick="adminSimples.salvarEdicaoProvaSimples('${provaId}')"
                            style="flex:1;padding:12px;background:#10b981;color:white;border:none;
                                   border-radius:8px;font-weight:600;cursor:pointer;">
                            <i class="fas fa-save"></i> Salvar Alterações
                        </button>
                        <button onclick="fecharModalEditarSimples()"
                            style="flex:1;padding:12px;background:#6b7280;color:white;border:none;
                                   border-radius:8px;font-weight:600;cursor:pointer;">
                            <i class="fas fa-times"></i> Cancelar
                        </button>
                    </div>
                </div>
            </div>`;

        modal.style.display = 'flex';
        this.calcularDuracaoEditavel();

        const inicioInput = document.getElementById('edit-horario-inicio');
        const terminoInput = document.getElementById('edit-horario-termino');
        if (inicioInput && terminoInput) {
            inicioInput.addEventListener('change', () => this.calcularDuracaoEditavel());
            terminoInput.addEventListener('change', () => this.calcularDuracaoEditavel());
        }
    },

    calcularDuracaoEditavel() {
        const inicio = document.getElementById('edit-horario-inicio')?.value;
        const termino = document.getElementById('edit-horario-termino')?.value;
        if (!inicio || !termino) return;

        const [h1, m1] = inicio.split(':').map(Number);
        const [h2, m2] = termino.split(':').map(Number);
        const totalMinutos = (h2 * 60 + m2) - (h1 * 60 + m1);

        const duracaoEl = document.getElementById('duracao-calculada-edit');
        if (!duracaoEl) return;

        if (totalMinutos <= 0) {
            duracaoEl.innerHTML = '<span style="color:#ef4444;">Horário inválido</span>';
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
        duracaoEl.innerHTML = `<strong>${duracaoTexto}</strong> (${totalMinutos} minutos)`;
    },

    marcarRespostaCorreta(questaoIndex, opcaoIndex) {
        console.log(`✅ Q${questaoIndex} - Correta: ${opcaoIndex}`);
    },

    async salvarEdicaoProvaSimples(provaId) {
        try {
            this.showToast('💾 Salvando...', 'info');
            const token = localStorage.getItem('auth_token');

            const dados = {
                titulo: document.getElementById('edit-titulo')?.value,
                conteudo: document.getElementById('edit-conteudo')?.value,
                dataLimite: document.getElementById('edit-data-limite')?.value,
                horarioInicio: document.getElementById('edit-horario-inicio')?.value,
                horarioTermino: document.getElementById('edit-horario-termino')?.value,
                questoes: []
            };

            const totalQuestoes = parseInt(document.getElementById('questoes-count')?.value || '0');
            for (let i = 0; i < totalQuestoes; i++) {
                const pergunta = document.getElementById(`edit-pergunta-${i}`)?.value;
                const explicacao = document.getElementById(`edit-explicacao-${i}`)?.value;
                const opcoes = [];
                let respostaCorreta = 0;

                const radios = document.getElementsByName(`resposta-correta-${i}`);
                for (let r of radios) {
                    if (r.checked) { respostaCorreta = parseInt(r.value); break; }
                }

                for (let j = 0; j < 5; j++) {
                    const opcao = document.getElementById(`edit-opcao-${i}-${j}`)?.value;
                    if (opcao) opcoes.push(opcao);
                }

                dados.questoes.push({ pergunta, opcoes, respostaCorreta, explicacao });
            }

            const response = await fetch(`/api/professor/provas/${provaId}`, {
                method: 'PUT',
                headers: {
                    'Authorization': `Bearer ${token}`,
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify(dados)
            });

            const ct = response.headers.get('content-type');
            if (!ct || !ct.includes('application/json')) {
                const text = await response.text();
                console.error('❌ Resposta não-JSON:', text.substring(0, 200));
                throw new Error('Resposta do servidor inválida');
            }

            const data = await response.json();
            if (data.success) {
                this.showToast('✅ Prova atualizada!', 'success');
                fecharModalEditarSimples();
                setTimeout(() => this.carregarProvas(), 1500);
            } else {
                throw new Error(data.error || 'Erro ao salvar');
            }
        } catch (error) {
            console.error('❌ Erro:', error);
            this.showToast('❌ ' + error.message, 'error');
        }
    },

    async verDetalhesProva(id) {
        const prova = this.provas.find(p => (p.id || p._id) === id);
        if (!prova) return;

        try {
            this.showToast('📋 Carregando...', 'info');
            const response = await fetch(`/api/provas/${id}`, {
                headers: { 'Authorization': `Bearer ${localStorage.getItem('auth_token')}` }
            });
            const data = await response.json();

            let html = `
                <div style="padding:20px;max-height:70vh;overflow-y:auto;">
                    <h3 style="margin:0 0 20px;color:#333;border-bottom:2px solid #3498db;padding-bottom:10px;">
                        <i class="fas fa-file-alt" style="color:#3498db;"></i> ${prova.titulo}
                    </h3>
                    <div style="background:#f8f9fa;border-radius:10px;padding:20px;margin-bottom:20px;">`;

            const p = (data.success && data.prova) ? data.prova : prova;
            html += `
                        <p><strong>Conteúdo:</strong> ${p.conteudo || 'Não especificado'}</p>
                        <p><strong>Professor:</strong> ${p.professor?.nome || p.professor || 'Não informado'}</p>
                        <p><strong>Turma:</strong> ${p.turma?.nome || p.turma || 'Não informada'}</p>
                        <p><strong>Data Limite:</strong> ${p.dataLimite ? new Date(p.dataLimite).toLocaleString('pt-BR') : 'Sem data'}</p>
                        <p><strong>Duração:</strong> ${p.duracaoMinutos ? p.duracaoMinutos + ' minutos' : 'Não definida'}</p>
                        <p><strong>Questões:</strong> ${p.quantidadeQuestoes || 0}</p>
                        <p><strong>Realizações:</strong> ${p.totalParticipantes || 0}</p>
                    </div>
                    <div style="display:flex;gap:10px;justify-content:center;margin-top:20px;">
                        <button class="btn-primary" onclick="adminSimples.visualizarQuestoes('${id}')">
                            <i class="fas fa-question-circle"></i> Ver Questões
                        </button>
                        <button class="btn-secondary" onclick="adminSimples.verResultadosProva('${id}')">
                            <i class="fas fa-chart-bar"></i> Resultados
                        </button>
                    </div>
                </div>`;

            this.abrirModal('📋 Detalhes da Prova', html, false);
        } catch (error) {
            console.error('Erro:', error);
            this.showToast('❌ Erro ao carregar', 'error');
        }
    },

    async visualizarQuestoes(id) {
        const prova = this.provas.find(p => (p.id || p._id) === id);
        if (!prova) return;

        try {
            this.showToast('📚 Carregando...', 'info');
            const response = await fetch(`/api/provas/${id}`, {
                headers: { 'Authorization': `Bearer ${localStorage.getItem('auth_token')}` }
            });
            const data = await response.json();
            const questoes = (data.success && data.questoes) ? data.questoes : [];

            if (questoes.length === 0) {
                this.showToast('ℹ️ Nenhuma questão cadastrada', 'info');
                return;
            }

            const limparPrefixo = (texto, letra) => {
                if (!texto) return 'Opção não disponível';
                let t = String(texto).trim();
                const L = letra.toUpperCase();
                const padroes = [
                    new RegExp(`^\\(${L}\\)\\s*`, 'i'),
                    new RegExp(`^${L}\\)\\s*`, 'i'),
                    new RegExp(`^${L}\\.\\s*`, 'i'),
                    new RegExp(`^${L}\\s*-\\s*`, 'i'),
                    new RegExp(`^${L}:\\s*`, 'i'),
                    new RegExp(`^${L}\\s+`, 'i')
                ];
                for (const p of padroes) {
                    if (p.test(t)) { t = t.replace(p, '').trim(); break; }
                }
                return t || 'Opção não disponível';
            };

            let html = `
                <div style="padding:10px;max-height:70vh;overflow-y:auto;">
                    <h3 style="margin:0 0 20px;color:#333;border-bottom:2px solid #9b59b6;padding-bottom:10px;">
                        <i class="fas fa-question-circle" style="color:#9b59b6;"></i> Questões - ${prova.titulo}
                    </h3>`;

            questoes.forEach((q, index) => {
                const alternativas = q.opcoes || [];
                html += `
                    <div style="margin-bottom:25px;padding:15px;background:#f8f9fa;border-radius:8px;
                        border-left:4px solid #9b59b6;">
                        <div style="display:flex;justify-content:space-between;margin-bottom:10px;">
                            <strong>Questão ${index + 1}</strong>
                            <span style="background:#9b59b6;color:white;padding:2px 8px;
                                border-radius:12px;font-size:11px;">${q.dificuldade || 'Média'}</span>
                        </div>
                        <p style="margin-bottom:15px;line-height:1.5;">${q.pergunta || 'Pergunta não disponível'}</p>
                        <div style="background:white;border-radius:6px;padding:10px;">`;

                alternativas.forEach((opcao, idx) => {
                    const letra = String.fromCharCode(65 + idx);
                    const isCorreta = idx === q.respostaCorreta;
                    const textoLimpo = limparPrefixo(opcao, letra);
                    html += `
                        <div style="padding:8px;margin-bottom:5px;
                            background:${isCorreta ? '#d4edda' : '#f8f9fa'};border-radius:4px;
                            border-left:3px solid ${isCorreta ? '#28a745' : '#dee2e6'};">
                            <strong>${letra})</strong> ${textoLimpo}
                            ${isCorreta ? ' <span style="color:#28a745;font-size:11px;">✓ Correta</span>' : ''}
                        </div>`;
                });

                if (q.explicacao) {
                    html += `
                        <div style="margin-top:10px;padding:10px;background:#e7f3ff;border-radius:4px;
                            font-size:12px;color:#004085;">
                            <strong><i class="fas fa-info-circle"></i> Explicação:</strong> ${q.explicacao}
                        </div>`;
                }

                html += `</div></div>`;
            });
            html += `</div>`;

            this.abrirModal('📝 Questões', html, false);
        } catch (error) {
            console.error('Erro:', error);
            this.showToast('❌ Erro ao carregar questões', 'error');
        }
    },

    async verResultadosProva(id) {
        const prova = this.provas.find(p => (p.id || p._id) === id);
        if (!prova) return;

        try {
            this.showToast('📊 Carregando...', 'info');
            const response = await fetch(`/api/provas/${id}/resultados`, {
                headers: { 'Authorization': `Bearer ${localStorage.getItem('auth_token')}` }
            });
            const data = await response.json();
            if (!data.success) throw new Error(data.error || 'Erro');

            const resultados = data.resultados || [];
            if (resultados.length === 0) {
                this.showToast('ℹ️ Nenhum resultado ainda', 'info');
                return;
            }

            const notasValidas = resultados.filter(r => r.nota !== null && r.nota !== undefined);
            const soma = notasValidas.reduce((acc, r) => acc + (r.nota || 0), 0);
            const media = notasValidas.length > 0 ? (soma / notasValidas.length).toFixed(2) : '0.00';
            const aprovados = resultados.filter(r => r.nota && r.nota >= 7).length;
            const reprovados = resultados.filter(r => r.nota && r.nota < 7).length;
            const pendentes = resultados.filter(r => !r.nota && !r.cancelada).length;

            let html = `
                <div style="padding:10px;max-height:70vh;overflow-y:auto;">
                    <h3 style="margin:0 0 20px;border-bottom:2px solid #27ae60;padding-bottom:10px;">
                        <i class="fas fa-chart-bar" style="color:#27ae60;"></i> Resultados - ${prova.titulo}
                    </h3>
                    <div style="display:grid;grid-template-columns:repeat(4,1fr);gap:10px;margin-bottom:20px;">
                        <div style="background:#e9ecef;padding:15px;border-radius:8px;text-align:center;">
                            <div style="font-size:24px;font-weight:bold;color:#3498db;">${resultados.length}</div>
                            <div style="font-size:12px;color:#666;">Total</div>
                        </div>
                        <div style="background:#d4edda;padding:15px;border-radius:8px;text-align:center;">
                            <div style="font-size:24px;font-weight:bold;color:#28a745;">${aprovados}</div>
                            <div style="font-size:12px;color:#666;">Aprovados</div>
                        </div>
                        <div style="background:#f8d7da;padding:15px;border-radius:8px;text-align:center;">
                            <div style="font-size:24px;font-weight:bold;color:#dc3545;">${reprovados}</div>
                            <div style="font-size:12px;color:#666;">Reprovados</div>
                        </div>
                        <div style="background:#fff3cd;padding:15px;border-radius:8px;text-align:center;">
                            <div style="font-size:24px;font-weight:bold;color:#ffc107;">${pendentes}</div>
                            <div style="font-size:12px;color:#666;">Pendentes</div>
                        </div>
                    </div>
                    <div style="background:#e8f4fd;padding:15px;border-radius:8px;margin-bottom:20px;
                        text-align:center;">
                        <strong>Média geral: <span style="font-size:20px;color:#3498db;">${media}</span></strong>
                    </div>
                    <table style="width:100%;border-collapse:collapse;">
                        <thead style="background:#f8f9fa;">
                            <tr>
                                <th style="padding:10px;text-align:left;font-size:12px;">Aluno</th>
                                <th style="padding:10px;text-align:center;font-size:12px;">Nota</th>
                                <th style="padding:10px;text-align:center;font-size:12px;">Acertos</th>
                                <th style="padding:10px;text-align:center;font-size:12px;">Status</th>
                            </tr>
                        </thead>
                        <tbody>`;

            resultados.slice(0, 30).forEach(r => {
                let statusText = '', statusColor = '';
                if (r.cancelada) { statusText = 'Cancelada'; statusColor = '#dc3545'; }
                else if (r.nota && r.nota >= 7) { statusText = 'Aprovado'; statusColor = '#28a745'; }
                else if (r.nota) { statusText = 'Reprovado'; statusColor = '#dc3545'; }
                else { statusText = 'Pendente'; statusColor = '#ffc107'; }

                html += `
                    <tr style="border-bottom:1px solid #dee2e6;">
                        <td style="padding:10px;font-size:13px;">${r.alunoNome || 'N/A'}</td>
                        <td style="padding:10px;text-align:center;font-weight:bold;
                            color:${r.nota ? (r.nota >= 7 ? '#28a745' : '#dc3545') : '#666'};">
                            ${r.nota ? r.nota.toFixed(2) : '-'}
                        </td>
                        <td style="padding:10px;text-align:center;">${r.acertos || 0}/${r.total || 0}</td>
                        <td style="padding:10px;text-align:center;">
                            <span style="background:${statusColor};color:white;padding:3px 8px;
                                border-radius:12px;font-size:11px;">${statusText}</span>
                        </td>
                    </tr>`;
            });

            if (resultados.length > 30) {
                html += `<tr><td colspan="4" style="padding:15px;text-align:center;color:#666;">
                    ... e mais ${resultados.length - 30} resultados
                </td></tr>`;
            }
            html += `</tbody></table></div>`;

            this.abrirModal('📊 Resultados', html, false);
        } catch (error) {
            console.error('Erro:', error);
            this.showToast('❌ ' + error.message, 'error');
        }
    },

    async publicarProva(id) {
        const prova = this.provas.find(p => (p.id || p._id) === id);
        if (!prova) return;
        if (prova.publicada) { this.showToast('❌ Já está publicada', 'error'); return; }
        if (prova.cancelada) { this.showToast('❌ Prova cancelada', 'error'); return; }

        const confirmar = await this.confirmar(
            '📢 Publicar Prova',
            `Publicar a prova <strong>${prova.titulo}</strong>?<br><br>
            Após publicada, os alunos poderão vê-la e realizá-la.`
        );
        if (!confirmar) return;

        try {
            this.showToast('Publicando...', 'info');
            const token = localStorage.getItem('auth_token');

            const response = await fetch(`/api/professor/provas/${id}/publicar`, {
                method: 'POST',
                headers: { 'Authorization': `Bearer ${token}` }
            });
            const data = await response.json();
            if (data.success) {
                this.showToast('✅ Prova publicada!', 'success');
                await this.carregarProvas();
            } else {
                throw new Error(data.error || 'Erro ao publicar');
            }
        } catch (error) {
            this.showToast('❌ ' + error.message, 'error');
        }
    },

    async adiarProva(id) {
        const prova = this.provas.find(p => (p.id || p._id) === id);
        if (!prova) return;

        if (!prova.publicada) { this.showToast('❌ Apenas provas publicadas', 'error'); return; }
        if (prova.cancelada) { this.showToast('❌ Prova cancelada', 'error'); return; }

        const dataAtual = prova.dataLimite ? new Date(prova.dataLimite).toISOString().split('T')[0] : '';
        const hoje = new Date().toISOString().split('T')[0];

        const html = `
            <div style="padding:20px;">
                <p><strong>Prova:</strong> ${prova.titulo}</p>
                <p><strong>Data atual:</strong> ${prova.dataLimite ? new Date(prova.dataLimite).toLocaleDateString('pt-BR') : 'Não definida'}</p>
                <div style="margin-bottom:15px;">
                    <label style="display:block;margin-bottom:5px;font-weight:600;">Nova data limite</label>
                    <input type="date" id="novaDataLimite" value="${dataAtual}" min="${hoje}" required
                        style="width:100%;padding:8px;border:1px solid #ddd;border-radius:5px;">
                </div>
                <div style="margin-bottom:15px;">
                    <label style="display:block;margin-bottom:5px;font-weight:600;">Novo horário</label>
                    <input type="time" id="novoHorarioTermino" value="${prova.horarioTermino || '23:59'}"
                        style="width:100%;padding:8px;border:1px solid #ddd;border-radius:5px;">
                </div>
                <div style="margin-bottom:15px;">
                    <label style="display:block;margin-bottom:5px;font-weight:600;">Justificativa</label>
                    <input type="text" id="justificativaAdiamento" placeholder="Motivo..."
                        style="width:100%;padding:8px;border:1px solid #ddd;border-radius:5px;">
                </div>
                <div style="background:#e3f2fd;padding:12px;border-radius:5px;display:flex;gap:10px;">
                    <i class="fas fa-info-circle" style="color:#084298;"></i>
                    <span style="color:#084298;font-size:13px;">Os alunos serão notificados</span>
                </div>
            </div>`;

        this.abrirModal('📅 Adiar Prova', html, true, () => this.confirmarAdiamento(id));
    },

    async confirmarAdiamento(provaId) {
        const novaData = document.getElementById('novaDataLimite')?.value;
        const novoHorario = document.getElementById('novoHorarioTermino')?.value;
        const justificativa = document.getElementById('justificativaAdiamento')?.value;

        if (!novaData) { this.showToast('❌ Selecione uma data', 'error'); return; }

        try {
            this.showToast('📅 Adiando...', 'info');
            const token = localStorage.getItem('auth_token');

            const novaDataLimite = `${novaData}T${novoHorario || '23:59'}:00`;
            const dataFormatada = new Date(novaDataLimite).toLocaleString('pt-BR', {
                day: '2-digit', month: '2-digit', year: 'numeric',
                hour: '2-digit', minute: '2-digit'
            });

            const response = await fetch(`/api/admin/provas/${provaId}`, {
                method: 'PUT',
                headers: {
                    'Authorization': `Bearer ${token}`,
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({
                    dataLimite: novaDataLimite,
                    horarioTermino: novoHorario,
                    justificativaAdiamento: justificativa
                })
            });
            const data = await response.json();

            if (data.success) {
                this.showToast('✅ Data atualizada!', 'success');
                this.fecharModal();
                await this.carregarProvas();
                setTimeout(() => this.showToast(`📅 Nova data: ${dataFormatada}`, 'info'), 1500);
            } else {
                throw new Error(data.error || 'Erro ao adiar');
            }
        } catch (error) {
            console.error('❌ Erro:', error);
            this.showToast('❌ ' + error.message, 'error');
        }
    },

    async excluirProva(id) {
        const prova = this.provas.find(p => (p.id || p._id) === id);
        if (!prova) { this.showToast('❌ Prova não encontrada', 'error'); return; }

        let msg = '', tipoAlerta = '';

        if (prova.publicada && (!prova.dataLimite || new Date(prova.dataLimite) > new Date())) {
            tipoAlerta = '⚠️ PROVA ATIVA';
            msg = `
                <strong>⚠️ ATENÇÃO: Esta prova está ATIVA!</strong><br><br>
                <strong>Prova:</strong> ${prova.titulo}<br><br>
                <span style="color:#e74c3c;">Excluir irá remover permanentemente e todos os resultados!</span><br><br>
                Deseja continuar?`;
        } else if (prova.cancelada) {
            tipoAlerta = '📋 PROVA CANCELADA';
            msg = `Excluir permanentemente a prova cancelada <strong>${prova.titulo}</strong>?`;
        } else if (!prova.publicada) {
            tipoAlerta = '📝 RASCUNHO';
            msg = `Excluir o rascunho <strong>${prova.titulo}</strong>?`;
        } else {
            tipoAlerta = '📄 PROVA EXPIRADA';
            msg = `Excluir a prova expirada <strong>${prova.titulo}</strong>?`;
        }

        if (prova.totalParticipantes > 0) {
            msg += `<br><br><span style="color:#e67e22;">⚠️ Esta prova tem <strong>${prova.totalParticipantes} aluno(s)</strong> que já realizaram!</span>`;
        }

        const confirmar = await this.confirmar(tipoAlerta, msg, 'Sim, excluir permanentemente', 'Cancelar');
        if (!confirmar) return;

        try {
            this.showToast('🗑️ Excluindo...', 'info');
            const response = await fetch(`/api/professor/provas/${id}`, {
                method: 'DELETE',
                headers: {
                    'Authorization': `Bearer ${localStorage.getItem('auth_token')}`,
                    'Content-Type': 'application/json'
                }
            });
            const data = await response.json();
            if (data.success) {
                this.showToast('✅ Prova excluída!', 'success');
                this.provas = this.provas.filter(p => (p.id || p._id) !== id);
                const tabela = document.getElementById('tabelaProvas');
                if (tabela) tabela.innerHTML = this.gerarLinhasProvas(this.provas);
                this.atualizarContadoresProvas();
            } else {
                throw new Error(data.error || 'Erro ao excluir');
            }
        } catch (error) {
            console.error('❌ Erro:', error);
            this.showToast('❌ ' + error.message, 'error');
        }
    },
};
