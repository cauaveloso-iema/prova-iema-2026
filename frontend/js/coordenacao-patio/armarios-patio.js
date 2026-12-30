// Módulo Armários (dentro da Coordenação de Pátio)
// Registro no mesmo fluxo da Gestão Geral: QR Code ou manual → aluno → formulário → registrar
(() => {
const $ = id => document.getElementById('arm-' + id);
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const esperar = ms => new Promise(ok => setTimeout(ok, ms));
const dataBR = d => d ? new Date(d).toLocaleDateString('pt-BR') : '-';
let alunos = [], regs = [], aluno = null, editando = null;
let tela = 'patio', modo = 'auto', scanner = null, lendo = false, salvando = false;
const SPINNER = '<i class="fas fa-spinner fa-spin"></i>';
const trocas = r => r?.trocasChave || [];
const textoTroca = t => `${t.numeroChave || 'sem número'} (${dataBR(t.data)})`;
const textoTrocas = r => trocas(r).map(textoTroca).join(', ');
// Uma linha por chave entregue, da mais recente para a mais antiga
const entregas = lista => lista.flatMap(r => trocas(r).map(t => ({ ...t, r }))).sort((x, y) => new Date(y.data) - new Date(x.data));

async function api(rota = '', method = 'GET', body) {
  const r = await fetch('/api/armarios' + rota, { method, body: body && JSON.stringify(body),
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token } });
  const d = await r.json();
  if (!d.success) throw new Error(d.error || 'Erro na requisição');
  return d;
}

// ---------- Câmera (uma operação por vez, para nunca ficar ligada sozinha) ----------
let fila = Promise.resolve();
const camera = fn => (fila = fila.then(fn).catch(e => console.warn('Câmera:', e)));

const desligar = () => camera(async () => {
  if (!scanner) return;
  const s = scanner; scanner = null;
  await s.stop(); s.clear();
});

const ligar = () => camera(async () => {
  // Espera a câmera das refeições terminar de abrir antes de desligá-la
  while (__scannerIniciando) await esperar(150);
  await pararScannerAutomatico();
  if (scanner || tela !== 'novo' || modo !== 'auto' || aluno) return;
  $('erroCamera').textContent = '';
  lendo = false;
  const s = new Html5Qrcode('arm-leitor');
  try {
    await s.start({ facingMode: 'environment' }, { fps: 10, qrbox: { width: 250, height: 250 }, aspectRatio: 1 }, lerQR, () => {});
    scanner = s;
  } catch (e) {
    $('erroCamera').textContent = 'Não foi possível abrir a câmera. Use o modo Manual.';
  }
});

async function lerQR(texto) {
  if (lendo) return;
  const partes = texto.split(/[^A-Za-z0-9]+/);
  const a = alunos.find(x => [x._id, x.matricula].some(v => v && partes.includes(String(v))));
  if (!a) return notificar('Estudante não reconhecido neste QR Code');
  lendo = true;
  await desligar();
  selecionar(a._id);
}

// ---------- Telas ----------
function ver(v) {
  tela = v;
  ['painel', 'novo', 'lista', 'rel'].forEach(id => $(id).hidden = id !== v);
  document.getElementById('moduloPatio').hidden = v !== 'patio';
  $('cabecalho').hidden = $('menu').hidden = v === 'patio';
  document.querySelectorAll('#arm-menu [data-v]').forEach(b => b.classList.toggle('active', b.dataset.v === v));
}

async function abrir(v) {
  await desligar();
  ver(v);
  if (v === 'patio') return setModo('automatico');
  await pararScannerAutomatico();
  if (v === 'novo') { limpar(); setModoArm('auto'); }
  await carregar();
}

function setModoArm(m) {
  modo = m;
  limparAluno();
  $('modoAuto').classList.toggle('active', m === 'auto');
  $('modoManual').classList.toggle('active', m === 'manual');
  $('auto').hidden = m !== 'auto';
  $('manual').hidden = m !== 'manual';
  if (m === 'auto') ligar(); else { desligar(); listarAlunos(); }
}

// ---------- Aluno e formulário ----------
function listarAlunos() {
  const t = $('busca').value.trim().toLowerCase(), tu = $('turma').value;
  if (!t && !tu) return $('listaAlunos').innerHTML = '<div class="text-center text-muted py-3">Selecione uma turma ou digite o nome do aluno</div>';
  const lista = alunos.filter(a => (!tu || String(a.turma) === tu) && `${a.nome} ${a.matricula}`.toLowerCase().includes(t));
  $('listaAlunos').innerHTML = lista.length ? '<div class="list-group">' + lista.map(a => `
    <button type="button" class="list-group-item list-group-item-action d-flex justify-content-between align-items-center" data-id="${a._id}">
      <span><strong>${esc(a.nome)}</strong><br><small class="text-muted">${esc(a.matricula || 'Sem matrícula')} • ${esc(a.turma || '-')}</small></span>
      <i class="fas fa-hand-pointer fa-2x text-primary"></i>
    </button>`).join('') + '</div>' : '<div class="text-center text-muted py-3">Nenhum aluno encontrado</div>';
}

function limparAssinaturaArm() {
  pararMonitoramentoSessaoAluno('armario');
  Object.assign(sessao, { sessaoId: null, assinaturaCapturada: null, qrCodeDataUrl: null });
  mostrarSituacao();
}

function limparAluno() {
  aluno = null;
  $('dados').hidden = true;
  $('campoChave').hidden = true;
  $('numero').value = $('obs').value = '';
  limparAssinaturaArm();
}

function limpar() {
  editando = null;
  $('titulo').textContent = 'Registrar armário';
  $('salvar').textContent = 'Registrar armário';
  $('busca').value = $('turma').value = '';
  limparAluno();
}

async function selecionar(id, registro) {
  // Aluno que já tem armário: abre o registro existente em vez de falhar ao salvar
  const existente = registro || regs.find(r => r.alunoId === id);
  limparAluno();
  let a = alunos.find(x => x._id === id);
  if (!a && existente) a = { _id: id, nome: existente.alunoNome, matricula: existente.matricula, turma: existente.turma };
  if (!a) return;
  try { a = { ...a, ...(await api('/alunos/' + id)).aluno }; } catch (e) { /* segue sem foto e curso */ }
  aluno = a;
  editando = existente ? existente._id : null;
  $('titulo').textContent = existente ? 'Editar armário' : 'Registrar armário';
  $('salvar').textContent = existente ? 'Salvar alterações' : 'Registrar armário';
  $('foto').src = a.fotoPerfil || gerarAvatarSVG(a.nome);
  $('foto').onerror = () => { $('foto').onerror = null; $('foto').src = gerarAvatarSVG(a.nome); };
  $('nome').textContent = a.nome || '-';
  $('matricula').textContent = a.matricula || 'Não informada';
  $('turmaAluno').textContent = a.turma || 'Não informada';
  $('curso').textContent = a.curso || 'Não informado';
  if (existente) {
    $('numero').value = existente.numero;
    $('obs').value = existente.observacoes || '';
    if (!registro) notificar(`Este aluno já está com o armário ${existente.numero}`);
  }
  mostrarChave(existente);
  $('dados').hidden = false;
  $('dados').scrollIntoView({ behavior: 'smooth' });
}

// ---------- Assinatura (modal da Gestão Geral: QR Code ou assinar aqui) ----------
const sessao = estadoSessaoAssinaturaAluno.armario;
const mostrarSituacao = () => $('situacao').innerHTML = sessao.assinaturaCapturada
  ? `<div class="alert alert-success mt-2"><i class="fas fa-check-circle"></i> Assinatura capturada<br><img src="${esc(sessao.assinaturaCapturada)}" alt="Assinatura" style="max-height:90px;max-width:100%;background:#fff"></div>` : '';
atualizarStatusAssinadoAluno = mostrarSituacao;
mostrarBlocoCompactoAssinaturaAluno = mostrarSituacao;
// Cada modal cria um canvas novo: religa os eventos de desenho
const iniciarCanvas = inicializarCanvasAlunoInline;
inicializarCanvasAlunoInline = m => {
  if (__inlineCanvasAlunoState.canvas !== safeGet('modalAlunoCanvasAssinatura')) __inlineCanvasAlunoState.inicializado = false;
  iniciarCanvas(m);
};

async function colherAssinatura() {
  const numero = $('numero').value.trim();
  if (!aluno || !numero) return notificar('Informe o número do armário');
  limparAssinaturaArm();
  sessao.sessaoId = gerarUUID();
  try {
    await api('/sessao', 'POST', { sessaoId: sessao.sessaoId, dadosAtendimento: {
      alunoId: aluno._id, alunoNome: aluno.nome, alunoMatricula: aluno.matricula, alunoTurma: aluno.turma, alunoCurso: aluno.curso,
      tipoAssinante: 'aluno', motivoLabel: `Armário nº ${numero}`, observacoes: $('obs').value, data: new Date().toISOString() } });
    const url = `${location.origin}/gestao-geral.html?assinatura=${sessao.sessaoId}`;
    const q = await (await fetch('/api/qrcode/gerar', { method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token }, body: JSON.stringify({ url }) })).json();
    if (!q.success) throw new Error('Não foi possível gerar o QR Code');
    sessao.qrCodeDataUrl = q.qrCode;
    abrirModalAssinaturaAluno('armario', url);
    iniciarMonitoramentoSessaoAluno('armario', sessao.sessaoId);
  } catch (e) { notificar(e.message); }
}

