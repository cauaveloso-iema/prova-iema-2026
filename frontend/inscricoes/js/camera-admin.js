// Painel "Prova com Face ID" dentro do gerenciamento
'use strict';
(function () {
  const API = '/api/inscricoes/camera';
  const el = (id) => document.getElementById(id);
  const aba = document.querySelector('.adm-tab[data-tab="camera"]');
  if (!aba) return;
  const aviso = (t) => { el('cam-aviso').textContent = t; };
  const link = el('cam-link');
  link.textContent = link.href;
  const estado = (v) => { el('cam-estado').textContent = v ? 'Recebendo respostas' : 'Respostas fechadas'; };

  async function chamar(rota, method = 'GET', corpo) {
    const r = await fetch(`${API}/${rota}`, {
      method, credentials: 'include',
      headers: { Authorization: `Bearer ${localStorage.getItem('auth_token')}`, 'Content-Type': 'application/json' },
      body: corpo ? JSON.stringify(corpo) : undefined
    });
    const d = await r.json();
    if (!d.success) throw new Error(d.error || 'Falha na operação.');
    return d;
  }

  let respostas = [];
  const data = (d) => d ? new Date(d).toLocaleString('pt-BR') : '—';
  const executar = async (acao) => { try { await acao(); await carregar(); } catch (e) { aviso(e.message); } };
  const modal = (aberto) => { el('modal-camera').classList.toggle('aberto', aberto); document.body.style.overflow = aberto ? 'hidden' : ''; };

  function botao(icone, titulo, acao) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'adm-btn adm-btn-ghost adm-btn-sm adm-btn-icon';
    b.title = titulo;
    b.setAttribute('aria-label', titulo);
    b.innerHTML = `<i class="fas ${icone}"></i>`;
    b.onclick = acao;
    return b;
  }

  function linha(pai, rotulo, valor) {
    const p = pai.appendChild(document.createElement('p'));
    p.appendChild(document.createElement('strong')).textContent = `${rotulo}: `;
    p.append(valor || '—');
  }

  function abrir(titulo) {
    el('cam-modal-titulo').textContent = titulo;
    el('cam-modal-corpo').replaceChildren();
    modal(true);
    return el('cam-modal-corpo');
  }

  async function ver(id) {
    try {
      const { resposta: r } = await chamar(`admin/${id}`);
      const c = abrir('Detalhes da autorização');
      linha(c, 'Aluno', r.aluno);
      linha(c, 'Turma / curso', [r.turma, r.curso].filter(Boolean).join(' · '));
      linha(c, 'Responsável', r.responsavel);
      linha(c, 'Situação', r.situacao);
      linha(c, 'Respondido em', data(r.em));
      if (r.revogadoEm) linha(c, 'Revogado em', data(r.revogadoEm));
      linha(c, 'Versão do termo', r.versao);
      linha(c, 'IP', r.ip);
      linha(c, 'Histórico', r.historico.map(h => `${data(h.em)}: ${h.autorizado ? 'autorizou' : 'não autorizou'}`).join('; '));
    } catch (e) { aviso(e.message); }
  }

  function editar(r) {
    const c = abrir('Editar responsável');
    const campo = c.appendChild(document.createElement('input'));
    campo.value = r.responsavel;
    campo.maxLength = 150;
    campo.className = 'cam-input';
    campo.setAttribute('aria-label', 'Nome do responsável');
    const salvar = c.appendChild(document.createElement('button'));
    salvar.type = 'button';
    salvar.className = 'adm-btn adm-btn-primary';
    salvar.textContent = 'Salvar';
    salvar.onclick = () => executar(async () => { await chamar(`admin/${r.id}`, 'PUT', { responsavel: campo.value }); modal(false); });
  }

  const pedir = (pergunta, acao) => () => { if (window.confirm(pergunta)) executar(acao); };

  function desenhar() {
    const termo = el('cam-busca').value.trim().toLowerCase();
    const filtro = el('cam-filtro').value;
    const lista = respostas.filter(r => (!filtro || r.situacao === filtro)
      && `${r.aluno} ${r.responsavel} ${r.turma}`.toLowerCase().includes(termo));
    const corpo = el('cam-corpo');
    corpo.replaceChildren();
    aviso(lista.length ? '' : 'Nenhuma resposta encontrada.');
    for (const r of lista) {
      const tr = corpo.insertRow();
      for (const v of [r.aluno, r.turma, r.responsavel]) tr.insertCell().textContent = v;
      const selo = tr.insertCell().appendChild(document.createElement('span'));
      selo.className = `adm-badge adm-badge-${{ Autorizado: 'aprovada', Revogado: 'pendente' }[r.situacao] || 'cancelada'}`;
      selo.textContent = r.situacao;
      tr.insertCell().textContent = data(r.em);
      tr.insertCell().append(
        botao('fa-eye', 'Ver', () => ver(r.id)),
        botao('fa-pen', 'Editar', () => editar(r)),
        r.revogadoEm
          ? botao('fa-rotate-left', 'Reativar', pedir('Reativar esta resposta?', () => chamar(`admin/${r.id}/reativar`, 'PUT')))
          : botao('fa-ban', 'Revogar', pedir(`Revogar a autorização de ${r.aluno}?`, () => chamar(`admin/${r.id}/revogar`, 'PUT'))),
        botao('fa-trash', 'Excluir', pedir(`Excluir a resposta de ${r.aluno}? O responsável poderá responder de novo.`, () => chamar(`admin/${r.id}`, 'DELETE')))
      );
    }
  }

  async function carregar() {
    const [cfg, lista] = await Promise.all([chamar('config'), chamar('admin')]);
    const chk = el('cam-ativo');
    chk.checked = cfg.receber;
    chk.disabled = false;
    estado(cfg.receber);
    el('cam-prova').textContent = `Prova com Face ID no admin-config: ${cfg.provaComFace ? 'ativada' : 'desativada'}.`;
    respostas = lista.respostas;
    desenhar();
  }

  el('cam-busca').oninput = el('cam-filtro').onchange = desenhar;
  el('cam-ativo').onchange = async (e) => {
    const receber = e.target.checked;
    if (!window.confirm(receber ? 'Voltar a receber respostas?' : 'Parar de receber respostas?')) { e.target.checked = !receber; return; }
    try { await chamar('config', 'PUT', { receber }); estado(receber); } catch (err) { e.target.checked = !receber; aviso(err.message); }
  };
  el('cam-copiar').onclick = () => navigator.clipboard.writeText(link.href).then(() => aviso('Link copiado.'));
  aba.addEventListener('click', () => carregar().catch(e => aviso(e.message)));
})();