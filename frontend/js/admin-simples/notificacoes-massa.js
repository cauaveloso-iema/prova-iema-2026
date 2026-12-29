// frontend/js/admin-simples/notificacoes-massa.js (extraído de admin-simples.js)
// Métodos da classe AdminSimples. São acoplados à classe pelo admin-simples.js,
// por isso este arquivo precisa ser carregado ANTES dele.
'use strict';

window.__adminSimplesMixins = window.__adminSimplesMixins || {};
window.__adminSimplesMixins['notificacoes-massa'] = {
    // ============================================================================
    // 📢 ENVIO DE NOTIFICAÇÕES EM MASSA
    // ============================================================================
    // Chamado pelo onclick do admin-simples.html
    abrirMenuEnvioNotificacao() {
        return this.abrirModalEnvioNotificacao();
    },

    async abrirModalEnvioNotificacao() {
        console.log('📢 Abrindo modal de envio de notificação...');

        const modalBody = document.getElementById('modalBody');
        const modalTitle = document.getElementById('modalTitle');
        const modalSaveBtn = document.getElementById('modalSaveBtn');

        if (!modalBody || !modalTitle || !modalSaveBtn) {
            console.error('❌ Elementos do modal não encontrados');
            return;
        }

        // 🔥 Abre com callback ISOLADO
        this.abrirModal(
            '<i class="fas fa-paper-plane"></i> Enviar Notificação',
            `<div style="text-align:center;padding:40px;">
                <div style="width:40px;height:40px;border:4px solid #f3f3f3;border-top:4px solid #4f46e5;
                            border-radius:50%;margin:0 auto 15px;animation:spin 1s linear infinite;"></div>
                <p style="color:#6b7280;">Carregando usuários...</p>
            </div>
            <style>@keyframes spin{0%{transform:rotate(0deg);}100%{transform:rotate(360deg);}}</style>`,
            false
        );

        modalSaveBtn.style.display = 'none';

        // Buscar todos os usuários
        let todosUsuarios = [];
        try {
            const token = localStorage.getItem('auth_token');
            const response = await fetch('/api/admin/usuarios?limit=2000&leve=1', {
                headers: { 'Authorization': `Bearer ${token}` }
            });

            const data = await response.json();

            if (data.success && data.usuarios) {
                todosUsuarios = data.usuarios;
                console.log(`✅ ${todosUsuarios.length} usuários carregados`);
            } else {
                throw new Error(data.error || 'Erro ao carregar usuários');
            }
        } catch (error) {
            console.error('❌ Erro:', error);
            modalBody.innerHTML = `
                <div style="text-align:center;padding:40px;color:#dc3545;">
                    <i class="fas fa-exclamation-triangle" style="font-size:48px;margin-bottom:15px;"></i>
                    <h3>Erro ao carregar usuários</h3>
                    <p>${error.message}</p>
                    <button onclick="adminSimples.abrirModalEnvioNotificacao()"
                        style="margin-top:15px;padding:10px 20px;background:#4f46e5;color:white;
                               border:none;border-radius:8px;cursor:pointer;">
                        <i class="fas fa-sync-alt"></i> Tentar novamente
                    </button>
                </div>
            `;
            return;
        }

        // Contagem por perfil
        const c = {
            todos: todosUsuarios.length,
            aluno: todosUsuarios.filter(u => u.role === 'aluno').length,
            professor: todosUsuarios.filter(u => u.role === 'professor').length,
            admin: todosUsuarios.filter(u => u.role === 'admin' || u.role === 'super_admin').length,
            super_admin: todosUsuarios.filter(u => u.role === 'super_admin').length,
            setor_pedagogico: todosUsuarios.filter(u => u.role === 'setor_pedagogico').length,
            coordenacao_patio: todosUsuarios.filter(u => u.role === 'coordenacao_patio').length,
            cozinha: todosUsuarios.filter(u => u.role === 'cozinha').length,
            gestao_geral: todosUsuarios.filter(u => u.role === 'gestao_geral').length,
            enfermaria: todosUsuarios.filter(u => u.role === 'enfermaria').length,
            supervisao: todosUsuarios.filter(u => u.role === 'supervisao').length,
            psicologia: todosUsuarios.filter(u => u.role === 'psicologia').length,
            'assistente-social': todosUsuarios.filter(u => u.role === 'assistente-social').length,
            protagonismo: todosUsuarios.filter(u => u.role === 'protagonismo').length,
            biblioteca: todosUsuarios.filter(u => u.role === 'biblioteca').length,
            secretaria: todosUsuarios.filter(u => u.role === 'secretaria').length,
            'gestao-adm': todosUsuarios.filter(u => u.role === 'gestao-adm').length,
            recepcao: todosUsuarios.filter(u => u.role === 'recepcao').length
        };

        // Estado
        this.usuariosParaNotificacao = todosUsuarios;
        this.usuariosSelecionados = new Set();
        this.tipoDestinatarioAtual = 'todos';
        this.filtroAtualNotificacao = '';
        this.roleFiltroNotificacao = 'todos';
        this.modoSelecaoIndividual = false;
        this.usuarioIndividualSelecionado = null;

        const html = `
            <div style="padding:20px;max-width:800px;">
                <!-- MODO -->
                <div style="margin-bottom:20px;background:#f8fafc;border-radius:12px;padding:5px;display:flex;gap:5px;">
                    <button type="button" id="modoTodosBtn" onclick="adminSimples.mudarModoNotificacao('todos')"
                        style="flex:1;padding:12px;border:none;border-radius:10px;cursor:pointer;font-weight:600;
                               font-size:14px;background:#4f46e5;color:white;display:flex;align-items:center;
                               justify-content:center;gap:8px;">
                        <i class="fas fa-users"></i> Enviar para Muitos
                    </button>
                    <button type="button" id="modoIndividualBtn" onclick="adminSimples.mudarModoNotificacao('individual')"
                        style="flex:1;padding:12px;border:none;border-radius:10px;cursor:pointer;font-weight:600;
                               font-size:14px;background:transparent;color:#6b7280;display:flex;align-items:center;
                               justify-content:center;gap:8px;">
                        <i class="fas fa-user"></i> Enviar para Um
                    </button>
                </div>

                <!-- INDIVIDUAL -->
                <div id="secaoSelecaoIndividual" style="display:none;margin-bottom:20px;">
                    <div style="background:linear-gradient(135deg,#4f46e5,#7c3aed);border-radius:12px;
                                padding:20px;color:white;">
                        <label style="display:block;margin-bottom:10px;font-weight:600;font-size:0.95rem;">
                            <i class="fas fa-search"></i> Buscar Usuário
                        </label>
                        <div style="position:relative;">
                            <input type="text" id="buscaUsuarioIndividual"
                                placeholder="Nome, email ou matrícula..."
                                style="width:100%;padding:14px 45px 14px 16px;border:none;border-radius:10px;
                                       font-size:14px;outline:none;box-sizing:border-box;"
                                oninput="adminSimples.buscarUsuarioIndividual(this.value)"
                                autocomplete="off">
                            <i class="fas fa-search" style="position:absolute;right:16px;top:50%;transform:translateY(-50%);
                                                          color:#9ca3af;font-size:16px;"></i>
                        </div>
                        <div id="resultadosBuscaIndividual" style="display:none;margin-top:10px;background:white;
                            border-radius:10px;max-height:250px;overflow-y:auto;box-shadow:0 4px 12px rgba(0,0,0,0.15);"></div>
                        <div id="usuarioIndividualSelecionado" style="display:none;margin-top:15px;
                            background:rgba(255,255,255,0.2);border-radius:10px;padding:15px;">
                            <div style="display:flex;align-items:center;gap:12px;">
                                <div id="avatarUsuarioSelecionado" style="width:50px;height:50px;background:white;
                                    border-radius:50%;display:flex;align-items:center;justify-content:center;
                                    font-weight:bold;color:#4f46e5;font-size:18px;flex-shrink:0;">?</div>
                                <div style="flex:1;min-width:0;">
                                    <div id="nomeUsuarioSelecionado" style="font-weight:600;font-size:15px;"></div>
                                    <div id="emailUsuarioSelecionado" style="font-size:12px;opacity:0.9;"></div>
                                    <div id="roleUsuarioSelecionado" style="font-size:11px;opacity:0.8;margin-top:2px;"></div>
                                </div>
                                <button type="button" onclick="adminSimples.limparSelecaoIndividual()"
                                    style="background:rgba(255,255,255,0.3);border:none;color:white;width:32px;
                                           height:32px;border-radius:50%;cursor:pointer;">
                                    <i class="fas fa-times"></i>
                                </button>
                            </div>
                        </div>
                    </div>
                </div>

                <!-- PERFIS EM MASSA -->
                <div id="secaoPerfisMassa" style="margin-bottom:20px;">
                    <label style="display:block;margin-bottom:10px;font-weight:600;font-size:0.9rem;color:#374151;">
                        <i class="fas fa-user-tag" style="color:#4f46e5;"></i> Filtrar por Perfil
                    </label>
                    <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(180px,1fr));gap:10px;">
                        <button type="button" class="perfil-notif-btn active" data-role="todos"
                            onclick="adminSimples.filtrarNotificacaoPorRole('todos')"
                            style="padding:12px;border:2px solid #4f46e5;border-radius:10px;background:#eef2ff;
                                   cursor:pointer;text-align:left;">
                            <div style="font-weight:700;color:#4f46e5;font-size:0.9rem;">📋 Todos</div>
                            <div style="font-size:0.75rem;color:#6b7280;margin-top:3px;">${c.todos} usuários</div>
                        </button>
                        <button type="button" class="perfil-notif-btn" data-role="aluno"
                            onclick="adminSimples.filtrarNotificacaoPorRole('aluno')"
                            style="padding:12px;border:2px solid #e5e7eb;border-radius:10px;background:white;cursor:pointer;text-align:left;">
                            <div style="font-weight:700;color:#1e40af;font-size:0.9rem;">👨‍🎓 Alunos</div>
                            <div style="font-size:0.75rem;color:#6b7280;margin-top:3px;">${c.aluno} usuários</div>
                        </button>
                        <button type="button" class="perfil-notif-btn" data-role="professor"
                            onclick="adminSimples.filtrarNotificacaoPorRole('professor')"
                            style="padding:12px;border:2px solid #e5e7eb;border-radius:10px;background:white;cursor:pointer;text-align:left;">
                            <div style="font-weight:700;color:#92400e;font-size:0.9rem;">👨‍🏫 Professores</div>
                            <div style="font-size:0.75rem;color:#6b7280;margin-top:3px;">${c.professor} usuários</div>
                        </button>
                        <button type="button" class="perfil-notif-btn" data-role="admin"
                            onclick="adminSimples.filtrarNotificacaoPorRole('admin')"
                            style="padding:12px;border:2px solid #e5e7eb;border-radius:10px;background:white;cursor:pointer;text-align:left;">
                            <div style="font-weight:700;color:#991b1b;font-size:0.9rem;">👑 Admins</div>
                            <div style="font-size:0.75rem;color:#6b7280;margin-top:3px;">${c.admin} usuários</div>
                        </button>
                        <button type="button" class="perfil-notif-btn" data-role="setor_pedagogico"
                            onclick="adminSimples.filtrarNotificacaoPorRole('setor_pedagogico')"
                            style="padding:12px;border:2px solid #e5e7eb;border-radius:10px;background:white;cursor:pointer;text-align:left;">
                            <div style="font-weight:700;color:#7c3aed;font-size:0.9rem;">👩‍🏫 Pedagógico</div>
                            <div style="font-size:0.75rem;color:#6b7280;margin-top:3px;">${c.setor_pedagogico} usuários</div>
                        </button>
                        <button type="button" class="perfil-notif-btn" data-role="coordenacao_patio"
                            onclick="adminSimples.filtrarNotificacaoPorRole('coordenacao_patio')"
                            style="padding:12px;border:2px solid #e5e7eb;border-radius:10px;background:white;cursor:pointer;text-align:left;">
                            <div style="font-weight:700;color:#d97706;font-size:0.9rem;">🏃 Coord. Pátio</div>
                            <div style="font-size:0.75rem;color:#6b7280;margin-top:3px;">${c.coordenacao_patio} usuários</div>
                        </button>
                        <button type="button" class="perfil-notif-btn" data-role="cozinha"
                            onclick="adminSimples.filtrarNotificacaoPorRole('cozinha')"
                            style="padding:12px;border:2px solid #e5e7eb;border-radius:10px;background:white;cursor:pointer;text-align:left;">
                            <div style="font-weight:700;color:#059669;font-size:0.9rem;">🍽️ Cozinha</div>
                            <div style="font-size:0.75rem;color:#6b7280;margin-top:3px;">${c.cozinha} usuários</div>
                        </button>
                        <button type="button" class="perfil-notif-btn" data-role="gestao_geral"
                            onclick="adminSimples.filtrarNotificacaoPorRole('gestao_geral')"
                            style="padding:12px;border:2px solid #e5e7eb;border-radius:10px;background:white;cursor:pointer;text-align:left;">
                            <div style="font-weight:700;color:#1e3c72;font-size:0.9rem;">📊 Gestão Geral</div>
                            <div style="font-size:0.75rem;color:#6b7280;margin-top:3px;">${c.gestao_geral} usuários</div>
                        </button>
                        <button type="button" class="perfil-notif-btn" data-role="enfermaria"
                            onclick="adminSimples.filtrarNotificacaoPorRole('enfermaria')"
                            style="padding:12px;border:2px solid #e5e7eb;border-radius:10px;background:white;cursor:pointer;text-align:left;">
                            <div style="font-weight:700;color:#0891b2;font-size:0.9rem;">🏥 Enfermaria</div>
                            <div style="font-size:0.75rem;color:#6b7280;margin-top:3px;">${c.enfermaria} usuários</div>
                        </button>
                        <button type="button" class="perfil-notif-btn" data-role="supervisao"
                            onclick="adminSimples.filtrarNotificacaoPorRole('supervisao')"
                            style="padding:12px;border:2px solid #e5e7eb;border-radius:10px;background:white;cursor:pointer;text-align:left;">
                            <div style="font-weight:700;color:#1e3a8a;font-size:0.9rem;">🛡️ Supervisão</div>
                            <div style="font-size:0.75rem;color:#6b7280;margin-top:3px;">${c.supervisao} usuários</div>
                        </button>
                        <button type="button" class="perfil-notif-btn" data-role="psicologia"
                            onclick="adminSimples.filtrarNotificacaoPorRole('psicologia')"
                            style="padding:12px;border:2px solid #e5e7eb;border-radius:10px;background:white;cursor:pointer;text-align:left;">
                            <div style="font-weight:700;color:#0d9488;font-size:0.9rem;">🧠 Psicologia</div>
                            <div style="font-size:0.75rem;color:#6b7280;margin-top:3px;">${c.psicologia} usuários</div>
                        </button>
                        <button type="button" class="perfil-notif-btn" data-role="assistente-social"
                            onclick="adminSimples.filtrarNotificacaoPorRole('assistente-social')"
                            style="padding:12px;border:2px solid #e5e7eb;border-radius:10px;background:white;cursor:pointer;text-align:left;">
                            <div style="font-weight:700;color:#7c3aed;font-size:0.9rem;">🤝 Assist. Social</div>
                            <div style="font-size:0.75rem;color:#6b7280;margin-top:3px;">${c['assistente-social']} usuários</div>
                        </button>
                        <button type="button" class="perfil-notif-btn" data-role="protagonismo"
                            onclick="adminSimples.filtrarNotificacaoPorRole('protagonismo')"
                            style="padding:12px;border:2px solid #e5e7eb;border-radius:10px;background:white;cursor:pointer;text-align:left;">
                            <div style="font-weight:700;color:#ea580c;font-size:0.9rem;">⭐ Protagonismo</div>
                            <div style="font-size:0.75rem;color:#6b7280;margin-top:3px;">${c.protagonismo} usuários</div>
                        </button>
                        <button type="button" class="perfil-notif-btn" data-role="biblioteca"
                            onclick="adminSimples.filtrarNotificacaoPorRole('biblioteca')"
                            style="padding:12px;border:2px solid #e5e7eb;border-radius:10px;background:white;cursor:pointer;text-align:left;">
                            <div style="font-weight:700;color:#0284c7;font-size:0.9rem;">📚 Biblioteca</div>
                            <div style="font-size:0.75rem;color:#6b7280;margin-top:3px;">${c.biblioteca} usuários</div>
                        </button>
                        <button type="button" class="perfil-notif-btn" data-role="secretaria"
                            onclick="adminSimples.filtrarNotificacaoPorRole('secretaria')"
                            style="padding:12px;border:2px solid #e5e7eb;border-radius:10px;background:white;cursor:pointer;text-align:left;">
                            <div style="font-weight:700;color:#059669;font-size:0.9rem;">🎓 Secretaria</div>
                            <div style="font-size:0.75rem;color:#6b7280;margin-top:3px;">${c.secretaria} usuários</div>
                        </button>
                        <button type="button" class="perfil-notif-btn" data-role="recepcao"
                            onclick="adminSimples.filtrarNotificacaoPorRole('recepcao')"
                            style="padding:12px;border:2px solid #e5e7eb;border-radius:10px;background:white;cursor:pointer;text-align:left;">
                            <div style="font-weight:700;color:#0891b2;font-size:0.9rem;">🛎️ Recepção</div>
                            <div style="font-size:0.75rem;color:#6b7280;margin-top:3px;">${c.recepcao} usuários</div>
                        </button>
                        <button type="button" class="perfil-notif-btn" data-role="gestao-adm" onclick="adminSimples.filtrarNotificacaoPorRole('gestao-adm')"
                            style="padding: 12px; border: 2px solid #e5e7eb; border-radius: 10px; background: white; cursor: pointer; text-align: left; transition: all 0.2s;">
                            <div style="font-weight: 700; color: #4f46e5; font-size: 0.9rem;">🧑‍💼 Gestão ADM</div>
                            <div style="font-size: 0.75rem; color: #6b7280; margin-top: 3px;">${c['gestao-adm']} usuários</div>
                        </button>
                    </div>
                </div>

                <!-- INFO -->
                <div id="infoDestinatariosNotificacao" style="background:#eef2ff;border-left:4px solid #4f46e5;
                    padding:12px 15px;border-radius:8px;margin-bottom:20px;display:flex;align-items:center;gap:10px;">
                    <i class="fas fa-info-circle" style="font-size:1.2rem;color:#4f46e5;"></i>
                    <span style="font-size:0.9rem;color:#1e40af;">
                        <strong>${todosUsuarios.length}</strong> usuário(s) receberão esta notificação
                    </span>
                </div>

                <!-- TEMPLATES -->
                <div style="margin-bottom:20px;background:#f8fafc;border-radius:8px;padding:15px;border:1px solid #e5e7eb;">
                    <label style="display:block;margin-bottom:10px;font-weight:600;font-size:0.9rem;color:#374151;">
                        <i class="fas fa-magic" style="color:#4f46e5;"></i> Modelos Rápidos
                    </label>
                    <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(140px,1fr));gap:10px;">
                        <button type="button" onclick="adminSimples.aplicarTemplateMensagem('informativo')"
                            style="padding:10px;border:2px solid #e5e7eb;border-radius:8px;background:white;cursor:pointer;font-size:0.85rem;">📢 Informativo</button>
                        <button type="button" onclick="adminSimples.aplicarTemplateMensagem('lembrete')"
                            style="padding:10px;border:2px solid #e5e7eb;border-radius:8px;background:white;cursor:pointer;font-size:0.85rem;">⏰ Lembrete</button>
                        <button type="button" onclick="adminSimples.aplicarTemplateMensagem('urgente')"
                            style="padding:10px;border:2px solid #e5e7eb;border-radius:8px;background:white;cursor:pointer;font-size:0.85rem;">⚠️ Urgente</button>
                        <button type="button" onclick="adminSimples.aplicarTemplateMensagem('manutencao')"
                            style="padding:10px;border:2px solid #e5e7eb;border-radius:8px;background:white;cursor:pointer;font-size:0.85rem;">🔧 Manutenção</button>
                    </div>
                </div>

                <!-- FORM -->
                <div>
                    <div style="margin-bottom:15px;">
                        <label style="display:block;margin-bottom:5px;font-weight:600;font-size:0.9rem;color:#374151;">
                            <i class="fas fa-heading" style="color:#4f46e5;"></i> Título
                        </label>
                        <input type="text" id="notificacaoTitulo" placeholder="Ex: Aviso importante"
                            style="width:100%;padding:10px 12px;border:2px solid #e5e7eb;border-radius:8px;
                                   font-size:0.9rem;box-sizing:border-box;">
                    </div>
                    <div style="margin-bottom:15px;">
                        <label style="display:block;margin-bottom:5px;font-weight:600;font-size:0.9rem;color:#374151;">
                            <i class="fas fa-align-left" style="color:#4f46e5;"></i> Mensagem
                        </label>
                        <textarea id="notificacaoMensagem" rows="4" placeholder="Digite sua mensagem..."
                            style="width:100%;padding:10px 12px;border:2px solid #e5e7eb;border-radius:8px;
                                   font-size:0.9rem;resize:vertical;min-height:100px;box-sizing:border-box;"></textarea>
                    </div>
                    <div style="display:grid;grid-template-columns:1fr 1fr;gap:15px;margin-bottom:15px;">
                        <div>
                            <label style="display:block;margin-bottom:5px;font-weight:600;font-size:0.9rem;color:#374151;">
                                <i class="fas fa-palette" style="color:#4f46e5;"></i> Cor
                            </label>
                            <input type="color" id="notificacaoCor" value="#4f46e5"
                                style="width:100%;height:42px;padding:4px;border:2px solid #e5e7eb;
                                       border-radius:8px;background:white;cursor:pointer;">
                        </div>
                        <div>
                            <label style="display:block;margin-bottom:5px;font-weight:600;font-size:0.9rem;color:#374151;">
                                <i class="fas fa-star" style="color:#4f46e5;"></i> Prioridade
                            </label>
                            <select id="notificacaoPrioridade"
                                style="width:100%;padding:10px 12px;border:2px solid #e5e7eb;
                                       border-radius:8px;font-size:0.9rem;background:white;">
                                <option value="1">🔵 Baixa</option>
                                <option value="3" selected>🟡 Média</option>
                                <option value="5">🔴 Alta</option>
                            </select>
                        </div>
                    </div>
                    <div style="margin-bottom:15px;">
                        <div style="display:flex;align-items:center;gap:8px;">
                            <input type="checkbox" id="notificacaoPush" checked
                                style="width:18px;height:18px;accent-color:#4f46e5;">
                            <label for="notificacaoPush" style="font-weight:500;color:#374151;">
                                <i class="fas fa-mobile-alt"></i> Enviar também via Push (celular)
                            </label>
                        </div>
                    </div>
                </div>
            </div>
        `;

        // 🔥 ABRE O MODAL COM CALLBACK ISOLADO
        this.abrirModal(
            '<i class="fas fa-paper-plane"></i> Enviar Notificação',
            html,
            true,
            () => this.enviarNotificacaoEmMassa()
        );

        modalSaveBtn.innerHTML = '<i class="fas fa-paper-plane"></i> Enviar Notificação';

        console.log('✅ Modal renderizado!');
    },

    mudarModoNotificacao(modo) {
        this.modoSelecaoIndividual = modo === 'individual';

        const btnTodos = document.getElementById('modoTodosBtn');
        const btnIndividual = document.getElementById('modoIndividualBtn');
        const secaoIndividual = document.getElementById('secaoSelecaoIndividual');
        const secaoPerfis = document.getElementById('secaoPerfisMassa');
        const infoDestinatarios = document.getElementById('infoDestinatariosNotificacao');

        if (modo === 'individual') {
            btnIndividual.style.background = '#4f46e5';
            btnIndividual.style.color = 'white';
            btnTodos.style.background = 'transparent';
            btnTodos.style.color = '#6b7280';
            secaoIndividual.style.display = 'block';
            secaoPerfis.style.display = 'none';
            if (infoDestinatarios) {
                infoDestinatarios.innerHTML = `
                    <i class="fas fa-info-circle" style="font-size:1.2rem;color:#4f46e5;"></i>
                    <span style="font-size:0.9rem;color:#1e40af;">
                        Busque e selecione <strong>1 usuário</strong> para enviar a notificação
                    </span>`;
            }
            setTimeout(() => document.getElementById('buscaUsuarioIndividual')?.focus(), 100);
        } else {
            btnTodos.style.background = '#4f46e5';
            btnTodos.style.color = 'white';
            btnIndividual.style.background = 'transparent';
            btnIndividual.style.color = '#6b7280';
            secaoIndividual.style.display = 'none';
            secaoPerfis.style.display = 'block';
            this.limparSelecaoIndividual();

            const roleFiltro = this.roleFiltroNotificacao || 'todos';
            let count = this.usuariosParaNotificacao?.length || 0;
            if (roleFiltro !== 'todos') {
                count = roleFiltro === 'admin'
                    ? (this.usuariosParaNotificacao?.filter(u => u.role === 'admin' || u.role === 'super_admin').length || 0)
                    : (this.usuariosParaNotificacao?.filter(u => u.role === roleFiltro).length || 0);
            }
            if (infoDestinatarios) {
                infoDestinatarios.innerHTML = `
                    <i class="fas fa-info-circle" style="font-size:1.2rem;color:#4f46e5;"></i>
                    <span style="font-size:0.9rem;color:#1e40af;">
                        <strong>${count}</strong> usuário(s) receberão esta notificação
                    </span>`;
            }
        }
    },

    buscarUsuarioIndividual(termo) {
        const container = document.getElementById('resultadosBuscaIndividual');
        if (!container) return;

        if (!termo || termo.length < 2) {
            container.style.display = 'none';
            return;
        }

        const termoLower = termo.toLowerCase();
        const resultados = (this.usuariosParaNotificacao || []).filter(u =>
            (u.nome && u.nome.toLowerCase().includes(termoLower)) ||
            (u.email && u.email.toLowerCase().includes(termoLower)) ||
            (u.matricula && u.matricula.includes(termo))
        ).slice(0, 10);

        if (resultados.length === 0) {
            container.innerHTML = `
                <div style="padding:20px;text-align:center;color:#6b7280;">
                    <i class="fas fa-search" style="font-size:24px;display:block;margin-bottom:10px;opacity:0.5;"></i>
                    Nenhum usuário encontrado
                </div>`;
            container.style.display = 'block';
            return;
        }

        let html = '';
        resultados.forEach(usuario => {
            const iniciais = (usuario.nome || 'U').split(' ').map(n => n[0]).join('').substring(0, 2).toUpperCase();
            const roleLabel = this.getRoleLabelVincular?.(usuario.role) || usuario.role;
            const roleIcon = this.getRoleIconNotificacao(usuario.role);

            html += `
                <div onclick="adminSimples.selecionarUsuarioIndividual('${usuario._id}')"
                    style="padding:12px 15px;display:flex;align-items:center;gap:12px;cursor:pointer;
                           border-bottom:1px solid #f3f4f6;"
                    onmouseover="this.style.background='#f3f4f6'"
                    onmouseout="this.style.background='white'">
                    <div style="width:42px;height:42px;background:linear-gradient(135deg,#4f46e5,#7c3aed);
                        border-radius:50%;display:flex;align-items:center;justify-content:center;
                        color:white;font-weight:600;font-size:14px;flex-shrink:0;">${iniciais}</div>
                    <div style="flex:1;min-width:0;">
                        <div style="font-weight:600;color:#1f2937;font-size:14px;
                                    white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">
                            ${usuario.nome || 'Sem nome'}
                        </div>
                        <div style="font-size:12px;color:#6b7280;
                                    white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">
                            ${usuario.email || 'Sem email'}
                        </div>
                    </div>
                    <span style="background:#e0e7ff;color:#4f46e5;padding:3px 10px;border-radius:20px;
                                 font-size:10px;font-weight:600;white-space:nowrap;">
                        ${roleIcon} ${roleLabel}
                    </span>
                </div>
            `;
        });

        container.innerHTML = html;
        container.style.display = 'block';
    },

    selecionarUsuarioIndividual(usuarioId) {
        const usuario = this.usuariosParaNotificacao?.find(u => u._id === usuarioId);
        if (!usuario) {
            this.showToast('❌ Usuário não encontrado', 'error');
            return;
        }

        this.usuarioIndividualSelecionado = usuario;

        const r = document.getElementById('resultadosBuscaIndividual');
        if (r) r.style.display = 'none';
        const b = document.getElementById('buscaUsuarioIndividual');
        if (b) b.value = '';

        const selecionadoDiv = document.getElementById('usuarioIndividualSelecionado');
        if (selecionadoDiv) selecionadoDiv.style.display = 'block';

        const iniciais = (usuario.nome || 'U').split(' ').map(n => n[0]).join('').substring(0, 2).toUpperCase();
        const roleLabel = this.getRoleLabelVincular?.(usuario.role) || usuario.role;
        const roleIcon = this.getRoleIconNotificacao(usuario.role);

        const set = (id, txt) => { const el = document.getElementById(id); if (el) el.textContent = txt; };
        set('avatarUsuarioSelecionado', iniciais);
        set('nomeUsuarioSelecionado', usuario.nome || 'Sem nome');
        set('emailUsuarioSelecionado', usuario.email || 'Sem email');
        set('roleUsuarioSelecionado', `${roleIcon} ${roleLabel}`);

        const infoDestinatarios = document.getElementById('infoDestinatariosNotificacao');
        if (infoDestinatarios) {
            infoDestinatarios.innerHTML = `
                <i class="fas fa-check-circle" style="font-size:1.2rem;color:#10b981;"></i>
                <span style="font-size:0.9rem;color:#065f46;">
                    <strong>1 usuário selecionado:</strong> ${usuario.nome}
                </span>`;
        }
    },

    limparSelecaoIndividual() {
        this.usuarioIndividualSelecionado = null;
        const sel = document.getElementById('usuarioIndividualSelecionado');
        if (sel) sel.style.display = 'none';
        const res = document.getElementById('resultadosBuscaIndividual');
        if (res) res.style.display = 'none';
        const info = document.getElementById('infoDestinatariosNotificacao');
        if (info) {
            info.innerHTML = `
                <i class="fas fa-info-circle" style="font-size:1.2rem;color:#4f46e5;"></i>
                <span style="font-size:0.9rem;color:#1e40af;">
                    Busque e selecione <strong>1 usuário</strong> para enviar a notificação
                </span>`;
        }
    },

    getRoleIconNotificacao(role) {
        const icons = {
            'aluno': '👨‍🎓', 'professor': '👨‍🏫', 'admin': '👑', 'super_admin': '⭐',
            'setor_pedagogico': '👩‍🏫', 'coordenacao_patio': '🏃', 'cozinha': '🍽️',
            'gestao_geral': '📊', 'enfermaria': '🏥', 'supervisao': '🛡️',
            'psicologia': '🧠', 'assistente-social': '🤝', 'protagonismo': '⭐',
            'biblioteca': '📚', 'secretaria': '🎓',
            'recepcao': '🛎️', 'gestao-adm': '🧑‍💼'
        };
        return icons[role] || '👤';
    },

    filtrarNotificacaoPorRole(role) {
        this.roleFiltroNotificacao = role;

        document.querySelectorAll('.perfil-notif-btn').forEach(btn => {
            const btnRole = btn.dataset.role;
            if (btnRole === role) {
                btn.style.borderColor = '#4f46e5';
                btn.style.background = '#eef2ff';
            } else {
                btn.style.borderColor = '#e5e7eb';
                btn.style.background = 'white';
            }
        });

        let usuariosFiltrados = this.usuariosParaNotificacao || [];
        if (role !== 'todos') {
            usuariosFiltrados = role === 'admin'
                ? usuariosFiltrados.filter(u => u.role === 'admin' || u.role === 'super_admin')
                : usuariosFiltrados.filter(u => u.role === role);
        }

        const roleLabels = {
            'todos': '📋 Todos os usuários', 'aluno': '👨‍🎓 Alunos', 'professor': '👨‍🏫 Professores',
            'admin': '👑 Administradores', 'setor_pedagogico': '👩‍🏫 Setor Pedagógico',
            'coordenacao_patio': '🏃 Coordenação de Pátio', 'cozinha': '🍽️ Cozinha',
            'gestao_geral': '📊 Gestão Geral', 'enfermaria': '🏥 Enfermaria',
            'supervisao': '🛡️ Supervisão', 'psicologia': '🧠 Psicologia',
            'assistente-social': '🤝 Assistente Social', 'protagonismo': '⭐ Protagonismo',
            'biblioteca': '📚 Biblioteca', 'secretaria': '🎓 Secretaria',
            'recepcao': '🛎️ Recepção', 'recepcao': '🛎️ Recepção', 'gestao-adm': '🧑‍💼 Gestão ADM'
        };

        const infoEl = document.getElementById('infoDestinatariosNotificacao');
        if (infoEl) {
            infoEl.innerHTML = `
                <i class="fas fa-info-circle" style="font-size:1.2rem;color:#4f46e5;"></i>
                <span style="font-size:0.9rem;color:#1e40af;">
                    <strong>${roleLabels[role] || role}:</strong>
                    <strong>${usuariosFiltrados.length}</strong> usuário(s) receberão
                </span>`;
        }
    },

    async enviarNotificacaoEmMassa() {
        console.log('📤 Enviando notificação...');

        const titulo = document.getElementById('notificacaoTitulo')?.value?.trim();
        const mensagem = document.getElementById('notificacaoMensagem')?.value?.trim();
        const cor = document.getElementById('notificacaoCor')?.value || '#4f46e5';
        const prioridade = parseInt(document.getElementById('notificacaoPrioridade')?.value) || 3;
        const enviarPush = document.getElementById('notificacaoPush')?.checked || false;

        if (!titulo) { this.showToast('❌ Digite um título', 'error'); return; }
        if (!mensagem) { this.showToast('❌ Digite uma mensagem', 'error'); return; }

        let usuariosDestino = [];
        let labelDestinatarios = '';

        if (this.modoSelecaoIndividual) {
            if (!this.usuarioIndividualSelecionado) {
                this.showToast('❌ Selecione um usuário', 'error');
                return;
            }
            usuariosDestino = [{
                id: this.usuarioIndividualSelecionado._id,
                nome: this.usuarioIndividualSelecionado.nome,
                email: this.usuarioIndividualSelecionado.email,
                role: this.usuarioIndividualSelecionado.role
            }];
            labelDestinatarios = this.usuarioIndividualSelecionado.nome;
        } else {
            const roleFiltro = this.roleFiltroNotificacao || 'todos';
            if (!this.usuariosParaNotificacao || this.usuariosParaNotificacao.length === 0) {
                this.showToast('❌ Nenhum usuário carregado', 'error');
                return;
            }
            if (roleFiltro === 'todos') {
                usuariosDestino = this.usuariosParaNotificacao.map(u => ({ id: u._id, nome: u.nome, email: u.email, role: u.role }));
                labelDestinatarios = 'Todos os usuários';
            } else if (roleFiltro === 'admin') {
                usuariosDestino = this.usuariosParaNotificacao
                    .filter(u => u.role === 'admin' || u.role === 'super_admin')
                    .map(u => ({ id: u._id, nome: u.nome, email: u.email, role: u.role }));
                labelDestinatarios = 'Administradores';
            } else {
                usuariosDestino = this.usuariosParaNotificacao
                    .filter(u => u.role === roleFiltro)
                    .map(u => ({ id: u._id, nome: u.nome, email: u.email, role: u.role }));
                labelDestinatarios = roleFiltro;
            }
        }

        if (usuariosDestino.length === 0) {
            this.showToast(`❌ Nenhum usuário para: ${labelDestinatarios}`, 'error');
            return;
        }

        const confirmar = await this.confirmar(
            '📢 Confirmar Envio',
            `Deseja enviar esta notificação?<br><br>
            <strong>📋 Destinatários:</strong> ${labelDestinatarios}<br>
            <strong>👥 Total:</strong> ${usuariosDestino.length} usuário(s)<br>
            <strong>📌 Título:</strong> ${titulo}<br>
            <strong>💬 Mensagem:</strong> ${mensagem.substring(0, 100)}${mensagem.length > 100 ? '...' : ''}<br>
            ${enviarPush ? '<br>📱 <strong>Push (celular) ativado</strong>' : '<br>💻 <strong>Apenas no sistema</strong>'}`
        );

        if (!confirmar) return;

        this.fecharModal();
        this.showToast(`📤 Enviando para ${usuariosDestino.length} usuários...`, 'info');

        const progressId = 'progresso-notificacao-' + Date.now();
        const progressHTML = `
            <div id="${progressId}" style="position:fixed;bottom:20px;right:20px;background:white;
                border-radius:12px;padding:20px;box-shadow:0 10px 40px rgba(0,0,0,0.2);
                z-index:10000;min-width:320px;border:1px solid #e5e7eb;">
                <div style="display:flex;align-items:center;gap:12px;margin-bottom:15px;">
                    <div style="width:40px;height:40px;background:linear-gradient(135deg,#4f46e5,#7c3aed);
                        border-radius:10px;display:flex;align-items:center;justify-content:center;
                        color:white;font-size:20px;"><i class="fas fa-paper-plane"></i></div>
                    <div>
                        <strong style="display:block;color:#1f2937;">Enviando Notificações</strong>
                        <small style="color:#6b7280;">${labelDestinatarios}</small>
                    </div>
                </div>
                <div style="background:#f3f4f6;border-radius:20px;height:8px;overflow:hidden;margin-bottom:10px;">
                    <div id="${progressId}-bar" style="background:linear-gradient(90deg,#4f46e5,#7c3aed);
                        height:100%;width:0%;transition:width 0.3s ease;"></div>
                </div>
                <div style="display:flex;justify-content:space-between;font-size:0.85rem;color:#4b5563;">
                    <span id="${progressId}-text">Iniciando...</span>
                    <span id="${progressId}-percent">0%</span>
                </div>
            </div>
        `;
        document.body.insertAdjacentHTML('beforeend', progressHTML);

        let enviados = 0;
        let erros = 0;
        let pushEnviados = 0;
        const token = localStorage.getItem('auth_token');

        for (let i = 0; i < usuariosDestino.length; i++) {
            const usuario = usuariosDestino[i];
            try {
                const notificacaoResponse = await fetch('/api/notificacoes', {
                    method: 'POST',
                    headers: {
                        'Authorization': `Bearer ${token}`,
                        'Content-Type': 'application/json'
                    },
                    body: JSON.stringify({
                        usuarioId: usuario.id,
                        tipo: 'sistema',
                        titulo: titulo,
                        mensagem: mensagem,
                        icone: '📢',
                        cor: cor,
                        link: null,
                        prioridade: prioridade,
                        dados: {
                            tipo: 'notificacao_massa',
                            enviadoPor: 'Admin',
                            role: usuario.role,
                            individual: this.modoSelecaoIndividual,
                            timestamp: Date.now()
                        }
                    })
                });

                const notificacaoData = await notificacaoResponse.json();
                if (notificacaoData.success) enviados++;
                else erros++;

                if (enviarPush && typeof this.enviarPushParaUsuario === 'function') {
                    try {
                        const ok = await this.enviarPushParaUsuario(
                            usuario.id, titulo, mensagem,
                            { tipo: 'notificacao_massa', prioridade, individual: this.modoSelecaoIndividual }
                        );
                        if (ok) pushEnviados++;
                    } catch (e) { console.warn('Push error:', e); }
                }
            } catch (error) {
                console.error(`❌ Erro ao processar ${usuario.nome}:`, error);
                erros++;
            }

            const percent = Math.round(((i + 1) / usuariosDestino.length) * 100);
            const barElement = document.getElementById(`${progressId}-bar`);
            const textElement = document.getElementById(`${progressId}-text`);
            const percentElement = document.getElementById(`${progressId}-percent`);

            if (barElement) barElement.style.width = `${percent}%`;
            if (percentElement) percentElement.textContent = `${percent}%`;
            if (textElement) textElement.textContent = `${i + 1} de ${usuariosDestino.length}...`;

            if (i < usuariosDestino.length - 1) {
                await new Promise(resolve => setTimeout(resolve, 50));
            }
        }

        const progressElement = document.getElementById(progressId);
        const barElement = document.getElementById(`${progressId}-bar`);
        const textElement = document.getElementById(`${progressId}-text`);
        const percentElement = document.getElementById(`${progressId}-percent`);

        if (barElement) barElement.style.width = '100%';
        if (percentElement) percentElement.textContent = '100%';
        if (textElement) textElement.textContent = 'Concluído!';

        if (progressElement) {
            const iconeEl = progressElement.querySelector('div[style*="linear-gradient"]');
            if (iconeEl) {
                iconeEl.innerHTML = '<i class="fas fa-check"></i>';
                iconeEl.style.background = 'linear-gradient(135deg,#10b981,#059669)';
            }
        }

        setTimeout(() => {
            if (progressElement) {
                progressElement.style.transition = 'all 0.3s ease';
                progressElement.style.opacity = '0';
                progressElement.style.transform = 'translateY(20px)';
                setTimeout(() => progressElement.remove(), 300);
            }
        }, 2000);

        console.log(`✅ ${enviados} enviados, ${erros} erros, ${pushEnviados} push`);
        this.showToast(
            `✅ ${enviados} notificações enviadas!${erros > 0 ? ` (${erros} erros)` : ''}`,
            enviados > 0 ? 'success' : 'error'
        );
    },

    aplicarTemplateMensagem(tipo) {
        const t = document.getElementById('notificacaoTitulo');
        const m = document.getElementById('notificacaoMensagem');
        const c = document.getElementById('notificacaoCor');

        const templates = {
            'informativo': {
                titulo: '📢 Informativo Geral',
                mensagem: 'Prezados,\n\nInformamos que o sistema estará disponível normalmente. Qualquer novidade, comunicaremos em breve.\n\nAtenciosamente,\nAdministração',
                cor: '#4f46e5'
            },
            'lembrete': {
                titulo: '⏰ Lembrete Importante',
                mensagem: 'Olá!\n\nLembramos que os prazos para entrega de atividades e realização de provas devem ser respeitados. Fiquem atentos ao calendário.\n\nEquipe de Ensino',
                cor: '#f59e0b'
            },
            'urgente': {
                titulo: '⚠️ AVISO URGENTE',
                mensagem: 'ATENÇÃO!\n\nComunicado importante a todos. Por favor, verifiquem suas pendências com urgência.\n\nAdministração',
                cor: '#dc2626'
            },
            'manutencao': {
                titulo: '🔧 Manutenção Programada',
                mensagem: 'Prezados,\n\nInformamos que o sistema passará por manutenção programada no dia [DATA] das [HORÁRIO]. O sistema poderá ficar indisponível durante este período.\n\nAgradecemos a compreensão.',
                cor: '#2563eb'
            }
        };

        const template = templates[tipo];
        if (template) {
            if (t) t.value = template.titulo;
            if (m) m.value = template.mensagem;
            if (c) c.value = template.cor;
            this.showToast(`✅ Template "${template.titulo}" aplicado!`, 'success');
        }
    },
};

