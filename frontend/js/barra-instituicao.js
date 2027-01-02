// Seletor de instituição e sistema conforme os setores que a escola tem
(async () => {
  const token = localStorage.getItem('auth_token');
  if (!token) return;
  const r = await fetch('/api/instituicoes/atual', { headers: { Authorization: 'Bearer ' + token } });
  if (!r.ok) return;
  const { atual, lista, perfis, ocultas = [] } = await r.json();
  const iema = atual?.slug === 'iema-centro';
  if (!lista && iema) return; // IEMA Centro igual à de antes
  const esc = v => String(v ?? '').replace(/[&<>"]/g, c => '&#' + c.charCodeAt(0) + ';');
  const marca = id => id + '|' + token;
  const abrir = id => {
    sessionStorage.setItem('inst_sel', marca(id));
    document.cookie = 'inst=' + id + ';path=/;SameSite=Lax' + (id ? '' : ';max-age=0');
    location.href = id ? '/admin.html' : '/instituicoes.html';
  };
  if (lista?.length && location.pathname.endsWith('/admin.html') && !location.search.includes('geral=1')) {
    if (atual && document.referrer.includes('/instituicoes.html')) sessionStorage.setItem('inst_sel', marca(atual._id));
    if (!atual || sessionStorage.getItem('inst_sel') !== marca(atual._id)) return abrir('');
  }
  const topo = document.querySelector('.sidebar-header');
  if (topo) {
    const box = document.createElement('div');
    box.style.cssText = 'margin:10px 12px;padding:10px;border-radius:10px;background:#1e293b;color:#fff;font-size:12px;text-align:center';
    box.innerHTML = (atual?.logo ? `<img src="${esc(atual.logo)}" alt="" style="max-height:56px;display:block;margin:0 auto 8px">` : '') +
      (lista ? `<select style="width:100%;padding:8px;background:#fff;color:#111"><option value="">Central das instituições</option>${lista.map(i => `<option value="${i._id}" ${i._id === atual?._id ? 'selected' : ''}>${esc(i.nome)}</option>`).join('')}</select>` : esc(atual?.nome));
    if (lista) box.querySelector('select').onchange = e => abrir(e.target.value);
    topo.after(box);
  }
  if (!atual || iema) return;
  window.epQuery = '?instituicao=' + atual.slug; // usado nos links públicos

  // nomes usados nas telas para cada setor
  const NOMES = { setor_pedagogico: ['setor pedagógico'], coordenacao_patio: ['coordenação de pátio', 'coord. pátio'], cozinha: ['cozinha'],
    gestao_geral: ['gestão geral'], enfermaria: ['enfermaria'], supervisao: ['supervisão'], psicologia: ['psicologia'],
    'assistente-social': ['assistente social', 'assist. social', 'assistência social'], protagonismo: ['protagonismo'], biblioteca: ['biblioteca'],
    secretaria: ['secretaria'], recepcao: ['recepção'], 'gestao-adm': ['gestão adm', 'gestão administrativa'], professor: ['professores', 'professor'] };
  const fora = perfis.filter(p => !atual.perfis.includes(p));
  const nomes = new Set(fora.flatMap(p => NOMES[p] || []));
  ocultas.forEach(s => nomes.add(s.replace(/-/g, ' ')));
  const sel = [...ocultas.map(s => `[data-section="${s}"]`), ...fora.flatMap(p => [`option[value="${p}"]`, `[data-role="${p}"]`,
    `[data-perfil="${p}"]`, `[id="total-${p.replace(/_/g, '-')}"]`, `[onclick*="'${p}'"]`])].join(',');
  const some = el => { el.style.setProperty('display', 'none', 'important'); if (el.tagName === 'OPTION') el.hidden = el.disabled = true; };
  const ocultar = () => {
    if (sel) document.querySelectorAll(sel).forEach(el => some(el.closest('.nav-item, .stat-card, .perfil-item') || el));
    // cartões e itens identificados só pelo texto
    document.querySelectorAll('span, h3, h4, div, a, button, strong, label').forEach(el => {
      if (el.children.length > 1) return;
      const t = el.textContent.replace(/[^\p{L}. ]/gu, '').trim().toLowerCase();
      if (!nomes.has(t)) return;
      const alvo = el.closest('.perfil-item, .nav-item, .nav-link, li, [onclick], [class*="card"], button, label');
      if (alvo && alvo.textContent.trim().length < 120) some(alvo);
    });
  };
  let agendado;
  ocultar();
  new MutationObserver(() => { if (!agendado) agendado = requestAnimationFrame(() => { agendado = 0; ocultar(); }); })
    .observe(document.body, { childList: true, subtree: true });
})();