async function salvar() {
  if (salvando) return; // ignora cliques repetidos
  const numero = $('numero').value.trim();
  if (!aluno || !numero) return notificar('Informe o número do armário');
  const botoes = ['salvar', 'cancelar', 'assinarBtn', 'chave'].map($);
  salvando = true;
  botoes.forEach(b => b.disabled = true);
  $('salvar').innerHTML = SPINNER + (editando ? ' Salvando...' : ' Registrando...');
  try {
    const mensagem = editando ? 'Alterações salvas' : 'Armário registrado com sucesso';
    // tempo mínimo para o giro ser visto mesmo com internet rápida
    await Promise.all([api(editando ? '/' + editando : '', editando ? 'PUT' : 'POST',
      { alunoId: aluno._id, numero, observacoes: $('obs').value, assinatura: sessao.assinaturaCapturada || '' }), esperar(800)]);
    await carregar();
    limpar(); setModoArm(modo);
    window.scrollTo({ top: 0, behavior: 'smooth' });
    notificar(mensagem);
  } catch (e) { notificar(e.message); }
  finally {
    salvando = false;
    botoes.forEach(b => b.disabled = false);
    $('salvar').textContent = editando ? 'Salvar alterações' : 'Registrar armário';
  }
}

// ---------- Chave perdida ----------
function mostrarChave(r) {
  $('campoChave').hidden = !r;
  $('chaves').textContent = trocas(r).length ? `Chaves novas entregues: ${textoTrocas(r)}` : '';
}