// Envio de push (igual ao admin.js). Só é adicionado se o notificacoes.js
// ainda não tiver essas funções, para não substituir as que já existem.
(function () {
    const push = {
        async enviarPushParaUsuario(usuarioId, titulo, mensagem, dados = {}) {
                try {
                    const token = localStorage.getItem('auth_token');

                    if (!token) {
                        console.error('❌ Token não encontrado');
                        return false;
                    }

                    console.log(`📱 Enviando push para usuário ${usuarioId}: ${titulo}`);

                    const response = await fetch('/api/usuario/enviar-push', {
                        method: 'POST',
                        headers: {
                            'Authorization': `Bearer ${token}`,
                            'Content-Type': 'application/json'
                        },
                        body: JSON.stringify({
                            usuarioId,
                            titulo,
                            mensagem,
                            dados: {
                                ...dados,
                                timestamp: Date.now(),
                                origem: 'admin'
                            }
                        })
                    });

                    const data = await response.json();

                    if (data.success) {
                        console.log('✅ Push enviado com sucesso! ID:', data.notificationId);
                        return true;
                    } else {
                        console.log('⚠️ Push não enviado:', data.error);
                        return false;
                    }
                } catch (error) {
                    console.error('❌ Erro ao enviar push:', error);
                    return false;
                }
            },

        getRoleIconNotificacao(role) {
                const icons = {
                    'aluno': '👨‍🎓',
                    'professor': '👨‍🏫',
                    'admin': '👑',
                    'super_admin': '⭐',
                    'setor_pedagogico': '👩‍🏫',
                    'coordenacao_patio': '🏃',
                    'cozinha': '🍽️',
                    'gestao_geral': '📊',
                    'enfermaria': '🏥',
                    'supervisao': '🛡️',
                    'psicologia': '🧠',
                    'assistente-social': '🤝',
                    'protagonismo': '⭐',
                    'biblioteca': '📚',
                    'secretaria': '🎓',
                    'gestao-adm': '🧑‍💼',
                    'recepcao': '🛎️'
                };
                return icons[role] || '👤';
        },

        async enviarPushDiretoParaPlayerIds(playerIds, titulo, mensagem, dados = {}) {
                try {
                    console.log(`📤 Enviando push direto para ${playerIds.length} playerIds...`);

                    this.showToast(`📤 Enviando push para ${playerIds.length} dispositivo(s)...`, 'info');

                    const token = localStorage.getItem('auth_token');
                    const response = await fetch('/api/admin/onesignal/enviar-massa', {
                        method: 'POST',
                        headers: {
                            'Authorization': `Bearer ${token}`,
                            'Content-Type': 'application/json'
                        },
                        body: JSON.stringify({
                            playerIds,
                            titulo,
                            mensagem,
                            dados
                        })
                    });

                    const data = await response.json();

                    if (data.success) {
                        this.showToast(
                            `✅ Push enviado para ${data.enviados} dispositivo(s)!${data.erros > 0 ? ` (${data.erros} erros)` : ''}`,
                            'success'
                        );

                        if (typeof this.mostrarNotificacaoSistema === 'function') {
                            this.mostrarNotificacaoSistema(
                                'success',
                                '📢 Push Enviado',
                                `<strong>${data.enviados}</strong> dispositivo(s) notificado(s)!<br>
                                ${data.erros > 0 ? `⚠️ <strong>${data.erros}</strong> falhas` : ''}`,
                                6000
                            );
                        }
                    } else {
                        throw new Error(data.error || 'Erro ao enviar');
                    }

                } catch (error) {
                    console.error('❌ Erro:', error);
                    this.showToast('❌ ' + error.message, 'error');
                }
            },

        mostrarNotificacaoSistema(tipo, titulo, mensagem, duracao = 5000) {
            const toast = document.createElement('div');
            toast.style.cssText = `
                position: fixed;
                top: 20px;
                right: 20px;
                padding: 15px 20px;
                border-radius: 12px;
                background: ${tipo === 'success' ? '#10b981' : tipo === 'warning' ? '#f59e0b' : tipo === 'error' ? '#ef4444' : '#3b82f6'};
                color: white;
                box-shadow: 0 4px 12px rgba(0,0,0,0.15);
                z-index: 9999;
                display: flex;
                align-items: center;
                gap: 12px;
                max-width: 400px;
                animation: slideIn 0.3s ease;
            `;

            toast.innerHTML = `
                <div style="background: rgba(255,255,255,0.2); width: 40px; height: 40px; border-radius: 50%; display: flex; align-items: center; justify-content: center; font-size: 20px;">
                    ${tipo === 'success' ? '✅' : tipo === 'warning' ? '⚠️' : tipo === 'error' ? '❌' : 'ℹ️'}
                </div>
                <div style="flex: 1;">
                    <strong style="display: block; margin-bottom: 3px;">${titulo}</strong>
                    <p style="margin: 0; font-size: 13px; opacity: 0.9;">${mensagem}</p>
                </div>
                <button onclick="this.parentElement.remove()" style="background: none; border: none; color: white; font-size: 18px; cursor: pointer; opacity: 0.7;">&times;</button>
            `;

            document.body.appendChild(toast);

            setTimeout(() => {
                if (toast.parentNode) {
                    toast.style.animation = 'slideOut 0.3s ease';
                    setTimeout(() => toast.remove(), 300);
                }
            }, duracao);

            // Adicionar animações se não existirem
            if (!document.querySelector('#notificacaoAnimations')) {
                const style = document.createElement('style');
                style.id = 'notificacaoAnimations';
                style.textContent = `
                    @keyframes slideIn {
                        from { transform: translateX(100%); opacity: 0; }
                        to { transform: translateX(0); opacity: 1; }
                    }
                    @keyframes slideOut {
                        from { transform: translateX(0); opacity: 1; }
                        to { transform: translateX(100%); opacity: 0; }
                    }
                `;
                document.head.appendChild(style);
            }
        },
    };
    const existentes = window.__adminSimplesMixins['notificacoes'] || {};
    Object.keys(push).forEach(function (nome) {
        if (!existentes[nome]) window.__adminSimplesMixins['notificacoes-massa'][nome] = push[nome];
    });
})();