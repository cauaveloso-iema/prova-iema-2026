// js/resultados.js
// ============================================================
// RESULTADOS — EducaPleno
// Suporte a MC, Discursivas, Cancelamentos e Notas Manuais
// ============================================================

// ============ AMBIENTE / API ============
const IS_LOCALHOST = window.location.hostname === 'localhost' ||
                     window.location.hostname === '127.0.0.1';
const IS_RENDER = window.location.hostname.includes('render.com') ||
                  window.location.hostname.includes('sistema-avaliativo');

const API_BASE_URL = IS_LOCALHOST
    ? 'http://localhost:3000/api'
    : (IS_RENDER ? window.location.origin + '/api' : '/api');

window.API_BASE_URL = API_BASE_URL;
console.log('🌐 API:', API_BASE_URL);

// ============ ESTADO GLOBAL ============
let dadosProva = null;
let alunosFiltrados = [];
let filtroAtual = 'todos';

// Sincronização com window (para debug)
window._debug = {
    dadosProva: () => dadosProva,
    alunosFiltrados: () => alunosFiltrados,
    atualizarDados: (novosDados) => {
        dadosProva = novosDados;
        alunosFiltrados = [...novosDados.resultados];
        window.dadosProva = novosDados;
        window.alunosFiltrados = [...novosDados.resultados];
    }
};

// ============ HELPERS ============
function isCancelamento(aluno) {
    return aluno.cancelada === true ||
           aluno.motivoCancelamento ||
           aluno.flagViolacao === true ||
           aluno.status === 'cancelada';
}

function detectarTipoCancelamento(aluno) {
    if (!isCancelamento(aluno)) return null;
    const motivo = (aluno.motivoCancelamento || '').toLowerCase();
    const palavrasViolacao = ['violação','violacao','violou','viola','regras','multiplas','múltiplas','monitoramento','trapaça','trapaca','fraude','irregular'];
    const temStatsViolacao = aluno.estatisticasCancelamento &&
                             (aluno.estatisticasCancelamento.avisos > 0 ||
                              aluno.estatisticasCancelamento.tentativasAtalho > 0 ||
                              aluno.estatisticasCancelamento.capturasTela > 0);

    if (aluno.flagViolacao === true) return 'violacao';
    if (palavrasViolacao.some(p => motivo.includes(p))) return 'violacao';
    if (temStatsViolacao) return 'violacao';
    if (aluno.tipoCancelamento === 'violacao') return 'violacao';
    return 'prazo';
}

// ============ NAVEGAÇÃO ============
function voltarParaDashboard() {
    window.location.href = 'index.html';
}

// ============ INICIALIZAÇÃO ============
document.addEventListener('DOMContentLoaded', function() {
    document.getElementById('btnVoltar').addEventListener('click', voltarParaDashboard);
    document.getElementById('btnLiberarTodos').addEventListener('click', liberarTodasNotas);
    document.getElementById('searchAluno').addEventListener('input', buscarAluno);

    document.addEventListener('keydown', function(e) {
        if (e.key === 'Escape') {
            document.getElementById('searchAluno').value = '';
            buscarAluno();
        }
    });

    carregarResultados();

    // Expor funções globais usadas em onclick no HTML
    window.filtrarAlunos = filtrarAlunos;
    window.verCancelamento = verCancelamento;
    window.fecharModal = fecharModal;
    window.liberarNotaIndividual = liberarNotaIndividual;
    window.abrirModalNotasManuais = abrirModalNotasManuais;
    window.salvarNotaManualAluno = salvarNotaManualAluno;
    window.abrirCorrecaoAutomatica = abrirCorrecaoAutomatica;
    window.abrirModalCorrigirDiscursiva = abrirModalCorrigirDiscursiva;
    window.salvarCorrecaoDiscursiva = salvarCorrecaoDiscursiva;
});

