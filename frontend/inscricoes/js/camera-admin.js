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

  function botao(texto, acao) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'adm-btn adm-btn-ghost adm-btn-sm';
    b.textContent = texto;
    b.onclick = async () => {
      if (!window.confirm(`${texto}?`)) return;
      try { await acao(); await carregar(); } catch (e) { aviso(e.message); }
    };
    return b;
  }

  async function carregar() {
    const [cfg, lista] = await Promise.all([chamar('config'), chamar('admin')]);
    const chk = el('cam-ativo');
    chk.checked = cfg.receber;
    chk.disabled = false;
    estado(cfg.receber);
    el('cam-prova').textContent = `Prova com Face ID no admin-config: ${cfg.provaComFace ? 'ativada' : 'desativada'}.`;
    const corpo = el('cam-corpo');
    corpo.replaceChildren();
    aviso(lista.respostas.length ? '' : 'Nenhuma resposta ainda.');
    for (const r of lista.respostas) {
      const tr = corpo.insertRow();
      for (const v of [r.aluno, r.turma, r.responsavel, r.autorizado ? 'Autorizou' : 'Não autorizou', r.confirmadoEm ? 'Confirmada' : 'A confirmar']) {
        const td = tr.insertCell();
        const cor = { Autorizou: 'aprovada', Confirmada: 'concluida', 'Não autorizou': 'cancelada', 'A confirmar': 'pendente' }[v];
        const alvo = cor ? td.appendChild(document.createElement('span')) : td;
        if (cor) alvo.className = `adm-badge adm-badge-${cor}`;
        alvo.textContent = v;
      }
      const acoes = tr.insertCell();
      if (!r.confirmadoEm) acoes.append(botao('Confirmar', () => chamar(`admin/${r.id}/confirmar`, 'PUT')));
      acoes.append(botao('Remover', () => chamar(`admin/${r.id}`, 'DELETE')));
    }
  }

  el('cam-ativo').onchange = async (e) => {
    const receber = e.target.checked;
    if (!window.confirm(receber ? 'Voltar a receber respostas?' : 'Parar de receber respostas?')) { e.target.checked = !receber; return; }
    try { await chamar('config', 'PUT', { receber }); estado(receber); } catch (err) { e.target.checked = !receber; aviso(err.message); }
  };
  el('cam-copiar').onclick = () => navigator.clipboard.writeText(link.href).then(() => aviso('Link copiado.'));
  aba.addEventListener('click', () => carregar().catch(e => aviso(e.message)));
})();