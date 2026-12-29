// ============================================================================
// MÓDULO ONESIGNAL (ADMIN)
// Arquivo: frontend/js/admin/onesignal-admin.js
// ============================================================================
(function () {
    'use strict';

    const TIPOS = { 0: 'iOS', 1: 'Android', 2: 'Amazon', 3: 'Windows Phone', 4: 'Chrome', 5: 'Firefox',
        6: 'Safari', 7: 'Edge', 8: 'Opera', 9: 'macOS', 10: 'Windows' };

    const esc = v => String(v ?? '').replace(/[&<>"']/g, c =>
        ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

    async function api(url, metodo = 'GET', corpo) {
        const resp = await fetch(url, {
            method: metodo,
            headers: {
                'Authorization': `Bearer ${localStorage.getItem('auth_token')}`,
                ...(corpo && { 'Content-Type': 'application/json' })
            },
            ...(corpo && { body: JSON.stringify(corpo) })
        });
        const data = await resp.json().catch(() => ({}));
        if (!resp.ok || data.success === false) throw new Error(data.error || `Erro HTTP ${resp.status}`);
        return data;
    }

    const CSS = `
    .os{max-width:1400px;margin:0 auto;padding:24px;color:#1f2937}
    .os-top{display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:16px;margin-bottom:20px}
    .os-top h1{font-size:22px;margin:0 0 4px}
    .os-sub{margin:0;font-size:13px;color:#6b7280}
    .os-acoes,.os-filtros,.os-rodape,.os-icones{display:flex;gap:8px;align-items:center;flex-wrap:wrap}
    .os-btn{border:1px solid #d1d5db;background:#fff;color:#374151;border-radius:8px;padding:9px 14px;font-size:13px;font-weight:600;cursor:pointer;display:inline-flex;gap:8px;align-items:center}
    .os-btn:hover{background:#f9fafb}
    .os-btn.primario{background:#c13b3b;border-color:#c13b3b;color:#fff}
    .os-btn:disabled{opacity:.55;cursor:default}
    .os-resumo{display:grid;grid-template-columns:repeat(4,1fr);background:#fff;border:1px solid #e5e7eb;border-radius:12px;margin-bottom:16px;overflow:hidden}
    .os-resumo button{background:none;border:0;border-right:1px solid #e5e7eb;text-align:left;padding:16px 20px;cursor:pointer}
    .os-resumo button:hover{background:#f9fafb}
    .os-resumo strong{display:block;font-size:24px;font-variant-numeric:tabular-nums;color:#111827}
    .os-resumo span{font-size:12px;color:#6b7280}
    .os-painel{background:#fff;border:1px solid #e5e7eb;border-radius:12px;overflow:hidden}
    .os-filtros{padding:14px 16px;border-bottom:1px solid #e5e7eb}
    .os-campo{width:100%;box-sizing:border-box;border:1px solid #d1d5db;border-radius:8px;padding:9px 12px;font:inherit;font-size:14px;background:#fff}
    .os-campo:focus{outline:2px solid #c13b3b;outline-offset:1px}
    .os-filtros .os-campo{width:auto}
    .os-filtros input.os-campo{flex:1;min-width:220px}
    .os-rolagem{overflow-x:auto;transition:opacity .2s}
    .os-tabela{width:100%;border-collapse:collapse;font-size:13px}
    .os-tabela th{text-align:left;padding:10px 16px;font-weight:600;color:#6b7280;background:#f9fafb;white-space:nowrap}
    .os-tabela td{padding:12px 16px;border-top:1px solid #f0f1f3;vertical-align:middle}
    .os-tabela small{display:block;color:#6b7280;font-size:12px}
    .os-tag{display:inline-block;padding:3px 10px;border-radius:20px;font-size:12px;font-weight:600;background:#f3f4f6;color:#4b5563;white-space:nowrap}
    .os-tag.ok{background:#dcfce7;color:#166534}
    .os-icones{flex-wrap:nowrap;gap:2px}
    .os-icone{width:32px;height:32px;border:0;border-radius:6px;background:none;color:#6b7280;cursor:pointer}
    .os-icone:hover{background:#f3f4f6;color:#c13b3b}
    .os-rodape{justify-content:space-between;padding:12px 16px;border-top:1px solid #e5e7eb;font-size:13px;color:#6b7280}
    .os-vazio{text-align:center;padding:48px 16px!important;color:#6b7280}
    .os-form{padding:20px;display:grid;gap:14px}
    .os-form label{display:grid;gap:6px;font-size:13px;font-weight:600;color:#374151}
    .os-linha{display:flex;gap:8px;align-items:center}
    .os-fundo{position:fixed;inset:0;background:rgba(17,24,39,.55);display:flex;align-items:center;justify-content:center;z-index:100000;padding:16px}
    .os-caixa{background:#fff;color:#1f2937;border-radius:12px;width:100%;max-width:440px;padding:24px;display:grid;gap:14px}
    .os-caixa h3,.os-caixa p{margin:0}
    .os-barra{height:8px;background:#e5e7eb;border-radius:8px;overflow:hidden}
    .os-barra div{height:100%;width:0;background:#c13b3b;transition:width .25s}
    .os-caixa .os-btn{justify-self:end}
    @media(max-width:700px){.os{padding:12px}.os-resumo{grid-template-columns:1fr 1fr}}
    `;

    const OneSignalAdminModule = {

    getRoleLabelVincular(role) {
        const labels = {
            'aluno': 'Aluno',
            'professor': 'Professor',
            'admin': 'Admin',
            'super_admin': 'Super Admin',
            'setor_pedagogico': 'Setor Pedagógico',
            'coordenacao_patio': 'Coord. Pátio',
            'cozinha': 'Cozinha',
            'gestao_geral': 'Gestão Geral',
            'enfermaria': 'Enfermaria',
            'supervisao': 'Supervisão',
            'psicologia': 'Psicologia',
            'assistente-social': 'Assist. Social',
            'protagonismo': 'Protagonismo',
            'biblioteca': 'Biblioteca',
            'secretaria': 'Secretaria',
            'gestao-adm': 'Gestão ADM',
            'recepcao': 'Recepção',
        };
        return labels[role] || role;
    },

    async vincularDispositivo(playerId) {
        const usuarioId = document.getElementById('selectUsuarioVinculo')?.value;
        
        if (!usuarioId) {
            this.showToast('❌ Selecione um usuário', 'error');
            return;
        }
        
        try {
            this.showToast('🔄 Vinculando dispositivo...', 'info');
            
            const token = localStorage.getItem('auth_token');
            
            // Buscar nome do admin para a notificação
            const adminResponse = await fetch('/api/auth/me', {
                headers: { 'Authorization': `Bearer ${token}` }
            });
            const adminData = await adminResponse.json();
            const adminNome = adminData.user?.nome || 'Administrador';
            
            const response = await fetch('/api/admin/onesignal/vincular', {
                method: 'POST',
                headers: {
                    'Authorization': `Bearer ${token}`,
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({ playerId, usuarioId })
            });
            
            const data = await response.json();
            
            if (data.success) {
                this.showToast('✅ Dispositivo vinculado com sucesso!', 'success');
                
                // Notificar usuário
                await fetch('/api/notificacoes', {
                    method: 'POST',
                    headers: {
                        'Authorization': `Bearer ${token}`,
                        'Content-Type': 'application/json'
                    },
                    body: JSON.stringify({
                        usuarioId: usuarioId,
                        tipo: 'sistema',
                        titulo: '📱 Dispositivo Vinculado',
                        mensagem: `Seu dispositivo foi vinculado ao sistema pelo administrador ${adminNome}.`,
                        icone: '📱',
                        cor: '#10b981',
                        link: '/perfil',
                        prioridade: 2,
                        dados: {
                            provaId: null,
                            tipo: 'vinculo_onesignal'
                        }
                    })
                });
                
                this.closeModal();
                await this.atualizarOneSignal();
            } else {
                throw new Error(data.error || 'Erro ao vincular');
            }
            
        } catch (error) {
            console.error('❌ Erro:', error);
            this.showToast('❌ ' + error.message, 'error');
        }
    },

    async verificarVinculoPlayerId(tentativa = 1) {
        const MAX_TENTATIVAS = 15;
        const INTERVALO_MS = 2000;
        
        try {
            const playerId = localStorage.getItem('onesignal_player_id');
            
            // Se não tem playerId, tenta de novo (silenciosamente)
            if (!playerId) {
                if (tentativa < MAX_TENTATIVAS) {
                    setTimeout(() => this.verificarVinculoPlayerId(tentativa + 1), INTERVALO_MS);
                    return;
                }
                
                // Só avisa uma vez, no final
                console.log(`⚠️ [Vínculo] PlayerId não apareceu após ${MAX_TENTATIVAS} tentativas.`);
                return;
            }
            
            // Achou o playerId
            console.log(`✅ [Vínculo] PlayerId encontrado:`, playerId);
            
            const token = localStorage.getItem('auth_token');
            if (!token) return;
            
            // Verificar se já está vinculado
            try {
                const respVerificar = await fetch('/api/onesignal/verificar-vinculo', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ playerId })
                });
                
                const dataVerificar = await respVerificar.json();
                
                if (dataVerificar.success && dataVerificar.vinculado) {
                    console.log(`✅ [Vínculo] Já vinculado a ${dataVerificar.usuario.nome}`);
                    return;
                }
            } catch (err) {
                // Silencioso — tenta vincular mesmo assim
            }
            
            // Vincular
            const response = await fetch('/api/onesignal/vincular-kodular', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ playerId, token })
            });
            
            const data = await response.json();
            
            if (data.success) {
                console.log(`✅ [Vínculo] Dispositivo vinculado a ${data.usuario.nome}`);
                
                if (typeof this.showToast === 'function') {
                    this.showToast('📱 Dispositivo vinculado para notificações!', 'success');
                }
                
                sessionStorage.setItem('vinculo_realizado', 'true');
            } else {
                console.warn('⚠️ [Vínculo] Falha:', data.error);
            }
            
        } catch (error) {
            console.error('❌ [Vínculo] Erro:', error.message);
            
            if (tentativa < MAX_TENTATIVAS && !error.message?.includes('401')) {
                setTimeout(() => this.verificarVinculoPlayerId(tentativa + 1), INTERVALO_MS);
            }
        }
    },

    aplicarTemplate(tipo) {
        const tituloInput = document.getElementById('massaTitulo');
        const mensagemInput = document.getElementById('massaMensagem');
        
        const templates = {
            'manutencao': {
                titulo: '🔧 Manutenção Programada',
                mensagem: 'Informamos que o sistema passará por manutenção programada no dia XX/XX/XXXX das HH:MM às HH:MM. O sistema poderá ficar indisponível durante este período.'
            },
            'atualizacao': {
                titulo: '🚀 Nova Atualização',
                mensagem: 'O sistema foi atualizado com novas funcionalidades! Acesse para conferir as novidades.'
            },
            'lembrete': {
                titulo: '⏰ Lembrete Importante',
                mensagem: 'Lembramos que o prazo para entrega das atividades está se aproximando. Não deixe para última hora!'
            },
            'urgente': {
                titulo: '⚠️ AVISO URGENTE',
                mensagem: 'Comunicado importante a todos os usuários. Por favor, verifiquem suas pendências com urgência.'
            }
        };
        
        const template = templates[tipo];
        if (template) {
            tituloInput.value = template.titulo;
            mensagemInput.value = template.mensagem;
            this.showToast(`✅ Template "${template.titulo}" aplicado!`, 'success');
        }
    },

    async criarNotificacaoVinculo(usuarioId, playerId) {
        try {
            const token = localStorage.getItem('auth_token');
            await fetch('/api/notificacoes', {
                method: 'POST',
                headers: {
                    'Authorization': `Bearer ${token}`,
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({
                    usuarioId: usuarioId,
                    tipo: 'sistema',
                    titulo: '📱 Dispositivo Vinculado',
                    mensagem: 'Seu dispositivo foi vinculado ao sistema com sucesso.',
                    icone: '📱',
                    cor: '#10b981',
                    link: '/perfil',
                    prioridade: 2,
                    dados: {
                        provaId: null,
                        tipo: 'vinculo_onesignal'
                    }
                })
            });
        } catch (error) {
            console.error('❌ Erro ao notificar vínculo:', error);
        }
    },

    async criarNotificacaoDesvinculo(usuarioId, playerId) {
        try {
            const token = localStorage.getItem('auth_token');
            await fetch('/api/notificacoes', {
                method: 'POST',
                headers: {
                    'Authorization': `Bearer ${token}`,
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({
                    usuarioId: usuarioId,
                    tipo: 'sistema',
                    titulo: '📱 Dispositivo Desvinculado',
                    mensagem: 'Seu dispositivo foi desvinculado do sistema.',
                    icone: '📱',
                    cor: '#ef4444',
                    link: '/perfil',
                    prioridade: 2,
                    dados: {
                        provaId: null,
                        tipo: 'desvinculo_onesignal'
                    }
                })
            });
        } catch (error) {
            console.error('❌ Erro ao notificar desvínculo:', error);
        }
    },

    injetarEstilosOneSignal() {
        if (document.getElementById('os-estilos')) return;
        const style = document.createElement('style');
        style.id = 'os-estilos';
        style.textContent = CSS;
        document.head.appendChild(style);
    },

    getTipoDispositivo(tipo) {
        return TIPOS[tipo] || `Desconhecido (${tipo})`;
    },

    async buscarDadosOneSignal() {
        const data = await api('/api/admin/onesignal/dispositivos?limit=300');
        this.onesignalDispositivos = data.dispositivos || [];
        const total = data.estatisticas?.total ?? this.onesignalDispositivos.length;
        const semana = Date.now() / 1000 - 7 * 86400;
        this.onesignalEstatisticas = {
            ...data.estatisticas,
            total,
            vinculados: data.estatisticas?.vinculados ?? this.onesignalDispositivos.filter(d => d.status === 'vinculado').length,
            naoVinculados: data.estatisticas?.naoVinculados ?? this.onesignalDispositivos.filter(d => d.status !== 'vinculado').length,
            ativos7dias: this.onesignalDispositivos.filter(d => d.lastActive > semana).length
        };
        this.onesignalSincronizadoEm = new Date();
    },

    async loadOneSignal() {
        this.injetarEstilosOneSignal();
        const area = document.getElementById('contentArea');
        area.innerHTML = `<div class="os"><p class="os-sub">Carregando dispositivos…</p></div>`;
        try {
            await this.buscarDadosOneSignal();
            this.paginaAtualOneSignal = 1;
            this.itensPorPaginaOneSignal = this.itensPorPaginaOneSignal || 25;
            area.innerHTML = this.renderOneSignal();
            this.filtrarOneSignal();
        } catch (error) {
            console.error('❌ Erro ao carregar OneSignal:', error);
            area.innerHTML = this.renderOneSignalErro(error.message);
        }
    },

    // Sincroniza sem recriar a tela: mantém filtros e página
    async atualizarOneSignal() {
        const botao = document.getElementById('osSincronizar');
        if (!botao) return this.loadOneSignal();
        if (botao.disabled) return;
        const rolagem = document.getElementById('osRolagem');
        const pagina = this.paginaAtualOneSignal;
        botao.disabled = true;
        botao.querySelector('span').textContent = 'Sincronizando…';
        rolagem.style.opacity = '.5';
        try {
            await this.buscarDadosOneSignal();
            this.atualizarResumoOneSignal();
            this.filtrarOneSignal();
            this.irParaPaginaOneSignal(pagina);
        } catch (error) {
            this.showToast(`Não foi possível sincronizar: ${error.message}`, 'error');
        } finally {
            botao.disabled = false;
            botao.querySelector('span').textContent = 'Sincronizar';
            rolagem.style.opacity = '1';
        }
    },

    atualizarResumoOneSignal() {
        const e = this.onesignalEstatisticas;
        document.getElementById('osResumo').innerHTML = [
            ['todos', e.total, 'Dispositivos'],
            ['vinculados', e.vinculados, 'Vinculados'],
            ['nao_vinculados', e.naoVinculados, 'Sem vínculo'],
            ['todos', e.ativos7dias, 'Ativos nos últimos 7 dias']
        ].map(([f, n, rotulo]) => `<button onclick="admin.filtrarOneSignalPor('${f}')"><strong>${n}</strong><span>${rotulo}</span></button>`).join('');
        document.getElementById('osQuando').textContent =
            `Atualizado às ${this.onesignalSincronizadoEm.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}`;
    },

    renderOneSignal() {
        setTimeout(() => this.atualizarResumoOneSignal(), 0);
        const tipos = Object.entries(TIPOS).map(([v, n]) => `<option value="${v}">${n}</option>`).join('');
        return `
        <div class="os">
            <div class="os-top">
                <div><h1>Notificações push</h1><p class="os-sub">Dispositivos do OneSignal. <span id="osQuando"></span></p></div>
                <div class="os-acoes">
                    <button class="os-btn" id="osSincronizar" onclick="admin.atualizarOneSignal()"><i class="fas fa-sync-alt"></i><span>Sincronizar</span></button>
                    <button class="os-btn" onclick="admin.abrirModalAtualizacaoApp()"><i class="fas fa-mobile-alt"></i>Atualização do app</button>
                    <button class="os-btn" onclick="admin.executarSolicitacaoVinculoMassa()"><i class="fas fa-link"></i>Pedir vínculo</button>
                    <button class="os-btn primario" onclick="admin.abrirModalEnvioMassa()"><i class="fas fa-paper-plane"></i>Nova notificação</button>
                </div>
            </div>
            <div class="os-resumo" id="osResumo"></div>
            <div class="os-painel">
                <div class="os-filtros">
                    <input class="os-campo" id="searchOneSignal" type="search" placeholder="Buscar por nome, e-mail ou Player ID" aria-label="Buscar" oninput="admin.filtrarOneSignal()">
                    <select class="os-campo" id="filterVinculo" aria-label="Vínculo" onchange="admin.filtrarOneSignal()">
                        <option value="todos">Todos os vínculos</option><option value="vinculados">Vinculados</option><option value="nao_vinculados">Sem vínculo</option>
                    </select>
                    <select class="os-campo" id="filterTipo" aria-label="Plataforma" onchange="admin.filtrarOneSignal()">
                        <option value="todos">Todas as plataformas</option>${tipos}
                    </select>
                    <button class="os-btn" onclick="admin.limparFiltrosOneSignal()">Limpar filtros</button>
                </div>
                <div class="os-rolagem" id="osRolagem">
                    <table class="os-tabela">
                        <thead><tr><th>Usuário</th><th>Dispositivo</th><th>Player ID</th><th>Última atividade</th><th>Vínculo</th><th>Ações</th></tr></thead>
                        <tbody id="tabelaOneSignalBody"></tbody>
                    </table>
                </div>
                <div class="os-rodape">
                    <span id="itemsCounterOneSignal"></span>
                    <div class="os-acoes">
                        <select class="os-campo" style="width:auto" aria-label="Itens por página" onchange="admin.mudarItensPorPaginaOneSignal(this.value)">
                            ${[10, 25, 50, 100].map(n => `<option value="${n}" ${n === this.itensPorPaginaOneSignal ? 'selected' : ''}>${n} por página</option>`).join('')}
                        </select>
                        <button class="os-btn" id="btnAnteriorOneSignal" onclick="admin.paginaAnteriorOneSignal()">Anterior</button>
                        <span id="pageInfoOneSignal"></span>
                        <button class="os-btn" id="btnProximaOneSignal" onclick="admin.proximaPaginaOneSignal()">Próxima</button>
                    </div>
                </div>
            </div>
        </div>`;
    },

    renderizarTabelaOneSignal() {
        const tbody = document.getElementById('tabelaOneSignalBody');
        if (!tbody) return;
        const inicio = (this.paginaAtualOneSignal - 1) * this.itensPorPaginaOneSignal;
        const itens = this.onesignalFiltrados.slice(inicio, inicio + this.itensPorPaginaOneSignal);
        const botao = (acao, id, icone, titulo) =>
            `<button class="os-icone" onclick="admin.${acao}('${esc(id)}')" title="${titulo}" aria-label="${titulo}"><i class="fas fa-${icone}"></i></button>`;

        tbody.innerHTML = itens.map(d => {
            const u = d.usuario;
            const vinculado = d.status === 'vinculado';
            const quando = d.lastActive
                ? new Date(d.lastActive * 1000).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })
                : 'Nunca';
            return `<tr>
                <td>${u ? `<strong>${esc(u.nome || 'Sem nome')}</strong><small>${esc(u.email)} (${esc(this.getRoleLabelVincular(u.role))})</small>` : '<small>Ninguém vinculado</small>'}</td>
                <td>${esc(this.getTipoDispositivo(d.deviceType))}<small>${esc([d.deviceModel, d.deviceOs].filter(Boolean).join(', '))}</small></td>
                <td><code title="${esc(d.playerId)}">${esc(d.playerId.substring(0, 8))}…</code></td>
                <td>${quando}<small>${d.sessionCount || 0} sessões</small></td>
                <td><span class="os-tag ${vinculado ? 'ok' : ''}">${vinculado ? 'Vinculado' : 'Sem vínculo'}</span></td>
                <td><div class="os-icones">
                    ${botao('enviarPushOneSignal', d.playerId, 'paper-plane', 'Enviar notificação')}
                    ${botao('editarDispositivo', d.playerId, 'tags', 'Editar tags')}
                    ${vinculado ? botao('desvincularDispositivo', d.playerId, 'unlink', 'Desvincular') : botao('abrirModalVincular', d.playerId, 'link', 'Vincular a um usuário')}
                    ${botao('apagarDispositivo', d.playerId, 'trash', 'Apagar do OneSignal')}
                </div></td>
            </tr>`;
        }).join('') || `<tr><td colspan="6" class="os-vazio">Nenhum dispositivo encontrado. Ajuste a busca ou limpe os filtros.</td></tr>`;
        this.atualizarPaginacaoOneSignal();
    },

    filtrarOneSignal() {
        const termo = (document.getElementById('searchOneSignal')?.value || '').trim().toLowerCase();
        const vinculo = document.getElementById('filterVinculo')?.value || 'todos';
        const tipo = document.getElementById('filterTipo')?.value || 'todos';
        this.onesignalFiltrados = this.onesignalDispositivos.filter(d =>
            (!termo || [d.playerId, d.identifier, d.usuario?.nome, d.usuario?.email].some(v => v?.toLowerCase().includes(termo))) &&
            (vinculo === 'todos' || (vinculo === 'vinculados') === (d.status === 'vinculado')) &&
            (tipo === 'todos' || String(d.deviceType) === tipo));
        this.paginaAtualOneSignal = 1;
        this.renderizarTabelaOneSignal();
    },

    filtrarOneSignalPor(tipo) {
        document.getElementById('filterVinculo').value = tipo;
        this.filtrarOneSignal();
    },

    limparFiltrosOneSignal() {
        document.getElementById('searchOneSignal').value = '';
        document.getElementById('filterTipo').value = 'todos';
        this.filtrarOneSignalPor('todos');
    },

    totalPaginasOneSignal() {
        return Math.max(1, Math.ceil(this.onesignalFiltrados.length / this.itensPorPaginaOneSignal));
    },

    atualizarPaginacaoOneSignal() {
        const total = this.onesignalFiltrados.length, p = this.paginaAtualOneSignal, n = this.itensPorPaginaOneSignal;
        document.getElementById('itemsCounterOneSignal').textContent =
            total ? `${(p - 1) * n + 1}–${Math.min(p * n, total)} de ${total}` : '0 registros';
        document.getElementById('pageInfoOneSignal').textContent = `${p} / ${this.totalPaginasOneSignal()}`;
        document.getElementById('btnAnteriorOneSignal').disabled = p <= 1;
        document.getElementById('btnProximaOneSignal').disabled = p >= this.totalPaginasOneSignal();
    },

    irParaPaginaOneSignal(pagina) {
        this.paginaAtualOneSignal = Math.min(Math.max(1, pagina), this.totalPaginasOneSignal());
        this.renderizarTabelaOneSignal();
    },
    paginaAnteriorOneSignal() { this.irParaPaginaOneSignal(this.paginaAtualOneSignal - 1); },
    proximaPaginaOneSignal() { this.irParaPaginaOneSignal(this.paginaAtualOneSignal + 1); },
    mudarItensPorPaginaOneSignal(q) {
        this.itensPorPaginaOneSignal = parseInt(q, 10);
        this.irParaPaginaOneSignal(1);
    },

    abrirModalOneSignal(titulo, html, opcoes) {
        this.injetarEstilosOneSignal();
        document.getElementById('modalBody').innerHTML = html;
        document.getElementById('modalTitle').textContent = titulo;
        this.configurarModal(opcoes);
        this.openModal();
    },

    // ---------- Vínculo ----------
    async abrirModalVincular(playerId) {
        try {
            const data = await api('/api/admin/usuarios?limit=2000');
            this.usuariosParaVincular = data.usuarios || [];
            this.roleFiltroVincular = 'todos';
            const contagem = {};
            this.usuariosParaVincular.forEach(u => contagem[u.role] = (contagem[u.role] || 0) + 1);
            this.abrirModalOneSignal('Vincular dispositivo', `
                <div class="os-form">
                    <label>Perfil<select class="os-campo" onchange="admin.filtrarVincularPorRole(this.value)">
                        <option value="todos">Todos (${this.usuariosParaVincular.length})</option>
                        ${Object.entries(contagem).map(([r, n]) => `<option value="${esc(r)}">${esc(this.getRoleLabelVincular(r))} (${n})</option>`).join('')}
                    </select></label>
                    <label>Buscar<input class="os-campo" id="buscaUsuarioVincular" type="search" placeholder="Nome ou e-mail" oninput="admin.filtrarVincularPorRole(admin.roleFiltroVincular)"></label>
                    <label><span><span id="contadorUsuariosVincular"></span> usuários</span><select class="os-campo" id="selectUsuarioVinculo" size="8"></select></label>
                    <p class="os-sub">O usuário receberá um aviso no sistema.</p>
                </div>`, { saveText: 'Vincular', onSave: () => this.vincularDispositivo(playerId) });
            this.filtrarVincularPorRole('todos');
        } catch (error) {
            this.showToast(error.message, 'error');
        }
    },

    filtrarVincularPorRole(role) {
        this.roleFiltroVincular = role;
        const termo = (document.getElementById('buscaUsuarioVincular')?.value || '').toLowerCase();
        const lista = this.usuariosParaVincular.filter(u =>
            (role === 'todos' || u.role === role) && `${u.nome} ${u.email}`.toLowerCase().includes(termo));
        document.getElementById('selectUsuarioVinculo').innerHTML = lista.map(u =>
            `<option value="${esc(u._id)}">${esc(u.nome)} (${esc(u.email)})</option>`).join('');
        document.getElementById('contadorUsuariosVincular').textContent = lista.length;
    },

    async desvincularDispositivo(playerId) {
        const usuario = this.onesignalDispositivos.find(d => d.playerId === playerId)?.usuario;
        if (!await this.confirmar('Desvincular dispositivo',
            `Desvincular o dispositivo de <strong>${esc(usuario?.nome)}</strong>? Ele continua no OneSignal.`)) return;
        try {
            await api(`/api/admin/onesignal/desvincular/${playerId}`, 'POST');
            if (usuario?.id) await this.criarNotificacaoDesvinculo(usuario.id, playerId);
            this.showToast('Dispositivo desvinculado', 'success');
            await this.atualizarOneSignal();
        } catch (error) {
            this.showToast(error.message, 'error');
        }
    },

    async apagarDispositivo(playerId) {
        if (!await this.confirmar('Apagar dispositivo',
            'Apagar este dispositivo do OneSignal? Esta ação não pode ser desfeita.')) return;
        try {
            await api(`/api/admin/onesignal/dispositivo/${playerId}`, 'DELETE');
            this.showToast('Dispositivo apagado', 'success');
            await this.atualizarOneSignal();
        } catch (error) {
            this.showToast(error.message, 'error');
        }
    },

    // ---------- Tags ----------
    editarDispositivo(playerId) {
        const d = this.onesignalDispositivos.find(x => x.playerId === playerId);
        this.abrirModalOneSignal('Editar tags', `
            <div class="os-form">
                <p class="os-sub">${esc(this.getTipoDispositivo(d.deviceType))}, ${esc(d.deviceModel || 'modelo desconhecido')}<br><code>${esc(d.playerId)}</code></p>
                <div id="tags-container" class="os-form" style="padding:0"></div>
                <button type="button" class="os-btn" onclick="admin.adicionarTag()"><i class="fas fa-plus"></i>Adicionar tag</button>
            </div>`, { saveText: 'Salvar tags', onSave: () => this.salvarEdicaoDispositivo(playerId) });
        this.inicializarTags(d.tags || {});
    },

    inicializarTags(tags) {
        this.tagCount = 0;
        document.getElementById('tags-container').innerHTML = '';
        const pares = Object.entries(tags);
        (pares.length ? pares : [['', '']]).forEach(([c, v]) => this.adicionarTag(c, v));
    },

    renderTagInput(index, chave = '', valor = '') {
        return `<div class="os-linha tag-item" data-index="${index}">
            <input class="os-campo tag-chave" value="${esc(chave)}" placeholder="Chave (ex.: turma)">
            <input class="os-campo tag-valor" value="${esc(valor)}" placeholder="Valor (ex.: 3A)">
            <button type="button" class="os-icone" onclick="admin.removerTag(${index})" aria-label="Remover tag"><i class="fas fa-trash"></i></button>
        </div>`;
    },

    adicionarTag(chave = '', valor = '') {
        document.getElementById('tags-container')
            .insertAdjacentHTML('beforeend', this.renderTagInput(++this.tagCount, chave, valor));
    },

    removerTag(index) {
        document.querySelector(`.tag-item[data-index="${index}"]`)?.remove();
    },

    async salvarEdicaoDispositivo(playerId) {
        const d = this.onesignalDispositivos.find(x => x.playerId === playerId);
        // O OneSignal só remove uma tag quando ela é enviada com valor vazio
        const tags = Object.fromEntries(Object.keys(d.tags || {}).map(k => [k, '']));
        document.querySelectorAll('.tag-item').forEach(item => {
            const chave = item.querySelector('.tag-chave').value.trim();
            const valor = item.querySelector('.tag-valor').value.trim();
            if (chave && valor) tags[chave] = valor;
        });
        try {
            await api(`/api/admin/onesignal/dispositivo/${playerId}`, 'PUT', { tags, identifier: d.identifier });
            this.showToast('Tags salvas', 'success');
            this.closeModal();
            await this.atualizarOneSignal();
        } catch (error) {
            this.showToast(error.message, 'error');
        }
    },

    // ---------- Atualização do app Android ----------
    async abrirModalAtualizacaoApp() {
        try {
            const { app } = await api('/api/app/versao/admin');
            const quando = d => d ? new Date(d).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' }) : 'nunca';
            const aviso = app?.ultimoAviso;
            this.abrirModalOneSignal('Atualização do app', `<div class="os-form">
                <p class="os-sub">${app?.versao ? `Versão publicada: <strong>${esc(app.versao)}</strong>` : 'Nenhuma versão publicada ainda.'}
                ${aviso ? `<br>Último aviso (${esc(aviso.versao)}, ${quando(aviso.em)}): ${aviso.push} push e ${aviso.internas} notificações internas. ${esc(aviso.erros?.join(' | '))}` : ''}
                ${app?.automatico ? `<br>Última verificação do Drive: ${quando(app.ultimaVerificacao)}. ${esc(app.erro)}` : ''}</p>
                <label class="os-linha"><input type="checkbox" id="appAutomatico" ${app?.automatico ? 'checked' : ''}>Detectar automaticamente pelo APK do link</label>
                <label>Versão (deixe como está no modo automático)<input class="os-campo" id="appVersao" inputmode="decimal" placeholder="Ex.: 2.1" value="${esc(app?.versao)}"
                    oninput="document.getElementById('appAvisar').checked = this.value.trim() !== this.defaultValue"></label>
                <label>Link do APK no Drive<input class="os-campo" id="appLink" type="url" placeholder="https://drive.google.com/file/d/..." value="${esc(app?.link)}"></label>
                <label>O que mudou<textarea class="os-campo" id="appNovidades" rows="3" maxlength="500">${esc(app?.novidades)}</textarea></label>
                <label class="os-linha"><input type="checkbox" id="appObrigatoria" ${app?.obrigatoria ? 'checked' : ''}>Obrigatória (não mostra o botão "Depois")</label>
                <label class="os-linha"><input type="checkbox" id="appAvisar">Avisar os usuários agora (push e notificação interna)</label>
                ${app?.link ? '<button type="button" class="os-btn" onclick="admin.verificarApkAgora()"><i class="fas fa-search"></i>Verificar o Drive agora</button>' : ''}
            </div>`, { saveText: 'Salvar', onSave: () => this.publicarAtualizacaoApp() });
        } catch (error) {
            this.showToast(error.message, 'error');
        }
    },

    async publicarAtualizacaoApp() {
        const campo = id => document.getElementById(id);
        const dados = {
            versao: campo('appVersao').value.trim(),
            link: campo('appLink').value.trim(),
            novidades: campo('appNovidades').value.trim(),
            obrigatoria: campo('appObrigatoria').checked,
            automatico: campo('appAutomatico').checked,
            avisar: campo('appAvisar').checked
        };
        if (dados.avisar && !await this.confirmar('Avisar usuários',
            `Avisar agora todos os aparelhos Android sobre a versão <strong>${esc(dados.versao)}</strong>?`)) return;
        try {
            const { aviso } = await api('/api/app/versao', 'PUT', dados);
            this.closeModal();
            if (!aviso) return this.showToast('Atualização do app salva', 'success');
            this.showToast(`Aviso enviado: ${aviso.push} push e ${aviso.internas} internas. ${aviso.erros.join(' | ')}`,
                aviso.erros.length ? 'error' : 'success');
        } catch (error) {
            this.showToast(error.message, 'error');
        }
    },

    async verificarApkAgora() {
        try {
            this.showToast('Verificando o APK do link salvo…', 'info');
            const { resultado } = await api('/api/app/versao/verificar', 'POST');
            this.closeModal();
            this.showToast(resultado.mensagem, resultado.falhou ? 'error' : 'success');
        } catch (error) {
            this.showToast(error.message, 'error');
        }
    },

    // ---------- Envio ----------
    formularioEnvioOneSignal(extra = '') {
        return `<div class="os-form">${extra}
            <label>Título<input class="os-campo" id="massaTitulo" maxlength="80" placeholder="Ex.: Comunicado importante"></label>
            <label>Mensagem<textarea class="os-campo" id="massaMensagem" rows="4" placeholder="Escreva a mensagem"></textarea></label>
            <div class="os-acoes">${[['manutencao', 'Manutenção'], ['atualizacao', 'Atualização'], ['lembrete', 'Lembrete'], ['urgente', 'Urgente']]
                .map(([id, n]) => `<button type="button" class="os-btn" onclick="admin.aplicarTemplate('${id}')">${n}</button>`).join('')}</div>
        </div>`;
    },

    lerMensagemOneSignal() {
        const titulo = document.getElementById('massaTitulo').value.trim();
        const mensagem = document.getElementById('massaMensagem').value.trim();
        if (titulo && mensagem) return { titulo, mensagem };
        this.showToast('Preencha o título e a mensagem', 'error');
        return null;
    },

    // Janela de progresso própria: não depende do modal do painel
    async enviarComProgressoOneSignal(titulo, ids, tamanho, enviarGrupo) {
        this.injetarEstilosOneSignal();
        this.enviandoOneSignal = true;
        const fundo = document.createElement('div');
        fundo.className = 'os-fundo';
        fundo.innerHTML = `<div class="os-caixa" role="dialog" aria-modal="true" aria-label="${esc(titulo)}">
            <h3>${esc(titulo)}</h3>
            <div class="os-barra"><div></div></div>
            <p class="os-contagem" aria-live="polite"></p>
            <p class="os-sub">Não feche nem recarregue a página.</p>
            <button class="os-btn" disabled>Enviando…</button>
        </div>`;
        document.body.appendChild(fundo);
        const barra = fundo.querySelector('.os-barra div');
        const contagem = fundo.querySelector('.os-contagem');
        const botao = fundo.querySelector('button');
        let processados = 0, enviados = 0, falhas = 0, erro = '';
        const mostrar = () => {
            barra.style.width = `${processados / ids.length * 100}%`;
            contagem.textContent = `${processados} de ${ids.length}. Enviadas: ${enviados}. Falhas: ${falhas}.`;
        };
        mostrar();
        for (let i = 0; i < ids.length; i += tamanho) {
            const grupo = ids.slice(i, i + tamanho);
            try {
                const r = await enviarGrupo(grupo, i === 0);
                enviados += r.enviados || 0;
                falhas += r.erros || 0;
            } catch (e) {
                falhas += grupo.length;
                erro = e.message;
            }
            processados += grupo.length;
            mostrar();
        }
        this.enviandoOneSignal = false;
        fundo.querySelector('h3').textContent = falhas ? 'Envio concluído com falhas' : 'Envio concluído';
        fundo.querySelector('.os-sub').textContent = erro;
        botao.textContent = 'Fechar';
        botao.disabled = false;
        botao.onclick = () => fundo.remove();
    },

    // ---------- Nova notificação ----------
    destinatariosOneSignal(segmento) {
        const semana = Date.now() / 1000 - 7 * 86400;
        return this.onesignalDispositivos.filter(d =>
            segmento === 'ativos' ? d.lastActive > semana :
            segmento === 'vinculados' ? d.status === 'vinculado' : true);
    },

    enviarPushOneSignal(playerId) {
        this.abrirModalEnvioMassa(playerId);
    },

    abrirModalEnvioMassa(playerId) {
        const opcao = (v, n) => `<option value="${v}">${n} (${this.destinatariosOneSignal(v).length})</option>`;
        this.abrirModalOneSignal('Nova notificação', this.formularioEnvioOneSignal(`
            <label>Enviar para<select class="os-campo" id="massaSegmento" onchange="document.getElementById('massaIndividual').hidden = this.value !== 'individual'">
                ${opcao('todos', 'Todos os dispositivos')}${opcao('ativos', 'Ativos nos últimos 7 dias')}${opcao('vinculados', 'Somente vinculados')}
                <option value="individual">Uma pessoa ou dispositivo</option>
            </select></label>
            <div id="massaIndividual" class="os-form" style="padding:0" hidden>
                <input class="os-campo" type="search" placeholder="Buscar por nome, e-mail ou Player ID" aria-label="Buscar destinatário" oninput="admin.listarDestinatariosOneSignal(this.value)">
                <select class="os-campo" id="massaDestino" size="6" aria-label="Destinatário"></select>
            </div>`), { saveText: 'Enviar notificação', onSave: () => this.enviarNotificacaoEmMassa() });
        this.listarDestinatariosOneSignal('');
        if (typeof playerId === 'string') {
            document.getElementById('massaSegmento').value = 'individual';
            document.getElementById('massaIndividual').hidden = false;
            document.getElementById('massaDestino').value = playerId;
        }
    },

    listarDestinatariosOneSignal(busca) {
        const termo = busca.trim().toLowerCase();
        document.getElementById('massaDestino').innerHTML = this.onesignalDispositivos
            .filter(d => [d.playerId, d.usuario?.nome, d.usuario?.email].some(v => v?.toLowerCase().includes(termo)))
            .map(d => `<option value="${esc(d.playerId)}">${esc(d.usuario?.nome || 'Sem vínculo')} (${esc(this.getTipoDispositivo(d.deviceType))}, ${esc(d.playerId.substring(0, 8))})</option>`)
            .join('');
    },

    async enviarNotificacaoEmMassa() {
        const texto = this.lerMensagemOneSignal();
        if (!texto || this.enviandoOneSignal) return;
        const segmento = document.getElementById('massaSegmento').value;
        const destino = document.getElementById('massaDestino').value;
        const ids = segmento === 'individual'
            ? (destino ? [destino] : [])
            : this.destinatariosOneSignal(segmento).map(d => d.playerId);
        if (!ids.length) return this.showToast('Escolha pelo menos um destinatário', 'error');
        if (ids.length > 1 && !await this.confirmar('Confirmar envio',
            `Enviar <strong>${esc(texto.titulo)}</strong> para ${ids.length} dispositivos?`)) return;
        this.closeModal();
        await this.enviarComProgressoOneSignal('Enviando notificação', ids, Math.ceil(ids.length / 20),
            playerIds => api('/api/admin/onesignal/enviar-massa', 'POST',
                { ...texto, playerIds, dados: { tipo: 'notificacao_admin' } }));
    },

    async executarSolicitacaoVinculoMassa() {
        const ids = this.onesignalDispositivos.filter(d => d.status !== 'vinculado').map(d => d.playerId);
        if (!ids.length) return this.showToast('Todos os dispositivos já estão vinculados', 'success');
        if (this.enviandoOneSignal || !await this.confirmar('Pedir vínculo',
            `Enviar a ${ids.length} dispositivo(s) sem vínculo uma notificação com o link? Os usuários ativos sem vínculo também receberão um aviso dentro do sistema.`)) return;
        this.closeModal();
        await this.enviarComProgressoOneSignal('Pedindo vínculo', ids, 3,
            (playerIds, primeiro) => api('/api/admin/onesignal/solicitar-vinculo-massa', 'POST',
                { playerIds, avisar: primeiro }));
        await this.atualizarOneSignal();
    },

    async verDetalhesUsuario(usuarioId) {
        try {
            const { user: u } = await api(`/api/admin/usuarios/${usuarioId}`);
            this.abrirModalOneSignal('Detalhes do usuário', `<div class="os-form">
                ${[['Nome', u.nome], ['E-mail', u.email], ['Perfil', this.getRoleLabelVincular(u.role)], ['Matrícula', u.matricula],
                   ['Turma', u.turma], ['Status', u.ativo ? 'Ativo' : 'Inativo'], ['Player ID', u.onesignalPlayerId]]
                    .map(([k, v]) => `<div><strong>${k}:</strong> ${esc(v || '—')}</div>`).join('')}
            </div>`, { hideSave: true });
        } catch (error) {
            this.showToast(error.message, 'error');
        }
    },

    renderOneSignalErro(mensagem) {
        return `<div class="os"><div class="os-painel os-vazio">
            <h3>Não foi possível carregar os dispositivos</h3><p>${esc(mensagem)}</p>
            <button class="os-btn primario" onclick="admin.loadOneSignal()">Tentar novamente</button>
        </div></div>`;
    }
    };

    // ========== ANEXAR AO ADMIN ==========
    let tentativas = 0;
    (function anexar() {
        if (window.admin) Object.assign(window.admin, OneSignalAdminModule);
        else if (++tentativas <= 20) setTimeout(anexar, 100);
    })();
})();