// ============ CARREGAR RESULTADOS ============
async function carregarResultados() {
    try {
        const urlParams = new URLSearchParams(window.location.search);
        const provaId = urlParams.get('provaId');

        if (!provaId) {
            mostrarAlerta('Erro: ID da prova não especificado', 'error');
            setTimeout(voltarParaDashboard, 2000);
            return;
        }

        const token = localStorage.getItem('auth_token');

        // Usar rota de resultados que já retorna discursivas enriquecidas
        const response = await fetch(`${API_BASE_URL}/provas/${provaId}/resultados`, {
            headers: { 'Authorization': `Bearer ${token}` }
        });

        if (!response.ok) throw new Error(`Erro HTTP ${response.status}`);

        const data = await response.json();

        if (!data.success) {
            throw new Error(data.error || 'Erro ao carregar resultados');
        }

        // Normaliza: se backend retornar alunoId/alunoNome direto (compat) ou userId
        const resultadosNormalizados = (data.resultados || []).map(r => ({
            ...r,
            alunoId: r.alunoId || r.userId?._id || r.userId,
            alunoNome: r.alunoNome || r.userId?.nome || 'Aluno',
            alunoEmail: r.alunoEmail || r.userId?.email || '',
            alunoMatricula: r.alunoMatricula || r.userId?.matricula || ''
        }));

        dadosProva = { ...data, resultados: resultadosNormalizados };
        alunosFiltrados = [...resultadosNormalizados];
        window.dadosProva = dadosProva;
        window.alunosFiltrados = alunosFiltrados;

        document.getElementById('loading').style.display = 'none';

        if (resultadosNormalizados.length > 0) {
            document.getElementById('statsContainer').style.display = 'block';
            document.getElementById('filtersContainer').style.display = 'block';
            document.getElementById('alunosContainer').style.display = 'block';
            document.getElementById('actionContainer').style.display = 'block';

            document.getElementById('provaTitulo').textContent = data.prova.titulo;
            document.getElementById('provaDescricao').textContent = data.prova.conteudo || 'Prova sem descrição';
            document.getElementById('metaQuestoes').querySelector('span').textContent = `${data.prova.quantidadeQuestoes} questões`;
            document.getElementById('metaAlunos').querySelector('span').textContent = `${resultadosNormalizados.length} alunos`;
            document.getElementById('metaMedia').querySelector('span').textContent = `Média: ${data.estatisticas?.mediaNotas || '0.0'}`;

            const canceladosCount = resultadosNormalizados.filter(a => a.cancelada === true).length;
            document.getElementById('metaCancelados').querySelector('span').textContent = `${canceladosCount} cancelamentos`;

            setTimeout(() => {
                atualizarEstatisticas(resultadosNormalizados);
                atualizarListaAlunos();
            }, 100);
        } else {
            document.getElementById('emptyState').style.display = 'block';
        }

    } catch (error) {
        console.error('Erro:', error);
        document.getElementById('loading').innerHTML = `
            <div class="empty-state">
                <i class="fas fa-exclamation-triangle" style="color:#ef4444;"></i>
                <h3 style="color:var(--danger); margin-bottom:10px;">Erro ao carregar resultados</h3>
                <p style="color:var(--gray); max-width:500px; margin:0 auto 20px;">${error.message}</p>
                <button class="btn-voltar" onclick="voltarParaDashboard()">
                    <i class="fas fa-arrow-left"></i> Voltar para Dashboard
                </button>
            </div>
        `;
    }
}

// ============ ESTATÍSTICAS ============
function atualizarEstatisticas(resultados) {
    const dados = resultados || dadosProva?.resultados || [];
    if (!dados.length) return;

    const total = dados.length;
    const cancelados = dados.filter(a => a.cancelada === true).length;
    const liberados = dados.filter(a => a.notaLiberada === true && a.cancelada !== true).length;
    const pendentes = dados.filter(a => a.notaLiberada !== true && a.nota !== null && a.nota !== undefined && a.cancelada !== true).length;
    const discursivasPendentes = dados.filter(a => a.temDiscursivasPendentes).length;

    const notasValidas = dados
        .filter(a => a.nota !== null && a.nota !== undefined && a.cancelada !== true)
        .map(a => parseFloat(a.nota));

    const media = notasValidas.length
        ? (notasValidas.reduce((s, n) => s + n, 0) / notasValidas.length).toFixed(1)
        : '0.0';

    const melhorNota = notasValidas.length
        ? Math.max(...notasValidas).toFixed(1)
        : '0.0';

    const aprovados = dados.filter(a => a.nota >= 7 && a.cancelada !== true).length;

    // DOM
    const set = (id, val) => { const el = document.getElementById(id); if (el) el.textContent = val; };
    set('statRealizaram', total);
    set('statPendentes', pendentes);
    set('statCancelados', cancelados);
    set('statMelhorNota', melhorNota);

    set('countTodos', total);
    set('countLiberados', liberados);
    set('countPendentes', pendentes);
    set('countCancelados', cancelados);
    set('countAprovados', aprovados);
    set('countDiscursivas', discursivasPendentes);

    // Botão liberar todos
    const btnTexto = document.getElementById('btnLiberarTexto');
    const badge = document.getElementById('badgePendentes');
    if (btnTexto && badge) {
        if (pendentes > 0) {
            btnTexto.textContent = 'Liberar Todas as Notas';
            badge.textContent = pendentes;
            badge.style.display = 'inline-flex';
        } else {
            btnTexto.textContent = 'Todas as notas já foram liberadas';
            badge.style.display = 'none';
        }
    }

    // Meta cancelados
    const meta = document.getElementById('metaCancelados');
    if (meta) meta.querySelector('span').textContent = `${cancelados} cancelamentos`;
}

// ============ FILTROS ============
function filtrarAlunos(tipo, event) {
    document.querySelectorAll('.filter-btn').forEach(b => b.classList.remove('active'));
    if (event && event.target) {
        const btn = event.target.closest('.filter-btn');
        if (btn) btn.classList.add('active');
    }
    filtroAtual = tipo;
    atualizarListaAlunos();
}

function buscarAluno() {
    const termo = (document.getElementById('searchAluno').value || '').toLowerCase();
    if (!dadosProva) return;

    if (!termo) {
        alunosFiltrados = [...dadosProva.resultados];
    } else {
        alunosFiltrados = dadosProva.resultados.filter(a =>
            a.alunoNome.toLowerCase().includes(termo) ||
            (a.alunoMatricula && a.alunoMatricula.toLowerCase().includes(termo)) ||
            (a.alunoEmail && a.alunoEmail.toLowerCase().includes(termo))
        );
    }
    atualizarListaAlunos();
}

