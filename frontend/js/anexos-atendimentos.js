// Painel de documentos anexados (Gestão Geral: completo | Supervisão: somente leitura)
(function () {
'use strict';
if (window.AnexosAtendimento) return;
const API = '/api/gestao-atendimento/anexos';
const TIPOS = { atestado: 'Atestado', boletim_ocorrencia: 'Boletim de ocorrência', declaracao: 'Declaração', laudo: 'Laudo', documento_pessoal: 'Documento pessoal', outros: 'Outros' };
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const auth = () => ({ Authorization: `Bearer ${localStorage.getItem('auth_token')}` });
let grupoForm = null;

async function api(url, op = {}) {
  const r = await fetch(API + url, { ...op, headers: { ...auth(), ...op.headers } });
  const d = await r.json().catch(() => ({}));
  if (!r.ok || !d.success) throw new Error(d.error || `Erro ${r.status}`);
  return d;
}

async function reduzir(f) {
  if (!f.type.startsWith('image/')) return f;
  try {
    const img = await createImageBitmap(f);
    const k = Math.min(1, 1800 / Math.max(img.width, img.height));
    const c = document.createElement('canvas');
    c.width = img.width * k; c.height = img.height * k;
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    return await new Promise(ok => c.toBlob(ok, 'image/jpeg', 0.8));
  } catch (e) { return f; }
}

async function abrir(id, imprimir) {
  const win = window.open('', '_blank'); // no clique, para não ser bloqueado
  if (!win) return alert('Permita pop-ups neste site.');
  try {
    const r = await fetch(`${API}/arquivo/${id}`, { headers: auth() });
    if (!r.ok) throw new Error(`Erro ${r.status}`);
    const blob = await r.blob();
    const url = URL.createObjectURL(blob);
    if (!imprimir || !blob.type.startsWith('image/')) { win.location = url; return; }
    win.document.write('<style>img{max-width:100%;max-height:96vh}</style>');
    const img = win.document.createElement('img');
    img.onload = () => win.print();
    img.src = url;
    win.document.body.appendChild(img);
  } catch (e) { win.close(); alert('Não foi possível abrir: ' + e.message); }
}

function montar(alvo, grupo, { leitura = false, alunoNome = '' } = {}) {
  const box = document.createElement('div');
  box.className = 'border rounded p-3 my-3 bg-white';
  box.innerHTML = `
    <h6><i class="fas fa-paperclip"></i> Documentos anexados</h6>
    <ul class="list-group mb-2" data-r="lista"></ul>
    ${leitura ? '' : `<div class="d-flex flex-wrap gap-2">
      <select class="form-select form-select-sm w-auto" data-r="tipo" aria-label="Tipo de documento">${Object.entries(TIPOS).map(([v, l]) => `<option value="${v}">${l}</option>`).join('')}</select>
      <input type="file" class="form-control form-control-sm w-auto" accept="image/*,application/pdf" data-r="arquivo" aria-label="Arquivo">
      <button type="button" class="btn btn-sm btn-outline-primary" data-a="link"><i class="fas fa-mobile-alt"></i> Link para foto no celular</button>
    </div><div data-r="link" class="mt-2"></div>`}`;
  alvo.appendChild(box);
  const q = n => box.querySelector(`[data-r="${n}"]`);
  let ultimo = '';

  async function atualizar() {
    try {
      const { anexos } = await api('/' + grupo);
      const html = anexos.map(a => `<li class="list-group-item d-flex justify-content-between align-items-center gap-2 small">
        <span class="text-break"><strong>${esc(TIPOS[a.tipo])}</strong><br>${esc(a.nome)}</span>
        <span class="text-nowrap">
          <button type="button" class="btn btn-sm btn-outline-primary" data-a="ver" data-id="${a._id}" aria-label="Visualizar"><i class="fas fa-eye"></i></button>
          <button type="button" class="btn btn-sm btn-outline-secondary" data-a="imprimir" data-id="${a._id}" aria-label="Imprimir"><i class="fas fa-print"></i></button>
          ${leitura ? '' : `<button type="button" class="btn btn-sm btn-outline-danger" data-a="excluir" data-id="${a._id}" aria-label="Excluir"><i class="fas fa-trash"></i></button>`}
        </span></li>`).join('') || '<li class="list-group-item small text-muted">Nenhum documento anexado.</li>';
      if (html !== ultimo) q('lista').innerHTML = ultimo = html;
    } catch (e) { q('lista').innerHTML = `<li class="list-group-item small text-danger">${esc(e.message)}</li>`; ultimo = ''; }
  }

  box.addEventListener('change', async e => {
    if (e.target.dataset.r !== 'arquivo' || !e.target.files[0]) return;
    const f = e.target.files[0];
    e.target.disabled = true;
    try {
      await api(`/${grupo}?${new URLSearchParams({ tipo: q('tipo').value, nome: f.name })}`,
        { method: 'POST', headers: { 'Content-Type': 'application/octet-stream' }, body: await reduzir(f) });
      await atualizar();
    } catch (err) { alert('Não foi possível anexar (limite de 8 MB): ' + err.message); }
    e.target.disabled = false;
    e.target.value = '';
  });

  box.addEventListener('click', async e => {
    const b = e.target.closest('[data-a]');
    if (!b) return;
    const { a, id } = b.dataset;
    try {
      if (a === 'ver' || a === 'imprimir') abrir(id, a === 'imprimir');
      if (a === 'excluir' && await confirm('Excluir este documento?')) { await api('/arquivo/' + id, { method: 'DELETE' }); atualizar(); }
      if (a === 'link') {
        const d = await api(`/${grupo}/link`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ alunoNome }) });
        q('link').innerHTML = `${d.qr ? `<img src="${d.qr}" alt="QR Code do link" width="160"><br>` : ''}
          <div class="input-group input-group-sm"><input class="form-control" readonly value="${esc(d.url)}"><button type="button" class="btn btn-primary" data-a="copiar">Copiar link</button></div>
          <small class="text-muted">Vale por 30 minutos. As fotos aparecem aqui automaticamente.</small>`;
      }
      if (a === 'copiar') {
        const campo = q('link').querySelector('input');
        campo.select();
        if (navigator.clipboard) await navigator.clipboard.writeText(campo.value); else document.execCommand('copy');
        b.textContent = 'Copiado';
      }
    } catch (err) { alert(err.message); }
  });

  atualizar();
  if (!leitura) {
    const timer = setInterval(() => {
      if (!box.isConnected) return clearInterval(timer);
      if (box.offsetParent) atualizar();
    }, 5000);
  }
  return box;
}

window.AnexosAtendimento = {
  montar,
  // Formulário de registro: cria um grupo temporário
  iniciarFormulario(alunoNome) {
    document.getElementById('anexosFormulario')?.remove();
    const botao = document.querySelector('#formAtendimento .btn-primary-custom');
    if (!botao) return;
    const alvo = document.createElement('div');
    alvo.id = 'anexosFormulario';
    botao.parentElement.before(alvo);
    grupoForm = `tmp-${Date.now().toString(36)}-${Array.from(crypto.getRandomValues(new Uint32Array(3)), n => n.toString(36)).join('')}`;
    montar(alvo, grupoForm, { alunoNome });
  },
  async vincular(atendimentoId) {
    if (!grupoForm) return;
    try {
      await api(`/${grupoForm}/vincular`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ atendimentoId }) });
      grupoForm = null;
      document.getElementById('anexosFormulario')?.remove();
    } catch (e) { alert('Atendimento salvo, mas os documentos não foram vinculados: ' + e.message); }
  }
};
})();