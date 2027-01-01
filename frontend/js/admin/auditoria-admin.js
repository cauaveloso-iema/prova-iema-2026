// Auditoria — tela dentro de Configurações > Banco de Dados (somente super_admin)
(function () {
    'use strict';

    const ACOES = {
        consultou: 'Consultou', criou: 'Criou', alterou: 'Alterou', excluiu: 'Excluiu',
        entrou: 'Entrou', saiu: 'Saiu', falha_login: 'Falha no login', negado: 'Acesso negado'
    };
    let pagina = 1;
    let filtros = {};

    const $ = id => document.getElementById(id);
    const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    const dataHora = v => new Date(v).toLocaleString('pt-BR', { timeZone: 'America/Fortaleza' });

    async function chamar(caminho, opcoes = {}) {
        const r = await fetch(`/api/admin/auditoria${caminho}`, {
            ...opcoes,
            headers: { Authorization: `Bearer ${localStorage.getItem('auth_token')}` }
        });
        if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error || 'Erro na requisição');
        return r;
    }

    function abrir() {
        const raiz = $('bancoDadosContent');
        if (!raiz) return;
        pagina = 1;
        filtros = {};
        raiz.innerHTML = `
            <div class="bd-container aud">
                <div class="aud-topo">
                    <div>
                        <h3>Auditoria</h3>
                        <p id="audInfo">Carregando…</p>
                    </div>
                    <div class="aud-botoes">
                        <button class="bd-btn bd-btn-secondary" data-aud="voltar"><i class="fas fa-arrow-left"></i> Voltar ao banco</button>
                        <button class="bd-btn bd-btn-secondary" data-aud="registros">Registros</button>
                        <button class="bd-btn bd-btn-secondary" data-aud="pedidos">Pedidos LGPD</button>
                    </div>
                </div>
                <form id="audFiltros" class="aud-filtros">
                    <label>Usuário <input name="usuario" type="search" placeholder="Nome"></label>
                    <label>Ação <select name="acao"><option value="">Todas</option>${Object.entries(ACOES).map(([v, t]) => `<option value="${v}">${t}</option>`).join('')}</select></label>
                    <label>Módulo <select name="modulo"><option value="">Todos</option></select></label>
                    <label>De <input name="de" type="date"></label>
                    <label>Até <input name="ate" type="date"></label>
                    <button class="bd-btn" type="submit">Filtrar</button>
                    <button class="bd-btn bd-btn-secondary" type="button" data-aud="exportar">Exportar CSV</button>
                </form>
                <div id="audLista" aria-live="polite"></div>
            </div>`;

        const area = raiz.querySelector('.aud');
        area.addEventListener('click', aoClicar);
        $('audFiltros').addEventListener('submit', e => {
            e.preventDefault();
            filtros = Object.fromEntries([...new FormData(e.target)].filter(([, v]) => v));
            pagina = 1;
            listar();
        });
        listar();
    }

    function aoClicar(e) {
        const botao = e.target.closest('[data-aud]');
        if (!botao) return;
        const acao = botao.dataset.aud;
        if (acao === 'voltar') return window.BancoDados.init();
        if (acao === 'registros') { $('audFiltros').hidden = false; return listar(); }
        if (acao === 'pedidos') return pedidos();
        if (acao === 'exportar') return exportar();
        if (acao === 'anterior') { pagina--; return listar(); }
        if (acao === 'proxima') { pagina++; return listar(); }
        if (acao === 'responder') return responder(botao.dataset.id);
    }

    const falhou = err => { $('audLista').innerHTML = `<p class="aud-aviso">${esc(err.message)}</p>`; };

    async function listar() {
        try {
            const d = await (await chamar(`?${new URLSearchParams({ ...filtros, page: pagina })}`)).json();
            $('audInfo').textContent = `${d.total.toLocaleString('pt-BR')} registros, apagados após ${d.dias} dias` +
                (d.tamanhoMB === null ? '' : `. Espaço usado: ${d.tamanhoMB} MB`);

            const modulos = $('audFiltros').elements.modulo;
            const escolhido = modulos.value;
            modulos.innerHTML = '<option value="">Todos</option>' + d.modulos.map(m => `<option>${esc(m)}</option>`).join('');
            modulos.value = escolhido;

            $('audLista').innerHTML = !d.registros.length
                ? '<p class="aud-aviso">Nenhum registro com esses filtros.</p>'
                : `<div class="aud-rolagem"><table>
                    <thead><tr><th>Data</th><th>Usuário</th><th>Ação</th><th>Módulo</th><th>Onde</th><th>IP</th></tr></thead>
                    <tbody>${d.registros.map(r => `
                        <tr>
                            <td>${esc(dataHora(r.em))}</td>
                            <td>${esc(r.nome || 'Desconhecido')}<small>${esc(r.role)}${r.porAdmin ? ' (via "Ver como")' : ''}</small></td>
                            <td class="aud-${esc(r.acao)}">${esc(ACOES[r.acao] || r.acao)}</td>
                            <td>${esc(r.modulo)}</td>
                            <td>${esc(r.rota)}</td>
                            <td>${esc(r.ip)}</td>
                        </tr>`).join('')}
                    </tbody></table></div>
                    <div class="aud-paginas">
                        <button class="bd-btn bd-btn-secondary" data-aud="anterior" ${d.page <= 1 ? 'disabled' : ''}>Anterior</button>
                        <span>Página ${d.page} de ${d.paginas}</span>
                        <button class="bd-btn bd-btn-secondary" data-aud="proxima" ${d.page >= d.paginas ? 'disabled' : ''}>Próxima</button>
                    </div>`;
        } catch (err) { falhou(err); }
    }

    async function pedidos() {
        $('audFiltros').hidden = true;
        try {
            const d = await (await chamar('/solicitacoes')).json();
            $('audLista').innerHTML = !d.solicitacoes.length
                ? '<p class="aud-aviso">Nenhum pedido de correção ou exclusão.</p>'
                : d.solicitacoes.map(s => `
                    <article class="aud-pedido">
                        <strong>${s.tipo === 'exclusao' ? 'Exclusão' : 'Correção'} de dados</strong>
                        <span>${esc(dataHora(s.createdAt))}</span>
                        <p>CPF: ${esc(s.cpf || 'não informado')}<br>E-mail: ${esc(s.email || 'não informado')}</p>
                        <p class="aud-detalhes">${esc(s.detalhes)}</p>
                        ${s.status === 'pendente'
                            ? `<button class="bd-btn" data-aud="responder" data-id="${esc(s._id)}">Marcar como respondido</button>`
                            : `<span>Respondido por ${esc(s.respondidaPor)} em ${esc(dataHora(s.respondidaEm))}</span>`}
                    </article>`).join('');
        } catch (err) { falhou(err); }
    }

    async function responder(id) {
        if (!await confirm('Você já respondeu ao titular? O pedido será apagado daqui a 180 dias.')) return;
        try {
            await chamar(`/solicitacoes/${encodeURIComponent(id)}/respondida`, { method: 'PUT' });
            pedidos();
        } catch (err) { falhou(err); }
    }

    async function exportar() {
        try {
            const arquivo = await (await chamar(`/exportar?${new URLSearchParams(filtros)}`)).blob();
            const link = document.createElement('a');
            link.href = URL.createObjectURL(arquivo);
            link.download = 'auditoria.csv';
            link.click();
            setTimeout(() => URL.revokeObjectURL(link.href), 1000);
        } catch (err) { falhou(err); }
    }

    window.Auditoria = { abrir };
})();