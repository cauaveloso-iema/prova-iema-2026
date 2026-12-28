// ============================================================================
// MÓDULO BACKUP
// Arquivo: frontend/js/admin/backup-admin.js
// ============================================================================
// Funcionalidades:
//   • Painel de status (backup automático, cópia externa, alertas)
//   • Criar backup manual (com progresso) / baixar / validar / excluir
//   • Restaurar em 2 etapas: escolher coleções + digitar RESTAURAR
//   • Recuperar UM registro apagado a partir de um backup
//   • Lixeira (itens excluídos nos últimos dias) com restauração
// Segurança: todo texto vindo do servidor é escapado antes de ir para o HTML.
// ============================================================================

(function () {
    'use strict';

    const API = '/api/admin/backups';

    const BackupadminModule = {

    backups: [],
    backupStatus: null,
    bkPagina: 1,
    bkPorPagina: 10,

    // ========================================================================
    // UTILITÁRIOS
    // ========================================================================

    _bkEsc(valor) {
        return String(valor === null || valor === undefined ? '' : valor).replace(/[&<>"']/g, (c) => ({
            '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
        }[c]));
    },

    _bkToast(mensagem, tipo) {
        if (typeof this.showToast === 'function') this.showToast(mensagem, tipo || 'info');
        else console.log(`[${tipo || 'info'}] ${mensagem}`);
    },

    // Usa o modal do próprio backup: como é criado por último, fica acima dos que já estão abertos.
    _bkConfirmar(titulo, html) {
        return new Promise((resolve) => {
            const responder = (valor, fechar) => { fechar(); resolve(valor); };
            const { overlay, fechar } = this._bkModal({
                titulo,
                html,
                botoes: [
                    { texto: 'Cancelar', classe: 'sec', onClick: ({ fechar }) => responder(false, fechar) },
                    { texto: 'Confirmar', classe: 'perigo', onClick: ({ fechar }) => responder(true, fechar) }
                ]
            });
            const x = overlay.querySelector('[data-bk="fechar"]');
            if (x) x.addEventListener('click', () => responder(false, fechar));
        });
    },

    _bkFmtData(iso) {
        if (!iso) return '-';
        const d = new Date(iso);
        if (isNaN(d)) return '-';
        return d.toLocaleDateString('pt-BR') + ' ' + d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
    },

    _bkFmtTamanho(bytes) {
        const b = Number(bytes) || 0;
        if (b >= 1024 * 1024 * 1024) return (b / 1024 / 1024 / 1024).toFixed(2) + ' GB';
        if (b >= 1024 * 1024) return (b / 1024 / 1024).toFixed(2) + ' MB';
        if (b >= 1024) return (b / 1024).toFixed(1) + ' KB';
        return b + ' B';
    },

    _bkRelativo(iso) {
        if (!iso) return '';
        const min = Math.floor((Date.now() - new Date(iso).getTime()) / 60000);
        if (min < 1) return 'agora há pouco';
        if (min < 60) return `há ${min} min`;
        const h = Math.floor(min / 60);
        if (h < 48) return `há ${h} h`;
        return `há ${Math.floor(h / 24)} dias`;
    },

    async _bkFetch(url, opcoes) {
        const token = localStorage.getItem('auth_token');
        if (!token) throw new Error('Sessão expirada. Faça login novamente.');

        const resposta = await fetch(API + url, Object.assign({}, opcoes, {
            headers: Object.assign({
                'Authorization': `Bearer ${token}`,
                'Content-Type': 'application/json'
            }, (opcoes && opcoes.headers) || {})
        }));

        let data = null;
        try { data = await resposta.json(); } catch (_) { /* resposta sem JSON */ }

        if (!resposta.ok || !data || data.success === false) {
            const erro = new Error((data && data.error) || `Servidor indisponível (HTTP ${resposta.status})`);
            erro.status = resposta.status;
            throw erro;
        }
        return data;
    },

    // ---------- acompanhar tarefas longas (backup/restauração) ----------
    async _bkAguardarJob(jobId, aoAtualizar) {
        const inicio = Date.now();
        let falhasSeguidas = 0;

        while (Date.now() - inicio < 45 * 60 * 1000) {
            await new Promise((r) => setTimeout(r, 1500));
            let job;
            try {
                job = (await this._bkFetch(`/job/${encodeURIComponent(jobId)}`)).job;
                falhasSeguidas = 0;
            } catch (e) {
                if (e.status === 401 || e.status === 403) throw e;
                if (e.status === 404) throw new Error('A tarefa não foi encontrada (o servidor pode ter reiniciado). Confira a lista de backups.');
                if (++falhasSeguidas >= 10) throw new Error('Sem conexão com o servidor. Verifique a lista de backups em instantes.');
                continue;
            }
            if (aoAtualizar) aoAtualizar(job);
            if (job.estado === 'concluido') return job;
            if (job.estado === 'erro') throw new Error(job.erro || 'A operação falhou');
        }
        throw new Error('Tempo limite excedido aguardando a operação.');
    },

    // ---------- janelas (modais) ----------
    _bkInjetarEstilos() {
        if (document.getElementById('bk-estilos')) return;
        const st = document.createElement('style');
        st.id = 'bk-estilos';
        st.textContent = `
            .backups-container { padding: 24px; max-width: 1400px; margin: 0 auto; }
            .backups-header { background: linear-gradient(135deg, #10b981 0%, #059669 100%); border-radius: 20px; padding: 30px; margin-bottom: 24px; display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 20px; box-shadow: 0 10px 30px rgba(16,185,129,.3); position: relative; overflow: hidden; }
            .backups-header::before { content: ''; position: absolute; top: -50px; right: -50px; width: 200px; height: 200px; background: rgba(255,255,255,.1); border-radius: 50%; }
            .backups-header::after { content: ''; position: absolute; bottom: -80px; left: -80px; width: 300px; height: 300px; background: rgba(255,255,255,.05); border-radius: 50%; }

            .bk-filtros { display: flex; flex-wrap: wrap; gap: 10px; align-items: flex-end; padding: 14px 16px; }
            .bk-filtros label { display: flex; flex-direction: column; gap: 4px; font-size: 12px; font-weight: 600; color: #6b7280; flex: 1; min-width: 140px; }
            .bk-filtros label.busca { flex: 2; min-width: 220px; }
            .bk-filtros .bk-input { font-size: 14px; padding: 8px 10px; background: #fff; color: #1f2937; }
            .bk-paginacao { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: 10px; padding: 14px 16px; font-size: 13px; color: #6b7280; }
            .bk-paginacao div { display: flex; gap: 8px; align-items: center; }
            .bk-paginacao select { padding: 6px 8px; border: 1px solid #e5e7eb; border-radius: 8px; }
            .bk-alertas { display: flex; flex-direction: column; gap: 8px; margin-bottom: 20px; }
            .bk-alerta { display: flex; gap: 10px; align-items: flex-start; padding: 12px 16px; border-radius: 12px; font-size: 14px; line-height: 1.4; border: 1px solid; }
            .bk-alerta i { margin-top: 2px; }
            .bk-alerta.erro { background: #fef2f2; border-color: #fecaca; color: #991b1b; }
            .bk-alerta.aviso { background: #fffbeb; border-color: #fde68a; color: #92400e; }
            .bk-alerta.info { background: #eff6ff; border-color: #bfdbfe; color: #1e40af; }
            .bk-resumo { background: #f0fdf4; border: 1px solid #bbf7d0; color: #166534; padding: 12px 16px; border-radius: 12px; font-size: 14px; margin-bottom: 20px; display: flex; flex-wrap: wrap; gap: 6px 22px; }
            .bk-resumo.off { background: #fef2f2; border-color: #fecaca; color: #991b1b; }

            .bk-badge { display: inline-flex; align-items: center; gap: 4px; padding: 2px 9px; border-radius: 999px; font-size: 12px; font-weight: 600; white-space: nowrap; margin: 1px 2px 1px 0; }
            .bk-badge.manual { background: #dbeafe; color: #1e40af; }
            .bk-badge.automatico { background: #d1fae5; color: #065f46; }
            .bk-badge.pre { background: #fef3c7; color: #92400e; }
            .bk-badge.ok { background: #f0fdf4; color: #166534; }
            .bk-badge.neutro { background: #f3f4f6; color: #4b5563; }
            .bk-badge.alerta { background: #fee2e2; color: #991b1b; }
            .bk-nome { font-weight: 600; word-break: break-all; font-size: 13px; }
            .bk-btn-desab { opacity: .4; cursor: not-allowed !important; }

            .bk-overlay { position: fixed; inset: 0; background: rgba(17,24,39,.55); z-index: 99999; display: flex; align-items: center; justify-content: center; padding: 16px; }
            .bk-modal { background: #fff; border-radius: 16px; width: 100%; max-width: 640px; max-height: 90vh; display: flex; flex-direction: column; box-shadow: 0 25px 60px rgba(0,0,0,.35); color: #1f2937; }
            .bk-modal.largo { max-width: 960px; }
            .bk-modal-sm { max-width: 460px; padding: 28px; text-align: center; }
            .bk-modal-topo { display: flex; justify-content: space-between; align-items: center; padding: 18px 22px; border-bottom: 1px solid #e5e7eb; }
            .bk-modal-topo h3 { margin: 0; font-size: 18px; }
            .bk-fechar { background: none; border: none; font-size: 22px; cursor: pointer; color: #6b7280; line-height: 1; }
            .bk-modal-corpo { padding: 20px 22px; overflow-y: auto; font-size: 14px; line-height: 1.5; }
            .bk-modal-rodape { display: flex; justify-content: flex-end; gap: 10px; padding: 14px 22px; border-top: 1px solid #e5e7eb; flex-wrap: wrap; }
            .bk-btn { border: none; border-radius: 10px; padding: 10px 18px; font-weight: 600; cursor: pointer; font-size: 14px; }
            .bk-btn.primario { background: #10b981; color: #fff; }
            .bk-btn.perigo { background: #dc2626; color: #fff; }
            .bk-btn.sec { background: #f3f4f6; color: #374151; }
            .bk-btn:disabled { opacity: .45; cursor: not-allowed; }
            .bk-bar { height: 12px; background: #e5e7eb; border-radius: 999px; overflow: hidden; margin: 16px 0 10px; }
            .bk-bar-fill { height: 100%; width: 0; background: linear-gradient(90deg, #10b981, #059669); transition: width .6s ease; }
            .bk-prog-titulo { font-size: 17px; font-weight: 700; }
            .bk-prog-msg { color: #4b5563; font-size: 13px; min-height: 18px; }
            .bk-prog-aviso { color: #9ca3af; font-size: 12px; margin-top: 10px; }
            .bk-caixa-aviso { background: #fef2f2; border: 1px solid #fecaca; color: #7f1d1d; border-radius: 10px; padding: 12px 14px; margin: 12px 0; font-size: 13px; }
            .bk-caixa-info { background: #f0fdf4; border: 1px solid #bbf7d0; color: #166534; border-radius: 10px; padding: 12px 14px; margin: 12px 0; font-size: 13px; }
            .bk-lista-colecoes { border: 1px solid #e5e7eb; border-radius: 10px; max-height: 240px; overflow-y: auto; margin: 10px 0; }
            .bk-lista-colecoes label { display: flex; justify-content: space-between; gap: 10px; padding: 8px 12px; border-bottom: 1px solid #f3f4f6; cursor: pointer; }
            .bk-lista-colecoes label:last-child { border-bottom: none; }
            .bk-input { width: 100%; padding: 10px 12px; border: 2px solid #e5e7eb; border-radius: 10px; font-size: 15px; box-sizing: border-box; }
            .bk-input:focus { outline: none; border-color: #10b981; }
            .bk-linha { display: flex; gap: 10px; margin-bottom: 14px; flex-wrap: wrap; }
            .bk-linha > * { flex: 1; min-width: 160px; }
            .bk-tabela { width: 100%; border-collapse: collapse; font-size: 13px; }
            .bk-tabela th { text-align: left; padding: 8px 10px; background: #f9fafb; border-bottom: 1px solid #e5e7eb; }
            .bk-tabela td { padding: 8px 10px; border-bottom: 1px solid #f3f4f6; vertical-align: top; }
            .bk-resumo-campos div { font-size: 12px; color: #4b5563; }
            .bk-resumo-campos b { color: #111827; }
            .bk-vazio { text-align: center; padding: 30px; color: #9ca3af; }
            .bk-lix-barra { position: sticky; top: -20px; z-index: 2; background: #fff; display: flex; flex-wrap: wrap; align-items: center; gap: 10px; padding: 10px; border-bottom: 1px solid #e5e7eb; }
            .bk-lix-barra label { display: flex; align-items: center; gap: 8px; font-weight: 600; cursor: pointer; margin-right: auto; }
            .bk-lix-check { width: 18px; height: 18px; cursor: pointer; accent-color: #10b981; }
            tr.bk-lix-marcada > td { background: #ecfdf5; }
        `;
        document.head.appendChild(st);
    },

    _bkModal({ titulo, html, largo, botoes, bloquearFechar }) {
        this._bkInjetarEstilos();
        const overlay = document.createElement('div');
        overlay.className = 'bk-overlay';
        overlay.innerHTML = `
            <div class="bk-modal ${largo ? 'largo' : ''}" role="dialog" aria-modal="true">
                <div class="bk-modal-topo">
                    <h3>${this._bkEsc(titulo)}</h3>
                    ${bloquearFechar ? '' : '<button class="bk-fechar" data-bk="fechar" aria-label="Fechar">&times;</button>'}
                </div>
                <div class="bk-modal-corpo">${html}</div>
                <div class="bk-modal-rodape"></div>
            </div>`;
        document.body.appendChild(overlay);

        const fechar = () => { if (overlay.parentNode) overlay.parentNode.removeChild(overlay); };
        const rodape = overlay.querySelector('.bk-modal-rodape');
        const refs = {};

        (botoes || []).forEach((b) => {
            const el = document.createElement('button');
            el.className = `bk-btn ${b.classe || 'sec'}`;
            el.textContent = b.texto;
            if (b.desabilitado) el.disabled = true;
            el.addEventListener('click', () => b.onClick && b.onClick({ fechar, overlay, botao: el }));
            rodape.appendChild(el);
            if (b.id) refs[b.id] = el;
        });

        const btnFechar = overlay.querySelector('[data-bk="fechar"]');
        if (btnFechar) btnFechar.addEventListener('click', fechar);
        return { overlay, fechar, refs };
    },

    _bkProgresso(titulo, job) {
        this._bkInjetarEstilos();
        let el = document.getElementById('bkProgressoOverlay');
        if (!el) {
            el = document.createElement('div');
            el.id = 'bkProgressoOverlay';
            el.className = 'bk-overlay';
            el.innerHTML = `
                <div class="bk-modal bk-modal-sm">
                    <div class="bk-prog-titulo"></div>
                    <div class="bk-bar"><div class="bk-bar-fill"></div></div>
                    <div class="bk-prog-msg"></div>
                    <div class="bk-prog-aviso">Não feche esta página até terminar.</div>
                </div>`;
            document.body.appendChild(el);
        }
        el.querySelector('.bk-prog-titulo').textContent = titulo;
        const pct = job && Number.isFinite(job.progresso) ? job.progresso : 3;
        el.querySelector('.bk-bar-fill').style.width = Math.max(3, Math.min(100, pct)) + '%';
        el.querySelector('.bk-prog-msg').textContent = job
            ? [job.fase, job.mensagem].filter(Boolean).join(' — ')
            : 'Aguarde...';
    },

    _bkFecharProgresso() {
        const el = document.getElementById('bkProgressoOverlay');
        if (el && el.parentNode) el.parentNode.removeChild(el);
    },

    // ========================================================================
    // TELA PRINCIPAL
    // ========================================================================

    async loadBackups() {
        this._bkInjetarEstilos();
        const contentArea = document.getElementById('contentArea');

        contentArea.innerHTML = `
            <div class="backups-container">
                <div class="backups-header">
                    <div class="header-left">
                        <div class="header-icon"><i class="fas fa-database"></i></div>
                        <div class="header-text">
                            <h1>Backups do Sistema</h1>
                            <p>Proteja os dados, recupere registros e restaure quando necessário</p>
                        </div>
                    </div>
                    <div class="header-actions">
                        <button class="btn-header btn-refresh" onclick="admin.carregarBackups()" title="Atualizar">
                            <i class="fas fa-sync-alt"></i>
                        </button>
                        <button class="btn-header" onclick="admin.abrirLixeira()" title="Exclusões recentes: quem apagou e restaurar">
                            <i class="fas fa-trash-restore"></i>
                            <span>Lixeira</span>
                        </button>
                        <button class="btn-header btn-primary" onclick="admin.criarBackup()">
                            <i class="fas fa-plus-circle"></i>
                            <span>Novo Backup</span>
                        </button>
                    </div>
                </div>

                <div id="bkAlertas" class="bk-alertas"></div>
                <div id="bkResumo"></div>

                <div class="stats-cards" id="statsBackups">
                    <div class="stat-card">
                        <div class="stat-icon" style="background: linear-gradient(135deg, #667eea, #764ba2);"><i class="fas fa-database"></i></div>
                        <div class="stat-content"><span class="stat-value" id="statTotalBackups">0</span><span class="stat-label">Total de Backups</span></div>
                    </div>
                    <div class="stat-card">
                        <div class="stat-icon" style="background: linear-gradient(135deg, #10b981, #059669);"><i class="fas fa-hdd"></i></div>
                        <div class="stat-content"><span class="stat-value" id="statEspacoTotal">0 MB</span><span class="stat-label">Espaço Ocupado</span></div>
                    </div>
                    <div class="stat-card">
                        <div class="stat-icon" style="background: linear-gradient(135deg, #f59e0b, #d97706);"><i class="fas fa-calendar-alt"></i></div>
                        <div class="stat-content"><span class="stat-value" id="statUltimoBackup">-</span><span class="stat-label" id="statUltimoBackupLabel">Último Backup</span></div>
                    </div>
                    <div class="stat-card">
                        <div class="stat-icon" style="background: linear-gradient(135deg, #ef4444, #dc2626);"><i class="fas fa-clock"></i></div>
                        <div class="stat-content"><span class="stat-value" id="statAutomatico">-</span><span class="stat-label">Backup Automático</span></div>
                    </div>
                </div>

                <div class="table-professional">
                    <div class="table-header">
                        <div class="table-title"><i class="fas fa-list"></i><h3>Backups Disponíveis</h3></div>
                        <div class="table-info"><span class="items-counter" id="itemsCounterBackup">0 backups</span></div>
                    </div>
                    <div class="bk-filtros" id="bkFiltros">
                        <label class="busca">Buscar<input type="search" class="bk-input" id="bkBusca" placeholder="Nome do arquivo ou data (ex.: 20/12/2026)"></label>
                        <label>Tipo<select class="bk-input" id="bkTipo">
                            <option value="">Todos</option>
                            <option value="manual">Manual</option>
                            <option value="automatico">Automático</option>
                            <option value="pre-restauracao">Antes de restaurar</option>
                            <option value="pre-exclusao">Antes de excluir</option>
                        </select></label>
                        <label>Armazenamento<select class="bk-input" id="bkLocal">
                            <option value="">Todos</option>
                            <option value="nuvem">Salvo na nuvem</option>
                            <option value="sem-nuvem">Sem cópia na nuvem</option>
                        </select></label>
                        <label>De<input type="date" class="bk-input" id="bkDe"></label>
                        <label>Até<input type="date" class="bk-input" id="bkAte"></label>
                        <button type="button" class="bk-btn sec" id="bkLimpar">Limpar filtros</button>
                    </div>
                    <div class="table-responsive">
                        <table class="data-table" id="tabelaBackups">
                            <thead>
                                <tr>
                                    <th>Arquivo</th>
                                    <th>Data</th>
                                    <th>Tamanho</th>
                                    <th>Conteúdo</th>
                                    <th>Segurança</th>
                                    <th class="actions-header">Ações</th>
                                </tr>
                            </thead>
                            <tbody id="tabelaBackupsBody">
                                <tr><td colspan="6" class="loading-row">
                                    <div class="loading-spinner-small"><i class="fas fa-spinner fa-spin"></i><span>Carregando backups...</span></div>
                                </td></tr>
                            </tbody>
                        </table>
                    </div>
                    <div class="bk-paginacao">
                        <div>Por página
                            <select id="bkPorPagina"><option>10</option><option>25</option><option>50</option></select>
                        </div>
                        <div>
                            <button type="button" class="bk-btn sec" id="bkAnterior">Anterior</button>
                            <span id="bkPaginaInfo"></span>
                            <button type="button" class="bk-btn sec" id="bkProxima">Próxima</button>
                        </div>
                    </div>
                </div>

                <div class="info-cards">
                    <div class="info-card info-security">
                        <div class="info-icon"><i class="fas fa-shield-alt"></i></div>
                        <div class="info-content">
                            <h4>🔒 Como funciona</h4>
                            <p>Cada backup contém <strong>todas as coleções do banco</strong> (inclusive as criadas no futuro), com índices e tipos de dados preservados. Antes de qualquer restauração o sistema cria automaticamente um backup de segurança do estado atual, e valida o arquivo para não apagar nada se ele estiver corrompido.</p>
                        </div>
                    </div>
                    <div class="info-card info-tip">
                        <div class="info-icon"><i class="fas fa-lightbulb"></i></div>
                        <div class="info-content">
                            <h4>💡 Boas práticas</h4>
                            <ul style="margin: 5px 0 0 20px; color: #4b5563;">
                                <li>Alguém apagou algo sem querer? Abra a <strong>Lixeira</strong>: ela mostra <strong>quem apagou</strong> e restaura tudo, até uma coleção inteira. Para dados de dias atrás, use a <strong>lupa</strong> do backup.</li>
                                <li>Guarde cópias fora do servidor (baixe periodicamente ou configure a cópia externa).</li>
                                <li>Faça um backup manual antes de grandes alterações.</li>
                            </ul>
                        </div>
                    </div>
                </div>
            </div>`;

        // delegação de eventos da tabela (sem onclick inline com dados do servidor)
        const tbody = document.getElementById('tabelaBackupsBody');
        tbody.addEventListener('click', (ev) => {
            const btn = ev.target.closest('button[data-acao]');
            if (!btn || btn.disabled || btn.classList.contains('bk-btn-desab')) return;
            const nome = btn.getAttribute('data-nome');
            switch (btn.getAttribute('data-acao')) {
                case 'baixar': this.baixarBackup(nome); break;
                case 'restaurar': this.restaurarBackup(nome); break;
                case 'excluir': this.excluirBackup(nome); break;
                case 'validar': this.validarBackup(nome); break;
                case 'registro': this.abrirRecuperarRegistro(nome); break;
                case 'nuvem': this.enviarBackupNuvem(nome); break;
                default: break;
            }
        });

        // filtros e paginação
        const el = (id) => document.getElementById(id);
        const refiltrar = () => { this.bkPagina = 1; this.renderizarTabelaBackups(); };
        this.bkPagina = 1;
        el('bkPorPagina').value = String(this.bkPorPagina);
        el('bkBusca').addEventListener('input', refiltrar);
        ['bkTipo', 'bkLocal', 'bkDe', 'bkAte'].forEach((id) => el(id).addEventListener('change', refiltrar));
        el('bkPorPagina').addEventListener('change', (e) => { this.bkPorPagina = Number(e.target.value); refiltrar(); });
        el('bkLimpar').addEventListener('click', () => {
            ['bkBusca', 'bkTipo', 'bkLocal', 'bkDe', 'bkAte'].forEach((id) => { el(id).value = ''; });
            refiltrar();
        });
        el('bkAnterior').addEventListener('click', () => { this.bkPagina -= 1; this.renderizarTabelaBackups(); });
        el('bkProxima').addEventListener('click', () => { this.bkPagina += 1; this.renderizarTabelaBackups(); });

        await this.carregarBackups();
    },

    _bkFiltrar() {
        const valor = (id) => { const el = document.getElementById(id); return el ? el.value : ''; };
        const busca = valor('bkBusca').trim().toLowerCase();
        const tipo = valor('bkTipo');
        const onde = valor('bkLocal');
        // datas no fuso do navegador
        const de = valor('bkDe') ? new Date(`${valor('bkDe')}T00:00:00`) : null;
        const ate = valor('bkAte') ? new Date(`${valor('bkAte')}T23:59:59.999`) : null;

        return (this.backups || []).filter((b) => {
            const data = new Date(b.data);
            if (tipo && b.tipo !== tipo) return false;
            if (onde === 'nuvem' && !b.offsite) return false;
            if (onde === 'sem-nuvem' && b.offsite) return false;
            if (de && data < de) return false;
            if (ate && data > ate) return false;
            return !busca || `${b.nome} ${data.toLocaleString('pt-BR')}`.toLowerCase().includes(busca);
        });
    },

    _bkAtualizarPaginacao(total, paginas) {
        const el = (id) => document.getElementById(id);
        const todos = (this.backups || []).length;
        el('itemsCounterBackup').textContent = total === todos ? `${todos} backups` : `${total} de ${todos} backups`;
        el('bkPaginaInfo').textContent = `Página ${this.bkPagina} de ${paginas}`;
        el('bkAnterior').disabled = this.bkPagina <= 1;
        el('bkProxima').disabled = this.bkPagina >= paginas;
    },

    async carregarBackups() {
        try {
            const [lista, status] = await Promise.all([
                this._bkFetch(''),
                this._bkFetch('/status').catch(() => null)
            ]);
            this.backups = lista.backups || [];
            this.backupStatus = status ? status.status : null;
            this.renderizarStatusBackups();
            this.renderizarTabelaBackups();
            this.atualizarEstatisticasBackups();
        } catch (error) {
            console.error('❌ Erro ao carregar backups:', error);
            this.mostrarErroBackup(error.message);
        }
    },

    renderizarStatusBackups() {
        const boxAlertas = document.getElementById('bkAlertas');
        const boxResumo = document.getElementById('bkResumo');
        const s = this.backupStatus;
        if (!boxAlertas || !boxResumo) return;

        if (!s) { boxAlertas.innerHTML = ''; boxResumo.innerHTML = ''; return; }

        const icones = { erro: 'fa-times-circle', aviso: 'fa-exclamation-triangle', info: 'fa-info-circle' };
        boxAlertas.innerHTML = (s.alertas || []).map((a) => `
            <div class="bk-alerta ${this._bkEsc(a.nivel)}">
                <i class="fas ${icones[a.nivel] || 'fa-info-circle'}"></i>
                <span>${this._bkEsc(a.texto)}</span>
            </div>`).join('');

        const itens = [];
        itens.push(s.automatico
            ? `<span><i class="fas fa-check-circle"></i> Automático: diariamente às <strong>${this._bkEsc(s.horario)}</strong></span>`
            : '<span><i class="fas fa-times-circle"></i> Automático: <strong>desligado</strong></span>');
        if (s.automatico && s.proximoAutomatico) itens.push(`<span>Próximo: <strong>${this._bkEsc(this._bkFmtData(s.proximoAutomatico))}</strong></span>`);
        itens.push(`<span>Retenção: <strong>7 diários, 5 semanais e 4 mensais</strong></span>`);
        itens.push(`<span>Cópia externa: <strong>${s.copiaExterna ? 'ativa' : 'não configurada'}</strong></span>`);
        itens.push(`<span>Criptografia: <strong>${s.criptografia ? 'ativa' : 'desligada'}</strong></span>`);
        itens.push(`<span>Lixeira: <strong>${this._bkEsc(s.lixeiraDias)} dias</strong></span>`);
        boxResumo.innerHTML = `<div class="bk-resumo ${s.automatico ? '' : 'off'}">${itens.join('')}</div>`;
    },

    _bkRotuloTipo(tipo) {
        const mapa = {
            manual: ['manual', 'Manual'],
            automatico: ['automatico', 'Automático'],
            'pre-restauracao': ['pre', 'Antes de restaurar'],
            'pre-exclusao': ['pre', 'Antes de excluir']
        };
        const [classe, texto] = mapa[tipo] || ['neutro', tipo || '—'];
        return `<span class="bk-badge ${classe}">${this._bkEsc(texto)}</span>`;
    },

    renderizarTabelaBackups() {
        const tbody = document.getElementById('tabelaBackupsBody');
        if (!tbody) return;

        if (!this.backups || this.backups.length === 0) {
            tbody.innerHTML = `
                <tr><td colspan="6" style="text-align: center; padding: 60px;">
                    <i class="fas fa-database" style="font-size: 48px; color: #d1d5db; margin-bottom: 15px;"></i>
                    <h3 style="color: #6b7280; margin-bottom: 5px;">Nenhum backup encontrado</h3>
                    <p style="color: #9ca3af;">Crie seu primeiro backup clicando em "Novo Backup"</p>
                </td></tr>`;
            this.bkPagina = 1;
            this._bkAtualizarPaginacao(0, 1);
            return;
        }

        const filtrados = this._bkFiltrar();
        const paginas = Math.max(1, Math.ceil(filtrados.length / this.bkPorPagina));
        this.bkPagina = Math.min(Math.max(1, this.bkPagina), paginas);
        this._bkAtualizarPaginacao(filtrados.length, paginas);

        if (!filtrados.length) {
            tbody.innerHTML = '<tr><td colspan="6" class="bk-vazio">Nenhum backup corresponde aos filtros.</td></tr>';
            return;
        }
        const inicio = (this.bkPagina - 1) * this.bkPorPagina;

        const copiaExterna = !!(this.backupStatus && this.backupStatus.copiaExterna);

        tbody.innerHTML = filtrados.slice(inicio, inicio + this.bkPorPagina).map((b) => {
            const nome = this._bkEsc(b.nome);
            const legado = b.formato === 'legado';

            const conteudo = legado
                ? '<span class="bk-badge alerta"><i class="fas fa-exclamation-triangle"></i> Formato antigo (5 coleções)</span>'
                : (b.totalColecoes !== null && b.totalColecoes !== undefined
                    ? `${this._bkEsc(b.totalColecoes)} coleções<br><small style="color:#6b7280">${this._bkEsc(b.totalDocumentos)} registros</small>`
                    : '<span style="color:#9ca3af">—</span>');

            const seguranca = [
                b.criptografado ? '<span class="bk-badge ok" title="Arquivo criptografado"><i class="fas fa-lock"></i> Criptografado</span>' : '',
                b.comChecksum ? '<span class="bk-badge ok" title="Possui checksum SHA-256"><i class="fas fa-check-circle"></i> Verificável</span>' : '<span class="bk-badge neutro">Sem checksum</span>',
                b.offsite ? '<span class="bk-badge ok" title="Cópia enviada para armazenamento externo"><i class="fas fa-cloud"></i> Nuvem</span>' : '',
                b.offsiteErro ? '<span class="bk-badge alerta" title="Falha no envio da cópia externa"><i class="fas fa-cloud"></i> Falhou</span>' : ''
            ].join('');

            const btnRestaurar = legado
                ? `<button class="btn-icon warning bk-btn-desab" title="Backups no formato antigo não podem ser restaurados" disabled><i class="fas fa-undo-alt"></i></button>`
                : `<button class="btn-icon warning" data-acao="restaurar" data-nome="${nome}" title="Restaurar"><i class="fas fa-undo-alt"></i></button>`;
            const btnRegistro = legado
                ? ''
                : `<button class="btn-icon" data-acao="registro" data-nome="${nome}" title="Recuperar um registro específico"><i class="fas fa-search"></i></button>`;
            const btnValidar = legado
                ? ''
                : `<button class="btn-icon" data-acao="validar" data-nome="${nome}" title="Verificar integridade"><i class="fas fa-check-double"></i></button>`;
            const btnNuvem = (copiaExterna && !b.offsite)
                ? `<button class="btn-icon" data-acao="nuvem" data-nome="${nome}" title="Enviar cópia para a nuvem"><i class="fas fa-cloud-upload-alt"></i></button>`
                : '';

            return `
                <tr>
                    <td><div class="bk-nome">${nome}</div>${this._bkRotuloTipo(b.tipo)}</td>
                    <td>${this._bkEsc(this._bkFmtData(b.data))}<br><small style="color:#6b7280">${this._bkEsc(this._bkRelativo(b.data))}</small></td>
                    <td>${this._bkEsc(this._bkFmtTamanho(b.tamanhoBytes))}</td>
                    <td>${conteudo}</td>
                    <td>${seguranca}</td>
                    <td>
                        <div class="action-buttons">
                            ${btnValidar}
                            ${btnRegistro}
                            <button class="btn-icon" data-acao="baixar" data-nome="${nome}" title="Baixar backup"><i class="fas fa-download"></i></button>
                            ${btnNuvem}
                            ${btnRestaurar}
                            <button class="btn-icon danger" data-acao="excluir" data-nome="${nome}" title="Excluir"><i class="fas fa-trash"></i></button>
                        </div>
                    </td>
                </tr>`;
        }).join('');
    },

    atualizarEstatisticasBackups() {
        const set = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = v; };
        const lista = this.backups || [];

        set('statTotalBackups', String(lista.length));
        set('statEspacoTotal', this._bkFmtTamanho(lista.reduce((s, b) => s + (Number(b.tamanhoBytes) || 0), 0)));

        if (lista.length === 0) {
            set('statUltimoBackup', '-');
            set('statUltimoBackupLabel', 'Último Backup');
        } else {
            const maisRecente = lista.reduce((a, b) => (new Date(b.data) > new Date(a.data) ? b : a));
            set('statUltimoBackup', new Date(maisRecente.data).toLocaleDateString('pt-BR'));
            set('statUltimoBackupLabel', `Último Backup (${this._bkRelativo(maisRecente.data)})`);
        }

        const s = this.backupStatus;
        set('statAutomatico', s ? (s.automatico ? `Ligado • ${s.horario}` : 'DESLIGADO') : '-');
    },

    mostrarErroBackup(mensagem) {
        const tbody = document.getElementById('tabelaBackupsBody');
        if (!tbody) return;
        tbody.innerHTML = `
            <tr><td colspan="6" style="text-align: center; padding: 60px;">
                <i class="fas fa-exclamation-triangle" style="font-size: 48px; color: #ef4444; margin-bottom: 15px;"></i>
                <h3 style="color: #7f1d1d; margin-bottom: 5px;">Erro ao carregar backups</h3>
                <p style="color: #6b7280;">${this._bkEsc(mensagem)}</p>
                <button onclick="admin.carregarBackups()" style="margin-top: 15px; padding: 8px 20px; background: #10b981; color: white; border: none; border-radius: 8px; cursor: pointer;">
                    <i class="fas fa-sync-alt"></i> Tentar novamente
                </button>
            </td></tr>`;
    },

    // ========================================================================
    // CRIAR
    // ========================================================================

    async criarBackup() {
        try {
            this._bkProgresso('Criando backup...', null);
            const { jobId } = await this._bkFetch('/criar', { method: 'POST' });
            const job = await this._bkAguardarJob(jobId, (j) => this._bkProgresso('Criando backup...', j));
            this._bkFecharProgresso();

            const r = job.resultado || {};
            const est = r.estatisticas || {};
            this._bkToast(`✅ Backup criado: ${est.colecoes || '?'} coleções, ${est.documentos || '?'} registros (${r.tamanho || ''})`, 'success');
            await this.carregarBackups();
        } catch (error) {
            this._bkFecharProgresso();
            console.error('❌ Erro ao criar backup:', error);
            this._bkToast('❌ ' + error.message, 'error');
        }
    },

    // ========================================================================
    // VALIDAR
    // ========================================================================

    async validarBackup(arquivo) {
        try {
            this._bkProgresso('Verificando integridade...', null);
            const { jobId } = await this._bkFetch(`/validar/${encodeURIComponent(arquivo)}`, { method: 'POST' });
            const job = await this._bkAguardarJob(jobId, (j) => this._bkProgresso('Verificando integridade...', j));
            const validacao = job.resultado;
            this._bkFecharProgresso();

            if (validacao.ok) {
                const linhas = Object.entries(validacao.colecoes || {})
                    .map(([n, i]) => `<tr><td>${this._bkEsc(n)}</td><td style="text-align:right">${this._bkEsc(i.documentos)}</td></tr>`).join('');
                this._bkModal({
                    titulo: '✅ Backup íntegro',
                    html: `
                        <div class="bk-caixa-info">
                            ${validacao.checksum === true ? 'Checksum SHA-256 conferido. ' : (validacao.checksum === null ? 'Sem checksum registrado (estrutura conferida). ' : '')}
                            ${this._bkEsc(validacao.totalColecoes)} coleções e ${this._bkEsc(validacao.totalDocumentos)} registros lidos sem erros.
                        </div>
                        <table class="bk-tabela"><thead><tr><th>Coleção</th><th style="text-align:right">Registros</th></tr></thead><tbody>${linhas}</tbody></table>`,
                    botoes: [{ texto: 'Fechar', classe: 'primario', onClick: ({ fechar }) => fechar() }]
                });
            } else if (validacao.legado) {
                this._bkToast('⚠️ ' + validacao.aviso, 'warning');
            } else {
                this._bkModal({
                    titulo: '❌ Backup com problema',
                    html: `<div class="bk-caixa-aviso">${this._bkEsc(validacao.erro)}</div><p>Não use este arquivo para restaurar. Gere um novo backup assim que possível.</p>`,
                    botoes: [{ texto: 'Fechar', classe: 'sec', onClick: ({ fechar }) => fechar() }]
                });
            }
        } catch (error) {
            this._bkFecharProgresso();
            this._bkToast('❌ ' + error.message, 'error');
        }
    },

    // ========================================================================
    // RESTAURAR (escolher coleções → digitar RESTAURAR → acompanhar)
    // ========================================================================

    async restaurarBackup(arquivo) {
        let colecoes;
        try {
            this._bkProgresso('Lendo backup...', null);
            colecoes = (await this._bkFetch(`/registros/${encodeURIComponent(arquivo)}`)).colecoes || [];
            this._bkFecharProgresso();
        } catch (error) {
            this._bkFecharProgresso();
            this._bkToast('❌ ' + error.message, 'error');
            return;
        }

        const lista = colecoes.map((c, i) => `
            <label>
                <span><input type="checkbox" data-bk-col="${this._bkEsc(c.nome)}" checked> ${this._bkEsc(c.nome)}</span>
                <small style="color:#6b7280">${this._bkEsc(c.documentos)} registros</small>
            </label>`).join('');

        const modal = this._bkModal({
            titulo: '⚠️ Restaurar backup',
            bloquearFechar: false,
            html: `
                <p>Arquivo: <strong style="word-break:break-all">${this._bkEsc(arquivo)}</strong></p>
                <div class="bk-caixa-aviso">
                    <strong>Atenção:</strong> os dados atuais das coleções marcadas serão <strong>substituídos</strong> pelos do backup.
                    Tudo o que foi criado ou alterado depois da data deste backup nessas coleções será perdido.
                </div>
                <div class="bk-caixa-info">
                    Antes de restaurar, o sistema <strong>cria automaticamente um backup de segurança</strong> do estado atual,
                    e só altera o banco depois de validar e carregar todo o arquivo.
                </div>
                <p style="margin-bottom:4px"><strong>Coleções a restaurar</strong>
                    <a href="#" data-bk="todas" style="margin-left:10px; font-size:12px">marcar todas</a>
                    <a href="#" data-bk="nenhuma" style="margin-left:8px; font-size:12px">desmarcar</a></p>
                <div class="bk-lista-colecoes">${lista}</div>
                <p style="font-size:12px;color:#6b7280">Dica: se você só precisa recuperar um aluno, turma ou prova específicos, use a <strong>lupa</strong> (recuperar registro) em vez de restaurar tudo.</p>
                <p>Para confirmar, digite <strong>RESTAURAR</strong>:</p>
                <input type="text" class="bk-input" id="bkConfirmaTexto" autocomplete="off" placeholder="RESTAURAR">`,
            botoes: [
                { texto: 'Cancelar', classe: 'sec', onClick: ({ fechar }) => fechar() },
                {
                    id: 'ok', texto: 'Restaurar agora', classe: 'perigo', desabilitado: true,
                    onClick: async ({ fechar, overlay }) => {
                        const marcadas = [...overlay.querySelectorAll('input[data-bk-col]:checked')].map((i) => i.getAttribute('data-bk-col'));
                        if (marcadas.length === 0) { this._bkToast('Selecione ao menos uma coleção.', 'warning'); return; }
                        const todas = marcadas.length === colecoes.length;
                        fechar();
                        await this._bkExecutarRestauracao(arquivo, todas ? null : marcadas);
                    }
                }
            ]
        });

        const input = modal.overlay.querySelector('#bkConfirmaTexto');
        const atualizarBotao = () => {
            const algumaMarcada = modal.overlay.querySelectorAll('input[data-bk-col]:checked').length > 0;
            modal.refs.ok.disabled = !(input.value.trim() === 'RESTAURAR' && algumaMarcada);
        };
        input.addEventListener('input', atualizarBotao);
        modal.overlay.addEventListener('change', atualizarBotao);
        modal.overlay.querySelector('[data-bk="todas"]').addEventListener('click', (e) => {
            e.preventDefault(); modal.overlay.querySelectorAll('input[data-bk-col]').forEach((i) => { i.checked = true; }); atualizarBotao();
        });
        modal.overlay.querySelector('[data-bk="nenhuma"]').addEventListener('click', (e) => {
            e.preventDefault(); modal.overlay.querySelectorAll('input[data-bk-col]').forEach((i) => { i.checked = false; }); atualizarBotao();
        });
        input.focus();
    },

    async _bkExecutarRestauracao(arquivo, colecoes) {
        try {
            this._bkProgresso('Validando backup...', null);
            const prep = await this._bkFetch(`/restaurar/${encodeURIComponent(arquivo)}`, {
                method: 'POST',
                body: JSON.stringify(colecoes ? { colecoes } : {})
            });

            this._bkProgresso('Iniciando restauração...', null);
            const { jobId } = await this._bkFetch('/confirmar-restauracao', {
                method: 'POST',
                body: JSON.stringify({ token: prep.confirmToken, confirmacao: 'RESTAURAR' })
            });

            const job = await this._bkAguardarJob(jobId, (j) => this._bkProgresso('Restaurando backup...', j));
            this._bkFecharProgresso();
            this._bkMostrarResultadoRestauracao(job.resultado || {});
        } catch (error) {
            this._bkFecharProgresso();
            console.error('❌ Erro ao restaurar backup:', error);

            if (error.status === 401 || error.status === 403) {
                this._bkModal({
                    titulo: 'Sessão encerrada',
                    html: `<div class="bk-caixa-info">A restauração pode ter sido concluída, e sua sessão foi encerrada porque os dados de login mudaram.
                           Entre novamente e confira a lista de backups.</div>`,
                    botoes: [{ texto: 'Ir para o login', classe: 'primario', onClick: () => { window.location.href = '/login.html'; } }]
                });
                return;
            }
            this._bkModal({
                titulo: '❌ Restauração não concluída',
                html: `<div class="bk-caixa-aviso">${this._bkEsc(error.message)}</div>`,
                botoes: [{ texto: 'Fechar', classe: 'sec', onClick: ({ fechar }) => { fechar(); this.carregarBackups(); } }]
            });
        }
    },

    _bkMostrarResultadoRestauracao(r) {
        const avisos = (r.avisos || []).map((a) => `<li>${this._bkEsc(a)}</li>`).join('');
        this._bkModal({
            titulo: '✅ Restauração concluída',
            bloquearFechar: true,
            html: `
                <div class="bk-caixa-info">
                    ${this._bkEsc((r.colecoes || []).length)} coleções restauradas (${this._bkEsc(r.totalDocumentos)} registros).
                </div>
                <p>Backup de segurança do estado anterior:<br><strong style="word-break:break-all">${this._bkEsc(r.snapshot)}</strong></p>
                ${avisos ? `<div class="bk-caixa-aviso"><strong>Observações:</strong><ul style="margin:6px 0 0 18px">${avisos}</ul></div>` : ''}
                <p style="color:#6b7280;font-size:13px">A página será recarregada para atualizar os dados. Se o seu usuário não existir no backup restaurado, será preciso entrar novamente.</p>`,
            botoes: [{ texto: 'Recarregar página', classe: 'primario', onClick: () => window.location.reload() }]
        });
    },

    // ========================================================================
    // RECUPERAR UM REGISTRO
    // ========================================================================

    async abrirRecuperarRegistro(arquivo) {
        let colecoes;
        try {
            this._bkProgresso('Lendo backup...', null);
            colecoes = (await this._bkFetch(`/registros/${encodeURIComponent(arquivo)}`)).colecoes || [];
            this._bkFecharProgresso();
        } catch (error) {
            this._bkFecharProgresso();
            this._bkToast('❌ ' + error.message, 'error');
            return;
        }

        const opcoes = colecoes.map((c) => `<option value="${this._bkEsc(c.nome)}">${this._bkEsc(c.nome)} (${this._bkEsc(c.documentos)})</option>`).join('');
        const modal = this._bkModal({
            titulo: '🔎 Recuperar registro do backup',
            largo: true,
            html: `
                <p style="margin-top:0">Arquivo: <strong style="word-break:break-all">${this._bkEsc(arquivo)}</strong></p>
                <div class="bk-linha">
                    <select class="bk-input" id="bkRegColecao">${opcoes}</select>
                    <input class="bk-input" id="bkRegBusca" type="text" placeholder="Buscar por nome, e-mail, matrícula, ID..." autocomplete="off">
                    <button class="bk-btn primario" id="bkRegBuscar" style="flex:0 0 auto">Buscar</button>
                </div>
                <div id="bkRegResultado"><div class="bk-vazio">Escolha a coleção e busque o registro que foi apagado ou alterado.</div></div>`,
            botoes: [{ texto: 'Fechar', classe: 'sec', onClick: ({ fechar }) => fechar() }]
        });

        const resultado = modal.overlay.querySelector('#bkRegResultado');
        const buscar = async () => {
            const colecao = modal.overlay.querySelector('#bkRegColecao').value;
            const busca = modal.overlay.querySelector('#bkRegBusca').value;
            resultado.innerHTML = '<div class="bk-vazio"><i class="fas fa-spinner fa-spin"></i> Buscando...</div>';
            try {
                const { registros } = await this._bkFetch(
                    `/registros/${encodeURIComponent(arquivo)}?colecao=${encodeURIComponent(colecao)}&busca=${encodeURIComponent(busca)}&limite=30`
                );
                if (!registros.length) { resultado.innerHTML = '<div class="bk-vazio">Nenhum registro encontrado.</div>'; return; }

                resultado.innerHTML = `
                    <table class="bk-tabela">
                        <thead><tr><th>Registro</th><th>Situação</th><th></th></tr></thead>
                        <tbody>${registros.map((r) => `
                            <tr>
                                <td>
                                    <div class="bk-resumo-campos">
                                        ${Object.entries(r.resumo).map(([k, v]) => `<div><b>${this._bkEsc(k)}:</b> ${this._bkEsc(v)}</div>`).join('')}
                                        <div style="color:#9ca3af">ID: ${this._bkEsc(r.id)}</div>
                                    </div>
                                </td>
                                <td>${r.existeAtualmente
                                    ? '<span class="bk-badge pre">Existe hoje (será substituído)</span>'
                                    : '<span class="bk-badge alerta">Não existe mais</span>'}</td>
                                <td><button class="bk-btn primario" data-bk-restaurar="${this._bkEsc(r.id)}" data-existe="${r.existeAtualmente ? '1' : '0'}">Restaurar</button></td>
                            </tr>`).join('')}
                        </tbody>
                    </table>`;
            } catch (error) {
                resultado.innerHTML = `<div class="bk-caixa-aviso">${this._bkEsc(error.message)}</div>`;
            }
        };

        modal.overlay.querySelector('#bkRegBuscar').addEventListener('click', buscar);
        modal.overlay.querySelector('#bkRegBusca').addEventListener('keydown', (e) => { if (e.key === 'Enter') buscar(); });
        modal.overlay.querySelector('#bkRegColecao').addEventListener('change', buscar);

        resultado.addEventListener('click', async (ev) => {
            const btn = ev.target.closest('button[data-bk-restaurar]');
            if (!btn) return;
            const id = btn.getAttribute('data-bk-restaurar');
            const existe = btn.getAttribute('data-existe') === '1';
            const colecao = modal.overlay.querySelector('#bkRegColecao').value;

            const ok = await this._bkConfirmar(
                '♻️ Restaurar registro',
                `Restaurar o registro <strong>${this._bkEsc(id)}</strong> da coleção <strong>${this._bkEsc(colecao)}</strong>?` +
                (existe ? '<br><br>Ele existe hoje: a versão atual será substituída (e guardada na Lixeira).' : '')
            );
            if (!ok) return;

            try {
                btn.disabled = true;
                await this._bkFetch('/restaurar-registro', {
                    method: 'POST',
                    body: JSON.stringify({ arquivo, colecao, id })
                });
                this._bkToast('✅ Registro restaurado com sucesso!', 'success');
                buscar();
            } catch (error) {
                btn.disabled = false;
                this._bkToast('❌ ' + error.message, 'error');
            }
        });
    },

    // ========================================================================
    // LIXEIRA (cada exclusão = 1 linha: quem apagou, quando, quantos registros)
    // ========================================================================

    _bkRotuloMotivo(m) {
        const mapa = {
            'exclusao': 'Exclusão',
            'exclusao-registro': 'Registro excluído (Banco de Dados)',
            'exclusao-em-massa': 'Exclusão em massa',
            'limpeza-de-colecao': 'Coleção inteira limpa',
            'reset-configuracao': 'Configuração resetada',
            'reset-todas-configuracoes': 'Todas as configurações resetadas',
            'substituido-por-restauracao': 'Versão substituída ao restaurar',
            'substituido-por-restauracao-de-registro': 'Versão substituída ao restaurar registro'
        };
        return mapa[m] || m || 'Exclusão';
    },

    _bkRotuloPerfil(role) {
        const mapa = {
            super_admin: 'Super Admin', admin: 'Administrador', gestao_geral: 'Gestão Geral', gestao_adm: 'Gestão Adm.',
            setor_pedagogico: 'Pedagógico', supervisao: 'Supervisão', secretaria: 'Secretaria', recepcao: 'Recepção',
            enfermaria: 'Enfermaria', cozinha: 'Cozinha', psicologia: 'Psicologia', professor: 'Professor', aluno: 'Aluno'
        };
        return mapa[role] || role || '';
    },

    async abrirLixeira() {
        const modal = this._bkModal({
            titulo: '🗑️ Lixeira — exclusões recentes',
            largo: true,
            html: `
                <div class="bk-caixa-info" style="margin-top:0">
                    Tudo o que é excluído fica aqui por alguns dias, com <strong>quem apagou</strong> e quando.
                    Ao restaurar, os registros voltam com o <strong>mesmo ID e conteúdo</strong> e reaparecem normalmente nas telas, relatórios e dashboards.
                </div>
                <div class="bk-linha">
                    <input class="bk-input" id="bkLixColecao" type="text" placeholder="Coleção (ex.: atrasos, users)" autocomplete="off">
                    <input class="bk-input" id="bkLixQuem" type="text" placeholder="Quem apagou (nome)" autocomplete="off">
                    <button class="bk-btn primario" id="bkLixBuscar" style="flex:0 0 auto">Filtrar</button>
                </div>
                <div class="bk-lix-barra" id="bkLixBarra" style="display:none">
                    <label><input type="checkbox" class="bk-lix-check" id="bkLixTodos"> <span id="bkLixContador">Selecionar tudo</span></label>
                    <button class="bk-btn primario" data-bk-lix="restaurar-selecionados">♻️ Restaurar</button>
                    <button class="bk-btn sec" data-bk-lix="excluir-selecionados">🗑️ Excluir</button>
                    <button class="bk-btn perigo" data-bk-lix="esvaziar" id="bkLixEsvaziar">Esvaziar lixeira</button>
                </div>
                <div id="bkLixLista"><div class="bk-vazio"><i class="fas fa-spinner fa-spin"></i> Carregando...</div></div>
                <div id="bkLixMais" style="text-align:center;margin-top:10px"></div>`,
            botoes: [{ texto: 'Fechar', classe: 'sec', onClick: ({ fechar }) => fechar() }]
        });

        const q = (sel) => modal.overlay.querySelector(sel);
        const lista = q('#bkLixLista');
        const mais = q('#bkLixMais');
        let pagina = 1;
        let lotes = [];
        let total = 0;
        let filtro = '';              // filtro aplicado na última busca
        let ocupado = false;          // evita duas operações em massa ao mesmo tempo
        const marcados = new Set();   // loteIds selecionados

        const linhaLote = (l) => {
            const quem = l.removidoPor || {};
            const nomeQuem = quem.nome || (quem.id ? `Usuário ${quem.id}` : 'Sistema');
            const perfil = this._bkRotuloPerfil(quem.role);
            const amostra = Object.entries(l.amostra || {}).slice(0, 4)
                .map(([k, v]) => `<div><b>${this._bkEsc(k)}:</b> ${this._bkEsc(v)}</div>`).join('');
            const unico = l.quantidade === 1;
            return `
                <tr data-lote="${this._bkEsc(l.loteId)}" class="${marcados.has(l.loteId) ? 'bk-lix-marcada' : ''}">
                    <td style="width:28px"><input type="checkbox" class="bk-lix-check" data-marcar="${this._bkEsc(l.loteId)}" aria-label="Selecionar" ${marcados.has(l.loteId) ? 'checked' : ''}></td>
                    <td style="min-width:200px">
                        <strong>${this._bkEsc(l.colecao)}</strong>
                        <span class="bk-badge ${unico ? 'neutro' : 'alerta'}">${this._bkEsc(l.quantidade)} registro${unico ? '' : 's'}</span>
                        <br><small style="color:#6b7280">${this._bkEsc(this._bkRotuloMotivo(l.motivo))}</small>
                        <div class="bk-resumo-campos" style="margin-top:4px">${amostra}${unico ? '' : '<div style="color:#9ca3af">(exemplo do primeiro registro)</div>'}</div>
                    </td>
                    <td>
                        <strong>${this._bkEsc(nomeQuem)}</strong>
                        ${perfil ? `<br><span class="bk-badge neutro">${this._bkEsc(perfil)}</span>` : ''}
                    </td>
                    <td>${this._bkEsc(this._bkFmtData(l.removidoEm))}<br>
                        <small style="color:#6b7280">${this._bkEsc(this._bkRelativo(l.removidoEm))}</small><br>
                        <small style="color:#9ca3af">expira ${this._bkEsc(this._bkFmtData(l.expiraEm))}</small></td>
                    <td style="white-space:nowrap">
                        <button class="bk-btn primario" data-bk-lix="restaurar-lote" data-lote="${this._bkEsc(l.loteId)}">${unico ? 'Restaurar' : `Restaurar tudo (${this._bkEsc(l.quantidade)})`}</button>
                        ${unico ? '' : `<button class="bk-btn sec" data-bk-lix="ver" data-lote="${this._bkEsc(l.loteId)}">Ver itens</button>`}
                        <button class="bk-btn sec" data-bk-lix="excluir-lote" data-lote="${this._bkEsc(l.loteId)}" title="Excluir definitivamente">🗑️</button>
                    </td>
                </tr>
                <tr class="bk-lix-itens" data-itens-de="${this._bkEsc(l.loteId)}" style="display:none"><td colspan="5" style="background:#f9fafb"></td></tr>`;
        };

        const atualizarBarra = () => {
            const n = marcados.size;
            q('#bkLixBarra').style.display = lotes.length ? '' : 'none';
            q('#bkLixContador').textContent = n ? `${n} de ${total} selecionada(s)` : 'Selecionar tudo';
            const todos = q('#bkLixTodos');
            todos.checked = n > 0 && n >= total;
            todos.indeterminate = n > 0 && n < total;
            ['restaurar-selecionados', 'excluir-selecionados'].forEach((a) => { q(`[data-bk-lix="${a}"]`).disabled = !n; });
            q('#bkLixEsvaziar').textContent = filtro ? 'Excluir todos do filtro' : 'Esvaziar lixeira';
        };

        const desenhar = () => {
            atualizarBarra();
            if (!lotes.length) { lista.innerHTML = '<div class="bk-vazio">A lixeira está vazia para este filtro.</div>'; mais.innerHTML = ''; return; }
            lista.innerHTML = `
                <table class="bk-tabela">
                    <thead><tr><th></th><th>O que foi apagado</th><th>Quem apagou</th><th>Quando</th><th></th></tr></thead>
                    <tbody>${lotes.map(linhaLote).join('')}</tbody>
                </table>`;
            mais.innerHTML = lotes.length < total
                ? `<span style="color:#6b7280;font-size:12px">Mostrando ${lotes.length} de ${total}</span> <button class="bk-btn sec" data-bk-lix="mais">Carregar mais</button>`
                : `<span style="color:#9ca3af;font-size:12px">${total} exclusão(ões)</span>`;
        };

        const carregar = async (reiniciar) => {
            if (reiniciar) { pagina = 1; lotes = []; total = 0; marcados.clear(); atualizarBarra(); lista.innerHTML = '<div class="bk-vazio"><i class="fas fa-spinner fa-spin"></i> Carregando...</div>'; }
            try {
                const colecao = q('#bkLixColecao').value.trim();
                const quem = q('#bkLixQuem').value.trim();
                if (reiniciar) {
                    filtro = (colecao ? `&colecao=${encodeURIComponent(colecao)}` : '') +
                        (quem ? `&busca=${encodeURIComponent(quem)}` : '');
                }
                const params = `limite=30&pagina=${pagina}${filtro}`;
                const dados = await this._bkFetch(`/lixeira?${params}`);
                total = dados.total;
                lotes = lotes.concat(dados.itens || []);
                desenhar();
            } catch (error) {
                lista.innerHTML = `<div class="bk-caixa-aviso">${this._bkEsc(error.message)}</div>`;
            }
        };

        const mostrarItens = async (loteId) => {
            const linha = [...lista.querySelectorAll('tr[data-itens-de]')].find((r) => r.getAttribute('data-itens-de') === loteId);
            if (!linha) return;
            if (linha.style.display !== 'none') { linha.style.display = 'none'; return; }
            const celula = linha.querySelector('td');
            celula.innerHTML = '<div class="bk-vazio"><i class="fas fa-spinner fa-spin"></i></div>';
            linha.style.display = '';
            try {
                const d = await this._bkFetch(`/lixeira/lote/${encodeURIComponent(loteId)}?limite=100`);
                celula.innerHTML = `
                    <table class="bk-tabela">
                        <tbody>${d.itens.map((i) => `
                            <tr>
                                <td><div class="bk-resumo-campos">${Object.entries(i.resumo || {}).map(([k, v]) => `<div><b>${this._bkEsc(k)}:</b> ${this._bkEsc(v)}</div>`).join('') || '<div>—</div>'}
                                    <div style="color:#9ca3af">ID: ${this._bkEsc(i.documentoId)}</div></div></td>
                                <td style="white-space:nowrap;text-align:right">
                                    <button class="bk-btn primario" data-bk-lix="restaurar-item" data-id="${this._bkEsc(i.id)}">Restaurar</button>
                                    <button class="bk-btn sec" data-bk-lix="excluir-item" data-id="${this._bkEsc(i.id)}" title="Excluir definitivamente">🗑️</button>
                                </td>
                            </tr>`).join('')}
                        </tbody>
                    </table>
                    ${d.total > d.itens.length ? `<p style="color:#6b7280;font-size:12px;margin:6px 0 0">Mostrando ${d.itens.length} de ${d.total}. Use "Restaurar tudo" para devolver todos.</p>` : ''}`;
            } catch (error) {
                celula.innerHTML = `<div class="bk-caixa-aviso">${this._bkEsc(error.message)}</div>`;
            }
        };

        const restaurarLote = async (loteId) => {
            const l = lotes.find((x) => x.loteId === loteId);
            if (!l) return;
            const quem = (l.removidoPor && (l.removidoPor.nome || l.removidoPor.id)) || 'Sistema';
            const ok = await this._bkConfirmar(
                '♻️ Restaurar exclusão',
                `Restaurar <strong>${this._bkEsc(l.quantidade)}</strong> registro(s) da coleção <strong>${this._bkEsc(l.colecao)}</strong>
                 apagado(s) por <strong>${this._bkEsc(quem)}</strong> em ${this._bkEsc(this._bkFmtData(l.removidoEm))}?<br><br>
                 Eles voltam com o mesmo ID e conteúdo. Registros que já existirem de novo <strong>não serão alterados</strong>.`
            );
            if (!ok) return;
            try {
                this._bkProgresso('Restaurando registros...', null);
                const r = await this._bkFetch(`/lixeira/lote/${encodeURIComponent(loteId)}/restaurar`, { method: 'POST' });
                this._bkFecharProgresso();
                this._bkToast(
                    `✅ ${r.restaurados} registro(s) restaurado(s) em "${r.colecao}".` +
                    (r.jaExistiam ? ` ${r.jaExistiam} já existia(m) e não foi(ram) alterado(s).` : ''),
                    'success'
                );
                carregar(true);
            } catch (error) {
                this._bkFecharProgresso();
                this._bkToast('❌ ' + error.message, 'error');
            }
        };

        const restaurarItem = async (id) => {
            try {
                await this._bkFetch(`/lixeira/${encodeURIComponent(id)}/restaurar`, { method: 'POST', body: JSON.stringify({}) });
                this._bkToast('✅ Registro restaurado!', 'success');
                carregar(true);
            } catch (error) {
                if (error.status === 409) {
                    const ok = await this._bkConfirmar(
                        'Registro já existe',
                        'Já existe um registro com o mesmo ID. Substituir pela versão apagada?<br><br>A versão atual será guardada na Lixeira.'
                    );
                    if (!ok) return;
                    try {
                        await this._bkFetch(`/lixeira/${encodeURIComponent(id)}/restaurar`, { method: 'POST', body: JSON.stringify({ sobrescrever: true }) });
                        this._bkToast('✅ Registro restaurado (versão anterior substituída).', 'success');
                        carregar(true);
                    } catch (e2) { this._bkToast('❌ ' + e2.message, 'error'); }
                    return;
                }
                this._bkToast('❌ ' + error.message, 'error');
            }
        };

        const excluirDefinitivo = async (url, texto) => {
            const ok = await this._bkConfirmar('🗑️ Excluir definitivamente', texto);
            if (!ok) return;
            try {
                await this._bkFetch(url, { method: 'DELETE' });
                this._bkToast('Removido definitivamente da lixeira.', 'success');
                carregar(true);
            } catch (error) {
                this._bkToast('❌ ' + error.message, 'error');
            }
        };

        // ---------- ações em massa ----------

        // Busca as páginas que ainda não estão na tela (respeitando o filtro aplicado).
        const carregarTudo = async () => {
            const porId = new Map(lotes.map((l) => [l.loteId, l]));
            for (let p = 1; porId.size < total; p++) {
                const dados = await this._bkFetch(`/lixeira?limite=30&pagina=${p}${filtro}`);
                total = dados.total;
                if (!dados.itens || !dados.itens.length) break;
                dados.itens.forEach((l) => porId.set(l.loteId, l));
            }
            lotes = [...porId.values()];
            total = lotes.length;
        };

        // Executa a ação em cada lote, um por vez, mostrando o progresso.
        const emMassa = async (titulo, ids, acao) => {
            let feitos = 0;
            let falhas = 0;
            let ultimoErro = '';
            for (let i = 0; i < ids.length; i++) {
                this._bkProgresso(titulo, { progresso: (i / ids.length) * 100, mensagem: `${i + 1} de ${ids.length}` });
                try {
                    await acao(ids[i]);
                    feitos++;
                } catch (error) {
                    falhas++;
                    ultimoErro = error.message;
                    if (error.status === 401 || error.status === 403 || error.status === 429) {
                        falhas += ids.length - i - 1;
                        break;
                    }
                }
            }
            return { feitos, falhas, aviso: falhas ? ` ${falhas} não concluída(s): ${ultimoErro}` : '' };
        };

        const excluirLote = async (id) => {
            try {
                await this._bkFetch(`/lixeira/lote/${encodeURIComponent(id)}`, { method: 'DELETE' });
            } catch (error) {
                if (error.status !== 404) throw error; // 404 = já não está na lixeira
            }
        };

        const excluirVarios = async (ids, titulo, texto) => {
            const ok = await this._bkConfirmar(titulo, `${texto}<br><br><strong>Esta ação não pode ser desfeita.</strong>`);
            if (!ok) return;
            const r = await emMassa('Excluindo definitivamente...', ids, excluirLote);
            this._bkFecharProgresso();
            this._bkToast(`${r.feitos} exclusão(ões) removida(s) da lixeira.${r.aviso}`, r.falhas ? 'error' : 'success');
            await carregar(true);
        };

        const excluirSelecionados = () => {
            const ids = [...marcados];
            return excluirVarios(ids, '🗑️ Excluir selecionados',
                `Remover para sempre <strong>${ids.length}</strong> exclusão(ões) selecionada(s)?`);
        };

        const esvaziar = async () => {
            this._bkProgresso('Preparando...', null);
            await carregarTudo();
            this._bkFecharProgresso();
            desenhar();
            const registros = lotes.reduce((soma, l) => soma + (Number(l.quantidade) || 0), 0);
            await excluirVarios(lotes.map((l) => l.loteId),
                filtro ? '🗑️ Excluir todos do filtro' : '🗑️ Esvaziar lixeira',
                `Remover para sempre ${filtro ? 'tudo o que aparece neste filtro' : '<strong>tudo</strong> o que está na lixeira'}: ` +
                `<strong>${lotes.length}</strong> exclusão(ões), <strong>${registros}</strong> registro(s).`);
        };

        const restaurarSelecionados = async () => {
            const ids = [...marcados];
            const ok = await this._bkConfirmar('♻️ Restaurar selecionados',
                `Restaurar <strong>${ids.length}</strong> exclusão(ões) selecionada(s)?<br><br>Registros que já existirem de novo <strong>não serão alterados</strong>.`);
            if (!ok) return;
            let restaurados = 0;
            let jaExistiam = 0;
            const r = await emMassa('Restaurando registros...', ids, async (id) => {
                const d = await this._bkFetch(`/lixeira/lote/${encodeURIComponent(id)}/restaurar`, { method: 'POST' });
                restaurados += Number(d.restaurados) || 0;
                jaExistiam += Number(d.jaExistiam) || 0;
            });
            this._bkFecharProgresso();
            this._bkToast(`${restaurados} registro(s) restaurado(s).` +
                (jaExistiam ? ` ${jaExistiam} já existia(m).` : '') + r.aviso, r.falhas ? 'error' : 'success');
            await carregar(true);
        };

        const selecionarTodos = async (marcar) => {
            if (!marcar) { marcados.clear(); desenhar(); return; }
            await carregarTudo();
            lotes.forEach((l) => marcados.add(l.loteId));
            desenhar();
        };

        // Trava a barra enquanto roda e mostra qualquer erro.
        const rodar = async (tarefa) => {
            if (ocupado) return;
            ocupado = true;
            try {
                await tarefa();
            } catch (error) {
                this._bkFecharProgresso();
                this._bkToast('❌ ' + error.message, 'error');
                desenhar();
            } finally {
                ocupado = false;
            }
        };

        modal.overlay.addEventListener('change', (ev) => {
            const caixa = ev.target;
            if (caixa.id === 'bkLixTodos') { rodar(() => selecionarTodos(caixa.checked)); return; }
            const id = caixa.getAttribute('data-marcar');
            if (!id) return;
            if (caixa.checked) marcados.add(id); else marcados.delete(id);
            caixa.closest('tr').classList.toggle('bk-lix-marcada', caixa.checked);
            atualizarBarra();
        });

        q('#bkLixBuscar').addEventListener('click', () => carregar(true));
        ['#bkLixColecao', '#bkLixQuem'].forEach((sel) => q(sel).addEventListener('keydown', (e) => { if (e.key === 'Enter') carregar(true); }));

        modal.overlay.addEventListener('click', (ev) => {
            const btn = ev.target.closest('button[data-bk-lix]');
            if (!btn) return;
            const acao = btn.getAttribute('data-bk-lix');
            const lote = btn.getAttribute('data-lote');
            const id = btn.getAttribute('data-id');
            if (acao === 'mais') { pagina += 1; carregar(false); }
            else if (acao === 'ver') mostrarItens(lote);
            else if (acao === 'esvaziar') rodar(esvaziar);
            else if (acao === 'excluir-selecionados') rodar(excluirSelecionados);
            else if (acao === 'restaurar-selecionados') rodar(restaurarSelecionados);
            else if (acao === 'restaurar-lote') restaurarLote(lote);
            else if (acao === 'restaurar-item') restaurarItem(id);
            else if (acao === 'excluir-lote') excluirDefinitivo(`/lixeira/lote/${encodeURIComponent(lote)}`, 'Esta exclusão inteira será removida da lixeira para sempre. Continuar?');
            else if (acao === 'excluir-item') excluirDefinitivo(`/lixeira/${encodeURIComponent(id)}`, 'Este item será removido da lixeira para sempre. Continuar?');
        });

        carregar(true);
    },

    // ========================================================================
    // BAIXAR / EXCLUIR / NUVEM
    // ========================================================================

    async baixarBackup(arquivo) {
        try {
            const token = localStorage.getItem('auth_token');
            if (!token) {
                this._bkToast('❌ Token não encontrado. Faça login novamente.', 'error');
                return;
            }

            this._bkToast('📥 Preparando download...', 'info');

            const response = await fetch(`${API}/download/${encodeURIComponent(arquivo)}`, {
                headers: { 'Authorization': `Bearer ${token}` }
            });

            if (!response.ok) {
                const erro = await response.json().catch(() => ({ error: 'Erro ao baixar backup' }));
                throw new Error(erro.error || `Erro ${response.status}`);
            }

            const blob = await response.blob();
            const url = window.URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = arquivo;
            document.body.appendChild(a);
            a.click();
            document.body.removeChild(a);
            window.URL.revokeObjectURL(url);

            this._bkToast('✅ Download concluído!', 'success');
        } catch (error) {
            console.error('❌ Erro ao baixar backup:', error);
            this._bkToast('❌ ' + error.message, 'error');
        }
    },

    async excluirBackup(arquivo) {
        const confirmar = await this._bkConfirmar(
            '🗑️ Excluir Backup',
            `Tem certeza que deseja excluir o backup <strong>${this._bkEsc(arquivo)}</strong>?<br><br>Esta ação não pode ser desfeita.`
        );
        if (!confirmar) return;

        try {
            await this._bkFetch(`/excluir/${encodeURIComponent(arquivo)}`, { method: 'DELETE' });
            this._bkToast('✅ Backup excluído com sucesso!', 'success');
            await this.carregarBackups();
        } catch (error) {
            console.error('❌ Erro ao excluir backup:', error);
            this._bkToast('❌ ' + error.message, 'error');
        }
    },

    async enviarBackupNuvem(arquivo) {
        try {
            this._bkProgresso('Enviando cópia para a nuvem...', null);
            await this._bkFetch(`/enviar-offsite/${encodeURIComponent(arquivo)}`, { method: 'POST' });
            this._bkFecharProgresso();
            this._bkToast('☁️ Cópia enviada com sucesso!', 'success');
            await this.carregarBackups();
        } catch (error) {
            this._bkFecharProgresso();
            this._bkToast('❌ ' + error.message, 'error');
        }
    }

    };

    // ========== ANEXAR AO ADMIN ==========
    (function anexarAoAdmin() {
        function tentarAnexar() {
            if (typeof window.admin !== 'undefined' && window.admin !== null) {
                Object.assign(window.admin, BackupadminModule);
                console.log('✅ BackupAdmin anexado ao admin. loadBackups:', typeof window.admin.loadBackups);
                return true;
            }
            return false;
        }
        if (tentarAnexar()) return;
        let tentativas = 0;
        const interval = setInterval(() => {
            tentativas++;
            if (tentarAnexar() || tentativas > 20) clearInterval(interval);
        }, 100);
    })();

})();