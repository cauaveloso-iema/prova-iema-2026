// ============================================================================
// frontend/eventos/js/ver-como-sessao.js  —  precisa ser o PRIMEIRO script da tela.
// Quando a tela está dentro do módulo "Ver como" do super admin, a sessão vem
// do painel e fica só na memória: os logins salvos neste navegador não mudam.
// ============================================================================
(function () {
    let sessao = null;
    try { sessao = window.parent !== window ? window.parent.__verComo : null; } catch (_) { }
    if (!sessao) return;

    const CHAVES = ['avaliador_token', 'avaliador_user', 'participante_eventos_token',
        'participante_eventos_user', 'auth_token', 'token'];
    const P = Storage.prototype;
    const get = P.getItem, set = P.setItem, rem = P.removeItem;

    P.getItem = function (k) {
        if (!CHAVES.includes(k)) return get.call(this, k);
        return Object.prototype.hasOwnProperty.call(sessao, k) ? sessao[k] : null;
    };
    P.setItem = function (k, v) {
        if (!CHAVES.includes(k)) return set.call(this, k, v);
        sessao[k] = String(v);
    };
    P.removeItem = function (k) {
        if (!CHAVES.includes(k)) return rem.call(this, k);
        delete sessao[k];
    };

    // Telas do módulo que abririam em outra aba continuam aqui dentro
    const daqui = url => {
        const u = new URL(url, location.href);
        return u.origin === location.origin && /\/eventos\/[^/]+\.html$/.test(u.pathname);
    };
    document.addEventListener('click', e => {
        const a = e.target.closest && e.target.closest('a[target="_blank"]');
        if (a && daqui(a.href)) a.target = '_self';
    }, true);
})();