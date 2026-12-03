// frontend/js/aluno/face-id.js (extraído de aluno.js)

function mostrarMiniBannerFacePendente() {
    if (document.getElementById('miniBannerFacePendente')) return;
    if (bannerFaceAtivo) return;
    
    bannerFaceAtivo = true;
    
    const banner = document.createElement('div');
    banner.id = 'miniBannerFacePendente';
    banner.className = 'face-pendente-banner';
    
    banner.innerHTML = `
        <div class="banner-content">
            <div class="banner-icon">
                <i class="fas fa-id-card"></i>
            </div>
            <div class="banner-text">
                <strong>📸 Cadastro de Face ID Pendente</strong>
                <p>Você ainda não cadastrou sua Face ID. Isso é necessário para acessar as provas.</p>
            </div>
        </div>
        <div class="banner-actions">
            <button class="btn-cadastrar-agora" onclick="window.location.href='capturar-face.html'">
                <i class="fas fa-camera"></i> Cadastrar Agora
            </button>
            <button class="btn-fechar-banner" onclick="fecharMiniBannerFacePendente()" title="Fechar">
                <i class="fas fa-times"></i>
            </button>
        </div>
    `;
    
    const container = document.querySelector('.container');
    if (container) {
        container.insertBefore(banner, container.firstChild);
    }
}

function fecharMiniBannerFacePendente() {
    const banner = document.getElementById('miniBannerFacePendente');
    if (banner) {
        banner.remove();
        bannerFaceAtivo = false;
        
        localStorage.setItem('banner_face_fechado', Date.now().toString());
    }
}

async function verificarPendenciaFace() {
    try {
        const token = localStorage.getItem('auth_token');
        const user = JSON.parse(localStorage.getItem('user_data') || '{}');
        
        if (!token || !user.id || user.role !== 'aluno') return;
        
        console.log('🔍 Verificando pendência de Face ID...');
        
        const response = await fetch(`/api/auth/verificar-face/${user.id}`, {
            headers: { 'Authorization': `Bearer ${token}` }
        });
        
        const data = await response.json();
        
        if (data.success && data.temFace) {
            console.log('✅ Face ID já cadastrada');
            
            const banner = document.getElementById('miniBannerFacePendente');
            if (banner) {
                banner.remove();
                bannerFaceAtivo = false;
            }
            
            if (verificacaoFaceInterval) {
                clearInterval(verificacaoFaceInterval);
                verificacaoFaceInterval = null;
            }
            return;
        }
        
        console.log('⚠️ Face ID NÃO cadastrada - mostrando banner');
        
        mostrarMiniBannerFacePendente();
        
        const hoje = new Date().toDateString();
        const ultimaNotificacao = localStorage.getItem('ultima_notificacao_face');
        
        if (ultimaNotificacao !== hoje) {
            
            const bannerFechado = localStorage.getItem('banner_face_fechado');
            if (bannerFechado) {
                const fechadoHa = Date.now() - parseInt(bannerFechado);
                if (fechadoHa < 60 * 60 * 1000) {
                    console.log('⏭️ Banner fechado recentemente, não vai notificar');
                    return;
                }
            }
            
            try {
                await fetch('/api/notificacoes', {
                    method: 'POST',
                    headers: {
                        'Authorization': `Bearer ${token}`,
                        'Content-Type': 'application/json'
                    },
                    body: JSON.stringify({
                        usuarioId: user.id,
                        tipo: 'sistema',
                        titulo: '📸 Cadastro de Face ID Pendente',
                        mensagem: 'Você ainda não cadastrou sua Face ID. Clique aqui para cadastrar agora.',
                        icone: '📸',
                        cor: '#f97316',
                        link: '/capturar-face.html',
                        prioridade: 4,
                        dados: {
                            tipo: 'lembrete_face',
                            acao: 'cadastrar_face',
                            data: new Date().toISOString()
                        }
                    })
                });
                console.log('✅ Notificação no sistema enviada');
            } catch (error) {
                console.error('❌ Erro ao enviar notificação no sistema:', error);
            }
            
            try {
                await fetch('/api/usuario/enviar-push', {
                    method: 'POST',
                    headers: {
                        'Authorization': `Bearer ${token}`,
                        'Content-Type': 'application/json'
                    },
                    body: JSON.stringify({
                        usuarioId: user.id,
                        titulo: '📸 Cadastre sua Face ID',
                        mensagem: 'Você ainda não cadastrou sua Face ID. Isso é necessário para acessar as provas.',
                        dados: {
                            tipo: 'lembrete_face',
                            url: '/capturar-face.html',
                            prioridade: 'alta'
                        }
                    })
                });
                console.log('✅ Push notification enviada');
            } catch (error) {
                console.error('❌ Erro ao enviar push:', error);
            }
            
            localStorage.setItem('ultima_notificacao_face', hoje);
        }
        
    } catch (error) {
        console.error('❌ Erro ao verificar pendência de Face ID:', error);
    }
}
