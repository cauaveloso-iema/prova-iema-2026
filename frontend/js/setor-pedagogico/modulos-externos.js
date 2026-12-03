// frontend/js/setor-pedagogico/modulos-externos.js (extraído de setor-pedagogico.js)
// Requer js/setor-pedagogico.js carregado antes.
'use strict';

Object.assign(SetorPedagogico.prototype, {

        // ============================================================================
    // 🔥 CARREGAR MÓDULO AEE (delega para AeeModule)
    // ============================================================================
    async loadAEE() {
        const content = document.getElementById('content');
        if (!content) return;

        if (!this.temPermissaoAEE) {
            content.innerHTML = `
                <div class="alert alert-warning m-4">
                    <i class="fas fa-lock"></i>
                    <strong>Acesso Restrito</strong>
                    <p>Você não tem permissão para acessar o módulo AEE.</p>
                </div>
            `;
            return;
        }

        console.log('📋 Carregando módulo AEE...');

        if (typeof window.AeeModule !== 'undefined') {
            await window.AeeModule.init();
        } else {
            console.warn('⚠️ AeeModule não encontrado');
            content.innerHTML = `
                <div class="alert alert-danger m-4">
                    <i class="fas fa-exclamation-triangle"></i>
                    <strong>Erro:</strong> Módulo AEE não carregado.
                    <br><small>Recarregue a página (F5) e tente novamente.</small>
                </div>
            `;
        }
    },

    // ============================================================================
    // 🔥 PROTOCOLO DE PROVAS
    // ============================================================================
    async loadProtocoloProvas() {
        const content = document.getElementById('content');
        if (!content) return;

        if (!this.temPermissaoProtocoloProvas) {
            content.innerHTML = `
                <div class="alert alert-warning m-4">
                    <i class="fas fa-lock"></i>
                    <strong>Acesso Restrito</strong>
                    <p>Você não tem permissão para acessar este módulo.</p>
                </div>
            `;
            return;
        }

        console.log('📋 Carregando módulo de Protocolo de Provas...');

        if (typeof window.ProtocoloProvasModule !== 'undefined') {
            await window.ProtocoloProvasModule.init();
        } else {
            console.warn('⚠️ ProtocoloProvasModule não encontrado');
            content.innerHTML = `
                <div class="alert alert-danger m-4">
                    <i class="fas fa-exclamation-triangle"></i>
                    <strong>Erro:</strong> Módulo de Protocolo de Provas não carregado.
                    <br><small>Recarregue a página (F5) e tente novamente.</small>
                </div>
            `;
        }
    },

    // ============================================================================
    // 🔥 CARREGAR MÓDULO DE AUTORIZAÇÃO DE VISITAS (OTIMIZADO)
    // ============================================================================
    loadVisitas() {
        const content = document.getElementById('content');
        if (!content) return;

        if (!this.temPermissaoVisitas) {
            content.innerHTML = `
                <div class="alert alert-warning m-4">
                    <i class="fas fa-lock"></i>
                    <strong>Acesso Restrito</strong>
                    <p>Você não tem permissão para acessar este módulo.</p>
                </div>
            `;
            return;
        }

        console.log('📋 Carregando módulo de Autorização de Visitas...');

        // 🚀 Cache: se já inicializou antes, apenas re-renderiza (instantâneo)
        if (this._visitasInicializado && window.visitasAdmin) {
            console.log('⚡ Módulo de visitas já carregado — reutilizando');

            content.innerHTML = `<div id="aba-visitas-content"></div>`;

            // Re-renderiza com os dados em cache (sem refetch)
            try {
                window.visitasAdmin.renderizar();
            } catch (e) {
                // Fallback: re-init completo
                this._visitasInicializado = false;
                this.loadVisitas();
            }
            return;
        }

        // 🚀 Renderização imediata com skeleton (sem setTimeout)
        content.innerHTML = `
            <div id="aba-visitas-content">
                <div style="text-align: center; padding: 60px;">
                    <div style="width: 50px; height: 50px; border: 5px solid #f3f3f3; border-top: 5px solid #667eea; border-radius: 50%; margin: 0 auto 20px; animation: spin 1s linear infinite;"></div>
                    <p style="color: #6b7280;">Carregando módulo de visitas...</p>
                </div>
                <style>@keyframes spin { 0% { transform: rotate(0deg); } 100% { transform: rotate(360deg); } }</style>
            </div>
        `;

        // 🚀 Executa imediatamente (sem setTimeout) — não bloqueia a UI
        this._inicializarModuloVisitas(content);
    },

    // 🔧 Método interno isolado (permite reuso + retry)
    async _inicializarModuloVisitas(content) {
        try {
            // ⏳ Aguarda o script carregar (caso ainda não tenha sido carregado)
            await this._aguardarModuloVisitas();

            if (typeof window.visitasAdmin !== 'undefined' && window.visitasAdmin) {
                await window.visitasAdmin.init();
                this._visitasInicializado = true;
                console.log('✅ Módulo de visitas inicializado');
            } else {
                throw new Error('Módulo de visitas não encontrado. Recarregue a página (F5).');
            }
        } catch (error) {
            console.error('❌ Erro ao inicializar módulo de visitas:', error);
            content.innerHTML = `
                <div class="alert alert-danger m-4">
                    <i class="fas fa-exclamation-triangle"></i>
                    <strong>Erro ao carregar módulo:</strong> ${error.message}
                    <br><br>
                    <button class="btn btn-primary btn-sm" onclick="setorPedagogico.loadVisitas()">
                        <i class="fas fa-sync-alt"></i> Tentar novamente
                    </button>
                </div>
            `;
        }
    },

    // 🔧 Aguarda o módulo estar disponível (poll inteligente, sem travar)
    async _aguardarModuloVisitas(timeoutMs = 8000) {
        const inicio = Date.now();
        const intervalo = 50;

        while (Date.now() - inicio < timeoutMs) {
            if (typeof window.visitasAdmin !== 'undefined' && window.visitasAdmin) {
                return true;
            }
            await new Promise(r => setTimeout(r, intervalo));
        }

        throw new Error('Tempo esgotado aguardando o módulo de visitas');
    },

    // 🔥 Preaquece o módulo (baixa + inicializa sem mostrar)
    async _preaquecerModuloVisitas() {
        try {
            console.log('🔥 Prequecendo módulo de visitas...');
            // 🚀 Timeout curto (2s) — não bloqueia nada
            await this._aguardarModuloVisitas(2000);
            if (window.visitasAdmin && typeof window.visitasAdmin.preaquecer === 'function') {
                await window.visitasAdmin.preaquecer();
                console.log('✅ Módulo de visitas preaquecido');
            }
        } catch (e) {
            console.warn('⚠️ Prequecimento do módulo de visitas falhou (ok, não bloqueia):', e.message);
        }
    },

});
