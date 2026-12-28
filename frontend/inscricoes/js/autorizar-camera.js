'use strict';
(function () {
  const API = '/api/inscricoes/camera';
  const el = (id) => document.getElementById(id);
  const avisar = (t) => { el('aviso').textContent = t; if (t) el('aviso').scrollIntoView({ block: 'nearest' }); };

  async function json(url, corpo) {
    const r = await fetch(url, corpo ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(corpo) } : undefined);
    const d = await r.json();
    if (!d.success) throw new Error(d.error || 'Falha na operação.');
    return d;
  }

  function preencher(select, itens, primeira) {
    select.replaceChildren(new Option(primeira, ''), ...itens.map(i => new Option(i.texto, i.valor)));
  }

  let espera;
  function buscar() {
    clearTimeout(espera);
    espera = setTimeout(async () => {
      try {
        const q = new URLSearchParams({ turma: el('turma').value, curso: el('curso').value, nome: el('busca').value.trim() });
        const d = await json(`${API}/alunos?${q}`);
        preencher(el('aluno'), d.alunos.map(a => ({ valor: a.id, texto: `${a.nome} ${a.turma}` })),
          d.alunos.length ? 'Selecione o aluno' : 'Nenhum aluno (escolha a turma ou digite 3 letras)');
      } catch (e) { avisar(e.message); }
    }, 400);
  }

  async function assinar(o) {
    const c = await navigator.credentials.get({ publicKey: {
      challenge: b64urlParaBuf(o.challenge), rpId: o.rpId, timeout: o.timeout, userVerification: o.userVerification,
      allowCredentials: o.allowCredentials.map(a => ({ type: 'public-key', id: b64urlParaBuf(a.id), transports: a.transports.length ? a.transports : undefined }))
    } });
    return { id: c.id, response: {
      clientDataJSON: bufParaB64url(c.response.clientDataJSON),
      authenticatorData: bufParaB64url(c.response.authenticatorData),
      signature: bufParaB64url(c.response.signature)
    } };
  }

  async function responder(autorizado) {
    const corpo = { alunoId: el('aluno').value, nome: el('nome').value.trim(), cpf: el('cpf').value.replace(/\D/g, ''), autorizado };
    if (!corpo.alunoId || !corpo.nome || corpo.cpf.length !== 11) return avisar('Escolha o aluno e informe seu nome e CPF.');
    if (!el('li').checked) return avisar('Marque que leu o termo.');
    el('sim').disabled = el('nao').disabled = true;
    try {
      avisar('Use a digital, o rosto ou o PIN do seu celular.');
      let d = await json(`${API}/iniciar`, corpo);
      if (d.cadastrar) {
        await registrarPasskey({ cpf: corpo.cpf, nome: corpo.nome });
        avisar('Passkey criada. Toque de novo no botão da sua resposta para confirmar.');
        return;
      }
      d = await json(`${API}/responder`, { credential: await assinar(d.opcoes) });
      mostrar(4);
      el('resultado').textContent = d.autorizado
        ? 'Você autorizou o uso da câmera nas provas.'
        : 'Você não autorizou o uso da câmera. O aluno fará as provas sem ela.';
      document.querySelector('.cam-fim').hidden = false;
    } catch (e) {
      avisar(e.name === 'NotAllowedError' ? 'Biometria cancelada ou tempo esgotado.' : e.message);
    } finally {
      el('sim').disabled = el('nao').disabled = false;
    }
  }

  el('cpf').oninput = (e) => {
    e.target.value = e.target.value.replace(/\D/g, '').slice(0, 11)
      .replace(/(\d{3})(\d)/, '$1.$2').replace(/(\d{3})(\d)/, '$1.$2').replace(/(\d{3})(\d{1,2})$/, '$1-$2');
  };
  // Passo a passo
  function mostrar(n) {
    document.querySelectorAll('[data-passo]').forEach(s => { s.hidden = Number(s.dataset.passo) !== n; });
    document.querySelectorAll('#passos .stepper-item').forEach(i => {
      const p = Number(i.dataset.step);
      i.classList.toggle('active', p === n);
      i.classList.toggle('done', p < n);
    });
    document.querySelector('.cam-topo').hidden = n === 0;
    el('passos').hidden = n === 0;
    avisar('');
    window.scrollTo(0, 0);
  }
  document.querySelectorAll('[data-ir]').forEach(b => b.onclick = () => {
    const n = Number(b.dataset.ir);
    if (n >= 2 && !el('aluno').value) return avisar('Selecione o aluno.');
    if (n === 3 && (!el('nome').value.trim() || el('cpf').value.replace(/\D/g, '').length !== 11)) return avisar('Informe seu nome e CPF.');
    mostrar(n);
  });
  mostrar(0);
  el('concluir').onclick = () => location.reload(); // volta para a tela inicial, como na biometria
  json(`${API}/aberto`).then(d => {
    if (d.aberto) return;
    const b = document.querySelector('.hero-intro [data-ir]');
    b.disabled = true;
    b.textContent = 'A escola não está recebendo respostas no momento';
  }).catch(() => {});

  el('turma').onchange = el('curso').onchange = buscar;
  el('busca').oninput = buscar;
  el('sim').onclick = () => responder(true);
  el('nao').onclick = () => responder(false);

  // Mesmas listas da tela de biometria
  Promise.all([
    json('/api/visitas-publico/turmas?contexto=biometria'),
    json('/api/visitas-publico/cursos?contexto=biometria')
  ]).then(([t, c]) => {
    const itens = (l) => (l || []).map(x => ({ valor: x.nome || x, texto: x.nome || x }));
    preencher(el('turma'), itens(t.turmas), 'Todas as turmas');
    preencher(el('curso'), itens(c.cursos), 'Todos os cursos');
  }).catch(e => avisar('Não foi possível carregar turmas e cursos: ' + e.message));
})();