// ============================================================================
// VÍNCULO AUTOMÁTICO DO APARELHO (TODOS OS PERFIS)
// Arquivo: frontend/js/onesignal-vinculo.js
// Incluir em toda página usada depois do login:
//   <script src="/js/onesignal-vinculo.js" defer></script>
// ============================================================================
(function () {
    'use strict';
    if (window.vincularPush) return;

    const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
    let enviando = false;
    let esperarAte = 0;
    let recusado = '';

    // o app (Kodular) grava no localStorage ou na WebViewString
    function lerPlayerId() {
        let id = (localStorage.getItem('onesignal_player_id') || '').trim();
        if (!UUID.test(id) && window.AppInventor) {
            id = String(window.AppInventor.getWebViewString() || '').trim();
            if (UUID.test(id)) localStorage.setItem('onesignal_player_id', id);
        }
        return UUID.test(id) ? id : null;
    }

    async function vincularPush() {
        const playerId = lerPlayerId();
        const token = localStorage.getItem('auth_token');
        if (!playerId || !token || enviando) return;

        // uma vez por sessão para cada combinação de aparelho e login
        const chave = `${playerId}|${token.slice(-24)}`;
        if (chave === sessionStorage.getItem('push_vinculado') || chave === recusado) return;
        if (Date.now() < esperarAte) return;

        enviando = true;
        try {
            const r = await fetch('/api/onesignal/vincular-kodular', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ playerId, token })
            });
            const data = await r.json().catch(() => ({}));
            if (r.ok && data.success) sessionStorage.setItem('push_vinculado', chave);
            else if (r.status === 401) recusado = chave;       // só tenta de novo com outro login
            else esperarAte = Date.now() + 30000;
        } catch (e) {
            esperarAte = Date.now() + 30000;
        } finally {
            enviando = false;
        }
    }

    window.vincularPush = vincularPush;
    vincularPush();
    // o playerId pode chegar depois da página, e o login pode acontecer sem recarregar
    setInterval(vincularPush, 3000);
})();