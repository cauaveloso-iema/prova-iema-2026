// Central: monitoramento, backups, banco, configurações e lista de escolas com ações
(() => {
document.head.insertAdjacentHTML('beforeend', `<style>
#atalhos{display:none}.grafs{display:grid;gap:14px}.graf .leit{font-weight:600;min-height:1.4em}.graf .area{display:flex;gap:10px;height:220px}.graf .eixo{display:flex;flex-direction:column;justify-content:space-between;text-align:right;min-width:42px;font-size:.8rem;color:var(--suave)}
.graf .cols{flex:1;display:flex;gap:3px;min-width:0;border-bottom:1px solid #aab2c5;background:linear-gradient(var(--linha) 1px,transparent 1px) 0 0/100% 50%}.graf .cols button{flex:1;min-width:0;height:100%;display:flex;align-items:flex-end;padding:0;border:0;border-radius:0;background:none;cursor:pointer}.graf .cols button:hover,.graf .cols button:focus-visible{background:#0000000d}.graf .cols i{display:block;width:100%;background:var(--cor);border-radius:3px 3px 0 0}.graf .horas{display:flex;justify-content:space-between;margin-left:52px;font-size:.8rem;color:var(--suave)}
.ferr{display:flex;flex-wrap:wrap;gap:8px;align-items:center;background:#fff;border:1px solid var(--linha);border-radius:12px;padding:12px;margin:12px 0}.ferr input,.ferr select{font:inherit;padding:9px 12px;border:1px solid #cbd2e0;border-radius:9px}.ferr input{flex:1;min-width:180px}
.escolas.lista{grid-template-columns:1fr;gap:6px}.escolas.lista .escola>*:not(.topo-e){display:none}.mais{display:flex;gap:10px;justify-content:center;align-items:center;margin:12px 0}
</style>`);
const E = id => document.getElementById(id);
const baixar = (arquivo, linhas) => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['\uFEFF' + linhas.map(l => l.map(v => { let t = String(v ?? ''); if (/^[=+\-@]/.test(t)) t = "'" + t; return `"${t.replace(/"/g, '""')}"`; }).join(';')).join('\r\n')], { type: 'text/csv' })); a.download = arquivo; a.click(); URL.revokeObjectURL(a.href); };
const opc = l => l.map(([v, t]) => `<option value="${esc(v)}">${esc(t)}</option>`).join('');
const cab = (t, s) => `<div class="ola"><div><h1>${t}</h1><p class="sub">${s}</p></div></div>`;

// Lista de escolas: paginada, com visão em cartões ou lista
let limite = 12, chave = '';
const filtrarOriginal = aplicar;
window.aplicar = () => {
    filtrarOriginal();
    const g = document.querySelector('.escolas'); if (!g) return;
    const nova = E('q').value + filtro; if (nova !== chave) { chave = nova; limite = 12; }
    g.classList.toggle('lista', localStorage.getItem('central_vista') === 'lista');
    const achadas = [...g.querySelectorAll('[data-abrir]')].filter(c => !c.hidden);
    achadas.forEach((c, i) => c.hidden = i >= limite);
    let p = E('mais'); if (!p) { g.insertAdjacentHTML('afterend', '<div id="mais" class="mais np"></div>'); p = E('mais'); }
    p.innerHTML = `<span>${Math.min(limite, achadas.length)} de ${achadas.length} escola(s)</span>${achadas.length > limite ? '<button id="vm">Mostrar mais</button>' : ''}<button id="vv">Alternar cartões e lista</button>`;
    if (E('vm')) E('vm').onclick = () => { limite += 12; aplicar(); };
    E('vv').onclick = () => { localStorage.setItem('central_vista', g.classList.contains('lista') ? 'cartoes' : 'lista'); aplicar(); };
};

