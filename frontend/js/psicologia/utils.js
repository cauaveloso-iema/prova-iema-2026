// frontend/js/psicologia/utils.js
// Funções globais extraídas de psicologia.js (continuam acessíveis pelo onclick do HTML).

// ============================================
// UTILITÁRIOS
// ============================================
function safeGet(id) { return document.getElementById(id); }

function safeSetText(id, value) { const el = safeGet(id); if (el) el.textContent = value; }

function safeSetHTML(id, value) { const el = safeGet(id); if (el) el.innerHTML = value; }

function escapeHTML(str) {
    if (typeof str !== 'string') return '';
    return str.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
              .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

function escapeRegex(str) {
    return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function gerarAvatarSVG(nome) {
    const inicial = (nome || '?').charAt(0).toUpperCase();
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="100" height="100" viewBox="0 0 100 100"><defs><linearGradient id="g" x1="0%" y1="0%" x2="100%" y2="100%"><stop offset="0%" stop-color="#14b8a6"/><stop offset="100%" stop-color="#0d9488"/></linearGradient></defs><circle cx="50" cy="50" r="50" fill="url(#g)"/><text x="50" y="50" font-family="Arial,sans-serif" font-size="45" font-weight="bold" fill="white" text-anchor="middle" dominant-baseline="central">${inicial}</text></svg>`;
    return 'data:image/svg+xml;base64,' + btoa(unescape(encodeURIComponent(svg)));
}

function formatarDataBR(dataStr) {
    if (!dataStr) return '-';
    const d = new Date(dataStr + 'T00:00:00');
    return d.toLocaleDateString('pt-BR');
}

function gerarUUIDPsico() {
    return 'psico-' + Date.now().toString(36) + '-' + Math.random().toString(36).substring(2, 15);
}

// ============================================
// 🚀 FETCH COM TIMEOUT E RETRY
// ============================================
async function fetchComRetry(url, options = {}, timeoutMs = 45000, tentativas = 2) {
    for (let i = 1; i <= tentativas; i++) {
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), timeoutMs);

        try {
            const response = await fetch(url, { ...options, signal: controller.signal });
            clearTimeout(timeoutId);

            if (!response.ok && [502, 503, 504].includes(response.status)) {
                throw new Error(`Servidor acordando (${response.status})`);
            }
            return response;
        } catch (error) {
            clearTimeout(timeoutId);
            const isLastTry = (i === tentativas);
            
            if (isLastTry || (error.message.includes('acordando') === false && error.name !== 'AbortError')) {
                if (error.name === 'AbortError') throw new Error(`Tempo esgotado (${timeoutMs / 1000}s)`);
                throw error;
            }
            await new Promise(r => setTimeout(r, 3000));
        }
    }
}

// ============================================
// TOAST DE NOTIFICAÇÃO
// ============================================
function mostrarToastConcluido(mensagem, tipo = 'info') {
    const msg = String(mensagem || '');
    let tipoFinal = tipo;
    if (msg.trim().startsWith('✅')) tipoFinal = 'success';
    else if (msg.trim().startsWith('❌') || msg.trim().startsWith('⚠️')) tipoFinal = msg.trim().startsWith('⚠️') ? 'warning' : 'error';
    const cores = { success: '#10b981', error: '#ef4444', warning: '#f59e0b', info: '#8b5cf6' };
    const icons = { success: 'fa-check-circle', error: 'fa-times-circle', warning: 'fa-exclamation-triangle', info: 'fa-info-circle' };
    const toast = document.createElement('div');
    toast.style.cssText = `position: fixed; bottom: 20px; right: 20px; background: ${cores[tipoFinal] || cores.info}; color: white; padding: 12px 20px; border-radius: 10px; box-shadow: 0 8px 24px rgba(0,0,0,0.2); z-index: 99999; font-size: 14px; font-weight: 600; display: flex; align-items: center; gap: 10px; animation: slideInRight 0.3s ease-out; max-width: 400px;`;
    toast.innerHTML = `<i class="fas ${icons[tipoFinal] || icons.info}"></i> ${msg}`;
    if (!document.getElementById('toastAnimation')) { const style = document.createElement('style'); style.id = 'toastAnimation'; style.textContent = `@keyframes slideInRight { from { transform: translateX(100%); opacity: 0; } to { transform: translateX(0); opacity: 1; } } @keyframes slideOutRight { from { transform: translateX(0); opacity: 1; } to { transform: translateX(100%); opacity: 0; } }`; document.head.appendChild(style); }
    document.body.appendChild(toast);
    setTimeout(() => { toast.style.animation = 'slideOutRight 0.3s ease-in'; setTimeout(() => toast.remove(), 300); }, 3500);
}
