// Páginas de gestão da Central. Usa $, esc, api, toast e tabela de instituicoes.html
(() => {
document.head.insertAdjacentHTML('beforeend', `<style>
.gh{display:flex;gap:16px;align-items:center;padding:22px;border-radius:16px;color:#fff;background:linear-gradient(120deg,#151a2d,#2563eb);margin-bottom:16px}.gh>i{font-size:1.5rem;background:#ffffff26;padding:14px;border-radius:12px}.gh h1{margin:0;color:#fff}.gh p{margin:4px 0 0;opacity:.85}
#g form:not(.card),.filtro{display:flex;flex-wrap:wrap;gap:10px;align-items:center;background:#fff;border:1px solid var(--linha);border-radius:12px;padding:12px;margin:0 0 14px}
#g input:not([type=checkbox]),#g select,#g textarea,#esc{font:inherit;padding:10px 12px;border:1px solid #cbd2e0;border-radius:9px;background:#fff;max-width:100%}#g textarea{width:100%;box-sizing:border-box}
#g .card{padding:22px;margin-bottom:14px}#g fieldset{border:1px solid var(--linha);border-radius:10px;display:flex;flex-wrap:wrap;gap:8px 20px;margin:0 0 14px;padding:12px}
#g .tab{background:#fff;border:1px solid var(--linha);border-radius:12px;overflow:auto}#g table{width:100%;border-collapse:collapse}#g th{background:var(--claro);text-align:left}#g th,#g td{padding:12px;border-bottom:1px solid var(--linha)}#g tr:hover td{background:#f8faff}
.nk{display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:12px;margin-bottom:14px}.nk div{background:#fff;border:1px solid var(--linha);border-left:4px solid var(--azul);border-radius:12px;padding:14px}.nk b{display:block;font-size:1.7rem}
.tag{display:inline-block;padding:3px 10px;border-radius:99px;font-size:.8rem;font-weight:600;background:var(--claro);color:var(--azul)}.tag.ok{background:#e3f5ea;color:var(--ok)}.tag.al{background:#fdeedd;color:var(--alerta)}
.mg{display:grid;grid-template-columns:repeat(auto-fill,minmax(250px,1fr));gap:12px;margin-bottom:14px}.mc{background:#fff;border:1px solid var(--linha);border-top:4px solid var(--ok);border-radius:12px;padding:16px}.mc.on{border-top-color:#d9480f;background:#fff8f2}.mc.ag{border-top-color:#e8a317}
.rel{font-size:1.9rem;font-weight:700;font-variant-numeric:tabular-nums;margin:8px 0 2px}
</style>`);
const kpis = l => `<div class="nk">${l.map(([t, v]) => `<div><b>${v}</b>${t}</div>`).join('')}</div>`;
const tag = (t, c = '') => `<span class="tag ${c}">${esc(t)}</span>`;
const INFO = { chamados: ['headset', 'Atenda os pedidos de ajuda de todas as escolas.'], comunicados: ['bullhorn', 'Avise a rede, uma escola ou um perfil.'], contas: ['user-shield', 'Desbloqueie e proteja o acesso dos usuários.'], auditoria: ['clipboard-list', 'Veja quem fez o quê e quando.'], lgpd: ['scale-balanced', 'Acompanhe os pedidos dos titulares.'], uso: ['chart-column', 'Acompanhe a atividade de cada escola.'], manutencao: ['screwdriver-wrench', 'Ligue, agende e acompanhe ao vivo, escola por escola.'] };
const T = { chamados: 'Chamados', comunicados: 'Comunicados', contas: 'Contas', auditoria: 'Auditoria', lgpd: 'Pedidos de LGPD', uso: 'Uso do sistema', manutencao: 'Manutenção' };
let escolas = [], escola = '';
const nomeEscola = id => escolas.find(e => e._id === String(id))?.nome || 'Sem escola';
const data = v => v ? new Date(v).toLocaleString('pt-BR') : '';
const corpo = h => { $('#g').innerHTML = h; };
const vazio = m => `<div class="card"><p>${m}</p></div>`;
const lista = (cab, l) => l.length ? tabela(cab, l) : vazio('Nenhum registro com esse filtro.');
const opcoes = (l, sel) => l.map(([v, t]) => `<option value="${esc(v)}" ${v === sel ? 'selected' : ''}>${esc(t)}</option>`).join('');
const marcas = () => `<fieldset><legend>Instituições (nenhuma marcada = todo o sistema)</legend>${escolas.map(e => `<label class="c"><input type="checkbox" name="e" value="${e._id}"> ${esc(e.nome)}</label>`).join('')}</fieldset>`;
const marcadas = f => [...f.querySelectorAll('[name=e]:checked')].map(c => c.value);
const alvo = ids => ids.length ? ids.map(nomeEscola).join(', ') : 'TODAS as instituições';
// reaproveita as rotas que já existem, escolhendo a escola pelo cabeçalho
async function req(url, { method = 'GET', body, em = escola, blob } = {}) {
    const r = await fetch(url, { method, body: body && JSON.stringify(body), headers: { Authorization: 'Bearer ' + localStorage.getItem('auth_token'), 'Content-Type': 'application/json', 'x-instituicao': em || 'todas' } });
    if (blob && r.ok) return r.blob();
    const j = await r.json().catch(() => null);
    if (!r.ok || !j) { toast(j?.error || 'Não foi possível concluir (erro ' + r.status + ').', 1); throw new Error(url); }
    return j;
}

const P = {
    async chamados(pagina = 1, status = '') {
        const d = await req(`/api/ajuda/admin?pagina=${pagina}&status=${status}`);
        const n = d.totais || {};
        corpo(kpis([['Abertos', n.aberto || 0], ['Em andamento', n.em_andamento || 0], ['Resolvidos', n.resolvido || 0]]) + `<p class="filtro"><select id="st" aria-label="Situação">${opcoes([['', 'Todas as situações'], ['aberto', 'Abertos'], ['em_andamento', 'Em andamento'], ['resolvido', 'Resolvidos']], status)}</select> ${d.total} chamado(s)</p>` +
            lista(['Protocolo', 'Instituição', 'Solicitante', 'Assunto', 'Situação', 'Atualizado', ''], d.chamados.map(c => `<tr><td>${esc(c.protocolo)}</td><td>${esc(nomeEscola(c.instituicao))}</td><td>${esc(c.nome)}</td><td>${esc(c.tema || c.categoria)}</td><td>${tag(c.status.replace('_', ' '), { aberto: 'al', resolvido: 'ok' }[c.status])}</td><td>${data(c.updatedAt)}</td><td><button data-id="${c._id}" data-em="${c.instituicao || ''}">Abrir</button></td></tr>`)) +
            `<p class="linha">${pagina > 1 ? '<button id="ant">Anterior</button>' : ''}Página ${d.pagina} de ${d.paginas}${pagina < d.paginas ? '<button id="prox">Próxima</button>' : ''}</p>`);
        $('#st').onchange = e => P.chamados(1, e.target.value);
        if ($('#ant')) $('#ant').onclick = () => P.chamados(pagina - 1, status);
        if ($('#prox')) $('#prox').onclick = () => P.chamados(pagina + 1, status);
        $('#g').querySelectorAll('[data-id]').forEach(b => b.onclick = () => P.chamado(b.dataset.id, b.dataset.em));
    },
    async chamado(id, em) {
        const c = await req('/api/ajuda/admin/' + id, { em });
        corpo(`<div class="card"><h3>${esc(c.protocolo)}: ${esc(c.tema || c.categoria)}</h3><p>${esc(c.nome)}, ${esc(nomeEscola(em))}</p>${(c.mensagens || []).map(m => `<p><b>${esc(m.nome || m.autor)}</b> (${data(m.data)})<br>${esc(m.texto)}${m.anexos?.length ? `<br><small>${m.anexos.length} anexo(s): abra pelo painel da escola</small>` : ''}</p>`).join('')}
        <form id="fr"><label class="campo">Resposta<textarea name="resposta" maxlength="1000" rows="4"></textarea></label><label class="campo">Situação<select name="status">${opcoes([['aberto', 'Aberto'], ['em_andamento', 'Em andamento'], ['resolvido', 'Resolvido']], c.status)}</select></label><button class="p">Salvar</button> <button type="button" id="voltar">Voltar</button></form></div>`);
        $('#voltar').onclick = () => P.chamados();
        $('#fr').onsubmit = async e => {
            e.preventDefault(); e.submitter.disabled = true;
            const body = Object.fromEntries(new FormData(e.target));
            if (body.resposta && body.status === 'aberto') body.status = 'em_andamento';
            try { await req('/api/ajuda/admin/' + id, { method: 'PATCH', body, em }); toast('Chamado salvo.'); P.chamado(id, em); } finally { e.submitter.disabled = false; }
        };
    },
    comunicados() {
        corpo(`<form id="fc" class="card">${marcas()}<label class="campo">Quem recebe<select name="perfil">${opcoes([['', 'Todos os perfis'], ['admin', 'Administradores'], ['professor', 'Professores'], ['aluno', 'Alunos']], '')}</select></label><label class="campo">Título<input name="titulo" maxlength="120" required></label><label class="campo">Mensagem<textarea name="mensagem" rows="5" maxlength="1000" required></textarea></label><button class="p">Enviar comunicado</button></form>`);
        $('#fc').onsubmit = async e => {
            e.preventDefault(); const f = e.target, body = { ...Object.fromEntries(new FormData(f)), escolas: marcadas(f) };
            e.submitter.disabled = true;
            try {
                const { total } = await api('/comunicados', 'POST', { ...body, simular: true });
                if (!total) return toast('Nenhuma pessoa nesse filtro.', 1);
                if (!confirm(`Enviar para ${total} pessoa(s) em ${alvo(body.escolas)}?`)) return;
                await api('/comunicados', 'POST', body); toast('Comunicado enviado.'); f.reset();
            } finally { e.submitter.disabled = false; }
        };
    },
    async contas(q = '', bloqueadas = '') {
        const l = await api(`/contas?escola=${escola}&q=${encodeURIComponent(q)}&bloqueadas=${bloqueadas}`);
        corpo(`<form id="fb" class="linha"><input name="q" value="${esc(q)}" placeholder="Nome ou e-mail" aria-label="Nome ou e-mail"><label class="c"><input type="checkbox" name="b" ${bloqueadas ? 'checked' : ''}> Só bloqueadas</label><button class="p">Buscar</button></form>` + kpis([['Contas listadas (até 100)', l.length], ['Bloqueadas', l.filter(u => new Date(u.lockUntil) > new Date()).length], ['Sem 2FA', l.filter(u => !u.twoFactorEnabled).length]]) +
            lista(['Nome', 'E-mail', 'Instituição', 'Perfil', 'Ações'], l.map(u => `<tr><td>${esc(u.nome)}</td><td>${esc(u.email)}</td><td>${esc(nomeEscola(u.instituicao))}</td><td>${esc(u.role)}</td><td>${u.role === 'super_admin' ? 'Protegida' : [new Date(u.lockUntil) > new Date() && ['desbloquear', 'Desbloquear'], ['senha', 'Forçar troca de senha'], u.twoFactorEnabled && ['2fa', 'Redefinir 2FA']].filter(Boolean).map(([a, t]) => `<button data-id="${u._id}" data-a2="${a}" data-n="${esc(u.nome)}">${t}</button>`).join(' ')}</td></tr>`)));
        $('#fb').onsubmit = e => { e.preventDefault(); P.contas(e.target.q.value, e.target.b.checked ? '1' : ''); };
        $('#g').querySelectorAll('[data-a2]').forEach(b => b.onclick = async () => {
            if (!confirm(`${b.textContent}: ${b.dataset.n}?`)) return;
            await api(`/contas/${b.dataset.id}/${b.dataset.a2}`, 'POST'); toast('Conta atualizada.'); P.contas(q, bloqueadas);
        });
    },
    async auditoria(page = 1, usuario = '') {
        const qs = `page=${page}&usuario=${encodeURIComponent(usuario)}`, d = await req('/api/admin/auditoria?' + qs);
        corpo(`<form id="fb" class="linha"><input name="u" value="${esc(usuario)}" placeholder="Nome do usuário" aria-label="Nome do usuário"><button class="p">Filtrar</button><button type="button" id="exp">Exportar CSV</button></form>` +
            lista(['Data', 'Usuário', 'Perfil', 'Ação', 'Módulo'], d.registros.map(r => `<tr><td>${data(r.em)}</td><td>${esc(r.nome)}</td><td>${esc(r.role)}</td><td>${esc(r.acao)}</td><td>${esc(r.modulo)}</td></tr>`)) +
            `<p class="linha">${page > 1 ? '<button id="ant">Anterior</button>' : ''}Página ${page} de ${d.paginas || 1}${page < d.paginas ? '<button id="prox">Próxima</button>' : ''}</p>`);
        $('#fb').onsubmit = e => { e.preventDefault(); P.auditoria(1, e.target.u.value); };
        if ($('#ant')) $('#ant').onclick = () => P.auditoria(page - 1, usuario);
        if ($('#prox')) $('#prox').onclick = () => P.auditoria(page + 1, usuario);
        $('#exp').onclick = async () => { const a = document.createElement('a'); a.href = URL.createObjectURL(await req('/api/admin/auditoria/exportar?' + qs, { blob: true })); a.download = 'auditoria.csv'; a.click(); URL.revokeObjectURL(a.href); };
    },
    async lgpd() {
        const l = (await req('/api/admin/auditoria/solicitacoes')).solicitacoes.sort((a, b) => a.status.localeCompare(b.status) || new Date(a.createdAt) - new Date(b.createdAt));
        const pend = l.filter(s => s.status === 'pendente').length;
        corpo(kpis([['Pendentes', pend], ['Respondidos', l.length - pend]]) + lista(['Recebido', 'Instituição', 'Tipo', 'E-mail', 'Detalhes', 'Situação'], l.map(s => `<tr><td>${data(s.createdAt)}</td><td>${esc(nomeEscola(s.instituicao))}</td><td>${s.tipo === 'exclusao' ? 'Exclusão' : 'Correção'}</td><td>${esc(s.email)}</td><td>${esc(s.detalhes)}</td><td>${s.status === 'pendente' ? `<button data-id="${s._id}" data-em="${s.instituicao || ''}">Marcar respondida</button>` : tag('Respondida', 'ok')}</td></tr>`)));
        $('#g').querySelectorAll('[data-id]').forEach(b => b.onclick = async () => {
            if (!confirm('O titular já recebeu a resposta?')) return;
            await req(`/api/admin/auditoria/solicitacoes/${b.dataset.id}/respondida`, { method: 'PUT', em: b.dataset.em }); P.lgpd();
        });
    },
    async uso(dias = 30) {
        const d = await api(`/uso?dias=${dias}&escola=${escola}`);
        const soma = (l, id) => l.filter(x => String(x._id.i) === id).reduce((t, x) => t + x.n, 0);
        const porDia = {}; d.acessos.forEach(x => porDia[x._id.d] = (porDia[x._id.d] || 0) + x.n);
        const serie = [...Array(+d.dias)].map((_, k) => { const dt = new Date(Date.now() - (d.dias - 1 - k) * 864e5).toLocaleDateString('en-CA', { timeZone: 'America/Fortaleza' }); return [dt, porDia[dt] || 0]; });
        const max = Math.max(1, ...serie.map(s => s[1]));
        corpo(`<p class="linha"><select id="pd" aria-label="Período">${opcoes([['7', '7 dias'], ['30', '30 dias'], ['90', '90 dias'], ['180', '180 dias']], String(dias))}</select></p>${kpis([['Logins no período', serie.reduce((t, x) => t + x[1], 0)], ['Provas criadas', d.provas.reduce((t, x) => t + x.n, 0)], ['Média de logins por dia', Math.round(serie.reduce((t, x) => t + x[1], 0) / serie.length)]])}<div class="card"><h3>Logins por dia (pico: ${max})</h3><div style="display:flex;align-items:flex-end;gap:1px;height:140px" role="img" aria-label="Logins por dia">${serie.map(([dt, n]) => `<div title="${dt}: ${n}" style="flex:1;background:#3b82f6;height:${n / max * 100}%;min-height:1px"></div>`).join('')}</div></div>` +
            lista(['Instituição', 'Logins', 'Provas criadas', 'Situação'], d.escolas.filter(e => !escola || e._id === escola).map(e => { const a = soma(d.acessos, e._id); return `<tr><td>${esc(e.nome)}</td><td>${a}</td><td>${soma(d.provas, e._id)}</td><td>${a ? 'Em uso' : 'Sem acessos no período'}</td></tr>`; })));
        $('#pd').onchange = e => P.uso(+e.target.value);
    },
    async manutencao() {
        const d = await api('/manutencao'), desvio = d.agora - Date.now(), l = d.escolas;
        const t = v => Date.parse(v) || 0;
        const estado = e => !e.ativo ? 'ok' : t(e.inicio) > Date.now() + desvio ? 'ag' : 'on';
        const conta = k => l.filter(e => estado(e) === k).length;
        corpo(kpis([['No ar', conta('ok')], ['Em manutenção', conta('on')], ['Agendadas', conta('ag')]]) +
            `<div class="mg">${l.map(e => `<div class="mc" data-m="${e._id}"><b>${esc(e.nome)}</b><div class="st"></div><div class="rel"></div><small class="pv"></small></div>`).join('')}</div>
            <form id="fm" class="card">${marcas()}<label class="campo">Mensagem para os usuários<textarea name="mensagem" maxlength="300" rows="3"></textarea></label><p><label>Começar em (vazio = agora) <input type="datetime-local" name="inicio"></label> <label>Previsão de volta <input type="datetime-local" name="previsao"></label></p><button class="p" value="1">Ligar ou agendar</button> <button value="">Desligar</button><p>A mudança chega aos usuários em até 30 segundos. A previsão não desliga sozinha.</p></form>`);
        const dur = ms => { const x = Math.floor(Math.abs(ms) / 1000), d = Math.floor(x / 86400); return (d ? d + 'd ' : '') + [x / 3600 % 24, x / 60 % 60, x % 60].map(n => String(Math.floor(n)).padStart(2, '0')).join(':'); };
        const tic = () => l.forEach(e => {
            const c = document.querySelector(`[data-m="${e._id}"]`); if (!c) return;
            const agora = Date.now() + desvio, k = estado(e), ini = t(e.inicio) || t(e.desde), fim = t(e.previsao);
            c.className = 'mc ' + k;
            c.querySelector('.st').innerHTML = tag(k === 'ok' ? 'No ar' : k === 'ag' ? 'Começa em' : 'Em manutenção há', k === 'ok' ? 'ok' : 'al');
            c.querySelector('.rel').textContent = k === 'ag' ? dur(ini - agora) : k === 'on' && ini ? dur(agora - ini) : '';
            c.querySelector('.pv').textContent = k === 'ok' || !fim ? '' : fim > agora ? 'Volta prevista em ' + dur(fim - agora) : 'Previsão vencida há ' + dur(agora - fim);
        });
        tic();
        clearInterval(window.relogioMan);
        window.relogioMan = setInterval(() => document.querySelector('[data-m]') ? tic() : clearInterval(window.relogioMan), 1000);
        $('#fm').onsubmit = async ev => {
            ev.preventDefault(); const f = ev.target, ativo = ev.submitter.value === '1', ids = marcadas(f);
            const iso = v => v ? new Date(v).toISOString() : '';
            if (!confirm(`${ativo ? 'LIGAR/AGENDAR' : 'Desligar'} a manutenção em ${alvo(ids)}?`)) return;
            await api('/manutencao', 'PUT', { escolas: ids, ativo, mensagem: f.mensagem.value, inicio: iso(f.inicio.value), previsao: iso(f.previsao.value) });
            toast('Manutenção atualizada.'); P.manutencao();
        };
    }
};

window.gestaoCentral = async id => {
    if (!T[id]) return false;
    escolas = (await api('')).instituicoes.map(i => ({ _id: String(i._id), nome: i.nome }));
    const filtra = !['comunicados', 'manutencao'].includes(id);
    $('#m').innerHTML = `<div class="gh"><i class="fas fa-${INFO[id][0]}"></i><div><h1>${T[id]}</h1><p>${INFO[id][1]}</p></div></div>${filtra ? `<p class="filtro">Instituição <select id="esc" aria-label="Instituição">${opcoes([['', 'Todas as instituições'], ...escolas.map(e => [e._id, e.nome])], escola)}</select></p>` : ''}<div id="g"><div class="esq"></div></div>`;
    if (filtra) $('#esc').onchange = e => { escola = e.target.value; P[id](); };
    await P[id]();
    return true;
};
})();
