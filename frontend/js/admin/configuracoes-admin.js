// ============================================================================
// MÓDULO CONFIGURACOES ADMIN
// Arquivo: frontend/js/admin/configuracoes-admin.js
// ============================================================================  

(function () {
    'use strict';

    const ConfiguracoesAdminModule = { 

    // ============ LOAD CONFIGURAÇÕES - VERSÃO COMPLETA E CORRIGIDA ============
    async loadConfiguracoes() {
        const contentArea = document.getElementById('contentArea');
        
        // Mostrar loading
        contentArea.innerHTML = `
            <div style="text-align: center; padding: 60px; background: white; border-radius: 12px;">
                <div style="width: 50px; height: 50px; border: 5px solid #f3f3f3; border-top: 5px solid #0d6efd; border-radius: 50%; margin: 0 auto 20px; animation: spin 1s linear infinite;"></div>
                <p style="color: #495057;">Carregando configurações...</p>
            </div>
            <style>@keyframes spin { 0% { transform: rotate(0deg); } 100% { transform: rotate(360deg); } }</style>
        `;

        try {
            // Buscar configurações do backend
            const token = localStorage.getItem('auth_token');
            // o valor do Face ID é pedido junto, sem esperar as demais configurações
            const faceBusca = fetch('/api/admin/configuracoes/seguranca%2EexigirFaceIdProvas', {
                headers: { 'Authorization': `Bearer ${token}` }
            }).then(r => r.json()).catch(() => null);

            const response = await fetch('/api/admin/configuracoes', {
                headers: { 'Authorization': `Bearer ${token}` }
            });
            
            const data = await response.json();
            let config = data.success ? data.configuracoes : this.getConfiguracoesPadrao();
            // sem os valores gravados, salvar apagaria as configurações reais
            this.configCarregada = data.success === true;

            // ===== 🔥 CORREÇÃO 1: CARREGAR O VALOR DO FACE ID DIRETAMENTE DO BANCO =====
            try {
                const faceData = await faceBusca;
                
                if (faceData?.success && faceData.configuracao) {
                    if (!config.seguranca) {
                        config.seguranca = {};
                    }
                    config.seguranca.exigirFaceIdProvas = faceData.configuracao.valor;
                    console.log('✅ Face ID carregado do banco:', faceData.configuracao.valor);
                }
            } catch (e) {
                console.log('⚠️ Erro ao carregar Face ID específico, usando valor do objeto principal');
            }

            // Aplicar modo escuro se estiver ativado
            this.aplicarModoEscuro(config);

            // RENDERIZAR O HTML
            contentArea.innerHTML = `
                <div class="configuracoes-container">
                    <!-- HEADER PROFISSIONAL -->
                    <div class="configuracoes-header">
                        <div class="header-left">
                            <div class="header-icon">
                                <i class="fas fa-cog"></i>
                            </div>
                            <div class="header-text">
                                <h1>Configurações do Sistema</h1>
                                <p>Gerencie as configurações globais do sistema</p>
                            </div>
                        </div>
                        
                        <div class="header-actions">
                            <button class="btn-header btn-refresh" onclick="admin.carregarConfiguracoes()" title="Atualizar">
                                <i class="fas fa-sync-alt"></i>
                            </button>
                            <button class="btn-header btn-primary" onclick="admin.salvarConfiguracoes()" id="btnSalvarConfig">
                                <i class="fas fa-save"></i>
                                <span>Salvar Alterações</span>
                            </button>
                        </div>
                    </div>

                    <!-- MENSAGEM DE STATUS -->
                    <div id="configStatus" class="status-message" style="display: none;"></div>

                    <!-- TABS DE CONFIGURAÇÃO -->
                    <div class="config-tabs">
                        <button class="tab-btn active" onclick="admin.mudarTabConfig('aparencia')">
                            <i class="fas fa-paint-brush"></i> Aparência
                        </button>
                        <button class="tab-btn" onclick="admin.mudarTabConfig('sistema')">
                            <i class="fas fa-server"></i> Sistema
                        </button>
                        <button class="tab-btn" onclick="admin.mudarTabConfig('seguranca')">
                            <i class="fas fa-shield-alt"></i> Segurança
                        </button>
                        <!-- 🔥 NOVA ABA: PERFIS ADMINISTRATIVOS -->
                        <button class="tab-btn" onclick="admin.mudarTabConfig('perfis-administrativos')">
                            <i class="fas fa-users-cog"></i> Perfis Administrativos
                        </button>
                        <!-- 📅 NOVA ABA: ANO LETIVO -->
                        <button class="tab-btn" onclick="admin.mudarTabConfig('ano-letivo')">
                            <i class="fas fa-calendar-check"></i> Ano Letivo
                        </button>
                        <!-- 🎄 NOVA ABA: TEMAS COMEMORATIVOS -->
                        <button class="tab-btn" onclick="admin.mudarTabConfig('temas-comemorativos')">
                            <i class="fas fa-gift"></i> Temas Comemorativos
                        </button>
                        <button class="tab-btn" onclick="admin.mudarTabConfig('provas')">
                            <i class="fas fa-file-alt"></i> Provas
                        </button>
                        <button class="tab-btn" onclick="admin.mudarTabConfig('notificacoes')">
                            <i class="fas fa-bell"></i> Notificações
                        </button>
                        <button class="tab-btn" onclick="admin.mudarTabConfig('email')">
                            <i class="fas fa-envelope"></i> Email
                        </button>
                        <button class="tab-btn" onclick="admin.mudarTabConfig('logs')">
                            <i class="fas fa-history"></i> Logs
                        </button>
                        <button class="tab-btn" onclick="admin.mudarTabConfig('banco-dados')">
                            <i class="fas fa-database"></i> Banco de Dados
                        </button>
                        <button class="tab-btn" onclick="admin.mudarTabConfig('backups')">
                            <i class="fas fa-database"></i> Backups
                        </button>
                        <button class="tab-btn" onclick="admin.mudarTabConfig('desempenho')">
                            <i class="fas fa-tachometer-alt"></i> Desempenho
                        </button>
                        <button class="tab-btn" onclick="admin.mudarTabConfig('api')">
                            <i class="fas fa-code"></i> API
                        </button>
                        ${this.ehSuperAdmin() ? `<button class="tab-btn" onclick="admin.mudarTabConfig('totem')">
                            <i class="fas fa-key"></i> Totem Biblioteca
                        </button>` : ''}
                    </div>

                    <!-- CONTEÚDO DAS TABS -->
                    <div id="configContent" class="config-content">
                        ${this.renderConfigAparencia(config)}
                    </div>

                    <!-- BOTÕES DE AÇÃO (RODAPÉ) -->
                    <div class="config-actions">
                        <button class="btn-secondary" onclick="admin.resetarConfiguracoes()">
                            <i class="fas fa-undo"></i> Restaurar Padrões
                        </button>
                        <button class="btn-primary" onclick="admin.salvarConfiguracoes()">
                            <i class="fas fa-save"></i> Salvar Configurações
                        </button>
                    </div>
                </div>

                <style>
                    .configuracoes-container {
                        padding: 24px;
                        max-width: 1400px;
                        margin: 0 auto;
                        font-family: 'Inter', -apple-system, sans-serif;
                    }

                    .configuracoes-header {
                        background: linear-gradient(135deg, #6b7280 0%, #4b5563 100%);
                        border-radius: 20px;
                        padding: 30px;
                        margin-bottom: 30px;
                        display: flex;
                        justify-content: space-between;
                        align-items: center;
                        flex-wrap: wrap;
                        gap: 20px;
                        box-shadow: 0 10px 30px rgba(75, 85, 99, 0.3);
                        position: relative;
                        overflow: hidden;
                    }

                    .configuracoes-header::before {
                        content: '';
                        position: absolute;
                        top: -50px;
                        right: -50px;
                        width: 200px;
                        height: 200px;
                        background: rgba(255,255,255,0.1);
                        border-radius: 50%;
                    }

                    .header-left {
                        display: flex;
                        align-items: center;
                        gap: 20px;
                        position: relative;
                        z-index: 2;
                    }

                    .header-icon {
                        width: 70px;
                        height: 70px;
                        background: rgba(255,255,255,0.15);
                        border-radius: 20px;
                        display: flex;
                        align-items: center;
                        justify-content: center;
                        font-size: 32px;
                        color: white;
                        backdrop-filter: blur(10px);
                        border: 1px solid rgba(255,255,255,0.2);
                    }

                    .header-text h1 {
                        color: white;
                        font-size: 28px;
                        font-weight: 600;
                        margin: 0 0 5px;
                    }

                    .header-text p {
                        color: rgba(255,255,255,0.9);
                        font-size: 14px;
                        margin: 0;
                    }

                    .btn-header {
                        padding: 12px 24px;
                        border-radius: 40px;
                        font-size: 14px;
                        font-weight: 600;
                        cursor: pointer;
                        display: flex;
                        align-items: center;
                        gap: 8px;
                        transition: all 0.3s;
                        border: none;
                        position: relative;
                        z-index: 2;
                    }

                    .btn-header.btn-primary {
                        background: white;
                        color: #4b5563;
                        box-shadow: 0 4px 10px rgba(0,0,0,0.1);
                    }

                    .btn-header.btn-primary:hover {
                        transform: translateY(-2px);
                        box-shadow: 0 6px 15px rgba(0,0,0,0.15);
                    }

                    .btn-header.btn-refresh {
                        background: rgba(255,255,255,0.15);
                        color: white;
                        border: 1px solid rgba(255,255,255,0.3);
                        backdrop-filter: blur(5px);
                        padding: 12px;
                    }

                    .btn-header.btn-refresh:hover {
                        background: rgba(255,255,255,0.25);
                        transform: rotate(180deg);
                    }

                    .status-message {
                        padding: 16px 24px;
                        border-radius: 12px;
                        margin-bottom: 20px;
                        display: flex;
                        align-items: center;
                        gap: 12px;
                        animation: slideIn 0.3s ease-out;
                    }

                    .status-message.success {
                        background: #d1fae5;
                        border-left: 4px solid #10b981;
                        color: #065f46;
                    }

                    .status-message.error {
                        background: #fee2e2;
                        border-left: 4px solid #ef4444;
                        color: #7f1d1d;
                    }

                    .status-message i {
                        font-size: 20px;
                    }

                    .config-tabs {
                        display: flex;
                        gap: 8px;
                        margin-bottom: 25px;
                        background: white;
                        padding: 12px;
                        border-radius: 16px;
                        box-shadow: 0 2px 8px rgba(0,0,0,0.05);
                        overflow-x: auto;
                        flex-wrap: wrap;
                    }

                    .tab-btn {
                        padding: 10px 16px;
                        border: none;
                        background: none;
                        border-radius: 30px;
                        cursor: pointer;
                        display: flex;
                        align-items: center;
                        gap: 6px;
                        font-size: 13px;
                        font-weight: 500;
                        color: #6b7280;
                        transition: all 0.3s;
                        white-space: nowrap;
                    }

                    .tab-btn i {
                        font-size: 14px;
                    }

                    .tab-btn:hover {
                        background: #f3f4f6;
                        color: #4b5563;
                    }

                    .tab-btn.active {
                        background: #4b5563;
                        color: white;
                    }

                    .config-content {
                        background: white;
                        border-radius: 16px;
                        padding: 30px;
                        box-shadow: 0 2px 8px rgba(0,0,0,0.05);
                        margin-bottom: 25px;
                    }

                    .config-section {
                        display: none;
                    }

                    .config-section.active {
                        display: block;
                        animation: fadeIn 0.3s ease-out;
                    }

                    .section-title {
                        font-size: 18px;
                        font-weight: 600;
                        color: #1f2937;
                        margin: 0 0 20px;
                        padding-bottom: 15px;
                        border-bottom: 2px solid #f0f0f0;
                        display: flex;
                        align-items: center;
                        gap: 10px;
                    }

                    .section-title i {
                        color: #6b7280;
                        font-size: 20px;
                    }

                    .config-grid {
                        display: grid;
                        grid-template-columns: repeat(auto-fit, minmax(350px, 1fr));
                        gap: 25px;
                    }

                    .config-card {
                        background: #f9fafb;
                        border-radius: 12px;
                        padding: 20px;
                        border: 1px solid #e5e7eb;
                    }

                    .config-card h4 {
                        margin: 0 0 15px;
                        font-size: 15px;
                        color: #374151;
                        display: flex;
                        align-items: center;
                        gap: 8px;
                    }

                    .config-card h4 i {
                        color: #6b7280;
                        font-size: 16px;
                    }

                    .form-group {
                        margin-bottom: 20px;
                    }

                    .form-group label {
                        display: block;
                        font-size: 13px;
                        font-weight: 500;
                        color: #4b5563;
                        margin-bottom: 6px;
                    }

                    .form-group label i {
                        margin-right: 5px;
                        color: #6b7280;
                        font-size: 12px;
                    }

                    .form-control {
                        width: 100%;
                        padding: 10px 12px;
                        border: 2px solid #e5e7eb;
                        border-radius: 8px;
                        font-size: 14px;
                        transition: all 0.3s;
                        background: white;
                    }

                    .form-control:focus {
                        outline: none;
                        border-color: #6b7280;
                        box-shadow: 0 0 0 3px rgba(107, 114, 128, 0.1);
                    }

                    .form-control[type="color"] {
                        height: 42px;
                        padding: 4px;
                    }

                    .form-row {
                        display: grid;
                        grid-template-columns: 1fr 1fr;
                        gap: 15px;
                    }

                    .checkbox-group {
                        display: flex;
                        align-items: center;
                        gap: 10px;
                        margin-bottom: 12px;
                    }

                    .checkbox-group input[type="checkbox"] {
                        width: 18px;
                        height: 18px;
                        cursor: pointer;
                    }

                    .checkbox-group label {
                        margin-bottom: 0;
                        cursor: pointer;
                    }

                    .input-hint {
                        margin-top: 5px;
                        font-size: 11px;
                        color: #9ca3af;
                    }

                    .info-box {
                        background: #eef2ff;
                        border-radius: 8px;
                        padding: 12px 15px;
                        margin: 15px 0;
                        display: flex;
                        align-items: center;
                        gap: 10px;
                        font-size: 13px;
                        color: #1e40af;
                    }

                    .info-box i {
                        font-size: 18px;
                    }

                    .config-actions {
                        display: flex;
                        justify-content: flex-end;
                        gap: 15px;
                        margin-top: 25px;
                    }

                    .btn-primary, .btn-secondary {
                        padding: 12px 28px;
                        border: none;
                        border-radius: 40px;
                        font-size: 14px;
                        font-weight: 600;
                        cursor: pointer;
                        display: inline-flex;
                        align-items: center;
                        gap: 8px;
                        transition: all 0.3s;
                    }

                    .btn-primary {
                        background: linear-gradient(135deg, #4b5563, #374151);
                        color: white;
                        box-shadow: 0 4px 10px rgba(75, 85, 99, 0.3);
                    }

                    .btn-primary:hover {
                        transform: translateY(-2px);
                        box-shadow: 0 6px 15px rgba(75, 85, 99, 0.4);
                    }

                    .btn-secondary {
                        background: #f3f4f6;
                        color: #4b5563;
                    }

                    .btn-secondary:hover {
                        background: #e5e7eb;
                    }

                    @keyframes slideIn {
                        from { opacity: 0; transform: translateY(-10px); }
                        to { opacity: 1; transform: translateY(0); }
                    }

                    @keyframes fadeIn {
                        from { opacity: 0; }
                        to { opacity: 1; }
                    }

                    @media (max-width: 768px) {
                        .config-grid {
                            grid-template-columns: 1fr;
                        }
                        
                        .form-row {
                            grid-template-columns: 1fr;
                        }
                        
                        .config-actions {
                            flex-direction: column;
                        }
                        
                        .btn-primary, .btn-secondary {
                            width: 100%;
                            justify-content: center;
                        }
                    }
                </style>
            `;

            // ===== 🔥 CORREÇÃO 2: SALVAR CONFIGURAÇÃO NO OBJETO =====
            this.configAtual = config;
            
            // ===== 🔥 CORREÇÃO 3: MONTAR TODAS AS ABAS E INICIALIZAR EVENTOS =====
            // todos os campos precisam existir na página, senão o Salvar grava o padrão por cima
            this.recriarConteudoConfig('aparencia');
            
            // ===== 🔥 CORREÇÃO 4: APLICAR CONFIGURAÇÕES NOS CAMPOS =====
            setTimeout(() => {
                this.aplicarConfiguracoesNosCampos(config);
                
                // ===== 🔥 CORREÇÃO 5: VERIFICAR ESPECIFICAMENTE O CHECKBOX DO FACE ID =====
                const checkbox = document.getElementById('config_exigir_faceid_provas');
                if (checkbox && config.seguranca) {
                    checkbox.checked = config.seguranca.exigirFaceIdProvas === true;
                    console.log('✅ Checkbox Face ID configurado para:', checkbox.checked);
                }
                
                // Se for a tab de email, atualizar campos
                if (document.querySelector('.tab-btn.active')?.textContent.includes('Email')) {
                    this.atualizarCamposEmail();
                }
            }, 100);

        } catch (error) {
            console.error('❌ Erro ao carregar configurações:', error);
            contentArea.innerHTML = `
                <div class="error-container" style="text-align: center; padding: 60px; background: white; border-radius: 16px;">
                    <i class="fas fa-exclamation-triangle" style="font-size: 64px; color: #dc3545; margin-bottom: 20px;"></i>
                    <h2 style="color: #721c24;">Erro ao carregar configurações</h2>
                    <p style="color: #6c757d; margin-bottom: 25px;">${error.message}</p>
                    <button class="btn-primary" onclick="admin.loadConfiguracoes()" style="background: #0d6efd; color: white; border: none; padding: 12px 30px; border-radius: 8px; cursor: pointer; font-size: 14px;">
                        <i class="fas fa-sync-alt"></i> Tentar novamente
                    </button>
                </div>
            `;
        }
    },

    // ============ APLICAR CONFIGURAÇÕES NOS CAMPOS DO FORMULÁRIO (VERSÃO CORRIGIDA) ============
    aplicarConfiguracoesNosCampos(config) {
        try {
            console.log('🔄 Aplicando configurações nos campos...');
            
            if (!config) return;
            
            // ===== APARÊNCIA =====
            if (config.aparencia) {
                const corPrimaria = document.getElementById('config_cor_primaria');
                const corPrimariaText = document.getElementById('config_cor_primaria_text');
                if (corPrimaria) corPrimaria.value = config.aparencia.corPrimaria || '#667eea';
                if (corPrimariaText) corPrimariaText.value = config.aparencia.corPrimaria || '#667eea';
                
                const corSecundaria = document.getElementById('config_cor_secundaria');
                const corSecundariaText = document.getElementById('config_cor_secundaria_text');
                if (corSecundaria) corSecundaria.value = config.aparencia.corSecundaria || '#764ba2';
                if (corSecundariaText) corSecundariaText.value = config.aparencia.corSecundaria || '#764ba2';
                
                const tema = document.getElementById('config_tema');
                if (tema) tema.value = config.aparencia.tema || 'padrao';
                
                const modoEscuro = document.getElementById('config_modo_escuro');
                if (modoEscuro) modoEscuro.checked = config.aparencia.modoEscuro || false;
                
                const animacoes = document.getElementById('config_animacoes');
                if (animacoes) animacoes.checked = config.aparencia.animacoes !== false;
                
                const arredondamento = document.getElementById('config_arredondamento');
                if (arredondamento) arredondamento.checked = config.aparencia.arredondamento !== false;
                
                const logoUrl = document.getElementById('config_logo_url');
                if (logoUrl) logoUrl.value = config.aparencia.logoUrl || '';
                
                const faviconUrl = document.getElementById('config_favicon_url');
                if (faviconUrl) faviconUrl.value = config.aparencia.faviconUrl || '';
            }
            
            // ===== SISTEMA =====
            if (config.sistema) {
                const nomeSistema = document.getElementById('config_nome_sistema');
                if (nomeSistema) nomeSistema.value = config.sistema.nome || 'EducaPleno';
                
                const versao = document.getElementById('config_versao');
                if (versao) versao.value = config.sistema.versao || '1.0.0';

                const ambiente = document.getElementById('config_ambiente');
                if (ambiente) ambiente.value = config.sistema.ambiente || 'production';
                
                const urlBase = document.getElementById('config_url_base');
                if (urlBase) urlBase.value = config.sistema.urlBase || window.location.origin;
                
                const manutencao = document.getElementById('config_manutencao');
                if (manutencao) manutencao.checked = config.sistema.modoManutencao || false;
                
                const previsao = document.getElementById('config_previsao_manutencao');
                if (previsao) previsao.value = this.paraDataLocal(config.sistema.manutencaoPrevisao);
                const inicioAg = document.getElementById('config_inicio_manutencao');
                if (inicioAg) inicioAg.value = this.paraDataLocal(config.sistema.manutencaoInicio);
                const fimAg = document.getElementById('config_fim_manutencao');
                if (fimAg) fimAg.value = this.paraDataLocal(config.sistema.manutencaoFim);
                
                const debug = document.getElementById('config_debug');
                if (debug) debug.checked = config.sistema.modoDebug || false;
                
                const timeoutSessao = document.getElementById('config_timeout_sessao');
                if (timeoutSessao) timeoutSessao.value = config.sistema.timeoutSessao || 60;
                
                const mensagemManutencao = document.getElementById('config_mensagem_manutencao');
                if (mensagemManutencao) mensagemManutencao.value = config.sistema.manutencaoMensagem || 'Sistema em manutenção. Volte mais tarde.';
            }
            
            // ===== SEGURANÇA =====
            if (config.seguranca) {
                const jwtExpira = document.getElementById('config_jwt_expira');
                if (jwtExpira) {
                    const expiracao = config.seguranca.jwtExpiracao || '24h';
                    const valorNumerico = expiracao.replace('h', '');
                    jwtExpira.value = parseInt(valorNumerico) || 24;
                }
                
                const tentativasLogin = document.getElementById('config_tentativas_login');
                if (tentativasLogin) tentativasLogin.value = config.seguranca.tentativasLogin || 5;
                
                const bloqueioTempo = document.getElementById('config_bloqueio_tempo');
                if (bloqueioTempo) bloqueioTempo.value = config.seguranca.bloqueioTempo || 15;
                
                const doisFatores = document.getElementById('config_2fa');
                if (doisFatores) doisFatores.checked = config.seguranca.doisFatores || false;
                
                const exigirFaceIdProvas = document.getElementById('config_exigir_faceid_provas');
                if (exigirFaceIdProvas) {
                    const valor = config.seguranca.exigirFaceIdProvas !== undefined 
                        ? config.seguranca.exigirFaceIdProvas 
                        : false;
                    exigirFaceIdProvas.checked = valor;
                    console.log('✅ Checkbox Face ID configurado para:', valor);
                }
                
                const permitirMultiplosLogins = document.getElementById('config_permitir_multiplos_logins');
                if (permitirMultiplosLogins) permitirMultiplosLogins.checked = config.seguranca.permitirMultiplosLogins !== false;
                
                // Política de Senhas
                if (config.seguranca.senha) {
                    const senhaForcarTroca = document.getElementById('config_senha_forcar_troca');
                    if (senhaForcarTroca) senhaForcarTroca.checked = config.seguranca.senha.forcarTrocaInicial !== false;
                    
                    const senhaTamanho = document.getElementById('config_senha_tamanho');
                    if (senhaTamanho) senhaTamanho.value = config.seguranca.senha.tamanhoMinimo || 6;
                    
                    const senhaExpiracao = document.getElementById('config_senha_expiracao');
                    if (senhaExpiracao) senhaExpiracao.value = config.seguranca.senha.expiracaoDias || 90;
                    
                    const senhaMaiuscula = document.getElementById('config_senha_maiuscula');
                    if (senhaMaiuscula) senhaMaiuscula.checked = config.seguranca.senha.exigirMaiuscula || false;
                    
                    const senhaNumero = document.getElementById('config_senha_numero');
                    if (senhaNumero) senhaNumero.checked = config.seguranca.senha.exigirNumero || false;
                    
                    const senhaEspecial = document.getElementById('config_senha_especial');
                    if (senhaEspecial) senhaEspecial.checked = config.seguranca.senha.exigirEspecial || false;
                }
            }
            
            // ===== PROVAS =====
            if (config.provas) {
                const tempoMaximo = document.getElementById('config_tempo_maximo');
                if (tempoMaximo) tempoMaximo.value = config.provas.tempoMaximo || 240;
                
                const tempoMinimo = document.getElementById('config_tempo_minimo');
                if (tempoMinimo) tempoMinimo.value = config.provas.tempoMinimo || 10;
                
                const tempoAdicional = document.getElementById('config_tempo_adicional');
                if (tempoAdicional) tempoAdicional.checked = config.provas.tempoAdicionalAcessibilidade !== false;
                
                const tempoAdicionalPercent = document.getElementById('config_tempo_adicional_percent');
                if (tempoAdicionalPercent) tempoAdicionalPercent.value = config.provas.tempoAdicionalPercent || 50;
                
                const questoesMin = document.getElementById('config_questoes_min');
                if (questoesMin) questoesMin.value = config.provas.questoesMinimas || 5;
                
                const questoesMax = document.getElementById('config_questoes_max');
                if (questoesMax) questoesMax.value = config.provas.questoesMaximas || 50;
                
                const correcaoAutomatica = document.getElementById('config_correcao_automatica');
                if (correcaoAutomatica) correcaoAutomatica.checked = config.provas.correcaoAutomatica !== false;
                
                const liberacaoAutomatica = document.getElementById('config_liberacao_automatica');
                if (liberacaoAutomatica) liberacaoAutomatica.checked = config.provas.liberacaoAutomatica || false;
                
                const permitirRevisao = document.getElementById('config_permitir_revisao');
                if (permitirRevisao) permitirRevisao.checked = config.provas.permitirRevisao !== false;
                
                const mostrarGabarito = document.getElementById('config_mostrar_gabarito');
                if (mostrarGabarito) mostrarGabarito.checked = config.provas.mostrarGabarito || false;
                
                const permitirCancelamento = document.getElementById('config_permitir_cancelamento');
                if (permitirCancelamento) permitirCancelamento.checked = config.provas.permitirCancelamento !== false;
                
                const notificarProfessorCancelamento = document.getElementById('config_notificar_professor_cancelamento');
                if (notificarProfessorCancelamento) notificarProfessorCancelamento.checked = config.provas.notificarProfessorCancelamento !== false;
                
                // 🔥 CORREÇÃO: Checkbox de envio de prova - buscar valor DO BANCO
                const habilitarEnvioProva = document.getElementById('config_habilitar_envio_prova');
                if (habilitarEnvioProva) {
                    // O valor vem do config.provas.habilitarEnvioProva
                    const valor = config.provas.habilitarEnvioProva !== undefined 
                        ? config.provas.habilitarEnvioProva 
                        : true; // padrão
                    habilitarEnvioProva.checked = valor;
                    console.log('🎯 Checkbox de envio configurado para:', valor);
                }
            }
            
            // ===== NOTIFICAÇÕES =====
            if (config.notificacoes) {
                const notificacaoEmail = document.getElementById('config_notificacao_email');
                if (notificacaoEmail) notificacaoEmail.checked = config.notificacoes.email !== false;
                
                const notificacaoSistema = document.getElementById('config_notificacao_sistema');
                if (notificacaoSistema) notificacaoSistema.checked = config.notificacoes.sistema !== false;
                
                const notificacaoPush = document.getElementById('config_notificacao_push');
                if (notificacaoPush) notificacaoPush.checked = config.notificacoes.push || false;
                
                const notificacaoWhatsapp = document.getElementById('config_notificacao_whatsapp');
                if (notificacaoWhatsapp) notificacaoWhatsapp.checked = config.notificacoes.whatsapp || false;
                
                const lembreteProva = document.getElementById('config_lembrete_prova');
                if (lembreteProva) lembreteProva.value = config.notificacoes.lembreteProva || 24;
                
                const lembreteCorrecao = document.getElementById('config_lembrete_correcao');
                if (lembreteCorrecao) lembreteCorrecao.checked = config.notificacoes.lembreteCorrecao !== false;
                
                const notificarResultado = document.getElementById('config_notificar_resultado');
                if (notificarResultado) notificarResultado.checked = config.notificacoes.notificarResultado !== false;
                
                const notificarCancelamento = document.getElementById('config_notificar_cancelamento');
                if (notificarCancelamento) notificarCancelamento.checked = config.notificacoes.notificarCancelamento !== false;
            }
            
            // ===== EMAIL =====
            if (config.email) {
                const servico = document.getElementById('config_email_servico');
                if (servico) servico.value = config.email.servico || 'brevo';
                
                const host = document.getElementById('config_email_host');
                if (host) host.value = config.email.host || 'smtp-relay.brevo.com';
                
                const porta = document.getElementById('config_email_porta');
                if (porta) porta.value = config.email.porta || 587;
                
                const seguranca = document.getElementById('config_email_seguranca');
                if (seguranca) seguranca.value = config.email.seguranca || 'tls';
                
                const usuario = document.getElementById('config_email_usuario');
                if (usuario) usuario.value = config.email.usuario || '';
                
                const senha = document.getElementById('config_email_senha');
                if (senha) senha.value = config.email.senha || '';
                
                const remetente = document.getElementById('config_email_remetente');
                if (remetente) remetente.value = config.email.remetente || '';
                
                const nome = document.getElementById('config_email_nome');
                if (nome) nome.value = config.email.nomeRemetente || 'EducaPleno';
                
                const emailNotificacoes = document.getElementById('config_email_notificacoes');
                if (emailNotificacoes) emailNotificacoes.checked = config.email.notificacoes !== false;
                
                const emailLembretes = document.getElementById('config_email_lembretes');
                if (emailLembretes) emailLembretes.checked = config.email.lembretes !== false;
                
                const emailResultados = document.getElementById('config_email_resultados');
                if (emailResultados) emailResultados.checked = config.email.resultados !== false;
            }
            
            // ===== LOGS =====
            if (config.logs) {
                const logLevel = document.getElementById('config_log_level');
                if (logLevel) logLevel.value = config.logs.nivel || 'info';
                
                const logRetention = document.getElementById('config_log_retention');
                if (logRetention) logRetention.value = config.logs.retencaoDias || 30;
                
                const logConsole = document.getElementById('config_log_console');
                if (logConsole) logConsole.checked = config.logs.console !== false;
                
                const logArquivo = document.getElementById('config_log_arquivo');
                if (logArquivo) logArquivo.checked = config.logs.arquivo !== false;
                
                const logAuditoria = document.getElementById('config_log_auditoria');
                if (logAuditoria) logAuditoria.checked = config.logs.auditoria !== false;
                
                const logAuditoriaNivel = document.getElementById('config_log_auditoria_nivel');
                if (logAuditoriaNivel) logAuditoriaNivel.value = config.logs.nivelAuditoria || 'medio';
            }
            
            // ===== BACKUPS =====
            if (config.backups) {
                const backupAuto = document.getElementById('config_backup_auto');
                if (backupAuto) backupAuto.checked = config.backups.automatico !== false;
                
                const backupFrequencia = document.getElementById('config_backup_frequencia');
                if (backupFrequencia) backupFrequencia.value = config.backups.frequencia || 'daily';
                
                const backupHorario = document.getElementById('config_backup_horario');
                if (backupHorario) backupHorario.value = config.backups.horario || '03:00';
                
                const backupRetention = document.getElementById('config_backup_retention');
                if (backupRetention) backupRetention.value = config.backups.manterPor || 30;
                
                const backupLocal = document.getElementById('config_backup_local');
                if (backupLocal) backupLocal.value = config.backups?.destino === 'local' ? 'local' : 'auto';
                
                const backupMax = document.getElementById('config_backup_max');
                if (backupMax) backupMax.value = config.backups.maxBackups || 50;
                
                const backupIncluirArquivos = document.getElementById('config_backup_incluir_arquivos');
                if (backupIncluirArquivos) backupIncluirArquivos.checked = false;
                
                const backupCompactar = document.getElementById('config_backup_compactar');
                if (backupCompactar) backupCompactar.checked = config.backups.compactar !== false;
            }
            
            // ===== DESEMPENHO =====
            if (config.desempenho) {
                const cacheTempo = document.getElementById('config_cache_tempo');
                if (cacheTempo) cacheTempo.value = config.desempenho.cacheTempo || 300;
                
                const paginacaoPadrao = document.getElementById('config_paginacao_padrao');
                if (paginacaoPadrao) paginacaoPadrao.value = config.desempenho.paginacaoPadrao || 20;
                
                const maxResultados = document.getElementById('config_max_resultados');
                if (maxResultados) maxResultados.value = config.desempenho.maxResultados || 1000;
                
                const compressao = document.getElementById('config_compressao');
                if (compressao) compressao.checked = config.desempenho.compressaoRespostas !== false;
                
                const timeoutRequisicao = document.getElementById('config_timeout_requisicao');
                if (timeoutRequisicao) timeoutRequisicao.value = config.desempenho.timeoutRequisicao || 30;
                
                const limiteArquivo = document.getElementById('config_limite_arquivo');
                if (limiteArquivo) limiteArquivo.value = config.desempenho.limiteArquivo || 10;
            }
            
            // ===== API =====
            if (config.api) {
                const rateLimit = document.getElementById('config_rate_limit');
                if (rateLimit) rateLimit.value = config.api.rateLimit || 100;
                
                const apiVersao = document.getElementById('config_api_versao');
                if (apiVersao) apiVersao.value = config.api.versao || 'v1';
                
                const apiDocumentacao = document.getElementById('config_api_documentacao');
                if (apiDocumentacao) apiDocumentacao.checked = config.api.documentacao !== false;
                
                const apiChaveObrigatoria = document.getElementById('config_api_chave_obrigatoria');
                if (apiChaveObrigatoria) apiChaveObrigatoria.checked = config.api.chaveObrigatoria || false;
                
                const apiCors = document.getElementById('config_api_cors');
                if (apiCors) apiCors.checked = config.api.cors !== false;
                
                const apiDominios = document.getElementById('config_api_dominios');
                if (apiDominios) {
                    const dominios = config.api.dominiosPermitidos || ['localhost'];
                    apiDominios.value = dominios.join('\n');
                }
            }
            
            console.log('✅ Configurações aplicadas nos campos com sucesso!');
            
            // 🔥 FORÇAR RECARGA DA CONFIGURAÇÃO DE ENVIO DO BANCO (garantia extra)
            setTimeout(() => {
                this.carregarConfigEnvioProvas();
            }, 100);
            
        } catch (error) {
            console.error('❌ Erro ao aplicar configurações nos campos:', error);
        }
    },

    // ============ RENDERIZAR CONFIGURAÇÕES DE APARÊNCIA ============
    renderConfigAparencia(config) {
        return `
            <div class="config-section active" id="config-aparencia">
                <h3 class="section-title">
                    <i class="fas fa-paint-brush"></i> Aparência do Sistema
                </h3>
                
                <div class="config-grid">
                    <div class="config-card">
                        <h4><i class="fas fa-palette"></i> Cores</h4>
                        
                        <div class="form-group">
                            <label><i class="fas fa-palette"></i> Cor Primária</label>
                            <div style="display: flex; gap: 10px;">
                                <input type="color" id="config_cor_primaria" class="form-control" 
                                    value="${config?.aparencia?.corPrimaria || '#667eea'}" 
                                    style="width: 60px; height: 42px;">
                                <input type="text" class="form-control" id="config_cor_primaria_text" 
                                    value="${config?.aparencia?.corPrimaria || '#667eea'}" 
                                    oninput="document.getElementById('config_cor_primaria').value = this.value">
                            </div>
                            <div class="input-hint">Cor principal do sistema (botões, links, etc)</div>
                        </div>
                        
                        <div class="form-group">
                            <label><i class="fas fa-palette"></i> Cor Secundária</label>
                            <div style="display: flex; gap: 10px;">
                                <input type="color" id="config_cor_secundaria" class="form-control" 
                                    value="${config?.aparencia?.corSecundaria || '#764ba2'}" 
                                    style="width: 60px; height: 42px;">
                                <input type="text" class="form-control" id="config_cor_secundaria_text" 
                                    value="${config?.aparencia?.corSecundaria || '#764ba2'}" 
                                    oninput="document.getElementById('config_cor_secundaria').value = this.value">
                            </div>
                            <div class="input-hint">Cor secundária (destaques, gradientes)</div>
                        </div>
                        
                        <div class="form-group">
                            <label><i class="fas fa-paint-brush"></i> Tema</label>
                            <select id="config_tema" class="form-control" onchange="admin.mudarTema(this.value)">
                                <option value="padrao" ${config?.aparencia?.tema === 'padrao' ? 'selected' : ''}>🎨 Padrão</option>
                                <option value="escuro" ${config?.aparencia?.tema === 'escuro' ? 'selected' : ''}>🌙 Escuro</option>
                                <option value="claro" ${config?.aparencia?.tema === 'claro' ? 'selected' : ''}>☀️ Claro</option>
                                <option value="contraste" ${config?.aparencia?.tema === 'contraste' ? 'selected' : ''}>♿ Alto Contraste</option>
                            </select>
                        </div>
                        
                        <div class="checkbox-group">
                            <input type="checkbox" id="config_modo_escuro" ${config?.aparencia?.modoEscuro ? 'checked' : ''}>
                            <label for="config_modo_escuro"><i class="fas fa-moon"></i> Habilitar Modo Escuro</label>
                        </div>
                    </div>

                    <div class="config-card">
                        <h4><i class="fas fa-font"></i> Identidade Visual</h4>
                        
                        <div class="form-group">
                            <label><i class="fas fa-font"></i> Nome do Sistema</label>
                            <input type="text" id="config_nome_sistema" class="form-control" 
                                value="${config?.sistema?.nome || 'EducaPleno'}" 
                                placeholder="Nome do sistema">
                        </div>
                        
                        <div class="form-group">
                            <label><i class="fas fa-image"></i> Logo URL (opcional)</label>
                            <input type="text" id="config_logo_url" class="form-control" 
                                value="${config?.aparencia?.logoUrl || ''}" 
                                placeholder="https://exemplo.com/logo.png">
                        </div>
                        
                        <div class="form-group">
                            <label><i class="fas fa-favicon"></i> Favicon URL (opcional)</label>
                            <input type="text" id="config_favicon_url" class="form-control" 
                                value="${config?.aparencia?.faviconUrl || ''}" 
                                placeholder="https://exemplo.com/favicon.ico">
                        </div>
                        
                        <div class="checkbox-group">
                            <input type="checkbox" id="config_animacoes" ${config?.aparencia?.animacoes !== false ? 'checked' : ''}>
                            <label for="config_animacoes"><i class="fas fa-film"></i> Habilitar Animações</label>
                        </div>
                        
                        <div class="checkbox-group">
                            <input type="checkbox" id="config_arredondamento" ${config?.aparencia?.arredondamento !== false ? 'checked' : ''}>
                            <label for="config_arredondamento"><i class="fas fa-circle"></i> Cantos Arredondados</label>
                        </div>
                    </div>
                </div>
            </div>
        `;
    },

    // Data salva (ISO) para o formato do campo datetime-local
    paraDataLocal(iso) {
        const data = new Date(iso || '');
        if (isNaN(data)) return '';
        return new Date(data.getTime() - data.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
    },

    // Perfil lido do token de login (o servidor também confere)
    ehSuperAdmin() {
        try {
            const parte = localStorage.getItem('auth_token').split('.')[1];
            return JSON.parse(atob(parte.replace(/-/g, '+').replace(/_/g, '/'))).role === 'super_admin';
        } catch (e) {
            return false;
        }
    },

    // ============ RENDERIZAR CONFIGURAÇÕES DO SISTEMA ============
    renderConfigSistema(config) {
        this.iniciarCronometroManutencao();
        const s = config.sistema || {};
        const trava = this.ehSuperAdmin() ? '' : 'disabled';
        const status = this.statusManutencao(s.modoManutencao, s.manutencaoInicio, s.manutencaoFim);
        const linha = 'display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:16px';
        const data = (id, rotulo, valor, dica, extra = '') => `
            <div class="form-group">
                <label for="${id}">${rotulo}</label>
                <input type="datetime-local" id="${id}" class="form-control" value="${this.paraDataLocal(valor)}" oninput="admin.prepararPrevisao()" ${extra}>
                <div class="input-hint">${dica}</div>
            </div>`;

        return `
            <div class="config-section active" id="config-sistema">
                <h3 class="section-title"><i class="fas fa-server"></i> Configurações do Sistema</h3>

                <div class="config-grid">
                    <div class="config-card" style="grid-column:1/-1">
                        <h4><i class="fas fa-tools"></i> Manutenção</h4>
                        <div id="statusManutencao" role="status" style="padding:12px 16px;border-radius:8px;margin-bottom:16px;border-left:4px solid ${status.cor};background:${status.cor}22;font-weight:600">${status.texto}</div>

                        <!-- Mesmo contador da página de manutenção -->
                        <div id="cronometroManutencao" role="timer" style="display:none;justify-content:center;gap:12px;margin-bottom:16px">
                            ${['horas', 'minutos', 'segundos'].map(n => `<div style="flex:1;max-width:128px;padding:10px 0;text-align:center;border:1px solid rgba(128,128,128,.35);border-radius:12px;font-size:13px"><b style="display:block;font-size:32px;font-variant-numeric:tabular-nums">--</b>${n}</div>`).join('')}
                        </div>

                        <div class="checkbox-group">
                            <input type="checkbox" id="config_manutencao" ${s.modoManutencao ? 'checked' : ''} ${trava} onchange="admin.atualizarStatusManutencao()">
                            <label for="config_manutencao">Ativar modo de manutenção</label>
                        </div>
                        <div class="input-hint" style="margin-bottom:16px">Só funciona com a caixa marcada e continua até você desmarcar. Apenas o Super Administrador pode alterar a ativação e o agendamento.</div>

                        <div style="${linha}">
                            ${data('config_inicio_manutencao', 'Início', s.manutencaoInicio, 'Vazio: começa ao salvar', trava)}
                            ${data('config_fim_manutencao', 'Término', s.manutencaoFim, 'Fim do contador. Não desliga sozinha.', trava)}
                            <div class="form-group">
                                <label for="config_horas_manutencao">Tempo adicional (em horas)</label>
                                <input type="number" id="config_horas_manutencao" class="form-control" min="0" step="0.5" placeholder="Ex.: 1" oninput="admin.prepararPrevisao()" ${trava}>
                                <div class="input-hint">Somado ao contador quando você salvar</div>
                            </div>
                        </div>

                        <input type="hidden" id="config_previsao_manutencao" value="${this.paraDataLocal(s.manutencaoPrevisao || s.manutencaoFim)}" data-original="${this.paraDataLocal(s.manutencaoPrevisao || s.manutencaoFim)}" data-fim="${this.paraDataLocal(s.manutencaoFim)}">

                        <div style="display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin:12px 0 16px">
                            <span id="textoPrevisao">${this.textoPrevisao(s.manutencaoPrevisao || s.manutencaoFim)}</span>
                            ${[[30, '+30 min'], [60, '+1 h'], [120, '+2 h']].map(([m, n]) => `<button type="button" class="btn-secondary" onclick="admin.adicionarTempoManutencao(${m})" ${trava}>${n}</button>`).join('')}
                            <div class="input-hint" style="flex-basis:100%">Os botões somam tempo ao contador e salvam na hora.</div>
                        </div>

                        <div class="form-group">
                            <label for="config_mensagem_manutencao">Mensagem para os usuários</label>
                            <textarea id="config_mensagem_manutencao" class="form-control" rows="3">${s.manutencaoMensagem || 'Sistema em manutenção. Volte mais tarde.'}</textarea>
                        </div>
                    </div>

                    <div class="config-card" style="grid-column:1/-1">
                        <h4><i class="fas fa-info-circle"></i> Informações do sistema</h4>
                        <div style="${linha}">
                            <div class="form-group">
                                <label for="config_versao">Versão</label>
                                <input type="text" id="config_versao" class="form-control" value="${s.versao || '1.0.0'}" maxlength="20">
                            </div>
                            <div class="form-group">
                                <label for="config_ambiente">Ambiente</label>
                                <select id="config_ambiente" class="form-control">
                                    ${[['production', 'Produção'], ['homologation', 'Homologação'], ['development', 'Desenvolvimento']].map(([v, n]) => `<option value="${v}" ${(s.ambiente || 'production') === v ? 'selected' : ''}>${n}</option>`).join('')}
                                </select>
                            </div>
                            <div class="form-group">
                                <label for="config_url_base">Endereço do sistema (URL base)</label>
                                <input type="text" id="config_url_base" class="form-control" value="${s.urlBase || window.location.origin}">
                            </div>
                            <div class="form-group">
                                <label for="config_timeout_sessao">Tempo da sessão (minutos)</label>
                                <input type="number" id="config_timeout_sessao" class="form-control" value="${s.timeoutSessao || 60}" min="5" max="1440">
                            </div>
                        </div>
                        <div class="checkbox-group">
                            <input type="checkbox" id="config_debug" ${s.modoDebug ? 'checked' : ''}>
                            <label for="config_debug">Modo debug (mostra informações técnicas)</label>
                        </div>
                    </div>
                </div>
            </div>
        `;
    },

    // Acompanha o contador salvo no servidor, o mesmo da página de manutenção
    iniciarCronometroManutencao() {
        if (this.relogioManutencao) return; // um relógio só, mesmo se a aba for redesenhada
        let previsao = 0, ajuste = 0, consultadoEm = 0, consultando = false;

        this.relogioManutencao = setInterval(async () => {
            const el = document.getElementById('cronometroManutencao');
            if (!el || !el.closest('#config-sistema')?.getClientRects().length) return; // aba fechada

            // Uma consulta por vez, a cada 10 segundos
            if (!consultando && Date.now() - consultadoEm >= 10000) {
                consultando = true;
                try {
                    const r = await fetch('/api/sistema/status', { cache: 'no-store', signal: AbortSignal.timeout(8000) });
                    const d = await r.json();
                    if (d.success) {
                        previsao = d.modoManutencao && Date.parse(d.previsao) || 0;
                        ajuste = d.agora ? d.agora - Date.now() : 0;
                    }
                } catch (e) {
                    console.error('Erro ao consultar o contador:', e);
                } finally {
                    consultando = false;
                    consultadoEm = Date.now();
                }
            }

            el.style.display = previsao ? 'flex' : 'none';
            const s = Math.max(0, Math.floor((previsao - Date.now() - ajuste) / 1000));
            const partes = [Math.floor(s / 3600), Math.floor(s % 3600 / 60), s % 60];
            el.querySelectorAll('b').forEach((b, i) => b.textContent = String(partes[i]).padStart(2, '0'));
        }, 1000);
    },

    textoPrevisao(data) {
        const t = Date.parse(data);
        if (!t) return 'Sem previsão de retorno.';
        const min = Math.ceil((t - Date.now()) / 60000);
        if (min <= 0) return 'O tempo previsto acabou. Adicione mais:';
        return `Faltam ${Math.floor(min / 60)}h ${min % 60}min.`;
    },

    // Define até quando o contador vai: o término, mais o tempo adicional digitado
    prepararPrevisao() {
        const campo = id => document.getElementById(id);
        const previsao = campo('config_previsao_manutencao');
        const fim = campo('config_fim_manutencao').value;
        const horas = Number(campo('config_horas_manutencao').value) || 0;
        // Término alterado recomeça o contador; senão, mantém o atual (com o que já foi somado)
        let ate = fim !== previsao.dataset.fim ? fim : previsao.dataset.original;
        if (horas > 0) {
            const base = Math.max(Date.now(), Date.parse(ate) || 0,
                Date.parse(campo('config_inicio_manutencao').value) || 0);
            ate = this.paraDataLocal(new Date(base + horas * 3600000).toISOString());
        }
        previsao.value = ate;
        campo('textoPrevisao').textContent = this.textoPrevisao(ate);
        this.atualizarStatusManutencao();
    },

    async adicionarTempoManutencao(minutos) {
        const campo = id => document.getElementById(id);
        const previsao = campo('config_previsao_manutencao');
        // Se o tempo já estourou, conta a partir de agora
        const base = Math.max(Date.now(),
            Date.parse(campo('config_inicio_manutencao').value) || 0,
            Date.parse(previsao.value) || 0);
        const nova = new Date(base + minutos * 60000).toISOString();

        try {
            for (const chave of ['manutencaoPrevisao']) {
                const r = await fetch(`/api/admin/configuracoes/sistema.${chave}`, {
                    method: 'PUT',
                    headers: { 'Authorization': `Bearer ${localStorage.getItem('auth_token')}`, 'Content-Type': 'application/json' },
                    body: JSON.stringify({ valor: nova, categoria: 'sistema' })
                });
                const resposta = await r.json();
                if (!r.ok || !resposta.success) throw new Error(resposta.error || 'Falha ao salvar');
            }
            previsao.value = previsao.dataset.original = this.paraDataLocal(nova);
            campo('config_horas_manutencao').value = '';
            campo('textoPrevisao').textContent = this.textoPrevisao(nova);
            this.showToast('Tempo adicionado à manutenção', 'success');
        } catch (e) {
            this.showToast('Não foi possível adicionar o tempo: ' + e.message, 'error');
        }
    },

    // Explica em uma frase o que vai acontecer com as opções escolhidas
    statusManutencao(marcada, inicio, fim) {
        const i = Date.parse(inicio), f = Date.parse(fim), agora = Date.now();
        const hora = t => new Date(t).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' });
        if (!marcada) return { cor: '#16a34a', texto: 'Desligada. O sistema funciona normalmente.' };
        if (i && f && f <= i) return { cor: '#dc2626', texto: 'O término precisa ser depois do início.' };
        if (i && i > agora) return { cor: '#d97706', texto: `Agendada para ${hora(i)}.` };
        return { cor: '#dc2626', texto: 'Ativa até você desmarcar a caixa.' };
    },

    // Mostra o efeito das opções da tela (passa a valer depois de salvar)
    atualizarStatusManutencao() {
        const el = document.getElementById('statusManutencao');
        const campo = id => document.getElementById(id);
        const status = this.statusManutencao(campo('config_manutencao').checked,
            campo('config_inicio_manutencao').value, campo('config_fim_manutencao').value);
        el.textContent = 'Ao salvar: ' + status.texto;
        el.style.borderLeftColor = status.cor;
        el.style.background = status.cor + '22';
    },

    // ============ CÓDIGO DO TOTEM DA BIBLIOTECA ============
    renderConfigTotem() {
        const botao = (acao, icone, texto) => `<button type="button" class="btn-secondary" onclick="admin.${acao}"><i class="fas fa-${icone}"></i> ${texto}</button>`;
        const linha = 'display:flex;flex-wrap:wrap;gap:8px;margin:12px 0';
        return `
            <div class="config-section active" id="config-totem">
                <h3 class="section-title"><i class="fas fa-key"></i> Totem da Biblioteca</h3>
                <div class="config-grid">
                    <div class="config-card" style="grid-column:1/-1">
                        <h4><i class="fas fa-eye"></i> Código atual</h4>
                        <input type="password" id="totemCodigo" class="form-control" readonly autocomplete="off">
                        <div class="input-hint" id="totemInfo" role="status">Carregando...</div>
                        <div style="${linha}">
                            ${botao('alternarTotem()', 'eye', 'Mostrar / ocultar')}
                            ${botao('copiarTotem()', 'copy', 'Copiar')}
                            ${botao('salvarTotem(true)', 'sync', 'Gerar novo')}
                        </div>
                    </div>
                    <div class="config-card" style="grid-column:1/-1">
                        <h4><i class="fas fa-pen"></i> Definir meu próprio código</h4>
                        <input type="text" id="totemNovo" class="form-control" maxlength="128" autocomplete="off" placeholder="Mínimo de 16 caracteres, sem espaços">
                        <div style="${linha}">${botao('salvarTotem(false)', 'save', 'Salvar código')}</div>
                        <div class="input-hint">Ao trocar o código, todos os aparelhos precisam ser ativados de novo.</div>
                    </div>
                </div>
            </div>
        `;
    },

    async requisitarTotem(corpo) {
        const r = await fetch('/api/biblioteca-publica/admin/totem', {
            method: corpo ? 'PUT' : 'GET',
            cache: 'no-store',
            headers: { 'Authorization': `Bearer ${localStorage.getItem('auth_token')}`, 'Content-Type': 'application/json' },
            body: corpo ? JSON.stringify(corpo) : undefined
        });
        const d = await r.json();
        if (!r.ok || !d.success) throw new Error(d.error || 'Falha na requisição');
        return d;
    },

    mostrarDadosTotem(d) {
        const campo = document.getElementById('totemCodigo');
        if (!campo) return;
        campo.value = d.codigo;
        campo.type = 'password';
        const textos = {
            painel: 'Definido no painel' + (d.atualizadoEm ? ' em ' + new Date(d.atualizadoEm).toLocaleString('pt-BR') : '') + '.',
            env: 'Vem da variável TOTEM_TOKEN do servidor.',
            nenhum: 'Nenhum código configurado. Clique em "Gerar novo".',
            ilegivel: 'Não foi possível ler o código salvo. Clique em "Gerar novo".'
        };
        document.getElementById('totemInfo').textContent = textos[d.origem];
    },

    async carregarTotem() {
        try {
            this.mostrarDadosTotem(await this.requisitarTotem());
        } catch (e) {
            const info = document.getElementById('totemInfo');
            if (info) info.textContent = 'Não foi possível carregar: ' + e.message;
        }
    },

    alternarTotem() {
        const campo = document.getElementById('totemCodigo');
        campo.type = campo.type === 'password' ? 'text' : 'password';
    },

    async copiarTotem() {
        const codigo = document.getElementById('totemCodigo').value;
        if (!codigo) return;
        try {
            await navigator.clipboard.writeText(codigo);
            this.showToast('Código copiado', 'success');
        } catch (e) {
            this.showToast('Não foi possível copiar. Mostre o código e copie manualmente.', 'error');
        }
    },

    async salvarTotem(gerar) {
        if (this.salvandoTotem) return;
        const codigo = gerar ? '' : document.getElementById('totemNovo').value.trim();
        if (!gerar && codigo.length < 16) return this.showToast('O código precisa de pelo menos 16 caracteres', 'error');
        this.salvandoTotem = true;
        try {
            if (!await confirm('Trocar o código? Todos os aparelhos precisarão ser ativados de novo.')) return;
            this.mostrarDadosTotem(await this.requisitarTotem({ codigo }));
            document.getElementById('totemNovo').value = '';
            this.showToast('Código do totem atualizado', 'success');
        } catch (e) {
            this.showToast('Não foi possível salvar: ' + e.message, 'error');
        } finally {
            this.salvandoTotem = false;
        }
    },

    // ============ RENDERIZAR CONFIGURAÇÕES DE SEGURANÇA ============
    renderConfigSeguranca(config) {
        return `
            <div class="config-section active" id="config-seguranca">
                <h3 class="section-title">
                    <i class="fas fa-shield-alt"></i> Configurações de Segurança
                </h3>
                
                <div class="config-grid">
                    <div class="config-card">
                        <h4><i class="fas fa-lock"></i> Autenticação</h4>
                        
                        <div class="form-group">
                            <label>Tempo de expiração do token (horas)</label>
                            <input type="number" id="config_jwt_expira" class="form-control" 
                                value="${parseInt(config.seguranca?.jwtExpiracao) || 24}" min="1" max="720">
                        </div>
                        
                        <div class="form-group">
                            <label>Tentativas de login permitidas</label>
                            <input type="number" id="config_tentativas_login" class="form-control" 
                                value="${config.seguranca?.tentativasLogin || 5}" min="1" max="20">
                        </div>
                        
                        <div class="form-group">
                            <label>Tempo de bloqueio (minutos)</label>
                            <input type="number" id="config_bloqueio_tempo" class="form-control" 
                                value="${config.seguranca?.bloqueioTempo || 15}" min="1" max="1440">
                        </div>
                        
                        <div class="checkbox-group">
                            <input type="checkbox" id="config_permitir_multiplos_logins" ${config.seguranca?.permitirMultiplosLogins !== false ? 'checked' : ''}>
                            <label for="config_permitir_multiplos_logins"><i class="fas fa-users"></i> Permitir múltiplos logins</label>
                        </div>
                        
                        <div class="checkbox-group">
                            <input type="checkbox" id="config_2fa" ${config.seguranca?.doisFatores ? 'checked' : ''}>
                            <label for="config_2fa"><i class="fas fa-mobile-alt"></i> Exigir 2FA para admins</label>
                        </div>
                        
                        <!-- ===== NOVO CHECKBOX PARA FACE ID NAS PROVAS ===== -->
                        <div class="checkbox-group" style="margin-top: 15px; padding-top: 15px; border-top: 1px dashed #e5e7eb;">
                            <input type="checkbox" id="config_exigir_faceid_provas" ${config.seguranca?.exigirFaceIdProvas ? 'checked' : ''}>
                            <label for="config_exigir_faceid_provas">
                                <i class="fas fa-id-card"></i> Exigir validação facial antes de cada prova
                            </label>
                            <div class="input-hint" style="margin-left: 28px;">Se ativado, alunos precisarão validar o rosto antes de iniciar cada prova (válido por sessão)</div>
                        </div>
                    </div>

                    <div class="config-card">
                        <h4><i class="fas fa-key"></i> Política de Senhas</h4>
                        
                        <!-- FORÇAR TROCA DE SENHA NO PRIMEIRO ACESSO -->
                        <div class="checkbox-group" style="margin-bottom: 15px;">
                            <input type="checkbox" id="config_senha_forcar_troca" ${config.seguranca?.senha?.forcarTrocaInicial !== false ? 'checked' : ''}>
                            <label for="config_senha_forcar_troca">
                                <i class="fas fa-sync-alt"></i> Forçar troca de senha no primeiro acesso
                            </label>
                        </div>
                        
                        <!-- TAMANHO MÍNIMO DA SENHA -->
                        <div class="form-group">
                            <label><i class="fas fa-text-height"></i> Tamanho mínimo da senha</label>
                            <input type="number" id="config_senha_tamanho" class="form-control" 
                                value="${config.seguranca?.senha?.tamanhoMinimo || 6}" min="4" max="20">
                            <div class="input-hint">Mínimo de 4, máximo de 20 caracteres</div>
                        </div>
                        
                        <!-- EXPIRAÇÃO DA SENHA (DIAS) -->
                        <div class="form-group">
                            <label><i class="fas fa-hourglass-half"></i> Expiração da senha (dias)</label>
                            <input type="number" id="config_senha_expiracao" class="form-control" 
                                value="${config.seguranca?.senha?.expiracaoDias || 90}" min="0" max="365">
                            <div class="input-hint">0 = nunca expira</div>
                        </div>
                        
                        <!-- EXIGIR LETRA MAIÚSCULA -->
                        <div class="checkbox-group">
                            <input type="checkbox" id="config_senha_maiuscula" ${config.seguranca?.senha?.exigirMaiuscula ? 'checked' : ''}>
                            <label for="config_senha_maiuscula">
                                <i class="fas fa-uppercase"></i> Exigir letra maiúscula
                            </label>
                        </div>
                        
                        <!-- EXIGIR NÚMERO -->
                        <div class="checkbox-group">
                            <input type="checkbox" id="config_senha_numero" ${config.seguranca?.senha?.exigirNumero ? 'checked' : ''}>
                            <label for="config_senha_numero">
                                <i class="fas fa-hashtag"></i> Exigir número
                            </label>
                        </div>
                        
                        <!-- EXIGIR CARACTERE ESPECIAL -->
                        <div class="checkbox-group">
                            <input type="checkbox" id="config_senha_especial" ${config.seguranca?.senha?.exigirEspecial ? 'checked' : ''}>
                            <label for="config_senha_especial">
                                <i class="fas fa-exclamation"></i> Exigir caractere especial
                            </label>
                        </div>
                        
                        <!-- BADGE DE FORÇA DA SENHA (apenas visual) -->
                        <div class="info-box" style="margin-top: 15px; background: #eef2ff; color: #1e40af;">
                            <i class="fas fa-shield-alt"></i>
                            <span>
                                <strong>Requisitos ativos:</strong> 
                                ${this.contarRequisitosSenha(config.seguranca?.senha)}
                            </span>
                        </div>
                    </div>
                </div>
            </div>
        `;
    },

    // ============ 🎄 TEMAS COMEMORATIVOS ============
    renderConfigTemasComemorativos(config) {
        const caixa = 'padding: 15px; background: #f8fafc; border-radius: 12px; margin-bottom: 15px;';
        const linkAcao = 'background: none; border: none; color: #4f46e5; cursor: pointer; font-size: 13px; padding: 0; text-decoration: underline;';
        return `
            <div class="config-section" id="config-temas-comemorativos">
                <h3 class="section-title">
                    <i class="fas fa-gift"></i> Temas Comemorativos
                </h3>

                <div class="info-box" style="background: #eef2ff; border-left: 4px solid #6366f1; padding: 12px 15px; border-radius: 8px; margin-bottom: 20px;">
                    <i class="fas fa-info-circle" style="color: #6366f1;"></i>
                    <span>
                        Em datas especiais as páginas ganham uma decoração discreta: enfeite na logo, uma faixa no topo e,
                        <strong>uma única vez por dia para cada pessoa</strong>, uma animação rápida com a saudação da data
                        (ex.: "Feliz Natal!"). Depois disso a página fica limpa.
                        <strong>Só aparece nas páginas que carregam o script do tema e somente se estiver habilitado aqui.</strong>
                    </span>
                </div>

                <div id="temasCarregando" style="text-align: center; padding: 30px; color: #6b7280;">
                    <i class="fas fa-spinner fa-spin"></i> Carregando configuração...
                </div>

                <div id="temasForm" style="display: none;">
                    <div id="temasStatusAtual" style="${caixa} border: 1px dashed #c7d2fe; font-weight: 600;"></div>

                    <div style="${caixa}">
                        <label style="display: flex; align-items: center; gap: 10px; cursor: pointer; font-weight: 600;">
                            <input type="checkbox" id="temas_habilitado" style="width: 18px; height: 18px;">
                            Habilitar temas comemorativos
                        </label>
                    </div>

                    <div style="${caixa}">
                        <div style="font-weight: 600; margin-bottom: 10px;">Como escolher o tema</div>
                        <label style="display: flex; align-items: center; gap: 8px; cursor: pointer; margin-bottom: 8px;">
                            <input type="radio" name="temas_modo" value="automatico" onchange="admin.alternarModoTemas()">
                            <span><strong>Automático</strong> — segue o calendário (o tema entra e sai sozinho)</span>
                        </label>
                        <label style="display: flex; align-items: center; gap: 8px; cursor: pointer;">
                            <input type="radio" name="temas_modo" value="manual" onchange="admin.alternarModoTemas()">
                            <span><strong>Manual</strong> — eu escolho o tema e ele fica até eu trocar</span>
                        </label>
                    </div>

                    <div id="temasBlocoAutomatico" style="${caixa}">
                        <div style="display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 8px; margin-bottom: 12px;">
                            <div style="font-weight: 600;">Datas que podem aparecer</div>
                            <div style="display: flex; gap: 14px;">
                                <button type="button" style="${linkAcao}" onclick="admin.marcarTodosTemas(true)">Marcar todas</button>
                                <button type="button" style="${linkAcao}" onclick="admin.marcarTodosTemas(false)">Desmarcar todas</button>
                            </div>
                        </div>
                        <div id="temasListaAutomatica"></div>
                    </div>

                    <div id="temasBlocoManual" style="${caixa} display: none;">
                        <label style="font-weight: 600; display: block; margin-bottom: 6px;">Tema</label>
                        <select id="temas_manual" class="form-control"
                                style="width: 100%; max-width: 340px; padding: 10px; border-radius: 8px; border: 1px solid #e5e7eb;"></select>
                    </div>

                    <div style="${caixa}">
                        <div style="font-weight: 600; margin-bottom: 10px;">O que mostrar</div>
                        <label style="display: flex; align-items: center; gap: 8px; cursor: pointer; margin-bottom: 6px;">
                            <input type="checkbox" id="temas_acessorio"> Enfeite na logo (ex.: chapéu de Natal)
                        </label>
                        <label style="display: flex; align-items: center; gap: 8px; cursor: pointer; margin-bottom: 6px;">
                            <input type="checkbox" id="temas_guirlanda"> Faixa decorativa no topo (luzes, bandeirinhas ou fita)
                        </label>
                        <label style="display: flex; align-items: center; gap: 8px; cursor: pointer; margin-bottom: 6px;">
                            <input type="checkbox" id="temas_particulas"> Animação de abertura: neve, confete ou corações por alguns segundos (uma vez por dia)
                        </label>
                        <label style="display: flex; align-items: center; gap: 8px; cursor: pointer;">
                            <input type="checkbox" id="temas_mensagem" onchange="admin.alternarMensagemTemas()"> Aviso com a saudação da data (some sozinho)
                        </label>
                    </div>

                    <div id="temasBlocoMensagem" style="${caixa}">
                        <label for="temas_mensagem_texto" style="font-weight: 600; display: block; margin-bottom: 6px;">
                            Mensagem da escola (opcional)
                        </label>
                        <textarea id="temas_mensagem_texto" class="form-control" rows="2" maxlength="160"
                                  oninput="admin.contarMensagemTemas()"
                                  placeholder="Deixe em branco para usar a frase padrão de cada data"
                                  style="width: 100%; padding: 10px; border-radius: 8px; border: 1px solid #e5e7eb; resize: vertical; box-sizing: border-box;"></textarea>
                        <small style="color: #6b7280; display: flex; justify-content: space-between; gap: 12px; margin-top: 6px;">
                            <span>Substitui só a frase de baixo. O título (ex.: "Feliz Natal!") continua o da data.</span>
                            <span id="temasMensagemContador">0/160</span>
                        </small>
                    </div>

                    <div style="${caixa}">
                        <div style="font-weight: 600; margin-bottom: 10px;">Pré-visualizar (não altera a configuração)</div>
                        <div id="temasPreview" style="display: flex; flex-wrap: wrap; gap: 8px;"></div>
                        <small style="color: #6b7280; display: block; margin-top: 8px;">
                            Abre esta página em outra aba com o tema escolhido, sempre repetindo a animação e a saudação.
                            Em qualquer página, dá para testar adicionando <code>?temaPreview=natal</code> ao endereço.
                        </small>
                    </div>

                    <div>
                        <button onclick="admin.salvarTemasComemorativos()" id="btnSalvarTemas"
                                style="background: #10b981; color: white; border: none; padding: 10px 22px; border-radius: 8px; cursor: pointer; font-weight: 600;">
                            <i class="fas fa-save"></i> Salvar temas
                        </button>
                        <small id="temasStatusSalvar" style="margin-left: 12px; color: #6b7280;"></small>
                    </div>
                </div>
            </div>
        `;
    },

    alternarModoTemas() {
        const modo = document.querySelector('input[name="temas_modo"]:checked')?.value || 'automatico';
        const auto = document.getElementById('temasBlocoAutomatico');
        const manual = document.getElementById('temasBlocoManual');
        if (auto) auto.style.display = modo === 'automatico' ? 'block' : 'none';
        if (manual) manual.style.display = modo === 'manual' ? 'block' : 'none';
    },

    alternarMensagemTemas() {
        const ligado = document.getElementById('temas_mensagem')?.checked;
        const bloco = document.getElementById('temasBlocoMensagem');
        if (bloco) bloco.style.display = ligado ? 'block' : 'none';
    },

    contarMensagemTemas() {
        const campo = document.getElementById('temas_mensagem_texto');
        const contador = document.getElementById('temasMensagemContador');
        if (campo && contador) contador.textContent = `${campo.value.length}/160`;
    },

    marcarTodosTemas(marcar) {
        document.querySelectorAll('.temas-ativo-check').forEach(el => { el.checked = marcar; });
    },

    _textoStatusTema(data) {
        if (!data.configuracao.habilitado) return '⏸️ Temas desabilitados — nenhuma página mostra decoração.';
        if (data.temaAtual) {
            const origem = data.origem === 'manual' ? 'escolhido manualmente' : 'pelo calendário de hoje';
            return `${data.temaAtual.emoji} Tema ativo agora: <strong>${data.temaAtual.nome}</strong> (${origem}).`;
        }
        return '📅 Habilitado, mas hoje não há nenhuma data comemorativa ativa. A decoração entra sozinha na próxima data.';
    },

    _htmlListaTemas(temas, ativos) {
        const porMes = (a, b) => (a.mes - b.mes) || a.nome.localeCompare(b.nome, 'pt-BR');
        const cartao = t => `
            <label style="display: flex; align-items: flex-start; gap: 8px; cursor: pointer; background: white; border: 1px solid #e5e7eb; border-radius: 10px; padding: 8px 10px;">
                <input type="checkbox" class="temas-ativo-check" value="${t.id}" ${ativos.includes(t.id) ? 'checked' : ''} style="margin-top: 3px;">
                <span><strong>${t.emoji} ${t.nome}</strong><br><small style="color: #6b7280;">${t.janela}</small></span>
            </label>`;
        const grade = lista => `<div style="display: grid; grid-template-columns: repeat(auto-fill, minmax(250px, 1fr)); gap: 8px;">${lista.map(cartao).join('')}</div>`;
        const titulo = (texto, dica) => `
            <div style="font-size: 13px; font-weight: 600; color: #475569; margin: 4px 0 8px;">${texto}
                ${dica ? `<span style="font-weight: 400; color: #6b7280;"> — ${dica}</span>` : ''}
            </div>`;

        const datas = temas.filter(t => t.categoria !== 'campanha').sort(porMes);
        const campanhas = temas.filter(t => t.categoria === 'campanha').sort(porMes);
        return titulo('Datas comemorativas') + grade(datas) +
            (campanhas.length
                ? `<div style="margin-top: 16px;">${titulo('Campanhas de conscientização', 'desligadas por padrão; só entram nos dias sem outra data')}${grade(campanhas)}</div>`
                : '');
    },

    async carregarTemasComemorativos() {
        const carregando = document.getElementById('temasCarregando');
        const form = document.getElementById('temasForm');
        try {
            const token = localStorage.getItem('auth_token');
            const response = await fetch('/api/admin/configuracoes/tema-comemorativo', {
                headers: { 'Authorization': `Bearer ${token}` }
            });
            const data = await response.json();
            if (!data.success) throw new Error(data.error || 'Erro ao carregar temas');

            const cfg = data.configuracao;
            this._temasDisponiveis = data.temasDisponiveis || [];

            document.getElementById('temas_habilitado').checked = cfg.habilitado === true;
            document.querySelectorAll('input[name="temas_modo"]').forEach(r => { r.checked = (r.value === cfg.modo); });
            document.getElementById('temas_acessorio').checked = cfg.acessorio !== false;
            document.getElementById('temas_guirlanda').checked = cfg.guirlanda !== false;
            document.getElementById('temas_particulas').checked = cfg.particulas !== false;
            document.getElementById('temas_mensagem').checked = cfg.mensagem !== false;
            document.getElementById('temas_mensagem_texto').value = cfg.mensagemPersonalizada || '';

            document.getElementById('temasListaAutomatica').innerHTML =
                this._htmlListaTemas(this._temasDisponiveis, cfg.temasAtivos || []);

            const porMes = (a, b) => (a.mes - b.mes) || a.nome.localeCompare(b.nome, 'pt-BR');
            const ordenados = [...this._temasDisponiveis].sort(porMes);

            document.getElementById('temas_manual').innerHTML =
                '<option value="">Selecione...</option>' +
                ordenados.map(t => `<option value="${t.id}" ${cfg.temaManual === t.id ? 'selected' : ''}>${t.emoji} ${t.nome}</option>`).join('');

            document.getElementById('temasPreview').innerHTML = ordenados.map(t => `
                <button type="button" onclick="window.open(window.location.pathname + '?temaPreview=${t.id}', '_blank')"
                        style="background: white; border: 1px solid #e5e7eb; border-radius: 20px; padding: 6px 12px; cursor: pointer; font-size: 13px;">
                    ${t.emoji} ${t.nome}
                </button>
            `).join('');

            document.getElementById('temasStatusAtual').innerHTML = this._textoStatusTema(data);
            this.alternarModoTemas();
            this.alternarMensagemTemas();
            this.contarMensagemTemas();

            if (carregando) carregando.style.display = 'none';
            if (form) form.style.display = 'block';
        } catch (error) {
            console.error('❌ Erro ao carregar temas comemorativos:', error);
            if (carregando) carregando.innerHTML = `<span style="color:#dc2626;"><i class="fas fa-exclamation-triangle"></i> ${error.message}</span>`;
        }
    },

    async salvarTemasComemorativos() {
        const btn = document.getElementById('btnSalvarTemas');
        const status = document.getElementById('temasStatusSalvar');
        try {
            if (btn) btn.disabled = true;
            if (status) { status.style.color = '#6b7280'; status.textContent = 'Salvando...'; }

            const corpo = {
                habilitado: document.getElementById('temas_habilitado').checked,
                modo: document.querySelector('input[name="temas_modo"]:checked')?.value || 'automatico',
                temaManual: document.getElementById('temas_manual').value || null,
                temasAtivos: Array.from(document.querySelectorAll('.temas-ativo-check:checked')).map(el => el.value),
                acessorio: document.getElementById('temas_acessorio').checked,
                guirlanda: document.getElementById('temas_guirlanda').checked,
                particulas: document.getElementById('temas_particulas').checked,
                mensagem: document.getElementById('temas_mensagem').checked,
                mensagemPersonalizada: document.getElementById('temas_mensagem_texto').value
            };

            const token = localStorage.getItem('auth_token');
            const response = await fetch('/api/admin/configuracoes/tema-comemorativo', {
                method: 'PUT',
                headers: { 'Authorization': `Bearer ${token}`, 'Content-Type': 'application/json' },
                body: JSON.stringify(corpo)
            });
            const data = await response.json();
            if (!data.success) throw new Error(data.error || 'Erro ao salvar');

            document.getElementById('temasStatusAtual').innerHTML = this._textoStatusTema(data);
            try { sessionStorage.removeItem('tema_comemorativo_cache'); } catch (e) {}
            if (status) {
                status.style.color = '#059669';
                status.textContent = 'Salvo! As páginas passam a mostrar o tema em até 1 minuto (ou ao recarregar).';
            }
        } catch (error) {
            console.error('❌ Erro ao salvar temas comemorativos:', error);
            if (status) { status.style.color = '#dc2626'; status.textContent = error.message; }
        } finally {
            if (btn) btn.disabled = false;
        }
    },

    // ============ 📅 ANO LETIVO ============
    renderConfigAnoLetivo(config) {
        return `
            <div class="config-section" id="config-ano-letivo">
                <h3 class="section-title">
                    <i class="fas fa-calendar-check"></i> Ano Letivo
                </h3>

                <div class="info-box" style="background: #eef2ff; border-left: 4px solid #3b82f6; padding: 12px 15px; border-radius: 8px; margin-bottom: 20px;">
                    <i class="fas fa-info-circle" style="color: #3b82f6;"></i>
                    <span>
                        Quando <strong>habilitado</strong>, os painéis de atendimento (Psicologia e os demais que usam o seletor)
                        mostram um seletor de ano ao lado do perfil. Os dados ficam separados por ano e <strong>nada do ano anterior é apagado</strong>:
                        basta trocar o ano no seletor para consultar. Quando <strong>desabilitado</strong>, tudo funciona como antes.
                    </span>
                </div>

                <div id="anoLetivoCarregando" style="text-align: center; padding: 30px; color: #6b7280;">
                    <i class="fas fa-spinner fa-spin"></i> Carregando configuração...
                </div>

                <div id="anoLetivoForm" style="display: none;">
                    <div style="padding: 15px; background: #f8fafc; border-radius: 12px; margin-bottom: 15px;">
                        <label style="display: flex; align-items: center; gap: 10px; cursor: pointer; font-weight: 600;">
                            <input type="checkbox" id="anoLetivo_habilitado" style="width: 18px; height: 18px;">
                            Habilitar ano letivo
                        </label>
                    </div>

                    <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(240px, 1fr)); gap: 15px;">
                        <div>
                            <label style="font-weight: 600; display: block; margin-bottom: 5px;">Anos disponíveis no seletor</label>
                            <input type="text" id="anoLetivo_anos" class="form-control" placeholder="2027, 2027"
                                   oninput="admin.atualizarOpcoesAnoLetivo()"
                                   style="width: 100%; padding: 10px; border-radius: 8px; border: 1px solid #e5e7eb;">
                            <small style="color: #6b7280;">Separe por vírgula. Ex.: <code>2027, 2027</code></small>
                        </div>
                        <div>
                            <label style="font-weight: 600; display: block; margin-bottom: 5px;">Ano letivo vigente</label>
                            <select id="anoLetivo_vigente" class="form-control"
                                    style="width: 100%; padding: 10px; border-radius: 8px; border: 1px solid #e5e7eb;"></select>
                            <label style="display: flex; align-items: center; gap: 8px; margin: 8px 0 4px; cursor: pointer;">
                                <input type="checkbox" id="anoLetivo_automatico" onchange="admin.atualizarOpcoesAnoLetivo()">
                                Atualizar sozinho (ano atual)
                            </label>
                            <small style="color: #6b7280;">É o ano padrão de quem abre o painel. Desmarque para escolher manualmente.</small>
                        </div>
                        <div>
                            <label style="font-weight: 600; display: block; margin-bottom: 5px;">Turmas do cadastro de alunos correspondem a</label>
                            <select id="anoLetivo_base" class="form-control"
                                    style="width: 100%; padding: 10px; border-radius: 8px; border: 1px solid #e5e7eb;"></select>
                            <small style="color: #6b7280;">
                                Ano das turmas que estão hoje no cadastro dos alunos. Se for anterior ao ano escolhido,
                                o sistema converte automaticamente (101 → 201, 201 → 301).
                                Depois de realocar os alunos no cadastro, escolha o ano novo aqui.
                            </small>
                        </div>
                        <div>
                            <label style="font-weight: 600; display: block; margin-bottom: 5px;">Maior série da escola</label>
                            <input type="number" id="anoLetivo_serieMaxima" class="form-control" min="1" max="9" value="3"
                                   style="width: 100%; padding: 10px; border-radius: 8px; border: 1px solid #e5e7eb;">
                            <small style="color: #6b7280;">Quem passa dessa série (ex.: 301 em 2027) aparece como concluinte.</small>
                        </div>
                    </div>

                    <div style="margin-top: 20px;">
                        <button onclick="admin.salvarAnoLetivoConfig()" id="btnSalvarAnoLetivo"
                                style="background: #10b981; color: white; border: none; padding: 10px 22px; border-radius: 8px; cursor: pointer; font-weight: 600;">
                            <i class="fas fa-save"></i> Salvar ano letivo
                        </button>
                        <small id="anoLetivoStatus" style="margin-left: 12px; color: #6b7280;"></small>
                    </div>
                </div>
            </div>
        `;
    },

    _anosDigitadosAnoLetivo() {
        const txt = document.getElementById('anoLetivo_anos')?.value || '';
        return [...new Set(txt.split(/[,;\s]+/).map(a => parseInt(a, 10)).filter(a => a >= 2000 && a <= 2100))].sort((a, b) => a - b);
    },

    // Reconstrói os selects de "vigente" e "ano-base" a partir da lista digitada
    atualizarOpcoesAnoLetivo(vigente, base) {
        const anos = this._anosDigitadosAnoLetivo();
        const automatico = document.getElementById('anoLetivo_automatico')?.checked === true;
        const anoAtual = parseInt(new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo', year: 'numeric' }).format(new Date()), 10);
        if (automatico && !anos.includes(anoAtual)) anos.push(anoAtual);
        anos.sort((a, b) => a - b);
        const selV = document.getElementById('anoLetivo_vigente');
        const selB = document.getElementById('anoLetivo_base');
        if (!selV || !selB) return;
        const vAtual = vigente || parseInt(selV.value, 10);
        const bAtual = base || parseInt(selB.value, 10);
        const opcoes = anos.map(a => `<option value="${a}">${a}</option>`).join('');
        selV.innerHTML = opcoes;
        selB.innerHTML = opcoes;
        selV.value = anos.includes(vAtual) ? vAtual : (anos[anos.length - 1] || '');
        selB.value = anos.includes(bAtual) ? bAtual : (anos[0] || '');
        if (automatico) selV.value = anoAtual;
        selV.disabled = automatico;
    },

    async carregarAnoLetivoConfig() {
        const carregando = document.getElementById('anoLetivoCarregando');
        const form = document.getElementById('anoLetivoForm');
        try {
            const token = localStorage.getItem('auth_token');
            const response = await fetch('/api/admin/configuracoes/ano-letivo', {
                headers: { 'Authorization': `Bearer ${token}` }
            });
            const data = await response.json();
            if (!data.success) throw new Error(data.error || 'Erro ao carregar ano letivo');

            const cfg = data.configuracao;
            document.getElementById('anoLetivo_habilitado').checked = cfg.habilitado === true;
            document.getElementById('anoLetivo_anos').value = (cfg.anos || []).join(', ');
            document.getElementById('anoLetivo_serieMaxima').value = cfg.serieMaxima || 3;
            document.getElementById('anoLetivo_automatico').checked = cfg.vigenteAutomatico !== false;
            this.atualizarOpcoesAnoLetivo(cfg.anoVigente, cfg.anoBaseTurmas);

            if (carregando) carregando.style.display = 'none';
            if (form) form.style.display = 'block';
        } catch (error) {
            console.error('❌ Erro ao carregar ano letivo:', error);
            if (carregando) carregando.innerHTML = `<span style="color:#dc2626;"><i class="fas fa-exclamation-triangle"></i> ${error.message}</span>`;
        }
    },

    async salvarAnoLetivoConfig() {
        const btn = document.getElementById('btnSalvarAnoLetivo');
        const status = document.getElementById('anoLetivoStatus');
        try {
            if (btn) btn.disabled = true;
            if (status) status.textContent = 'Salvando...';

            const corpo = {
                habilitado: document.getElementById('anoLetivo_habilitado').checked,
                anos: this._anosDigitadosAnoLetivo(),
                anoVigente: parseInt(document.getElementById('anoLetivo_vigente').value, 10),
                vigenteAutomatico: document.getElementById('anoLetivo_automatico').checked,
                anoBaseTurmas: parseInt(document.getElementById('anoLetivo_base').value, 10),
                serieMaxima: parseInt(document.getElementById('anoLetivo_serieMaxima').value, 10) || 3
            };

            const token = localStorage.getItem('auth_token');
            const response = await fetch('/api/admin/configuracoes/ano-letivo', {
                method: 'PUT',
                headers: { 'Authorization': `Bearer ${token}`, 'Content-Type': 'application/json' },
                body: JSON.stringify(corpo)
            });
            const data = await response.json();
            if (!data.success) throw new Error(data.error || 'Erro ao salvar');

            if (status) {
                status.style.color = '#059669';
                status.textContent = data.configuracao.habilitado
                    ? `Salvo! Ano vigente: ${data.configuracao.anoVigente}. Quem já está com o painel aberto precisa recarregar a página.`
                    : 'Salvo! Ano letivo desabilitado.';
            }
        } catch (error) {
            console.error('❌ Erro ao salvar ano letivo:', error);
            if (status) { status.style.color = '#dc2626'; status.textContent = error.message; }
        } finally {
            if (btn) btn.disabled = false;
        }
    },

    // ============ RENDERIZAR CONFIGURAÇÃO DE PERFIS ADMINISTRATIVOS ============
    renderConfigPerfisAdministrativos(config) {
        return `
            <div class="config-section active" id="config-perfis-administrativos">
                <h3 class="section-title">
                    <i class="fas fa-users-cog"></i> Perfis com Acesso ao Calendário
                </h3>
                
                <div class="info-box" style="background: #eef2ff; border-left: 4px solid #3b82f6; padding: 12px 15px; border-radius: 8px; margin-bottom: 20px;">
                    <i class="fas fa-info-circle" style="color: #3b82f6;"></i>
                    <span>
                        Selecione quais perfis devem ser considerados <strong>administrativos</strong> para o calendário.
                        Eles verão eventos uns dos outros (exceto os de professores e alunos). 
                        Adicione novos perfis aqui para que o calendário funcione automaticamente para eles.
                    </span>
                </div>

                <div id="perfisAdministrativosContainer">
                    <div style="text-align: center; padding: 40px; color: #6b7280;">
                        <i class="fas fa-spinner fa-spin"></i> Carregando perfis...
                    </div>
                </div>

                <div style="margin-top: 20px; padding: 15px; background: #f8fafc; border-radius: 12px;">
                    <h4 style="margin: 0 0 10px; font-size: 14px;">Adicionar novo perfil</h4>
                    <div style="display: flex; gap: 10px;">
                        <input type="text" id="novoPerfilInput" class="form-control" 
                            placeholder="Ex: ouvidoria, financeiro..." 
                            style="flex: 1; padding: 10px; border-radius: 8px; border: 1px solid #e5e7eb;">
                        <button onclick="admin.adicionarPerfilAdministrativo()" 
                                class="btn-primary" style="background: #10b981; color: white; border: none; padding: 10px 20px; border-radius: 8px; cursor: pointer;">
                            <i class="fas fa-plus"></i> Adicionar
                        </button>
                    </div>
                    <small style="color: #6b7280; display: block; margin-top: 5px;">
                        Use o nome interno do perfil (ex: <code>ouvidoria</code>).
                    </small>
                </div>
            </div>
        `;
    },

    // ============ CARREGAR PERFIS ADMINISTRATIVOS ============
    async carregarPerfisAdministrativos() {
        try {
            const token = localStorage.getItem('auth_token');
            const response = await fetch('/api/admin/configuracoes/perfis-administrativos', {
                headers: { 'Authorization': `Bearer ${token}` }
            });
            
            const data = await response.json();
            
            if (!data.success) throw new Error(data.error || 'Erro ao carregar perfis');
            
            this.perfisAdministrativos = data.perfis || [];
            this.renderizarPerfisAdministrativos();
        } catch (error) {
            console.error('❌ Erro ao carregar perfis administrativos:', error);
            const container = document.getElementById('perfisAdministrativosContainer');
            if (container) {
                container.innerHTML = `
                    <div style="text-align: center; padding: 40px; color: #dc3545;">
                        <i class="fas fa-exclamation-triangle"></i>
                        <p>Erro ao carregar perfis: ${error.message}</p>
                        <button onclick="admin.carregarPerfisAdministrativos()" class="btn-primary">Tentar novamente</button>
                    </div>
                `;
            }
        }
    },

    // ============ RENDERIZAR PERFIS ADMINISTRATIVOS ============
    renderizarPerfisAdministrativos() {
        const container = document.getElementById('perfisAdministrativosContainer');
        if (!container) return;

        const todosPerfis = [
            { role: 'admin', label: 'Admin', icon: '👑' },
            { role: 'super_admin', label: 'Super Admin', icon: '⭐' },
            { role: 'setor_pedagogico', label: 'Setor Pedagógico', icon: '👩‍🏫' },
            { role: 'gestao_geral', label: 'Gestão Geral', icon: '📊' },
            { role: 'supervisao', label: 'Supervisão', icon: '🛡️' },
            { role: 'coordenacao_patio', label: 'Coord. Pátio', icon: '🏃' },
            { role: 'secretaria', label: 'Secretaria', icon: '🎓' },
            { role: 'recepcao', label: 'Recepção', icon: '🛎️' },
            { role: 'gestao-adm', label: 'Gestão ADM', icon: '🧑‍💼'},
            { role: 'enfermaria', label: 'Enfermaria', icon: '🏥' },
            { role: 'cozinha', label: 'Cozinha', icon: '🍽️' },
            { role: 'assistente-social', label: 'Assistente Social', icon: '🤝' },
            { role: 'psicologia', label: 'Psicologia', icon: '🧠' },
            { role: 'protagonismo', label: 'Protagonismo', icon: '⭐' },
            { role: 'biblioteca', label: 'Biblioteca', icon: '📚' },
            { role: 'professor', label: 'Professor', icon: '👨‍🏫' },
            { role: 'aluno', label: 'Aluno', icon: '👨‍🎓' }
        ];

        const perfisNaoAdmin = todosPerfis.filter(p => !['admin', 'super_admin'].includes(p.role));

        let html = '<div style="display: grid; grid-template-columns: repeat(auto-fill, minmax(220px, 1fr)); gap: 12px;">';

        perfisNaoAdmin.forEach(perfil => {
            const ativo = this.perfisAdministrativos.includes(perfil.role);
            
            html += `
                <div style="background: white; border: 2px solid ${ativo ? '#10b981' : '#e5e7eb'}; border-radius: 12px; padding: 15px; display: flex; align-items: center; justify-content: space-between;">
                    <div style="display: flex; align-items: center; gap: 10px;">
                        <span style="font-size: 20px;">${perfil.icon}</span>
                        <div>
                            <div style="font-weight: 600; font-size: 14px;">${perfil.label}</div>
                            <div style="font-size: 11px; color: #6b7280;">${perfil.role}</div>
                        </div>
                    </div>
                    <button onclick="admin.togglePerfilAdministrativo('${perfil.role}')" 
                            style="background: ${ativo ? '#fee2e2' : '#d1fae5'}; border: none; width: 32px; height: 32px; border-radius: 50%; cursor: pointer; display: flex; align-items: center; justify-content: center; color: ${ativo ? '#dc2626' : '#10b981'};">
                        <i class="fas ${ativo ? 'fa-times' : 'fa-plus'}"></i>
                    </button>
                </div>
            `;
        });

        const perfisCustomizados = this.perfisAdministrativos.filter(p => !todosPerfis.some(t => t.role === p));
        
        perfisCustomizados.forEach(perfil => {
            html += `
                <div style="background: white; border: 2px solid #10b981; border-radius: 12px; padding: 15px; display: flex; align-items: center; justify-content: space-between;">
                    <div style="display: flex; align-items: center; gap: 10px;">
                        <span style="font-size: 20px;">👤</span>
                        <div>
                            <div style="font-weight: 600; font-size: 14px;">${perfil}</div>
                            <div style="font-size: 11px; color: #6b7280;">Customizado</div>
                        </div>
                    </div>
                    <button onclick="admin.togglePerfilAdministrativo('${perfil}')" 
                            style="background: #fee2e2; border: none; width: 32px; height: 32px; border-radius: 50%; cursor: pointer; display: flex; align-items: center; justify-content: center; color: #dc2626;">
                        <i class="fas fa-times"></i>
                    </button>
                </div>
            `;
        });

        html += '</div>';
        container.innerHTML = html;
    },

    // ============ TOGGLE PERFIL ADMINISTRATIVO ============
    async togglePerfilAdministrativo(perfil) {
        const ativo = this.perfisAdministrativos.includes(perfil);
        const token = localStorage.getItem('auth_token');
        
        try {
            let response;
            if (ativo) {
                response = await fetch(`/api/admin/configuracoes/perfis-administrativos/${perfil}`, {
                    method: 'DELETE',
                    headers: { 'Authorization': `Bearer ${token}` }
                });
            } else {
                response = await fetch('/api/admin/configuracoes/perfis-administrativos', {
                    method: 'POST',
                    headers: {
                        'Authorization': `Bearer ${token}`,
                        'Content-Type': 'application/json'
                    },
                    body: JSON.stringify({ perfil })
                });
            }
            
            const data = await response.json();
            
            if (data.success) {
                this.perfisAdministrativos = data.perfis;
                this.renderizarPerfisAdministrativos();
                this.showToast(`✅ Perfil ${perfil} ${ativo ? 'removido' : 'adicionado'}!`, 'success');
            } else {
                throw new Error(data.error);
            }
        } catch (error) {
            console.error('❌ Erro:', error);
            this.showToast('❌ ' + error.message, 'error');
        }
    },

    // ============ ADICIONAR PERFIL CUSTOMIZADO ============
    async adicionarPerfilAdministrativo() {
        const input = document.getElementById('novoPerfilInput');
        const perfil = input?.value.trim().toLowerCase();
        
        if (!perfil) {
            this.showToast('❌ Digite o nome do perfil', 'error');
            return;
        }
        
        if (this.perfisAdministrativos.includes(perfil)) {
            this.showToast('❌ Perfil já está na lista', 'error');
            return;
        }
        
        try {
            const token = localStorage.getItem('auth_token');
            const response = await fetch('/api/admin/configuracoes/perfis-administrativos', {
                method: 'POST',
                headers: {
                    'Authorization': `Bearer ${token}`,
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({ perfil })
            });
            
            const data = await response.json();
            
            if (data.success) {
                this.perfisAdministrativos = data.perfis;
                this.renderizarPerfisAdministrativos();
                input.value = '';
                this.showToast(`✅ Perfil ${perfil} adicionado!`, 'success');
            } else {
                throw new Error(data.error);
            }
        } catch (error) {
            console.error('❌ Erro:', error);
            this.showToast('❌ ' + error.message, 'error');
        }
    },

    // ============ FUNÇÃO AUXILIAR PARA CONTAR REQUISITOS ============
    contarRequisitosSenha(senhaConfig) {
        if (!senhaConfig) return 'Nenhum';
        
        const requisitos = [];
        if (senhaConfig.tamanhoMinimo > 0) requisitos.push(`${senhaConfig.tamanhoMinimo} caracteres`);
        if (senhaConfig.exigirMaiuscula) requisitos.push('maiúscula');
        if (senhaConfig.exigirNumero) requisitos.push('número');
        if (senhaConfig.exigirEspecial) requisitos.push('caractere especial');
        
        return requisitos.length > 0 ? requisitos.join(' + ') : 'Apenas tamanho mínimo';
    },

    // ============ RENDERIZAR CONFIGURAÇÕES DE PROVAS ============
    renderConfigProvas(config) {
        return `
            <div class="config-section active" id="config-provas">
                <h3 class="section-title">
                    <i class="fas fa-file-alt"></i> Configurações de Provas
                </h3>
                
                <div class="config-grid">
                    <!-- CARD: Temporização -->
                    <div class="config-card">
                        <h4><i class="fas fa-clock"></i> Temporização</h4>
                        
                        <div class="form-group">
                            <label>Tempo máximo padrão (minutos)</label>
                            <input type="number" id="config_tempo_maximo" class="form-control" 
                                value="${config.provas?.tempoMaximo || 240}" min="10" max="1440">
                        </div>
                        
                        <div class="form-group">
                            <label>Tempo mínimo (minutos)</label>
                            <input type="number" id="config_tempo_minimo" class="form-control" 
                                value="${config.provas?.tempoMinimo || 10}" min="5" max="120">
                        </div>
                        
                        <div class="checkbox-group">
                            <input type="checkbox" id="config_tempo_adicional" ${config.provas?.tempoAdicionalAcessibilidade !== false ? 'checked' : ''}>
                            <label><i class="fas fa-wheelchair"></i> Tempo adicional para acessibilidade</label>
                        </div>
                        
                        <div class="form-group">
                            <label>Percentual adicional (%)</label>
                            <input type="number" id="config_tempo_adicional_percent" class="form-control" 
                                value="${config.provas?.tempoAdicionalPercent || 50}" min="10" max="200" step="10">
                            <div class="input-hint">Percentual adicional de tempo para alunos com acessibilidade</div>
                        </div>
                    </div>

                    <!-- CARD: Questões -->
                    <div class="config-card">
                        <h4><i class="fas fa-question-circle"></i> Questões</h4>
                        
                        <div class="form-group">
                            <label>Mínimo de questões por prova</label>
                            <input type="number" id="config_questoes_min" class="form-control" 
                                value="${config.provas?.questoesMinimas || 5}" min="1" max="20">
                        </div>
                        
                        <div class="form-group">
                            <label>Máximo de questões por prova</label>
                            <input type="number" id="config_questoes_max" class="form-control" 
                                value="${config.provas?.questoesMaximas || 50}" min="10" max="200">
                        </div>
                    </div>

                    <!-- CARD: Correção -->
                    <div class="config-card">
                        <h4><i class="fas fa-robot"></i> Correção</h4>
                        
                        <div class="checkbox-group">
                            <input type="checkbox" id="config_correcao_automatica" ${config.provas?.correcaoAutomatica !== false ? 'checked' : ''}>
                            <label><i class="fas fa-robot"></i> Correção automática</label>
                        </div>
                        
                        <div class="checkbox-group">
                            <input type="checkbox" id="config_liberacao_automatica" ${config.provas?.liberacaoAutomatica ? 'checked' : ''}>
                            <label><i class="fas fa-lock-open"></i> Liberação automática de notas</label>
                        </div>
                        
                        <div class="checkbox-group">
                            <input type="checkbox" id="config_permitir_revisao" ${config.provas?.permitirRevisao !== false ? 'checked' : ''}>
                            <label><i class="fas fa-eye"></i> Permitir revisão após correção</label>
                        </div>
                        
                        <div class="checkbox-group">
                            <input type="checkbox" id="config_mostrar_gabarito" ${config.provas?.mostrarGabarito ? 'checked' : ''}>
                            <label><i class="fas fa-check-circle"></i> Mostrar gabarito após prova</label>
                        </div>
                    </div>

                    <!-- CARD: Cancelamento -->
                    <div class="config-card">
                        <h4><i class="fas fa-ban"></i> Cancelamento</h4>
                        
                        <div class="checkbox-group">
                            <input type="checkbox" id="config_permitir_cancelamento" ${config.provas?.permitirCancelamento !== false ? 'checked' : ''}>
                            <label>Permitir cancelamento automático</label>
                        </div>
                        
                        <div class="checkbox-group">
                            <input type="checkbox" id="config_notificar_professor_cancelamento" ${config.provas?.notificarProfessorCancelamento !== false ? 'checked' : ''}>
                            <label>Notificar professor sobre cancelamentos</label>
                        </div>
                    </div>

                    <!-- 🔥 NOVO CARD: CONTROLE DE ENVIO DA PROVA -->
                    <div class="config-card">
                        <h4><i class="fas fa-paper-plane"></i> Controle de Envio da Prova</h4>
                        
                        <div class="checkbox-group">
                            <input type="checkbox" id="config_habilitar_envio_prova" 
                                ${config.provas?.habilitarEnvioProva !== false ? 'checked' : ''}>
                            <label for="config_habilitar_envio_prova">
                                <i class="fas fa-check-circle"></i> Habilitar envio da prova para o aluno
                            </label>
                        </div>
                        
                        <div class="input-hint" style="margin-left: 28px; margin-top: 8px;">
                            <i class="fas fa-info-circle" style="color: #0d6efd;"></i>
                            <strong>Quando DESATIVADO:</strong> O professor pode publicar a prova, 
                            mas ela NÃO será enviada para os alunos. A prova ficará visível apenas 
                            quando a configuração for reativada.
                        </div>
                        
                        <div class="info-box" style="margin-top: 15px; background: #fef3c7; border-left-color: #f59e0b;">
                            <i class="fas fa-lightbulb" style="color: #f59e0b;"></i>
                            <span>
                                <strong>Útil para:</strong> 
                                <ul style="margin: 5px 0 0 20px; font-size: 0.8rem;">
                                    <li>Preparar provas com antecedência sem que os alunos vejam</li>
                                    <li>Revisar a prova antes do envio oficial</li>
                                    <li>Controlar o momento exato de liberação para os alunos</li>
                                </ul>
                            </span>
                        </div>
                    </div>
                </div>
            </div>
        `;
    },

    // ============ APLICAR TEMPLATE DE MENSAGEM ============
    aplicarTemplateMensagem(tipo) {
        const tituloInput = document.getElementById('notificacaoTitulo');
        const mensagemInput = document.getElementById('notificacaoMensagem');
        const corInput = document.getElementById('notificacaoCor');
        
        const templates = {
            'informativo': {
                titulo: '📢 Informativo Geral',
                mensagem: 'Prezados,\n\nInformamos que o sistema estará disponível normalmente. Qualquer novidade, comunicaremos em breve.\n\nAtenciosamente,\nAdministração',
                cor: '#4f46e5'
            },
            'lembrete': {
                titulo: '⏰ Lembrete Importante',
                mensagem: 'Olá!\n\nLembramos que os prazos para entrega de atividades e realização de provas devem ser respeitados. Fiquem atentos ao calendário.\n\nEquipe de Ensino',
                cor: '#f59e0b'
            },
            'urgente': {
                titulo: '⚠️ AVISO URGENTE',
                mensagem: 'ATENÇÃO!\n\nComunicado importante a todos. Por favor, verifiquem suas pendências com urgência.\n\nAdministração',
                cor: '#dc2626'
            },
            'manutencao': {
                titulo: '🔧 Manutenção Programada',
                mensagem: 'Prezados,\n\nInformamos que o sistema passará por manutenção programada no dia [DATA] das [HORÁRIO]. O sistema poderá ficar indisponível durante este período.\n\nAgradecemos a compreensão.',
                cor: '#2563eb'
            }
        };
        
        const template = templates[tipo];
        if (template) {
            tituloInput.value = template.titulo;
            mensagemInput.value = template.mensagem;
            corInput.value = template.cor;
            
            // Feedback visual
            this.showToast(`✅ Template "${template.titulo}" aplicado!`, 'success');
        }
    },

    // ============ CARREGAR USUÁRIOS PARA NOTIFICAÇÃO ============
    async carregarUsuariosParaNotificacao() {
        try {
            const token = localStorage.getItem('auth_token');
            const response = await fetch('/api/admin/usuarios?limit=500&leve=1', {
                headers: { 'Authorization': `Bearer ${token}` }
            });
            
            const data = await response.json();
            
            if (data.success) {
                this.usuariosParaNotificacao = data.usuarios || [];
                this.usuariosSelecionados = new Set();
                this.filtroAtualNotificacao = '';
                this.renderizarListaUsuariosNotificacao();
            }
        } catch (error) {
            console.error('❌ Erro ao carregar usuários:', error);
        }
    },

    // ============ RENDERIZAR LISTA DE USUÁRIOS ============
    renderizarListaUsuariosNotificacao() {
        const container = document.getElementById('listaUsuariosNotificacao');
        if (!container) return;
        
        let usuariosFiltrados = this.usuariosParaNotificacao || [];
        
        if (this.filtroAtualNotificacao) {
            const termo = this.filtroAtualNotificacao.toLowerCase();
            usuariosFiltrados = usuariosFiltrados.filter(u => 
                u.nome?.toLowerCase().includes(termo) ||
                u.email?.toLowerCase().includes(termo)
            );
        }
        
        // Filtrar por tipo se necessário
        if (this.tipoDestinatarioAtual && this.tipoDestinatarioAtual !== 'selecionar' && this.tipoDestinatarioAtual !== 'todos') {
            usuariosFiltrados = usuariosFiltrados.filter(u => u.role === this.tipoDestinatarioAtual);
        }
        
        if (usuariosFiltrados.length === 0) {
            container.innerHTML = '<p style="text-align: center; color: #6b7280; padding: 20px;">Nenhum usuário encontrado</p>';
            return;
        }
        
        let html = '';
        usuariosFiltrados.forEach(usuario => {
            const selecionado = this.usuariosSelecionados?.has(usuario._id) ? 'selecionado' : '';
            const iniciais = (usuario.nome || 'U').split(' ').map(n => n[0]).join('').substring(0,2).toUpperCase();
            
            // Cores por role
            let roleColor = '';
            let roleBg = '';
            if (usuario.role === 'aluno') {
                roleColor = '#1e40af';
                roleBg = '#dbeafe';
            } else if (usuario.role === 'professor') {
                roleColor = '#92400e';
                roleBg = '#fed7aa';
            } else if (usuario.role === 'admin') {
                roleColor = '#991b1b';
                roleBg = '#fee2e2';
            } else if (usuario.role === 'super_admin') {
                roleColor = '#6b21a8';
                roleBg = '#e9d5ff';
            }
            
            html += `
                <div class="usuario-item" data-id="${usuario._id}" onclick="admin.toggleSelecionarUsuario('${usuario._id}')" style="
                    display: flex;
                    align-items: center;
                    padding: 12px;
                    border-bottom: 1px solid #e5e7eb;
                    cursor: pointer;
                    transition: all 0.2s ease;
                    border-radius: 6px;
                    margin-bottom: 4px;
                    animation: fadeIn 0.3s ease-out;
                    ${selecionado ? 'background: #e0e7ff; border-left: 4px solid #4f46e5; box-shadow: 0 2px 4px rgba(79, 70, 229, 0.1);' : ''}
                " onmouseover="this.style.background='${selecionado ? '#d1d5ff' : '#f3f4f6'}'; this.style.transform='translateX(4px)';" onmouseout="this.style.background='${selecionado ? '#e0e7ff' : 'transparent'}'; this.style.transform='translateX(0)';">
                    <div style="
                        width: 40px;
                        height: 40px;
                        border-radius: 50%;
                        background: linear-gradient(135deg, #4f46e5, #7c3aed);
                        color: white;
                        display: flex;
                        align-items: center;
                        justify-content: center;
                        font-weight: 600;
                        font-size: 1rem;
                        margin-right: 12px;
                        flex-shrink: 0;
                        box-shadow: 0 2px 4px rgba(79, 70, 229, 0.2);
                    ">
                        ${iniciais}
                    </div>
                    <div style="flex: 1;">
                        <div style="font-weight: 600; color: #1f2937; margin-bottom: 4px; font-size: 0.95rem;">
                            ${usuario.nome || 'Sem nome'}
                        </div>
                        <div style="font-size: 0.8rem; color: #6b7280; display: flex; align-items: center; gap: 8px; flex-wrap: wrap;">
                            <i class="fas fa-envelope" style="font-size: 0.7rem; color: #9ca3af;"></i> ${usuario.email || 'Sem email'}
                            <span style="padding: 2px 8px; border-radius: 12px; font-size: 0.7rem; font-weight: 600; display: inline-flex; align-items: center; gap: 4px; background: ${roleBg}; color: ${roleColor};">
                                ${usuario.role === 'aluno' ? '👨‍🎓' : usuario.role === 'professor' ? '👨‍🏫' : '👑'} ${usuario.role || 'desconhecido'}
                            </span>
                        </div>
                    </div>
                    <div style="width: 24px; text-align: center;">
                        ${selecionado ? '<i class="fas fa-check-circle" style="color: #10b981; font-size: 1.2rem;"></i>' : '<i class="far fa-circle" style="color: #9ca3af; font-size: 1.2rem;"></i>'}
                    </div>
                </div>
            `;
        });
        
        html += `
            <style>
                @keyframes fadeIn {
                    from { opacity: 0; transform: translateY(10px); }
                    to { opacity: 1; transform: translateY(0); }
                }
                .usuario-item:nth-child(1) { animation-delay: 0.05s; }
                .usuario-item:nth-child(2) { animation-delay: 0.1s; }
                .usuario-item:nth-child(3) { animation-delay: 0.15s; }
                .usuario-item:nth-child(4) { animation-delay: 0.2s; }
                .usuario-item:nth-child(5) { animation-delay: 0.25s; }
                .usuario-item:nth-child(6) { animation-delay: 0.3s; }
                .usuario-item:nth-child(7) { animation-delay: 0.35s; }
                .usuario-item:nth-child(8) { animation-delay: 0.4s; }
                .usuario-item:nth-child(9) { animation-delay: 0.45s; }
                .usuario-item:nth-child(10) { animation-delay: 0.5s; }
            </style>
        `;
        
        container.innerHTML = html;
        document.getElementById('usuariosSelecionadosCount').innerHTML = 
            `<strong>${this.usuariosSelecionados?.size || 0}</strong> usuários selecionados`;
    },

    // ============ MUDAR ABA DE DESTINATÁRIO ============
    mudarTabaDestinatario(tipo) {
        this.tipoDestinatarioAtual = tipo;
        
        // Atualizar estilo das abas
        document.querySelectorAll('.tab-destinatario').forEach(tab => {
            tab.style.background = '#e5e7eb';
            tab.style.color = '#4b5563';
        });
        
        const tabAtiva = document.querySelector(`.tab-destinatario[data-tipo="${tipo}"]`);
        if (tabAtiva) {
            tabAtiva.style.background = '#4f46e5';
            tabAtiva.style.color = 'white';
        }
        
        // Mostrar/esconder área de seleção
        const areaSelecao = document.getElementById('areaSelecaoUsuarios');
        if (tipo === 'selecionar') {
            areaSelecao.style.display = 'block';
            this.usuariosSelecionados = new Set();
            this.renderizarListaUsuariosNotificacao();
        } else {
            areaSelecao.style.display = 'none';
        }
    },

    // ============ TOGGLE SELECIONAR USUÁRIO ============
    toggleSelecionarUsuario(usuarioId) {
        if (!this.usuariosSelecionados) {
            this.usuariosSelecionados = new Set();
        }
        
        if (this.usuariosSelecionados.has(usuarioId)) {
            this.usuariosSelecionados.delete(usuarioId);
        } else {
            this.usuariosSelecionados.add(usuarioId);
        }
        
        this.renderizarListaUsuariosNotificacao();
    },

    // ============ SELECIONAR TODOS OS USUÁRIOS ============
    selecionarTodosUsuarios() {
        if (!this.usuariosParaNotificacao) return;
        
        this.usuariosSelecionados = new Set();
        
        let usuariosFiltrados = this.usuariosParaNotificacao;
        if (this.filtroAtualNotificacao) {
            const termo = this.filtroAtualNotificacao.toLowerCase();
            usuariosFiltrados = usuariosFiltrados.filter(u => 
                u.nome?.toLowerCase().includes(termo) ||
                u.email?.toLowerCase().includes(termo)
            );
        }
        
        usuariosFiltrados.forEach(u => {
            this.usuariosSelecionados.add(u._id);
        });
        
        this.renderizarListaUsuariosNotificacao();
    },

    // ============ FILTRAR USUÁRIOS NA NOTIFICAÇÃO ============
    filtrarUsuariosNotificacao() {
        const termo = document.getElementById('buscaUsuarioNotificacao')?.value || '';
        this.filtroAtualNotificacao = termo;
        this.renderizarListaUsuariosNotificacao();
    },

    // ============ GET ROLE COLOR ============
    getRoleColor(role) {
        const cores = {
            'aluno': '#10b981',
            'professor': '#f59e0b',
            'admin': '#3b82f6',
            'super_admin': '#8b5cf6',
            'biblioteca': '#0ea5e9'
        };
        return cores[role] || '#6b7280';
    },

    // ============ RENDERIZAR CONFIGURAÇÕES DE NOTIFICAÇÕES ============
    renderConfigNotificacoes(config) {
        return `
            <div class="config-section active" id="config-notificacoes">
                <h3 class="section-title">
                    <i class="fas fa-bell"></i> Configurações de Notificações
                </h3>
                
                <div class="config-grid">
                    <div class="config-card">
                        <h4><i class="fas fa-bell"></i> Canais de Notificação</h4>
                        
                        <div class="checkbox-group">
                            <input type="checkbox" id="config_notificacao_email" ${config.notificacoes?.email !== false ? 'checked' : ''}>
                            <label><i class="fas fa-envelope"></i> Notificações por Email</label>
                        </div>
                        
                        <div class="checkbox-group">
                            <input type="checkbox" id="config_notificacao_sistema" ${config.notificacoes?.sistema !== false ? 'checked' : ''}>
                            <label><i class="fas fa-bell"></i> Notificações no Sistema</label>
                        </div>
                        
                        <div class="checkbox-group">
                            <input type="checkbox" id="config_notificacao_push" ${config.notificacoes?.push ? 'checked' : ''}>
                            <label><i class="fas fa-mobile-alt"></i> Notificações Push</label>
                        </div>
                        
                        <div class="checkbox-group">
                            <input type="checkbox" id="config_notificacao_whatsapp" ${config.notificacoes?.whatsapp ? 'checked' : ''}>
                            <label><i class="fab fa-whatsapp"></i> Notificações WhatsApp</label>
                        </div>
                    </div>

                    <div class="config-card">
                        <h4><i class="fas fa-clock"></i> Lembretes</h4>
                        
                        <div class="form-group">
                            <label>Lembrete de prova (horas antes)</label>
                            <input type="number" id="config_lembrete_prova" class="form-control" 
                                value="${config.notificacoes?.lembreteProva || 24}" min="1" max="168">
                        </div>
                        
                        <div class="checkbox-group">
                            <input type="checkbox" id="config_lembrete_correcao" ${config.notificacoes?.lembreteCorrecao !== false ? 'checked' : ''}>
                            <label>Lembrar professor sobre correções pendentes</label>
                        </div>
                        
                        <div class="checkbox-group">
                            <input type="checkbox" id="config_notificar_resultado" ${config.notificacoes?.notificarResultado !== false ? 'checked' : ''}>
                            <label>Notificar quando resultado for liberado</label>
                        </div>
                        
                        <div class="checkbox-group">
                            <input type="checkbox" id="config_notificar_cancelamento" ${config.notificacoes?.notificarCancelamento !== false ? 'checked' : ''}>
                            <label>Notificar sobre cancelamentos</label>
                        </div>
                    </div>
                </div>
            </div>
        `;
    },

    // ============ RENDERIZAR CONFIGURAÇÕES DE EMAIL (VERSÃO COM CAMPO DE TESTE) ============
    renderConfigEmail(config) {
        return `
            <div class="config-section active" id="config-email">
                <h3 class="section-title">
                    <i class="fas fa-envelope"></i> Configurações de Email
                </h3>
                
                <div class="config-grid">
                    <div class="config-card">
                        <h4><i class="fas fa-server"></i> Servidor SMTP</h4>
                        
                        <div class="form-group">
                            <label>Serviço de Email</label>
                            <select id="config_email_servico" class="form-control" onchange="admin.atualizarCamposEmail()">
                                <option value="brevo" ${config.email?.servico === 'brevo' ? 'selected' : ''}>📧 Brevo (Sendinblue)</option>
                                <option value="resend" ${config.email?.servico === 'resend' ? 'selected' : ''}>✉️ Resend (API Key)</option>
                                <option value="gmail" ${config.email?.servico === 'gmail' ? 'selected' : ''}>📧 Gmail</option>
                                <option value="outlook" ${config.email?.servico === 'outlook' ? 'selected' : ''}>📧 Outlook</option>
                                <option value="custom" ${config.email?.servico === 'custom' ? 'selected' : ''}>⚙️ Personalizado</option>
                            </select>
                        </div>
                        
                        <div class="form-group">
                            <label>Host SMTP</label>
                            <input type="text" id="config_email_host" class="form-control" 
                                value="${config.email?.host || 'smtp-relay.brevo.com'}" 
                                placeholder="smtp.exemplo.com">
                        </div>
                        
                        <div class="form-row">
                            <div class="form-group">
                                <label>Porta</label>
                                <input type="number" id="config_email_porta" class="form-control" 
                                    value="${config.email?.porta || 587}" min="1" max="65535">
                            </div>
                            
                            <div class="form-group">
                                <label>Segurança</label>
                                <select id="config_email_seguranca" class="form-control">
                                    <option value="tls" ${config.email?.seguranca === 'tls' ? 'selected' : ''}>TLS</option>
                                    <option value="ssl" ${config.email?.seguranca === 'ssl' ? 'selected' : ''}>SSL</option>
                                    <option value="none" ${config.email?.seguranca === 'none' ? 'selected' : ''}>Nenhuma</option>
                                </select>
                            </div>
                        </div>
                        
                        <div class="form-group">
                            <label>Usuário</label>
                            <input type="text" id="config_email_usuario" class="form-control" 
                                value="${config.email?.usuario || ''}" 
                                placeholder="seuemail@exemplo.com">
                        </div>
                        
                        <div class="form-group">
                            <label>Senha / API Key</label>
                            <input type="password" id="config_email_senha" class="form-control" 
                                value="${config.email?.senha ? '********' : ''}" 
                                placeholder="••••••••">
                            <div class="input-hint" id="senhaHint">Para Resend, use a API Key (re_...)</div>
                        </div>
                    </div>

                    <div class="config-card">
                        <h4><i class="fas fa-paper-plane"></i> Envio de Emails</h4>
                        
                        <div class="form-group">
                            <label>Remetente</label>
                            <input type="email" id="config_email_remetente" class="form-control" 
                                value="${config.email?.remetente || ''}" 
                                placeholder="nao-responder@educapleno.com (precisa ser de um domínio verificado no Resend)">
                        </div>
                        
                        <div class="form-group">
                            <label>Nome do Remetente</label>
                            <input type="text" id="config_email_nome" class="form-control" 
                                value="${config.email?.nomeRemetente || 'EducaPleno'}" 
                                placeholder="EducaPleno">
                        </div>
                        
                        <div class="checkbox-group">
                            <input type="checkbox" id="config_email_notificacoes" ${config.email?.notificacoes !== false ? 'checked' : ''}>
                            <label>Habilitar notificações por email</label>
                        </div>
                        
                        <div class="checkbox-group">
                            <input type="checkbox" id="config_email_lembretes" ${config.email?.lembretes !== false ? 'checked' : ''}>
                            <label>Enviar lembretes por email</label>
                        </div>
                        
                        <div class="checkbox-group">
                            <input type="checkbox" id="config_email_resultados" ${config.email?.resultados !== false ? 'checked' : ''}>
                            <label>Notificar quando resultados forem liberados</label>
                        </div>

                        <!-- ===== NOVO CAMPO DE TESTE ===== -->
                        <div style="margin-top: 25px; padding-top: 20px; border-top: 2px solid #e5e7eb;">
                            <h4 style="margin: 0 0 15px 0; font-size: 14px; color: #374151;">
                                <i class="fas fa-flask"></i> Teste de Envio
                            </h4>
                            
                            <div class="form-group">
                                <label>Email para teste</label>
                                <div style="display: flex; gap: 10px;">
                                    <input type="email" id="config_email_teste" class="form-control" 
                                        value="caua.veloso@iemasaoluiscentro.net" 
                                        placeholder="email@exemplo.com"
                                        style="flex: 1;">
                                    <button class="btn-secondary" onclick="admin.testarConfigEmailComDestinatario()" 
                                            style="background: #10b981; color: white; border: none; padding: 10px 20px; border-radius: 8px; cursor: pointer; display: flex; align-items: center; gap: 5px; white-space: nowrap;">
                                        <i class="fas fa-paper-plane"></i> Enviar Teste
                                    </button>
                                </div>
                                <div class="input-hint">
                                    <i class="fas fa-info-circle"></i> 
                                    Enviará um email de teste para este endereço usando as configurações atuais
                                </div>
                            </div>
                            
                            <div class="info-box" style="margin-top: 10px; background: #e6f7ff; color: #0050b3;">
                                <i class="fas fa-lightbulb"></i>
                                <span>
                                    <strong>Dica:</strong> Use <code>delivered@resend.dev</code> para testar sem enviar para email real
                                </span>
                            </div>
                        </div>
                    </div>
                </div>
            </div>
        `;
    },

    // ============ RENDERIZAR CONFIGURAÇÕES DE LOGS ============
    renderConfigLogs(config) {
        return `
            <div class="config-section active" id="config-logs">
                <h3 class="section-title">
                    <i class="fas fa-history"></i> Configurações de Logs
                </h3>
                
                <div class="config-grid">
                    <div class="config-card">
                        <h4><i class="fas fa-filter"></i> Nível de Log</h4>
                        
                        <div class="form-group">
                            <label>Nível de Log</label>
                            <select id="config_log_level" class="form-control">
                                <option value="error" ${config.logs?.nivel === 'error' ? 'selected' : ''}>❌ Apenas Erros</option>
                                <option value="warn" ${config.logs?.nivel === 'warn' ? 'selected' : ''}>⚠️ Erros e Avisos</option>
                                <option value="info" ${config.logs?.nivel === 'info' ? 'selected' : ''}>ℹ️ Informações</option>
                                <option value="debug" ${config.logs?.nivel === 'debug' ? 'selected' : ''}>🔍 Debug (Completo)</option>
                            </select>
                        </div>
                        
                        <div class="form-group">
                            <label>Dias para manter logs</label>
                            <input type="number" id="config_log_retention" class="form-control" 
                                value="${config.logs?.retencaoDias || 30}" min="1" max="365">
                        </div>
                        
                        <div class="checkbox-group">
                            <input type="checkbox" id="config_log_console" ${config.logs?.console !== false ? 'checked' : ''}>
                            <label for="config_log_console"><i class="fas fa-terminal"></i> Log no Console</label>
                        </div>
                        
                        <div class="checkbox-group">
                            <input type="checkbox" id="config_log_arquivo" ${config.logs?.arquivo !== false ? 'checked' : ''}>
                            <label for="config_log_arquivo"><i class="fas fa-file-alt"></i> Salvar em Arquivo</label>
                        </div>
                    </div>

                    <div class="config-card">
                        <h4><i class="fas fa-clipboard-list"></i> Auditoria</h4>
                        
                        <div class="checkbox-group">
                            <input type="checkbox" id="config_log_auditoria" ${config.logs?.auditoria !== false ? 'checked' : ''}>
                            <label>Habilitar Log de Auditoria</label>
                        </div>
                        
                        <div class="form-group">
                            <label>Nível de Auditoria</label>
                            <select id="config_log_auditoria_nivel" class="form-control">
                                <option value="baixo" ${config.logs?.nivelAuditoria === 'baixo' ? 'selected' : ''}>📋 Baixo (apenas ações críticas)</option>
                                <option value="medio" ${config.logs?.nivelAuditoria === 'medio' ? 'selected' : ''}>📊 Médio (ações importantes)</option>
                                <option value="alto" ${config.logs?.nivelAuditoria === 'alto' ? 'selected' : ''}>🔍 Alto (todas as ações)</option>
                            </select>
                        </div>
                        
                        <div class="info-box">
                            <i class="fas fa-info-circle"></i>
                            <span>Os logs de auditoria registram todas as ações importantes dos usuários</span>
                        </div>
                    </div>
                </div>
            </div>
        `;
    },

    // ============ RENDERIZAR CONFIGURAÇÕES DE BANCO DE DADOS (NOVA ABA) ============
    renderConfigBancoDados(config) {
        return `
            <div class="config-section active" id="config-banco-dados">
                <h3 class="section-title">
                    <i class="fas fa-database"></i> Gerenciamento do Banco de Dados
                </h3>
                
                <!-- Container que será preenchido pelo módulo BancoDados -->
                <div id="bancoDadosContent" style="margin-top: 20px;">
                    <div style="text-align: center; padding: 60px; background: #f8fafc; border-radius: 12px; border: 2px dashed #cbd5e1;">
                        <i class="fas fa-database" style="font-size: 48px; color: #3b82f6; margin-bottom: 15px;"></i>
                        <h4 style="color: #1e293b; margin: 10px 0 5px;">Inicializando módulo...</h4>
                        <p style="color: #64748b;">Aguarde enquanto carregamos as estatísticas do banco de dados.</p>
                    </div>
                </div>
            </div>
        `;
    },

    // ============ RENDERIZAR CONFIGURAÇÕES DE BACKUP ============
    renderConfigBackup(config) {
        const ultimoBackup = config.backups?.ultimoBackup ? new Date(config.backups.ultimoBackup).toLocaleString('pt-BR') : 'Nunca';
        
        setTimeout(() => this.carregarInfoBackup(), 100);

        return `
            <div class="config-section active" id="config-backup">
                <h3 class="section-title">
                    <i class="fas fa-database"></i> Configurações de Backup
                </h3>
                
                <div class="config-grid">
                    <div class="config-card">
                        <h4><i class="fas fa-clock"></i> Backup Automático</h4>
                        
                        <div class="checkbox-group">
                            <input type="checkbox" id="config_backup_auto" ${config.backups?.automatico !== false ? 'checked' : ''}>
                            <label>Habilitar backup automático</label>
                        </div>
                        
                        <div class="form-group">
                            <label>Frequência</label>
                            <select id="config_backup_frequencia" class="form-control">
                                <option value="hourly" ${config.backups?.frequencia === 'hourly' ? 'selected' : ''}>⏰ A cada hora</option>
                                <option value="daily" ${config.backups?.frequencia === 'daily' ? 'selected' : ''}>📅 Diário</option>
                                <option value="weekly" ${config.backups?.frequencia === 'weekly' ? 'selected' : ''}>📆 Semanal</option>
                                <option value="monthly" ${config.backups?.frequencia === 'monthly' ? 'selected' : ''}>📅 Mensal</option>
                            </select>
                        </div>
                        
                        <div class="form-group">
                            <label>Horário (não vale para "a cada hora")</label>
                            <input type="time" id="config_backup_horario" class="form-control" 
                                value="${config.backups?.horario || '03:00'}">
                        </div>
                        
                        <div class="form-group">
                            <label>Retenção automática</label>
                            <p>Guarda os backups de 7 dias, 5 semanas e 4 meses; os demais automáticos são apagados.</p>
                            <input type="hidden" id="config_backup_retention" value="${config.backups?.manterPor || 30}">
                        </div>
                    </div>

                    <div class="config-card">
                        <h4><i class="fas fa-hdd"></i> Armazenamento</h4>
                        
                        <div class="form-group">
                            <label>Local de armazenamento</label>
                            <select id="config_backup_local" class="form-control">
                                <option value="auto" ${config.backups?.destino !== 'local' ? 'selected' : ''}>☁️ Servidor + nuvem (R2/S3)</option>
                                <option value="local" ${config.backups?.destino === 'local' ? 'selected' : ''}>💾 Somente servidor</option>
                            </select>
                        </div>
                        
                        <div class="form-group">
                            <label>Máximo de backups para manter</label>
                            <input type="number" id="config_backup_max" class="form-control" 
                                value="${config.backups?.maxBackups || 50}" min="1" max="1000">
                        </div>
                        
                        <div class="checkbox-group">
                            <input type="checkbox" id="config_backup_incluir_arquivos" disabled>
                            <label>Incluir arquivos enviados (ainda não disponível: o backup salva só o banco)</label>
                        </div>
                        
                        <div class="checkbox-group">
                            <input type="checkbox" id="config_backup_compactar" checked disabled>
                            <label>Compactar backups (sempre ativo)</label>
                        </div>
                        
                        <div class="info-box">
                            <i class="fas fa-info-circle"></i>
                            <span id="cfgUltimoBackup">Último backup: ${ultimoBackup}</span>
                        </div>
                        
                        <div class="info-box" style="background: #e6f7ff; color: #0050b3;">
                            <i class="fas fa-chart-line"></i>
                            <span id="cfgEspacoBackup">Espaço utilizado: carregando...</span>
                        </div>
                        
                        <button class="btn-primary" style="width: 100%; margin-top: 10px;" onclick="admin.fazerBackupAgora()">
                            <i class="fas fa-play"></i> Fazer Backup Agora
                        </button>
                    </div>
                </div>
            </div>
        `;
    },

    async carregarInfoBackup() {
        try {
            const res = await fetch('/api/admin/backups', {
                headers: { 'Authorization': `Bearer ${localStorage.getItem('auth_token')}` }
            });
            const data = await res.json();
            if (!data.success) return;
            const ultimo = document.getElementById('cfgUltimoBackup');
            const espaco = document.getElementById('cfgEspacoBackup');
            const total = data.backups.reduce((t, b) => t + (b.tamanhoBytes || 0), 0);
            if (ultimo) ultimo.textContent = `Último backup: ${data.backups[0] ? new Date(data.backups[0].data).toLocaleString('pt-BR') : 'Nunca'}`;
            if (espaco) espaco.textContent = `Espaço utilizado: ${(total / 1024 / 1024).toFixed(2)} MB`;
        } catch (error) {
            console.warn('⚠️ Não foi possível carregar os dados de backup:', error.message);
        }
    },

    // ============ RENDERIZAR CONFIGURAÇÕES DE DESEMPENHO ============
    renderConfigDesempenho(config) {
        return `
            <div class="config-section active" id="config-desempenho">
                <h3 class="section-title">
                    <i class="fas fa-tachometer-alt"></i> Configurações de Desempenho
                </h3>
                
                <div class="config-grid">
                    <div class="config-card">
                        <h4><i class="fas fa-rocket"></i> Otimização</h4>
                        
                        <div class="form-group">
                            <label>Tempo de cache (segundos)</label>
                            <input type="number" id="config_cache_tempo" class="form-control" 
                                value="${config.desempenho?.cacheTempo || 300}" min="0" max="3600">
                        </div>
                        
                        <div class="form-group">
                            <label>Pagination padrão (itens por página)</label>
                            <input type="number" id="config_paginacao_padrao" class="form-control" 
                                value="${config.desempenho?.paginacaoPadrao || 20}" min="5" max="100">
                        </div>
                        
                        <div class="form-group">
                            <label>Máximo de resultados por consulta</label>
                            <input type="number" id="config_max_resultados" class="form-control" 
                                value="${config.desempenho?.maxResultados || 1000}" min="100" max="10000">
                        </div>
                        
                        <div class="checkbox-group">
                            <input type="checkbox" id="config_compressao" ${config.desempenho?.compressaoRespostas !== false ? 'checked' : ''}>
                            <label>Comprimir respostas (gzip)</label>
                        </div>
                    </div>

                    <div class="config-card">
                        <h4><i class="fas fa-hourglass-half"></i> Timeouts</h4>
                        
                        <div class="form-group">
                            <label>Timeout de requisição (segundos)</label>
                            <input type="number" id="config_timeout_requisicao" class="form-control" 
                                value="${config.desempenho?.timeoutRequisicao || 30}" min="5" max="120">
                        </div>
                        
                        <div class="form-group">
                            <label>Limite de upload (MB)</label>
                            <input type="number" id="config_limite_arquivo" class="form-control" 
                                value="${config.desempenho?.limiteArquivo || 10}" min="1" max="100">
                        </div>
                    </div>
                </div>
            </div>
        `;
    },

    // ============ RENDERIZAR CONFIGURAÇÕES DE API ============
    renderConfigAPI(config) {
        return `
            <div class="config-section active" id="config-api">
                <h3 class="section-title">
                    <i class="fas fa-code"></i> Configurações da API
                </h3>
                
                <div class="config-grid">
                    <div class="config-card">
                        <h4><i class="fas fa-server"></i> Geral</h4>
                        
                        <div class="form-group">
                            <label>Rate Limit (requisições por minuto)</label>
                            <input type="number" id="config_rate_limit" class="form-control" 
                                value="${config.api?.rateLimit || 100}" min="10" max="1000">
                        </div>
                        
                        <div class="form-group">
                            <label>Versão da API</label>
                            <input type="text" id="config_api_versao" class="form-control" 
                                value="${config.api?.versao || 'v1'}" readonly disabled>
                        </div>
                        
                        <div class="checkbox-group">
                            <input type="checkbox" id="config_api_documentacao" ${config.api?.documentacao !== false ? 'checked' : ''}>
                            <label>Habilitar documentação da API</label>
                        </div>
                        
                        <div class="checkbox-group">
                            <input type="checkbox" id="config_api_chave_obrigatoria" ${config.api?.chaveObrigatoria ? 'checked' : ''}>
                            <label>Exigir chave de API</label>
                        </div>
                    </div>

                    <div class="config-card">
                        <h4><i class="fas fa-globe"></i> CORS</h4>
                        
                        <div class="checkbox-group">
                            <input type="checkbox" id="config_api_cors" ${config.api?.cors !== false ? 'checked' : ''}>
                            <label>Habilitar CORS</label>
                        </div>
                        
                        <div class="form-group">
                            <label>Domínios Permitidos (um por linha)</label>
                            <textarea id="config_api_dominios" class="form-control" rows="4">${(config.api?.dominiosPermitidos || ['localhost']).join('\n')}</textarea>
                            <div class="input-hint">Use * para permitir todos (não recomendado)</div>
                        </div>
                    </div>
                </div>
            </div>
        `;
    },

    // ============ CONFIGURAÇÕES PADRÃO ============
    getConfiguracoesPadrao() {
        return {
            aparencia: {
                corPrimaria: '#667eea',
                corSecundaria: '#764ba2',
                modoEscuro: false,
                tema: 'padrao',
                animacoes: true,
                arredondamento: true,
                logoUrl: '',
                faviconUrl: ''
            },
            sistema: {
                nome: 'EducaPleno',
                versao: '1.0.0',
                ambiente: 'production',
                urlBase: window.location.origin,
                modoManutencao: false,
                modoDebug: false,
                timeoutSessao: 60,
                manutencaoMensagem: 'Sistema em manutenção. Volte mais tarde.'
            },
            seguranca: {
                jwtExpiracao: '24h',
                tentativasLogin: 5,
                bloqueioTempo: 15,
                doisFatores: false,
                // ===== NOVO CAMPO PADRÃO =====
                exigirFaceIdProvas: false,
                permitirMultiplosLogins: true,
                senha: {
                    forcarTrocaInicial: true,
                    tamanhoMinimo: 6,
                    expiracaoDias: 90,
                    exigirMaiuscula: false,
                    exigirNumero: false,
                    exigirEspecial: false
                }
            },
            provas: {
                tempoMaximo: 240,
                tempoMinimo: 10,
                tempoAdicionalAcessibilidade: true,
                tempoAdicionalPercent: 50,
                questoesMinimas: 5,
                questoesMaximas: 50,
                correcaoAutomatica: true,
                liberacaoAutomatica: false,
                permitirRevisao: true,
                mostrarGabarito: false,
                permitirCancelamento: true,
                notificarProfessorCancelamento: true
            },
            notificacoes: {
                email: true,
                sistema: true,
                push: false,
                whatsapp: false,
                lembreteProva: 24,
                lembreteCorrecao: true,
                notificarResultado: true,
                notificarCancelamento: true
            },
            email: {
                servico: 'brevo',
                host: 'smtp-relay.brevo.com',
                porta: 587,
                seguranca: 'tls',
                usuario: '',
                senha: '',
                remetente: '',
                nomeRemetente: 'EducaPleno',
                notificacoes: true,
                lembretes: true,
                resultados: true
            },
            logs: {
                nivel: 'info',
                retencaoDias: 30,
                console: true,
                arquivo: true,
                auditoria: true,
                nivelAuditoria: 'medio'
            },
            backups: {
                automatico: true,
                frequencia: 'daily',
                horario: '03:00',
                manterPor: 30,
                local: 'local',
                maxBackups: 50,
                incluirArquivos: true,
                compactar: true,
                ultimoBackup: null,
                espacoUtilizado: '0 MB'
            },
            desempenho: {
                cacheTempo: 300,
                paginacaoPadrao: 20,
                maxResultados: 1000,
                compressaoRespostas: true,
                timeoutRequisicao: 30,
                limiteArquivo: 10
            },
            api: {
                rateLimit: 100,
                versao: 'v1',
                documentacao: true,
                chaveObrigatoria: false,
                cors: true,
                dominiosPermitidos: ['localhost']
            }
        };
    },

    // ============ MUDAR ABA DE CONFIGURAÇÃO (VERSÃO CORRIGIDA COM MAPEAMENTO) ============
    mudarTabConfig(tab) {
        console.log(`🔄 Mudando para aba: ${tab}`);
        
        // Mapeamento de nomes de abas para IDs de seção
        const mapaAbas = {
            'aparencia': 'config-aparencia',
            'sistema': 'config-sistema',
            'seguranca': 'config-seguranca',
            'perfis-administrativos': 'config-perfis-administrativos', // 🔥 NOVA ABA
            'ano-letivo': 'config-ano-letivo',
            'temas-comemorativos': 'config-temas-comemorativos',
            'provas': 'config-provas',
            'notificacoes': 'config-notificacoes',
            'email': 'config-email',
            'logs': 'config-logs',
            'banco-dados': 'config-banco-dados',
            'backups': 'config-backup',
            'desempenho': 'config-desempenho',
            'api': 'config-api',
            'totem': 'config-totem'
        };
        
        // Remover active de todas as abas
        document.querySelectorAll('.tab-btn').forEach(btn => btn.classList.remove('active'));
        
        // Remover active de todas as seções
        document.querySelectorAll('.config-section').forEach(section => section.classList.remove('active'));
        
        // Ativar a aba clicada
        const tabs = document.querySelectorAll('.tab-btn');
        for (let btn of tabs) {
            if (btn.textContent.toLowerCase().includes(tab.toLowerCase()) || 
                (btn.getAttribute('onclick') && btn.getAttribute('onclick').includes(tab))) {
                btn.classList.add('active');
                break;
            }
        }
        
        // Mostrar a seção correspondente usando o mapa
        const sectionId = mapaAbas[tab] || `config-${tab}`;
        const section = document.getElementById(sectionId);
        
        if (section) {
            section.classList.add('active');
            console.log(`✅ Seção encontrada e ativada: ${sectionId}`);
        } else {
            console.log(`❌ Seção não encontrada: ${sectionId}`);
            console.log(`🔄 Recriando conteúdo para resolver o problema...`);
            this.recriarConteudoConfig(tab);
            return;
        }
        
        // Se for a tab de email, atualizar campos
        if (tab === 'email') {
            this.atualizarCamposEmail();
        }
        
        // 🔥 NOVA PARTE: Se for a tab de perfis-administrativos, carregar os perfis
        if (tab === 'perfis-administrativos') {
            setTimeout(() => this.carregarPerfisAdministrativos(), 100);
        }

        // 🔑 Totem: buscar o código salvo
        if (tab === 'totem') {
            setTimeout(() => this.carregarTotem(), 100);
        }

        // 📅 Ano letivo: carregar a configuração salva
        if (tab === 'ano-letivo') {
            setTimeout(() => this.carregarAnoLetivoConfig(), 100);
        }

        // 🎄 Temas comemorativos: carregar a configuração salva
        if (tab === 'temas-comemorativos') {
            setTimeout(() => this.carregarTemasComemorativos(), 100);
        }
        
        // 🔥 NOVA PARTE: Se for a tab de banco-dados, inicializar o módulo
        if (tab === 'banco-dados') {
            setTimeout(() => {
                if (window.BancoDados && typeof window.BancoDados.init === 'function') {
                    console.log('🗄️ Inicializando módulo BancoDados dentro de Configurações');
                    window.BancoDados.init();
                } else {
                    console.error('❌ Módulo BancoDados não carregado!');
                    const container = document.getElementById('bancoDadosContent');
                    if (container) {
                        container.innerHTML = `
                            <div style="text-align: center; padding: 60px;">
                                <i class="fas fa-exclamation-triangle" style="font-size: 48px; color: #dc3545;"></i>
                                <h3 style="color: #721c24;">Erro: Módulo não carregado</h3>
                                <p style="color: #6c757d;">Verifique se o arquivo <code>js/admin-banco-dados.js</code> foi incluído no HTML.</p>
                            </div>
                        `;
                    }
                }
            }, 100);
        }
    },

    // ============ RECRIAR CONTEÚDO DE CONFIGURAÇÃO ============
    recriarConteudoConfig(tabAtiva = 'aparencia') {
        console.log(`🔄 Recriando conteúdo para aba: ${tabAtiva}`);
        
        const configContent = document.getElementById('configContent');
        if (!configContent) return;
        
        // Usar configurações atuais ou padrão
        const config = this.configAtual || this.getConfiguracoesPadrao();
        
        // Recriar todas as seções
        let html = '';
        
        // Lista de todas as abas (INCLUINDO perfis-administrativos)
        const tabs = [
            'aparencia', 'sistema', 'seguranca', 'perfis-administrativos', 'ano-letivo', 'temas-comemorativos',
            'provas', 'notificacoes', 'email', 'logs', 'banco-dados',
            'backups', 'desempenho', 'api', 'totem'
        ];
        
        tabs.forEach(tab => {
            switch(tab) {
                case 'aparencia':
                    html += this.renderConfigAparencia(config);
                    break;
                case 'sistema':
                    html += this.renderConfigSistema(config);
                    break;
                case 'seguranca':
                    html += this.renderConfigSeguranca(config);
                    break;
                case 'perfis-administrativos':
                    html += this.renderConfigPerfisAdministrativos(config);
                    break;
                case 'ano-letivo':
                    html += this.renderConfigAnoLetivo(config);
                    break;
                case 'temas-comemorativos':
                    html += this.renderConfigTemasComemorativos(config);
                    break;
                case 'provas':
                    html += this.renderConfigProvas(config);
                    break;
                case 'notificacoes':
                    html += this.renderConfigNotificacoes(config);
                    break;
                case 'email':
                    html += this.renderConfigEmail(config);
                    break;
                case 'logs':
                    html += this.renderConfigLogs(config);
                    break;
                case 'banco-dados':
                    html += this.renderConfigBancoDados(config);
                    break;
                case 'backups':
                    html += this.renderConfigBackup(config);
                    break;
                case 'desempenho':
                    html += this.renderConfigDesempenho(config);
                    break;
                case 'api':
                    html += this.renderConfigAPI(config);
                    break;
                case 'totem':
                    html += this.renderConfigTotem();
                    break;
            }
        });
        
        configContent.innerHTML = html;
        
        // Ativar a aba correta
        document.querySelectorAll('.config-section').forEach(section => {
            section.classList.remove('active');
            // a aba 'backups' usa a seção 'config-backup' (sem o "s")
            if (section.id === (tabAtiva === 'backups' ? 'config-backup' : `config-${tabAtiva}`)) {
                section.classList.add('active');
            }
        });
        
        // Ativar o botão da aba correta
        document.querySelectorAll('.tab-btn').forEach(btn => {
            btn.classList.remove('active');
            if (btn.textContent.toLowerCase().includes(tabAtiva) || 
                (btn.getAttribute('onclick') && btn.getAttribute('onclick').includes(tabAtiva))) {
                btn.classList.add('active');
            }
        });
        
        // Reinicializar eventos
        this.inicializarEventosConfig();
        
        // Se for a tab de email, atualizar campos
        if (tabAtiva === 'email') {
            this.atualizarCamposEmail();
        }
        
        // 🔥 NOVO: Se for perfis-administrativos, carregar perfis
        if (tabAtiva === 'perfis-administrativos') {
            setTimeout(() => this.carregarPerfisAdministrativos(), 100);
        }

        // 🔑 Totem: buscar o código salvo
        if (tabAtiva === 'totem') {
            setTimeout(() => this.carregarTotem(), 100);
        }

        // 📅 Ano letivo: carregar a configuração salva
        if (tabAtiva === 'ano-letivo') {
            setTimeout(() => this.carregarAnoLetivoConfig(), 100);
        }

        // 🎄 Temas comemorativos: carregar a configuração salva
        if (tabAtiva === 'temas-comemorativos') {
            setTimeout(() => this.carregarTemasComemorativos(), 100);
        }
        
        // 🔥 NOVO: Se for banco-dados, inicializar módulo
        if (tabAtiva === 'banco-dados') {
            setTimeout(() => {
                if (window.BancoDados && typeof window.BancoDados.init === 'function') {
                    window.BancoDados.init();
                }
            }, 150);
        }
        
        console.log(`✅ Conteúdo recriado com sucesso, aba ativa: ${tabAtiva}`);
        return true;
    },

    // ============ CRIAR SEÇÃO DE CONFIGURAÇÃO DINAMICAMENTE ============
    criarSecaoConfiguracao(tab) {
        console.log(`🔄 Criando seção para: ${tab}`);
        
        const configContent = document.getElementById('configContent');
        if (!configContent) return;
        
        let html = '';
        
        switch(tab) {
            case 'sistema':
                html = this.renderConfigSistema(this.configAtual || this.getConfiguracoesPadrao());
                break;
            case 'seguranca':
                html = this.renderConfigSeguranca(this.configAtual || this.getConfiguracoesPadrao());
                break;
            case 'provas':
                html = this.renderConfigProvas(this.configAtual || this.getConfiguracoesPadrao());
                break;
            case 'notificacoes':
                html = this.renderConfigNotificacoes(this.configAtual || this.getConfiguracoesPadrao());
                break;
            case 'email':
                html = this.renderConfigEmail(this.configAtual || this.getConfiguracoesPadrao());
                break;
            case 'logs':
                html = this.renderConfigLogs(this.configAtual || this.getConfiguracoesPadrao());
                break;
            case 'backups':
                html = this.renderConfigBackup(this.configAtual || this.getConfiguracoesPadrao());
                break;
            case 'desempenho':
                html = this.renderConfigDesempenho(this.configAtual || this.getConfiguracoesPadrao());
                break;
            case 'api':
                html = this.renderConfigAPI(this.configAtual || this.getConfiguracoesPadrao());
                break;
            default:
                return;
        }
        
        // Inserir o HTML no content
        configContent.innerHTML = html;
        
        // Reinicializar eventos
        this.inicializarEventosConfig();
    },

    // ============ ATUALIZAR CAMPOS DE EMAIL (VERSÃO COMPLETA COM AUTO PREENCHIMENTO) ============
    atualizarCamposEmail() {
        const servico = document.getElementById('config_email_servico')?.value;
        const hostField = document.getElementById('config_email_host');
        const portaField = document.getElementById('config_email_porta');
        const segurancaField = document.getElementById('config_email_seguranca');
        const usuarioField = document.getElementById('config_email_usuario');
        const senhaField = document.getElementById('config_email_senha');
        const remetenteField = document.getElementById('config_email_remetente');
        const nomeField = document.getElementById('config_email_nome');
        const senhaHint = document.getElementById('senhaHint');
        
        if (!hostField || !portaField) return;
        
        // Ativar/desativar campos (todos começam editáveis)
        hostField.readOnly = false;
        portaField.readOnly = false;
        segurancaField.disabled = false;
        usuarioField.readOnly = false;
        
        if (servico === 'resend') {
            // Preenche o servidor SMTP. A chave de API NUNCA fica no frontend.
            hostField.value = 'smtp.resend.com';
            portaField.value = '465';
            segurancaField.value = 'ssl';
            usuarioField.value = 'resend';
            if (!nomeField.value) nomeField.value = 'EducaPleno';
            
            // Campos readonly (não devem ser alterados)
            hostField.readOnly = true;
            portaField.readOnly = true;
            usuarioField.readOnly = true;
            
            if (senhaHint) {
                senhaHint.innerHTML = 'Digite a chave do Resend só se quiser trocá-la';
                senhaHint.style.color = '#6c757d';
            }
            
            console.log('✅ Configurações do Resend aplicadas');
        } 
        else if (servico === 'brevo') {
            hostField.value = 'smtp-relay.brevo.com';
            portaField.value = '587';
            segurancaField.value = 'tls';
            usuarioField.value = '';
            senhaField.value = ''; // Limpar senha
            hostField.readOnly = true;
            portaField.readOnly = true;
            if (senhaHint) {
                senhaHint.innerHTML = 'Use sua SMTP key do Brevo';
                senhaHint.style.color = '#6c757d';
            }
        }
        else if (servico === 'gmail') {
            hostField.value = 'smtp.gmail.com';
            portaField.value = '587';
            segurancaField.value = 'tls';
            usuarioField.value = '';
            senhaField.value = ''; // Limpar senha
            hostField.readOnly = true;
            portaField.readOnly = true;
            if (senhaHint) {
                senhaHint.innerHTML = 'Use senha de app (não a senha normal do Gmail)';
                senhaHint.style.color = '#dc3545';
            }
        }
        else if (servico === 'outlook') {
            hostField.value = 'smtp-mail.outlook.com';
            portaField.value = '587';
            segurancaField.value = 'tls';
            usuarioField.value = '';
            senhaField.value = ''; // Limpar senha
            hostField.readOnly = true;
            portaField.readOnly = true;
            if (senhaHint) {
                senhaHint.innerHTML = 'Use sua senha normal do Outlook';
                senhaHint.style.color = '#6c757d';
            }
        }
        else {
            // Custom - todos editáveis
            hostField.value = '';
            portaField.value = '587';
            segurancaField.value = 'tls';
            usuarioField.value = '';
            senhaField.value = ''; // Limpar senha
            if (senhaHint) {
                senhaHint.innerHTML = 'Configure manualmente';
                senhaHint.style.color = '#6c757d';
            }
        }
    },

    // ============ INICIALIZAR EVENTOS ============
    inicializarEventosConfig() {
        // Sincronizar campos de cor
        const corPrimaria = document.getElementById('config_cor_primaria');
        const corPrimariaText = document.getElementById('config_cor_primaria_text');
        if (corPrimaria && corPrimariaText) {
            corPrimaria.addEventListener('input', (e) => {
                corPrimariaText.value = e.target.value;
            });
            corPrimariaText.addEventListener('input', (e) => {
                if (/^#[0-9A-F]{6}$/i.test(e.target.value)) {
                    corPrimaria.value = e.target.value;
                }
            });
        }
        
        const corSecundaria = document.getElementById('config_cor_secundaria');
        const corSecundariaText = document.getElementById('config_cor_secundaria_text');
        if (corSecundaria && corSecundariaText) {
            corSecundaria.addEventListener('input', (e) => {
                corSecundariaText.value = e.target.value;
            });
            corSecundariaText.addEventListener('input', (e) => {
                if (/^#[0-9A-F]{6}$/i.test(e.target.value)) {
                    corSecundaria.value = e.target.value;
                }
            });
        }
        
        // Evento para modo escuro
        const modoEscuro = document.getElementById('config_modo_escuro');
        if (modoEscuro) {
            modoEscuro.addEventListener('change', (e) => {
                // Aplicar imediatamente (visual)
                if (e.target.checked) {
                    document.body.classList.add('dark-mode');
                    localStorage.setItem('adminModoEscuro', 'true');
                } else {
                    document.body.classList.remove('dark-mode');
                    localStorage.setItem('adminModoEscuro', 'false');
                }
                
                // Atualizar botão flutuante se existir
                const btn = document.getElementById('btnModoEscuroAdmin');
                if (btn) {
                    if (e.target.checked) {
                        btn.innerHTML = '<i class="fas fa-sun"></i>';
                        btn.style.background = '#f59e0b';
                    } else {
                        btn.innerHTML = '<i class="fas fa-moon"></i>';
                        btn.style.background = '#4b5563';
                    }
                }
            });
        }
        
        // Evento para tema
        const tema = document.getElementById('config_tema');
        if (tema) {
            tema.addEventListener('change', (e) => {
                this.mudarTema(e.target.value);
            });
        }
    },

    // ============ APLICAR MODO ESCURO ============
    aplicarModoEscuro(config) {
        // Verificar se estamos na página admin
        if (!window.location.pathname.includes('admin.html')) return;
        
        const modoEscuro = config?.aparencia?.modoEscuro || 
                        localStorage.getItem('adminModoEscuro') === 'true';
        
        if (modoEscuro) {
            document.body.classList.add('dark-mode');
        } else {
            document.body.classList.remove('dark-mode');
        }
        
        console.log('🌙 Modo escuro admin:', modoEscuro ? 'ativado' : 'desativado');
    },

    toggleModoEscuro() {
        // Verificar se estamos na página admin
        if (!window.location.pathname.includes('admin.html')) return;
        
        const ativo = document.body.classList.contains('dark-mode');
        
        if (ativo) {
            document.body.classList.remove('dark-mode');
            localStorage.setItem('adminModoEscuro', 'false');
        } else {
            document.body.classList.add('dark-mode');
            localStorage.setItem('adminModoEscuro', 'true');
        }
        
        // Atualizar o checkbox nas configurações se ele existir
        const checkbox = document.getElementById('config_modo_escuro');
        if (checkbox) {
            checkbox.checked = !ativo;
        }
        
        this.showToast(ativo ? '☀️ Modo claro ativado' : '🌙 Modo escuro ativado', 'info');
    },

    // ============ CRIAR BOTÃO FLUTUANTE DE MODO ESCURO ============
    criarBotaoModoEscuro() {
        // Verificar se estamos na página admin
        if (!window.location.pathname.includes('admin.html')) return;
        
        // Verificar se já existe
        if (document.getElementById('btnModoEscuroAdmin')) return;
        
        const btn = document.createElement('button');
        btn.id = 'btnModoEscuroAdmin';
        btn.innerHTML = '<i class="fas fa-moon"></i>';
        btn.setAttribute('title', 'Alternar modo escuro');
        btn.style.cssText = `
            position: fixed;
            bottom: 20px;
            right: 20px;
            width: 50px;
            height: 50px;
            border-radius: 50%;
            background: #4b5563;
            color: white;
            border: none;
            cursor: pointer;
            box-shadow: 0 4px 12px rgba(0,0,0,0.3);
            z-index: 9999;
            display: flex;
            align-items: center;
            justify-content: center;
            font-size: 1.2rem;
            transition: all 0.3s;
        `;
        
        // Atualizar ícone baseado no estado atual
        if (document.body.classList.contains('dark-mode')) {
            btn.innerHTML = '<i class="fas fa-sun"></i>';
            btn.style.background = '#f59e0b';
        }
        
        btn.onclick = () => {
            this.toggleModoEscuro();
            
            // Atualizar ícone e cor
            if (document.body.classList.contains('dark-mode')) {
                btn.innerHTML = '<i class="fas fa-sun"></i>';
                btn.style.background = '#f59e0b';
            } else {
                btn.innerHTML = '<i class="fas fa-moon"></i>';
                btn.style.background = '#4b5563';
            }
        };
        
        document.body.appendChild(btn);
    },

    // ============ MUDAR TEMA ============
    mudarTema(tema) {
        // Remove todas as classes de tema
        document.body.classList.remove('tema-escuro', 'tema-claro', 'tema-contraste');
        
        switch(tema) {
            case 'escuro':
                document.body.classList.add('tema-escuro');
                document.getElementById('config_modo_escuro').checked = true;
                break;
            case 'claro':
                document.body.classList.remove('dark-mode');
                document.getElementById('config_modo_escuro').checked = false;
                break;
            case 'contraste':
                document.body.classList.add('tema-contraste');
                break;
        }
    },

    // ============ SALVAR CONFIGURAÇÕES ============
    // Mostra o ícone girando enquanto a requisição está em andamento
    async salvarConfiguracoes() {
        if (this._salvandoConfig) return; // evita clique duplo
        this._salvandoConfig = true;
        const botoes = [...document.querySelectorAll('[onclick="admin.salvarConfiguracoes()"]')];
        const originais = botoes.map(b => b.innerHTML);
        botoes.forEach(b => {
            b.disabled = true;
            b.setAttribute('aria-busy', 'true');
            b.innerHTML = '<i class="fas fa-spinner fa-spin"></i> <span>Salvando...</span>';
        });
        try {
            await this._enviarConfiguracoes();
        } finally {
            botoes.forEach((b, i) => {
                b.innerHTML = originais[i];
                b.disabled = false;
                b.removeAttribute('aria-busy');
            });
            this._salvandoConfig = false;
        }
    },

    async _enviarConfiguracoes() {
        try {
            if (!this.configCarregada) {
                this.mostrarStatus('❌ As configurações não foram carregadas. Atualize a página antes de salvar.', 'error');
                return;
            }
            this.mostrarStatus('💾 Salvando configurações...', 'info');
            
            // Coletar todos os valores dos campos
            const configuracoes = {
                aparencia: {
                    corPrimaria: document.getElementById('config_cor_primaria')?.value,
                    corSecundaria: document.getElementById('config_cor_secundaria')?.value,
                    modoEscuro: document.getElementById('config_modo_escuro')?.checked || false,
                    tema: document.getElementById('config_tema')?.value || 'padrao',
                    animacoes: document.getElementById('config_animacoes')?.checked !== false,
                    arredondamento: document.getElementById('config_arredondamento')?.checked !== false,
                    logoUrl: document.getElementById('config_logo_url')?.value || '',
                    faviconUrl: document.getElementById('config_favicon_url')?.value || ''
                },
                sistema: {
                    nome: document.getElementById('config_nome_sistema')?.value,
                    versao: document.getElementById('config_versao')?.value?.trim() || '1.0.0',
                    ambiente: document.getElementById('config_ambiente')?.value,
                    urlBase: document.getElementById('config_url_base')?.value,
                    modoManutencao: document.getElementById('config_manutencao')?.checked || false,
                    modoDebug: document.getElementById('config_debug')?.checked || false,
                    timeoutSessao: parseInt(document.getElementById('config_timeout_sessao')?.value) || 60,
                    manutencaoMensagem: document.getElementById('config_mensagem_manutencao')?.value,
                    manutencaoInicio: document.getElementById('config_inicio_manutencao')?.value
                        ? new Date(document.getElementById('config_inicio_manutencao').value).toISOString()
                        : '',
                    manutencaoFim: document.getElementById('config_fim_manutencao')?.value
                        ? new Date(document.getElementById('config_fim_manutencao').value).toISOString()
                        : '',
                    manutencaoPrevisao: document.getElementById('config_previsao_manutencao')?.value
                        ? new Date(document.getElementById('config_previsao_manutencao').value).toISOString()
                        : ''
                },
                seguranca: {
                    jwtExpiracao: parseInt(document.getElementById('config_jwt_expira')?.value) + 'h' || '24h',
                    tentativasLogin: parseInt(document.getElementById('config_tentativas_login')?.value) || 5,
                    bloqueioTempo: parseInt(document.getElementById('config_bloqueio_tempo')?.value) || 15,
                    doisFatores: document.getElementById('config_2fa')?.checked || false,
                    // ===== NOVO CAMPO PARA FACE ID NAS PROVAS =====
                    exigirFaceIdProvas: document.getElementById('config_exigir_faceid_provas')?.checked || false,
                    permitirMultiplosLogins: document.getElementById('config_permitir_multiplos_logins')?.checked !== false,
                    senha: {
                        forcarTrocaInicial: document.getElementById('config_senha_forcar_troca')?.checked !== false,
                        tamanhoMinimo: parseInt(document.getElementById('config_senha_tamanho')?.value) || 6,
                        expiracaoDias: parseInt(document.getElementById('config_senha_expiracao')?.value) || 90,
                        exigirMaiuscula: document.getElementById('config_senha_maiuscula')?.checked || false,
                        exigirNumero: document.getElementById('config_senha_numero')?.checked || false,
                        exigirEspecial: document.getElementById('config_senha_especial')?.checked || false
                    }
                },
                provas: {
                    tempoMaximo: parseInt(document.getElementById('config_tempo_maximo')?.value) || 240,
                    tempoMinimo: parseInt(document.getElementById('config_tempo_minimo')?.value) || 10,
                    tempoAdicionalAcessibilidade: document.getElementById('config_tempo_adicional')?.checked !== false,
                    tempoAdicionalPercent: parseInt(document.getElementById('config_tempo_adicional_percent')?.value) || 50,
                    questoesMinimas: parseInt(document.getElementById('config_questoes_min')?.value) || 5,
                    questoesMaximas: parseInt(document.getElementById('config_questoes_max')?.value) || 50,
                    correcaoAutomatica: document.getElementById('config_correcao_automatica')?.checked !== false,
                    liberacaoAutomatica: document.getElementById('config_liberacao_automatica')?.checked || false,
                    permitirRevisao: document.getElementById('config_permitir_revisao')?.checked !== false,
                    mostrarGabarito: document.getElementById('config_mostrar_gabarito')?.checked || false,
                    permitirCancelamento: document.getElementById('config_permitir_cancelamento')?.checked !== false,
                    notificarProfessorCancelamento: document.getElementById('config_notificar_professor_cancelamento')?.checked !== false,
                    // 🔥 NOVO CAMPO ADICIONADO
                    habilitarEnvioProva: document.getElementById('config_habilitar_envio_prova')?.checked !== false
                },
                notificacoes: {
                    email: document.getElementById('config_notificacao_email')?.checked !== false,
                    sistema: document.getElementById('config_notificacao_sistema')?.checked !== false,
                    push: document.getElementById('config_notificacao_push')?.checked || false,
                    whatsapp: document.getElementById('config_notificacao_whatsapp')?.checked || false,
                    lembreteProva: parseInt(document.getElementById('config_lembrete_prova')?.value) || 24,
                    lembreteCorrecao: document.getElementById('config_lembrete_correcao')?.checked !== false,
                    notificarResultado: document.getElementById('config_notificar_resultado')?.checked !== false,
                    notificarCancelamento: document.getElementById('config_notificar_cancelamento')?.checked !== false
                },
                email: (() => {
                    const senhaInput = document.getElementById('config_email_senha');
                    let senhaValor = senhaInput?.value;
                    
                    // 🔥 CORREÇÃO: nunca enviar máscara, vazio ou undefined como senha
                    // - null sinaliza ao backend para NÃO alterar a senha
                    if (!senhaValor || senhaValor.trim() === '' || senhaValor === '********') {
                        senhaValor = null;
                    }
                    
                    return {
                        servico: document.getElementById('config_email_servico')?.value || 'resend',
                        host: document.getElementById('config_email_host')?.value || '',
                        porta: parseInt(document.getElementById('config_email_porta')?.value) || 587,
                        seguranca: document.getElementById('config_email_seguranca')?.value || 'tls',
                        usuario: document.getElementById('config_email_usuario')?.value || '',
                        senha: senhaValor,  // null = não altera
                        remetente: document.getElementById('config_email_remetente')?.value || '',
                        nomeRemetente: document.getElementById('config_email_nome')?.value || '',
                        notificacoes: document.getElementById('config_email_notificacoes')?.checked !== false,
                        lembretes: document.getElementById('config_email_lembretes')?.checked !== false,
                        resultados: document.getElementById('config_email_resultados')?.checked !== false
                    };
                })(),
                logs: {
                    nivel: document.getElementById('config_log_level')?.value,
                    retencaoDias: parseInt(document.getElementById('config_log_retention')?.value) || 30,
                    console: document.getElementById('config_log_console')?.checked !== false,
                    arquivo: document.getElementById('config_log_arquivo')?.checked !== false,
                    auditoria: document.getElementById('config_log_auditoria')?.checked !== false,
                    nivelAuditoria: document.getElementById('config_log_auditoria_nivel')?.value || 'medio'
                },
                // se a aba não foi aberta, mantém o que já está gravado
                backups: document.getElementById('config_backup_auto') ? {
                    automatico: document.getElementById('config_backup_auto')?.checked !== false,
                    frequencia: document.getElementById('config_backup_frequencia')?.value,
                    horario: document.getElementById('config_backup_horario')?.value,
                    manterPor: parseInt(document.getElementById('config_backup_retention')?.value) || 30,
                    destino: document.getElementById('config_backup_local')?.value,
                    maxBackups: parseInt(document.getElementById('config_backup_max')?.value) || 50,
                    incluirArquivos: false,
                    compactar: true
                } : (this.configAtual?.backups || this.getConfiguracoesPadrao().backups),
                desempenho: {
                    cacheTempo: parseInt(document.getElementById('config_cache_tempo')?.value) || 300,
                    paginacaoPadrao: parseInt(document.getElementById('config_paginacao_padrao')?.value) || 20,
                    maxResultados: parseInt(document.getElementById('config_max_resultados')?.value) || 1000,
                    compressaoRespostas: document.getElementById('config_compressao')?.checked !== false,
                    timeoutRequisicao: parseInt(document.getElementById('config_timeout_requisicao')?.value) || 30,
                    limiteArquivo: parseInt(document.getElementById('config_limite_arquivo')?.value) || 10
                },
                api: {
                    rateLimit: parseInt(document.getElementById('config_rate_limit')?.value) || 100,
                    versao: document.getElementById('config_api_versao')?.value || 'v1',
                    documentacao: document.getElementById('config_api_documentacao')?.checked !== false,
                    chaveObrigatoria: document.getElementById('config_api_chave_obrigatoria')?.checked || false,
                    cors: document.getElementById('config_api_cors')?.checked !== false,
                    dominiosPermitidos: document.getElementById('config_api_dominios')?.value?.split('\n').map(d => d.trim()).filter(d => d) || ['localhost']
                }
            };

            // Enviar para o backend
            const token = localStorage.getItem('auth_token');
            const response = await fetch('/api/admin/configuracoes', {
                method: 'PUT',
                headers: {
                    'Authorization': `Bearer ${token}`,
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({ configuracoes })
            });

            const data = await response.json();

            if (data.success) {
                this.mostrarStatus('✅ Configurações salvas com sucesso!', 'success');
                
                // 👇 APLICAR MODO ESCURO SE ATIVADO
                this.aplicarModoEscuro(configuracoes);
                
                setTimeout(() => {
                    document.getElementById('configStatus').style.display = 'none';
                }, 3000);
            } else {
                throw new Error(data.error || 'Erro ao salvar configurações');
            }

        } catch (error) {
            console.error('❌ Erro ao salvar configurações:', error);
            this.mostrarStatus('❌ Erro: ' + error.message, 'error');
        }
    },

    // ============ RESETAR CONFIGURAÇÕES ============
    async resetarConfiguracoes() {
        const confirmar = await this.confirmar(
            '🔄 Resetar Configurações',
            `Tem certeza que deseja restaurar todas as configurações para os valores padrão?<br><br>
            <span style="color: #dc3545;">Esta ação não pode ser desfeita!</span>`
        );

        if (!confirmar) return;

        try {
            this.mostrarStatus('🔄 Restaurando configurações padrão...', 'info');
            
            const token = localStorage.getItem('auth_token');
            const response = await fetch('/api/admin/configuracoes/reset', {
                method: 'POST',
                headers: { 'Authorization': `Bearer ${token}` }
            });

            const data = await response.json();

            if (data.success) {
                this.mostrarStatus('✅ Configurações restauradas!', 'success');
                
                // Recarregar a página de configurações
                setTimeout(() => {
                    this.loadConfiguracoes();
                }, 1000);
            } else {
                throw new Error(data.error || 'Erro ao resetar configurações');
            }

        } catch (error) {
            console.error('❌ Erro ao resetar configurações:', error);
            this.mostrarStatus('❌ Erro: ' + error.message, 'error');
        }
    },

    // ============ TESTAR CONFIGURAÇÃO DE EMAIL (VERSÃO CORRIGIDA - USA ROTA QUE FUNCIONA) ============
    async testarConfigEmail() {
        try {
            const destinatario = document.getElementById('config_email_teste')?.value;
            
            if (!destinatario) {
                this.showToast('❌ Digite um email para teste', 'error');
                return;
            }
            
            this.showToast(`📧 Testando envio para ${destinatario}...`, 'info');
            
            // 🔥 USAR A MESMA ROTA QUE FUNCIONOU NO TESTE!
            const response = await fetch('/api/auth/reset-password/request', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json'
                    // Não precisa de token - rota pública
                },
                body: JSON.stringify({
                    identifier: destinatario
                })
            });

            const data = await response.json();

            if (data.success) {
                this.showToast(`✅ Email de teste enviado para ${destinatario}!`, 'success');
                
                // Mostrar modal com o código gerado
                this.mostrarConfirmacaoEmail(destinatario, data.devCode);
            } else {
                throw new Error(data.error || 'Erro ao enviar email de teste');
            }

        } catch (error) {
            console.error('❌ Erro no teste de email:', error);
            this.showToast('❌ ' + error.message, 'error');
        }
    },

    // ============ MODAL DE CONFIRMAÇÃO (VERSÃO ATUALIZADA) ============
    mostrarConfirmacaoEmail(destinatario, codigoDev = null) {
        const modalBody = document.getElementById('modalBody');
        const modalTitle = document.getElementById('modalTitle');
        const modalSaveBtn = document.getElementById('modalSaveBtn');
        
        let codigoHtml = '';
        if (codigoDev) {
            codigoHtml = `
                <div style="margin: 20px 0; background: #fef3c7; border: 2px solid #f59e0b; border-radius: 12px; padding: 20px;">
                    <p style="margin: 0 0 10px; color: #92400e; font-weight: 600; font-size: 14px;">
                        <i class="fas fa-flask"></i> MODO DESENVOLVIMENTO
                    </p>
                    <p style="margin: 0; font-size: 32px; font-family: monospace; font-weight: bold; color: #d97706; letter-spacing: 5px;">
                        ${codigoDev}
                    </p>
                    <p style="margin: 10px 0 0; color: #92400e; font-size: 12px;">
                        Use este código na página de recuperação de senha
                    </p>
                </div>
            `;
        }
        
        modalBody.innerHTML = `
            <div style="padding: 30px; text-align: center;">
                <div style="
                    width: 80px;
                    height: 80px;
                    background: #10b981;
                    border-radius: 50%;
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    margin: 0 auto 20px;
                    animation: pulse 2s infinite;
                ">
                    <i class="fas fa-check" style="font-size: 40px; color: white;"></i>
                </div>
                
                <h3 style="margin: 0 0 10px; color: #1f2937;">✅ Email Enviado!</h3>
                
                <p style="color: #6b7280; margin-bottom: 15px;">
                    O email foi enviado para:<br>
                    <strong>${destinatario}</strong>
                </p>
                
                ${codigoHtml}
                
                <div style="background: #f3f4f6; border-radius: 8px; padding: 15px; margin-top: 15px; text-align: left;">
                    <p style="margin: 0 0 8px; font-weight: 600;">📋 Próximos passos:</p>
                    <ul style="margin: 0; padding-left: 20px; color: #4b5563;">
                        <li>Verifique sua caixa de entrada</li>
                        <li>Verifique a pasta de SPAM</li>
                        <li>O email pode levar alguns minutos</li>
                    </ul>
                </div>
                
                <div style="margin-top: 20px; padding: 10px; background: #e6f7ff; border-radius: 8px; color: #0050b3; font-size: 13px;">
                    <i class="fas fa-info-circle"></i> 
                    Se não receber o email em 5 minutos, tente novamente.
                </div>
                
                <style>
                    @keyframes pulse {
                        0% { transform: scale(1); }
                        50% { transform: scale(1.1); }
                        100% { transform: scale(1); }
                    }
                </style>
            </div>
        `;
        
        modalTitle.innerHTML = '<i class="fas fa-envelope"></i> Teste de Email';
        modalSaveBtn.style.display = 'none';
        
        // Garantir que o botão de fechar funciona
        const closeBtn = document.querySelector('#modal .modal-close');
        if (closeBtn) {
            const newCloseBtn = closeBtn.cloneNode(true);
            closeBtn.parentNode.replaceChild(newCloseBtn, closeBtn);
            newCloseBtn.onclick = () => this.closeModal();
        }
        
        this.openModal();
        
        // Fechar automaticamente após 8 segundos
        setTimeout(() => {
            this.closeModal();
        }, 8000);
    },

    // ============ TESTAR CONFIGURAÇÃO DE EMAIL COM DESTINATÁRIO (VERSÃO CORRIGIDA) ============
    async testarConfigEmailComDestinatario() {
        try {
            const destinatario = document.getElementById('config_email_teste')?.value;
            
            if (!destinatario) {
                this.showToast('❌ Digite um email para teste', 'error');
                return;
            }
            
            this.showToast(`📧 Enviando email de teste para ${destinatario}...`, 'info');
            
            const token = localStorage.getItem('auth_token');
            
            // Criar mensagem personalizada
            const nomeUsuario = destinatario.split('@')[0] || 'Administrador';
            const dataAtual = new Date().toLocaleString('pt-BR');
            
            const mensagemHtml = `
                <!DOCTYPE html>
                <html>
                <head>
                    <meta charset="UTF-8">
                    <style>
                        body { font-family: Arial, sans-serif; line-height: 1.6; color: #333; }
                        .container { max-width: 600px; margin: 0 auto; padding: 20px; }
                        .header { background: linear-gradient(135deg, #667eea, #764ba2); color: white; padding: 30px; text-align: center; border-radius: 10px 10px 0 0; }
                        .content { background: #f9f9f9; padding: 30px; border-radius: 0 0 10px 10px; }
                        .footer { text-align: center; padding: 20px; color: #666; font-size: 12px; }
                    </style>
                </head>
                <body>
                    <div class="container">
                        <div class="header">
                            <h1>📧 Teste de Email</h1>
                            <p>EducaPleno</p>
                        </div>
                        <div class="content">
                            <h2>Olá, ${nomeUsuario}!</h2>
                            <p>Este é um <strong>email de teste</strong> enviado diretamente do painel administrativo.</p>
                            <div style="background: #e3f2fd; border-left: 4px solid #2196f3; padding: 15px; margin: 20px 0;">
                                <p><strong>📋 Informações do teste:</strong></p>
                                <p>• Data: ${dataAtual}</p>
                                <p>• Destinatário: ${destinatario}</p>
                                <p>• Serviço: Resend</p>
                            </div>
                            <p>✅ Se você recebeu este email, as configurações estão funcionando perfeitamente!</p>
                        </div>
                        <div class="footer">
                            <p>EducaPleno</p>
                        </div>
                    </div>
                </body>
                </html>
            `;

            const response = await fetch('/api/admin/testar-email-enviar', {
                method: 'POST',
                headers: {
                    'Authorization': `Bearer ${token}`,
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({
                    destinatario: destinatario,
                    assunto: '📧 Teste do EducaPleno',
                    mensagem: mensagemHtml
                })
            });

            const data = await response.json();

            if (data.success) {
                this.showToast(`✅ Email de teste enviado para ${destinatario}!`, 'success');
                this.mostrarConfirmacaoEmailTeste(destinatario);
            } else {
                throw new Error(data.error || 'Erro ao enviar email');
            }

        } catch (error) {
            console.error('❌ Erro no teste de email:', error);
            this.showToast('❌ ' + error.message, 'error');
        }
    },

    // ============ ENVIAR EMAIL DE BOAS-VINDAS (SEM CÓDIGO) ============
    async enviarEmailBoasVindas(destinatario, nome) {
        try {
            const token = localStorage.getItem('auth_token');
            
            const mensagemHtml = `
                <!DOCTYPE html>
                <html>
                <head>
                    <style>
                        body { font-family: Arial, sans-serif; }
                        .welcome-box { background: linear-gradient(135deg, #667eea, #764ba2); color: white; padding: 30px; text-align: center; }
                        .content { padding: 30px; }
                    </style>
                </head>
                <body>
                    <div class="welcome-box">
                        <h1>Bem-vindo ao EducaPleno! 🎉</h1>
                    </div>
                    <div class="content">
                        <h2>Olá, ${nome}!</h2>
                        <p>Seu cadastro foi realizado com sucesso no EducaPleno.</p>
                        <p>Agora você pode acessar o sistema e começar a usar todas as funcionalidades.</p>
                        <p><strong>Link de acesso:</strong> <a href="${window.location.origin}">${window.location.origin}</a></p>
                        <p>Em caso de dúvidas, entre em contato com a administração.</p>
                        <hr>
                        <p style="color: #666;">Este é um email automático, por favor não responda.</p>
                    </div>
                </body>
                </html>
            `;

            const response = await fetch('/api/admin/enviar-email', {
                method: 'POST',
                headers: {
                    'Authorization': `Bearer ${token}`,
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({
                    destinatario: destinatario,
                    assunto: '🎉 Bem-vindo ao EducaPleno',
                    mensagem: mensagemHtml
                })
            });

            const data = await response.json();
            return data;

        } catch (error) {
            console.error('Erro:', error);
            throw error;
        }
    },

    // ============ MOSTRAR CONFIRMAÇÃO DE EMAIL DE TESTE ============
    mostrarConfirmacaoEmailTeste(destinatario) {
        const modalBody = document.getElementById('modalBody');
        const modalTitle = document.getElementById('modalTitle');
        const modalSaveBtn = document.getElementById('modalSaveBtn');
        
        modalBody.innerHTML = `
            <div style="padding: 30px; text-align: center;">
                <div style="
                    width: 80px;
                    height: 80px;
                    background: #10b981;
                    border-radius: 50%;
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    margin: 0 auto 20px;
                ">
                    <i class="fas fa-check" style="font-size: 40px; color: white;"></i>
                </div>
                
                <h3 style="margin: 0 0 10px; color: #1f2937;">✅ Email Enviado!</h3>
                
                <p style="color: #6b7280; margin-bottom: 20px;">
                    O email de teste foi enviado para:<br>
                    <strong>${destinatario}</strong>
                </p>
                
                <div style="background: #f3f4f6; border-radius: 8px; padding: 15px; text-align: left;">
                    <p style="margin: 0 0 8px; font-weight: 600;">📋 O que foi testado:</p>
                    <ul style="margin: 0; padding-left: 20px; color: #4b5563;">
                        <li>✅ Configurações SMTP</li>
                        <li>✅ Autenticação no Resend</li>
                        <li>✅ Entrega de email</li>
                    </ul>
                    <p style="margin: 10px 0 0; color: #666; font-size: 13px;">
                        Verifique sua caixa de entrada e spam.
                    </p>
                </div>
            </div>
        `;
        
        modalTitle.innerHTML = '<i class="fas fa-envelope"></i> Teste de Email';
        modalSaveBtn.style.display = 'none';
        this.openModal();
        
        setTimeout(() => this.closeModal(), 5000);
    },

    // ============ FAZER BACKUP AGORA ============
    async fazerBackupAgora() {
        try {
            this.mostrarStatus('🔄 Iniciando backup manual...', 'info');
            
            const token = localStorage.getItem('auth_token');
            const response = await fetch('/api/admin/backups/criar', {
                method: 'POST',
                headers: { 'Authorization': `Bearer ${token}` }
            });

            const data = await response.json();

            if (data.success) {
                this.mostrarStatus('✅ Backup criado com sucesso!', 'success');
                
                // Atualizar informações do último backup
                const infoBox = document.querySelector('#config-backup .info-box');
                if (infoBox) {
                    infoBox.innerHTML = `
                        <i class="fas fa-info-circle"></i>
                        <span>Último backup: ${new Date().toLocaleString('pt-BR')}</span>
                    `;
                }
            } else {
                throw new Error(data.error || 'Erro ao criar backup');
            }

            setTimeout(() => {
                document.getElementById('configStatus').style.display = 'none';
            }, 3000);

        } catch (error) {
            console.error('❌ Erro ao fazer backup:', error);
            this.mostrarStatus('❌ Erro: ' + error.message, 'error');
        }
    },

    // ============ MOSTRAR STATUS ============
    mostrarStatus(mensagem, tipo = 'info') {
        const statusEl = document.getElementById('configStatus');
        if (!statusEl) return;
        
        const icones = {
            success: 'fa-check-circle',
            error: 'fa-exclamation-circle',
            info: 'fa-info-circle',
            warning: 'fa-exclamation-triangle'
        };
        
        statusEl.innerHTML = `
            <i class="fas ${icones[tipo] || 'fa-info-circle'}"></i>
            <span>${mensagem}</span>
        `;
        
        statusEl.className = `status-message ${tipo}`;
        statusEl.style.display = 'flex';
    },

    // ============ CARREGAR CONFIGURAÇÕES (ADICIONE ESTA PARTE) ============
    async carregarConfiguracoes() {
        try {
            const token = localStorage.getItem('auth_token');
            const response = await fetch('/api/admin/configuracoes', {
                headers: { 'Authorization': `Bearer ${token}` }
            });
            
            const data = await response.json();
            
            if (data.success) {
                const config = data.configuracoes;
                
                // Se for Resend e a senha não estiver preenchida, preencher automaticamente
                if (config.email?.servico === 'resend' && !config.email?.senha) {
                    config.email.senha = ''; // a chave fica só no servidor
                }
                
                this.configAtual = config;
                this.aplicarConfiguracoesNosCampos(config);
                
                // Se for Resend, já aplicar auto preenchimento
                if (config.email?.servico === 'resend') {
                    setTimeout(() => this.atualizarCamposEmail(), 100);
                }
            }
        } catch (error) {
            console.error('❌ Erro ao carregar configurações:', error);
        }
    },

        // ============ CARREGAR CONFIGURAÇÃO ESPECÍFICA DO BANCO ============
    async carregarConfiguracaoEspecifica(chave) {
        try {
            const token = localStorage.getItem('auth_token');
            
            if (!token) {
                console.warn('⚠️ Token não encontrado');
                return null;
            }
            
            const response = await fetch(`/api/admin/configuracoes/${encodeURIComponent(chave)}`, {
                headers: { 'Authorization': `Bearer ${token}` }
            });
            
            const data = await response.json();
            
            if (data.success && data.configuracao) {
                return data.configuracao.valor;
            }
            
            return null;
        } catch (error) {
            console.error(`❌ Erro ao carregar configuração ${chave}:`, error);
            return null;
        }
    }
};

    // ========== ANEXAR AO ADMIN ==========
    (function anexarAoAdmin() {
        function tentarAnexar() {
            if (typeof window.admin !== 'undefined' && window.admin !== null) {
                Object.assign(window.admin, ConfiguracoesAdminModule);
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