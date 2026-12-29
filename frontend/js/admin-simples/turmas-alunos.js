// frontend/js/admin-simples/turmas-alunos.js (extraído de admin-simples.js)
// Métodos da classe AdminSimples. São acoplados à classe pelo admin-simples.js,
// por isso este arquivo precisa ser carregado ANTES dele.
'use strict';

window.__adminSimplesMixins = window.__adminSimplesMixins || {};
window.__adminSimplesMixins['turmas-alunos'] = {
    async verAlunosTurma(id) {
        const turma = this.turmas.find(t => t.id === id || t._id === id);
        if (!turma) { this.showToast('❌ Turma não encontrada', 'error'); return; }

        try {
            this.showToast('👥 Carregando alunos...', 'info');
            const token = localStorage.getItem('auth_token');
            const response = await fetch('/api/admin/usuarios?role=aluno&limit=2000&leve=1', {
                headers: { 'Authorization': `Bearer ${token}` }
            });
            const data = await response.json();
            const todosAlunos = data.success ? (data.usuarios || []) : [];

            const alunosMatriculados = todosAlunos.filter(a => a.turma === turma.nome);
            const alunosDisponiveis = todosAlunos.filter(a => a.turma !== turma.nome);

            this._todosAlunosVerTurma = todosAlunos;
            this._turmaAtualVerAlunos = turma;

            this.mostrarModalGerenciarAlunos(turma, alunosMatriculados, alunosDisponiveis);
            this.showToast('✅ Alunos carregados!', 'success', 1500);
        } catch (error) {
            console.error('❌ Erro:', error);
            this.showToast('❌ ' + error.message, 'error');
        }
    },

    mostrarModalGerenciarAlunos(turma, alunosMatriculados, alunosDisponiveis) {
        const modalBody = document.getElementById('modalBody');
        if (!modalBody) return;

        modalBody.innerHTML = `
            <div style="padding:0;max-height:80vh;overflow-y:auto;">
                <div style="background:linear-gradient(135deg,#667eea,#764ba2);padding:20px;color:white;
                    position:sticky;top:0;z-index:10;">
                    <div style="display:flex;justify-content:space-between;align-items:center;">
                        <div>
                            <h3 style="margin:0;font-size:1.2rem;">${turma.nome}</h3>
                            <p style="margin:5px 0 0;opacity:0.9;">${turma.disciplina || ''}</p>
                        </div>
                        <div style="text-align:right;">
                            <span style="background:rgba(255,255,255,0.2);padding:4px 12px;border-radius:30px;font-size:0.85rem;">
                                <i class="fas fa-users"></i> ${alunosMatriculados.length} matriculados
                            </span>
                        </div>
                    </div>
                </div>

                <div style="display:flex;gap:10px;padding:15px 15px 0;border-bottom:2px solid #e2e8f0;">
                    <button class="tab-aluno active" onclick="adminSimples.mudarTabAluno('matriculados')" id="tab-matriculados"
                        style="padding:8px 16px;background:none;border:none;border-bottom:3px solid #667eea;
                               font-weight:600;color:#667eea;cursor:pointer;">
                        <i class="fas fa-check-circle"></i> Matriculados
                        <span style="background:#667eea;color:white;padding:2px 6px;border-radius:20px;margin-left:5px;">${alunosMatriculados.length}</span>
                    </button>
                    <button class="tab-aluno" onclick="adminSimples.mudarTabAluno('disponiveis')" id="tab-disponiveis"
                        style="padding:8px 16px;background:none;border:none;border-bottom:3px solid transparent;
                               font-weight:600;color:#6c757d;cursor:pointer;">
                        <i class="fas fa-user-plus"></i> Disponíveis
                        <span style="background:#e2e8f0;color:#4b5563;padding:2px 6px;border-radius:20px;margin-left:5px;">${alunosDisponiveis.length}</span>
                    </button>
                </div>

                <div id="conteudo-matriculados" class="tab-conteudo-aluno" style="display:block;padding:15px;">
                    ${this.gerarListaAlunosMatriculados(alunosMatriculados, turma.nome)}
                </div>
                <div id="conteudo-disponiveis" class="tab-conteudo-aluno" style="display:none;padding:15px;">
                    ${this.gerarListaAlunosDisponiveisComFiltro(alunosDisponiveis, turma.nome)}
                </div>
            </div>`;

        this.turmaAtual = turma;
        this.alunosMatriculados = alunosMatriculados;
        this.alunosDisponiveis = alunosDisponiveis;

        this.abrirModal(`<i class="fas fa-users"></i> Alunos - ${turma.nome}`, modalBody.innerHTML, false);
    },

    mudarTabAluno(tab) {
        document.querySelectorAll('.tab-aluno').forEach(btn => {
            btn.classList.remove('active');
            btn.style.borderBottomColor = 'transparent';
            btn.style.color = '#6c757d';
        });

        if (tab === 'matriculados') {
            const t = document.getElementById('tab-matriculados');
            if (t) { t.classList.add('active'); t.style.borderBottomColor = '#667eea'; t.style.color = '#667eea'; }
            const c = document.getElementById('conteudo-matriculados');
            if (c) c.style.display = 'block';
            const d = document.getElementById('conteudo-disponiveis');
            if (d) d.style.display = 'none';
        } else {
            const t = document.getElementById('tab-disponiveis');
            if (t) { t.classList.add('active'); t.style.borderBottomColor = '#667eea'; t.style.color = '#667eea'; }
            const c = document.getElementById('conteudo-matriculados');
            if (c) c.style.display = 'none';
            const d = document.getElementById('conteudo-disponiveis');
            if (d) d.style.display = 'block';
        }
    },

    gerarListaAlunosMatriculados(alunos, turmaNome) {
        if (!alunos || alunos.length === 0) {
            return `<div style="text-align:center;padding:40px;background:#f8fafc;border-radius:12px;">
                <i class="fas fa-user-graduate" style="font-size:48px;color:#cbd5e0;margin-bottom:15px;"></i>
                <h4 style="color:#64748b;margin-bottom:5px;">Nenhum aluno matriculado</h4>
                <p style="color:#94a3b8;font-size:14px;">Mude para "Disponíveis" para adicionar alunos</p>
            </div>`;
        }

        return alunos.map(aluno => {
            const iniciais = (aluno.nome || 'A').split(' ').map(n => n[0]).join('').substring(0, 2).toUpperCase();
            const temAcessibilidade = aluno.precisaAcessibilidade === true;
            const ativo = aluno.ativo !== false;

            return `
                <div style="background:white;border:1px solid #e2e8f0;border-radius:10px;padding:12px;
                    margin-bottom:10px;display:flex;align-items:center;gap:12px;">
                    <div style="width:45px;height:45px;background:linear-gradient(135deg,#667eea,#764ba2);
                        border-radius:50%;display:flex;align-items:center;justify-content:center;
                        color:white;font-weight:600;font-size:16px;flex-shrink:0;">${iniciais}</div>
                    <div style="flex:1;">
                        <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
                            <strong style="font-size:15px;color:#1e293b;">${aluno.nome}</strong>
                            ${temAcessibilidade ? '<span style="background:#e6f7ff;color:#0066cc;padding:2px 8px;border-radius:30px;font-size:10px;"><i class="fas fa-wheelchair"></i> Acessibilidade</span>' : ''}
                            ${!ativo ? '<span style="background:#fee2e2;color:#991b1b;padding:2px 8px;border-radius:30px;font-size:10px;">Inativo</span>' : ''}
                        </div>
                        <div style="display:flex;gap:15px;margin-top:4px;font-size:12px;color:#64748b;">
                            <span><i class="fas fa-envelope"></i> ${aluno.email || 'Sem email'}</span>
                            <span><i class="fas fa-id-card"></i> ${aluno.matricula || 'Sem matrícula'}</span>
                        </div>
                    </div>
                    <button class="btn-icon" onclick="adminSimples.removerAlunoDaTurma('${turmaNome}', '${aluno._id}', '${aluno.nome.replace(/'/g, "\\'")}')"
                        style="width:34px;height:34px;border:1px solid #fee2e2;border-radius:8px;
                               background:#fff5f5;cursor:pointer;">
                        <i class="fas fa-user-minus" style="color:#dc2626;"></i>
                    </button>
                </div>`;
        }).join('');
    },

    gerarListaAlunosDisponiveisComFiltro(alunos, turmaNome) {
        const turmasUnicas = [...new Set(
            (this._todosAlunosVerTurma || []).map(a => a.turma).filter(t => t && t.trim() !== '')
        )].sort();

        return `
            <div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:12px;padding:15px;margin-bottom:15px;">
                <div style="display:grid;grid-template-columns:2fr 1fr;gap:10px;margin-bottom:10px;">
                    <div style="position:relative;">
                        <i class="fas fa-search" style="position:absolute;left:12px;top:50%;transform:translateY(-50%);color:#94a3b8;"></i>
                        <input type="text" id="buscaDisponivel" placeholder="Buscar..."
                            style="width:100%;padding:10px 10px 10px 38px;border:2px solid #e2e8f0;
                                   border-radius:10px;font-size:14px;box-sizing:border-box;"
                            oninput="adminSimples.filtrarAlunosDisponiveis()">
                    </div>
                    <div style="position:relative;">
                        <i class="fas fa-school" style="position:absolute;left:12px;top:50%;transform:translateY(-50%);color:#94a3b8;pointer-events:none;"></i>
                        <select id="filtroTurmaDisponivel"
                            style="width:100%;padding:10px 10px 10px 38px;border:2px solid #e2e8f0;
                                   border-radius:10px;font-size:14px;background:white;appearance:none;box-sizing:border-box;"
                            onchange="adminSimples.filtrarAlunosDisponiveis()">
                            <option value="todas">🌐 Todas as turmas</option>
                            <option value="sem_turma">⚠️ Sem turma</option>
                            ${turmasUnicas.map(t => `<option value="${t}">${t}</option>`).join('')}
                        </select>
                    </div>
                </div>
                <div style="display:flex;justify-content:space-between;align-items:center;font-size:13px;color:#64748b;">
                    <span id="contadorDisponiveis"><strong>${alunos.length}</strong> aluno(s) disponível(is)</span>
                    <button onclick="adminSimples.limparFiltrosDisponiveis()"
                        style="background:none;border:none;color:#667eea;cursor:pointer;font-size:12px;
                               font-weight:600;display:flex;align-items:center;gap:5px;">
                        <i class="fas fa-eraser"></i> Limpar
                    </button>
                </div>
            </div>
            <div id="listaDisponiveisContainer">
                ${this.gerarCardsAlunosDisponiveis(alunos, turmaNome)}
            </div>`;
    },

    gerarCardsAlunosDisponiveis(alunos, turmaNome) {
        if (!alunos || alunos.length === 0) {
            return `<div style="text-align:center;padding:40px;background:#f8fafc;border-radius:12px;">
                <i class="fas fa-user-check" style="font-size:48px;color:#cbd5e0;margin-bottom:15px;"></i>
                <h4 style="color:#64748b;margin-bottom:5px;">Nenhum aluno disponível</h4>
                <p style="color:#94a3b8;font-size:14px;">Ajuste os filtros</p>
            </div>`;
        }

        return alunos.map(aluno => {
            const iniciais = (aluno.nome || 'A').split(' ').map(n => n[0]).join('').substring(0, 2).toUpperCase();
            const turmaAtual = aluno.turma || 'Sem turma';
            const temAcessibilidade = aluno.precisaAcessibilidade === true;
            const ativo = aluno.ativo !== false;

            return `
                <div style="background:white;border:1px solid #e2e8f0;border-radius:10px;padding:12px;
                    margin-bottom:10px;display:flex;align-items:center;gap:12px;transition:all 0.2s;"
                    onmouseover="this.style.borderColor='#10b981';this.style.boxShadow='0 4px 12px rgba(16,185,129,0.1)'"
                    onmouseout="this.style.borderColor='#e2e8f0';this.style.boxShadow='none'">
                    <div style="width:45px;height:45px;background:linear-gradient(135deg,#94a3b8,#64748b);
                        border-radius:50%;display:flex;align-items:center;justify-content:center;
                        color:white;font-weight:600;font-size:16px;flex-shrink:0;">${iniciais}</div>
                    <div style="flex:1;">
                        <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
                            <strong style="font-size:15px;color:#1e293b;">${aluno.nome}</strong>
                            ${temAcessibilidade ? '<span style="background:#e6f7ff;color:#0066cc;padding:2px 8px;border-radius:30px;font-size:10px;"><i class="fas fa-wheelchair"></i></span>' : ''}
                            ${!ativo ? '<span style="background:#fee2e2;color:#991b1b;padding:2px 8px;border-radius:30px;font-size:10px;">Inativo</span>' : ''}
                        </div>
                        <div style="display:flex;gap:15px;margin-top:4px;font-size:12px;color:#64748b;flex-wrap:wrap;">
                            <span><i class="fas fa-envelope"></i> ${aluno.email || 'Sem email'}</span>
                            <span><i class="fas fa-id-card"></i> ${aluno.matricula || 'Sem matrícula'}</span>
                            <span style="background:${turmaAtual === 'Sem turma' ? '#fef3c7' : '#e0e7ff'};
                                color:${turmaAtual === 'Sem turma' ? '#92400e' : '#3730a3'};
                                padding:1px 8px;border-radius:20px;font-size:11px;font-weight:500;">
                                <i class="fas fa-school"></i> ${turmaAtual}
                            </span>
                        </div>
                    </div>
                    <button onclick="adminSimples.adicionarAlunoNaTurma('${turmaNome}', '${aluno._id}', '${aluno.nome.replace(/'/g, "\\'")}')"
                        style="background:#10b981;border:none;color:white;padding:8px 16px;border-radius:8px;
                               cursor:pointer;font-size:13px;display:flex;align-items:center;gap:5px;white-space:nowrap;">
                        <i class="fas fa-user-plus"></i> Adicionar
                    </button>
                </div>`;
        }).join('');
    },

    filtrarAlunosDisponiveis() {
        const busca = (document.getElementById('buscaDisponivel')?.value || '').toLowerCase().trim();
        const filtroTurma = document.getElementById('filtroTurmaDisponivel')?.value || 'todas';
        const turmaAtual = this.turmaAtual?.nome;

        let alunos = (this._todosAlunosVerTurma || []).filter(a => a.turma !== turmaAtual);

        if (filtroTurma === 'sem_turma') {
            alunos = alunos.filter(a => !a.turma || a.turma.trim() === '');
        } else if (filtroTurma !== 'todas') {
            alunos = alunos.filter(a => a.turma === filtroTurma);
        }

        if (busca) {
            alunos = alunos.filter(a =>
                (a.nome && a.nome.toLowerCase().includes(busca)) ||
                (a.email && a.email.toLowerCase().includes(busca)) ||
                (a.matricula && a.matricula.toLowerCase().includes(busca)));
        }

        const container = document.getElementById('listaDisponiveisContainer');
        if (container) container.innerHTML = this.gerarCardsAlunosDisponiveis(alunos, turmaAtual);

        const contador = document.getElementById('contadorDisponiveis');
        if (contador) contador.innerHTML = `<strong>${alunos.length}</strong> aluno(s) encontrado(s)`;
    },

    limparFiltrosDisponiveis() {
        const busca = document.getElementById('buscaDisponivel');
        const filtroTurma = document.getElementById('filtroTurmaDisponivel');
        if (busca) busca.value = '';
        if (filtroTurma) filtroTurma.value = 'todas';
        this.filtrarAlunosDisponiveis();
    },

    async adicionarAlunoNaTurma(turmaNome, alunoId, alunoNome) {
        if (!turmaNome || !alunoId) { this.showToast('❌ Dados inválidos', 'error'); return; }

        const confirmar = await this.confirmar(
            '➕ Adicionar Aluno',
            `Adicionar <strong>${alunoNome}</strong> à turma <strong>${turmaNome}</strong>?`
        );
        if (!confirmar) return;

        try {
            this.showToast('🔄 Adicionando...', 'info');
            const token = localStorage.getItem('auth_token');
            const response = await fetch(`/api/admin/usuarios/${alunoId}`, {
                method: 'PUT',
                headers: { 'Authorization': `Bearer ${token}`, 'Content-Type': 'application/json' },
                body: JSON.stringify({ turma: turmaNome })
            });
            const data = await response.json();
            if (data.success) {
                this.showToast(`✅ ${alunoNome} adicionado!`, 'success');
                const turmaId = this.turmaAtual?.id || this.turmaAtual?._id;
                if (turmaId) await this.verAlunosTurma(turmaId);
            } else {
                throw new Error(data.error || 'Erro');
            }
        } catch (error) {
            console.error('❌ Erro:', error);
            this.showToast('❌ ' + error.message, 'error');
        }
    },

    async removerAlunoDaTurma(turmaNome, alunoId, alunoNome) {
        const confirmar = await this.confirmar(
            '🗑️ Remover Aluno',
            `Remover <strong>${alunoNome}</strong> desta turma?`
        );
        if (!confirmar) return;

        try {
            this.showToast('🔄 Removendo...', 'info');
            const token = localStorage.getItem('auth_token');
            const response = await fetch(`/api/admin/usuarios/${alunoId}`, {
                method: 'PUT',
                headers: { 'Authorization': `Bearer ${token}`, 'Content-Type': 'application/json' },
                body: JSON.stringify({ turma: '' })
            });
            const data = await response.json();
            if (data.success) {
                this.showToast(`✅ ${alunoNome} removido!`, 'success');
                const turmaId = this.turmaAtual?.id || this.turmaAtual?._id;
                if (turmaId) await this.verAlunosTurma(turmaId);
            } else {
                throw new Error(data.error || 'Erro');
            }
        } catch (error) {
            console.error('❌ Erro:', error);
            this.showToast('❌ ' + error.message, 'error');
        }
    },

    async verProvasTurma(id) {
        const turma = this.turmas.find(t => t.id === id || t._id === id);
        if (!turma) return;

        try {
            this.showToast('📚 Carregando provas...', 'info');
            const token = localStorage.getItem('auth_token');
            const response = await fetch(`/api/turmas/${id}/provas`, {
                headers: { 'Authorization': `Bearer ${token}` }
            });
            const data = await response.json();
            const provas = data.success ? data.provas : [];

            if (provas.length === 0) {
                this.showToast('ℹ️ Nenhuma prova cadastrada', 'info');
                return;
            }

            let html = `<div style="padding:20px;max-height:60vh;overflow-y:auto;">
                <h3 style="margin:0 0 15px;"><i class="fas fa-file-alt" style="color:#3498db;"></i>
                    Provas: ${turma.nome} <span style="font-size:14px;color:#6c757d;">(${provas.length})</span>
                </h3>
                <table style="width:100%;border-collapse:collapse;">
                    <thead>
                        <tr style="background:#f8f9fa;">
                            <th style="padding:10px;text-align:left;">Título</th>
                            <th style="padding:10px;text-align:left;">Professor</th>
                            <th style="padding:10px;text-align:center;">Data Limite</th>
                            <th style="padding:10px;text-align:center;">Status</th>
                        </tr>
                    </thead>
                    <tbody>`;

            provas.forEach(prova => {
                const agora = new Date();
                const dataLimite = prova.dataLimite ? new Date(prova.dataLimite) : null;
                let statusClass = 'active';
                let statusText = 'Ativa';

                if (prova.cancelada) { statusClass = 'inactive'; statusText = 'Cancelada'; }
                else if (!prova.publicada) { statusClass = 'pending'; statusText = 'Rascunho'; }
                else if (dataLimite && dataLimite < agora) { statusClass = 'inactive'; statusText = 'Expirada'; }

                html += `<tr style="border-bottom:1px solid #e9ecef;">
                    <td style="padding:10px;"><strong>${prova.titulo || 'N/A'}</strong></td>
                    <td style="padding:10px;">${prova.professor?.nome || prova.professor || '-'}</td>
                    <td style="padding:10px;text-align:center;">${dataLimite ? dataLimite.toLocaleDateString('pt-BR') : 'Sem data'}</td>
                    <td style="padding:10px;text-align:center;">
                        <span class="status-badge ${statusClass}">${statusText}</span>
                    </td>
                </tr>`;
            });

            html += `</tbody></table></div>`;
            this.abrirModal(`📚 Provas da Turma: ${turma.nome}`, html, false);
        } catch (error) {
            console.error('❌ Erro:', error);
            this.showToast('❌ ' + error.message, 'error');
        }
    },
};