let registroChave = null, enviandoChave = false;

function trocarChave(r) {
  registroChave = r;
  $('chaveTexto').textContent = `${r.alunoNome} perdeu a chave do armário ${r.numero}.`;
  $('chaveNumero').value = $('chaveErro').textContent = '';
  $('dialogoChave').showModal();
  $('chaveNumero').focus();
}

async function salvarChave() {
  if (enviandoChave) return;
  const r = registroChave, numeroChave = $('chaveNumero').value.trim();
  if (!numeroChave) return $('chaveErro').textContent = 'Preencha a chave nova.';
  const botoes = [$('chaveSalvar'), $('chaveCancelar')];
  enviandoChave = true;
  botoes.forEach(b => b.disabled = true);
  $('chaveSalvar').innerHTML = SPINNER + ' Registrando...';
  $('chaveErro').textContent = '';
  try {
    await api(`/${r._id}/chave`, 'POST', { numeroChave });
    await carregar();
    if (editando === r._id) mostrarChave(regs.find(x => x._id === r._id));
    $('dialogoChave').close();
    notificar(`Chave ${numeroChave} registrada para o armário ${r.numero}`);
  } catch (e) { $('chaveErro').textContent = e.message; }
  finally {
    enviandoChave = false;
    botoes.forEach(b => b.disabled = false);
    $('chaveSalvar').textContent = 'Registrar entrega';
  }
}

