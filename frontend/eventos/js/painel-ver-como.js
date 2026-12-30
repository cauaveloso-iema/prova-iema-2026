// ============================================================================
// frontend/eventos/js/painel-ver-como.js
// Aba "Ver como": abre a tela de qualquer perfil dentro do painel do admin.
// Usa api(), escapeHtml(), debounce() e EV_API do eventos.js.
// ============================================================================
(function () {
    const $ = id => document.getElementById(id);
    const NOMES = { coordenador: 'Coordenador', avaliador: 'Jurado', participante: 'Participante' };
    let perfil = 'coordenador';
    let slugs = [];
    let pagina = 1;

    // Traduz as rotas do histórico para uma frase
    const ACOES = [
        [/\/avaliacoes\/anexo$/, 'enviou anexo de avaliação'],
        [/\/avaliacoes\/reabrir/, 'reabriu uma avaliação'],
        [/\/avaliacoes\/certificados/, 'liberou ou recolheu certificados'],
        [/\/avaliacoes\/(sortear|limpar-sorteio|atribuir)/, 'mexeu na distribuição de jurados'],
        [/\/avaliacoes\/(configuracao|jurado-categorias)/, 'alterou a configuração da avaliação'],
        [/\/avaliacoes$/, 'salvou uma avaliação'],
        [/\/inscrever$/, 'fez uma inscrição'],
        [/\/anexo-participante$/, 'enviou anexo de participante'],
        [/vincular$/, 'alterou o vínculo de um jurado'],
        [/aprovar/, 'aprovou um usuário'],
        [/\/inscricoes/, 'alterou uma inscrição'],
        [/\/eventos\/eventos/, 'alterou um evento'],
        [/\/modelos/, 'alterou um modelo']
    ];
    const frase = acao => (ACOES.find(([r]) => r.test(acao)) || [null, acao])[1];

    async function carregarUsuarios() {
        const lista = $('vc-lista');
        const pedido = perfil;
        try {
            const data = await api(`${EV_API.avaliadores}/ver-como/usuarios?perfil=${perfil}&busca=${encodeURIComponent($('vc-busca').value)}&pagina=${pagina}`);
            if (pedido !== perfil) return;
            pagina = data.pagina;
            if (!data.usuarios.length) {
                lista.innerHTML = '<div class="ev-empty">Ninguém encontrado. Só aparecem contas aprovadas.</div>';
                return;
            }
            lista.innerHTML = data.usuarios.map(u => `
                <div class="vc-usuario">
                    <div><strong>${escapeHtml(u.nome)}</strong><small>${escapeHtml(u.email)}</small></div>
                    <button type="button" class="ev-btn ev-btn-secondary ev-btn-sm" data-id="${escapeHtml(u._id)}"><i class="fas fa-eye"></i> Abrir</button>
                </div>`).join('') +
                `<div class="vc-paginas">
                    <button type="button" class="ev-btn ev-btn-secondary ev-btn-sm" data-pagina="${data.pagina - 1}" ${data.pagina <= 1 ? 'disabled' : ''}><i class="fas fa-chevron-left"></i> Anterior</button>
                    <span>Página ${data.pagina} de ${data.paginas} · ${data.total} ${data.total === 1 ? 'pessoa' : 'pessoas'}</span>
                    <button type="button" class="ev-btn ev-btn-secondary ev-btn-sm" data-pagina="${data.pagina + 1}" ${data.pagina >= data.paginas ? 'disabled' : ''}>Próxima <i class="fas fa-chevron-right"></i></button>
                </div>`;
        } catch (e) {
            lista.innerHTML = `<div class="ev-empty">${escapeHtml(e.message)}</div>`;
        }
    }

    let paginaHistorico = 1;

    async function carregarHistorico() {
        try {
            const data = await api(`${EV_API.avaliadores}/ver-como/historico?pagina=${paginaHistorico}`);
            paginaHistorico = data.pagina;
            const linhas = data.itens.map(i => `<div><time>${new Date(i.createdAt).toLocaleString('pt-BR')}</time><strong>Administrador</strong> ${escapeHtml(frase(i.acao))} em nome de ${escapeHtml(i.alvoNome)} (${escapeHtml(NOMES[i.tipo])})</div>`).join('');
            const paginas = data.paginas > 1 ? `
                <nav class="vc-paginas">
                    <button type="button" class="ev-btn ev-btn-secondary ev-btn-sm" data-pagina="${data.pagina - 1}" ${data.pagina <= 1 ? 'disabled' : ''}><i class="fas fa-chevron-left"></i> Mais novas</button>
                    <span>Página ${data.pagina} de ${data.paginas}</span>
                    <button type="button" class="ev-btn ev-btn-secondary ev-btn-sm" data-pagina="${data.pagina + 1}" ${data.pagina >= data.paginas ? 'disabled' : ''}>Mais antigas <i class="fas fa-chevron-right"></i></button>
                </nav>` : '';
            $('vc-historico').innerHTML = linhas ? linhas + paginas : '<div>Nenhuma alteração feita pelo administrador.</div>';
        } catch (e) { $('vc-historico').textContent = e.message; }
    }

    async function telasDoPerfil() {
        if (perfil === 'coordenador') return [['Painel do coordenador', '/eventos/coordenador.html'], ['Portal de jurado', '/eventos/avaliador.html']];
        if (perfil === 'avaliador') return [['Portal do jurado', '/eventos/avaliador.html']];
        if (!slugs.length) {
            const data = await api(EV_API.eventos);
            slugs = (data.eventos || []).filter(e => e.status === 'Publicado' && e.slug);
        }
        return [['Minhas inscrições', '/eventos/minhas-inscricoes.html'],
            ...slugs.map(e => [`Inscrever em: ${e.titulo || e.nome || e.slug}`, `/eventos/inscricao.html?slug=${encodeURIComponent(e.slug)}`])];
    }

    // Um iframe novo a cada abertura, para não sobrar nada da conta anterior
    function mostrar(url) {
        const f = document.createElement('iframe');
        f.title = 'Tela do usuário';
        f.allow = 'clipboard-write';
        f.src = url;
        $('vc-palco').replaceChildren(f);
    }

    function fechar() {
        window.__verComo = null;
        $('vc-palco').replaceChildren();
        $('vc-janela').hidden = true;
        carregarHistorico();
    }

    async function abrir(id) {
        try {
            const data = await api(`${EV_API.avaliadores}/ver-como`, { method: 'POST', body: JSON.stringify({ perfil, id }) });
            const pref = perfil === 'participante' ? 'participante_eventos' : 'avaliador';
            window.__verComo = { [`${pref}_token`]: data.token, [`${pref}_user`]: JSON.stringify(data.usuario) };
            const telas = await telasDoPerfil();
            $('vc-tela').innerHTML = telas.map(([nome, url]) => `<option value="${escapeHtml(url)}">${escapeHtml(nome)}</option>`).join('');
            $('vc-quem').textContent = `Você está agindo como ${data.nome} (${NOMES[perfil]})`;
            $('vc-janela').dataset.perfil = perfil;
            $('vc-janela').hidden = false;
            mostrar(telas[0][1]);
            $('vc-janela').scrollIntoView({ behavior: 'smooth' });
        } catch (e) { alert(e.message); }
    }

    const iframe = () => $('vc-palco').querySelector('iframe');

    document.querySelectorAll('.vc-perfil').forEach(b => b.addEventListener('click', () => {
        perfil = b.dataset.perfil;
        pagina = 1;
        document.querySelectorAll('.vc-perfil').forEach(x => x.classList.toggle('ativo', x === b));
        fechar();
        carregarUsuarios();
    }));
    $('vc-busca').addEventListener('input', debounce(() => { pagina = 1; carregarUsuarios(); }));
    $('vc-lista').addEventListener('click', e => {
        const nav = e.target.closest('button[data-pagina]');
        if (nav) { pagina = Number(nav.dataset.pagina); carregarUsuarios(); return; }
        const b = e.target.closest('button[data-id]');
        if (b) abrir(b.dataset.id);
    });
    $('vc-historico').addEventListener('click', e => {
        const nav = e.target.closest('button[data-pagina]');
        if (nav) { paginaHistorico = Number(nav.dataset.pagina); carregarHistorico(); }
    });
    $('vc-tela').addEventListener('change', e => mostrar(e.target.value));
    $('vc-voltar').addEventListener('click', () => iframe()?.contentWindow.history.back());
    $('vc-recarregar').addEventListener('click', () => iframe()?.contentWindow.location.reload());
    $('vc-celular').addEventListener('click', e => {
        const ligado = $('vc-janela').classList.toggle('celular');
        e.currentTarget.setAttribute('aria-pressed', ligado);
    });
    $('vc-fechar').addEventListener('click', fechar);
    document.querySelector('.ev-tab[data-tab="vercomo"]').addEventListener('click', () => {
        paginaHistorico = 1;
        carregarUsuarios();
        carregarHistorico();
    });
})();