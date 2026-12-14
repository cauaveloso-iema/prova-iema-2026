// js/protagonismo/protagonismo-acolhimento.js
// ============================================================
// ACOLHIMENTO — PAINEL PROTAGONISMO
// ============================================================

(function () {
    'use strict';

    const $ = (id) => document.getElementById(id);

    // ============================================
    // ESTADO
    // ============================================
    const state = {
        paginaAtual: 1,
        itensPorPagina: 10,
        totalRegistros: 0,
        totalPaginas: 0,
        turmas: [],
        turmasCarregadasDaApi: false,
        listaCompletaOriginal: [], // fallback quando a API não pagina
        carregando: false
    };

    function getToken() {
        return localStorage.getItem('auth_token');
    }

    function escapeHtml(str) {
        if (typeof str !== 'string') return '';
        return str
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    }

    function setText(id, v) {
        const el = $(id);
        if (el) el.textContent = v;
    }

    function toast(msg, tipo) {
        if (typeof window.mostrarToast === 'function') {
            window.mostrarToast(msg, tipo || 'info');
        } else {
            console.log('[Acolhimento]', msg);
        }
    }

    // ============================================
    // CONFIGURAÇÃO
    // ============================================
    // Converte data do banco (UTC) para o formato do input datetime-local, no horário local
    function toDatetimeLocal(valor) {
        if (!valor) return '';
        const d = new Date(valor);
        if (isNaN(d)) return '';
        const pad = n => String(n).padStart(2, '0');
        return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
    }

    // Converte o valor do input datetime-local (horário local) para ISO/UTC
    function fromDatetimeLocal(valor) {
        if (!valor) return null;
        const d = new Date(valor);
        return isNaN(d) ? null : d.toISOString();
    }

    async function carregarConfigAcolhimento() {
        const token = getToken();
        if (!token) return;
        try {
            const res = await fetch('/api/protagonismo/configuracao', {
                headers: { Authorization: `Bearer ${token}` }
            }).then(r => r.json());

            if (res.success && res.configuracao) {
                const c = res.configuracao;
                if ($('configAcolhimento')) $('configAcolhimento').checked = c.acolhimentoAberto === true;
                if ($('configAvisoAcolhimento')) $('configAvisoAcolhimento').value = c.avisoAcolhimento || '';
                if ($('configDataAberturaAcolhimento')) {
                    $('configDataAberturaAcolhimento').value = toDatetimeLocal(c.dataAberturaAcolhimento);
                }
                if ($('configDataFechamentoAcolhimento')) {
                    $('configDataFechamentoAcolhimento').value = toDatetimeLocal(c.dataFechamentoAcolhimento);
                }
            }
        } catch (e) {
            console.warn('[Acolhimento] Erro ao carregar configuração:', e);
        }
    }

    async function salvarConfigAcolhimento() {
        const token = getToken();
        if (!token) return;

        const dados = {
            acolhimentoAberto: !!$('configAcolhimento')?.checked,
            avisoAcolhimento: $('configAvisoAcolhimento')?.value || '',
            dataAberturaAcolhimento: fromDatetimeLocal($('configDataAberturaAcolhimento')?.value),
            dataFechamentoAcolhimento: fromDatetimeLocal($('configDataFechamentoAcolhimento')?.value)
        };

        try {
            const res = await fetch('/api/protagonismo/configuracao', {
                method: 'PUT',
                headers: {
                    'Content-Type': 'application/json',
                    Authorization: `Bearer ${token}`
                },
                body: JSON.stringify(dados)
            }).then(r => r.json());

            if (res.success) {
                toast('Configuração do acolhimento salva!', 'success');
                atualizarBadgeStatus('statusAcolhimento', dados.acolhimentoAberto);
                await carregarEstatisticasAcolhimento();
            } else {
                toast('Erro: ' + (res.error || 'Falha ao salvar'), 'error');
            }
        } catch (e) {
            console.error(e);
            toast('Erro ao salvar configuração', 'error');
        }
    }

    // ============================================
    // ESTATÍSTICAS
    // ============================================
    async function carregarEstatisticasAcolhimento() {
        const token = getToken();
        if (!token) return;
        try {
            const res = await fetch('/api/acolhimento/estatisticas', {
                headers: { Authorization: `Bearer ${token}` }
            }).then(r => r.json());

            if (!res.success || !res.estatisticas) return;
            const e = res.estatisticas;

            setText('acTotal', e.total || 0);
            setText('acPendentes', e.pendentes || 0);
            setText('acAprovados', e.aprovados || 0);
            setText('acRejeitados', e.rejeitados || 0);
            setText('totalAcolhedores', e.total || 0);

            const badge = $('badgeAcolhedoresPendentes');
            if (badge) {
                if (e.pendentes > 0) {
                    badge.textContent = e.pendentes;
                    badge.style.display = 'inline-block';
                } else {
                    badge.style.display = 'none';
                }
            }
        } catch (e) {
            console.warn('[Acolhimento] Erro ao carregar estatísticas:', e);
        }
    }

    function atualizarBadgeStatus(id, ativo) {
        const el = $(id);
        if (!el) return;
        el.textContent = ativo ? 'Aberto' : 'Fechado';
        el.className = ativo ? 'status-badge active' : 'status-badge inactive';
    }

    // ============================================
    // TURMAS — busca na API + fallback da lista
    // ============================================
    async function carregarTurmas() {
        const token = getToken();
        if (!token) return;

        try {
            const res = await fetch('/api/acolhimento/turmas', {
                headers: { Authorization: `Bearer ${token}` }
            }).then(r => r.json());

            if (res.success && Array.isArray(res.turmas) && res.turmas.length > 0) {
                state.turmas = res.turmas
                    .map(t => typeof t === 'string' ? t : (t.turma || t.nome || ''))
                    .filter(Boolean);
                state.turmasCarregadasDaApi = true;
                renderizarSelectTurmas();
            }
        } catch (e) {
            // Rota quebrada no backend (HTTP 500 no seu caso) — silencia
            console.warn('[Acolhimento] Rota /api/acolhimento/turmas indisponível. Usando fallback da lista.');
        }
    }

    function atualizarTurmasComLista(acolhedores) {
        // Só complementa com turmas da lista se a API não forneceu
        if (state.turmasCarregadasDaApi) return;
        const turmasDaLista = [...new Set(
            acolhedores.map(a => a.turma).filter(Boolean)
        )].sort();
        if (turmasDaLista.length === 0) return;

        const mudou = turmasDaLista.some(t => !state.turmas.includes(t));
        if (mudou) {
            state.turmas = turmasDaLista;
            renderizarSelectTurmas();
        }
    }

    function renderizarSelectTurmas() {
        const select = $('filtroTurmaAcolhedor');
        if (!select) return;

        const valorAtual = select.value || '';
        select.innerHTML = '<option value="">Todas as turmas</option>' +
            state.turmas.map(t =>
                `<option value="${escapeHtml(t)}">${escapeHtml(t)}</option>`
            ).join('');

        if (valorAtual && state.turmas.includes(valorAtual)) {
            select.value = valorAtual;
        }
    }

    // ============================================
    // LISTAGEM COM PAGINAÇÃO
    // ============================================
    async function carregarListaAcolhedores(pagina) {
        if (state.carregando) return;

        const token = getToken();
        const tbody = $('tabelaAcolhedores');
        if (!token || !tbody) return;

        if (typeof pagina === 'number') state.paginaAtual = pagina;

        state.carregando = true;
        tbody.innerHTML = '<tr><td colspan="7" class="text-center py-3"><div class="loading-spinner"></div></td></tr>';

        try {
            // Faz UMA requisição com todos os filtros e SEM pagina/limite,
            // porque vimos no diagnóstico que a API ignora esses parâmetros
            // (retornou total: 0 mesmo sem filtros). A paginação é feita no cliente.
            const params = new URLSearchParams();
            const status = $('filtroStatusAcolhedor')?.value || '';
            const busca = $('filtroBuscaAcolhedor')?.value || '';
            const turma = $('filtroTurmaAcolhedor')?.value || '';

            if (status) params.append('status', status);
            if (busca) params.append('busca', busca);
            if (turma) params.append('turma', turma);

            const url = `/api/acolhimento${params.toString() ? '?' + params.toString() : ''}`;

            const res = await fetch(url, {
                headers: { Authorization: `Bearer ${token}` }
            }).then(r => r.json());

            // ---- Normaliza a resposta ----
            let acolhedores = Array.isArray(res.acolhedores) ? res.acolhedores
                : Array.isArray(res.data) ? res.data
                : [];

            const totalReal = typeof res.total === 'number'
                ? res.total
                : acolhedores.length;

            // ---- Aplica paginação cliente ----
            const totalPaginas = Math.max(1, Math.ceil(totalReal / state.itensPorPagina));

            // Ajusta página se estourar
            if (state.paginaAtual > totalPaginas) state.paginaAtual = totalPaginas;
            if (state.paginaAtual < 1) state.paginaAtual = 1;

            const inicio = (state.paginaAtual - 1) * state.itensPorPagina;
            const paginaAtualLista = acolhedores.slice(inicio, inicio + state.itensPorPagina);

            state.totalRegistros = totalReal;
            state.totalPaginas = totalPaginas;

            // Atualiza turmas a partir da lista se a API não forneceu
            atualizarTurmasComLista(acolhedores);

            // ---- Renderiza tabela ----
            if (paginaAtualLista.length === 0) {
                tbody.innerHTML = '<tr><td colspan="7" class="text-center text-muted py-3">Nenhum acolhedor encontrado</td></tr>';
            } else {
                tbody.innerHTML = paginaAtualLista.map(a => {
                    const cor = a.status === 'aprovado' ? 'success'
                        : a.status === 'pendente' ? 'warning'
                        : a.status === 'rejeitado' ? 'danger'
                        : 'secondary';

                    const acoes = [];
                    if (a.status === 'pendente') {
                        acoes.push(`<button class="btn btn-sm btn-success" onclick="aprovarAcolhedor('${a.id}')" title="Aprovar"><i class="fas fa-check"></i></button>`);
                        acoes.push(`<button class="btn btn-sm btn-danger" onclick="rejeitarAcolhedor('${a.id}')" title="Rejeitar"><i class="fas fa-times"></i></button>`);
                    }
                    acoes.push(`<button class="btn btn-sm btn-info" onclick="verDetalhesAcolhedor('${a.id}')" title="Detalhes"><i class="fas fa-eye"></i></button>`);
                    acoes.push(`<button class="btn btn-sm btn-danger" onclick="excluirAcolhedor('${a.id}', '${escapeHtml(a.nomeCompleto || '')}')" title="Excluir"><i class="fas fa-trash"></i></button>`);

                    return `
                        <tr>
                            <td><strong>${escapeHtml(a.nomeCompleto || '-')}</strong></td>
                            <td>${escapeHtml(a.turma || '-')}</td>
                            <td>${escapeHtml(a.curso || '-')}</td>
                            <td>${a.telefone ? escapeHtml(a.telefone) : '-'}</td>
                            <td><span class="badge bg-${cor}">${escapeHtml(a.statusLabel || a.status || '-')}</span></td>
                            <td>${a.createdAt ? new Date(a.createdAt).toLocaleString('pt-BR') : '-'}</td>
                            <td>${acoes.join(' ')}</td>
                        </tr>
                    `;
                }).join('');
            }

            renderizarPaginacao();
            atualizarInfoPaginacao();

        } catch (e) {
            console.error('[Acolhimento] Erro ao carregar lista:', e);
            tbody.innerHTML = '<tr><td colspan="7" class="text-center text-danger py-3">Erro ao carregar</td></tr>';
        } finally {
            state.carregando = false;
        }
    }

    // ============================================
    // PAGINAÇÃO — UI
    // ============================================
    function renderizarPaginacao() {
        const container = $('paginacaoAcolhedores');
        if (!container) return;

        const t = state.totalPaginas;
        const p = state.paginaAtual;

        if (t <= 1) {
            container.innerHTML = '';
            return;
        }

        const itens = [];

        // Anterior
        itens.push(`<li class="page-item ${p === 1 ? 'disabled' : ''}">
            <a class="page-link" href="#" data-pagina="${p - 1}" aria-label="Anterior">&laquo;</a>
        </li>`);

        // Janela de 5 páginas
        const janela = 5;
        let inicio = Math.max(1, p - Math.floor(janela / 2));
        let fim = Math.min(t, inicio + janela - 1);
        if (fim - inicio + 1 < janela) inicio = Math.max(1, fim - janela + 1);

        if (inicio > 1) {
            itens.push(`<li class="page-item ${p === 1 ? 'active' : ''}"><a class="page-link" href="#" data-pagina="1">1</a></li>`);
            if (inicio > 2) itens.push(`<li class="page-item disabled"><span class="page-link">...</span></li>`);
        }

        for (let i = inicio; i <= fim; i++) {
            itens.push(`<li class="page-item ${i === p ? 'active' : ''}">
                <a class="page-link" href="#" data-pagina="${i}">${i}</a>
            </li>`);
        }

        if (fim < t) {
            if (fim < t - 1) itens.push(`<li class="page-item disabled"><span class="page-link">...</span></li>`);
            itens.push(`<li class="page-item ${p === t ? 'active' : ''}"><a class="page-link" href="#" data-pagina="${t}">${t}</a></li>`);
        }

        // Próxima
        itens.push(`<li class="page-item ${p === t ? 'disabled' : ''}">
            <a class="page-link" href="#" data-pagina="${p + 1}" aria-label="Próximo">&raquo;</a>
        </li>`);

        container.innerHTML = itens.join('');

        container.querySelectorAll('a.page-link[data-pagina]').forEach(link => {
            link.addEventListener('click', (e) => {
                e.preventDefault();
                const p = parseInt(link.getAttribute('data-pagina'), 10);
                if (!isNaN(p) && p >= 1 && p <= state.totalPaginas && p !== state.paginaAtual) {
                    carregarListaAcolhedores(p);
                }
            });
        });
    }

    function atualizarInfoPaginacao() {
        const info = $('infoPaginacaoAcolhedores');
        if (!info) return;

        if (state.totalRegistros === 0) {
            info.textContent = 'Nenhum registro';
            return;
        }

        const inicio = (state.paginaAtual - 1) * state.itensPorPagina + 1;
        const fim = Math.min(state.paginaAtual * state.itensPorPagina, state.totalRegistros);
        info.textContent = `Mostrando ${inicio}–${fim} de ${state.totalRegistros} registro(s)`;
    }

    // ============================================
    // AÇÕES
    // ============================================
    async function aprovarAcolhedor(id) {
        if (!await confirm('Aprovar esta inscrição de acolhedor?')) return;
        const token = getToken();
        try {
            const res = await fetch(`/api/acolhimento/${id}/aprovar`, {
                method: 'POST',
                headers: { Authorization: `Bearer ${token}` }
            }).then(r => r.json());
            if (res.success) {
                toast('Acolhedor aprovado!', 'success');
                await carregarListaAcolhedores();
                await carregarEstatisticasAcolhimento();
            } else toast('Erro: ' + (res.error || 'Falha'), 'error');
        } catch (e) { console.error(e); toast('Erro ao aprovar', 'error'); }
    }

    async function rejeitarAcolhedor(id) {
        const motivo = prompt('Motivo da rejeição (opcional):') || '';
        const token = getToken();
        try {
            const res = await fetch(`/api/acolhimento/${id}/rejeitar`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
                body: JSON.stringify({ motivo })
            }).then(r => r.json());
            if (res.success) {
                toast('Acolhedor rejeitado.', 'warning');
                await carregarListaAcolhedores();
                await carregarEstatisticasAcolhimento();
            } else toast('Erro: ' + (res.error || 'Falha'), 'error');
        } catch (e) { console.error(e); toast('Erro ao rejeitar', 'error'); }
    }

    async function excluirAcolhedor(id, nome) {
        if (!await confirm(`Excluir a inscrição de "${nome}"?`)) return;
        const token = getToken();
        try {
            const res = await fetch(`/api/acolhimento/${id}`, {
                method: 'DELETE',
                headers: { Authorization: `Bearer ${token}` }
            }).then(r => r.json());
            if (res.success) {
                toast('Acolhedor excluído!', 'success');
                await carregarListaAcolhedores();
                await carregarEstatisticasAcolhimento();
            } else toast('Erro: ' + (res.error || 'Falha'), 'error');
        } catch (e) { console.error(e); toast('Erro ao excluir', 'error'); }
    }

    async function verDetalhesAcolhedor(id) {
        const token = getToken();
        try {
            const res = await fetch(`/api/acolhimento/${id}`, {
                headers: { Authorization: `Bearer ${token}` }
            }).then(r => r.json());

            if (!res.success || !res.acolhedor) return toast('Acolhedor não encontrado', 'error');

            const a = res.acolhedor;
            const conteudo = $('modalDetalhesAcolhedorConteudo');
            if (!conteudo) return;

            const disp = (a.disponibilidade || []).join(', ') || '-';
            conteudo.innerHTML = `
                <p><strong>Nome:</strong> ${escapeHtml(a.nomeCompleto)}</p>
                <p><strong>Data Nasc.:</strong> ${a.dataNascimento ? new Date(a.dataNascimento).toLocaleDateString('pt-BR', { timeZone: 'UTC' }) : '-'}</p>
                <p><strong>Turma:</strong> ${escapeHtml(a.turma || '-')}</p>
                <p><strong>Curso:</strong> ${escapeHtml(a.curso || '-')}</p>
                <p><strong>Matrícula:</strong> ${escapeHtml(a.matricula || '-')}</p>
                <p><strong>E-mail:</strong> ${escapeHtml(a.email || '-')}</p>
                <p><strong>Telefone:</strong> ${escapeHtml(a.telefone || '-')}</p>
                <p><strong>WhatsApp:</strong> ${escapeHtml(a.whatsapp || '-')}</p>
                ${a.menorDeIdade ? `
                    <hr>
                    <p><strong>Responsável:</strong> ${escapeHtml(a.responsavelNome || '-')}</p>
                    <p><strong>Tel. Responsável:</strong> ${escapeHtml(a.responsavelTelefone || '-')}</p>
                    <p><strong>Parentesco:</strong> ${escapeHtml(a.responsavelParentesco || '-')}</p>
                ` : ''}
                <p><strong>Disponibilidade:</strong> ${escapeHtml(disp)}</p>
                <p><strong>Por que quer ser acolhedor:</strong> ${escapeHtml(a.porqueSerAcolhedor || '-')}</p>
                <hr>
                <p><strong>Assinatura do aluno:</strong></p>
                ${a.assinatura?.aluno
                    ? `<img src="${a.assinatura.aluno}" style="max-width:100%; border:1px solid #ddd; border-radius:8px;">`
                    : '<span class="text-muted">Não assinada</span>'}
                ${a.assinatura?.responsavel
                    ? `<p class="mt-3"><strong>Assinatura do responsável:</strong></p><img src="${a.assinatura.responsavel}" style="max-width:100%; border:1px solid #ddd; border-radius:8px;">`
                    : ''}
            `;

            const modalEl = $('modalDetalhesAcolhedor');
            if (modalEl && typeof bootstrap !== 'undefined') {
                bootstrap.Modal.getOrCreateInstance(modalEl).show();
            }
        } catch (e) { console.error(e); toast('Erro ao carregar detalhes', 'error'); }
    }

    // ============================================
    // EVENTOS
    // ============================================
    function bindEventos() {
        const aba = $('aba-acolhimento');
        if (aba) {
            aba.addEventListener('shown.bs.tab', () => {
                carregarConfigAcolhimento();
                carregarEstatisticasAcolhimento();
                carregarTurmas().then(() => carregarListaAcolhedores(1));
            });
        }

        const btnSalvar = $('btnSalvarConfigAcolhimento');
        if (btnSalvar) btnSalvar.addEventListener('click', salvarConfigAcolhimento);

        // Filtros
        const filtroStatus = $('filtroStatusAcolhedor');
        if (filtroStatus) filtroStatus.addEventListener('change', () => carregarListaAcolhedores(1));

        const filtroTurma = $('filtroTurmaAcolhedor');
        if (filtroTurma) filtroTurma.addEventListener('change', () => carregarListaAcolhedores(1));

        const filtroBusca = $('filtroBuscaAcolhedor');
        if (filtroBusca) {
            let t = null;
            filtroBusca.addEventListener('keypress', (e) => {
                if (e.key === 'Enter') { e.preventDefault(); carregarListaAcolhedores(1); }
            });
            filtroBusca.addEventListener('input', () => {
                clearTimeout(t);
                t = setTimeout(() => carregarListaAcolhedores(1), 500);
            });
        }

        // Limpar filtros
        const btnLimpar = $('btnLimparFiltrosAcolhedor');
        if (btnLimpar) {
            btnLimpar.addEventListener('click', () => {
                if ($('filtroStatusAcolhedor')) $('filtroStatusAcolhedor').value = '';
                if ($('filtroTurmaAcolhedor')) $('filtroTurmaAcolhedor').value = '';
                if ($('filtroBuscaAcolhedor')) $('filtroBuscaAcolhedor').value = '';
                carregarListaAcolhedores(1);
            });
        }

        const abaConfig = $('aba-config');
        if (abaConfig) {
            abaConfig.addEventListener('shown.bs.tab', () => carregarConfigAcolhimento());
        }
    }

    // ============================================
    // GLOBAIS
    // ============================================
    window.aprovarAcolhedor = aprovarAcolhedor;
    window.rejeitarAcolhedor = rejeitarAcolhedor;
    window.verDetalhesAcolhedor = verDetalhesAcolhedor;
    window.excluirAcolhedor = excluirAcolhedor;
    window.salvarConfigAcolhimento = salvarConfigAcolhimento;
    window.carregarListaAcolhedores = carregarListaAcolhedores;

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', bindEventos);
    } else {
        bindEventos();
    }
})();