// ---------- Dashboard e registros ----------
const graficos = {};
function grafico(chave, config) {
  if (typeof Chart === 'undefined') return;
  graficos[chave]?.destroy();
  config.options = { responsive: true, maintainAspectRatio: false, ...config.options };
  graficos[chave] = new Chart($(chave), config);
}

function desenharPainel() {
  const pendentes = regs.filter(r => !r.assinatura), ass = regs.length - pendentes.length, turmas = {};
  regs.forEach(r => { const t = r.turma || 'Sem turma'; turmas[t] = (turmas[t] || 0) + 1; });
  const porTurma = Object.entries(turmas).sort((a, b) => a[0].localeCompare(b[0], 'pt', { numeric: true }));
  const hoje = new Date();
  const meses = [5, 4, 3, 2, 1, 0].map(n => new Date(hoje.getFullYear(), hoje.getMonth() - n, 1));
  const porMes = meses.map(m => regs.filter(r => {
    const d = new Date(r.createdAt);
    return d.getFullYear() === m.getFullYear() && d.getMonth() === m.getMonth();
  }).length);

  const kpis = [['fa-lock', 'Armários em uso', regs.length, '#4f46e5'], ['fa-check-circle', 'Assinados', ass, '#15803d'],
    ['fa-clock', 'Sem assinatura', pendentes.length, '#b45309'], ['fa-calendar-alt', 'Registrados no mês', porMes[5], '#0369a1'], ['fa-key', 'Chaves perdidas', entregas(regs).length, '#b91c1c']];
  const bloco = (titulo, id, col) => `<div class="${col}"><div class="card h-100"><div class="card-body">
    <h5 class="card-title">${titulo}</h5><div class="arm-grafico"><canvas id="arm-${id}" role="img" aria-label="${titulo}"></canvas></div></div></div></div>`;

  $('painel').innerHTML = `<div class="row g-3 mb-3">${kpis.map(([i, n, v, c]) => `<div class="col-6 col-lg">
      <div class="arm-kpi" style="--cor:${c}"><i class="fas ${i}"></i><b>${v}</b><span>${n}</span></div></div>`).join('')}</div>
    <div class="row g-3 mb-3">${bloco('Situação das assinaturas', 'gAssinaturas', 'col-lg-4')}${bloco('Armários por turma', 'gTurmas', 'col-lg-8')}</div>
    <div class="row g-3">${bloco('Registros nos últimos 6 meses', 'gMeses', 'col-lg-7')}
      <div class="col-lg-5"><div class="card h-100"><div class="card-body"><h5 class="card-title">Aguardando assinatura</h5>
      <div class="arm-pendentes">${pendentes.map(r => `<div><span>${esc(r.alunoNome)} <small class="text-muted">${esc(r.turma)}</small></span><b>Nº ${esc(r.numero)}</b></div>`).join('') || '<p class="text-muted">Nenhuma assinatura pendente.</p>'}</div>
      </div></div></div></div>
    <div class="card mt-3"><div class="card-body"><h5 class="card-title">Chaves novas entregues</h5>
      <div class="arm-pendentes">${entregas(regs).map(t => `<div><span>${esc(t.r.alunoNome)} <small class="text-muted">Armário ${esc(t.r.numero)}, ${dataBR(t.data)}</small></span><b>Chave ${esc(t.numeroChave || 'sem número')}</b></div>`).join('') || '<p class="text-muted">Nenhuma chave perdida até agora.</p>'}</div>
    </div></div>`;

  grafico('gAssinaturas', { type: 'doughnut', data: { labels: ['Assinados', 'Sem assinatura'],
    datasets: [{ data: [ass, pendentes.length], backgroundColor: ['#15803d', '#f59e0b'] }] },
    options: { cutout: '65%', plugins: { legend: { position: 'bottom' } } } });
  const eixos = { plugins: { legend: { display: false } }, scales: { y: { beginAtZero: true, ticks: { precision: 0 } } } };
  grafico('gTurmas', { type: 'bar', data: { labels: porTurma.map(t => t[0]),
    datasets: [{ label: 'Armários', data: porTurma.map(t => t[1]), backgroundColor: '#4f46e5', borderRadius: 8, maxBarThickness: 48 }] }, options: eixos });
  grafico('gMeses', { type: 'line', data: { labels: meses.map(m => m.toLocaleDateString('pt-BR', { month: 'short', year: '2-digit' })),
    datasets: [{ label: 'Registros', data: porMes, borderColor: '#4f46e5', backgroundColor: 'rgba(79,70,229,.12)', fill: true, tension: .3 }] }, options: eixos });
}