// Monitoramento
let pausado = false, minutos = 180, relogio;
window.telaMonitor = async v => {
    clearTimeout(relogio);
    const M = '/api/admin/monitoramento/';
    const [m, a, h, s] = (await Promise.all(['metricas', 'anomalias', 'historico', 'estatisticas'].map(x => api(M + x)))).map(x => x.data);
    if (v !== vez) return;
    const l = h.filter(x => Date.now() - new Date(x.data) <= minutos * 60000);
    // agrupa as amostras em até 30 colunas, com escala, horários e lacunas visíveis
    const passo = Math.max(1, Math.ceil(minutos / 30)) * 60000, fim = Math.ceil(Date.now() / passo) * passo;
    const hora = t => new Date(t).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
    const faixas = [...Array(Math.ceil(minutos * 60000 / passo))].map((_, i, arr) => { const ini = fim - (arr.length - i) * passo; return { ini, x: l.filter(a => +new Date(a.data) >= ini && +new Date(a.data) < ini + passo) }; });
    const serie = (t, k, cor, modo, un) => {
        const val = faixas.map(f => !f.x.length ? null : f.x.reduce((s, a) => s + (a[k] || 0), 0) / (modo === 'soma' ? 1 : f.x.length));
        const nums_ = val.filter(x => x !== null), max = Math.max(1, ...nums_), f1 = n => (+n.toFixed(1)).toLocaleString('pt-BR');
        const resumo = !nums_.length ? 'Sem amostras no período.' : modo === 'soma' ? `Total no período: ${f1(nums_.reduce((a, b) => a + b, 0))}` : `Atual ${f1(nums_.at(-1))} ${un}, média ${f1(nums_.reduce((a, b) => a + b, 0) / nums_.length)}, pico ${f1(Math.max(...nums_))}`;
        return `<section class="card graf" style="--cor:${cor}"><h3>${t}</h3><p class="leit" data-r="${resumo}">${resumo}</p><div class="area"><div class="eixo"><span>${f1(max)}</span><span>${f1(max / 2)}</span><span>0</span></div><div class="cols">${val.map((n, i) => `<button type="button" aria-label="${hora(faixas[i].ini)}" data-v="${hora(faixas[i].ini)}: ${n === null ? 'sem amostra' : f1(n) + ' ' + un}"><i style="height:${n ? Math.max(2, n / max * 100) : 0}%"></i></button>`).join('')}</div></div><div class="horas"><span>${hora(faixas[0].ini)}</span><span>${hora(faixas[Math.floor(faixas.length / 2)].ini)}</span><span>${hora(fim)}</span></div></section>`;
    };
    const mem = Math.round(m.memory.usedPercent), cpu = Math.round(m.cpu.usage);
    const saude = !s.sistema.banco ? 'Banco de dados desconectado' : a.length || mem >= 90 || cpu >= 90 ? 'Requer atenção' : 'Tudo funcionando';
    $('#m').innerHTML = cab('Monitoramento', `${saude}. Atualizado às ${new Date().toLocaleTimeString('pt-BR')}.`) +
        `<div class="ferr np"><button id="at">Atualizar agora</button><button id="pa">${pausado ? 'Retomar' : 'Pausar'} atualização</button><select id="pe" aria-label="Período">${opc([['30', 'Últimos 30 min'], ['60', 'Última hora'], ['180', 'Últimas 3 horas']])}</select><button id="te">Testar alerta</button><button id="ex">Exportar CSV</button></div>` +
        cartoes([['microchip', 'Uso de CPU', cpu + '%'], ['memory', 'Memória em uso', mem + '%'], ['server', 'Servidor no ar', m.system.uptimeFormatted], ['users', 'Usuários online', s.sistema.usuariosOnline], ['file-pen', 'Provas ativas', s.sistema.provasAtivas]]) +
        nums([['requisições em 24 h', s.requisicoes.ultimas24h], ['erros em 24 h', s.erros.ultimas24h], ['resposta média (ms)', s.latencia.media], ['violações em provas (24 h)', s.violacoes.ultimas24h], ['provas canceladas (7 dias)', s.cancelamentos.ultimos7dias]]) +
        `<section class="card" style="margin-bottom:14px"><h3>Alertas (${a.length})</h3>${a.length ? a.map(x => `<div class="alerta-s"><div><b>${esc(x.tipo)}</b><br>${esc(x.descricao)}<br><span class="dica">${esc(x.solucao || '')}</span></div><button data-al="${x.id}" data-ac="resolver">Resolvido</button><button data-al="${x.id}" data-ac="ignorar">Ignorar</button></div>`).join('') : '<p>Nenhum alerta ativo.</p>'}</section>
        <div class="grafs">${serie('Requisições por minuto', 'requisicoes', '#2563eb', 'media', 'req/min')}${serie('Tempo de resposta', 'latencia', '#7c3aed', 'media', 'ms')}${serie('Erros', 'erros', '#d9480f', 'soma', 'erro(s)')}</div>`;
    $('#m').querySelectorAll('.graf').forEach(g => { const p = g.querySelector('.leit'); g.querySelectorAll('[data-v]').forEach(c => c.onmouseenter = c.onfocus = c.onclick = () => p.textContent = c.dataset.v); g.querySelector('.cols').onmouseleave = () => p.textContent = p.dataset.r; });
    const de = () => telaMonitor(v);
    E('pe').value = minutos; E('pe').onchange = e => { minutos = +e.target.value; de(); };
    E('at').onclick = de;
    E('pa').onclick = () => { pausado = !pausado; de(); };
    E('te').onclick = async () => { await api(M + 'testar-alerta', 'POST', {}); toast('Teste de alerta executado.'); de(); };
    E('ex').onclick = () => baixar('monitoramento.csv', [['Data', 'Requisições', 'Latência (ms)', 'Erros'], ...l.map(x => [quando(x.data), x.requisicoes, x.latencia, x.erros])]);
    $('#m').querySelectorAll('[data-al]').forEach(b => b.onclick = async () => { await api(M + 'alertas/' + b.dataset.al, 'POST', { acao: b.dataset.ac }); de(); });
    if (!pausado) relogio = setTimeout(() => { if (v === vez && location.hash === '#monitor') de().catch(() => {}); }, 15000);
};

