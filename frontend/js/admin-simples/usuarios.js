// frontend/js/admin-simples/usuarios.js (extraído de admin-simples.js)
// Métodos da classe AdminSimples. São acoplados à classe pelo admin-simples.js,
// por isso este arquivo precisa ser carregado ANTES dele.
'use strict';

window.__adminSimplesMixins = window.__adminSimplesMixins || {};
window.__adminSimplesMixins['usuarios'] = {
    // ============================================================================
    // ✅ Helpers de paginação no servidor
    // ============================================================================
    debounceBuscaUsuario() {
        clearTimeout(this._debounceBuscaUsuario);
        this._debounceBuscaUsuario = setTimeout(() => {
            this.filtrarUsuariosServidor();
        }, 400);
    },

    filtrarUsuariosServidor() {
        // Lê todos os filtros do DOM
        this.filtros = {
            role:   document.getElementById('filtroRole')?.value || 'todos',
            status: document.getElementById('filtroStatus')?.value || 'todos',
            turma:  document.getElementById('filtroTurma')?.value || 'todas',
            search: document.getElementById('buscaUsuario')?.value || ''
        };

        console.log('🔍 Filtros aplicados:', JSON.stringify(this.filtros));

        // 🔥 preservarInput = true → não recria a tela inteira
        this.carregarUsuarios(1, { preservarInput: true });
    },

    paginaAnteriorServidor() {
        if (this.paginaAtualUsuario > 1) {
            this.carregarUsuarios(this.paginaAtualUsuario - 1, { preservarInput: true });
        }
    },

    proximaPaginaServidor() {
        if (this.pagination && this.paginaAtualUsuario < this.pagination.pages) {
            this.carregarUsuarios(this.paginaAtualUsuario + 1, { preservarInput: true });
        }
    },

    irParaPagina(pagina) {
        if (isNaN(pagina) || pagina < 1) return;
        if (!this.pagination || pagina > this.pagination.pages) return;
        if (pagina === this.paginaAtualUsuario) return;
        this.carregarUsuarios(pagina, { preservarInput: true });
    },

    invalidarCacheUsuarios() {
        this._statsCache = null;
        this._dashboardCache = null;
        console.log('🔄 Cache de estatísticas invalidado');
    },

    // ============================================================================
    // USUÁRIOS
    // ============================================================================
    async carregarUsuarios(pagina = 1, opcoes = {}) {
        const { preservarInput = false } = opcoes;
        console.log(`📢 CARREGANDO USUÁRIOS (página ${pagina}) | preservarInput=${preservarInput}`);

        const content = document.getElementById('contentArea');
        if (!content) return;

        const tbodyExistente = document.getElementById('tabelaUsuarios');

        // ============ LOADING ============
        if (tbodyExistente) {
            this._mostrarLoadingTabelaUsuarios(true);
        } else {
            content.innerHTML = `
                <div style="text-align:center;padding:60px;background:white;border-radius:12px;">
                    <div style="width:50px;height:50px;border:5px solid #f3f3f3;border-top:5px solid #1e3a8a;border-radius:50%;margin:0 auto 20px;animation:spin 1s linear infinite;"></div>
                    <p style="color:#6b7280;">Carregando usuários...</p>
                </div>
                <style>@keyframes spin{0%{transform:rotate(0deg);}100%{transform:rotate(360deg);}}</style>
            `;
        }

        try {
            const token = localStorage.getItem('auth_token');
            const userData = JSON.parse(localStorage.getItem('user_data') || '{}');
            const isAdminNormal = userData.role === 'admin';

            if (!this.filtros) this.filtros = { role: 'todos', status: 'todos', turma: 'todas', search: '' };
            const filtros = this.filtros;

            const qsUsuarios = new URLSearchParams({
                page: String(pagina),
                limit: String(this.itensPorPagina || 10),
                role: filtros.role || 'todos',
                status: filtros.status || 'todos',
                turma: filtros.turma || 'todas',
                search: filtros.search || ''
            });

            const precisaTurmas = !this._turmasCache;
            const precisaStats = !this._statsCache;
            const vez = this._vezUsuarios = (this._vezUsuarios || 0) + 1;
            // turmas dos alunos são pedidas junto com o resto, sem fila
            const pedidoAlunos = this._turmasDosAlunosCache ? null
                : fetch('/api/admin/usuarios?role=aluno&limit=2000&leve=1', { headers: { 'Authorization': `Bearer ${token}` } }).catch(() => null);

            const promises = [
                fetch(`/api/admin/usuarios?${qsUsuarios}&semImagens=1`, { headers: { 'Authorization': `Bearer ${token}` } })
            ];
            if (precisaTurmas) promises.push(fetch('/api/admin/turmas', { headers: { 'Authorization': `Bearer ${token}` } }));
            if (precisaStats)  promises.push(fetch('/api/admin/dashboard', { headers: { 'Authorization': `Bearer ${token}` } }));

            const results = await Promise.all(promises);
            let idx = 0;
            const response = results[idx++];
            const turmasRes = precisaTurmas ? results[idx++] : null;
            const statsRes  = precisaStats  ? results[idx++] : null;

            if (!response.ok) throw new Error(`Erro HTTP: ${response.status}`);
            const data = await response.json();
            if (!data.success) throw new Error(data.error || 'Erro ao carregar usuários');

            // ============ TURMAS ============
            let turmasDoBanco = this._turmasCache || [];
            if (turmasRes) {
                const turmasData = await turmasRes.json().catch(() => ({ success: false }));
                turmasDoBanco = (turmasData.success ? (turmasData.turmas || []) : []).map(t => t.nome).filter(Boolean);
            }

            let turmasDosAlunos = this._turmasDosAlunosCache || [];
            if (!this._turmasDosAlunosCache) {
                try {
                    const alunosRes = await pedidoAlunos;
                    const alunosData = await alunosRes.json();
                    turmasDosAlunos = [...new Set((alunosData.usuarios || []).map(a => a.turma).filter(Boolean))];
                    this._turmasDosAlunosCache = turmasDosAlunos;
                } catch (e) { console.warn('⚠️ Turmas dos alunos:', e.message); }
            }

            const todasTurmasSet = new Set([...turmasDoBanco, ...turmasDosAlunos]);
            this._turmasCache = Array.from(todasTurmasSet).sort((a, b) => a.localeCompare(b, 'pt-BR'));
            const todasTurmas = this._turmasCache;

            // ============ ESTATÍSTICAS ============
            if (statsRes) {
                const statsData = await statsRes.json().catch(() => ({ success: false }));
                if (statsData.success) {
                    const d = statsData.data;
                    this._statsCache = {
                        total: d.totalUsuarios || 0,
                        ativos: (d.totalUsuarios || 0) - (d.totalInativos || 0),
                        inativos: d.totalInativos || 0,
                        acessibilidade: d.alunosComAcessibilidade || 0,
                        contagemPorRole: {
                            aluno: d.totalAlunos || 0,
                            professor: d.totalProfessores || 0,
                            admin: d.totalAdmins || 0,
                            super_admin: d.totalSuperAdmins || 0,
                            setor_pedagogico: d.totalSetorPedagogico || 0,
                            coordenacao_patio: d.totalCoordenacaoPatio || 0,
                            cozinha: d.totalCozinha || 0,
                            gestao_geral: d.totalGestaoGeral || 0,
                            enfermaria: d.totalEnfermaria || 0,
                            supervisao: d.totalSupervisao || 0,
                            psicologia: d.totalPsicologia || 0,
                            'assistente-social': d.totalAssistenteSocial || 0,
                            protagonismo: d.totalProtagonismo || 0,
                            biblioteca: d.totalBiblioteca || 0,
                            secretaria: d.totalSecretaria || 0,
                            'gestao-adm': d.totalGestaoAdm || 0,
                            recepcao: d.totalRecepcao || 0
                        }
                    };
                }
            }
            const estatisticas = this._statsCache || { total: 0, contagemPorRole: {} };

            // ============ FILTRAR super_admin ============
            let usuarios = data.usuarios || [];
            if (isAdminNormal) usuarios = usuarios.filter(u => u.role !== 'super_admin');

            // ============ ARMAZENAR ============
            this.usuarios = usuarios;
            this.pagination = data.pagination || { page: 1, total: 0, pages: 1, limit: this.itensPorPagina };
            this.paginaAtualUsuario = this.pagination.page;
            this.turmas = todasTurmas;

            // fotos e QR codes: em segundo plano, depois que a lista já apareceu
            setTimeout(async () => {
                try {
                    const r = await fetch(`/api/admin/usuarios?${qsUsuarios}`, { headers: { 'Authorization': `Bearer ${token}` } });
                    const completos = new Map(((await r.json()).usuarios || []).map(u => [String(u._id), u]));
                    if (vez !== this._vezUsuarios) return; // já mudou de página ou filtro
                    usuarios.forEach(u => Object.assign(u, completos.get(String(u._id))));
                    const tabela = document.getElementById('tabelaUsuarios');
                    if (tabela && !tabela.querySelector('input:checked')) tabela.innerHTML = this.gerarLinhasUsuarios(this.usuarios);
                } catch (e) { console.warn('⚠️ Fotos dos usuários:', e.message); }
            }, 50);

            // ============ RENDERIZAR ============
            if (preservarInput && tbodyExistente) {
                // 🔥 Só atualiza a tabela + paginação (input permanece intacto com foco)
                tbodyExistente.innerHTML = this.gerarLinhasUsuarios(usuarios);
                this._atualizarPaginacaoUsuarios();
                this._mostrarLoadingTabelaUsuarios(false);
            } else {
                // Primeira carga / troca de aba → renderiza tela completa
                content.innerHTML = this._renderTelaUsuarios({
                    usuarios: this.usuarios,
                    pagination: this.pagination,
                    todasTurmas,
                    estatisticas,
                    filtros
                });
            }

            console.log(`✅ Usuários carregados: ${this.usuarios.length} de ${this.pagination.total} (página ${this.paginaAtualUsuario}/${this.pagination.pages})`);

        } catch (error) {
            console.error('❌ Erro ao carregar usuários:', error);
            this._mostrarLoadingTabelaUsuarios(false);

            content.innerHTML = `
                <div class="error-container" style="text-align:center;padding:40px;">
                    <i class="fas fa-exclamation-triangle" style="font-size:48px;color:#dc3545;margin-bottom:15px;"></i>
                    <h3 style="color:#721c24;">Erro ao carregar usuários</h3>
                    <p style="color:#6c757d;">${error.message}</p>
                    <button onclick="adminSimples.carregarUsuarios(${pagina})" class="btn-primary" style="margin-top:15px;">
                        <i class="fas fa-sync-alt"></i> Tentar novamente
                    </button>
                </div>`;
        }
    },

    // ============================================================================
    // 🔁 ATUALIZAR APENAS A PAGINAÇÃO (sem re-renderizar a tela toda)
    // ============================================================================
    _atualizarPaginacaoUsuarios() {
        const pagination = this.pagination || {};
        const totalPaginas = pagination.pages || 1;
        const paginaAtual = pagination.page || 1;
        const totalRegistros = pagination.total || 0;
        const itensPorPagina = pagination.limit || this.itensPorPagina || 10;

        const inicioExibicao = totalRegistros === 0 ? 0 : (paginaAtual - 1) * itensPorPagina + 1;
        const fimExibicao = Math.min(paginaAtual * itensPorPagina, totalRegistros);

        // Localiza o container da paginação (o div irmão logo após .table-responsive)
        const tabela = document.getElementById('tabelaUsuarios');
        if (!tabela) return;

        const tableWrapper = tabela.closest('.table-responsive');
        if (!tableWrapper) return;

        const containerPaginacao = tableWrapper.nextElementSibling;
        if (!containerPaginacao) return;

        // ============ BOTÕES NUMÉRICOS ============
        const botoesPagina = [];
        const maxBotoes = 5;
        let inicio = Math.max(1, paginaAtual - Math.floor(maxBotoes / 2));
        let fim = Math.min(totalPaginas, inicio + maxBotoes - 1);
        if (fim - inicio < maxBotoes - 1) {
            inicio = Math.max(1, fim - maxBotoes + 1);
        }

        for (let i = inicio; i <= fim; i++) {
            const isActive = i === paginaAtual;
            botoesPagina.push(`
                <button class="btn-page"
                    onclick="${isActive ? '' : `adminSimples.carregarUsuarios(${i}, { preservarInput: true })`}"
                    ${isActive ? 'disabled' : ''}
                    style="
                        min-width: 36px; height: 36px; padding: 0 10px;
                        border: 1px solid ${isActive ? '#7b93c4' : '#e5e7eb'};
                        background: ${isActive ? '#7b93c4' : 'white'};
                        color: ${isActive ? 'white' : '#4b5563'};
                        border-radius: 8px; font-size: 13px; font-weight: 500;
                        cursor: ${isActive ? 'default' : 'pointer'};
                        margin: 0 2px; transition: all 0.2s;
                    "
                    onmouseover="${isActive ? '' : "this.style.background='#f3f4f6'; this.style.borderColor='#7b93c4'; this.style.color='#1e3a8a';"}"
                    onmouseout="${isActive ? '' : "this.style.background='white'; this.style.borderColor='#e5e7eb'; this.style.color='#4b5563';"}">
                    ${i}
                </button>
            `);
        }

        if (paginaAtual < totalPaginas) {
            botoesPagina.push(`
                <button class="btn-page" onclick="adminSimples.carregarUsuarios(${paginaAtual + 1}, { preservarInput: true })"
                    style="min-width: 36px; height: 36px; padding: 0 10px; border: 1px solid #e5e7eb; background: white; border-radius: 8px; font-size: 13px; color: #4b5563; cursor: pointer; margin: 0 2px; transition: all 0.2s;"
                    onmouseover="this.style.background='#f3f4f6'; this.style.borderColor='#7b93c4'; this.style.color='#1e3a8a';"
                    onmouseout="this.style.background='white'; this.style.borderColor='#e5e7eb'; this.style.color='#4b5563';">
                    <i class="fas fa-chevron-right"></i>
                </button>
            `);
        }

        // ============ SUBSTITUI O CONTEÚDO DA PAGINAÇÃO ============
        if (totalPaginas > 1) {
            containerPaginacao.innerHTML = `
                <div style="font-size: 13px; color: #4b5563; font-weight: 500;">
                    Mostrando <strong>${inicioExibicao}</strong> a <strong>${fimExibicao}</strong> de <strong>${totalRegistros}</strong> registros
                </div>
                <div style="display: flex; align-items: center; gap: 4px;">
                    ${botoesPagina.join('')}
                </div>
                <div style="display: flex; align-items: center; gap: 8px; font-size: 13px; color: #4b5563;">
                    <span>Ir para:</span>
                    <input type="number" min="1" max="${totalPaginas}" value="${paginaAtual}"
                        onchange="adminSimples.irParaPagina(parseInt(this.value))"
                        style="width: 60px; padding: 6px 8px; border: 1px solid #e5e7eb; border-radius: 6px; text-align: center; font-size: 13px; outline: none;">
                    <span>de ${totalPaginas}</span>
                </div>
            `;
            // Garante os estilos de layout do container
            containerPaginacao.style.cssText = "display: flex; justify-content: space-between; align-items: center; margin-top: 20px; padding: 15px 0; flex-wrap: wrap; gap: 15px;";
        } else {
            containerPaginacao.innerHTML = `
                <div style="font-size: 13px; color: #4b5563; font-weight: 500;">
                    Mostrando <strong>${totalRegistros}</strong> registro${totalRegistros === 1 ? '' : 's'}
                </div>
            `;
            containerPaginacao.style.cssText = "margin-top: 20px; padding: 15px 0;";
        }
    },

    // ============================================================================
    // ✅ Overlay de loading sobre a tabela (para troca de página)
    // ============================================================================
    _mostrarLoadingTabelaUsuarios(mostrar) {
        const tabela = document.getElementById('tabelaUsuarios');
        if (!tabela) return;

        let overlay = document.getElementById('overlayLoadingUsuarios');
        if (mostrar) {
            if (overlay) return;
            overlay = document.createElement('div');
            overlay.id = 'overlayLoadingUsuarios';
            overlay.style.cssText = `
                position: absolute;
                top: 0; left: 0; right: 0; bottom: 0;
                background: rgba(255,255,255,0.85);
                display: flex;
                align-items: center;
                justify-content: center;
                z-index: 10;
                border-radius: 8px;
            `;
            overlay.innerHTML = `
                <div style="text-align: center;">
                    <div style="width:40px;height:40px;border:4px solid #e5e7eb;border-top:4px solid #1e3a8a;border-radius:50%;margin:0 auto 10px;animation:spin 0.8s linear infinite;"></div>
                    <p style="margin:0;color:#6b7280;font-size:13px;">Carregando...</p>
                </div>
            `;

            const wrapper = tabela.closest('.table-responsive');
            if (wrapper) {
                wrapper.style.position = 'relative';
                wrapper.appendChild(overlay);
            }
        } else {
            if (overlay) overlay.remove();
        }
    },

    // ============================================================================
    // ✅ RENDERIZAR TELA DE USUÁRIOS (com paginação numérica)
    // ============================================================================
    _renderTelaUsuarios({ usuarios, pagination, todasTurmas, estatisticas, filtros }) {
        // ============ OPÇÕES DOS FILTROS ============
        const opcoesRole = [
            { value: 'todos',             label: 'Todos' },
            { value: 'aluno',             label: 'Alunos' },
            { value: 'professor',         label: 'Professores' },
            { value: 'setor_pedagogico',  label: 'Setor Pedagógico' },
            { value: 'coordenacao_patio', label: 'Coordenação de Pátio' },
            { value: 'cozinha',           label: 'Cozinha' },
            { value: 'gestao_geral',      label: 'Gestão Geral' },
            { value: 'enfermaria',        label: 'Enfermaria' },
            { value: 'supervisao',        label: 'Supervisão' },
            { value: 'psicologia',        label: 'Psicologia' },
            { value: 'assistente-social', label: 'Assistente Social' },
            { value: 'protagonismo',      label: 'Protagonismo' },
            { value: 'biblioteca',        label: 'Biblioteca' },
            { value: 'secretaria',        label: 'Secretaria' },
            { value: 'gestao-adm',        label: 'Gestão ADM' },
            { value: 'recepcao',          label: 'Recepção' },
            { value: 'admin',             label: 'Admins' }
        ].map(o => `<option value="${o.value}" ${filtros.role === o.value ? 'selected' : ''}>${o.label}</option>`).join('');

        const opcoesStatus = [
            { value: 'todos',   label: 'Todos' },
            { value: 'ativo',   label: 'Ativos' },
            { value: 'inativo', label: 'Inativos' }
        ].map(o => `<option value="${o.value}" ${filtros.status === o.value ? 'selected' : ''}>${o.label}</option>`).join('');

        const opcoesTurmas = (todasTurmas || []).map(nome => {
            const valor = String(nome).replace(/"/g, '&quot;');
            const selected = filtros.turma === nome ? 'selected' : '';
            return `<option value="${valor}" ${selected}>${nome}</option>`;
        }).join('');

        // ============ CÁLCULO DA PAGINAÇÃO ============
        const paginaAtual = pagination?.page || 1;
        const totalPaginas = pagination?.pages || 1;
        const totalRegistros = pagination?.total || 0;
        const itensPorPagina = pagination?.limit || 10;

        const inicioExibicao = totalRegistros === 0 ? 0 : (paginaAtual - 1) * itensPorPagina + 1;
        const fimExibicao = Math.min(paginaAtual * itensPorPagina, totalRegistros);

        // ============ BOTÕES NUMÉRICOS ============
        const botoesPagina = [];
        const maxBotoes = 5;
        let inicio = Math.max(1, paginaAtual - Math.floor(maxBotoes / 2));
        let fim = Math.min(totalPaginas, inicio + maxBotoes - 1);
        if (fim - inicio < maxBotoes - 1) {
            inicio = Math.max(1, fim - maxBotoes + 1);
        }

        for (let i = inicio; i <= fim; i++) {
            const isActive = i === paginaAtual;
            botoesPagina.push(`
                <button class="btn-page"
                    onclick="${isActive ? '' : `adminSimples.carregarUsuarios(${i}, { preservarInput: true })`}"
                    ${isActive ? 'disabled' : ''}
                    style="
                        min-width: 36px; height: 36px; padding: 0 10px;
                        border: 1px solid ${isActive ? '#7b93c4' : '#e5e7eb'};
                        background: ${isActive ? '#7b93c4' : 'white'};
                        color: ${isActive ? 'white' : '#4b5563'};
                        border-radius: 8px; font-size: 13px; font-weight: 500;
                        cursor: ${isActive ? 'default' : 'pointer'};
                        margin: 0 2px; transition: all 0.2s;
                    "
                    onmouseover="${isActive ? '' : "this.style.background='#f3f4f6'; this.style.borderColor='#7b93c4'; this.style.color='#1e3a8a';"}"
                    onmouseout="${isActive ? '' : "this.style.background='white'; this.style.borderColor='#e5e7eb'; this.style.color='#4b5563';"}">
                    ${i}
                </button>
            `);
        }

        if (paginaAtual < totalPaginas) {
            botoesPagina.push(`
                <button class="btn-page" onclick="adminSimples.carregarUsuarios(${paginaAtual + 1}, { preservarInput: true })"
                    style="min-width: 36px; height: 36px; padding: 0 10px; border: 1px solid #e5e7eb; background: white; border-radius: 8px; font-size: 13px; color: #4b5563; cursor: pointer; margin: 0 2px; transition: all 0.2s;"
                    onmouseover="this.style.background='#f3f4f6'; this.style.borderColor='#7b93c4'; this.style.color='#1e3a8a';"
                    onmouseout="this.style.background='white'; this.style.borderColor='#e5e7eb'; this.style.color='#4b5563';">
                    <i class="fas fa-chevron-right"></i>
                </button>
            `);
        }

        // ============ HTML ============
        return `
            <div class="section-header">
                <h2><i class="fas fa-users"></i> Usuários</h2>
                <button class="btn-primary" onclick="adminSimples.novoUsuario()">
                    <i class="fas fa-plus"></i> Novo
                </button>
            </div>

            <div class="filters-bar">
                <div class="filter-group" style="flex: 2;">
                    <label><i class="fas fa-search"></i> Buscar</label>
                    <input type="text" id="buscaUsuario" placeholder="Nome, email, CPF ou matrícula..."
                        class="form-control" value="${this.escapeHtml(filtros.search || '')}"
                        onkeyup="adminSimples.debounceBuscaUsuario()" autocomplete="off">
                </div>
                <div class="filter-group">
                    <label><i class="fas fa-user-tag"></i> Perfil</label>
                    <select id="filtroRole" class="form-control" onchange="adminSimples.filtrarUsuariosServidor()">
                        ${opcoesRole}
                    </select>
                </div>
                <div class="filter-group">
                    <label><i class="fas fa-circle"></i> Status</label>
                    <select id="filtroStatus" class="form-control" onchange="adminSimples.filtrarUsuariosServidor()">
                        ${opcoesStatus}
                    </select>
                </div>
                <div class="filter-group">
                    <label>
                        <i class="fas fa-school"></i> Turma
                        <span style="background: #1e3a8a; color: white; padding: 1px 6px; border-radius: 10px; font-size: 10px; margin-left: 4px;">${todasTurmas.length}</span>
                    </label>
                    <select id="filtroTurma" class="form-control" onchange="adminSimples.filtrarUsuariosServidor()">
                        <option value="todas" ${filtros.turma === 'todas' ? 'selected' : ''}>Todas as turmas (${todasTurmas.length})</option>
                        ${opcoesTurmas}
                    </select>
                </div>
                <div class="filter-actions" style="margin-top: 25px;">
                    <button class="btn-filter" onclick="adminSimples.limparFiltrosUsuarios()">
                        <i class="fas fa-eraser"></i> Limpar
                    </button>
                </div>
            </div>

            <div class="table-responsive" style="position: relative; min-height: 300px;">
                <table>
                    <thead>
                        <tr>
                            <th>Nome</th><th>Email</th><th>Perfil</th><th>Matrícula</th>
                            <th>CPF</th><th>Telefone</th><th>Status</th><th>Ações</th>
                        </tr>
                    </thead>
                    <tbody id="tabelaUsuarios">
                        ${this.gerarLinhasUsuarios(usuarios)}
                    </tbody>
                </table>
            </div>

            <!-- PAGINAÇÃO -->
            ${totalPaginas > 1 ? `
            <div style="display: flex; justify-content: space-between; align-items: center; margin-top: 20px; padding: 15px 0; flex-wrap: wrap; gap: 15px;">
                <div style="font-size: 13px; color: #4b5563; font-weight: 500;">
                    Mostrando <strong>${inicioExibicao}</strong> a <strong>${fimExibicao}</strong> de <strong>${totalRegistros}</strong> registros
                </div>
                <div style="display: flex; align-items: center; gap: 4px;">
                    ${botoesPagina.join('')}
                </div>
                <div style="display: flex; align-items: center; gap: 8px; font-size: 13px; color: #4b5563;">
                    <span>Ir para:</span>
                    <input type="number" min="1" max="${totalPaginas}" value="${paginaAtual}"
                        onchange="adminSimples.irParaPagina(parseInt(this.value))"
                        style="width: 60px; padding: 6px 8px; border: 1px solid #e5e7eb; border-radius: 6px; text-align: center; font-size: 13px; outline: none;">
                    <span>de ${totalPaginas}</span>
                </div>
            </div>
            ` : `
            <div style="margin-top: 20px; padding: 15px 0; font-size: 13px; color: #4b5563; font-weight: 500;">
                Mostrando <strong>${totalRegistros}</strong> registro${totalRegistros === 1 ? '' : 's'}
            </div>
            `}
        `;
    },

    irParaPagina(pagina) {
        if (isNaN(pagina) || pagina < 1) return;
        if (pagina > this.pagination.pages) return;
        if (pagina === this.paginaAtualUsuario) return;
        this.carregarUsuarios(pagina);
    },

    gerarLinhasUsuarios(usuarios) {
        const usuariosFiltrados = usuarios.filter(u => u.role !== 'super_admin');
        if (!usuariosFiltrados || usuariosFiltrados.length === 0) {
            return '<tr><td colspan="8" class="empty-state">Nenhum usuário encontrado</td></tr>';
        }

        // 🔥 Helper para gerar o Avatar (Foto ou Iniciais) — vindo do admin.js
        const gerarAvatar = (user) => {
            const nome = (user.nome || 'Usuário').trim();
            const foto = user.fotoPerfil || null;

            const partes = nome.split(/\s+/).filter(Boolean);
            const iniciais = partes.length >= 2
                ? (partes[0][0] + partes[partes.length - 1][0]).toUpperCase()
                : nome.substring(0, 2).toUpperCase() || '?';

            const paletaCores = ['#1e3a8a', '#10b981', '#f59e0b', '#8b5cf6', '#ec4899', '#06b6d4', '#ef4444', '#6366f1'];
            let hash = 0;
            for (let i = 0; i < nome.length; i++) {
                hash = nome.charCodeAt(i) + ((hash << 5) - hash);
            }
            const cor = paletaCores[Math.abs(hash) % paletaCores.length];

            if (foto) {
                return `
                    <div style="width: 38px; height: 38px; border-radius: 50%; overflow: hidden; flex-shrink: 0; border: 2px solid #e5e7eb; background: #f3f4f6;">
                        <img src="${foto}" alt="${nome}" style="width: 100%; height: 100%; object-fit: cover; display: block;" onerror="this.onerror=null; this.parentElement.outerHTML='<div style=\\'width:38px;height:38px;border-radius:50%;display:flex;align-items:center;justify-content:center;background:${cor};color:#fff;font-weight:600;font-size:13px;flex-shrink:0;border:2px solid #e5e7eb;\\'>${iniciais}</div>';">
                    </div>
                `;
            }

            return `
                <div style="width: 38px; height: 38px; border-radius: 50%; display: flex; align-items: center; justify-content: center; background: ${cor}; color: #fff; font-weight: 600; font-size: 13px; flex-shrink: 0; border: 2px solid #e5e7eb;">
                    ${iniciais}
                </div>
            `;
        };

        return usuariosFiltrados.map(u => {
            const cpfFormatado = u.cpf ? u.cpf.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, '$1.$2.$3-$4') : '-';
            const telefoneFormatado = u.telefone ? u.telefone.replace(/(\d{2})(\d{5})(\d{4})/, '($1) $2-$3') : '-';

            const roleMap = {
                'aluno': { class: 'aluno', icon: 'fa-user-graduate', label: 'Aluno' },
                'professor': { class: 'professor', icon: 'fa-chalkboard-teacher', label: 'Professor' },
                'admin': { class: 'admin', icon: 'fa-user-shield', label: 'Admin' },
                'super_admin': { class: 'super_admin', icon: 'fa-crown', label: 'Super Admin' },
                'setor_pedagogico': { class: 'setor_pedagogico', icon: 'fa-chalkboard-user', label: 'Setor Pedagógico' },
                'coordenacao_patio': { class: 'coordenacao_patio', icon: 'fa-utensils', label: 'Coordenação de Pátio' },
                'cozinha': { class: 'cozinha', icon: 'fa-kitchen-set', label: 'Cozinha' },
                'gestao_geral': { class: 'gestao_geral', icon: 'fa-chart-line', label: 'Gestão Geral' },
                'enfermaria': { class: 'enfermaria', icon: 'fa-hospital-user', label: 'Enfermaria' },
                'supervisao': { class: 'supervisao', icon: 'fa-shield-alt', label: 'Supervisão' },
                'psicologia': { class: 'psicologia', icon: 'fa-brain', label: 'Psicologia' },
                'assistente-social': { class: 'assistente-social', icon: 'fa-hands-helping', label: 'Assistente Social' },
                'protagonismo': { class: 'protagonismo', icon: 'fa-star', label: 'Protagonismo' },
                'biblioteca': { class: 'biblioteca', icon: 'fa-book-reader', label: 'Biblioteca' },
                'secretaria': { class: 'secretaria', icon: 'fa-graduation-cap', label: 'Secretaria' },
                'gestao-adm': { class: 'gestao-adm', icon: 'fa-user-tie', label: 'Gestão ADM' },
                'recepcao': { class: 'recepcao', icon: 'fa-concierge-bell', label: 'Recepção' }
            };

            const roleInfo = roleMap[u.role] || { class: '', icon: 'fa-user', label: u.role || 'Desconhecido' };
            const roleBadge = `<span class="role-badge ${roleInfo.class}"><i class="fas ${roleInfo.icon}"></i> ${roleInfo.label}</span>`;

            return `
                <tr>
                    <td>
                        <div style="display: flex; align-items: center; gap: 12px;">
                            ${gerarAvatar(u)}
                            <div style="display: flex; flex-direction: column; justify-content: center;">
                                <strong>${this.escapeHtml(u.nome) || 'N/A'}</strong>
                                ${u.role === 'aluno' && u.turma ? `<div style="font-size: 11px; color: #6b7280; margin-top: 4px;">Turma: ${u.turma}</div>` : ''}
                            </div>
                        </div>
                    </td>
                    <td>${this.escapeHtml(u.email) || '-'}</td>
                    <td>${roleBadge}</td>
                    <td>${this.escapeHtml(u.matricula) || '-'}</td>
                    <td>${cpfFormatado}</td>
                    <td>${telefoneFormatado}</td>
                    <td><span class="status-badge ${u.ativo ? 'active' : 'inactive'}">${u.ativo ? 'Ativo' : 'Inativo'}</span></td>
                    <td>
                        <div class="action-buttons">
                            <button class="btn-icon" onclick="adminSimples.visualizarQRCodeUsuario('${u._id}')" title="QR Code">
                                <i class="fas fa-qrcode" style="color:#8b5cf6;"></i>
                            </button>
                            <button class="btn-icon edit" onclick="adminSimples.editarUsuario('${u._id}')" title="Editar">
                                <i class="fas fa-edit"></i>
                            </button>
                            <button class="btn-icon" onclick="adminSimples.resetarSenha('${u._id}')" title="Resetar senha">
                                <i class="fas fa-key"></i>
                            </button>
                            <button class="btn-icon" onclick="adminSimples.gerarRelatorioUsuario('${u._id}')" title="Relatório">
                                <i class="fas fa-chart-line"></i>
                            </button>
                            <button class="btn-icon ${u.ativo ? 'warning' : 'success'}"
                                onclick="adminSimples.inativarAtivarUsuario('${u._id}')"
                                title="${u.ativo ? 'Inativar' : 'Ativar'}">
                                <i class="fas ${u.ativo ? 'fa-ban' : 'fa-check-circle'}"></i>
                            </button>
                            <button class="btn-icon delete" onclick="adminSimples.excluirUsuario('${u._id}')" title="Excluir">
                                <i class="fas fa-trash"></i>
                            </button>
                        </div>
                    </td>
                </tr>`;
        }).join('');
    },

    async inativarAtivarUsuario(id) {
        const usuario = this.usuarios.find(u => u._id === id);
        if (!usuario) { this.showToast('❌ Usuário não encontrado', 'error'); return; }
        if (usuario.role === 'super_admin') { this.showToast('❌ Não é possível inativar Super Admins', 'error'); return; }

        const novoStatus = !usuario.ativo;
        const acao = novoStatus ? 'ativar' : 'inativar';
        const acaoTexto = novoStatus ? 'ativado' : 'inativado';

        const confirmar = await this.confirmar(
            `${novoStatus ? '✅ Ativar' : '⚠️ Inativar'} Usuário`,
            `Deseja ${acao} <strong>${usuario.nome}</strong>?<br><br>${!novoStatus ? '<span style="color:#dc3545;">Usuários inativados não poderão acessar o sistema.</span>' : ''}`,
            `Sim, ${acao}`, 'Cancelar'
        );
        if (!confirmar) return;

        try {
            this.showToast(`🔄 ${acao === 'ativar' ? 'Ativando' : 'Inativando'}...`, 'info');
            const token = localStorage.getItem('auth_token');
            const response = await fetch(`/api/admin/usuarios/${id}`, {
                method: 'PUT',
                headers: { 'Authorization': `Bearer ${token}`, 'Content-Type': 'application/json' },
                body: JSON.stringify({ ativo: novoStatus })
            });
            const data = await response.json();
            if (data.success) {
                this.showToast(`✅ Usuário ${acaoTexto}!`, 'success');
                this.invalidarCacheUsuarios(); 
                usuario.ativo = novoStatus;
                this.atualizarTabelaUsuarios();
                this.carregarDashboard();
            } else {
                throw new Error(data.error || 'Erro ao alterar status');
            }
        } catch (error) {
            console.error('❌ Erro:', error);
            this.showToast('❌ ' + error.message, 'error');
        }
    },

    async excluirUsuario(id) {
        const usuario = this.usuarios.find(u => u._id === id);
        if (!usuario) { this.showToast('❌ Usuário não encontrado', 'error'); return; }
        if (usuario.role === 'super_admin') { this.showToast('❌ Não é possível excluir Super Admins', 'error'); return; }

        const confirmar = await this.confirmar(
            '🗑️ Excluir Usuário',
            `Excluir PERMANENTEMENTE <strong>${usuario.nome}</strong>?<br><br>
            <span style="color:#dc3545;">⚠️ Esta ação não pode ser desfeita!</span>`,
            'Sim, excluir permanentemente', 'Cancelar'
        );
        if (!confirmar) return;

        try {
            this.showToast('🗑️ Excluindo...', 'info');
            const token = localStorage.getItem('auth_token');
            const response = await fetch(`/api/admin/usuarios/${id}`, {
                method: 'DELETE',
                headers: { 'Authorization': `Bearer ${token}` }
            });
            const data = await response.json();
            if (data.success) {
                this.showToast('✅ Usuário excluído!', 'success');
                this.usuarios = this.usuarios.filter(u => u._id !== id);
                this.usuariosFiltrados = this.usuariosFiltrados.filter(u => u._id !== id);
                this.invalidarCacheUsuarios(); 
                this.atualizarTabelaUsuarios();
                this.carregarDashboard();
            } else {
                throw new Error(data.error || 'Erro ao excluir');
            }
        } catch (error) {
            console.error('❌ Erro:', error);
            this.showToast('❌ ' + error.message, 'error');
        }
    },

    async gerarRelatorioUsuario(id) {
        const usuario = this.usuarios.find(u => u._id === id);
        if (!usuario) { this.showToast('❌ Usuário não encontrado', 'error'); return; }

        try {
            this.showToast('📊 Gerando relatório...', 'info');
            const token = localStorage.getItem('auth_token');
            let resultados = [];

            try {
                const response = await fetch(`/api/admin/usuarios/${id}/resultados`, {
                    headers: { 'Authorization': `Bearer ${token}` }
                });
                const ct = response.headers.get('content-type');
                if (ct && ct.includes('application/json')) {
                    const data = await response.json();
                    if (data.success && data.resultados) resultados = data.resultados;
                }
            } catch (error) {
                console.warn('Erro ao buscar resultados:', error);
            }

            const totalProvas = resultados.length;
            const aprovacoes = resultados.filter(r => r.nota && r.nota >= 7).length;
            const reprovacoes = resultados.filter(r => r.nota && r.nota < 7).length;
            const pendentes = resultados.filter(r => !r.nota && !r.cancelada).length;
            const notas = resultados.filter(r => r.nota);
            const media = notas.length > 0 ? (notas.reduce((acc, r) => acc + r.nota, 0) / notas.length).toFixed(2) : '0.00';

            const html = `
                <div style="padding:20px;min-width:500px;">
                    <div style="text-align:center;margin-bottom:25px;">
                        <div style="width:80px;height:80px;background:linear-gradient(135deg,#667eea,#764ba2);
                            border-radius:50%;display:flex;align-items:center;justify-content:center;
                            margin:0 auto 15px;">
                            <span style="font-size:32px;color:white;font-weight:bold;">
                                ${usuario.nome?.charAt(0).toUpperCase() || 'U'}
                            </span>
                        </div>
                        <h2 style="margin:0;color:#1f2937;">${usuario.nome || 'Usuário'}</h2>
                        <p style="color:#6b7280;margin:5px 0;">${usuario.email || ''}</p>
                        <p style="color:#6b7280;font-size:13px;">
                            Matrícula: ${usuario.matricula || 'Não cadastrada'} •
                            Perfil: ${this.getRoleLabel(usuario.role)}
                        </p>
                    </div>

                    <div style="display:grid;grid-template-columns:repeat(4,1fr);gap:15px;margin-bottom:25px;">
                        <div style="background:#e3f2fd;padding:15px;border-radius:12px;text-align:center;">
                            <div style="font-size:28px;font-weight:bold;color:#1976d2;">${totalProvas}</div>
                            <div style="font-size:12px;color:#666;">Provas</div>
                        </div>
                        <div style="background:#e8f5e9;padding:15px;border-radius:12px;text-align:center;">
                            <div style="font-size:28px;font-weight:bold;color:#388e3c;">${aprovacoes}</div>
                            <div style="font-size:12px;color:#666;">Aprovações</div>
                        </div>
                        <div style="background:#ffebee;padding:15px;border-radius:12px;text-align:center;">
                            <div style="font-size:28px;font-weight:bold;color:#c62828;">${reprovacoes}</div>
                            <div style="font-size:12px;color:#666;">Reprovações</div>
                        </div>
                        <div style="background:#fff3e0;padding:15px;border-radius:12px;text-align:center;">
                            <div style="font-size:28px;font-weight:bold;color:#f57c00;">${pendentes}</div>
                            <div style="font-size:12px;color:#666;">Pendentes</div>
                        </div>
                    </div>

                    <div style="background:#f8fafc;padding:15px;border-radius:12px;margin-bottom:25px;">
                        <div style="display:flex;justify-content:space-between;align-items:center;">
                            <span><strong>Média Geral:</strong></span>
                            <span style="font-size:24px;font-weight:bold;color:${parseFloat(media) >= 7 ? '#10b981' : '#ef4444'};">${media}</span>
                        </div>
                        <div style="margin-top:10px;background:#e5e7eb;border-radius:10px;height:8px;overflow:hidden;">
                            <div style="width:${(parseFloat(media) / 10) * 100}%;height:100%;
                                background:${parseFloat(media) >= 7 ? '#10b981' : '#ef4444'};border-radius:10px;"></div>
                        </div>
                    </div>
                </div>`;

            this.abrirModal(`📊 Relatório - ${usuario.nome}`, html, false);

        } catch (error) {
            console.error('❌ Erro ao gerar relatório:', error);
            this.showToast('❌ Erro ao carregar relatório', 'error');
        }
    },

    atualizarTabelaUsuarios() {
        if (!this.usuariosFiltrados) return;

        const inicio = (this.paginaAtualUsuario - 1) * this.itensPorPagina;
        const fim = inicio + this.itensPorPagina;
        const pagina = this.usuariosFiltrados.slice(inicio, fim);

        const tabela = document.getElementById('tabelaUsuarios');
        if (tabela) tabela.innerHTML = this.gerarLinhasUsuarios(pagina);

        const totalPaginas = Math.ceil(this.usuariosFiltrados.length / this.itensPorPagina) || 1;

        const pageInfo = document.getElementById('pageInfoUsuario');
        const btnAnterior = document.getElementById('btnAnteriorUsuario');
        const btnProxima = document.getElementById('btnProximaUsuario');

        if (pageInfo) pageInfo.textContent = `Página ${this.paginaAtualUsuario} de ${totalPaginas}`;
        if (btnAnterior) btnAnterior.disabled = this.paginaAtualUsuario === 1;
        if (btnProxima) btnProxima.disabled = this.paginaAtualUsuario === totalPaginas;
    },

    filtrarUsuarios() {
        const busca = document.getElementById('buscaUsuario')?.value.toLowerCase() || '';
        const role = document.getElementById('filtroRole')?.value || 'todos';
        const status = document.getElementById('filtroStatus')?.value || 'todos';
        const turma = document.getElementById('filtroTurma')?.value || 'todos';

        const usuariosSemSuper = this.usuarios.filter(u => u.role !== 'super_admin');

        this.usuariosFiltrados = usuariosSemSuper.filter(u => {
            // Filtro de texto (Nome, email, matricula ou CPF)
            const matchBusca = busca === '' ||
                (u.nome && u.nome.toLowerCase().includes(busca)) ||
                (u.email && u.email.toLowerCase().includes(busca)) ||
                (u.matricula && u.matricula.toLowerCase().includes(busca)) ||
                (u.cpf && u.cpf.includes(busca));

            // Filtro de Perfil
            const matchRole = role === 'todos' || u.role === role;

            // Filtro de Status
            let matchStatus = true;
            if (status === 'ativo') matchStatus = u.ativo === true;
            else if (status === 'inativo') matchStatus = u.ativo === false;

            // Filtro de Turma
            const matchTurma = turma === 'todos' || (u.turma && u.turma === turma);

            return matchBusca && matchRole && matchStatus && matchTurma;
        });

        this.paginaAtualUsuario = 1;
        this.atualizarTabelaUsuarios();
    },

    // ============================================================================
    // ✅ LIMPAR FILTROS
    // ============================================================================
    limparFiltrosUsuarios() {
        this.filtros = { role: 'todos', status: 'todos', turma: 'todas', search: '' };

        // Limpa os campos no DOM antes de recarregar
        const busca = document.getElementById('buscaUsuario');
        const role = document.getElementById('filtroRole');
        const status = document.getElementById('filtroStatus');
        const turma = document.getElementById('filtroTurma');

        if (busca) busca.value = '';
        if (role) role.value = 'todos';
        if (status) status.value = 'todos';
        if (turma) turma.value = 'todas';

        this.carregarUsuarios(1, { preservarInput: true });
    },

    novoUsuario() { this.abrirModalUsuario(); },

    // ============ EDITAR USUÁRIO (VERSÃO CORRIGIDA - BUSCA DADOS ATUALIZADOS) ============
    async editarUsuario(usuarioId) {
        console.log('✏️ Admin editando usuário:', usuarioId);

        try {
            this.showToast('🔄 Carregando dados do usuário...', 'info');

            const token = localStorage.getItem('auth_token');

            // 🔥 BUSCAR DADOS ATUALIZADOS DIRETAMENTE DO BANCO
            const response = await fetch(`/api/admin/usuarios/${usuarioId}`, {
                headers: { 'Authorization': `Bearer ${token}` }
            });

            const data = await response.json();

            if (!data.success) {
                throw new Error(data.error || 'Erro ao carregar usuário');
            }

            const usuario = data.user;

            console.log('📋 Dados atualizados do usuário:', usuario);

            // Abrir modal com os dados atualizados
            this.abrirModalUsuario(usuarioId);

        } catch (error) {
            console.error('❌ Erro ao editar usuário:', error);
            this.showToast('❌ ' + error.message, 'error');
        }
    },
};