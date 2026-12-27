// frontend/js/acompanhamento-atendimentos.js
// ============================================
// ACOMPANHAMENTO DE ATENDIMENTOS DA GESTÃO GERAL
// Somente leitura: consultar, visualizar e imprimir.
// ============================================
// 📎 Carrega o painel de documentos anexados (somente leitura)
if (!window.AnexosAtendimento) {
  const s = document.createElement('script');
  s.src = 'js/anexos-atendimentos.js';
  s.onerror = () => console.error('❌ Não foi possível carregar ' + s.src);
  document.head.appendChild(s);
}

(function () {
'use strict';

const API = '/api/gestao-atendimento';
const MOTIVOS = {
  comportamento: 'Comportamento', desempenho_academico: 'Desempenho Acadêmico',
  frequencia: 'Frequência', relacionamento: 'Relacionamento', saude: 'Saúde',
  familia: 'Família', disciplina: 'Disciplina', orientacao: 'Orientação', outros: 'Outros'
};
let modal = null, pagina = 1, timer = null, requisicao = 0;

const el = id => document.getElementById(id);
const memoria = new Map(); // últimas respostas, para mostrar na hora

async function api(caminho) {
  const r = await fetch(API + caminho, {
    headers: { Authorization: `Bearer ${localStorage.getItem('auth_token')}` }
  });
  const d = await r.json().catch(() => ({}));
  if (!r.ok || !d.success) throw new Error(d.error || `Erro ${r.status}`);
  if (caminho === '/turmas' || caminho.startsWith('/listar')) memoria.set(caminho, d);
  return d;
}

function gerarAvatarSVGAtendimento(nome) {
  const inicial = (nome || '?').charAt(0).toUpperCase();
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="100" height="100" viewBox="0 0 100 100"><defs><linearGradient id="g" x1="0%" y1="0%" x2="100%" y2="100%"><stop offset="0%" stop-color="#1e3c72"/><stop offset="100%" stop-color="#2a5298"/></linearGradient></defs><circle cx="50" cy="50" r="50" fill="url(#g)"/><text x="50" y="50" font-family="Arial,sans-serif" font-size="45" font-weight="bold" fill="white" text-anchor="middle" dominant-baseline="central">${inicial}</text></svg>`;
  return 'data:image/svg+xml;base64,' + btoa(unescape(encodeURIComponent(svg)));
}

function escapeHTMLAtendimento(str) {
  if (typeof str !== 'string') return '';
  return str.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

function gerarHTMLImpressaoAtendimento(a, qrCodeUrl) {
  const logo = '/uploads/logo-iema.png';
  const carimbo = '/icons/assinatura_gestao.ico';
  const dataGeracao = new Date().toLocaleString('pt-BR');
  const tipoLabel = a.tipoAtendimento === 'aluno' ? 'Atendimento ao Aluno' : 'Atendimento aos Pais/Responsáveis';
  const dataExt = a.dataAtendimento
    ? new Date(a.dataAtendimento).toLocaleDateString('pt-BR')
    : '-';

  const temDadosResponsavel = a.responsavelNome || a.responsavelCPF || a.responsavelTelefone || a.responsavelParentesco;
  let blocoResponsavelHTML = '';
  if (temDadosResponsavel) {
    blocoResponsavelHTML = `
      <div class="section-title">👤 Dados do Responsável</div>
      <div class="info-grid">
        ${a.responsavelNome ? `<div class="info-item"><span class="info-label">Nome:</span><span class="info-value">${escapeHTMLAtendimento(a.responsavelNome)}</span></div>` : ''}
        ${a.responsavelCPF ? `<div class="info-item"><span class="info-label">CPF:</span><span class="info-value">${escapeHTMLAtendimento(a.responsavelCPF)}</span></div>` : ''}
        ${a.responsavelTelefone ? `<div class="info-item"><span class="info-label">Telefone:</span><span class="info-value">${escapeHTMLAtendimento(a.responsavelTelefone)}</span></div>` : ''}
        ${a.responsavelParentesco ? `<div class="info-item"><span class="info-label">Parentesco:</span><span class="info-value">${escapeHTMLAtendimento(a.responsavelParentesco)}</span></div>` : ''}
      </div>`;
  }

  const temResp = !!(a.assinaturaBase64 && a.assinaturaBase64.length > 100);
  const temAluno = !!(a.assinaturaAlunoBase64 && a.assinaturaAlunoBase64.length > 100);
  const precisaResp = !!a.precisaAssinatura;
  const precisaAluno = !!a.precisaAssinaturaAluno;
  const mostrarResp = precisaResp || (!precisaResp && !precisaAluno);
  const mostrarAluno = precisaAluno;

  const assinaturaRespHTML = temResp
    ? `<img class="assinatura-img" src="${a.assinaturaBase64}" alt="Assinatura Responsável">`
    : `<span style="color:#999;font-size:8pt;">_________________________________</span>`;
  const assinaturaAlunoHTML = temAluno
    ? `<img class="assinatura-img" src="${a.assinaturaAlunoBase64}" alt="Assinatura Aluno">`
    : `<span style="color:#999;font-size:8pt;">_________________________________</span>`;

  const nomeAlunoAssinante = a.assinadaPorNomeAluno
    ? `<div style="font-size:7pt;color:#047857;margin-top:1mm;">${escapeHTMLAtendimento(a.assinadaPorNomeAluno)}</div>`
    : '';

  let assinaturasHTML = '';
  if (mostrarResp && mostrarAluno) {
    assinaturasHTML = `
      <div class="assinaturas">
        <div class="assinatura">
          <div class="assinatura-container">${assinaturaRespHTML}</div>
          <div class="assinatura-linha">Assinatura do Responsável</div>
        </div>
        <div class="assinatura">
          <div class="assinatura-container">${assinaturaAlunoHTML}${nomeAlunoAssinante}</div>
          <div class="assinatura-linha">Assinatura do Aluno</div>
        </div>
        <div class="assinatura">
          <div class="assinatura-container"><img class="carimbo-overlay" src="${carimbo}" onerror="this.style.display='none'"></div>
          <div class="assinatura-linha">Coordenação / Gestão Geral</div>
        </div>
      </div>`;
  } else if (mostrarAluno && !mostrarResp) {
    assinaturasHTML = `
      <div class="assinaturas">
        <div class="assinatura">
          <div class="assinatura-container">${assinaturaAlunoHTML}${nomeAlunoAssinante}</div>
          <div class="assinatura-linha">Assinatura do Aluno</div>
        </div>
        <div class="assinatura">
          <div class="assinatura-container"><img class="carimbo-overlay" src="${carimbo}" onerror="this.style.display='none'"></div>
          <div class="assinatura-linha">Coordenação / Gestão Geral</div>
        </div>
      </div>`;
  } else {
    assinaturasHTML = `
      <div class="assinaturas">
        <div class="assinatura">
          <div class="assinatura-container">${assinaturaRespHTML}</div>
          <div class="assinatura-linha">Assinatura do Responsável</div>
        </div>
        <div class="assinatura">
          <div class="assinatura-container"><img class="carimbo-overlay" src="${carimbo}" onerror="this.style.display='none'"></div>
          <div class="assinatura-linha">Coordenação / Gestão Geral</div>
        </div>
      </div>`;
  }

  return `<!DOCTYPE html>
  <html lang="pt-BR">
  <head>
    <meta charset="UTF-8">
    <title>${tipoLabel} - ${escapeHTMLAtendimento(a.alunoNome)}</title>
    <style>
      @page { size: A4 portrait; margin: 8mm; }
      * { box-sizing: border-box; margin: 0; padding: 0; }
      body { font-family: 'Times New Roman', Times, serif; font-size: 9.5pt; line-height: 1.25; color: #000; }
      .header { text-align: center; border-bottom: 1.5px double #000; padding-bottom: 4px; margin-bottom: 6px; }
      .header img { max-width: 100%; max-height: 14mm; object-fit: contain; display: block; margin: 0 auto 2px; }
      .header h1 { font-size: 10pt; text-transform: uppercase; font-weight: bold; margin: 2px 0 0; }
      .header p { font-size: 8pt; margin: 1px 0 0; }
      .titulo { text-align: center; font-size: 11pt; font-weight: bold; background: #eef2ff; padding: 4px 8px; border: 1.5px solid #000; margin: 6px 0 3px; text-transform: uppercase; letter-spacing: 0.5px; }
      .aluno-box { display: flex; align-items: center; gap: 8px; padding: 5px 8px; background: #eef2ff; border: 1px solid #c7d2fe; border-radius: 5px; margin-bottom: 6px; }
      .aluno-foto { width: 38px; height: 38px; border-radius: 50%; object-fit: cover; border: 1.5px solid #1e3c72; flex-shrink: 0; }
      .aluno-info { flex: 1; }
      .aluno-nome { font-size: 10pt; font-weight: bold; color: #1e3c72; margin-bottom: 1px; }
      .aluno-detalhes { font-size: 8pt; color: #374151; }
      .section-title { font-size: 9pt; font-weight: bold; background: #e8e8e8; padding: 2px 6px; border-left: 3px solid #1e3c72; margin: 5px 0 3px; }
      .info-grid { display: grid; grid-template-columns: 1fr 1fr 1fr; gap: 3px 12px; margin: 3px 0 5px; font-size: 8.5pt; }
      .info-item { display: flex; gap: 4px; }
      .info-label { font-weight: bold; white-space: nowrap; }
      .info-value { flex: 1; }
      .motivo-box { background: #f5f5f5; border: 1px solid #000; padding: 5px 8px; margin: 5px 0; border-radius: 4px; }
      .motivo-box strong { font-size: 9pt; }
      .descricao-box { background: #f9fafb; border: 1px solid #e5e7eb; border-radius: 4px; padding: 5px 8px; font-size: 8.5pt; line-height: 1.3; min-height: 30px; max-height: 120px; overflow: hidden; word-wrap: break-word; }
      .assinaturas { display: flex; justify-content: space-around; margin-top: 18px; gap: 15px; }
      .assinatura { flex: 1; text-align: center; font-size: 7.5pt; position: relative; }
      .assinatura-container { position: relative; border-bottom: 1px solid #000; min-height: 14mm; display: flex; align-items: flex-end; justify-content: center; padding-bottom: 2px; }
      .assinatura-img { max-height: 13mm; max-width: 100%; object-fit: contain; position: relative; z-index: 2; margin-bottom: 1mm; }
      .carimbo-overlay { max-height: 13mm; max-width: 55%; object-fit: contain; opacity: 0.85; }
      .assinatura-linha { padding-top: 2px; font-size: 7.5pt; margin-top: 2px; font-weight: bold; }
      .qr-code { text-align: center; margin-top: 6px; }
      .qr-code img { width: 25mm; height: 25mm; border: 1.5px solid #000; padding: 2px; display: block; margin: 0 auto; }
      .qr-code p { font-size: 8pt; margin: 3px 0 0 0; color: #444; font-weight: bold; }
      .footer { text-align: center; margin-top: 5px; padding-top: 3px; border-top: 1px solid #ccc; font-size: 6.5pt; color: #666; }
      .footer p { margin: 1px 0; }
      .btn-print { display: block; margin: 10px auto; padding: 8px 20px; background: #1e3c72; color: white; border: none; border-radius: 6px; font-weight: bold; cursor: pointer; font-size: 12px; font-family: Arial, sans-serif; }
      .btn-print:hover { background: #2a5298; }
      @media print { .no-print { display: none !important; } body { padding: 0; } }
    </style>
  </head>
  <body>
    <button class="btn-print no-print" onclick="window.print()">🖨️ Imprimir</button>

    <div class="header">
      <img src="${logo}" alt="IEMA" onerror="this.style.display='none'">
      <h1>IEMA Pleno: São Luís - Centro</h1>
      <p>Sistema de Atendimentos — Gestão Geral</p>
    </div>

    <div class="titulo">📋 ${tipoLabel}</div>

    <div class="aluno-box">
      <img class="aluno-foto" src="${gerarAvatarSVGAtendimento(a.alunoNome)}" alt="${escapeHTMLAtendimento(a.alunoNome)}">
      <div class="aluno-info">
        <div class="aluno-nome">${escapeHTMLAtendimento(a.alunoNome)}</div>
        <div class="aluno-detalhes">
          <strong>Matrícula:</strong> ${escapeHTMLAtendimento(a.alunoMatricula || 'Não informada')} •
          <strong>Turma:</strong> ${escapeHTMLAtendimento(a.alunoTurma || '-')}
          ${a.alunoCurso ? ` • <strong>Curso:</strong> ${escapeHTMLAtendimento(a.alunoCurso)}` : ''}
        </div>
      </div>
    </div>

    <div class="section-title">📌 Dados do Atendimento</div>
    <div class="info-grid">
      <div class="info-item"><span class="info-label">Data:</span><span class="info-value">${dataExt}</span></div>
      <div class="info-item"><span class="info-label">Registrado por:</span><span class="info-value">${escapeHTMLAtendimento(a.registradoPor || '-')}</span></div>
    </div>

    ${blocoResponsavelHTML}

    <div class="section-title">📝 Motivo</div>
    <div class="motivo-box"><strong>${escapeHTMLAtendimento(a.motivoLabel || '-')}</strong></div>
    <div class="section-title">Descrição do Motivo</div>
    <div class="descricao-box">${escapeHTMLAtendimento(a.descricaoMotivo || '-').replace(/\n/g, '<br>')}</div>

    <div class="section-title">⚖️ Providências / Acordos</div>
    <div class="motivo-box"><strong>${escapeHTMLAtendimento(a.providenciasLabel || '-')}</strong></div>
    <div class="section-title">Descrição das Providências</div>
    <div class="descricao-box">${escapeHTMLAtendimento(a.descricaoProvidencias || '-').replace(/\n/g, '<br>')}</div>

    ${a.observacoes ? `
      <div class="section-title">💬 Observações</div>
      <div class="descricao-box" style="min-height:20px;max-height:60px;">${escapeHTMLAtendimento(a.observacoes).replace(/\n/g, '<br>')}</div>
    ` : ''}

    ${assinaturasHTML}

    ${qrCodeUrl ? `
      <div class="qr-code">
        <img src="${qrCodeUrl}" alt="QR Code">
        <p>Identificação do Aluno</p>
      </div>
    ` : ''}

    <div class="footer">
      <p>Documento gerado em <strong>${dataGeracao}</strong> — EducaPleno — Gestão Geral — ${tipoLabel}</p>
    </div>
  </body>
  </html>`;
}

const esc = v => escapeHTMLAtendimento(String(v ?? ''));
const tipo = t => t === 'aluno' ? 'Aluno' : 'Pais/Responsáveis';

function criarModal() {
  const opcoes = Object.entries(MOTIVOS).map(([v, l]) => `<option value="${v}">${l}</option>`).join('');
  document.body.insertAdjacentHTML('beforeend', `
  <div class="modal fade" id="modalAtendGestao" tabindex="-1" aria-hidden="true">
    <div class="modal-dialog modal-xl modal-dialog-scrollable modal-fullscreen-md-down">
      <div class="modal-content">
        <div class="modal-header text-white" style="background:#1e3c72">
          <h5 class="modal-title"><i class="fas fa-clipboard-list me-2"></i>Atendimentos da Gestão Geral</h5>
          <button type="button" class="btn-close btn-close-white" data-bs-dismiss="modal" aria-label="Fechar"></button>
        </div>
        <div class="modal-body">
          <div id="agLista">
            <div class="row g-2 mb-3" id="agFiltros">
              <div class="col-md-4"><input type="search" id="agBusca" class="form-control form-control-sm" placeholder="Aluno, matrícula ou responsável" aria-label="Buscar"></div>
              <div class="col-6 col-md-2"><select id="agTipo" class="form-select form-select-sm" aria-label="Tipo"><option value="">Todos os tipos</option><option value="aluno">Aluno</option><option value="responsavel">Pais/Responsáveis</option></select></div>
              <div class="col-6 col-md-2"><select id="agTurma" class="form-select form-select-sm" aria-label="Turma"><option value="">Todas as turmas</option></select></div>
              <div class="col-md-4"><select id="agMotivo" class="form-select form-select-sm" aria-label="Motivo"><option value="">Todos os motivos</option>${opcoes}</select></div>
              <div class="col-6 col-md-3"><label class="small" for="agInicio">De</label><input type="date" id="agInicio" class="form-control form-control-sm"></div>
              <div class="col-6 col-md-3"><label class="small" for="agFim">Até</label><input type="date" id="agFim" class="form-control form-control-sm"></div>
              <div class="col-md-2 d-flex align-items-end"><button type="button" class="btn btn-sm btn-outline-secondary w-100" id="agLimpar">Limpar</button></div>
            </div>
            <div id="agResultado" aria-live="polite"></div>
          </div>
          <div id="agDetalhe" style="display:none"></div>
        </div>
      </div>
    </div>
  </div>`);

  el('agFiltros').addEventListener('input', () => {
    clearTimeout(timer);
    timer = setTimeout(() => listar(1), 400);
  });
  el('agLimpar').addEventListener('click', () => {
    el('agFiltros').querySelectorAll('input, select').forEach(c => c.value = '');
    listar(1);
  });
  el('modalAtendGestao').addEventListener('click', e => {
    const b = e.target.closest('[data-ag]');
    if (!b) return;
    const { ag, id, p } = b.dataset;
    if (ag === 'ver') ver(id);
    if (ag === 'imprimir') imprimir(id);
    if (ag === 'pagina') listar(Number(p));
    if (ag === 'voltar') mostrarLista();
  });
}

function mostrarLista() {
  el('agDetalhe').style.display = 'none';
  el('agLista').style.display = '';
}

async function carregarTurmas() {
  const preencher = ({ turmas }) => {
    const atual = el('agTurma').value;
    el('agTurma').innerHTML = '<option value="">Todas as turmas</option>' +
      turmas.map(t => `<option value="${esc(t)}">${esc(t)}</option>`).join('');
    el('agTurma').value = atual;
  };
  if (memoria.has('/turmas')) preencher(memoria.get('/turmas'));
  try { preencher(await api('/turmas')); }
  catch (e) { console.warn('Turmas:', e.message); }
}

async function listar(novaPagina = pagina) {
  pagina = novaPagina;
  const minha = ++requisicao;
  const q = new URLSearchParams({ page: pagina, limit: 12 });
  const campos = { alunoNome: 'agBusca', tipoAtendimento: 'agTipo', turma: 'agTurma', motivo: 'agMotivo', dataInicio: 'agInicio', dataFim: 'agFim' };
  Object.entries(campos).forEach(([k, id]) => { if (el(id).value.trim()) q.set(k, el(id).value.trim()); });

  const alvo = el('agResultado');
  const desenhar = d => {
    if (!d.atendimentos.length) {
      alvo.innerHTML = '<p class="text-center text-muted py-4">Nenhum atendimento encontrado. Ajuste ou limpe os filtros.</p>';
      return;
    }
    alvo.innerHTML = `
      <p class="small text-muted mb-2">${d.total} atendimento(s)</p>
      <div class="table-responsive"><table class="table table-hover align-middle small">
        <thead><tr><th>Data</th><th>Aluno</th><th>Tipo</th><th>Motivo</th><th class="text-end">Ações</th></tr></thead>
        <tbody>${d.atendimentos.map(a => `<tr>
          <td>${esc(a.dataFormatada)}</td>
          <td><strong>${esc(a.alunoNome)}</strong><br><span class="text-muted">${esc(a.alunoTurma)}</span></td>
          <td>${tipo(a.tipoAtendimento)}</td>
          <td>${esc(a.motivoLabel)}</td>
          <td class="text-end text-nowrap">
            <button type="button" class="btn btn-sm btn-outline-primary" data-ag="ver" data-id="${a.id}" title="Visualizar" aria-label="Visualizar"><i class="fas fa-eye"></i></button>
            <button type="button" class="btn btn-sm btn-outline-secondary" data-ag="imprimir" data-id="${a.id}" title="Imprimir" aria-label="Imprimir"><i class="fas fa-print"></i></button>
          </td></tr>`).join('')}</tbody>
      </table></div>
      ${d.totalPages > 1 ? `<div class="d-flex justify-content-center align-items-center gap-3">
        <button type="button" class="btn btn-sm btn-outline-primary" data-ag="pagina" data-p="${d.page - 1}" ${d.page <= 1 ? 'disabled' : ''}>Anterior</button>
        <span class="small">Página ${d.page} de ${d.totalPages}</span>
        <button type="button" class="btn btn-sm btn-outline-primary" data-ag="pagina" data-p="${d.page + 1}" ${d.page >= d.totalPages ? 'disabled' : ''}>Próxima</button>
      </div>` : ''}`;
  };

  const chave = '/listar?' + q;
  const guardado = memoria.get(chave);
  if (guardado) desenhar(guardado);
  else alvo.innerHTML = '<div class="text-center py-4"><div class="spinner-border text-primary" role="status"></div></div>';
  try {
    const d = await api(chave);
    if (minha === requisicao) desenhar(d);
  } catch (e) {
    if (minha === requisicao && !guardado) alvo.innerHTML = `<div class="alert alert-danger">Não foi possível carregar: ${esc(e.message)}</div>`;
  }
}

async function ver(id) {
  try {
    const { atendimento: a } = await api('/' + id);
    const campo = (rotulo, valor) => valor ? `<div class="mb-3"><div class="small text-muted">${rotulo}</div><div style="white-space:pre-wrap">${esc(valor)}</div></div>` : '';
    const assinatura = (rotulo, img) => img && img.startsWith('data:image/')
      ? `<div class="col-md-6"><div class="small text-muted">${rotulo}</div><img src="${esc(img)}" alt="${rotulo}" class="img-fluid border bg-white" style="max-height:100px"></div>` : '';
    el('agDetalhe').innerHTML = `
      <div class="d-flex justify-content-between mb-3">
        <button type="button" class="btn btn-sm btn-outline-secondary" data-ag="voltar"><i class="fas fa-arrow-left"></i> Voltar</button>
        <button type="button" class="btn btn-sm btn-primary" data-ag="imprimir" data-id="${a.id}"><i class="fas fa-print"></i> Imprimir</button>
      </div>
      <h5>${esc(a.alunoNome)}</h5>
      <p class="text-muted">${esc([a.alunoTurma, a.alunoCurso, a.alunoMatricula].filter(Boolean).join(', '))}</p>
      ${campo('Tipo', tipo(a.tipoAtendimento))}${campo('Data', a.dataFormatada)}${campo('Registrado por', a.registradoPor)}
      ${campo('Responsável', [a.responsavelNome, a.responsavelParentesco, a.responsavelTelefone].filter(Boolean).join(', '))}
      ${campo('Motivo', a.motivoLabel)}${campo('Descrição do motivo', a.descricaoMotivo)}
      ${campo('Providências', a.providenciasLabel)}${campo('Descrição das providências', a.descricaoProvidencias)}
      ${campo('Observações', a.observacoes)}
      <div class="row g-3">${assinatura('Assinatura do responsável', a.assinaturaBase64)}${assinatura('Assinatura do aluno', a.assinaturaAlunoBase64)}</div>`;
    window.AnexosAtendimento?.montar(el('agDetalhe'), a.id, { leitura: true });
    el('agLista').style.display = 'none';
    el('agDetalhe').style.display = '';
  } catch (e) { alert('Não foi possível abrir: ' + e.message); }
}

async function imprimir(id) {
  // Abre a janela já no clique, para o navegador não bloquear o pop-up
  const win = window.open('', '_blank');
  if (!win) return alert('Permita pop-ups neste site para imprimir.');
  win.document.write('Preparando impressão...');
  try {
    const { atendimento: a } = await api('/' + id);
    let qr = '';
    try {
      const r = await fetch(`/api/aluno/qrcode/${a.alunoId}`, { headers: { Authorization: `Bearer ${localStorage.getItem('auth_token')}` } });
      const d = r.ok ? await r.json() : null;
      if (d?.success && d.qrCode) qr = d.qrCode;
    } catch (e) { console.info('Sem QR'); }
    win.document.open();
    win.document.write(gerarHTMLImpressaoAtendimento(a, qr));
    win.onload = () => setTimeout(() => win.print(), 500);
    win.document.close();
  } catch (e) {
    win.close();
    alert('Não foi possível imprimir: ' + e.message);
  }
}

window.abrirAtendimentosGestao = function () {
  if (!el('modalAtendGestao')) criarModal();
  modal = modal || new bootstrap.Modal(el('modalAtendGestao'));
  mostrarLista();
  modal.show();
  carregarTurmas();
  listar(1);
};

// ⏳ Pré-carrega em segundo plano, quando o navegador estiver livre
setTimeout(() => {
    if (!localStorage.getItem('auth_token') || navigator.connection?.saveData) return;
    (window.requestIdleCallback || (f => f()))(() => {
  api('/turmas').catch(() => {});
  api('/listar?page=1&limit=12').catch(() => {});
});
}, 4500);
})();