// ============ RENDERIZAÇÃO DA LISTA ============
function atualizarListaAlunos() {
    const container = document.getElementById('alunosGrid');
    if (!container) return;

    const dados = dadosProva;
    const base = alunosFiltrados.length ? alunosFiltrados : (dados?.resultados || []);

    if (!dados || !base.length) {
        container.innerHTML = `
            <div class="empty-state" style="grid-column:1/-1;">
                <i class="fas fa-exclamation-triangle"></i>
                <h3>Sem dados disponíveis</h3>
                <p>Recarregue a página.</p>
            </div>`;
        return;
    }

    let lista = [...base];

    switch (filtroAtual) {
        case 'liberados':
            lista = lista.filter(a => (a.notaLiberada || a.status === 'corrigida') && a.nota !== null && a.cancelada !== true);
            break;
        case 'pendentes':
            lista = lista.filter(a => !a.notaLiberada && a.nota !== null && a.cancelada !== true);
            break;
        case 'cancelados':
            lista = lista.filter(a => a.cancelada === true);
            break;
        case 'aprovados':
            lista = lista.filter(a => a.nota >= 7 && a.cancelada !== true);
            break;
        case 'discursivas':
            lista = lista.filter(a => a.temDiscursivasPendentes === true);
            break;
        default:
            break;
    }

    if (!lista.length) {
        container.innerHTML = `
            <div class="empty-state" style="grid-column:1/-1;">
                <i class="fas fa-search"></i>
                <h3>Nenhum aluno encontrado</h3>
                <p>Tente ajustar os filtros ou a busca.</p>
            </div>`;
        return;
    }

    container.innerHTML = lista.map(aluno => renderizarCardAluno(aluno, dados)).join('');
}

function renderizarCardAluno(aluno, dados) {
    const nota = aluno.nota !== undefined && aluno.nota !== null ? parseFloat(aluno.nota).toFixed(1) : 'N/A';
    const notaLiberada = aluno.notaLiberada || (aluno.status === 'corrigida' && aluno.nota !== null);
    const porcentagem = aluno.total ? Math.round((aluno.acertos / aluno.total) * 100) : 0;
    const notaNum = parseFloat(nota);

    const isCancelado = aluno.cancelada === true;
    const tipoCancelamento = isCancelado ? detectarTipoCancelamento(aluno) : null;
    const temDiscPendente = aluno.temDiscursivasPendentes === true;

    let statusClass = '';
    let statusText = '';

    if (isCancelado) {
        statusClass = 'status-cancelado';
        statusText = tipoCancelamento === 'violacao' ? 'Cancelado (Violação)' : 'Cancelado (Prazo)';
    } else if (temDiscPendente) {
        statusClass = 'status-discursiva-pendente';
        statusText = 'Discursiva Pendente';
    } else if (!aluno.nota && aluno.nota !== 0) {
        statusClass = 'status-recuperacao';
        statusText = 'Não fez';
    } else if (notaNum >= 7) {
        statusClass = 'status-aprovado';
        statusText = 'Aprovado';
    } else if (notaNum >= 5) {
        statusClass = 'status-recuperacao';
        statusText = 'Recuperação';
    } else {
        statusClass = 'status-reprovado';
        statusText = 'Reprovado';
    }

    const nome = (aluno.alunoNome || 'A').split(' ');
    const iniciais = (nome[0][0] + (nome[1] ? nome[1][0] : nome[0][1] || '')).toUpperCase();

    // Botões de ação
    let botoes = '';

    if (isCancelado) {
        botoes = `
            <button class="btn-action btn-cancelamento"
                onclick="verCancelamento('${dados.prova.id || dados.prova._id}', '${aluno.alunoId}', '${(aluno.alunoNome || '').replace(/'/g, "\\'")}')">
                <i class="fas fa-info-circle"></i> Ver Detalhes
            </button>`;
    } else if (temDiscPendente) {
        botoes = `
            <button class="btn-action btn-corrigir-discursiva"
                onclick="abrirModalCorrigirDiscursiva('${aluno._id}', '${(aluno.alunoNome || '').replace(/'/g, "\\'")}')">
                <i class="fas fa-pen-fancy"></i> Corrigir Discursivas
            </button>`;
    } else if (!notaLiberada && aluno.nota !== null) {
        botoes = `
            <button class="btn-action btn-liberar"
                onclick="liberarNotaIndividual('${aluno.alunoId}', '${(aluno.alunoNome || '').replace(/'/g, "\\'")}', ${aluno.nota || 0})">
                <i class="fas fa-unlock"></i> Liberar Nota
            </button>`;
    } else if (notaLiberada) {
        botoes = `<button class="btn-action btn-liberado" disabled>
            <i class="fas fa-check-circle"></i> Nota Liberada
        </button>`;
    } else {
        botoes = `<button class="btn-action" disabled style="background:var(--gray-light); color:var(--gray);">
            <i class="fas fa-ban"></i> Aguardando prova
        </button>`;
    }

    // Badge de nota com cor para discursiva pendente
    const notaBadgeClass = isCancelado ? 'nota-cancelada'
                        : temDiscPendente ? 'nota-discursiva'
                        : notaLiberada ? 'nota-liberada'
                        : 'nota-pendente';

    const notaBadgeIcon = isCancelado ? '<i class="fas fa-ban"></i>'
                        : temDiscPendente ? '<i class="fas fa-pen-fancy"></i>'
                        : notaLiberada ? '<i class="fas fa-check"></i>'
                        : '<i class="fas fa-clock"></i>';

    return `
        <div class="aluno-card ${isCancelado ? 'cancelado' : ''} ${temDiscPendente ? 'discursiva-pendente' : ''}">
            <div class="aluno-header">
                <div class="aluno-avatar ${isCancelado ? 'cancelado' : ''}">${iniciais}</div>
                <div class="nota-badge ${notaBadgeClass}">
                    ${nota} ${notaBadgeIcon}
                </div>
            </div>

            <div class="aluno-info">
                <h3>${aluno.alunoNome}</h3>
                <p class="aluno-meta">
                    ${aluno.alunoMatricula || 'Sem matrícula'} • ${aluno.alunoEmail || ''}
                </p>

                <span class="status-badge ${statusClass}">
                    <i class="fas fa-${
                        statusText.includes('Cancelado') ? 'ban' :
                        statusText === 'Aprovado' ? 'check' :
                        statusText === 'Reprovado' ? 'times' :
                        statusText.includes('Discursiva') ? 'pen-fancy' : 'exclamation'
                    }"></i>
                    ${statusText}
                </span>

                ${isCancelado ? `
                    <div style="margin-top:10px; padding:8px; background:#fef2f2; border-radius:6px; border:1px solid #fecaca;">
                        <p style="margin:0; color:#dc2626; font-size:0.9rem;">
                            <i class="fas fa-exclamation-circle"></i>
                            ${aluno.motivoCancelamento || 'Prova cancelada'}
                        </p>
                    </div>` : ''}

                ${!isCancelado && aluno.acertos !== undefined && aluno.total ? `
                    <div style="margin-top:15px;">
                        <div class="performance-info">
                            <span>${aluno.acertos}/${aluno.total} acertos</span>
                            <span>${porcentagem}%</span>
                        </div>
                        <div class="performance-bar">
                            <div class="performance-fill" style="width:${porcentagem}%"></div>
                        </div>
                    </div>` : ''}

                ${temDiscPendente ? `
                    <div style="margin-top:10px; padding:8px; background:#ede9fe; border-radius:6px; border:1px solid #ddd6fe;">
                        <p style="margin:0; color:#5b21b6; font-size:0.9rem;">
                            <i class="fas fa-pen-fancy"></i>
                            ${aluno.discursivas?.filter(d => d.status === 'pendente').length || 0} discursiva(s) aguardando correção
                        </p>
                    </div>` : ''}

                <div class="aluno-actions">
                    ${botoes}
                </div>
            </div>
        </div>
    `;
}

