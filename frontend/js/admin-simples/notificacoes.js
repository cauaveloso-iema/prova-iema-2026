// frontend/js/admin-simples/notificacoes.js (extraído de admin-simples.js)
// Métodos da classe AdminSimples. São acoplados à classe pelo admin-simples.js,
// por isso este arquivo precisa ser carregado ANTES dele.
'use strict';

window.__adminSimplesMixins = window.__adminSimplesMixins || {};
window.__adminSimplesMixins['notificacoes'] = {
    // ============================================================================
    // NOTIFICAÇÕES
    // ============================================================================
    async carregarNotificacoes() {
        try {
            const token = localStorage.getItem('auth_token');

            const countResponse = await fetch('/api/notificacoes/nao-lidas/contador', {
                headers: { 'Authorization': `Bearer ${token}` }
            });

            if (countResponse.ok) {
                const countData = await countResponse.json();
                this.atualizarBadgesNotificacoes(countData.count || 0);
            }

            const response = await fetch('/api/notificacoes?limite=20', {
                headers: { 'Authorization': `Bearer ${token}` }
            });

            const data = await response.json();

            if (data.success) {
                this.notificacoes = data.notificacoes || [];
                this.renderizarNotificacoes();
            }
        } catch (error) {
            console.error('Erro ao carregar notificações:', error);
        }
    },

    atualizarBadgesNotificacoes(total) {
        const ids = [
            'sidebarNotificacaoBadge',
            'topNotificacaoBadge',
            'topNotificacaoBadgeDesktop',
            'menuNotificacaoBadge'
        ];
        ids.forEach(id => {
            const el = document.getElementById(id);
            if (!el) return;
            if (total > 0) {
                el.textContent = total > 99 ? '99+' : total;
                el.style.display = (id === 'topNotificacaoBadge') ? 'block' : 'inline';
            } else {
                el.style.display = 'none';
            }
        });
    },

    renderizarNotificacoes() {
        const list = document.getElementById('notificacoesList');
        if (!list) return;

        if (!this.notificacoes || this.notificacoes.length === 0) {
            list.innerHTML = `
                <div class="empty-notificacoes">
                    <i class="fas fa-bell-slash"></i>
                    <p>Nenhuma notificação</p>
                </div>
            `;
            return;
        }

        let html = '';
        this.notificacoes.slice(0, 10).forEach(notif => {
            const data = new Date(notif.createdAt);
            const agora = new Date();
            const diffMs = agora - data;
            const diffMin = Math.floor(diffMs / 60000);
            const diffHora = Math.floor(diffMs / 3600000);
            const diffDia = Math.floor(diffMs / 86400000);

            let tempoTexto = '';
            if (diffMin < 1) tempoTexto = 'agora mesmo';
            else if (diffMin < 60) tempoTexto = `há ${diffMin} min`;
            else if (diffHora < 24) tempoTexto = `há ${diffHora} h`;
            else tempoTexto = `há ${diffDia} d`;

            const naoLida = !notif.lida ? 'nao-lida' : '';

            html += `
                <div class="notificacao-item ${naoLida}" data-id="${notif._id}" onclick="adminSimples.verNotificacao('${notif._id}')">
                    <div class="notificacao-titulo">
                        <span class="notificacao-icone" style="background: ${notif.cor || '#3498db'}20; color: ${notif.cor || '#3498db'};">
                            <i class="fas ${notif.icone || 'fa-bell'}"></i>
                        </span>
                        ${notif.titulo || 'Notificação'}
                    </div>
                    <div class="notificacao-mensagem">${notif.mensagem || ''}</div>
                    <div class="notificacao-tempo">
                        <i class="far fa-clock"></i> ${tempoTexto}
                    </div>
                    <div class="notificacao-actions">
                        <button onclick="event.stopPropagation(); adminSimples.marcarLida('${notif._id}')" title="Marcar como lida">
                            <i class="fas fa-check"></i>
                        </button>
                        <button class="delete" onclick="event.stopPropagation(); adminSimples.excluirNotificacao('${notif._id}')" title="Excluir">
                            <i class="fas fa-trash"></i>
                        </button>
                    </div>
                </div>
            `;
        });

        list.innerHTML = html;
    },

    abrirPainelNotificacoes() {
        const panel = document.getElementById('notificacoesPanel');
        if (panel) panel.classList.toggle('active');
        this.carregarNotificacoes();
    },

    fecharPainelNotificacoes() {
        const panel = document.getElementById('notificacoesPanel');
        if (panel) panel.classList.remove('active');
    },

    async marcarLida(id) {
        try {
            const token = localStorage.getItem('auth_token');
            const response = await fetch(`/api/notificacoes/${id}/lida`, {
                method: 'PUT',
                headers: { 'Authorization': `Bearer ${token}` }
            });
            const data = await response.json();
            if (data.success) await this.carregarNotificacoes();
        } catch (error) {
            console.error('Erro ao marcar como lida:', error);
        }
    },

    async marcarTodasLidas() {
        try {
            const token = localStorage.getItem('auth_token');
            const response = await fetch('/api/notificacoes/marcar-todas-lidas', {
                method: 'PUT',
                headers: { 'Authorization': `Bearer ${token}` }
            });
            const data = await response.json();
            if (data.success) {
                await this.carregarNotificacoes();
                this.showToast('✅ Todas notificações marcadas como lidas', 'success');
            }
        } catch (error) {
            console.error('Erro ao marcar todas como lidas:', error);
        }
    },

    async excluirNotificacao(id) {
        try {
            const token = localStorage.getItem('auth_token');
            const response = await fetch(`/api/notificacoes/${id}`, {
                method: 'DELETE',
                headers: { 'Authorization': `Bearer ${token}` }
            });
            const data = await response.json();
            if (data.success) {
                await this.carregarNotificacoes();
                this.showToast('✅ Notificação excluída', 'success');
            }
        } catch (error) {
            console.error('Erro ao excluir notificação:', error);
        }
    },

    async verNotificacao(id) {
        await this.marcarLida(id);
        const notif = this.notificacoes.find(n => n._id === id);
        if (notif && notif.link) window.location.href = notif.link;
    },

    async enviarPushParaUsuario(usuarioId, titulo, mensagem, dados = {}) {
        try {
            const token = localStorage.getItem('auth_token');
            if (!token) return false;

            console.log(`📱 Enviando push para ${usuarioId}: ${titulo}`);

            const response = await fetch('/api/usuario/enviar-push', {
                method: 'POST',
                headers: {
                    'Authorization': `Bearer ${token}`,
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({
                    usuarioId,
                    titulo,
                    mensagem,
                    dados: { ...dados, timestamp: Date.now(), origem: 'admin' }
                })
            });

            const data = await response.json();
            return data.success === true;
        } catch (error) {
            console.error('❌ Erro ao enviar push:', error);
            return false;
        }
    },
};