function desenhar() {
  const f = $('filtro').value.toLowerCase();
  $('tabela').innerHTML = `<table><tr><th>Data</th><th>Armário</th><th>Estudante</th><th>Turma</th><th>Assinado</th><th>Chaves novas</th><th>Ações</th></tr>${regs.filter(r => `${r.numero} ${r.alunoNome} ${r.turma}`.toLowerCase().includes(f))
    .map(r => `<tr><td>${dataBR(r.createdAt)}</td><td>${esc(r.numero)}</td><td>${esc(r.alunoNome)}</td><td>${esc(r.turma)}</td><td>${r.assinatura ? '✅' : '⏳'}</td><td>${esc(textoTrocas(r)) || '-'}</td><td>${[['ver', 'fa-print', 'Imprimir'], ['chave', 'fa-key', 'Perdeu a chave: entregar nova'], ['editar', 'fa-edit', 'Editar'], ['excluir', 'fa-trash', 'Excluir']].map(([k, i, n]) => `<button type="button" data-a="${k}" data-id="${r._id}" title="${n}"><i class="fas ${i}"></i></button>`).join(' ')}</td></tr>`).join('')}</table>`;
}
async function carregar() {
  try { regs = (await api()).registros; $('contagem').textContent = regs.length; desenhar(); desenharPainel(); }
  catch (e) { notificar(e.message); }
}

// Impressão com o mesmo layout, carimbo e janela da Gestão Geral
async function imprimirArmario(r, curso) {
  let qr = '';
  try {
    const d = await (await fetch(`/api/aluno/qrcode/${r.alunoId}`, { headers: { Authorization: 'Bearer ' + token } })).json();
    if (d.success) qr = d.qrCode;
    if (!curso) curso = (await api('/alunos/' + r.alunoId)).aluno.curso;
  } catch (e) { /* imprime sem o que faltar */ }
  abrirImpressao(gerarHTMLImpressao('armario', {
    data: r.createdAt, alunoId: r.alunoId, alunoNome: r.alunoNome, alunoMatricula: r.matricula, alunoTurma: r.turma, alunoCurso: curso,
    registradoPorNome: r.registradoPor, motivoLabel: `Armário nº ${r.numero}`, observacoes: [r.observacoes, trocas(r).length && `Chave nova entregue por perda: ${textoTrocas(r)}`].filter(Boolean).join(' | '), assinaturaBase64: r.assinatura
  }, qr).replace('Assinatura do Responsável', 'Assinatura do Estudante')
    .replace('Sistema de Atendimentos — Gestão Geral', 'Coordenação de Pátio')
    .replace('Coordenação / Gestão Geral', 'Coordenação de Pátio')
    .replace('— Gestão Geral —', '— Coordenação de Pátio —')
    .replace('📌 Motivo:', '🔐 Armário vinculado:'));
}

