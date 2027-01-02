// Na tela de cadastro, pergunta a instituição quando há mais de uma
(async () => {
  const lista = await fetch('/api/instituicoes/publicas').then(r => r.ok ? r.json() : []).catch(() => []);
  if (lista.length < 2) return;
  const atual = new URLSearchParams(location.search).get('instituicao') || document.cookie.match(/(?:^|; )inst_pub=([a-z0-9-]+)/)?.[1];
  const s = document.createElement('select');
  s.setAttribute('aria-label', 'Instituição');
  s.style.cssText = 'display:block;margin:12px auto;padding:10px;max-width:360px;width:90%;border-radius:8px;background:#fff;color:#111';
  s.add(new Option('Escolha sua instituição', ''));
  lista.forEach(i => s.add(new Option(i.nome, i.slug, false, i.slug === atual)));
  s.onchange = () => { if (!s.value) return; document.cookie = 'inst_pub=' + s.value + ';path=/;SameSite=Lax;max-age=86400'; const u = new URL(location.href); u.searchParams.set('instituicao', s.value); location.replace(u); };
  document.body.prepend(s);
  // sem escolha, não deixa enviar o cadastro
  if (!atual) document.addEventListener('click', e => { if (e.target.closest('button, [type=submit]')) { e.preventDefault(); e.stopImmediatePropagation(); s.focus(); alert('Escolha sua instituição primeiro.'); } }, true);
})();
