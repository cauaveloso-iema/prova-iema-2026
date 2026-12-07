// frontend/js/aluno/face-id.js (extraído de aluno.js)
//
// Banner e lembretes de Face ID pendente na área do aluno.
//
// DEPENDÊNCIAS (declaradas em aluno.js): bannerFaceAtivo, verificacaoFaceInterval.
// Este arquivo NÃO as redeclara (um segundo `let` quebraria a página); apenas as usa
// com proteção, para não dar ReferenceError caso alguma não exista.

// Cadastros antigos (versão 1) continuam funcionando, mas são menos precisos.
// Coloque true para exibir o banner pedindo que esses alunos atualizem o Face ID.
const EXIGIR_ATUALIZACAO_FACE = false;

const FACE_BANNER_PAUSA_MS = 60 * 60 * 1000; // não reabrir/notificar por 1h após fechar

function faceBannerAtivo() {
    return typeof bannerFaceAtivo !== 'undefined' && !!bannerFaceAtivo;
}
function faceSetBannerAtivo(valor) {
    if (typeof bannerFaceAtivo !== 'undefined') bannerFaceAtivo = valor;
}
function facePararVerificacaoPeriodica() {
    if (typeof verificacaoFaceInterval !== 'undefined' && verificacaoFaceInterval) {
        clearInterval(verificacaoFaceInterval);
        verificacaoFaceInterval = null;
    }
}

function faceLerUsuario() {
    try { return JSON.parse(localStorage.getItem('user_data') || '{}') || {}; } catch (_) { return {}; }
}

function mostrarMiniBannerFacePendente(atualizar = false) {
    if (document.getElementById('miniBannerFacePendente')) return;
    if (faceBannerAtivo()) return;

    // Respeita o "fechar" recente (antes o banner voltava a cada verificação)
    const fechado = parseInt(localStorage.getItem('banner_face_fechado') || '0', 10);
    if (fechado && Date.now() - fechado < FACE_BANNER_PAUSA_MS) return;

    const container = document.querySelector('.container');
    if (!container) return;

    faceSetBannerAtivo(true);

    const titulo = atualizar ? '📸 Atualize seu Face ID' : '📸 Cadastro de Face ID Pendente';
    const texto = atualizar
        ? 'Melhoramos o reconhecimento facial. Refaça seu cadastro rapidinho para evitar problemas nas provas.'
        : 'Você ainda não cadastrou sua Face ID. Isso é necessário para acessar as provas.';
    const destino = atualizar ? 'capturar-face.html?atualizar=1' : 'capturar-face.html';
    const rotulo = atualizar ? 'Atualizar Agora' : 'Cadastrar Agora';

    // Montado com DOM (sem innerHTML/onclick inline)
    const banner = document.createElement('div');
    banner.id = 'miniBannerFacePendente';
    banner.className = 'face-pendente-banner';
    banner.setAttribute('role', 'alert');

    const conteudo = document.createElement('div');
    conteudo.className = 'banner-content';

    const icone = document.createElement('div');
    icone.className = 'banner-icon';
    icone.innerHTML = '<i class="fas fa-id-card"></i>';

    const textos = document.createElement('div');
    textos.className = 'banner-text';
    const strong = document.createElement('strong');
    strong.textContent = titulo;
    const p = document.createElement('p');
    p.textContent = texto;
    textos.append(strong, p);
    conteudo.append(icone, textos);

    const acoes = document.createElement('div');
    acoes.className = 'banner-actions';

    const btnIr = document.createElement('button');
    btnIr.type = 'button';
    btnIr.className = 'btn-cadastrar-agora';
    btnIr.innerHTML = '<i class="fas fa-camera"></i> ';
    btnIr.append(document.createTextNode(rotulo));
    btnIr.addEventListener('click', () => { window.location.href = destino; });

    const btnFechar = document.createElement('button');
    btnFechar.type = 'button';
    btnFechar.className = 'btn-fechar-banner';
    btnFechar.title = 'Fechar';
    btnFechar.setAttribute('aria-label', 'Fechar aviso');
    btnFechar.innerHTML = '<i class="fas fa-times"></i>';
    btnFechar.addEventListener('click', fecharMiniBannerFacePendente);

    acoes.append(btnIr, btnFechar);
    banner.append(conteudo, acoes);
    container.insertBefore(banner, container.firstChild);
}