// ============ CORRIGIR DISCURSIVA ============
async function abrirModalCorrigirDiscursiva(resultadoId, alunoNome) {
    try {
        const token = localStorage.getItem('auth_token');
        const resp = await fetch(`${API_BASE_URL}/resultados/detalhe/${resultadoId}`, {
            headers: { 'Authorization': `Bearer ${token}` }
        });

        if (!resp.ok) throw new Error(`Erro ${resp.status}`);
        const data = await resp.json();
        if (!data.success) throw new Error(data.error || 'Erro ao buscar detalhes');

        const discursivas = (data.questoes || []).filter(q => q.tipo === 'discursiva');

        const body = document.getElementById('modalDiscursivaBody');
        body.innerHTML = `
            <div style="margin-bottom:20px; padding:15px; background:#f8fafc; border-radius:10px;">
                <strong>Aluno:</strong> ${alunoNome}<br>
                <strong>Prova:</strong> ${data.prova?.titulo || '—'}
            </div>
            <div class="discursiva-lista">
                ${discursivas.map((q, i) => {
                    const statusClass = q.status === 'corrigida' ? 'status-corrigida'
                                      : q.status === 'nao_respondida' ? 'status-nao-respondida'
                                      : 'status-pendente-correcao';
                    const statusLabel = q.status === 'corrigida' ? 'Corrigida'
                                       : q.status === 'nao_respondida' ? 'Não respondida'
                                       : 'Pendente';
                    return `
                        <div class="discursiva-item" onclick="abrirFormCorrigirDiscursiva('${resultadoId}', ${q.numero - 1}, '${alunoNome.replace(/'/g, "\\'")}')">
                            <div>
                                <strong>Questão ${q.numero}</strong>
                                <p style="margin:4px 0 0; color:#6b7280; font-size:0.85rem;">
                                    ${(q.perguntaTexto || q.pergunta || '').substring(0, 100)}...
                                </p>
                            </div>
                            <div>
                                <span class="discursiva-item-status ${statusClass}">${statusLabel}</span>
                                <span style="margin-left:10px; font-weight:600;">
                                    ${q.nota !== null ? `${q.nota}/${q.pontuacaoMaxima}` : '—'}
                                </span>
                            </div>
                        </div>`;
                }).join('')}
            </div>
        `;

        document.getElementById('modalDiscursiva').style.display = 'flex';

    } catch (err) {
        console.error(err);
        mostrarAlerta(`Erro ao abrir correção: ${err.message}`, 'error');
    }
}

