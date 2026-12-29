// Aviso de atualização do app Android (só age dentro do app)
// window.verificacaoApp resolve quando o login pode seguir
(function () {
    'use strict';

    function versaoInstalada() {
        return new Promise(resolve => {
            const esperar = () => {
                let n = 0;
                const t = setInterval(() => {
                    // O app 2.1+ informa a versão ao terminar de carregar a página.
                    // Se não informar em 4 s, é o app 2.0 (anterior a este recurso).
                    if (window.__appVersao || ++n >= 20) {
                        clearInterval(t);
                        resolve(window.__appVersao || '2.0');
                    }
                }, 200);
            };
            if (document.readyState === 'complete') esperar();
            else window.addEventListener('load', esperar);
        });
    }

    function menorQue(a, b) {
        const x = a.split('.').map(Number), y = b.split('.').map(Number);
        for (let i = 0; i < Math.max(x.length, y.length); i++) {
            if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) < (y[i] || 0);
        }
        return false;
    }

    // Informa ao servidor a versão em uso, para o painel acompanhar as atualizações
    async function registrar(versao, clicou) {
        try {
            // O app grava o ID do aparelho logo após carregar a página
            for (let i = 0; i < 8 && !localStorage.getItem('onesignal_player_id'); i++) {
                await new Promise(r => setTimeout(r, 150));
            }
            const token = localStorage.getItem('auth_token');
            await fetch('/api/app/versao/registro', {
                method: 'POST', keepalive: true, signal: AbortSignal.timeout?.(4000),
                headers: { 'Content-Type': 'application/json', ...(token && { Authorization: `Bearer ${token}` }) },
                body: JSON.stringify({ versao, clicou, playerId: localStorage.getItem('onesignal_player_id') })
            });
        } catch (error) {
            console.warn('Não foi possível registrar a versão:', error.message);
        }
    }

    function mostrarAviso(app, instalada, continuar) {
        const fundo = document.createElement('div');
        fundo.style.cssText = 'position:fixed;inset:0;z-index:2147483647;background:rgba(10,14,36,.92);display:flex;align-items:center;justify-content:center;padding:20px;font-family:Inter,sans-serif';
        fundo.innerHTML = `
            <div role="dialog" aria-modal="true" aria-labelledby="attTitulo" style="background:#fff;color:#1f2937;border-radius:16px;padding:28px 24px;max-width:360px;width:100%;text-align:center">
                <i class="fas fa-download" style="font-size:36px;color:#10297a"></i>
                <h2 id="attTitulo" style="font-size:20px;margin:14px 0 6px">Nova versão do app</h2>
                <p data-versoes style="margin:0 0 12px;font-size:13px;color:#6b7280"></p>
                <p data-novidades style="margin:0 0 20px;font-size:14px;white-space:pre-line"></p>
                <button data-atualizar style="width:100%;border:0;border-radius:10px;padding:14px;background:#10297a;color:#fff;font-size:15px;font-weight:700">Atualizar agora</button>
                <button data-depois style="width:100%;border:0;background:none;padding:12px;margin-top:6px;color:#6b7280;font-size:14px">Depois</button>
            </div>`;
        fundo.querySelector('[data-versoes]').textContent = `Sua versão: ${instalada}. Nova versão: ${app.versao}.`;
        fundo.querySelector('[data-novidades]').textContent = app.novidades || '';

        // "#wa.me/" faz o app (inclusive o 2.0) abrir o link no navegador do celular
        fundo.querySelector('[data-atualizar]').onclick = async () => {
            await registrar(instalada, true);
            window.location.href = app.link.split('#')[0] + '#wa.me/';
        };

        const depois = fundo.querySelector('[data-depois]');
        if (app.obrigatoria) depois.remove();
        else depois.onclick = () => { fundo.remove(); continuar(); };

        document.body.appendChild(fundo);
    }

    async function verificar() {
        try {
            const resp = await fetch('/api/app/versao', { cache: 'no-store', signal: AbortSignal.timeout?.(8000) });
            const { app } = await resp.json();
            if (!app?.versao || !/^https:\/\//.test(app.link || '')) return;
            const instalada = await versaoInstalada();
            await registrar(instalada, false);
            if (!menorQue(instalada, app.versao)) return;
            await new Promise(continuar => mostrarAviso(app, instalada, continuar));
        } catch (error) {
            console.warn('Não foi possível verificar atualização:', error.message);
        }
    }

    window.verificacaoApp = window.AppInventor ? verificar() : Promise.resolve();
})();