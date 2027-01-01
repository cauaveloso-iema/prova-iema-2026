// frontend/js/setor-pedagogico/notificacoes.js (extraído de setor-pedagogico.js)
// Requer js/setor-pedagogico.js carregado antes.
'use strict';

Object.assign(SetorPedagogico.prototype, {

    // ============================================================================
    // 📢 NOTIFICAÇÕES
    // ============================================================================
    async carregarNotificacoes() {
        // 🔒 Lock: evita chamadas empilhadas
        if (this._carregandoNotif) {
            console.log('⏭️ Notificações já em andamento — skip');
            return;
        }

        // 🔥 Cache 60s
        const agora = Date.now();
        if (this._notifCache && (agora - this._notifCache.ts) < 60000) {
            return;
        }

        this._carregandoNotif = true;

        try {
            // 🚀 As duas chamadas em paralelo
            const [countRes, listRes] = await Promise.allSettled([
                fetch('/api/notificacoes/nao-lidas/contador', {
                    headers: { 'Authorization': `Bearer ${this.token}` }
                }),
                fetch('/api/notificacoes?limite=20', {
                    headers: { 'Authorization': `Bearer ${this.token}` }
                })
            ]);

            if (countRes.status === 'fulfilled' && countRes.value.ok) {
                const countData = await countRes.value.json();
                this.atualizarBadgesNotificacoes(countData.count || 0);
            }

            if (listRes.status === 'fulfilled') {
                const data = await listRes.value.json();
                if (data.success) {
                    this.notificacoes = data.notificacoes || [];
                    this.renderizarNotificacoes();
                }
            }

            this._notifCache = { ts: agora };
        } catch (error) {
            console.error('Erro ao carregar notificações:', error);
        } finally {
            this._carregandoNotif = false;
        }
    },

    atualizarBadgesNotificacoes(total) {
        const badge = document.getElementById('notificacaoBadge');
        if (badge) {
            if (total > 0) {
                badge.textContent = total > 99 ? '99+' : total;
                badge.style.display = 'inline';
            } else {
                badge.style.display = 'none';
            }
        }
    },

    renderizarNotificacoes() {
        const list = document.getElementById('notificacoesList');
        if (!list) return;

        if (!this.notificacoes || this.notificacoes.length === 0) {
            list.innerHTML = `<div class="empty-notificacoes"><i class="fas fa-bell-slash"></i><p>Nenhuma notificação</p></div>`;
            return;
        }

        let html = '';
        this.notificacoes.slice(0, 10).forEach(notif => {
            const data = new Date(notif.createdAt);
            const agora = new Date();
            const diffMin = Math.floor((agora - data) / 60000);
            let tempoTexto = diffMin < 1 ? 'agora mesmo' :
                diffMin < 60 ? `há ${diffMin} min` :
                diffMin < 1440 ? `há ${Math.floor(diffMin / 60)} h` :
                `há ${Math.floor(diffMin / 1440)} d`;

            const naoLida = !notif.lida ? 'nao-lida' : '';

            html += `
                <div class="notificacao-item ${naoLida}" data-id="${notif._id}" onclick="setorPedagogico.verNotificacao('${notif._id}')">
                    <div class="notificacao-titulo">
                        <span class="notificacao-icone" style="background: ${notif.cor || '#3498db'}20; color: ${notif.cor || '#3498db'};">
                            <i class="fas ${notif.icone || 'fa-bell'}"></i>
                        </span>
                        ${String(notif.titulo || 'Notificação').replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';')}
                    </div>
                    <div class="notificacao-mensagem">${String(notif.mensagem || '').replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';')}</div>
                    <div class="notificacao-tempo"><i class="far fa-clock"></i> ${tempoTexto}</div>
                    <div class="notificacao-actions">
                        <button onclick="event.stopPropagation(); setorPedagogico.marcarLida('${notif._id}')" title="Marcar como lida">
                            <i class="fas fa-check"></i>
                        </button>
                        <button class="delete" onclick="event.stopPropagation(); setorPedagogico.excluirNotificacao('${notif._id}')" title="Excluir">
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
        if (panel) {
            panel.classList.toggle('active');
            this.carregarNotificacoes();
        }
    },

    fecharPainelNotificacoes() {
        const panel = document.getElementById('notificacoesPanel');
        if (panel) panel.classList.remove('active');
    },

    async marcarLida(id) {
        try {
            const response = await fetch(`/api/notificacoes/${id}/lida`, {
                method: 'PUT',
                headers: { 'Authorization': `Bearer ${this.token}` }
            });
            const data = await response.json();
            if (data.success) await this.carregarNotificacoes();
        } catch (error) {
            console.error('Erro ao marcar como lida:', error);
        }
    },

    async marcarTodasLidas() {
        try {
            const response = await fetch('/api/notificacoes/marcar-todas-lidas', {
                method: 'PUT',
                headers: { 'Authorization': `Bearer ${this.token}` }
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
            const response = await fetch(`/api/notificacoes/${id}`, {
                method: 'DELETE',
                headers: { 'Authorization': `Bearer ${this.token}` }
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

});