// ---------- Relatórios ----------
function filtrarRelatorio() {
  const tipo = $('relTipo').value, tu = $('relTurma').value, al = $('relAluno').value, de = $('relDe').value, ate = $('relAte').value;
  if (tipo === 'turma' && !tu) return notificar('Selecione uma turma');
  if (tipo === 'aluno' && !al) return notificar('Selecione um aluno');
  const noPeriodo = data => {
    const dia = new Date(data).toLocaleDateString('en-CA');
    return (!de || dia >= de) && (!ate || dia <= ate);
  };
  const doFiltro = regs.filter(r => (tipo !== 'turma' || String(r.turma) === tu) && (tipo !== 'aluno' || r.alunoId === al));
  // Chaves contam pela data da entrega, mesmo que o armário seja de antes do período
  const chaves = entregas(doFiltro).filter(t => noPeriodo(t.data));
  const lista = doFiltro.filter(r => noPeriodo(r.createdAt)).sort((a, b) => String(a.numero).localeCompare(String(b.numero), 'pt', { numeric: true }));
  if (!lista.length && !chaves.length) return notificar('Nenhum registro para esses filtros');
  const nome = tipo === 'aluno' ? $('relAluno').selectedOptions[0].textContent : '';
  return { lista, chaves, subtitulo: tipo === 'turma' ? `Turma: ${tu}` : tipo === 'aluno' ? nome : 'Relatório Geral' };
}

function imprimirRelatorio() {
  const f = filtrarRelatorio();
  if (!f) return;
  const { lista, chaves, subtitulo } = f;
  const assinados = lista.filter(r => r.assinatura).length;
  const stats = [['Total de Registros', lista.length], ['Assinados', assinados], ['Sem assinatura', lista.length - assinados], ['Chaves perdidas', chaves.length]];
  const dados = {
    titulo: 'Relatório de Armários - Coordenação de Pátio', subtitulo,
    statsHTML: `<div class="stats">${stats.map(([n, v]) => `<div class="stat"><div class="stat-value">${v}</div><div class="stat-label">${n}</div></div>`).join('')}</div>`,
    tabelaHTML: `<div class="section-title">📋 Registros</div><table><thead><tr><th>Data do Registro</th><th>Armário</th><th>Aluno</th><th>Turma</th><th>Assinado</th></tr></thead><tbody>${lista.map(r => `<tr><td>${dataBR(r.createdAt)}</td><td>${esc(r.numero)}</td><td><strong>${esc(r.alunoNome)}</strong></td><td>${esc(r.turma)}</td><td>${r.assinatura ? 'Sim' : 'Não'}</td></tr>`).join('')}</tbody></table>
      <div class="section-title">🔑 Chaves novas entregues por perda</div>${chaves.length ? `<table><thead><tr><th>Data da entrega</th><th>Armário</th><th>Aluno</th><th>Turma</th><th>Chave nova</th><th>Registrado por</th></tr></thead><tbody>${chaves.map(t => `<tr><td>${dataBR(t.data)}</td><td>${esc(t.r.numero)}</td><td><strong>${esc(t.r.alunoNome)}</strong></td><td>${esc(t.r.turma)}</td><td>${esc(t.numeroChave || 'sem número')}</td><td>${esc(t.registradoPor)}</td></tr>`).join('')}</tbody></table>` : '<p>Nenhuma no período.</p>'}`,
    assinaturaDigital: null, logo: '/uploads/logo-iema.png', carimbo: '/icons/assinatura_gestao.ico',
    dataGeracao: new Date().toLocaleString('pt-BR'), nomeSetor: 'Coordenação de Pátio'
  };
  abrirImpressao(typeof montarHTMLRelatorio === 'function' ? montarHTMLRelatorio(dados) : montarRelatorio(dados));
}