// Paginação comum
function paginar(alvo, titulos, linhas, celulas, depois, pag = 0) {
    const n = Math.max(1, Math.ceil(linhas.length / 25)); pag = Math.min(pag, n - 1);
    alvo.innerHTML = `<p>${linhas.length} item(ns)</p>` + tabela(titulos, linhas.slice(pag * 25, pag * 25 + 25).map((r, i) => `<tr>${celulas(r, pag * 25 + i)}</tr>`)) +
        `<div class="mais"><button data-p="-1" ${pag ? '' : 'disabled'}>Anterior</button><span>Página ${pag + 1} de ${n}</span><button data-p="1" ${pag < n - 1 ? '' : 'disabled'}>Próxima</button></div>`;
    alvo.querySelectorAll('[data-p]').forEach(b => b.onclick = () => paginar(alvo, titulos, linhas, celulas, depois, pag + +b.dataset.p));
    depois?.();
}
function janela(html) {
    const d = document.createElement('dialog'); d.innerHTML = html + '<p><button type="button" data-x>Fechar</button></p>';
    document.body.append(d); d.onclose = () => d.remove(); d.querySelector('[data-x]').onclick = () => d.close(); d.showModal(); return d;
}
const auth = () => ({ Authorization: 'Bearer ' + localStorage.getItem('auth_token') });

