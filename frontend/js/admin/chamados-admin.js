// Módulo Chamados do painel admin
(function () {
    const STATUS = { aberto: 'Aberto', em_andamento: 'Em andamento', resolvido: 'Resolvido' };
    const esc = v => String(v ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
    const api = async (caminho = '', corpo) => {
        const r = await fetch('/api/ajuda/admin' + caminho, {
            method: corpo ? 'PATCH' : 'GET',
            headers: { ...(!(corpo instanceof FormData) && { 'Content-Type': 'application/json' }), Authorization: 'Bearer ' + localStorage.getItem('auth_token') },
            body: corpo instanceof FormData ? corpo : corpo && JSON.stringify(corpo)
        });
        const d = await r.json();
        if (!r.ok) throw new Error(d.error);
        return d;
    };
    // Eventos e Inscrições são outros sistemas: identificados pela página de origem
    const sistema = c => /^Sistema de (Eventos|Inscrições)/.exec(c.pagina || '')?.[1] ||
        (/Socioeconômica|Gestão de Inscrições|Biometria/.test(c.pagina) ? 'Inscrições' : /Eventos|Avaliador|Coordenador|Minhas Inscrições/.test(c.pagina) ? 'Eventos' : 'Portal');
    const NOMES = { Portal: 'Portal EducaPleno', Eventos: 'Sistema de Eventos', 'Inscrições': 'Sistema de Inscrições' };
    const COR = { Portal: '#475569', Eventos: '#7c3aed', 'Inscrições': '#047857' };
    const selo = c => `<span style="display:inline-block;padding:2px 10px;border-radius:50px;font-size:12px;font-weight:700;color:#fff;background:${COR[sistema(c)]}">${NOMES[sistema(c)]}</span>`;
    let origem = '', perfil = '', chamados = [], totais = {}, filtro = '', busca = '', selecionado = null, timer;
    let pagina = 1, paginas = 1, total = 0, perfis = [], pedido = 0, espera;
    const el = id => document.getElementById(id);
    const data = d => new Date(d).toLocaleString('pt-BR');

    async function atualizar() {
        const meu = ++pedido;
        try {
            const d = await api('?' + new URLSearchParams({ pagina, status: filtro, perfil, sistema: origem, busca }));
            if (meu !== pedido) return; // chegou uma resposta antiga
            ({ chamados, totais, pagina, paginas, total, perfis } = d);
            desenhar();
        } catch (e) { if (meu === pedido && el('chLista')) el('chLista').textContent = e.message; }
    }
    // Novo filtro ou busca começa na primeira página
    const filtrar = () => { pagina = 1; atualizar(); };

    function desenhar() {
        if (!el('chLista')) return;
        el('chPerfil').innerHTML = '<option value="">Todos os perfis</option>' + perfis.filter(Boolean).map(p => `<option ${p === perfil ? 'selected' : ''}>${esc(p)}</option>`).join('');
        el('chFiltros').innerHTML = [['', 'Todos'], ...Object.entries(STATUS)].map(([k, n]) =>
            `<button data-f="${k}" aria-pressed="${filtro === k}"><b>${k ? totais[k] || 0 : Object.values(totais).reduce((a, b) => a + b, 0)}</b>${n}</button>`).join('');
        el('chLista').innerHTML = chamados.map(c => `<button class="item ${c.status}" data-id="${c._id}" aria-current="${c._id === selecionado}">
            <span class="linha"><b>${c.naoLidoEquipe ? '<i class="novo" title="Não lido"></i>' : ''}${esc(c.nome)}</b><span class="st ${c.status}">${STATUS[c.status]}</span></span>
            <span>${esc(c.categoria)}${c.tema ? ': ' + esc(c.tema) : ''}</span>
            <span class="linha">${selo(c)}${c.prioridade === 'alta' ? '<span class="st aberto">Prioridade alta</span>' : ''}</span>
            <small>${c.protocolo}, ${esc(c.perfil)}, atualizado em ${data(c.updatedAt)}</small></button>`).join('') || '<p class="vazio">Nenhum chamado encontrado. Ajuste os filtros ou a busca.</p>';
        if (paginas > 1) el('chLista').insertAdjacentHTML('beforeend', `<nav class="paginas" aria-label="Páginas">
            <button type="button" class="campo" data-pg="${pagina - 1}" ${pagina === 1 ? 'disabled' : ''}>Anterior</button>
            <small>Página ${pagina} de ${paginas} (${total} chamados)</small>
            <button type="button" class="campo" data-pg="${pagina + 1}" ${pagina === paginas ? 'disabled' : ''}>Próxima</button></nav>`);
    }

    const anexosDe = m => (m.anexos || []).map(a => new Date(a.expiraEm) < new Date()
        ? `<br><small>📎 ${esc(a.nome)} (expirado)</small>`
        : `<br><a href="#" data-anexo="${a.id}" data-nome="${esc(a.nome)}">📎 ${esc(a.nome)}</a> <small>apagado em ${new Date(a.expiraEm).toLocaleDateString('pt-BR')}</small>`).join('');
    async function baixar(chamadoId, link) {
        const r = await fetch(`/api/ajuda/admin/${chamadoId}/anexos/${link.dataset.anexo}`, { headers: { Authorization: 'Bearer ' + localStorage.getItem('auth_token') } });
        if (!r.ok) { el('chErro').textContent = 'Arquivo não encontrado ou já expirado.'; return; }
        const url = URL.createObjectURL(await r.blob());
        Object.assign(document.createElement('a'), { href: url, download: link.dataset.nome }).click();
        setTimeout(() => URL.revokeObjectURL(url), 60000);
    }

    async function abrir() {
        const id = selecionado;
        if (!id) return;
        let c;
        try { c = await api('/' + id); }
        catch (e) { if (id === selecionado && el('chDetalhe')) el('chDetalhe').textContent = e.message; return; }
        // Outro chamado foi escolhido enquanto este carregava
        if (id !== selecionado || !el('chDetalhe')) return;
        el('chDetalhe').innerHTML = `<header><div><h2>${esc(c.nome)}</h2><small>Protocolo ${c.protocolo}</small></div><span class="st ${c.status}">${STATUS[c.status]}</span></header>
            <dl>${[['Sistema', NOMES[sistema(c)]], ['Perfil', c.perfil], ['Assunto', c.categoria], ['Tema', c.tema], ['Turma', c.turma], ['Curso', c.curso], ['Telefone', c.telefone], ['E-mail', c.email], ['Página', c.pagina], ['Aberto em', data(c.createdAt)]].filter(x => x[1]).map(([k, v]) => `<div><dt>${k}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>
            <div class="conversa">${c.mensagens.map(m => `<div class="msg ${m.autor === 'equipe' ? 'equipe' : ''}"><small>${esc(m.nome || (m.autor === 'equipe' ? 'Suporte' : ''))}, ${data(m.data)}</small><br>${esc(m.texto)}${anexosDe(m)}</div>`).join('')}</div>
            <textarea id="chResposta" rows="4" maxlength="1000" aria-label="Resposta ao usuário" placeholder="Escreva a resposta ao usuário" class="campo"></textarea>
            <label>Anexos (opcional, até 3 de 5 MB)<br><input id="chArquivos" type="file" multiple accept=".jpg,.jpeg,.png,.webp,.pdf,.doc,.docx"></label>
            <footer><select id="chStatus" aria-label="Situação" class="campo">${Object.entries(STATUS).map(([k, n]) => `<option value="${k}" ${k === (c.status === 'aberto' ? 'em_andamento' : c.status) ? 'selected' : ''}>${n}</option>`).join('')}</select>
            <select id="chPrioridade" aria-label="Prioridade" class="campo">${['baixa', 'normal', 'alta'].map(p => `<option value="${p}" ${p === c.prioridade ? 'selected' : ''}>Prioridade ${p}</option>`).join('')}</select>
            ${c.status === 'resolvido' ? '<button id="chExcluir" type="button">Excluir chamado</button>' : ''}<span id="chErro" role="status"></span><button id="chSalvar">Salvar chamado</button></footer>`;
        el('chDetalhe').querySelectorAll('[data-anexo]').forEach(a => a.onclick = e => { e.preventDefault(); baixar(c._id, a); });
        if (el('chExcluir')) el('chExcluir').onclick = async () => {
            if (!confirm(`Excluir o chamado ${c.protocolo}? A conversa e os anexos serão apagados. Não é possível desfazer.`)) return;
            el('chExcluir').disabled = true;
            try {
                const r = await fetch('/api/ajuda/admin/' + c._id, { method: 'DELETE', headers: { Authorization: 'Bearer ' + localStorage.getItem('auth_token') } });
                const d = await r.json();
                if (!r.ok) throw new Error(d.error);
                selecionado = null;
                el('chDetalhe').innerHTML = '<small role="status">Chamado excluído.</small>';
                await atualizar();
            } catch (e) { el('chErro').textContent = e.message; el('chExcluir').disabled = false; }
        };
        el('chSalvar').onclick = async () => {
            el('chSalvar').disabled = true;
            try {
                const dados = { resposta: el('chResposta').value, status: el('chStatus').value, prioridade: el('chPrioridade').value };
                const arquivos = [...el('chArquivos').files];
                let envio = dados;
                if (arquivos.length) {
                    envio = new FormData();
                    Object.entries(dados).forEach(([k, v]) => envio.append(k, v));
                    arquivos.forEach(f => envio.append('arquivos', f));
                }
                await api('/' + c._id, envio);
                await atualizar();
                abrir();
            } catch (e) { el('chErro').textContent = e.message; el('chSalvar').disabled = false; }
        };
    }

    window.ChamadosAdmin = {
        async carregar() {
            selecionado = null;
            if (!el('chEstilo')) document.head.insertAdjacentHTML('beforeend', `<style id="chEstilo">
.chm{padding:24px;color:#0f172a}.chm h1{margin:0 0 16px}
.chm #chFiltros{display:flex;flex-wrap:wrap;gap:8px;margin-bottom:12px}
.chm #chFiltros button{flex:1 1 130px;padding:12px 14px;border:1px solid #e2e8f0;border-radius:10px;background:#fff;color:#475569;text-align:left;cursor:pointer}
.chm #chFiltros b{display:block;font-size:24px;color:#0f172a}.chm #chFiltros [aria-pressed=true]{border-color:#2563eb;box-shadow:inset 0 -3px #2563eb}
.chm .barra{display:flex;flex-wrap:wrap;gap:8px;margin-bottom:16px}.chm .barra input{flex:1 1 260px}
.chm .campo{padding:10px 12px;border:1px solid #cbd5e1;border-radius:8px;background:#fff;color:#0f172a;font:inherit}
.chm .paineis{display:flex;flex-wrap:wrap;gap:16px;align-items:flex-start}
.chm #chLista{flex:1 1 280px;max-height:75vh;overflow:auto}.chm #chDetalhe{flex:2 1 340px;min-width:0;padding:20px;border:1px solid #e2e8f0;border-radius:12px;background:#fff;color:#0f172a}
.chm .item{display:grid;gap:4px;width:100%;margin-bottom:8px;padding:12px 14px;border:1px solid #e2e8f0;border-left:4px solid #dc2626;border-radius:8px;background:#fff;color:#0f172a;text-align:left;cursor:pointer}
.chm .item.em_andamento{border-left-color:#d97706}.chm .item.resolvido{border-left-color:#16a34a}.chm .item[aria-current=true]{background:#eff6ff;outline:2px solid #2563eb}
.chm .linha,.chm header{display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:8px}.chm small{color:#64748b}
.chm .novo{display:inline-block;width:8px;height:8px;margin-right:6px;border-radius:50%;background:#dc2626}
.chm .st{padding:2px 10px;border-radius:20px;font-size:12px;font-weight:700;background:#fee2e2;color:#991b1b}.chm .st.em_andamento{background:#fef3c7;color:#92400e}.chm .st.resolvido{background:#dcfce7;color:#166534}
.chm h2{margin:0;font-size:20px}.chm dl{display:grid;grid-template-columns:repeat(auto-fill,minmax(170px,1fr));gap:12px;margin:16px 0;padding:14px 0;border-block:1px solid #e2e8f0}
.chm dt{font-size:12px;color:#64748b}.chm dd{margin:0;overflow-wrap:anywhere}
.chm .msg{max-width:85%;margin:0 15% 8px 0;padding:10px 12px;border:1px solid #e2e8f0;border-radius:10px;background:#f8fafc;white-space:pre-wrap;overflow-wrap:anywhere}.chm .msg.equipe{margin:0 0 8px auto;background:#eff6ff;border-color:#bfdbfe}
.chm textarea{width:100%;box-sizing:border-box;margin:8px 0}.chm footer{display:flex;flex-wrap:wrap;align-items:center;gap:8px;margin-top:12px}
.chm #chSalvar{margin-left:auto;padding:11px 22px;border:0;border-radius:8px;background:#2563eb;color:#fff;font-weight:700;cursor:pointer}.chm #chSalvar:disabled{opacity:.6}.chm #chExcluir{padding:10px 16px;border:1px solid #fca5a5;border-radius:8px;background:#fff;color:#b91c1c;cursor:pointer}
.chm .paginas{display:flex;justify-content:space-between;align-items:center;gap:8px}.chm .paginas button{cursor:pointer}.chm .paginas button:disabled{opacity:.5;cursor:default}
</style>`);
            el('contentArea').innerHTML = `<div class="chm"><h1>Chamados</h1>
                <div id="chFiltros"></div>
                <div class="barra"><input id="chBusca" class="campo" aria-label="Buscar" placeholder="Buscar por protocolo, nome, telefone ou e-mail">
                <select id="chSistema" aria-label="Sistema" class="campo"><option value="">Todos os sistemas</option>${Object.entries(NOMES).map(([k, n]) => `<option value="${k}">${n}</option>`).join('')}</select>
                <select id="chPerfil" aria-label="Perfil" class="campo"><option value="">Todos os perfis</option></select></div>
                <div class="paineis"><div id="chLista">Carregando...</div><div id="chDetalhe"><small>Selecione um chamado na lista para ver a conversa e responder.</small></div></div></div>`;
            busca = ''; origem = ''; perfil = ''; pagina = 1;
            el('chSistema').onchange = e => { origem = e.target.value; filtrar(); };
            el('chPerfil').onchange = e => { perfil = e.target.value; filtrar(); };
            el('chBusca').oninput = e => { busca = e.target.value.trim(); clearTimeout(espera); espera = setTimeout(filtrar, 400); };
            el('chFiltros').onclick = e => { const b = e.target.closest('[data-f]'); if (b) { filtro = b.dataset.f; filtrar(); } };
            el('chLista').onclick = e => { const p = e.target.closest('[data-pg]'); if (p) { pagina = +p.dataset.pg; el('chLista').scrollTop = 0; atualizar(); return; } const b = e.target.closest('[data-id]'); if (b) { selecionado = b.dataset.id; desenhar(); el('chDetalhe').innerHTML = '<small>Carregando conversa...</small>'; abrir(); } };
            clearInterval(timer);
            // Atualiza só a lista, sem apagar o que está sendo digitado
            timer = setInterval(() => el('chLista') ? atualizar() : clearInterval(timer), 30000);
            await atualizar();
        }
    };
})();