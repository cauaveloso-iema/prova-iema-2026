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
        let r;
        try {
            r = await fetch(url, {
                method: 'POST',
                headers: { Authorization: `Bearer ${token()}`, 'Content-Type': 'application/json' },
                body: corpo && JSON.stringify(corpo)
            });
        } catch (e) {
            throw new Error('Erro de conexão. Tente novamente.');
        }
        const d = await r.json().catch(() => ({}));
        if (!r.ok) throw new Error(d.error || 'Erro na requisição');
        return d;
    }

    // estilo próprio, para não depender do CSS da página
    function estilos() {
        if (document.getElementById('u2fa-css')) return;
        const css = document.createElement('style');
        css.id = 'u2fa-css';
        css.textContent = `
            .u2fa-fundo{position:fixed;inset:0;z-index:100000;display:flex;padding:16px;overflow-y:auto;background:rgba(15,23,42,.65)}
            .u2fa-caixa{box-sizing:border-box;width:100%;max-width:420px;margin:auto;padding:24px;background:#fff;color:#334155;border-radius:16px;box-shadow:0 24px 60px rgba(0,0,0,.35);text-align:left}
            .u2fa-caixa h3{margin:0 0 6px;font-size:19px;color:#0f172a}
            .u2fa-caixa p{margin:0 0 18px;font-size:14px;line-height:1.55;color:#64748b}
            .u2fa-caixa input{box-sizing:border-box;display:block;width:100%;height:46px;margin:0 0 10px;padding:0 14px;font:inherit;font-size:16px;color:#0f172a;background:#f8fafc;border:1.5px solid #e2e8f0;border-radius:10px}
            .u2fa-caixa input:focus{outline:none;background:#fff;border-color:#2563eb;box-shadow:0 0 0 3px rgba(37,99,235,.16)}
            .u2fa-caixa input:read-only{opacity:.6}
            .u2fa-caixa input[data-r]{margin-bottom:20px}
            .u2fa-caixa pre{margin:0;padding:14px;text-align:center;font-size:1.1rem;line-height:1.7;user-select:all;background:#f8fafc;border:1.5px dashed #cbd5e1;border-radius:10px}
            .u2fa-caixa .u2fa-erro{margin:6px 0 0;color:#991b1b}
            .u2fa-erro:empty{display:none}
            .u2fa-acoes{display:flex;flex-direction:column;gap:12px;margin-top:20px}
            .u2fa-btn{display:flex;align-items:center;justify-content:center;gap:10px;width:100%;min-height:46px;margin:0;font:inherit;font-size:15px;font-weight:600;border-radius:10px;cursor:pointer;border:1.5px solid #e2e8f0;background:#fff;color:#0f172a}
            .u2fa-btn.is-primario{border-color:#1d4ed8;background:#2563eb;color:#fff}
            .u2fa-btn:disabled{opacity:.65;cursor:not-allowed}
            .u2fa-btn[aria-busy="true"]{cursor:wait}`;
        document.head.appendChild(css);
    }

    // trava o botão e mostra o spinner; devolve a função que restaura
    function ocupar(btn, texto) {
        const original = btn.innerHTML;
        btn.disabled = true;
        btn.setAttribute('aria-busy', 'true');
        btn.innerHTML = `<i class="fas fa-spinner fa-spin" aria-hidden="true"></i> ${texto}`;
        return () => {
            btn.disabled = false;
            btn.removeAttribute('aria-busy');
            btn.innerHTML = original;
        };
    }

    // com "acao", a janela ganha o botão de confirmar; Enter também confirma
    function janela(titulo, conteudo, acao) {
        estilos();
        const fundo = document.createElement('div');
        fundo.className = 'u2fa-fundo';
        fundo.innerHTML = `<form class="u2fa-caixa" role="dialog" aria-modal="true" aria-label="${esc(titulo)}">
            <h3>${esc(titulo)}</h3>${conteudo}
            <p class="u2fa-erro" role="alert"></p>
            <div class="u2fa-acoes">
                ${acao ? `<button type="submit" class="u2fa-btn is-primario">${esc(acao.rotulo)}</button>` : ''}
                <button type="button" class="u2fa-btn" data-fechar>${acao ? 'Cancelar' : 'Fechar'}</button>
            </div></form>`;

        const form = fundo.querySelector('form');
        const fechar = fundo.querySelector('[data-fechar]');
        const erro = fundo.querySelector('.u2fa-erro');
        let enviando = false;

        fechar.onclick = () => fundo.remove();
        fundo.onkeydown = e => { if (e.key === 'Escape' && !enviando) fundo.remove(); };
        form.onsubmit = async e => {
            e.preventDefault();
            if (!acao || enviando) return;
            enviando = true;
            erro.textContent = '';
            const campos = [...form.querySelectorAll('input')];
            const liberar = ocupar(form.querySelector('[type="submit"]'), acao.ocupado);
            fechar.disabled = true;
            campos.forEach(i => i.readOnly = true);
            try {
                // no sucesso a ação fecha a janela ou sai da página: continua travado
                await acao.executar(form, fundo);
            } catch (err) {
                enviando = false;
                liberar();
                fechar.disabled = false;
                campos.forEach(i => i.readOnly = false);
                erro.textContent = err.message;
            }
        };

        document.body.appendChild(fundo);
        (fundo.querySelector('input') || fechar).focus();
        return fundo;
    }

    // botões do perfil: ficam travados desde a confirmação até a resposta
    const emAndamento = new Set();
    async function umaVez(chave, btn, pergunta, texto, tarefa) {
        if (emAndamento.has(chave)) return;
        emAndamento.add(chave);
        let liberar;
        try {
            if (!await confirm(pergunta)) return;
            if (btn) liberar = ocupar(btn, texto);
            await tarefa();
        } catch (err) {
            alert(err.message);
        } finally {
            if (liberar) liberar();
            emAndamento.delete(chave);
        }
    }

    async function gerarCodigos(id, nome, btn) {
        await umaVez(`codigos:${id}`, btn, `Gerar 10 novos códigos para ${nome}? Os atuais deixam de valer.`, 'Gerando...', async () => {
            const d = await enviar(`/api/admin/2fa/gerar-backup-codes/${encodeURIComponent(id)}`);
            janela(`Códigos de backup de ${nome}`,
                `<p>Entregue à pessoa. Os códigos anteriores deixaram de valer.</p>
                 <pre>${d.backupCodes.map(esc).join('\n')}</pre>`);
        });
    }

    async function redefinir(id, nome, btn) {
        if (String(id) === String(eu().id)) return redefinirMeu();
        await umaVez(`redefinir:${id}`, btn, `Redefinir o autenticador de ${nome}? Confirme antes, pessoalmente, que o pedido é dessa pessoa.`, 'Redefinindo...', async () => {
            await enviar(`/api/auth/2fa/reset/${encodeURIComponent(id)}/aprovar`);
            alert('Autenticador redefinido. A pessoa deve entrar de novo.');
        });
    }

    function redefinirMeu() {
        janela('Redefinir meu autenticador',
            `<p>Confirme sua senha. Sua sessão será encerrada.</p>
             <input type="password" required autocomplete="current-password" placeholder="Sua senha" aria-label="Sua senha">`,
            {
                rotulo: 'Redefinir',
                ocupado: 'Redefinindo...',
                executar: async form => {
                    await enviar('/api/auth/2fa/reset/proprio', { senha: form.querySelector('input').value });
                    localStorage.removeItem('auth_token');
                    window.location.href = '/';
                }
            });
    }

    function cadastrarPerguntas() {
        janela('Perguntas de recuperação',
            `<p>Escolha perguntas cuja resposta só você sabe. Mínimo de 10 letras na pergunta e 4 na resposta.</p>
             ${[1, 2, 3].map(n => `<input data-p required placeholder="Pergunta ${n}" aria-label="Pergunta ${n}">
                <input data-r required type="password" autocomplete="off" placeholder="Resposta ${n}" aria-label="Resposta ${n}">`).join('')}
             <input data-s required type="password" autocomplete="current-password" placeholder="Sua senha" aria-label="Sua senha">`,
            {
                rotulo: 'Salvar',
                ocupado: 'Salvando...',
                executar: async (form, fundo) => {
                    const respostas = form.querySelectorAll('[data-r]');
                    await enviar('/api/auth/2fa/reset/perguntas', {
                        senha: form.querySelector('[data-s]').value,
                        itens: [...form.querySelectorAll('[data-p]')].map((p, i) => ({ pergunta: p.value, resposta: respostas[i].value }))
                    });
                    fundo.remove();
                    alert('Perguntas salvas.');
                }
            });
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

    document.addEventListener('click', e => {
        const b = e.target.closest('[data-2fa]');
        if (!b) return;
        const { id, nome } = b.dataset;
        if (b.dataset['2fa'] === 'perguntas') return cadastrarPerguntas();
        if (b.dataset['2fa'] === 'redefinir') return redefinir(id, nome, b);
        gerarCodigos(id, nome, b);
    });

    window.gerarCodigosBackupParaProfessor = gerarCodigos;
    window.Usuario2FA = { secao, redefinir };
})();