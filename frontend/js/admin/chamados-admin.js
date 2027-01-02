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
    const el = id => document.getElementById(id);
    const data = d => new Date(d).toLocaleString('pt-BR');
    const caixa = 'border:1px solid #cbd5e1;border-radius:10px;padding:10px;font:inherit';

    async function atualizar() {
        try { ({ chamados, totais } = await api()); desenhar(); }
        catch (e) { if (el('chLista')) el('chLista').textContent = e.message; }
    }

    function desenhar() {
        if (!el('chLista')) return;
        el('chFiltros').innerHTML = [['', 'Todos'], ...Object.entries(STATUS)].map(([k, n]) =>
            `<button data-f="${k}" style="flex:1 1 140px;border:2px solid ${filtro === k ? '#2563eb' : '#e2e8f0'};border-radius:14px;padding:14px;background:#fff;color:#0f172a;cursor:pointer;text-align:left"><b style="font-size:26px;display:block">${k ? totais[k] || 0 : Object.values(totais).reduce((a, b) => a + b, 0)}</b>${n}</button>`).join('');
        const visiveis = chamados.filter(c => (!filtro || c.status === filtro) && (!perfil || c.perfil === perfil) && (!origem || sistema(c) === origem) &&
            `${c.protocolo} ${c.nome} ${c.telefone} ${c.email || ''}`.toLowerCase().includes(busca));
        el('chLista').innerHTML = visiveis.map(c => `<button data-id="${c._id}" style="${caixa};display:block;width:100%;margin-bottom:8px;text-align:left;cursor:pointer;${c._id === selecionado ? 'border-color:#2563eb' : ''}">
            <b>${c.naoLidoEquipe ? '🔴 ' : ''}${esc(c.nome)}</b> — ${STATUS[c.status]}<br>${selo(c)}<br><small>${c.protocolo} | ${esc(c.categoria)}${c.tema ? ': ' + esc(c.tema) : ''} | ${esc(c.perfil)}${c.prioridade === 'alta' ? ' | ⚠️ alta' : ''}<br>${data(c.updatedAt)}</small></button>`).join('') || 'Nenhum chamado encontrado.';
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

    function abrir() {
        const c = chamados.find(x => x._id === selecionado);
        if (!c) return;
        el('chDetalhe').innerHTML = `<h3>${c.protocolo} — ${esc(c.nome)}</h3>
            <p style="margin:0 0 10px">${selo(c)}</p>
            <dl style="display:grid;grid-template-columns:auto 1fr;gap:4px 14px">${[['Sistema', NOMES[sistema(c)]], ['Perfil', c.perfil], ['Assunto', c.categoria], ['Tema', c.tema], ['Turma', c.turma], ['Curso', c.curso], ['Telefone', c.telefone], ['E-mail', c.email], ['Página', c.pagina], ['Aberto em', data(c.createdAt)]].filter(x => x[1]).map(([k, v]) => `<dt><b>${k}</b></dt><dd style="margin:0">${esc(v)}</dd>`).join('')}</dl>
            ${c.mensagens.map(m => `<div style="${caixa};margin-bottom:8px;white-space:pre-wrap;overflow-wrap:anywhere;${m.autor === 'equipe' ? 'background:#dbeafe;color:#0f172a' : ''}"><small>${esc(m.nome || (m.autor === 'equipe' ? 'Suporte' : ''))}, ${data(m.data)}</small><br>${esc(m.texto)}${anexosDe(m)}</div>`).join('')}
            <textarea id="chResposta" rows="3" maxlength="1000" placeholder="Resposta ao usuário" style="${caixa};width:100%;box-sizing:border-box"></textarea>
            <label style="display:block;margin:6px 0">Anexos (opcional, até 3 de 5 MB)<br><input id="chArquivos" type="file" multiple accept=".jpg,.jpeg,.png,.webp,.pdf,.doc,.docx"></label>
            <select id="chStatus" style="${caixa}">${Object.entries(STATUS).map(([k, n]) => `<option value="${k}" ${k === (c.status === 'aberto' ? 'em_andamento' : c.status) ? 'selected' : ''}>${n}</option>`).join('')}</select>
            <select id="chPrioridade" aria-label="Prioridade" style="${caixa}">${['baixa', 'normal', 'alta'].map(p => `<option value="${p}" ${p === c.prioridade ? 'selected' : ''}>Prioridade ${p}</option>`).join('')}</select>
            <button id="chSalvar" style="${caixa};background:#2563eb;color:#fff;cursor:pointer">Salvar</button> <span id="chErro" role="status"></span>`;
        el('chDetalhe').querySelectorAll('[data-anexo]').forEach(a => a.onclick = e => { e.preventDefault(); baixar(c._id, a); });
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
            el('contentArea').innerHTML = `<div style="padding:24px"><h1>Chamados</h1>
                <div id="chFiltros" style="display:flex;gap:8px;flex-wrap:wrap;margin:12px 0"></div>
                <select id="chSistema" aria-label="Sistema" style="${caixa};margin-bottom:8px"><option value="">Todos os sistemas</option>${Object.entries(NOMES).map(([k, n]) => `<option value="${k}">${n}</option>`).join('')}</select>
                <select id="chPerfil" aria-label="Perfil" style="${caixa};margin-bottom:8px"></select>
                <input id="chBusca" placeholder="Buscar por protocolo, nome, telefone ou e-mail" style="${caixa};width:100%;box-sizing:border-box;margin-bottom:12px">
                <div style="display:flex;gap:20px;flex-wrap:wrap;align-items:flex-start"><div id="chLista" style="flex:1 1 260px">Carregando...</div><div id="chDetalhe" style="flex:2 1 320px"></div></div></div>`;
            busca = ''; origem = '';
            el('chSistema').onchange = e => { origem = e.target.value; desenhar(); };
            el('chBusca').oninput = e => { busca = e.target.value.toLowerCase(); desenhar(); };
            el('chFiltros').onclick = e => { const b = e.target.closest('[data-f]'); if (b) { filtro = b.dataset.f; desenhar(); } };
            el('chLista').onclick = e => { const b = e.target.closest('[data-id]'); if (b) { selecionado = b.dataset.id; desenhar(); abrir(); } };
            clearInterval(timer);
            // Atualiza só a lista, sem apagar o que está sendo digitado
            timer = setInterval(() => el('chLista') ? atualizar() : clearInterval(timer), 30000);
            await atualizar();
            perfil = '';
            if (!el('chPerfil')) return;
            el('chPerfil').innerHTML = '<option value="">Todos os perfis</option>' + [...new Set(chamados.map(c => c.perfil))].map(p => `<option>${esc(p)}</option>`).join('');
            el('chPerfil').onchange = e => { perfil = e.target.value; desenhar(); };
        }
    };
})();