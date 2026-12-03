// frontend/js/admin-simples/cursos.js (extraído de admin-simples.js)
// Métodos da classe AdminSimples. São acoplados à classe pelo admin-simples.js,
// por isso este arquivo precisa ser carregado ANTES dele.
'use strict';

window.__adminSimplesMixins = window.__adminSimplesMixins || {};
window.__adminSimplesMixins['cursos'] = {
    // ============================================================================
    // CURSOS
    // ============================================================================
    async carregarCursos() {
        const contentArea = document.getElementById('contentArea');
        if (!contentArea) return;

        contentArea.innerHTML = `<div class="loading-spinner"><div class="spinner"></div><p>Carregando cursos...</p></div>`;

        try {
            const token = localStorage.getItem('auth_token');

            const eixosRes = await fetch('/api/admin/eixos', { headers: { 'Authorization': `Bearer ${token}` } });
            const eixosData = await eixosRes.json();
            this.eixos = eixosData.success ? eixosData.eixos : [];

            const cursosRes = await fetch('/api/admin/cursos', { headers: { 'Authorization': `Bearer ${token}` } });
            const cursosData = await cursosRes.json();
            this.cursos = cursosData.success ? cursosData.cursos : [];

            contentArea.innerHTML = this.renderizarCursos();
        } catch (error) {
            console.error('❌ Erro ao carregar cursos:', error);
            contentArea.innerHTML = `<p style="color:red;">Erro: ${error.message}</p>`;
        }
    },

    renderizarCursos() {
        const eixosMap = {};
        this.eixos.forEach(eixo => { eixosMap[eixo._id] = eixo; });

        return `
            <div class="cursos-container">
                <div class="page-header">
                    <h1><i class="fas fa-graduation-cap"></i> Cursos</h1>
                    <button class="btn-primary" onclick="adminSimples.abrirModalCurso()">
                        <i class="fas fa-plus"></i> Novo Curso
                    </button>
                </div>
                <div class="cursos-list">
                    ${this.cursos.map(curso => {
                        let eixo = null;
                        if (curso.eixoId && typeof curso.eixoId === 'object') eixo = curso.eixoId;
                        else if (curso.eixoId && eixosMap[curso.eixoId]) eixo = eixosMap[curso.eixoId];

                        const icone = eixo?.icone || 'fa-graduation-cap';
                        const cor = eixo?.cor || '#667eea';
                        const eixoLabel = eixo?.label || 'Eixo não definido';

                        return `
                            <div class="curso-card" style="border-left:4px solid ${cor};">
                                <div class="curso-header">
                                    <div class="curso-title">
                                        <i class="fas ${icone}" style="color:${cor};"></i>
                                        <h3>${curso.nome}</h3>
                                        <span class="eixo-badge" style="background:${cor}20;color:${cor};border:1px solid ${cor}40;">
                                            <i class="fas ${icone}"></i> ${eixoLabel}
                                        </span>
                                    </div>
                                    <div class="curso-actions">
                                        <button class="btn-icon" onclick="adminSimples.editarCurso('${curso._id}')" title="Editar curso">
                                            <i class="fas fa-edit"></i>
                                        </button>
                                        <button class="btn-icon danger" onclick="adminSimples.excluirCurso('${curso._id}')" title="Excluir curso">
                                            <i class="fas fa-trash"></i>
                                        </button>
                                    </div>
                                </div>

                                <div class="turmas-section">
                                    <div class="turmas-header">
                                        <span class="turmas-title">
                                            <i class="fas fa-users"></i> Turmas (${curso.turmas?.length || 0})
                                        </span>
                                        <button class="btn-add-turma" onclick="adminSimples.abrirModalTurmaCurricular('${curso._id}')">
                                            <i class="fas fa-plus"></i> Nova Turma
                                        </button>
                                    </div>
                                    <div class="turmas-list">
                                        ${curso.turmas?.map(t => `
                                            <div class="turma-item ${t.ativa ? '' : 'inativa'}">
                                                <span class="turma-codigo">${t.codigo}</span>
                                                <span class="turma-periodo">${t.periodo}ª Série</span>
                                                <span class="turma-vagas">${t.vagas} vagas</span>
                                                <span class="turma-status ${t.ativa ? 'ativa' : 'inativa'}">
                                                    ${t.ativa ? 'Ativa' : 'Inativa'}
                                                </span>
                                                <div class="turma-actions">
                                                    <button class="btn-icon-small" onclick="adminSimples.editarTurmaCurricular('${curso._id}', '${t._id}')" title="Editar">
                                                        <i class="fas fa-edit"></i>
                                                    </button>
                                                    <button class="btn-icon-small danger" onclick="adminSimples.excluirTurmaCurricular('${curso._id}', '${t._id}')" title="Excluir">
                                                        <i class="fas fa-trash"></i>
                                                    </button>
                                                </div>
                                            </div>
                                        `).join('') || '<p class="sem-turmas">Nenhuma turma cadastrada</p>'}
                                    </div>
                                </div>

                                <div class="curso-footer">
                                    <span class="curso-data">
                                        <i class="fas fa-calendar-alt"></i>
                                        Criado em: ${new Date(curso.createdAt).toLocaleDateString('pt-BR')}
                                    </span>
                                    <span class="curso-status ${curso.ativo ? 'ativo' : 'inativo'}">
                                        ${curso.ativo ? 'Ativo' : 'Inativo'}
                                    </span>
                                </div>
                            </div>`;
                    }).join('')}
                    ${this.cursos.length === 0 ? `
                        <div class="empty-state">
                            <i class="fas fa-graduation-cap"></i>
                            <h3>Nenhum curso cadastrado</h3>
                            <p>Clique em "Novo Curso" para começar</p>
                        </div>` : ''}
                </div>
            </div>
            <style>
                .cursos-container { padding:24px; max-width:1200px; margin:0 auto; }
                .page-header { display:flex; justify-content:space-between; align-items:center; margin-bottom:30px; }
                .page-header h1 { margin:0; font-size:24px; color:#1f2937; display:flex; align-items:center; gap:10px; }
                .cursos-list { display:flex; flex-direction:column; gap:20px; }
                .curso-card { background:white; border-radius:16px; padding:20px;
                    box-shadow:0 2px 8px rgba(0,0,0,0.05); border:1px solid #e5e7eb; transition:all 0.3s; }
                .curso-card:hover { box-shadow:0 4px 12px rgba(0,0,0,0.1); }
                .curso-header { display:flex; justify-content:space-between; align-items:center;
                    margin-bottom:20px; padding-bottom:15px; border-bottom:1px solid #e5e7eb; }
                .curso-title { display:flex; align-items:center; gap:12px; flex-wrap:wrap; }
                .curso-title i { font-size:24px; }
                .curso-title h3 { margin:0; font-size:18px; color:#1f2937; }
                .eixo-badge { padding:4px 12px; border-radius:30px; font-size:12px;
                    display:flex; align-items:center; gap:5px; }
                .curso-actions { display:flex; gap:8px; }
                .turmas-section { background:#f9fafb; border-radius:12px; padding:15px; margin-bottom:15px; }
                .turmas-header { display:flex; justify-content:space-between; align-items:center; margin-bottom:15px; }
                .turmas-title { font-size:14px; font-weight:600; color:#4b5563;
                    display:flex; align-items:center; gap:8px; }
                .btn-add-turma { background:#10b981; color:white; border:none; padding:6px 12px;
                    border-radius:6px; font-size:12px; cursor:pointer; display:flex; align-items:center; gap:5px; }
                .turmas-list { display:flex; flex-direction:column; gap:8px; }
                .turma-item { background:white; border-radius:8px; padding:12px; display:flex;
                    align-items:center; gap:15px; border:1px solid #e5e7eb; }
                .turma-item.inativa { opacity:0.7; background:#f3f4f6; }
                .turma-codigo { font-weight:600; color:#1f2937; min-width:80px; }
                .turma-periodo { background:#667eea; color:white; padding:2px 8px; border-radius:20px; font-size:11px; }
                .turma-vagas { color:#6b7280; font-size:13px; }
                .turma-status { padding:2px 8px; border-radius:20px; font-size:11px; font-weight:500; }
                .turma-status.ativa { background:#d1fae5; color:#065f46; }
                .turma-status.inativa { background:#fee2e2; color:#991b1b; }
                .turma-actions { margin-left:auto; display:flex; gap:5px; }
                .btn-icon-small { width:28px; height:28px; border:none; background:transparent;
                    color:#6b7280; cursor:pointer; border-radius:4px; }
                .btn-icon-small:hover { background:#f3f4f6; }
                .btn-icon-small.danger:hover { color:#dc3545; }
                .sem-turmas { text-align:center; color:#9ca3af; padding:20px; margin:0; }
                .curso-footer { display:flex; justify-content:space-between; align-items:center;
                    font-size:12px; color:#6b7280; }
                .curso-data i { margin-right:5px; }
                .curso-status { padding:4px 12px; border-radius:30px; }
                .curso-status.ativo { background:#d1fae5; color:#065f46; }
                .curso-status.inativo { background:#fee2e2; color:#991b1b; }
                .empty-state { text-align:center; padding:60px; background:white; border-radius:16px; }
                .empty-state i { font-size:64px; color:#d1d5db; margin-bottom:15px; }
                .empty-state h3 { color:#374151; margin-bottom:10px; }
                .empty-state p { color:#6b7280; margin-bottom:20px; }
            </style>`;
    },

    abrirModalCurso(cursoId = null) {
        const curso = cursoId ? this.cursos.find(c => c._id === cursoId) : null;

        const conteudo = `
            <form id="cursoForm">
                <div class="form-group">
                    <label>Nome do Curso</label>
                    <input type="text" id="cursoNome" class="form-control" value="${curso?.nome || ''}"
                        placeholder="Ex: TÉCNICO EM DESENVOLVIMENTO DE SISTEMAS" required>
                </div>
                <div class="form-group">
                    <label>Eixo</label>
                    <select id="cursoEixoId" class="form-control" required>
                        <option value="">Selecione um eixo...</option>
                        ${this.eixos.map(e => `
                            <option value="${e._id}"
                                ${curso?.eixoId?._id === e._id || curso?.eixoId === e._id ? 'selected' : ''}>
                                ${e.label}
                            </option>
                        `).join('')}
                    </select>
                </div>
                ${curso ? `
                    <div style="background:#f8fafc;border-radius:10px;padding:15px;margin-top:15px;">
                        <div style="display:flex;align-items:center;gap:10px;">
                            <input type="checkbox" id="cursoAtivo" ${curso.ativo !== false ? 'checked' : ''}>
                            <label for="cursoAtivo" style="font-weight:600;cursor:pointer;">Curso Ativo</label>
                        </div>
                    </div>` : ''}
            </form>`;

        const titulo = cursoId
            ? '<i class="fas fa-edit"></i> Editar Curso'
            : '<i class="fas fa-plus"></i> Novo Curso';

        this.abrirModal(titulo, conteudo, true, () => this.salvarCurso(cursoId));
    },

    async salvarCurso(cursoId = null) {
        try {
            const dados = {
                nome: document.getElementById('cursoNome').value,
                eixoId: document.getElementById('cursoEixoId').value
            };

            if (!dados.nome || !dados.eixoId) {
                this.showToast('❌ Nome e eixo são obrigatórios', 'error');
                return;
            }

            this.showToast('🔄 Salvando curso...', 'info');
            const token = localStorage.getItem('auth_token');
            const url = cursoId ? `/api/admin/cursos/${cursoId}` : '/api/admin/cursos';
            const method = cursoId ? 'PUT' : 'POST';

            const response = await fetch(url, {
                method,
                headers: { 'Authorization': `Bearer ${token}`, 'Content-Type': 'application/json' },
                body: JSON.stringify(dados)
            });
            const data = await response.json();

            if (data.success) {
                this.showToast(cursoId ? '✅ Curso atualizado!' : '✅ Curso criado!', 'success');
                this.fecharModal();
                await this.carregarCursos();
            } else {
                throw new Error(data.error || 'Erro ao salvar curso');
            }
        } catch (error) {
            console.error('❌ Erro:', error);
            this.showToast('❌ ' + error.message, 'error');
        }
    },

    editarCurso(cursoId) { this.abrirModalCurso(cursoId); },

    async excluirCurso(cursoId) {
        const confirmar = await this.confirmar(
            '🗑️ Excluir Curso',
            'Tem certeza? Todas as turmas serão removidas.'
        );
        if (!confirmar) return;

        try {
            const token = localStorage.getItem('auth_token');
            const response = await fetch(`/api/admin/cursos/${cursoId}`, {
                method: 'DELETE',
                headers: { 'Authorization': `Bearer ${token}` }
            });
            const data = await response.json();
            if (data.success) {
                this.showToast('✅ Curso excluído!', 'success');
                await this.carregarCursos();
            } else {
                throw new Error(data.error);
            }
        } catch (error) {
            this.showToast('❌ ' + error.message, 'error');
        }
    },

    // 🔥 ESTE É O MÉTODO QUE ESTAVA FALTANDO (o erro que você reportou!)
    editarTurmaCurricular(cursoId, turmaId) {
        console.log('✏️ Editando turma curricular:', { cursoId, turmaId });
        this.abrirModalTurmaCurricular(cursoId, turmaId);
    },

    abrirModalTurmaCurricular(cursoId, turmaId = null) {
        const curso = this.cursos.find(c => c._id === cursoId);
        if (!curso) {
            this.showToast('❌ Curso não encontrado', 'error');
            return;
        }

        this.cursoAtual = curso;
        const turma = turmaId ? curso.turmas.find(t => t._id === turmaId) : null;

        const conteudo = `
            <form id="turmaCurricularForm">
                <div style="padding:20px;">
                    <h4 style="margin-bottom:15px;color:#1f2937;">Curso: ${curso.nome}</h4>
                    <div class="form-group" style="margin-bottom:15px;">
                        <label style="display:block;margin-bottom:5px;font-weight:600;">Código da Turma</label>
                        <input type="text" id="turmaCodigo" class="form-control" value="${turma?.codigo || ''}"
                            placeholder="Ex: 101" required
                            style="width:100%;padding:10px;border:2px solid #e5e7eb;border-radius:8px;">
                    </div>
                    <div class="form-group" style="margin-bottom:15px;">
                        <label style="display:block;margin-bottom:5px;font-weight:600;">Série</label>
                        <select id="turmaPeriodo" class="form-control" required
                            style="width:100%;padding:10px;border:2px solid #e5e7eb;border-radius:8px;">
                            <option value="1" ${turma?.periodo === '1' ? 'selected' : ''}>1ª Série</option>
                            <option value="2" ${turma?.periodo === '2' ? 'selected' : ''}>2ª Série</option>
                            <option value="3" ${turma?.periodo === '3' ? 'selected' : ''}>3ª Série</option>
                            <option value="4" ${turma?.periodo === '4' ? 'selected' : ''}>4ª Série</option>
                        </select>
                    </div>
                    <div class="form-group" style="margin-bottom:15px;">
                        <label style="display:block;margin-bottom:5px;font-weight:600;">Vagas</label>
                        <input type="number" id="turmaVagas" class="form-control" value="${turma?.vagas || 40}"
                            min="1" max="100"
                            style="width:100%;padding:10px;border:2px solid #e5e7eb;border-radius:8px;">
                    </div>
                    <div style="background:#f8fafc;border-radius:10px;padding:15px;margin-bottom:15px;">
                        <div style="display:flex;align-items:center;gap:10px;">
                            <input type="checkbox" id="turmaAtiva" ${turma?.ativa !== false ? 'checked' : ''}>
                            <label for="turmaAtiva" style="font-weight:600;cursor:pointer;">Turma Ativa</label>
                        </div>
                    </div>
                </div>
            </form>`;

        const titulo = turmaId
            ? '<i class="fas fa-edit"></i> Editar Turma do Curso'
            : '<i class="fas fa-plus"></i> Nova Turma no Curso';

        this.abrirModal(titulo, conteudo, true, () => this.salvarTurmaCurricular(cursoId, turmaId));
    },

    async salvarTurmaCurricular(cursoId, turmaId = null) {
        try {
            const dados = {
                codigo: document.getElementById('turmaCodigo')?.value,
                periodo: document.getElementById('turmaPeriodo')?.value,
                vagas: parseInt(document.getElementById('turmaVagas')?.value) || 40,
                ativa: document.getElementById('turmaAtiva')?.checked !== false
            };

            if (!dados.codigo || !dados.periodo) {
                this.showToast('❌ Código e série são obrigatórios', 'error');
                return;
            }

            this.showToast('🔄 Salvando turma curricular...', 'info');
            const token = localStorage.getItem('auth_token');
            const url = turmaId
                ? `/api/admin/cursos/${cursoId}/turmas/${turmaId}`
                : `/api/admin/cursos/${cursoId}/turmas`;
            const method = turmaId ? 'PUT' : 'POST';

            const response = await fetch(url, {
                method,
                headers: { 'Authorization': `Bearer ${token}`, 'Content-Type': 'application/json' },
                body: JSON.stringify(dados)
            });
            const data = await response.json();

            if (data.success) {
                this.showToast(turmaId ? '✅ Turma atualizada!' : '✅ Turma criada!', 'success');
                this.fecharModal();
                await this.carregarCursos();
            } else {
                throw new Error(data.error || 'Erro ao salvar turma curricular');
            }
        } catch (error) {
            console.error('❌ Erro:', error);
            this.showToast('❌ ' + error.message, 'error');
        }
    },

    async excluirTurmaCurricular(cursoId, turmaId) {
        const curso = this.cursos.find(c => c._id === cursoId);
        if (!curso) return;
        const turma = curso.turmas.find(t => t._id === turmaId);
        if (!turma) return;

        const confirmar = await this.confirmar(
            '🗑️ Excluir Turma',
            `Excluir <strong>${turma.codigo} - ${turma.periodo}ª Série</strong> do curso <strong>${curso.nome}</strong>?`
        );
        if (!confirmar) return;

        try {
            this.showToast('🔄 Excluindo...', 'info');
            const token = localStorage.getItem('auth_token');
            const response = await fetch(`/api/admin/cursos/${cursoId}/turmas/${turmaId}`, {
                method: 'DELETE',
                headers: { 'Authorization': `Bearer ${token}` }
            });
            const data = await response.json();
            if (data.success) {
                this.showToast('✅ Turma curricular excluída!', 'success');
                await this.carregarCursos();
            } else {
                throw new Error(data.error || 'Erro');
            }
        } catch (error) {
            console.error('❌ Erro:', error);
            this.showToast('❌ ' + error.message, 'error');
        }
    },
};
