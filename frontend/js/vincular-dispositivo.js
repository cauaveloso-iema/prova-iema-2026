// ============================================================
// VINCULAR DISPOSITIVO - JavaScript (Opção A + B)
// ============================================================
// Estratégia:
// 1. Tenta pegar playerId da URL (Opção A)
// 2. Se não tiver, tenta detectar via OneSignal (Opção B)
// 3. Se não tiver, tenta detectar via localStorage (Opção B)
// 4. Se não tiver, tenta ler via CustomWebView (Kodular)
// ============================================================

(function() {
    'use strict';
    
    // ============ CONFIGURAÇÃO ============
    const IS_LOCALHOST = window.location.hostname === 'localhost' || 
                        window.location.hostname === '127.0.0.1';
    const API_BASE = IS_LOCALHOST ? 'http://localhost:3000' : '';
    
    // ============ ESTADO ============
    let playerId = null;
    let estaVinculando = false;
    let tentativasDeteccao = 0;
    const MAX_TENTATIVAS = 15;
    let tokenExibido = null;   // token da conta mostrada na tela
    let preparando = false;
    let vinculado = false;
    
    // ============ ELEMENTOS ============
    const elementos = {
        icon: document.getElementById('icon'),
        titulo: document.getElementById('titulo'),
        subTitulo: document.getElementById('subTitulo'),
        playerIdBox: document.getElementById('playerIdBox'),
        status: document.getElementById('status'),
        btnVincular: document.getElementById('btnVincular'),
        btnCancelar: document.querySelector('.btn-secondary')
    };
    
    // ============ INICIALIZAÇÃO ============
    document.addEventListener('DOMContentLoaded', function() {
        console.log('🚀 Página de vínculo carregada');
        inicializar();
    });
    
    async function inicializar() {
        console.log('%c🎯 INICIALIZANDO VÍNCULO', 'background: #10b981; color: white; padding: 4px 8px;');
        
        // 1. OPÇÃO A: Tentar pegar playerId da URL
        const urlParams = new URLSearchParams(window.location.search);
        // Sem playerId na URL, recupera o que foi guardado antes de ir para o login
        playerId = urlParams.get('playerId') || sessionStorage.getItem('vincular_playerId');
        
        if (playerId) {
            console.log('✅ PlayerId da URL ou salvo antes do login:', playerId.substring(0, 30) + '...');
            elementos.playerIdBox.textContent = playerId.substring(0, 30) + '...';
            await prepararConfirmacao();
            return;
        }
        
        // 2. OPÇÃO B: Detectar automaticamente
        console.log('⚠️ PlayerId não veio na URL, iniciando detecção automática (Opção B)...');
        await detectarPlayerId();
    }
    
    // ============================================================
    // OPÇÃO B: DETECÇÃO AUTOMÁTICA DO PLAYER ID
    // ============================================================
    async function detectarPlayerId() {
        elementos.playerIdBox.textContent = '⏳ Detectando seu dispositivo...';
        elementos.status.className = 'status loading';
        elementos.status.innerHTML = '🔍 Detectando dispositivo automaticamente...';
        
        // Tentar detectar imediatamente
        const detectado = await tentarDetectar();
        
        if (detectado) {
            return;
        }
        
        // Se não conseguiu, tentar várias vezes
        console.log('🔄 Iniciando tentativas de detecção...');
        
        const intervalo = setInterval(async () => {
            tentativasDeteccao++;
            
            elementos.status.innerHTML = `🔍 Detectando dispositivo... (tentativa ${tentativasDeteccao}/${MAX_TENTATIVAS})`;
            console.log(`🔄 Tentativa ${tentativasDeteccao}/${MAX_TENTATIVAS}...`);
            
            const detectado = await tentarDetectar();
            
            if (detectado) {
                clearInterval(intervalo);
                return;
            }
            
            if (tentativasDeteccao >= MAX_TENTATIVAS) {
                clearInterval(intervalo);
                mostrarErroDeteccao();
            }
        }, 1000);
    }
    
    // Tentar detectar de várias fontes
    // Tentar detectar de várias fontes (VERSÃO SEGURA - NÃO TRAVA O APP)
    async function tentarDetectar() {
        console.log('🔍 [Tentativa ' + tentativasDeteccao + '] Detectando playerId...');
        
        // ============================================================
        // TENTATIVA 1: OneSignal SDK (Web) — COM VERIFICAÇÕES DE SEGURANÇA
        // ============================================================
        try {
            // 🔥 VERIFICAR SE O ONESIGNAL EXISTE E ESTÁ PRONTO
            if (typeof window.OneSignal !== 'undefined' && 
                window.OneSignal !== null &&
                typeof window.OneSignal.User !== 'undefined' &&
                window.OneSignal.User !== null &&
                typeof window.OneSignal.User.PushSubscription !== 'undefined' &&
                window.OneSignal.User.PushSubscription !== null &&
                typeof window.OneSignal.User.PushSubscription.getId === 'function') {
                
                console.log('   ✓ OneSignal SDK detectado, tentando pegar ID...');
                
                // 🔥 TIMEOUT DE 2 SEGUNDOS PARA NÃO TRAVAR
                const osPlayerId = await Promise.race([
                    window.OneSignal.User.PushSubscription.getId(),
                    new Promise((_, reject) => 
                        setTimeout(() => reject(new Error('Timeout')), 2000)
                    )
                ]);
                
                if (osPlayerId && typeof osPlayerId === 'string' && osPlayerId.length > 0) {
                    playerId = osPlayerId;
                    console.log('   ✅ [Opção B] PlayerId via OneSignal SDK:', playerId.substring(0, 30) + '...');
                    atualizarUIComPlayerId();
                    return true;
                } else {
                    console.log('   ⚠️ OneSignal retornou ID vazio');
                }
            } else {
                console.log('   ℹ️ OneSignal SDK não disponível (normal no WebView)');
            }
        } catch (e) {
            // 🔥 SILENCIAR ERRO - NÃO DEIXA O APP TRAVAR
            console.log('   ℹ️ Não foi possível usar OneSignal SDK:', e.message);
        }
        
        // ============================================================
        // TENTATIVA 2: localStorage (funciona no WebView do Kodular)
        // ============================================================
        try {
            const playerIdLocalStorage = localStorage.getItem('onesignal_player_id');
            
            if (playerIdLocalStorage && 
                typeof playerIdLocalStorage === 'string' && 
                playerIdLocalStorage.length > 0 &&
                playerIdLocalStorage !== 'null' &&
                playerIdLocalStorage !== 'undefined') {
                
                playerId = playerIdLocalStorage;
                console.log('   ✅ [Opção B] PlayerId via localStorage:', playerId.substring(0, 30) + '...');
                atualizarUIComPlayerId();
                return true;
            }
        } catch (e) {
            console.log('   ℹ️ localStorage não acessível:', e.message);
        }
        
        // ============================================================
        // TENTATIVA 3: sessionStorage
        // ============================================================
        try {
            const playerIdSessionStorage = sessionStorage.getItem('onesignal_player_id');
            
            if (playerIdSessionStorage && 
                typeof playerIdSessionStorage === 'string' && 
                playerIdSessionStorage.length > 0) {
                
                playerId = playerIdSessionStorage;
                console.log('   ✅ [Opção B] PlayerId via sessionStorage:', playerId.substring(0, 30) + '...');
                atualizarUIComPlayerId();
                return true;
            }
        } catch (e) {
            console.log('   ℹ️ sessionStorage não acessível:', e.message);
        }
        
        // ============================================================
        // TENTATIVA 4: window.playerId (injetado pelo Kodular via JS)
        // ============================================================
        try {
            if (typeof window.playerId !== 'undefined' && 
                window.playerId !== null && 
                typeof window.playerId === 'string' &&
                window.playerId.length > 0) {
                
                playerId = window.playerId;
                console.log('   ✅ [Opção B] PlayerId via window.playerId:', playerId.substring(0, 30) + '...');
                atualizarUIComPlayerId();
                return true;
            }
        } catch (e) {
            // Silenciar
        }
        
        // ============================================================
        // TENTATIVA 5: window.AppInventor (Kodular WebView)
        // ============================================================
        try {
            if (typeof window.AppInventor !== 'undefined' && 
                window.AppInventor !== null &&
                typeof window.AppInventor.getWebViewString === 'function') {
                
                const playerIdAppInventor = window.AppInventor.getWebViewString();
                
                if (playerIdAppInventor && 
                    typeof playerIdAppInventor === 'string' && 
                    playerIdAppInventor.length > 0 &&
                    playerIdAppInventor !== 'null' &&
                    playerIdAppInventor !== 'undefined') {
                    
                    playerId = playerIdAppInventor;
                    console.log('   ✅ [Opção B] PlayerId via AppInventor:', playerId.substring(0, 30) + '...');
                    atualizarUIComPlayerId();
                    return true;
                }
            }
        } catch (e) {
            // Silenciar
        }
        
        // Nada funcionou
        console.log('   ⏳ Nenhum playerId detectado ainda...');
        return false;
    }
    
    function atualizarUIComPlayerId() {
        elementos.playerIdBox.textContent = playerId.substring(0, 30) + '...';
        elementos.status.className = 'status';
        elementos.status.innerHTML = '';
        
        console.log('✅ PlayerId definido:', playerId);
        console.log('👤 Verificando se o usuário está logado...');
        
        prepararConfirmacao();
    }
    
    function mostrarErroDeteccao() {
        elementos.playerIdBox.textContent = '❌ Não foi possível detectar o dispositivo';
        elementos.btnVincular.disabled = true;
        elementos.icon.className = 'icon error';
        elementos.icon.innerHTML = '<i class="fas fa-exclamation-triangle"></i>';
        elementos.titulo.textContent = 'Dispositivo não detectado';
        elementos.subTitulo.textContent = 'Abra esta página através da notificação push ou do aplicativo Kodular.';
        mostrarStatus(
            '❌ <strong>Não foi possível detectar seu dispositivo.</strong><br><br>' +
            'Por favor:<br>' +
            '1. Abra o <strong>aplicativo Kodular</strong><br>' +
            '2. Ou clique no <strong>link da notificação push</strong><br>' +
            '3. Ou permita notificações neste navegador',
            'error'
        );
    }
    
    // ============================================================
    // CONFIRMAÇÃO: mostra a conta e só vincula após o toque
    // (evita que um link com o Player ID de outra pessoa vincule sozinho)
    // ============================================================
    async function prepararConfirmacao() {
        if (preparando || estaVinculando || vinculado) return;
        
        const token = localStorage.getItem('auth_token');
        tokenExibido = null;
        
        // Não logado: o botão leva para o login
        if (!token) return;
        
        preparando = true;
        elementos.btnVincular.disabled = true;
        mostrarStatus('🔄 Verificando sua conta...', 'loading');
        
        const { conta, expirada } = await buscarConta(token);
        
        preparando = false;
        elementos.btnVincular.disabled = false;
        
        if (expirada) {
            mostrarStatus('🔐 Sua sessão expirou. Toque em <strong>Confirmar Vínculo</strong> para entrar novamente.', 'error');
            return;
        }
        
        if (!conta) {
            mostrarStatus('❌ Não foi possível verificar sua conta. Toque em <strong>Confirmar Vínculo</strong> para tentar de novo.', 'error');
            return;
        }
        
        tokenExibido = token;
        const identificacao = conta.email
            ? `<strong>${escapar(conta.nome)}</strong><br>${escapar(conta.email)}`
            : `<strong>${escapar(conta.nome)}</strong>`;
        
        elementos.subTitulo.textContent = 'Confira a conta e toque em "Confirmar Vínculo".';
        mostrarStatus(
            `Vincular este dispositivo à conta:<br>${identificacao}<br><br>` +
            'Só confirme se o dispositivo for seu.',
            'loading'
        );
    }
    
    async function buscarConta(token) {
        try {
            const response = await fetch(`${API_BASE}/api/auth/me`, {
                headers: { 'Authorization': `Bearer ${token}` }
            });
            
            if (response.status === 401 || response.status === 403) {
                return { conta: null, expirada: true };
            }
            if (!response.ok) return { conta: null };
            
            const data = await response.json();
            const usuario = data.user || data.usuario || data.data || data;
            const salvo = JSON.parse(localStorage.getItem('user_data') || '{}');
            const nome = usuario.nome || salvo.nome;
            const email = usuario.email || salvo.email;
            
            // Sem nome nem email não há o que confirmar
            if (!nome && !email) return { conta: null };
            
            return { conta: { nome: nome || email, email: nome ? email : '' } };
        } catch (error) {
            return { conta: null };
        }
    }
    
    // ============================================================
    // FUNÇÃO PRINCIPAL DE VÍNCULO (chamada apenas pelo botão)
    // ============================================================
    window.vincular = async function() {
        if (estaVinculando || preparando || vinculado) return;
        
        try {
            if (!playerId) {
                // Ao detectar, a própria detecção mostra a conta para confirmar
                if (!await tentarDetectar()) {
                    mostrarStatus('❌ Dispositivo não detectado. Tente novamente.', 'error');
                }
                return;
            }
            
            const token = localStorage.getItem('auth_token');
            
            if (!token) {
                return redirecionarParaLogin();
            }
            
            // A conta ainda não foi mostrada (ou mudou em outra aba)
            if (token !== tokenExibido) {
                const { expirada } = await buscarConta(token);
                if (expirada) return redirecionarParaLogin();
                await prepararConfirmacao();
                return;
            }
            
            estaVinculando = true;
            await fazerVinculo(token);
            
        } catch (error) {
            console.error('❌ Erro no vínculo:', error);
            mostrarStatus('❌ Erro inesperado: ' + escapar(error.message), 'error');
            elementos.btnVincular.disabled = false;
            estaVinculando = false;
        }
    };
    
    function redirecionarParaLogin() {
        console.log('🔐 Redirecionando para login...');
        
        // Salva o playerId para recuperar depois
        if (playerId) {
            sessionStorage.setItem('vincular_playerId', playerId);
        }
        
        mostrarStatus(
            '🔐 Você precisa fazer login para vincular este dispositivo.<br><strong>Redirecionando...</strong>',
            'loading'
        );
        
        elementos.icon.className = 'icon loading';
        elementos.icon.innerHTML = '<i class="fas fa-user-lock"></i>';
        
        estaVinculando = true; // evita toques repetidos durante o redirecionamento
        elementos.btnVincular.disabled = true;
        
        setTimeout(() => {
            window.location.href = '/login.html?redirect=vincular';
        }, 1500);
    }
    
    async function fazerVinculo(token) {
        console.log('🔄 Enviando vínculo para o backend...');
        
        mostrarStatus('🔄 Vinculando dispositivo...', 'loading');
        elementos.btnVincular.disabled = true;
        elementos.icon.className = 'icon loading';
        elementos.icon.innerHTML = '<i class="fas fa-spinner fa-spin"></i>';
        
        try {
            const response = await fetch(`${API_BASE}/api/onesignal/vincular-por-link`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    playerId: playerId,
                    token: token
                })
            });
            
            const data = await response.json();
            
            if (data.success) {
                mostrarSucesso(data.usuario);
            } else {
                mostrarFalha(data.error);
            }
            
        } catch (error) {
            console.error('❌ Erro:', error);
            mostrarFalha('Erro de conexão. Verifique sua internet e tente novamente.');
        }
    }
    
    function mostrarSucesso(usuario) {
        console.log('✅ Vínculo realizado!', usuario);
        vinculado = true;
        sessionStorage.removeItem('vincular_playerId');
        
        elementos.icon.className = 'icon';
        elementos.icon.innerHTML = '<i class="fas fa-check"></i>';
        
        elementos.titulo.textContent = 'Vinculado!';
        elementos.subTitulo.innerHTML = 
            `Olá <strong>${escapar(usuario.nome)}</strong>!<br><br>` +
            `Você receberá notificações push neste dispositivo.`;
        
        mostrarStatus(
            `✅ <strong>Dispositivo vinculado!</strong><br>` +
            `Conta: ${escapar(usuario.email)}<br>` +
            `Perfil: ${escapar(traduzirRole(usuario.role))}`,
            'success'
        );
        
        elementos.btnVincular.style.display = 'none';
        
        if (elementos.btnCancelar) {
            elementos.btnCancelar.innerHTML = '<i class="fas fa-home"></i><span>Ir para o Painel</span>';
            elementos.btnCancelar.onclick = irParaPainel;
        }
        
        setTimeout(irParaPainel, 3000);
    }
    
    function mostrarFalha(mensagem) {
        console.error('❌ Falha:', mensagem);
        
        elementos.icon.className = 'icon error';
        elementos.icon.innerHTML = '<i class="fas fa-times"></i>';
        
        mostrarStatus('❌ ' + escapar(mensagem), 'error');
        
        elementos.btnVincular.disabled = false;
        estaVinculando = false;
    }
    
    function irParaPainel() {
        try {
            const userData = JSON.parse(localStorage.getItem('user_data') || '{}');
            const role = userData.role || 'aluno';
            
            const redirectMap = {
                'super_admin': '/admin.html',
                'admin': '/admin-simples.html',
                'professor': '/index.html',
                'aluno': '/aluno.html',
                'setor_pedagogico': '/setor-pedagogico.html',
                'coordenacao_patio': '/coordenacao-patio.html',
                'cozinha': '/cozinha-dashboard.html',
                'gestao_geral': '/gestao-geral.html',
                'enfermaria': '/enfermaria.html',
                'supervisao': '/supervisao.html',
                'psicologia': '/psicologia.html',
                'assistente-social': '/assistente-social.html',
                'protagonismo': '/protagonismo.html',
                'biblioteca': '/biblioteca.html',
                'secretaria': '/secretaria.html',
                'recepcao': '/recepcao.html',
                'gestao-adm': '/gestao-adm.html'
            };
            
            window.location.href = redirectMap[role] || '/';
            
        } catch (error) {
            window.location.href = '/';
        }
    }
    
    window.cancelar = function() {
        sessionStorage.removeItem('vincular_playerId');
        window.location.href = '/';
    };
    
    function escapar(texto) {
        const div = document.createElement('div');
        div.textContent = texto == null ? '' : String(texto);
        return div.innerHTML;
    }
    
    function mostrarStatus(mensagem, tipo) {
        elementos.status.innerHTML = mensagem;
        elementos.status.className = 'status ' + tipo;
    }
    
    function traduzirRole(role) {
        const mapa = {
            'super_admin': 'Super Admin',
            'admin': 'Administrador',
            'professor': 'Professor',
            'aluno': 'Aluno',
            'setor_pedagogico': 'Setor Pedagógico',
            'coordenacao_patio': 'Coordenação de Pátio',
            'cozinha': 'Cozinha',
            'gestao_geral': 'Gestão Geral',
            'enfermaria': 'Enfermaria',
            'supervisao': 'Supervisão',
            'psicologia': 'Psicologia',
            'assistente-social': 'Assistente Social',
            'protagonismo': 'Protagonismo'
        };
        return mapa[role] || role;
    }
    
})();