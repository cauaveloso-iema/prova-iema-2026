// ============================================================================
// MÓDULO ATUALIZAÇÃO DO APP ANDROID (ADMIN)
// Arquivo: frontend/js/admin/app-atualizacao-admin.js
// ============================================================================
(function () {
    'use strict';

    const esc = v => String(v ?? '').replace(/[&<>"']/g, c =>
        ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    const quando = d => d ? new Date(d).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' }) : 'nunca';

    const SITUACOES = {
        atualizado: ['Atualizado', 'check-circle', '#15803d', '#dcfce7'],
        clicou: ['Tocou em atualizar', 'download', '#1d4ed8', '#dbeafe'],
        desatualizado: ['Desatualizado', 'exclamation-circle', '#b45309', '#fef3c7'],
        sem_registro: ['Sem registro', 'question-circle', '#4b5563', '#f3f4f6']
    };
    const ORIGENS = { automatico: 'Automático', manual: 'Manual', lembrete: 'Lembrete' };

    async function api(url = '', metodo = 'GET', corpo) {
        const resp = await fetch(`/api/app/versao${url}`, {
            method: metodo,
            headers: {
                'Authorization': `Bearer ${localStorage.getItem('auth_token')}`,
                ...(corpo && { 'Content-Type': 'application/json' })
            },
            ...(corpo && { body: JSON.stringify(corpo) })
        });
        const data = await resp.json().catch(() => ({}));
        if (!resp.ok || data.success === false) throw new Error(data.error || `Erro HTTP ${resp.status}`);
        return data;
    }

    const CSS = `
    .av-fundo{position:fixed;inset:0;z-index:9000;background:rgba(15,23,42,.6);display:flex;align-items:center;justify-content:center;padding:16px}
    .av{background:#fff;color:#1f2937;width:100%;max-width:960px;height:min(720px,100%);border-radius:14px;display:flex;flex-direction:column;overflow:hidden;box-shadow:0 24px 60px rgba(0,0,0,.3)}
    .av *{box-sizing:border-box}
    .av-topo{display:flex;align-items:center;gap:14px;padding:18px 24px;background:#1a67d6;color:#fff}
    .av-topo h2{margin:0;font-size:18px;color:#fff}.av-topo p{margin:2px 0 0;font-size:13px;opacity:.85}
    .av-topo .av-versao{margin-left:auto;background:rgba(255,255,255,.18);border-radius:20px;padding:6px 14px;font-weight:700;font-size:13px;white-space:nowrap}
    .av-x{background:none;border:0;color:#fff;font-size:20px;cursor:pointer;padding:4px 8px}
    .av-abas{display:flex;gap:4px;padding:0 24px;border-bottom:1px solid #e5e7eb}
    .av-abas button{background:none;border:0;border-bottom:3px solid transparent;padding:13px 14px;font-weight:600;font-size:13px;color:#6b7280;cursor:pointer}
    .av-abas button[aria-selected=true]{color:#1a67d6;border-color:#1a67d6}
    .av-corpo{flex:1;overflow:auto;padding:20px 24px}
    .av-cartoes{display:grid;grid-template-columns:repeat(5,1fr);gap:10px}
    .av-cartao{border:1px solid #e5e7eb;border-radius:10px;background:#fff;padding:12px;text-align:left;cursor:pointer}
    .av-cartao[aria-pressed=true]{border-color:#1a67d6;box-shadow:0 0 0 1px #1a67d6}
    .av-cartao strong{display:block;font-size:24px;font-variant-numeric:tabular-nums;color:#111827}
    .av-cartao span{font-size:12px;color:#6b7280}
    .av-progresso{margin:16px 0;font-size:12px;color:#6b7280}
    .av-barra{height:8px;border-radius:8px;background:#e5e7eb;overflow:hidden;margin-top:6px}
    .av-barra div{height:100%;background:#16a34a;transition:width .4s}
    .av-acoes{display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-bottom:12px}
    .av-campo{width:100%;border:1px solid #d1d5db;border-radius:8px;padding:10px 12px;font:inherit;font-size:14px;background:#fff;margin:0}
    .av-acoes .av-campo{flex:1;width:auto;min-width:200px}
    .av-btn{border:1px solid #d1d5db;background:#fff;color:#374151;border-radius:8px;padding:10px 14px;font-weight:600;font-size:13px;cursor:pointer;display:inline-flex;gap:8px;align-items:center}
    .av-btn.primario{background:#1a67d6;border-color:#1a67d6;color:#fff}.av-btn:disabled{opacity:.55;cursor:default}
    .av-tabela{width:100%;border-collapse:collapse;font-size:13px}
    .av-tabela th{text-align:left;background:#f9fafb;color:#6b7280;padding:9px 10px;font-weight:600}
    .av-tabela td{border-top:1px solid #f0f1f3;padding:10px;vertical-align:middle}
    .av-tabela small{display:block;color:#6b7280;font-size:12px}
    .av-tag{display:inline-flex;gap:6px;align-items:center;border-radius:20px;padding:4px 10px;font-size:12px;font-weight:600;white-space:nowrap}
    .av-nota{font-size:12px;color:#6b7280;margin:12px 0 0}
    .av-erro{background:#fef2f2;color:#b91c1c;border-radius:8px;padding:10px 12px;font-size:13px;margin-bottom:14px}
    .av-form{display:grid;gap:16px;max-width:620px}
    .av-form label{display:grid;gap:6px;font-size:13px;font-weight:600;margin:0}
    .av-form label.av-opcao{display:flex;gap:12px;align-items:flex-start;border:1px solid #e5e7eb;border-radius:10px;padding:12px 14px;cursor:pointer}
    .av-form .av-opcao input{width:18px;height:18px;margin:1px 0 0;flex:none;accent-color:#1a67d6}
    .av-opcao small{display:block;font-weight:400;color:#6b7280;margin-top:2px}
    @media(max-width:700px){.av-fundo{padding:0}.av{height:100%;border-radius:0}.av-cartoes{grid-template-columns:repeat(2,1fr)}.av-corpo{padding:14px}.av-tabela{min-width:560px}.av-rolagem{overflow-x:auto}}
    `;

    const AppAtualizacaoModule = {

    async abrirModalAtualizacaoApp() {
        if (document.getElementById('avFundo')) return;
        if (!document.getElementById('av-estilos')) {
            document.head.insertAdjacentHTML('beforeend', `<style id="av-estilos">${CSS}</style>`);
        }
        this.av = { aba: 'aparelhos', filtro: 'todos', busca: '', aparelhos: null, app: null, erro: '' };
        document.body.insertAdjacentHTML('beforeend', `<div class="av-fundo" id="avFundo">
            <div class="av" role="dialog" aria-modal="true" aria-label="Atualização do app">
                <div class="av-topo"><i class="fas fa-mobile-alt fa-lg"></i>
                    <div><h2>Atualização do app</h2><p id="avResumo">Carregando…</p></div>
                    <span class="av-versao" id="avVersao">—</span>
                    <button class="av-x" aria-label="Fechar" onclick="admin.fecharAtualizacaoApp()"><i class="fas fa-times"></i></button>
                </div>
                <div class="av-abas" role="tablist">${[['aparelhos', 'Aparelhos'], ['publicar', 'Publicação'], ['historico', 'Histórico']]
                    .map(([id, n]) => `<button role="tab" data-aba="${id}" onclick="admin.abaAtualizacaoApp('${id}')">${n}</button>`).join('')}</div>
                <div class="av-corpo" id="avCorpo"><p class="av-nota">Carregando dados…</p></div>
            </div></div>`);
        await this.carregarAtualizacaoApp();
        // Atualiza a lista sozinho enquanto a janela estiver aberta
        this.avTimer = setInterval(() => this.carregarAtualizacaoApp(true), 30000);
    },

    fecharAtualizacaoApp() {
        clearInterval(this.avTimer);
        document.getElementById('avFundo')?.remove();
    },

    async carregarAtualizacaoApp(silencioso) {
        if (!document.getElementById('avFundo')) return clearInterval(this.avTimer);
        const [app, lista] = await Promise.allSettled([api('/admin'), api('/admin/aparelhos')]);
        if (!document.getElementById('avFundo')) return;
        if (app.status === 'fulfilled') this.av.app = app.value.app;
        if (lista.status === 'fulfilled') this.av.aparelhos = lista.value.aparelhos;
        this.av.erro = [app, lista].find(r => r.status === 'rejected')?.reason.message || '';

        const a = this.av.app;
        document.getElementById('avVersao').textContent = a?.versao ? `v${a.versao}` : 'Sem versão';
        document.getElementById('avResumo').textContent = a?.automatico
            ? `Detecção automática ligada. Drive verificado em ${quando(a.ultimaVerificacao)}.`
            : 'Detecção automática desligada.';
        // Não recria o formulário enquanto a pessoa digita
        if (silencioso && this.av.aba === 'publicar') return;
        if (silencioso && this.av.aba === 'aparelhos' && document.getElementById('avLista')) return this.listaAtualizacaoApp();
        this.abaAtualizacaoApp(this.av.aba);
    },

    abaAtualizacaoApp(aba) {
        this.av.aba = aba;
        document.querySelectorAll('[data-aba]').forEach(b => b.setAttribute('aria-selected', b.dataset.aba === aba));
        const app = this.av.app;
        const erro = [this.av.erro, app?.erro && `Verificação do Drive: ${app.erro}`].filter(Boolean)
            .map(e => `<div class="av-erro">${esc(e)}</div>`).join('');
        const corpo = document.getElementById('avCorpo');

        if (aba === 'aparelhos') {
            corpo.innerHTML = `${erro}
                <div class="av-cartoes" id="avCartoes"></div>
                <div class="av-progresso" id="avProgresso"></div>
                <div class="av-acoes">
                    <input class="av-campo" type="search" placeholder="Buscar por nome, e-mail ou modelo" aria-label="Buscar" value="${esc(this.av.busca)}"
                        oninput="admin.av.busca = this.value; admin.listaAtualizacaoApp()">
                    <button class="av-btn" onclick="admin.carregarAtualizacaoApp()"><i class="fas fa-sync-alt"></i>Atualizar lista</button>
                    <button class="av-btn primario" id="avLembrar" onclick="admin.lembrarPendentesApp()"><i class="fas fa-bell"></i>Lembrar pendentes</button>
                </div>
                <div class="av-rolagem" id="avLista"></div>
                <p class="av-nota">A situação é registrada quando a pessoa abre o app. "Sem registro" é quem ainda não abriu desde que o acompanhamento começou.</p>`;
            return this.listaAtualizacaoApp();
        }

        if (aba === 'publicar') {
            const opcao = (id, marcado, titulo, texto) => `<label class="av-opcao"><input type="checkbox" id="${id}" ${marcado ? 'checked' : ''}>
                <span>${titulo}<small>${texto}</small></span></label>`;
            corpo.innerHTML = `${erro}<form class="av-form" onsubmit="event.preventDefault(); admin.salvarAtualizacaoApp()">
                ${opcao('avAutomatico', app?.automatico, 'Detectar automaticamente', 'Lê o Version Name do APK no Drive e avisa os usuários.')}
                <label>Link do APK no Drive<input class="av-campo" id="avLink" type="url" required value="${esc(app?.link)}" placeholder="https://drive.google.com/file/d/..."></label>
                <label>Versão publicada<input class="av-campo" id="avNumero" inputmode="decimal" value="${esc(app?.versao)}" placeholder="Preenchida pela detecção automática"></label>
                <label>O que mudou<textarea class="av-campo" id="avNovidades" rows="3" maxlength="500" placeholder="Aparece na tela de atualização do app">${esc(app?.novidades)}</textarea></label>
                ${opcao('avObrigatoria', app?.obrigatoria, 'Atualização obrigatória', 'Esconde o botão "Depois".')}
                ${opcao('avAvisar', false, 'Avisar os usuários agora', 'Envia push e notificação interna ao salvar.')}
                <div class="av-acoes">
                    <button class="av-btn primario"><i class="fas fa-save"></i>Salvar</button>
                    ${app?.link ? '<button type="button" class="av-btn" onclick="admin.verificarDriveApp(this)"><i class="fas fa-search"></i>Verificar o Drive agora</button>' : ''}
                </div></form>`;
            return;
        }

        const historico = app?.historico?.length ? app.historico : [app?.ultimoAviso].filter(Boolean);
        corpo.innerHTML = `${erro}<div class="av-rolagem"><table class="av-tabela">
            <thead><tr><th>Data</th><th>Versão</th><th>Origem</th><th>Push</th><th>Internas</th><th>Observações</th></tr></thead>
            <tbody>${[...historico].reverse().map(h => `<tr><td>${quando(h.em)}</td><td><strong>${esc(h.versao)}</strong></td>
                <td>${esc(ORIGENS[h.origem] || '—')}</td><td>${esc(h.push)}</td><td>${esc(h.internas)}</td><td>${esc(h.erros?.join(' | ') || '—')}</td></tr>`).join('')
                || '<tr><td colspan="6">Nenhum aviso enviado ainda.</td></tr>'}</tbody></table></div>`;
    },

    listaAtualizacaoApp() {
        const todos = this.av.aparelhos;
        const lista = document.getElementById('avLista');
        if (!lista) return;
        if (!todos) return lista.innerHTML = '<p class="av-nota">Não foi possível carregar os aparelhos.</p>';

        const total = chave => chave === 'todos' ? todos.length : todos.filter(a => a.situacao === chave).length;
        document.getElementById('avCartoes').innerHTML = [['todos', 'Aparelhos Android'], ...Object.entries(SITUACOES).map(([k, v]) => [k, v[0]])]
            .map(([k, n]) => `<button class="av-cartao" aria-pressed="${this.av.filtro === k}" onclick="admin.av.filtro='${k}'; admin.listaAtualizacaoApp()">
                <strong>${total(k)}</strong><span>${n}</span></button>`).join('');
        const pct = todos.length ? Math.round(total('atualizado') / todos.length * 100) : 0;
        document.getElementById('avProgresso').innerHTML =
            `${pct}% dos aparelhos já estão na versão publicada<div class="av-barra"><div style="width:${pct}%"></div></div>`;
        document.getElementById('avLembrar').disabled = total('atualizado') === todos.length || !this.av.app?.versao;

        const termo = this.av.busca.trim().toLowerCase();
        const itens = todos.filter(a => (this.av.filtro === 'todos' || a.situacao === this.av.filtro) &&
            (!termo || `${a.nome} ${a.email} ${a.modelo}`.toLowerCase().includes(termo)))
            .sort((a, b) => new Date(b.vistoEm || b.ultimaAtividade || 0) - new Date(a.vistoEm || a.ultimaAtividade || 0));

        lista.innerHTML = `<table class="av-tabela">
            <thead><tr><th>Usuário</th><th>Aparelho</th><th>Versão</th><th>Situação</th><th>Último registro</th></tr></thead>
            <tbody>${itens.map(a => {
                const [nome, icone, cor, fundo] = SITUACOES[a.situacao];
                const perfil = a.perfil && (this.getRoleLabelVincular?.(a.perfil) || a.perfil);
                return `<tr>
                    <td>${a.nome ? `<strong>${esc(a.nome)}</strong><small>${esc([a.email, perfil].filter(Boolean).join(' · '))}</small>` : '<small>Sem usuário vinculado</small>'}</td>
                    <td>${esc(a.modelo || 'Android')}<small>${a.android ? `Android ${esc(a.android)}` : ''}</small></td>
                    <td>${esc(a.versao || '—')}</td>
                    <td><span class="av-tag" style="color:${cor};background:${fundo}"><i class="fas fa-${icone}"></i>${nome}</span>
                        ${a.cliqueEm && a.situacao === 'clicou' ? `<small>${quando(a.cliqueEm)}</small>` : ''}</td>
                    <td>${a.vistoEm ? quando(a.vistoEm) : `<small>Atividade: ${quando(a.ultimaAtividade)}</small>`}</td>
                </tr>`;
            }).join('') || '<tr><td colspan="5">Nenhum aparelho neste filtro.</td></tr>'}</tbody></table>`;
    },

    // Usa a confirmação do painel, por cima desta janela, e só segue com um "sim" explícito
    async confirmarAtualizacaoApp(titulo, mensagem) {
        const modal = document.getElementById('confirmModal');
        if (modal) modal.style.zIndex = '100000';
        return await this.confirmar(titulo, mensagem) === true;
    },

    async salvarAtualizacaoApp() {
        const campo = id => document.getElementById(id);
        const dados = {
            versao: campo('avNumero').value.trim(),
            link: campo('avLink').value.trim(),
            novidades: campo('avNovidades').value.trim(),
            obrigatoria: campo('avObrigatoria').checked,
            automatico: campo('avAutomatico').checked,
            avisar: campo('avAvisar').checked
        };
        if (dados.avisar && !await this.confirmarAtualizacaoApp('Avisar usuários',
            `Avisar agora todos os aparelhos Android sobre a versão <strong>${esc(dados.versao)}</strong>?`)) return;
        try {
            await api('', 'PUT', dados);
            this.showToast('Atualização do app salva', 'success');
            this.av.aba = 'aparelhos';
            await this.carregarAtualizacaoApp();
        } catch (error) {
            this.showToast(error.message, 'error');
        }
    },

    async verificarDriveApp(botao) {
        botao.disabled = true;
        try {
            const { resultado } = await api('/verificar', 'POST');
            this.showToast(resultado.mensagem, resultado.falhou ? 'error' : 'success');
            await this.carregarAtualizacaoApp();
        } catch (error) {
            this.showToast(error.message, 'error');
        } finally {
            botao.disabled = false;
        }
    },

    async lembrarPendentesApp() {
        const n = this.av.aparelhos.filter(a => a.situacao !== 'atualizado').length;
        if (!await this.confirmarAtualizacaoApp('Lembrar pendentes',
            `Enviar lembrete para <strong>${n}</strong> aparelho(s) que ainda não atualizaram?`)) return;
        const botao = document.getElementById('avLembrar');
        botao.disabled = true;
        try {
            const { aviso } = await api('/lembrar', 'POST');
            this.showToast(`Lembrete: ${aviso.push} push e ${aviso.internas} internas. ${aviso.erros.join(' | ')}`,
                aviso.erros.length ? 'error' : 'success');
            await this.carregarAtualizacaoApp();
        } catch (error) {
            this.showToast(error.message, 'error');
            botao.disabled = false;
        }
    }
    };

    let tentativas = 0;
    (function anexar() {
        if (window.admin) Object.assign(window.admin, AppAtualizacaoModule);
        else if (++tentativas <= 20) setTimeout(anexar, 100);
    })();
})();