// ============================================================================
// MÓDULO PERMISSOES
// Arquivo: frontend/js/admin/permissoes-admin.hs
// ============================================================================  

(function () {
    'use strict';

    const PERMISSOESadminModule = {  

    // ============ CARREGAR PERMISSÕES ESPECIAIS ============
    async loadPermissoesEspeciais() {
        const contentArea = document.getElementById('contentArea');
        
        contentArea.innerHTML = `
            <div style="text-align: center; padding: 60px; background: white; border-radius: 12px;">
                <div style="width: 50px; height: 50px; border: 5px solid #f3f3f3; border-top: 5px solid #8b5cf6; border-radius: 50%; margin: 0 auto 20px; animation: spin 1s linear infinite;"></div>
                <p style="color: #6b7280;">Carregando permissões especiais...</p>
            </div>
            <style>@keyframes spin { 0% { transform: rotate(0deg); } 100% { transform: rotate(360deg); } }</style>
        `;
        
        try {
            const token = localStorage.getItem('auth_token');
            const response = await fetch('/api/admin/permissoes-modulos/modulos', {
                headers: { 'Authorization': `Bearer ${token}` }
            });
            
            const data = await response.json();
            
            if (!data.success) {
                throw new Error(data.error || 'Erro ao carregar permissões');
            }
            
            this.modulosPermissoes = data.modulos || [];
            
            contentArea.innerHTML = this.renderPermissoesEspeciais();
            
        } catch (error) {
            console.error('❌ Erro:', error);
            contentArea.innerHTML = `
                <div style="text-align: center; padding: 60px;">
                    <i class="fas fa-exclamation-triangle" style="font-size: 48px; color: #dc3545;"></i>
                    <h3>Erro ao carregar permissões</h3>
                    <p>${error.message}</p>
                    <button class="btn-primary" onclick="admin.loadPermissoesEspeciais()">
                        <i class="fas fa-sync-alt"></i> Tentar novamente
                    </button>
                </div>
            `;
        }
    },

    // ============ RENDERIZAR INTERFACE ============
    renderPermissoesEspeciais() {
        // Mapeamento de ícones por módulo
        const getIconeModulo = (modulo) => {
            const icones = {
                'segunda_chamada_setor_pedagogico': 'fa-redo',
                'relatorios_setor_pedagogico': 'fa-file-alt',
                'exportar_dados_setor_pedagogico': 'fa-download',
                'substituicao_professores_setor_pedagogico': 'fa-people-arrows',
                'autorizacao_visitas': 'fa-map-marked-alt',
                'gestao_professores_setor_pedagogico': 'fa-chalkboard-teacher',
                'aee_setor_pedagogico': 'fa-universal-access',
                'calendario_setor_pedagogico': 'fa-calendar-alt',
                'armarios_coordenacao_patio': 'fa-lock',
                // 🆕 NOVO MÓDULO
                'protocolo_provas_setor_pedagogico': 'fa-file-signature'
            };
            return icones[modulo] || 'fa-key';
        };
        
        const getCorModulo = (modulo) => {
            const cores = {
                'segunda_chamada_setor_pedagogico': 'linear-gradient(135deg, #f59e0b, #d97706)',
                'relatorios_setor_pedagogico': 'linear-gradient(135deg, #3b82f6, #2563eb)',
                'exportar_dados_setor_pedagogico': 'linear-gradient(135deg, #10b981, #059669)',
                'substituicao_professores_setor_pedagogico': 'linear-gradient(135deg, #ef4444, #dc2626)',
                'autorizacao_visitas': 'linear-gradient(135deg, #667eea, #764ba2)',
                'gestao_professores_setor_pedagogico': 'linear-gradient(135deg, #f59e0b, #d97706)',
                'aee_setor_pedagogico': 'linear-gradient(135deg, #6366f1, #8b5cf6)',
                'calendario_setor_pedagogico': 'linear-gradient(135deg, #8b5cf6, #7c3aed)',
                'armarios_coordenacao_patio': 'linear-gradient(135deg, #0ea5e9, #0369a1)',
                // 🆕 NOVO MÓDULO
                'protocolo_provas_setor_pedagogico': 'linear-gradient(135deg, #1e3c72, #2a5298)'
            };
            return cores[modulo] || 'linear-gradient(135deg, #8b5cf6, #7c3aed)';
        };
        
        return `
            <div class="permissoes-container">
                <!-- HEADER PROFISSIONAL -->
                <div class="permissoes-header">
                    <div class="header-left">
                        <div class="header-icon">
                            <i class="fas fa-user-lock"></i>
                        </div>
                        <div class="header-text">
                            <h1>Permissões Especiais</h1>
                            <p>Gerencie quem pode acessar funcionalidades específicas de cada setor</p>
                        </div>
                    </div>
                    <div class="header-actions">
                        <button class="btn-header btn-refresh" onclick="admin.loadPermissoesEspeciais()" title="Atualizar">
                            <i class="fas fa-sync-alt"></i>
                        </button>
                    </div>
                </div>

                <!-- AVISO -->
                <div style="background: #eff6ff; border-left: 4px solid #3b82f6; padding: 15px 20px; border-radius: 12px; margin-bottom: 25px;">
                    <div style="display: flex; align-items: center; gap: 12px;">
                        <i class="fas fa-info-circle" style="color: #3b82f6; font-size: 20px;"></i>
                        <div>
                            <strong style="color: #1e40af;">Como funciona</strong>
                            <p style="margin: 3px 0 0; font-size: 13px; color: #1e40af;">
                                Adicione emails de usuários que devem ter acesso a funcionalidades específicas.
                                Essas permissões são verificadas automaticamente quando o usuário faz login.
                            </p>
                        </div>
                    </div>
                </div>

                <!-- LISTA DE MÓDULOS -->
                <div class="modulos-grid">
                    ${this.modulosPermissoes.map(modulo => `
                        <div class="modulo-card" data-modulo="${modulo.modulo}">
                            <div class="modulo-header">
                                <div class="modulo-icon" style="background: ${getCorModulo(modulo.modulo)};">
                                    <i class="fas ${getIconeModulo(modulo.modulo)}"></i>
                                </div>
                                <div class="modulo-info">
                                    <h3>${modulo.nomeAmigavel}</h3>
                                    <p>${modulo.descricao}</p>
                                </div>
                                <div class="modulo-badge">
                                    ${modulo.totalEmails} ${modulo.totalEmails === 1 ? 'usuário' : 'usuários'}
                                </div>
                            </div>
                            
                            <!-- Lista de emails -->
                            <div class="emails-list" id="emails-${modulo.modulo}">
                                ${modulo.emailsAutorizados.length === 0 ? `
                                    <div class="empty-emails">
                                        <i class="fas fa-user-slash"></i>
                                        <span>Nenhum email autorizado</span>
                                    </div>
                                ` : `
                                    ${modulo.emailsAutorizados.map(email => `
                                        <div class="email-item">
                                            <div class="email-icon">
                                                <i class="fas fa-envelope"></i>
                                            </div>
                                            <div class="email-text">${email}</div>
                                            <button class="btn-remove-email" 
                                                    onclick="admin.removerEmailPermissao('${modulo.modulo}', '${email}')"
                                                    title="Remover email">
                                                <i class="fas fa-times"></i>
                                            </button>
                                        </div>
                                    `).join('')}
                                `}
                            </div>
                            
                            <!-- Adicionar email -->
                            <div class="add-email-form">
                                <input type="email" 
                                    id="new-email-${modulo.modulo}" 
                                    class="form-control" 
                                    placeholder="Digite o email do usuário..."
                                    onkeypress="if(event.key === 'Enter') admin.adicionarEmailPermissao('${modulo.modulo}')">
                                <button class="btn-add-email" onclick="admin.adicionarEmailPermissao('${modulo.modulo}')">
                                    <i class="fas fa-plus"></i> Adicionar
                                </button>
                            </div>
                            
                            <!-- Info de modificação -->
                            ${modulo.ultimaModificacaoNome ? `
                                <div class="modulo-footer">
                                    <i class="fas fa-history"></i>
                                    Última modificação por <strong>${modulo.ultimaModificacaoNome}</strong>
                                    ${modulo.updatedAt ? ` em ${new Date(modulo.updatedAt).toLocaleDateString('pt-BR')}` : ''}
                                </div>
                            ` : ''}
                        </div>
                    `).join('')}
                </div>
            </div>
        `;
    },

    // ============ ADICIONAR EMAIL ============
    async adicionarEmailPermissao(modulo) {
        const input = document.getElementById(`new-email-${modulo}`);
        const email = input?.value.trim();
        
        if (!email) {
            this.showToast('❌ Digite um email', 'error');
            return;
        }
        
        if (!email.includes('@')) {
            this.showToast('❌ Email inválido', 'error');
            return;
        }
        
        try {
            this.showToast('🔄 Adicionando email...', 'info');
            
            const token = localStorage.getItem('auth_token');
            const response = await fetch(`/api/admin/permissoes-modulos/modulos/${modulo}/emails`, {
                method: 'POST',
                headers: {
                    'Authorization': `Bearer ${token}`,
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({ email })
            });
            
            const data = await response.json();
            
            if (data.success) {
                this.showToast(`✅ Email ${email} adicionado!`, 'success');
                await this.loadPermissoesEspeciais();
            } else {
                throw new Error(data.error || 'Erro ao adicionar');
            }
            
        } catch (error) {
            console.error('❌ Erro:', error);
            this.showToast('❌ ' + error.message, 'error');
        }
    },

    // ============ REMOVER EMAIL ============
    async removerEmailPermissao(modulo, email) {
        const confirmar = await this.confirmar(
            '🗑️ Remover Email',
            `Tem certeza que deseja remover o email <strong>${email}</strong>?<br><br>
            Este usuário perderá acesso a esta funcionalidade.`
        );
        
        if (!confirmar) return;
        
        try {
            this.showToast('🔄 Removendo email...', 'info');
            
            const token = localStorage.getItem('auth_token');
            const response = await fetch(`/api/admin/permissoes-modulos/modulos/${modulo}/emails/${encodeURIComponent(email)}`, {
                method: 'DELETE',
                headers: { 'Authorization': `Bearer ${token}` }
            });
            
            const data = await response.json();
            
            if (data.success) {
                this.showToast(`✅ Email removido!`, 'success');
                await this.loadPermissoesEspeciais();
            } else {
                throw new Error(data.error || 'Erro ao remover');
            }
            
        } catch (error) {
            console.error('❌ Erro:', error);
            this.showToast('❌ ' + error.message, 'error');
        }
    }
};

    // ========== ANEXAR AO ADMIN ==========
    (function anexarAoAdmin() {
        function tentarAnexar() {
            if (typeof window.admin !== 'undefined' && window.admin !== null) {
                Object.assign(window.admin, PERMISSOESadminModule);
                console.log('✅ BackupAdmin anexado ao admin. loadBackups:', typeof window.admin.loadBackups);
                return true;
            }
            return false;
        }
        if (tentarAnexar()) return;
        let tentativas = 0;
        const interval = setInterval(() => {
            tentativas++;
            if (tentarAnexar() || tentativas > 20) clearInterval(interval);
        }, 100);
    })();
})();