// Backups: filtros e ações por arquivo
const BK = '/api/admin/backups';
async function acompanhar(id) {
    for (;;) {
        const j = await api(`${BK}/job/${id}`), job = j.job || j;
        if (job.estado === 'erro') throw new Error(job.erro || 'A tarefa falhou.');
        if (job.estado === 'concluido') return job;
        await new Promise(r => setTimeout(r, 2000));
    }
}
window.telaBackups = async v => {
    const [{ instituicoes: l }, { backups: b }] = await Promise.all([api(''), api(BK)]);
    if (v !== vez) return;
    const quandoB = x => x.data || x.criadoEm;
    const ult = Math.max(0, ...b.map(x => +new Date(quandoB(x))));
    $('#m').innerHTML = cab('Backups', ult ? `Último backup: ${quando(ult)}.` : 'Nenhum backup encontrado.') +
        nums([['backups', b.length], ['na nuvem', b.filter(x => x.offsite).length], ['só no servidor', b.filter(x => !x.offsite).length]]) +
        `<div class="ferr"><input id="fq" placeholder="Buscar arquivo ou data" aria-label="Buscar"><select id="ft" aria-label="Tipo">${opc([['', 'Todos os tipos'], ...[...new Set(b.map(x => x.tipo))].map(t => [t, t])])}</select><select id="fp" aria-label="Período">${opc([['', 'Qualquer data'], ['7', '7 dias'], ['30', '30 dias'], ['90', '90 dias']])}</select><select id="fn" aria-label="Local">${opc([['', 'Qualquer local'], ['s', 'Na nuvem'], ['n', 'Só no servidor']])}</select><button id="novo" class="p">Criar backup agora</button><button id="ex">Exportar CSV</button></div><div id="res"></div>
        <details class="card"><summary>Restauração, lixeira e opções avançadas</summary><section id="bkTudo"></section></details>
        <h2>Backup de uma escola</h2><div class="ferr"><input id="bq" placeholder="Buscar escola" aria-label="Buscar escola"><div id="bl" style="display:flex;flex-wrap:wrap;gap:8px;width:100%"></div></div><section id="bkUma"></section>`;
    let vis = [];
    const mostrar = () => {
        const q = semAcento(E('fq').value), t = E('ft').value, p = +E('fp').value, n = E('fn').value;
        vis = b.filter(x => semAcento(x.nome + ' ' + quando(quandoB(x))).includes(q) && (!t || x.tipo === t) && (!p || Date.now() - new Date(quandoB(x)) <= p * 864e5) && (!n || !!x.offsite === (n === 's')));
        paginar(E('res'), ['Data', 'Tipo', 'Tamanho', 'Local', 'Ações'], vis, (x, i) => `<td>${quando(quandoB(x))}</td><td><span class="tag">${esc(x.tipo)}</span></td><td>${esc(x.tamanho)}</td><td>${x.offsite ? 'Nuvem' : 'Servidor'}</td><td><button data-i="${i}" data-a2="baixar">Baixar</button> <button data-i="${i}" data-a2="validar">Validar</button> ${x.offsite ? '' : `<button data-i="${i}" data-a2="nuvem">Enviar à nuvem</button>`} <button data-i="${i}" data-a2="excluir">Excluir</button></td>`, () =>
            E('res').querySelectorAll('[data-a2]').forEach(bt => bt.onclick = async () => {
                const x = vis[bt.dataset.i], a = bt.dataset.a2, arq = encodeURIComponent(x.nome);
                if (a === 'excluir' && prompt(`Excluir ${x.nome}? Digite EXCLUIR para confirmar.`) !== 'EXCLUIR') return;
                bt.disabled = true;
                try {
                    if (a === 'baixar') {
                        const r = await fetch(`${BK}/download/${arq}`, { headers: auth() }); if (!r.ok) throw new Error('Não foi possível baixar.');
                        const k = document.createElement('a'); k.href = URL.createObjectURL(await r.blob()); k.download = x.nome; k.click(); URL.revokeObjectURL(k.href);
                    } else if (a === 'validar') { toast('Validando o arquivo…'); const j = await acompanhar((await api(`${BK}/validar/${arq}`, 'POST', {})).jobId); janela(`<h2>Resultado da validação</h2><pre style="white-space:pre-wrap">${esc(JSON.stringify(j.resultado ?? j, null, 2))}</pre>`); }
                    else if (a === 'nuvem') { await api(`${BK}/enviar-offsite/${arq}`, 'POST', {}); toast('Enviado à nuvem.'); limpar(); tela(); }
                    else { await api(`${BK}/excluir/${arq}`, 'DELETE'); toast('Backup excluído.'); limpar(); tela(); }
                } catch (e) { toast(e.message, 1); } finally { bt.disabled = false; }
            }));
    };
    const escolas = () => {
        const q = semAcento(E('bq').value), a = l.filter(i => semAcento(i.nome).includes(q));
        E('bl').innerHTML = a.slice(0, 12).map(i => `<button data-e="${i._id}">${esc(i.nome)}</button>`).join('') + (a.length > 12 ? `<span>+${a.length - 12}. Digite para filtrar.</span>` : '');
        E('bl').querySelectorAll('[data-e]').forEach(bt => bt.onclick = () => { const i = l.find(x => x._id === bt.dataset.e), s = document.createElement('section'); s.id = 'bkUma'; E('bkUma').replaceWith(s); painelBackupEscola(s, { escola: i._id, nome: i.nome, superAdmin: true }); });
    };
    ['fq', 'ft', 'fp', 'fn'].forEach(i => E(i).oninput = mostrar);
    E('bq').oninput = escolas;
    E('novo').onclick = async e => { e.target.disabled = true; try { toast('Criando backup…'); await acompanhar((await api(BK + '/criar', 'POST', {})).jobId); toast('Backup criado.'); limpar(); tela(); } catch (x) { toast(x.message, 1); e.target.disabled = false; } };
    E('ex').onclick = () => baixar('backups.csv', [['Arquivo', 'Data', 'Tipo', 'Tamanho'], ...vis.map(x => [x.nome, quando(quandoB(x)), x.tipo, x.tamanho])]);
    painelBackupCompleto(E('bkTudo'));
    mostrar(); escolas();
};