function fecharMiniBannerFacePendente() {
    const banner = document.getElementById('miniBannerFacePendente');
    if (banner) {
        banner.remove();
        faceSetBannerAtivo(false);
        localStorage.setItem('banner_face_fechado', Date.now().toString());
    }
}

async function faceEnviarLembretes(token, user) {
    const cabecalho = {
        'Authorization': `Bearer ${token}`,
        'Content-Type': 'application/json'
    };

    // Chamadas independentes: se uma falhar, a outra ainda é tentada
    const [notif, push] = await Promise.allSettled([
        fetch('/api/notificacoes', {
            method: 'POST',
            headers: cabecalho,
            body: JSON.stringify({
                usuarioId: user.id,
                tipo: 'sistema',
                titulo: '📸 Cadastro de Face ID Pendente',
                mensagem: 'Você ainda não cadastrou sua Face ID. Clique aqui para cadastrar agora.',
                icone: '📸',
                cor: '#f97316',
                link: '/capturar-face.html',
                prioridade: 4,
                dados: { tipo: 'lembrete_face', acao: 'cadastrar_face', data: new Date().toISOString() }
            })
        }),
        fetch('/api/usuario/enviar-push', {
            method: 'POST',
            headers: cabecalho,
            body: JSON.stringify({
                usuarioId: user.id,
                titulo: '📸 Cadastre sua Face ID',
                mensagem: 'Você ainda não cadastrou sua Face ID. Isso é necessário para acessar as provas.',
                dados: { tipo: 'lembrete_face', url: '/capturar-face.html', prioridade: 'alta' }
            })
        })
    ]);

    return notif.status === 'fulfilled' && notif.value.ok || push.status === 'fulfilled' && push.value.ok;
}

async function verificarPendenciaFace() {
    try {
        const token = localStorage.getItem('auth_token');
        const user = faceLerUsuario();

        if (!token || !user.id || user.role !== 'aluno') return;

        const response = await fetch(`/api/auth/verificar-face/${encodeURIComponent(user.id)}`, {
            headers: { 'Authorization': `Bearer ${token}` }
        });

        // Falha de rede/servidor não pode virar "aluno sem Face ID"
        if (!response.ok) {
            console.warn('Verificação de Face ID indisponível:', response.status);
            return;
        }
        const data = await response.json();
        if (!data.success) return;

        // Cadastro antigo (v1): só pede atualização se o flag estiver ligado
        const precisaAtualizar = !!(data.temFace && data.precisaAtualizar && EXIGIR_ATUALIZACAO_FACE);

        if (data.temFace && !precisaAtualizar) {
            const banner = document.getElementById('miniBannerFacePendente');
            if (banner) {
                banner.remove();
                faceSetBannerAtivo(false);
            }
            facePararVerificacaoPeriodica();
            return;
        }

        mostrarMiniBannerFacePendente(precisaAtualizar);

        // Atualização é só um aviso no banner: sem notificação/push
        if (precisaAtualizar) return;

        // Lembrete (notificação + push) no máximo 1x por dia
        const hoje = new Date().toDateString();
        if (localStorage.getItem('ultima_notificacao_face') === hoje) return;

        const fechado = parseInt(localStorage.getItem('banner_face_fechado') || '0', 10);
        if (fechado && Date.now() - fechado < FACE_BANNER_PAUSA_MS) return;

        // Marca antes de enviar: duas abas abertas não duplicam o lembrete
        localStorage.setItem('ultima_notificacao_face', hoje);
        const enviou = await faceEnviarLembretes(token, user);
        if (!enviou) localStorage.removeItem('ultima_notificacao_face'); // tenta de novo depois

    } catch (error) {
        console.error('Erro ao verificar pendência de Face ID:', error);
    }
}