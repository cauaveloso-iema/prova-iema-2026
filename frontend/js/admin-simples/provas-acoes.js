// frontend/js/admin-simples/provas-acoes.js
// Métodos da classe AdminSimples. São acoplados à classe pelo admin-simples.js,
// por isso este arquivo precisa ser carregado ANTES dele.
'use strict';

// Exibição/edição de HTML de questão (imagem colada, negrito etc.).
// As funções reais vêm do provas-criar.js (window.renderQuestaoHtmlAdmin / lerCampoRicoAdmin);
// sem ele, cai no comportamento antigo (texto escapado).
const _paRenderQuestao = (valor) => (typeof window.renderQuestaoHtmlAdmin === 'function')
    ? window.renderQuestaoHtmlAdmin(valor)
    : String(valor ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/\r?\n/g, '<br>');
const _paLerCampoRico = (el) => {
    if (!el) return '';
    if (typeof window.lerCampoRicoAdmin === 'function') return window.lerCampoRicoAdmin(el);
    return (el.value ?? el.textContent ?? '');
};

window.__adminSimplesMixins = window.__adminSimplesMixins || {};
window.__adminSimplesMixins['provas-acoes'] = {
    editarProvaSimples(provaId) {
        return this.editarProva(provaId);
    },

    verDetalhesProva(id) {
        return this.verProva(id);
    },

    visualizarQuestoes(id) {
        return this.verProva(id);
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

// ============================================================================
    // verProva / editarProva / salvarEdicaoProva  (ADMIN)
    // Agora com suporte a VALOR/PESO por questão, igual ao editor-questoes.js do professor.
    //
    // Como funciona:
    //  - O GET /api/provas/:id devolve "valor" em cada questão (e "id", não "_id").
    //  - O PUT /api/provas/:id (provas.js) já grava "valor", tags, imagens e temLatex,
    //    e preserva o _id da questão quando ele é enviado de volta.
    //  - Discursiva: pontuacaoMaxima = valor (mesma regra do professor).
    //  - A nota final é proporcional à soma dos valores (calculado no backend).
    // ============================================================================

    async verProva(provaId) {
        this.amCriarModal();
        try {
            console.log('🔍 Buscando detalhes da prova:', provaId);
            this.showToast('🔄 Carregando detalhes...', 'info');

            const token = localStorage.getItem('auth_token');
            const apiBaseProvas = ('/api/admin' || '/api').replace(/\/admin\/?$/, '');

            const response = await fetch(`${apiBaseProvas}/provas/${provaId}`, {
                headers: { 'Authorization': `Bearer ${token}` }
            });

            if (!response.ok) {
                throw new Error(`Erro HTTP ${response.status}`);
            }

            const data = await response.json();

            if (!data.success) {
                throw new Error(data.error || 'Erro ao carregar prova');
            }

            const prova = data.prova;
            const questoes = data.questoes || [];

            console.log('📦 Dados da prova recebidos:', prova);
            console.log('   Total de questões:', questoes.length);
            console.log('   Valores:', questoes.map(q => q.valor).join(', '));

            const duracaoMinutos = prova.duracaoMinutos || 0;
            const duracaoFormatada = this.formatarDuracao(duracaoMinutos);

            const horarioInicio = prova.horarioInicio || 'Não definido';
            const horarioTermino = prova.horarioTermino || 'Não definido';

            let dataLimiteFormatada = 'Sem limite';
            if (prova.dataLimite) {
                const dataLimite = new Date(prova.dataLimite);
                dataLimiteFormatada = dataLimite.toLocaleDateString('pt-BR', {
                    day: '2-digit', month: '2-digit', year: 'numeric'
                });
                if (prova.horarioTermino) {
                    dataLimiteFormatada += ` às ${prova.horarioTermino}`;
                }
            }

            const nomeProfessor = prova.professor?.nome || prova.professor || 'Desconhecido';

            // Contadores por tipo
            const totalDiscursivas = questoes.filter(q => q.tipo === 'discursiva').length;
            const totalMC = questoes.length - totalDiscursivas;

            // 🆕 Valor/peso de cada questão (mesma regra do backend)
            const getValor = (q) => {
                if (q.valor != null && !isNaN(Number(q.valor))) return Number(q.valor);
                return q.tipo === 'discursiva' ? (Number(q.pontuacaoMaxima) || 10) : 1;
            };
            const fmtValor = (n) => Number.isInteger(n) ? String(n) : n.toFixed(2).replace(/\.?0+$/, '');
            const valorTotal = questoes.reduce((soma, q) => soma + getValor(q), 0);

            const esc = (s) => String(s ?? '').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');

            const modalBody = document.getElementById('amModalBody');
            modalBody.innerHTML = `
                <div style="padding: 10px;">
                    <h3 style="margin: 0 0 20px 0; color: #495057;">${esc(prova.titulo || 'Prova')}</h3>

                    <div style="background: #f8f9fa; padding: 15px; border-radius: 8px; margin-bottom: 20px;">
                        <p><strong><i class="fas fa-align-left"></i> Conteúdo:</strong> ${esc(prova.conteudo || 'Não especificado')}</p>
                        <p><strong><i class="fas fa-user"></i> Professor:</strong>
                            <span style="display: inline-flex; align-items: center; gap: 5px;">
                                <i class="fas fa-chalkboard-teacher" style="color: #0d6efd;"></i>
                                ${esc(nomeProfessor)}
                            </span>
                        </p>
                        <p><strong><i class="fas fa-school"></i> Turma:</strong> ${esc(prova.turma?.nome || prova.turma || 'N/A')}</p>
                        <p><strong><i class="fas fa-calendar-week"></i> Período:</strong> ${prova.periodo ? prova.periodo + 'º' : '1º'}</p>

                        <div style="background: linear-gradient(135deg, #e3f2fd, #bbdefb); padding: 15px; border-radius: 8px; margin: 15px 0;">
                            <div style="display: grid; grid-template-columns: repeat(3, 1fr); gap: 15px;">
                                <div style="text-align: center;">
                                    <div style="font-size: 0.8rem; color: #1976d2; margin-bottom: 5px;">
                                        <i class="fas fa-play"></i> INÍCIO
                                    </div>
                                    <div style="font-size: 1.3rem; font-weight: bold; color: #0d47a1;">${esc(horarioInicio)}</div>
                                </div>
                                <div style="text-align: center;">
                                    <div style="font-size: 0.8rem; color: #1976d2; margin-bottom: 5px;">
                                        <i class="fas fa-stop"></i> TÉRMINO
                                    </div>
                                    <div style="font-size: 1.3rem; font-weight: bold; color: #0d47a1;">${esc(horarioTermino)}</div>
                                </div>
                                <div style="text-align: center;">
                                    <div style="font-size: 0.8rem; color: #1976d2; margin-bottom: 5px;">
                                        <i class="fas fa-hourglass-half"></i> DURAÇÃO
                                    </div>
                                    <div style="font-size: 1.3rem; font-weight: bold; color: #0d47a1;">${duracaoFormatada}</div>
                                </div>
                            </div>
                        </div>

                        <p><strong><i class="fas fa-calendar-alt"></i> Data Limite:</strong> ${esc(dataLimiteFormatada)}</p>
                        <p><strong><i class="fas fa-circle"></i> Status:</strong>
                            <span class="status-badge ${prova.publicada ? (prova.cancelada ? 'inactive' : 'active') : 'inactive'}">
                                ${prova.publicada ? (prova.cancelada ? 'Cancelada' : (prova.dataLimite && new Date(prova.dataLimite) < new Date() ? 'Concluída' : 'Ativa')) : 'Rascunho'}
                            </span>
                        </p>
                        <p><strong><i class="fas fa-hashtag"></i> Código:</strong> ${esc(prova.codigo || 'N/A')}</p>

                        <!-- COMPOSIÇÃO DA PROVA -->
                        <p><strong><i class="fas fa-layer-group"></i> Composição:</strong>
                            <span style="display: inline-flex; gap: 8px; margin-left: 6px; flex-wrap: wrap;">
                                <span style="background:#e0e7ff;color:#1e3a8a;padding:2px 10px;border-radius:12px;font-size:0.8rem;font-weight:600;">
                                    <i class="fas fa-list-ul"></i> ${totalMC} MC
                                </span>
                                ${totalDiscursivas > 0 ? `
                                    <span style="background:#fef3c7;color:#92400e;padding:2px 10px;border-radius:12px;font-size:0.8rem;font-weight:600;">
                                        <i class="fas fa-pen-fancy"></i> ${totalDiscursivas} Discursiva${totalDiscursivas > 1 ? 's' : ''}
                                    </span>
                                ` : ''}
                                <span style="background:#dcfce7;color:#166534;padding:2px 10px;border-radius:12px;font-size:0.8rem;font-weight:600;">
                                    <i class="fas fa-star"></i> Valor total: ${fmtValor(valorTotal)}
                                </span>
                            </span>
                        </p>
                    </div>

                    <h4 style="margin: 20px 0 10px 0;">📊 Estatísticas</h4>
                    <div style="display: grid; grid-template-columns: repeat(3, 1fr); gap: 10px; margin-bottom: 20px;">
                        <div style="text-align: center; background: #e9ecef; padding: 15px; border-radius: 8px;">
                            <div style="font-size: 24px; font-weight: bold; color: #0d6efd;">${prova.alunosRealizaram || 0}</div>
                            <div style="font-size: 12px; color: #6c757d;">Realizações</div>
                        </div>
                        <div style="text-align: center; background: #e9ecef; padding: 15px; border-radius: 8px;">
                            <div style="font-size: 24px; font-weight: bold; color: #198754;">${(prova.mediaNotas || 0).toFixed(1)}</div>
                            <div style="font-size: 12px; color: #6c757d;">Média</div>
                        </div>
                        <div style="text-align: center; background: #e9ecef; padding: 15px; border-radius: 8px;">
                            <div style="font-size: 24px; font-weight: bold; color: #ffc107;">${prova.totalParticipantes || 0}</div>
                            <div style="font-size: 12px; color: #6c757d;">Participantes</div>
                        </div>
                    </div>

                    <!-- LISTA DE QUESTÕES (MC + DISCURSIVAS) -->
                    ${questoes.length > 0 ? `
                    <h4 style="margin: 20px 0 10px 0;">📝 Questões (${questoes.length})</h4>
                    <div style="max-height: 400px; overflow-y: auto; border: 1px solid #dee2e6; border-radius: 8px; padding: 10px;">
                        ${questoes.map((q, idx) => {
                            const isDisc = q.tipo === 'discursiva';
                            const valorQ = getValor(q);
                            const pesoNota = valorTotal > 0 ? (valorQ / valorTotal) * 10 : 0;

                            // 🆕 Badge de valor/peso (vale para MC e discursiva)
                            const valorBadge = `<span title="Equivale a ${pesoNota.toFixed(2)} pontos na nota final (0 a 10)" style="background:#dcfce7;color:#166534;padding:2px 8px;border-radius:10px;font-size:0.7rem;font-weight:600;"><i class="fas fa-star"></i> Valor: ${fmtValor(valorQ)}</span>`;

                            const tipoLabel = isDisc
                                ? `<span style="background:#fef3c7;color:#92400e;padding:2px 8px;border-radius:10px;font-size:0.7rem;font-weight:600;"><i class="fas fa-pen-fancy"></i> Discursiva</span>`
                                : `<span style="background:#e0e7ff;color:#1e3a8a;padding:2px 8px;border-radius:10px;font-size:0.7rem;font-weight:600;"><i class="fas fa-list-ul"></i> Múltipla escolha</span>`;

                            const badges = `<span style="display:inline-flex;gap:6px;flex-wrap:wrap;justify-content:flex-end;">${tipoLabel}${valorBadge}</span>`;

                            if (isDisc) {
                                const chaves = (q.palavrasChave || []).map(p =>
                                    `<span style="display:inline-block;background:#fef3c7;color:#92400e;padding:1px 8px;border-radius:10px;font-size:0.7rem;margin-right:4px;">${esc(p)}</span>`
                                ).join('');

                                return `
                                    <div style="margin-bottom: 15px; padding: 12px; background: #fffbeb; border-radius: 6px; border-left: 3px solid #f59e0b;">
                                        <div style="display: flex; justify-content: space-between; align-items: center; gap: 10px; margin-bottom: 8px;">
                                            <strong>${idx + 1}. ${_paRenderQuestao(q.pergunta)}</strong>
                                            ${badges}
                                        </div>
                                        ${q.respostaEsperada ? `
                                            <details style="margin-top: 8px; font-size: 0.85rem;">
                                                <summary style="cursor:pointer;color:#1e3a8a;font-weight:600;">
                                                    <i class="fas fa-check-double"></i> Ver gabarito esperado
                                                </summary>
                                                <div style="margin-top:6px;padding:10px;background:#fff;border-radius:6px;white-space:pre-wrap;">${_paRenderQuestao(q.respostaEsperada)}</div>
                                            </details>
                                        ` : ''}
                                        ${chaves ? `<div style="margin-top:8px;font-size:0.75rem;color:#6b7280;"><strong>Palavras-chave:</strong> ${chaves}</div>` : ''}
                                        ${q.explicacao ? `<div style="margin-top:8px;font-size:0.8rem;color:#6b7280;"><em>${_paRenderQuestao(q.explicacao)}</em></div>` : ''}
                                    </div>
                                `;
                            }

                            // Múltipla escolha
                            return `
                                <div style="margin-bottom: 15px; padding: 10px; background: #f8f9fa; border-radius: 6px;">
                                    <div style="display: flex; justify-content: space-between; align-items: center; gap: 10px; margin-bottom: 8px;">
                                        <strong>${idx + 1}. ${_paRenderQuestao(q.pergunta)}</strong>
                                        ${badges}
                                    </div>
                                    <div style="margin-top: 8px; font-size: 0.9rem;">
                                        ${(q.opcoes || []).map((opcao, optIdx) => `
                                            <div style="padding: 3px 0; ${optIdx === q.respostaCorreta ? 'color: #198754; font-weight: 500;' : ''}">
                                                ${_paRenderQuestao(opcao)} ${optIdx === q.respostaCorreta ? ' ✓' : ''}
                                            </div>
                                        `).join('')}
                                    </div>
                                    ${q.explicacao ? `<div style="margin-top:8px;font-size:0.8rem;color:#6b7280;"><em>${_paRenderQuestao(q.explicacao)}</em></div>` : ''}
                                </div>
                            `;
                        }).join('')}
                    </div>
                    ` : ''}

                    <div style="margin-top: 20px; padding: 10px; background: #f1f3f4; border-radius: 6px; font-size: 0.7rem; color: #6c757d;">
                        <i class="fas fa-database"></i> ID: ${esc(prova.id)}
                    </div>
                </div>
            `;

            document.getElementById('amModalTitle').innerHTML = `<i class="fas fa-eye"></i> Detalhes da Prova`;
            this.amConfigurarModal({ hideSave: true });
            this.amOpenModal();

        } catch (error) {
            console.error('❌ Erro ao carregar detalhes da prova:', error);
            this.showToast('❌ Erro ao carregar detalhes: ' + error.message, 'error');
        }
    },

    async editarProva(provaId) {
        this.amCriarModal();
        console.log('✏️ Editando prova:', provaId);

        const prova = this.provas.find(p => p.id === provaId);
        if (!prova) {
            this.showToast('❌ Prova não encontrada', 'error');
            return;
        }

        try {
            this.showToast('📝 Carregando dados da prova...', 'info');

            const apiBaseProvas = ('/api/admin' || '/api').replace(/\/admin\/?$/, '');
            const response = await fetch(`${apiBaseProvas}/provas/${provaId}`, {
                headers: { 'Authorization': `Bearer ${localStorage.getItem('auth_token')}` }
            });

            if (!response.ok) {
                throw new Error(`Erro HTTP ${response.status}`);
            }

            const data = await response.json();
            if (!data.success) {
                throw new Error(data.error || 'Erro ao carregar dados da prova');
            }

            const provaCompleta = data.prova || prova;
            const questoes = data.questoes || [];

            // 🆕 Guarda as questões originais em memória (preserva id, tags, imagens, temLatex, valor...)
            // Substitui o <input hidden> com JSON, que quebrava com aspas/&/< no texto.
            this._questoesEdicaoOriginais = JSON.parse(JSON.stringify(questoes));

            const dataLimite = prova.dataLimite ? new Date(prova.dataLimite).toISOString().split('T')[0] : '';
            const horarioInicio = prova.horarioInicio || prova.horaInicio || '08:00';
            const horarioTermino = prova.horarioTermino || prova.horaTermino || '09:30';

            const esc = (s) => String(s ?? '').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
            const escAttr = (s) => String(s ?? '').replace(/&/g,'&amp;').replace(/"/g,'&quot;').replace(/</g,'&lt;').replace(/>/g,'&gt;');

            // 🆕 Valor/peso de cada questão (mesma regra do backend)
            const getValor = (q) => {
                if (q.valor != null && !isNaN(Number(q.valor))) return Number(q.valor);
                return q.tipo === 'discursiva' ? (Number(q.pontuacaoMaxima) || 10) : 1;
            };
            const valorTotalInicial = questoes.reduce((soma, q) => soma + getValor(q), 0);

            // 🆕 Atualiza o "Valor total" ao digitar em qualquer campo de valor (sem precisar de outro método)
            const onInputValor = `(function(){var t=0;document.querySelectorAll('[data-valor-questao]').forEach(function(i){t+=parseFloat(i.value)||0;});var el=document.getElementById('edit_valor_total');if(el)el.textContent=(Math.round(t*100)/100).toString();})()`;

            const selectDificuldade = (idx, atual) => `
                <select id="edit_dificuldade_${idx}"
                    style="width: 100%; padding: 10px 12px; border: 2px solid #e2e8f0; border-radius: 8px; font-size: 0.9rem; box-sizing: border-box; background: white;">
                    <option value="facil" ${atual === 'facil' ? 'selected' : ''}>Fácil</option>
                    <option value="media" ${(!atual || atual === 'media') ? 'selected' : ''}>Média</option>
                    <option value="dificil" ${atual === 'dificil' ? 'selected' : ''}>Difícil</option>
                </select>
            `;

            const modalHtml = `
                <div style="font-family: 'Inter', -apple-system, BlinkMacSystemFont, sans-serif; max-height: 80vh; overflow-y: auto; padding: 5px;">

                    <!-- HEADER -->
                    <div style="background: linear-gradient(135deg, #667eea, #764ba2); margin: -20px -20px 20px -20px; padding: 25px 30px; border-radius: 12px 12px 0 0; color: white;">
                        <div style="display: flex; align-items: center; gap: 15px;">
                            <div style="width: 50px; height: 50px; background: rgba(255,255,255,0.2); border-radius: 12px; display: flex; align-items: center; justify-content: center; font-size: 24px;">
                                <i class="fas fa-pen-fancy"></i>
                            </div>
                            <div>
                                <h2 style="margin: 0; font-size: 1.5rem; font-weight: 600;">✏️ Editando Prova</h2>
                                <p style="margin: 5px 0 0; opacity: 0.9; font-size: 0.9rem;">
                                    <i class="fas fa-file-alt"></i> ${esc(prova.titulo)}
                                </p>
                            </div>
                        </div>
                    </div>

                    <!-- STATUS DA PROVA E INFORMAÇÕES RÁPIDAS -->
                    <div style="display: grid; grid-template-columns: 1fr 1fr 1fr; gap: 15px; margin-bottom: 25px; background: #f8fafc; padding: 15px; border-radius: 12px; border: 1px solid #e2e8f0;">

                        <div style="display: flex; flex-direction: column; justify-content: center;">
                            <label style="display: block; font-size: 0.8rem; color: #64748b; margin-bottom: 5px;">
                                <i class="fas fa-toggle-on" style="margin-right: 5px;"></i>Status da Prova
                            </label>
                            <select id="edit_status_prova" style="width: 100%; padding: 10px 12px; border: 2px solid #e2e8f0; border-radius: 8px; font-size: 0.9rem; font-weight: 600; background: white; cursor: pointer; color: #1e293b; outline: none; transition: border-color 0.2s;" onfocus="this.style.borderColor='#667eea'" onblur="this.style.borderColor='#e2e8f0'">
                                <option value="rascunho" ${(!prova.publicada && !prova.cancelada) ? 'selected' : ''}>📝 Rascunho</option>
                                <option value="publicada" ${(prova.publicada && !prova.cancelada) ? 'selected' : ''}>🟢 Publicada</option>
                                <option value="cancelada" ${(prova.cancelada) ? 'selected' : ''}>🔴 Cancelada</option>
                            </select>
                        </div>

                        <div style="flex: 1; display: flex; align-items: center; gap: 10px;">
                            <div style="width: 40px; height: 40px; background: #e2e8f0; border-radius: 10px; display: flex; align-items: center; justify-content: center; color: #334155;">
                                <i class="fas fa-calendar-alt"></i>
                            </div>
                            <div>
                                <div style="font-size: 0.75rem; color: #64748b;">Data Limite</div>
                                <div style="font-weight: 600;">${prova.dataLimite ? new Date(prova.dataLimite).toLocaleDateString('pt-BR') : 'Não definida'}</div>
                            </div>
                        </div>
                        <div style="flex: 1; display: flex; align-items: center; gap: 10px;">
                            <div style="width: 40px; height: 40px; background: #e2e8f0; border-radius: 10px; display: flex; align-items: center; justify-content: center; color: #334155;">
                                <i class="fas fa-users"></i>
                            </div>
                            <div>
                                <div style="font-size: 0.75rem; color: #64748b;">Realizações</div>
                                <div style="font-weight: 600;">${prova.totalParticipantes || 0} alunos</div>
                            </div>
                        </div>
                    </div>

                    <!-- SEÇÃO 1: INFORMAÇÕES BÁSICAS -->
                    <div style="margin-bottom: 30px;">
                        <h3 style="display: flex; align-items: center; gap: 8px; font-size: 1rem; color: #334155; margin: 0 0 15px 0; padding-bottom: 8px; border-bottom: 2px solid #e2e8f0;">
                            <i class="fas fa-info-circle" style="color: #667eea;"></i>
                            Informações Básicas
                        </h3>

                        <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 15px;">
                            <div style="background: #f8fafc; padding: 15px; border-radius: 10px;">
                                <label style="display: block; font-size: 0.8rem; color: #64748b; margin-bottom: 5px;">
                                    <i class="fas fa-heading" style="margin-right: 5px;"></i>Título da Prova
                                </label>
                                <input type="text" id="edit_titulo" value="${escAttr(prova.titulo || '')}"
                                    style="width: 100%; padding: 10px 12px; border: 2px solid #e2e8f0; border-radius: 8px; font-size: 0.9rem; transition: all 0.3s; box-sizing: border-box;">
                            </div>

                            <div style="background: #f8fafc; padding: 15px; border-radius: 10px;">
                                <label style="display: block; font-size: 0.8rem; color: #64748b; margin-bottom: 5px;">
                                    <i class="fas fa-align-left" style="margin-right: 5px;"></i>Conteúdo / Tema
                                </label>
                                <input type="text" id="edit_conteudo" value="${escAttr(prova.conteudo || '')}"
                                    style="width: 100%; padding: 10px 12px; border: 2px solid #e2e8f0; border-radius: 8px; font-size: 0.9rem; box-sizing: border-box;">
                            </div>

                            <div style="background: #f8fafc; padding: 15px; border-radius: 10px;">
                                <label style="display: block; font-size: 0.8rem; color: #64748b; margin-bottom: 5px;">
                                    <i class="fas fa-calendar" style="margin-right: 5px;"></i>Data Limite
                                </label>
                                <input type="date" id="edit_dataLimite" value="${dataLimite}"
                                    style="width: 100%; padding: 10px 12px; border: 2px solid #e2e8f0; border-radius: 8px; font-size: 0.9rem; box-sizing: border-box;">
                            </div>

                            <div style="background: #f8fafc; padding: 15px; border-radius: 10px;">
                                <label style="display: block; font-size: 0.8rem; color: #64748b; margin-bottom: 5px;">
                                    <i class="fas fa-clock" style="margin-right: 5px;"></i>Duração (minutos)
                                </label>
                                <input type="number" id="edit_duracao" value="${prova.duracaoMinutos || 60}" min="5" max="300"
                                    style="width: 100%; padding: 10px 12px; border: 2px solid #e2e8f0; border-radius: 8px; font-size: 0.9rem; box-sizing: border-box;">
                            </div>
                        </div>
                    </div>

                    <!-- HORÁRIOS -->
                    <div style="margin-bottom: 30px;">
                        <h3 style="display: flex; align-items: center; gap: 8px; font-size: 1rem; color: #334155; margin: 0 0 15px 0; padding-bottom: 8px; border-bottom: 2px solid #e2e8f0;">
                            <i class="fas fa-clock" style="color: #667eea;"></i>
                            Horários da Prova
                        </h3>

                        <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 20px;">
                            <div style="background: linear-gradient(135deg, #f0f9ff, #e6f0ff); padding: 20px; border-radius: 12px; border: 1px solid #b3d9ff;">
                                <div style="display: flex; align-items: center; gap: 12px; margin-bottom: 15px;">
                                    <div style="width: 45px; height: 45px; background: #3b82f6; border-radius: 12px; display: flex; align-items: center; justify-content: center; color: white; font-size: 20px;">
                                        <i class="fas fa-play"></i>
                                    </div>
                                    <div>
                                        <h4 style="margin: 0; font-size: 0.95rem; color: #1e293b;">Horário de Início</h4>
                                        <p style="margin: 2px 0 0; font-size: 0.75rem; color: #64748b;">Quando os alunos podem começar</p>
                                    </div>
                                </div>
                                <input type="time" id="edit_horario_inicio" value="${horarioInicio}"
                                    style="width: 100%; padding: 12px; border: 2px solid #e2e8f0; border-radius: 10px; font-size: 1rem; font-family: monospace; text-align: center; box-sizing: border-box;">
                            </div>

                            <div style="background: linear-gradient(135deg, #fef2f2, #fee2e2); padding: 20px; border-radius: 12px; border: 1px solid #fecaca;">
                                <div style="display: flex; align-items: center; gap: 12px; margin-bottom: 15px;">
                                    <div style="width: 45px; height: 45px; background: #ef4444; border-radius: 12px; display: flex; align-items: center; justify-content: center; color: white; font-size: 20px;">
                                        <i class="fas fa-stop"></i>
                                    </div>
                                    <div>
                                        <h4 style="margin: 0; font-size: 0.95rem; color: #1e293b;">Horário de Término</h4>
                                        <p style="margin: 2px 0 0; font-size: 0.75rem; color: #64748b;">Quando a prova será encerrada</p>
                                    </div>
                                </div>
                                <input type="time" id="edit_horario_termino" value="${horarioTermino}"
                                    style="width: 100%; padding: 12px; border: 2px solid #e2e8f0; border-radius: 10px; font-size: 1rem; font-family: monospace; text-align: center; box-sizing: border-box;">
                            </div>
                        </div>

                        <div style="margin-top: 20px; background: #f8fafc; border-radius: 12px; padding: 15px; display: flex; align-items: center; gap: 15px; border: 1px dashed #94a3b8;">
                            <div style="width: 40px; height: 40px; background: #e2e8f0; border-radius: 10px; display: flex; align-items: center; justify-content: center; color: #475569;">
                                <i class="fas fa-hourglass-half"></i>
                            </div>
                            <div style="flex: 1;">
                                <div style="font-size: 0.75rem; color: #64748b;">Duração da Prova</div>
                                <div style="font-size: 1.2rem; font-weight: 600; color: #1e293b;" id="duracao_calculada_edit">
                                    ${this.calcularDuracaoTexto(horarioInicio, horarioTermino)}
                                </div>
                            </div>
                        </div>
                    </div>

                    <!-- SEÇÃO 2: QUESTÕES (MC + DISCURSIVAS) -->
                    <div style="margin-bottom: 20px;">
                        <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 15px; gap: 10px; flex-wrap: wrap;">
                            <h3 style="display: flex; align-items: center; gap: 8px; font-size: 1rem; color: #334155; margin: 0;">
                                <i class="fas fa-list" style="color: #667eea;"></i>
                                Questões (${questoes.length})
                            </h3>
                            <div style="display: flex; gap: 8px; align-items: center; flex-wrap: wrap;">
                                <span style="background: #dcfce7; color: #166534; padding: 4px 12px; border-radius: 30px; font-size: 0.75rem; font-weight: 600;">
                                    <i class="fas fa-star"></i> Valor total: <span id="edit_valor_total">${Math.round(valorTotalInicial * 100) / 100}</span>
                                </span>
                                <span style="background: #e2e8f0; padding: 4px 12px; border-radius: 30px; font-size: 0.75rem; color: #475569;">
                                    <i class="fas fa-pencil-alt"></i> Edite as questões abaixo
                                </span>
                            </div>
                        </div>

                        <div style="display: flex; flex-direction: column; gap: 15px;">
                            ${questoes.map((q, idx) => {
                                const isDisc = q.tipo === 'discursiva';
                                const valorQ = getValor(q);

                                // ============ DISCURSIVA ============
                                if (isDisc) {
                                    return `
                                        <div class="questao-edit-disc" data-index="${idx}" style="background: #fffbeb; border: 1px solid #fde68a; border-radius: 12px; overflow: hidden; box-shadow: 0 2px 4px rgba(0,0,0,0.02);">
                                            <div style="background: linear-gradient(90deg, #fef3c7, #fde68a); padding: 12px 15px; border-bottom: 1px solid #fde68a; display: flex; justify-content: space-between; align-items: center;">
                                                <div style="display: flex; align-items: center; gap: 10px;">
                                                    <span style="background: #f59e0b; color: white; width: 28px; height: 28px; display: flex; align-items: center; justify-content: center; border-radius: 8px; font-weight: 600; font-size: 0.85rem;">
                                                        ${idx + 1}
                                                    </span>
                                                    <span style="font-weight: 600; color: #92400e;">
                                                        <i class="fas fa-pen-fancy"></i> Discursiva
                                                    </span>
                                                </div>
                                            </div>

                                            <div style="padding: 15px;">
                                                <div style="margin-bottom: 15px;">
                                                    <label style="display: block; font-size: 0.8rem; color: #64748b; margin-bottom: 5px;">
                                                        <i class="fas fa-question-circle"></i> Pergunta
                                                    </label>
                                                    <div id="<built-in function id>" contenteditable="true"
                                                    style="width: 100%; min-height: 60px; max-height: 420px; overflow-y: auto; padding: 10px 12px; border: 2px solid #e2e8f0; border-radius: 8px; font-size: 0.9rem; line-height: 1.4; box-sizing: border-box; background: white; outline: none;">${_paRenderQuestao(q.pergunta || '')}</div>
                                                </div>

                                                <div style="display: grid; grid-template-columns: 1fr 1fr 1fr; gap: 15px; margin-bottom: 15px;">
                                                    <div>
                                                        <label style="display: block; font-size: 0.8rem; color: #64748b; margin-bottom: 5px;">
                                                            <i class="fas fa-star"></i> Valor/Peso da questão
                                                        </label>
                                                        <input type="number" id="edit_valor_${idx}" data-valor-questao="1"
                                                            min="0.1" max="100" step="0.1" value="${valorQ}"
                                                            oninput="${onInputValor}"
                                                            style="width: 100%; padding: 10px 12px; border: 2px solid #e2e8f0; border-radius: 8px; font-size: 0.9rem; font-weight: 600; box-sizing: border-box;">
                                                        <small style="color: #6b7280; font-size: 0.72rem;">Também é a pontuação máxima da correção.</small>
                                                    </div>
                                                    <div>
                                                        <label style="display: block; font-size: 0.8rem; color: #64748b; margin-bottom: 5px;">
                                                            <i class="fas fa-align-left"></i> Linhas p/ resposta
                                                        </label>
                                                        <input type="number" id="edit_disc_linhas_${idx}"
                                                            min="3" max="30" value="${q.linhasResposta || 8}"
                                                            style="width: 100%; padding: 10px 12px; border: 2px solid #e2e8f0; border-radius: 8px; font-size: 0.9rem; box-sizing: border-box;">
                                                    </div>
                                                    <div>
                                                        <label style="display: block; font-size: 0.8rem; color: #64748b; margin-bottom: 5px;">
                                                            <i class="fas fa-chart-line"></i> Dificuldade
                                                        </label>
                                                        ${selectDificuldade(idx, q.dificuldade)}
                                                    </div>
                                                </div>

                                                <div style="margin-bottom: 15px;">
                                                    <label style="display: block; font-size: 0.8rem; color: #64748b; margin-bottom: 5px;">
                                                        <i class="fas fa-check-double"></i> Resposta esperada (gabarito)
                                                    </label>
                                                    <textarea id="edit_disc_resposta_${idx}" rows="3"
                                                        style="width: 100%; padding: 10px 12px; border: 2px solid #e2e8f0; border-radius: 8px; font-size: 0.85rem; resize: vertical; box-sizing: border-box; background: #fefce8;">${esc(q.respostaEsperada || '')}</textarea>
                                                </div>

                                                <div style="margin-bottom: 15px;">
                                                    <label style="display: block; font-size: 0.8rem; color: #64748b; margin-bottom: 5px;">
                                                        <i class="fas fa-tags"></i> Palavras-chave (separadas por vírgula)
                                                    </label>
                                                    <input type="text" id="edit_disc_chaves_${idx}"
                                                        value="${escAttr((q.palavrasChave || []).join(', '))}"
                                                        placeholder="Ex: fotossíntese, clorofila, luz solar"
                                                        style="width: 100%; padding: 10px 12px; border: 2px solid #e2e8f0; border-radius: 8px; font-size: 0.85rem; box-sizing: border-box;">
                                                </div>

                                                <div>
                                                    <label style="display: block; font-size: 0.8rem; color: #64748b; margin-bottom: 5px;">
                                                        <i class="fas fa-lightbulb"></i> Explicação (opcional)
                                                    </label>
                                                    <textarea id="edit_disc_explicacao_${idx}" rows="2"
                                                        style="width: 100%; padding: 10px 12px; border: 2px solid #e2e8f0; border-radius: 8px; font-size: 0.85rem; resize: vertical; box-sizing: border-box; background: #faf9fe;">${esc(q.explicacao || '')}</textarea>
                                                </div>
                                            </div>
                                        </div>
                                    `;
                                }

                                // ============ MÚLTIPLA ESCOLHA ============
                                const opcoes = q.opcoes || ['', '', '', '', ''];
                                return `
                                    <div class="questao-edit-mc" data-index="${idx}" style="background: white; border: 1px solid #e2e8f0; border-radius: 12px; overflow: hidden; box-shadow: 0 2px 4px rgba(0,0,0,0.02);">
                                        <div style="background: linear-gradient(90deg, #f8fafc, #f1f5f9); padding: 12px 15px; border-bottom: 1px solid #e2e8f0; display: flex; justify-content: space-between; align-items: center;">
                                            <div style="display: flex; align-items: center; gap: 10px;">
                                                <span style="background: #667eea; color: white; width: 28px; height: 28px; display: flex; align-items: center; justify-content: center; border-radius: 8px; font-weight: 600; font-size: 0.85rem;">
                                                    ${idx + 1}
                                                </span>
                                                <span style="font-weight: 600; color: #1e293b;">
                                                    <i class="fas fa-list-ul"></i> Múltipla escolha
                                                </span>
                                            </div>
                                        </div>

                                        <div style="padding: 15px;">
                                            <div style="margin-bottom: 15px;">
                                                <label style="display: block; font-size: 0.8rem; color: #64748b; margin-bottom: 5px;">
                                                    <i class="fas fa-question-circle"></i> Pergunta
                                                </label>
                                                <div id="<built-in function id>" contenteditable="true"
                                                    style="width: 100%; min-height: 48px; max-height: 420px; overflow-y: auto; padding: 10px 12px; border: 2px solid #e2e8f0; border-radius: 8px; font-size: 0.9rem; line-height: 1.4; box-sizing: border-box; background: white; outline: none;">${_paRenderQuestao(q.pergunta || '')}</div>
                                            </div>

                                            <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 15px; margin-bottom: 15px;">
                                                <div>
                                                    <label style="display: block; font-size: 0.8rem; color: #64748b; margin-bottom: 5px;">
                                                        <i class="fas fa-star"></i> Valor/Peso da questão
                                                    </label>
                                                    <input type="number" id="edit_valor_${idx}" data-valor-questao="1"
                                                        min="0.1" max="100" step="0.1" value="${valorQ}"
                                                        oninput="${onInputValor}"
                                                        style="width: 100%; padding: 10px 12px; border: 2px solid #e2e8f0; border-radius: 8px; font-size: 0.9rem; font-weight: 600; box-sizing: border-box;">
                                                    <small style="color: #6b7280; font-size: 0.72rem;">A nota final é proporcional à soma dos valores.</small>
                                                </div>
                                                <div>
                                                    <label style="display: block; font-size: 0.8rem; color: #64748b; margin-bottom: 5px;">
                                                        <i class="fas fa-chart-line"></i> Dificuldade
                                                    </label>
                                                    ${selectDificuldade(idx, q.dificuldade)}
                                                </div>
                                            </div>

                                            <div style="margin-bottom: 15px;">
                                                <label style="display: block; font-size: 0.8rem; color: #64748b; margin-bottom: 8px;">
                                                    <i class="fas fa-list-ul"></i> Alternativas
                                                </label>
                                                <div style="display: flex; flex-direction: column; gap: 8px;">
                                                    ${opcoes.map((opcao, optIdx) => {
                                                        const letra = String.fromCharCode(65 + optIdx);
                                                        const isCorreta = optIdx === q.respostaCorreta;
                                                        return `
                                                        <div style="display: flex; gap: 10px; align-items: center; background: ${isCorreta ? '#f0f9ff' : '#f8fafc'}; padding: 8px; border-radius: 8px; border: 2px solid ${isCorreta ? '#667eea' : 'transparent'};">
                                                            <span style="font-weight: 600; min-width: 30px; color: ${isCorreta ? '#667eea' : '#64748b'};">${letra})</span>
                                                            <input type="text" id="edit_opcao_${idx}_${optIdx}" value="${escAttr(opcao)}"
                                                                style="flex: 1; padding: 8px 10px; border: 1px solid #e2e8f0; border-radius: 6px; font-size: 0.85rem; box-sizing: border-box;">
                                                            <div style="display: flex; align-items: center; gap: 5px;">
                                                                <input type="radio" name="resposta_correta_${idx}" value="${optIdx}" ${isCorreta ? 'checked' : ''}
                                                                    onchange="adminSimples.marcarRespostaCorreta(${idx}, ${optIdx})" style="cursor: pointer;">
                                                                <span style="font-size: 0.7rem; color: #64748b;">Correta</span>
                                                            </div>
                                                        </div>
                                                    `}).join('')}
                                                </div>
                                            </div>

                                            <div>
                                                <label style="display: block; font-size: 0.8rem; color: #64748b; margin-bottom: 5px;">
                                                    <i class="fas fa-lightbulb"></i> Explicação (opcional)
                                                </label>
                                                <textarea id="edit_explicacao_${idx}" rows="2"
                                                    style="width: 100%; padding: 10px 12px; border: 2px solid #e2e8f0; border-radius: 8px; font-size: 0.85rem; resize: vertical; box-sizing: border-box; background: #faf9fe;">${esc(q.explicacao || '')}</textarea>
                                            </div>
                                        </div>
                                    </div>
                                `;
                            }).join('')}
                        </div>
                    </div>

                    <div style="background: #f0f9ff; border-left: 4px solid #667eea; padding: 12px 15px; border-radius: 8px; margin: 20px 0; display: flex; align-items: center; gap: 10px;">
                        <i class="fas fa-info-circle" style="color: #667eea; font-size: 1.2rem;"></i>
                        <div style="font-size: 0.85rem; color: #334155;">
                            <strong>Importante:</strong> As alterações serão salvas apenas quando você clicar em "Salvar Alterações".
                        </div>
                    </div>
                </div>
            `;

            document.getElementById('amModalBody').innerHTML = modalHtml;
            document.getElementById('amModalTitle').innerHTML = '<i class="fas fa-edit"></i> Editor de Prova';

            this.amConfigurarModal({ saveText: '💾 Salvar Alterações', onSave: () => this.salvarEdicaoProva(provaId, questoes.length) });

            setTimeout(() => {
                const inicioInput = document.getElementById('edit_horario_inicio');
                const terminoInput = document.getElementById('edit_horario_termino');
                if (inicioInput && terminoInput) {
                    inicioInput.addEventListener('change', () => this.atualizarDuracaoEdit());
                    terminoInput.addEventListener('change', () => this.atualizarDuracaoEdit());
                }
            }, 500);

            this.amOpenModal();

        } catch (error) {
            console.error('❌ Erro ao editar prova:', error);
            this.showToast('❌ ' + error.message, 'error');
        }
    },

    async salvarEdicaoProva(provaId, totalQuestoes) {
        try {
            this.showToast('💾 Salvando alterações...', 'info');

            // Coletar dados básicos
            const titulo = document.getElementById('edit_titulo')?.value;
            const conteudo = document.getElementById('edit_conteudo')?.value;
            const dataLimiteStr = document.getElementById('edit_dataLimite')?.value;
            const horarioInicio = document.getElementById('edit_horario_inicio')?.value;
            const horarioTermino = document.getElementById('edit_horario_termino')?.value;
            const duracaoMinutos = parseInt(document.getElementById('edit_duracao')?.value) || 60;

            // Status selecionado
            const selectStatus = document.getElementById('edit_status_prova') || document.getElementById('edit-status');
            const statusSelecionado = selectStatus ? selectStatus.value : 'rascunho';

            // Data limite no formato ISO sem timezone (America/Sao_Paulo)
            let dataLimiteComHorario = null;
            if (dataLimiteStr && horarioTermino) {
                dataLimiteComHorario = `${dataLimiteStr}T${horarioTermino}:00`;
                console.log('📅 Data limite (São Paulo):', dataLimiteComHorario);
            } else if (dataLimiteStr) {
                dataLimiteComHorario = `${dataLimiteStr}T23:59:59`;
            }

            // 🆕 Questões originais guardadas em memória pelo editarProva()
            // (têm id, tags, imagens, temLatex... que não aparecem no formulário)
            const questoesOriginais = Array.isArray(this._questoesEdicaoOriginais)
                ? this._questoesEdicaoOriginais
                : [];

            const dados = {
                titulo,
                conteudo,
                dataLimite: dataLimiteComHorario,
                horarioInicio,
                horarioTermino,
                duracaoMinutos,
                questoes: [],
                timezone: 'America/Sao_Paulo',
                usarHorarioLocal: true,
                publicada: (statusSelecionado === 'publicada'),
                cancelada: (statusSelecionado === 'cancelada')
            };

            // ============ COLETA DE QUESTÕES (MC + DISCURSIVAS) ============
            for (let i = 0; i < totalQuestoes; i++) {
                const original = questoesOriginais[i] || {};
                const isDisc = original.tipo === 'discursiva'
                    || !!document.getElementById(`edit_disc_pergunta_${i}`);

                // 🆕 VALOR/PESO — igual ao editor-questoes.js (> 0 e <= 100)
                const valor = parseFloat(document.getElementById(`edit_valor_${i}`)?.value);
                if (isNaN(valor) || valor <= 0 || valor > 100) {
                    this.showToast(`❌ Questão ${i + 1}: valor/peso inválido (use entre 0,1 e 100).`, 'error');
                    return;
                }

                // 🆕 Campos que não aparecem no formulário, mas precisam ser preservados
                // (o GET devolve "id"; o PUT usa "_id" para manter o vínculo com as correções)
                const idOriginal = original._id || original.id;
                const preservados = {
                    tags: Array.isArray(original.tags) ? original.tags : [],
                    imagens: Array.isArray(original.imagens) ? original.imagens : [],
                    temLatex: !!original.temLatex
                };
                if (idOriginal && !String(idOriginal).startsWith('temp-')) {
                    preservados._id = idOriginal;
                }

                const dificuldade = document.getElementById(`edit_dificuldade_${i}`)?.value
                    || original.dificuldade
                    || 'media';

                // ---------- DISCURSIVA ----------
                if (isDisc) {
                    const pergunta = _paLerCampoRico(document.getElementById(`edit_disc_pergunta_${i}`));
                    let linhasResposta = parseInt(
                        document.getElementById(`edit_disc_linhas_${i}`)?.value
                    );
                    if (isNaN(linhasResposta)) linhasResposta = 8;
                    linhasResposta = Math.max(3, Math.min(30, linhasResposta));

                    const respostaEsperada = document.getElementById(`edit_disc_resposta_${i}`)?.value || '';
                    const chavesRaw = document.getElementById(`edit_disc_chaves_${i}`)?.value || '';
                    const palavrasChave = chavesRaw
                        .split(',')
                        .map(s => s.trim())
                        .filter(Boolean);
                    const explicacao = document.getElementById(`edit_disc_explicacao_${i}`)?.value || '';

                    dados.questoes.push({
                        ...preservados,
                        tipo: 'discursiva',
                        pergunta,
                        respostaEsperada,
                        palavrasChave,
                        valor,
                        pontuacaoMaxima: valor, // mesma regra do professor: pontuação máxima = valor
                        linhasResposta,
                        explicacao,
                        dificuldade
                    });
                    continue;
                }

                // ---------- MÚLTIPLA ESCOLHA ----------
                const pergunta = _paLerCampoRico(document.getElementById(`edit_pergunta_${i}`));
                const explicacao = document.getElementById(`edit_explicacao_${i}`)?.value || '';

                let respostaCorretaOriginal = 0;
                const radios = document.getElementsByName(`resposta_correta_${i}`);
                for (const r of radios) {
                    if (r.checked) {
                        respostaCorretaOriginal = parseInt(r.value);
                        break;
                    }
                }

                // 🆕 Ao descartar alternativas vazias, o índice da correta precisa acompanhar
                const opcoes = [];
                let respostaCorreta = -1;
                for (let j = 0; j < 5; j++) {
                    const el = document.getElementById(`edit_opcao_${i}_${j}`);
                    if (!el) continue;
                    const texto = (el.value || '').trim();
                    if (!texto) continue;
                    if (j === respostaCorretaOriginal) respostaCorreta = opcoes.length;
                    opcoes.push(texto);
                }

                if (opcoes.length < 2) {
                    this.showToast(`❌ Questão ${i + 1}: precisa de pelo menos 2 alternativas preenchidas.`, 'error');
                    return;
                }
                if (respostaCorreta === -1) {
                    this.showToast(`❌ Questão ${i + 1}: a alternativa marcada como correta está vazia.`, 'error');
                    return;
                }

                dados.questoes.push({
                    ...preservados,
                    tipo: 'multipla_escolha',
                    pergunta,
                    opcoes,
                    respostaCorreta,
                    valor,
                    explicacao,
                    dificuldade
                });
            }

            // Recalcula flags de discursiva
            const totalDiscursivas = dados.questoes.filter(q => q.tipo === 'discursiva').length;
            dados.temDiscursivas = totalDiscursivas > 0;
            dados.quantidadeQuestoes = dados.questoes.length;

            console.log('📤 Enviando dados (com status e valores):', {
                titulo: dados.titulo,
                status: statusSelecionado,
                publicada: dados.publicada,
                cancelada: dados.cancelada,
                dataLimite: dados.dataLimite,
                totalQuestoes: dados.questoes.length,
                totalDiscursivas,
                valores: dados.questoes.map(q => q.valor).join(', ')
            });

            // URL CORRETA: /api/provas/:id
            const apiBaseProvas = ('/api/admin' || '/api').replace(/\/admin\/?$/, '');

            const response = await fetch(`${apiBaseProvas}/provas/${provaId}`, {
                method: 'PUT',
                headers: {
                    'Authorization': `Bearer ${localStorage.getItem('auth_token')}`,
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify(dados)
            });

            // Validação de content-type antes de .json()
            const contentType = response.headers.get('content-type') || '';
            if (!contentType.includes('application/json')) {
                const text = await response.text();
                console.error('❌ Resposta não é JSON:', text.substring(0, 200));
                throw new Error(`Servidor respondeu ${response.status} (${contentType || 'sem content-type'})`);
            }

            const data = await response.json();

            if (!response.ok || !data.success) {
                throw new Error(data.error || `Erro HTTP ${response.status}`);
            }

            this._questoesEdicaoOriginais = null;

            this.showToast('✅ Prova atualizada com sucesso!', 'success');
            this.amCloseModal();

            // Recarrega a lista
            await this.loadProvas(true);

        } catch (error) {
            console.error('❌ Erro ao salvar prova:', error);
            this.showToast('❌ ' + error.message, 'error');
        }
    },

    async adiarProva(provaId) {
        this.amCriarModal();
        console.log('📅 adiarProva chamado com ID:', provaId);
        
        // Buscar a prova na lista
        const prova = this.provas.find(p => p.id === provaId || p._id === provaId);
        if (!prova) {
            this.showToast('❌ Prova não encontrada', 'error');
            return;
        }
        
        if (!prova.publicada) {
            this.showToast('❌ Apenas provas publicadas podem ser adiadas', 'error');
            return;
        }
        
        if (prova.cancelada) {
            this.showToast('❌ Não é possível adiar uma prova cancelada', 'error');
            return;
        }
        
        // Formatar data atual para o input date
        const dataAtual = prova.dataLimite ? new Date(prova.dataLimite).toISOString().split('T')[0] : '';
        const hoje = new Date().toISOString().split('T')[0];
        
        // Extrair horário de término atual
        const horarioTerminoAtual = prova.horarioTermino || prova.horaTermino || '23:59';
        
        // Criar o HTML do modal
        const html = `
            <div style="padding: 20px;">
                <div style="background: #f8f9fa; padding: 15px; border-radius: 8px; margin-bottom: 20px;">
                    <p><strong>Prova:</strong> ${prova.titulo}</p>
                    <p><strong>Data limite atual:</strong> ${prova.dataLimite ? new Date(prova.dataLimite).toLocaleDateString('pt-BR') : 'Não definida'}</p>
                    <p><strong>Horário atual:</strong> ${horarioTerminoAtual}</p>
                </div>
                
                <div class="form-group" style="margin-bottom: 15px;">
                    <label style="display: block; margin-bottom: 5px; font-weight: 600;">Nova data limite</label>
                    <input type="date" id="novaDataLimite" class="form-control" value="${dataAtual}" min="${hoje}" 
                        style="width: 100%; padding: 10px; border: 2px solid #dee2e6; border-radius: 8px;" required>
                    <small style="color: #6c757d;">Escolha a nova data de encerramento</small>
                </div>
                
                <div class="form-group" style="margin-bottom: 15px;">
                    <label style="display: block; margin-bottom: 5px; font-weight: 600;">Novo horário de término</label>
                    <input type="time" id="novoHorarioTermino" class="form-control" value="${horarioTerminoAtual}" 
                        style="width: 100%; padding: 10px; border: 2px solid #dee2e6; border-radius: 8px;">
                    <small style="color: #6c757d;">Horário em que a prova será encerrada</small>
                </div>
                
                <div class="form-group" style="margin-bottom: 15px;">
                    <label style="display: block; margin-bottom: 5px; font-weight: 600;">Justificativa (opcional)</label>
                    <input type="text" id="justificativaAdiamento" class="form-control" placeholder="Motivo do adiamento..." 
                        style="width: 100%; padding: 10px; border: 2px solid #dee2e6; border-radius: 8px;">
                    <small style="color: #6c757d;">Informe o motivo para os alunos</small>
                </div>
                
                <div style="background: #e7f3ff; border-left: 4px solid #0d6efd; padding: 15px; border-radius: 8px; margin-top: 20px; display: flex; align-items: center; gap: 10px;">
                    <i class="fas fa-info-circle" style="color: #0d6efd; font-size: 18px;"></i>
                    <div style="color: #084298; font-size: 13px;">
                        <strong>Notificação:</strong> Os alunos serão notificados sobre a nova data e horário.
                    </div>
                </div>
            </div>
        `;
        
        // 🔥 CORREÇÃO: usar openModal em vez de abrirModal
        document.getElementById('amModalTitle').innerHTML = '📅 Adiar Prova';
        document.getElementById('amModalBody').innerHTML = html;
        this.amConfigurarModal({ saveText: '💾 Confirmar Adiamento', onSave: () => this.confirmarAdiamento(provaId) });
        
        this.amOpenModal(); // <-- MUDANÇA AQUI!
    },

    async confirmarAdiamento(provaId) {
        const novaData = document.getElementById('novaDataLimite')?.value;
        const novoHorario = document.getElementById('novoHorarioTermino')?.value;
        const justificativa = document.getElementById('justificativaAdiamento')?.value;
        
        if (!novaData) {
            this.showToast('❌ Selecione uma nova data', 'error');
            return;
        }
        
        try {
            this.showToast('📅 Adiando prova...', 'info');
            
            // Buscar a prova completa
            const token = localStorage.getItem('auth_token');
            
            // Buscar dados completos da prova (para pegar professor e turma)
            const responseProva = await fetch(`/api/provas/${provaId}`, {
                headers: { 'Authorization': `Bearer ${token}` }
            });
            
            const dataProva = await responseProva.json();
            const prova = dataProva.success ? dataProva.prova : null;
            
            if (!prova) {
                throw new Error('Prova não encontrada');
            }
            
            // Construir nova data com horário
            const novaDataLimite = `${novaData}T${novoHorario || '23:59'}:00`;
            const dataFormatada = new Date(novaDataLimite).toLocaleString('pt-BR', {
                day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit'
            });
            
            // Atualizar a prova via API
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
                // ===== NOTIFICAR PROFESSOR =====
                if (prova.userId) {
                    const professorNome = prova.professor?.nome || 'Professor';
                    
                    // Notificação no sistema para o professor
                    await fetch('/api/notificacoes', {
                        method: 'POST',
                        headers: {
                            'Authorization': `Bearer ${token}`,
                            'Content-Type': 'application/json'
                        },
                        body: JSON.stringify({
                            usuarioId: prova.userId,
                            tipo: 'sistema',
                            titulo: '📅 Prova Adiada',
                            mensagem: `A prova "${prova.titulo}" foi adiada para ${dataFormatada}. ${justificativa ? `Motivo: ${justificativa}` : ''}`,
                            icone: '📅',
                            cor: '#e67e22',
                            link: `/adminSimples.html?prova=${provaId}`,
                            prioridade: 3,
                            dados: {
                                provaId: provaId,
                                provaTitulo: prova.titulo,
                                novaData: novaDataLimite,
                                justificativa: justificativa,
                                tipo: 'adiamento'
                            }
                        })
                    });
                    
                    // Push para o professor
                    await this.enviarPushParaUsuario(
                        prova.userId,
                        '📅 Prova Adiada',
                        `A prova "${prova.titulo}" foi adiada para ${dataFormatada}`,
                        {
                            tipo: 'adiamento',
                            provaId: provaId,
                            novaData: novaDataLimite
                        }
                    );
                    
                    console.log('✅ Professor notificado sobre adiamento');
                }
                
                // ===== NOTIFICAR ALUNOS DA TURMA =====
                if (prova.turmaId && prova.turmaId.alunos && prova.turmaId.alunos.length > 0) {
                    const alunos = prova.turmaId.alunos;
                    console.log(`📢 Notificando ${alunos.length} alunos sobre adiamento...`);
                    
                    let notificacoesEnviadas = 0;
                    
                    for (const alunoId of alunos) {
                        try {
                            // Notificação no sistema para cada aluno
                            await fetch('/api/notificacoes', {
                                method: 'POST',
                                headers: {
                                    'Authorization': `Bearer ${token}`,
                                    'Content-Type': 'application/json'
                                },
                                body: JSON.stringify({
                                    usuarioId: alunoId,
                                    tipo: 'sistema',
                                    titulo: '📅 Prova Adiada',
                                    mensagem: `A prova "${prova.titulo}" foi adiada para ${dataFormatada}. ${justificativa ? `Motivo: ${justificativa}` : 'Verifique o novo prazo.'}`,
                                    icone: '📅',
                                    cor: '#e67e22',
                                    link: `/aluno.html`,
                                    prioridade: 3,
                                    dados: {
                                        provaId: provaId,
                                        provaTitulo: prova.titulo,
                                        novaData: novaDataLimite,
                                        tipo: 'adiamento'
                                    }
                                })
                            });
                            
                            // Push para o aluno
                            await this.enviarPushParaUsuario(
                                alunoId,
                                '📅 Prova Adiada',
                                `A prova "${prova.titulo}" foi adiada para ${dataFormatada}`,
                                {
                                    tipo: 'adiamento',
                                    provaId: provaId,
                                    novaData: novaDataLimite
                                }
                            );
                            
                            notificacoesEnviadas++;
                            
                        } catch (alunoError) {
                            console.error(`Erro ao notificar aluno ${alunoId}:`, alunoError);
                        }
                    }
                    
                    console.log(`✅ ${notificacoesEnviadas} alunos notificados sobre adiamento`);
                }
                
                this.showToast('✅ Data limite atualizada com sucesso!', 'success');
                this.amCloseModal();
                
                // Recarregar a lista de provas
                await this.loadProvas();
                
                // Mostrar mensagem detalhada
                setTimeout(() => {
                    this.showToast(`📅 Nova data: ${dataFormatada}`, 'info');
                }, 1500);
                
            } else {
                throw new Error(data.error || 'Erro ao adiar prova');
            }
            
        } catch (error) {
            console.error('❌ Erro ao adiar prova:', error);
            this.showToast('❌ ' + error.message, 'error');
        }
    },

    async excluirProva(provaId) {
        const prova = this.provas.find(p => p.id === provaId);
        if (!prova) return;

        const confirmar = await this.confirmar(
            `Excluir prova ${prova.titulo}?`,
            `Esta ação não pode ser desfeita. Todos os resultados associados também serão excluídos.`
        );

        if (!confirmar) return;

        try {
            this.showToast('Excluindo prova...', 'info');

            const response = await fetch(`/api/professor/provas/${provaId}`, {
                method: 'DELETE',
                headers: { 'Authorization': `Bearer ${localStorage.getItem('auth_token')}` }
            });

            const data = await response.json();

            if (data.success) {
                this.showToast('Prova excluída com sucesso!', 'success');
                this.loadProvas();
                this.carregarDadosReais?.();
            } else {
                throw new Error(data.error || 'Erro ao excluir prova');
            }

        } catch (error) {
            console.error('Erro ao excluir prova:', error);
            this.showToast('Erro: ' + error.message, 'error');
        }
    },

    async abrirModalLiberarNotas(provaId, provaTitulo) {
        try {
            console.log(`🔓 Admin abrindo modal de liberação de notas: ${provaId}`);

            const token = localStorage.getItem('auth_token');
            if (!token) {
                this.showToast('❌ Sessão expirada', 'error');
                return;
            }

            let modal = document.getElementById('modalLiberarNotasAdmin');
            if (!modal) {
                modal = document.createElement('div');
                modal.id = 'modalLiberarNotasAdmin';
                modal.style.cssText = `
                    display: none;
                    position: fixed;
                    top: 0; left: 0;
                    width: 100%; height: 100%;
                    background: rgba(0,0,0,0.6);
                    z-index: 100000;
                    align-items: center;
                    justify-content: center;
                    padding: 20px;
                    box-sizing: border-box;
                `;
                document.body.appendChild(modal);
            }

            modal.innerHTML = `
                <div style="background: white; border-radius: 20px; max-width: 950px; width: 100%; max-height: 90vh; overflow: hidden; display: flex; flex-direction: column; box-shadow: 0 25px 50px rgba(0,0,0,0.25);">
                    <div style="background: linear-gradient(135deg, #10b981, #059669); color: white; padding: 20px 25px;">
                        <h3 style="margin: 0; display: flex; align-items: center; gap: 10px;">
                            <i class="fas fa-check-double"></i> Liberar Notas
                        </h3>
                    </div>
                    <div style="padding: 40px; text-align: center;">
                        <i class="fas fa-spinner fa-spin" style="font-size: 2.5rem; color: #10b981;"></i>
                        <p style="color: #6b7280; margin-top: 15px;">Carregando alunos...</p>
                    </div>
                </div>
            `;
            modal.style.display = 'flex';

            const response = await fetch(`/api/provas/${provaId}/resultados`, {
                headers: { 'Authorization': `Bearer ${token}` }
            });

            const data = await response.json();

            if (!data.success) {
                throw new Error(data.error || 'Erro ao carregar alunos');
            }

            const resultados = data.resultados || [];

            this._provaAtualLiberacao = {
                provaId,
                provaTitulo,
                resultados
            };

            this.renderizarModalLiberarNotas(provaId, provaTitulo, resultados);

        } catch (error) {
            console.error('❌ Erro:', error);
            this.showToast(`❌ ${error.message}`, 'error');

            const modal = document.getElementById('modalLiberarNotasAdmin');
            if (modal) {
                modal.innerHTML = `
                    <div style="background: white; border-radius: 20px; max-width: 500px; padding: 40px; text-align: center;">
                        <i class="fas fa-exclamation-triangle" style="font-size: 3rem; color: #ef4444;"></i>
                        <h3 style="color: #7f1d1d; margin: 15px 0;">Erro ao carregar</h3>
                        <p style="color: #6b7280;">${error.message}</p>
                        <button onclick="adminSimples.fecharModalLiberarNotas()" style="margin-top: 20px; padding: 10px 25px; background: #6b7280; color: white; border: none; border-radius: 8px; cursor: pointer;">
                            Fechar
                        </button>
                    </div>
                `;
            }
        }
    },

    abrirModalRevogarNota(provaId, alunoId, alunoNome, notaAtual) {
        return new Promise((resolve) => {
            const modalAntigo = document.getElementById('modalRevogarNotaAdmin');
            if (modalAntigo) modalAntigo.remove();

            const modal = document.createElement('div');
            modal.id = 'modalRevogarNotaAdmin';
            modal.style.cssText = `
                position: fixed;
                top: 0; left: 0;
                width: 100%; height: 100%;
                background: rgba(0,0,0,0.6);
                z-index: 200000;
                display: flex;
                align-items: center;
                justify-content: center;
                padding: 20px;
                box-sizing: border-box;
            `;

            const notaFormatada = (notaAtual !== null && notaAtual !== undefined)
                ? parseFloat(notaAtual).toFixed(1)
                : '0.0';

            modal.innerHTML = `
                <div style="background: white; border-radius: 20px; max-width: 480px; width: 100%; overflow: hidden; box-shadow: 0 25px 50px rgba(0,0,0,0.3); animation: modalFadeIn 0.2s ease-out;">
                    <!-- HEADER -->
                    <div style="background: linear-gradient(135deg, #f59e0b, #d97706); color: white; padding: 18px 22px; display: flex; align-items: center; gap: 12px;">
                        <span style="font-size: 1.5rem;">🔒</span>
                        <div>
                            <h3 style="margin: 0; font-size: 1.05rem; font-weight: 700;">Revogar / Editar Nota</h3>
                            <p style="margin: 3px 0 0 0; font-size: 0.8rem; opacity: 0.9;">${alunoNome}</p>
                        </div>
                    </div>

                    <!-- BODY -->
                    <div style="padding: 22px;">
                        <div style="background: #fef3c7; border-left: 4px solid #f59e0b; padding: 12px 15px; border-radius: 8px; margin-bottom: 20px; font-size: 0.85rem; color: #92400e;">
                            <i class="fas fa-info-circle"></i> 
                            Você pode alterar a nota antes de revogar. O aluno voltará a <strong>não ver</strong> a nota até liberá-la novamente.
                        </div>

                        <!-- CAMPO DE NOTA -->
                        <div style="margin-bottom: 18px;">
                            <label style="display: block; margin-bottom: 8px; font-weight: 600; color: #374151; font-size: 0.9rem;">
                                <i class="fas fa-star" style="color: #f59e0b; margin-right: 5px;"></i>
                                Nota do Aluno (0 a 10)
                            </label>
                            <div style="display: flex; gap: 8px; align-items: center;">
                                <input type="number"
                                    id="inputNotaRevogar"
                                    value="${notaFormatada}"
                                    min="0"
                                    max="10"
                                    step="0.1"
                                    style="
                                        flex: 1;
                                        padding: 14px;
                                        border: 2px solid #e5e7eb;
                                        border-radius: 12px;
                                        font-size: 1.4rem;
                                        font-weight: 700;
                                        text-align: center;
                                        color: #1f2937;
                                        outline: none;
                                        transition: all 0.2s;
                                    ">
                                <div style="display: flex; flex-direction: column; gap: 4px;">
                                    <button type="button" id="btnAumentarNota" style="width: 40px; height: 30px; background: #d1fae5; color: #065f46; border: none; border-radius: 8px; cursor: pointer; font-weight: 700; font-size: 1rem;">+</button>
                                    <button type="button" id="btnDiminuirNota" style="width: 40px; height: 30px; background: #fee2e2; color: #991b1b; border: none; border-radius: 8px; cursor: pointer; font-weight: 700; font-size: 1rem;">−</button>
                                </div>
                            </div>
                            <div style="margin-top: 8px; text-align: center; font-size: 0.8rem; color: #6b7280;">
                                Nota anterior: <strong style="color: #f59e0b;">${notaFormatada}</strong>
                            </div>
                        </div>

                        <!-- MOTIVO (OPCIONAL) -->
                        <div style="margin-bottom: 10px;">
                            <label style="display: block; margin-bottom: 8px; font-weight: 600; color: #374151; font-size: 0.9rem;">
                                <i class="fas fa-comment-alt" style="color: #6b7280; margin-right: 5px;"></i>
                                Motivo da alteração (opcional)
                            </label>
                            <textarea id="inputMotivoRevogar"
                                    rows="2"
                                    placeholder="Ex: Erro na correção, revisão de gabarito..."
                                    style="
                                        width: 100%;
                                        padding: 10px 14px;
                                        border: 2px solid #e5e7eb;
                                        border-radius: 12px;
                                        font-size: 0.9rem;
                                        font-family: inherit;
                                        resize: vertical;
                                        outline: none;
                                        box-sizing: border-box;
                                    "></textarea>
                        </div>
                    </div>

                    <!-- FOOTER -->
                    <div style="padding: 14px 22px; background: #f8fafc; border-top: 1px solid #e5e7eb; display: flex; gap: 10px; justify-content: flex-end; flex-wrap: wrap;">
                        <button id="btnRevogarCancelar" style="padding: 10px 22px; background: #6b7280; color: white; border: none; border-radius: 10px; cursor: pointer; font-weight: 600; font-size: 0.88rem;">
                            Cancelar
                        </button>
                        <button id="btnRevogarConfirmar" style="padding: 10px 22px; background: linear-gradient(135deg, #f59e0b, #d97706); color: white; border: none; border-radius: 10px; cursor: pointer; font-weight: 600; font-size: 0.88rem; display: flex; align-items: center; gap: 8px;">
                            <i class="fas fa-lock"></i> Revogar com Nova Nota
                        </button>
                    </div>
                </div>
                <style>
                    @keyframes modalFadeIn {
                        from { opacity: 0; transform: scale(0.95); }
                        to { opacity: 1; transform: scale(1); }
                    }
                </style>
            `;

            document.body.appendChild(modal);

            const inputNota = modal.querySelector('#inputNotaRevogar');
            const inputMotivo = modal.querySelector('#inputMotivoRevogar');

            // Focar no input e selecionar
            setTimeout(() => {
                inputNota.focus();
                inputNota.select();
            }, 100);

            // Botões +/-
            modal.querySelector('#btnAumentarNota').addEventListener('click', () => {
                let v = parseFloat(inputNota.value) || 0;
                v = Math.min(10, v + 0.5);
                inputNota.value = v.toFixed(1);
            });

            modal.querySelector('#btnDiminuirNota').addEventListener('click', () => {
                let v = parseFloat(inputNota.value) || 0;
                v = Math.max(0, v - 0.5);
                inputNota.value = v.toFixed(1);
            });

            // Enter confirma, Escape cancela
            const handleKey = (e) => {
                if (e.key === 'Enter') {
                    e.preventDefault();
                    finalizar(true);
                } else if (e.key === 'Escape') {
                    e.preventDefault();
                    finalizar(false);
                }
            };
            inputNota.addEventListener('keydown', handleKey);
            inputMotivo.addEventListener('keydown', handleKey);

            const finalizar = (confirmado) => {
                let resultado = { confirmado: false };
                
                if (confirmado) {
                    const novaNota = parseFloat(inputNota.value);
                    const motivo = (inputMotivo.value || '').trim();
                    
                    if (isNaN(novaNota) || novaNota < 0 || novaNota > 10) {
                        // Destacar erro
                        inputNota.style.borderColor = '#ef4444';
                        inputNota.style.background = '#fef2f2';
                        setTimeout(() => {
                            inputNota.style.borderColor = '#e5e7eb';
                            inputNota.style.background = 'white';
                        }, 1500);
                        return;
                    }
                    
                    resultado = {
                        confirmado: true,
                        novaNota: novaNota,
                        motivo: motivo || null
                    };
                }
                
                modal.remove();
                resolve(resultado);
            };

            modal.querySelector('#btnRevogarConfirmar').addEventListener('click', () => finalizar(true));
            modal.querySelector('#btnRevogarCancelar').addEventListener('click', () => finalizar(false));
            modal.addEventListener('click', (e) => {
                if (e.target === modal) finalizar(false);
            });
        });
    },

    async abrirModalCorrigirDiscursivas(provaId, alunoId, alunoNome) {
        try {
            const token = localStorage.getItem('auth_token');
            const resp = await fetch(`/api/admin/provas/${provaId}/resultados?alunoId=${alunoId}`, {
                headers: { Authorization: `Bearer ${token}` }
            });
            const data = await resp.json();
            if (!data.success) throw new Error(data.error);

            const resultado = (data.resultados || []).find(r => String(r.alunoId) === String(alunoId));
            if (!resultado) throw new Error('Resultado não encontrado');

            const discursivas = (resultado.resultadoDetalhado || []).filter(d => d.tipo === 'discursiva');

            const esc = (s) => String(s ?? '').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');

            const htmlDisc = discursivas.map((d) => {
                const pts = d.pontuacaoObtida ?? '';
                return `
                    <div class="corrigir-disc" data-questao-id="${d.questaoId}" style="border:1px solid #e5e7eb;border-radius:12px;padding:16px;margin-bottom:16px;">
                        <div style="font-weight:600;margin-bottom:10px;">Q${d.questaoNumero} — ${esc(d.pergunta)}</div>
                        <div style="background:#f9fafb;border-radius:8px;padding:12px;margin-bottom:12px;white-space:pre-wrap;min-height:60px;">${esc(d.respostaTexto) || '<em>Sem resposta</em>'}</div>
                        ${d.respostaEsperada ? `<details style="margin-bottom:8px;"><summary style="cursor:pointer;color:#1e3a8a;font-weight:600;">Gabarito esperado</summary><div style="padding:8px;margin-top:6px;background:#f9fafb;border-radius:8px;">${esc(d.respostaEsperada)}</div></details>` : ''}
                        ${(d.palavrasChave||[]).length ? `<div style="margin-bottom:8px;font-size:12px;color:#6b7280;">Palavras-chave: ${d.palavrasChave.map(esc).join(', ')}</div>` : ''}
                        <label style="font-size:13px;font-weight:600;display:block;margin-bottom:4px;">Pontuação (0–${d.pontuacaoMaxima||10})</label>
                        <input type="number" class="corr-pts" data-id="${d.questaoId}" min="0" max="${d.pontuacaoMaxima||10}" step="0.5" value="${pts}" style="width:100%;padding:8px;border:2px solid #e5e7eb;border-radius:8px;box-sizing:border-box;">
                        <textarea class="corr-obs" data-id="${d.questaoId}" placeholder="Observação (opcional)" style="width:100%;margin-top:8px;padding:8px;border:2px solid #e5e7eb;border-radius:8px;box-sizing:border-box;" rows="2">${esc(d.observacaoProfessor) || ''}</textarea>
                    </div>
                `;
            }).join('');

            const modal = document.createElement('div');
            modal.id = 'modalCorrigirDiscursivas';
            modal.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,.6);z-index:99999;display:flex;align-items:center;justify-content:center;padding:20px;';
            modal.innerHTML = `
                <div style="background:#fff;border-radius:16px;max-width:900px;width:100%;max-height:90vh;overflow:auto;">
                    <div style="padding:20px;border-bottom:1px solid #e5e7eb;display:flex;justify-content:space-between;align-items:center;">
                        <h3 style="margin:0;">Corrigir discursivas — ${esc(alunoNome)}</h3>
                        <button onclick="document.getElementById('modalCorrigirDiscursivas').remove()" style="border:none;background:transparent;font-size:22px;cursor:pointer;">×</button>
                    </div>
                    <div style="padding:20px;">
                        ${discursivas.length ? htmlDisc : '<p>Nenhuma questão discursiva.</p>'}
                    </div>
                    <div style="padding:16px 20px;border-top:1px solid #e5e7eb;display:flex;justify-content:flex-end;align-items:center;gap:12px;">
                        <label style="display:flex;align-items:center;gap:6px;font-size:13px;">
                            <input type="checkbox" id="liberarNotaDisc" ${resultado.notaLiberada ? 'checked' : ''}> Liberar nota
                        </label>
                        <button id="btnSalvarCorrDisc" style="background:#10b981;color:#fff;border:none;padding:10px 20px;border-radius:10px;font-weight:600;cursor:pointer;">
                            <i class="fas fa-check"></i> Salvar correção
                        </button>
                    </div>
                </div>
            `;
            document.body.appendChild(modal);

            document.getElementById('btnSalvarCorrDisc').onclick = () => this.salvarCorrecaoDiscursivas(provaId, alunoId);
        } catch (e) {
            console.error(e);
            this.showToast('❌ ' + e.message, 'error');
        }
    },

    async salvarCorrecaoDiscursivas(provaId, alunoId) {
        try {
            const correcoes = [];
            document.querySelectorAll('#modalCorrigirDiscursivas .corrigir-disc').forEach((el) => {
                const questaoId = el.getAttribute('data-questao-id');
                const pts = parseFloat(el.querySelector('.corr-pts').value);
                const obs = el.querySelector('.corr-obs').value;
                correcoes.push({ questaoId, pontuacaoObtida: isNaN(pts) ? 0 : pts, observacaoProfessor: obs });
            });
            const liberarNota = document.getElementById('liberarNotaDisc').checked;

            const token = localStorage.getItem('auth_token');
            const resp = await fetch(`/api/admin/provas/${provaId}/corrigir-discursivas`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
                body: JSON.stringify({ alunoId, correcoes, liberarNota })
            });
            const data = await resp.json();
            if (!data.success) throw new Error(data.error);

            this.showToast(`✅ Correção salva! Nota: ${data.nota}`, 'success');
            document.getElementById('modalCorrigirDiscursivas').remove();
            if (this.loadProvas) this.loadProvas(true);
        } catch (e) {
            console.error(e);
            this.showToast('❌ ' + e.message, 'error');
        }
    },

    async abrirModalUploadAdaptarDocumento() {
        this.amCriarModal();
        const modalBody = document.getElementById('amModalBody');
        const modalTitle = document.getElementById('amModalTitle');
        const modalSaveBtn = document.getElementById('amModalSaveBtn');
        
        modalTitle.innerHTML = '<i class="fas fa-universal-access"></i> Adaptar Documento';
        
        modalBody.innerHTML = `
            <div style="padding: 20px;">
                <div class="upload-area" 
                    onclick="document.getElementById('fileInputAdaptar').click()"
                    ondrop="adminSimples.handleDropAdaptar(event)"
                    ondragover="adminSimples.handleDragOverAdaptar(event)"
                    style="
                        background: #f8fafc;
                        border: 3px dashed #cbd5e0;
                        border-radius: 16px;
                        padding: 40px;
                        text-align: center;
                        cursor: pointer;
                        transition: all 0.3s;
                    ">
                    <i class="fas fa-cloud-upload-alt" style="font-size: 48px; color: #667eea; margin-bottom: 15px;"></i>
                    <h4 style="margin: 0 0 5px;">Arraste ou clique para enviar</h4>
                    <p style="margin: 0; color: #718096;">PDF, DOCX, DOC (até 10MB)</p>
                    <p style="margin-top: 10px; font-size: 12px; color: #f59e0b;">
                        <i class="fas fa-info-circle"></i> O documento mantém 100% da formatação original
                    </p>
                </div>
                <input type="file" id="fileInputAdaptar" style="display: none;" accept=".pdf,.docx,.doc" onchange="adminSimples.handleFileSelectAdaptar(event)">
                
                <div id="previewArquivo" style="display: none; margin-top: 20px; padding: 15px; background: #f1f5f9; border-radius: 12px;">
                    <div style="display: flex; align-items: center; gap: 15px;">
                        <i id="fileIcon" class="fas fa-file-word" style="font-size: 40px; color: #2b5797;"></i>
                        <div style="flex: 1;">
                            <div><strong id="nomeArquivo">-</strong></div>
                            <div><small id="tamanhoArquivo">-</small></div>
                        </div>
                        <button onclick="adminSimples.removerArquivoAdaptar()" style="background: #fee2e2; border: none; width: 32px; height: 32px; border-radius: 50%; cursor: pointer; color: #dc2626;">
                            <i class="fas fa-times"></i>
                        </button>
                    </div>
                </div>
                
                <div id="opcoesAdaptacao" style="display: none; margin-top: 20px;">
                    <div style="background: #f8fafc; border-radius: 16px; padding: 20px; border: 2px solid #e5e7eb;">
                        <h3 style="margin: 0 0 15px; display: flex; align-items: center; gap: 8px;">
                            <i class="fas fa-universal-access" style="color: #10b981;"></i>
                            Opções de Acessibilidade
                        </h3>
                        
                        <div style="display: flex; flex-direction: column; gap: 15px;">
                            <div style="background: #f1f5f9; padding: 15px; border-radius: 12px;">
                                <label style="display: flex; align-items: center; gap: 12px; cursor: pointer;">
                                    <input type="checkbox" id="optFonteAmpliada" onchange="adminSimples.toggleSliderFonte()" style="width: 18px; height: 18px;">
                                    <div>
                                        <strong style="font-size: 1rem;">🔍 Fonte Ampliada</strong>
                                        <p style="margin: 5px 0 0; font-size: 0.85rem; color: #6b7280;">Aumenta o tamanho da fonte</p>
                                    </div>
                                </label>
                                <div id="sliderFonte" style="display: none; margin-top: 15px; padding-top: 10px; border-top: 1px solid #e5e7eb;">
                                    <div style="display: flex; justify-content: space-between; margin-bottom: 8px;">
                                        <span>Normal (12pt)</span>
                                        <span id="fonteValue">18pt</span>
                                        <span>Grande (24pt)</span>
                                    </div>
                                    <input type="range" id="fonteSlider" min="12" max="24" step="1" value="18" style="width: 100%;">
                                </div>
                            </div>
                            
                            <div style="background: #f1f5f9; padding: 15px; border-radius: 12px;">
                                <label style="display: flex; align-items: center; gap: 12px; cursor: pointer;">
                                    <input type="checkbox" id="optCaixaAlta" style="width: 18px; height: 18px;">
                                    <div>
                                        <strong style="font-size: 1rem;">🔠 CAIXA ALTA (Maiúsculas)</strong>
                                        <p style="margin: 5px 0 0; font-size: 0.85rem; color: #6b7280;">Converte todo o texto para maiúsculas</p>
                                    </div>
                                </label>
                            </div>
                            
                            <div style="background: #f1f5f9; padding: 15px; border-radius: 12px;">
                                <label style="display: flex; align-items: center; gap: 12px; cursor: pointer;">
                                    <input type="checkbox" id="optNegrito" style="width: 18px; height: 18px;">
                                    <div>
                                        <strong style="font-size: 1rem;">🔤 Negrito</strong>
                                        <p style="margin: 5px 0 0; font-size: 0.85rem; color: #6b7280;">Deixa o texto em negrito</p>
                                    </div>
                                </label>
                            </div>
                            
                            <div style="background: #f1f5f9; padding: 15px; border-radius: 12px;">
                                <label style="display: flex; align-items: center; gap: 12px; cursor: pointer;">
                                    <input type="checkbox" id="optAltoContraste" style="width: 18px; height: 18px;">
                                    <div>
                                        <strong style="font-size: 1rem;">🎨 Alto Contraste</strong>
                                        <p style="margin: 5px 0 0; font-size: 0.85rem; color: #6b7280;">Fundo escuro com texto claro</p>
                                    </div>
                                </label>
                            </div>
                            
                            <div style="background: #f1f5f9; padding: 15px; border-radius: 12px;">
                                <label style="display: flex; align-items: center; gap: 12px; cursor: pointer;">
                                    <input type="checkbox" id="optFonteDislexia" style="width: 18px; height: 18px;">
                                    <div>
                                        <strong style="font-size: 1rem;">📖 Fonte para Dislexia</strong>
                                        <p style="margin: 5px 0 0; font-size: 0.85rem; color: #6b7280;">Utiliza fonte OpenDyslexic</p>
                                    </div>
                                </label>
                            </div>
                        </div>
                        
                        <div style="margin-top: 20px; padding: 12px; background: #fef3c7; border-radius: 12px;">
                            <p style="margin: 0; font-size: 0.85rem;">
                                <i class="fas fa-lightbulb"></i> 
                                <strong>Processado pelo Google Docs!</strong> Mantém 100% da formatação original.
                            </p>
                        </div>
                    </div>
                </div>
                
                <div id="processandoMsg" style="display: none; margin-top: 20px; padding: 15px; background: #e6f7ff; border-radius: 12px; text-align: center;">
                    <i class="fas fa-spinner fa-spin" style="font-size: 20px; color: #1890ff;"></i>
                    <span style="margin-left: 10px;">Processando documento no Google Docs...</span>
                    <div style="font-size: 12px; color: #666; margin-top: 8px;">Isso pode levar alguns segundos</div>
                </div>
            </div>
            
            <style>
                .upload-area:hover {
                    background: #f0f9ff !important;
                    border-color: #667eea !important;
                }
            </style>
        `;
        
        modalSaveBtn.innerHTML = '<i class="fas fa-magic"></i> Aplicar Adaptações';
        modalSaveBtn.onclick = () => this.aplicarAdaptacoesComGoogle();
        modalSaveBtn.style.display = 'inline-block';
        
        this.arquivoSelecionado = null;
        
        const fonteCheckbox = document.getElementById('optFonteAmpliada');
        const slider = document.getElementById('fonteSlider');
        const fonteValue = document.getElementById('fonteValue');
        
        if (fonteCheckbox) {
            fonteCheckbox.addEventListener('change', () => {
                const sliderDiv = document.getElementById('sliderFonte');
                if (sliderDiv) sliderDiv.style.display = fonteCheckbox.checked ? 'block' : 'none';
            });
        }
        
        if (slider) {
            slider.addEventListener('input', () => {
                if (fonteValue) fonteValue.textContent = slider.value + 'pt';
            });
        }
        
        this.amOpenModal();
    },

    mostrarConfirmacao(titulo, mensagemHTML, opcoes = {}) {
        return new Promise((resolve) => {
            const {
                textoConfirmar = 'Confirmar',
                textoCancelar = 'Cancelar',
                corConfirmar = 'linear-gradient(135deg, #10b981, #059669)',
                corCancelar = '#6b7280',
                icone = '❓'
            } = opcoes;

            const modalAntigo = document.getElementById('modalConfirmacaoCustom');
            if (modalAntigo) modalAntigo.remove();

            const modal = document.createElement('div');
            modal.id = 'modalConfirmacaoCustom';
            modal.style.cssText = `
                position: fixed;
                top: 0; left: 0;
                width: 100%; height: 100%;
                background: rgba(0,0,0,0.6);
                z-index: 200000;
                display: flex;
                align-items: center;
                justify-content: center;
                padding: 20px;
                box-sizing: border-box;
            `;

            modal.innerHTML = `
                <div style="background: white; border-radius: 20px; max-width: 480px; width: 100%; overflow: hidden; box-shadow: 0 25px 50px rgba(0,0,0,0.3); animation: modalFadeIn 0.2s ease-out;">
                    <div style="background: linear-gradient(135deg, #4f46e5, #7c3aed); color: white; padding: 18px 22px; display: flex; align-items: center; gap: 12px;">
                        <span style="font-size: 1.5rem;">${icone}</span>
                        <h3 style="margin: 0; font-size: 1.05rem; font-weight: 700;">${titulo}</h3>
                    </div>
                    <div style="padding: 22px; color: #374151; font-size: 0.92rem; line-height: 1.55;">
                        ${mensagemHTML}
                    </div>
                    <div style="padding: 14px 22px; background: #f8fafc; border-top: 1px solid #e5e7eb; display: flex; gap: 10px; justify-content: flex-end; flex-wrap: wrap;">
                        <button id="btnConfirmacaoCancelar" style="padding: 10px 22px; background: ${corCancelar}; color: white; border: none; border-radius: 10px; cursor: pointer; font-weight: 600; font-size: 0.88rem;">
                            ${textoCancelar}
                        </button>
                        <button id="btnConfirmacaoOk" style="padding: 10px 22px; background: ${corConfirmar}; color: white; border: none; border-radius: 10px; cursor: pointer; font-weight: 600; font-size: 0.88rem;">
                            ${textoConfirmar}
                        </button>
                    </div>
                </div>
                <style>
                    @keyframes modalFadeIn {
                        from { opacity: 0; transform: scale(0.95); }
                        to { opacity: 1; transform: scale(1); }
                    }
                </style>
            `;

            document.body.appendChild(modal);

            const finalizar = (resultado) => {
                modal.remove();
                resolve(resultado);
            };

            modal.querySelector('#btnConfirmacaoOk').addEventListener('click', () => finalizar(true));
            modal.querySelector('#btnConfirmacaoCancelar').addEventListener('click', () => finalizar(false));
            modal.addEventListener('click', (e) => {
                if (e.target === modal) finalizar(false);
            });
        });
    },

    ordenarProvasPor(coluna) {
        console.log(`🔤 Ordenando por: ${coluna}`);
        
        // Alternar ordem
        this.ordenacaoProvas = this.ordenacaoProvas || {};
        this.ordenacaoProvas[coluna] = this.ordenacaoProvas[coluna] === 'asc' ? 'desc' : 'asc';
        const ordem = this.ordenacaoProvas[coluna];
        
        // Atualizar ícones
        document.querySelectorAll('.sortable i').forEach(i => i.className = 'fas fa-sort');
        const icone = document.getElementById(`sort-${coluna}`);
        if (icone) {
            icone.className = `fas fa-sort-${ordem === 'asc' ? 'up' : 'down'}`;
        }
        
        // Ordenar as provas
        const provasOrdenadas = [...this.provas];
        
        provasOrdenadas.sort((a, b) => {
            let valA, valB;
            
            switch(coluna) {
                case 'titulo':
                    valA = a.titulo || '';
                    valB = b.titulo || '';
                    break;
                case 'professor':
                    valA = this.obterNomeProfessor(a) || '';
                    valB = this.obterNomeProfessor(b) || '';
                    break;
                case 'turma':
                    valA = a.turma?.nome || a.turma || '';
                    valB = b.turma?.nome || b.turma || '';
                    break;
                case 'questoes':
                    valA = a.quantidadeQuestoes || a.questoes?.length || 0;
                    valB = b.quantidadeQuestoes || b.questoes?.length || 0;
                    break;
                case 'status':
                    valA = this.obterStatusOrdenacao(a);
                    valB = this.obterStatusOrdenacao(b);
                    break;
                case 'data':
                    valA = a.createdAt ? new Date(a.createdAt) : new Date(0);
                    valB = b.createdAt ? new Date(b.createdAt) : new Date(0);
                    break;
                default:
                    return 0;
            }
            
            if (typeof valA === 'string') valA = valA.toLowerCase();
            if (typeof valB === 'string') valB = valB.toLowerCase();
            
            if (valA < valB) return ordem === 'asc' ? -1 : 1;
            if (valA > valB) return ordem === 'asc' ? 1 : -1;
            return 0;
        });
        
        // Atualizar a tabela
        const tbody = document.getElementById('tabelaProvas');
        if (tbody) {
            tbody.innerHTML = this.gerarLinhasProvas(provasOrdenadas);
        }
    },

    handleDropAdaptar(e) {
        e.preventDefault();
        const area = e.currentTarget;
        area.style.background = '';
        area.style.borderColor = '#cbd5e0';
        
        const files = e.dataTransfer.files;
        if (files.length > 0) {
            this.processarArquivoAdaptar(files[0]);
        }
    },

    handleDragOverAdaptar(e) {
        e.preventDefault();
        const area = e.currentTarget;
        area.style.background = '#f0f9ff';
        area.style.borderColor = '#667eea';
    },

    handleFileSelectAdaptar(e) {
        const files = e.target.files;
        if (files.length > 0) {
            this.processarArquivoAdaptar(files[0]);
        }
    },

    removerArquivoAdaptar() {
        this.arquivoSelecionado = null;
        document.getElementById('previewArquivo').style.display = 'none';
        document.getElementById('opcoesAdaptacao').style.display = 'none';
        document.getElementById('fileInputAdaptar').value = '';
    },

    toggleSliderFonte() {
        const slider = document.getElementById('sliderFonte');
        if (slider) {
            slider.style.display = document.getElementById('optFonteAmpliada').checked ? 'block' : 'none';
        }
    },

    async aplicarAdaptacoesComGoogle() {
        this.amCriarModal();
        if (!this.arquivoSelecionado) {
            this.showToast('❌ Nenhum arquivo selecionado', 'error');
            return;
        }
        
        const opcoes = {
            caixa_alta: document.getElementById('optCaixaAlta')?.checked || false,
            negrito: document.getElementById('optNegrito')?.checked || false,
            alto_contraste: document.getElementById('optAltoContraste')?.checked || false,
            fonte_dislexia: document.getElementById('optFonteDislexia')?.checked || false,
            tamanho_fonte: document.getElementById('optFonteAmpliada')?.checked 
                ? parseInt(document.getElementById('fonteSlider')?.value) || 18 
                : 12
        };
        
        const nenhumaOpcao = !opcoes.caixa_alta && !opcoes.negrito && 
                            !opcoes.alto_contraste && !opcoes.fonte_dislexia && 
                            opcoes.tamanho_fonte === 12;
        
        if (nenhumaOpcao) {
            const confirmar = await this.confirmar(
                '⚠️ Nenhuma Adaptação',
                'Nenhuma opção de acessibilidade foi selecionada. Deseja apenas converter o documento?'
            );
            if (!confirmar) return;
        }
        
        const processandoDiv = document.getElementById('processandoMsg');
        const btnSalvar = document.getElementById('amModalSaveBtn');
        
        processandoDiv.style.display = 'block';
        btnSalvar.disabled = true;
        btnSalvar.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Processando...';
        
        try {
            const token = localStorage.getItem('auth_token');
            const formData = new FormData();
            formData.append('arquivo', this.arquivoSelecionado);
            formData.append('opcoes', JSON.stringify(opcoes));
            
            const response = await fetch('/api/adaptar-documento', {
                method: 'POST',
                headers: { 'Authorization': `Bearer ${token}` },
                body: formData
            });
            
            const data = await response.json();
            
            if (data.success) {
                // Converter base64 para blob
                const byteCharacters = atob(data.pdf);
                const byteNumbers = new Array(byteCharacters.length);
                for (let i = 0; i < byteCharacters.length; i++) {
                    byteNumbers[i] = byteCharacters.charCodeAt(i);
                }
                const byteArray = new Uint8Array(byteNumbers);
                const blob = new Blob([byteArray], { type: 'application/pdf' });
                const url = URL.createObjectURL(blob);
                
                // Abrir para impressão
                const novaJanela = window.open(url, '_blank');
                if (novaJanela) {
                    novaJanela.onload = () => {
                        setTimeout(() => novaJanela.print(), 1000);
                    };
                    this.amCloseModal();
                    this.showToast('✅ Documento adaptado! Aguardando impressão...', 'success');
                } else {
                    this.showToast('⚠️ Permita pop-ups para abrir o documento', 'warning');
                }
            } else {
                throw new Error(data.error || 'Erro ao processar documento');
            }
            
        } catch (error) {
            console.error('❌ Erro:', error);
            this.showToast('❌ ' + error.message, 'error');
        } finally {
            processandoDiv.style.display = 'none';
            btnSalvar.disabled = false;
            btnSalvar.innerHTML = '<i class="fas fa-magic"></i> Aplicar Adaptações';
        }
    },

    async liberarNotasSelecionadas(provaId) {
        const checkboxes = document.querySelectorAll('.check-liberar-nota:checked');

        if (checkboxes.length === 0) {
            this.showToast('⚠️ Nenhum aluno selecionado', 'warning');
            return;
        }

        const alunosIds = Array.from(checkboxes).map(cb => cb.dataset.alunoId);

        const confirmar = await this.mostrarConfirmacao(
            'Liberar Notas Selecionadas',
            `Deseja liberar as notas de <strong>${alunosIds.length} aluno(s)</strong> selecionado(s)?<br><br>
            <span style="color: #10b981; font-weight: 600;">✅ Todos os alunos selecionados poderão visualizar suas notas.</span>`,
            {
                textoConfirmar: 'Liberar Notas',
                textoCancelar: 'Cancelar',
                corConfirmar: 'linear-gradient(135deg, #3b82f6, #2563eb)',
                icone: '🔓'
            }
        );

        if (!confirmar) return;

        const btn = document.getElementById('btnLiberarSelecionadas');
        const textoOriginal = btn.innerHTML;
        btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Liberando...';
        btn.disabled = true;

        try {
            const token = localStorage.getItem('auth_token');
            const resultados = this._provaAtualLiberacao?.resultados || [];

            let sucessos = 0;
            let erros = 0;

            for (const alunoId of alunosIds) {
                try {
                    // 🔥 BUSCAR A NOTA DO ALUNO NA LISTA ATUAL (RESOLVE O 400)
                    const aluno = resultados.find(r =>
                        (r.alunoId?._id?.toString() || r.alunoId?.toString()) === alunoId.toString()
                    );

                    if (!aluno || aluno.nota === null || aluno.nota === undefined) {
                        console.warn(`⚠️ Nota não encontrada para aluno ${alunoId}, pulando...`);
                        erros++;
                        continue;
                    }

                    const response = await fetch(`/api/professor/provas/${provaId}/corrigir`, {
                        method: 'POST',
                        headers: {
                            'Authorization': `Bearer ${token}`,
                            'Content-Type': 'application/json'
                        },
                        body: JSON.stringify({
                            alunoId: alunoId,
                            nota: aluno.nota, // 🔥 AGORA MANDA A NOTA!
                            liberarNota: true
                        })
                    });

                    const contentType = response.headers.get('content-type');
                    if (!contentType || !contentType.includes('application/json')) {
                        erros++;
                        continue;
                    }

                    const data = await response.json();
                    if (data.success) sucessos++;
                    else erros++;

                } catch (err) {
                    console.error(`Erro ao liberar ${alunoId}:`, err);
                    erros++;
                }
            }

            if (sucessos > 0) {
                this.showToast(`✅ ${sucessos} notas liberadas${erros > 0 ? ` (${erros} erros)` : ''}!`, 'success');
            } else {
                this.showToast(`❌ Nenhuma nota foi liberada. ${erros} erro(s).`, 'error');
            }

            await this.recarregarModalLiberarNotas(provaId);
            await this.loadProvas();

        } catch (error) {
            console.error('❌ Erro:', error);
            this.showToast(`❌ ${error.message}`, 'error');
        } finally {
            btn.innerHTML = textoOriginal;
            btn.disabled = false;
        }
    },

    async liberarNotaIndividualAdmin(provaId, alunoId, alunoNome, nota) {
        try {
            const confirmar = await this.mostrarConfirmacao(
                'Liberar Nota',
                `Deseja liberar a nota <strong>${parseFloat(nota).toFixed(1)}</strong> para o aluno <strong>${alunoNome}</strong>?`,
                {
                    textoConfirmar: 'Liberar',
                    textoCancelar: 'Cancelar',
                    corConfirmar: 'linear-gradient(135deg, #10b981, #059669)',
                    icone: '🔓'
                }
            );

            if (!confirmar) return;

            this.showToast(`🔓 Liberando nota para ${alunoNome}...`, 'info');

            const token = localStorage.getItem('auth_token');
            const response = await fetch(`/api/professor/provas/${provaId}/corrigir`, {
                method: 'POST',
                headers: {
                    'Authorization': `Bearer ${token}`,
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({
                    alunoId: alunoId,
                    nota: nota,
                    liberarNota: true
                })
            });

            const contentType = response.headers.get('content-type');
            if (!contentType || !contentType.includes('application/json')) {
                throw new Error('Servidor retornou resposta inválida.');
            }

            const data = await response.json();

            if (data.success) {
                this.showToast(`✅ Nota de ${alunoNome} liberada!`, 'success');
                await this.recarregarModalLiberarNotas(provaId);
                await this.loadProvas();
            } else {
                throw new Error(data.error || 'Erro ao liberar nota');
            }

        } catch (error) {
            console.error('❌ Erro:', error);
            this.showToast(`❌ ${error.message}`, 'error');
        }
    },

    async revogarNotaAdmin(provaId, alunoId, alunoNome, notaAtual) {
        try {
            const resultado = await this.abrirModalRevogarNota(provaId, alunoId, alunoNome, notaAtual);
            if (!resultado.confirmado) return;

            const { novaNota, motivo } = resultado;

            this.showToast(`🔒 Revogando liberação de ${alunoNome}...`, 'info');

            const token = localStorage.getItem('auth_token');
            const response = await fetch(`/api/professor/provas/${provaId}/corrigir`, {
                method: 'POST',
                headers: {
                    'Authorization': `Bearer ${token}`,
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({
                    alunoId: alunoId,
                    nota: novaNota,
                    liberarNota: false,
                    motivo: motivo || null
                })
            });

            const data = await response.json();

            if (data.success) {
                const notaMudou = Math.abs(parseFloat(notaAtual) - novaNota) > 0.001;

                const mensagem = notaMudou
                    ? `✅ Nota de ${alunoNome} alterada para ${novaNota.toFixed(1)} e ocultada! 📩 Aluno notificado.`
                    : `✅ Nota de ${alunoNome} ocultada! 📩 Aluno notificado.`;

                this.showToast(mensagem, 'success');
                await this.recarregarModalLiberarNotas(provaId);
                await this.loadProvas();
            } else {
                throw new Error(data.error || 'Erro ao revogar');
            }

        } catch (error) {
            console.error('❌ Erro:', error);
            this.showToast(`❌ ${error.message}`, 'error');
        }
    },

    async liberarTodasNotasAdmin(provaId, provaTitulo) {
        try {
            const pendentes = this._provaAtualLiberacao?.resultados.filter(r =>
                r.nota !== null && r.nota !== undefined && !r.notaLiberada && !r.cancelada
            ).length || 0;

            if (pendentes === 0) {
                this.showToast('ℹ️ Nenhuma nota pendente', 'info');
                return;
            }

            const confirmar = await this.mostrarConfirmacao(
                'Liberar TODAS as Notas',
                `Deseja liberar <strong>TODAS as ${pendentes} notas pendentes</strong> desta prova?<br><br>
                <strong>Prova:</strong> ${provaTitulo}<br><br>
                <span style="color: #10b981; font-weight: 600;">✅ Todos os alunos poderão visualizar suas notas.</span>`,
                {
                    textoConfirmar: 'Liberar Todas',
                    textoCancelar: 'Cancelar',
                    corConfirmar: 'linear-gradient(135deg, #10b981, #059669)',
                    icone: '🔓'
                }
            );

            if (!confirmar) return;

            this.showToast(`🔓 Liberando ${pendentes} notas...`, 'info');

            const token = localStorage.getItem('auth_token');
            const response = await fetch(`/api/provas/${provaId}/liberar-notas-todos`, {
                method: 'POST',
                headers: {
                    'Authorization': `Bearer ${token}`,
                    'Content-Type': 'application/json'
                }
            });

            const contentType = response.headers.get('content-type');
            if (!contentType || !contentType.includes('application/json')) {
                throw new Error('Servidor retornou resposta inválida.');
            }

            const data = await response.json();

            if (data.success) {
                this.showToast(`✅ ${data.message || 'Todas as notas liberadas!'}`, 'success');
                this.fecharModalLiberarNotas();
                await this.loadProvas();
            } else {
                throw new Error(data.error || 'Erro ao liberar notas');
            }

        } catch (error) {
            console.error('❌ Erro:', error);
            this.showToast(`❌ ${error.message}`, 'error');
        }
    },

    toggleSelecionarTodosNotas(marcar) {
        document.querySelectorAll('.check-liberar-nota').forEach(cb => {
            cb.checked = marcar;
        });
        this.atualizarSelecaoNotas();
    },

    atualizarSelecaoNotas() {
        const checkboxes = document.querySelectorAll('.check-liberar-nota:checked');
        const count = checkboxes.length;

        const countEl = document.getElementById('countSelecionadas');
        const btn = document.getElementById('btnLiberarSelecionadas');
        const info = document.getElementById('infoSelecaoNotas');

        if (countEl) countEl.textContent = count;

        if (btn) {
            if (count > 0) {
                btn.style.opacity = '1';
                btn.style.pointerEvents = 'auto';
            } else {
                btn.style.opacity = '0.5';
                btn.style.pointerEvents = 'none';
            }
        }

        if (info) {
            if (count > 0) {
                info.innerHTML = `<strong style="color: #3b82f6;">${count}</strong> aluno(s) selecionado(s) para liberação`;
            } else {
                info.innerHTML = 'Selecione os alunos para liberar em massa';
            }
        }

        const checkTodos = document.getElementById('checkSelecionarTodos');
        if (checkTodos) {
            const todos = document.querySelectorAll('.check-liberar-nota').length;
            const todosMarcados = document.querySelectorAll('.check-liberar-nota:checked').length;
            checkTodos.checked = todos > 0 && todosMarcados === todos;
            checkTodos.indeterminate = todosMarcados > 0 && todosMarcados < todos;
        }
    },

    fecharModalLiberarNotas() {
        const modal = document.getElementById('modalLiberarNotasAdmin');
        if (modal) {
            modal.style.display = 'none';
        }
        this._provaAtualLiberacao = null;
    },

    async recarregarModalLiberarNotas(provaId) {
        try {
            const token = localStorage.getItem('auth_token');
            const response = await fetch(`/api/provas/${provaId}/resultados`, {
                headers: { 'Authorization': `Bearer ${token}` }
            });

            const data = await response.json();

            if (data.success) {
                const { provaTitulo } = this._provaAtualLiberacao || {};
                const resultados = data.resultados || [];

                this._provaAtualLiberacao = {
                    provaId,
                    provaTitulo,
                    resultados
                };

                this.renderizarModalLiberarNotas(provaId, provaTitulo, resultados);
            }
        } catch (error) {
            console.error('❌ Erro ao recarregar modal:', error);
        }
    },

    formatarDuracao(minutos) {
        if (!minutos || minutos <= 0) return 'Não definida';
        
        const horas = Math.floor(minutos / 60);
        const mins = minutos % 60;
        
        if (horas > 0 && mins > 0) {
            return `${horas} hora${horas > 1 ? 's' : ''} e ${mins} minuto${mins > 1 ? 's' : ''}`;
        }
        if (horas > 0) {
            return `${horas} hora${horas > 1 ? 's' : ''}`;
        }
        return `${mins} minuto${mins > 1 ? 's' : ''}`;
    },

    calcularDuracaoTexto(inicio, termino) {
        if (!inicio || !termino) return 'Horários não definidos';
        
        const [h1, m1] = inicio.split(':').map(Number);
        const [h2, m2] = termino.split(':').map(Number);
        
        const totalMinutos = (h2 * 60 + m2) - (h1 * 60 + m1);
        
        if (totalMinutos <= 0) {
            return '<span style="color: #dc3545;">Horário inválido</span>';
        }
        
        const horas = Math.floor(totalMinutos / 60);
        const minutos = totalMinutos % 60;
        
        let duracaoTexto = '';
        if (horas > 0) duracaoTexto += `${horas}h`;
        if (minutos > 0) {
            if (horas > 0) duracaoTexto += ' ';
            duracaoTexto += `${minutos}min`;
        }
        
        return duracaoTexto;
    },

    marcarRespostaCorreta(questaoIndex, opcaoIndex) {
        // Esta função será chamada pelos radio buttons
        console.log(`✅ Questão ${questaoIndex} - Resposta correta: ${opcaoIndex}`);
    },

    atualizarDuracaoEdit() {
        const inicio = document.getElementById('edit_horario_inicio')?.value;
        const termino = document.getElementById('edit_horario_termino')?.value;
        
        if (!inicio || !termino) return;
        
        const duracaoElement = document.getElementById('duracao_calculada_edit');
        if (!duracaoElement) return;
        
        duracaoElement.innerHTML = this.calcularDuracaoTexto(inicio, termino);
    },

    renderizarModalLiberarNotas(provaId, provaTitulo, resultados) {
        const modal = document.getElementById('modalLiberarNotasAdmin');
        if (!modal) return;

        const total = resultados.length;
        const pendentes = resultados.filter(r =>
            r.nota !== null && r.nota !== undefined &&
            !r.notaLiberada && !r.cancelada
        ).length;
        const liberados = resultados.filter(r => r.notaLiberada && !r.cancelada).length;
        const cancelados = resultados.filter(r => r.cancelada).length;

        const resultadosOrdenados = [...resultados].sort((a, b) => {
            const getPrioridade = (r) => {
                if (r.cancelada) return 3;
                if (r.notaLiberada) return 2;
                if (r.nota !== null && r.nota !== undefined) return 0;
                return 4;
            };
            return getPrioridade(a) - getPrioridade(b);
        });

        let alunosHTML = '';

        if (resultados.length === 0) {
            alunosHTML = `
                <div style="text-align: center; padding: 60px 20px; color: #6b7280;">
                    <i class="fas fa-users-slash" style="font-size: 3rem; opacity: 0.5; margin-bottom: 15px;"></i>
                    <h3 style="margin: 0 0 10px; color: #4b5563;">Nenhum aluno realizou esta prova</h3>
                </div>
            `;
        } else {
            alunosHTML = resultadosOrdenados.map(aluno => {
                const isCancelado = aluno.cancelada === true;
                const notaLiberada = aluno.notaLiberada === true;
                const temNota = aluno.nota !== null && aluno.nota !== undefined;
                const notaFormatada = temNota ? parseFloat(aluno.nota).toFixed(1) : '—';

                const nome = aluno.alunoNome || 'Aluno';
                const partes = nome.split(' ');
                const iniciais = ((partes[0]?.[0] || '') + (partes[1]?.[0] || '')).toUpperCase() || 'A';

                let statusCor, statusTexto, statusIcon, statusBg;
                if (isCancelado) {
                    statusCor = '#dc2626'; statusBg = '#fee2e2';
                    statusTexto = 'Cancelada'; statusIcon = 'fa-ban';
                } else if (notaLiberada) {
                    statusCor = '#10b981'; statusBg = '#d1fae5';
                    statusTexto = 'Liberada'; statusIcon = 'fa-check-circle';
                } else if (temNota) {
                    statusCor = '#f59e0b'; statusBg = '#fef3c7';
                    statusTexto = 'Pendente'; statusIcon = 'fa-clock';
                } else {
                    statusCor = '#6b7280'; statusBg = '#f3f4f6';
                    statusTexto = 'Sem nota'; statusIcon = 'fa-hourglass-half';
                }

                let checkboxHTML = '';
                if (temNota && !notaLiberada && !isCancelado) {
                    checkboxHTML = `
                        <input type="checkbox" class="check-liberar-nota" data-aluno-id="${aluno.alunoId}"
                            style="width: 20px; height: 20px; cursor: pointer; accent-color: #10b981;"
                            onchange="adminSimples.atualizarSelecaoNotas()">
                    `;
                } else {
                    checkboxHTML = `<div style="width: 20px;"></div>`;
                }

                let botaoHTML = '';
                if (isCancelado) {
                    botaoHTML = `
                        <span style="padding: 6px 12px; background: #f3f4f6; color: #9ca3af; border-radius: 8px; font-weight: 600; font-size: 0.75rem; display: inline-flex; align-items: center; gap: 4px;">
                            <i class="fas fa-ban"></i> Cancelada
                        </span>
                    `;
                } else if (!temNota) {
                    botaoHTML = `
                        <span style="padding: 6px 12px; background: #f3f4f6; color: #9ca3af; border-radius: 8px; font-weight: 600; font-size: 0.75rem; display: inline-flex; align-items: center; gap: 4px;">
                            <i class="fas fa-hourglass-half"></i> Aguardando
                        </span>
                    `;
                } else if (notaLiberada) {
                    // 🔥 BOTÃO REVOGAR AGORA ABRE O MODAL DE EDIÇÃO
                    botaoHTML = `
                        <button onclick="adminSimples.revogarNotaAdmin('${provaId}', '${aluno.alunoId}', '${nome.replace(/'/g, "\\'")}', ${aluno.nota})" 
                                style="padding: 6px 12px; background: #fef3c7; color: #92400e; border: 1px solid #fcd34d; border-radius: 8px; font-weight: 600; font-size: 0.75rem; cursor: pointer; display: inline-flex; align-items: center; gap: 4px;">
                            <i class="fas fa-lock"></i> Revogar
                        </button>
                    `;
                } else {
                    botaoHTML = `
                        <button onclick="adminSimples.liberarNotaIndividualAdmin('${provaId}', '${aluno.alunoId}', '${nome.replace(/'/g, "\\'")}', ${aluno.nota})" 
                                style="padding: 6px 14px; background: linear-gradient(135deg, #10b981, #059669); color: white; border: none; border-radius: 8px; font-weight: 600; font-size: 0.75rem; cursor: pointer; display: inline-flex; align-items: center; gap: 4px;">
                            <i class="fas fa-unlock"></i> Liberar
                        </button>
                    `;
                }

                return `
                    <div style="background: white; border: 1px solid #e5e7eb; border-radius: 12px; padding: 12px 15px; margin-bottom: 8px; display: flex; align-items: center; gap: 12px;">
                        ${checkboxHTML}
                        <div style="width: 40px; height: 40px; border-radius: 50%; background: linear-gradient(135deg, #4f46e5, #7c3aed); display: flex; align-items: center; justify-content: center; color: white; font-weight: 700; font-size: 0.85rem; flex-shrink: 0;">
                            ${iniciais}
                        </div>
                        <div style="flex: 1; min-width: 0;">
                            <div style="font-weight: 600; color: #1f2937; font-size: 0.9rem; margin-bottom: 2px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;">
                                ${nome}
                            </div>
                            <div style="font-size: 0.75rem; color: #6b7280; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;">
                                ${aluno.alunoMatricula || 'Sem matrícula'}
                            </div>
                        </div>
                        <div style="text-align: center; min-width: 80px;">
                            <div style="font-size: 1.3rem; font-weight: 700; color: ${statusCor}; line-height: 1;">
                                ${notaFormatada}
                            </div>
                            <div style="font-size: 0.65rem; color: ${statusCor}; background: ${statusBg}; padding: 2px 8px; border-radius: 10px; margin-top: 4px; display: inline-flex; align-items: center; gap: 3px; font-weight: 600;">
                                <i class="fas ${statusIcon}"></i> ${statusTexto}
                            </div>
                        </div>
                        <div style="flex-shrink: 0;">
                            ${botaoHTML}
                        </div>
                    </div>
                `;
            }).join('');
        }

        modal.innerHTML = `
            <div style="background: white; border-radius: 20px; max-width: 950px; width: 100%; max-height: 90vh; overflow: hidden; display: flex; flex-direction: column; box-shadow: 0 25px 50px rgba(0,0,0,0.25);">
                <div style="background: linear-gradient(135deg, #10b981, #059669); color: white; padding: 20px 25px; display: flex; justify-content: space-between; align-items: center; flex-shrink: 0;">
                    <div>
                        <h3 style="margin: 0; display: flex; align-items: center; gap: 10px; font-size: 1.2rem;">
                            <i class="fas fa-check-double"></i> Liberar Notas dos Alunos
                        </h3>
                        <p style="margin: 5px 0 0; opacity: 0.9; font-size: 0.85rem;">${provaTitulo || ''}</p>
                    </div>
                    <button onclick="adminSimples.fecharModalLiberarNotas()" style="background: none; border: none; color: white; font-size: 28px; cursor: pointer; line-height: 1;">&times;</button>
                </div>

                <div style="padding: 12px 25px; background: #f8fafc; border-bottom: 1px solid #e5e7eb; display: flex; gap: 12px; flex-wrap: wrap; flex-shrink: 0; align-items: center;">
                    <span style="background: #dbeafe; color: #1e40af; padding: 4px 12px; border-radius: 20px; font-size: 0.75rem; font-weight: 600;">
                        <i class="fas fa-users"></i> Total: ${total}
                    </span>
                    <span style="background: #d1fae5; color: #065f46; padding: 4px 12px; border-radius: 20px; font-size: 0.75rem; font-weight: 600;">
                        <i class="fas fa-check-circle"></i> Liberadas: ${liberados}
                    </span>
                    <span style="background: #fef3c7; color: #92400e; padding: 4px 12px; border-radius: 20px; font-size: 0.75rem; font-weight: 600;">
                        <i class="fas fa-clock"></i> Pendentes: ${pendentes}
                    </span>
                    <span style="background: #fee2e2; color: #991b1b; padding: 4px 12px; border-radius: 20px; font-size: 0.75rem; font-weight: 600;">
                        <i class="fas fa-ban"></i> Canceladas: ${cancelados}
                    </span>

                    ${pendentes > 0 ? `
                        <div style="margin-left: auto; display: flex; gap: 8px; align-items: center;">
                            <label style="display: flex; align-items: center; gap: 6px; cursor: pointer; font-size: 0.8rem; color: #4b5563; font-weight: 600;">
                                <input type="checkbox" id="checkSelecionarTodos" onchange="adminSimples.toggleSelecionarTodosNotas(this.checked)"
                                    style="width: 18px; height: 18px; cursor: pointer; accent-color: #10b981;">
                                Selecionar todos
                            </label>
                        </div>
                    ` : ''}
                </div>

                <div style="padding: 15px 25px; overflow-y: auto; flex: 1;">
                    ${alunosHTML}
                </div>

                <div style="padding: 15px 25px; background: #f8fafc; border-top: 1px solid #e5e7eb; display: flex; gap: 10px; justify-content: space-between; align-items: center; flex-shrink: 0; flex-wrap: wrap;">
                    <div style="font-size: 0.85rem; color: #6b7280;">
                        <i class="fas fa-info-circle"></i> 
                        <span id="infoSelecaoNotas">Selecione os alunos para liberar em massa</span>
                    </div>

                    <div style="display: flex; gap: 10px; flex-wrap: wrap;">
                        <button onclick="adminSimples.liberarNotasSelecionadas('${provaId}')" id="btnLiberarSelecionadas"
                                style="padding: 10px 24px; background: linear-gradient(135deg, #3b82f6, #2563eb); color: white; border: none; border-radius: 10px; cursor: pointer; font-weight: 600; display: flex; align-items: center; gap: 8px; opacity: 0.5; pointer-events: none;">
                            <i class="fas fa-check-double"></i> Liberar Selecionadas (<span id="countSelecionadas">0</span>)
                        </button>

                        ${pendentes > 0 ? `
                            <button onclick="adminSimples.liberarTodasNotasAdmin('${provaId}', '${(provaTitulo || '').replace(/'/g, "\\'")}')" 
                                    style="padding: 10px 24px; background: linear-gradient(135deg, #10b981, #059669); color: white; border: none; border-radius: 10px; cursor: pointer; font-weight: 600; display: flex; align-items: center; gap: 8px;">
                                <i class="fas fa-unlock-alt"></i> Liberar Todas (${pendentes})
                            </button>
                        ` : ''}

                        <button onclick="adminSimples.fecharModalLiberarNotas()" 
                                style="padding: 10px 24px; background: #6b7280; color: white; border: none; border-radius: 10px; cursor: pointer; font-weight: 600;">
                            Fechar
                        </button>
                    </div>
                </div>
            </div>
        `;
    },

    obterStatusOrdenacao(prova) {
        if (prova.cancelada === true) return 4; // Cancelada
        if (prova.publicada !== true) return 3; // Rascunho
        
        const agora = new Date();
        const dataLimite = prova.dataLimite ? new Date(prova.dataLimite) : null;
        
        if (dataLimite && dataLimite < agora) return 2; // Concluída
        return 1; // Ativa
    },

    processarArquivoAdaptar(file) {
        const extensoes = ['pdf', 'docx', 'doc'];
        const ext = file.name.split('.').pop().toLowerCase();
        
        if (!extensoes.includes(ext)) {
            this.showToast('❌ Tipo de arquivo não suportado', 'error');
            return;
        }
        
        if (file.size > 10 * 1024 * 1024) {
            this.showToast('❌ Arquivo muito grande. Máximo 10MB.', 'error');
            return;
        }
        
        this.arquivoSelecionado = file;
        
        const fileIcon = document.getElementById('fileIcon');
        if (fileIcon) {
            if (ext === 'pdf') {
                fileIcon.className = 'fas fa-file-pdf';
                fileIcon.style.color = '#dc2626';
            } else {
                fileIcon.className = 'fas fa-file-word';
                fileIcon.style.color = '#2b5797';
            }
        }
        
        document.getElementById('previewArquivo').style.display = 'block';
        document.getElementById('nomeArquivo').textContent = file.name;
        document.getElementById('tamanhoArquivo').textContent = `${(file.size / 1024).toFixed(2)} KB`;
        document.getElementById('opcoesAdaptacao').style.display = 'block';
    },

    // ============ ADAPTADORES (o código do admin espera estas funções) ============
    switchSection() {
        this.carregarProvas();
    },

    loadProvas(silent = false) {
        return this.carregarProvas(silent);
    },

    // Janela própria, para não depender do HTML do admin-simples
    amCriarModal() {
        if (document.getElementById('amModal')) return;
        document.body.insertAdjacentHTML('beforeend', `
            <div id="amModal" class="modal" style="display:none;position:fixed;inset:0;background:rgba(0,0,0,.5);z-index:9000;align-items:center;justify-content:center;">
                <div class="modal-content" style="background:white;border-radius:16px;width:95%;max-width:960px;max-height:92vh;display:flex;flex-direction:column;margin:0;padding:0;">
                    <div class="modal-header" style="display:flex;justify-content:space-between;align-items:center;padding:16px 20px;border-bottom:1px solid #e5e7eb;">
                        <h3 id="amModalTitle" style="margin:0;"></h3>
                        <button type="button" class="modal-close" onclick="adminSimples.amCloseModal()" style="background:none;border:none;font-size:28px;cursor:pointer;">&times;</button>
                    </div>
                    <div id="amModalBody" class="modal-body" style="padding:20px;overflow:auto;"></div>
                    <div class="modal-footer" style="display:flex;justify-content:flex-end;gap:10px;padding:14px 20px;border-top:1px solid #e5e7eb;">
                        <button type="button" onclick="adminSimples.amCloseModal()" style="padding:10px 18px;border:none;border-radius:8px;background:#6b7280;color:white;cursor:pointer;">Fechar</button>
                        <button type="button" id="amModalSaveBtn" style="padding:10px 18px;border:none;border-radius:8px;background:#10b981;color:white;cursor:pointer;">Salvar</button>
                    </div>
                </div>
            </div>`);
    },

    amConfigurarModal({ saveText = 'Salvar', onSave = null, hideSave = false } = {}) {
        this.amCriarModal();
        const btn = document.getElementById('amModalSaveBtn');
        btn.style.display = hideSave ? 'none' : '';
        btn.disabled = false;
        btn.innerHTML = saveText;
        btn.onclick = onSave;
    },

    amOpenModal() {
        this.amCriarModal();
        document.getElementById('amModal').style.display = 'flex';
    },

    amCloseModal() {
        const modal = document.getElementById('amModal');
        if (modal) modal.style.display = 'none';
    }
};