// Usado enquanto montarHTMLRelatorio (Gestão Geral) não estiver carregado nesta página
function montarRelatorio(d) {
  return `<!DOCTYPE html><html lang="pt-BR"><head><meta charset="UTF-8"><title>${d.titulo}</title><style>
    @page{size:A4 portrait;margin:8mm}*{box-sizing:border-box;margin:0;padding:0}body{font-family:'Times New Roman',serif;font-size:9.5pt;color:#000}
    .header{text-align:center;border-bottom:1.5px double #000;padding-bottom:4px}.header img{max-height:14mm}.header h1{font-size:10pt;text-transform:uppercase}
    .titulo{text-align:center;font-size:11pt;font-weight:bold;background:#eef2ff;border:1.5px solid #000;padding:4px;margin:6px 0;text-transform:uppercase}
    .sub{text-align:center}.stats{display:flex;gap:8px;margin:8px 0}.stat{flex:1;text-align:center;border:1px solid #c7d2fe;background:#eef2ff;padding:5px}.stat-value{font-size:13pt;font-weight:bold}
    .section-title{font-weight:bold;background:#e8e8e8;padding:2px 6px;border-left:3px solid #1e3c72;margin:6px 0 3px}
    table{width:100%;border-collapse:collapse}th,td{border:1px solid #999;padding:3px 6px;text-align:left}tr{page-break-inside:avoid}
    .carimbo{width:70mm;margin:14mm auto 0;text-align:center;border-top:1px solid #000;padding-top:2px}.carimbo img{max-height:13mm;display:block;margin:-14mm auto 1mm}
    .footer{text-align:center;font-size:6.5pt;color:#666;margin-top:6px}</style></head><body>
    <div class="header"><img src="${d.logo}" alt="IEMA"><h1>IEMA Pleno: São Luís - Centro</h1><p>${d.nomeSetor}</p></div>
    <div class="titulo">${d.titulo}</div><div class="sub">${d.subtitulo}</div>${d.statsHTML}${d.tabelaHTML}
    <div class="carimbo"><img src="${d.carimbo}" alt="">${d.nomeSetor}</div>
    <div class="footer">Documento gerado em ${d.dataGeracao} — EducaPleno</div></body></html>`;
}

// Mesmo gerador de CSV dos relatórios de Atrasos (baixa o arquivo direto)
function exportarCSV() {
  const f = filtrarRelatorio();
  if (!f) return;
  const colunas = [['Data do Registro', r => dataBR(r.createdAt)], ['Armário', r => r.numero], ['Aluno', r => r.alunoNome],
    ['Matrícula', r => r.matricula], ['Turma', r => r.turma], ['Observações', r => r.observacoes], ['Chaves novas (perda)', textoTrocas],
    ['Registrado por', r => r.registradoPor], ['Assinatura', r => r.assinatura ? 'Sim' : 'Não']]
    .map(([label, format]) => ({ label, format: r => format(r) || '' }));
  const linhasCSV = [...new Set([...f.lista, ...f.chaves.map(t => t.r)])];

  if (typeof gerarBaixarCSV === 'function') {
    const filtros = [['Data inicial', 'relDe'], ['Data final', 'relAte']]
      .filter(([, id]) => $(id).value).map(([label, id]) => ({ label, valor: $(id).value }));
    const ok = gerarBaixarCSV({ titulo: 'Relatório de Armários', subtitulo: f.subtitulo, setor: 'Coordenação de Pátio',
      colunas, registros: linhasCSV, filtros, nomeArquivo: 'relatorio-armarios', observacoes: `${linhasCSV.length} armário(s) listado(s)` });
    if (ok) notificar(`Relatório exportado (${linhasCSV.length} registro(s))`);
    return;
  }

  // Reserva, caso o gerador compartilhado não esteja carregado nesta página
  const celula = v => `"${String(v).replace(/^[=+\-@]/, "'$&").replace(/"/g, '""')}"`;
  const linhas = [colunas.map(c => c.label), ...linhasCSV.map(r => colunas.map(c => c.format(r)))];
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob(['\uFEFF' + linhas.map(l => l.map(celula).join(';')).join('\r\n')], { type: 'text/csv;charset=utf-8' }));
  link.download = 'relatorio-armarios.csv';
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(link.href), 10000);
}

