// Autenticação em duas etapas na página de usuários
(function () {
    'use strict';

    const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    const token = () => localStorage.getItem('auth_token');

    // só decide o que mostrar; quem confere a permissão é o servidor
    function eu() {
        try {
            return JSON.parse(atob(token().split('.')[1].replace(/-/g, '+').replace(/_/g, '/')));
        } catch (e) {
            return {};
        }
    }

    async function enviar(url, corpo) {
        const r = await fetch(url, {
            method: 'POST',
            headers: { Authorization: `Bearer ${token()}`, 'Content-Type': 'application/json' },
            body: corpo && JSON.stringify(corpo)
        });
        const d = await r.json().catch(() => ({}));
        if (!r.ok) throw new Error(d.error || 'Erro na requisição');
        return d;
    }

    function janela(titulo, conteudo) {
        const fundo = document.createElement('div');
        fundo.style.cssText = 'position:fixed;inset:0;background:rgba(15,23,42,.6);display:flex;align-items:center;justify-content:center;z-index:100000;padding:16px';
        fundo.innerHTML = `<div role="dialog" aria-modal="true" style="background:#fff;color:#1e293b;border-radius:12px;padding:24px;max-width:360px;width:100%">
            <h3 style="margin:0 0 12px">${esc(titulo)}</h3>${conteudo}
            <button type="button" class="btn btn-secondary" data-fechar style="margin-top:12px">Fechar</button></div>`;
        fundo.querySelector('[data-fechar]').onclick = () => fundo.remove();
        document.body.appendChild(fundo);
        return fundo;
    }

    async function gerarCodigos(id, nome) {
        try {
            const d = await enviar(`/api/admin/2fa/gerar-backup-codes/${encodeURIComponent(id)}`);
            janela(`Códigos de backup de ${nome}`,
                `<p>Entregue à pessoa. Os códigos anteriores deixaram de valer.</p>
                 <pre style="font-size:1.1rem;user-select:all">${d.backupCodes.map(esc).join('\n')}</pre>`);
        } catch (err) { alert(err.message); }
    }

    async function redefinir(id, nome) {
        if (String(id) === String(eu().id)) return redefinirMeu();
        if (!await confirm(`Redefinir o autenticador de ${nome}? Confirme antes, pessoalmente, que o pedido é dessa pessoa.`)) return;
        try {
            await enviar(`/api/auth/2fa/reset/${encodeURIComponent(id)}/aprovar`);
            alert('Autenticador redefinido. A pessoa deve entrar de novo.');
        } catch (err) { alert(err.message); }
    }

    function redefinirMeu() {
        const j = janela('Redefinir meu autenticador',
            `<p>Confirme sua senha. Sua sessão será encerrada.</p>
             <input type="password" autocomplete="current-password" aria-label="Sua senha" style="width:100%;padding:8px;margin-bottom:8px">
             <button type="button" class="btn btn-primary" data-ok>Redefinir</button>`);
        j.querySelector('[data-ok]').onclick = async () => {
            try {
                await enviar('/api/auth/2fa/reset/proprio', { senha: j.querySelector('input').value });
                localStorage.removeItem('auth_token');
                window.location.href = '/';
            } catch (err) { alert(err.message); }
        };
    }

    function cadastrarPerguntas() {
        const campo = 'style="width:100%;padding:8px;margin-bottom:6px"';
        const j = janela('Perguntas de recuperação',
            `<p>Escolha perguntas cuja resposta só você sabe.</p>
             ${[1, 2, 3].map(n => `<input data-p ${campo} placeholder="Pergunta ${n}" aria-label="Pergunta ${n}">
                <input data-r ${campo} type="password" autocomplete="off" placeholder="Resposta ${n}" aria-label="Resposta ${n}">`).join('')}
             <input data-s ${campo} type="password" autocomplete="current-password" placeholder="Sua senha" aria-label="Sua senha">
             <button type="button" class="btn btn-primary" data-ok>Salvar</button>`);
        j.firstElementChild.style.cssText += ';max-height:100%;overflow:auto';
        j.querySelector('[data-ok]').onclick = async () => {
            const respostas = j.querySelectorAll('[data-r]');
            try {
                await enviar('/api/auth/2fa/reset/perguntas', {
                    senha: j.querySelector('[data-s]').value,
                    itens: [...j.querySelectorAll('[data-p]')].map((p, i) => ({ pergunta: p.value, resposta: respostas[i].value }))
                });
                j.remove();
                alert('Perguntas salvas.');
            } catch (err) { alert(err.message); }
        };
    }

    // bloco mostrado no perfil do usuário
    function secao(user) {
        const { role } = eu();
        if (!user.twoFactorEnabled || !['admin', 'super_admin'].includes(role)) return '';
        if (user.role === 'super_admin' && role !== 'super_admin') return '';
        const dados = `data-id="${esc(user._id)}" data-nome="${esc(user.nome)}"`;
        return `<div style="margin-top:20px;display:flex;flex-wrap:wrap;gap:10px">
            <button type="button" class="btn btn-secondary" data-2fa="codigos" ${dados}><i class="fas fa-key"></i> Gerar códigos de backup</button>
            ${role === 'super_admin' && String(user._id) === String(eu().id) ? '<button type="button" class="btn btn-secondary" data-2fa="perguntas"><i class="fas fa-question-circle"></i> Perguntas de recuperação</button>' : ''}
            ${role === 'super_admin' ? `<button type="button" class="btn btn-danger" data-2fa="redefinir" ${dados}><i class="fas fa-mobile-alt"></i> Redefinir autenticador</button>` : ''}
        </div>`;
    }

    document.addEventListener('click', async e => {
        const b = e.target.closest('[data-2fa]');
        if (!b) return;
        const { id, nome } = b.dataset;
        if (b.dataset['2fa'] === 'perguntas') return cadastrarPerguntas();
        if (b.dataset['2fa'] === 'redefinir') return redefinir(id, nome);
        if (await confirm(`Gerar 10 novos códigos para ${nome}? Os atuais deixam de valer.`)) gerarCodigos(id, nome);
    });

    window.gerarCodigosBackupParaProfessor = gerarCodigos;
    window.Usuario2FA = { secao, redefinir };
})();