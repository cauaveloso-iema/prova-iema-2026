// Telas de backup: o de cada escola (admin) e o completo (super_admin, em Instituições)
(() => {
  const esc = v => String(v ?? '').replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
  const pedir = async (url, opcoes = {}, escola) => {
    const r = await fetch(url, { ...opcoes, headers: {
      Authorization: 'Bearer ' + localStorage.getItem('auth_token'),
      ...(escola ? { 'X-Instituicao': escola } : {}) } });
    if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error || 'Falha na operação (' + r.status + ')');
    return r;
  };
  const json = async (...a) => (await pedir(...a)).json();
  const baixar = async (url, nome, escola) => {
    const link = document.createElement('a');
    link.href = URL.createObjectURL(await (await pedir(url, {}, escola)).blob());
    link.download = nome;
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 60000);
  };
  const linhas = (lista, botoes) => lista.length
    ? lista.map(b => `<tr><td>${esc(new Date(b.data).toLocaleString('pt-BR'))}</td><td>${b.tipo === 'manual' ? 'Manual' : esc(b.tipo)}</td>
        <td>${esc(typeof b.tamanho === 'number' ? (b.tamanho / 1048576).toFixed(2) + ' MB' : b.tamanho)}</td><td data-nome="${esc(b.nome)}">${botoes}</td></tr>`).join('')
    : '<tr><td colspan="4">Nenhum backup ainda.</td></tr>';

  // monta um quadro com botão de criar, tabela e ações
  function quadro(el, { titulo, texto, botoes, listar, criar, acoes }) {
    el.innerHTML = `<h2>${esc(titulo)}</h2><p>${esc(texto)}</p>
      <p><button type="button" data-b="criar">Fazer backup agora</button> <span role="status"></span></p>
      <div style="overflow-x:auto"><table style="width:100%;text-align:left"><thead><tr><th>Data</th><th>Tipo</th><th>Tamanho</th><th>Ações</th></tr></thead><tbody></tbody></table></div>`;
    const aviso = el.querySelector('[role=status]'), corpo = el.querySelector('tbody');
    const atualizar = async () => { corpo.innerHTML = linhas(await listar(), botoes); };
    el.onclick = async e => {
      const botao = e.target.closest('[data-b]');
      if (!botao) return;
      e.stopPropagation();
      const nome = botao.closest('[data-nome]')?.dataset.nome, acao = botao.dataset.b;
      botao.disabled = true;
      try {
        aviso.textContent = 'Aguarde…';
        const msg = acao === 'criar' ? await criar(t => { aviso.textContent = t; }) : await acoes[acao](nome);
        aviso.textContent = msg || '';
        await atualizar();
      } catch (erro) { aviso.textContent = erro.message; }
      botao.disabled = false;
    };
    atualizar().catch(erro => { aviso.textContent = erro.message; });
  }

  const BASE = '/api/admin/backup-escola';
  window.painelBackupEscola = (el, { escola, superAdmin, nome } = {}) => quadro(el, {
    titulo: nome ? 'Backup de ' + nome : 'Backup da escola',
    texto: 'Contém somente os dados desta escola. Recuperar devolve registros apagados, sem alterar os que existem.',
    botoes: '<button type="button" data-b="recuperar">Recuperar</button>' +
      (superAdmin ? ' <button type="button" data-b="baixar">Baixar</button> <button type="button" data-b="excluir">Excluir</button>' : ''),
    listar: async () => (await json(BASE, {}, escola)).backups,
    criar: async () => `Backup criado com ${(await json(BASE, { method: 'POST' }, escola)).total} registros.`,
    acoes: {
      recuperar: async n => {
        if (!confirm('Devolver os registros que estão neste backup e não existem mais?')) return '';
        const r = await json(`${BASE}/${n}/recuperar`, { method: 'POST' }, escola);
        return `${r.recuperados} registro(s) recuperado(s).`;
      },
      baixar: n => baixar(`${BASE}/${n}/download`, n, escola),
      excluir: async n => { if (confirm('Excluir este backup?')) await json(`${BASE}/${n}`, { method: 'DELETE' }, escola); }
    }
  });

  const TUDO = '/api/admin/backups';
  window.painelBackupCompleto = el => quadro(el, {
    titulo: 'Backup completo do sistema',
    texto: 'Todas as escolas juntas. Para restaurar, use a tela Backups do sistema.',
    botoes: '<button type="button" data-b="baixar">Baixar</button>',
    listar: async () => (await json(TUDO)).backups,
    criar: async avisar => {
      const { jobId } = await json(TUDO + '/criar', { method: 'POST' });
      for (;;) {
        await new Promise(r => setTimeout(r, 2000));
        const { job } = await json(TUDO + '/job/' + jobId);
        if (job.estado === 'erro') throw new Error(job.erro);
        if (job.estado === 'concluido') return 'Backup completo criado.';
        avisar(`${job.mensagem || job.fase} (${job.progresso}%)`);
      }
    },
    acoes: { baixar: n => baixar(`${TUDO}/download/${n}`, n) }
  });

  // admin.html: o admin da escola não vê as áreas que são do servidor inteiro
  const papel = (() => { try { return JSON.parse(localStorage.getItem('user_data'))?.role; } catch (_) { return null; } })();
  if (papel === 'admin' && location.pathname.endsWith('/admin.html')) {
    const estilo = document.createElement('style');
    estilo.textContent = ['monitoramento', 'omr-debug', 'onesignal'].map(s => `[data-section="${s}"]`).join(',') + '{display:none!important}';
    document.head.append(estilo);
  }
})();
