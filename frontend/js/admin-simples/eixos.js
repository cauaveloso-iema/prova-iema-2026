// frontend/js/admin-simples/eixos.js (extraído de admin-simples.js)
// Métodos da classe AdminSimples. São acoplados à classe pelo admin-simples.js,
// por isso este arquivo precisa ser carregado ANTES dele.
'use strict';

window.__adminSimplesMixins = window.__adminSimplesMixins || {};
window.__adminSimplesMixins['eixos'] = {
    // ============================================================================
    // EIXOS
    // ============================================================================
    async carregarEixos() {
        const contentArea = document.getElementById('contentArea');
        if (!contentArea) return;

        contentArea.innerHTML = `<div class="loading-spinner"><div class="spinner"></div><p>Carregando eixos...</p></div>`;

        try {
            const token = localStorage.getItem('auth_token');
            const response = await fetch('/api/admin/eixos', {
                headers: { 'Authorization': `Bearer ${token}` }
            });
            const data = await response.json();
            this.eixos = data.success ? data.eixos : [];
            contentArea.innerHTML = this.renderizarEixos();
        } catch (error) {
            contentArea.innerHTML = `<p style="color:red;">Erro: ${error.message}</p>`;
        }
    },

    renderizarEixos() {
        return `
            <div class="eixos-container">
                <div class="page-header">
                    <h1><i class="fas fa-sitemap"></i> Eixos Tecnológicos</h1>
                    <button class="btn-primary" onclick="adminSimples.abrirModalEixo()">
                        <i class="fas fa-plus"></i> Novo Eixo
                    </button>
                </div>
                <div class="eixos-grid">
                    ${this.eixos.map(eixo => `
                        <div class="eixo-card" style="border-left:4px solid ${eixo.cor};">
                            <div class="eixo-header">
                                <div>
                                    <i class="fas ${eixo.icone}" style="color:${eixo.cor};"></i>
                                    <h3>${eixo.label}</h3>
                                </div>
                                <div class="eixo-actions">
                                    <button onclick="adminSimples.editarEixo('${eixo._id}')"><i class="fas fa-edit"></i></button>
                                    <button onclick="adminSimples.excluirEixo('${eixo._id}')"><i class="fas fa-trash"></i></button>
                                </div>
                            </div>
                            <p class="eixo-nome">${eixo.nome}</p>
                        </div>
                    `).join('')}
                </div>
            </div>
            <style>
                .eixos-container { padding:24px; }
                .page-header { display:flex; justify-content:space-between; margin-bottom:20px; }
                .page-header h1 { margin:0; font-size:24px; color:#1f2937; display:flex; align-items:center; gap:10px; }
                .eixos-grid { display:grid; grid-template-columns:repeat(auto-fill,minmax(300px,1fr)); gap:20px; }
                .eixo-card { background:white; border-radius:12px; padding:20px; box-shadow:0 2px 8px rgba(0,0,0,0.1); }
                .eixo-header { display:flex; justify-content:space-between; align-items:center; margin-bottom:10px; }
                .eixo-header div:first-child { display:flex; align-items:center; gap:10px; }
                .eixo-header i { font-size:24px; }
                .eixo-header h3 { margin:0; font-size:16px; }
                .eixo-nome { color:#666; font-size:12px; margin:0; }
                .eixo-actions button { background:none; border:none; cursor:pointer; padding:5px; color:#666; }
                .eixo-actions button:hover { color:#333; }
            </style>`;
    },

    abrirModalEixo(eixoId = null) {
        const eixo = eixoId ? this.eixos.find(e => e._id === eixoId) : null;

        const conteudo = `
            <form id="eixoForm">
                <div class="form-group">
                    <label>Nome (identificador)</label>
                    <input type="text" id="eixoNome" class="form-control" value="${eixo?.nome || ''}"
                        placeholder="Ex: desenvolvimento" required>
                    <small>Usado internamente</small>
                </div>
                <div class="form-group">
                    <label>Label (exibição)</label>
                    <input type="text" id="eixoLabel" class="form-control" value="${eixo?.label || ''}"
                        placeholder="Ex: 💻 Desenvolvimento de Sistemas" required>
                </div>
                <div class="form-row">
                    <div class="form-group">
                        <label>Cor</label>
                        <input type="color" id="eixoCor" class="form-control" value="${eixo?.cor || '#667eea'}">
                    </div>
                    <div class="form-group">
                        <label>Ícone</label>
                        <select id="eixoIcone" class="form-control">
                            <option value="fa-graduation-cap" ${eixo?.icone === 'fa-graduation-cap' ? 'selected' : ''}>🎓 Graduação</option>
                            <option value="fa-code" ${eixo?.icone === 'fa-code' ? 'selected' : ''}>💻 Código</option>
                            <option value="fa-network-wired" ${eixo?.icone === 'fa-network-wired' ? 'selected' : ''}>🌐 Rede</option>
                            <option value="fa-utensils" ${eixo?.icone === 'fa-utensils' ? 'selected' : ''}>🍳 Gastronomia</option>
                            <option value="fa-chart-line" ${eixo?.icone === 'fa-chart-line' ? 'selected' : ''}>📊 Gestão</option>
                            <option value="fa-leaf" ${eixo?.icone === 'fa-leaf' ? 'selected' : ''}>🌱 Ambiente</option>
                        </select>
                    </div>
                </div>
                <div class="form-group">
                    <label>Descrição</label>
                    <textarea id="eixoDescricao" class="form-control" rows="3">${eixo?.descricao || ''}</textarea>
                </div>
            </form>`;

        const titulo = eixoId
            ? '<i class="fas fa-edit"></i> Editar Eixo'
            : '<i class="fas fa-plus"></i> Novo Eixo';

        // 🔥 ABRE COM CALLBACK ISOLADO
        this.abrirModal(titulo, conteudo, true, () => this.salvarEixo(eixoId));
    },

    async salvarEixo(eixoId = null) {
        try {
            const dados = {
                nome: document.getElementById('eixoNome').value,
                label: document.getElementById('eixoLabel').value,
                cor: document.getElementById('eixoCor').value,
                icone: document.getElementById('eixoIcone').value,
                descricao: document.getElementById('eixoDescricao').value
            };

            const token = localStorage.getItem('auth_token');
            const url = eixoId ? `/api/admin/eixos/${eixoId}` : '/api/admin/eixos';
            const method = eixoId ? 'PUT' : 'POST';

            this.showToast('🔄 Salvando eixo...', 'info');

            const response = await fetch(url, {
                method,
                headers: { 'Authorization': `Bearer ${token}`, 'Content-Type': 'application/json' },
                body: JSON.stringify(dados)
            });
            const data = await response.json();

            if (data.success) {
                this.showToast(eixoId ? '✅ Eixo atualizado!' : '✅ Eixo criado!', 'success');
                this.fecharModal();
                await this.carregarEixos();
            } else {
                throw new Error(data.error || 'Erro ao salvar eixo');
            }
        } catch (error) {
            console.error('❌ Erro:', error);
            this.showToast('❌ ' + error.message, 'error');
        }
    },

    editarEixo(eixoId) { this.abrirModalEixo(eixoId); },

    async excluirEixo(eixoId) {
        const eixo = this.eixos.find(e => e._id === eixoId);
        if (!eixo) return;

        const confirmar = await this.confirmar(
            '🗑️ Excluir Eixo',
            `Excluir o eixo <strong>${eixo.label}</strong>?<br><br>
            Esta ação não pode ser desfeita e afetará os cursos vinculados.`
        );
        if (!confirmar) return;

        try {
            this.showToast('🔄 Excluindo eixo...', 'info');
            const token = localStorage.getItem('auth_token');
            const response = await fetch(`/api/admin/eixos/${eixoId}`, {
                method: 'DELETE',
                headers: { 'Authorization': `Bearer ${token}` }
            });
            const data = await response.json();
            if (data.success) {
                this.showToast('✅ Eixo excluído!', 'success');
                await this.carregarEixos();
            } else {
                throw new Error(data.error || 'Erro ao excluir eixo');
            }
        } catch (error) {
            console.error('❌ Erro:', error);
            this.showToast('❌ ' + error.message, 'error');
        }
    },
};