// Banco e Configurações
async function telaDados(id, v) {
    $('#m').innerHTML = esqueleto;
    const [d, { instituicoes: l }] = await Promise.all([pegar('/sistema'), api('')]);
    if (v !== vez) return;
    const banco = id === 'banco', nomeEsc = i => l.find(e => e._id === String(i))?.nome || 'Sistema todo';
    const grupo = k => k.split('.')[0], unicos = a => [...new Set(a)].sort().map(x => [x, x]);
    const todas = banco ? [] : [...d.configuracoes.map(c => ({ i: c.instituicao, k: c.chave, x: c.valor, edita: c.valor !== '(oculto)' && !/^[[{]/.test(c.valor) })), ...d.modulos.flatMap(m => m.campos.map(([k, x]) => ({ i: m.instituicao, k: m.modulo + '.' + k, x })))];
    $('#m').innerHTML = cab(banco ? 'Banco de dados' : 'Configurações', banco ? `Banco ${esc(d.banco.nome)}, ambiente ${esc(d.servidor.ambiente)}.` : 'Edite um valor e escolha em quais escolas aplicar.') +
        (banco ? nums([['coleções', d.banco.colecoes], ['documentos', d.banco.documentos], ['em dados', mb(d.banco.dados)], ['em disco', mb(d.banco.disco)]])
            : `<details class="card"><summary>Serviços do servidor: ${d.integracoes.filter(x => x[1]).length} de ${d.integracoes.length} configurados</summary><p>${d.integracoes.map(([n, ok]) => `<span class="tag ${ok ? 'ok' : 'al'}">${esc(n)}</span>`).join(' ')}</p></details>`) +
        `<div class="ferr"><input id="fq" placeholder="Buscar" aria-label="Buscar"><select id="fe" aria-label="Escola">${opc([['', 'Todas as escolas'], ...l.map(e => [e._id, e.nome])])}</select><select id="fg" aria-label="Categoria">${opc([['', banco ? 'Todas as áreas' : 'Todas as categorias'], ...unicos(banco ? d.colecoes.map(areaDe) : todas.map(c => grupo(c.k)))])}</select><select id="fo" aria-label="Filtro">${opc(banco ? [['total', 'Mais registros'], ['tamanho', 'Maior tamanho'], ['nome', 'Nome'], ['sem', 'Só com registros sem escola']] : [['', 'Qualquer valor'], ['true', 'Ligadas'], ['false', 'Desligadas'], ['edita', 'Somente editáveis']])}</select><button id="li">Limpar filtros</button><button id="rl">Atualizar</button><button id="ex">Exportar CSV</button><a class="bt" href="#${banco ? 'backups' : 'manutencao'}">${banco ? 'Backups' : 'Manutenção'}</a></div><div id="res"></div>`;
    let csvL = [];
    const editar = c => {
        const bool = /^(true|false)$/.test(c.x);
        const j = janela(`<form id="fc"><h2>${esc(c.k)}</h2><label class="campo">Novo valor${bool ? `<select name="valor">${opc([['true', 'Ligado'], ['false', 'Desligado']])}</select>` : `<input name="valor" value="${esc(c.x)}" maxlength="200">`}</label><fieldset><legend>Aplicar em</legend>${l.map(e => `<label class="c"><input type="checkbox" name="e" value="${e._id}" ${e._id === String(c.i) ? 'checked' : ''}> ${esc(e.nome)}</label>`).join('')}</fieldset><button type="button" id="td">Marcar todas</button> <button class="p">Salvar</button></form>`);
        const f = j.querySelector('form'); f.valor.value = c.x;
        j.querySelector('#td').onclick = () => f.querySelectorAll('[name=e]').forEach(x => x.checked = true);
        f.onsubmit = async ev => {
            ev.preventDefault(); const escolas = [...f.querySelectorAll('[name=e]:checked')].map(x => x.value);
            if (!escolas.length) return toast('Marque ao menos uma escola.', 1);
            if (!confirm(`Alterar ${c.k} em ${escolas.length} escola(s)?`)) return;
            await api('/config', 'PUT', { escolas, chave: c.k, valor: f.valor.value }); j.close(); toast('Configuração salva.'); limpar(); tela();
        };
    };
    const mostrar = () => {
        const q = semAcento(E('fq').value), e = E('fe').value, g = E('fg').value, o = E('fo').value;
        if (banco) {
            const n = c => e ? c.porInstituicao?.[e] || 0 : c.total;
            const vis = d.colecoes.filter(c => semAcento(nome(c.modelo || c.nome) + ' ' + c.nome).includes(q) && (!e || n(c)) && (!g || areaDe(c) === g) && (o !== 'sem' || (c.separada && c.semEscola)))
                .sort((a, b) => o === 'nome' ? a.nome.localeCompare(b.nome) : o === 'tamanho' ? b.tamanho - a.tamanho : n(b) - n(a));
            csvL = [['Dados', 'Coleção', 'Área', 'Registros', 'Tamanho'], ...vis.map(c => [nome(c.modelo || c.nome), c.nome, areaDe(c), n(c), mb(c.tamanho)])];
            paginar(E('res'), [...csvL[0], 'Ações'], vis, (c, i) => csvL[i + 1].map(x => `<td>${esc(x)}</td>`).join('') + `<td><button data-i="${i}">Ver por escola</button></td>`, () =>
                E('res').querySelectorAll('[data-i]').forEach(b => b.onclick = () => { const c = vis[b.dataset.i]; janela(`<h2>${esc(nome(c.modelo || c.nome))}</h2>` + tabela(['Escola', 'Registros'], [...l.map(x => [x.nome, c.porInstituicao?.[x._id] || 0]), ['Sem escola ou comum', c.semEscola]].map(([a, n]) => `<tr><td>${esc(a)}</td><td>${n}</td></tr>`))); }));
        } else {
            const vis = todas.filter(c => (!e || String(c.i) === e) && semAcento(c.k).includes(q) && (!g || grupo(c.k) === g) && (!o || (o === 'edita' ? c.edita : c.x === o)));
            csvL = [['Escola', 'Configuração', 'Valor'], ...vis.map(c => [nomeEsc(c.i), c.k, c.x])];
            paginar(E('res'), [...csvL[0], 'Ações'], vis, (c, i) => csvL[i + 1].map(x => `<td>${esc(x)}</td>`).join('') + `<td>${c.edita ? `<button data-i="${i}">Editar</button> ` : ''}${l.some(x => x._id === String(c.i)) ? `<a class="bt" href="#${c.i}">Abrir escola</a>` : ''}</td>`, () =>
                E('res').querySelectorAll('[data-i]').forEach(b => b.onclick = () => editar(vis[b.dataset.i])));
        }
    };
    ['fq', 'fe', 'fg', 'fo'].forEach(i => E(i).oninput = mostrar);
    E('li').onclick = () => { ['fq', 'fe', 'fg'].forEach(i => E(i).value = ''); E('fo').selectedIndex = 0; mostrar(); };
    E('ex').onclick = () => baixar(id + '.csv', csvL);
    E('rl').onclick = () => { limpar(); tela(); };
    mostrar();
}
// Seção Escolas
document.querySelector('header a[href="#"]').insertAdjacentHTML('afterend', '<a class="bt" href="#escolas"><i class="fas fa-school"></i> Escolas</a>');
async function telaEscolas(v) {
    $('#m').innerHTML = esqueleto;
    const [l, geral] = await Promise.all([api('/painel'), api('')]);
    perfis = geral.perfis;
    if (v !== vez) return;
    lista = l;
    const unicos = k => [...new Set(l.map(i => i[k]).filter(Boolean))].sort().map(x => [x, x]);
    $('#m').innerHTML = cab('Escolas', 'Gerencie todas as instituições da rede.') +
        nums([['escolas', l.length], ['ativas', l.filter(i => i.ativo).length], ['inativas', l.filter(i => !i.ativo).length], ['usuários', l.reduce((t, i) => t + i.total, 0)]]) +
        `<div class="ferr"><input id="fq" placeholder="Buscar por nome, cidade ou INEP" aria-label="Buscar"><select id="fs" aria-label="Situação">${opc([['', 'Todas as situações'], ['a', 'Ativas'], ['i', 'Inativas'], ['s', 'Sem acessos em 7 dias']])}</select><select id="fc" aria-label="Cidade">${opc([['', 'Todas as cidades'], ...unicos('cidade')])}</select><select id="fo" aria-label="Ordem">${opc([['nome', 'Nome'], ['total', 'Mais usuários'], ['acessos7d', 'Mais acessos']])}</select><button id="nova" class="p">Nova instituição</button><button id="ex">Exportar CSV</button></div><div id="res"></div>`;
    let vis = [];
    const mostrar = () => {
        const q = semAcento(E('fq').value), s = E('fs').value, c = E('fc').value, o = E('fo').value;
        vis = l.filter(i => semAcento([i.nome, i.cidade, i.inep].join(' ')).includes(q) && (!c || i.cidade === c) && (!s || (s === 'a' ? i.ativo : s === 'i' ? !i.ativo : !i.acessos7d)))
            .sort((a, b) => o === 'nome' ? a.nome.localeCompare(b.nome) : b[o] - a[o]);
        paginar(E('res'), ['Escola', 'Cidade', 'Usuários', 'Acessos em 7 dias', 'Situação', 'Ações'], vis, (i, n) => `<td><b>${esc(i.nome)}</b><br><small>${esc(i.inep ? 'INEP ' + i.inep : '')}</small></td><td>${esc(i.cidade || '')}</td><td>${i.total}</td><td>${i.acessos7d}</td><td><span class="tag ${i.ativo ? 'ok' : 'al'}">${i.ativo ? 'Ativa' : 'Inativa'}</span></td><td><a class="bt" href="#${i._id}">Abrir</a> <button data-i="${n}" data-a2="gerir">Gerenciar</button> <button data-i="${n}" data-a2="editar">Editar</button> <button data-i="${n}" data-a2="status">${i.ativo ? 'Desativar' : 'Ativar'}</button></td>`, () =>
            E('res').querySelectorAll('[data-a2]').forEach(b => b.onclick = async () => {
                const i = vis[b.dataset.i], a = b.dataset.a2;
                if (a === 'gerir') { cookie(i._id); location.href = '/admin.html'; return; }
                if (a === 'editar') return formulario(i);
                if (!confirm(`${i.ativo ? 'Desativar' : 'Ativar'} ${i.nome}?`)) return;
                await api('/' + i._id, 'PUT', { ativo: !i.ativo }); toast('Situação atualizada.'); limpar(); tela();
            }));
    };
    ['fq', 'fs', 'fc', 'fo'].forEach(i => E(i).oninput = mostrar);
    E('nova').onclick = () => formulario();
    E('ex').onclick = () => baixar('escolas.csv', [['INEP', 'Escola', 'Cidade', 'Usuários', 'Situação'], ...vis.map(i => [i.inep, i.nome, i.cidade, i.total, i.ativo ? 'Ativa' : 'Inativa'])]);
    mostrar();
}
// Pendências por escola
document.querySelector('header a[href="#escolas"]').insertAdjacentHTML('afterend', '<a class="bt" href="#pendencias"><i class="fas fa-list-check"></i> Pendências</a>');
async function telaPendencias(v) {
    $('#m').innerHTML = esqueleto;
    const [l, geral] = await Promise.all([api('/painel'), api('')]);
    if (v !== vez) return;
    lista = l; perfis = geral.perfis;
    const publico = /^(gmail|googlemail|hotmail|outlook|live|msn|yahoo|ymail|icloud|me|aol|proton|protonmail|uol|bol|terra|ig)\./;
    const semDominio = i => { const d = (i.email || '').split('@')[1]; return i.slug !== 'iema-centro' && !i.dominioEmail && (!d || publico.test(d)); };
    const regras = [
        ['admin', 'Sem administrador', 'Alta', i => !i.perfisUsuarios.admin, () => 'Nenhum administrador cadastrado', 'Abrir escola'],
        ['bloqueio', 'Contas bloqueadas', 'Alta', i => i.bloqueados, i => i.bloqueados + ' conta(s) bloqueada(s)', 'Desbloquear todas'],
        ['dominio', 'Sem domínio de e-mail', 'Média', semDominio, () => 'Informe o domínio no cadastro', 'Preencher'],
        ['acesso', 'Sem acesso em 7 dias', 'Média', i => !i.acessos7d, i => i.total + ' usuário(s), nenhum acesso recente', 'Abrir escola'],
        ['2fa', 'Equipe sem 2FA', 'Baixa', i => i.equipeSem2fa, i => i.equipeSem2fa + ' pessoa(s) sem verificação em duas etapas', 'Avisar equipe']
    ];
    const todas = l.filter(i => i.ativo).flatMap(i => regras.filter(r => r[3](i)).map(r => ({ i, tipo: r[0], titulo: r[1], nivel: r[2], detalhe: r[4](i), acao: r[5] })))
        .sort((a, b) => 'Alta Média Baixa'.indexOf(a.nivel) - 'Alta Média Baixa'.indexOf(b.nivel) || a.i.nome.localeCompare(b.i.nome));
    $('#m').innerHTML = cab('Pendências', 'O que precisa de atenção nas escolas ativas.') +
        nums([['pendências', todas.length], ['prioridade alta', todas.filter(p => p.nivel === 'Alta').length], ['escolas afetadas', new Set(todas.map(p => p.i._id)).size]]) +
        `<div class="ferr"><input id="fq" placeholder="Buscar escola" aria-label="Buscar escola"><select id="ft" aria-label="Tipo">${opc([['', 'Todos os tipos'], ...regras.map(r => [r[0], r[1]])])}</select><select id="fn" aria-label="Prioridade">${opc([['', 'Todas as prioridades'], ['Alta', 'Alta'], ['Média', 'Média'], ['Baixa', 'Baixa']])}</select><button id="rl">Atualizar</button><button id="ex">Exportar CSV</button></div><div id="res"></div>`;
    let vis = [];
    const resolver = async p => {
        const i = p.i;
        if (p.tipo === 'dominio') return formulario(i);
        if (p.tipo === 'admin' || p.tipo === 'acesso') { location.hash = i._id; return; }
        if (p.tipo === 'bloqueio') {
            if (!confirm(`Desbloquear as contas de ${i.nome}?`)) return;
            const contas = await api(`/contas?escola=${i._id}&bloqueadas=1`);
            for (const u of contas.filter(u => u.role !== 'super_admin')) await api(`/contas/${u._id}/desbloquear`, 'POST', {});
            toast('Contas desbloqueadas.');
        } else {
            if (!confirm(`Enviar aviso sobre 2FA à administração de ${i.nome}?`)) return;
            await api('/comunicados', 'POST', { escolas: [i._id], perfil: 'admin', titulo: 'Proteja o acesso da equipe', mensagem: 'Há pessoas da equipe sem verificação em duas etapas. Peça que ativem no perfil.' });
            return toast('Aviso enviado.');
        }
        limpar(); tela();
    };
    const mostrar = () => {
        const q = semAcento(E('fq').value), t = E('ft').value, n = E('fn').value;
        vis = todas.filter(p => semAcento(p.i.nome).includes(q) && (!t || p.tipo === t) && (!n || p.nivel === n));
        paginar(E('res'), ['Prioridade', 'Escola', 'Pendência', 'Detalhe', 'Ação'], vis, (p, k) => `<td><span class="tag ${p.nivel === 'Baixa' ? '' : 'al'}">${p.nivel}</span></td><td><b>${esc(p.i.nome)}</b></td><td>${p.titulo}</td><td>${esc(p.detalhe)}</td><td><button data-i="${k}">${p.acao}</button></td>`, () =>
            E('res').querySelectorAll('[data-i]').forEach(b => b.onclick = async () => { b.disabled = true; try { await resolver(vis[b.dataset.i]); } finally { b.disabled = false; } }));
    };
    ['fq', 'ft', 'fn'].forEach(x => E(x).oninput = mostrar);
    E('rl').onclick = () => { limpar(); tela(); };
    E('ex').onclick = () => baixar('pendencias.csv', [['Prioridade', 'Escola', 'Pendência', 'Detalhe'], ...vis.map(p => [p.nivel, p.i.nome, p.titulo, p.detalhe])]);
    mostrar();
}
const desenharOriginal = desenhar;
window.desenhar = () => {
    const id = location.hash.slice(1);
    if (!['banco', 'config', 'escolas', 'pendencias'].includes(id)) return desenharOriginal();
    det = null;
    document.querySelectorAll('header a:not([data-a])').forEach(a => a.toggleAttribute('aria-current', a.getAttribute('href') === '#' + id));
    return id === 'pendencias' ? telaPendencias(++vez) : id === 'escolas' ? telaEscolas(++vez) : telaDados(id, ++vez);
};
tela();
})();
