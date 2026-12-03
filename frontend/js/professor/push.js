// frontend/js/professor/push.js (extraído de index.js)

async function enviarPushParaUsuario(usuarioId, titulo, mensagem, dados = {}) {
    try {
        const token = localStorage.getItem('auth_token');
        
        if (!token) {
            console.error('❌ Token não encontrado');
            return false;
        }
        
        console.log(`📱 Enviando push para usuário ${usuarioId}: ${titulo}`);
        
        const response = await fetch('/api/usuario/enviar-push', {
            method: 'POST',
            headers: {
                'Authorization': `Bearer ${token}`,
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({
                usuarioId: usuarioId,
                titulo: titulo,
                mensagem: mensagem,
                dados: {
                    ...dados,
                    timestamp: Date.now(),
                    origem: 'professor'
                }
            })
        });
        
        const data = await response.json();
        
        if (data.success) {
            console.log('✅ Push enviado com sucesso! ID:', data.notificationId);
            return true;
        } else {
            console.log('⚠️ Push não enviado:', data.error);
            return false;
        }
    } catch (error) {
        console.error('❌ Erro ao enviar push:', error);
        return false;
    }
}

// ============================================
// NOTIFICAÇÕES PUSH PARA CELULAR
// ============================================
(function() {
    if (!('Notification' in window) || !('serviceWorker' in navigator) || !('PushManager' in window)) {
        console.log('📱 Push não suportado neste navegador');
        return;
    }

    console.log('📱 Push notifications disponível');

    if (Notification.permission === 'granted') {
        console.log('✅ Notificações já permitidas');
        registrarPushSubscription();
    } else if (Notification.permission === 'default') {
        setTimeout(solicitarPermissaoNotificacao, 3000);
    } else {
        setTimeout(mostrarBotaoAtivarNotificacoes, 5000);
    }
})();

async function solicitarPermissaoNotificacao() {
    try {
        console.log('📱 Solicitando permissão de notificação...');
        const permission = await Notification.requestPermission();
        
        console.log('📋 Resposta:', permission);
        
        if (permission === 'granted') {
            console.log('✅ Permissão concedida!');
            await registrarPushSubscription();
            mostrarNotificacaoBoasVindas();
        } else {
            console.log('❌ Permissão negada');
        }
    } catch (error) {
        console.error('❌ Erro ao solicitar permissão:', error);
    }
}

async function registrarPushSubscription() {
    try {
        const registration = await navigator.serviceWorker.ready;
        
        let subscription = await registration.pushManager.getSubscription();
        
        if (!subscription) {
            console.log('🆕 Criando nova inscrição push...');
            
            const vapidPublicKey = urlBase64ToUint8Array('BFV6eF6W3rqy3VZ4yK3VW9QjJp8nQrqy3VZ4yK3VW9QjJp8nQrqy3VZ4yK3VW9QjJp8nQ');
            
            subscription = await registration.pushManager.subscribe({
                userVisibleOnly: true,
                applicationServerKey: vapidPublicKey
            });
            
            console.log('✅ Inscrição criada:', subscription);
            
            await fetch('/api/push/subscribe', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${localStorage.getItem('auth_token')}`
                },
                body: JSON.stringify(subscription)
            });
            
            console.log('✅ Inscrição enviada ao servidor');
            
        } else {
            console.log('✅ Já inscrito em push');
            
            try {
                await fetch('/api/push/check-subscription', {
                    method: 'POST',
                    headers: {
                        'Authorization': `Bearer ${localStorage.getItem('auth_token')}`
                    }
                });
            } catch (e) {
                console.log('⚠️ Erro ao verificar inscrição:', e.message);
            }
        }
    } catch (error) {
        console.error('❌ Erro ao registrar push:', error);
    }
}

function mostrarNotificacaoBoasVindas() {
    if (Notification.permission === 'granted') {
        new Notification('📱 Notificações ativadas!', {
            body: 'Você receberá mostrarAlertaGeralas de provas, resultados e mensagens importantes',
            icon: '/icons/favicon.ico',
            badge: '/icons/favicon.ico',
            vibrate: [200, 100, 200],
            tag: 'boas-vindas-push',
            silent: false,
            requireInteraction: false
        });
    }
}

function mostrarBotaoAtivarNotificacoes() {
    if (document.getElementById('push-banner')) return;
    
    const banner = document.createElement('div');
    banner.id = 'push-banner';
    banner.style.cssText = `
        position: fixed;
        bottom: 20px;
        left: 20px;
        right: 20px;
        background: linear-gradient(135deg, #667eea, #764ba2);
        color: white;
        padding: 20px;
        border-radius: 16px;
        box-shadow: 0 4px 20px rgba(0,0,0,0.3);
        z-index: 10000;
        animation: slideUp 0.3s ease;
        max-width: 400px;
        margin: 0 auto;
    `;
    
    banner.innerHTML = `
        <div style="display: flex; align-items: center; gap: 15px; margin-bottom: 15px;">
            <div style="
                width: 50px;
                height: 50px;
                background: rgba(255,255,255,0.2);
                border-radius: 50%;
                display: flex;
                align-items: center;
                justify-content: center;
                font-size: 24px;
            ">
                <i class="fas fa-bell-slash"></i>
            </div>
            <div style="flex: 1;">
                <strong style="font-size: 16px;">🔕 Notificações bloqueadas</strong>
                <p style="margin: 5px 0 0; font-size: 13px; opacity: 0.9;">
                    Você não está recebendo mostrarAlertaGeralas de provas e resultados
                </p>
            </div>
            <button onclick="this.parentElement.parentElement.remove()" style="
                background: none;
                border: none;
                color: white;
                font-size: 20px;
                cursor: pointer;
                opacity: 0.7;
            ">×</button>
        </div>
        
        <div style="background: rgba(255,255,255,0.15); border-radius: 12px; padding: 15px; margin-bottom: 15px;">
            <p style="margin: 0 0 10px; font-size: 14px;">
                <i class="fas fa-lock"></i> 
                <strong>Como ativar no Microsoft Edge:</strong>
            </p>
            <ol style="margin: 0; padding-left: 20px; font-size: 13px;">
                <li>Clique no <strong>cadeado 🔒</strong> ao lado da URL</li>
                <li>Vá em <strong>"Permissões para este site"</strong></li>
                <li>Em <strong>"Notificações"</strong>, escolha <strong>"Permitir"</strong></li>
                <li>Recarregue a página</li>
            </ol>
        </div>
        
        <button onclick="window.location.reload()" style="
            width: 100%;
            padding: 12px;
            background: white;
            color: #667eea;
            border: none;
            border-radius: 30px;
            font-weight: bold;
            font-size: 14px;
            cursor: pointer;
            display: flex;
            align-items: center;
            justify-content: center;
            gap: 8px;
        ">
            <i class="fas fa-sync-alt"></i>
            Já permiti - Recarregar
        </button>
    `;
    
    document.body.appendChild(banner);
    
    const style = document.createElement('style');
    style.textContent = `
        @keyframes slideUp {
            from { transform: translateY(100px); opacity: 0; }
            to { transform: translateY(0); opacity: 1; }
        }
    `;
    document.head.appendChild(style);
}

function urlBase64ToUint8Array(base64String) {
    while (base64String.length % 4 !== 0) {
        base64String += '=';
    }
    base64String = base64String.replace(/\-/g, '+').replace(/_/g, '/');
    const rawData = window.atob(base64String);
    const outputArray = new Uint8Array(rawData.length);
    for (let i = 0; i < rawData.length; ++i) {
        outputArray[i] = rawData.charCodeAt(i);
    }
    return outputArray;
}

window.testarNotificacao = function() {
    if (Notification.permission === 'granted') {
        new Notification('🔔 Teste manual', {
            body: 'Notificação de teste',
            icon: '/icons/favicon.ico'
        });
        console.log('✅ Notificação enviada');
    } else {
        console.log('❌ Sem permissão');
        solicitarPermissaoNotificacao();
    }
};

// ============================================
// VERIFICAR STATUS DO PUSH
// ============================================
document.addEventListener('DOMContentLoaded', async function() {
    const indicator = document.getElementById('pushIndicatorContainer');
    if (!indicator) return;
    
    async function verificarPush() {
        try {
            const response = await fetch('/api/push/status');
            const data = await response.json();
            
            if (data.success && !data.pushAtivado) {
                indicator.style.display = 'block';
                console.log('🔕 Push desativado - mostrando indicador');
            } else {
                indicator.style.display = 'none';
                console.log('🔔 Push ativado - indicador oculto');
            }
        } catch (error) {
            console.error('❌ Erro ao verificar push:', error);
        }
    }
    
    await verificarPush();
    setInterval(verificarPush, 30000);
});
