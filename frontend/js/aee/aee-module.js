// js/aee-module.js
// ============================================================================
// AEE - ATENDIMENTO EDUCACIONAL ESPECIALIZADO
// Módulo do Setor Pedagógico - EducaPleno
// ============================================================================
// VERSÃO 2.0 - Reescrito com:
//   - Dashboard corrigido (pega dados reais do banco)
//   - Filtros dinâmicos (condições/turmas/cursos vêm do banco)
//   - Notas corrigidas (refletem liberação real)
//   - Nova aba: Histórico de Notas com filtros e paginação
//   - Provas com filtros e impressão idêntica ao admin-simples
//   - Relatórios no mesmo padrão do Setor Pedagógico
// ============================================================================

// ⚠️ ARQUIVO NÚCLEO — precisa ser carregado ANTES dos módulos de frontend/js/aee/.
// Os módulos estendem este objeto com Object.assign(window.AeeModule, { ... }).

window.AeeModule = {

    // ============================================
    // ESTADO
    // ============================================
    alunos: [],

    provas: [],

    notas: [],

    relatorioAtual: null,

    charts: {
        condicoes: null,
        turmas: null,
        desempenho: null
    },

    // Filtros - Alunos
    filtros: {
        condicao: 'todos',
        turma: 'todas',
        curso: 'todos',
        periodo: 'todos',
        status: 'todos',
        busca: ''
    },

    // Filtros - Notas
    filtrosNotas: {
        busca: '',
        turma: 'todas',
        curso: 'todos',
        periodo: 'todos',
        status: 'todos',
        ordenacao: 'data_desc'
    },

    // Filtros - Provas
    filtrosProvas: {
        busca: '',
        turma: 'todas',
        tipo: 'todas',
        periodo: 'todos'
    },

    // Paginação
    paginacao: {
        alunos: { paginaAtual: 1, porPagina: 20, total: 0, totalPaginas: 0 },
        notas: { paginaAtual: 1, porPagina: 20, total: 0, totalPaginas: 0 },
        provas: { paginaAtual: 1, porPagina: 20, total: 0, totalPaginas: 0 }
    },

    // Cache de filtros disponíveis
    filtrosDisponiveis: {
        condicoes: [],
        turmas: [],
        cursos: [],
        periodos: ['1', '2', '3', '4']
    },

    // ============================================
    // CONSTANTES
    // ============================================
    CONDICOES_LABELS: {
        'visual': 'Deficiência Visual',
        'baixa_visao': 'Baixa Visão',
        'cegueira': 'Cegueira',
        'auditiva': 'Deficiência Auditiva',
        'deficiencia_auditiva': 'Deficiência Auditiva',
        'motora': 'Deficiência Motora',
        'deficiencia_fisica': 'Deficiência Física',
        'intelectual': 'Deficiência Intelectual',
        'dislexia': 'Dislexia',
        'discalculia': 'Discalculia',
        'tdah': 'TDAH',
        'tea': 'Transtorno do Espectro Autista (TEA)',
        'altas_habilidades': 'Altas Habilidades/Superdotação',
        'deficiencia_multipla': 'Deficiência Múltipla',
        'surdocegueira': 'Surdocegueira',
        'outra': 'Outra Condição',
        'nao_especificada': 'Não especificada'
    },

    CONDICOES_ICONES: {
        'visual': 'fa-eye',
        'baixa_visao': 'fa-eye-low-vision',
        'cegueira': 'fa-eye-slash',
        'auditiva': 'fa-deaf',
        'deficiencia_auditiva': 'fa-deaf',
        'motora': 'fa-wheelchair',
        'deficiencia_fisica': 'fa-wheelchair',
        'intelectual': 'fa-brain',
        'dislexia': 'fa-book-reader',
        'discalculia': 'fa-calculator',
        'tdah': 'fa-bolt',
        'tea': 'fa-puzzle-piece',
        'altas_habilidades': 'fa-star',
        'deficiencia_multipla': 'fa-hands',
        'surdocegueira': 'fa-hands',
        'outra': 'fa-heart',
        'nao_especificada': 'fa-question'
    },

    CONDICOES_CORES: {
        'visual': '#3b82f6',
        'baixa_visao': '#60a5fa',
        'cegueira': '#1e40af',
        'auditiva': '#8b5cf6',
        'deficiencia_auditiva': '#8b5cf6',
        'motora': '#06b6d4',
        'deficiencia_fisica': '#06b6d4',
        'intelectual': '#ec4899',
        'dislexia': '#f59e0b',
        'discalculia': '#f97316',
        'tdah': '#ef4444',
        'tea': '#10b981',
        'altas_habilidades': '#eab308',
        'deficiencia_multipla': '#6366f1',
        'surdocegueira': '#14b8a6',
        'outra': '#64748b',
        'nao_especificada': '#94a3b8'
    },

    // ============================================
    // UTILITÁRIOS
    // ============================================
    getToken() {
        return localStorage.getItem('auth_token');
    },

    safeGet(id) {
        return document.getElementById(id);
    },

    escapeHtml(text) {
        if (!text) return '';
        const div = document.createElement('div');
        div.textContent = text;
        return div.innerHTML;
    },

    mostrarToast(mensagem, tipo = 'info') {
        const icons = {
            success: 'fa-check-circle',
            error: 'fa-exclamation-circle',
            warning: 'fa-exclamation-triangle',
            info: 'fa-info-circle'
        };

        const toast = document.createElement('div');
        toast.className = `aee-toast ${tipo}`;
        toast.innerHTML = `
            <i class="fas ${icons[tipo]}"></i>
            <span>${mensagem}</span>
        `;

        document.body.appendChild(toast);

        setTimeout(() => {
            toast.style.animation = 'aeeSlideIn 0.3s ease reverse';
            setTimeout(() => toast.remove(), 300);
        }, 3500);
    },

    getLabelCondicao(condicao) {
        if (!condicao) return this.CONDICOES_LABELS['nao_especificada'];
        return this.CONDICOES_LABELS[condicao] || 'Condição Especial';
    },

    getIconeCondicao(condicao) {
        if (!condicao) return this.CONDICOES_ICONES['nao_especificada'];
        return this.CONDICOES_ICONES[condicao] || 'fa-heart';
    },

    getCorCondicao(condicao) {
        if (!condicao) return this.CONDICOES_CORES['nao_especificada'];
        return this.CONDICOES_CORES[condicao] || '#64748b';
    },

    formatarData(data) {
        if (!data) return '-';
        try {
            return new Date(data).toLocaleDateString('pt-BR');
        } catch (e) {
            return '-';
        }
    },

    formatarDataHora(data) {
        if (!data) return '-';
        try {
            return new Date(data).toLocaleString('pt-BR');
        } catch (e) {
            return '-';
        }
    },

    gerarAvatarSVG(nome) {
        const inicial = (nome || '?').charAt(0).toUpperCase();
        const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="80" height="80" viewBox="0 0 80 80"><circle cx="40" cy="40" r="40" fill="#6366f1"/><text x="40" y="40" font-family="Arial" font-size="36" font-weight="bold" fill="white" text-anchor="middle" dominant-baseline="central">${inicial}</text></svg>`;
        return 'data:image/svg+xml;base64,' + btoa(unescape(encodeURIComponent(svg)));
    },

    // 🔥 Gera opções de <select> a partir de um array
    gerarOpcoesSelect(arr, valorAtual, labelVazio = 'Todas') {
        let html = `<option value="todos">${labelVazio}</option>`;
        (arr || []).forEach(item => {
            const valor = typeof item === 'string' ? item : (item.valor || item.nome || item);
            const label = typeof item === 'string' ? item : (item.label || item.nome || item);
            const selected = valorAtual === valor ? 'selected' : '';
            html += `<option value="${this.escapeHtml(valor)}" ${selected}>${this.escapeHtml(label)}</option>`;
        });
        return html;
    },

    // ============================================
    // INIT
    // ============================================
    async init() {
        console.log('🚀 Inicializando AEE Module v2.0...');

        this.renderizarEstrutura();

        setTimeout(() => {
            this.aplicarEventos();
        }, 100);

        await this.carregarDashboard();

        console.log('✅ AEE Module v2.0 inicializado');
    },

    // ============================================
    // ESTRUTURA PRINCIPAL (TABS)
    // ============================================
    renderizarEstrutura() {
        const content = this.safeGet('content');
        if (!content) return;

        content.innerHTML = `
            <div class="aee-container">
                <div class="aee-header">
                    <div class="aee-header-icon">
                        <i class="fas fa-universal-access"></i>
                    </div>
                    <div class="aee-header-info">
                        <h2>AEE - Atendimento Educacional Especializado</h2>
                        <p>Acompanhamento pedagógico de alunos com necessidades educacionais específicas</p>
                    </div>
                </div>

                <ul class="aee-tabs" role="tablist">
                    <li class="aee-tab-item">
                        <button class="aee-tab active" data-tab="dashboard" type="button">
                            <i class="fas fa-chart-line"></i>
                            <span>Dashboard</span>
                        </button>
                    </li>
                    <li class="aee-tab-item">
                        <button class="aee-tab" data-tab="alunos" type="button">
                            <i class="fas fa-users"></i>
                            <span>Alunos AEE</span>
                            <span class="aee-tab-badge" id="aeeBadgeAlunos">0</span>
                        </button>
                    </li>
                    <li class="aee-tab-item">
                        <button class="aee-tab" data-tab="notas" type="button">
                            <i class="fas fa-clipboard-list"></i>
                            <span>Histórico de Notas</span>
                        </button>
                    </li>
                    <li class="aee-tab-item">
                        <button class="aee-tab" data-tab="provas" type="button">
                            <i class="fas fa-file-alt"></i>
                            <span>Provas</span>
                        </button>
                    </li>
                    <li class="aee-tab-item">
                        <button class="aee-tab" data-tab="relatorios" type="button">
                            <i class="fas fa-chart-bar"></i>
                            <span>Relatórios</span>
                        </button>
                    </li>
                </ul>

                <div class="aee-tab-content">
                    <div class="aee-tab-pane active" id="aeePaneDashboard">
                        <div class="text-center py-5">
                            <div class="aee-loading"></div>
                            <p class="mt-3 text-muted">Carregando dashboard...</p>
                        </div>
                    </div>
                    <div class="aee-tab-pane" id="aeePaneAlunos" style="display: none;"></div>
                    <div class="aee-tab-pane" id="aeePaneNotas" style="display: none;"></div>
                    <div class="aee-tab-pane" id="aeePaneProvas" style="display: none;"></div>
                    <div class="aee-tab-pane" id="aeePaneRelatorios" style="display: none;"></div>
                </div>
            </div>
        `;
    },

    aplicarEventos() {
        document.querySelectorAll('.aee-tab').forEach(tab => {
            tab.addEventListener('click', () => {
                const target = tab.dataset.tab;
                this.trocarTab(target);
            });
        });
    },

    trocarTab(nome) {
        document.querySelectorAll('.aee-tab').forEach(t => t.classList.remove('active'));
        const tab = document.querySelector(`.aee-tab[data-tab="${nome}"]`);
        if (tab) tab.classList.add('active');

        document.querySelectorAll('.aee-tab-pane').forEach(p => p.style.display = 'none');
        const pane = this.safeGet(`aeePane${nome.charAt(0).toUpperCase() + nome.slice(1)}`);
        if (pane) pane.style.display = 'block';

        switch (nome) {
            case 'dashboard': this.carregarDashboard(); break;
            case 'alunos': this.carregarAlunos(); break;
            case 'notas': this.carregarNotas(); break;
            case 'provas': this.carregarProvas(); break;
            case 'relatorios': this.renderizarRelatorios(); break;
        }
    },

    // ============================================
    // PAGINAÇÃO GENÉRICA
    // ============================================
    renderizarPaginacao(tipo) {
        const p = this.paginacao[tipo];
        if (!p || p.totalPaginas <= 1) {
            return `<p class="text-muted text-end mt-3"><small>${p.total} registro(s)</small></p>`;
        }

        const { paginaAtual, totalPaginas, total } = p;
        const maxBotoes = 5;
        let inicio = Math.max(1, paginaAtual - Math.floor(maxBotoes / 2));
        let fim = Math.min(totalPaginas, inicio + maxBotoes - 1);

        if (fim - inicio + 1 < maxBotoes) {
            inicio = Math.max(1, fim - maxBotoes + 1);
        }

        let botoes = '';

        if (paginaAtual > 1) {
            botoes += `<button class="aee-page-btn" onclick="AeeModule.irParaPagina('${tipo}', 1)"><i class="fas fa-angle-double-left"></i></button>`;
            botoes += `<button class="aee-page-btn" onclick="AeeModule.irParaPagina('${tipo}', ${paginaAtual - 1})"><i class="fas fa-angle-left"></i></button>`;
        } else {
            botoes += `<button class="aee-page-btn" disabled><i class="fas fa-angle-double-left"></i></button>`;
            botoes += `<button class="aee-page-btn" disabled><i class="fas fa-angle-left"></i></button>`;
        }

        if (inicio > 1) botoes += `<span class="aee-page-ellipsis">…</span>`;

        for (let i = inicio; i <= fim; i++) {
            botoes += `<button class="aee-page-btn ${i === paginaAtual ? 'active' : ''}" onclick="AeeModule.irParaPagina('${tipo}', ${i})">${i}</button>`;
        }

        if (fim < totalPaginas) botoes += `<span class="aee-page-ellipsis">…</span>`;

        if (paginaAtual < totalPaginas) {
            botoes += `<button class="aee-page-btn" onclick="AeeModule.irParaPagina('${tipo}', ${paginaAtual + 1})"><i class="fas fa-angle-right"></i></button>`;
            botoes += `<button class="aee-page-btn" onclick="AeeModule.irParaPagina('${tipo}', ${totalPaginas})"><i class="fas fa-angle-double-right"></i></button>`;
        } else {
            botoes += `<button class="aee-page-btn" disabled><i class="fas fa-angle-right"></i></button>`;
            botoes += `<button class="aee-page-btn" disabled><i class="fas fa-angle-double-right"></i></button>`;
        }

        const de = (paginaAtual - 1) * p.porPagina + 1;
        const ate = Math.min(paginaAtual * p.porPagina, total);

        return `
            <div class="aee-paginacao">
                <small class="text-muted">
                    Mostrando <strong>${de}</strong>–<strong>${ate}</strong> de <strong>${total}</strong>
                </small>
                <div class="aee-paginacao-botoes">${botoes}</div>
            </div>
        `;
    },

    irParaPagina(tipo, pagina) {
        const metodos = {
            alunos: () => this.carregarAlunos(pagina),
            notas: () => this.carregarNotas(pagina),
            provas: () => this.carregarProvas(pagina)
        };
        if (metodos[tipo]) metodos[tipo]();
    },

};