async function abrirFormCorrigirDiscursiva(resultadoId, questaoIndex, alunoNome) {
    try {
        const token = localStorage.getItem('auth_token');
        const resp = await fetch(`${API_BASE_URL}/resultados/detalhe/${resultadoId}`, {
            headers: { 'Authorization': `Bearer ${token}` }
        });
        const data = await resp.json();
        if (!data.success) throw new Error(data.error);

        // Encontrar a questão discursiva pelo numero (index + 1)
        const q = (data.questoes || []).find(x => x.tipo === 'discursiva' && x.numero === questaoIndex + 1);
        if (!q) throw new Error('Questão discursiva não encontrada');

        const body = document.getElementById('modalDiscursivaBody');
        body.innerHTML = `
            <div class="discursiva-questao">
                <h4><i class="fas fa-question-circle"></i> Questão ${q.numero}</h4>
                <div class="discursiva-pergunta"><strong>Pergunta:</strong><br>${q.perguntaTexto || q.pergunta}</div>
            </div>

            <div style="margin-bottom:15px;">
                <strong><i class="fas fa-user"></i> Resposta do Aluno:</strong>
                <div class="discursiva-resposta-aluno">${q.respostaAluno || '<em>Não respondeu</em>'}</div>
            </div>

            ${q.respostaEsperada ? `
                <div style="margin-bottom:15px;">
                    <strong><i class="fas fa-check-double"></i> Resposta Esperada:</strong>
                    <div class="discursiva-resposta-esperada">${q.respostaEsperada}</div>
                </div>` : ''}

            ${q.palavrasChave && q.palavrasChave.length ? `
                <div style="margin-bottom:15px;">
                    <strong>Palavras-chave:</strong>
                    <div class="discursiva-palavras-chave">
                        ${q.palavrasChave.map(p => `<span class="palavra-chave">${p}</span>`).join('')}
                    </div>
                </div>` : ''}

            <div class="discursiva-form">
                <label>Nota (0 a ${q.pontuacaoMaxima}):</label>
                <input type="number" id="discNota" min="0" max="${q.pontuacaoMaxima}" step="0.5" value="${q.nota || 0}">

                <label>Observação (opcional):</label>
                <textarea id="discObs" placeholder="Comentário para o aluno...">${q.observacao || ''}</textarea>

                <div class="discursiva-botoes">
                    <button class="btn-action btn-salvar-discursiva"
                        onclick="salvarCorrecaoDiscursiva('${resultadoId}', ${questaoIndex})">
                        <i class="fas fa-save"></i> Salvar Correção
                    </button>
                    <button class="btn-action btn-voltar"
                        onclick="abrirModalCorrigirDiscursiva('${resultadoId}', '${alunoNome.replace(/'/g, "\\'")}')">
                        <i class="fas fa-arrow-left"></i> Voltar
                    </button>
                </div>
            </div>
        `;

    } catch (err) {
        console.error(err);
        mostrarAlerta(`Erro: ${err.message}`, 'error');
    }
}