// Bloqueia o botão enquanto gera, para cliques repetidos não travarem o app
async function travar(botao, acao, espera = 1500) {
  if (botao.disabled) return;
  const conteudo = botao.innerHTML;
  botao.disabled = true;
  botao.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Aguarde...';
  try {
    // a ação é chamada na hora, para o navegador não bloquear a janela
    await Promise.all([acao(), esperar(espera)]);
  } catch (e) { notificar(e.message); }
  finally { botao.innerHTML = conteudo; botao.disabled = false; }
}

// ---------- Início ----------
async function principal() {
  // Sem permissão: o link e o item do menu não aparecem
  try { alunos = (await api('/alunos')).alunos; }
  catch (e) { console.warn('Armários indisponível:', e.message); return; }
  const turmas = [...new Set(alunos.map(a => String(a.turma || '')))].filter(Boolean).sort().map(t => `<option>${esc(t)}</option>`).join('');
  $('turma').innerHTML = '<option value="">Selecione uma turma...</option>' + turmas;
  $('relTurma').innerHTML = '<option value="">Selecione...</option>' + turmas;
  $('relAluno').innerHTML = '<option value="">Selecione...</option>' + alunos.map(a => `<option value="${a._id}">${esc(a.nome)} — ${esc(a.turma)}</option>`).join('');
  ['atalho', 'atalho-topo'].forEach(id => {
    $(id).hidden = false;
    $(id).onclick = () => { document.getElementById('userDropdownPatio').classList.remove('show'); abrir('novo'); };
  });
  document.querySelectorAll('#arm-menu [data-v]').forEach(b => b.onclick = () => abrir(b.dataset.v));
  $('modoAuto').onclick = () => { limpar(); setModoArm('auto'); };
  $('modoManual').onclick = () => { limpar(); setModoArm('manual'); };
  $('turma').onchange = $('busca').oninput = () => { limparAluno(); listarAlunos(); };
  $('listaAlunos').onclick = e => { const b = e.target.closest('[data-id]'); if (b) selecionar(b.dataset.id); };
  $('numero').oninput = () => { if (sessao.sessaoId) limparAssinaturaArm(); };
  $('assinarBtn').onclick = colherAssinatura;
  $('salvar').onclick = salvar;
  $('chave').onclick = () => { const r = regs.find(x => x._id === editando); if (r) trocarChave(r); };
  $('chaveSalvar').onclick = salvarChave;
  $('chaveCancelar').onclick = () => $('dialogoChave').close();
  $('chaveNumero').onkeydown = e => { if (e.key === 'Enter') salvarChave(); };
  $('dialogoChave').oncancel = e => { if (enviandoChave) e.preventDefault(); };
  $('cancelar').onclick = () => { limpar(); setModoArm(modo); };
  $('filtro').oninput = desenhar;
  $('relTipo').onchange = () => { $('campoTurma').hidden = $('relTipo').value !== 'turma'; $('campoAluno').hidden = $('relTipo').value !== 'aluno'; };
  $('relatorio').onclick = () => travar($('relatorio'), imprimirRelatorio, 3000);
  $('csv').onclick = () => travar($('csv'), exportarCSV);
  $('tabela').onclick = async e => {
    const b = e.target.closest('button[data-a]');
    const r = b && regs.find(x => x._id === b.dataset.id);
    if (!r) return;
    const a = b.dataset.a;
    if (a === 'ver') travar(b, () => imprimirArmario(r), 3000);
    if (a === 'chave') trocarChave(r);
    if (a === 'editar') { ver('novo'); limpar(); setModoArm('manual'); selecionar(r.alunoId, r); }
    if (a === 'excluir' && await confirm(`Excluir o armário ${r.numero}?`)) {
      try { await api('/' + r._id, 'DELETE'); await carregar(); } catch (err) { notificar(err.message); }
    }
  };
  await carregar();
}
principal();
})();