async function salvarCorrecaoDiscursiva(resultadoId, questaoIndex) {
    try {
        const nota = parseFloat(document.getElementById('discNota').value);
        const observacao = document.getElementById('discObs').value;

        if (isNaN(nota)) {
            mostrarAlerta('Informe uma nota válida', 'error');
            return;
        }

        const token = localStorage.getItem('auth_token');
        const resp = await fetch(`${API_BASE_URL}/resultados/${resultadoId}/discursiva`, {
            method: 'POST',
            headers: {
                'Authorization': `Bearer ${token}`,
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({ questaoIndex, nota, observacao })
        });

        const data = await resp.json();
        if (!data.success) throw new Error(data.error || 'Erro ao salvar');

        mostrarAlerta('✅ Correção salva com sucesso!', 'success');
        fecharModal('modalDiscursiva');
        setTimeout(() => carregarResultados(), 1000);

    } catch (err) {
        console.error(err);
        mostrarAlerta(`Erro: ${err.message}`, 'error');
    }
}

// ============ LIBERAR NOTAS ============
async function liberarTodasNotas() {
    try {
        const urlParams = new URLSearchParams(window.location.search);
        const provaId = urlParams.get('provaId');
        if (!provaId || !dadosProva) return;

        const pendentes = dadosProva.resultados.filter(a =>
            a.nota !== null && !a.notaLiberada && !a.motivoCancelamento
        ).length;

        if (pendentes === 0) {
            mostrarAlerta('Todas as notas já foram liberadas!', 'success');
            return;
        }

        const confirmacao = await confirm(`Liberar TODAS as ${pendentes} notas?\n\n✅ Notas serão visíveis para todos os alunos\n⚠️ Esta ação não pode ser desfeita`);
        if (!confirmacao) return;

        mostrarAlerta('🔧 Liberando todas as notas...', 'info');

        const token = localStorage.getItem('auth_token');
        const resp = await fetch(`${API_BASE_URL}/provas/${provaId}/liberar-notas-todos`, {
            method: 'POST',
            headers: { 'Authorization': `Bearer ${token}`, 'Content-Type': 'application/json' }
        });

        const data = await resp.json();
        if (!data.success) throw new Error(data.error || 'Erro ao liberar notas');

        mostrarAlerta(`✅ ${data.message}`, 'success');
        setTimeout(() => carregarResultados(), 1500);

    } catch (err) {
        console.error(err);
        mostrarAlerta(`❌ Erro: ${err.message}`, 'error');
    }
}

async function liberarNotaIndividual(alunoId, alunoNome, nota) {
    try {
        const urlParams = new URLSearchParams(window.location.search);
        const provaId = urlParams.get('provaId');
        if (!provaId) return;

        const confirmacao = await confirm(`Liberar nota para ${alunoNome}?\nNota: ${Number(nota).toFixed(1)}`);
        if (!confirmacao) return;

        mostrarAlerta(`🔧 Liberando nota para ${alunoNome}...`, 'info');

        const token = localStorage.getItem('auth_token');
        const resp = await fetch(`${API_BASE_URL}/professor/provas/${provaId}/corrigir`, {
            method: 'POST',
            headers: { 'Authorization': `Bearer ${token}`, 'Content-Type': 'application/json' },
            body: JSON.stringify({ alunoId, nota, liberarNota: true })
        });

        const data = await resp.json();
        if (!data.success) throw new Error(data.error || 'Erro ao liberar nota');

        mostrarAlerta(`✅ Nota liberada para ${alunoNome}!`, 'success');
        setTimeout(() => carregarResultados(), 1000);

    } catch (err) {
        console.error(err);
        mostrarAlerta(`❌ Erro: ${err.message}`, 'error');
    }
}

// ============ CANCELAMENTO ============
async function verCancelamento(provaId, alunoId, alunoNome) {
    try {
        const token = localStorage.getItem('auth_token');

        const modalContent = document.getElementById('modalCancelamentoContent');
        modalContent.innerHTML = `
            <div class="modal-header" style="border-bottom:none;">
                <h3><i class="fas fa-spinner fa-spin"></i> Carregando...</h3>
                <button class="modal-close" onclick="fecharModal('modalCancelamento')">&times;</button>
            </div>
            <div style="padding:40px; text-align:center;">
                <div class="loading-spinner" style="margin:0 auto 20px;"></div>
                <p>Buscando informações do cancelamento...</p>
            </div>
        `;
        document.getElementById('modalCancelamento').style.display = 'flex';

        const resp = await fetch(`${API_BASE_URL}/professor/provas/${provaId}/cancelamento-detailed?alunoId=${alunoId}`, {
            headers: { 'Authorization': `Bearer ${token}` }
        });

        const data = await resp.json();
        if (!data.success) throw new Error(data.error || 'Erro ao carregar detalhes');

        renderizarDetalhesCancelamentoProfessor(data, alunoNome);

    } catch (err) {
        console.error(err);
        const modalContent = document.getElementById('modalCancelamentoContent');
        modalContent.innerHTML = `
            <div class="modal-header" style="border-bottom:none;">
                <h3 style="color:var(--danger);"><i class="fas fa-exclamation-triangle"></i> Erro</h3>
                <button class="modal-close" onclick="fecharModal('modalCancelamento')">&times;</button>
            </div>
            <div style="padding:30px; text-align:center;">
                <i class="fas fa-exclamation-circle" style="font-size:3rem; color:var(--danger); margin-bottom:15px;"></i>
                <h3 style="color:var(--danger); margin-bottom:10px;">Erro ao carregar cancelamento</h3>
                <p style="color:var(--gray);">${err.message}</p>
                <button onclick="fecharModal('modalCancelamento')" class="btn-voltar" style="margin-top:20px;">
                    Fechar
                </button>
            </div>
        `;
    }
}

function renderizarDetalhesCancelamentoProfessor(dados, alunoNome) {
    const tipo = dados.tipoCancelamento;
    const isViolacao = tipo === 'violacao';

    const config = {
        titulo: isViolacao ? 'CANCELADA - VIOLAÇÃO DAS REGRAS' : 'CANCELADA - PRAZO EXPIRADO',
        cor: isViolacao ? '#dc2626' : '#f59e0b',
        corFundo: isViolacao ? '#fee2e2' : '#fef3c7',
        icone: isViolacao ? 'user-slash' : 'clock'
    };

    const dataCancelamento = dados.cancelamento?.data ? new Date(dados.cancelamento.data) : new Date();
    const dataFormatada = dataCancelamento.toLocaleString('pt-BR');

    const stats = dados.estatisticas || {};
    const estatisticasHTML = `
        <div class="detalhes-item">
            <h4><i class="fas fa-chart-bar"></i> Estatísticas do Monitoramento</h4>
            <div class="estatisticas-grid">
                ${stats.avisos !== undefined ? `
                    <div class="estatistica-item">
                        <div class="estatistica-valor" style="color:${config.cor}">${stats.avisos}</div>
                        <div class="estatistica-label">Avisos</div>
                    </div>` : ''}
                ${stats.tentativasAtalho !== undefined ? `
                    <div class="estatistica-item">
                        <div class="estatistica-valor" style="color:${config.cor}">${stats.tentativasAtalho}</div>
                        <div class="estatistica-label">Tentativas de Atalho</div>
                    </div>` : ''}
                ${stats.capturasTela !== undefined ? `
                    <div class="estatistica-item">
                        <div class="estatistica-valor" style="color:${config.cor}">${stats.capturasTela}</div>
                        <div class="estatistica-label">Capturas de Tela</div>
                    </div>` : ''}
                ${stats.tempoFora !== undefined ? `
                    <div class="estatistica-item">
                        <div class="estatistica-valor" style="color:${config.cor}">${stats.tempoFora}s</div>
                        <div class="estatistica-label">Tempo Fora</div>
                    </div>` : ''}
            </div>
        </div>
    `;

    const html = `
        <div class="modal-header ${isViolacao ? 'cancelamento-violacao' : 'cancelamento-prazo'}">
            <div style="display:flex; align-items:center; gap:10px;">
                <div style="background:${config.cor}; color:white; width:40px; height:40px; border-radius:50%; display:flex; align-items:center; justify-content:center;">
                    <i class="fas fa-${config.icone}"></i>
                </div>
                <div>
                    <h3 style="margin:0; color:${config.cor};">${config.titulo}</h3>
                    <p style="margin:5px 0 0; font-size:0.9rem; color:#6b7280;">${dados.prova?.titulo || ''}</p>
                </div>
            </div>
            <button class="modal-close" onclick="fecharModal('modalCancelamento')">&times;</button>
        </div>

        <div style="padding:20px;">
            <div style="background:${config.corFundo}; padding:20px; border-radius:12px; margin-bottom:20px; border-left:4px solid ${config.cor};">
                <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:15px;">
                    <div>
                        <h4 style="margin:0;">${alunoNome}</h4>
                        <p style="margin:5px 0 0; font-size:0.9rem;">
                            ${dados.aluno?.matricula ? `Matrícula: ${dados.aluno.matricula}` : ''}
                        </p>
                        <p style="margin:5px 0 0; font-size:0.9rem;">
                            Email: ${dados.aluno?.email || 'Não informado'}
                        </p>
                    </div>
                    <div style="text-align:right;">
                        <div style="font-size:2.5rem; font-weight:bold; color:${config.cor};">
                            ${(dados.cancelamento?.nota || 0).toFixed(1)}
                        </div>
                        <div style="font-size:0.9rem;">Nota Atribuída</div>
                    </div>
                </div>
                <p style="margin:0; font-size:0.95rem;">
                    <strong><i class="fas fa-exclamation-circle"></i> Motivo:</strong>
                    ${dados.cancelamento?.motivo || 'Cancelada'}
                </p>
                <p style="margin:10px 0 0; font-size:0.9rem;">
                    <strong><i class="far fa-calendar-alt"></i> Data/Hora:</strong> ${dataFormatada}
                </p>
            </div>

            ${estatisticasHTML}

            <div class="info-importante">
                <h5 style="margin:0 0 10px;"><i class="fas fa-lightbulb"></i> Informações Importantes</h5>
                <ul style="margin:0; padding-left:20px;">
                    <li>Esta prova foi cancelada automaticamente pelo sistema</li>
                    <li>A nota atribuída é <strong>${(dados.cancelamento?.nota || 0).toFixed(1)}</strong></li>
                    <li>O aluno foi notificado sobre este cancelamento</li>
                </ul>
            </div>

            <div style="display:flex; gap:10px; margin-top:25px; padding-top:20px; border-top:2px solid #e5e7eb;">
                <button onclick="fecharModal('modalCancelamento')" class="btn-voltar" style="flex:1; justify-content:center;">
                    <i class="fas fa-times"></i> Fechar
                </button>
            </div>
        </div>
    `;

    document.getElementById('modalCancelamentoContent').innerHTML = html;
}

// ============ MODAL NOTAS MANUAIS ============
function abrirModalNotasManuais() {
    if (!dadosProva || !dadosProva.resultados) {
        mostrarAlerta('Erro: Dados da prova não carregados', 'error');
        return;
    }

    document.getElementById('buscaAlunosManuais').value = '';
    carregarListaAlunosManuais(dadosProva.resultados);

    document.getElementById('buscaAlunosManuais').oninput = function() {
        const termo = this.value.toLowerCase();
        const filtrados = dadosProva.resultados.filter(a =>
            a.alunoNome.toLowerCase().includes(termo) ||
            (a.alunoMatricula && a.alunoMatricula.toLowerCase().includes(termo)) ||
            (a.alunoEmail && a.alunoEmail.toLowerCase().includes(termo))
        );
        carregarListaAlunosManuais(filtrados);
    };

    document.getElementById('modalNotasManuais').style.display = 'flex';
}

function carregarListaAlunosManuais(alunos) {
    const container = document.getElementById('listaAlunosManuais');
    if (!alunos || !alunos.length) {
        container.innerHTML = `<div class="empty-state" style="padding:40px;"><i class="fas fa-users-slash"></i><h3>Nenhum aluno encontrado</h3></div>`;
        return;
    }

    container.innerHTML = alunos.map(aluno => {
        const notaManual = aluno.notaManual !== null && aluno.notaManual !== undefined
            ? parseFloat(aluno.notaManual).toFixed(1)
            : '';

        return `
            <div class="aluno-manual-item">
                <div class="aluno-manual-row">
                    <div class="aluno-manual-info">
                        <h4>${aluno.alunoNome}</h4>
                        <p>${aluno.alunoMatricula || 'Sem matrícula'} • ${aluno.alunoEmail || ''}</p>
                    </div>
                    <div class="aluno-manual-nota">
                        <label><i class="fas fa-print"></i> Nota Impressa</label>
                        <input type="number" id="notaManual_${aluno.alunoId}" value="${notaManual}" step="0.5" min="0" max="10" placeholder="0 a 10">
                    </div>
                    <div style="display:flex;gap:8px;flex-wrap:wrap;">
                        <button class="btn-salvar-manual" onclick="salvarNotaManualAluno('${aluno.alunoId}', '${(aluno.alunoNome || '').replace(/'/g, "\\'")}')">
                            <i class="fas fa-save"></i> Salvar
                        </button>
                        <button class="btn-salvar-manual" style="background:#0d6efd;" title="Corrigir a prova impressa deste aluno" onclick="abrirCorrecaoAutomatica('${aluno.alunoId}')">
                            <i class="fas fa-camera"></i> Corrigir
                        </button>
                    </div>
                </div>
            </div>
        `;
    }).join('');
}

async function salvarNotaManualAluno(alunoId, alunoNome) {
    try {
        const input = document.getElementById(`notaManual_${alunoId}`);
        const novaNota = parseFloat(input.value);

        if (isNaN(novaNota) || novaNota < 0 || novaNota > 10) {
            mostrarAlerta('Nota inválida! Digite um valor entre 0 e 10.', 'error');
            return;
        }

        const confirmacao = await confirm(`Definir NOTA MANUAL ${novaNota.toFixed(1)} para ${alunoNome}?`);
        if (!confirmacao) return;

        const urlParams = new URLSearchParams(window.location.search);
        const provaId = urlParams.get('provaId');
        const token = localStorage.getItem('auth_token');

        mostrarAlerta(`💾 Salvando nota manual para ${alunoNome}...`, 'info');

        // Tenta rota específica do professor; se falhar, cai para rota por resultadoId
        const aluno = (dadosProva.resultados || []).find(a => a.alunoId === alunoId);
        const resultadoId = aluno?._id;

        let url, body;
        if (resultadoId) {
            url = `${API_BASE_URL}/resultados/${resultadoId}/nota-manual`;
            body = { nota: novaNota, observacao: `Nota manual lançada em ${new Date().toLocaleDateString('pt-BR')}` };
        } else {
            url = `${API_BASE_URL}/professor/provas/${provaId}/nota-manual`;
            body = { alunoId, nota: novaNota, observacao: `Nota manual lançada em ${new Date().toLocaleDateString('pt-BR')}` };
        }

        const resp = await fetch(url, {
            method: 'POST',
            headers: { 'Authorization': `Bearer ${token}`, 'Content-Type': 'application/json' },
            body: JSON.stringify(body)
        });

        const data = await resp.json();
        if (!data.success) throw new Error(data.error || 'Erro ao registrar nota');

        mostrarAlerta(`✅ Nota manual ${novaNota.toFixed(1)} registrada para ${alunoNome}!`, 'success');

        setTimeout(() => {
            carregarResultados();
            if (document.getElementById('modalNotasManuais').style.display === 'flex') {
                carregarListaAlunosManuais(dadosProva?.resultados || []);
            }
        }, 1000);

    } catch (err) {
        console.error(err);
        mostrarAlerta(`❌ Erro: ${err.message}`, 'error');
    }
}

function abrirCorrecaoAutomatica(alunoId) {
    const urlParams = new URLSearchParams(window.location.search);
    const provaId = urlParams.get('provaId');
    if (!provaId) {
        mostrarAlerta('Erro: ID da prova não encontrado', 'error');
        return;
    }
    let destino = `corrigir-prova.html?prova=${encodeURIComponent(provaId)}`;
    if (alunoId && typeof alunoId === 'string') destino += `&aluno=${encodeURIComponent(alunoId)}`;
    window.location.href = destino;
}

// ============ UTILITÁRIOS ============
function fecharModal(modalId) {
    const m = document.getElementById(modalId);
    if (m) m.style.display = 'none';
}

function mostrarAlerta(mensagem, tipo = 'info') {
    const alerta = document.getElementById('alertResultados');
    if (!alerta) return;

    const icon = tipo === 'success' ? 'check-circle'
               : tipo === 'error' ? 'exclamation-circle'
               : 'info-circle';

    alerta.innerHTML = `
        <div class="alert-content">
            <i class="fas fa-${icon}"></i>
            <div>
                <strong>${tipo === 'success' ? 'Sucesso!' : tipo === 'error' ? 'Erro!' : 'Atenção'}</strong>
                <p style="margin:5px 0 0;">${mensagem}</p>
            </div>
        </div>
    `;
    alerta.className = `alert alert-${tipo}`;
    alerta.style.display = 'block';

    setTimeout(() => { alerta.style.display = 'none'; }, tipo === 'error' ? 8000 : 5000);
}

// ============ PULL-TO-REFRESH (mobile) ============
(function setupPullToRefresh() {
    let touchStartY = 0;
    let touchCurrentY = 0;
    let isPulling = false;
    const PULL_THRESHOLD = 200;
    const TOP_TOLERANCE = 100;

    document.addEventListener('touchstart', e => {
        if (window.scrollY <= TOP_TOLERANCE) {
            touchStartY = e.touches[0].clientY;
            isPulling = true;
        }
    }, { passive: true });

    document.addEventListener('touchmove', e => {
        if (!isPulling) return;
        touchCurrentY = e.touches[0].clientY;
        const pullDistance = touchCurrentY - touchStartY;
        if (pullDistance > PULL_THRESHOLD) {
            location.reload();
        }
    }, { passive: true });

    document.addEventListener('touchend', () => { isPulling = false; }, { passive: true });
})();